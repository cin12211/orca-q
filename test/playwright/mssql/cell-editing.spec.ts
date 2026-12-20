import { getMssqlFixtureConfig } from '../../support/db-fixtures';
import { defineCellEditingTests, TOGGLE } from '../helpers/cell-editing';
import { openConnectedFixtureSqlWorkspace } from '../helpers/sql-workspace';

// One row of typical values, one of edge values and one of NULLs, for every
// column type the grid supports on SQL Server.
const fixture = getMssqlFixtureConfig();
const TABLE = 'e2e_cell_all_types';
const BYTE_COLUMNS = /^c_(binary|varbinary|varbinary_max|image|rowversion)$/;
const DATE_COLUMNS =
  /^c_(datetime|datetime2|smalldatetime|datetimeoffset|time)$/;

function readSqlServerColumn(column: string) {
  const name = `[${column}]`;
  let value = name;

  if (BYTE_COLUMNS.test(column)) {
    value = `CONVERT(varchar(max), CAST(${name} AS varbinary(max)), 1)`;
  } else if (column === 'c_geometry' || column === 'c_geography') {
    value = `${name}.STAsText()`;
  } else if (column === 'c_hierarchyid') {
    value = `${name}.ToString()`;
  } else if (DATE_COLUMNS.test(column)) {
    value = `CONVERT(nvarchar(60), ${name}, 121)`;
  } else if (column === 'c_money' || column === 'c_smallmoney') {
    value = `CONVERT(varchar(40), ${name}, 2)`;
  }

  return `CONVERT(nvarchar(max), ${value})`;
}

