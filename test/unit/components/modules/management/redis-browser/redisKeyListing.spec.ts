import { describe, expect, it } from 'vitest';
import {
  buildFlatRedisList,
  buildLazyRedisTree,
  buildSearchRedisTree,
  getGroupNodeId,
  getKeyNodeId,
  getMoreNodeId,
} from '~/components/modules/management/redis-browser/hooks/useRedisTreeData';
import {
  createListing,
  folderListingId,
  isFolderListingId,
  mergeRedisKeyPage,
  removeKeysFromListing,
  ROOT_LISTING_ID,
  SEARCH_LISTING_ID,
  type RedisKeyListing,
} from '~/components/modules/management/redis-browser/utils/redisKeyListing';
import type {
  RedisKeyFolderItem,
  RedisKeyListItem,
} from '~/core/types/redis-workspace.types';

const key = (name: string, type = 'string'): RedisKeyListItem => ({
  key: name,
  type,
  ttl: -1,
  memoryUsage: null,
  memoryUsageHuman: null,
});

const folder = (
  path: string,
  keyCount: number,
  prefix = ''
): RedisKeyFolderItem => ({
  path,
  name: path.slice(prefix.length),
  keyCount,
});

const page = (
  keys: string[],
  folders: RedisKeyFolderItem[] = [],
  options: { cursor?: string; done?: boolean; scanned?: number } = {}
) => ({
  cursor: options.cursor ?? '0',
  done: options.done ?? true,
  keys: keys.map(name => key(name)),
  folders,
  scanned: options.scanned ?? keys.length,
});

describe('mergeRedisKeyPage', () => {
  it('appends each page sorted, without moving rows already shown', () => {
    const listing = createListing(ROOT_LISTING_ID);

    const firstAdded = mergeRedisKeyPage(
      listing,
      page(['key:9', 'key:10'], [], { cursor: '5', done: false })
    );
    expect(firstAdded).toBe(2);
    expect(listing.keyOrder).toEqual(['key:9', 'key:10']);
    expect(listing.started).toBe(true);
    expect(listing.done).toBe(false);
    expect(listing.cursor).toBe('5');

    mergeRedisKeyPage(
      listing,
      page(['key:1'], [], { cursor: '8', done: false })
    );
    expect(listing.keyOrder).toEqual(['key:9', 'key:10', 'key:1']);

    // Once the scan is complete the whole listing is sorted (numeric aware).
    mergeRedisKeyPage(listing, page(['key:2']));
    expect(listing.keyOrder).toEqual(['key:1', 'key:2', 'key:9', 'key:10']);
    expect(listing.scanned).toBe(4);
  });

  it('ignores keys SCAN returns twice and adds up folder counts', () => {
    const listing = createListing(ROOT_LISTING_ID);

    mergeRedisKeyPage(
      listing,
      page(['a'], [folder('user', 3)], { cursor: '1', done: false })
    );
    const added = mergeRedisKeyPage(
      listing,
      page(['a'], [folder('user', 2)], { cursor: '2', done: false })
    );

    expect(added).toBe(0);
    expect(listing.keyOrder).toEqual(['a']);
    expect(listing.folders.get('user')?.keyCount).toBe(5);
    expect(listing.folderOrder).toEqual(['user']);
  });
});

