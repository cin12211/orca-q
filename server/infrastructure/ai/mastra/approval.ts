import { AgentChatToolName } from '~/components/modules/agent/types';
import { isMutationSql } from '~/server/infrastructure/agent/core/sql';

/** Tools that run the SQL they are given against the live connection. */
/** Only `run_query` can change data; the chat tools refuse non-read SQL. */
const SQL_EXECUTING_TOOLS = new Set<string>([AgentChatToolName.RunQuery]);

/**
 * Same rule as before the overhaul: only SQL that changes data waits for the
 * user's approval. Strict / Safe Mode does not apply to the agent.
 */
export function requiresDbToolApproval({
  toolName,
  args,
}: {
  toolName: string;
  args: Record<string, unknown>;
}): boolean {
  if (!SQL_EXECUTING_TOOLS.has(toolName)) return false;
  return typeof args.sql === 'string' && isMutationSql(args.sql);
}
