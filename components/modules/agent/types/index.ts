import type {
  AssistantModelMessage,
  ModelMessage,
  SystemModelMessage,
  ToolModelMessage,
  ToolUIPart,
  UIMessage,
  UITool,
  UserModelMessage,
} from 'ai';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import type { Schema, DatabaseMetadataRequestParams } from '~/core/types';
import type {
  AiProviderRequestConfig,
  AiReasoningEffort,
  AiSelection,
} from '~/core/types/ai.types';
import type { Connection } from '~/core/types/entities/connection.entity';
import type { AgentOpenQueryFile } from './query-files.types';

// ─── Shared tool name enum (FE + BE) ─────────────────────────────────────────
export const AgentToolName = {
  GenerateQuery: 'generate_query',
  RenderTable: 'render_table',
  VisualizeTable: 'visualize_table',
  ExplainQuery: 'explain_query',
  DetectAnomaly: 'detect_anomaly',
  DescribeTable: 'describe_table',
  /** Re-executes SQL on the server and exports rows — no row data in context window */
  ExportQueryResult: 'export_query_result',
  /** Exports free-form text (notes, scripts, docs) directly to a file */
  ExportContent: 'export_content',
  /** Lists available schemas with table names (lightweight) */
  ListSchemas: 'list_schemas',
  /** Returns detailed column/key info for a specific table */
  GetTableSchema: 'get_table_schema',
  /** Renders an ERD diagram for selected tables */
  RenderErd: 'render_erd',
  AskClarification: 'askClarification',
} as const;

/**
 * The chat tool set, served by OrcaQ's MCP server to API models (through an
 * in-memory MCP client) and to local agent CLIs alike.
 */
export const AgentChatToolName = {
  ListSchemas: 'list_schemas',
  ListTables: 'list_tables',
  DescribeTable: 'describe_table',
  RunQuery: 'run_query',
  ExplainQuery: 'explain_query',
  RenderChart: 'render_chart',
  RenderErd: 'render_erd',
  GetTime: 'get_time',
  Calculate: 'calculate',
  ExportQueryResult: 'export_query_result',
  ExportContent: 'export_content',
  AskClarification: 'ask_clarification',
} as const;
export type AgentChatToolName =
  (typeof AgentChatToolName)[keyof typeof AgentChatToolName];
export type AgentToolName = (typeof AgentToolName)[keyof typeof AgentToolName];

// DB-rendering tools (excludes askClarification — not a renderable tool block)
export const DB_AGENT_TOOL_NAMES = [
  AgentToolName.GenerateQuery,
  AgentToolName.RenderTable,
  AgentToolName.VisualizeTable,
  AgentToolName.ExplainQuery,
  AgentToolName.DetectAnomaly,
  AgentToolName.DescribeTable,
  AgentToolName.ExportQueryResult,
  AgentToolName.ExportContent,
  AgentToolName.ListSchemas,
  AgentToolName.GetTableSchema,
  AgentToolName.RenderErd,
] as const;

export type DbAgentToolName = (typeof DB_AGENT_TOOL_NAMES)[number];
export type DbAgentDialect =
  | 'postgresql'
  | 'mysql'
  | 'sqlite'
  | 'oracle'
  | 'mssql'
  | 'duckdb';
export type AgentChartType = 'bar' | 'line' | 'pie' | 'scatter';

/** Chart kinds `render_chart` draws. */
export const AGENT_CHART_KINDS = [
  'bar',
  'horizontal_bar',
  'stacked_bar',
  'line',
  'area',
  'stacked_area',
  'pie',
  'donut',
  'scatter',
  'funnel',
  'heatmap',
] as const;
export type AgentChartKind = (typeof AGENT_CHART_KINDS)[number];

export interface AgentChartSeries {
  name: string;
  values: Array<number | null>;
}

/** Output of `render_chart`: one category axis, one or more series. */
export interface AgentChartResult {
  kind: 'chart';
  chartType: AgentChartKind;
  title?: string;
  sql: string;
  xField: string;
  /** Category labels; for scatter, the x values as text. */
  categories: string[];
  series: AgentChartSeries[];
  /** Heatmap only: the second category axis and its cells. */
  yField?: string;
  yCategories?: string[];
  cells?: Array<[x: number, y: number, value: number]>;
  rowCount: number;
  truncated: boolean;
}

export interface AgentGenerateQueryInput {
  prompt: string;
  schema: string;
  dialect: DbAgentDialect;
}

