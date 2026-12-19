/**
 * The agent's query file tools only reach the workspace that is open. These
 * checks are pure so they can be tested without the app.
 */

interface ScopedItem {
  id: string;
  title: string;
  isFolder: boolean;
  workspaceId?: string;
}

/** The action names the workspace of the chat that asked for it. */
export function assertActionWorkspace(
  actionWorkspaceId: string | undefined,
  openWorkspaceId: string | undefined
): void {
  if (!openWorkspaceId || actionWorkspaceId !== openWorkspaceId) {
    throw new Error(
      'This chat belongs to another workspace; query files are only reachable from the workspace that is open.'
    );
  }
}

/**
 * An item of another workspace reads as missing, so its name never leaks.
 * The explorer tree only holds the open workspace, so an item without a
 * workspace id is one of its own.
 */
export function assertItemInWorkspace<T extends ScopedItem>(
  item: T | null | undefined,
  input: { id: unknown; workspaceId: string; kind?: 'file' | 'folder' }
): T {
  if (!item || (item.workspaceId && item.workspaceId !== input.workspaceId)) {
    throw new Error(
      `No query ${input.kind ?? 'file or folder'} with id "${String(input.id)}" in this workspace.`
    );
  }
  if (input.kind === 'file' && item.isFolder) {
    throw new Error(`"${item.title}" is a folder, not a file.`);
  }
  if (input.kind === 'folder' && !item.isFolder) {
    throw new Error(`"${item.title}" is a file, not a folder.`);
  }
  return item;
}
