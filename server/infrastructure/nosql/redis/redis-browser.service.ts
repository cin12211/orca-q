import type {
  RedisDatabaseOption,
  RedisKeyDetail,
  RedisKeyInfo,
  RedisKeyListItem,
  RedisKeyPageRequest,
  RedisKeyPageResponse,
  RedisKeyTableColumn,
  RedisKeyTableRow,
  RedisTableKind,
  RedisValueUpdatePayload,
} from '~/core/types/redis-workspace.types';
import {
  buildRedisPrefixPattern,
  buildRedisSearchPattern,
  clampKeyPageSize,
  DEFAULT_SCAN_COUNT,
  scanRedisKeyPage,
  type RedisScanClient,
} from './redis-key-scan';
import {
  createRedisRuntimeClient,
  parseRedisDatabaseIndex,
  type RedisRuntimeInput,
} from './redis.client';

export interface RedisBrowserInput extends RedisRuntimeInput {
  databaseIndex?: number;
}

type RedisClient = Awaited<
  ReturnType<typeof createRedisRuntimeClient>
>['client'];

const resolveDatabaseIndex = (input: RedisBrowserInput) => {
  if (
    typeof input.databaseIndex === 'number' &&
    Number.isFinite(input.databaseIndex)
  ) {
    return input.databaseIndex;
  }

  return parseRedisDatabaseIndex(input.database, input.url);
};

const formatBytes = (value: number | null) => {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }

  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let nextValue = value;
  let unitIndex = 0;

  while (nextValue >= 1024 && unitIndex < units.length - 1) {
    nextValue /= 1024;
    unitIndex += 1;
  }

  const digits = nextValue >= 10 || unitIndex === 0 ? 0 : 1;
  return `${nextValue.toFixed(digits)} ${units[unitIndex]}`;
};

const formatTtl = (ttl: number) => {
  if (ttl < 0) {
    return 'Persisted';
  }

  if (ttl < 60) {
    return `${ttl}s`;
  }

  if (ttl < 3600) {
    return `${Math.floor(ttl / 60)}m`;
  }

  if (ttl < 86400) {
    return `${Math.floor(ttl / 3600)}h`;
  }

  return `${Math.floor(ttl / 86400)}d`;
};

const safeCommand = async <T>(run: () => Promise<T>, fallback: T) => {
  try {
    return await run();
  } catch {
    return fallback;
  }
};

const parseInfoBlock = (raw: string) => {
  return raw
    .split('\n')
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#') && line.includes(':'))
    .reduce<Record<string, string>>((acc, line) => {
      const [key, ...rest] = line.split(':');
      acc[key] = rest.join(':');
      return acc;
    }, {});
};

const withSelectedDatabase = async <T>(
  input: RedisBrowserInput,
  run: (client: RedisClient) => Promise<T>
) => {
  const databaseIndex = resolveDatabaseIndex(input);
  const runtime = await createRedisRuntimeClient({
    ...input,
    database: `${databaseIndex}`,
  });

  try {
    await runtime.client.select(databaseIndex);

    return await run(runtime.client);
  } finally {
    await runtime.close();
  }
};

const readRedisValue = async (
  client: RedisClient,
  key: string,
  type: string
) => {
  switch (type) {
    case 'string':
      return await client.get(key);
    case 'hash':
      return await client.hGetAll(key);
    case 'list':
      return await client.lRange(key, 0, 199);
    case 'set':
      return await client.sMembers(key);
    case 'zset':
      return await client.zRangeWithScores(key, 0, 199);
    case 'stream':
      return await client.sendCommand([
        'XRANGE',
        key,
        '-',
        '+',
        'COUNT',
        '100',
      ]);
    default:
      return await client.get(key);
  }
};

const getRedisLength = async (
  client: RedisClient,
  key: string,
  type: string,
  value: unknown
) => {
  switch (type) {
    case 'string':
      return await safeCommand<number | null>(() => client.strLen(key), null);
    case 'hash':
      return await safeCommand<number | null>(
        () => client.hLen(key),
        value && typeof value === 'object' && !Array.isArray(value)
          ? Object.keys(value).length
          : null
      );
    case 'list':
      return await safeCommand<number | null>(
        () => client.lLen(key),
        Array.isArray(value) ? value.length : null
      );
    case 'set':
      return await safeCommand<number | null>(
        () => client.sCard(key),
        Array.isArray(value) ? value.length : null
      );
    case 'zset':
      return await safeCommand<number | null>(
        () => client.zCard(key),
        Array.isArray(value) ? value.length : null
      );
    default:
      return null;
  }
};

