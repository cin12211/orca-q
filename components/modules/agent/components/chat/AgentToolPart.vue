<script setup lang="ts">
import type { DynamicToolUIPart, ToolUIPart } from 'ai';
import { CodeBlock } from '@/components/ai-elements/code-block';
import {
  Confirmation,
  ConfirmationAccepted,
  ConfirmationAction,
  ConfirmationActions,
  ConfirmationRejected,
  ConfirmationRequest,
  ConfirmationTitle,
} from '@/components/ai-elements/confirmation';
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
} from '@/components/ai-elements/tool';
import { AGENT_TOOL_TITLES } from '../../constants/tool-titles';
import { AgentToolName, type DbAgentToolName } from '../../types';
import { BlockMessageQuiz } from '../block-message';
import { TOOL_COMPONENT_MAP } from './tool-components';

const props = defineProps<{
  part: ToolUIPart | DynamicToolUIPart;
}>();

const emit = defineEmits<{
  approval: [approvalId: string, approved: boolean];
  'quiz-submit': [text: string];
}>();

const toolName = computed(() =>
  props.part.type === 'dynamic-tool'
    ? props.part.toolName
    : props.part.type.replace(/^tool-/, '')
);

const dbComponent = computed(() =>
  props.part.type === 'dynamic-tool'
    ? null
    : (TOOL_COMPONENT_MAP[toolName.value as DbAgentToolName] ?? null)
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

const isClarification = computed(
  () => toolName.value === AgentToolName.AskClarification
);
const quiz = computed(
  () =>
    input.value as {
      context?: string;
      questions?: [];
    }
);

const approval = computed(() => (props.part as ToolUIPart).approval);
const hasDbOutput = computed(
  () => props.part.state === 'output-available' && Boolean(dbComponent.value)
);
</script>

<template>
  <BlockMessageQuiz
    v-if="isClarification && part.state === 'output-available'"
    :tool-call-id="part.toolCallId"
    :context="String(quiz?.context ?? '')"
    :questions="quiz?.questions ?? []"
    @submit="emit('quiz-submit', $event)"
  />

  <div v-else-if="!isClarification" class="flex flex-col gap-2">
    <Tool :default-open="part.state !== 'output-available' || !hasDbOutput">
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

    <Confirmation v-if="approval" :approval="approval" :state="part.state">
      <ConfirmationTitle>
        <ConfirmationRequest>
          This statement changes data. Run it?
        </ConfirmationRequest>
        <ConfirmationAccepted>
          <span>Statement approved.</span>
        </ConfirmationAccepted>
        <ConfirmationRejected>
          <span>Statement declined — nothing was changed.</span>
        </ConfirmationRejected>
      </ConfirmationTitle>
      <ConfirmationRequest>
        <CodeBlock v-if="sql" :code="sql" language="sql" class="my-2" />
      </ConfirmationRequest>
      <ConfirmationActions>
        <ConfirmationAction
          variant="outline"
          @click="emit('approval', approval.id, false)"
        >
          Decline
        </ConfirmationAction>
        <ConfirmationAction @click="emit('approval', approval.id, true)">
          Run statement
        </ConfirmationAction>
      </ConfirmationActions>
    </Confirmation>

    <component :is="dbComponent" v-if="hasDbOutput" :data="part.output" />
  </div>
</template>
