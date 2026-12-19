<script setup lang="ts">
import {
  buildDynamicColumnDefs,
  buildDynamicRowData,
  DYNAMIC_COLUMN_TYPES,
} from '~/components/base/data-grid/utils';
import type { MappedRawColumn } from '~/core/types/mapped-column.types';
import type { AgentRenderTableResult } from '../../types';
import AgentBlockFrame from './AgentBlockFrame.vue';

const props = defineProps<{
  data: AgentRenderTableResult;
}>();

const mappedColumns = computed<MappedRawColumn[]>(() =>
  (props.data.columns ?? []).map(column => ({
    originalName: column.name,
    queryFieldName: column.name,
    aliasFieldName: column.name,
    isPrimaryKey: false,
    isForeignKey: false,
    canMutate: false,
    type: column.type,
    tableName: '',
  }))
);

const rows = computed(() => props.data.rows ?? []);

const columnDefs = computed(() =>
  buildDynamicColumnDefs({
    columns: mappedColumns.value,
    rows: rows.value,
    columnKeyBy: 'field',
    hasHashIndex: false,
  })
);

const rowData = computed(() => buildDynamicRowData(rows.value, false));
/** Grids up to this many rows grow to fit; longer ones scroll. */
const AUTO_HEIGHT_ROWS = 10;
const SCROLL_HEIGHT = 380;

const fitsWithoutScroll = computed(() => rows.value.length <= AUTO_HEIGHT_ROWS);

const gridOptions = computed(() => ({
  domLayout: fitsWithoutScroll.value ? ('autoHeight' as const) : undefined,
  autoSizeStrategy: { type: 'fitGridWidth' as const, defaultMinWidth: 110 },
}));

const meta = computed(() => {
  const count = props.data.rowCount ?? rows.value.length;
  const columns = props.data.columns?.length ?? 0;
  const parts = [`${count.toLocaleString()} ${count === 1 ? 'row' : 'rows'}`];
  if (columns) parts.push(`${columns} ${columns === 1 ? 'column' : 'columns'}`);
  return parts.join(' · ');
});
</script>

<template>
  <AgentBlockFrame
    icon="hugeicons:table-01"
    title="Result"
    :meta="meta"
    :sql="data.sql || undefined"
    flush
  >
    <div
      :style="fitsWithoutScroll ? undefined : { height: `${SCROLL_HEIGHT}px` }"
    >
      <BaseDataGrid
        :column-defs="columnDefs"
        :row-data="rowData"
        :column-types="DYNAMIC_COLUMN_TYPES"
        :grid-options="gridOptions"
        class="w-full"
        :class="fitsWithoutScroll ? '' : 'h-full'"
      />
    </div>
    <p
      v-if="data.truncated"
      class="border-t px-3 py-1.5 text-xs text-muted-foreground"
    >
      Showing the first {{ rows.length.toLocaleString() }} rows.
    </p>
  </AgentBlockFrame>
</template>

<style scoped>
/* AG Grid keeps a minimum body height in auto-height mode; fit the rows. */
:deep(.ag-layout-auto-height .ag-center-cols-viewport),
:deep(.ag-layout-auto-height .ag-center-cols-container) {
  min-height: 0 !important;
}
</style>
