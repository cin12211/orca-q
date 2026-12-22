import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  chatSkillNames,
  formatChatSkill,
  splitChatAttachments,
  withoutChatAttachments,
} from '~/core/helpers/chat-attachments';
import {
  AI_MEMORY_PATH_ENV,
  AiSkillInputError,
  BUILTIN_SKILLS,
  CREATE_SKILL_TOOL,
  UPDATE_SKILL_TOOL,
  closeAiDb,
  createAiSkill,
  createSkillEditTools,
  deleteAiSkill,
  listAiSkills,
  loadAgentSkills,
  resetAiSkill,
  updateAiSkill,
  withAttachedSkills,
} from '~/server/infrastructure/ai/mastra';

describe('skill blocks in chat text', () => {
  it('round-trips the "/" skill block and keeps it out of titles', () => {
    const text = `Tối ưu query này\n\n${formatChatSkill('optimize-query')}`;
    expect(chatSkillNames(text)).toEqual(['optimize-query']);
    expect(splitChatAttachments(text)).toEqual([
      { kind: 'text', text: 'Tối ưu query này' },
      { kind: 'skill', name: 'optimize-query' },
    ]);
    expect(withoutChatAttachments(text)).toBe('Tối ưu query này');
    expect(withoutChatAttachments(formatChatSkill('explain-schema'))).toBe(
      'Used /explain-schema'
    );
    expect(formatChatSkill('Bad "name"')).toBe('<use-skill name="adname" />');
  });

  it('adds the attached skills to the prompt', () => {
    expect(withAttachedSkills('base', [])).toBe('base');
    const prompt = withAttachedSkills('base', [
      { name: 'optimize-query', instructions: ' Step 1 ' },
    ]);
    expect(prompt).toContain('## Skills the user chose for this message');
    expect(prompt).toContain('### Skill: optimize-query\nStep 1');
  });
});

describe('agent skills (LibSQL)', () => {
  let dir = '';
  let saved: string | undefined;

  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'orcaq-skills-'));
    saved = process.env[AI_MEMORY_PATH_ENV];
    process.env[AI_MEMORY_PATH_ENV] = path.join(dir, 'memory.db');
  });

  afterAll(async () => {
    await closeAiDb();
    if (saved === undefined) delete process.env[AI_MEMORY_PATH_ENV];
    else process.env[AI_MEMORY_PATH_ENV] = saved;
    rmSync(dir, { recursive: true, force: true });
  });

  it('seeds the four OrcaQ skills once, in order', async () => {
    const skills = await listAiSkills();
    expect(skills.map(skill => skill.name)).toEqual([
      'optimize-query',
      'explain-schema',
      'find-abnormal-data',
      'report-from-results',
    ]);
    expect(skills.every(skill => skill.enabled && !skill.edited)).toBe(true);
    expect(await listAiSkills()).toHaveLength(BUILTIN_SKILLS.length);
  });

  it('creates, validates, edits and deletes the user skills', async () => {
    const skill = await createAiSkill({
      name: 'monthly-report',
      description: 'Use for the monthly revenue report.',
      instructions: 'Group by month.',
    });
    expect(skill).toMatchObject({ builtin: null, enabled: true });

    await expect(
      createAiSkill({
        name: 'Monthly Report',
        description: 'x',
        instructions: 'y',
      })
    ).rejects.toBeInstanceOf(AiSkillInputError);
    await expect(
      createAiSkill({
        name: 'monthly-report',
        description: 'x',
        instructions: 'y',
      })
    ).rejects.toThrow(/already exists/);
    await expect(
      createAiSkill({ name: 'no-text', description: 'x', instructions: '  ' })
    ).rejects.toBeInstanceOf(AiSkillInputError);

    const off = await updateAiSkill(skill.id, { enabled: false });
    expect(off?.enabled).toBe(false);

    expect(await deleteAiSkill(skill.id)).toBe(true);
    expect((await listAiSkills()).some(s => s.id === skill.id)).toBe(false);
  });

  it('OrcaQ skills can be edited and reset but not deleted', async () => {
    const [optimize] = await listAiSkills();
    const edited = await updateAiSkill(optimize!.id, {
      instructions: 'My own steps',
    });
    expect(edited?.edited).toBe(true);
    await expect(deleteAiSkill(optimize!.id)).rejects.toBeInstanceOf(
      AiSkillInputError
    );
    const reset = await resetAiSkill(optimize!.id);
    expect(reset?.edited).toBe(false);
    expect(reset?.instructions).toBe(BUILTIN_SKILLS[0]!.instructions);
  });

  it('gives the agent the skills that are on and the attached ones', async () => {
    const [, explain] = await listAiSkills();
    await updateAiSkill(explain!.id, { enabled: false });

    const run = await loadAgentSkills(['optimize-query', 'explain-schema']);
    expect(run.available.map(skill => skill.name)).toEqual([
      'optimize-query',
      'find-abnormal-data',
      'report-from-results',
    ]);
    // A skill that is off cannot be attached either.
    expect(run.attached.map(skill => skill.name)).toEqual(['optimize-query']);
  });

  it('lets the agent create and change skills with its tools', async () => {
    const tools = createSkillEditTools();
    const call = (name: string, input: object) =>
      (tools[name] as { execute: Function }).execute(input, {
        toolCallId: 't',
        messages: [],
      });

    expect(
      await call(CREATE_SKILL_TOOL, {
        name: 'weekly-kpi',
        description: 'Use when the user asks for the weekly KPIs.',
        instructions: '# Weekly KPIs\n1. Count orders',
      })
    ).toMatchObject({ created: true, name: 'weekly-kpi', builtin: false });

    // A broken rule fails the call with a message the model can read.
    await expect(
      call(CREATE_SKILL_TOOL, {
        name: 'weekly-kpi',
        description: 'x',
        instructions: 'y',
      })
    ).rejects.toThrow('A skill named "weekly-kpi" already exists');

    expect(
      await call(UPDATE_SKILL_TOOL, {
        name: '/weekly-kpi',
        newName: 'weekly-report',
        instructions: '# Weekly report\n1. Count orders\n2. Compare',
      })
    ).toMatchObject({ updated: true, name: 'weekly-report' });
    const saved = (await listAiSkills()).find(s => s.name === 'weekly-report');
    expect(saved?.description).toBe(
      'Use when the user asks for the weekly KPIs.'
    );
    expect(saved?.instructions).toContain('2. Compare');

    expect(
      await call(UPDATE_SKILL_TOOL, { name: 'optimize-query', enabled: false })
    ).toMatchObject({ updated: true, enabled: false, builtin: true });
    await expect(call(UPDATE_SKILL_TOOL, { name: 'nope' })).rejects.toThrow(
      'There is no skill named "nope".'
    );
  });
});
