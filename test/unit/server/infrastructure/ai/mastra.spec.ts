import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AI_MEMORY_PATH_ENV,
  deleteAiThread,
  getAiMemory,
  getAiThread,
  listAiThreads,
  renameAiThread,
  requiresDbToolApproval,
  resolveAiMemoryPath,
  setAiThreadMetadata,
} from '~/server/infrastructure/ai/mastra';

describe('requiresDbToolApproval', () => {
  it('asks only for SQL that changes data', () => {
    expect(
      requiresDbToolApproval({
        toolName: 'render_table',
        args: { sql: 'DELETE FROM users' },
      })
    ).toBe(true);
    expect(
      requiresDbToolApproval({
        toolName: 'export_query_result',
        args: { sql: 'update t set a = 1' },
      })
    ).toBe(true);
    expect(
      requiresDbToolApproval({
        toolName: 'render_table',
        args: { sql: 'SELECT * FROM users' },
      })
    ).toBe(false);
    expect(
      requiresDbToolApproval({
        toolName: 'generate_query',
        args: { sql: 'DROP TABLE x' },
      })
    ).toBe(false);
  });
});

describe('resolveAiMemoryPath', () => {
  it('honours the override', () => {
    expect(resolveAiMemoryPath({ [AI_MEMORY_PATH_ENV]: '/tmp/m.db' })).toBe(
      '/tmp/m.db'
    );
  });

  it('falls back to ~/.orcaq on NPX', () => {
    expect(resolveAiMemoryPath({})).toMatch(/\.orcaq[\\/]orcaq-ai-memory\.db$/);
  });
});

describe('thread store (LibSQL)', () => {
  let dir = '';
  let saved: string | undefined;

  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'orcaq-memory-'));
    saved = process.env[AI_MEMORY_PATH_ENV];
    process.env[AI_MEMORY_PATH_ENV] = path.join(dir, 'memory.db');
  });

  afterAll(() => {
    if (saved === undefined) delete process.env[AI_MEMORY_PATH_ENV];
    else process.env[AI_MEMORY_PATH_ENV] = saved;
    rmSync(dir, { recursive: true, force: true });
  });

  it('lists, renames, tags and deletes threads per resource', async () => {
    const memory = getAiMemory();
    const now = new Date();

    await memory.saveThread({
      thread: {
        id: 't1',
        resourceId: 'ws-1',
        title: '',
        createdAt: now,
        updatedAt: now,
        metadata: { connectionId: 'c1', connectionName: 'Local PG' },
      },
    });
    await memory.saveThread({
      thread: {
        id: 't2',
        resourceId: 'ws-2',
        title: 'Other',
        createdAt: now,
        updatedAt: now,
      },
    });

    const threads = await listAiThreads('ws-1');
    expect(threads).toHaveLength(1);
    expect(threads[0]).toMatchObject({
      id: 't1',
      title: 'New chat',
      connectionName: 'Local PG',
    });

    expect((await renameAiThread('t1', 'Orders report'))?.title).toBe(
      'Orders report'
    );
    await setAiThreadMetadata('t1', { cliSessionId: 'abc' });

    const loaded = await getAiThread('t1');
    expect(loaded?.thread).toMatchObject({
      title: 'Orders report',
      cliSessionId: 'abc',
      connectionId: 'c1',
    });
    expect(loaded?.messages).toEqual([]);

    await deleteAiThread('t1');
    expect(await getAiThread('t1')).toBeNull();
    expect(await renameAiThread('missing', 'x')).toBeNull();
  });
});
