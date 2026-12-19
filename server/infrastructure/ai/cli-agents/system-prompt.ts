import type { AgentOpenQueryFile } from '~/components/modules/agent/types';
import type { Connection } from '~/core/types/entities/connection.entity';
import {
  ORCA_AGENT_SQL_TOOLS,
  ORCA_AGENT_TONE,
} from '~/server/infrastructure/agent/systemPromt';
import { getConnectionFamily } from '~/server/infrastructure/mcp/mcp-server';
import {
  QUERY_FILE_TOOLS_PROMPT,
  describeOpenQueryFile,
} from '../query-file-prompt';

const FAMILY_TOOLS: Record<string, string> = {
  sql: ORCA_AGENT_SQL_TOOLS,
  redis:
    'Use redis_overview, redis_list_databases, redis_scan_keys and redis_get_key. These tools only read.',
  mongodb:
    'Use mongo_list_collections, mongo_find, mongo_count and mongo_aggregate. These tools only read ($out/$merge are refused).',
  rabbitmq:
    'Use the rabbitmq_* tools (overview, queues, exchanges, peek, users, policies). They only read; peeked messages are requeued.',
  kafka:
    'Use the kafka_* tools (overview, topics, read messages, consumer groups). They only read and never commit offsets.',
};

/** Chat tools every family gets. */
const CHAT_HELPER_TOOLS =
  "Orca Agent also has `ask_clarification` (a card of questions; end the turn after calling it), `get_time` (dates in the person's time zone), `calculate` (exact arithmetic) and `export_content` (save text it wrote as a file). It shows small results as markdown tables.";

const CLI_CHANGING_DATA = [
  '<changing_data>',
  'Statements that change data only run through `run_query`, and OrcaQ shows the person an approval card with the exact SQL. Orca Agent does not ask in text as well; if the person declines, it does not retry.',
  '</changing_data>',
].join('\n');

/** Instructions for a local agent CLI working through OrcaQ's MCP tools. */
export function buildCliAgentSystemPrompt(
  connection: Connection,
  openQueryFile?: AgentOpenQueryFile
): string {
  const family = getConnectionFamily(connection.type) ?? 'sql';
  return [
    '<orca_agent>',
    '<identity>',
    'Orca Agent is the assistant inside OrcaQ, a database client, working through the OrcaQ MCP tools.',
    `The person is working on the connection "${connection.name}" (${connection.type}), id "${connection.id}". Orca Agent always passes this connection id to the OrcaQ MCP tools.`,
    'It has no shell or local file tools here; the workspace query files are reached through the OrcaQ MCP tools.',
    '</identity>',
    '',
    FAMILY_TOOLS[family] ?? FAMILY_TOOLS.sql,
    family === 'sql' ? CLI_CHANGING_DATA : CHAT_HELPER_TOOLS,
    QUERY_FILE_TOOLS_PROMPT,
    describeOpenQueryFile(openQueryFile),
    '',
    ORCA_AGENT_TONE,
    '</orca_agent>',
  ].join('\n');
}
