<script setup lang="ts">
import {
  BarChart,
  FunnelChart,
  HeatmapChart,
  LineChart,
  PieChart,
  ScatterChart,
} from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components';
import { use as useECharts } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import VChart from 'vue-echarts';
import type { AgentChartResult } from '../../types';
// Exception to the module rule: pure chart builders, no state or I/O.
import { formatFullNumber } from '../../utils/chartFormat';
import {
  buildChartOption,
  CHART_NAMES,
  CHART_THEMES,
  chartHeight,
  chartIcon,
} from '../../utils/chartOptions';
import AgentBlockFrame from './AgentBlockFrame.vue';

useECharts([
  CanvasRenderer,
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  FunnelChart,
  HeatmapChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  VisualMapComponent,
]);

const props = defineProps<{
  data: AgentChartResult;
}>();

const colorMode = useColorMode();

const showTable = ref(false);

const theme = computed(() =>
  colorMode.value === 'dark' ? CHART_THEMES.dark : CHART_THEMES.light
);

const title = computed(() => {
  if (props.data.title) return props.data.title;
  const name = CHART_NAMES[props.data.chartType] ?? 'Chart';
  const { xField, series } = props.data;
  return series.length === 1 && xField
    ? `${name} · ${series[0]!.name} by ${xField}`
    : name;
});

const meta = computed(() => {
  const count = props.data.rowCount;
  return `${count.toLocaleString()} ${count === 1 ? 'row' : 'rows'}`;
});

const chartOption = computed(() => buildChartOption(props.data, theme.value));
const height = computed(() => `${chartHeight(props.data)}px`);

/** Rows of the table view: one per category, one column per series. */
const tableRows = computed(() => {
  const { chartType, categories, series, cells, yCategories } = props.data;
  if (chartType === 'heatmap') {
    return (cells ?? []).map(([x, y, value]) => ({
      key: `${x}:${y}`,
      label: `${categories[x]} · ${yCategories?.[y] ?? ''}`,
      values: [value],
    }));
  }
  return categories.map((label, index) => ({
    key: `${label}:${index}`,
    label,
    values: series.map(item => item.values[index] ?? null),
  }));
});

const tableHeaders = computed(() =>
  props.data.chartType === 'heatmap'
    ? [props.data.series[0]?.name ?? 'Value']
    : props.data.series.map(item => item.name)
);
</script>

<template>
  <AgentBlockFrame
    :icon="chartIcon(data.chartType)"
    :title="title"
    :meta="meta"
    :sql="data.sql || undefined"
    :flush="showTable"
  >
    <template #actions>
      <Tooltip>
        <TooltipTrigger as-child>
          <Button
            size="iconSm"
            variant="ghost"
            :aria-label="showTable ? 'Show chart' : 'Show as table'"
            :aria-pressed="showTable"
            @click="showTable = !showTable"
          >
            <Icon
              :name="
                showTable ? 'hugeicons:chart-bar-line' : 'hugeicons:table-01'
              "
              class="size-3.5!"
            />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {{ showTable ? 'Show chart' : 'Show as table' }}
        </TooltipContent>
      </Tooltip>
    </template>

    <div v-if="showTable" class="max-h-72 overflow-auto">
      <table class="w-full text-sm">
        <thead class="sticky top-0 bg-background text-xs text-muted-foreground">
          <tr class="border-b">
            <th class="px-3 py-1.5 text-left font-normal">
              {{ data.xField || 'Label' }}
            </th>
            <th
              v-for="header in tableHeaders"
              :key="header"
              class="px-3 py-1.5 text-right font-normal"
            >
              {{ header }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in tableRows"
            :key="row.key"
            class="border-b last:border-b-0"
          >
            <td class="px-3 py-1.5">{{ row.label }}</td>
            <td
              v-for="(value, index) in row.values"
              :key="index"
              class="px-3 py-1.5 text-right tabular-nums"
            >
              {{ value === null ? '' : formatFullNumber(value) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else :style="{ height }">
      <VChart :option="chartOption" autoresize class="agent-chart" />
    </div>
    <p
      v-if="data.truncated"
      class="text-xs text-muted-foreground"
      :class="showTable ? 'border-t px-3 py-1.5' : 'mt-1'"
    >
      Showing the first {{ data.rowCount.toLocaleString() }} rows.
    </p>
  </AgentBlockFrame>
</template>

<style scoped>
.agent-chart {
  width: 100%;
  height: 100%;
}
</style>
