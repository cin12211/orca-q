import type { ComputedRef, Ref } from 'vue';
import type {
  FileNode,
  TreeSortOptions,
} from '~/components/base/tree-folder/types';
import { REDIS_KEY_DELIMITER } from '~/core/helpers/redis-key-pattern';
import { RedisBrowserViewMode } from '~/core/stores/useRedisWorkspaceStore';
import type { RedisKeyListItem } from '~/core/types/redis-workspace.types';
import {
  folderListingId,
  getRedisLevelSort,
  orderListingRows,
  sortRedisRows,
  type RedisKeyListing,
  type RedisListingKind,
  type RedisSortableRow,
} from '../utils/redisKeyListing';

export type RedisMoreLoadState = 'idle' | 'loading' | 'paused' | 'error';

export type RedisTreeNodeData = {
  /** `more` is the row at the end of a listing that loads the next page. */
  kind: 'group' | 'key' | 'more';
  redisKey?: string;
  keyType?: RedisKeyType;
  ttl?: number;
  memoryUsage?: number | null;
  memoryUsageHuman?: string | null;
  keyCount?: number;
  /** False while the listing that counted this folder is still scanning. */
  keyCountComplete?: boolean;
  listingId?: string;
  loadState?: RedisMoreLoadState;
};

export enum RedisKeyType {
  String = 'string',
  Hash = 'hash',
  List = 'list',
  Set = 'set',
  SortedSet = 'sortedSet',
  Vector = 'vector',
  Stream = 'stream',
  Bitmap = 'bitmap',
  Bitfield = 'bitfield',
  Geo = 'geo',
  Json = 'json',
  Probabilistic = 'probabilistic',
  TimeSeries = 'timeSeries',
}

type RedisRawKeyType = RedisKeyType | 'zset';

const dataTypeIconMap: Record<RedisKeyType, string> = {
  [RedisKeyType.String]: 'hugeicons:text-font',
  [RedisKeyType.Hash]: 'hugeicons:hashtag',
  [RedisKeyType.List]: 'hugeicons:menu-01',
  [RedisKeyType.Set]: 'hugeicons:layers-01',
  [RedisKeyType.SortedSet]: 'hugeicons:3rd-bracket',
  [RedisKeyType.Vector]: 'hugeicons:brain-circuit',
  [RedisKeyType.Stream]: 'hugeicons:activity-01',
  [RedisKeyType.Bitmap]: 'hugeicons:grid-3x3',
  [RedisKeyType.Bitfield]: 'hugeicons:binary',
  [RedisKeyType.Geo]: 'hugeicons:pin-location-03',
  [RedisKeyType.Json]: 'hugeicons:file-json',
  [RedisKeyType.Probabilistic]: 'lucide:flask-conical',
  [RedisKeyType.TimeSeries]: 'lucide:line-chart',
};

const redisKeyTypeAliasMap: Record<RedisRawKeyType, RedisKeyType> = {
  [RedisKeyType.String]: RedisKeyType.String,
  [RedisKeyType.Hash]: RedisKeyType.Hash,
  [RedisKeyType.List]: RedisKeyType.List,
  [RedisKeyType.Set]: RedisKeyType.Set,
  [RedisKeyType.SortedSet]: RedisKeyType.SortedSet,
  zset: RedisKeyType.SortedSet,
  [RedisKeyType.Vector]: RedisKeyType.Vector,
  [RedisKeyType.Stream]: RedisKeyType.Stream,
  [RedisKeyType.Bitmap]: RedisKeyType.Bitmap,
  [RedisKeyType.Bitfield]: RedisKeyType.Bitfield,
  [RedisKeyType.Geo]: RedisKeyType.Geo,
  [RedisKeyType.Json]: RedisKeyType.Json,
  [RedisKeyType.Probabilistic]: RedisKeyType.Probabilistic,
  [RedisKeyType.TimeSeries]: RedisKeyType.TimeSeries,
};

