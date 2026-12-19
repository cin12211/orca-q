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
import AgentModelPicker from './AgentModelPicker.vue';

const props = defineProps<{
  status: ChatStatus;
  disabled?: boolean;
  placeholder?: string;
  options: AgentModelOption[];
  kind: AiAgentKind;
  providerId: string;
  modelId: string;
  effort: AiReasoningEffort;
  effortSupported: boolean;
  /** Effort levels the selected model accepts; absent when unknown. */
  effortLevels?: AiReasoningEffort[];
  /** The open connection, shown under the input. */
  connectionName?: string;
  /** What the agent may do on it, e.g. "Asks before writes". */
  accessLabel?: string;
  compact?: boolean;
}>();

const emit = defineEmits<{
  submit: [text: string];
  stop: [];
  'select-model': [option: AgentModelOption];
  'manage-models': [];
  'update:effort': [value: AiReasoningEffort];
}>();

const isBusy = computed(
  () => props.status === 'streaming' || props.status === 'submitted'
);

const onSubmit = (message: PromptInputMessage) => {
  const text = message.text.trim();
  if (!text) return;
  emit('submit', text);
};
</script>

<template>
  <PromptInput
    group-class="rounded-[22px] border-border/70 bg-background shadow-[0_4px_20px_-6px_rgb(0_0_0/0.12)] dark:shadow-none has-[[data-slot=input-group-control]:focus-visible]:ring-0 has-[[data-slot=input-group-control]:focus-visible]:border-border"
    @submit="onSubmit"
  >
    <PromptInputBody>
      <PromptInputTextarea
        :placeholder="placeholder ?? 'Ask about your data…'"
        :disabled="disabled"
        :class="
          compact
            ? 'min-h-10 px-3.5 pt-3 text-sm'
            : 'min-h-12 px-4 pt-3.5 text-sm'
        "
      />
    </PromptInputBody>
    <PromptInputFooter :class="compact ? 'px-2 pb-2' : 'px-2.5 pb-2.5'">
      <PromptInputTools class="min-w-0 gap-1.5">
        <span
          v-if="connectionName && !compact"
          class="flex min-w-0 items-center gap-1 truncate pl-1.5 text-[13px] text-amber-700 dark:text-amber-400"
          :title="
            accessLabel ? `${connectionName}: ${accessLabel}` : connectionName
          "
        >
          <span class="truncate">{{ connectionName }}</span>
          <span v-if="accessLabel" class="shrink-0 text-muted-foreground">
            · {{ accessLabel }}
          </span>
        </span>
      </PromptInputTools>
      <div class="flex shrink-0 items-center gap-1">
        <AgentModelPicker
          :options="options"
          :kind="kind"
          :provider-id="providerId"
          :model-id="modelId"
          :effort="effort"
          :effort-supported="effortSupported"
          :effort-levels="effortLevels"
          :disabled="isBusy"
          @select="emit('select-model', $event)"
          @update:effort="emit('update:effort', $event)"
          @manage="emit('manage-models')"
        />
        <PromptInputSubmit
          :status="status"
          :disabled="disabled && status !== 'streaming'"
          class="size-8 rounded-full"
          @click="
            (event: MouseEvent) => {
              if (isBusy) {
                event.preventDefault();
                emit('stop');
              }
            }
          "
        >
          <Icon
            v-if="status === 'submitted'"
            name="hugeicons:loading-03"
            class="size-4! animate-spin"
          />
          <Icon
            v-else-if="status === 'streaming'"
            name="hugeicons:stop"
            class="size-4!"
          />
          <Icon v-else name="hugeicons:arrow-up-02" class="size-4!" />
        </PromptInputSubmit>
      </div>
    </PromptInputFooter>
  </PromptInput>
</template>
