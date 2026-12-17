import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineCellEditingTests } from '../helpers/cell-editing';
import {
  installDesktopBridge,
  openWorkspace,
  skipWithoutDesktopServer,
} from '../helpers/duckdb-workspace';
import { connectSqlWorkspace } from '../helpers/sql-workspace';

// One row of typical values, one of edge values and one of NULLs, for every
// column type the grid supports on SQLite.
const TABLE = 'e2e_cell_all_types';
const directory = join(tmpdir(), `orcaq-cell-editing-sqlite-${process.pid}`);
const filePath = join(directory, 'cell-types.sqlite');

defineCellEditingTests({
  title: 'SQLite',
  table: TABLE,
  connection: () => ({ type: 'sqlite3', method: 'file', filePath }),
  open: async page => {
    await installDesktopBridge(page);
    await openWorkspace(page, `SQLite cell types ${Date.now()}`);
    await page.getByTestId('connection-add-button').first().click();
    await page.getByTestId('db-type-card-sqlite').click();
    await page.getByTestId('connection-step-next').click();
    await page.getByRole('tab', { name: 'Database File' }).click();
    await page.getByTestId('connection-name-input').fill('cell-types');
    // The desktop app fills the path from a file picker; type it instead.
    const pathInput = page.getByTestId('connection-file-path-input');
    await pathInput.evaluate(el => el.removeAttribute('readonly'));
    await pathInput.fill(filePath);
    await page.getByTestId('connection-submit-button').click();
    await page
      .getByTestId('connection-name-input')
      .waitFor({ state: 'hidden', timeout: 30_000 });
    await connectSqlWorkspace(page, 'cell-types');
  },
  skip: skipWithoutDesktopServer,
  prepare: async () => {
    rmSync(directory, { recursive: true, force: true });
    mkdirSync(directory, { recursive: true });
    // An empty file is an empty SQLite database.
    writeFileSync(filePath, '');
  },
  dispose: () => rmSync(directory, { recursive: true, force: true }),
  readBack: column =>
    `CASE WHEN typeof("${column}") = 'blob' THEN hex("${column}") ELSE CAST("${column}" AS TEXT) END`,
  setupSql: () => [
    `DROP TABLE IF EXISTS e2e_cell_all_types`,
    `CREATE TABLE e2e_cell_all_types (
  id INTEGER PRIMARY KEY,
  c_integer INTEGER, c_int INT, c_bigint BIGINT, c_smallint SMALLINT, c_tinyint TINYINT,
  c_real REAL, c_double DOUBLE, c_float FLOAT, c_numeric NUMERIC, c_decimal DECIMAL(10,2),
  c_boolean BOOLEAN, c_text TEXT, c_varchar VARCHAR(50), c_char CHAR(10), c_clob CLOB,
  c_blob BLOB, c_date DATE, c_datetime DATETIME, c_timestamp TIMESTAMP, c_time TIME,
  c_json JSON, c_uuid UUID, c_any ANY
)`,
    `INSERT INTO e2e_cell_all_types VALUES
(1, 12, 34, 9007199254740993, 7, 1, 3.14, 2.718281828, 1.5, 123.45, 99.99, 1, 'Xin chào 🐳' || char(10) || 'line2', 'hello', 'abc', 'long text', X'DEADBEEF', '2024-03-15', '2024-03-15 13:45:30', '2024-03-15T13:45:30Z', '13:45:30', '{"a":1,"b":[1,2]}', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'mixed'),
(2, -9223372036854775808, 0, 9223372036854775807, -32768, 0, -1e308, 0, -0.5, 0, -0.01, 0, '', '', '', '', X'', '1970-01-01', '9999-12-31 23:59:59', '1970-01-01T00:00:00Z', '00:00:00', '[]', '00000000-0000-0000-0000-000000000000', 42),
(3, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL)`,
  ],
  teardownSql: () => [`DROP TABLE IF EXISTS ${TABLE}`],
  cases: [
    { column: 'c_integer', editor: 'text', display: '12', input: '21' },
    { column: 'c_int', editor: 'text', display: '34', input: '43' },
    {
      column: 'c_bigint',
      editor: 'text',
      display: '9007199254740992',
      input: '9007199254740993',
    },
    { column: 'c_smallint', editor: 'text', display: '7', input: '-5' },
    { column: 'c_tinyint', editor: 'text', display: '1', input: '2' },
    { column: 'c_real', editor: 'text', display: '3.14', input: '2.5' },
    {
      column: 'c_double',
      editor: 'text',
      display: '2.718281828',
      input: '3.125',
    },
    { column: 'c_float', editor: 'text', display: '1.5', input: '0.25' },
    { column: 'c_numeric', editor: 'text', display: '123.45', input: '1.5' },
    { column: 'c_decimal', editor: 'text', display: '99.99', input: '12.34' },
    { column: 'c_boolean', editor: 'text', display: '1', input: '0' },
    {
      column: 'c_text',
      editor: 'large',
      edgeEditor: 'text',
      nullEditor: 'text',
      display: 'Xin chào 🐳 line2',
      input: 'đổi rồi 🐳',
    },
    { column: 'c_varchar', editor: 'text', display: 'hello', input: 'world' },
    { column: 'c_char', editor: 'text', display: 'abc', input: 'xyz' },
    { column: 'c_clob', editor: 'text', display: 'long text', input: 'clob2' },
    {
      column: 'c_blob',
      editor: 'binary',
      display: 'BINARY - 4 bytes',
      copy: '0xdeadbeef',
      input: 'cafe',
      expected: 'CAFE',
    },
    { column: 'c_date', editor: 'text', input: '2025-01-02' },
    { column: 'c_datetime', editor: 'text', input: '2025-01-02 03:04:05' },
    { column: 'c_timestamp', editor: 'text', input: '2025-01-02T03:04:05Z' },
    { column: 'c_time', editor: 'text', input: '01:02:03' },
    {
      column: 'c_json',
      editor: 'json',
      display: '"{\\"a\\":1,\\"b\\":[1,2]}"',
      input: '{"z":9}',
    },
    {
      column: 'c_uuid',
      editor: 'text',
      display: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      input: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
    },
    { column: 'c_any', editor: 'text', display: 'mixed', input: 'other' },
  ],
});
