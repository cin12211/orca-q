<script setup lang="ts">
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from '@/components/ai-elements/conversation';
import { resolveConnectionFamily } from '~/core/constants/connection-capabilities';
import { useSettingsModal } from '~/core/contexts/useSettingsModal';
import {
  CHAT_TEXT_FILE_MAX_BYTES,
  formatChatAttachment,
  formatChatSkill,
  type ChatTextAttachment,
} from '~/core/helpers/chat-attachments';
import { useAgentStore } from '~/core/stores/agentStore';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import { useManagementConnectionStore } from '~/core/stores/managementConnectionStore';
import { AiAgentKind, AiLocalToolId } from '~/core/types/ai.types';
import { EConnectionFamily } from '~/core/types/entities/connection.entity';
import {
  AgentAttachmentsPanel,
  AgentChatHeader,
  AgentEmptyState,
  AgentMessageView,
  AgentPromptBox,
  AgentWorkSummary,
  type AgentEmptyStateKind,
} from '../components/chat';
import {
  AGENT_THINKING_STYLE_KEY,
  type AgentThinkingStyle,
} from '../constants';
import { AGENT_PROMPT_SUGGESTIONS } from '../constants/prompt-suggestions';
import {
  useAgentAttachments,
  useAgentChatLayout,
  useAttachmentsPanelWidth,
} from '../hooks';
import { useAgentModelOptions } from '../hooks/useAgentModelOptions';
import { useAgentChat } from '../hooks/useDbAgentChat';
import type { AgentAttachment, AgentModelOption } from '../types';

const CLI_EFFORT_TOOLS = [AiLocalToolId.ClaudeCode, AiLocalToolId.Codex];

const props = defineProps<{
  /** Narrow layout for the right-side panel. */
  compact?: boolean;
}>();

const route = useRoute();
const agentStore = useAgentStore();
const appConfigStore = useAppConfigStore();

// Settings › AI › Chat: how the "Working…" labels animate.
provide(
  AGENT_THINKING_STYLE_KEY,
  computed(
    () => appConfigStore.chatUiConfigs.thinkingStyle as AgentThinkingStyle
  )
);
const connectionStore = useManagementConnectionStore();
const { openSettings } = useSettingsModal();
const { options, findOption, resolveEffort } = useAgentModelOptions();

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
} = useAgentChat({
  // Only the side panel of a raw-query file tells the agent which file it is.
  openQueryFileId: () => {
    if (!props.compact) return undefined;
    const fileId = route.params.fileId;
    return typeof fileId === 'string' ? fileId : undefined;
  },
});

const cliApprovalError = ref<string | null>(null);
const chatRootRef = ref<HTMLElement | null>(null);

const {
  isOpen: isAttachmentsOpen,
  attachments,
  highlightedMessageId,
  reveal: revealAttachment,
  copyCode,
  openInSqlEditor,
  download: downloadAttachment,
} = useAgentAttachments(messages, chatRootRef);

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

const connectionFamily = computed(() => {
  const connection = connectionStore.selectedConnection;
  return connection ? resolveConnectionFamily(connection) : undefined;
});

/** What the agent may do on the open connection. */
const accessLabel = computed(() => {
  if (!connectionFamily.value) return undefined;
  return connectionFamily.value === EConnectionFamily.SQL
    ? 'Asks before writes'
    : 'Read only';
});

const { layouts } = useAgentChatLayout(messages, isBusy);

