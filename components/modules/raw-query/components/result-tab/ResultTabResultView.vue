<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { LoadingOverlay } from '#components';
import type BaseDataGrid from '~/components/base/data-grid/BaseDataGrid.vue';
import { HASH_INDEX_ID } from '~/components/base/data-grid/constants';
import { buildDynamicRowData } from '~/components/base/data-grid/utils';
import PreviewRelationTable from '~/components/modules/quick-query/previewRelationTable/PreviewRelationTable.vue';
import { useHotkeys } from '~/core/composables/useHotKeys';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import { exportData, ExportFormat } from '~/core/helpers/copyData';
import { useSchemaStore } from '~/core/stores';
import {
  useRawQueryEditedCells,
  useRawQueryMutation,
  useRawQueryRelationPreview,
} from '../../hooks';
import type { ExecutedResultItem, MappedRawColumn } from '../../types';
import {
  buildRawQueryColumnDefs,
  type RawQueryDirtyTracker,
} from '../../utils/buildRawQueryColumnDefs';
import { type RawQueryEditedCell } from '../../utils/buildRawQueryUpdates';
import { createCommandResultFactory } from '../../utils/commandType';
import { groupColumnsByTable } from '../../utils/isCellEditable';
import RawQueryContextMenu from '../RawQueryContextMenu.vue';
import RawQueryResultControlBar from './RawQueryResultControlBar.vue';
import RawQueryUpdatePreviewDialog from './RawQueryUpdatePreviewDialog.vue';

const props = defineProps<{
  activeTab: ExecutedResultItem;
  activeTabColumns: MappedRawColumn[];
  formattedData: Record<string, any>[];
  executeLoading: boolean;
  isStreaming: boolean;
  /** Turns off cell editing (multi-statement results are view only). */
  readOnly?: boolean;
}>();

const rawQueryTableRef = ref<InstanceType<typeof BaseDataGrid>>();
const containerRef = ref<HTMLElement>();
const schemaStore = useSchemaStore();
const { reservedSchemas } = storeToRefs(schemaStore);

const selectedRows = ref<Record<string, any>[]>([]);

const onSelectedRowsChange = (rows: unknown[]) => {
  selectedRows.value = rows as Record<string, any>[];
};

const downloadResults = (format: 'csv' | 'json' | 'text') => {
  const rows = props.formattedData;
  const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
  const filename = `query_result_tab_${props.activeTab.seqIndex}_${timestamp}`;

  const formatMap: Record<'csv' | 'json' | 'text', ExportFormat> = {
    csv: ExportFormat.CSV_WITH_HEADER,
    json: ExportFormat.JSON,
    text: ExportFormat.TSV,
  };

  exportData(
    rows,
    `query_result_tab_${props.activeTab.seqIndex}`,
    formatMap[format],
    'all',
    undefined,
    filename
  );
};

const commandResult = computed(() =>
  createCommandResultFactory(
    props.activeTab.metadata.command || '',
    props.activeTab.metadata.rowCount || 0,
    props.activeTab.metadata.connection?.type as DatabaseClientType
  )
);

const isMutation = computed(() => commandResult.value.isMutation);
const mutationMessage = computed(() => commandResult.value.message);
const hasResultColumns = computed(() => props.activeTabColumns.length > 0);
const showNoResultsEmptyState = computed(
  () =>
    props.activeTab.result.length === 0 &&
    !hasResultColumns.value &&
    !props.executeLoading &&
    !props.isStreaming
);

// While a query runs (streaming, or a non-streamed EXPLAIN) and no row has
// arrived yet, show a running state. Otherwise the grid renders its own
// empty overlay and reads "No Results" before the first batch lands.
const showWaitingForRows = computed(
  () =>
    (props.isStreaming || props.executeLoading) &&
    props.formattedData.length === 0 &&
    !props.activeTab.metadata.executeErrors
);

const reservedTables = computed(() => {
  const connectionId = props.activeTab.metadata.connection?.id;
  if (!connectionId) return [];
  return reservedSchemas.value[connectionId] || [];
});

/* ------------------------------------------------------------------ *
 * Editability: enabled only when at least one column has a known
 * (schema, table) AND that table has a primary-key column in the
 * result so we can build a safe WHERE clause.
 * ------------------------------------------------------------------ */
const tableGroups = computed(() => groupColumnsByTable(props.activeTabColumns));

const isEditingEnabled = computed(() => {
  if (props.readOnly || props.isStreaming) return false;
  for (const [, group] of tableGroups.value) {
    if (group.primaryKeyFields.length > 0) return true;
  }
  return false;
});

type RawQueryRow = Record<string, unknown>;

const cloneRawQueryRows = (rows: RawQueryRow[]): RawQueryRow[] =>
  rows.map(row => ({ ...row }));

const buildRawQueryRowData = (rows: RawQueryRow[]): RawQueryRow[] =>
  buildDynamicRowData(rows) as RawQueryRow[];

const stripGridMetaFromRows = (rows: RawQueryRow[]): RawQueryRow[] =>
  rows.map(row => {
    const { [HASH_INDEX_ID]: _hashIndex, ...dataRow } = row;
    return { ...dataRow };
  });

