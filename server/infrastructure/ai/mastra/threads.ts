import { toAISdkMessages } from '@mastra/ai-sdk/ui';
import { getAiMemory } from './instance';

export interface AiThreadSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  connectionId?: string;
  connectionName?: string;
  /** Local CLI agent session to resume (`--resume`, app-server thread). */
  cliSessionId?: string;
  agentLabel?: string;
}

const toIso = (value: unknown): string =>
  value instanceof Date
    ? value.toISOString()
    : typeof value === 'string'
      ? value
      : new Date(0).toISOString();

function toSummary(thread: {
  id: string;
  title?: string;
  createdAt: unknown;
  updatedAt: unknown;
  metadata?: Record<string, unknown>;
}): AiThreadSummary {
  const metadata = thread.metadata ?? {};
  const text = (key: string) =>
    typeof metadata[key] === 'string' ? (metadata[key] as string) : undefined;

  return {
    id: thread.id,
    title: thread.title?.trim() || 'New chat',
    createdAt: toIso(thread.createdAt),
    updatedAt: toIso(thread.updatedAt),
    connectionId: text('connectionId'),
    connectionName: text('connectionName'),
    cliSessionId: text('cliSessionId'),
    agentLabel: text('agentLabel'),
  };
}

export async function listAiThreads(
  resourceId: string
): Promise<AiThreadSummary[]> {
  const result = await getAiMemory().listThreads({
    filter: { resourceId },
    perPage: false,
    orderBy: { field: 'updatedAt', direction: 'DESC' },
  });

  return result.threads.map(toSummary);
}

export async function getAiThread(threadId: string) {
  const memory = getAiMemory();
  const thread = await memory.getThreadById({ threadId });
  if (!thread) return null;

  const { messages } = await memory.recall({ threadId, perPage: false });

  return {
    thread: toSummary(thread),
    messages: toAISdkMessages(messages, { version: 'v6' }),
  };
}

export async function renameAiThread(threadId: string, title: string) {
  const memory = getAiMemory();
  const thread = await memory.getThreadById({ threadId });
  if (!thread) return null;

  const updated = await memory.updateThread({
    id: threadId,
    title,
    metadata: { ...thread.metadata, titlePinned: true },
  });

  return toSummary(updated);
}

export async function setAiThreadMetadata(
  threadId: string,
  patch: Record<string, unknown>
) {
  const memory = getAiMemory();
  const thread = await memory.getThreadById({ threadId });
  if (!thread) return null;

  return memory.updateThread({
    id: threadId,
    title: thread.title ?? '',
    metadata: { ...thread.metadata, ...patch },
  });
}

export async function deleteAiThread(threadId: string): Promise<void> {
  await getAiMemory().deleteThread(threadId);
}
