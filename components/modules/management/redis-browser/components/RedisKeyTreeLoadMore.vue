<script setup lang="ts">
import type { RedisMoreLoadState } from '../hooks/useRedisTreeData';

const props = defineProps<{
  listingId: string;
  loadState: RedisMoreLoadState;
}>();

const emit = defineEmits<{
  (e: 'load', listingId: string): void;
}>();

// This row is only rendered while it is on screen (or just below it, in the
// virtual list's overscan), so reaching it is what loads the next page.
// It fires again each time a page lands and the row is still in view.
watch(
  () => [props.listingId, props.loadState] as const,
  ([listingId, loadState]) => {
    if (loadState === 'idle') {
      emit('load', listingId);
    }
  },
  { immediate: true }
);
</script>

<template>
  <span hidden />
</template>
