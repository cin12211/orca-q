import { describe, expect, it } from 'vitest';
import {
  agentToolNameOf,
  resolveToolBlock,
} from '~/components/modules/agent/utils/toolBlocks';

const done = (part: Record<string, unknown>) => ({
  state: 'output-available',
  ...part,
});

describe('resolveToolBlock', () => {
  it('strips the MCP prefix of CLI tool calls', () => {
    expect(
      agentToolNameOf({
        type: 'dynamic-tool',
        toolName: 'mcp__orcaq__run_query',
      })
    ).toBe('run_query');
    expect(
      agentToolNameOf({ type: 'dynamic-tool', toolName: 'orcaq.calculate' })
    ).toBe('calculate');
  });

  it('shows run_query rows as a table, from JSON text too', () => {
    const block = resolveToolBlock(
      done({
        type: 'dynamic-tool',
        toolName: 'mcp__orcaq__run_query',
        input: { sql: 'select 1 as n' },
        output: JSON.stringify({
          columns: ['n'],
          rows: [{ n: 1 }],
          rowCount: 1,
        }),
      })
    );
    expect(block?.kind).toBe('table');
    expect(block?.data).toMatchObject({
      sql: 'select 1 as n',
      columns: [{ name: 'n', type: '' }],
      rowCount: 1,
    });
  });

  it('maps the chart, ERD and export tools to their blocks', () => {
    expect(
      resolveToolBlock(
        done({
          type: 'dynamic-tool',
          toolName: 'render_chart',
          output: { kind: 'chart' },
        })
      )?.kind
    ).toBe('chart');
    expect(
      resolveToolBlock(
        done({
          type: 'dynamic-tool',
          toolName: 'render_erd',
          output: { nodes: [] },
        })
      )?.kind
    ).toBe('erd');
    expect(
      resolveToolBlock(
        done({
          type: 'dynamic-tool',
          toolName: 'export_content',
          output: { filename: 'notes.md' },
        })
      )?.kind
    ).toBe('file');
  });

  it('draws old visualize_table results with the new chart block', () => {
    const block = resolveToolBlock(
      done({
        type: 'tool-visualize_table',
        output: {
          chartType: 'bar',
          sql: 'select',
          xField: 'region',
          yField: 'total',
          points: [{ label: 'North', x: 'North', y: 3 }],
          rowCount: 1,
          truncated: false,
        },
      })
    );
    expect(block?.kind).toBe('chart');
    expect(block?.data).toMatchObject({
      categories: ['North'],
      series: [{ name: 'total', values: [3] }],
    });
  });

  it('shows nothing for helpers and unfinished calls', () => {
    expect(
      resolveToolBlock(
        done({ type: 'dynamic-tool', toolName: 'get_time', output: {} })
      )
    ).toBeNull();
    expect(
      resolveToolBlock({ type: 'tool-render_chart', state: 'input-available' })
    ).toBeNull();
  });
});
