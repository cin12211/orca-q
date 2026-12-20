import dayjs from 'dayjs';
import type { TreeFileSystemItem } from '~/components/base/tree-folder/treeManagement';
import { waitForRawQueryRunner } from '~/core/composables/useRawQueryRunners';
import { useTabManagement } from '~/core/composables/useTabManagement';
import { useWorkspaceConnectionRoute } from '~/core/composables/useWorkspaceConnectionRoute';
import { uuidv4 } from '~/core/helpers';
import {
  QUERY_FILE_ICON,
  QUERY_FOLDER_ICON,
  QUERY_FOLDER_OPEN_ICON,
} from '~/core/helpers/query-file-icons';
import { useExplorerFileStore } from '~/core/stores/useExplorerFileStore';
import { useTabViewsStore } from '~/core/stores/useTabViewsStore';
import {
  QueryFileAction,
  type AgentOpenQueryFile,
  type AgentQueryFileActionData,
} from '../types';
import {
  applyQueryFileEdit,
  ensureSqlExtension,
  normalizeVariables,
} from '../utils/queryFileEdits';
import {
  assertActionWorkspace,
  assertItemInWorkspace,
} from '../utils/queryFileScope';

const FILE_ICON = QUERY_FILE_ICON;

const asString = (value: unknown) =>
  typeof value === 'string' ? value : undefined;

/**
 * Does the query file actions the agent's tools ask for, on the explorer of
 * the workspace the person is in. Every action names its workspace, and an
 * action for any other workspace, or an id that is not in this one, fails.
 */
