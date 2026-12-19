<script setup lang="ts">
import { AiReasoningEffort } from '~/core/types/ai.types';
import { AGENT_EFFORT_OPTIONS } from '../../constants/reasoning-effort';

const props = defineProps<{
  effort: AiReasoningEffort;
  /** False when the selected model or agent has no thinking control. */
  supported: boolean;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  'update:effort': [value: AiReasoningEffort];
}>();

const current = computed(
  () =>
    AGENT_EFFORT_OPTIONS.find(option => option.value === props.effort) ??
    AGENT_EFFORT_OPTIONS[0]
);
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child :disabled="disabled || !supported">
      <Button
        variant="ghost"
        size="xs"
        class="gap-1 text-muted-foreground"
        :title="
          supported
            ? 'Thinking level'
            : 'This model has no thinking level to choose'
        "
      >
        <Icon name="hugeicons:idea-01" class="size-3.5!" />
        <span class="text-xs">
          Thinking: {{ supported ? current.label : 'n/a' }}
        </span>
        <Icon name="hugeicons:arrow-down-01" class="size-3!" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" class="w-56">
      <DropdownMenuLabel class="text-xs">Thinking level</DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuRadioGroup
        :model-value="effort"
        @update:model-value="emit('update:effort', $event as AiReasoningEffort)"
      >
        <DropdownMenuRadioItem
          v-for="option in AGENT_EFFORT_OPTIONS"
          :key="option.value"
          :value="option.value"
          class="cursor-pointer"
        >
          <div class="flex flex-col">
            <span class="text-xs">{{ option.label }}</span>
            <span class="text-[11px] text-muted-foreground">
              {{ option.description }}
            </span>
          </div>
        </DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
