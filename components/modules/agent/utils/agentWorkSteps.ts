import { AGENT_TOOL_TITLES } from '../constants/tool-titles';
import type { AgentWorkRow, AgentWorkStep } from '../types';
import { agentToolNameOf, parseToolOutput } from './toolBlocks';

/** Turns the tool calls of an answer into short lines for "Worked for …". */

type Part = Record<string, unknown>;

interface StepLabel {
  icon: string;
  done: string;
  running: string;
  /** Title when the call fails; defaults to `<running> failed`. */
  failed?: string;
  /** Title for several runs in a row, e.g. `Ran 3 queries`. */
  many?: (count: number) => string;
}

const QUERY: StepLabel = {
  icon: 'hugeicons:source-code',
  done: 'Ran query',
  running: 'Running query',
  failed: 'Query failed',
  many: count => `Ran ${count} queries`,
};

const READ_TABLE: StepLabel = {
  icon: 'hugeicons:table-02',
  done: 'Read table',
  running: 'Reading table',
  failed: 'Could not read table',
  many: count => `Read ${count} tables`,
};

const STEP_LABELS: Record<string, StepLabel> = {
  list_connections: {
    icon: 'hugeicons:plug-socket',
    done: 'Listed connections',
    running: 'Listing connections',
  },
  list_schemas: {
    icon: 'hugeicons:database-01',
    done: 'Listed schemas',
    running: 'Listing schemas',
  },
  list_tables: {
    icon: 'hugeicons:table',
    done: 'Listed tables',
    running: 'Listing tables',
    many: count => `Listed tables ${count} times`,
  },
  get_table_schema: READ_TABLE,
  describe_table: READ_TABLE,
  run_query: QUERY,
  render_table: QUERY,
  generate_query: {
    icon: 'hugeicons:code',
    done: 'Wrote query',
    running: 'Writing query',
    many: count => `Wrote ${count} queries`,
  },
  explain_query: {
    icon: 'hugeicons:flow-connection',
    done: 'Explained query',
    running: 'Explaining query',
  },
  visualize_table: {
    icon: 'hugeicons:chart-bar-line',
    done: 'Built chart',
    running: 'Building chart',
  },
  detect_anomaly: {
    icon: 'hugeicons:search-01',
    done: 'Scanned for anomalies',
    running: 'Scanning for anomalies',
  },
  export_query_result: {
    icon: 'hugeicons:file-export',
    done: 'Exported result',
    running: 'Exporting result',
  },
  export_content: {
    icon: 'hugeicons:file-export',
    done: 'Exported file',
    running: 'Exporting file',
  },
  render_erd: {
    icon: 'hugeicons:hierarchy-square-02',
    done: 'Drew ERD',
    running: 'Drawing ERD',
  },
  render_chart: {
    icon: 'hugeicons:chart-bar-line',
    done: 'Built chart',
    running: 'Building chart',
    many: count => `Built ${count} charts`,
  },
  get_time: {
    icon: 'hugeicons:clock-01',
    done: 'Checked the date',
    running: 'Checking the date',
  },
  calculate: {
    icon: 'hugeicons:calculator',
    done: 'Calculated',
    running: 'Calculating',
    many: count => `Calculated ${count} times`,
  },
  list_query_files: {
    icon: 'hugeicons:folder-open',
    done: 'Listed query files',
    running: 'Listing query files',
  },
  read_query_file: {
    icon: 'hugeicons:file-search',
    done: 'Read query file',
    running: 'Reading query file',
    many: count => `Read ${count} query files`,
  },
  update_query_file: {
    icon: 'hugeicons:file-edit',
    done: 'Edited query file',
    running: 'Editing query file',
    many: count => `Edited query files ${count} times`,
  },
  run_query_in_file: {
    icon: 'hugeicons:play',
    done: 'Ran query in file',
    running: 'Running query in file',
    failed: 'Query in file failed',
    many: count => `Ran ${count} queries in files`,
  },
  create_query_file: {
    icon: 'hugeicons:file-add',
    done: 'Created query file',
    running: 'Creating query file',
    many: count => `Created ${count} query files`,
  },
  create_query_folder: {
    icon: 'hugeicons:folder-add',
    done: 'Created folder',
    running: 'Creating folder',
    many: count => `Created ${count} folders`,
  },
  rename_query_item: {
    icon: 'hugeicons:pencil-edit-02',
    done: 'Renamed',
    running: 'Renaming',
    many: count => `Renamed ${count} items`,
  },
  delete_query_item: {
    icon: 'hugeicons:delete-02',
    done: 'Deleted',
    running: 'Deleting',
    many: count => `Deleted ${count} items`,
  },
  skill: {
    icon: 'hugeicons:magic-wand-01',
    done: 'Used skill',
    running: 'Loading skill',
    many: count => `Used ${count} skills`,
  },
  skill_search: {
    icon: 'hugeicons:search-01',
    done: 'Searched skills',
    running: 'Searching skills',
  },
  skill_read: {
    icon: 'hugeicons:file-search',
    done: 'Read skill file',
    running: 'Reading skill file',
  },
  create_skill: {
    icon: 'hugeicons:magic-wand-01',
    done: 'Created skill',
    running: 'Creating skill',
    failed: 'Could not create skill',
  },
  update_skill: {
    icon: 'hugeicons:magic-wand-01',
    done: 'Updated skill',
    running: 'Updating skill',
    failed: 'Could not update skill',
  },
  update_memory: {
    icon: 'hugeicons:brain-02',
    done: 'Updated memory',
    running: 'Updating memory',
    failed: 'Could not update memory',
  },
  shell: {
    icon: 'hugeicons:command-line',
    done: 'Ran command',
    running: 'Running command',
    many: count => `Ran ${count} commands`,
  },
};

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count.toLocaleString()} ${count === 1 ? one : many}`;

const parseOutput = parseToolOutput;

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const lengthOf = (value: unknown) =>
  Array.isArray(value) ? value.length : undefined;

const firstLine = (sql: string) => {
  const line = sql.trim().split('\n')[0] ?? '';
  return line.length > 80 ? `${line.slice(0, 80)}…` : line;
};

const toolNameOf = (part: Part) => agentToolNameOf(part) || 'tool';

/** What a tool acted on: the schema, the table, or the SQL. */
function argOf(name: string, input: Record<string, unknown>) {
  if (typeof input.sql === 'string') return firstLine(input.sql);
  if (name === 'generate_query' && typeof input.prompt === 'string') {
    return firstLine(input.prompt);
  }
  if (typeof input.command === 'string') return firstLine(input.command);
  if (name === 'calculate' && Array.isArray(input.expressions)) {
    return firstLine(input.expressions.map(String).join(', '));
  }
  if (
    (name === 'skill' || name === 'create_skill' || name === 'update_skill') &&
    typeof input.name === 'string'
  ) {
    return `/${input.name}`;
  }
  if (name === 'skill_search' && typeof input.query === 'string') {
    return input.query;
  }
  if (name === 'get_time') {
    return (
      [input.reference, input.timeZone].filter(Boolean).join(' · ') || undefined
    );
  }
  const table = input.table ?? input.tableName ?? input.name;
  if (typeof table === 'string') {
    return typeof input.schema === 'string'
      ? `${input.schema}.${table}`
      : table;
  }
  if (typeof input.schema === 'string') return input.schema;
  if (name === 'detect_anomaly' && typeof input.target === 'string') {
    return input.target;
  }
  return undefined;
}

/** What a tool found, in a few words. */
function resultOf(name: string, output: unknown) {
  if (name === 'calculate' && Array.isArray(output)) {
    return output
      .map(item => {
        const record = asRecord(item);
        return typeof record.result === 'number'
          ? record.result.toLocaleString()
          : 'error';
      })
      .join(', ');
  }
  if (name === 'get_time') {
    const record = asRecord(output);
    return typeof record.date === 'string'
      ? `${record.dayOfWeek ?? ''} ${record.date}`.trim()
      : undefined;
  }
  // The name is already shown as the step's argument.
  if (name === 'create_skill' || name === 'update_skill') return undefined;
  if (name === 'update_memory') {
    const record = asRecord(output);
    return record.scope === 'project' ? 'project memory' : 'workspace memory';
  }
  if (name.endsWith('_query_file') || name.endsWith('_query_item')) {
    const record = asRecord(output);
    if (typeof record.to === 'string') return record.to;
    if (typeof record.name === 'string') return record.name;
  }
  if (Array.isArray(output)) {
    return name === 'list_schemas'
      ? plural(output.length, 'schema')
      : plural(output.length, 'item');
  }
  const record = asRecord(output);
  const rows = lengthOf(record.rows);
  if (typeof record.rowCount === 'number') {
    return plural(record.rowCount, 'row');
  }
  if (rows !== undefined) return plural(rows, 'row');
  const tables = lengthOf(record.tables);
  if (tables !== undefined) return plural(tables, 'table');
  const schemas = lengthOf(record.schemas);
  if (schemas !== undefined) return plural(schemas, 'schema');
  const columns = lengthOf(record.columns);
  if (columns !== undefined) return plural(columns, 'column');
  const connections = lengthOf(record.connections);
  if (connections !== undefined) return plural(connections, 'connection');
  return undefined;
}

const stringify = (value: unknown) => {
  if (value === undefined) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};

function toolStep(part: Part, key: string): AgentWorkStep {
  const name = toolNameOf(part);
  const label = STEP_LABELS[name];
  const state = String(part.state ?? '');
  const errorText = String(part.errorText ?? '');
  // The user said no on the approval card: not a failure.
  const declined =
    state === 'output-denied' ||
    (state === 'output-error' && /declin|denied|rejected/i.test(errorText));
  if (declined) {
    const input = asRecord(part.input);
    return {
      key,
      kind: 'tool',
      icon: 'hugeicons:cancel-circle',
      title: 'Declined',
      arg: argOf(name, input),
      result: 'not run',
      status: 'done',
      sql: typeof input.sql === 'string' ? input.sql : undefined,
    };
  }
  const status: AgentWorkStep['status'] =
    state === 'output-error' || state === 'output-denied'
      ? 'error'
      : state === 'output-available'
        ? 'done'
        : 'running';
  const fallback =
    AGENT_TOOL_TITLES[name] ?? name.replace(/[_-]+/g, ' ').trim();
  const input = asRecord(part.input);
  const output = parseOutput(part.output);
  const { connectionId: _connectionId, sql, ...rest } = input;
  const restText = Object.keys(rest).length ? stringify(rest) : '';
  const outputText = status === 'done' ? stringify(output) : '';

  return {
    key,
    kind: 'tool',
    icon: label?.icon ?? 'hugeicons:wrench-01',
    title:
      state === 'approval-requested' || state === 'approval-responded'
        ? 'Waiting for approval'
        : label
          ? status === 'running'
            ? label.running
            : status === 'error'
              ? (label.failed ?? `${label.running} failed`)
              : label.done
          : fallback.charAt(0).toUpperCase() + fallback.slice(1),
    arg: argOf(name, input),
    result: status === 'done' ? resultOf(name, output) : undefined,
    status,
    sql: typeof sql === 'string' ? sql : undefined,
    detail: [restText, outputText].filter(Boolean).join('\n\n') || undefined,
    error: status === 'error' ? errorText || 'The tool failed.' : undefined,
  };
}

/** Steps for the work parts of an answer: tool calls and thoughts. */
export function buildAgentWorkSteps(
  parts: Part[],
  isStreaming: boolean
): AgentWorkStep[] {
  return parts.flatMap((part, index): AgentWorkStep[] => {
    const key = `step-${index}`;
    const type = String(part.type ?? '');
    if (type === 'reasoning' || type === 'text') {
      const text = String(part.text ?? '').trim();
      if (!text) return [];
      const isLast = index === parts.length - 1;
      return [
        {
          key,
          kind: 'thought',
          icon: 'hugeicons:bulb',
          title: isStreaming && isLast ? 'Thinking' : 'Thought',
          status: isStreaming && isLast ? 'running' : 'done',
          text,
        },
      ];
    }
    // The quiz is shown as itself in the answer, not as a step.
    if (type === 'tool-askClarification') return [];
    if (type === 'dynamic-tool' || type.startsWith('tool-')) {
      return [toolStep(part, key)];
    }
    return [];
  });
}

const groupKeyOf = (step: AgentWorkStep) =>
  step.kind === 'tool' && step.status === 'done'
    ? `${step.icon}|${step.title}`
    : undefined;

/**
 * Lines for "Worked for …": finished runs of the same tool in a row fold
 * into one line, e.g. `Ran 3 queries · 3 steps`.
 */
export function groupAgentWorkSteps(steps: AgentWorkStep[]): AgentWorkRow[] {
  const rows: AgentWorkRow[] = [];
  for (const step of steps) {
    const last = rows.at(-1);
    const key = groupKeyOf(step);
    if (last && key && groupKeyOf(last.steps[0]!) === key) {
      last.steps.push(step);
      continue;
    }
    rows.push({
      // Not the step's own key: a group and its first step open on their own.
      key: `row-${step.key}`,
      icon: step.icon,
      title: step.title,
      arg: step.arg,
      meta: step.result,
      status: step.status,
      steps: [step],
    });
  }

  return rows.map(row => {
    if (row.steps.length < 2) return row;
    const name = Object.entries(STEP_LABELS).find(
      ([, label]) => label.done === row.title
    )?.[1];
    return {
      ...row,
      title: name?.many?.(row.steps.length) ?? row.title,
      arg: undefined,
      meta: plural(row.steps.length, 'step'),
    };
  });
}
