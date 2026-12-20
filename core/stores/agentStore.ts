import { createGlobalState } from '@vueuse/core';
import { computed, ref, watch } from 'vue';
import {
  agentAiService,
  type AgentRuntimeInfo,
  type AgentThreadSummary,
} from '~/components/modules/agent/services';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import type { AiLocalToolsScanResponse } from '~/core/types/ai.types';

const SECTION_NODE_IDS = {
  history: 'agent-section-history',
} as const;

const historyNodeId = (id: string) => `agent-history-${id}`;

const newThreadId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `thread-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** Sidebar row shape the history tree already renders. */
export interface AgentHistoryRow {
  id: string;
  title: string;
  preview: string;
  updatedAt: string;
}

/**
 * Chat threads now live in Mastra memory on the local server; this store
 * only keeps the list, the open thread and the AI runtime state.
 */
export const useAgentStore = createGlobalState(() => {
  const currentWorkspaceId = ref<string>('');
  const selectedNodeId = ref<string>(SECTION_NODE_IDS.history);
  const activeHistoryId = ref<string>(newThreadId());
  const showReasoning = ref<boolean>(true);
  const threads = ref<AgentThreadSummary[]>([]);
  const isLoadingThreads = ref(false);
  const threadsError = ref<string | null>(null);
  const runtime = ref<AgentRuntimeInfo | null>(null);
  const hasLoadedPersist = ref(false);
  /** Last local AI tool scan, kept for the session (never persisted). */
  const localToolsScan = ref<AiLocalToolsScanResponse | null>(null);

  const isAiAvailable = computed(() => runtime.value?.enabled === true);

  const histories = computed<AgentHistoryRow[]>(() =>
    threads.value.map(thread => ({
      id: thread.id,
      title: thread.title,
      preview: [thread.agentLabel, thread.connectionName]
        .filter(Boolean)
        .join(' · '),
      updatedAt: thread.updatedAt,
    }))
  );

  const activeHistory = computed(
    () =>
      threads.value.find(thread => thread.id === activeHistoryId.value) ?? null
  );

  let runtimeRequest: Promise<void> | null = null;
  let scanRequest: Promise<AiLocalToolsScanResponse> | null = null;

  /**
   * Scans for local AI tools and keeps the models each one listed, which the
   * chat's model picker reads. Calls made while a scan runs share it.
   */
  const scanLocalTools = (): Promise<AiLocalToolsScanResponse> => {
    if (scanRequest) return scanRequest;
    const appConfigStore = useAppConfigStore();
    scanRequest = agentAiService
      .scanLocalTools()
      .then(result => {
        localToolsScan.value = result;
        appConfigStore.aiLocalTools.discoveredModels = Object.fromEntries(
          result.tools
            .filter(tool => tool.found && tool.models?.length)
            .map(tool => [tool.id, tool.models])
        );
        return result;
      })
      .finally(() => {
        scanRequest = null;
      });
    return scanRequest;
  };

  /**
   * Once per app session, when the chat opens, refreshes the models of the
   * tools the user turned on, so the picker is complete without a visit to
   * Settings. Only after the user agreed to scanning.
   */
  const refreshLocalToolModels = () => {
    const { scanConsent, enabledTools } = useAppConfigStore().aiLocalTools;
    if (!scanConsent || !enabledTools.length || localToolsScan.value) return;
    void scanLocalTools().catch(() => {});
  };

  /**
   * Asks the server whether AI is available. A failed request (server still
   * starting) is retried a few times instead of hiding AI for the session.
   */
  const loadRuntime = (attempt = 0): Promise<void> => {
    if (runtimeRequest && attempt === 0) return runtimeRequest;

    runtimeRequest = agentAiService
      .getRuntime()
      .then(info => {
        runtime.value = info;
      })
      .catch(async () => {
        if (attempt >= 4) {
          runtime.value = {
            enabled: false,
            desktop: false,
            reason: 'web-runtime',
          };
          return;
        }
        await new Promise(resolve => setTimeout(resolve, 1500 * (attempt + 1)));
        await loadRuntime(attempt + 1);
      });

    return runtimeRequest;
  };

  const refreshThreads = async () => {
    if (!isAiAvailable.value || !currentWorkspaceId.value) {
      threads.value = [];
      return;
    }

    isLoadingThreads.value = true;
    threadsError.value = null;
    try {
      threads.value = await agentAiService.listThreads(
        currentWorkspaceId.value
      );
    } catch (error) {
      threadsError.value =
        error instanceof Error ? error.message : 'Could not load chats.';
    } finally {
      isLoadingThreads.value = false;
    }
  };

  const selectNode = (nodeId: string) => {
    selectedNodeId.value = nodeId;
    if (nodeId.startsWith('agent-history-')) {
      activeHistoryId.value = nodeId.replace('agent-history-', '');
    }
  };

  /** A new thread exists only on the client until its first message. */
  const startNewChat = () => {
    activeHistoryId.value = newThreadId();
    selectedNodeId.value = SECTION_NODE_IDS.history;
  };

  const openThread = (threadId: string) => {
    activeHistoryId.value = threadId;
    selectedNodeId.value = historyNodeId(threadId);
  };

  const deleteHistory = async (threadId: string) => {
    await agentAiService.deleteThread(threadId);
    threads.value = threads.value.filter(thread => thread.id !== threadId);
    if (activeHistoryId.value === threadId) startNewChat();
  };

  const renameHistory = async (threadId: string, title: string) => {
    const updated = await agentAiService.renameThread(threadId, title);
    threads.value = threads.value.map(thread =>
      thread.id === threadId ? { ...thread, ...updated } : thread
    );
  };

  /**
   * Kept for app initialization. Does not block startup on the network: the
   * runtime flag and the thread list load in the background.
   */
  const loadPersistData = async () => {
    hasLoadedPersist.value = true;
    void loadRuntime().then(refreshThreads);
  };

  watch(currentWorkspaceId, () => {
    void refreshThreads();
  });

  return {
    SECTION_NODE_IDS,
    currentWorkspaceId,
    selectedNodeId,
    activeHistoryId,
    activeHistory,
    histories,
    threads,
    isLoadingThreads,
    threadsError,
    showReasoning,
    runtime,
    isAiAvailable,
    localToolsScan,
    hasLoadedPersist,
    selectNode,
    startNewChat,
    openThread,
    deleteHistory,
    renameHistory,
    refreshThreads,
    loadRuntime,
    loadPersistData,
    scanLocalTools,
    refreshLocalToolModels,
  };
});
