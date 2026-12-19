import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import type { Connection } from '~/core/types/entities/connection.entity';
import {
  getRedisKeyDetail,
  listRedisDatabases,
  listRedisKeys,
  type RedisBrowserInput,
} from '~/server/infrastructure/nosql/redis/redis-browser.service';
import { getRedisOverviewInsight } from '~/server/infrastructure/nosql/redis/redis-instance-insights.service';
import type { McpConnectionSource } from '../mcp-server';
import { jsonResult, withToolErrors } from '../mcp-tool-result';

const MAX_SCAN_COUNT = 200;
/** Long values would flood the agent's context; the UI shows them in full. */
export const MCP_MAX_REDIS_VALUE_CHARS = 4_000;

const readOnly = { readOnlyHint: true } as const;
const connectionIdSchema = z
  .string()
  .describe('Connection id from list_connections.');
const databaseIndexSchema = z
  .number()
  .int()
  .min(0)
  .optional()
  .describe('Logical database (0-15). Defaults to the connection setting.');

export function toRedisInput(
  connection: Connection,
  databaseIndex?: number
): RedisBrowserInput {
  return {
    method: connection.method,
    url: connection.connectionString,
    host: connection.host,
    port: connection.port,
    username: connection.username,
    password: connection.password,
    database: connection.database,
    ssl: connection.ssl,
    ssh: connection.ssh,
    databaseIndex,
    disableReconnect: true,
  };
}

/** Caps long string values (and long list members) for the agent. */
export function truncateRedisValue(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.length > MCP_MAX_REDIS_VALUE_CHARS
      ? `${value.slice(0, MCP_MAX_REDIS_VALUE_CHARS)}… (${value.length} chars)`
      : value;
  }
  if (Array.isArray(value)) return value.slice(0, 200).map(truncateRedisValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        truncateRedisValue(item),
      ])
    );
  }
  return value;
}

async function getRedisConnection(
  source: McpConnectionSource,
  connectionId: string
) {
  const { connection } = await source.get(connectionId);
  if (connection.type !== DatabaseClientType.REDIS) {
    throw new Error(
      `Connection "${connection.name}" is ${connection.type}, not Redis. Use the tools that match its family from list_connections.`
    );
  }
  return connection;
}

/** Read-only Redis tools: overview, databases, key scan, key value. */
export function registerRedisTools(
  server: McpServer,
  source: McpConnectionSource
) {
  server.registerTool(
    'redis_overview',
    {
      title: 'Redis overview',
      description:
        'Server version, mode, uptime, memory, clients, ops/sec, hit rate and keyspace per database.',
      inputSchema: { connectionId: connectionIdSchema },
      annotations: readOnly,
    },
    ({ connectionId }) =>
      withToolErrors(async () => {
        const connection = await getRedisConnection(source, connectionId);
        return jsonResult(
          await getRedisOverviewInsight(toRedisInput(connection))
        );
      })
  );

  server.registerTool(
    'redis_list_databases',
    {
      title: 'Redis databases',
      description: 'Logical databases with their key counts.',
      inputSchema: { connectionId: connectionIdSchema },
      annotations: readOnly,
    },
    ({ connectionId }) =>
      withToolErrors(async () => {
        const connection = await getRedisConnection(source, connectionId);
        return jsonResult(await listRedisDatabases(toRedisInput(connection)));
      })
  );

  server.registerTool(
    'redis_scan_keys',
    {
      title: 'Scan Redis keys',
      description:
        'List keys matching a glob pattern (SCAN, never KEYS) with type and TTL.',
      inputSchema: {
        connectionId: connectionIdSchema,
        pattern: z
          .string()
          .optional()
          .describe('Glob pattern, e.g. "user:*". Defaults to "*".'),
        count: z
          .number()
          .int()
          .positive()
          .optional()
          .describe(`Max keys (1-${MAX_SCAN_COUNT}).`),
        databaseIndex: databaseIndexSchema,
      },
      annotations: readOnly,
    },
    ({ connectionId, pattern, count, databaseIndex }) =>
      withToolErrors(async () => {
        const connection = await getRedisConnection(source, connectionId);
        return jsonResult(
          await listRedisKeys(toRedisInput(connection, databaseIndex), {
            keyPattern: pattern || '*',
            count: Math.min(count ?? 50, MAX_SCAN_COUNT),
          })
        );
      })
  );

  server.registerTool(
    'redis_get_key',
    {
      title: 'Read Redis key',
      description:
        'Type, TTL, size and value of one key (long values are cut).',
      inputSchema: {
        connectionId: connectionIdSchema,
        key: z.string().min(1),
        databaseIndex: databaseIndexSchema,
      },
      annotations: readOnly,
    },
    ({ connectionId, key, databaseIndex }) =>
      withToolErrors(async () => {
        const connection = await getRedisConnection(source, connectionId);
        const detail = await getRedisKeyDetail(
          toRedisInput(connection, databaseIndex),
          key
        );
        return jsonResult(truncateRedisValue(detail));
      })
  );
}