export function useQueryFileActions() {
  const explorerFileStore = useExplorerFileStore();
  const tabViewsStore = useTabViewsStore();
  const { openCodeQueryTab } = useTabManagement();
  const { workspaceId } = useWorkspaceConnectionRoute();

  const tree = () => explorerFileStore.treeNodeRef;

  /** Only items of this workspace; anything else reads as missing. */
  const findItem = (id: unknown, kind?: 'file' | 'folder') =>
    assertItemInWorkspace(
      typeof id === 'string' && id ? tree().findNode(id) : null,
      { id, workspaceId: workspaceId.value, kind }
    );

  const findParent = (parentId: unknown) =>
    parentId ? findItem(parentId, 'folder') : null;

  const folderOf = (node: TreeFileSystemItem) =>
    node.path.includes('/')
      ? node.path.slice(0, node.path.lastIndexOf('/'))
      : '';

  const assertFreeName = (
    name: string,
    nodeId: string,
    parentId?: string | null
  ) => {
    if (tree().isExitNodeNameInFolder(name, nodeId, parentId ?? '')) {
      throw new Error(`"${name}" already exists in that folder.`);
    }
  };

  const openFile = (node: TreeFileSystemItem) =>
    openCodeQueryTab({ id: node.id, name: node.title, icon: node.icon });

  const describeTree = () => {
    const openIds = new Set(tabViewsStore.tabViews.map(tab => tab.id));
    const walk = (nodes: TreeFileSystemItem[]): unknown[] =>
      nodes.map(node =>
        node.isFolder
          ? {
              id: node.id,
              name: node.title,
              type: 'folder',
              children: walk(node.children ?? []),
            }
          : {
              id: node.id,
              name: node.title,
              type: 'file',
              ...(openIds.has(node.id) ? { open: true } : {}),
            }
      );
    return { items: walk(tree().tree) };
  };

  const countFiles = (node: TreeFileSystemItem): number =>
    node.isFolder
      ? (node.children ?? []).reduce((sum, child) => sum + countFiles(child), 0)
      : 1;

  const runners = {
    [QueryFileAction.List]: async () => describeTree(),

    [QueryFileAction.Read]: async (args: Record<string, unknown>) => {
      const node = findItem(args.fileId, 'file');
      const { contents } = await explorerFileStore.getFileContentById(node.id);
      return {
        id: node.id,
        name: node.title,
        folder: folderOf(node),
        content: contents,
        // The flat list holds the saved variables; tree nodes can lag.
        variables:
          explorerFileStore.getFileById(node.id)?.variables ??
          node.variables ??
          '',
      };
    },

    [QueryFileAction.Update]: async (args: Record<string, unknown>) => {
      const node = findItem(args.fileId, 'file');
      const changed: string[] = [];

      if (args.content !== undefined || args.find !== undefined) {
        const { contents } = await explorerFileStore.getFileContentById(
          node.id
        );
        const next = applyQueryFileEdit(contents, {
          content: asString(args.content),
          find: asString(args.find),
          replace: asString(args.replace),
        });
        await explorerFileStore.setFileContentFromOutside(node.id, next);
        changed.push('content');
      }

      const variables = asString(args.variables);
      if (variables !== undefined) {
        await explorerFileStore.updateFile({
          id: node.id,
          variables: normalizeVariables(variables),
        });
        changed.push('variables');
      }

      return { id: node.id, name: node.title, changed };
    },

    [QueryFileAction.ResolveStatement]: async (
      args: Record<string, unknown>
    ) => {
      const node = findItem(args.fileId, 'file');
      await openFile(node);
      const runner = await waitForRawQueryRunner(node.id);
      if (!runner) throw new Error(`Could not open ${node.title}.`);
      return {
        ...runner.resolveStatement(asString(args.statement)),
        fileName: node.title,
      };
    },

    [QueryFileAction.RunStatement]: async (args: Record<string, unknown>) => {
      const node = findItem(args.fileId, 'file');
      await openFile(node);
      const runner = await waitForRawQueryRunner(node.id);
      if (!runner) throw new Error(`Could not open ${node.title}.`);
      return runner.run({
        sql: asString(args.sql) ?? '',
        from: Number(args.from),
        to: Number(args.to),
      });
    },

    [QueryFileAction.CreateFile]: async (args: Record<string, unknown>) => {
      const parent = findParent(args.parentId);
      const name = ensureSqlExtension(asString(args.name) ?? '');
      assertFreeName(name, '', parent?.id);

      const file = await explorerFileStore.createRawQueryFile({
        title: name,
        parentId: parent?.id ?? null,
      });
      if (!file) throw new Error('Open a workspace to create files.');

      const content = asString(args.content);
      if (content) {
        await explorerFileStore.updateFileContent({
          id: file.id,
          contents: content,
        });
      }
      const variables = asString(args.variables);
      if (variables) {
        await explorerFileStore.updateFile({
          id: file.id,
          variables: normalizeVariables(variables),
        });
      }
      await openFile(file as TreeFileSystemItem);
      return { id: file.id, name: file.title, folder: parent?.path ?? '' };
    },

    [QueryFileAction.CreateFolder]: async (args: Record<string, unknown>) => {
      const parent = findParent(args.parentId);
      const name = (asString(args.name) ?? '').trim();
      if (!name) throw new Error('The folder needs a name.');
      assertFreeName(name, '', parent?.id);

      const folder: TreeFileSystemItem = {
        title: name,
        id: uuidv4(),
        icon: QUERY_FOLDER_OPEN_ICON,
        closeIcon: QUERY_FOLDER_ICON,
        workspaceId: workspaceId.value,
        createdAt: dayjs().toISOString(),
        isFolder: true,
        path: '',
        children: [],
      };
      tree().insertNode(parent?.id ?? null, folder);
      tree().sortByTitle();
      return { id: folder.id, name, folder: parent?.path ?? '' };
    },

    [QueryFileAction.Rename]: async (args: Record<string, unknown>) => {
      const node = findItem(args.id);
      const raw = (asString(args.name) ?? '').trim();
      const name = node.isFolder ? raw : ensureSqlExtension(raw);
      if (!name) throw new Error('The new name is empty.');
      assertFreeName(name, node.id, node.parentId);

      const previous = node.title;
      tree().updateNode(node.id, { title: name });
      tree().sortByTitle();
      if (!node.isFolder) await tabViewsStore.updateTabName(node.id, name);
      return { id: node.id, from: previous, to: name };
    },

    [QueryFileAction.Describe]: async (args: Record<string, unknown>) => {
      const node = findItem(args.id);
      return {
        name: node.title,
        isFolder: node.isFolder,
        fileCount: countFiles(node),
      };
    },

    [QueryFileAction.Delete]: async (args: Record<string, unknown>) => {
      const node = findItem(args.id);
      const result = {
        id: node.id,
        name: node.title,
        deletedFiles: countFiles(node),
      };
      tree().deleteNode(node.id);
      return result;
    },
  } satisfies Record<
    QueryFileAction,
    (args: Record<string, unknown>) => Promise<unknown>
  >;

  /** Runs one action; throws with a message the agent can act on. */
  const runAction = async (data: AgentQueryFileActionData) => {
    assertActionWorkspace(data.workspaceId, workspaceId.value);
    const run = runners[data.action];
    if (!run) throw new Error(`Unknown query file action "${data.action}".`);
    return run(data.args ?? {});
  };

  /** Id, name and folder of a raw-query file, sent with chat messages. */
  const describeOpenFile = (fileId: string): AgentOpenQueryFile | undefined => {
    const node = tree().findNode(fileId);
    if (!node || node.isFolder) return undefined;
    return { id: node.id, name: node.title, folder: folderOf(node) };
  };

  return { runAction, describeOpenFile };
}