/** The question is sent and nothing came back yet. */
const isWaitingForFirstPart = computed(
  () => status.value === 'submitted' && messages.value.at(-1)?.role === 'user'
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

const currentSelection = computed(() => ({
  kind: selectedKind.value,
  providerId: selectedProvider.value,
  modelId: selectedModel.value,
}));

/** Effort applies to reasoning models and to Claude Code / Codex. */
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

const threadTitle = computed(
  () => agentStore.activeHistory.value?.title || 'New Chat'
);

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

const onSubmit = async (
  text: string,
  files: ChatTextAttachment[] = [],
  skills: string[] = []
) => {
  if (!hasApiKey.value || isBusy.value) return;
  clearError();
  cliApprovalError.value = null;
  // Files and "/" skills ride inside the message text, so the chat shows
  // them and memory keeps them.
  await sendMessage(
    [text, ...files.map(formatChatAttachment), ...skills.map(formatChatSkill)]
      .filter(Boolean)
      .join('\n\n')
  );
};

/** API agents load skills; local CLI agents do not use them yet. */
const promptSkills = computed(() =>
  selectedKind.value === AiAgentKind.Cli
    ? []
    : agentStore.skills.value.filter(skill => skill.enabled)
);

const promptBoxRef = ref<InstanceType<typeof AgentPromptBox> | null>(null);
/** Counts enter/leave pairs, which fire for every child the drag crosses. */
const fileDragDepth = ref(0);
const isDraggingFiles = computed(() => fileDragDepth.value > 0);

const hasFiles = (event: DragEvent) =>
  !!event.dataTransfer?.types?.includes('Files');

const onFileDragEnter = (event: DragEvent) => {
  if (!hasFiles(event) || !canChat.value) return;
  event.preventDefault();
  fileDragDepth.value += 1;
};

const onFileDragLeave = (event: DragEvent) => {
  if (!hasFiles(event)) return;
  fileDragDepth.value = Math.max(0, fileDragDepth.value - 1);
};

const onFileDragOver = (event: DragEvent) => {
  if (hasFiles(event) && canChat.value) event.preventDefault();
};

const onFileDrop = (event: DragEvent) => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  fileDragDepth.value = 0;
  if (canChat.value && event.dataTransfer?.files.length) {
    promptBoxRef.value?.addFiles(event.dataTransfer.files);
  }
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

const renameThread = async (title: string) => {
  const thread = agentStore.activeHistory.value;
  if (thread) await agentStore.renameHistory(thread.id, title);
};

const chatShellRef = ref<HTMLElement | null>(null);
const {
  width: attachmentsWidth,
  isResizing: isResizingAttachments,
  startResize: startAttachmentsResize,
  nudge: nudgeAttachments,
  reset: resetAttachmentsWidth,
} = useAttachmentsPanelWidth(chatShellRef);

const onSelectAttachment = (item: AgentAttachment) => {
  // The narrow panel covers the chat, so get out of the way first.
  if (props.compact) isAttachmentsOpen.value = false;
  void nextTick(() => revealAttachment(item));
};

watch(options, ensureSelection, { immediate: true });

onMounted(() => {
  if (!agentStore.runtime.value) void agentStore.loadRuntime();
});
</script>

<template>
  <!-- The attachments panel sits beside the whole chat column, header included. -->
  <!-- Settings › AI › Chat sets the code size (the text size is per message). -->
  <div
    ref="chatShellRef"
    :class="isResizingAttachments ? 'cursor-col-resize select-none' : ''"
    class="relative flex h-full min-h-0 [&_pre]:text-(length:--chat-code-font-size)! [&_pre_code]:text-(length:--chat-code-font-size)!"
  >
    <!-- In the side panel the attachments list takes the chat's place. -->
    <div
      v-show="!(compact && isAttachmentsOpen)"
      ref="chatRootRef"
      class="relative flex min-h-0 min-w-0 flex-1 flex-col"
      @dragenter="onFileDragEnter"
      @dragleave="onFileDragLeave"
      @dragover="onFileDragOver"
      @drop="onFileDrop"
      @drop.capture="fileDragDepth = 0"
    >
      <div
        v-if="isDraggingFiles"
        class="pointer-events-none absolute inset-2 z-20 flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-primary/40 bg-background/85 text-sm backdrop-blur-[1px]"
      >
        <Icon name="hugeicons:file-upload" class="size-6! text-primary" />
        <span class="font-medium">Drop text files to attach</span>
        <span class="text-xs text-muted-foreground">
          SQL, CSV, JSON, Markdown, logs… up to
          {{ CHAT_TEXT_FILE_MAX_BYTES / 1024 }} KB each
        </span>
      </div>
      <AgentChatHeader
        :title="threadTitle"
        :can-rename="!!agentStore.activeHistory.value"
        :attachment-count="attachments.length"
        :attachments-open="isAttachmentsOpen"
        :compact="compact"
        :threads="agentStore.histories.value"
        :active-thread-id="agentStore.activeHistoryId.value"
        @rename="renameThread"
        @new-thread="agentStore.startNewChat()"
        @open-thread="agentStore.openThread($event)"
        @toggle-attachments="isAttachmentsOpen = !isAttachmentsOpen"
      />
      <AgentEmptyState
        v-if="emptyState"
        class="min-h-0 flex-1 overflow-y-auto"
        :kind="emptyState"
        :connection-name="connectionName"
        :suggestions="suggestions"
        @scan="openAiSettings"
        @add-provider="openAiSettings"
        @suggest="onSubmit"
      />
      <Conversation v-else class="min-h-0 flex-1">
        <ConversationContent
          :class="
            props.compact
              ? 'gap-5 px-3 py-4'
              : 'mx-auto w-full max-w-4xl gap-6 px-6 py-6'
          "
        >
          <template v-for="(layout, index) in layouts" :key="layout.message.id">
            <div
              v-if="layout.separator"
              class="flex items-center gap-3 text-xs text-muted-foreground"
            >
              <span class="h-px flex-1 bg-border" />
              {{ layout.separator }}
              <span class="h-px flex-1 bg-border" />
            </div>
            <div
              :data-agent-message-id="layout.message.id"
              class="scroll-mt-4 rounded-2xl transition-shadow duration-500"
              :class="
                highlightedMessageId === layout.message.id
                  ? 'ring-2 ring-primary/25 ring-offset-8 ring-offset-background'
                  : ''
              "
            >
              <AgentMessageView
                :message="layout.message"
                :is-streaming="isBusy && index === layouts.length - 1"
                :show-reasoning="agentStore.showReasoning.value"
                :duration="layout.duration"
                :cli-model="layout.cliModel"
                :connection-name="connectionName"
                :quiz-answers="layout.quizAnswers"
                @approval="onToolApproval"
                @cli-approval="onCliApproval"
                @quiz-submit="onSubmit"
              />
            </div>
          </template>
          <AgentWorkSummary
            v-if="!emptyState && isWaitingForFirstPart"
            is-working
            :has-steps="false"
          />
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
          <Icon
            name="hugeicons:alert-circle"
            class="mt-0.5 size-3.5! shrink-0"
          />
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
          ref="promptBoxRef"
          :status="status"
          :disabled="!hasApiKey"
          :options="options"
          :kind="selectedKind"
          :provider-id="selectedProvider"
          :model-id="selectedModel"
          :effort="
            resolveEffort(appConfigStore.aiReasoningEffort, currentSelection)
          "
          :effort-levels="findOption(currentSelection)?.efforts"
          :effort-supported="effortSupported"
          :connection-name="connectionName"
          :access-label="accessLabel"
          :placeholder="
            connectionName ? `Ask about ${connectionName}…` : undefined
          "
          :compact="compact"
          :skills="promptSkills"
          @update:effort="appConfigStore.aiReasoningEffort = $event"
          @submit="onSubmit"
          @stop="stopStream"
          @select-model="selectModel"
          @manage-models="openAiSettings"
        />
      </div>
    </div>
    <!-- Drag the panel's left edge to resize; double-click resets it. -->
    <div
      v-if="isAttachmentsOpen && !compact"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize attachments"
      tabindex="0"
      class="relative z-10 w-px shrink-0 cursor-col-resize bg-border outline-none after:absolute after:inset-y-0 after:-left-1.5 after:w-3 focus-visible:bg-primary"
      :class="isResizingAttachments ? 'bg-primary' : 'hover:bg-primary/60'"
      @pointerdown="startAttachmentsResize"
      @dblclick="resetAttachmentsWidth"
      @keydown.left.prevent="nudgeAttachments(16)"
      @keydown.right.prevent="nudgeAttachments(-16)"
    />
    <AgentAttachmentsPanel
      v-if="isAttachmentsOpen"
      :items="attachments"
      :compact="compact"
      :class="compact ? 'min-w-0 flex-1' : 'shrink-0'"
      :style="
        compact
          ? undefined
          : {
              width: `${attachmentsWidth}px`,
              // A narrower window shrinks the panel before the chat.
              maxWidth: 'calc(100% - 420px)',
              minWidth: '260px',
            }
      "
      @close="isAttachmentsOpen = false"
      @select="onSelectAttachment"
      @copy="copyCode"
      @open-sql="openInSqlEditor"
      @download="downloadAttachment"
    />
  </div>
</template>