export interface AgentGenerateQueryResult {
  loading?: boolean;
  sql: string;
  isMutation: boolean;
  explanation: string;
}

export interface AgentRenderTableInput {
  sql: string;
  limit?: number;
}

export interface AgentVisualizeTableInput {
  sql: string;
  chartType: AgentChartType;
}

export interface AgentTableColumn {
  name: string;
  type: string;
}

export interface AgentRenderTableResult {
  loading?: boolean;
  sql?: string;
  columns: AgentTableColumn[];
  rows: Record<string, unknown>[];
  rowCount: number;
  truncated: boolean;
}

export interface AgentVisualizePoint {
  label: string;
  x: string | number | null;
  y: number;
}

export interface AgentVisualizeTableResult {
  sql: string;
  chartType: AgentChartType;
  xField?: string;
  yField?: string;
  labelField?: string;
  points: AgentVisualizePoint[];
  rowCount: number;
  truncated: boolean;
}

export interface AgentExplainQueryInput {
  sql: string;
}

export interface AgentExplainQueryResult {
  rawPlan: string;
  summary: string;
  slowestNode: string;
  /** PostgreSQL's total cost; other dialects have none. */
  estimatedCost?: number;
  /** MySQL's estimate of rows read across the plan. */
  estimatedRows?: number;
  suggestions: string[];
}

export type AgentAnomalyCheck =
  | 'nulls'
  | 'duplicates'
  | 'orphan_fk'
  | 'outliers';
export type AgentAnomalySeverity = 'high' | 'medium' | 'low';

export interface AgentDetectAnomalyInput {
  tableName: string;
  checks?: AgentAnomalyCheck[];
}

export interface AgentAnomalyIssue {
  type: AgentAnomalyCheck;
  severity: AgentAnomalySeverity;
  column?: string;
  description: string;
  fixSql?: string;
}

export interface AgentDetectAnomalyResult {
  issues: AgentAnomalyIssue[];
  scannedRows: number;
  cleanScore: number;
}

export interface AgentDescribeTableInput {
  tableName: string;
}

export interface AgentDescribeColumn {
  name: string;
  type: string;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  isNullable: boolean;
  referencesTable?: string;
  description?: string;
}

export interface AgentDescribeTableResult {
  tableName: string;
  summary: string;
  columns: AgentDescribeColumn[];
  relatedTables: string[];
}

export type AgentExportFormat =
  | 'csv'
  | 'json'
  | 'sql'
  | 'markdown'
  | 'txt'
  | 'tsv'
  | 'xml'
  | 'yaml'
  | 'html';

export interface AgentExportQueryResultInput {
  sql: string;
  format: AgentExportFormat;
  filename?: string;
  limit?: number;
}

export interface AgentExportContentInput {
  content: string;
  format: AgentExportFormat;
  filename?: string;
}

export interface AgentExportFilePreview {
  columns: string[];
  rows: Record<string, unknown>[];
  truncated: boolean;
}

export interface AgentExportFileResult {
  filename: string;
  mimeType: string;
  /** Empty when the file is too large to send inline; see `downloadPath`. */
  content: string;
  /** Server copy of the file, for files sent without their content. */
  downloadPath?: string;
  rowCount?: number;
  format: AgentExportFormat;
  encoding: 'utf8' | 'base64';
  fileSize: number;
  preview: AgentExportFilePreview;
  error?: string;
}

// ─── List schemas tool types ──────────────────────────────────────────────────
export interface AgentListSchemasInput {
  // no input needed
}

export interface AgentListSchemasResult {
  schemas: Array<{
    schemaName: string;
    tables: string[];
    views: string[];
    functions: string[];
  }>;
}

// ─── Get table schema tool types ──────────────────────────────────────────────
export interface AgentGetTableSchemaInput {
  schemaName: string;
  tableName: string;
}

export interface AgentGetTableSchemaResult {
  schemaName: string;
  tableName: string;
  columns: Array<{
    name: string;
    type: string;
    isPrimaryKey: boolean;
    isForeignKey: boolean;
    isNullable: boolean;
  }>;
  primaryKeys: string[];
  foreignKeys: Array<{
    column: string;
    referencedSchema: string;
    referencedTable: string;
    referencedColumn: string;
  }>;
}

// ─── ERD tool types ───────────────────────────────────────────────────────────
export interface AgentRenderErdInput {
  tableNames: string[];
  schemaName: string;
}

