import { getAiMemory, getAiStorage } from './instance';

/** Per-page cap for the Logs list. */
const MAX_PER_PAGE = 100;

/** Prune at most this often: it scans the spans table. */
const PRUNE_INTERVAL_MS = 60 * 60 * 1000;

export type AiTraceStatus = 'success' | 'error' | 'running';

export interface AiTraceUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface AiTraceSummary {
  traceId: string;
  name: string;
  status: AiTraceStatus;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  threadId?: string;
  threadTitle?: string;
  resourceId?: string;
  model?: string;
  provider?: string;
  inputPreview?: string;
  errorPreview?: string;
}

export interface AiTraceListResult {
  traces: AiTraceSummary[];
  page: number;
  perPage: number;
  total: number;
  hasMore: boolean;
}

export interface AiTraceSpan {
  spanId: string;
  parentSpanId?: string;
  name: string;
  type: string;
  status: AiTraceStatus;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  input?: unknown;
  output?: unknown;
  error?: unknown;
  attributes?: Record<string, unknown>;
}

export interface AiTraceDetail {
  trace: AiTraceSummary;
  usage: AiTraceUsage;
  spans: AiTraceSpan[];
}

export interface ListAiTracesOptions {
  resourceId?: string;
  threadId?: string;
  errorsOnly?: boolean;
  page?: number;
  perPage?: number;
}

interface StoredSpan {
  traceId: string;
  spanId: string;
  parentSpanId?: string | null;
  name: string;
  spanType: string;
  status?: string | null;
  startedAt: Date | string;
  endedAt?: Date | string | null;
  error?: unknown;
  input?: unknown;
  output?: unknown;
  attributes?: Record<string, unknown> | null;
  threadId?: string | null;
  resourceId?: string | null;
  model?: string | null;
  provider?: string | null;
  inputPreview?: string | null;
  errorPreview?: string | null;
}

let lastPruneAt = 0;

const toIso = (value: Date | string | null | undefined): string | undefined => {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

const durationOf = (
  startedAt: Date | string,
  endedAt?: Date | string | null
): number | undefined => {
  const start = toIso(startedAt);
  const end = toIso(endedAt);
  if (!start || !end) return undefined;
  return Math.max(0, Date.parse(end) - Date.parse(start));
};

function toStatus(span: StoredSpan): AiTraceStatus {
  if (span.status === 'error' || span.status === 'running') return span.status;
  if (span.status === 'success') return 'success';
  if (span.error) return 'error';
  return span.endedAt ? 'success' : 'running';
}

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value : undefined;

function toSummary(span: StoredSpan): AiTraceSummary {
  return {
    traceId: span.traceId,
    name: span.name,
    status: toStatus(span),
    startedAt: toIso(span.startedAt) ?? new Date(0).toISOString(),
    endedAt: toIso(span.endedAt),
    durationMs: durationOf(span.startedAt, span.endedAt),
    threadId: text(span.threadId),
    resourceId: text(span.resourceId),
    model: text(span.model) ?? text(span.attributes?.model),
    provider: text(span.provider) ?? text(span.attributes?.provider),
    inputPreview: text(span.inputPreview),
    errorPreview: text(span.errorPreview),
  };
}

function toSpan(span: StoredSpan): AiTraceSpan {
  return {
    spanId: span.spanId,
    parentSpanId: text(span.parentSpanId),
    name: span.name,
    type: span.spanType,
    status: toStatus(span),
    startedAt: toIso(span.startedAt) ?? new Date(0).toISOString(),
    endedAt: toIso(span.endedAt),
    durationMs: durationOf(span.startedAt, span.endedAt),
    input: span.input ?? undefined,
    output: span.output ?? undefined,
    error: span.error ?? undefined,
    attributes: span.attributes ?? undefined,
  };
}

const tokenCount = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

/** Tokens of every model call in the trace (one per agent step). */
export function sumTraceUsage(spans: AiTraceSpan[]): AiTraceUsage {
  return spans
    .filter(span => span.type === 'model_generation')
    .reduce<AiTraceUsage>(
      (total, span) => {
        const usage = span.attributes?.usage as
          | { inputTokens?: unknown; outputTokens?: unknown }
          | undefined;
        return {
          inputTokens: total.inputTokens + tokenCount(usage?.inputTokens),
          outputTokens: total.outputTokens + tokenCount(usage?.outputTokens),
        };
      },
      { inputTokens: 0, outputTokens: 0 }
    );
}

async function getObservabilityStore() {
  const storage = getAiStorage();
  // Logs can open before the first chat of a fresh install: create the tables
  // (init is cached, so this costs nothing after the first call).
  await storage.init();
  const store = await storage.getStore('observability');
  if (!store) throw new Error('Agent traces are not available');
  return store;
}

/** Drops traces older than the retention window, at most once an hour. */
export async function pruneAiTraces(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - lastPruneAt < PRUNE_INTERVAL_MS) return;
  lastPruneAt = now;
  await getAiStorage().prune();
}

async function attachThreadTitles(
  traces: AiTraceSummary[]
): Promise<AiTraceSummary[]> {
  const memory = getAiMemory();
  const ids = [...new Set(traces.map(t => t.threadId).filter(Boolean))];
  const titles = new Map<string, string>();

  await Promise.all(
    ids.map(async id => {
      const thread = await memory
        .getThreadById({ threadId: id as string })
        .catch(() => null);
      if (thread?.title?.trim()) titles.set(id as string, thread.title.trim());
    })
  );

  return traces.map(trace => ({
    ...trace,
    threadTitle: trace.threadId ? titles.get(trace.threadId) : undefined,
  }));
}

/** Agent runs, newest first. */
export async function listAiTraces(
  options: ListAiTracesOptions = {}
): Promise<AiTraceListResult> {
  const store = await getObservabilityStore();
  await pruneAiTraces().catch(() => {});

  const page = Math.max(0, Math.floor(options.page ?? 0));
  const perPage = Math.min(
    MAX_PER_PAGE,
    Math.max(1, Math.floor(options.perPage ?? 25))
  );
  const result = await store.listTraces({
    filters: {
      ...(options.resourceId ? { resourceId: options.resourceId } : {}),
      ...(options.threadId ? { threadId: options.threadId } : {}),
      ...(options.errorsOnly ? { status: 'error' as never } : {}),
    },
    pagination: { page, perPage },
    orderBy: { field: 'startedAt', direction: 'DESC' },
  });

  const traces = await attachThreadTitles(
    (result.spans as unknown as StoredSpan[]).map(toSummary)
  );

  return {
    traces,
    page,
    perPage,
    total: result.pagination?.total ?? traces.length,
    hasMore: result.pagination?.hasMore ?? false,
  };
}

/** Every step of one agent run, in start order. */
export async function getAiTraceDetail(
  traceId: string
): Promise<AiTraceDetail | null> {
  const store = await getObservabilityStore();
  const result = await store.getTrace({ traceId });
  if (!result?.spans?.length) return null;

  const stored = result.spans as unknown as StoredSpan[];
  const root = stored.find(span => !span.parentSpanId) ?? stored[0];
  const spans = stored
    .map(toSpan)
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
  const [trace] = await attachThreadTitles([toSummary(root)]);

  return { trace, usage: sumTraceUsage(spans), spans };
}

/** Deletes every stored agent trace; chat memory is untouched. */
export async function clearAiTraces(): Promise<void> {
  const store = await getObservabilityStore();
  await store.dangerouslyClearAll();
}
