<script setup lang="ts">
import type {
  AgentAnomalySeverity,
  AgentDetectAnomalyResult,
} from '../../types';
import AgentBlockFrame from './AgentBlockFrame.vue';

const props = defineProps<{
  data: AgentDetectAnomalyResult;
}>();

const SEVERITY_DOT: Record<AgentAnomalySeverity, string> = {
  high: 'bg-red-500',
  medium: 'bg-amber-500',
  low: 'bg-muted-foreground/50',
};

const SEVERITY_ORDER: Record<AgentAnomalySeverity, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const openFix = ref<number | null>(null);

/** Worst issues first. */
const issues = computed(() =>
  [...props.data.issues].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
  )
);

const meta = computed(
  () =>
    `Score ${props.data.cleanScore}/100 · ${props.data.scannedRows.toLocaleString()} rows scanned`
);

const toggleFix = (index: number) => {
  openFix.value = openFix.value === index ? null : index;
};
</script>

<template>
  <AgentBlockFrame
    icon="hugeicons:search-01"
    title="Data check"
    :meta="meta"
    flush
  >
    <p
      v-if="data.issues.length === 0"
      class="px-3 py-2.5 text-sm text-muted-foreground"
    >
      No anomalies found in the requested checks.
    </p>
    <ul v-else class="divide-y">
      <li
        v-for="(issue, index) in issues"
        :key="`${issue.type}-${issue.column || index}`"
        class="px-3 py-2.5"
      >
        <div class="flex items-start gap-2.5">
          <span
            class="mt-2 size-2 shrink-0 rounded-full"
            :class="SEVERITY_DOT[issue.severity]"
            :title="`${issue.severity} severity`"
          />
          <div class="min-w-0 flex-1">
            <p class="text-sm leading-6">{{ issue.description }}</p>
            <p class="text-xs text-muted-foreground">
              <span class="capitalize">{{ issue.severity }}</span>
              · {{ issue.type }}
              <template v-if="issue.column">
                · <span class="font-mono">{{ issue.column }}</span>
              </template>
            </p>
            <button
              v-if="issue.fixSql"
              type="button"
              class="mt-1 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              :aria-expanded="openFix === index"
              @click="toggleFix(index)"
            >
              Suggested fix
              <Icon
                name="hugeicons:arrow-right-01"
                class="size-3.5! transition-transform"
                :class="openFix === index ? 'rotate-90' : ''"
              />
            </button>
            <pre
              v-if="issue.fixSql && openFix === index"
              class="chat-code-text mt-1.5 overflow-x-auto rounded-lg bg-muted/60 px-3 py-2 leading-6 whitespace-pre-wrap"
              >{{ issue.fixSql }}</pre
            >
          </div>
        </div>
      </li>
    </ul>
  </AgentBlockFrame>
</template>
