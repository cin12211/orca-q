import { createSkill, type InlineSkill } from '@mastra/core/skills';
import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import {
  AI_SKILL_DESCRIPTION_MAX,
  AI_SKILL_INSTRUCTIONS_MAX,
  AI_SKILL_NAME_MAX,
  AI_SKILL_NAME_PATTERN,
  type AiSkill,
  type AiSkillInput,
} from '~/core/types/ai.types';
import { BUILTIN_SKILLS, type BuiltinSkill } from './builtin-skills';
import { getAiDb } from './local-db';

/** Thrown for input the API should answer with 400. */
export class AiSkillInputError extends Error {}

const builtinId = (key: string) => `builtin:${key}`;
const builtinOf = (key: unknown): BuiltinSkill | undefined =>
  BUILTIN_SKILLS.find(skill => skill.key === key);

const newSkillId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `skill-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

function toSkill(row: Record<string, unknown>): AiSkill {
  const builtin = typeof row.builtin === 'string' ? row.builtin : null;
  const original = builtinOf(builtin);
  const skill = {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description),
    instructions: String(row.instructions),
    enabled: Number(row.enabled) === 1,
    builtin,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
  return {
    ...skill,
    edited: original
      ? original.name !== skill.name ||
        original.description !== skill.description ||
        original.instructions !== skill.instructions
      : false,
  };
}

/** One seeding per connection (tests switch memory files). */
const seeded = new WeakMap<object, Promise<void>>();

/** Adds OrcaQ's skills once; a user's edits or a turned-off skill stay. */
async function getDb() {
  const db = await getAiDb();
  let seeding = seeded.get(db);
  if (seeding) {
    await seeding;
    return db;
  }
  seeding = (async () => {
    const now = new Date().toISOString();
    for (const skill of BUILTIN_SKILLS) {
      await db.execute({
        sql: `INSERT OR IGNORE INTO orcaq_ai_skills
          (id, name, description, instructions, enabled, builtin, created_at, updated_at)
          SELECT ?, ?, ?, ?, 1, ?, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM orcaq_ai_skills WHERE name = ?)`,
        args: [
          builtinId(skill.key),
          skill.name,
          skill.description,
          skill.instructions,
          skill.key,
          now,
          now,
          skill.name,
        ],
      });
    }
  })().catch(error => {
    seeded.delete(db);
    throw error;
  });
  seeded.set(db, seeding);
  await seeding;
  return db;
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

function validate(input: AiSkillInput, creating: boolean): AiSkillInput {
  const clean: AiSkillInput = {};
  if (creating || input.name !== undefined) {
    const name = text(input.name).trim();
    if (!name) throw new AiSkillInputError('Skill name is required');
    if (name.length > AI_SKILL_NAME_MAX || !AI_SKILL_NAME_PATTERN.test(name)) {
      throw new AiSkillInputError(
        `Skill name must be up to ${AI_SKILL_NAME_MAX} lowercase letters, digits and single hyphens, like "monthly-report"`
      );
    }
    clean.name = name;
  }
  if (creating || input.description !== undefined) {
    const description = text(input.description).trim();
    if (!description) {
      throw new AiSkillInputError(
        'Describe when the agent should use the skill'
      );
    }
    if (description.length > AI_SKILL_DESCRIPTION_MAX) {
      throw new AiSkillInputError(
        `Description is longer than ${AI_SKILL_DESCRIPTION_MAX.toLocaleString('en-US')} characters`
      );
    }
    clean.description = description;
  }
  if (creating || input.instructions !== undefined) {
    const instructions = text(input.instructions).trim();
    if (!instructions) {
      throw new AiSkillInputError('Skill instructions are required');
    }
    if (instructions.length > AI_SKILL_INSTRUCTIONS_MAX) {
      throw new AiSkillInputError(
        `Instructions are longer than ${AI_SKILL_INSTRUCTIONS_MAX.toLocaleString('en-US')} characters`
      );
    }
    clean.instructions = instructions;
  }
  if (input.enabled !== undefined) clean.enabled = Boolean(input.enabled);
  return clean;
}

async function assertNameFree(name: string, exceptId?: string) {
  const db = await getDb();
  const result = await db.execute({
    sql: 'SELECT id FROM orcaq_ai_skills WHERE name = ?',
    args: [name],
  });
  const taken = result.rows.find(row => String(row.id) !== exceptId);
  if (taken) {
    throw new AiSkillInputError(`A skill named "${name}" already exists`);
  }
}

export async function listAiSkills(): Promise<AiSkill[]> {
  const db = await getDb();
  const result = await db.execute(
    // OrcaQ's skills first, in their own order, then the user's by name.
    'SELECT * FROM orcaq_ai_skills ORDER BY builtin IS NULL, created_at, name'
  );
  const skills = result.rows.map(row => toSkill(row as never));
  const order = (skill: AiSkill) =>
    skill.builtin
      ? BUILTIN_SKILLS.findIndex(item => item.key === skill.builtin)
      : BUILTIN_SKILLS.length;
  return skills.sort(
    (a, b) => order(a) - order(b) || a.name.localeCompare(b.name)
  );
}

export async function getAiSkill(id: string): Promise<AiSkill | null> {
  const db = await getDb();
  const result = await db.execute({
    sql: 'SELECT * FROM orcaq_ai_skills WHERE id = ?',
    args: [id],
  });
  const row = result.rows[0];
  return row ? toSkill(row as never) : null;
}

export async function createAiSkill(input: AiSkillInput): Promise<AiSkill> {
  const clean = validate(input, true);
  await assertNameFree(clean.name!);
  const db = await getDb();
  const now = new Date().toISOString();
  const id = newSkillId();
  await db.execute({
    sql: `INSERT INTO orcaq_ai_skills
      (id, name, description, instructions, enabled, builtin, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
    args: [
      id,
      clean.name!,
      clean.description!,
      clean.instructions!,
      clean.enabled === false ? 0 : 1,
      now,
      now,
    ],
  });
  return (await getAiSkill(id))!;
}

