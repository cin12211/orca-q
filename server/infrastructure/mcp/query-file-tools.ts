import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  AgentQueryFileToolName,
  QueryFileAction,
} from '~/components/modules/agent/types';
import { isMutationSql } from '~/server/infrastructure/agent/core/sql';
import { jsonResult, withToolErrors } from './mcp-tool-result';

/** A card the person answers before a risky step runs. */
export interface McpConfirmRequest {
  title: string;
  /** Shown as code, e.g. the statement that changes data. */
  sql?: string;
  /** One plain line under the title. */
  detail?: string;
  /** The button that allows it, e.g. Delete. */
  confirmLabel?: string;
}

/**
 * Reaches the workspace's query files, which live in the app: the chat that
 * sent the turn does each action and answers. It only sees its own workspace.
 */
export interface McpQueryFileBridge {
  request(
    action: QueryFileAction,
    args: Record<string, unknown>
  ): Promise<unknown>;
  confirm(request: McpConfirmRequest): Promise<boolean>;
}

const idSchema = z
  .string()
  .describe('File or folder id from list_query_files.');

const parentIdSchema = z
  .string()
  .nullable()
  .optional()
  .describe('Folder id to put it in; leave empty for the workspace root.');

interface ResolvedStatement {
  sql: string;
  from: number;
  to: number;
  fileName: string;
}

interface DescribedItem {
  name: string;
  isFolder: boolean;
  /** Files inside a folder, all levels down. */
  fileCount: number;
}

/**
 * Tools on the raw-query files and folders of the chat's workspace. Reading
 * and editing apply at once (the editor can undo an edit); running a statement
 * that changes data and deleting always ask the person first.
 */
