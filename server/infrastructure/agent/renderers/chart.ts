import type {
  AgentChartKind,
  AgentChartResult,
  AgentChartSeries,
} from '~/components/modules/agent/types';

type Row = Record<string, unknown>;

/** Categories drawn at most; longer results are cut and marked truncated. */
export const CHART_MAX_CATEGORIES = 200;
/** Series drawn at most (wide columns or pivoted groups). */
export const CHART_MAX_SERIES = 8;
/** Slices or funnel steps before the rest fold into "Other". */
const CHART_MAX_SLICES = 8;

export interface ChartBuildInput {
  sql: string;
  chartType?: AgentChartKind;
  title?: string;
  /** Category column; inferred when missing. */
  x?: string;
  /** Value columns; every numeric column but `x` when missing. */
  y?: string[];
  /** Long-format group column: one series per distinct value. */
  series?: string;
}

const toNumber = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const toLabel = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return '(empty)';
  if (value instanceof Date) return value.toISOString();
  return String(value);
};

const isNumericColumn = (rows: Row[], column: string) => {
  let seen = 0;
  for (const row of rows) {
    const value = row[column];
    if (value === null || value === undefined || value === '') continue;
    if (toNumber(value) === null) return false;
    seen += 1;
  }
  return seen > 0;
};

const DATE_LIKE = /^\d{4}-\d{2}(-\d{2})?([T ]\d{2}:\d{2}.*)?$/;

const isDateColumn = (rows: Row[], column: string) =>
  rows.some(row => {
    const value = row[column];
    return (
      value instanceof Date ||
      (typeof value === 'string' && DATE_LIKE.test(value))
    );
  });

const findColumn = (columns: string[], name: string) => {
  const match =
    columns.find(column => column === name) ??
    columns.find(column => column.toLowerCase() === name.toLowerCase());
  if (!match) {
    throw new Error(
      `Column "${name}" is not in the result. Columns: ${columns.join(', ')}.`
    );
  }
  return match;
};

/**
 * Picks a chart for the data when the agent names none: a line over dates,
 * scatter for two measures and no labels, a pie for a few shares, bars else.
 */
export function pickChartType(input: {
  rows: Row[];
  x: string;
  valueColumns: string[];
  grouped: boolean;
  xIsNumeric: boolean;
}): AgentChartKind {
  const { rows, x, valueColumns, grouped, xIsNumeric } = input;
  if (isDateColumn(rows, x))
    return grouped || valueColumns.length > 1 ? 'line' : 'area';
  if (xIsNumeric && valueColumns.length === 1 && !grouped) return 'scatter';
  const categories = new Set(rows.map(row => toLabel(row[x]))).size;
  if (!grouped && valueColumns.length === 1 && categories <= 6) {
    const values = rows.map(row => toNumber(row[valueColumns[0]!]) ?? 0);
    if (values.every(value => value >= 0)) return 'donut';
  }
  if (grouped) return 'stacked_bar';
  return categories > 12 ? 'horizontal_bar' : 'bar';
}

/** Keeps the largest slices and folds the rest into "Other". */
function foldSlices(categories: string[], values: Array<number | null>) {
  const pairs = categories
    .map((label, index) => ({ label, value: values[index] ?? 0 }))
    .sort((a, b) => b.value - a.value);
  if (pairs.length <= CHART_MAX_SLICES) {
    return {
      categories: pairs.map(pair => pair.label),
      values: pairs.map(pair => pair.value),
    };
  }
  const kept = pairs.slice(0, CHART_MAX_SLICES - 1);
  const other = pairs
    .slice(CHART_MAX_SLICES - 1)
    .reduce((sum, pair) => sum + pair.value, 0);
  return {
    categories: [...kept.map(pair => pair.label), 'Other'],
    values: [...kept.map(pair => pair.value), other],
  };
}

