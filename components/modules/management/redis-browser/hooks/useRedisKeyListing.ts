import type { Ref } from 'vue';
import { buildConnectionBody } from '~/components/modules/redis-workspace/utils/redisWorkspace';
import { REDIS_KEY_DELIMITER } from '~/core/helpers/redis-key-pattern';
import type { Connection } from '~/core/stores';
import { RedisBrowserViewMode } from '~/core/stores/useRedisWorkspaceStore';
import type {
  RedisKeyListingMode,
  RedisKeyPageResponse,
} from '~/core/types/redis-workspace.types';
import {
  createListing,
  DEFAULT_LISTING_PAGE_SIZE,
  FLAT_LISTING_ID,
  folderListingId,
  isFolderListingId,
  MAX_IDLE_ROUNDS,
  MAX_SEARCH_IDLE_ROUNDS,
  mergeRedisKeyPage,
  removeKeysFromListing,
  ROOT_LISTING_ID,
  SEARCH_LISTING_ID,
  type RedisKeyListing,
  type RedisListingKind,
} from '../utils/redisKeyListing';

export {
  DEFAULT_LISTING_PAGE_SIZE,
  FLAT_LISTING_ID,
  folderListingId,
  isFolderListingId,
  MAX_IDLE_ROUNDS,
  MAX_SEARCH_IDLE_ROUNDS,
  mergeRedisKeyPage,
  removeKeysFromListing,
  ROOT_LISTING_ID,
  SEARCH_LISTING_ID,
};
export type { RedisKeyListing, RedisListingKind };

const MAX_CONCURRENT_FOLDER_LOADS = 3;
const MAX_CACHED_CONTEXTS = 4;

interface ListingContext {
  key: string;
  kind: RedisListingKind;
  search: string;
  listings: Map<string, RedisKeyListing>;
  controllers: Map<string, AbortController>;
}

const isAbortError = (error: unknown) => {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const candidate = error as { name?: string; cause?: { name?: string } };
  return (
    candidate.name === 'AbortError' || candidate.cause?.name === 'AbortError'
  );
};

const getErrorMessage = (error: unknown) => {
  if (error && typeof error === 'object') {
    const candidate = error as {
      data?: { message?: string; statusMessage?: string };
      message?: string;
    };

    return (
      candidate.data?.message ||
      candidate.data?.statusMessage ||
      candidate.message ||
      'Failed to load keys'
    );
  }

  return 'Failed to load keys';
};

export interface UseRedisKeyListingParams {
  connection: Ref<Connection | undefined>;
  databaseIndex: Ref<number>;
  viewMode: Ref<RedisBrowserViewMode>;
  /** Search text, already debounced by the caller. */
  search: Ref<string>;
  pageSize?: number;
}

/**
 * Lazy, paged key listing for the Redis sidebar browser.
 *
 * - Tree view: the root lists top-level keys and folders; each folder is
 *   listed only when it is expanded (`loadFolder`).
 * - List view: one flat listing, loaded page by page as the user scrolls.
 * - Search (either view): one flat listing of matches, searched on the
 *   server, so keys that were never loaded are found too.
 *
 * Every request is cancelled when the database, connection, search or view
 * changes, and responses from an older context are ignored.
 */
