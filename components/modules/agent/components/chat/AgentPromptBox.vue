<script setup lang="ts">
import type { ChatStatus } from 'ai';
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  type PromptInputMessage,
} from '@/components/ai-elements/prompt-input';
import type { AiAgentKind, AiReasoningEffort } from '~/core/types/ai.types';
import type { AgentModelOption } from '../../types';
import AgentEffortPicker from './AgentEffortPicker.vue';
import AgentModelPicker from './AgentModelPicker.vue';

defineProps<{
  status: ChatStatus;
  disabled?: boolean;
  placeholder?: string;
  options: AgentModelOption[];
  kind: AiAgentKind;
  providerId: string;
  modelId: string;
  effort: AiReasoningEffort;
  effortSupported: boolean;
}>();

const emit = defineEmits<{
  submit: [text: string];
  stop: [];
  'select-model': [option: AgentModelOption];
  'manage-models': [];
  'update:effort': [value: AiReasoningEffort];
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
        <AgentEffortPicker
          :effort="effort"
          :supported="effortSupported"
          :disabled="status === 'streaming' || status === 'submitted'"
          @update:effort="emit('update:effort', $event)"
        />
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
