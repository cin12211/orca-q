import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { DbAgentDialect } from '~/components/modules/agent/types';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import { getConnectionParams } from '~/core/helpers/connection-helper';
import { McpConnectionAccess, type McpSession } from '~/core/persist/normalize';
import type { TableDetails } from '~/core/types';
import type { Connection } from '~/core/types/entities/connection.entity';
import { isMutationSql } from '~/server/infrastructure/agent/core/sql';
import type { QueryPlan } from '~/server/infrastructure/agent/core/types';
import {
  buildExplainSummary,
  buildExplainSuggestions,
  findSlowestPlanNode,
  formatPlanTree,
} from '~/server/infrastructure/agent/renderers/explain';
import {
  isTextExplainDialect,
  parseDialectExplain,
} from '~/server/infrastructure/agent/renderers/explain-dialects';
import {
  createMetadataAdapter,
  createTableAdapter,
} from '~/server/infrastructure/database/adapters';
import { getDatabaseSource } from '~/server/infrastructure/driver';
import { DUCKDB_IN_MEMORY_PATH } from '~/server/infrastructure/driver/duckdb.adapter';
import { registerKafkaTools, registerRabbitTools } from './broker';
import { registerChatTools, type McpChatContext } from './chat-tools';
import {
  getMcpConnection,
  getWorkspaceNames,
  listMcpConnections,
  type McpConnectionEntry,
} from './desktop-store';
import { jsonResult, withToolErrors } from './mcp-tool-result';
import { registerMongoTools, registerRedisTools } from './nosql';
import {
  clampRowLimit,
  executeDuckDbSandboxedQuery,
  executeReadOnlyQuery,
  executeWriteQuery,
  MCP_MAX_ROW_LIMIT,
  type ReadQueryOptions,
} from './query-executor';
import { registerQueryFileTools } from './query-file-tools';
import { assertReadOnlySql } from './read-only-sql';

const MCP_SUPPORTED_CLIENT_TYPES: DatabaseClientType[] = [
  DatabaseClientType.POSTGRES,
  DatabaseClientType.MYSQL,
  DatabaseClientType.MARIADB,
  DatabaseClientType.SQLITE3,
  DatabaseClientType.DUCKDB,
  DatabaseClientType.ORACLE,
  DatabaseClientType.MSSQL,
  DatabaseClientType.COCKROACHDB,
];

const MCP_NOSQL_FAMILIES: Partial<Record<DatabaseClientType, string>> = {
  [DatabaseClientType.RABBITMQ]: 'rabbitmq',
  [DatabaseClientType.KAFKA]: 'kafka',
  [DatabaseClientType.REDIS]: 'redis',
  [DatabaseClientType.MONGODB]: 'mongodb',
};

function isSupportedConnectionType(type: DatabaseClientType) {
  return MCP_SUPPORTED_CLIENT_TYPES.includes(type);
}

/** Which tool group serves a connection: `sql`, `rabbitmq`, `kafka`, `redis`, `mongodb` or null. */
export function getConnectionFamily(type: DatabaseClientType) {
  if (isSupportedConnectionType(type)) return 'sql';
  return MCP_NOSQL_FAMILIES[type] ?? null;
}

const SERVER_INFO = { name: 'orcaq', version: '1.0.0' };

const SERVER_INSTRUCTIONS =
  'OrcaQ exposes the database connections saved in the OrcaQ desktop app. ' +
  'Start with list_connections; its family field says which tools fit each connection. ' +
  'sql: explore with list_schemas, list_tables and describe_table before writing SQL; run_query is read-only unless this session was granted write access to the connection in OrcaQ Settings → MCP Server. ' +
  'DuckDB connections are always read-only and cannot read files outside the database. ' +
  'rabbitmq: rabbitmq_* tools (overview, queues, exchanges, peek, users, policies). ' +
  'kafka: kafka_* tools (overview, topics, read messages, consumer groups). Broker tools only read: peeked RabbitMQ messages are requeued and Kafka reads never commit offsets. ' +
  'redis: redis_* tools (overview, databases, scan keys, read a key). ' +
  'mongodb: mongo_* tools (collections, find, count, read-only aggregate). Redis and MongoDB tools never write.';

const connectionIdSchema = z
  .string()
  .describe('Connection id from list_connections.');

