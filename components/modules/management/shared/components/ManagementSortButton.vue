<script setup lang="ts">
import type { TreeSortOrder } from '~/components/base/tree-folder/types';

interface Props {
  /** Offer the data order as a third state (off for lists with no meaningful order). */
  allowOriginal?: boolean;
}

const props = withDefaults(defineProps<Props>(), { allowOriginal: true });

const sortOrder = defineModel<TreeSortOrder>({ default: null });

const STATES = {
  asc: { icon: 'hugeicons:sorting-a-z-01', label: 'Sorted A → Z' },
  desc: { icon: 'hugeicons:sorting-z-a-01', label: 'Sorted Z → A' },
  original: { icon: 'hugeicons:sorting-05', label: 'Original order' },
} as const;

const current = computed(() => STATES[sortOrder.value ?? 'original']);

const onCycle = () => {
  if (sortOrder.value === 'asc') sortOrder.value = 'desc';
  else if (sortOrder.value === 'desc')
    sortOrder.value = props.allowOriginal ? null : 'asc';
  else sortOrder.value = 'asc';
};
</script>

<template>
  <Tooltip>
    <TooltipTrigger as-child>
      <Button
        size="iconSm"
        variant="ghost"
        :aria-label="current.label"
        @click="onCycle"
      >
        <Icon :name="current.icon" class="size-4! min-w-4" />
      </Button>
    </TooltipTrigger>
    <TooltipContent>{{ current.label }}</TooltipContent>
  </Tooltip>
</template>
