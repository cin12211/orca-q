import type {
  AgentExplainQueryResult,
  DbAgentDialect,
} from '~/components/modules/agent/types';

/**
 * EXPLAIN for the SQL dialects whose plan is not PostgreSQL JSON. None of
 * these statements run the query: MySQL/MariaDB `EXPLAIN`, SQLite
 * `EXPLAIN QUERY PLAN` and DuckDB `EXPLAIN` only plan it.
 */

type PlanRow = Record<string, unknown>;

/** Dialects explained here; PostgreSQL has its own JSON path. */
export const TEXT_EXPLAIN_DIALECTS = ['mysql', 'sqlite', 'duckdb'] as const;

export type TextExplainDialect = (typeof TEXT_EXPLAIN_DIALECTS)[number];

export function isTextExplainDialect(
  dialect: DbAgentDialect | undefined
): dialect is TextExplainDialect {
  return (TEXT_EXPLAIN_DIALECTS as readonly string[]).includes(dialect ?? '');
}

export function buildDialectExplainSql(
  dialect: TextExplainDialect,
  sql: string
): string {
  return dialect === 'sqlite' ? `EXPLAIN QUERY PLAN ${sql}` : `EXPLAIN ${sql}`;
}

const text = (value: unknown) =>
  value === null || value === undefined ? '' : String(value).trim();

const num = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

// ─── MySQL / MariaDB ─────────────────────────────────────────────────────────

const MYSQL_ACCESS: Record<string, string> = {
  ALL: 'Full table scan',
  index: 'Full index scan',
  range: 'Index range scan',
  ref: 'Index lookup',
  eq_ref: 'Unique index lookup',
  const: 'Constant lookup',
  system: 'Single row',
};

function explainMysql(rows: PlanRow[]): AgentExplainQueryResult {
  const steps = rows.filter(row => text(row.table));
  const slowest = steps.reduce<PlanRow | undefined>(
    (worst, row) => (!worst || num(row.rows) > num(worst.rows) ? row : worst),
    undefined
  );
  const table = text(slowest?.table);
  const access = text(slowest?.type);
  const accessLabel = MYSQL_ACCESS[access] ?? (access || 'Plan step');
  const estimatedRows = steps.reduce((total, row) => total + num(row.rows), 0);
  const extras = steps.map(row => text(row.Extra ?? row.extra)).join(' ');

  const suggestions: string[] = [];
  if (access === 'ALL' && table) {
    suggestions.push(
      text(slowest?.possible_keys)
        ? `MySQL skipped the possible keys (${text(slowest?.possible_keys)}) on ${table}; check the WHERE columns and their types.`
        : `Consider an index on ${table} for the columns in WHERE and JOIN.`
    );
  }
  if (/filesort/i.test(extras)) {
    suggestions.push(
      'An index matching the ORDER BY would avoid the filesort.'
    );
  }
  if (/temporary/i.test(extras)) {
    suggestions.push(
      'A temporary table is built; an index on the GROUP BY columns can avoid it.'
    );
  }

  const rawPlan = steps
    .map(row =>
      [
        `${text(row.id) || '·'} ${text(row.select_type)} ${text(row.table)}`,
        `type=${text(row.type) || '-'}`,
        `key=${text(row.key) || '-'}`,
        `rows≈${num(row.rows)}`,
        text(row.Extra ?? row.extra),
      ]
        .filter(Boolean)
        .join('  ')
    )
    .join('\n');

  return {
    rawPlan: rawPlan || JSON.stringify(rows, null, 2),
    summary: table
      ? `${accessLabel} on ${table} is the largest step, reading about ${num(slowest?.rows).toLocaleString()} rows.`
      : 'MySQL returned a plan with no table steps.',
    slowestNode: table ? `${accessLabel} on ${table}` : accessLabel,
    estimatedRows,
    suggestions: withFallback(suggestions),
  };
}

// ─── SQLite ──────────────────────────────────────────────────────────────────

function explainSqlite(rows: PlanRow[]): AgentExplainQueryResult {
  const byParent = new Map<number, PlanRow[]>();
  for (const row of rows) {
    const parent = num(row.parent);
    byParent.set(parent, [...(byParent.get(parent) ?? []), row]);
  }
  const lines: string[] = [];
  const walk = (parent: number, depth: number) => {
    for (const row of byParent.get(parent) ?? []) {
      lines.push(`${'  '.repeat(depth)}${text(row.detail)}`);
      const id = num(row.id);
      if (id !== parent) walk(id, depth + 1);
    }
  };
  walk(0, 0);

  const details = rows.map(row => text(row.detail));
  const fullScan = details.find(
    detail =>
      /^SCAN\b/i.test(detail) && !/USING (COVERING )?INDEX/i.test(detail)
  );
  const slowest = fullScan ?? details[0] ?? 'Plan';
  const table = fullScan?.match(/^SCAN\s+(?:TABLE\s+)?(\S+)/i)?.[1];

  const suggestions: string[] = [];
  if (table) {
    suggestions.push(
      `Consider an index on ${table} for the columns in WHERE and JOIN.`
    );
  }
  if (details.some(detail => /TEMP B-TREE FOR ORDER BY/i.test(detail))) {
    suggestions.push('An index matching the ORDER BY would avoid the sort.');
  }
  if (
    details.some(detail => /TEMP B-TREE FOR (GROUP BY|DISTINCT)/i.test(detail))
  ) {
    suggestions.push(
      'An index on the GROUP BY or DISTINCT columns would avoid the temporary tree.'
    );
  }

  return {
    rawPlan: lines.join('\n') || details.join('\n'),
    summary: table
      ? `SQLite reads every row of ${table}.`
      : 'SQLite answers this from indexes, with no full table scan.',
    slowestNode: slowest,
    suggestions: withFallback(suggestions),
  };
}

// ─── DuckDB ──────────────────────────────────────────────────────────────────

function explainDuckdb(rows: PlanRow[]): AgentExplainQueryResult {
  const rawPlan = rows
    .map(row => text(row.explain_value ?? Object.values(row).at(-1)))
    .filter(Boolean)
    .join('\n');
  const table = /\b(SEQ_SCAN|TABLE_SCAN)\b/.test(rawPlan)
    ? rawPlan.match(/Table:\s*([\w.]+)/)?.[1]
    : undefined;
  const joins = (rawPlan.match(/\b\w*JOIN\b/g) ?? []).length;

  return {
    rawPlan,
    summary: [
      table ? `DuckDB scans ${table}` : 'DuckDB plans this query',
      joins ? ` with ${joins} join${joins === 1 ? '' : 's'}.` : '.',
    ].join(''),
    slowestNode: table ? `Table scan on ${table}` : 'Physical plan',
    suggestions: [
      'DuckDB scans columns in parallel; select fewer columns and filter early to read less data.',
    ],
  };
}

function withFallback(suggestions: string[]) {
  return suggestions.length
    ? suggestions
    : [
        'The plan already uses indexes; check row estimates if it is still slow.',
      ];
}

export function parseDialectExplain(
  dialect: TextExplainDialect,
  rows: PlanRow[]
): AgentExplainQueryResult {
  if (!rows.length) throw new Error('EXPLAIN returned no plan.');
  if (dialect === 'mysql') return explainMysql(rows);
  if (dialect === 'sqlite') return explainSqlite(rows);
  return explainDuckdb(rows);
}
