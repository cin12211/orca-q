import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AiAgentKind, AiReasoningEffort } from '~/core/types/ai.types';
import {
  AI_MEMORY_PATH_ENV,
  AiProjectInputError,
  DEFAULT_AI_PROJECT_ICON,
  closeAiProjectsDb,
  createAiProject,
  deleteAiProject,
  getAiMemory,
  getAiProject,
  getAiThread,
  listAiProjects,
  listAiThreads,
  resolveThreadProject,
  setAiThreadProject,
  updateAiProject,
  withProjectInstructions,
} from '~/server/infrastructure/ai/mastra';

async function saveThread(id: string, resourceId: string) {
  const now = new Date();
  await getAiMemory().saveThread({
    thread: {
      id,
      resourceId,
      title: id,
      createdAt: now,
      updatedAt: now,
      metadata: { connectionId: 'c1' },
    },
  });
}

describe('withProjectInstructions', () => {
  it('adds the project block only when the project has instructions', () => {
    expect(withProjectInstructions('base', null)).toBe('base');
    expect(
      withProjectInstructions('base', { name: 'Sales', instructions: '  ' })
    ).toBe('base');

    const prompt = withProjectInstructions('base', {
      name: 'Sales',
      instructions: 'Answer in Vietnamese.',
    });
    expect(prompt.startsWith('base\n')).toBe(true);
    expect(prompt).toContain('## Project instructions');
    expect(prompt).toContain('"Sales"');
    expect(prompt).toContain('Answer in Vietnamese.');
  });
});

describe('chat projects (LibSQL)', () => {
  let dir = '';
  let saved: string | undefined;

  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'orcaq-projects-'));
    saved = process.env[AI_MEMORY_PATH_ENV];
    process.env[AI_MEMORY_PATH_ENV] = path.join(dir, 'memory.db');
  });

  afterAll(async () => {
    await closeAiProjectsDb();
    if (saved === undefined) delete process.env[AI_MEMORY_PATH_ENV];
    else process.env[AI_MEMORY_PATH_ENV] = saved;
    rmSync(dir, { recursive: true, force: true });
  });

  it('creates, lists per workspace, updates and validates projects', async () => {
    const sales = await createAiProject('ws-1', {
      name: '  Sales report ',
      instructions: 'Use the orders table.',
      settings: {
        selection: {
          kind: AiAgentKind.Api,
          providerId: 'openai',
          modelId: 'gpt-x',
        },
        reasoningEffort: AiReasoningEffort.High,
        connectionId: 'c1',
        // Unknown fields are dropped.
        ...({ extra: 'x' } as object),
      },
    });
    await createAiProject('ws-2', { name: 'Other workspace' });

    expect(sales).toMatchObject({
      workspaceId: 'ws-1',
      name: 'Sales report',
      icon: DEFAULT_AI_PROJECT_ICON,
      instructions: 'Use the orders table.',
      settings: {
        selection: { kind: 'api', providerId: 'openai', modelId: 'gpt-x' },
        reasoningEffort: 'high',
        connectionId: 'c1',
      },
    });
    expect(sales.settings).not.toHaveProperty('extra');

    const list = await listAiProjects('ws-1');
    expect(list.map(p => p.name)).toEqual(['Sales report']);

    const updated = await updateAiProject(sales.id, {
      name: 'Sales',
      icon: 'hugeicons:chart-line-data-01',
      settings: { connectionId: 'c2' },
    });
    expect(updated).toMatchObject({
      name: 'Sales',
      icon: 'hugeicons:chart-line-data-01',
      instructions: 'Use the orders table.',
      settings: { connectionId: 'c2' },
    });
    expect((await getAiProject(sales.id))?.name).toBe('Sales');

    await expect(createAiProject('ws-1', { name: '  ' })).rejects.toThrow(
      AiProjectInputError
    );
    await expect(
      updateAiProject(sales.id, { instructions: 'x'.repeat(40_000) })
    ).rejects.toThrow(/longer than/);
    expect(await updateAiProject('missing', { name: 'x' })).toBeNull();
  });

  it('moves threads in and out, and deleting a project keeps its threads', async () => {
    const project = await createAiProject('ws-3', { name: 'Ops' });
    await saveThread('t-a', 'ws-3');
    await saveThread('t-b', 'ws-3');

    expect((await setAiThreadProject('t-a', project.id))?.projectId).toBe(
      project.id
    );
    await setAiThreadProject('t-b', project.id);
    await setAiThreadProject('t-b', null);

    const threads = await listAiThreads('ws-3');
    const byId = Object.fromEntries(threads.map(t => [t.id, t]));
    expect(byId['t-a'].projectId).toBe(project.id);
    expect(byId['t-b'].projectId).toBeUndefined();
    // Other metadata stays.
    expect(byId['t-a'].connectionId).toBe('c1');

    expect(await deleteAiProject(project.id)).toBe(true);
    expect(await getAiProject(project.id)).toBeNull();
    expect((await getAiThread('t-a'))?.thread.projectId).toBeUndefined();
    expect((await getAiThread('t-a'))?.thread.connectionId).toBe('c1');
    expect(await deleteAiProject(project.id)).toBe(false);
  });

  it('resolves the project of a turn from the thread, not the client', async () => {
    const first = await createAiProject('ws-4', { name: 'First' });
    const second = await createAiProject('ws-4', { name: 'Second' });
    const foreign = await createAiProject('ws-5', { name: 'Foreign' });

    // A new thread starts in the project the client asks for.
    expect(await resolveThreadProject('new-thread', 'ws-4', first.id)).toEqual({
      project: first,
      isNewThread: true,
    });
    // Never in another workspace's project.
    expect(
      (await resolveThreadProject('new-thread', 'ws-4', foreign.id)).project
    ).toBeNull();

    // An existing thread keeps its stored project whatever the client says.
    await saveThread('t-c', 'ws-4');
    await setAiThreadProject('t-c', second.id);
    const resolved = await resolveThreadProject('t-c', 'ws-4', first.id);
    expect(resolved.isNewThread).toBe(false);
    expect(resolved.project?.id).toBe(second.id);

    await setAiThreadProject('t-c', null);
    expect(
      (await resolveThreadProject('t-c', 'ws-4', first.id)).project
    ).toBeNull();
  });
});
