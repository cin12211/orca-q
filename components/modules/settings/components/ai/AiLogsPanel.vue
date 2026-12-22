<script setup lang="ts">
import { toast } from 'vue-sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type {
  AgentTraceSpan,
  AgentTraceStatus,
  AgentTraceSummary,
} from '~/components/modules/agent/services';
import { useAiTraces } from '../../hooks/useAiTraces';

/** Steps shown without "Show internal steps": what the agent did. */
const MAIN_STEP_TYPES = new Set([
  'agent_run',
  'model_generation',
  'model_step',
  'tool_call',
  'mcp_tool_call',
  'client_tool_call',
  'memory_operation',
]);

const STEP_ICON: Record<string, string> = {
  agent_run: 'hugeicons:ai-brain-01',
  model_generation: 'hugeicons:message-multiple-01',
  model_step: 'hugeicons:left-to-right-list-bullet',
  model_inference: 'hugeicons:activity-01',
  tool_call: 'hugeicons:wrench-01',
  mcp_tool_call: 'hugeicons:wrench-01',
  client_tool_call: 'hugeicons:wrench-01',
  memory_operation: 'hugeicons:database-01',
};

/** Keeps a huge system prompt or result from freezing the panel. */
const MAX_PAYLOAD_CHARS = 20_000;

const {
  traces,
  total,
  hasMore,
  isLoading,
  loadError,
  threadFilter,
  errorsOnly,
  expandedTraceId,
  details,
  detailLoadingId,
  detailError,
  isClearing,
  refresh,
  loadMore,
  toggleTrace,
  filterByThread,
  clearThreadFilter,
  clearAll,
} = useAiTraces();

const showInternalSteps = ref(false);
const openSpanIds = ref<Set<string>>(new Set());
const isClearDialogOpen = ref(false);

const isEmpty = computed(() => !isLoading.value && traces.value.length === 0);

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

