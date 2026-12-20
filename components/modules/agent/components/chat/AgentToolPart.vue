<script setup lang="ts">
import type { DynamicToolUIPart, ToolUIPart } from 'ai';
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
} from '@/components/ai-elements/tool';
import { AGENT_TOOL_TITLES } from '../../constants/tool-titles';
// Pure helpers shared with the message layout; exception to the module rule.
import { CLARIFICATION_TOOLS } from '../../utils/quizAnswers';
import { agentToolNameOf, resolveToolBlock } from '../../utils/toolBlocks';
import { BlockMessageQuiz } from '../block-message';
import AgentSqlApproval from './AgentSqlApproval.vue';
import { TOOL_BLOCK_COMPONENTS } from './tool-components';

const props = withDefaults(
  defineProps<{
    part: ToolUIPart | DynamicToolUIPart;
    /**
     * `result`: the approval card and the rich output only; the call itself
     * is a line in "Worked for …".
     */
    display?: 'full' | 'result';
    /** The open connection, named on the approval card. */
    connectionName?: string;
    /** The reply sent from this call's clarification card, once answered. */
    quizAnswers?: string;
  }>(),
  { display: 'full' }
);

const emit = defineEmits<{
  approval: [approvalId: string, approved: boolean];
  'quiz-submit': [text: string];
}>();

const isAnswering = ref(false);

const toolName = computed(() =>
  agentToolNameOf(props.part as unknown as Record<string, unknown>)
);

const block = computed(() =>
  resolveToolBlock(props.part as unknown as Record<string, unknown>)
);
const dbComponent = computed(() =>
  block.value ? TOOL_BLOCK_COMPONENTS[block.value.kind] : null
);

const title = computed(
  () => AGENT_TOOL_TITLES[toolName.value] ?? toolName.value.replace(/_/g, ' ')
);

const input = computed(
  () => props.part.input as Record<string, unknown> | undefined
);
const sql = computed(() =>
  typeof input.value?.sql === 'string' ? input.value.sql : ''
);

const isClarification = computed(() => CLARIFICATION_TOOLS.has(toolName.value));
const quiz = computed(
  () =>
    input.value as {
      context?: string;
      questions?: [];
    }
);

const approval = computed(() => (props.part as ToolUIPart).approval);

const approvalState = computed(() => {
  if (props.part.state === 'approval-requested') return 'pending';
  return approval.value?.approved === false ? 'declined' : 'approved';
});
const hasDbOutput = computed(() => Boolean(block.value));

/** In result mode a plain tool call has nothing to show. */
const hasContent = computed(
  () =>
    !isClarification.value &&
    (props.display !== 'result' || !!approval.value || hasDbOutput.value)
);

const answerApproval = (approved: boolean) => {
  if (!approval.value || isAnswering.value) return;
  isAnswering.value = true;
  emit('approval', approval.value.id, approved);
};
</script>

<template>
  <BlockMessageQuiz
    v-if="isClarification && part.state === 'output-available'"
    :tool-call-id="part.toolCallId"
    :context="String(quiz?.context ?? '')"
    :questions="quiz?.questions ?? []"
    :answers="quizAnswers"
    @submit="emit('quiz-submit', $event)"
  />

  <div v-else-if="hasContent" class="flex flex-col gap-2">
    <Tool
      v-if="display !== 'result'"
      :default-open="part.state === 'output-error'"
    >
      <ToolHeader
        v-if="part.type === 'dynamic-tool'"
        type="dynamic-tool"
        :state="part.state"
        :tool-name="part.toolName"
        :title="title"
      />
      <ToolHeader v-else :type="part.type" :state="part.state" :title="title" />
      <ToolContent>
        <ToolInput :input="part.input" />
        <ToolOutput
          v-if="!hasDbOutput"
          :output="part.output"
          :error-text="part.errorText"
        />
      </ToolContent>
    </Tool>

    <AgentSqlApproval
      v-if="approval"
      :state="approvalState"
      :sql="sql"
      :connection-name="connectionName"
      :busy="isAnswering"
      @answer="answerApproval"
    />

    <component :is="dbComponent" v-if="hasDbOutput" :data="block?.data" />
  </div>
</template>
