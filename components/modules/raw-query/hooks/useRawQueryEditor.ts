import type { EditorView } from '@codemirror/view';
import type { FieldDef } from 'pg';
import type BaseCodeEditor from '~/components/base/code-editor/BaseCodeEditor.vue';
import type { Connection } from '~/core/stores';
import { useQueryExecution } from './useQueryExecution';
import { useRawQueryExplainAnalyzeOptions } from './useRawQueryExplainAnalyzeOptions';
import { useResultTabs } from './useResultTabs';
import { useSqlEditorExtensions } from './useSqlEditorExtensions';

/**
 * Composition root for the Raw Query editor.
 * Wires together: result tabs, query execution, SQL editor extensions.
 * Returns the same public API surface as before — non-breaking change.
 */
export function useRawQueryEditor({
  fileVariables,
  connection,
  redisDatabaseIndex,
  fieldDefs,
  beforeExecute,
  promptMissingVariables,
  onUpdateVariables,
}: {
  fileVariables: Ref<string>;
  connection: Ref<Connection | undefined>;
  redisDatabaseIndex?: Ref<number>;
  fieldDefs: Ref<FieldDef[]>;
  beforeExecute?: () => Promise<boolean>;
  promptMissingVariables?: (
    missing: string[]
  ) => Promise<{ values: Record<string, any>; insertBack: boolean } | null>;
  onUpdateVariables?: (value: string) => void;
}) {
  const codeEditorRef = ref<InstanceType<typeof BaseCodeEditor> | null>(null);

  const {
    explainAnalyzeOptionItems,
    serializeMode,
    toggleExplainOption,
    setSerializeMode,
    buildExplainAnalyzePrefix,
  } = useRawQueryExplainAnalyzeOptions();

  const resultTabs = useResultTabs();

  const getEditorView = () =>
    (codeEditorRef.value?.editorView as EditorView | undefined) ?? null;

  const queryExecution = useQueryExecution({
    getEditorView,
    connection,
    redisDatabaseIndex,
    fileVariables,
    fieldDefs,
    resultTabs,
    buildExplainAnalyzePrefix,
    beforeExecute,
    promptMissingVariables,
    onUpdateVariables,
  });

  const sqlEditor = useSqlEditorExtensions({
    codeEditorRef,
    fileVariables,
    connection,
    onExecuteStatement: queryExecution.executeCurrentStatement,
    onExplainAnalyzeCurrent: queryExecution.onExplainAnalyzeCurrent,
  });

  return {
    codeEditorRef,
    currentRawQueryResult: queryExecution.currentRawQueryResult,
    rawResponse: queryExecution.rawResponse,
    queryProcessState: queryExecution.queryProcessState,
    onExecuteCurrent: queryExecution.onExecuteCurrent,
    /** Runs given statements, e.g. one the AI chat picked. */
    executeStatements: queryExecution.executeCurrentStatement,
    extensions: sqlEditor.extensions,
    sqlCompartment: sqlEditor.sqlCompartment,
    cursorInfo: sqlEditor.cursorInfo,
    selectedStatementCount: sqlEditor.selectedStatementCount,
    hasMultipleStatementsSelected: sqlEditor.hasMultipleStatementsSelected,
    onHandleFormatCode: sqlEditor.onHandleFormatCode,
    onHandleFormatCurrentStatement: sqlEditor.onHandleFormatCurrentStatement,
    onExplainAnalyzeCurrent: queryExecution.onExplainAnalyzeCurrent,
    explainAnalyzeOptionItems,
    serializeMode,
    toggleExplainOption,
    setSerializeMode,
    reloadSqlCompartment: sqlEditor.reloadSqlCompartment,
    cancelStreamingQuery: queryExecution.cancelStreamingQuery,
    openStatementInTab: queryExecution.openStatementInTab,

    // Results tab management
    executedResults: resultTabs.executedResults,
    activeResultTabId: resultTabs.activeResultTabId,
    setActiveResultTab: resultTabs.setActiveResultTab,
    closeResultTab: resultTabs.closeResultTab,
    closeOtherResultTabs: resultTabs.closeOtherResultTabs,
    closeResultTabsToRight: resultTabs.closeResultTabsToRight,
    updateResultTabView: resultTabs.updateResultTabView,
  };
}