export interface AgentErdNode {
  id: string;
  tableName: string;
  schemaName: string;
  columns: Array<{
    name: string;
    type: string;
    isPrimaryKey: boolean;
    isForeignKey: boolean;
  }>;
}

export interface AgentErdEdge {
  id: string;
  source: string;
  target: string;
  sourceColumn: string;
  targetColumn: string;
}

export interface AgentRenderErdResult {
  nodes: AgentErdNode[];
  edges: AgentErdEdge[];
}

export interface AgentToolInputMap {
  generate_query: AgentGenerateQueryInput;
  render_table: AgentRenderTableInput;
  visualize_table: AgentVisualizeTableInput;
  explain_query: AgentExplainQueryInput;
  detect_anomaly: AgentDetectAnomalyInput;
  describe_table: AgentDescribeTableInput;
  export_query_result: AgentExportQueryResultInput;
  export_content: AgentExportContentInput;
  list_schemas: AgentListSchemasInput;
  get_table_schema: AgentGetTableSchemaInput;
  render_erd: AgentRenderErdInput;
}

export interface AgentToolResultMap {
  generate_query: AgentGenerateQueryResult;
  render_table: AgentRenderTableResult;
  visualize_table: AgentVisualizeTableResult;
  explain_query: AgentExplainQueryResult;
  detect_anomaly: AgentDetectAnomalyResult;
  describe_table: AgentDescribeTableResult;
  export_query_result: AgentExportFileResult;
  export_content: AgentExportFileResult;
  list_schemas: AgentListSchemasResult;
  get_table_schema: AgentGetTableSchemaResult;
  render_erd: AgentRenderErdResult;
}

export type DbAgentSchemaSnapshot = Schema;

export interface DbAgentRequestBody extends DatabaseMetadataRequestParams {
  selection: AiSelection;
  /** Null for CLI agents, which carry their own credentials. */
  provider: AiProviderRequestConfig | null;
  /** Mastra memory thread; the server loads earlier messages from it. */
  threadId: string;
  /** Thinking level picked in the chat; `auto` keeps the model default. */
  reasoningEffort?: AiReasoningEffort;
  /** Memory resource: the workspace id. */
  resourceId: string;
  /** Project a new thread starts in; an existing thread keeps its own. */
  projectId?: string;
  /** Connection the thread is about, kept in thread metadata. */
  connectionId?: string;
  connectionName?: string;
  /** Full connection, needed only by local CLI agents (MCP grant). */
  connection?: Connection;
  messages: DbAgentMessage[];
  systemPrompt?: string;
  dbType?: DatabaseClientType;
  dialect?: DbAgentDialect;
  schemaSnapshot?: DbAgentSchemaSnapshot;
  schemaSnapshots?: DbAgentSchemaSnapshot[];
  sendReasoning?: boolean;
  /** The user's IANA time zone, for `get_time`. */
  timeZone?: string;
  /** Set only from the AI sidebar of a raw-query file. */
  openQueryFile?: AgentOpenQueryFile;
}

export type DbAgentUITools = {
  [K in DbAgentToolName]: UITool & {
    input: AgentToolInputMap[K];
    output: AgentToolResultMap[K];
  };
};

export interface DbAgentModelMessageMap {
  system: SystemModelMessage;
  user: UserModelMessage;
  assistant: AssistantModelMessage;
  tool: ToolModelMessage;
}

export type DbAgentModelMessageRole = keyof DbAgentModelMessageMap;
export type DbAgentModelMessage = ModelMessage;
export type DbAgentModelMessageByRole<T extends DbAgentModelMessageRole> =
  DbAgentModelMessageMap[T];

/** Set on an assistant message a local CLI agent wrote. */
export interface AgentCliModelMetadata {
  /** The real model, e.g. what `sonnet` pointed to for this answer. */
  cliModel?: string;
  cliAgentId?: string;
  /** The model id picked in the chat (`default` for the CLI default). */
  cliModelId?: string;
}

export type DbAgentMessage = UIMessage<unknown, never, DbAgentUITools>;

/**
 * Where an assistant part goes. `work` folds into "Worked for …": thinking,
 * tool steps and the text written between them. `result` stays in the
 * answer: the final text, tables, charts and approval cards.
 */
export type AgentPartSlot = 'work' | 'result' | 'hidden';

