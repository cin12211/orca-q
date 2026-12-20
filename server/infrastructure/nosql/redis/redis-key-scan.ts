/**
 * Paged Redis key listing.
 *
 * The browser never loads the whole keyspace: it asks for one page at a time
 * (SCAN with a cursor), either flat (every matching key) or grouped by the
 * `:` delimiter so a folder only lists its direct keys and child folders.
 */
import {
  groupRedisKeys,
  REDIS_KEY_DELIMITER,
  type RedisKeyGroups,
} from '~/core/helpers/redis-key-pattern';

export {
  buildRedisPrefixPattern,
  buildRedisSearchPattern,
  escapeRedisGlob,
} from '~/core/helpers/redis-key-pattern';

export const DEFAULT_KEY_PAGE_SIZE = 500;
export const MIN_KEY_PAGE_SIZE = 50;
export const MAX_KEY_PAGE_SIZE = 2_000;
// SCAN COUNT starts at about one page and grows while rounds bring little
// (a folder whose keys sit in a few subfolders, or a sparse search), so a
// remote Redis needs few round trips either way. Batches are never split, so
// starting small keeps dense listings close to the page size.
export const DEFAULT_SCAN_COUNT = 1_000;
export const MIN_SCAN_COUNT = 100;
export const MAX_SCAN_COUNT = 10_000;
const SCAN_COUNT_GROWTH = 4;
// Upper bound for one page request. A sparse match on a huge keyspace can
// need many SCAN rounds; the page returns what it found so far with the cursor
// so the client can continue instead of the request hanging.
export const DEFAULT_SCAN_TIME_BUDGET_MS = 1_500;

export const clampKeyPageSize = (value?: number | null) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_KEY_PAGE_SIZE;
  }

  return Math.min(
    MAX_KEY_PAGE_SIZE,
    Math.max(MIN_KEY_PAGE_SIZE, Math.floor(value))
  );
};

export interface RedisScanClient {
  scan(
    cursor: string,
    options: { MATCH: string; COUNT: number }
  ): Promise<{ cursor: string | number; keys: string[] }>;
}

export interface ScanRedisKeyPageOptions {
  cursor?: string | null;
  match: string;
  pageSize: number;
  /** Group by delimiter below this prefix; omit for a flat page. */
  groupPrefix?: string | null;
  delimiter?: string;
  /** Fixed SCAN COUNT; by default it adapts (see MIN/MAX_SCAN_COUNT). */
  scanCount?: number;
  timeBudgetMs?: number;
  isAborted?: () => boolean;
  now?: () => number;
}

export interface RedisScanPage {
  cursor: string;
  done: boolean;
  /** Flat page: every matching key. Grouped page: direct keys only. */
  keys: string[];
  folders: Map<string, number>;
  /** Keys SCAN returned in this page (before grouping), for progress. */
  scanned: number;
  aborted: boolean;
}

/**
 * Runs SCAN rounds from `cursor` until the page is full, the keyspace ends,
 * the time budget runs out or the caller aborts.
 *
 * A SCAN batch is never split: Redis can only resume from a cursor, so every
 * key of the last batch is returned even if that overfills the page. (Cutting
 * a batch would silently skip the rest of it.) Keys repeated by SCAN during a
 * rehash are removed within the page; the client also de-duplicates across
 * pages.
 */
export async function scanRedisKeyPage(
  client: RedisScanClient,
  options: ScanRedisKeyPageOptions
): Promise<RedisScanPage> {
  const now = options.now ?? Date.now;
  const startedAt = now();
  let scanCount =
    options.scanCount ??
    Math.min(MAX_SCAN_COUNT, Math.max(MIN_SCAN_COUNT, options.pageSize));
  const timeBudgetMs = options.timeBudgetMs ?? DEFAULT_SCAN_TIME_BUDGET_MS;
  const grouped =
    options.groupPrefix !== undefined && options.groupPrefix !== null;
  const delimiter = options.delimiter ?? REDIS_KEY_DELIMITER;
  const seenKeys = new Set<string>();
  const groups: RedisKeyGroups = { directKeys: [], folders: new Map() };
  const flatKeys: string[] = [];
  let cursor = options.cursor || '0';
  let scanned = 0;
  let aborted = false;

  const entryCount = () =>
    grouped ? groups.directKeys.length + groups.folders.size : flatKeys.length;

  do {
    if (options.isAborted?.()) {
      aborted = true;
      break;
    }

    const result = await client.scan(cursor, {
      MATCH: options.match,
      COUNT: scanCount,
    });

    cursor = `${result.cursor}`;
    scanned += result.keys.length;

    const freshKeys: string[] = [];

    for (const key of result.keys) {
      if (seenKeys.has(key)) {
        continue;
      }

      seenKeys.add(key);
      freshKeys.push(key);
    }

    const entriesBefore = entryCount();

    if (grouped) {
      groupRedisKeys(freshKeys, options.groupPrefix ?? '', delimiter, groups);
    } else {
      flatKeys.push(...freshKeys);
    }

    const stillNeeded = options.pageSize - entriesBefore;

    if (
      options.scanCount === undefined &&
      entryCount() - entriesBefore < stillNeeded / 2
    ) {
      scanCount = Math.min(MAX_SCAN_COUNT, scanCount * SCAN_COUNT_GROWTH);
    }
  } while (
    cursor !== '0' &&
    entryCount() < options.pageSize &&
    now() - startedAt < timeBudgetMs
  );

  return {
    cursor,
    done: cursor === '0' && !aborted,
    keys: grouped ? groups.directKeys : flatKeys,
    folders: groups.folders,
    scanned,
    aborted,
  };
}
