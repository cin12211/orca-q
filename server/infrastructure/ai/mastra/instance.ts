import { Agent, type ToolsInput } from '@mastra/core/agent';
import type { MastraModelConfig } from '@mastra/core/llm';
import { Mastra } from '@mastra/core/mastra';
import { LibSQLStore } from '@mastra/libsql';
import { Memory } from '@mastra/memory';
import { ensureAiMemoryDir, resolveAiMemoryPath } from './memory-path';
import { getRun } from './run-context';

export const DB_AGENT_ID = 'orcaqDbAgent';

/** Messages Mastra loads from a thread for each turn. */
const HISTORY_MESSAGES = 20;

let mastra: Mastra | null = null;
let memory: Memory | null = null;

function createMemory(): Memory {
  const filePath = resolveAiMemoryPath();
  ensureAiMemoryDir(filePath);

  return new Memory({
    storage: new LibSQLStore({
      id: 'orcaq-ai-memory',
      url: `file:${filePath}`,
    }),
    options: {
      lastMessages: HISTORY_MESSAGES,
      generateTitle: true,
    },
  });
}

/**
 * Created on first use: the web runtime never calls it (AI is off there), so
 * no memory file is created on shared servers.
 */
export function getAiMemory(): Memory {
  memory ??= createMemory();
  return memory;
}

export function getMastra(): Mastra {
  if (mastra) return mastra;

  const dbAgent = new Agent({
    id: DB_AGENT_ID,
    name: 'OrcaQ DB Agent',
    instructions: ({ requestContext }) => getRun(requestContext).instructions,
    // Mastra bundles its own copy of the AI SDK provider types, so models and
    // tools built with the app's `ai` package need a structural cast.
    model: ({ requestContext }) =>
      getRun(requestContext).model as unknown as MastraModelConfig,
    tools: ({ requestContext }) =>
      getRun(requestContext).tools as unknown as ToolsInput,
    memory: getAiMemory(),
  });

  mastra = new Mastra({
    agents: { [DB_AGENT_ID]: dbAgent },
    logger: false,
  });

  return mastra;
}