defineCellEditingTests({
  title: 'SQL Server',
  table: TABLE,
  connection: () => ({ dbConnectionString: fixture.url, type: 'mssql' }),
  open: page =>
    openConnectedFixtureSqlWorkspace(page, {
      dbTypeLabel: 'SQL Server',
      fixture,
      workspaceName: `SQL Server cell types ${Date.now()}`,
      connectionName: `SQL Server cell types ${Date.now()}`,
    }),
  readBack: readSqlServerColumn,
  setupSql: () => [
    `IF OBJECT_ID('dbo.e2e_cell_all_types') IS NOT NULL DROP TABLE dbo.e2e_cell_all_types`,
    `CREATE TABLE dbo.e2e_cell_all_types (
  id INT PRIMARY KEY,
  c_tinyint tinyint, c_smallint smallint, c_int int, c_bigint bigint, c_decimal decimal(12,4), c_numeric numeric(10,2),
  c_money money, c_smallmoney smallmoney, c_float float, c_real real, c_bit bit,
  c_char char(10), c_varchar varchar(50), c_varchar_max varchar(max), c_text text,
  c_nchar nchar(10), c_nvarchar nvarchar(50), c_nvarchar_max nvarchar(max), c_ntext ntext,
  c_binary binary(8), c_varbinary varbinary(16), c_varbinary_max varbinary(max), c_image image,
  c_date date, c_time time(7), c_datetime datetime, c_datetime2 datetime2(7), c_smalldatetime smalldatetime, c_datetimeoffset datetimeoffset(7),
  c_uniqueidentifier uniqueidentifier, c_xml xml, c_sql_variant sql_variant, c_hierarchyid hierarchyid, c_geometry geometry, c_geography geography,
  c_rowversion rowversion
)`,
    `INSERT INTO dbo.e2e_cell_all_types (id,c_tinyint,c_smallint,c_int,c_bigint,c_decimal,c_numeric,c_money,c_smallmoney,c_float,c_real,c_bit,c_char,c_varchar,c_varchar_max,c_text,c_nchar,c_nvarchar,c_nvarchar_max,c_ntext,c_binary,c_varbinary,c_varbinary_max,c_image,c_date,c_time,c_datetime,c_datetime2,c_smalldatetime,c_datetimeoffset,c_uniqueidentifier,c_xml,c_sql_variant,c_hierarchyid,c_geometry,c_geography) VALUES
(1,200,1234,123456,1234567890123,1234.5678,12.34,12.34,1.25,2.25,1.5,1,'abc','hello','long text','legacy text',N'xin',N'chào',N'Xin chào 🐳',N'ntext',0xDEADBEEF00000000,0xDEADBEEF,0xCAFE,0x89504E470D0A1A0A,
 '2024-03-15','13:45:30.1234567','2024-03-15 13:45:30.123','2024-03-15 13:45:30.1234567','2024-03-15 13:45:00','2024-03-15 13:45:30.1234567 +07:00',
 'A0EEBC99-9C0B-4EF8-BB6D-6BB9BD380A11','<r><a>1</a></r>',CAST(42 AS int),hierarchyid::Parse('/1/2/'),geometry::STGeomFromText('POINT(1 2)',0),geography::STGeomFromText('POINT(106.7 10.8)',4326))`,
    `INSERT INTO dbo.e2e_cell_all_types (id,c_tinyint,c_smallint,c_int,c_bigint,c_decimal,c_numeric,c_money,c_smallmoney,c_float,c_real,c_bit,c_char,c_varchar,c_varchar_max,c_text,c_nchar,c_nvarchar,c_nvarchar_max,c_ntext,c_binary,c_varbinary,c_varbinary_max,c_image,c_date,c_time,c_datetime,c_datetime2,c_smalldatetime,c_datetimeoffset,c_uniqueidentifier,c_xml,c_sql_variant,c_hierarchyid,c_geometry,c_geography) VALUES
(2,255,-32768,-2147483648,9223372036854775807,-99999999.9999,-99999999.99,-922337203685477.5808,214748.3647,1.79e308,-3.4e38,0,'',REPLICATE('x',50),'','',N'',N'',N'Xin chào 🐳'+CHAR(13)+CHAR(10)+N'line2',N'',0x0000000000000000,0x,0x,0x,
 '0001-01-01','23:59:59.9999999','1753-01-01 00:00:00','9999-12-31 23:59:59.9999999','1900-01-01 00:00:00','0001-01-01 00:00:00 -14:00',
 '00000000-0000-0000-0000-000000000000','<x>chào</x>',CAST(N'text' AS nvarchar(10)),hierarchyid::GetRoot(),geometry::STGeomFromText('LINESTRING(0 0,1 1)',0),geography::STGeomFromText('POINT(0 0)',4326))`,
    `INSERT INTO dbo.e2e_cell_all_types (id,c_tinyint,c_smallint,c_int,c_bigint,c_decimal,c_numeric,c_money,c_smallmoney,c_float,c_real,c_bit,c_char,c_varchar,c_varchar_max,c_text,c_nchar,c_nvarchar,c_nvarchar_max,c_ntext,c_binary,c_varbinary,c_varbinary_max,c_image,c_date,c_time,c_datetime,c_datetime2,c_smalldatetime,c_datetimeoffset,c_uniqueidentifier,c_xml,c_sql_variant,c_hierarchyid,c_geometry,c_geography) VALUES
(3,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL)`,
  ],
  teardownSql: () => [`DROP TABLE IF EXISTS ${TABLE}`],
  cases: [
    { column: 'c_tinyint', editor: 'text', display: '200', input: '201' },
    { column: 'c_smallint', editor: 'text', display: '1234', input: '2345' },
    { column: 'c_int', editor: 'text', display: '123456', input: '98765' },
    {
      column: 'c_bigint',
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
    { column: 'c_numeric', editor: 'text', display: '12.34', input: '5.67' },
    {
      column: 'c_money',
      editor: 'text',
      display: '12.34',
      input: '56.78',
      expected: '56.7800',
    },
    {
      column: 'c_smallmoney',
      editor: 'text',
      display: '1.25',
      input: '9.5',
      expected: '9.5000',
    },
    { column: 'c_float', editor: 'text', display: '2.25', input: '3.125' },
    { column: 'c_real', editor: 'text', display: '1.5', input: '2.5' },
    {
      column: 'c_bit',
      editor: 'checkbox',
      nullEditor: 'text',
      display: 'true',
      input: TOGGLE,
      expected: '0',
      expectedNull: '1',
    },
    {
      column: 'c_char',
      editor: 'text',
      display: 'abc',
      input: 'xyz',
      expected: 'xyz       ',
    },
    { column: 'c_varchar', editor: 'text', display: 'hello', input: 'world' },
    {
      column: 'c_varchar_max',
      editor: 'text',
      display: 'long text',
      input: 'big',
    },
    {
      column: 'c_text',
      editor: 'text',
      display: 'legacy text',
      input: 'legacy2',
    },
    {
      column: 'c_nchar',
      editor: 'text',
      display: 'xin',
      input: 'đổi',
      expected: 'đổi       ',
    },
    {
      column: 'c_nvarchar',
      editor: 'text',
      display: 'chào',
      input: 'đổi rồi 🐳',
    },
    {
      column: 'c_nvarchar_max',
      editor: 'text',
      edgeEditor: 'large',
      display: 'Xin chào 🐳',
      input: 'nmax',
    },
    { column: 'c_ntext', editor: 'text', display: 'ntext', input: 'nt2' },
    {
      column: 'c_binary',
      editor: 'binary',
      display: 'BINARY - 8 bytes',
      copy: '0xdeadbeef00000000',
      input: 'cafe',
      expected: '0xCAFE000000000000',
    },
    {
      column: 'c_varbinary',
      editor: 'binary',
      display: 'BINARY - 4 bytes',
      copy: '0xdeadbeef',
      input: 'cafe',
      expected: '0xCAFE',
    },
    {
      column: 'c_varbinary_max',
      editor: 'binary',
      display: 'BINARY - 2 bytes',
      copy: '0xcafe',
      input: 'beef',
      expected: '0xBEEF',
    },
    {
      column: 'c_image',
      editor: 'binary',
      display: 'BINARY - 8 bytes',
      copy: '0x89504e470d0a1a0a',
      input: '00ff',
      expected: '0x00FF',
    },
    { column: 'c_date', editor: 'text', input: '2025-01-02' },
    { column: 'c_time', editor: 'text', input: '01:02:03.1234567' },
    { column: 'c_datetime', editor: 'text', input: '2025-01-02 03:04:05.123' },
    {
      column: 'c_datetime2',
      editor: 'text',
      input: '2025-01-02 03:04:05.1234567',
    },
    {
      column: 'c_smalldatetime',
      editor: 'text',
      input: '2025-01-02 03:04:00',
      expected: '2025-01-02 03:04:00.000',
    },
    {
      column: 'c_datetimeoffset',
      editor: 'text',
      input: '2025-01-02 03:04:05.1234567 +07:00',
    },
    {
      column: 'c_uniqueidentifier',
      editor: 'text',
      display: 'A0EEBC99-9C0B-4EF8-BB6D-6BB9BD380A11',
      input: 'B0EEBC99-9C0B-4EF8-BB6D-6BB9BD380A22',
    },
    {
      column: 'c_xml',
      editor: 'text',
      display: '<r><a>1</a></r>',
      input: '<b>2</b>',
    },
    { column: 'c_sql_variant', editor: 'text', display: '42', input: '77' },
    {
      column: 'c_hierarchyid',
      editor: 'text',
      display: '0x5B40',
      input: '/3/',
    },
    {
      column: 'c_geometry',
      editor: 'text',
      display: '0x00000000010C000000000000F03F0000000000000040',
      input: 'POINT (5 6)',
    },
    {
      column: 'c_geography',
      editor: 'text',
      display: '0xE6100000010C9A99999999992540CDCCCCCCCCAC5A40',
      input: 'POINT (1 1)',
    },
    // The server sets rowversion on every write, so it is only read here.
    { column: 'c_rowversion', editor: 'binary', display: 'BINARY - 8 bytes' },
  ],
});
