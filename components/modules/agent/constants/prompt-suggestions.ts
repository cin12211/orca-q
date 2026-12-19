import { EConnectionFamily } from '~/core/types/entities/connection.entity';

/** Starter questions shown in an empty chat, per connection family. */
export const AGENT_PROMPT_SUGGESTIONS: Record<EConnectionFamily, string[]> = {
  [EConnectionFamily.SQL]: [
    'Summarize this database and the tables that matter most',
    'Find tables with missing indexes on foreign keys',
    'Show the 10 most recent rows of the busiest table',
    'Draw an ERD of the main tables',
  ],
  [EConnectionFamily.REDIS]: [
    'How many keys are there, and which prefixes take the most?',
    'Show a few keys that never expire',
    'How much memory is Redis using?',
  ],
  [EConnectionFamily.MONGODB]: [
    'Which collections are the largest?',
    'Show 5 sample documents from the busiest collection',
    'Describe the fields of the main collection',
  ],
  [EConnectionFamily.RABBITMQ]: [
    'Which queues have the most messages waiting?',
    'Are there queues without consumers?',
    'Peek at a few messages from the busiest queue',
  ],
  [EConnectionFamily.KAFKA]: [
    'List the topics and their partition counts',
    'Which consumer groups are lagging?',
    'Show the latest messages of the busiest topic',
  ],
};
