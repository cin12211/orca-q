<script setup lang="ts">
import { Shimmer } from '@/components/ai-elements/shimmer';

/**
 * "Worked for 31s ›": the thinking and tool steps of one answer, folded
 * into one line. While the answer streams it reads "Working… · <step>".
 */
const props = defineProps<{
  isWorking: boolean;
  /** Formatted duration (`31s`), when known. */
  duration?: string;
  /** What runs now, e.g. "Run query". */
  currentStep?: string;
  /** False when there is nothing to open (no steps yet). */
  hasSteps: boolean;
}>();

const open = ref(false);

const label = computed(() => {
  if (props.isWorking) return 'Working…';
  return props.duration ? `Worked for ${props.duration}` : 'Worked';
});
</script>

<template>
  <Collapsible v-model:open="open" class="flex flex-col gap-1.5">
    <CollapsibleTrigger
      :disabled="!hasSteps"
      class="group/work flex w-fit items-center gap-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground disabled:cursor-default disabled:hover:text-muted-foreground"
    >
      <Shimmer v-if="isWorking" as="span" :duration="1.5">{{ label }}</Shimmer>
      <span v-else>{{ label }}</span>
      <span
        v-if="isWorking && currentStep"
        class="max-w-64 truncate text-muted-foreground/70"
      >
        · {{ currentStep }}
      </span>
      <Icon
        v-if="hasSteps"
        name="hugeicons:arrow-right-01"
        class="size-3.5! transition-transform"
        :class="open ? 'rotate-90' : ''"
      />
    </CollapsibleTrigger>
    <CollapsibleContent class="flex flex-col gap-1">
      <slot />
    </CollapsibleContent>
  </Collapsible>
</template>