const dataTypeIconClassMap: Partial<Record<RedisKeyType, string>> = {
  [RedisKeyType.Hash]: 'text-emerald-500',
  [RedisKeyType.List]: 'text-sky-500',
  [RedisKeyType.Set]: 'text-violet-500',
  [RedisKeyType.SortedSet]: 'text-amber-500',
  [RedisKeyType.Vector]: 'text-fuchsia-500',
  [RedisKeyType.Stream]: 'text-orange-500',
  [RedisKeyType.Bitmap]: 'text-cyan-500',
  [RedisKeyType.Bitfield]: 'text-indigo-500',
  [RedisKeyType.Geo]: 'text-rose-500',
  [RedisKeyType.Json]: 'text-lime-500',
  [RedisKeyType.Probabilistic]: 'text-red-500',
  [RedisKeyType.TimeSeries]: 'text-teal-500',
};

const GROUP_OPEN_ICON = 'material-icon-theme:folder-database-open';
const GROUP_CLOSED_ICON = 'material-icon-theme:folder-database';

export function normalizeRedisKeyType(type: string): RedisKeyType | undefined {
  return redisKeyTypeAliasMap[type as RedisRawKeyType];
}

export function getRedisKeyIcon(type: string) {
  const normalizedType = normalizeRedisKeyType(type);

  return normalizedType
    ? dataTypeIconMap[normalizedType]
    : 'hugeicons:database-02';
}

export function getRedisKeyIconClass(type: string) {
  const normalizedType = normalizeRedisKeyType(type);

  return normalizedType
    ? (dataTypeIconClassMap[normalizedType] ?? 'text-primary')
    : 'text-primary';
}

export const GROUP_NODE_PREFIX = 'redis-group:';
export const KEY_NODE_PREFIX = 'redis-key:';
export const MORE_NODE_PREFIX = 'redis-more:';
const EMPTY_SEGMENT_LABEL = '(empty)';

export const getGroupNodeId = (path: string) => `${GROUP_NODE_PREFIX}${path}`;
export const getKeyNodeId = (key: string) => `${KEY_NODE_PREFIX}${key}`;
export const getMoreNodeId = (listingId: string) =>
  `${MORE_NODE_PREFIX}${listingId}`;

type RedisFileNode = FileNode<RedisTreeNodeData>;
type RedisNodeMap = Record<string, RedisFileNode>;

/*
 * Sorting happens here, not in FileTree: Redis pages arrive one by one, and
 * rows already on screen keep their page while more load (see sortRedisRows).
 */
const formatCount = (value: number) => value.toLocaleString('en-US');

const createKeyNode = (
  item: RedisKeyListItem,
  parentId: string | null,
  depth: number,
  name: string
): RedisFileNode => ({
  id: getKeyNodeId(item.key),
  parentId,
  name: name || item.key,
  type: 'file',
  depth,
  iconOpen: getRedisKeyIcon(item.type),
  iconClose: getRedisKeyIcon(item.type),
  iconClass: getRedisKeyIconClass(item.type),
  data: {
    kind: 'key',
    redisKey: item.key,
    keyType: normalizeRedisKeyType(item.type),
    ttl: item.ttl,
    memoryUsage: item.memoryUsage,
    memoryUsageHuman: item.memoryUsageHuman,
  },
});

const createGroupNode = (
  path: string,
  name: string,
  parentId: string | null,
  depth: number,
  keyCount: number,
  keyCountComplete: boolean
): RedisFileNode => ({
  id: getGroupNodeId(path),
  parentId,
  name: name || EMPTY_SEGMENT_LABEL,
  type: 'folder',
  depth,
  iconOpen: GROUP_OPEN_ICON,
  iconClose: GROUP_CLOSED_ICON,
  children: [],
  data: {
    kind: 'group',
    keyCount,
    keyCountComplete,
  },
});

/**
 * `idle` means the next page loads as soon as the row is on screen (this is
 * also how a folder starts loading when it is expanded). Only `paused` and
 * `error` wait for a click.
 */
