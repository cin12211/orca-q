import { describe, expect, it } from 'vitest';
import type { DbAgentMessage } from '~/components/modules/agent/types';
import {
  collectAgentAttachments,
  countAgentAttachments,
} from '~/components/modules/agent/utils/agentAttachments';

const message = (id: string, parts: unknown[], role = 'assistant') =>
  ({ id, role, parts }) as unknown as DbAgentMessage;

describe('collectAgentAttachments', () => {
  it('lists files, SQL, results and links, newest first', () => {
    const items = collectAgentAttachments([
      message('u1', [{ type: 'text', text: 'see https://x.dev/a' }], 'user'),
      message('a1', [
        {
          type: 'tool-render_table',
          state: 'output-available',
          input: { sql: 'SELECT * FROM users' },
          output: { rows: [{ id: 1 }, { id: 2 }] },
        },
      ]),
      message('a2', [
        {
          type: 'tool-export_query_result',
          state: 'output-available',
          input: { sql: 'SELECT 1' },
          output: { filename: 'out.csv', format: 'csv', fileSize: 96 },
        },
        {
          type: 'text',
          text: 'Docs: [Postgres](https://www.postgresql.org/docs/) and https://example.com/x.\n```sql\nSELECT 2;\n```',
        },
      ]),
    ]);

    expect(items.map(item => [item.kind, item.title])).toEqual([
      ['link', 'example.com'],
      ['link', 'Postgres'],
      ['code', 'SELECT 2;'],
      ['file', 'out.csv'],
      ['code', 'SELECT 1'],
      ['data', 'SELECT * FROM users'],
      ['code', 'SELECT * FROM users'],
    ]);
    expect(items.find(item => item.kind === 'file')?.meta).toBe(
      'CSV · 96 bytes'
    );
    expect(items.find(item => item.kind === 'data')?.meta).toBe('2 rows');
    expect(items.every(item => item.messageId !== 'u1')).toBe(true);
  });

  it('keeps one entry per SQL statement, at its latest use', () => {
    const run = (id: string) =>
      message(id, [
        {
          type: 'tool-run_query',
          state: 'output-available',
          input: { sql: 'select  count(*) from t' },
          output: '{}',
        },
      ]);
    const items = collectAgentAttachments([run('a1'), run('a2')]);
    expect(items).toHaveLength(1);
    expect(items[0]?.messageId).toBe('a2');
  });

  it('skips running tools and failed exports', () => {
    const items = collectAgentAttachments([
      message('a1', [
        { type: 'tool-render_erd', state: 'input-available', input: {} },
        {
          type: 'tool-export_query_result',
          state: 'output-available',
          input: {},
          output: { filename: 'x.csv', error: 'boom' },
        },
      ]),
    ]);
    expect(items).toEqual([]);
  });

  it('counts each kind', () => {
    const counts = countAgentAttachments(
      collectAgentAttachments([
        message('a1', [{ type: 'text', text: '```sql\nSELECT 1\n```' }]),
      ])
    );
    expect(counts).toEqual({ all: 1, file: 0, code: 1, data: 0, link: 0 });
  });
});