/** Turns query rows into the series `render_chart` draws. */
export function buildChartResult(
  input: ChartBuildInput,
  result: { columns: string[]; rows: Row[]; truncated?: boolean }
): AgentChartResult {
  const { columns } = result;
  const rows = result.rows;
  if (!rows.length || !columns.length) {
    throw new Error('The query returned no rows to chart.');
  }

  const numericColumns = columns.filter(column =>
    isNumericColumn(rows, column)
  );
  const x = input.x
    ? findColumn(columns, input.x)
    : (columns.find(column => !numericColumns.includes(column)) ?? columns[0]!);
  const groupColumn = input.series ? findColumn(columns, input.series) : null;
  const valueColumns = (
    input.y?.length
      ? input.y.map(name => findColumn(columns, name))
      : numericColumns.filter(column => column !== x && column !== groupColumn)
  ).slice(0, CHART_MAX_SERIES);

  if (!valueColumns.length) {
    throw new Error(
      'The chart needs at least one numeric column besides the category column.'
    );
  }

  const chartType =
    input.chartType ??
    pickChartType({
      rows,
      x,
      valueColumns,
      grouped: Boolean(groupColumn),
      xIsNumeric: numericColumns.includes(x),
    });

  // Heatmap: x and `series` are the two axes, the first value is the cell.
  if (chartType === 'heatmap') {
    const yColumn =
      groupColumn ?? columns.find(c => c !== x && !valueColumns.includes(c));
    if (!yColumn) {
      throw new Error(
        'A heatmap needs two category columns: pass x and series.'
      );
    }
    const xCategories: string[] = [];
    const yCategories: string[] = [];
    const cells: Array<[number, number, number]> = [];
    for (const row of rows) {
      const xLabel = toLabel(row[x]);
      const yLabel = toLabel(row[yColumn]);
      if (!xCategories.includes(xLabel)) xCategories.push(xLabel);
      if (!yCategories.includes(yLabel)) yCategories.push(yLabel);
      const value = toNumber(row[valueColumns[0]!]);
      if (value !== null) {
        cells.push([
          xCategories.indexOf(xLabel),
          yCategories.indexOf(yLabel),
          value,
        ]);
      }
    }
    return {
      kind: 'chart',
      chartType,
      title: input.title,
      sql: input.sql,
      xField: x,
      yField: yColumn,
      categories: xCategories.slice(0, CHART_MAX_CATEGORIES),
      yCategories: yCategories.slice(0, CHART_MAX_CATEGORIES),
      series: [{ name: valueColumns[0]!, values: [] }],
      cells: cells.filter(
        ([xi, yi]) => xi < CHART_MAX_CATEGORIES && yi < CHART_MAX_CATEGORIES
      ),
      rowCount: rows.length,
      truncated: Boolean(result.truncated),
    };
  }

  let categories: string[] = [];
  let series: AgentChartSeries[];

  if (groupColumn) {
    // Long format: one series per group value, aligned on x.
    const valueColumn = valueColumns[0]!;
    const byGroup = new Map<string, Map<string, number | null>>();
    for (const row of rows) {
      const label = toLabel(row[x]);
      if (!categories.includes(label)) categories.push(label);
      const group = toLabel(row[groupColumn]);
      if (!byGroup.has(group)) byGroup.set(group, new Map());
      byGroup.get(group)!.set(label, toNumber(row[valueColumn]));
    }
    series = [...byGroup.entries()]
      .slice(0, CHART_MAX_SERIES)
      .map(([name, values]) => ({
        name,
        values: categories.map(label => values.get(label) ?? null),
      }));
  } else {
    categories = rows.map(row => toLabel(row[x]));
    series = valueColumns.map(column => ({
      name: column,
      values: rows.map(row => toNumber(row[column])),
    }));
  }

  let truncated = Boolean(result.truncated);
  if (categories.length > CHART_MAX_CATEGORIES) {
    truncated = true;
    categories = categories.slice(0, CHART_MAX_CATEGORIES);
    series = series.map(item => ({
      ...item,
      values: item.values.slice(0, CHART_MAX_CATEGORIES),
    }));
  }

  if (chartType === 'pie' || chartType === 'donut' || chartType === 'funnel') {
    const folded = foldSlices(categories, series[0]!.values);
    categories = folded.categories;
    series = [{ name: series[0]!.name, values: folded.values }];
  }

  return {
    kind: 'chart',
    chartType,
    title: input.title,
    sql: input.sql,
    xField: x,
    categories,
    series,
    rowCount: rows.length,
    truncated,
  };
}
