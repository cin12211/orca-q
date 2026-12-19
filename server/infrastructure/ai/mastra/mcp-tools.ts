import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { dynamicTool, jsonSchema, type ToolSet } from 'ai';
import type { Connection } from '~/core/types/entities/connection.entity';
import {
  createChatGrantSession,
  createChatGrantSource,
  createOrcaqMcpServer,
  type McpChatGrant,
} from '~/server/infrastructure/mcp';

/** Tool name prefixes served per connection family. */
const FAMILY_TOOL_PREFIX: Record<string, string> = {
  redis: 'redis_',
  mongodb: 'mongo_',
  rabbitmq: 'rabbitmq_',
  kafka: 'kafka_',
};

type JsonSchemaObject = {
  type?: string;
  properties?: Record<string, unknown>;
  required?: string[];
};

/** Drops `connectionId`: the chat always uses its own connection. */
export function withoutConnectionId(
  schema: JsonSchemaObject
): JsonSchemaObject {
  const { connectionId: _ignored, ...properties } = schema.properties ?? {};
  return {
    ...schema,
    type: 'object',
    properties,
    required: (schema.required ?? []).filter(name => name !== 'connectionId'),
  };
}

function parseToolText(result: {
  content?: Array<{ type: string; text?: string }>;
}): unknown {
  const text = (result.content ?? [])
    .map(block => (block.type === 'text' ? (block.text ?? '') : ''))
    .join('');
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * Serves OrcaQ's read-only MCP tools for one non-SQL connection (Redis,
 * MongoDB, RabbitMQ, Kafka) to the API agent through an in-memory MCP
 * client, so API and CLI agents share the same tools.
 */
export async function createFamilyMcpTools(
  connection: Connection,
  family: string
): Promise<{ tools: ToolSet; close: () => Promise<void> }> {
  const prefix = FAMILY_TOOL_PREFIX[family];
  if (!prefix) return { tools: {}, close: async () => {} };

  const grant: McpChatGrant = {
    token: '',
    connection,
    expiresAt: Number.POSITIVE_INFINITY,
    // These tools never write; refuse anything that would.
    approveWrite: async () => false,
  };
  const server = createOrcaqMcpServer(
    createChatGrantSession(grant),
    createChatGrantSource(grant)
  );
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);

  const client = new Client({ name: 'orcaq-agent', version: '1.0.0' });
  await client.connect(clientTransport);

  const { tools: listed } = await client.listTools();
  const tools: ToolSet = {};

  for (const tool of listed) {
    if (!tool.name.startsWith(prefix)) continue;

    tools[tool.name] = dynamicTool({
      description: tool.description ?? tool.title ?? tool.name,
      inputSchema: jsonSchema(
        withoutConnectionId(tool.inputSchema as JsonSchemaObject) as never
      ),
      execute: async input => {
        const result = await client.callTool({
          name: tool.name,
          arguments: { ...(input as object), connectionId: connection.id },
        });
        const value = parseToolText(result as never);
        if (result.isError) {
          throw new Error(
            typeof value === 'string' ? value : JSON.stringify(value)
          );
        }
        return value;
      },
    });
  }

  return {
    tools,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}
