import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { dynamicTool, jsonSchema, type ToolSet } from 'ai';
import {
  AgentChatToolName,
  AgentQueryFileToolName,
} from '~/components/modules/agent/types';
import type { Connection } from '~/core/types/entities/connection.entity';
import {
  createChatGrantSession,
  createChatGrantSource,
  createOrcaqMcpServer,
  type McpChatGrant,
  type McpQueryFileBridge,
} from '~/server/infrastructure/mcp';
import { saveAgentExport } from '../exports';

/** Tool name prefixes served per connection family. */
const FAMILY_TOOL_PREFIX: Record<string, string> = {
  redis: 'redis_',
  mongodb: 'mongo_',
  rabbitmq: 'rabbitmq_',
  kafka: 'kafka_',
};

/** SQL connections get the SQL tools and every chat tool. */
const QUERY_FILE_TOOLS = Object.values(AgentQueryFileToolName);

const SQL_CHAT_TOOLS = new Set<string>([
  ...Object.values(AgentChatToolName),
  ...QUERY_FILE_TOOLS,
]);

/** Chat tools that need no SQL connection. */
const ANY_FAMILY_CHAT_TOOLS = new Set<string>([
  AgentChatToolName.AskClarification,
  AgentChatToolName.GetTime,
  AgentChatToolName.Calculate,
  AgentChatToolName.ExportContent,
  // Query files belong to the workspace, whatever the connection's family.
  ...QUERY_FILE_TOOLS,
]);

function servesTool(family: string, name: string) {
  if (family === 'sql') return SQL_CHAT_TOOLS.has(name);
  const prefix = FAMILY_TOOL_PREFIX[family];
  return (
    Boolean(prefix && name.startsWith(prefix)) ||
    ANY_FAMILY_CHAT_TOOLS.has(name)
  );
}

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
 * Serves OrcaQ's MCP tools for the chat's connection to the API agent
 * through an in-memory MCP client, so API and CLI agents share one tool set.
 * SQL changes are approved before the call (Mastra's `requireToolApproval`),
 * so the MCP side lets an approved statement run; other families never write.
 */
export async function createFamilyMcpTools(
  connection: Connection,
  family: string,
  options: { timeZone?: string; queryFiles?: McpQueryFileBridge } = {}
): Promise<{ tools: ToolSet; close: () => Promise<void> }> {
  if (family !== 'sql' && !FAMILY_TOOL_PREFIX[family]) {
    return { tools: {}, close: async () => {} };
  }

  const grant: McpChatGrant = {
    token: '',
    connection,
    expiresAt: Number.POSITIVE_INFINITY,
    approveWrite: async () => family === 'sql',
    chat: {
      timeZone: options.timeZone,
      saveExport: saveAgentExport,
      queryFiles: options.queryFiles,
    },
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
    if (!servesTool(family, tool.name)) continue;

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
