import type {
  AgentChartKind,
  AgentChartResult,
  AgentRenderTableResult,
  AgentVisualizeTableResult,
} from '../types';

/**
 * Which result block a tool call shows, for API and CLI agents alike. The
 * chat tools come from OrcaQ's MCP server; older threads still hold the API
 * agent's earlier tools (render_table, visualize_table, …), kept readable.
 */

export type AgentBlockKind =
  | 'query'
  | 'table'
  | 'chart'
  | 'explain'
  | 'anomaly'
  | 'describe'
  | 'file'
  | 'erd';

export interface AgentToolBlock {
  kind: AgentBlockKind;
  data: unknown;
}

type Part = Record<string, unknown>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Tool output often arrives as JSON text (MCP); parse it when it is. */
export function parseToolOutput(output: unknown): unknown {
  if (typeof output !== 'string') return output;
  const trimmed = output.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return output;
  try {
    return JSON.parse(trimmed);
  } catch {
    return output;
  }
}

/** `mcp__orcaq__run_query`, `orcaq.run_query`, `tool-run_query` → `run_query`. */
export function agentToolNameOf(part: Part): string {
  const raw =
    part.type === 'dynamic-tool'
      ? String(part.toolName ?? '')
      : String(part.type ?? '').replace(/^tool-/, '');
  return raw.replace(/^mcp__orcaq__/, '').replace(/^orcaq[.:/]/, '');
}

const LEGACY_CHART: Record<string, AgentChartKind> = {
  bar: 'bar',
  line: 'line',
  pie: 'pie',
  scatter: 'scatter',
};

/** The API agent's first chart shape, drawn by the new chart block. */
function fromLegacyChart(output: AgentVisualizeTableResult): AgentChartResult {
  return {
    kind: 'chart',
    chartType: LEGACY_CHART[output.chartType] ?? 'bar',
    sql: output.sql,
    xField: output.xField ?? 'x',
    categories: output.points.map(point => String(point.x ?? point.label)),
    series: [
      { name: output.yField ?? 'value', values: output.points.map(p => p.y) },
    ],
    rowCount: output.rowCount,
    truncated: output.truncated,
  };
}

function fromQueryRows(
  output: Record<string, unknown>,
  sql: string | undefined
): AgentRenderTableResult {
  const columns = Array.isArray(output.columns) ? output.columns : [];
  return {
    sql,
    columns: columns.map(column =>
      typeof column === 'string'
        ? { name: column, type: '' }
        : (column as AgentRenderTableResult['columns'][number])
    ),
    rows: (output.rows as Record<string, unknown>[]) ?? [],
    rowCount:
      typeof output.rowCount === 'number'
        ? output.rowCount
        : ((output.rows as unknown[]) ?? []).length,
    truncated: Boolean(output.truncated),
  };
}

/** The block a finished tool call shows, or null when it shows none. */
export function resolveToolBlock(part: Part): AgentToolBlock | null {
  if (part.state !== 'output-available') return null;
  const name = agentToolNameOf(part);
  const output = parseToolOutput(part.output);
  if (!isRecord(output)) return null;
  const input = isRecord(part.input) ? part.input : {};
  const sql = typeof input.sql === 'string' ? input.sql : undefined;

  switch (name) {
    // Chat tools.
    case 'run_query':
      // Every query result shows as a table, like the old render_table.
      return Array.isArray(output.rows) && Array.isArray(output.columns)
        ? { kind: 'table', data: fromQueryRows(output, sql) }
        : null;
    case 'render_chart':
      return output.kind === 'chart' ? { kind: 'chart', data: output } : null;
    case 'explain_query':
      return typeof output.rawPlan === 'string'
        ? { kind: 'explain', data: output }
        : null;
    case 'render_erd':
      return Array.isArray(output.nodes) ? { kind: 'erd', data: output } : null;
    case 'export_query_result':
    case 'export_content':
      return typeof output.filename === 'string'
        ? { kind: 'file', data: output }
        : null;

    // Earlier API tools, in saved threads.
    case 'generate_query':
      return typeof output.sql === 'string'
        ? { kind: 'query', data: output }
        : null;
    case 'render_table':
      return Array.isArray(output.rows)
        ? { kind: 'table', data: fromQueryRows(output, sql) }
        : null;
    case 'visualize_table':
      return Array.isArray(output.points)
        ? {
            kind: 'chart',
            data: fromLegacyChart(
              output as unknown as AgentVisualizeTableResult
            ),
          }
        : null;
    case 'detect_anomaly':
      return Array.isArray(output.issues)
        ? { kind: 'anomaly', data: output }
        : null;
    case 'describe_table':
    case 'get_table_schema':
    case 'list_schemas':
      return typeof output.tableName === 'string'
        ? { kind: 'describe', data: output }
        : null;
    default:
      return null;
  }
}
