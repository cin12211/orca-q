import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  AGENT_CHART_KINDS,
  AgentChatToolName,
  type AgentExportFileResult,
  type AgentExportFormat,
} from '~/components/modules/agent/types';
import type { TableDetails } from '~/core/types';
import { MAX_EXPORT_LIMIT } from '~/server/infrastructure/agent/core/sql';
import {
  CALCULATE_FUNCTIONS,
  calculateAll,
} from '~/server/infrastructure/agent/renderers/calculate';
import { buildChartResult } from '~/server/infrastructure/agent/renderers/chart';
import { buildErdResult } from '~/server/infrastructure/agent/renderers/erd';
import { buildExportFileResult } from '~/server/infrastructure/agent/renderers/export';
import {
  getTimeInfo,
  TIME_RANGE_NAMES,
} from '~/server/infrastructure/agent/renderers/time';
import { jsonResult, withToolErrors } from './mcp-tool-result';
import type { McpQueryResult, ReadQueryOptions } from './query-executor';
import type { McpQueryFileBridge } from './query-file-tools';

/** Rows a chart query may return before it is cut. */
const CHART_ROW_LIMIT = 1_000;

const EXPORT_FORMATS = [
  'csv',
  'tsv',
  'json',
  'sql',
  'markdown',
  'html',
  'xml',
  'yaml',
  'txt',
] as const satisfies readonly AgentExportFormat[];

/** What an OrcaQ chat adds to its MCP session. */
export interface McpChatContext {
  /** The user's IANA zone, the default for `get_time`. */
  timeZone?: string;
  /** Keeps an exported file on disk and returns where to download it. */
  saveExport?: (file: AgentExportFileResult) => Promise<AgentExportFileResult>;
  /** The workspace's query files, reached through the chat that sent the turn. */
  queryFiles?: McpQueryFileBridge;
}

export interface ChatToolDeps {
  readRows(
    connectionId: string,
    sql: string,
    limit: number,
    options?: ReadQueryOptions
  ): Promise<McpQueryResult>;
  loadSchemas(
    connectionId: string,
    schemaNames: string[]
  ): Promise<Map<string, TableDetails>>;
}

const connectionIdSchema = z
  .string()
  .describe('Connection id from list_connections.');

/**
 * Tools only an OrcaQ chat gets: they draw blocks in the chat (chart, ERD,
 * file) or help the agent reason (time, arithmetic). Every query they run is
 * read-only.
 */