const mergeTrackedCells = (
  ...cellGroups: RawQueryEditedCell[][]
): RawQueryEditedCell[] => {
  const merged = new Map<string, RawQueryEditedCell>();

  for (const cells of cellGroups) {
    for (const cell of cells) {
      merged.set(`${cell.rowId}:${cell.fieldId}`, cell);
    }
  }

  return [...merged.values()];
};

const activeTabColumnsRef = computed(() => props.activeTabColumns);
const formattedDataRef = computed<RawQueryRow[]>(
  () => props.formattedData || []
);

/**
 * `baselineRows` is the last accepted data state:
 *  - initial query result on first render / tab switch
 *  - updated to current grid values after a successful save
 *
 * `rowData` is the live AG Grid backing array, which AG Grid mutates in place
 * while the user edits.
 */
const baselineRows = ref<RawQueryRow[]>(
  cloneRawQueryRows(formattedDataRef.value)
);
const rowData = ref<RawQueryRow[]>(buildRawQueryRowData(baselineRows.value));
const acceptedCells = ref<RawQueryEditedCell[]>([]);

const { editedCells, onCellValueChanged, clearEditedCells } =
  useRawQueryEditedCells({
    columns: activeTabColumnsRef,
    originalRows: baselineRows,
  });

function refreshDirtyCells() {
  rawQueryTableRef.value?.gridApi?.refreshCells({ force: true });
}

const highlightedCells = computed(() =>
  mergeTrackedCells(acceptedCells.value, editedCells.value)
);

const syncGridRowsFromBaseline = () => {
  rowData.value = buildRawQueryRowData(baselineRows.value);
};

const acceptPendingChanges = () => {
  const pendingCells = editedCells.value.slice();

  if (!pendingCells.length) {
    return;
  }

  baselineRows.value = stripGridMetaFromRows(rowData.value);

  acceptedCells.value = [];
  clearEditedCells();
};

const discardPendingChanges = () => {
  clearEditedCells();
  syncGridRowsFromBaseline();
  refreshDirtyCells();
};

watch([formattedDataRef, () => props.activeTab.id], ([rows]) => {
  baselineRows.value = cloneRawQueryRows(rows);
  acceptedCells.value = [];
  clearEditedCells();
  syncGridRowsFromBaseline();
});

/**
 * Mutable tracker passed to column defs so cellStyle can read the dirty set
 * without rebuilding col defs on every edit. After save/discard we clear it
 * and force a grid repaint.
 */
const dirtyTracker: RawQueryDirtyTracker = { cells: [] };

watch(
  highlightedCells,
  cells => {
    dirtyTracker.cells = cells;
    // AG Grid evaluates cellStyle *before* this watcher runs, so the cell
    // already rendered with stale dirty state. Force a repaint now that the
    // tracker is up-to-date.
    refreshDirtyCells();
  },
  { immediate: true }
);

const connectionRef = computed(() => props.activeTab.metadata.connection);

const selectedRowsRef = computed(() => selectedRows.value);

const {
  isPreviewOpen,
  isMutating,
  pendingAction,
  previewGroups,
  hasNoPkWarning,
  totalUpdateCount,
  requestSave,
  deleteGroups,
  deleteHasNoPkWarning,
  totalDeleteCount,
  requestDelete,
  cancelPreview,
  confirmAndExecute,
} = useRawQueryMutation({
  connection: connectionRef,
  columns: activeTabColumnsRef,
  rows: baselineRows,
  editedCells,
  selectedRows: selectedRowsRef,
  onSaved: acceptPendingChanges,
  onDeleted: () => {
    // Remove deleted rows from the backing data so the grid reflects the change.
    const deletedHashIds = new Set(
      selectedRows.value.map(r => r[HASH_INDEX_ID])
    );

    baselineRows.value = baselineRows.value.filter(
      (_, index) => !deletedHashIds.has(index + 1)
    );

    acceptedCells.value = [];
    clearEditedCells();
    syncGridRowsFromBaseline();

    selectedRows.value = [];
  },
});

/* ------------------------------------------------------------------ *
 * Relation preview (forward / back-ref click on cells)
 * ------------------------------------------------------------------ */
const {
  relationRoot,
  previewRelationBreadcrumbs,
  openRelationPreview,
  clearRelationPreview,
  onOpenBackReferencedTableModal,
  onOpenForwardReferencedTableModal,
  onUpdateSelectedTabInBreadcrumb,
  onBackPreviousBreadcrumb,
  onBackPreviousBreadcrumbByIndex,
} = useRawQueryRelationPreview();

const columnDefs = computed(() =>
  buildRawQueryColumnDefs({
    columns: props.activeTabColumns,
    rows: baselineRows.value,
    reservedTables: reservedTables.value,
    isEditingEnabled: isEditingEnabled.value,
    dirtyTracker,
    onOpenRelationPreview: openRelationPreview,
    dbType: props.activeTab.metadata.connection?.type,
  })
);

