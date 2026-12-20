import knex from 'knex';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Connection } from '~/core/types/entities/connection.entity';
import { readAgentExport } from '~/server/infrastructure/ai/exports';
import {
  AI_MEMORY_PATH_ENV,
  createFamilyMcpTools,
} from '~/server/infrastructure/ai/mastra';
import { DESKTOP_RUNTIME_ENV } from '~/server/infrastructure/mcp';

const tempDir = mkdtempSync(path.join(tmpdir(), 'orcaq-chat-tools-'));
const dbPath = path.join(tempDir, 'shop.sqlite');

const connection = {
  id: 'conn-shop',
  workspaceId: 'ws-1',
  name: 'Shop',
  type: 'sqlite3',
  method: 'file',
  filePath: dbPath,
  createdAt: '2026-01-01',
} as unknown as Connection;

let tools: Awaited<ReturnType<typeof createFamilyMcpTools>>;

const call = (name: string, input: Record<string, unknown>) =>
  tools.tools[name]!.execute!(input, {
    toolCallId: 'test',
    messages: [],
  }) as Promise<Record<string, unknown>>;

beforeAll(async () => {
  process.env[DESKTOP_RUNTIME_ENV] = '1';
  process.env[AI_MEMORY_PATH_ENV] = path.join(tempDir, 'memory.db');
  const db = knex({
    client: 'sqlite3',
    connection: { filename: dbPath },
    useNullAsDefault: true,
  });
  await db.raw(
    'CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL)'
  );
  await db.raw(`CREATE TABLE orders (
    id INTEGER PRIMARY KEY,
    customer_id INTEGER REFERENCES customers(id),
    month TEXT, region TEXT, total REAL)`);
  await db('customers').insert([{ name: 'An' }, { name: 'Binh' }]);
  await db('orders').insert([
    { customer_id: 1, month: '2026-01-01', region: 'North', total: 10 },
    { customer_id: 1, month: '2026-01-01', region: 'South', total: 4 },
    { customer_id: 2, month: '2026-02-01', region: 'North', total: 12 },
    { customer_id: 2, month: '2026-02-01', region: 'South', total: 6 },
  ]);
  await db.destroy();
  tools = await createFamilyMcpTools(connection, 'sql', {
    timeZone: 'Asia/Ho_Chi_Minh',
  });
});

afterAll(async () => {
  await tools?.close();
  rmSync(tempDir, { recursive: true, force: true });
});

describe('chat tools for the API agent', () => {
  it('serves the SQL tools and every chat tool, without list_connections', () => {
    expect(Object.keys(tools.tools).sort()).toEqual([
      'ask_clarification',
      'calculate',
      'describe_table',
      'explain_query',
      'export_content',
      'export_query_result',
      'get_time',
      'list_schemas',
      'list_tables',
      'render_chart',
      'render_erd',
      'run_query',
    ]);
  });

  it('asks clarifying questions and tells the agent to stop', async () => {
    const result = await call('ask_clarification', {
      context: 'Which data?',
      questions: [
        {
          id: 'range',
          question: 'Which range?',
          type: 'single',
          suggestions: ['7 days', '30 days'],
        },
      ],
    });
    expect(result.status).toBe('waiting_for_answers');
  });

  it('draws a multi-series chart from long rows', async () => {
    const chart = await call('render_chart', {
      sql: 'SELECT month, region, SUM(total) AS total FROM orders GROUP BY month, region ORDER BY month',
      x: 'month',
      y: ['total'],
      series: 'region',
    });
    expect(chart.kind).toBe('chart');
    expect(chart.categories).toEqual(['2026-01-01', '2026-02-01']);
    expect(chart.series).toEqual([
      { name: 'North', values: [10, 12] },
      { name: 'South', values: [4, 6] },
    ]);
  });

  it('refuses a chart query that writes', async () => {
    await expect(
      call('render_chart', { sql: 'DELETE FROM orders' })
    ).rejects.toThrow();
  });

  it('draws an ERD with the foreign key', async () => {
    const erd = await call('render_erd', { schema: 'main' });
    const edges = erd.edges as Array<Record<string, unknown>>;
    expect((erd.nodes as unknown[]).length).toBe(2);
    expect(edges.length).toBe(1);
  });

  it('calculates and tells the time in the chat time zone', async () => {
    const results = (await call('calculate', {
      expressions: ['pct_change(14, 18)', '2 +'],
    })) as unknown as Array<Record<string, unknown>>;
    expect(results[0]!.result).toBeCloseTo(28.5714, 3);
    expect(results[1]!.error).toBeTruthy();

    const time = await call('get_time', { ranges: ['last_month'] });
    expect(time.timeZone).toBe('Asia/Ho_Chi_Minh');
    expect(time.utcOffset).toBe('+07:00');
  });

  it('exports every row to a file the user can download', async () => {
    const file = await call('export_query_result', {
      sql: 'SELECT * FROM orders',
      format: 'csv',
      filename: 'orders',
    });
    expect(file.filename).toBe('orders.csv');
    expect(file.rowCount).toBe(4);
    const id = String(file.downloadPath).split('/').pop()!;
    const saved = await readAgentExport(id);
    expect(saved?.data.toString()).toContain('North');
  });
});