const getMoreLoadState = (
  listing: RedisKeyListing | undefined
): RedisMoreLoadState => {
  if (listing?.loading) {
    return 'loading';
  }

  if (listing?.error) {
    return 'error';
  }

  return listing?.paused ? 'paused' : 'idle';
};

const getMoreLabel = (
  state: RedisMoreLoadState,
  listing: RedisKeyListing | undefined,
  totalKeys: number | null,
  kind: RedisListingKind
) => {
  const progress =
    listing && listing.scanned > 0 && totalKeys
      ? ` (scanned ${formatCount(Math.min(listing.scanned, totalKeys))} of ${formatCount(totalKeys)})`
      : '';

  if (state === 'error') {
    return 'Failed to load keys. Click to retry';
  }

  if (state === 'paused') {
    return kind === 'search'
      ? `No new matches yet${progress}. Click to keep searching`
      : `Nothing new yet${progress}. Click to keep scanning`;
  }

  if (!listing?.started) {
    return kind === 'search' ? 'Searching…' : 'Loading…';
  }

  return kind === 'search'
    ? `Searching more${progress}…`
    : `Loading more${progress}…`;
};

/** The last row of a listing that is not finished; loads its next page. */
const createMoreNode = (
  listingId: string,
  listing: RedisKeyListing | undefined,
  parentId: string | null,
  depth: number,
  totalKeys: number | null,
  kind: RedisListingKind
): RedisFileNode => {
  const loadState = getMoreLoadState(listing);
  const isWaitingForClick = loadState === 'paused' || loadState === 'error';
  const icon =
    loadState === 'error'
      ? 'hugeicons:alert-circle'
      : loadState === 'paused'
        ? 'hugeicons:more-horizontal'
        : 'hugeicons:loading-03';

  return {
    id: getMoreNodeId(listingId),
    parentId,
    name: getMoreLabel(loadState, listing, totalKeys, kind),
    type: 'file',
    depth,
    iconOpen: icon,
    iconClose: icon,
    iconClass: isWaitingForClick
      ? loadState === 'error'
        ? 'text-destructive'
        : 'text-muted-foreground'
      : 'animate-spin text-muted-foreground',
    // Stays the last row of its list whatever the sort
    sortPinned: 'end',
    data: {
      kind: 'more',
      listingId,
      loadState,
    },
  };
};

const needsMoreNode = (listing: RedisKeyListing | undefined) =>
  !listing || !listing.done;

/**
 * Lazy tree: the root listing and every expanded folder's own listing.
 * A folder that was never expanded only gets a placeholder child, which
 * shows as "Loading…" the moment it opens.
 */
export function buildLazyRedisTree(
  listings: Map<string, RedisKeyListing>,
  rootListingId: string,
  totalKeys: number | null,
  sort: TreeSortOptions | null = null
): RedisNodeMap {
  const nodes: RedisNodeMap = {};

  const addListing = (
    listingId: string,
    listing: RedisKeyListing | undefined,
    parentId: string | null,
    depth: number
  ): string[] => {
    const children: string[] = [];

    if (listing) {
      // depth 0 is the root list, which is level 1 of the sort
      const rows = orderListingRows(
        listing,
        getRedisLevelSort(sort, depth + 1)
      );

      for (const row of rows) {
        if (row.kind === 'key') {
          const item = listing.keys.get(row.id);

          if (!item) {
            continue;
          }

          const keyNode = createKeyNode(item, parentId, depth, row.name);
          nodes[keyNode.id] = keyNode;
          children.push(keyNode.id);
          continue;
        }

        const path = row.id;
        const folder = listing.folders.get(path);

        if (!folder) {
          continue;
        }

        const groupNode = createGroupNode(
          path,
          folder.name,
          parentId,
          depth,
          folder.keyCount,
          listing.done
        );
        nodes[groupNode.id] = groupNode;
        children.push(groupNode.id);

        const childListingId = folderListingId(path);
        groupNode.children = addListing(
          childListingId,
          listings.get(childListingId),
          groupNode.id,
          depth + 1
        );
      }
    }

    if (needsMoreNode(listing)) {
      const moreNode = createMoreNode(
        listingId,
        listing,
        parentId,
        depth,
        totalKeys,
        'tree'
      );
      nodes[moreNode.id] = moreNode;
      children.push(moreNode.id);
    }

    return children;
  };

  addListing(rootListingId, listings.get(rootListingId), null, 0);

  return nodes;
}

