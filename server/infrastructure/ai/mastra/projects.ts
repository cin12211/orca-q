import { createClient, type Client } from '@libsql/client';
import {
  AI_PROJECT_INSTRUCTIONS_MAX,
  type AiProject,
  type AiProjectInput,
  type AiProjectSettings,
} from '~/core/types/ai.types';
import { getAiMemory } from './instance';
import { clearAiMemory } from './memory';
import { ensureAiMemoryDir, resolveAiMemoryPath } from './memory-path';

export const DEFAULT_AI_PROJECT_ICON = 'hugeicons:folder-01';

const NAME_MAX = 80;
const ICON_MAX = 120;

/** Thrown for input the API should answer with 400. */
export class AiProjectInputError extends Error {}

let client: Client | null = null;
let ready: Promise<void> | null = null;

/**
 * Projects live in their own table of the chat memory file, next to the
 * threads they group. A thread points at its project in its metadata
 * (`projectId`).
 */
async function getDb(): Promise<Client> {
  if (!client) {
    const filePath = resolveAiMemoryPath();
    ensureAiMemoryDir(filePath);
    client = createClient({ url: `file:${filePath}` });
  }
  ready ??= client
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS orcaq_ai_projects (
          id TEXT PRIMARY KEY,
          workspace_id TEXT NOT NULL,
          name TEXT NOT NULL,
          icon TEXT NOT NULL,
          instructions TEXT NOT NULL DEFAULT '',
          settings TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        `CREATE INDEX IF NOT EXISTS orcaq_ai_projects_workspace
          ON orcaq_ai_projects (workspace_id)`,
      ],
      'write'
    )
    .then(() => undefined)
    .catch(error => {
      ready = null;
      throw error;
    });
  await ready;
  return client;
}

/** Closes the connection (tests switch memory files between suites). */
export async function closeAiProjectsDb(): Promise<void> {
  client?.close();
  client = null;
  ready = null;
}

const newProjectId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `project-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

function parseSettings(raw: unknown): AiProjectSettings {
  if (typeof raw !== 'string' || !raw) return {};
  try {
    const value = JSON.parse(raw);
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

function toProject(row: Record<string, unknown>): AiProject {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    name: String(row.name),
    icon: String(row.icon || DEFAULT_AI_PROJECT_ICON),
    instructions: String(row.instructions ?? ''),
    settings: parseSettings(row.settings),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

/** Keeps only the fields a project setting can hold. */
function cleanSettings(settings: AiProjectSettings | undefined) {
  if (!settings || typeof settings !== 'object') return {};
  const clean: AiProjectSettings = {};
  const selection = settings.selection;
  if (
    selection &&
    typeof selection.kind === 'string' &&
    typeof selection.providerId === 'string' &&
    typeof selection.modelId === 'string' &&
    selection.providerId
  ) {
    clean.selection = {
      kind: selection.kind,
      providerId: selection.providerId,
      modelId: selection.modelId,
    };
  }
  if (text(settings.reasoningEffort)) {
    clean.reasoningEffort = settings.reasoningEffort;
  }
  if (text(settings.connectionId)) clean.connectionId = settings.connectionId;
  return clean;
}

function validateInput(input: AiProjectInput, creating: boolean) {
  if (creating || input.name !== undefined) {
    const name = text(input.name);
    if (!name) throw new AiProjectInputError('Project name is required');
    if (name.length > NAME_MAX) {
      throw new AiProjectInputError(
        `Project name is longer than ${NAME_MAX} characters`
      );
    }
  }
  if (input.icon !== undefined && String(input.icon).length > ICON_MAX) {
    throw new AiProjectInputError('Project icon is too long');
  }
  if (
    input.instructions !== undefined &&
    String(input.instructions).length > AI_PROJECT_INSTRUCTIONS_MAX
  ) {
    throw new AiProjectInputError(
      `Project instructions are longer than ${AI_PROJECT_INSTRUCTIONS_MAX.toLocaleString('en-US')} characters`
    );
  }
}

/** Projects of one workspace, oldest first (the order they were made). */
export async function listAiProjects(
  workspaceId: string
): Promise<AiProject[]> {
  const db = await getDb();
  const result = await db.execute({
    sql: `SELECT * FROM orcaq_ai_projects WHERE workspace_id = ?
          ORDER BY created_at ASC, name ASC`,
    args: [workspaceId],
  });
  return result.rows.map(row => toProject(row as Record<string, unknown>));
}

export async function getAiProject(id: string): Promise<AiProject | null> {
  const db = await getDb();
  const result = await db.execute({
    sql: 'SELECT * FROM orcaq_ai_projects WHERE id = ?',
    args: [id],
  });
  const row = result.rows[0];
  return row ? toProject(row as Record<string, unknown>) : null;
}

export async function createAiProject(
  workspaceId: string,
  input: AiProjectInput
): Promise<AiProject> {
  if (!text(workspaceId)) {
    throw new AiProjectInputError('workspaceId is required');
  }
  validateInput(input, true);

  const now = new Date().toISOString();
  const project: AiProject = {
    id: newProjectId(),
    workspaceId,
    name: text(input.name)!,
    icon: text(input.icon) ?? DEFAULT_AI_PROJECT_ICON,
    instructions: input.instructions ?? '',
    settings: cleanSettings(input.settings),
    createdAt: now,
    updatedAt: now,
  };

  const db = await getDb();
  await db.execute({
    sql: `INSERT INTO orcaq_ai_projects
          (id, workspace_id, name, icon, instructions, settings, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      project.id,
      project.workspaceId,
      project.name,
      project.icon,
      project.instructions,
      JSON.stringify(project.settings),
      project.createdAt,
      project.updatedAt,
    ],
  });
  return project;
}

