import type { AgentOpenQueryFile } from '~/components/modules/agent/types';

/** How the agent should use the query file tools. */
export const QUERY_FILE_TOOLS_PROMPT = [
  'Query files: the workspace has raw-query files (SQL plus JSON variables) in folders. Use list_query_files, read_query_file, update_query_file, create_query_file, create_query_folder, rename_query_item and delete_query_item to work with them.',
  'Variables fill bound parameters written `:name` in the SQL (`@name` on SQL Server), never `{{name}}`; a parameter takes a value, so it is not quoted and cannot stand for a table or column name.',
  'Read a file before you edit it. Edits apply at once and the person can undo them, so say what you changed.',
  'Only call run_query_in_file or delete_query_item when the person asked you to run or delete; a statement that changes data and every delete wait for their OK.',
].join(' ');

/**
 * One line naming the raw-query file open beside the AI sidebar. Only its id,
 * name and folder: the agent reads the SQL with read_query_file when needed.
 */
export function describeOpenQueryFile(
  file: AgentOpenQueryFile | undefined
): string {
  if (!file?.id) return '';
  const where = file.folder ? ` in the folder "${file.folder}"` : '';
  return `The person is chatting from the side panel of the raw-query file "${file.name}"${where} (id ${file.id}). "This file", "this query" and similar mean it; read it with read_query_file before answering about its SQL.`;
}

/** Adds the open-file line to a system prompt, when there is one. */
export function withOpenQueryFile(
  instructions: string,
  body: { openQueryFile?: AgentOpenQueryFile }
): string {
  const line = describeOpenQueryFile(body.openQueryFile);
  return line ? `${instructions}\n\n${line}` : instructions;
}
