import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import {
  AI_MEMORY_MAX,
  type AiMemory,
  type AiMemoryScope,
  type AiProject,
} from '~/core/types/ai.types';
import { getAiMemory, getAiStorage } from './instance';

/** Name of the tool the agent saves memory with. */
export const UPDATE_MEMORY_TOOL = 'update_memory';

/**
 * Memory is Mastra's resource-scoped working memory. The workspace's lives on
 * the workspace resource (the one its threads belong to); a project's lives on
 * a resource of its own, so a project chat can read both.
 */
const WORKING_MEMORY = {
  workingMemory: { enabled: true, scope: 'resource' as const },
};

/** Thrown for memory the API should answer with 400. */
export class AiMemoryInputError extends Error {}

export const projectMemoryResourceId = (projectId: string) =>
  `orcaq-project:${projectId}`;

const resourceIdOf = (scope: AiMemoryScope, ownerId: string) =>
  scope === 'project' ? projectMemoryResourceId(ownerId) : ownerId;

const toIso = (value: unknown): string | null =>
  value instanceof Date
    ? value.toISOString()
    : typeof value === 'string'
      ? value
      : null;

export function normalizeAiMemory(content: unknown): string {
  if (typeof content !== 'string') {
    throw new AiMemoryInputError('Memory must be text');
  }
  const text = content.replace(/\r\n/g, '\n').trim();
  if (text.length > AI_MEMORY_MAX) {
    throw new AiMemoryInputError(
      `Memory is ${text.length.toLocaleString()} characters; the limit is ${AI_MEMORY_MAX.toLocaleString()}`
    );
  }
  return text;
}

export async function readAiMemory(
  scope: AiMemoryScope,
  ownerId: string
): Promise<AiMemory> {
  const storage = getAiStorage();
  await storage.init();
  const store = await storage.getStore('memory');
  const resource = await store?.getResourceById({
    resourceId: resourceIdOf(scope, ownerId),
  });
  const content =
    typeof resource?.workingMemory === 'string' ? resource.workingMemory : '';
  return {
    scope,
    ownerId,
    content,
    updatedAt: content ? toIso(resource?.updatedAt) : null,
  };
}

export async function writeAiMemory(
  scope: AiMemoryScope,
  ownerId: string,
  content: unknown
): Promise<AiMemory> {
  const workingMemory = normalizeAiMemory(content);
  const storage = getAiStorage();
  await storage.init();
  await getAiMemory().updateWorkingMemory({
    threadId: '',
    resourceId: resourceIdOf(scope, ownerId),
    workingMemory,
    memoryConfig: WORKING_MEMORY,
  });
  return readAiMemory(scope, ownerId);
}

export function clearAiMemory(scope: AiMemoryScope, ownerId: string) {
  return writeAiMemory(scope, ownerId, '');
}

export interface AgentMemoryContext {
  workspace: AiMemory;
  project: (AiMemory & { name: string }) | null;
}

/** Workspace memory, plus the project's when the chat is in one. */
export async function loadAgentMemory(
  workspaceId: string,
  project: Pick<AiProject, 'id' | 'name'> | null
): Promise<AgentMemoryContext> {
  const [workspace, projectMemory] = await Promise.all([
    readAiMemory('workspace', workspaceId),
    project ? readAiMemory('project', project.id) : Promise.resolve(null),
  ]);
  return {
    workspace,
    project:
      project && projectMemory
        ? { ...projectMemory, name: project.name }
        : null,
  };
}

const block = (content: string) => content.trim() || '(empty)';

/** The memory section of the system prompt. */
export function withAgentMemory(
  instructions: string,
  context: AgentMemoryContext
): string {
  const { workspace, project } = context;
  const target = project ? 'the project memory' : 'the workspace memory';
  const sections = [
    `### Workspace memory${project ? ' (read only in this chat)' : ''}\n${block(workspace.content)}`,
  ];
  if (project) {
    sections.push(
      `### Project memory: "${project.name}"\n${block(project.content)}`
    );
  }

  return `${instructions}

## Memory
Notes the user and you keep across chats. Use them to answer; do not repeat them back unless asked.

${sections.join('\n\n')}

Keep ${target} up to date with the \`${UPDATE_MEMORY_TOOL}\` tool:
- Save when the user asks you to remember something ("remember", "nhớ", "ghi nhớ", "lưu lại"), and when they state a lasting fact that later chats would need: how they want answers, naming conventions, what tables or columns mean, business rules, filters they always use.
- Do not save passwords, keys or other secrets, query results, or one-off details of this chat.
- The tool replaces the whole memory: send the full new text, merged with what is there, as short Markdown bullets. Drop facts the user says are wrong.
- After saving, tell the user in one short line what you remembered.`;
}

/** The tool that saves the memory this chat writes to. */
export function createMemoryTools(
  workspaceId: string,
  project: Pick<AiProject, 'id'> | null
): ToolSet {
  const scope: AiMemoryScope = project ? 'project' : 'workspace';
  const ownerId = project ? project.id : workspaceId;

  return {
    [UPDATE_MEMORY_TOOL]: tool({
      description: `Replace the ${scope} memory with new full Markdown text (max ${AI_MEMORY_MAX} characters). Merge with the current memory shown in the system prompt; anything left out is removed.`,
      inputSchema: z.object({
        memory: z
          .string()
          .describe('The complete new memory, as short Markdown bullets.'),
      }),
      execute: async ({ memory }) => {
        const saved = await writeAiMemory(scope, ownerId, memory);
        return {
          saved: true,
          scope,
          characters: saved.content.length,
        };
      },
    }),
  };
}
