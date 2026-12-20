import type { UIMessage } from 'ai';
import type {
  AiLocalToolsScanResponse,
  AiProviderRequestConfig,
} from '~/core/types/ai.types';
import type { AgentQueryFileActionAnswer } from '../types';

export interface AgentThreadSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  connectionId?: string;
  connectionName?: string;
  cliSessionId?: string;
  agentLabel?: string;
}

export interface AgentRuntimeInfo {
  enabled: boolean;
  desktop: boolean;
  reason?: 'web-runtime' | 'remote-request';
}

export interface ProviderModelsResponse {
  ok: boolean;
  models: string[];
  message?: string;
}

export interface ProviderTestResponse {
  ok: boolean;
  latencyMs: number;
  message: string;
}

/** HTTP calls for AI features. No state, no Vue. */
export const agentAiService = {
  getRuntime: () => $fetch<AgentRuntimeInfo>('/api/ai/runtime'),

  listThreads: (resourceId: string) =>
    $fetch<AgentThreadSummary[]>('/api/ai/threads', {
      query: { resourceId },
    }),

  getThread: (threadId: string) =>
    $fetch<{ thread: AgentThreadSummary; messages: UIMessage[] }>(
      `/api/ai/threads/${encodeURIComponent(threadId)}`
    ),

  renameThread: (threadId: string, title: string) =>
    $fetch<AgentThreadSummary>(
      `/api/ai/threads/${encodeURIComponent(threadId)}`,
      { method: 'PATCH', body: { title } }
    ),

  deleteThread: (threadId: string) =>
    $fetch(`/api/ai/threads/${encodeURIComponent(threadId)}`, {
      method: 'DELETE',
    }),

  answerCliApproval: (approvalId: string, approved: boolean) =>
    $fetch(`/api/ai/cli-agents/approvals/${encodeURIComponent(approvalId)}`, {
      method: 'POST',
      body: { approved },
    }),

  /** The chat's result for a query file action an agent tool asked for. */
  answerQueryFileAction: (
    actionId: string,
    answer: AgentQueryFileActionAnswer
  ) =>
    $fetch(`/api/ai/query-file-actions/${encodeURIComponent(actionId)}`, {
      method: 'POST',
      body: answer,
    }),

  listProviderModels: (provider: AiProviderRequestConfig) =>
    $fetch<ProviderModelsResponse>('/api/ai/providers/models', {
      method: 'POST',
      body: { provider },
    }),

  testProviderModel: (provider: AiProviderRequestConfig, modelId: string) =>
    $fetch<ProviderTestResponse>('/api/ai/providers/test', {
      method: 'POST',
      body: { provider, modelId },
    }),

  scanLocalTools: () =>
    $fetch<AiLocalToolsScanResponse>('/api/ai/local-tools/scan', {
      method: 'POST',
    }),
};
