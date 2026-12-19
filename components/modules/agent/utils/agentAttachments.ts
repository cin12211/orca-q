import { formatBytes } from '~/core/helpers';
import type {
  AgentAttachment,
  AgentAttachmentKind,
  AgentExportFileResult,
  DbAgentMessage,
} from '../types';
import {
  agentToolNameOf,
  parseToolOutput,
  resolveToolBlock,
} from './toolBlocks';

/** Collects what a chat produced: files, SQL, results and links. */

type Part = Record<string, unknown>;

const SQL_TOOLS = new Set([
  'run_query',
  'render_chart',
  'render_table',
  'visualize_table',
  'explain_query',
  'export_query_result',
]);

const CHART_LABELS: Record<string, string> = {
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

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const firstLine = (text: string, max = 72) => {
  const line = text.trim().split('\n')[0]?.trim() ?? '';
  return line.length > max ? `${line.slice(0, max)}…` : line;
};

const normalizeSql = (sql: string) => sql.trim().replace(/\s+/g, ' ');

const toolNameOf = (part: Part) => agentToolNameOf(part);

const FENCE = /```([\w+-]*)[^\n]*\n([\s\S]*?)```/g;
const MARKDOWN_LINK = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
const BARE_URL = /(?<![(\[])\bhttps?:\/\/[^\s)<>\]]+/g;

/**
 * Attachments of a chat, newest first. Each SQL statement and each URL is
 * listed once, at its latest use.
 */
export function collectAgentAttachments(
  messages: DbAgentMessage[]
): AgentAttachment[] {
  const items: AgentAttachment[] = [];
  /** Code and links repeat across answers; only the latest use is kept. */
  const dedupeKeys = new Map<string, string>();

  const push = (item: AgentAttachment, dedupeKey?: string) => {
    items.push(item);
    if (dedupeKey) dedupeKeys.set(item.id, dedupeKey);
  };

  const pushCode = (
    messageId: string,
    id: string,
    code: string,
    language: string,
    title?: string
  ) => {
    push(
      {
        id,
        kind: 'code',
        messageId,
        icon: 'hugeicons:source-code',
        title: title ?? firstLine(code),
        meta: language || 'code',
        code: code.trim(),
        language: language || undefined,
      },
      `code:${language}:${normalizeSql(code)}`
    );
  };

  const pushLink = (
    messageId: string,
    id: string,
    url: string,
    title?: string
  ) => {
    let host = url;
    try {
      host = new URL(url).host;
    } catch {
      // Keep the raw text.
    }
    push(
      {
        id,
        kind: 'link',
        messageId,
        icon: 'hugeicons:link-01',
        title: title?.trim() || host,
        meta: host,
        url,
      },
      `link:${url}`
    );
  };

  for (const message of messages) {
    if (message.role !== 'assistant') continue;
    const parts = (message.parts ?? []) as Part[];

    parts.forEach((part, index) => {
      const id = `${message.id}:${index}`;
      const type = String(part.type ?? '');

      if (type === 'source-url' && typeof part.url === 'string') {
        pushLink(message.id, id, part.url, String(part.title ?? ''));
        return;
      }

      if (type === 'text' && typeof part.text === 'string') {
        let fence = 0;
        for (const match of part.text.matchAll(FENCE)) {
          const language = (match[1] ?? '').toLowerCase();
          const code = match[2] ?? '';
          if (code.trim())
            pushCode(message.id, `${id}:c${fence++}`, code, language);
        }
        const withoutCode = part.text.replace(FENCE, '');
        let link = 0;
        for (const match of withoutCode.matchAll(MARKDOWN_LINK)) {
          pushLink(message.id, `${id}:l${link++}`, match[2]!, match[1]);
        }
        for (const match of withoutCode
          .replace(MARKDOWN_LINK, '')
          .matchAll(BARE_URL)) {
          pushLink(
            message.id,
            `${id}:l${link++}`,
            match[0].replace(/[.,;:]+$/, '')
          );
        }
        return;
      }

      if (type !== 'dynamic-tool' && !type.startsWith('tool-')) return;
      const name = toolNameOf(part);
      const input = asRecord(part.input);
      const done = part.state === 'output-available';
      const output = asRecord(parseToolOutput(part.output));
      const block = resolveToolBlock(part);

      const sql =
        name === 'generate_query' && typeof output.sql === 'string'
          ? output.sql
          : SQL_TOOLS.has(name) && typeof input.sql === 'string'
            ? input.sql
            : undefined;
      if (sql) pushCode(message.id, `${id}:sql`, sql, 'sql');

      if (!done) return;

      if (
        (name === 'export_query_result' || name === 'export_content') &&
        typeof output.filename === 'string' &&
        !output.error
      ) {
        push({
          id: `${id}:file`,
          kind: 'file',
          messageId: message.id,
          icon: 'hugeicons:file-01',
          title: output.filename,
          meta: [
            String(output.format ?? '').toUpperCase(),
            typeof output.fileSize === 'number'
              ? formatBytes(output.fileSize)
              : '',
          ]
            .filter(Boolean)
            .join(' · '),
          file: output as unknown as AgentExportFileResult,
        });
        return;
      }

      // Only calls that drew a block are results worth listing.
      const data = block ? dataItem(name, input, output) : null;
      if (data) {
        push({
          ...data,
          id: `${id}:data`,
          kind: 'data',
          messageId: message.id,
        });
      }
    });
  }

  const seen = new Set<string>();
  return items.reverse().filter(item => {
    const key = dedupeKeys.get(item.id);
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function dataItem(
  name: string,
  input: Record<string, unknown>,
  output: Record<string, unknown>
): Pick<
  AgentAttachment,
  'icon' | 'title' | 'meta' | 'code' | 'language'
> | null {
  const sql = typeof input.sql === 'string' ? input.sql : undefined;
  if (name === 'render_table' || name === 'run_query') {
    const count =
      typeof output.rowCount === 'number'
        ? output.rowCount
        : Array.isArray(output.rows)
          ? output.rows.length
          : 0;
    return {
      icon: 'hugeicons:table-01',
      title: sql ? firstLine(sql) : 'Query result',
      meta: `${count.toLocaleString()} ${count === 1 ? 'row' : 'rows'}`,
    };
  }
  if (name === 'visualize_table' || name === 'render_chart') {
    return {
      icon: 'hugeicons:chart-bar-line',
      title:
        (typeof output.title === 'string' && output.title) ||
        (CHART_LABELS[String(output.chartType)] ?? 'Chart'),
      meta: sql ? firstLine(sql, 40) : undefined,
    };
  }
  if (name === 'render_erd') {
    const tables = Array.isArray(output.nodes) ? output.nodes.length : 0;
    return {
      icon: 'hugeicons:hierarchy-square-02',
      title: 'Entity relationship diagram',
      meta: `${tables} ${tables === 1 ? 'table' : 'tables'}`,
    };
  }
  if (name === 'describe_table' && typeof output.tableName === 'string') {
    return {
      icon: 'hugeicons:table-02',
      title: output.tableName,
      meta: 'Table description',
    };
  }
  if (name === 'detect_anomaly') {
    const issues = Array.isArray(output.issues) ? output.issues.length : 0;
    return {
      icon: 'hugeicons:search-01',
      title: `Anomalies${typeof input.tableName === 'string' ? ` in ${input.tableName}` : ''}`,
      meta: `${issues} ${issues === 1 ? 'issue' : 'issues'}`,
    };
  }
  if (name === 'explain_query') {
    return {
      icon: 'hugeicons:flow-connection',
      title: 'Query plan',
      meta:
        typeof output.slowestNode === 'string' ? output.slowestNode : undefined,
    };
  }
  return null;
}

/** How many attachments of each kind, for the tab labels. */
export function countAgentAttachments(
  items: AgentAttachment[]
): Record<AgentAttachmentKind | 'all', number> {
  const counts = { all: items.length, file: 0, code: 0, data: 0, link: 0 };
  for (const item of items) counts[item.kind] += 1;
  return counts;
}