describe('removeKeysFromListing', () => {
  it('drops deleted keys and lowers the counts of the folders holding them', () => {
    const listing = createListing(ROOT_LISTING_ID);
    mergeRedisKeyPage(
      listing,
      page(['solo'], [folder('user', 3), folder('cache', 1)])
    );

    const result = removeKeysFromListing(listing, [
      'solo',
      'user:1',
      'user:2:x',
      'cache:only',
    ]);

    expect(result.changed).toBe(true);
    expect(listing.keyOrder).toEqual([]);
    expect(listing.folders.get('user')?.keyCount).toBe(1);
    // The scan is complete, so an emptied folder is gone from Redis too.
    expect(result.removedFolders).toEqual(['cache']);
    expect(listing.folderOrder).toEqual(['user']);
  });

  it('keeps an emptied folder while the listing is still scanning', () => {
    const listing = createListing(ROOT_LISTING_ID);
    mergeRedisKeyPage(
      listing,
      page([], [folder('cache', 1)], { cursor: '4', done: false })
    );

    const result = removeKeysFromListing(listing, ['cache:1']);

    expect(result.removedFolders).toEqual([]);
    expect(listing.folders.get('cache')?.keyCount).toBe(0);
  });

  it('reports no change for keys the listing never had', () => {
    const listing = createListing(ROOT_LISTING_ID);
    mergeRedisKeyPage(listing, page(['a']));

    expect(removeKeysFromListing(listing, ['b']).changed).toBe(false);
  });
});

describe('listing ids', () => {
  it('names folder listings by path, empty segments included', () => {
    expect(folderListingId('a:b')).toBe('folder:a:b');
    expect(folderListingId('')).toBe('folder:');
    expect(isFolderListingId('folder:')).toBe(true);
    expect(isFolderListingId(ROOT_LISTING_ID)).toBe(false);
  });
});

const listingsOf = (...entries: RedisKeyListing[]) =>
  new Map(entries.map(entry => [entry.id, entry]));

describe('buildLazyRedisTree', () => {
  it('shows a closed folder with a placeholder child until it is opened', () => {
    const root = createListing(ROOT_LISTING_ID);
    mergeRedisKeyPage(root, page(['standalone'], [folder('user', 2)]));

    const nodes = buildLazyRedisTree(listingsOf(root), ROOT_LISTING_ID, 3);
    const userNode = nodes[getGroupNodeId('user')];

    expect(userNode).toEqual(
      expect.objectContaining({
        name: 'user',
        type: 'folder',
        parentId: null,
        data: expect.objectContaining({
          kind: 'group',
          keyCount: 2,
          keyCountComplete: true,
        }),
      })
    );
    // Its only child is the row that starts loading the folder when shown.
    expect(userNode.children).toEqual([getMoreNodeId(folderListingId('user'))]);
    expect(nodes[getMoreNodeId(folderListingId('user'))].data).toEqual(
      expect.objectContaining({ kind: 'more', loadState: 'idle' })
    );
    expect(nodes[getKeyNodeId('standalone')].name).toBe('standalone');
    // The root listing is complete, so it has no "load more" row.
    expect(nodes[getMoreNodeId(ROOT_LISTING_ID)]).toBeUndefined();
  });

  it('nests a loaded folder and marks counts as partial while scanning', () => {
    const root = createListing(ROOT_LISTING_ID);
    mergeRedisKeyPage(
      root,
      page([], [folder('user', 2)], { cursor: '3', done: false })
    );
    const user = createListing(folderListingId('user'), 'user:');
    mergeRedisKeyPage(user, page(['user:1', 'user:2']));

    const nodes = buildLazyRedisTree(
      listingsOf(root, user),
      ROOT_LISTING_ID,
      10
    );
    const userNode = nodes[getGroupNodeId('user')];

    expect(userNode.data?.keyCountComplete).toBe(false);
    expect(userNode.children).toEqual([
      getKeyNodeId('user:1'),
      getKeyNodeId('user:2'),
    ]);
    expect(nodes[getKeyNodeId('user:1')]).toEqual(
      expect.objectContaining({ name: '1', depth: 1, parentId: userNode.id })
    );
    expect(nodes[getMoreNodeId(ROOT_LISTING_ID)].data).toEqual(
      expect.objectContaining({ kind: 'more', loadState: 'idle' })
    );
  });

  it('keeps a key and a folder with the same name apart', () => {
    const root = createListing(ROOT_LISTING_ID);
    mergeRedisKeyPage(root, page(['user'], [folder('user', 1)]));

    const nodes = buildLazyRedisTree(listingsOf(root), ROOT_LISTING_ID, 2);

    expect(nodes[getKeyNodeId('user')].type).toBe('file');
    expect(nodes[getGroupNodeId('user')].type).toBe('folder');
  });

  it('shows paused and failed listings as rows to click', () => {
    const root = createListing(ROOT_LISTING_ID);
    mergeRedisKeyPage(root, page([], [], { cursor: '9', done: false }));
    root.paused = true;

    let nodes = buildLazyRedisTree(listingsOf(root), ROOT_LISTING_ID, 100);
    expect(nodes[getMoreNodeId(ROOT_LISTING_ID)].data?.loadState).toBe(
      'paused'
    );

    root.paused = false;
    root.error = 'boom';
    nodes = buildLazyRedisTree(listingsOf(root), ROOT_LISTING_ID, 100);
    expect(nodes[getMoreNodeId(ROOT_LISTING_ID)]).toEqual(
      expect.objectContaining({
        name: 'Failed to load keys. Click to retry',
        data: expect.objectContaining({ loadState: 'error' }),
      })
    );
  });
});