export function registerChatTools(
  server: McpServer,
  chat: McpChatContext,
  deps: ChatToolDeps
) {
  const save = (file: AgentExportFileResult) =>
    chat.saveExport ? chat.saveExport(file) : Promise.resolve(file);

  server.registerTool(
    AgentChatToolName.AskClarification,
    {
      title: 'Ask clarifying questions',
      description:
        'Ask the person a few questions when the request is genuinely ambiguous and a wrong guess would waste their time ' +
        '(which table, which time range, which metric). OrcaQ shows them as a card with choices. ' +
        'Call it at most once per user message, never again after a "[Quiz answers]" message, and prefer a sensible default when one exists. ' +
        'After calling it, end the turn with no further text or tool calls: the answers arrive as the next user message.',
      inputSchema: {
        context: z
          .string()
          .describe('One short sentence on why the answers are needed.'),
        questions: z
          .array(
            z.object({
              id: z.string().describe('Short camelCase id, e.g. "range".'),
              question: z.string(),
              type: z
                .enum(['single', 'multiple', 'open'])
                .describe(
                  'single: one choice; multiple: several; open: free text.'
                ),
              suggestions: z
                .array(z.string())
                .max(5)
                .default([])
                .describe('Up to 5 choices shown to the person.'),
              required: z.boolean().default(false),
            })
          )
          .min(1)
          .max(5),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ questions }) =>
      jsonResult({
        status: 'waiting_for_answers',
        questions: questions.length,
        note: 'The person answers in the card. End this turn now.',
      })
  );

  server.registerTool(
    AgentChatToolName.RenderChart,
    {
      title: 'Render chart',
      description:
        'Run a read-only query and draw its result as a chart in the chat. Use it whenever an answer is a trend, a comparison, a share or a distribution; do not ask which chart first. ' +
        'Shape the SQL so each row is one point: GROUP BY and ORDER BY the category, alias columns readably. ' +
        'Wide format: x plus one or more numeric y columns (one series each). Long format: x, a series column and one numeric column. ' +
        'Chart types: bar, horizontal_bar (long labels or many categories), stacked_bar, line and area (over time), stacked_area, pie and donut (a few parts of a whole), scatter (two numeric columns), funnel (ordered steps), heatmap (x, series and a value). Leave chartType empty to let OrcaQ pick.',
      inputSchema: {
        connectionId: connectionIdSchema,
        sql: z.string().describe('A single SELECT/WITH statement.'),
        chartType: z.enum(AGENT_CHART_KINDS).optional(),
        title: z.string().optional().describe('Short chart title.'),
        x: z.string().optional().describe('Category or x-axis column.'),
        y: z
          .array(z.string())
          .optional()
          .describe('Numeric value columns; one series each.'),
        series: z
          .string()
          .optional()
          .describe('Long-format column whose values become series.'),
      },
      annotations: { readOnlyHint: true },
    },
    ({ connectionId, sql, ...input }) =>
      withToolErrors(async () => {
        const result = await deps.readRows(connectionId, sql, CHART_ROW_LIMIT);
        return jsonResult(buildChartResult({ sql, ...input }, result));
      })
  );

  server.registerTool(
    AgentChatToolName.RenderErd,
    {
      title: 'Render ERD',
      description:
        'Draw an entity relationship diagram of real tables in the chat, with columns, keys and foreign key links. Leave tables empty for the whole schema (up to 40 tables); tables their foreign keys point to are added.',
      inputSchema: {
        connectionId: connectionIdSchema,
        schema: z.string().describe('Schema name from list_schemas.'),
        tables: z.array(z.string()).optional().describe('Table names.'),
      },
      annotations: { readOnlyHint: true },
    },
    ({ connectionId, schema, tables }) =>
      withToolErrors(async () => {
        const schemas = await deps.loadSchemas(connectionId, [schema]);
        // Foreign keys may point into other schemas: load those too.
        const referenced = new Set<string>();
        for (const detail of Object.values(schemas.get(schema) ?? {})) {
          for (const key of detail.foreign_keys ?? []) {
            const target = key.referenced_table_schema;
            if (target && !schemas.has(target)) referenced.add(target);
          }
        }
        if (referenced.size) {
          const extra = await deps.loadSchemas(connectionId, [...referenced]);
          for (const [name, details] of extra) schemas.set(name, details);
        }
        return jsonResult(buildErdResult(schemas, schema, tables));
      })
  );

  server.registerTool(
    AgentChatToolName.GetTime,
    {
      title: 'Get time',
      description:
        "The current date and time in the user's time zone (or a given one), the weekday, quarter, unix time, and date ranges such as last_month or last_7_days with exclusive ends. Use it before writing SQL with relative dates. " +
        'Pass reference to work from another date and shift to move it (e.g. { "months": -3 }).',
      inputSchema: {
        timeZone: z
          .string()
          .optional()
          .describe(
            "IANA zone, e.g. Asia/Ho_Chi_Minh; defaults to the user's."
          ),
        reference: z
          .string()
          .optional()
          .describe('ISO date or date-time to use instead of now.'),
        ranges: z.array(z.enum(TIME_RANGE_NAMES)).optional(),
        shift: z
          .object({
            years: z.number().int().optional(),
            months: z.number().int().optional(),
            weeks: z.number().int().optional(),
            days: z.number().int().optional(),
            hours: z.number().int().optional(),
            minutes: z.number().int().optional(),
          })
          .optional(),
      },
      annotations: { readOnlyHint: true },
    },
    input =>
      withToolErrors(async () =>
        jsonResult(
          getTimeInfo({ ...input, timeZone: input.timeZone ?? chat.timeZone })
        )
      )
  );

  server.registerTool(
    AgentChatToolName.Calculate,
    {
      title: 'Calculate',
      description:
        'Evaluate arithmetic exactly instead of doing it in your head: + - * / % ^, brackets, pi, e and ' +
        `${CALCULATE_FUNCTIONS.join(', ')}. ` +
        'pct_change(from, to) is the percent change, percent(part, total) the share. Pass several expressions at once.',
      inputSchema: {
        expressions: z
          .array(z.string())
          .min(1)
          .max(30)
          .describe('e.g. ["pct_change(1975.25, 3120)", "round(3120 / 4, 2)"]'),
      },
      annotations: { readOnlyHint: true },
    },
    ({ expressions }) =>
      withToolErrors(async () => jsonResult(calculateAll(expressions)))
  );

  server.registerTool(
    AgentChatToolName.ExportQueryResult,
    {
      title: 'Export query result',
      description:
        'Run a read-only query again on the server and save every row as a file the user can download from the chat; rows never pass through you. ' +
        'Formats: csv and tsv (spreadsheets), json, sql (INSERT statements), markdown, html (a styled table), xml, yaml. Pick the one the user asked for, else csv.',
      inputSchema: {
        connectionId: connectionIdSchema,
        sql: z.string().describe('A single SELECT/WITH statement.'),
        format: z.enum(EXPORT_FORMATS),
        filename: z.string().optional().describe('Without extension.'),
        limit: z
          .number()
          .int()
          .positive()
          .max(MAX_EXPORT_LIMIT)
          .optional()
          .describe(`Max rows (default and max ${MAX_EXPORT_LIMIT}).`),
      },
      annotations: { readOnlyHint: true },
    },
    ({ connectionId, sql, format, filename, limit }) =>
      withToolErrors(async () => {
        const result = await deps.readRows(
          connectionId,
          sql,
          limit ?? MAX_EXPORT_LIMIT,
          { fullCells: true }
        );
        const file = await save(
          buildExportFileResult({ data: result.rows, filename, format })
        );
        return jsonResult({
          ...file,
          rowCount: result.rows.length,
          truncated: result.truncated,
        });
      })
  );

  server.registerTool(
    AgentChatToolName.ExportContent,
    {
      title: 'Export content',
      description:
        'Save text you wrote (a report, notes, a SQL script, an HTML page, a config) as a file the user can download from the chat. The content is written as is.',
      inputSchema: {
        content: z.string().min(1),
        format: z.enum(EXPORT_FORMATS),
        filename: z.string().optional().describe('Without extension.'),
      },
      annotations: { readOnlyHint: true },
    },
    ({ content, format, filename }) =>
      withToolErrors(async () =>
        jsonResult(
          await save(buildExportFileResult({ content, filename, format }))
        )
      )
  );
}
