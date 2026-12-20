import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  QueryFileAction,
  type AgentQueryFileActionData,
} from '~/components/modules/agent/types';
import type { Connection } from '~/core/types/entities/connection.entity';
import { answerPendingApproval } from '~/server/infrastructure/ai/cli-agents/approvals';
import {
  AI_MEMORY_PATH_ENV,
  createFamilyMcpTools,
} from '~/server/infrastructure/ai/mastra';
import {
  answerQueryFileAction,
  createQueryFileBridge,
} from '~/server/infrastructure/ai/query-file-actions';
import { DESKTOP_RUNTIME_ENV } from '~/server/infrastructure/mcp';

const tempDir = mkdtempSync(path.join(tmpdir(), 'orcaq-query-files-'));

const connection = {
  id: 'conn-shop',
  workspaceId: 'ws-1',
  name: 'Shop',
  type: 'sqlite3',
  method: 'file',
  filePath: path.join(tempDir, 'shop.sqlite'),
  createdAt: '2026-01-01',
} as unknown as Connection;

interface WrittenPart {
  type: string;
  id?: string;
  data?: Record<string, unknown>;
  transient?: boolean;
}

/**
 * Stands in for the chat: it answers each file action from `handle`, and each
 * confirmation card with `approve`.
 */
const chat = {
  parts: [] as WrittenPart[],
  actions: [] as AgentQueryFileActionData[],
  approve: true,
  handle: (_data: AgentQueryFileActionData): unknown => ({ ok: true }),
};

const writer = {
  write: (part: WrittenPart) => {
    chat.parts.push(part);
    if (part.type === 'data-query-file-action') {
      const data = part.data as unknown as AgentQueryFileActionData;
      chat.actions.push(data);
      queueMicrotask(() => {
        try {
          answerQueryFileAction(part.id!, {
            ok: true,
            result: chat.handle(data),
          });
        } catch (error) {
          answerQueryFileAction(part.id!, {
            ok: false,
            error: (error as Error).message,
          });
        }
      });
    }
    if (part.type === 'data-cli-approval' && part.data?.state === 'pending') {
      queueMicrotask(() => answerPendingApproval(part.id!, chat.approve));
    }
  },
  merge: () => {},
  onError: undefined,
};

const bridge = createQueryFileBridge(writer as never, {
  workspaceId: 'ws-1',
  connectionName: 'Shop',
});

let tools: Awaited<ReturnType<typeof createFamilyMcpTools>>;

const call = (name: string, input: Record<string, unknown>) =>
  tools.tools[name]!.execute!(input, {
    toolCallId: 'test',
    messages: [],
  }) as Promise<Record<string, unknown>>;

beforeAll(async () => {
  process.env[DESKTOP_RUNTIME_ENV] = '1';
  process.env[AI_MEMORY_PATH_ENV] = path.join(tempDir, 'memory.db');
  tools = await createFamilyMcpTools(connection, 'redis', {
    queryFiles: bridge,
  });
});

afterAll(async () => {
  await tools?.close();
  rmSync(tempDir, { recursive: true, force: true });
});

beforeEach(() => {
  chat.parts = [];
  chat.actions = [];
  chat.approve = true;
  chat.handle = () => ({ ok: true });
});