const formatDuration = (ms?: number) => {
  if (ms === undefined) return '…';
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`;
};

const formatTokens = (value: number) => value.toLocaleString();

const statusClass = (status: AgentTraceStatus) =>
  status === 'error'
    ? 'text-destructive'
    : status === 'running'
      ? 'text-amber-600'
      : 'text-emerald-600';

const statusIcon = (status: AgentTraceStatus) =>
  status === 'error'
    ? 'hugeicons:alert-circle'
    : status === 'running'
      ? 'hugeicons:loading-03'
      : 'hugeicons:checkmark-circle-02';

const modelLabel = (trace: AgentTraceSummary) =>
  [trace.provider, trace.model].filter(Boolean).join(' / ') || 'Unknown model';

/** Steps with their depth, parents before children, in start order. */
const stepsFor = (spans: AgentTraceSpan[]) => {
  const children = new Map<string, AgentTraceSpan[]>();
  const ids = new Set(spans.map(span => span.spanId));
  const roots: AgentTraceSpan[] = [];

  for (const span of spans) {
    if (span.parentSpanId && ids.has(span.parentSpanId)) {
      const list = children.get(span.parentSpanId) ?? [];
      list.push(span);
      children.set(span.parentSpanId, list);
    } else {
      roots.push(span);
    }
  }

  const ordered: { span: AgentTraceSpan; depth: number }[] = [];
  const visit = (span: AgentTraceSpan, depth: number) => {
    const shown = showInternalSteps.value || MAIN_STEP_TYPES.has(span.type);
    if (shown) ordered.push({ span, depth });
    for (const child of children.get(span.spanId) ?? []) {
      visit(child, shown ? depth + 1 : depth);
    }
  };
  roots.forEach(root => visit(root, 0));
  return ordered;
};

const toggleSpan = (spanId: string) => {
  const next = new Set(openSpanIds.value);
  if (next.has(spanId)) next.delete(spanId);
  else next.add(spanId);
  openSpanIds.value = next;
};

const stringify = (value: unknown): string => {
  if (value === undefined || value === null) return '';
  const raw =
    typeof value === 'string' ? value : (JSON.stringify(value, null, 2) ?? '');
  return raw.length > MAX_PAYLOAD_CHARS
    ? `${raw.slice(0, MAX_PAYLOAD_CHARS)}\n… (${(raw.length - MAX_PAYLOAD_CHARS).toLocaleString()} more characters)`
    : raw;
};

const payloadSections = (span: AgentTraceSpan) =>
  [
    { label: 'Error', value: stringify(span.error), error: true },
    { label: 'Input', value: stringify(span.input), error: false },
    { label: 'Output', value: stringify(span.output), error: false },
    { label: 'Details', value: stringify(span.attributes), error: false },
  ].filter(section => section.value);

const onConfirmClear = async () => {
  const ok = await clearAll();
  isClearDialogOpen.value = false;
  if (ok) toast.success('Agent logs cleared');
};

onMounted(() => {
  void refresh();
});
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex items-start justify-between gap-4">
      <div class="flex flex-col gap-0.5">
        <p class="text-sm">Agent logs</p>
        <p class="text-xs text-muted-foreground">
          Every chat turn of an API provider agent, traced by Mastra: the model
          calls, tool calls and memory steps, with their input, output, tokens
          and errors. Logs stay on this machine and are deleted after 7 days.
          Chats on a local AI tool (Claude Code, Codex…) are not traced.
        </p>
      </div>
      <div class="flex shrink-0 items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          :disabled="isLoading"
          @click="refresh"
        >
          <Icon
            :name="isLoading ? 'hugeicons:loading-03' : 'hugeicons:refresh'"
            class="size-4!"
            :class="isLoading ? 'animate-spin' : ''"
          />
          Refresh
        </Button>
        <Button
          size="sm"
          variant="outline"
          :disabled="isClearing || total === 0"
          @click="isClearDialogOpen = true"
        >
          <Icon name="hugeicons:delete-02" class="size-4!" />
          Clear all
        </Button>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-3 text-xs">
      <label class="flex items-center gap-2">
        <Switch v-model="errorsOnly" />
        Errors only
      </label>
      <label class="flex items-center gap-2">
        <Switch v-model="showInternalSteps" />
        Show internal steps
      </label>
      <Badge v-if="threadFilter" variant="secondary" class="gap-1 pr-1">
        <Icon name="hugeicons:filter" class="size-3!" />
        Thread: {{ threadFilter.title }}
        <button
          type="button"
          class="rounded p-0.5 hover:bg-muted"
          aria-label="Show all threads"
          @click="clearThreadFilter"
        >
          <Icon name="hugeicons:cancel-01" class="size-3!" />
        </button>
      </Badge>
      <span class="ml-auto text-muted-foreground">
        {{ total.toLocaleString() }} {{ total === 1 ? 'run' : 'runs' }}
      </span>
    </div>

    <p v-if="loadError" class="text-xs text-destructive">{{ loadError }}</p>

    <BaseEmpty
      v-if="isEmpty && !loadError"
      title="No agent logs yet"
      :desc="
        errorsOnly || threadFilter
          ? 'No run matches these filters.'
          : 'Send a message to an API provider agent and its run shows here.'
      "
    />

    <div class="flex flex-col gap-2">
      <div
        v-for="trace in traces"
        :key="trace.traceId"
        class="rounded-md border"
        :data-trace-id="trace.traceId"
      >
        <button
          type="button"
          class="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-muted/50"
          @click="toggleTrace(trace.traceId)"
        >
          <Icon
            :name="
              expandedTraceId === trace.traceId
                ? 'hugeicons:arrow-down-01'
                : 'hugeicons:arrow-right-01'
            "
            class="size-4! shrink-0 text-muted-foreground"
          />
          <Icon
            :name="statusIcon(trace.status)"
            class="size-4! shrink-0"
            :class="[
              statusClass(trace.status),
              trace.status === 'running' ? 'animate-spin' : '',
            ]"
          />
          <div class="flex min-w-0 flex-1 flex-col">
            <span class="truncate text-sm">
              {{ trace.inputPreview || trace.name }}
            </span>
            <span class="truncate text-xs text-muted-foreground">
              {{ formatTime(trace.startedAt) }} ·
              {{ trace.threadTitle || 'Untitled thread' }} ·
              {{ modelLabel(trace) }}
            </span>
            <span
              v-if="trace.status === 'error' && trace.errorPreview"
              class="truncate text-xs text-destructive"
            >
              {{ trace.errorPreview }}
            </span>
          </div>
          <span class="shrink-0 text-xs text-muted-foreground tabular-nums">
            {{ formatDuration(trace.durationMs) }}
          </span>
        </button>

        <div
          v-if="expandedTraceId === trace.traceId"
          class="flex flex-col gap-2 border-t px-3 py-2"
        >
          <div
            v-if="detailLoadingId === trace.traceId"
            class="flex items-center gap-2 text-xs text-muted-foreground"
          >
            <Icon name="hugeicons:loading-03" class="size-4! animate-spin" />
            Loading run…
          </div>
          <p v-else-if="detailError" class="text-xs text-destructive">
            {{ detailError }}
          </p>

          <template v-else-if="details[trace.traceId]">
            <div class="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div>
                <p class="text-muted-foreground">Model</p>
                <p class="truncate">{{ modelLabel(trace) }}</p>
              </div>
              <div>
                <p class="text-muted-foreground">Tokens in / out</p>
                <p class="tabular-nums">
                  {{ formatTokens(details[trace.traceId].usage.inputTokens) }}
                  /
                  {{ formatTokens(details[trace.traceId].usage.outputTokens) }}
                </p>
              </div>
              <div>
                <p class="text-muted-foreground">Duration</p>
                <p class="tabular-nums">
                  {{ formatDuration(trace.durationMs) }}
                </p>
              </div>
              <div>
                <p class="text-muted-foreground">Thread</p>
                <button
                  v-if="trace.threadId"
                  type="button"
                  class="max-w-full truncate text-left underline-offset-2 hover:underline"
                  title="Show only this thread"
                  @click="filterByThread(trace)"
                >
                  {{ trace.threadTitle || 'Untitled thread' }}
                </button>
                <p v-else>—</p>
              </div>
            </div>

            <div class="flex flex-col">
              <div
                v-for="{ span, depth } in stepsFor(
                  details[trace.traceId].spans
                )"
                :key="span.spanId"
                class="flex flex-col"
              >
                <button
                  type="button"
                  class="flex items-center gap-2 rounded px-1 py-1 text-left text-xs hover:bg-muted/50"
                  :style="{ paddingLeft: `${depth * 16 + 4}px` }"
                  @click="toggleSpan(span.spanId)"
                >
                  <Icon
                    :name="STEP_ICON[span.type] ?? 'hugeicons:task-01'"
                    class="size-3.5! shrink-0 text-muted-foreground"
                  />
                  <span class="min-w-0 flex-1 truncate">{{ span.name }}</span>
                  <Icon
                    v-if="span.status === 'error'"
                    name="hugeicons:alert-circle"
                    class="size-3.5! shrink-0 text-destructive"
                  />
                  <span class="shrink-0 text-muted-foreground tabular-nums">
                    {{ formatDuration(span.durationMs) }}
                  </span>
                </button>
                <div
                  v-if="openSpanIds.has(span.spanId)"
                  class="flex flex-col gap-1.5 py-1"
                  :style="{ paddingLeft: `${depth * 16 + 24}px` }"
                >
                  <p
                    v-if="payloadSections(span).length === 0"
                    class="text-xs text-muted-foreground"
                  >
                    Nothing recorded for this step.
                  </p>
                  <div
                    v-for="section in payloadSections(span)"
                    :key="section.label"
                    class="flex flex-col gap-0.5"
                  >
                    <p
                      class="text-[11px] uppercase tracking-wide"
                      :class="
                        section.error
                          ? 'text-destructive'
                          : 'text-muted-foreground'
                      "
                    >
                      {{ section.label }}
                    </p>
                    <pre
                      class="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded bg-muted/50 p-2 font-mono text-[11px]"
                      >{{ section.value }}</pre
                    >
                  </div>
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>

    <Button
      v-if="hasMore"
      size="sm"
      variant="outline"
      class="self-center"
      :disabled="isLoading"
      @click="loadMore"
    >
      Load more
    </Button>

    <AlertDialog v-model:open="isClearDialogOpen">
      <AlertDialogContent class="max-w-md border">
        <AlertDialogHeader>
          <AlertDialogTitle>Clear all agent logs?</AlertDialogTitle>
          <AlertDialogDescription>
            This deletes every recorded run on this machine. Your chat threads
            and their messages stay.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="isClearing">Cancel</AlertDialogCancel>
          <AlertDialogAction :disabled="isClearing" @click="onConfirmClear">
            Clear all
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
