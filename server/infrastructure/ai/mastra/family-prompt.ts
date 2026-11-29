import type { Connection } from '~/core/types/entities/connection.entity';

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
    '# You are Orca Agent, inside the OrcaQ database client.',
    `The user is working on "${connection.name}" (${connection.type}).`,
    FAMILY_HINTS[family] ?? '',
    'Your tools only read: you cannot change data here. If the user asks for a change, explain the command they could run themselves.',
    'Call tools to ground every answer in real data. Answer in the language the user writes in.',
    'Show small results as markdown tables and commands in fenced code blocks.',
  ]
    .filter(Boolean)
    .join('\n');
}