interface SearchTreeFolder {
  path: string;
  name: string;
  depth: number;
  keyCount: number;
  /** Earliest page that brought a match into this folder. */
  page: number;
  folders: Map<string, SearchTreeFolder>;
  keys: RedisKeyListItem[];
}

/**
 * Tree of search matches. Every folder here comes from the matches
 * themselves, so it is complete for what was found and needs no lazy load.
 * Empty segments are kept (`a::b` sits in folder `a` > `(empty)`) so a folder
 * path always equals the real key prefix.
 */
export function buildSearchRedisTree(
  listing: RedisKeyListing | undefined,
  listingId: string,
  totalKeys: number | null,
  delimiter = REDIS_KEY_DELIMITER,
  sort: TreeSortOptions | null = null
): RedisNodeMap {
  const nodes: RedisNodeMap = {};
  const root: SearchTreeFolder = {
    path: '',
    name: '',
    depth: -1,
    keyCount: 0,
    page: 0,
    folders: new Map(),
    keys: [],
  };

  for (const key of listing?.keyOrder ?? []) {
    const item = listing?.keys.get(key);

    if (!item) {
      continue;
    }

    const segments = key.split(delimiter);
    const page = listing?.keyPage.get(key) ?? 0;
    let folder = root;

    for (let index = 0; index < segments.length - 1; index += 1) {
      const path = segments.slice(0, index + 1).join(delimiter);
      let child = folder.folders.get(path);

      if (!child) {
        child = {
          path,
          name: segments[index],
          depth: index,
          keyCount: 0,
          page,
          folders: new Map(),
          keys: [],
        };
        folder.folders.set(path, child);
      }

      child.keyCount += 1;
      child.page = Math.min(child.page, page);
      folder = child;
    }

    folder.keys.push(item);
  }

  const complete = !!listing?.done;
  const getKeyName = (key: string) => {
    const segments = key.split(delimiter);
    return segments[segments.length - 1] ?? '';
  };

  const orderFolder = (
    folder: SearchTreeFolder,
    level: number
  ): RedisSortableRow[] => {
    const rows: RedisSortableRow[] = [];

    for (const child of folder.folders.values()) {
      rows.push({
        kind: 'folder',
        id: child.path,
        name: child.name,
        page: child.page,
      });
    }

    for (const item of folder.keys) {
      rows.push({
        kind: 'key',
        id: item.key,
        name: getKeyName(item.key),
        page: listing?.keyPage.get(item.key) ?? 0,
      });
    }

    const levelSort = getRedisLevelSort(sort, level);

    // Matches arrive in key order, folders by their first match: keep that
    if (levelSort.order === 'asc' && levelSort.foldersFirst) {
      return rows;
    }

    return sortRedisRows(rows, levelSort, complete);
  };

  const emit = (folder: SearchTreeFolder, parentId: string | null) => {
    const children: string[] = [];
    const depth = folder.depth + 1;
    const keysById = new Map(folder.keys.map(item => [item.key, item]));

    for (const row of orderFolder(folder, depth + 1)) {
      if (row.kind === 'key') {
        const item = keysById.get(row.id);

        if (!item) {
          continue;
        }

        const keyNode = createKeyNode(item, parentId, depth, row.name);
        nodes[keyNode.id] = keyNode;
        children.push(keyNode.id);
        continue;
      }

      const child = folder.folders.get(row.id);

      if (!child) {
        continue;
      }

      const groupNode = createGroupNode(
        child.path,
        child.name,
        parentId,
        depth,
        child.keyCount,
        complete
      );
      nodes[groupNode.id] = groupNode;
      children.push(groupNode.id);
      groupNode.children = emit(child, groupNode.id);
    }

    return children;
  };

  emit(root, null);

  if (needsMoreNode(listing)) {
    const moreNode = createMoreNode(
      listingId,
      listing,
      null,
      0,
      totalKeys,
      'search'
    );
    nodes[moreNode.id] = moreNode;
  }

  return nodes;
}

