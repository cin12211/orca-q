import type { Connection } from '~/core/types/entities/connection.entity';
import { getConnectionFamily } from '~/server/infrastructure/mcp/mcp-server';

const FAMILY_TOOLS: Record<string, string> = {
  sql: 'Use list_schemas, list_tables and describe_table to explore, run_query to run SQL, explain_query for plans. Explore the schema before writing SQL and prefer read-only queries. Statements that change data (INSERT, UPDATE, DELETE, DDL) are shown to the user in OrcaQ for confirmation; if they decline, do not retry. Put SQL in ```sql fenced blocks.',
  redis:
    'Use redis_overview, redis_list_databases, redis_scan_keys and redis_get_key. These tools only read.',
  mongodb:
    'Use mongo_list_collections, mongo_find, mongo_count and mongo_aggregate. These tools only read ($out/$merge are refused).',
  rabbitmq:
    'Use the rabbitmq_* tools (overview, queues, exchanges, peek, users, policies). They only read; peeked messages are requeued.',
  kafka:
    'Use the kafka_* tools (overview, topics, read messages, consumer groups). They only read and never commit offsets.',
};

/** Instructions for a local agent CLI working through OrcaQ's MCP tools. */
export function buildCliAgentSystemPrompt(connection: Connection): string {
  const family = getConnectionFamily(connection.type) ?? 'sql';
  return [
    'You are Orca Agent, running inside the OrcaQ database client.',
    `The user is working on the connection "${connection.name}" (${connection.type}), id "${connection.id}". Always pass this connection id to the OrcaQ MCP tools.`,
    FAMILY_TOOLS[family] ?? FAMILY_TOOLS.sql,
    'You have no shell or file tools here. Answer in the language the user writes in.',
    'Show small result sets as markdown tables.',
  ].join('\n');
}
