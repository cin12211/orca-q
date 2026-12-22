import {
  agentAiService,
  type AgentTraceDetail,
  type AgentTraceSummary,
} from '~/components/modules/agent/services';

const PAGE_SIZE = 25;

const errorMessage = (error: unknown, fallback: string): string => {
  const data = (error as { data?: { message?: unknown } })?.data;
  if (typeof data?.message === 'string' && data.message) return data.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
};

export interface AiTraceThreadFilter {
  id: string;
  title: string;
}

/** Agent runs for Settings > AI > Logs: list, filters, details, clear. */
export function useAiTraces() {
  const traces = ref<AgentTraceSummary[]>([]);
  const total = ref(0);
  const hasMore = ref(false);
  const page = ref(0);
  const isLoading = ref(false);
  const loadError = ref<string | null>(null);

  const threadFilter = ref<AiTraceThreadFilter | null>(null);
  const errorsOnly = ref(false);

  const expandedTraceId = ref<string | null>(null);
  const details = ref<Record<string, AgentTraceDetail>>({});
  const detailLoadingId = ref<string | null>(null);
  const detailError = ref<string | null>(null);

  const isClearing = ref(false);

  const fetchPage = async (nextPage: number) => {
    isLoading.value = true;
    loadError.value = null;
    try {
      const result = await agentAiService.listTraces({
        threadId: threadFilter.value?.id,
        errorsOnly: errorsOnly.value,
        page: nextPage,
        perPage: PAGE_SIZE,
      });
      traces.value =
        nextPage === 0 ? result.traces : [...traces.value, ...result.traces];
      total.value = result.total;
      hasMore.value = result.hasMore;
      page.value = nextPage;
    } catch (error) {
      loadError.value = errorMessage(error, 'Could not load agent logs');
    } finally {
      isLoading.value = false;
    }
  };

  const refresh = () => fetchPage(0);
  const loadMore = () => fetchPage(page.value + 1);

  const toggleTrace = async (traceId: string) => {
    if (expandedTraceId.value === traceId) {
      expandedTraceId.value = null;
      return;
    }
    expandedTraceId.value = traceId;
    detailError.value = null;
    if (details.value[traceId]) return;

    detailLoadingId.value = traceId;
    try {
      const detail = await agentAiService.getTrace(traceId);
      details.value = { ...details.value, [traceId]: detail };
    } catch (error) {
      detailError.value = errorMessage(error, 'Could not load this run');
    } finally {
      if (detailLoadingId.value === traceId) detailLoadingId.value = null;
    }
  };

  const filterByThread = (trace: AgentTraceSummary) => {
    if (!trace.threadId) return;
    threadFilter.value = {
      id: trace.threadId,
      title: trace.threadTitle || 'Untitled thread',
    };
  };

  const clearThreadFilter = () => {
    threadFilter.value = null;
  };

  const clearAll = async (): Promise<boolean> => {
    isClearing.value = true;
    try {
      await agentAiService.clearTraces();
      traces.value = [];
      details.value = {};
      expandedTraceId.value = null;
      total.value = 0;
      hasMore.value = false;
      return true;
    } catch (error) {
      loadError.value = errorMessage(error, 'Could not clear agent logs');
      return false;
    } finally {
      isClearing.value = false;
    }
  };

  watch([threadFilter, errorsOnly], () => {
    expandedTraceId.value = null;
    void refresh();
  });

  return {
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
  };
}