/** List view: full key names, one row each, plus the "load more" row. */
export function buildFlatRedisList(
  listing: RedisKeyListing | undefined,
  listingId: string,
  totalKeys: number | null,
  kind: RedisListingKind,
  sort: TreeSortOptions | null = null
): RedisNodeMap {
  const nodes: RedisNodeMap = {};
  const levelSort = getRedisLevelSort(sort, 1);
  let keys = listing?.keyOrder ?? [];

  if (listing && levelSort.order === 'desc') {
    keys = sortRedisRows(
      keys.map(key => ({
        kind: 'key' as const,
        id: key,
        name: key,
        page: listing.keyPage.get(key) ?? 0,
      })),
      levelSort,
      listing.done
    ).map(row => row.id);
  }

  for (const key of keys) {
    const item = listing?.keys.get(key);

    if (!item) {
      continue;
    }

    const keyNode = createKeyNode(item, null, -1, item.key);
    nodes[keyNode.id] = keyNode;
  }

  if (needsMoreNode(listing)) {
    const moreNode = createMoreNode(
      listingId,
      listing,
      null,
      -1,
      totalKeys,
      kind
    );
    nodes[moreNode.id] = moreNode;
  }

  return nodes;
}

export interface UseRedisTreeDataSource {
  kind: ComputedRef<RedisListingKind>;
  version: Ref<number>;
  activeListingId: ComputedRef<string>;
  totalKeys: Ref<number | null>;
  getListings: () => Map<string, RedisKeyListing>;
}

/**
 * Node maps for the tree and list views, built from the lazy listings.
 * Only the view on screen is built. The maps are marked raw: the tree only
 * needs a new map per change, not deep reactivity on thousands of nodes.
 */
export function useRedisTreeData(
  source: UseRedisTreeDataSource,
  viewMode: Ref<RedisBrowserViewMode>,
  sort: Ref<TreeSortOptions | null | undefined> = ref(null)
) {
  const nodeMap = computed<RedisNodeMap>(() => {
    void source.version.value;
    const listings = source.getListings();
    const listingId = source.activeListingId.value;
    const listing = listings.get(listingId);
    const totalKeys = source.totalKeys.value;
    const sortOptions = sort.value ?? null;

    if (viewMode.value === RedisBrowserViewMode.List) {
      return markRaw(
        buildFlatRedisList(
          listing,
          listingId,
          totalKeys,
          source.kind.value,
          sortOptions
        )
      );
    }

    if (source.kind.value === 'search') {
      return markRaw(
        buildSearchRedisTree(
          listing,
          listingId,
          totalKeys,
          REDIS_KEY_DELIMITER,
          sortOptions
        )
      );
    }

    return markRaw(
      buildLazyRedisTree(listings, listingId, totalKeys, sortOptions)
    );
  });

  const isTreeView = computed(
    () => viewMode.value !== RedisBrowserViewMode.List
  );

  const emptyNodes: RedisNodeMap = markRaw({});

  const visibleKeyCount = computed(() => {
    void source.version.value;
    const listings = source.getListings();
    let count = 0;

    listings.forEach(listing => {
      count += listing.keys.size;
    });

    return count;
  });

  const hasRows = computed(() =>
    Object.values(nodeMap.value).some(node => node.data?.kind !== 'more')
  );

  return {
    fileTreeData: computed(() =>
      isTreeView.value ? nodeMap.value : emptyNodes
    ),
    flatFileTreeData: computed(() =>
      isTreeView.value ? emptyNodes : nodeMap.value
    ),
    visibleKeyCount,
    hasRows,
  };
}
