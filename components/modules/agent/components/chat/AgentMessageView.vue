<script setup lang="ts">
import type { DynamicToolUIPart, ToolUIPart } from 'ai';
import {
  Message,
  MessageContent,
  MessageResponse,
} from '@/components/ai-elements/message';
import {
  Source,
  Sources,
  SourcesContent,
  SourcesTrigger,
} from '@/components/ai-elements/sources';
import { splitChatAttachments } from '~/core/helpers/chat-attachments';
import type {
  AgentCliModelMetadata,
  AgentPartSlot,
  DbAgentMessage,
} from '../../types';
// Exception to the module rule (components import types/constants only):
// slotting is a pure function of the parts, and the parts change in place
// while streaming, so it has to run here where they are copied.
import {
  buildAgentWorkSteps,
  groupAgentWorkSteps,
} from '../../utils/agentWorkSteps';
import { shortModelName, slotAgentMessageParts } from '../../utils/chatDisplay';
import { isQuizAnswers, parseQuizAnswers } from '../../utils/quizAnswers';
import AgentAttachedFile from './AgentAttachedFile.vue';
import AgentCliApprovalCard, {
  type AgentCliApprovalData,
} from './AgentCliApprovalCard.vue';
import AgentToolPart from './AgentToolPart.vue';
import AgentWorkSteps from './AgentWorkSteps.vue';
import AgentWorkSummary from './AgentWorkSummary.vue';

const props = defineProps<{
  message: DbAgentMessage;
  isStreaming: boolean;
  showReasoning: boolean;
  /** How long the answer took (`31s`), when known. */
  duration?: string;
  /** The model a local CLI agent answered with. */
  cliModel?: string;
  /** The open connection, named on approval cards. */
  connectionName?: string;
  /** The reply sent from this answer's clarification card. */
  quizAnswers?: string;
}>();

const emit = defineEmits<{
  approval: [approvalId: string, approved: boolean];
  'cli-approval': [approvalId: string, approved: boolean];
  'quiz-submit': [text: string];
}>();

type AnyPart = Record<string, any>;

const copied = ref(false);

// The AI SDK updates part objects in place (not reactive): shallow copies give
// child components new props on every message update.
const parts = computed(() =>
  ((props.message.parts ?? []) as AnyPart[]).map(part => ({ ...part }))
);

const slots = computed<AgentPartSlot[]>(() =>
  slotAgentMessageParts(parts.value)
);

const isToolPart = (part: AnyPart) =>
  part.type === 'dynamic-tool' ||
  (typeof part.type === 'string' && part.type.startsWith('tool-'));

/** Steps folded into "Worked for …": work parts, and every tool call. */
const workParts = computed(() =>
  parts.value.filter(
    (part, index) =>
      slots.value[index] === 'work' ||
      (isToolPart(part) && slots.value[index] === 'result')
  )
);

const visibleWorkParts = computed(() =>
  workParts.value.filter(
    part => part.type !== 'reasoning' || props.showReasoning
  )
);

const resultParts = computed(() =>
  parts.value.filter((_, index) => slots.value[index] === 'result')
);

const sources = computed(() =>
  parts.value.filter(part => part.type === 'source-url')
);

const answerText = computed(() =>
  resultParts.value
    .filter(part => part.type === 'text')
    .map(part => String(part.text ?? ''))
    .join('\n\n')
    .trim()
);

/** Still working: streaming and no final text yet. */
const isWorking = computed(() => props.isStreaming && !answerText.value);

const workRows = computed(() =>
  groupAgentWorkSteps(
    buildAgentWorkSteps(visibleWorkParts.value, isWorking.value)
  )
);

/** An approval card waits for the user. */
const isWaitingForApproval = computed(() =>
  resultParts.value.some(
    part =>
      part.state === 'approval-requested' ||
      (part.type === 'data-cli-approval' && part.data?.state === 'pending')
  )
);

/** What runs now, for "Working… · Running query". */
const currentStep = computed(() =>
  isWaitingForApproval.value
    ? 'Waiting for your approval'
    : workRows.value.at(-1)?.title
);

const showSummary = computed(
  () => isWorking.value || workRows.value.length > 0
);

/** One finished step reads fine on its own, without "Worked for …". */
const isSingleStep = computed(
  () => !isWorking.value && workRows.value.length === 1
);

const modelLabel = computed(
  () =>
    props.cliModel ??
    (props.message.metadata as AgentCliModelMetadata | undefined)?.cliModel
);

const asToolPart = (part: AnyPart) => part as ToolUIPart | DynamicToolUIPart;
const asCliApproval = (part: AnyPart) => part.data as AgentCliApprovalData;

/** The user's own text, without the hidden tool hints prefix. */
const stripHints = (text: string) =>
  text.replace(/^\[Tool hints\][\s\S]*?\n\n/, '');