describe('buildSearchRedisTree', () => {
  it('builds folders from the matches, keeping empty segments', () => {
    const search = createListing(SEARCH_LISTING_ID);
    mergeRedisKeyPage(search, page(['app::x', 'app:user:1', 'plain']));

    const nodes = buildSearchRedisTree(search, SEARCH_LISTING_ID, 3);

    expect(nodes[getGroupNodeId('app')].data?.keyCount).toBe(2);
    expect(nodes[getGroupNodeId('app:')].name).toBe('(empty)');
    expect(nodes[getKeyNodeId('app::x')]).toEqual(
      expect.objectContaining({
        name: 'x',
        parentId: getGroupNodeId('app:'),
        depth: 2,
      })
    );
    expect(nodes[getKeyNodeId('plain')].parentId).toBeNull();
    expect(nodes[getMoreNodeId(SEARCH_LISTING_ID)]).toBeUndefined();
  });
});

describe('buildFlatRedisList', () => {
  it('lists full key names and a "load more" row while scanning', () => {
    const flat = createListing('flat');
    mergeRedisKeyPage(
      flat,
      page(['user:1', 'user:2'], [], { cursor: '7', done: false })
    );

    const nodes = buildFlatRedisList(flat, 'flat', 10, 'flat');

    expect(Object.keys(nodes)).toEqual([
      getKeyNodeId('user:1'),
      getKeyNodeId('user:2'),
      getMoreNodeId('flat'),
    ]);
    expect(nodes[getKeyNodeId('user:1')].name).toBe('user:1');
    expect(nodes[getMoreNodeId('flat')].name).toBe(
      'Loading more (scanned 2 of 10)…'
    );
  });
});

