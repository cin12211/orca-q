<script setup lang="ts">
import { CodeBlock } from '@/components/ai-elements/code-block';
import type { AgentGenerateQueryResult } from '../../types';
import AgentBlockFrame from './AgentBlockFrame.vue';

defineProps<{
  data: AgentGenerateQueryResult;
}>();
</script>

<template>
  <AgentBlockFrame
    icon="hugeicons:source-code"
    title="Query"
    :meta="data.isMutation ? 'Changes data' : 'Read only'"
    :sql="data.sql"
    flush
  >
    <p v-if="data.explanation" class="px-3 pt-2.5 pb-2 text-sm leading-6">
      {{ data.explanation }}
    </p>
    <CodeBlock :code="data.sql" language="sql" class="agent-query-code" />
  </AgentBlockFrame>
</template>

<style scoped>
.agent-query-code {
  border-width: 0;
  border-radius: 0;
}
.agent-query-code :deep(pre) {
  padding: 0.625rem 0.75rem;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 18rem;
  background-color: var(--color-muted) !important;
}
.agent-query-code :deep(code) {
  font-size: 12.5px;
  line-height: 1.6;
}
</style>