/** One step inside "Worked for …": a tool call or a thought. */
export interface AgentWorkStep {
  key: string;
  kind: 'tool' | 'thought';
  icon: string;
  /** `Ran query`, or `Running query` while it runs. */
  title: string;
  /** What it acted on, e.g. the schema or the first line of SQL. */
  arg?: string;
  /** What it found, e.g. `12 tables`. */
  result?: string;
  status: 'running' | 'done' | 'error';
  /** The full SQL, shown when the step is opened. */
  sql?: string;
  /** Input and output as text, shown when the step is opened. */
  detail?: string;
  error?: string;
  /** The thought itself. */
  text?: string;
}

/** One line in "Worked for …": a step, or the same tool run several times. */
export interface AgentWorkRow {
  key: string;
  icon: string;
  title: string;
  arg?: string;
  /** Right side: the step's result, or `3 steps` for a group. */
  meta?: string;
  status: AgentWorkStep['status'];
  steps: AgentWorkStep[];
}

export type AgentAttachmentKind = 'file' | 'code' | 'data' | 'link';

/** Something an answer produced, listed in the Attachments panel. */
export interface AgentAttachment {
  id: string;
  kind: AgentAttachmentKind;
  /** The message it came from, to scroll back to it. */
  messageId: string;
  icon: string;
  title: string;
  /** e.g. `CSV · 96 B`, `12 rows`, `sql`. */
  meta?: string;
  /** SQL or other code, for copy and "Open in SQL editor". */
  code?: string;
  language?: string;
  url?: string;
  /** An exported file, for download. */
  file?: AgentExportFileResult;
}

/** How one message is laid out in the chat. */
export interface AgentMessageLayout {
  message: DbAgentMessage;
  /** `31s`, when known. */
  duration?: string;
  /** A time separator above this message, e.g. `Yesterday 4:36 PM`. */
  separator?: string;
  /** The model a local CLI agent answered with. */
  cliModel?: string;
  /** The user's reply to this answer's clarification card, if any. */
  quizAnswers?: string;
}
export type DbAgentMessagePart = NonNullable<DbAgentMessage['parts']>[number];
export type DbAgentToolUIPart = ToolUIPart<DbAgentUITools>;

export interface AgentTextBlock {
  kind: 'text' | 'markdown';
  content: string;
  isStreaming?: boolean;
}

export interface AgentCodeBlock {
  kind: 'code';
  code: string;
  language: string;
  isStreaming?: boolean;
}

export interface AgentMermaidBlock {
  kind: 'mermaid';
  code: string;
}

export interface AgentReasoningBlock {
  kind: 'reasoning';
  content: string;
  isStreaming: boolean;
}

export interface AgentLoadingBlock {
  kind: 'loading';
  toolName: DbAgentToolName;
  toolCallId: string;
  label: string;
}

export interface AgentErrorBlock {
  kind: 'error';
  message: string;
}

export interface AgentToolBlock<T extends DbAgentToolName = DbAgentToolName> {
  kind: 'tool';
  toolName: T;
  toolCallId: string;
  result: AgentToolResultMap[T];
}

export interface AgentApprovalBlock<
  T extends DbAgentToolName = DbAgentToolName,
> {
  kind: 'approval';
  toolName: T;
  toolCallId: string;
  input: AgentToolInputMap[T];
  approvalId: string;
}

export interface AgentSourceBlock {
  kind: 'source';
  sourceId: string;
  url?: string;
  title?: string;
  mediaType?: string;
  filename?: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  type: 'single' | 'multiple' | 'open';
  suggestions: string[];
  required: boolean;
}

export interface AgentQuizBlock {
  kind: 'quiz';
  toolCallId: string;
  context: string;
  questions: QuizQuestion[];
}

export type AgentBlock =
  | AgentTextBlock
  | AgentCodeBlock
  | AgentMermaidBlock
  | AgentReasoningBlock
  | AgentLoadingBlock
  | AgentErrorBlock
  | AgentToolBlock
  | AgentApprovalBlock
  | AgentSourceBlock
  | AgentQuizBlock;

export interface AgentRenderedMessage {
  id: string;
  role: DbAgentMessage['role'];
  blocks: AgentBlock[];
}

export interface AgentPresetItem {
  id: string;
  name: string;
  title: string;
  description: string;
  promptSuggestion?: string;
}

export interface AgentHistorySession {
  id: string;
  title: string;
  preview: string;
  createdAt: string;
  updatedAt: string;
  provider: string;
  model: string;
  showReasoning: boolean;
  messages: DbAgentMessage[];
  workspaceId?: string;
}
export * from './model-picker.types';
export * from './query-files.types';