export async function updateAiProject(
  id: string,
  input: AiProjectInput
): Promise<AiProject | null> {
  const current = await getAiProject(id);
  if (!current) return null;
  validateInput(input, false);

  const next: AiProject = {
    ...current,
    name: input.name !== undefined ? text(input.name)! : current.name,
    icon:
      input.icon !== undefined
        ? (text(input.icon) ?? DEFAULT_AI_PROJECT_ICON)
        : current.icon,
    instructions: input.instructions ?? current.instructions,
    settings:
      input.settings !== undefined
        ? cleanSettings(input.settings)
        : current.settings,
    updatedAt: new Date().toISOString(),
  };

  const db = await getDb();
  await db.execute({
    sql: `UPDATE orcaq_ai_projects
          SET name = ?, icon = ?, instructions = ?, settings = ?, updated_at = ?
          WHERE id = ?`,
    args: [
      next.name,
      next.icon,
      next.instructions,
      JSON.stringify(next.settings),
      next.updatedAt,
      id,
    ],
  });
  return next;
}

/**
 * Deletes the project. Its threads are kept: they move back to the
 * workspace's history.
 */
export async function deleteAiProject(id: string): Promise<boolean> {
  const project = await getAiProject(id);
  if (!project) return false;

  const memory = getAiMemory();
  const { threads } = await memory.listThreads({
    filter: { resourceId: project.workspaceId, metadata: { projectId: id } },
    perPage: false,
  });
  for (const thread of threads) {
    const { projectId: _removed, ...metadata } = thread.metadata ?? {};
    await memory.updateThread({
      id: thread.id,
      title: thread.title ?? '',
      metadata: { ...metadata, projectId: null },
    });
  }

  await clearAiMemory('project', id);

  const db = await getDb();
  await db.execute({
    sql: 'DELETE FROM orcaq_ai_projects WHERE id = ?',
    args: [id],
  });
  return true;
}

/** The project block of the system prompt, or the prompt unchanged. */
export function withProjectInstructions(
  instructions: string,
  project: Pick<AiProject, 'name' | 'instructions'> | null
): string {
  const extra = project?.instructions?.trim();
  if (!project || !extra) return instructions;
  return `${instructions}

## Project instructions
This chat belongs to the project "${project.name}". Follow these instructions from the user for every answer in it:

${extra}`;
}

/**
 * The project a chat turn runs in: the one stored on the thread, or for a
 * thread that does not exist yet, the one the client asks for. A project of
 * another workspace is ignored.
 */
export async function resolveThreadProject(
  threadId: string,
  resourceId: string,
  requestedProjectId?: string
): Promise<{ project: AiProject | null; isNewThread: boolean }> {
  const thread = await getAiMemory()
    .getThreadById({ threadId })
    .catch(() => null);
  const stored = thread?.metadata?.projectId;
  const projectId = thread
    ? typeof stored === 'string'
      ? stored
      : undefined
    : text(requestedProjectId);

  const project = projectId ? await getAiProject(projectId) : null;
  return {
    project: project && project.workspaceId === resourceId ? project : null,
    isNewThread: !thread,
  };
}