export async function updateAiSkill(
  id: string,
  input: AiSkillInput
): Promise<AiSkill | null> {
  const current = await getAiSkill(id);
  if (!current) return null;
  const clean = validate(input, false);
  if (clean.name && clean.name !== current.name) {
    await assertNameFree(clean.name, id);
  }
  const next = { ...current, ...clean };
  const db = await getDb();
  await db.execute({
    sql: `UPDATE orcaq_ai_skills
      SET name = ?, description = ?, instructions = ?, enabled = ?, updated_at = ?
      WHERE id = ?`,
    args: [
      next.name,
      next.description,
      next.instructions,
      next.enabled ? 1 : 0,
      new Date().toISOString(),
      id,
    ],
  });
  return getAiSkill(id);
}

/** Puts a built-in skill back to OrcaQ's text (it stays on or off). */
export async function resetAiSkill(id: string): Promise<AiSkill | null> {
  const current = await getAiSkill(id);
  const original = builtinOf(current?.builtin);
  if (!current) return null;
  if (!original) {
    throw new AiSkillInputError('Only OrcaQ skills can be reset');
  }
  if (original.name !== current.name) {
    await assertNameFree(original.name, id);
  }
  return updateAiSkill(id, {
    name: original.name,
    description: original.description,
    instructions: original.instructions,
  });
}

/** Deletes a user's skill; OrcaQ's skills can only be turned off. */
export async function deleteAiSkill(id: string): Promise<boolean> {
  const current = await getAiSkill(id);
  if (!current) return false;
  if (current.builtin) {
    throw new AiSkillInputError(
      'OrcaQ skills cannot be deleted; turn the skill off instead'
    );
  }
  const db = await getDb();
  await db.execute({
    sql: 'DELETE FROM orcaq_ai_skills WHERE id = ?',
    args: [id],
  });
  return true;
}

