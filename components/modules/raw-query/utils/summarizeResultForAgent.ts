import type { RawQueryRunSummary } from '~/core/composables/useRawQueryRunners';
import type { ExecutedResultItem } from '../types';

/** Rows the agent sees; the person has the full result in the tab. */
const AGENT_ROW_LIMIT = 20;
/** A long value is cut to this many characters. */
const AGENT_VALUE_LIMIT = 200;

const shorten = (value: unknown): unknown => {
  if (typeof value === 'string' && value.length > AGENT_VALUE_LIMIT) {
    return `${value.slice(0, AGENT_VALUE_LIMIT)}…`;
  }
  if (value && typeof value === 'object') {
    const text = JSON.stringify(value);
    return text.length > AGENT_VALUE_LIMIT
      ? `${text.slice(0, AGENT_VALUE_LIMIT)}…`
      : value;
  }
  return value;
};

/** A short, model-friendly summary of one result tab. */
export function summarizeResultForAgent(
  item: ExecutedResultItem
): RawQueryRunSummary {
  const { metadata } = item;
  if (metadata.executeErrors) {
    return {
      status: 'error',
      error: metadata.executeErrors.message,
      queryTimeMs: metadata.queryTime,
    };
  }

  const rows = item.result ?? [];
  const columns =
    metadata.fieldDefs?.map(field => field.name) ??
    (rows[0] ? Object.keys(rows[0]) : []);

  return {
    status: 'success',
    rowCount: metadata.rowCount ?? rows.length,
    queryTimeMs: metadata.queryTime,
    columns,
    rows: rows
      .slice(0, AGENT_ROW_LIMIT)
      .map(row =>
        Object.fromEntries(
          Object.entries(row as Record<string, unknown>).map(([key, value]) => [
            key,
            shorten(value),
          ])
        )
      ),
    truncated: rows.length > AGENT_ROW_LIMIT,
    note: "The full result is in the file's result tab.",
  };
}
