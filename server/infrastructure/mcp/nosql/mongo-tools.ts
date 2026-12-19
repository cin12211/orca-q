import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import { getConnectionParams } from '~/core/helpers/connection-helper';
import type { DatabaseMetadataRequestParams } from '~/core/types';
import {
  listMongoCollectionStats,
  normalizeMongoFilter,
} from '~/server/infrastructure/nosql/mongodb/mongodb-quick-query';
import { withMongoDatabase } from '~/server/infrastructure/nosql/mongodb/mongodb.client';
import type { McpConnectionSource } from '../mcp-server';
import { jsonResult, withToolErrors } from '../mcp-tool-result';

export const MCP_MONGO_MAX_DOCUMENTS = 100;
const MONGO_QUERY_TIMEOUT_MS = 15_000;

/** Aggregation stages that write: never allowed from an agent. */
const WRITE_STAGES = ['$out', '$merge'];

const readOnly = { readOnlyHint: true } as const;
const connectionIdSchema = z
  .string()
  .describe('Connection id from list_connections.');
const collectionSchema = z
  .string()
  .min(1)
  .describe('Collection name from mongo_list_collections.');
const jsonObject = z.record(z.string(), z.unknown());

export function assertReadOnlyPipeline(pipeline: Record<string, unknown>[]) {
  for (const stage of pipeline) {
    const writeStage = Object.keys(stage).find(key =>
      WRITE_STAGES.includes(key)
    );
    if (writeStage) {
      throw new Error(`${writeStage} writes data and is not allowed here.`);
    }
  }
}

const clampLimit = (limit?: number) =>
  Math.max(1, Math.min(limit ?? 20, MCP_MONGO_MAX_DOCUMENTS));

async function getMongoParams(
  source: McpConnectionSource,
  connectionId: string
) {
  const { connection } = await source.get(connectionId);
  if (connection.type !== DatabaseClientType.MONGODB) {
    throw new Error(
      `Connection "${connection.name}" is ${connection.type}, not MongoDB. Use the tools that match its family from list_connections.`
    );
  }
  return getConnectionParams(connection) as DatabaseMetadataRequestParams;
}

/** Read-only MongoDB tools: collections, find, count, aggregate (no writes). */
export function registerMongoTools(
  server: McpServer,
  source: McpConnectionSource
) {
  server.registerTool(
    'mongo_list_collections',
    {
      title: 'MongoDB collections',
      description:
        'Collections of the connection database with document counts and sizes.',
      inputSchema: { connectionId: connectionIdSchema },
      annotations: readOnly,
    },
    ({ connectionId }) =>
      withToolErrors(async () => {
        const params = await getMongoParams(source, connectionId);
        return jsonResult(
          await withMongoDatabase(params, database =>
            listMongoCollectionStats(database)
          )
        );
      })
  );

  server.registerTool(
    'mongo_find',
    {
      title: 'Find documents',
      description: `Find documents with a filter, projection and sort (max ${MCP_MONGO_MAX_DOCUMENTS}).`,
      inputSchema: {
        connectionId: connectionIdSchema,
        collection: collectionSchema,
        filter: jsonObject
          .optional()
          .describe('MongoDB filter, e.g. {"status":"active"}.'),
        projection: jsonObject.optional(),
        sort: jsonObject.optional().describe('e.g. {"createdAt":-1}'),
        limit: z.number().int().positive().optional(),
      },
      annotations: readOnly,
    },
    ({ connectionId, collection, filter, projection, sort, limit }) =>
      withToolErrors(async () => {
        const params = await getMongoParams(source, connectionId);
        const documents = await withMongoDatabase(params, database =>
          database
            .collection(collection)
            .find(normalizeMongoFilter(filter ?? {}), {
              projection,
              sort: sort as never,
              limit: clampLimit(limit),
              maxTimeMS: MONGO_QUERY_TIMEOUT_MS,
            })
            .toArray()
        );
        return jsonResult({ collection, count: documents.length, documents });
      })
  );

  server.registerTool(
    'mongo_count',
    {
      title: 'Count documents',
      description: 'Count documents matching a filter.',
      inputSchema: {
        connectionId: connectionIdSchema,
        collection: collectionSchema,
        filter: jsonObject.optional(),
      },
      annotations: readOnly,
    },
    ({ connectionId, collection, filter }) =>
      withToolErrors(async () => {
        const params = await getMongoParams(source, connectionId);
        const count = await withMongoDatabase(params, database =>
          database
            .collection(collection)
            .countDocuments(normalizeMongoFilter(filter ?? {}), {
              maxTimeMS: MONGO_QUERY_TIMEOUT_MS,
            })
        );
        return jsonResult({ collection, count });
      })
  );

  server.registerTool(
    'mongo_aggregate',
    {
      title: 'Aggregate documents',
      description: `Run a read-only aggregation pipeline ($out and $merge are refused; max ${MCP_MONGO_MAX_DOCUMENTS} results).`,
      inputSchema: {
        connectionId: connectionIdSchema,
        collection: collectionSchema,
        pipeline: z.array(jsonObject).describe('Aggregation stages.'),
      },
      annotations: readOnly,
    },
    ({ connectionId, collection, pipeline }) =>
      withToolErrors(async () => {
        assertReadOnlyPipeline(pipeline);
        const params = await getMongoParams(source, connectionId);
        const documents = await withMongoDatabase(params, database =>
          database
            .collection(collection)
            .aggregate([...pipeline, { $limit: MCP_MONGO_MAX_DOCUMENTS }], {
              maxTimeMS: MONGO_QUERY_TIMEOUT_MS,
            })
            .toArray()
        );
        return jsonResult({ collection, count: documents.length, documents });
      })
  );
}
