import { describe, expect, it } from 'vitest';
import {
  buildDialectExplainSql,
  parseDialectExplain,
} from '~/server/infrastructure/agent/renderers/explain-dialects';

describe('buildDialectExplainSql', () => {
  it('plans without running the query', () => {
    expect(buildDialectExplainSql('sqlite', 'SELECT 1')).toBe(
      'EXPLAIN QUERY PLAN SELECT 1'
    );
    expect(buildDialectExplainSql('mysql', 'SELECT 1')).toBe(
      'EXPLAIN SELECT 1'
    );
    expect(buildDialectExplainSql('duckdb', 'SELECT 1')).toBe(
      'EXPLAIN SELECT 1'
    );
  });
});

describe('parseDialectExplain', () => {
  it('reads a MySQL plan and flags the full scan', () => {
    const result = parseDialectExplain('mysql', [
      {
        id: 1,
        select_type: 'SIMPLE',
        table: 'expenses',
        type: 'ALL',
        possible_keys: null,
        key: null,
        rows: 1200,
        Extra: 'Using where; Using filesort',
      },
      {
        id: 1,
        select_type: 'SIMPLE',
        table: 'users',
        type: 'eq_ref',
        possible_keys: 'PRIMARY',
        key: 'PRIMARY',
        rows: 1,
        Extra: null,
      },
    ]);
    expect(result.slowestNode).toBe('Full table scan on expenses');
    expect(result.estimatedRows).toBe(1201);
    expect(result.estimatedCost).toBeUndefined();
    expect(result.suggestions).toEqual([
      'Consider an index on expenses for the columns in WHERE and JOIN.',
      'An index matching the ORDER BY would avoid the filesort.',
    ]);
    expect(result.rawPlan).toContain('type=ALL');
  });

  it('reads a SQLite plan as a tree', () => {
    const result = parseDialectExplain('sqlite', [
      { id: 2, parent: 0, notused: 0, detail: 'SCAN expenses' },
      { id: 5, parent: 0, notused: 0, detail: 'USE TEMP B-TREE FOR ORDER BY' },
    ]);
    expect(result.slowestNode).toBe('SCAN expenses');
    expect(result.summary).toBe('SQLite reads every row of expenses.');
    expect(result.suggestions[0]).toContain('index on expenses');
    expect(result.suggestions[1]).toContain('ORDER BY');
  });

  it('does not flag an index scan in SQLite', () => {
    const result = parseDialectExplain('sqlite', [
      {
        id: 2,
        parent: 0,
        notused: 0,
        detail: 'SEARCH users USING INDEX ix (id=?)',
      },
    ]);
    expect(result.summary).toContain('no full table scan');
  });

  it('keeps the DuckDB physical plan as text', () => {
    const plan = '┌─────────┐\n│ SEQ_SCAN │\n│ Table: expenses │\n└─────────┘';
    const result = parseDialectExplain('duckdb', [
      { explain_key: 'physical_plan', explain_value: plan },
    ]);
    expect(result.rawPlan).toBe(plan);
    expect(result.slowestNode).toBe('Table scan on expenses');
  });

  it('rejects an empty plan', () => {
    expect(() => parseDialectExplain('mysql', [])).toThrow('no plan');
  });
});
