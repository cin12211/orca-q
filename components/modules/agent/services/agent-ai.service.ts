import type { UIMessage } from 'ai';
import type {
  AiLocalToolsScanResponse,
  AiMemory,
  AiProject,
  AiProjectInput,
  AiSkill,
  AiSkillInput,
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
  /** Project the thread belongs to; none means the workspace history. */
  projectId?: string;
}

export type AgentTraceStatus = 'success' | 'error' | 'running';

/** One agent run (chat turn) recorded by Mastra observability. */
export interface AgentTraceSummary {
  traceId: string;
  name: string;
  status: AgentTraceStatus;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  threadId?: string;
  threadTitle?: string;
  resourceId?: string;
  model?: string;
  provider?: string;
  inputPreview?: string;
  errorPreview?: string;
}

export interface AgentTraceListResponse {
  traces: AgentTraceSummary[];
  page: number;
  perPage: number;
  total: number;
  hasMore: boolean;
}

/** One step of a run: model call, tool call, memory read or write. */
export interface AgentTraceSpan {
  spanId: string;
  parentSpanId?: string;
  name: string;
  type: string;
  status: AgentTraceStatus;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  input?: unknown;
  output?: unknown;
  error?: unknown;
  attributes?: Record<string, unknown>;
}

export interface AgentTraceDetail {
  trace: AgentTraceSummary;
  usage: { inputTokens: number; outputTokens: number };
  spans: AgentTraceSpan[];
}

export interface AgentTraceListQuery {
  threadId?: string;
  errorsOnly?: boolean;
  page?: number;
  perPage?: number;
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

  /** Moves a thread into a project, or back to the history with null. */
  moveThreadToProject: (threadId: string, projectId: string | null) =>
    $fetch<AgentThreadSummary>(
      `/api/ai/threads/${encodeURIComponent(threadId)}`,
      { method: 'PATCH', body: { projectId } }
    ),

  listProjects: (resourceId: string) =>
    $fetch<AiProject[]>('/api/ai/projects', { query: { resourceId } }),

  createProject: (resourceId: string, input: AiProjectInput) =>
    $fetch<AiProject>('/api/ai/projects', {
      method: 'POST',
      body: { ...input, resourceId },
    }),

  updateProject: (projectId: string, input: AiProjectInput) =>
    $fetch<AiProject>(`/api/ai/projects/${encodeURIComponent(projectId)}`, {
      method: 'PATCH',
      body: input,
    }),

  deleteProject: (projectId: string) =>
    $fetch(`/api/ai/projects/${encodeURIComponent(projectId)}`, {
      method: 'DELETE',
    }),

  getWorkspaceMemory: (resourceId: string) =>
    $fetch<AiMemory>('/api/ai/memory', { query: { resourceId } }),

  saveWorkspaceMemory: (resourceId: string, content: string) =>
    $fetch<AiMemory>('/api/ai/memory', {
      method: 'PUT',
      body: { resourceId, content },
    }),

  getProjectMemory: (projectId: string) =>
    $fetch<AiMemory>(
      `/api/ai/projects/${encodeURIComponent(projectId)}/memory`
    ),

  saveProjectMemory: (projectId: string, content: string) =>
    $fetch<AiMemory>(
      `/api/ai/projects/${encodeURIComponent(projectId)}/memory`,
      { method: 'PUT', body: { content } }
    ),

  listSkills: () => $fetch<AiSkill[]>('/api/ai/skills'),

  createSkill: (input: AiSkillInput) =>
    $fetch<AiSkill>('/api/ai/skills', { method: 'POST', body: input }),

  updateSkill: (skillId: string, input: AiSkillInput) =>
    $fetch<AiSkill>(`/api/ai/skills/${encodeURIComponent(skillId)}`, {
      method: 'PATCH',
      body: input,
    }),

  resetSkill: (skillId: string) =>
    $fetch<AiSkill>(`/api/ai/skills/${encodeURIComponent(skillId)}/reset`, {
      method: 'POST',
    }),

  deleteSkill: (skillId: string) =>
    $fetch(`/api/ai/skills/${encodeURIComponent(skillId)}`, {
      method: 'DELETE',
    }),

  deleteThread: (threadId: string) =>
    $fetch(`/api/ai/threads/${encodeURIComponent(threadId)}`, {
      method: 'DELETE',
    }),

  listTraces: (query: AgentTraceListQuery = {}) =>
    $fetch<AgentTraceListResponse>('/api/ai/traces', {
      query: {
        ...(query.threadId ? { threadId: query.threadId } : {}),
        ...(query.errorsOnly ? { errorsOnly: 'true' } : {}),
        page: query.page ?? 0,
        perPage: query.perPage ?? 25,
      },
    }),

  getTrace: (traceId: string) =>
    $fetch<AgentTraceDetail>(`/api/ai/traces/${encodeURIComponent(traceId)}`),

  clearTraces: () => $fetch('/api/ai/traces', { method: 'DELETE' }),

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
