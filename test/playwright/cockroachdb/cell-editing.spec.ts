import { getCockroachFixtureConfig } from '../../support/db-fixtures';
import { defineCellEditingTests, TOGGLE } from '../helpers/cell-editing';
import { openConnectedFixtureSqlWorkspace } from '../helpers/sql-workspace';

// One row of typical values, one of edge values and one of NULLs, for every
// column type the grid supports on CockroachDB.
const fixture = getCockroachFixtureConfig();
const TABLE = 'e2e_cell_all_types';

defineCellEditingTests({
  title: 'CockroachDB',
  table: TABLE,
  connection: () => ({ dbConnectionString: fixture.url, type: 'cockroachdb' }),
  open: page =>
    openConnectedFixtureSqlWorkspace(page, {
      dbTypeLabel: 'CockroachDB',
      fixture,
      workspaceName: `CockroachDB cell types ${Date.now()}`,
      connectionName: `CockroachDB cell types ${Date.now()}`,
    }),
  readBack: column => `"${column}"::text`,
  setupSql: () => [
    `DROP TABLE IF EXISTS e2e_cell_all_types`,
    `DROP TYPE IF EXISTS e2e_cell_mood`,
    `DROP TYPE IF EXISTS e2e_cell_addr`,
    `CREATE TYPE e2e_cell_mood AS ENUM ('sad','ok','happy')`,
    `CREATE TYPE e2e_cell_addr AS (street STRING, zip INT)`,
    `CREATE TABLE e2e_cell_all_types (
  id INT PRIMARY KEY,
  c_int2 INT2, c_int4 INT4, c_int8 INT8, c_decimal DECIMAL(12,4), c_float4 FLOAT4, c_float8 FLOAT8, c_bool BOOL,
  c_string STRING, c_varchar VARCHAR(50), c_char CHAR(10), c_qchar "char", c_name NAME, c_bytes BYTES,
  c_date DATE, c_time TIME, c_timetz TIMETZ, c_timestamp TIMESTAMP, c_timestamptz TIMESTAMPTZ, c_interval INTERVAL,
  c_bit BIT(8), c_varbit VARBIT,
  c_uuid UUID, c_jsonb JSONB, c_inet INET, c_oid OID, c_pg_lsn PG_LSN, c_tsvector TSVECTOR, c_tsquery TSQUERY,
  c_box2d BOX2D, c_geometry GEOMETRY, c_geography GEOGRAPHY,
  c_int_arr INT[], c_string_arr STRING[], c_bytes_arr BYTES[],
  c_enum e2e_cell_mood, c_composite e2e_cell_addr
)`,
    `INSERT INTO e2e_cell_all_types VALUES
(1,12,1234,1234567890123,1234.5678,1.5,2.25,true,'some text','hello','abc','a','crname',b'\\xde\\xad\\xbe\\xef',
 '2024-03-15','13:45:30','13:45:30+07','2024-03-15 13:45:30','2024-03-15 13:45:30+07','1 day 02:03:04',B'10101010',B'1100',
 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11','{"a":1,"b":[1,2]}','192.168.1.10',12345,'16/B374D848','a fat cat','fat & cat',
 'BOX(1 2,3 4)','POINT(1 2)','POINT(106.7 10.8)',ARRAY[1,2,3],ARRAY['a','b c'],ARRAY[b'\\xde\\xad',b'\\xbe\\xef'],'happy',ROW('Le Loi',70000)::e2e_cell_addr),
(2,-32768,-2147483648,9223372036854775807,-99999999.9999,3.4e38,1.7e308,false,e'Xin chào 🐳\\r\\nline2',repeat('x',50),'','','',b'',
 '0001-01-01','23:59:59.999999','00:00:00-12','1970-01-01 00:00:00','2038-01-19 03:14:07+00','-1000 years',B'00000000',B'',
 '00000000-0000-0000-0000-000000000000','[]','::1',0,'0/0','','!x',
 'BOX(0 0,0 0)','LINESTRING(0 0,1 1)','POINT(0 0)',ARRAY[]::INT[],ARRAY[]::STRING[],ARRAY[]::BYTES[],'sad',ROW('',NULL::INT)::e2e_cell_addr),
(3,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL)`,
  ],
  teardownSql: () => [`DROP TABLE IF EXISTS ${TABLE}`],
  cases: [
    { column: 'c_int2', editor: 'text', display: '12', input: '21' },
    { column: 'c_int4', editor: 'text', display: '1234', input: '4321' },
    {
      column: 'c_int8',
      editor: 'text',
      display: '1234567890123',
      input: '9007199254740993',
    },
    {
      column: 'c_decimal',
      editor: 'text',
      display: '1234.5678',
      input: '1.2345',
    },
    { column: 'c_float4', editor: 'text', display: '1.5', input: '2.5' },
    { column: 'c_float8', editor: 'text', display: '2.25', input: '3.125' },
    {
      column: 'c_bool',
      editor: 'checkbox',
      nullEditor: 'text',
      display: 'true',
      input: TOGGLE,
      expected: 'false',
      expectedNull: 'true',
    },
    {
      column: 'c_string',
      editor: 'text',
      edgeEditor: 'large',
      display: 'some text',
      input: 'đổi rồi 🐳',
    },
    { column: 'c_varchar', editor: 'text', display: 'hello', input: 'world' },
    { column: 'c_char', editor: 'text', display: 'abc', input: 'xyz' },
    { column: 'c_qchar', editor: 'text', display: 'a', input: 'b' },
    { column: 'c_name', editor: 'text', display: 'crname', input: 'newname' },
    {
      column: 'c_bytes',
      editor: 'binary',
      display: 'BINARY - 4 bytes',
      copy: '0xdeadbeef',
      input: 'cafe',
      expected: '\\xcafe',
    },
    { column: 'c_date', editor: 'text', input: '2025-01-02' },
    { column: 'c_time', editor: 'text', input: '01:02:03' },
    { column: 'c_timetz', editor: 'text', input: '01:02:03+07' },
    { column: 'c_timestamp', editor: 'text', input: '2025-01-02 03:04:05' },
    {
      column: 'c_timestamptz',
      editor: 'text',
      input: '2025-01-02 03:04:05+07',
      expected: '2025-01-01 20:04:05+00',
    },
    { column: 'c_interval', editor: 'text', input: '3 days 04:05:06' },
    { column: 'c_bit', editor: 'text', display: '10101010', input: '11110000' },
    { column: 'c_varbit', editor: 'text', display: '1100', input: '101' },
    {
      column: 'c_uuid',
      editor: 'text',
      display: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      input: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
    },
    {
      column: 'c_jsonb',
      editor: 'json',
      display: '{ "a": 1, "b": [ 1, 2 ] }',
      input: '{"z":9}',
      expected: '{"z": 9}',
    },
    {
      column: 'c_inet',
      editor: 'text',
      display: '192.168.1.10',
      input: '10.1.1.1',
      expected: '10.1.1.1/32',
    },
    // Known issue, not saved here: Query error! value type string doesn't match type oid of column "c_oid"
    { column: 'c_oid', editor: 'text', display: '12345' },
    {
      column: 'c_pg_lsn',
      editor: 'text',
      display: '16/B374D848',
      input: '1/2',
    },
    {
      column: 'c_tsvector',
      editor: 'text',
      display: "'a' 'cat' 'fat'",
      input: 'dog cat',
      expected: "'cat' 'dog'",
    },
    {
      column: 'c_tsquery',
      editor: 'text',
      display: "'fat' & 'cat'",
      input: 'dog | cat',
      expected: "'dog' | 'cat'",
    },
    {
      column: 'c_box2d',
      editor: 'text',
      display: 'BOX(1 2,3 4)',
      input: 'BOX(5 6,7 8)',
    },
    {
      column: 'c_geometry',
      editor: 'text',
      display: '0101000000000000000000F03F0000000000000040',
      input: 'POINT(5 6)',
      expected: '010100000000000000000014400000000000001840',
    },
    {
      column: 'c_geography',
      editor: 'text',
      display: '0101000020E6100000CDCCCCCCCCAC5A409A99999999992540',
      input: 'POINT(1 1)',
      expected: '0101000020E6100000000000000000F03F000000000000F03F',
    },
    {
      column: 'c_int_arr',
      editor: 'json',
      display: '[ "1", "2", "3" ]',
      input: '[7,8]',
      expected: '{7,8}',
    },
    {
      column: 'c_string_arr',
      editor: 'json',
      display: '[ "a", "b c" ]',
      input: '["p","q r"]',
      expected: '{p,"q r"}',
    },
    // Known issue: an array of bytes shows its Buffer objects as JSON and the
    // JSON editor does not save it, so it is only opened here.
    { column: 'c_bytes_arr', editor: 'json' },
    { column: 'c_enum', editor: 'text', display: 'happy', input: 'ok' },
    {
      column: 'c_composite',
      editor: 'text',
      display: '("Le Loi",70000)',
      input: '("Hai Ba Trung",1)',
    },
  ],
});
