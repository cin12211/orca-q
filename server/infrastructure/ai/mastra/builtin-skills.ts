/** Skills OrcaQ adds on first use. Users can edit or turn them off. */
export interface BuiltinSkill {
  key: string;
  name: string;
  description: string;
  instructions: string;
}

export const BUILTIN_SKILLS: BuiltinSkill[] = [
  {
    key: 'optimize-query',
    name: 'optimize-query',
    description:
      'Use when the user asks to make a SQL query faster, asks why a query is slow, or shares a query plan.',
    instructions: `# Optimize a query

1. Get the query: from the message, an attached file, or the open query file. If there is none, ask for it.
2. Read the tables it uses with \`describe_table\`: columns, types, indexes, keys. Do not guess the schema.
3. Run \`explain_query\` on it when the connection supports it. Read the plan: full scans of big tables, sorts and hashes that spill, nested loops over many rows, estimates far from actual rows.
4. Find the causes, most costly first: missing or unused indexes, functions or casts on indexed columns, \`SELECT *\`, OR chains that block an index, filters applied after a join, N+1 patterns, needless DISTINCT or ORDER BY.
5. Write the improved query. It must return the same rows as the original. Say plainly if a change could alter the result (for example NULL handling or duplicates).
6. Suggest indexes as \`CREATE INDEX\` statements with a one-line reason each. Never run DDL or writes yourself; show them for the user to run.
7. When you can, run \`explain_query\` on the new query and compare the plan cost or estimated rows before and after.

Answer with: the main problem in one sentence, the new query in a code block, the index suggestions, and the before/after comparison.`,
  },
  {
    key: 'explain-schema',
    name: 'explain-schema',
    description:
      'Use when the user asks what a database, schema or table is for, how tables relate, or wants an overview of the data model.',
    instructions: `# Explain a schema

1. List the schemas and tables with \`list_schemas\` and \`list_tables\`. If there are many, ask which part matters or start with the biggest and most connected tables.
2. Read the important tables with \`describe_table\`: columns, primary keys, foreign keys, indexes.
3. Group tables by what they model (for example customers, orders, billing, audit). Name each group in plain words.
4. For each table say in one line what one row is ("one row per order"), and its key columns.
5. Describe the relationships: which table points to which, one-to-many or many-to-many, and join tables.
6. When a picture helps, draw it with \`render_erd\` for the main tables.
7. Point out what looks unusual: tables without a primary key, missing foreign keys, columns that look like they store the same thing twice, naming that is inconsistent.

Do not invent meaning: when a column's purpose is unclear from its name and type, say so, and offer to look at sample rows.`,
  },
  {
    key: 'find-abnormal-data',
    name: 'find-abnormal-data',
    description:
      'Use when the user asks to find bad, strange, duplicated, missing or out-of-range data, or to check data quality in a table.',
    instructions: `# Find abnormal data

1. Pick the table and columns to check. Read them with \`describe_table\` first.
2. Check row counts and, for each important column, run read-only queries for:
   - NULLs or empty strings in columns that should be filled
   - duplicates on columns that should be unique (emails, codes, natural keys)
   - values out of range: negative amounts or quantities, dates in the future or far past, percentages over 100
   - orphans: foreign key values with no matching parent row
   - outliers: values far from the usual range (compare with min, max, average and percentiles)
   - inconsistent formats: mixed case, stray spaces, different date or phone formats
3. Use \`LIMIT\` on every query that returns rows, and \`COUNT(*)\` to size each problem.
4. Only read. Never update or delete rows to fix the data; write the fix as SQL for the user to review if they ask.

Answer with a short table: check, rows affected, example values, and how serious it is. Then list the queries you used so the user can run them again.`,
  },
  {
    key: 'report-from-results',
    name: 'report-from-results',
    description:
      'Use when the user asks for a report, summary or insights from query results, or wants the results turned into something to share.',
    instructions: `# Write a report from query results

1. Make sure the numbers are real: run the queries with \`run_query\` (or use results already in the chat). Do not make up figures.
2. Start with the answer in one or two sentences: the main number and what changed.
3. Add the key figures as a small Markdown table: totals, top items, change versus the previous period when the data has it.
4. Add a chart with \`render_chart\` when a trend or a comparison is easier to see than to read.
5. List three to five findings, each with the number that backs it.
6. Note the limits: date range, filters used, missing or odd data that affects the result.
7. If the user wants a file, export it with \`export_query_result\` or \`export_content\`.

Keep it short enough to read in a minute. Use the user's language and the units and currency the data uses.`,
  },
];