/* Pipe ag-grid edit events into the dirty-tracker via BaseDataGrid event. */

/* ------------------------------------------------------------------ *
 * Keyboard shortcuts (scoped to this result view, mirroring QuickQuery)
 * ⌘S  → save pending edits
 * ⌘⌥⌫ → delete selected rows
 * ------------------------------------------------------------------ */
useHotkeys(
  [
    {
      key: 'meta+s',
      callback: () => {
        if (!isEditingEnabled.value || isMutating.value) return;
        requestSave();
      },
      isPreventDefault: true,
    },
    {
      key: 'meta+alt+backspace',
      callback: () => {
        if (!isEditingEnabled.value || isMutating.value) return;
        requestDelete();
      },
      isPreventDefault: true,
    },
  ],
  { target: containerRef }
);
</script>

<template>
  <div ref="containerRef" class="h-full w-full flex flex-col relative">
    <LoadingOverlay :visible="isMutating" />
    <PreviewRelationTable
      v-if="relationRoot && previewRelationBreadcrumbs.length"
      :open="previewRelationBreadcrumbs.length > 0"
      :breadcrumbs="previewRelationBreadcrumbs"
      :currentTableName="relationRoot.tableName"
      :connectionId="activeTab.metadata.connection?.id || ''"
      :workspaceId="activeTab.metadata.connection?.workspaceId || ''"
      :rootSchemaName="relationRoot.schemaName"
      @clear-breadcrumb="clearRelationPreview"
      @onOpenBackReferencedTableModal="onOpenBackReferencedTableModal"
      @onOpenForwardReferencedTableModal="onOpenForwardReferencedTableModal"
      @onUpdateSelectedTabInBreadcrumb="onUpdateSelectedTabInBreadcrumb"
      @onBackPreviousBreadcrumb="onBackPreviousBreadcrumb"
      @onBackPreviousBreadcrumbByIndex="onBackPreviousBreadcrumbByIndex"
    />

    <RawQueryUpdatePreviewDialog
      :open="isPreviewOpen"
      :action="pendingAction"
      :update-groups="previewGroups"
      :total-updates="totalUpdateCount"
      :update-has-no-pk-warning="hasNoPkWarning"
      :delete-groups="deleteGroups"
      :total-deletes="totalDeleteCount"
      :delete-has-no-pk-warning="deleteHasNoPkWarning"
      :is-mutating="isMutating"
      @confirm="confirmAndExecute"
      @cancel="cancelPreview"
    />

    <BaseEmpty
      v-if="
        activeTab.result.length === 0 &&
        isMutation &&
        !executeLoading &&
        !isStreaming
      "
      data-testid="raw-query-mutation-message"
      :desc="mutationMessage"
      hiddenIcon
      class="h-full"
    />

    <BaseEmpty
      v-else-if="showNoResultsEmptyState"
      title="No Results"
      desc="The query returned no records."
      class="h-full"
    />

    <div
      v-else-if="showWaitingForRows"
      data-testid="raw-query-waiting-for-rows"
      class="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground"
    >
      <Icon name="hugeicons:loading-03" class="size-6! animate-spin" />
      <p class="text-sm">Running query…</p>
    </div>

    <template v-else>
      <RawQueryResultControlBar
        v-if="rowData.length"
        :pending-count="editedCells.length"
        :is-mutating="isMutating"
        :is-editing-enabled="isEditingEnabled"
        :total-selected-rows="selectedRows.length"
        :query-time="activeTab.metadata.queryTime"
        :total-rows="formattedData.length"
        :execute-loading="executeLoading"
        :is-streaming="isStreaming"
        :streaming-row-count="formattedData.length"
        :has-error="!!activeTab.metadata.executeErrors"
        @save="requestSave"
        @discard="discardPendingChanges"
        @delete="requestDelete"
        @download="downloadResults"
      />

      <RawQueryContextMenu
        :data="formattedData || []"
        :selectedRows="selectedRows"
        :cellContextMenu="rawQueryTableRef?.cellContextMenu"
        :cellHeaderContextMenu="rawQueryTableRef?.cellHeaderContextMenu"
        @onClearContextMenu="rawQueryTableRef?.clearCellContextMenu()"
        class="flex-1 min-h-0"
      >
        <!--
          allow-cell-preview: read-only results (no PK / function columns) still
          open the JSON preview popup. Per-cell editability and write blocking
          live in buildRawQueryColumnDefs (editable / valueSetter).
        -->
        <BaseDataGrid
          ref="rawQueryTableRef"
          :column-defs="columnDefs"
          :row-data="rowData"
          :selected-rows="selectedRows"
          :enable-simple-copy-context-menu="false"
          empty-title="No Results"
          empty-description="The query returned no records."
          class="h-full"
          :allow-editing="isEditingEnabled"
          :allow-cell-preview="true"
          :suppress-scroll-on-new-data="true"
          @selection-changed="onSelectedRowsChange"
          @cell-value-changed="onCellValueChanged"
        />
      </RawQueryContextMenu>
    </template>
  </div>
</template>