/**
 * Where an MCP server finds its connections. Desktop MCP sessions read the
 * saved connections; an OrcaQ chat with a local agent CLI gets a short-lived
 * source holding only the connection the chat is about.
 */
export interface McpConnectionSource {
  /** Shown in the server instructions. */
  label: string;
  list(): Promise<McpConnectionEntry[]>;
  get(connectionId: string): Promise<McpConnectionEntry>;
  workspaceNames(): Promise<Map<string, string>>;
  /**
   * Asked before a statement that changes data runs on a write connection.
   * Without it, write access runs statements directly (desktop sessions).
   */
  approveWrite?(input: {
    connection: Connection;
    sql: string;
  }): Promise<boolean>;
  /** Set for an OrcaQ chat: adds the chat tools (chart, ERD, time, …). */
  chat?: McpChatContext;
}

export function createDesktopConnectionSource(
  session: McpSession
): McpConnectionSource {
  return {
    label: `MCP session "${session.name}"`,
    list: () => listMcpConnections(session.id),
    get: connectionId => getMcpConnection(session.id, connectionId),
    workspaceNames: getWorkspaceNames,
  };
}

async function getSqlConnection(
  source: McpConnectionSource,
  connectionId: string
) {
  const entry = await source.get(connectionId);

  if (!isSupportedConnectionType(entry.connection.type)) {
    throw new Error(
      `Connection "${entry.connection.name}" is ${entry.connection.type}; SQL tools support PostgreSQL, CockroachDB, MySQL, MariaDB, SQL Server, SQLite, DuckDB and Oracle. Use the tools matching its family from list_connections.`
    );
  }

  if (entry.connection.filePath === DUCKDB_IN_MEMORY_PATH) {
    throw new Error(
      `Connection "${entry.connection.name}" is an in-memory DuckDB database, which OrcaQ MCP cannot reach.`
    );
  }

  return entry;
}

function isDuckDbConnection(connection: Connection) {
  return connection.type === DatabaseClientType.DUCKDB;
}

function resolveAccess(connection: Connection, access: McpConnectionAccess) {
  return isDuckDbConnection(connection) ? McpConnectionAccess.Read : access;
}

function toAdapterParams(connection: Connection) {
  return getConnectionParams(connection);
}

/** Runs read-only SQL on a connection of the source, DuckDB sandboxed. */
async function readSqlRows(
  source: McpConnectionSource,
  connectionId: string,
  sql: string,
  limit: number,
  options?: ReadQueryOptions
) {
  const { connection } = await getSqlConnection(source, connectionId);
  const safeSql = assertReadOnlySql(sql);
  if (isDuckDbConnection(connection)) {
    return executeDuckDbSandboxedQuery(
      connection.filePath,
      safeSql,
      limit,
      options
    );
  }
  const adapter = await getDatabaseSource(toAdapterParams(connection));
  return executeReadOnlyQuery(adapter, safeSql, limit, options);
}

async function loadTableDetails(
  source: McpConnectionSource,
  connectionId: string,
  schemaNames: string[]
) {
  const { connection } = await getSqlConnection(source, connectionId);
  const adapter = await createMetadataAdapter(
    connection.type,
    toAdapterParams(connection)
  );
  const schemas = new Map<string, TableDetails>();
  for (const schemaName of schemaNames) {
    const [metadata] = await adapter.getSchemaMetaData({ schemaName });
    if (metadata?.table_details)
      schemas.set(schemaName, metadata.table_details);
  }
  return schemas;
}

function explainDialectOf(connection: Connection): DbAgentDialect | null {
  switch (connection.type) {
    case DatabaseClientType.POSTGRES:
      return 'postgresql';
    case DatabaseClientType.MYSQL:
    case DatabaseClientType.MARIADB:
      return 'mysql';
    case DatabaseClientType.SQLITE3:
      return 'sqlite';
    case DatabaseClientType.DUCKDB:
      return 'duckdb';
    default:
      return null;
  }
}

