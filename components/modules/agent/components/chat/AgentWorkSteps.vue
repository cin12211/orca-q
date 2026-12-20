<script setup lang="ts">
import { CodeBlock } from '@/components/ai-elements/code-block';
import type { AgentWorkRow, AgentWorkStep } from '../../types';
import AgentThinkingText from './AgentThinkingText.vue';

/** The steps inside "Worked for …" as a thin timeline, one line each. */
defineProps<{
  rows: AgentWorkRow[];
}>();

const openKeys = ref<Set<string>>(new Set());

const isOpen = (key: string) => openKeys.value.has(key);

const toggle = (key: string) => {
  const next = new Set(openKeys.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  openKeys.value = next;
};

const hasDetail = (step: AgentWorkStep) =>
  Boolean(step.sql || step.detail || step.error || step.text);

const canOpen = (row: AgentWorkRow) =>
  row.steps.length > 1 || hasDetail(row.steps[0]!);

const iconClass = (status: AgentWorkStep['status']) =>
  status === 'error' ? 'text-destructive' : 'text-muted-foreground';
</script>

<template>
  <ol class="relative flex flex-col gap-0.5">
    <!-- The timeline: a thin line behind the icons. -->
    <span
      v-if="rows.length > 1"
      aria-hidden="true"
      class="absolute top-3 bottom-3 left-[11px] w-px bg-border"
    />
    <li v-for="row in rows" :key="row.key" class="relative">
      <button
        type="button"
        class="group/step flex w-full min-w-0 items-center gap-2.5 rounded-md py-1 pr-1 text-left text-[13px]"
        :class="canOpen(row) ? 'cursor-pointer' : 'cursor-default'"
        :disabled="!canOpen(row)"
        :aria-expanded="canOpen(row) ? isOpen(row.key) : undefined"
        @click="toggle(row.key)"
      >
        <span
          class="relative z-10 flex size-6 shrink-0 items-center justify-center bg-background"
        >
          <Icon
            v-if="row.status === 'running'"
            name="hugeicons:loading-03"
            class="size-3.5! animate-spin text-muted-foreground"
          />
          <Icon
            v-else
            :name="row.status === 'error' ? 'hugeicons:alert-02' : row.icon"
            class="size-3.5!"
            :class="iconClass(row.status)"
          />
        </span>
        <AgentThinkingText
          v-if="row.status === 'running'"
          class="shrink-0"
          :text="`${row.title}…`"
        />
        <span
          v-else
          class="shrink-0"
          :class="row.status === 'error' ? 'text-destructive' : ''"
        >
          {{ row.title }}
        </span>
        <span
          v-if="row.arg"
          class="min-w-0 truncate font-mono text-xs text-muted-foreground"
        >
          {{ row.arg }}
        </span>
        <span class="ml-auto flex shrink-0 items-center gap-1 pl-2">
          <span
            v-if="row.meta && row.status !== 'error'"
            class="text-xs text-muted-foreground"
          >
            {{ row.meta }}
          </span>
          <Icon
            v-if="canOpen(row)"
            name="hugeicons:arrow-down-01"
            class="size-3! text-muted-foreground opacity-0 transition group-hover/step:opacity-100"
            :class="isOpen(row.key) ? 'rotate-180 opacity-100' : ''"
          />
        </span>
      </button>

      <div v-if="isOpen(row.key)" class="mb-1.5 ml-[34px] flex flex-col gap-1">
        <!-- A group: one line per run, each can open on its own. -->
        <template v-if="row.steps.length > 1">
          <div v-for="step in row.steps" :key="step.key">
            <button
              type="button"
              class="group/sub flex w-full min-w-0 items-center gap-2 py-0.5 text-left text-xs"
              :disabled="!hasDetail(step)"
              @click="toggle(step.key)"
            >
              <span class="min-w-0 truncate font-mono text-muted-foreground">
                {{ step.arg ?? step.title }}
              </span>
              <span
                v-if="step.result"
                class="ml-auto shrink-0 pl-2 text-muted-foreground"
              >
                {{ step.result }}
              </span>
            </button>
            <div v-if="isOpen(step.key)" class="mt-1 mb-1.5">
              <CodeBlock
                v-if="step.sql"
                :code="step.sql"
                language="sql"
                class="agent-step-code"
              />
            </div>
          </div>
        </template>

        <!-- A single step: its SQL, thought, error or raw detail. -->
        <template v-else>
          <p
            v-if="row.steps[0]!.text"
            class="whitespace-pre-wrap text-[13px] leading-relaxed text-muted-foreground"
          >
            {{ row.steps[0]!.text }}
          </p>
          <CodeBlock
            v-if="row.steps[0]!.sql"
            :code="row.steps[0]!.sql"
            language="sql"
            class="agent-step-code"
          />
          <p
            v-if="row.steps[0]!.error"
            class="text-xs whitespace-pre-wrap text-destructive"
          >
            {{ row.steps[0]!.error }}
          </p>
          <pre
            v-else-if="row.steps[0]!.detail && !row.steps[0]!.sql"
            class="max-h-48 overflow-auto rounded-lg bg-muted/50 px-3 py-2 font-mono text-[11.5px] whitespace-pre-wrap break-words text-muted-foreground"
            >{{ row.steps[0]!.detail }}</pre
          >
        </template>
      </div>
    </li>
  </ol>
</template>

<style scoped>
/* Compact, wrapping SQL inside a step. */
.agent-step-code :deep(pre) {
  padding: 0.5rem 0.75rem;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 12rem;
}
.agent-step-code :deep(code) {
  font-size: 11.5px;
}
</style>