describe('query file tools', () => {
  it('are served to every family when the chat can reach its files', () => {
    expect(Object.keys(tools.tools)).toEqual(
      expect.arrayContaining([
        'list_query_files',
        'read_query_file',
        'update_query_file',
        'run_query_in_file',
        'create_query_file',
        'create_query_folder',
        'rename_query_item',
        'delete_query_item',
      ])
    );
  });

  it('send each action to the chat as a transient part for its own workspace', async () => {
    chat.handle = () => ({ items: [{ id: 'f1', name: 'a.sql' }] });
    const result = await call('list_query_files', {});

    expect(JSON.stringify(result)).toContain('a.sql');
    const [part] = chat.parts;
    expect(part).toMatchObject({
      type: 'data-query-file-action',
      transient: true,
      data: { action: QueryFileAction.List, workspaceId: 'ws-1' },
    });
  });

  it('take the workspace from the chat, never from the agent', async () => {
    await call('read_query_file', {
      fileId: 'f1',
      workspaceId: 'ws-other',
    });
    expect(chat.actions[0]!.workspaceId).toBe('ws-1');
    expect(chat.actions[0]!.args).not.toHaveProperty('workspaceId');
  });

  it("report the chat's error to the agent", async () => {
    chat.handle = () => {
      throw new Error('No query file with id "x" in this workspace.');
    };
    await expect(call('read_query_file', { fileId: 'x' })).rejects.toThrow(
      'in this workspace'
    );
  });

  it('refuse variables that are not a JSON object', async () => {
    await expect(
      call('update_query_file', { fileId: 'f1', variables: '[1, 2]' })
    ).rejects.toThrow('JSON object');
    expect(chat.actions).toHaveLength(0);
  });

  it('run a read-only statement without asking', async () => {
    chat.handle = data =>
      data.action === QueryFileAction.ResolveStatement
        ? { sql: 'SELECT 1', from: 0, to: 8, fileName: 'a.sql' }
        : { status: 'success', rowCount: 1 };

    await call('run_query_in_file', { fileId: 'f1' });

    expect(chat.actions.map(action => action.action)).toEqual([
      QueryFileAction.ResolveStatement,
      QueryFileAction.RunStatement,
    ]);
    expect(chat.parts.some(part => part.type === 'data-cli-approval')).toBe(
      false
    );
  });

  it('ask before a statement that changes data, and stop when declined', async () => {
    chat.approve = false;
    chat.handle = () => ({
      sql: 'DELETE FROM orders',
      from: 0,
      to: 18,
      fileName: 'a.sql',
    });

    const result = await call('run_query_in_file', { fileId: 'f1' });

    expect(JSON.stringify(result)).toContain('declined');
    const card = chat.parts.find(part => part.type === 'data-cli-approval');
    expect(card?.data).toMatchObject({
      state: 'pending',
      sql: 'DELETE FROM orders',
    });
    expect(chat.actions.map(action => action.action)).toEqual([
      QueryFileAction.ResolveStatement,
    ]);
  });

  it('always confirm a delete, naming the folder and its file count', async () => {
    chat.handle = data =>
      data.action === QueryFileAction.Describe
        ? { name: 'reports', isFolder: true, fileCount: 3 }
        : { id: 'd1', deletedFiles: 3 };

    await call('delete_query_item', { id: 'd1' });

    const card = chat.parts.find(part => part.type === 'data-cli-approval');
    expect(card?.data).toMatchObject({
      title: 'Delete the folder "reports"?',
      confirmLabel: 'Delete',
    });
    expect(String(card?.data?.detail)).toContain('Its 3 files');
    expect(chat.actions.map(action => action.action)).toEqual([
      QueryFileAction.Describe,
      QueryFileAction.Delete,
    ]);
  });

  it('keep the item when the delete is declined', async () => {
    chat.approve = false;
    chat.handle = () => ({ name: 'a.sql', isFolder: false, fileCount: 1 });

    const result = await call('delete_query_item', { id: 'f1' });

    expect(JSON.stringify(result)).toContain('declined');
    expect(chat.actions.map(action => action.action)).toEqual([
      QueryFileAction.Describe,
    ]);
  });
});

describe('query file bridge', () => {
  it('fails pending actions when the turn ends', async () => {
    const silent = createQueryFileBridge(
      { write: () => {}, merge: () => {}, onError: undefined } as never,
      { workspaceId: 'ws-1', connectionName: 'Shop' }
    );
    const pendingCall = silent.request(QueryFileAction.List, {});
    silent.cancelAll();
    await expect(pendingCall).rejects.toThrow();
  });

  it('ignores an answer for an unknown action', () => {
    expect(answerQueryFileAction('nope', { ok: true, result: null })).toBe(
      false
    );
  });
});
