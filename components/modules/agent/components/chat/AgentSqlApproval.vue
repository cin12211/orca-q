<script setup lang="ts">
import { CodeBlock } from '@/components/ai-elements/code-block';

/**
 * Asks before a statement that changes data runs. Once answered it shrinks
 * to one line ("Ran UPDATE on prod") that opens to show the SQL.
 */
const props = defineProps<{
  state: 'pending' | 'approved' | 'declined';
  sql: string;
  connectionName?: string;
  /** True while the answer is on its way. */
  busy?: boolean;
  /** Asks something other than running SQL, e.g. deleting a query file. */
  title?: string;
  detail?: string;
  confirmLabel?: string;
}>();

const emit = defineEmits<{
  answer: [approved: boolean];
}>();

const showSql = ref(false);

const WRITE_KINDS = new Set([
  'INSERT',
  'UPDATE',
  'DELETE',
  'MERGE',
  'UPSERT',
  'REPLACE',
  'CREATE',
  'ALTER',
  'DROP',
  'TRUNCATE',
  'RENAME',
  'GRANT',
  'REVOKE',
  'COMMENT',
  'CALL',
  'EXEC',
  'EXECUTE',
]);

/** `UPDATE`, `DELETE`…, or `statement` when it is not plain. */
const kind = computed(() => {
  const word = /^\s*(?:--[^\n]*\n\s*)*([a-z]+)/i.exec(props.sql)?.[1];
  const upper = word?.toUpperCase();
  return upper && WRITE_KINDS.has(upper) ? upper : 'statement';
});

const target = computed(() =>
  props.connectionName ? ` on ${props.connectionName}` : ''
);

const question = computed(
  () => props.title || `Run ${kind.value}${target.value}?`
);

/** A delete or other step that is not SQL: no code, its own words. */
const isGeneric = computed(() => !props.sql.trim());

const confirmText = computed(
  () =>
    props.confirmLabel ||
    (kind.value === 'statement' ? 'Run it' : `Run ${kind.value}`)
);

/** The one line left once answered. */
const answeredText = computed(() => {
  const what = props.title?.replace(/\?$/, '');
  if (props.state === 'approved') {
    return what ? `Allowed: ${what}` : `Ran ${kind.value}${target.value}`;
  }
  return what ? `Declined: ${what}` : `Declined ${kind.value}`;
});
</script>

<template>
  <div
    v-if="state === 'pending'"
    class="overflow-hidden rounded-2xl border bg-background shadow-xs"
  >
    <div class="flex items-start gap-3 px-4 pt-3.5 pb-3">
      <span
        class="flex size-7 shrink-0 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400"
      >
        <Icon
          :name="isGeneric ? 'hugeicons:delete-02' : 'hugeicons:database-01'"
          class="size-3.5!"
        />
      </span>
      <div class="min-w-0">
        <p class="text-sm font-medium">{{ question }}</p>
        <p class="text-xs text-muted-foreground">
          {{
            detail || 'This changes data. Nothing runs until you approve it.'
          }}
        </p>
      </div>
    </div>

    <CodeBlock
      v-if="!isGeneric"
      :code="sql"
      language="sql"
      class="agent-approval-code"
    />

    <div class="flex items-center justify-end gap-2 px-3 py-2.5">
      <Button
        size="sm"
        variant="ghost"
        class="h-8 rounded-full px-3.5"
        :disabled="busy"
        @click="emit('answer', false)"
      >
        Decline
      </Button>
      <Button
        size="sm"
        class="h-8 rounded-full px-3.5"
        :disabled="busy"
        @click="emit('answer', true)"
      >
        {{ confirmText }}
      </Button>
    </div>
  </div>

  <div v-else class="flex flex-col gap-1">
    <button
      type="button"
      class="group/answer flex w-fit items-center gap-2 text-[13px]"
      :aria-expanded="showSql"
      @click="showSql = !showSql"
    >
      <Icon
        :name="
          state === 'approved'
            ? 'hugeicons:checkmark-circle-02'
            : 'hugeicons:cancel-circle'
        "
        class="size-3.5!"
        :class="
          state === 'approved' ? 'text-emerald-600' : 'text-muted-foreground'
        "
      />
      <span v-if="state === 'approved'">{{ answeredText }}</span>
      <span v-else>
        {{ answeredText }}
        <span class="font-normal text-muted-foreground">
          · nothing was changed
        </span>
      </span>
      <Icon
        v-if="!isGeneric"
        name="hugeicons:arrow-down-01"
        class="size-3! text-muted-foreground opacity-0 transition group-hover/answer:opacity-100"
        :class="showSql ? 'rotate-180 opacity-100' : ''"
      />
    </button>
    <CodeBlock
      v-if="showSql && !isGeneric"
      :code="sql"
      language="sql"
      class="agent-approval-code agent-approval-code--answered ml-5.5"
    />
  </div>
</template>

<style scoped>
.agent-approval-code--answered {
  border-radius: 0.5rem !important;
  overflow: hidden;
}
/* Wrap long statements instead of scrolling sideways. */
.agent-approval-code {
  border-width: 0;
  border-radius: 0;
}
.agent-approval-code :deep(pre) {
  padding: 0.625rem 1rem;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 14rem;
  background-color: var(--color-muted) !important;
}
.agent-approval-code :deep(code) {
  font-size: 12.5px;
  line-height: 1.6;
}
</style>
