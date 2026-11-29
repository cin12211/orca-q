<script setup lang="ts">
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from '@/components/ai-elements/conversation';
import { resolveConnectionFamily } from '~/core/constants/connection-capabilities';
import { useSettingsModal } from '~/core/contexts/useSettingsModal';
import { useAgentStore } from '~/core/stores/agentStore';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import { useManagementConnectionStore } from '~/core/stores/managementConnectionStore';
import { AiAgentKind, AiLocalToolId } from '~/core/types/ai.types';
import { EConnectionFamily } from '~/core/types/entities/connection.entity';
import {
  AgentEmptyState,
  AgentMessageView,
  AgentPromptBox,
  type AgentEmptyStateKind,
} from '../components/chat';
import { AGENT_PROMPT_SUGGESTIONS } from '../constants/prompt-suggestions';
import { useAgentModelOptions } from '../hooks/useAgentModelOptions';
import { useAgentChat } from '../hooks/useDbAgentChat';
import type { AgentModelOption } from '../types';

const CLI_EFFORT_TOOLS = [AiLocalToolId.ClaudeCode, AiLocalToolId.Codex];

const props = defineProps<{
  /** Narrow layout for the right-side panel. */
  compact?: boolean;
}>();

const agentStore = useAgentStore();
const appConfigStore = useAppConfigStore();
const connectionStore = useManagementConnectionStore();
const { openSettings } = useSettingsModal();
const { options } = useAgentModelOptions();

const {
  messages,
  status,
  error,
  isLoadingThread,
  threadError,
  selectedKind,
  selectedProvider,
  selectedModel,
  hasApiKey,
  sendMessage,
  stopStream,
  clearError,
  addToolApprovalResponse,
  answerCliApproval,
} = useAgentChat();

const cliApprovalError = ref<string | null>(null);

const emptyState = computed<AgentEmptyStateKind | null>(() => {
  if (!agentStore.runtime.value) return 'loading';
  if (!agentStore.isAiAvailable.value) return 'web-runtime';
  if (!options.value.length) return 'no-provider';
  if (isLoadingThread.value) return 'loading';
  if (!messages.value.length) return 'welcome';
  return null;
});

const canChat = computed(
  () => agentStore.isAiAvailable.value && options.value.length > 0
);

const isBusy = computed(
  () => status.value === 'streaming' || status.value === 'submitted'
);

const connectionName = computed(
  () => connectionStore.selectedConnection?.name ?? ''
);

const suggestions = computed(() => {
  const connection = connectionStore.selectedConnection;
  const family = connection
    ? resolveConnectionFamily(connection)
    : EConnectionFamily.SQL;
  const list =
    AGENT_PROMPT_SUGGESTIONS[family] ??
    AGENT_PROMPT_SUGGESTIONS[EConnectionFamily.SQL];
  return props.compact ? list.slice(0, 2) : list;
});

/** Thinking level applies to reasoning models and to Claude Code / Codex. */
const effortSupported = computed(() => {
  if (selectedKind.value === AiAgentKind.Cli) {
    return CLI_EFFORT_TOOLS.includes(selectedProvider.value as AiLocalToolId);
  }
  const provider = appConfigStore.aiProviders.find(
    item => item.id === selectedProvider.value
  );
  const model = provider?.models.find(item => item.id === selectedModel.value);
  return model?.supportsReasoning !== false;
});

const visibleError = computed(
  () => threadError.value ?? cliApprovalError.value ?? error.value
);

const ensureSelection = () => {
  const match = options.value.find(
    option =>
      option.kind === selectedKind.value &&
      option.providerId === selectedProvider.value &&
      (option.modelId === selectedModel.value ||
        (option.kind === AiAgentKind.Cli && !selectedModel.value))
  );
  if (!match && options.value[0]) selectModel(options.value[0]);
};

function selectModel(option: AgentModelOption) {
  selectedKind.value = option.kind;
  selectedProvider.value = option.providerId;
  selectedModel.value = option.modelId;
  // The last pick becomes the default for new chats.
  appConfigStore.aiSelection = {
    kind: option.kind,
    providerId: option.providerId,
    modelId: option.modelId,
  };
}

const onSubmit = async (text: string) => {
  if (!hasApiKey.value || isBusy.value) return;
  clearError();
  cliApprovalError.value = null;
  await sendMessage(text);
};

const onToolApproval = (approvalId: string, approved: boolean) => {
  addToolApprovalResponse({ id: approvalId, approved });
};

const onCliApproval = async (approvalId: string, approved: boolean) => {
  try {
    await answerCliApproval(approvalId, approved);
  } catch (err) {
    cliApprovalError.value =
      err instanceof Error ? err.message : 'Could not send the answer.';
  }
};

const openAiSettings = () => openSettings('AI');

watch(options, ensureSelection, { immediate: true });

onMounted(() => {
  if (!agentStore.runtime.value) void agentStore.loadRuntime();
});
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <Conversation class="min-h-0 flex-1">
      <ConversationContent
        :class="
          props.compact
            ? 'gap-5 px-3 py-4'
            : 'mx-auto w-full max-w-4xl gap-6 px-6 py-6'
        "
      >
        <AgentEmptyState
          v-if="emptyState"
          :kind="emptyState"
          :connection-name="connectionName"
          :suggestions="suggestions"
          @scan="openAiSettings"
          @add-provider="openAiSettings"
          @suggest="onSubmit"
        />
        <AgentMessageView
          v-for="(message, index) in messages"
          v-else
          :key="message.id"
          :message="message"
          :is-streaming="isBusy && index === messages.length - 1"
          :show-reasoning="agentStore.showReasoning.value"
          @approval="onToolApproval"
          @cli-approval="onCliApproval"
          @quiz-submit="onSubmit"
        />
        <div
          v-if="status === 'submitted'"
          class="flex items-center gap-2 text-xs text-muted-foreground"
        >
          <Icon name="hugeicons:loading-03" class="size-3.5! animate-spin" />
          Thinking…
        </div>
      </ConversationContent>
      <ConversationScrollButton />
    </Conversation>

    <div
      v-if="canChat"
      :class="
        props.compact ? 'px-3 pb-3' : 'mx-auto w-full max-w-4xl px-6 pb-4'
      "
    >
      <div
        v-if="visibleError"
        class="mb-2 flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
      >
        <Icon name="hugeicons:alert-circle" class="mt-0.5 size-3.5! shrink-0" />
        <span class="flex-1 break-words">{{ visibleError }}</span>
        <Button
          size="xxs"
          variant="link"
          class="h-auto p-0"
          @click="openAiSettings"
        >
          AI settings
        </Button>
      </div>
      <AgentPromptBox
        :status="status"
        :disabled="!hasApiKey"
        :options="options"
        :kind="selectedKind"
        :provider-id="selectedProvider"
        :model-id="selectedModel"
        :effort="appConfigStore.aiReasoningEffort"
        :effort-supported="effortSupported"
        @update:effort="appConfigStore.aiReasoningEffort = $event"
        @submit="onSubmit"
        @stop="stopStream"
        @select-model="selectModel"
        @manage-models="openAiSettings"
      />
    </div>
  </div>
</template>
