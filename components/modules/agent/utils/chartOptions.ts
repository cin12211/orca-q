import type { EChartsOption } from 'echarts';
import type { AgentChartKind, AgentChartResult } from '../types';
import {
  formatCategoryLabels,
  formatCompactNumber,
  formatFullNumber,
} from './chartFormat';

/** Builds the ECharts option for the chat's chart block. */

export interface ChartTheme {
  /** Categorical slots, used in this order and never cycled. */
  series: string[];
  /** One-hue ramp, light to dark, for heatmaps. */
  sequential: string[];
  text: string;
  strongText: string;
  grid: string;
  axis: string;
  surface: string;
  other: string;
}

/** Validated categorical slots and inks (light / dark). */
export const CHART_THEMES: Record<'light' | 'dark', ChartTheme> = {
  light: {
    series: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'],
    sequential: ['#eaf2fc', '#9cc3f1', '#257de0', '#164f91'],
    text: '#666666',
    strongText: '#191919',
    grid: '#ececec',
    axis: '#d4d4d4',
    surface: '#ffffff',
    other: '#a3a3a3',
  },
  dark: {
    series: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23'],
    sequential: ['#1b2a3d', '#1f4f86', '#338ced', '#a9cff7'],
    text: '#9c9c9c',
    strongText: '#efefef',
    grid: '#2a2a2a',
    axis: '#3a3a3a',
    surface: '#191919',
    other: '#6b6b6b',
  },
};

export const CHART_NAMES: Record<AgentChartKind, string> = {
  bar: 'Bar chart',
  horizontal_bar: 'Bar chart',
  stacked_bar: 'Stacked bar chart',
  line: 'Line chart',
  area: 'Area chart',
  stacked_area: 'Stacked area chart',
  pie: 'Pie chart',
  donut: 'Donut chart',
  scatter: 'Scatter chart',
  funnel: 'Funnel chart',
  heatmap: 'Heatmap',
};

/** Charts with no axes; they show a legend of slices instead. */
const SLICE_CHARTS = new Set<AgentChartKind>(['pie', 'donut', 'funnel']);

export function chartIcon(kind: AgentChartKind): string {
  if (kind === 'pie' || kind === 'donut') return 'hugeicons:pie-chart';
  if (kind === 'line' || kind === 'area' || kind === 'stacked_area') {
    return 'hugeicons:chart-line-data-01';
  }
  return 'hugeicons:chart-bar-line';
}

const peakOf = (values: Array<number | null>) =>
  values.reduce<number>(
    (best, value, index) =>
      (value ?? -Infinity) > (values[best] ?? -Infinity) ? index : best,
    0
  );

