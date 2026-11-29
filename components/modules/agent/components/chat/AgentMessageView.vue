<script setup lang="ts">
import type { DynamicToolUIPart, ToolUIPart } from 'ai';
import {
  Message,
  MessageContent,
  MessageResponse,
} from '@/components/ai-elements/message';
import {
  Reasoning,
  ReasoningContent,
  ReasoningTrigger,
} from '@/components/ai-elements/reasoning';
import {
  Source,
  Sources,
  SourcesContent,
  SourcesTrigger,
} from '@/components/ai-elements/sources';
import type { DbAgentMessage } from '../../types';
import AgentCliApprovalCard, {
  type AgentCliApprovalData,
} from './AgentCliApprovalCard.vue';
import AgentToolPart from './AgentToolPart.vue';

const props = defineProps<{
  message: DbAgentMessage;
  isStreaming: boolean;
  showReasoning: boolean;
}>();

const emit = defineEmits<{
  approval: [approvalId: string, approved: boolean];
  'cli-approval': [approvalId: string, approved: boolean];
  'quiz-submit': [text: string];
}>();

type AnyPart = Record<string, any>;

// The AI SDK updates part objects in place (not reactive): shallow copies give
// child components new props on every message update.
const parts = computed(() =>
  ((props.message.parts ?? []) as AnyPart[]).map(part => ({ ...part }))
);

const sources = computed(() =>
  parts.value.filter(part => part.type === 'source-url')
);

const isToolPart = (part: AnyPart) =>
  part.type === 'dynamic-tool' ||
  (typeof part.type === 'string' && part.type.startsWith('tool-'));

const asToolPart = (part: AnyPart) => part as ToolUIPart | DynamicToolUIPart;
const asCliApproval = (part: AnyPart) => part.data as AgentCliApprovalData;

/** The user's own text, without the hidden tool hints prefix. */
const stripHints = (text: string) =>
  text.replace(/^\[Tool hints\][\s\S]*?\n\n/, '');
</script>

<template>
  <Message :from="message.role">
    <MessageContent v-if="message.role === 'user'">
      <template v-for="(part, index) in parts" :key="index">
        <p v-if="part.type === 'text'" class="whitespace-pre-wrap">
          {{ stripHints(part.text) }}
        </p>
      </template>
    </MessageContent>

    <div v-else class="flex w-full min-w-0 flex-col gap-3">
      <template v-for="(part, index) in parts" :key="`${message.id}-${index}`">
        <MessageResponse
          v-if="part.type === 'text' && part.text"
          :content="part.text"
        />

        <Reasoning
          v-else-if="part.type === 'reasoning' && showReasoning && part.text"
          :is-streaming="isStreaming && part.state === 'streaming'"
          :default-open="false"
        >
          <ReasoningTrigger />
          <ReasoningContent :content="part.text" />
        </Reasoning>

        <AgentToolPart
          v-else-if="isToolPart(part)"
          :part="asToolPart(part)"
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
    </div>
  </Message>
</template>
