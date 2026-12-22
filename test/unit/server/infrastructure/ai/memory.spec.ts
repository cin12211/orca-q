import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AI_MEMORY_MAX } from '~/core/types/ai.types';
import {
  AI_MEMORY_PATH_ENV,
  AiMemoryInputError,
  UPDATE_MEMORY_TOOL,
  closeAiProjectsDb,
  createAiProject,
  createMemoryTools,
  deleteAiProject,
  loadAgentMemory,
  readAiMemory,
  withAgentMemory,
  writeAiMemory,
} from '~/server/infrastructure/ai/mastra';

const empty = (scope: 'workspace' | 'project', ownerId: string) => ({
  scope,
  ownerId,
  content: '',
  updatedAt: null,
});

describe('withAgentMemory', () => {
  it('shows the workspace memory and saves to it outside a project', () => {
    const prompt = withAgentMemory('base', {
      workspace: { ...empty('workspace', 'ws'), content: '- Amounts in VND' },
      project: null,
    });
    expect(prompt.startsWith('base\n')).toBe(true);
    expect(prompt).toContain('### Workspace memory\n- Amounts in VND');
    expect(prompt).not.toContain('### Project memory');
    expect(prompt).toContain('Keep the workspace memory up to date');
    expect(prompt).toContain(UPDATE_MEMORY_TOOL);
  });

  it('shows both memories in a project chat and saves to the project', () => {
    const prompt = withAgentMemory('base', {
      workspace: { ...empty('workspace', 'ws'), content: '- Amounts in VND' },
      project: { ...empty('project', 'p1'), name: 'Sales' },
    });
    expect(prompt).toContain('### Workspace memory\n- Amounts in VND');
    expect(prompt).toContain('scope "workspace"');
    expect(prompt).toContain('### Project memory: "Sales"\n(empty)');
    expect(prompt).toContain('Keep the project memory up to date');
  });
});

describe('agent memory (LibSQL working memory)', () => {
  let dir = '';
  let saved: string | undefined;

  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'orcaq-memory-'));
    saved = process.env[AI_MEMORY_PATH_ENV];
    process.env[AI_MEMORY_PATH_ENV] = path.join(dir, 'memory.db');
  });

  afterAll(async () => {
    await closeAiProjectsDb();
    if (saved === undefined) delete process.env[AI_MEMORY_PATH_ENV];
    else process.env[AI_MEMORY_PATH_ENV] = saved;
    rmSync(dir, { recursive: true, force: true });
  });

  it('reads an empty memory before anything is saved', async () => {
    expect(await readAiMemory('workspace', 'ws-new')).toEqual(
      empty('workspace', 'ws-new')
    );
  });

  it('keeps workspace and project memories apart', async () => {
    const project = await createAiProject('ws-1', { name: 'Sales' });

    const ws = await writeAiMemory('workspace', 'ws-1', ' - VND\r\n- vi \n');
    expect(ws.content).toBe('- VND\n- vi');
    expect(ws.updatedAt).toEqual(expect.any(String));
    await writeAiMemory('project', project.id, '- paid orders only');

    const context = await loadAgentMemory('ws-1', project);
    expect(context.workspace.content).toBe('- VND\n- vi');
    expect(context.project).toMatchObject({
      name: 'Sales',
      content: '- paid orders only',
    });
    expect((await loadAgentMemory('ws-1', null)).project).toBeNull();
    expect((await readAiMemory('workspace', 'ws-2')).content).toBe('');
  });

  it('rejects memory over the limit and non-text', async () => {
    await expect(
      writeAiMemory('workspace', 'ws-1', 'x'.repeat(AI_MEMORY_MAX + 1))
    ).rejects.toBeInstanceOf(AiMemoryInputError);
    await expect(
      writeAiMemory('workspace', 'ws-1', { a: 1 })
    ).rejects.toBeInstanceOf(AiMemoryInputError);
    expect((await readAiMemory('workspace', 'ws-1')).content).toBe(
      '- VND\n- vi'
    );
  });

  it('the tool writes to the project in a project chat, else to the workspace', async () => {
    const project = await createAiProject('ws-3', { name: 'Ops' });
    const run = async (tools: ReturnType<typeof createMemoryTools>) =>
      (tools[UPDATE_MEMORY_TOOL] as { execute: Function }).execute(
        { memory: '- saved by agent' },
        { toolCallId: 't', messages: [] }
      );

    expect(await run(createMemoryTools('ws-3', project))).toMatchObject({
      saved: true,
      scope: 'project',
    });
    expect((await readAiMemory('project', project.id)).content).toBe(
      '- saved by agent'
    );
    expect((await readAiMemory('workspace', 'ws-3')).content).toBe('');

    // Asked for the whole workspace, a project chat writes the workspace's.
    const toWorkspace = await (
      createMemoryTools('ws-3', project)[UPDATE_MEMORY_TOOL] as {
        execute: Function;
      }
    ).execute(
      { memory: '- for everyone', scope: 'workspace' },
      { toolCallId: 't', messages: [] }
    );
    expect(toWorkspace).toMatchObject({ scope: 'workspace' });
    expect((await readAiMemory('workspace', 'ws-3')).content).toBe(
      '- for everyone'
    );
    expect((await readAiMemory('project', project.id)).content).toBe(
      '- saved by agent'
    );

    expect(await run(createMemoryTools('ws-3', null))).toMatchObject({
      scope: 'workspace',
    });
    expect((await readAiMemory('workspace', 'ws-3')).content).toBe(
      '- saved by agent'
    );
  });

  it('deleting a project clears its memory', async () => {
    const project = await createAiProject('ws-4', { name: 'Temp' });
    await writeAiMemory('project', project.id, '- temp');
    await deleteAiProject(project.id);
    expect((await readAiMemory('project', project.id)).content).toBe('');
  });
});
