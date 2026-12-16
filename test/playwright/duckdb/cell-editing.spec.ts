import { DuckDBInstance } from '@duckdb/node-api';
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineCellEditingTests, TOGGLE } from '../helpers/cell-editing';
import {
  addDuckDbConnection,
  installDesktopBridge,
  openWorkspace,
  skipWithoutDesktopServer,
} from '../helpers/duckdb-workspace';
import { connectSqlWorkspace } from '../helpers/sql-workspace';

// One row of typical values, one of edge values and one of NULLs, for every
// column type the grid supports on DuckDB.
const TABLE = 'e2e_cell_all_types';
const directory = join(tmpdir(), `orcaq-cell-editing-duckdb-${process.pid}`);
const filePath = join(directory, 'cell-types.duckdb');
const BLOB_COLUMNS = /^c_blob$/;

defineCellEditingTests({
  title: 'DuckDB',
  table: TABLE,
  connection: () => ({ type: 'duckdb', method: 'file', filePath }),
  open: async page => {
    await installDesktopBridge(page);
    await openWorkspace(page, `DuckDB cell types ${Date.now()}`);
    await addDuckDbConnection(page, { connectionName: 'cell-types', filePath });
    await connectSqlWorkspace(page, 'cell-types');
  },
  skip: skipWithoutDesktopServer,
  prepare: async () => {
    rmSync(directory, { recursive: true, force: true });
    mkdirSync(directory, { recursive: true });
    // The connection form only takes a file that exists.
    const instance = await DuckDBInstance.create(filePath);
    instance.closeSync();
  },
  dispose: () => rmSync(directory, { recursive: true, force: true }),
  readBack: column =>
    column === 'c_timestamptz'
      ? // Read in UTC so the result does not depend on the server's time zone.
        `strftime(timezone('UTC', "${column}"), '%Y-%m-%d %H:%M:%S')`
      : BLOB_COLUMNS.test(column)
        ? `hex("${column}")`
        : `CAST("${column}" AS VARCHAR)`,
  setupSql: () => [
    `DROP TABLE IF EXISTS e2e_cell_all_types`,
    `DROP TYPE IF EXISTS e2e_cell_mood`,
    `CREATE TYPE e2e_cell_mood AS ENUM ('sad','ok','happy')`,
    `CREATE TABLE e2e_cell_all_types (
  id INTEGER PRIMARY KEY,
  c_boolean BOOLEAN, c_tinyint TINYINT, c_smallint SMALLINT, c_integer INTEGER, c_bigint BIGINT, c_hugeint HUGEINT,
  c_utinyint UTINYINT, c_usmallint USMALLINT, c_uinteger UINTEGER, c_ubigint UBIGINT, c_uhugeint UHUGEINT,
  c_float FLOAT, c_double DOUBLE, c_decimal DECIMAL(18,4),
  c_varchar VARCHAR, c_blob BLOB, c_bit BIT,
  c_date DATE, c_time TIME, c_timetz TIMETZ, c_timestamp TIMESTAMP, c_timestamp_s TIMESTAMP_S, c_timestamp_ms TIMESTAMP_MS,
  c_timestamp_ns TIMESTAMP_NS, c_timestamptz TIMESTAMPTZ, c_interval INTERVAL,
  c_uuid UUID, c_json JSON, c_enum e2e_cell_mood,
  c_int_list INTEGER[], c_varchar_list VARCHAR[], c_int_array INTEGER[3],
  c_struct STRUCT(street VARCHAR, zip INTEGER), c_map MAP(VARCHAR, INTEGER), c_union UNION(num INTEGER, str VARCHAR)
)`,
    `INSERT INTO e2e_cell_all_types VALUES
 (1, true, 12, 1234, 123456, 9007199254740993, 170141183460469231731687303715884105727,
  200, 60000, 4000000000, 18446744073709551615, 340282366920938463463374607431768211455,
  3.14, 2.718281828, 12345.6789,
  'Xin chào 🐳', '\\xDE\\xAD\\xBE\\xEF'::BLOB, '10101010'::BIT,
  DATE '2024-03-15', TIME '13:45:30.123456', TIMETZ '13:45:30+07', TIMESTAMP '2024-03-15 13:45:30.123456', TIMESTAMP_S '2024-03-15 13:45:30', TIMESTAMP_MS '2024-03-15 13:45:30.123',
  TIMESTAMP_NS '2024-03-15 13:45:30.123456789', TIMESTAMPTZ '2024-03-15 13:45:30+07', INTERVAL '1 day 2 hours',
  'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '{"a":1,"b":[1,2]}', 'happy',
  [1,2,3], ['a','b c'], [1,2,3]::INTEGER[3],
  {'street':'Le Loi','zip':70000}, MAP {'a':1,'b':2}, union_value(num := 7)),
 (2, false, -128, -32768, -2147483648, -9223372036854775808, -170141183460469231731687303715884105727,
  0, 0, 0, 0, 0,
  -0.5, 0, -0.0001,
  '', ''::BLOB, '0'::BIT,
  DATE '1970-01-01', TIME '00:00:00', TIMETZ '00:00:00+00', TIMESTAMP '1970-01-01 00:00:00', TIMESTAMP_S '1970-01-01 00:00:00', TIMESTAMP_MS '1970-01-01 00:00:00',
  TIMESTAMP_NS '1970-01-01 00:00:00', TIMESTAMPTZ '1970-01-01 00:00:00+00', INTERVAL '0 seconds',
  '00000000-0000-0000-0000-000000000000', '[]', 'sad',
  [], [], [0,0,0]::INTEGER[3],
  {'street':'','zip':NULL}, MAP {}, union_value(str := 'x')),
 (3, NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL)`,
  ],
  teardownSql: () => [`DROP TABLE IF EXISTS ${TABLE}`],
  cases: [
    {
      column: 'c_boolean',
      editor: 'checkbox',
      nullEditor: 'text',
      display: 'true',
      input: TOGGLE,
      expected: 'false',
      expectedNull: 'true',
    },
    { column: 'c_tinyint', editor: 'text', display: '12', input: '21' },
    { column: 'c_smallint', editor: 'text', display: '1234', input: '4321' },
    { column: 'c_integer', editor: 'text', display: '123456', input: '654321' },
    {
      column: 'c_bigint',
      editor: 'text',
      display: '9007199254740993',
      input: '9007199254740993',
    },
    {
      column: 'c_hugeint',
      editor: 'text',
      display: '170141183460469231731687303715884105727',
      input: '12345678901234567890123',
    },
    { column: 'c_utinyint', editor: 'text', display: '200', input: '201' },
    { column: 'c_usmallint', editor: 'text', display: '60000', input: '60001' },
    {
      column: 'c_uinteger',
      editor: 'text',
      display: '4000000000',
      input: '4000000001',
    },
    {
      column: 'c_ubigint',
      editor: 'text',
      display: '18446744073709551615',
      input: '18446744073709551614',
    },
    {
      column: 'c_uhugeint',
      editor: 'text',
      display: '340282366920938463463374607431768211455',
      input: '12345678901234567890123',
    },
    {
      column: 'c_float',
      editor: 'text',
      display: '3.140000104904175',
      input: '2.5',
    },
    {
      column: 'c_double',
      editor: 'text',
      display: '2.718281828',
      input: '3.125',
    },
    {
      column: 'c_decimal',
      editor: 'text',
      display: '12345.6789',
      input: '1.2345',
    },
    {
      column: 'c_varchar',
      editor: 'text',
      display: 'Xin chào 🐳',
      input: 'đổi rồi 🐳',
    },
    {
      column: 'c_blob',
      editor: 'binary',
      display: 'BINARY - 4 bytes',
      copy: '0xdeadbeef',
      input: 'cafe',
      expected: 'CAFE',
    },
    { column: 'c_bit', editor: 'text', display: '10101010', input: '1111' },
    { column: 'c_date', editor: 'text', input: '2025-01-02' },
    { column: 'c_time', editor: 'text', input: '01:02:03' },
    { column: 'c_timetz', editor: 'text', input: '01:02:03+07' },
    { column: 'c_timestamp', editor: 'text', input: '2025-01-02 03:04:05' },
    { column: 'c_timestamp_s', editor: 'text', input: '2025-01-02 03:04:05' },
    {
      column: 'c_timestamp_ms',
      editor: 'text',
      input: '2025-01-02 03:04:05.123',
    },
    {
      column: 'c_timestamp_ns',
      editor: 'text',
      input: '2025-01-02 03:04:05.123456789',
    },
    {
      column: 'c_timestamptz',
      editor: 'text',
      input: '2025-01-02 03:04:05+00',
      expected: '2025-01-02 03:04:05',
    },
    { column: 'c_interval', editor: 'text', input: '3 days' },
    {
      column: 'c_uuid',
      editor: 'text',
      display: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      input: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
    },
    {
      column: 'c_json',
      editor: 'json',
      display: '"{\\"a\\":1,\\"b\\":[1,2]}"',
      input: '{"z":9}',
    },
    { column: 'c_enum', editor: 'text', display: 'happy', input: 'ok' },
    {
      column: 'c_int_list',
      editor: 'json',
      display: '[ 1, 2, 3 ]',
      input: '[7,8]',
      expected: '[7, 8]',
    },
    {
      column: 'c_varchar_list',
      editor: 'json',
      display: '[ "a", "b c" ]',
      input: '["p","q r"]',
      expected: '[p, q r]',
    },
    {
      column: 'c_int_array',
      editor: 'json',
      nullEditor: 'text',
      display: '[ 1, 2, 3 ]',
      input: '[4,5,6]',
      expected: '[4, 5, 6]',
    },
    {
      column: 'c_struct',
      editor: 'text',
      display: '{"street":"Le Loi","zip":70000}',
      input: '{"street":"Hai Ba Trung","zip":1}',
      expected: "{'street': Hai Ba Trung, 'zip': 1}",
    },
    // Known issue: a MAP cell saves its JSON text, which DuckDB cannot cast
    // to MAP, so it is only opened here.
    { column: 'c_map', editor: 'text', edgeEditor: 'json' },
    {
      column: 'c_union',
      editor: 'text',
      display: '{"tag":"num","value":7}',
      input: '5',
    },
  ],
});