const getRedisEncoding = async (client: RedisClient, key: string) => {
  return await safeCommand(
    async () => String(await client.sendCommand(['OBJECT', 'ENCODING', key])),
    null
  );
};

const getRedisMemoryUsage = async (client: RedisClient, key: string) => {
  return await safeCommand<number | null>(async () => {
    // SAMPLES 0 examines every element instead of the Redis default of 5,
    // which badly undercounts memory for large hash/list/set/zset keys.
    // Safe here because this runs once per on-demand key open, not on a poll loop.
    const rawValue = await client.sendCommand([
      'MEMORY',
      'USAGE',
      key,
      'SAMPLES',
      '0',
    ]);
    return rawValue === null ? null : Number(rawValue);
  }, null);
};

const tryParseJsonString = (value: string | null) => {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmedValue = value.trim();

  if (!trimmedValue.startsWith('{') && !trimmedValue.startsWith('[')) {
    return null;
  }

  try {
    const parsed = JSON.parse(trimmedValue);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
};

const buildTablePreview = (
  type: string,
  value: unknown
): {
  tableKind: RedisTableKind;
  tableColumns: RedisKeyTableColumn[];
  tableRows: RedisKeyTableRow[];
} | null => {
  if (
    type === 'hash' &&
    value &&
    typeof value === 'object' &&
    !Array.isArray(value)
  ) {
    return {
      tableKind: 'hash',
      tableColumns: [
        { key: 'field', label: 'Field', editable: true },
        { key: 'value', label: 'Value', editable: true },
      ],
      tableRows: Object.entries(value as Record<string, string>).map(
        ([field, fieldValue], index) => ({
          id: `hash-${index}`,
          field,
          value: fieldValue,
        })
      ),
    };
  }

  if (type === 'list' && Array.isArray(value)) {
    return {
      tableKind: 'list',
      tableColumns: [
        { key: 'index', label: '#', type: 'number' },
        { key: 'value', label: 'Value', editable: true },
      ],
      tableRows: value.map((item, index) => ({
        id: `list-${index}`,
        index,
        value: String(item ?? ''),
      })),
    };
  }

  if (type === 'set' && Array.isArray(value)) {
    return {
      tableKind: 'set',
      tableColumns: [{ key: 'value', label: 'Member', editable: true }],
      tableRows: value.map((item, index) => ({
        id: `set-${index}`,
        value: String(item ?? ''),
      })),
    };
  }

  if (type === 'zset' && Array.isArray(value)) {
    return {
      tableKind: 'zset',
      tableColumns: [
        { key: 'value', label: 'Member', editable: true },
        { key: 'score', label: 'Score', editable: true, type: 'number' },
      ],
      tableRows: value.map((item, index) => ({
        id: `zset-${index}`,
        value: String((item as { value?: string }).value ?? ''),
        score: Number((item as { score?: number }).score ?? 0),
      })),
    };
  }

  return null;
};

const buildRedisKeyInfo = async (
  client: RedisClient,
  key: string,
  databaseIndex: number
): Promise<RedisKeyInfo> => {
  const type = await client.type(key);
  const [ttl, memoryUsage, encoding, length] = await Promise.all([
    client.ttl(key),
    getRedisMemoryUsage(client, key),
    getRedisEncoding(client, key),
    getRedisLength(client, key, type, undefined),
  ]);

  return {
    key,
    type,
    ttl,
    databaseIndex,
    editingSupported: type !== 'stream' && type !== 'none',
    memoryUsage,
    memoryUsageHuman: formatBytes(memoryUsage),
    length,
    encoding,
    ttlLabel: formatTtl(ttl),
  };
};

const buildRedisKeyDetail = async (
  client: RedisClient,
  key: string,
  databaseIndex: number
): Promise<RedisKeyDetail> => {
  const type = await client.type(key);
  const [ttl, value, memoryUsage, encoding] = await Promise.all([
    client.ttl(key),
    readRedisValue(client, key, type),
    getRedisMemoryUsage(client, key),
    getRedisEncoding(client, key),
  ]);
  const length = await getRedisLength(client, key, type, value);
  const jsonValue =
    type === 'string' ? tryParseJsonString(value as string | null) : null;
  const tablePreview = buildTablePreview(type, value);

  if (type === 'string') {
    return {
      key,
      type,
      ttl,
      databaseIndex,
      value: jsonValue ?? value,
      previewKind: jsonValue ? 'json' : 'text',
      editingSupported: true,
      memoryUsage,
      memoryUsageHuman: formatBytes(memoryUsage),
      length,
      encoding,
      ttlLabel: formatTtl(ttl),
      stringFormat: jsonValue ? 'json' : 'plain',
    };
  }

  if (tablePreview) {
    return {
      key,
      type,
      ttl,
      databaseIndex,
      value,
      previewKind: 'table',
      tableKind: tablePreview.tableKind,
      tableColumns: tablePreview.tableColumns,
      tableRows: tablePreview.tableRows,
      editingSupported: true,
      memoryUsage,
      memoryUsageHuman: formatBytes(memoryUsage),
      length,
      encoding,
      ttlLabel: formatTtl(ttl),
    };
  }

  return {
    key,
    type,
    ttl,
    databaseIndex,
    value,
    previewKind: 'readonly',
    editingSupported: false,
    memoryUsage,
    memoryUsageHuman: formatBytes(memoryUsage),
    length,
    encoding,
    ttlLabel: formatTtl(ttl),
  };
};

const normalizeTableRows = (value: unknown) => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter(row => row && typeof row === 'object')
    .map(row => {
      const normalizedRow = row as Record<string, unknown>;
      const { id: _id, ...rest } = normalizedRow;
      return rest;
    });
};

