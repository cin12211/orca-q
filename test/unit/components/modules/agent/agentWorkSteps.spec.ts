import { describe, expect, it } from 'vitest';
import {
  buildAgentWorkSteps,
  groupAgentWorkSteps,
} from '~/components/modules/agent/utils/agentWorkSteps';

const query = (sql: string, rows: number) => ({
  type: 'dynamic-tool',
  toolName: 'run_query',
  state: 'output-available',
  input: { connectionId: 'c1', sql },
  output: JSON.stringify({ rows: Array.from({ length: rows }, () => ({})) }),
});

describe('buildAgentWorkSteps', () => {
  it('describes MCP tools with their argument and result', () => {
    const [tables, run] = buildAgentWorkSteps(
      [
        {
          type: 'tool-list_tables',
          state: 'output-available',
          input: { schema: 'public' },
          output: '{"schema":"public","tables":["a","b","c"],"views":[]}',
        },
        query('SELECT count(*)\nFROM expenses', 13),
      ],
      false
    );

    expect(tables).toMatchObject({
      title: 'Listed tables',
      arg: 'public',
      result: '3 tables',
      status: 'done',
    });
    expect(run).toMatchObject({
      title: 'Ran query',
      arg: 'SELECT count(*)',
      result: '13 rows',
      sql: 'SELECT count(*)\nFROM expenses',
    });
  });

  it('marks running and failed steps', () => {
    const [running, failed] = buildAgentWorkSteps(
      [
        { type: 'tool-run_query', state: 'input-available', input: {} },
        {
          type: 'tool-get_table_schema',
          state: 'output-error',
          input: { table: 'users' },
          errorText: 'no such table',
        },
      ],
      true
    );

    expect(running).toMatchObject({
      title: 'Running query',
      status: 'running',
    });
    expect(failed).toMatchObject({
      title: 'Could not read table',
      arg: 'users',
      status: 'error',
      error: 'no such table',
    });
  });

  it('shows a declined statement as declined, not failed', () => {
    const [step] = buildAgentWorkSteps(
      [
        {
          type: 'dynamic-tool',
          toolName: 'run_query',
          state: 'output-error',
          input: { sql: 'UPDATE t SET a = 1' },
          errorText: 'The user declined this statement.',
        },
      ],
      false
    );
    expect(step).toMatchObject({
      title: 'Declined',
      result: 'not run',
      status: 'done',
    });
  });

  it('turns text into thoughts and skips empty ones', () => {
    const steps = buildAgentWorkSteps(
      [
        { type: 'reasoning', text: '  ' },
        { type: 'reasoning', text: 'Check the schema first.' },
      ],
      true
    );

    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({
      kind: 'thought',
      title: 'Thinking',
      status: 'running',
    });
  });

  it('names unknown tools from their id', () => {
    const [step] = buildAgentWorkSteps(
      [
        {
          type: 'dynamic-tool',
          toolName: 'read_file',
          state: 'output-available',
        },
      ],
      false
    );
    expect(step?.title).toBe('Read file');
  });
});

describe('groupAgentWorkSteps', () => {
  it('folds finished runs of one tool in a row', () => {
    const rows = groupAgentWorkSteps(
      buildAgentWorkSteps(
        [
          { type: 'tool-list_schemas', state: 'output-available', output: [] },
          query('SELECT 1', 1),
          query('SELECT 2', 1),
          query('SELECT 3', 1),
        ],
        false
      )
    );

    expect(rows.map(row => [row.title, row.meta])).toEqual([
      ['Listed schemas', '0 schemas'],
      ['Ran 3 queries', '3 steps'],
    ]);
    expect(rows[1]?.steps).toHaveLength(3);
  });

  it('keeps a running step on its own line', () => {
    const rows = groupAgentWorkSteps(
      buildAgentWorkSteps(
        [
          query('SELECT 1', 1),
          { type: 'tool-run_query', state: 'input-available', input: {} },
        ],
        true
      )
    );
    expect(rows.map(row => row.title)).toEqual(['Ran query', 'Running query']);
  });
});