export function buildChartOption(
  data: AgentChartResult,
  theme: ChartTheme
): EChartsOption {
  const { chartType, series, categories } = data;
  const axisText = { color: theme.text, fontSize: 11 };
  const tooltip = {
    backgroundColor: theme.surface,
    borderColor: theme.axis,
    borderWidth: 1,
    padding: [6, 10] as [number, number],
    textStyle: { color: theme.strongText, fontSize: 12 },
    extraCssText:
      'border-radius: 8px; box-shadow: 0 4px 16px rgb(0 0 0 / 0.08);',
    valueFormatter: (value: unknown) => formatFullNumber(Number(value)),
  };
  const legend = {
    top: 0,
    right: 0,
    icon: 'circle',
    itemWidth: 8,
    itemHeight: 8,
    itemGap: 12,
    textStyle: axisText,
  };
  const multi = series.length > 1;

  if (SLICE_CHARTS.has(chartType)) {
    const values = series[0]?.values ?? [];
    const slices = categories.map((name, index) => ({
      name,
      value: values[index] ?? 0,
      itemStyle: name === 'Other' ? { color: theme.other } : undefined,
    }));
    const sliceLegend = {
      ...legend,
      top: undefined,
      right: undefined,
      bottom: 0,
    };

    if (chartType === 'funnel') {
      return {
        color: theme.series,
        tooltip: { ...tooltip, trigger: 'item' },
        legend: sliceLegend,
        series: [
          {
            type: 'funnel',
            top: 8,
            bottom: 36,
            left: '10%',
            width: '80%',
            gap: 2,
            sort: 'descending',
            label: {
              show: true,
              position: 'inside',
              color: '#ffffff',
              fontSize: 11,
            },
            itemStyle: { borderColor: theme.surface, borderWidth: 2 },
            data: slices,
          },
        ],
      };
    }

    return {
      color: theme.series,
      tooltip: { ...tooltip, trigger: 'item' },
      legend: sliceLegend,
      series: [
        {
          type: 'pie',
          radius: chartType === 'donut' ? ['48%', '72%'] : ['0%', '72%'],
          center: ['50%', '45%'],
          itemStyle: {
            borderColor: theme.surface,
            borderWidth: 2,
            borderRadius: 4,
          },
          label: { show: false },
          emphasis: { scale: true, scaleSize: 4 },
          data: slices,
        },
      ],
    };
  }

  const grid = {
    left: 4,
    right: 12,
    top: multi ? 32 : 28,
    bottom: 4,
    containLabel: true,
  };
  const valueAxis = {
    type: 'value' as const,
    name: multi ? undefined : series[0]?.name,
    nameGap: 12,
    nameTextStyle: { ...axisText, align: 'left' as const },
    axisLabel: {
      ...axisText,
      formatter: (v: number) => formatCompactNumber(v),
    },
    splitLine: { lineStyle: { color: theme.grid } },
  };
  const labels = formatCategoryLabels(categories);
  const categoryAxis = {
    type: 'category' as const,
    data: labels,
    axisTick: { show: false },
    axisLine: { lineStyle: { color: theme.axis } },
    axisLabel: { ...axisText, hideOverlap: true, margin: 10 },
  };

  if (chartType === 'heatmap') {
    const cells = data.cells ?? [];
    const values = cells.map(cell => cell[2]);
    return {
      tooltip: {
        ...tooltip,
        trigger: 'item',
        formatter: params => {
          const [x, y, value] = (
            params as unknown as { value: [number, number, number] }
          ).value;
          return `${categories[x]} · ${data.yCategories?.[y] ?? ''}<br/><b>${formatFullNumber(value)}</b>`;
        },
      },
      grid: { ...grid, bottom: 40 },
      xAxis: { ...categoryAxis, splitArea: { show: false } },
      yAxis: {
        ...categoryAxis,
        data: data.yCategories ?? [],
        axisLine: { show: false },
      },
      visualMap: {
        min: values.length ? Math.min(...values) : 0,
        max: values.length ? Math.max(...values) : 1,
        calculable: false,
        orient: 'horizontal',
        left: 'center',
        bottom: 0,
        itemWidth: 10,
        itemHeight: 120,
        textStyle: axisText,
        inRange: { color: theme.sequential },
        formatter: (value: unknown) => formatCompactNumber(Number(value)),
      },
      series: [
        {
          type: 'heatmap',
          data: cells,
          itemStyle: {
            borderColor: theme.surface,
            borderWidth: 2,
            borderRadius: 3,
          },
          emphasis: {
            itemStyle: { borderColor: theme.strongText, borderWidth: 1 },
          },
        },
      ],
    };
  }

  if (chartType === 'scatter') {
    const xs = categories.map(Number);
    return {
      color: theme.series,
      grid,
      legend: multi ? legend : undefined,
      tooltip: {
        ...tooltip,
        trigger: 'item',
        formatter: params => {
          const item = params as unknown as {
            seriesName: string;
            value: [number, number];
          };
          return `${data.xField}: ${formatFullNumber(item.value[0])}<br/>${item.seriesName}: <b>${formatFullNumber(item.value[1])}</b>`;
        },
      },
      xAxis: {
        ...valueAxis,
        name: data.xField,
        nameLocation: 'end',
        nameTextStyle: axisText,
        splitLine: { show: false },
        axisLine: { lineStyle: { color: theme.axis } },
      },
      yAxis: valueAxis,
      series: series.slice(0, 3).map(item => ({
        type: 'scatter',
        name: item.name,
        symbolSize: 9,
        itemStyle: {
          opacity: 0.85,
          borderColor: theme.surface,
          borderWidth: 1.5,
        },
        data: item.values
          .map((y, index) => [xs[index], y])
          .filter(([x, y]) => Number.isFinite(x) && y !== null),
      })),
    };
  }

  const isLine =
    chartType === 'line' ||
    chartType === 'area' ||
    chartType === 'stacked_area';
  const stacked = chartType === 'stacked_bar' || chartType === 'stacked_area';
  const horizontal = chartType === 'horizontal_bar';
  const peakLabel = (values: Array<number | null>) => {
    const peak = peakOf(values);
    return {
      show: !multi,
      position: horizontal ? ('right' as const) : ('top' as const),
      ...axisText,
      formatter: ({
        dataIndex,
        value,
      }: {
        dataIndex: number;
        value: unknown;
      }) => (dataIndex === peak ? formatCompactNumber(Number(value)) : ''),
    };
  };

  const chartSeries = series.map((item, index) => {
    const color = theme.series[index];
    if (isLine) {
      return {
        type: 'line' as const,
        name: item.name,
        data: item.values,
        stack: stacked ? 'total' : undefined,
        smooth: 0.25,
        connectNulls: false,
        showSymbol: categories.length <= 24,
        symbol: 'circle',
        symbolSize: 8,
        lineStyle: { width: 2, color },
        itemStyle: { color, borderColor: theme.surface, borderWidth: 2 },
        areaStyle:
          chartType === 'line' && multi
            ? undefined
            : {
                color,
                opacity: stacked ? 0.35 : chartType === 'area' ? 0.16 : 0.08,
              },
        label: peakLabel(item.values),
      };
    }
    // Only the end of a bar (or the top of a stack) is rounded.
    const isTop = !stacked || index === series.length - 1;
    return {
      type: 'bar' as const,
      name: item.name,
      data: item.values,
      stack: stacked ? 'total' : undefined,
      barMaxWidth: multi && !stacked ? 24 : 36,
      barGap: '12%',
      barCategoryGap: '35%',
      itemStyle: {
        color,
        borderColor: stacked ? theme.surface : undefined,
        borderWidth: stacked ? 1 : 0,
        borderRadius: isTop ? (horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]) : 0,
      },
      emphasis: { itemStyle: { opacity: 0.85 } },
      label: peakLabel(item.values),
    };
  });

  return {
    grid: horizontal ? { ...grid, right: 36 } : grid,
    legend: multi ? legend : undefined,
    tooltip: {
      ...tooltip,
      trigger: 'axis',
      axisPointer: isLine
        ? { type: 'line', lineStyle: { color: theme.axis } }
        : { type: 'shadow', shadowStyle: { color: theme.grid, opacity: 0.6 } },
      // Full category name in the tooltip, short one on the axis.
      formatter: params => {
        const items = params as Array<{
          dataIndex: number;
          seriesName: string;
          value: unknown;
          marker: string;
        }>;
        if (!items[0]) return '';
        const head = categories[items[0].dataIndex] ?? '';
        const rows = items
          .filter(item => item.value !== null && item.value !== undefined)
          .map(
            item =>
              `${item.marker}${item.seriesName}: <b>${formatFullNumber(Number(item.value))}</b>`
          );
        return [head, ...rows].join('<br/>');
      },
    },
    xAxis: horizontal
      ? { ...valueAxis, name: undefined }
      : { ...categoryAxis, boundaryGap: !isLine },
    yAxis: horizontal
      ? { ...categoryAxis, inverse: true, axisLine: { show: false } }
      : valueAxis,
    series: chartSeries,
  } as EChartsOption;
}

/** Height that fits the chart: horizontal bars grow with their rows. */
export function chartHeight(data: AgentChartResult): number {
  if (data.chartType === 'horizontal_bar') {
    return Math.min(560, Math.max(240, data.categories.length * 26 + 40));
  }
  if (data.chartType === 'heatmap') {
    return Math.min(
      560,
      Math.max(260, (data.yCategories?.length ?? 0) * 28 + 80)
    );
  }
  return 240;
}