const applyRedisTtl = async (
  client: RedisClient,
  key: string,
  ttlSeconds?: number | null
) => {
  if (ttlSeconds === undefined) {
    return;
  }

  if (ttlSeconds === null || ttlSeconds < 0) {
    await client.persist(key);
    return;
  }

  await client.expire(key, Math.max(1, Math.floor(ttlSeconds)));
};

// Safety ceiling for whole-prefix reads (group overview, delete-group
// preview). The sidebar browser never uses it: it pages with
// listRedisKeyPage instead.
const DEFAULT_KEY_SCAN_LIMIT = 20_000;
const METADATA_PIPELINE_CHUNK = 500;

type PipelineReply = unknown;

const runPipeline = async (
  client: RedisClient,
  keys: string[],
  addCommands: (multi: ReturnType<RedisClient['multi']>, key: string) => void
): Promise<PipelineReply[]> => {
  const replies: PipelineReply[] = [];

  for (
    let offset = 0;
    offset < keys.length;
    offset += METADATA_PIPELINE_CHUNK
  ) {
    const multi = client.multi();

    for (const key of keys.slice(offset, offset + METADATA_PIPELINE_CHUNK)) {
      addCommands(multi, key);
    }

    try {
      replies.push(...((await multi.execAsPipeline()) as PipelineReply[]));
    } catch (error) {
      // One failed command (e.g. MEMORY USAGE renamed or denied on a managed
      // Redis) fails the whole pipeline; keep the other replies, with the
      // failed ones as Error values.
      const partial = (error as { replies?: unknown }).replies;

      if (!Array.isArray(partial)) {
        throw error;
      }

      replies.push(...(partial as PipelineReply[]));
    }
  }

  return replies;
};