export interface AgentSkills {
  /** Every skill that is on, for the agent to pick from. */
  available: InlineSkill[];
  /** Skills the user attached to this message with "/". */
  attached: AiSkill[];
}

/** The skills a chat turn gets. */
export async function loadAgentSkills(
  attachedNames: string[] = []
): Promise<AgentSkills> {
  const skills = (await listAiSkills()).filter(skill => skill.enabled);
  const wanted = new Set(attachedNames);
  return {
    available: skills.map(skill =>
      createSkill({
        name: skill.name,
        description: skill.description,
        instructions: skill.instructions,
      })
    ),
    attached: skills.filter(skill => wanted.has(skill.name)),
  };
}

/** The block of the system prompt for skills attached with "/". */
export function withAttachedSkills(
  instructions: string,
  attached: Pick<AiSkill, 'name' | 'instructions'>[]
): string {
  if (!attached.length) return instructions;
  const blocks = attached
    .map(skill => `### Skill: ${skill.name}\n${skill.instructions.trim()}`)
    .join('\n\n');
  return `${instructions}

## Skills the user chose for this message
The user attached ${attached.length === 1 ? 'this skill' : 'these skills'} to their message. Follow ${attached.length === 1 ? 'its' : 'their'} instructions for this answer; there is no need to load ${attached.length === 1 ? 'it' : 'them'} with the \`skill\` tool.

${blocks}`;
}

export const CREATE_SKILL_TOOL = 'create_skill';
export const UPDATE_SKILL_TOOL = 'update_skill';

const skillResult = (skill: AiSkill, action: 'created' | 'updated') => ({
  [action]: true,
  name: skill.name,
  enabled: skill.enabled,
  builtin: Boolean(skill.builtin),
});

/**
 * Tools that let the agent write skills when the user asks: the same rules
 * as Settings > AI > Skills (name format, unique names, limits).
 */
export function createSkillEditTools(): ToolSet {
  return {
    [CREATE_SKILL_TOOL]: tool({
      description:
        'Create a new skill (steps the agent follows for one kind of task). Only when the user asks you to create or save a skill, or to turn what you just did into a skill. Write the instructions as numbered Markdown steps.',
      inputSchema: z.object({
        name: z
          .string()
          .describe(
            `Lowercase letters, digits and single hyphens, up to ${AI_SKILL_NAME_MAX} characters, e.g. "monthly-report".`
          ),
        description: z
          .string()
          .describe(
            'When to use the skill, starting with "Use when", in the user\'s language.'
          ),
        instructions: z
          .string()
          .describe('The steps, as Markdown with a short # title.'),
      }),
      // A broken rule throws: the model reads the message and can retry.
      execute: async input =>
        skillResult(await createAiSkill(input), 'created'),
    }),
    [UPDATE_SKILL_TOOL]: tool({
      description:
        'Change an existing skill: rename it, rewrite its description or instructions, or turn it on or off. Only when the user asks to change a skill. Fields you leave out stay as they are; instructions replace the old text entirely.',
      inputSchema: z.object({
        name: z.string().describe('The current name of the skill.'),
        newName: z.string().optional().describe('A new name, if renaming.'),
        description: z.string().optional(),
        instructions: z
          .string()
          .optional()
          .describe('The full new instructions.'),
        enabled: z.boolean().optional(),
      }),
      execute: async ({ name, newName, ...rest }) => {
        const current = (await listAiSkills()).find(
          skill => skill.name === name.replace(/^\//, '')
        );
        if (!current) {
          throw new AiSkillInputError(`There is no skill named "${name}".`);
        }
        const updated = await updateAiSkill(current.id, {
          ...rest,
          ...(newName ? { name: newName.replace(/^\//, '') } : {}),
        });
        return skillResult(updated!, 'updated');
      },
    }),
  };
}
