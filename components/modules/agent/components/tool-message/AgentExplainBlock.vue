<script setup lang="ts">
import type { AgentExplainQueryResult } from '../../types';
import AgentBlockFrame from './AgentBlockFrame.vue';

const props = defineProps<{
  data: AgentExplainQueryResult;
}>();

const showRaw = ref(false);

const meta = computed(() => {
  const { slowestNode, estimatedCost, estimatedRows } = props.data;
  if (typeof estimatedCost === 'number') {
    return `${slowestNode} · cost ${estimatedCost.toFixed(2)}`;
  }
  if (typeof estimatedRows === 'number') {
    return `${slowestNode} · ~${estimatedRows.toLocaleString()} rows`;
  }
  return slowestNode;
});
</script>

<template>
  <AgentBlockFrame
    icon="hugeicons:flow-connection"
    title="Query plan"
    :meta="meta"
  >
    <p class="text-sm leading-6">{{ data.summary }}</p>

    <ul v-if="data.suggestions.length" class="mt-2.5 space-y-1.5">
      <li
        v-for="suggestion in data.suggestions"
        :key="suggestion"
        class="flex gap-2 text-sm leading-6"
      >
        <Icon
          name="hugeicons:idea-01"
          class="mt-1 size-3.5! shrink-0 text-amber-500"
        />
        <span>{{ suggestion }}</span>
      </li>
    </ul>

    <button
      type="button"
      class="mt-2.5 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      :aria-expanded="showRaw"
      @click="showRaw = !showRaw"
    >
      Raw plan
      <Icon
        name="hugeicons:arrow-right-01"
        class="size-3.5! transition-transform"
        :class="showRaw ? 'rotate-90' : ''"
      />
    </button>
    <pre
      v-if="showRaw"
      class="chat-code-text mt-2 max-h-72 overflow-auto rounded-lg bg-muted/60 px-3 py-2 leading-6"
      >{{ data.rawPlan }}</pre
    >
  </AgentBlockFrame>
</template>