const toNumberOrNull = (value: unknown) => {
  if (value === null || value === undefined || value instanceof Error) {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/**
 * TYPE + TTL (and optionally an approximate MEMORY USAGE) for many keys in
 * one round trip per chunk. Keys that expired or were deleted between SCAN
 * and this read come back as type `none` and are dropped.
 */
const readKeyListMetadata = async (
  client: RedisClient,
  keys: string[],
  options: { memoryUsage: boolean }
): Promise<RedisKeyListItem[]> => {
  if (keys.length === 0) {
    return [];
  }

  const commandsPerKey = options.memoryUsage ? 3 : 2;
  const replies = await runPipeline(client, keys, (multi, key) => {
    multi.type(key).ttl(key);

    if (options.memoryUsage) {
      // Default sampling (5 elements): a list of thousands of keys must not
      // walk every element of every value. The key detail view still asks
      // for an exact figure with SAMPLES 0.
      multi.sendCommand(['MEMORY', 'USAGE', key]);
    }
  });

  const items: RedisKeyListItem[] = [];

  keys.forEach((key, index) => {
    const base = index * commandsPerKey;
    const type = replies[base];

    if (typeof type !== 'string' || type === 'none') {
      return;
    }

    const ttl = toNumberOrNull(replies[base + 1]) ?? -1;
    const memoryUsage = options.memoryUsage
      ? toNumberOrNull(replies[base + 2])
      : null;

    items.push({
      key,
      type,
      ttl,
      memoryUsage,
      memoryUsageHuman: formatBytes(memoryUsage),
    });
  });

  return items;
};

/**
 * Reads every key matching a pattern, up to a safety ceiling. Used for the
 * group overview and the delete-group preview, which need the whole group.
 */
export async function listRedisKeys(
  input: RedisBrowserInput,
  options?: {
    cursor?: string;
    keyPattern?: string;
    count?: number;
    includeMetadata?: boolean;
  }
) {
  return withSelectedDatabase(input, async client => {
    const scanPattern = options?.keyPattern || '*';
    const keyLimit = options?.count ?? DEFAULT_KEY_SCAN_LIMIT;
    const collectedKeys: string[] = [];
    const seenKeys = new Set<string>();
    let cursor = options?.cursor || '0';

    do {
      const scanResult = await client.scan(cursor, {
        MATCH: scanPattern,
        COUNT: DEFAULT_SCAN_COUNT,
      });

      cursor = `${scanResult.cursor}`;

      // Keep the whole batch: the cursor has already moved past it, so
      // stopping halfway would drop keys for good.
      for (const key of scanResult.keys) {
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          collectedKeys.push(key);
        }
      }
    } while (cursor !== '0' && collectedKeys.length < keyLimit);

    const truncated = cursor !== '0';

    if (truncated) {
      console.warn(
        `[redis-browser] Key scan hit the ${keyLimit}-key limit for pattern "${scanPattern}"; results are incomplete.`
      );
    }

    const keys =
      options?.includeMetadata === false
        ? collectedKeys.map(key => ({
            key,
            type: 'unknown',
            ttl: -1,
            memoryUsage: null,
            memoryUsageHuman: null,
          }))
        : await readKeyListMetadata(client, collectedKeys, {
            memoryUsage: true,
          });

    return {
      cursor,
      truncated,
      keys: keys as RedisKeyListItem[],
    };
  });
}

/**
 * One page of the sidebar key browser.
 *
 * - Tree mode without search: lists the direct keys and child folders of
 *   `prefix` (lazy, one folder at a time).
 * - Flat mode, or any search: lists matching keys.
 * Either way only the returned keys get TYPE/TTL, in a pipeline.
 */
export async function listRedisKeyPage(
  input: RedisBrowserInput,
  options: RedisKeyPageRequest & { isAborted?: () => boolean } = {}
): Promise<RedisKeyPageResponse> {
  return withSelectedDatabase(input, async client => {
    const search = options.search?.trim() ?? '';
    const grouped = options.mode !== 'flat' && !search;
    const prefix = grouped ? (options.prefix ?? '') : '';
    const match = search
      ? buildRedisSearchPattern(search)
      : buildRedisPrefixPattern(prefix);

    const pageSize = clampKeyPageSize(options.pageSize);
    const page = await scanRedisKeyPage(client as unknown as RedisScanClient, {
      cursor: options.cursor,
      match,
      pageSize,
      groupPrefix: grouped ? prefix : null,
      isAborted: options.isAborted,
    });

    if (page.aborted) {
      return {
        cursor: page.cursor,
        done: false,
        keys: [],
        folders: [],
        scanned: page.scanned,
        totalKeys: null,
      };
    }

    const [keys, totalKeys] = await Promise.all([
      readKeyListMetadata(client, page.keys, { memoryUsage: false }),
      safeCommand<number | null>(
        async () => Number(await client.dbSize()),
        null
      ),
    ]);

    return {
      cursor: page.cursor,
      done: page.done,
      keys: keys.map(({ key, type, ttl }) => ({ key, type, ttl })),
      folders: [...page.folders.entries()].map(([path, keyCount]) => ({
        path,
        name: path.slice(prefix.length),
        keyCount,
      })),
      scanned: page.scanned,
      totalKeys,
    };
  });
}

export async function listRedisDatabases(
  input: RedisBrowserInput,
  selectedDatabaseIndex = resolveDatabaseIndex(input)
): Promise<RedisDatabaseOption[]> {
  return withSelectedDatabase(input, async client => {
    const info = await client.info('keyspace');
    const keyspace = parseInfoBlock(info);
    const databases = new Map<number, RedisDatabaseOption>();

    Object.entries(keyspace).forEach(([databaseKey, rawValue]) => {
      if (!databaseKey.startsWith('db')) {
        return;
      }

      const index = Number.parseInt(databaseKey.slice(2), 10);

      if (!Number.isFinite(index)) {
        return;
      }

      const values = rawValue
        .split(',')
        .reduce<Record<string, string>>((acc, item) => {
          const [key, metricValue] = item.split('=');
          acc[key] = metricValue;
          return acc;
        }, {});

      databases.set(index, {
        index,
        label: `DB ${index}`,
        keyCount: Number.parseInt(values.keys || '0', 10),
        expires: Number.parseInt(values.expires || '0', 10),
        avgTtl: values.avg_ttl ? Number.parseInt(values.avg_ttl, 10) : null,
      });
    });

    if (!databases.has(selectedDatabaseIndex)) {
      databases.set(selectedDatabaseIndex, {
        index: selectedDatabaseIndex,
        label: `DB ${selectedDatabaseIndex}`,
        keyCount: 0,
        expires: 0,
        avgTtl: null,
      });
    }

    return [...databases.values()].sort(
      (left, right) => left.index - right.index
    );
  });
}

export async function getRedisKeyInfo(
  input: RedisBrowserInput,
  key: string
): Promise<RedisKeyInfo> {
  return withSelectedDatabase(input, async client => {
    return buildRedisKeyInfo(client, key, resolveDatabaseIndex(input));
  });
}

export async function getRedisKeyDetail(
  input: RedisBrowserInput,
  key: string
): Promise<RedisKeyDetail> {
  return withSelectedDatabase(input, async client => {
    return buildRedisKeyDetail(client, key, resolveDatabaseIndex(input));
  });
}

export async function updateRedisKeyValue(
  input: RedisBrowserInput,
  key: string,
  payload: RedisValueUpdatePayload
) {
  return withSelectedDatabase(input, async client => {
    const type = await client.type(key);
    const databaseIndex = resolveDatabaseIndex(input);
    const currentTtl = await client.ttl(key);
    const nextTtl =
      payload.ttlSeconds === undefined
        ? currentTtl >= 0
          ? currentTtl
          : undefined
        : payload.ttlSeconds;

    if (type === 'string') {
      const nextValue =
        payload.previewKind === 'json' || payload.stringFormat === 'json'
          ? JSON.stringify(payload.value ?? null, null, 2)
          : String(payload.value ?? '');

      await client.set(key, nextValue);
      await applyRedisTtl(client, key, nextTtl);
      return buildRedisKeyDetail(client, key, databaseIndex);
    }

    if (type === 'hash') {
      const hashValue = Object.fromEntries(
        normalizeTableRows(payload.value)
          .map(row => [String(row.field ?? ''), String(row.value ?? '')])
          .filter(([field]) => field)
      );

      await client.del(key);
      if (Object.keys(hashValue).length > 0) {
        await client.hSet(key, hashValue);
      }

      await applyRedisTtl(client, key, nextTtl);
      return buildRedisKeyDetail(client, key, databaseIndex);
    }

    if (type === 'list') {
      const values = normalizeTableRows(payload.value).map(row =>
        String(row.value ?? '')
      );

      await client.del(key);
      if (values.length > 0) {
        await client.rPush(key, values);
      }

      await applyRedisTtl(client, key, nextTtl);
      return buildRedisKeyDetail(client, key, databaseIndex);
    }

    if (type === 'set') {
      const values = normalizeTableRows(payload.value)
        .map(row => String(row.value ?? '').trim())
        .filter(Boolean);

      await client.del(key);
      if (values.length > 0) {
        await client.sAdd(key, values);
      }

      await applyRedisTtl(client, key, nextTtl);
      return buildRedisKeyDetail(client, key, databaseIndex);
    }

    if (type === 'zset') {
      const values = normalizeTableRows(payload.value)
        .map(row => ({
          value: String(row.value ?? '').trim(),
          score: Number(row.score ?? 0),
        }))
        .filter(row => row.value);

      await client.del(key);
      if (values.length > 0) {
        await client.zAdd(key, values);
      }

      await applyRedisTtl(client, key, nextTtl);
      return buildRedisKeyDetail(client, key, databaseIndex);
    }

    if (payload.ttlSeconds !== undefined) {
      await applyRedisTtl(client, key, nextTtl);
      return buildRedisKeyDetail(client, key, databaseIndex);
    }

    throw new Error(`Editing is not supported for Redis ${type} keys.`);
  });
}

const DELETE_CHUNK_SIZE = 500;

export async function deleteRedisKeys(
  input: RedisBrowserInput,
  keys: string[]
): Promise<{ deletedCount: number }> {
  return withSelectedDatabase(input, async client => {
    let deletedCount = 0;

    for (let index = 0; index < keys.length; index += DELETE_CHUNK_SIZE) {
      const chunk = keys.slice(index, index + DELETE_CHUNK_SIZE);
      deletedCount += await client.unlink(chunk);
    }

    return { deletedCount };
  });
}
