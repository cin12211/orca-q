<script setup lang="ts">
import type { ChatStatus } from 'ai';
import {
  PromptInput,
  PromptInputBody,
  PromptInputButton,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  type PromptInputMessage,
} from '@/components/ai-elements/prompt-input';
import type { AiAgentKind } from '~/core/types/ai.types';
import type { AgentModelOption } from '../../types';
import AgentModelPicker from './AgentModelPicker.vue';

defineProps<{
  status: ChatStatus;
  disabled?: boolean;
  placeholder?: string;
  options: AgentModelOption[];
  kind: AiAgentKind;
  providerId: string;
  modelId: string;
  showReasoning: boolean;
}>();

const emit = defineEmits<{
  submit: [text: string];
  stop: [];
  'select-model': [option: AgentModelOption];
  'manage-models': [];
  'update:showReasoning': [value: boolean];
}>();

const onSubmit = (message: PromptInputMessage) => {
  const text = message.text.trim();
  if (text) emit('submit', text);
};
</script>

<template>
  <PromptInput class="bg-background" @submit="onSubmit">
    <PromptInputBody>
      <PromptInputTextarea
        :placeholder="placeholder ?? 'Ask about your data… (Enter to send)'"
        :disabled="disabled"
        class="min-h-12 text-sm"
      />
    </PromptInputBody>
    <PromptInputFooter>
      <PromptInputTools>
        <AgentModelPicker
          :options="options"
          :kind="kind"
          :provider-id="providerId"
          :model-id="modelId"
          :disabled="status === 'streaming' || status === 'submitted'"
          @select="emit('select-model', $event)"
          @manage="emit('manage-models')"
        />
        <PromptInputButton
          size="sm"
          :variant="showReasoning ? 'secondary' : 'ghost'"
          :title="showReasoning ? 'Hide thinking' : 'Show thinking'"
          @click="emit('update:showReasoning', !showReasoning)"
        >
          <Icon name="hugeicons:idea-01" class="size-3.5!" />
          <span class="text-xs">Thinking</span>
        </PromptInputButton>
      </PromptInputTools>
      <PromptInputSubmit
        :status="status"
        :disabled="disabled && status !== 'streaming'"
        @click="
          (event: MouseEvent) => {
            if (status === 'streaming' || status === 'submitted') {
              event.preventDefault();
              emit('stop');
            }
          }
        "
      />
    </PromptInputFooter>
  </PromptInput>
</template>
