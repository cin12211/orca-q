import { describe, expect, it, vi } from 'vitest';
import {
  clampKeyPageSize,
  scanRedisKeyPage,
  type RedisScanClient,
} from '~/server/infrastructure/nosql/redis/redis-key-scan';

const createClient = (
  batches: Array<{ cursor: string | number; keys: string[] }>
) => {
  const scan = vi.fn<RedisScanClient['scan']>();

  batches.forEach(batch => scan.mockResolvedValueOnce(batch));

  return { client: { scan } satisfies RedisScanClient, scan };
};

describe('scanRedisKeyPage', () => {
  it('stops once the page is full and returns the cursor to continue from', async () => {
    const { client, scan } = createClient([
      { cursor: 5, keys: ['a', 'b'] },
      { cursor: 9, keys: ['c', 'd'] },
      { cursor: 0, keys: ['e'] },
    ]);

    const page = await scanRedisKeyPage(client, {
      match: '*',
      pageSize: 3,
    });

    expect(scan).toHaveBeenCalledTimes(2);
    expect(page).toEqual(
      expect.objectContaining({
        cursor: '9',
        done: false,
        // The second batch is kept whole even though it overfills the page:
        // SCAN can only resume from the cursor, so cutting it loses keys.
        keys: ['a', 'b', 'c', 'd'],
        scanned: 4,
      })
    );
  });

  it('starts from the given cursor and reports done at the end of the keyspace', async () => {
    const { client, scan } = createClient([{ cursor: '0', keys: ['x'] }]);

    const page = await scanRedisKeyPage(client, {
      cursor: '77',
      match: 'user:*',
      pageSize: 100,
      scanCount: 250,
    });

    expect(scan).toHaveBeenCalledWith('77', { MATCH: 'user:*', COUNT: 250 });
    expect(page.done).toBe(true);
    expect(page.cursor).toBe('0');
  });

  it('starts SCAN COUNT at about a page and grows it while rounds bring little', async () => {
    const { client, scan } = createClient([
      { cursor: 1, keys: [] },
      { cursor: 2, keys: ['a'] },
      { cursor: 3, keys: [] },
      { cursor: 0, keys: [] },
    ]);

    await scanRedisKeyPage(client, { match: '*a*', pageSize: 200 });

    expect(scan.mock.calls.map(call => call[1].COUNT)).toEqual([
      200, 800, 3200, 10000,
    ]);
  });

  it('keeps SCAN COUNT steady while a dense listing fills the page', async () => {
    const { client, scan } = createClient([
      { cursor: 1, keys: Array.from({ length: 150 }, (_, i) => `k${i}`) },
      { cursor: 0, keys: Array.from({ length: 150 }, (_, i) => `m${i}`) },
    ]);

    await scanRedisKeyPage(client, { match: '*', pageSize: 200 });

    expect(scan.mock.calls.map(call => call[1].COUNT)).toEqual([200, 200]);
  });

  it('keeps scanning through empty batches of a sparse match', async () => {
    const { client, scan } = createClient([
      { cursor: 1, keys: [] },
      { cursor: 2, keys: [] },
      { cursor: 0, keys: ['hit'] },
    ]);

    const page = await scanRedisKeyPage(client, {
      match: '*hit*',
      pageSize: 10,
    });

    expect(scan).toHaveBeenCalledTimes(3);
    expect(page.keys).toEqual(['hit']);
    expect(page.done).toBe(true);
  });

  it('returns what it found when the time budget runs out', async () => {
    const { client, scan } = createClient([
      { cursor: 1, keys: [] },
      { cursor: 2, keys: ['late'] },
    ]);
    let clock = 0;

    const page = await scanRedisKeyPage(client, {
      match: '*',
      pageSize: 10,
      timeBudgetMs: 100,
      now: () => {
        clock += 60;
        return clock;
      },
    });

    expect(scan).toHaveBeenCalledTimes(2);
    expect(page.cursor).toBe('2');
    expect(page.done).toBe(false);
    expect(page.keys).toEqual(['late']);
  });

  it('stops before the next SCAN round once the request is cancelled', async () => {
    const { client, scan } = createClient([]);
    let aborted = false;
    scan.mockImplementationOnce(async () => {
      aborted = true;
      return { cursor: 1, keys: ['a'] };
    });

    const page = await scanRedisKeyPage(client, {
      match: '*',
      pageSize: 10,
      isAborted: () => aborted,
    });

    expect(scan).toHaveBeenCalledTimes(1);
    expect(page.aborted).toBe(true);
    expect(page.done).toBe(false);
  });

  it('removes keys SCAN repeats within a page', async () => {
    const { client } = createClient([
      { cursor: 3, keys: ['a', 'b'] },
      { cursor: 0, keys: ['b', 'c'] },
    ]);

    const page = await scanRedisKeyPage(client, { match: '*', pageSize: 10 });

    expect(page.keys).toEqual(['a', 'b', 'c']);
  });

  it('groups a tree page into direct keys and folders, counting folders as entries', async () => {
    const { client, scan } = createClient([
      { cursor: 4, keys: ['app:1', 'app:cache:1', 'app:cache:2'] },
      { cursor: 0, keys: ['app:jobs:1'] },
    ]);

    const page = await scanRedisKeyPage(client, {
      match: 'app:*',
      pageSize: 2,
      groupPrefix: 'app:',
    });

    // app:1 + folder app:cache = 2 entries: the page is full after one round.
    expect(scan).toHaveBeenCalledTimes(1);
    expect(page.keys).toEqual(['app:1']);
    expect([...page.folders]).toEqual([['app:cache', 2]]);
    expect(page.scanned).toBe(3);
  });
});

describe('clampKeyPageSize', () => {
  it('keeps page sizes in a safe range', () => {
    expect(clampKeyPageSize()).toBe(500);
    expect(clampKeyPageSize(Number.NaN)).toBe(500);
    expect(clampKeyPageSize(1)).toBe(50);
    expect(clampKeyPageSize(99_999)).toBe(2000);
    expect(clampKeyPageSize(321.7)).toBe(321);
  });
});