describe('sorting the Redis key tree', () => {
  const rootChildren = (nodes: ReturnType<typeof buildLazyRedisTree>) =>
    Object.values(nodes)
      .filter(node => node.parentId === null)
      .map(node => node.id);

  const loadedRoot = () => {
    const root = createListing(ROOT_LISTING_ID);
    mergeRedisKeyPage(
      root,
      page(['b', 'a'], [folder('user', 1), folder('app', 1)])
    );
    return root;
  };

  it('keeps folders first and A to Z by default', () => {
    const nodes = buildLazyRedisTree(
      listingsOf(loadedRoot()),
      ROOT_LISTING_ID,
      4
    );

    expect(rootChildren(nodes)).toEqual([
      getGroupNodeId('app'),
      getGroupNodeId('user'),
      getKeyNodeId('a'),
      getKeyNodeId('b'),
    ]);
  });

  it('sorts Z to A, with or without folders first', () => {
    const listings = listingsOf(loadedRoot());

    expect(
      rootChildren(
        buildLazyRedisTree(listings, ROOT_LISTING_ID, 4, {
          order: 'desc',
          foldersFirst: true,
          depth: null,
        })
      )
    ).toEqual([
      getGroupNodeId('user'),
      getGroupNodeId('app'),
      getKeyNodeId('b'),
      getKeyNodeId('a'),
    ]);

    expect(
      rootChildren(
        buildLazyRedisTree(listings, ROOT_LISTING_ID, 4, {
          order: 'desc',
          foldersFirst: false,
          depth: null,
        })
      )
    ).toEqual([
      getGroupNodeId('user'),
      getKeyNodeId('b'),
      getGroupNodeId('app'),
      getKeyNodeId('a'),
    ]);
  });

  it('applies the chosen sort only down to its depth', () => {
    const root = loadedRoot();
    const user = createListing(folderListingId('user'), 'user:');
    mergeRedisKeyPage(user, page(['user:1', 'user:2']));

    const nodes = buildLazyRedisTree(
      listingsOf(root, user),
      ROOT_LISTING_ID,
      4,
      {
        order: 'desc',
        foldersFirst: true,
        depth: 1,
      }
    );

    expect(rootChildren(nodes)[0]).toBe(getGroupNodeId('user'));
    // Level 2 is past the depth, so it keeps the default A to Z
    expect(nodes[getGroupNodeId('user')].children).toEqual([
      getKeyNodeId('user:1'),
      getKeyNodeId('user:2'),
    ]);
  });

  it('does not move rows already shown while more pages load', () => {
    const root = createListing(ROOT_LISTING_ID);
    const desc = { order: 'desc', foldersFirst: true, depth: null } as const;
    mergeRedisKeyPage(root, page(['b', 'd'], [], { cursor: '1', done: false }));

    let nodes = buildLazyRedisTree(listingsOf(root), ROOT_LISTING_ID, 4, desc);
    expect(rootChildren(nodes)).toEqual([
      getKeyNodeId('d'),
      getKeyNodeId('b'),
      getMoreNodeId(ROOT_LISTING_ID),
    ]);

    mergeRedisKeyPage(root, page(['c', 'a'], [], { cursor: '2', done: false }));
    nodes = buildLazyRedisTree(listingsOf(root), ROOT_LISTING_ID, 4, desc);
    // The second page goes under the first, sorted inside itself
    expect(rootChildren(nodes)).toEqual([
      getKeyNodeId('d'),
      getKeyNodeId('b'),
      getKeyNodeId('c'),
      getKeyNodeId('a'),
      getMoreNodeId(ROOT_LISTING_ID),
    ]);

    mergeRedisKeyPage(root, page([], [], { done: true }));
    nodes = buildLazyRedisTree(listingsOf(root), ROOT_LISTING_ID, 4, desc);
    // Once the scan is done the whole list is sorted
    expect(rootChildren(nodes)).toEqual([
      getKeyNodeId('d'),
      getKeyNodeId('c'),
      getKeyNodeId('b'),
      getKeyNodeId('a'),
    ]);
  });

  it('sorts search matches and the flat list Z to A', () => {
    const desc = { order: 'desc', foldersFirst: true, depth: null } as const;
    const search = createListing(SEARCH_LISTING_ID);
    mergeRedisKeyPage(search, page(['app:1', 'app:2', 'zed', 'box']));

    const searchNodes = buildSearchRedisTree(
      search,
      SEARCH_LISTING_ID,
      4,
      ':',
      desc
    );
    expect(rootChildren(searchNodes)).toEqual([
      getGroupNodeId('app'),
      getKeyNodeId('zed'),
      getKeyNodeId('box'),
    ]);
    expect(searchNodes[getGroupNodeId('app')].children).toEqual([
      getKeyNodeId('app:2'),
      getKeyNodeId('app:1'),
    ]);

    const flat = createListing('flat');
    mergeRedisKeyPage(flat, page(['b', 'c', 'a']));
    expect(
      Object.keys(buildFlatRedisList(flat, 'flat', 3, 'flat', desc))
    ).toEqual([getKeyNodeId('c'), getKeyNodeId('b'), getKeyNodeId('a')]);
  });
});