export function registerQueryFileTools(
  server: McpServer,
  bridge: McpQueryFileBridge
) {
  const call = (action: QueryFileAction, args: Record<string, unknown> = {}) =>
    withToolErrors(async () => jsonResult(await bridge.request(action, args)));

  server.registerTool(
    AgentQueryFileToolName.ListQueryFiles,
    {
      title: 'List query files',
      description:
        "List the raw-query files and folders of the person's current workspace as a tree: id, name, folder, and whether a file is open.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => call(QueryFileAction.List)
  );

  server.registerTool(
    AgentQueryFileToolName.ReadQueryFile,
    {
      title: 'Read query file',
      description:
        "Read a raw-query file's SQL and its variables (a JSON object of values for the SQL's `:name` parameters, `@name` on SQL Server). Read a file before editing it.",
      inputSchema: { fileId: idSchema },
      annotations: { readOnlyHint: true },
    },
    async ({ fileId }) => call(QueryFileAction.Read, { fileId })
  );

  server.registerTool(
    AgentQueryFileToolName.UpdateQueryFile,
    {
      title: 'Edit query file',
      description:
        'Edit a raw-query file. Give `content` to replace the whole SQL, or `find` and `replace` to change one exact, unique piece of it; give `variables` (a JSON object as text) to replace the variables. ' +
        'The edit shows in the editor at once and the person can undo it. It never runs anything.',
      inputSchema: {
        fileId: idSchema,
        content: z.string().optional().describe('The new SQL for the file.'),
        find: z
          .string()
          .optional()
          .describe('Exact text to change; it must occur once.'),
        replace: z.string().optional().describe('Text that takes its place.'),
        variables: z
          .string()
          .optional()
          .describe('The new variables, a JSON object as text.'),
      },
    },
    async ({ fileId, content, find, replace, variables }) =>
      withToolErrors(async () => {
        if (content === undefined && find === undefined && !variables) {
          throw new Error('Give content, find/replace or variables.');
        }
        if (find !== undefined && replace === undefined) {
          throw new Error('Give replace with find.');
        }
        if (variables !== undefined) {
          try {
            const parsed = JSON.parse(variables);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
              throw new Error();
          } catch {
            throw new Error('variables must be a JSON object, as text.');
          }
        }
        return jsonResult(
          await bridge.request(QueryFileAction.Update, {
            fileId,
            content,
            find,
            replace,
            variables,
          })
        );
      })
  );

  server.registerTool(
    AgentQueryFileToolName.RunQueryInFile,
    {
      title: 'Run query in file',
      description:
        "Run one statement of a raw-query file in its editor, as if the person pressed Execute current: the result shows in that file's result tab and a summary comes back. " +
        'Only call it when the person asked you to run something. Without `statement` it runs the statement at the cursor; with it, the statement in the file whose text matches. ' +
        'A statement that changes data waits for the person to allow it.',
      inputSchema: {
        fileId: idSchema,
        statement: z
          .string()
          .optional()
          .describe(
            'Text of the statement to run, as it appears in the file. Leave empty for the one at the cursor.'
          ),
      },
    },
    async ({ fileId, statement }) =>
      withToolErrors(async () => {
        const resolved = (await bridge.request(
          QueryFileAction.ResolveStatement,
          { fileId, statement }
        )) as ResolvedStatement;

        if (isMutationSql(resolved.sql)) {
          const allowed = await bridge.confirm({
            title: `Run this statement in ${resolved.fileName}?`,
            sql: resolved.sql,
          });
          if (!allowed) {
            return jsonResult({
              status: 'declined',
              note: 'The person did not allow this statement. Do not run it again unless they ask.',
            });
          }
        }

        return jsonResult(
          await bridge.request(QueryFileAction.RunStatement, {
            fileId,
            from: resolved.from,
            to: resolved.to,
            sql: resolved.sql,
          })
        );
      })
  );

  server.registerTool(
    AgentQueryFileToolName.CreateQueryFile,
    {
      title: 'Create query file',
      description:
        'Create a raw-query file, optionally with SQL and variables, and open it.',
      inputSchema: {
        name: z
          .string()
          .describe('File name; `.sql` is added when it has no extension.'),
        parentId: parentIdSchema,
        content: z.string().optional(),
        variables: z.string().optional().describe('A JSON object as text.'),
      },
    },
    async args => call(QueryFileAction.CreateFile, args)
  );

  server.registerTool(
    AgentQueryFileToolName.CreateQueryFolder,
    {
      title: 'Create query folder',
      description: 'Create a folder for raw-query files.',
      inputSchema: { name: z.string(), parentId: parentIdSchema },
    },
    async args => call(QueryFileAction.CreateFolder, args)
  );

  server.registerTool(
    AgentQueryFileToolName.RenameQueryItem,
    {
      title: 'Rename query file or folder',
      description: 'Rename a raw-query file or folder.',
      inputSchema: { id: idSchema, name: z.string() },
    },
    async args => call(QueryFileAction.Rename, args)
  );

  server.registerTool(
    AgentQueryFileToolName.DeleteQueryItem,
    {
      title: 'Delete query file or folder',
      description:
        'Delete a raw-query file, or a folder with everything in it. The person confirms first; only call it when they asked.',
      inputSchema: { id: idSchema },
      annotations: { destructiveHint: true },
    },
    async ({ id }) =>
      withToolErrors(async () => {
        const item = (await bridge.request(QueryFileAction.Describe, {
          id,
        })) as DescribedItem;
        const allowed = await bridge.confirm({
          title: item.isFolder
            ? `Delete the folder "${item.name}"?`
            : `Delete "${item.name}"?`,
          detail: item.isFolder
            ? item.fileCount === 1
              ? 'Its 1 file is deleted too. This cannot be undone.'
              : `Its ${item.fileCount} files are deleted too. This cannot be undone.`
            : 'This cannot be undone.',
          confirmLabel: 'Delete',
        });
        if (!allowed) {
          return jsonResult({
            status: 'declined',
            note: 'The person kept it. Do not ask again unless they do.',
          });
        }
        return jsonResult(await bridge.request(QueryFileAction.Delete, { id }));
      })
  );
}
