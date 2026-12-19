/**
 * Raw-query files live in the app (explorer store and desktop storage), not
 * on the server. The agent's file tools run on the server and ask the chat
 * that sent the turn to do the work through these actions.
 */

/** Tools that act on the workspace's query files and folders. */
export const AgentQueryFileToolName = {
  ListQueryFiles: 'list_query_files',
  ReadQueryFile: 'read_query_file',
  UpdateQueryFile: 'update_query_file',
  RunQueryInFile: 'run_query_in_file',
  CreateQueryFile: 'create_query_file',
  CreateQueryFolder: 'create_query_folder',
  RenameQueryItem: 'rename_query_item',
  DeleteQueryItem: 'delete_query_item',
} as const;
export type AgentQueryFileToolName =
  (typeof AgentQueryFileToolName)[keyof typeof AgentQueryFileToolName];

/** What the server asks the chat to do. */
export enum QueryFileAction {
  List = 'list',
  Read = 'read',
  Update = 'update',
  /** Find the statement to run (at the cursor, or one the agent names). */
  ResolveStatement = 'resolve_statement',
  /** Run a statement found by ResolveStatement, in the file's editor. */
  RunStatement = 'run_statement',
  CreateFile = 'create_file',
  CreateFolder = 'create_folder',
  Rename = 'rename',
  /** Name and size of an item, for the delete confirmation. */
  Describe = 'describe',
  Delete = 'delete',
}

/** The `data-query-file-action` part the server streams to the chat. */
export interface AgentQueryFileActionData {
  action: QueryFileAction;
  args: Record<string, unknown>;
  /** The chat's workspace: the app refuses an action for another one. */
  workspaceId: string;
}

/** The chat's answer, posted to `/api/ai/query-file-actions/:id`. */
export type AgentQueryFileActionAnswer =
  | { ok: true; result: unknown }
  | { ok: false; error: string };

/** The raw-query file open beside the AI sidebar, sent with each message. */
export interface AgentOpenQueryFile {
  id: string;
  name: string;
  /** Folder path inside the workspace, e.g. `reports/monthly`; empty at root. */
  folder: string;
}
