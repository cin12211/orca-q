import { lastAssistantMessageIsCompleteWithApprovalResponses } from 'ai';
import { useAiChat } from '~/core/composables/useAiChat';
import { useWorkspaceConnectionRoute } from '~/core/composables/useWorkspaceConnectionRoute';
import { getConnectionParams } from '~/core/helpers/connection-helper';
import { useSchemaStore } from '~/core/stores';
import { useAgentStore } from '~/core/stores/agentStore';
import { useManagementConnectionStore } from '~/core/stores/managementConnectionStore';
import { AiAgentKind } from '~/core/types/ai.types';
import {
  getAgentCommandOptionsByIds,
  type AgentCommandOptionId,
} from '../constants/command-options';
import { agentAiService } from '../services';
import type { DbAgentMessage } from '../types';

function buildMessageWithCommandHints(
  text: string,
  commandOptionIds: AgentCommandOptionId[]
): string {
  if (commandOptionIds.length === 0) return text;

  const options = getAgentCommandOptionsByIds(commandOptionIds);
  const hints = options.map(o => `${o.label}: ${o.promptHint}`).join('\n');

  return `[Tool hints]\n${hints}\n\n${text}`;
}

/**
 * One chat thread on the open connection. History lives in Mastra memory on
 * the local server, so each request carries only the newest message.
 */
export function useAgentChat() {
  const schemaStore = useSchemaStore();
  const connectionStore = useManagementConnectionStore();
  const agentStore = useAgentStore();
  const { workspaceId } = useWorkspaceConnectionRoute();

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
      return {
        threadId: agentStore.activeHistoryId.value,
        resourceId: workspaceId.value || agentStore.currentWorkspaceId.value,
        connectionId: connection?.id,
        connectionName: connection?.name,
        // CLI agents get an MCP grant for this connection.
        connection:
          chat.selectedKind.value === AiAgentKind.Cli ? connection : undefined,
        schemaSnapshots: schemaStore.activeSchemas || [],
        sendReasoning: agentStore.showReasoning.value,
        ...getConnectionParams(connection),
      };
    },
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });

  const loadThread = async (threadId: string) => {
    threadError.value = null;
    const known = agentStore.threads.value.some(
      thread => thread.id === threadId
    );
    if (!known) {
      chat.resetChat(threadId, []);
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

  watch(
    () => agentStore.activeHistoryId.value,
    threadId => void loadThread(threadId),
    { immediate: true }
  );

  // A finished turn may have created the thread or a title: refresh the list.
  watch(chat.status, (next, previous) => {
    if (next === 'ready' && previous !== 'ready') {
      void agentStore.refreshThreads();
    }
  });

  const sendMessage = async (
    text: string,
    commandOptionIds: AgentCommandOptionId[] = []
  ) => {
    await chat.sendMessage(
      buildMessageWithCommandHints(text, commandOptionIds)
    );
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
