import { Agent, type ToolsInput } from '@mastra/core/agent';
import type { MastraModelConfig } from '@mastra/core/llm';
import { Mastra } from '@mastra/core/mastra';
import { SpanType } from '@mastra/core/observability';
import { LibSQLStore } from '@mastra/libsql';
import { Memory } from '@mastra/memory';
import { MastraStorageExporter, Observability } from '@mastra/observability';
import { ensureAiMemoryDir, resolveAiMemoryPath } from './memory-path';
import { getRun } from './run-context';

export const DB_AGENT_ID = 'orcaqDbAgent';

/** Messages Mastra loads from a thread for each turn. */
const HISTORY_MESSAGES = 20;

/** Agent traces (Settings > AI > Logs) older than this are pruned. */
export const AI_TRACE_MAX_AGE = '7d';

let mastra: Mastra | null = null;
let memory: Memory | null = null;
let storage: LibSQLStore | null = null;

/**
 * One LibSQL file holds chat memory and agent traces. Created on first use:
 * the web runtime never calls it (AI is off there), so no file is created on
 * shared servers.
 */
export function getAiStorage(): LibSQLStore {
  if (storage) return storage;

  const filePath = resolveAiMemoryPath();
  ensureAiMemoryDir(filePath);

  storage = new LibSQLStore({
    id: 'orcaq-ai-memory',
    url: `file:${filePath}`,
    retention: {
      observability: { spans: { maxAge: AI_TRACE_MAX_AGE } },
    },
  });
  return storage;
}

function createMemory(): Memory {
  return new Memory({
    storage: getAiStorage(),
    options: {
      lastMessages: HISTORY_MESSAGES,
      generateTitle: true,
    },
  });
}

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
    // An empty list adds no skill tools or catalog to the turn.
    skills: ({ requestContext }) => getRun(requestContext).skills ?? [],
    memory: getAiMemory(),
  });

  mastra = new Mastra({
    agents: { [DB_AGENT_ID]: dbAgent },
    storage: getAiStorage(),
    logger: false,
    observability: new Observability({
      configs: {
        default: {
          serviceName: 'orcaq',
          // Flush within a second so a turn shows in Logs right after it ends.
          exporters: [new MastraStorageExporter({ maxBatchWaitMs: 1000 })],
          // One span per streamed chunk would bloat the file for no insight.
          excludeSpanTypes: [SpanType.MODEL_CHUNK],
        },
      },
    }),
  });

  return mastra;
}
