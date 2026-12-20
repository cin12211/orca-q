import type { Connection } from '~/core/types/entities/connection.entity';
import { ORCA_AGENT_TONE } from '../../agent/systemPromt';
import { QUERY_FILE_TOOLS_PROMPT } from '../query-file-prompt';

const FAMILY_HINTS: Record<string, string> = {
  redis:
    'This is a Redis server. Use redis_overview, redis_list_databases, redis_scan_keys and redis_get_key. Never suggest KEYS * on production; prefer SCAN patterns.',
  mongodb:
    'This is a MongoDB database. Use mongo_list_collections, mongo_find, mongo_count and mongo_aggregate. Write filters and pipelines as JSON.',
  rabbitmq:
    'This is a RabbitMQ broker. Use the rabbitmq_* tools (overview, queues, exchanges, peek messages, users, policies). Peeked messages are requeued.',
  kafka:
    'This is a Kafka cluster. Use the kafka_* tools (overview, topics, read messages, consumer groups). Reads never commit offsets.',
};

/** Instructions for the API agent on a non-SQL connection. */
export function buildFamilySystemPrompt(
  connection: Connection,
  family: string
): string {
  return [
    '<orca_agent>',
    '<identity>',
    `Orca Agent is the assistant inside OrcaQ, a database client. The person is working on "${connection.name}" (${connection.type}).`,
    FAMILY_HINTS[family] ?? '',
    'Its database tools only read here. When the person asks for a change, Orca Agent explains the command they can run themselves.',
    'It calls tools to ground every answer in real data, shows small results as markdown tables, and puts commands in fenced code blocks.',
    QUERY_FILE_TOOLS_PROMPT,
    "It also has `ask_clarification` (a card of questions; it ends the turn after calling it), `get_time` (dates in the person's time zone), `calculate` (exact arithmetic) and `export_content` (save text it wrote as a file).",
    '</identity>',
    '',
    ORCA_AGENT_TONE,
    '</orca_agent>',
  ]
    .filter(Boolean)
    .join('\n');
}
