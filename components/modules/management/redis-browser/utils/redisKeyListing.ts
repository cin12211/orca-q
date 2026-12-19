import { REDIS_KEY_DELIMITER } from '~/core/helpers/redis-key-pattern';
import type {
  RedisKeyFolderItem,
  RedisKeyListItem,
  RedisKeyPageResponse,
} from '~/core/types/redis-workspace.types';

export const ROOT_LISTING_ID = 'root';
export const FLAT_LISTING_ID = 'flat';
export const SEARCH_LISTING_ID = 'search';
const FOLDER_LISTING_PREFIX = 'folder:';

// Small pages: the first screen needs a few dozen rows, and the next page
// loads when the end of the list comes into view.
export const DEFAULT_LISTING_PAGE_SIZE = 200;
// Pages in a row that brought nothing new before automatic loading pauses and
// waits for a click. Each page is bounded on the server (~1.5s of SCAN).
// Browsing (a root whose keys all sit in folders already shown) stops soon, so
// a big keyspace is never walked just to refine folder counts; a sparse search
// keeps going longer, since its matches may be far in.
export const MAX_IDLE_ROUNDS = 2;
export const MAX_SEARCH_IDLE_ROUNDS = 15;

export const folderListingId = (path: string) =>
  `${FOLDER_LISTING_PREFIX}${path}`;

export const isFolderListingId = (listingId: string) =>
  listingId.startsWith(FOLDER_LISTING_PREFIX);

export interface RedisKeyListing {
  id: string;
  /** Tree folders: prefix with trailing delimiter; root: ''. */
  prefix: string;
  cursor: string;
  started: boolean;
  done: boolean;
  loading: boolean;
  paused: boolean;
  error: string | null;
  scanned: number;
  idleRounds: number;
  keys: Map<string, RedisKeyListItem>;
  keyOrder: string[];
  folders: Map<string, RedisKeyFolderItem>;
  folderOrder: string[];
}

export type RedisListingKind = 'tree' | 'flat' | 'search';

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

const compareStrings = (left: string, right: string) =>
  collator.compare(left, right) || (left < right ? -1 : left > right ? 1 : 0);

export const createListing = (id: string, prefix = ''): RedisKeyListing => ({
  id,
  prefix,
  cursor: '0',
  started: false,
  done: false,
  loading: false,
  paused: false,
  error: null,
  scanned: 0,
  idleRounds: 0,
  keys: new Map(),
  keyOrder: [],
  folders: new Map(),
  folderOrder: [],
});

/**
 * Merges one page into a listing. Rows already on screen never move while
 * more pages arrive (each page is sorted and appended), and the whole
 * listing is sorted once when the scan completes.
 */
export function mergeRedisKeyPage(
  listing: RedisKeyListing,
  page: Pick<RedisKeyPageResponse, 'cursor' | 'done' | 'keys' | 'folders'> & {
    scanned?: number;
  }
) {
  const newKeys: string[] = [];
  const newFolders: string[] = [];

  for (const item of page.keys) {
    if (!listing.keys.has(item.key)) {
      newKeys.push(item.key);
    }

    listing.keys.set(item.key, {
      key: item.key,
      type: item.type,
      ttl: item.ttl,
      memoryUsage: null,
      memoryUsageHuman: null,
    });
  }

  for (const folder of page.folders) {
    const existing = listing.folders.get(folder.path);

    if (existing) {
      listing.folders.set(folder.path, {
        ...existing,
        keyCount: existing.keyCount + folder.keyCount,
      });
      continue;
    }

    listing.folders.set(folder.path, { ...folder });
    newFolders.push(folder.path);
  }

  newKeys.sort(compareStrings);
  newFolders.sort(compareStrings);
  listing.keyOrder.push(...newKeys);
  listing.folderOrder.push(...newFolders);
  listing.cursor = page.cursor;
  listing.done = page.done;
  listing.started = true;
  listing.scanned += page.scanned ?? 0;

  if (listing.done) {
    listing.keyOrder.sort(compareStrings);
    listing.folderOrder.sort(compareStrings);
  }

  return newKeys.length + newFolders.length;
}

/**
 * Drops deleted keys from a listing, and lowers the count of every folder
 * that contained them. A folder whose count reaches 0 in a finished listing
 * is gone from Redis too, so it is removed.
 */
export function removeKeysFromListing(
  listing: RedisKeyListing,
  deletedKeys: string[],
  delimiter = REDIS_KEY_DELIMITER
) {
  let changed = false;
  const deleted = new Set(deletedKeys);

  if (deletedKeys.some(key => listing.keys.has(key))) {
    deletedKeys.forEach(key => listing.keys.delete(key));
    listing.keyOrder = listing.keyOrder.filter(key => !deleted.has(key));
    changed = true;
  }

  const removedFolders = new Set<string>();

  for (const [path, folder] of listing.folders) {
    const folderPrefix = `${path}${delimiter}`;
    const removedCount = deletedKeys.filter(key =>
      key.startsWith(folderPrefix)
    ).length;

    if (removedCount === 0) {
      continue;
    }

    changed = true;
    const keyCount = Math.max(0, folder.keyCount - removedCount);

    if (keyCount === 0 && listing.done) {
      listing.folders.delete(path);
      removedFolders.add(path);
    } else {
      listing.folders.set(path, { ...folder, keyCount });
    }
  }

  if (removedFolders.size > 0) {
    listing.folderOrder = listing.folderOrder.filter(
      path => !removedFolders.has(path)
    );
  }

  return { changed, removedFolders: [...removedFolders] };
}