const copyAnswer = async () => {
  if (!answerText.value) return;
  await navigator.clipboard.writeText(answerText.value);
  copied.value = true;
  setTimeout(() => (copied.value = false), 1500);
};
</script>

<template>
  <Message :from="message.role">
    <MessageContent
      v-if="message.role === 'user'"
      class="text-(length:--chat-font-size)"
    >
      <template v-for="(part, index) in parts" :key="index">
        <dl
          v-if="part.type === 'text' && isQuizAnswers(part.text)"
          class="flex flex-col gap-1.5"
        >
          <div
            v-for="(line, lineIndex) in parseQuizAnswers(part.text)"
            :key="lineIndex"
          >
            <dt v-if="line.question" class="text-xs text-muted-foreground">
              {{ line.question }}
            </dt>
            <dd>{{ line.answer }}</dd>
          </div>
          <dd
            v-if="!parseQuizAnswers(part.text).length"
            class="text-muted-foreground"
          >
            Skipped the questions
          </dd>
        </dl>
        <template v-else-if="part.type === 'text'">
          <template
            v-for="(segment, segmentIndex) in splitChatAttachments(
              stripHints(part.text)
            )"
            :key="segmentIndex"
          >
            <AgentAttachedFile
              v-if="segment.kind === 'file'"
              :name="segment.name"
              :content="segment.content"
            />
            <span
              v-else-if="segment.kind === 'skill'"
              class="flex h-7 w-fit items-center gap-1.5 rounded-lg border bg-background/60 px-2 text-xs font-medium"
              data-testid="agent-message-skill"
            >
              <Icon
                name="hugeicons:magic-wand-01"
                class="size-3.5! shrink-0 text-muted-foreground"
              />
              /{{ segment.name }}
            </span>
            <p v-else class="whitespace-pre-wrap">{{ segment.text }}</p>
          </template>
        </template>
      </template>
    </MessageContent>

    <div v-else class="flex w-full min-w-0 flex-col gap-2">
      <AgentWorkSteps v-if="isSingleStep" :rows="workRows" />
      <AgentWorkSummary
        v-else-if="showSummary"
        :is-working="isWorking"
        :duration="duration"
        :current-step="currentStep"
        :has-steps="workRows.length > 0"
      >
        <AgentWorkSteps :rows="workRows" />
      </AgentWorkSummary>

      <template
        v-for="(part, index) in resultParts"
        :key="`${message.id}-${index}`"
      >
        <MessageResponse
          v-if="part.type === 'text' && part.text.trim()"
          :content="part.text"
          :mode="isStreaming ? 'streaming' : 'static'"
          class="agent-answer text-(length:--chat-font-size) leading-relaxed [&_h1]:text-[1.3em]! [&_h2]:text-[1.15em]! [&_h3]:text-[1em]! [&_table]:rounded-none! [&_table]:border-0! [&_td]:px-3! [&_td]:py-1.5! [&_td]:font-normal! [&_th]:px-3! [&_th]:py-1.5! [&_th]:font-medium! [&_th]:text-muted-foreground [&_thead]:bg-transparent!"
        />

        <AgentToolPart
          v-else-if="isToolPart(part)"
          :part="asToolPart(part)"
          display="result"
          :connection-name="connectionName"
          :quiz-answers="quizAnswers"
          @approval="(id, ok) => emit('approval', id, ok)"
          @quiz-submit="emit('quiz-submit', $event)"
        />

        <AgentCliApprovalCard
          v-else-if="part.type === 'data-cli-approval'"
          :approval-id="part.id"
          :data="asCliApproval(part)"
          @answer="(id, ok) => emit('cli-approval', id, ok)"
        />
      </template>

      <Sources v-if="sources.length">
        <SourcesTrigger :count="sources.length" />
        <SourcesContent>
          <Source
            v-for="source in sources"
            :key="source.sourceId"
            :href="source.url"
            :title="source.title || source.url"
          />
        </SourcesContent>
      </Sources>

      <div
        v-if="!isStreaming && (answerText || modelLabel)"
        class="-mt-1 flex h-6 items-center gap-1 text-[11px] text-muted-foreground"
      >
        <span v-if="modelLabel" :title="`Answered by ${modelLabel}`">
          {{ shortModelName(modelLabel) }}
        </span>
        <Button
          v-if="answerText"
          variant="ghost"
          size="iconSm"
          class="size-6 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
          :title="copied ? 'Copied' : 'Copy answer'"
          @click="copyAnswer"
        >
          <Icon
            :name="copied ? 'hugeicons:tick-02' : 'hugeicons:copy-01'"
            class="size-3.5!"
          />
        </Button>
      </div>
    </div>
  </Message>
</template>