export function useRedisKeyListing(params: UseRedisKeyListingParams) {
  const pageSize = params.pageSize ?? DEFAULT_LISTING_PAGE_SIZE;
  const contexts = new Map<string, ListingContext>();
  const version = ref(0);
  const totalKeys = ref<number | null>(null);
  const folderQueue: string[] = [];
  let activeFolderLoads = 0;
  const baseGeneration = ref(0);

  const bump = () => {
    version.value += 1;
  };

  const kind = computed<RedisListingKind>(() => {
    if (params.search.value.trim()) {
      return 'search';
    }

    return params.viewMode.value === RedisBrowserViewMode.List
      ? 'flat'
      : 'tree';
  });

  const baseKey = computed(
    () =>
      `${params.connection.value?.id ?? ''}:${params.databaseIndex.value}:${baseGeneration.value}`
  );

  const contextKey = computed(
    () => `${baseKey.value}:${kind.value}:${params.search.value.trim()}`
  );

  const getContext = (key = contextKey.value): ListingContext => {
    let context = contexts.get(key);

    if (!context) {
      context = {
        key,
        kind: kind.value,
        search: params.search.value.trim(),
        listings: new Map(),
        controllers: new Map(),
      };
      contexts.set(key, context);

      // Keep a few recent contexts (switching view or clearing a search
      // shows what was already loaded); abort and drop older ones.
      while (contexts.size > MAX_CACHED_CONTEXTS) {
        const oldestKey = contexts.keys().next().value as string;
        abortContext(contexts.get(oldestKey));
        contexts.delete(oldestKey);
      }
    }

    return context;
  };

  const abortContext = (context: ListingContext | undefined) => {
    if (!context) {
      return;
    }

    context.controllers.forEach(controller => controller.abort());
    context.controllers.clear();
    context.listings.forEach(listing => {
      listing.loading = false;
    });
  };

  const activeListingId = computed(() => {
    switch (kind.value) {
      case 'search':
        return SEARCH_LISTING_ID;
      case 'flat':
        return FLAT_LISTING_ID;
      default:
        return ROOT_LISTING_ID;
    }
  });

  const ensureListing = (
    context: ListingContext,
    listingId: string,
    prefix = ''
  ) => {
    let listing = context.listings.get(listingId);

    if (!listing) {
      listing = createListing(listingId, prefix);
      context.listings.set(listingId, listing);
    }

    return listing;
  };

  const buildRequest = (context: ListingContext, listing: RedisKeyListing) => {
    const mode: RedisKeyListingMode = context.kind === 'tree' ? 'tree' : 'flat';

    return {
      ...buildConnectionBody(params.connection.value!),
      databaseIndex: params.databaseIndex.value,
      cursor: listing.cursor,
      mode,
      pageSize,
      ...(context.kind === 'tree' ? { prefix: listing.prefix } : {}),
      ...(context.kind === 'search' ? { search: context.search } : {}),
    };
  };

  /**
   * Loads the next page of a listing. Automatic calls (a "load more" row
   * coming into view) stop after an error or after MAX_IDLE_ROUNDS empty
   * pages; a manual call (a click) clears both and goes on.
   */
  const loadMore = async (
    listingId = activeListingId.value,
    options: { manual?: boolean; fromQueue?: boolean } = {}
  ) => {
    if (!params.connection.value) {
      return;
    }

    const context = getContext();
    const listing = context.listings.get(listingId);

    // A folder's first page goes through the folder queue, so expanding many
    // folders at once (or "expand all") never floods the server.
    if (
      isFolderListingId(listingId) &&
      !options.fromQueue &&
      (!listing || !listing.started)
    ) {
      if (options.manual && listing) {
        listing.error = null;
        listing.paused = false;
      }

      loadFolder(listingId.slice(folderListingId('').length));
      return;
    }

    if (!listing || listing.loading || listing.done) {
      return;
    }

    if (options.manual) {
      listing.paused = false;
      listing.error = null;
      listing.idleRounds = 0;
    } else if (listing.paused || listing.error) {
      return;
    }

    const controller = new AbortController();
    context.controllers.get(listingId)?.abort();
    context.controllers.set(listingId, controller);
    listing.loading = true;
    bump();

    try {
      const page = await $fetch<RedisKeyPageResponse>(
        '/api/redis/browser/keys',
        {
          method: 'POST',
          body: buildRequest(context, listing),
          signal: controller.signal,
        }
      );

      if (controller.signal.aborted || contexts.get(context.key) !== context) {
        return;
      }

      const added = mergeRedisKeyPage(listing, page);
      listing.error = null;

      if (page.totalKeys !== null && page.totalKeys !== undefined) {
        totalKeys.value = page.totalKeys;
      }

      if (added > 0) {
        listing.idleRounds = 0;
      } else if (!listing.done) {
        listing.idleRounds += 1;
        listing.paused =
          listing.idleRounds >=
          (context.kind === 'search'
            ? MAX_SEARCH_IDLE_ROUNDS
            : MAX_IDLE_ROUNDS);
      }
    } catch (error) {
      if (controller.signal.aborted || isAbortError(error)) {
        return;
      }

      listing.error = getErrorMessage(error);
      console.error('[RedisKeyBrowser] Failed to load keys', error);
    } finally {
      if (context.controllers.get(listingId) === controller) {
        context.controllers.delete(listingId);
        listing.loading = false;
      }

      bump();
    }
  };

  const pumpFolderQueue = () => {
    while (
      activeFolderLoads < MAX_CONCURRENT_FOLDER_LOADS &&
      folderQueue.length > 0
    ) {
      const listingId = folderQueue.shift()!;
      activeFolderLoads += 1;

      void loadMore(listingId, { fromQueue: true }).finally(() => {
        activeFolderLoads -= 1;
        pumpFolderQueue();
      });
    }
  };

  /** Starts listing a tree folder the first time it is expanded. */
  const loadFolder = (path: string) => {
    if (kind.value !== 'tree' || !params.connection.value) {
      return;
    }

    const context = getContext();
    const listingId = folderListingId(path);
    const existing = context.listings.get(listingId);

    // Already listed, loading, or waiting for a "load more" row: nothing to
    // start. A listing whose first page was cancelled (view switched while it
    // loaded) is started again.
    if (existing && (existing.started || existing.loading || existing.error)) {
      return;
    }

    ensureListing(context, listingId, `${path}${REDIS_KEY_DELIMITER}`);
    bump();

    if (!folderQueue.includes(listingId)) {
      folderQueue.push(listingId);
    }

    pumpFolderQueue();
  };

  const start = () => {
    if (!params.connection.value) {
      return;
    }

    const context = getContext();
    const listing = ensureListing(context, activeListingId.value);

    if (!listing.started && !listing.loading) {
      void loadMore(listing.id);
    } else {
      bump();
    }
  };

  /** Drops every loaded page and starts again from the first page. */
  const reload = () => {
    contexts.forEach(context => abortContext(context));
    contexts.clear();
    folderQueue.length = 0;
    totalKeys.value = null;
    // A new generation makes a new context; the watcher below starts it.
    baseGeneration.value += 1;
  };

  /** Removes deleted keys from everything loaded, without a rescan. */
  const removeKeys = (deletedKeys: string[]) => {
    if (deletedKeys.length === 0) {
      return;
    }

    let changed = false;

    contexts.forEach(context => {
      context.listings.forEach(listing => {
        const result = removeKeysFromListing(listing, deletedKeys);
        changed ||= result.changed;

        result.removedFolders.forEach(path => {
          for (const listingId of [...context.listings.keys()]) {
            if (
              listingId === folderListingId(path) ||
              listingId.startsWith(
                folderListingId(`${path}${REDIS_KEY_DELIMITER}`)
              )
            ) {
              context.controllers.get(listingId)?.abort();
              context.listings.delete(listingId);
            }
          }
        });
      });
    });

    if (totalKeys.value !== null) {
      totalKeys.value = Math.max(0, totalKeys.value - deletedKeys.length);
    }

    if (changed) {
      bump();
    }
  };

  /**
   * Listings of the context on screen. The maps are mutated in place, so
   * anything derived from them must also read `version`.
   */
  const getListings = () =>
    contexts.get(contextKey.value)?.listings ??
    new Map<string, RedisKeyListing>();

  /**
   * A snapshot of the listing on screen, new on every change. (The listing
   * object itself is mutated in place: a computed returning it would keep the
   * same value, and anything reading its fields, like the loading overlay,
   * would never update.)
   */
  const activeListing = computed<Readonly<RedisKeyListing> | null>(() => {
    void version.value;
    const listing = getListings().get(activeListingId.value);
    return listing ? { ...listing } : null;
  });

  const initialLoading = computed(() => {
    void version.value;
    const listing = getListings().get(activeListingId.value);
    return !!listing && listing.loading && !listing.started;
  });

  watch(
    () => [baseKey.value, kind.value, params.search.value.trim()],
    () => {
      // Requests of a context that is no longer shown are cancelled; its
      // loaded pages stay cached so going back is instant.
      contexts.forEach(context => {
        if (context.key !== contextKey.value) {
          abortContext(context);
        }
      });
      folderQueue.length = 0;
      start();
    },
    { immediate: true }
  );

  watch(
    () => params.connection.value?.id,
    () => {
      totalKeys.value = null;
    }
  );

  onBeforeUnmount(() => {
    contexts.forEach(context => abortContext(context));
  });

  return {
    kind,
    version,
    getListings,
    activeListingId,
    activeListing,
    totalKeys,
    initialLoading,
    loadMore,
    loadFolder,
    reload,
    removeKeys,
  };
}
