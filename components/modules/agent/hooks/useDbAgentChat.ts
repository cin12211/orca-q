import { lastAssistantMessageIsCompleteWithApprovalResponses } from 'ai';
import { useAiChat } from '~/core/composables/useAiChat';
import { useWorkspaceConnectionRoute } from '~/core/composables/useWorkspaceConnectionRoute';
import { getConnectionParams } from '~/core/helpers/connection-helper';
import { useSchemaStore } from '~/core/stores';
import { useAgentStore } from '~/core/stores/agentStore';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import { useManagementConnectionStore } from '~/core/stores/managementConnectionStore';
import { agentAiService } from '../services';
import type {
  AgentCliModelMetadata,
  AgentQueryFileActionData,
  DbAgentMessage,
} from '../types';
import { agentToolNameOf } from '../utils/toolBlocks';
import { useAgentModelOptions } from './useAgentModelOptions';
import { useQueryFileActions } from './useQueryFileActions';

/**
 * One chat thread on the open connection. History lives in Mastra memory on
 * the local server, so each request carries only the newest message.
 */
export function useAgentChat(
  options: {
    /** The AI sidebar of a raw-query file: tell the agent which file it is. */
    openQueryFileId?: () => string | undefined;
  } = {}
) {
  const schemaStore = useSchemaStore();
  const connectionStore = useManagementConnectionStore();
  const agentStore = useAgentStore();
  const appConfigStore = useAppConfigStore();
  const { workspaceId } = useWorkspaceConnectionRoute();
  const { resolveEffort } = useAgentModelOptions();
  const queryFileActions = useQueryFileActions();

  /** Does what the agent's file tools ask, and answers the server. */
  const onQueryFileAction = async (
    id: string,
    data: AgentQueryFileActionData
  ) => {
    try {
      const result = await queryFileActions.runAction(data);
      await agentAiService.answerQueryFileAction(id, { ok: true, result });
    } catch (error) {
      await agentAiService
        .answerQueryFileAction(id, {
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        })
        .catch(() => {});
    }
  };

  const isLoadingThread = ref(false);
  const threadError = ref<string | null>(null);

  watchEffect(() => {
    if (workspaceId.value)
      agentStore.currentWorkspaceId.value = workspaceId.value;
  });

  const chat = useAiChat<DbAgentMessage>({
    api: '/api/ai/agent',
    sendLastMessageOnly: true,
    body: () => {
      const connection = connectionStore.selectedConnection;
      const openQueryFileId = options.openQueryFileId?.();
      return {
        threadId: agentStore.activeHistoryId.value,
        resourceId: workspaceId.value || agentStore.currentWorkspaceId.value,
        // Used by the server only when this message creates the thread.
        projectId: agentStore.activeProjectId.value ?? undefined,
        connectionId: connection?.id,
        connectionName: connection?.name,
        // Family routing on the server, and the MCP grant for CLI agents.
        connection,
        schemaSnapshots: schemaStore.activeSchemas || [],
        // `get_time` answers in the user's own zone.
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        sendReasoning: agentStore.showReasoning.value,
        reasoningEffort: resolveEffort(
          appConfigStore.aiReasoningEffort,
          appConfigStore.aiSelection
        ),
        openQueryFile: openQueryFileId
          ? queryFileActions.describeOpenFile(openQueryFileId)
          : undefined,
        ...getConnectionParams(connection),
      };
    },
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    onData: part => {
      if (part.type === 'data-query-file-action' && part.id) {
        void onQueryFileAction(part.id, part.data as AgentQueryFileActionData);
      }
    },
    onBackgroundFinish: () => {
      void agentStore.refreshThreads();
      setTimeout(() => void agentStore.refreshThreads(), 4000);
    },
  });

  // Running threads of this chat, for the sidebar's running mark.
  let reportedRunning = new Set<string>();
  watch(
    chat.runningIds,
    ids => {
      const next = new Set(ids);
      for (const id of reportedRunning) {
        if (!next.has(id)) agentStore.setThreadRunning(id, false);
      }
      for (const id of next) agentStore.setThreadRunning(id, true);
      reportedRunning = next;
    },
    { immediate: true }
  );
  onScopeDispose(() => {
    for (const id of reportedRunning) agentStore.setThreadRunning(id, false);
  });

  /** A new chat in a project starts on the project's model and effort. */
  const applyProjectDefaults = () => {
    const settings = agentStore.activeProject.value?.settings;
    if (!settings) return;
    if (settings.selection) {
      chat.selectedKind.value = settings.selection.kind;
      chat.selectedProvider.value = settings.selection.providerId;
      chat.selectedModel.value = settings.selection.modelId;
    }
    if (settings.reasoningEffort) {
      appConfigStore.aiReasoningEffort = settings.reasoningEffort;
    }
  };

  const loadThread = async (threadId: string) => {
    threadError.value = null;
    // Still answering in the background: show it live.
    if (chat.hasLiveChat(threadId)) {
      chat.resetChat(threadId);
      return;
    }
    const known = agentStore.threads.value.some(
      thread => thread.id === threadId
    );
    if (!known) {
      chat.resetChat(threadId, []);
      if (agentStore.newChatProjectId.value) applyProjectDefaults();
      return;
    }

    isLoadingThread.value = true;
    try {
      const { messages } = await agentAiService.getThread(threadId);
      chat.resetChat(threadId, messages as DbAgentMessage[]);
    } catch (error) {
      threadError.value =
        error instanceof Error ? error.message : 'Could not open this chat.';
      chat.resetChat(threadId, []);
    } finally {
      isLoadingThread.value = false;
    }
  };

  // Complete the CLI model list without a trip to Settings > AI.
  watch(
    () => agentStore.isAiAvailable.value,
    available => {
      if (available) agentStore.refreshLocalToolModels();
    },
    { immediate: true }
  );

  watch(
    () => agentStore.activeHistoryId.value,
    threadId => void loadThread(threadId),
    { immediate: true }
  );

  // A finished turn may have created the thread; its generated title lands a
  // moment later, so refresh again shortly after.
  watch(chat.status, (next, previous) => {
    if (next === 'ready' && previous !== 'ready') {
      rememberCliModel();
      refreshSkillsIfChanged();
      void agentStore.refreshThreads();
      setTimeout(() => void agentStore.refreshThreads(), 4000);
    }
  });

  // The agent created or changed a skill: the "/" list and Settings follow.
  const SKILL_EDIT_TOOLS = new Set(['create_skill', 'update_skill']);
  const refreshSkillsIfChanged = () => {
    const last = chat.messages.value.at(-1);
    if (last?.role !== 'assistant') return;
    const touched = (last.parts ?? []).some(part =>
      SKILL_EDIT_TOOLS.has(agentToolNameOf(part as Record<string, unknown>))
    );
    if (touched) void agentStore.refreshSkills();
  };

  // Remember which model a CLI alias answered with, for the model picker.
  // The SDK mutates messages in place, so read them once a turn ends.
  const rememberCliModel = () => {
    const last = chat.messages.value.at(-1);
    if (last?.role !== 'assistant') return;
    const metadata = last.metadata as AgentCliModelMetadata | undefined;
    if (!metadata?.cliModel || !metadata.cliAgentId) return;
    const key = `${metadata.cliAgentId}:${metadata.cliModelId ?? 'default'}`;
    const resolved = appConfigStore.aiLocalTools.resolvedModels;
    if (resolved[key] === metadata.cliModel) return;
    appConfigStore.aiLocalTools.resolvedModels = {
      ...resolved,
      [key]: metadata.cliModel,
    };
  };

  const sendMessage = async (text: string) => {
    await chat.sendMessage(text);
  };

  const answerCliApproval = (approvalId: string, approved: boolean) =>
    agentAiService.answerCliApproval(approvalId, approved);

  return {
    ...chat,
    isLoadingThread,
    threadError,
    sendMessage,
    answerCliApproval,
  };
}