/** A readable plan for the chat's plan block, or the raw rows if none. */
function summarizePlan(
  connection: Connection,
  rows: Record<string, unknown>[]
) {
  const dialect = explainDialectOf(connection);
  try {
    if (dialect === 'postgresql') {
      const value = rows[0]?.['QUERY PLAN'];
      const parsed = typeof value === 'string' ? JSON.parse(value) : value;
      const plan = (Array.isArray(parsed) ? parsed[0] : parsed) as
        | { Plan?: QueryPlan }
        | undefined;
      if (plan?.Plan) {
        const slowest = findSlowestPlanNode(plan.Plan);
        return {
          rawPlan: formatPlanTree(plan.Plan).join('\n'),
          summary: buildExplainSummary(slowest),
          slowestNode: String(slowest['Node Type'] || 'Unknown'),
          estimatedCost: Number(plan.Plan['Total Cost'] || 0),
          suggestions: buildExplainSuggestions(slowest),
        };
      }
    }
    if (isTextExplainDialect(dialect ?? undefined)) {
      return parseDialectExplain(dialect as never, rows as never);
    }
  } catch {
    // Fall through to the raw rows.
  }
  return null;
}

export function createOrcaqMcpServer(
  session: McpSession,
  source: McpConnectionSource = createDesktopConnectionSource(session)
): McpServer {
  const server = new McpServer(SERVER_INFO, {
    instructions: `${SERVER_INSTRUCTIONS} You are connected as ${source.label}.`,
  });

  server.registerTool(
    'list_connections',
    {
      title: 'List connections',
      description:
        'List the connections this MCP session can access, with access level (read or write) and family (sql, rabbitmq, kafka, redis, mongodb) that picks the tools to use. Credentials are never returned.',
      annotations: { readOnlyHint: true },
    },
    () =>
      withToolErrors(async () => {
        const [entries, workspaceNames] = await Promise.all([
          source.list(),
          source.workspaceNames(),
        ]);

        return jsonResult(
          entries.map(({ connection, access }) => ({
            id: connection.id,
            name: connection.name,
            type: connection.type,
            workspace: workspaceNames.get(connection.workspaceId) ?? null,
            access: resolveAccess(connection, access),
            family: getConnectionFamily(connection.type),
            supported: getConnectionFamily(connection.type) !== null,
          }))
        );
      })
  );

  server.registerTool(
    'list_schemas',
    {
      title: 'List schemas',
      description: 'List schema names of a connection.',
      inputSchema: { connectionId: connectionIdSchema },
      annotations: { readOnlyHint: true },
    },
    ({ connectionId }) =>
      withToolErrors(async () => {
        const { connection } = await getSqlConnection(source, connectionId);
        const adapter = await createMetadataAdapter(
          connection.type,
          toAdapterParams(connection)
        );
        const schemas = await adapter.getSchemaMetaData({ namesOnly: true });

        return jsonResult(
          schemas.map(schema => ({
            name: schema.name,
            isSystem: schema.is_system ?? false,
          }))
        );
      })
  );

  server.registerTool(
    'list_tables',
    {
      title: 'List tables',
      description: 'List tables and views in a schema.',
      inputSchema: {
        connectionId: connectionIdSchema,
        schema: z.string().describe('Schema name from list_schemas.'),
      },
      annotations: { readOnlyHint: true },
    },
    ({ connectionId, schema }) =>
      withToolErrors(async () => {
        const { connection } = await getSqlConnection(source, connectionId);
        const adapter = await createMetadataAdapter(
          connection.type,
          toAdapterParams(connection)
        );
        const [metadata] = await adapter.getSchemaMetaData({
          schemaName: schema,
        });

        return jsonResult({
          schema,
          tables: metadata?.tables ?? [],
          views: (metadata?.views ?? []).map(view => view.name),
        });
      })
  );

  server.registerTool(
    'describe_table',
    {
      title: 'Describe table',
      description:
        'Columns (type, nullability, default, foreign keys, comment) and indexes of a table.',
      inputSchema: {
        connectionId: connectionIdSchema,
        schema: z.string().describe('Schema name.'),
        table: z.string().describe('Table name.'),
      },
      annotations: { readOnlyHint: true },
    },
    ({ connectionId, schema, table }) =>
      withToolErrors(async () => {
        const { connection } = await getSqlConnection(source, connectionId);
        const adapter = await createTableAdapter(
          connection.type,
          toAdapterParams(connection)
        );
        const [columns, indexes] = await Promise.all([
          adapter.getTableStructure(schema, table),
          adapter.getTableIndexes(schema, table).catch(() => []),
        ]);

        return jsonResult({ schema, table, columns, indexes });
      })
  );

  server.registerTool(
    'run_query',
    {
      title: 'Run SQL',
      description:
        `Run one SQL statement and return rows as JSON (default 100 rows, max ${MCP_MAX_ROW_LIMIT}). ` +
        'Read-only connections only accept SELECT/WITH/SHOW/DESCRIBE/EXPLAIN/PRAGMA and run inside a read-only transaction. ' +
        'Connections this session can write to run any statement and changes are committed. ' +
        'DuckDB connections are always read-only.',
      inputSchema: {
        connectionId: connectionIdSchema,
        sql: z.string().describe('A single SQL statement.'),
        limit: z
          .number()
          .int()
          .positive()
          .optional()
          .describe(`Max rows to return (1-${MCP_MAX_ROW_LIMIT}).`),
      },
      annotations: { destructiveHint: true },
    },
    ({ connectionId, sql, limit }) =>
      withToolErrors(async () => {
        const { connection, access } = await getSqlConnection(
          source,
          connectionId
        );
        const rowLimit = clampRowLimit(limit);

        if (isDuckDbConnection(connection)) {
          return jsonResult({
            access: McpConnectionAccess.Read,
            ...(await executeDuckDbSandboxedQuery(
              connection.filePath,
              assertReadOnlySql(sql),
              rowLimit
            )),
          });
        }

        const adapter = await getDatabaseSource(toAdapterParams(connection));

        let runAsWrite = access === McpConnectionAccess.Write;

        if (runAsWrite && source.approveWrite) {
          // Reads stay in the read-only scope; only data changes ask the user.
          runAsWrite = isMutationSql(sql);
          if (runAsWrite && !(await source.approveWrite({ connection, sql }))) {
            throw new Error(
              'The user declined to run this statement. Do not retry it unless they ask.'
            );
          }
        }

        const result = runAsWrite
          ? await executeWriteQuery(adapter, sql, rowLimit)
          : await executeReadOnlyQuery(
              adapter,
              assertReadOnlySql(sql),
              rowLimit
            );

        return jsonResult({ access, ...result });
      })
  );

  server.registerTool(
    'explain_query',
    {
      title: 'Explain SQL',
      description:
        'Show the execution plan of a read-only query without running it (EXPLAIN, not ANALYZE).',
      inputSchema: {
        connectionId: connectionIdSchema,
        sql: z.string().describe('A single SELECT/WITH statement.'),
      },
      annotations: { readOnlyHint: true },
    },
    ({ connectionId, sql }) =>
      withToolErrors(async () => {
        const { connection } = await getSqlConnection(source, connectionId);
        const explainSql = buildExplainSql(connection, assertReadOnlySql(sql));

        const result = isDuckDbConnection(connection)
          ? await executeDuckDbSandboxedQuery(
              connection.filePath,
              explainSql,
              MCP_MAX_ROW_LIMIT
            )
          : await executeReadOnlyQuery(
              await getDatabaseSource(toAdapterParams(connection)),
              explainSql,
              MCP_MAX_ROW_LIMIT
            );

        return jsonResult(summarizePlan(connection, result.rows) ?? result);
      })
  );

  if (source.chat) {
    registerChatTools(server, source.chat, {
      readRows: (connectionId, sql, limit, options) =>
        readSqlRows(source, connectionId, sql, limit, options),
      loadSchemas: (connectionId, schemaNames) =>
        loadTableDetails(source, connectionId, schemaNames),
    });
    if (source.chat.queryFiles) {
      registerQueryFileTools(server, source.chat.queryFiles);
    }
  }

  registerRabbitTools(server, source);
  registerKafkaTools(server, source);
  registerRedisTools(server, source);
  registerMongoTools(server, source);

  return server;
}

function buildExplainSql(connection: Connection, sql: string) {
  if (connection.type === DatabaseClientType.SQLITE3)
    return `EXPLAIN QUERY PLAN ${sql}`;
  // JSON gives the plan block its costs; still EXPLAIN, never ANALYZE.
  if (connection.type === DatabaseClientType.POSTGRES)
    return `EXPLAIN (FORMAT JSON) ${sql}`;
  if (
    connection.type === DatabaseClientType.ORACLE ||
    connection.type === DatabaseClientType.MSSQL
  ) {
    throw new Error(
      `explain_query is not available for ${connection.type === DatabaseClientType.MSSQL ? 'SQL Server' : 'Oracle'} yet; use run_query with your own plan query.`
    );
  }
  return `EXPLAIN ${sql}`;
}
