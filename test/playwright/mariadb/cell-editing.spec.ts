import { getMariaDbFixtureConfig } from '../../support/db-fixtures';
import { defineCellEditingTests } from '../helpers/cell-editing';
import { openConnectedFixtureSqlWorkspace } from '../helpers/sql-workspace';

// One row of typical values, one of edge values and one of NULLs, for every
// column type the grid supports on MariaDB.
const fixture = getMariaDbFixtureConfig();
const TABLE = 'e2e_cell_all_types';
const BYTE_COLUMNS =
  /^c_(bit|binary|varbinary|tinyblob|blob|mediumblob|longblob)$/;
const GEO_COLUMNS =
  /^c_(geometry|point|linestring|polygon|multipoint|multilinestring|multipolygon|geomcoll)$/;

defineCellEditingTests({
  title: 'MariaDB',
  table: TABLE,
  connection: () => ({ dbConnectionString: fixture.url, type: 'mariadb' }),
  open: page =>
    openConnectedFixtureSqlWorkspace(page, {
      dbTypeLabel: 'MariaDB',
      fixture,
      workspaceName: `MariaDB cell types ${Date.now()}`,
      connectionName: `MariaDB cell types ${Date.now()}`,
    }),
  readBack: column =>
    BYTE_COLUMNS.test(column)
      ? `HEX(\`${column}\`)`
      : GEO_COLUMNS.test(column)
        ? `ST_AsText(\`${column}\`)`
        : `CAST(\`${column}\` AS CHAR)`,
  setupSql: () => [
    `DROP TABLE IF EXISTS e2e_cell_all_types`,
    `CREATE TABLE e2e_cell_all_types (id INT AUTO_INCREMENT PRIMARY KEY,   c_tinyint TINYINT, c_tinyint_u TINYINT UNSIGNED, c_smallint SMALLINT, c_smallint_u SMALLINT UNSIGNED,
  c_mediumint MEDIUMINT, c_mediumint_u MEDIUMINT UNSIGNED, c_int INT, c_int_u INT UNSIGNED, c_bigint BIGINT, c_bigint_u BIGINT UNSIGNED,
  c_decimal DECIMAL(12,4), c_float FLOAT, c_double DOUBLE, c_bit BIT(8), c_boolean BOOLEAN,
  c_char CHAR(10), c_varchar VARCHAR(50), c_tinytext TINYTEXT, c_text TEXT, c_mediumtext MEDIUMTEXT, c_longtext LONGTEXT,
  c_binary BINARY(8), c_varbinary VARBINARY(16), c_tinyblob TINYBLOB, c_blob BLOB, c_mediumblob MEDIUMBLOB, c_longblob LONGBLOB,
  c_date DATE, c_time TIME, c_time6 TIME(6), c_datetime DATETIME, c_datetime6 DATETIME(6), c_timestamp TIMESTAMP NULL, c_timestamp6 TIMESTAMP(6) NULL, c_year YEAR,
  c_enum ENUM('sad','ok','happy'), c_set SET('a','b','c'), c_json JSON,
  c_geometry GEOMETRY, c_point POINT, c_linestring LINESTRING, c_polygon POLYGON, c_multipoint MULTIPOINT, c_multilinestring MULTILINESTRING, c_multipolygon MULTIPOLYGON, c_geomcoll GEOMETRYCOLLECTION, c_uuid UUID, c_inet4 INET4, c_inet6 INET6)`,
    `INSERT INTO e2e_cell_all_types (c_tinyint,c_tinyint_u,c_smallint,c_smallint_u,c_mediumint,c_mediumint_u,c_int,c_int_u,c_bigint,c_bigint_u,c_decimal,c_float,c_double,c_bit,c_boolean,c_char,c_varchar,c_tinytext,c_text,c_mediumtext,c_longtext,c_binary,c_varbinary,c_tinyblob,c_blob,c_mediumblob,c_longblob,c_date,c_time,c_time6,c_datetime,c_datetime6,c_timestamp,c_timestamp6,c_year,c_enum,c_set,c_json,c_geometry,c_point,c_linestring,c_polygon,c_multipoint,c_multilinestring,c_multipolygon,c_geomcoll,c_uuid,c_inet4,c_inet6) VALUES
(12,200,1234,60000,1234,16000000,1234,4000000000,1234567890123,18446744073709551615,1234.5678,1.5,2.25,b'10101010',1,'abc','hello','tiny','some text','medium','long',X'DEADBEEF00000000',X'DEADBEEF',X'01',X'DEADBEEF',X'CAFE',X'89504E470D0A1A0A',
 '2024-03-15','13:45:30','13:45:30.123456','2024-03-15 13:45:30','2024-03-15 13:45:30.123456','2024-03-15 13:45:30','2024-03-15 13:45:30.123456',2024,
 'happy','a,c','{"a":1,"b":[1,2]}',ST_GeomFromText('POINT(1 2)'),ST_GeomFromText('POINT(1 2)'),ST_GeomFromText('LINESTRING(0 0,1 1)'),ST_GeomFromText('POLYGON((0 0,1 0,1 1,0 0))'),ST_GeomFromText('MULTIPOINT(0 0,1 1)'),ST_GeomFromText('MULTILINESTRING((0 0,1 1),(2 2,3 3))'),ST_GeomFromText('MULTIPOLYGON(((0 0,1 0,1 1,0 0)))'),ST_GeomFromText('GEOMETRYCOLLECTION(POINT(1 1),LINESTRING(0 0,1 1))'),'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11','192.168.1.10','2001:db8::1'),
(-128,0,-32768,65535,-8388608,16777215,-2147483648,0,-9223372036854775808,0,-99999999.9999,-3.4e38,1.7e308,b'00000000',0,'',REPEAT('x',50),'',CONCAT('Xin chào 🐳',CHAR(13),CHAR(10),'line2'),'','',X'',X'',X'',X'',X'',X'',
 '1000-01-01','-838:59:59','00:00:00.000000','1000-01-01 00:00:00','9999-12-31 23:59:59.999999','1970-01-01 07:00:01','2038-01-19 03:14:07.999999',1901,
 'sad','','[]',ST_GeomFromText('POINT(0 0)'),ST_GeomFromText('POINT(-1.5 1e10)'),ST_GeomFromText('LINESTRING(0 0,0 0)'),ST_GeomFromText('POLYGON((0 0,0 1,1 1,0 0))'),ST_GeomFromText('MULTIPOINT(0 0)'),ST_GeomFromText('MULTILINESTRING((0 0,1 1))'),ST_GeomFromText('MULTIPOLYGON(((0 0,0 1,1 1,0 0)))'),ST_GeomFromText('GEOMETRYCOLLECTION EMPTY'),'00000000-0000-0000-0000-000000000000','0.0.0.0','::'),
(NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL)`,
  ],
  teardownSql: () => [`DROP TABLE IF EXISTS ${TABLE}`],
  cases: [
    { column: 'c_tinyint', editor: 'text', display: '12', input: '21' },
    { column: 'c_tinyint_u', editor: 'text', display: '200', input: '201' },
    { column: 'c_smallint', editor: 'text', display: '1234', input: '2345' },
    {
      column: 'c_smallint_u',
      editor: 'text',
      display: '60000',
      input: '60001',
    },
    { column: 'c_mediumint', editor: 'text', display: '1234', input: '-4321' },
    {
      column: 'c_mediumint_u',
      editor: 'text',
      display: '16000000',
      input: '16000001',
    },
    { column: 'c_int', editor: 'text', display: '1234', input: '98765' },
    {
      column: 'c_int_u',
      editor: 'text',
      display: '4000000000',
      input: '4000000001',
    },
    {
      column: 'c_bigint',
      editor: 'text',
      display: '1234567890123',
      input: '9007199254740993',
    },
    { column: 'c_bigint_u', editor: 'text', input: '18446744073709551614' },
    {
      column: 'c_decimal',
      editor: 'text',
      display: '1234.5678',
      input: '1.2345',
    },
    { column: 'c_float', editor: 'text', display: '1.5', input: '2.5' },
    { column: 'c_double', editor: 'text', display: '2.25', input: '3.125' },
    {
      column: 'c_bit',
      editor: 'binary',
      display: 'BINARY - 1 byte',
      copy: '0xaa',
      input: 'f0',
      expected: 'F0',
    },
    { column: 'c_boolean', editor: 'text', display: '1', input: '0' },
    { column: 'c_char', editor: 'text', display: 'abc', input: 'xyz' },
    { column: 'c_varchar', editor: 'text', display: 'hello', input: 'world' },
    { column: 'c_tinytext', editor: 'text', display: 'tiny', input: 'đổi' },
    {
      column: 'c_text',
      editor: 'text',
      edgeEditor: 'large',
      display: 'some text',
      input: 'đổi rồi 🐳',
    },
    { column: 'c_mediumtext', editor: 'text', display: 'medium', input: 'm2' },
    { column: 'c_longtext', editor: 'text', display: 'long', input: 'l2' },
    {
      column: 'c_binary',
      editor: 'binary',
      display: 'BINARY - 8 bytes',
      copy: '0xdeadbeef00000000',
      input: 'cafe',
      expected: 'CAFE000000000000',
    },
    {
      column: 'c_varbinary',
      editor: 'binary',
      display: 'BINARY - 4 bytes',
      copy: '0xdeadbeef',
      input: 'cafe',
      expected: 'CAFE',
    },
    {
      column: 'c_tinyblob',
      editor: 'binary',
      display: 'BINARY - 1 byte',
      copy: '0x01',
      input: '02',
    },
    {
      column: 'c_blob',
      editor: 'binary',
      display: 'BINARY - 4 bytes',
      copy: '0xdeadbeef',
      input: 'cafebabe',
      expected: 'CAFEBABE',
    },
    {
      column: 'c_mediumblob',
      editor: 'binary',
      display: 'BINARY - 2 bytes',
      copy: '0xcafe',
      input: 'beef',
      expected: 'BEEF',
    },
    {
      column: 'c_longblob',
      editor: 'binary',
      display: 'BINARY - 8 bytes',
      copy: '0x89504e470d0a1a0a',
      input: '00ff',
      expected: '00FF',
    },
    { column: 'c_date', editor: 'text', input: '2025-01-02' },
    { column: 'c_time', editor: 'text', input: '01:02:03' },
    { column: 'c_time6', editor: 'text', input: '01:02:03.654321' },
    { column: 'c_datetime', editor: 'text', input: '2025-01-02 03:04:05' },
    {
      column: 'c_datetime6',
      editor: 'text',
      input: '2025-01-02 03:04:05.654321',
    },
    { column: 'c_timestamp', editor: 'text', input: '2025-01-02 03:04:05' },
    {
      column: 'c_timestamp6',
      editor: 'text',
      input: '2025-01-02 03:04:05.654321',
    },
    { column: 'c_year', editor: 'text', input: '2025' },
    { column: 'c_enum', editor: 'text', display: 'happy', input: 'ok' },
    { column: 'c_set', editor: 'text', display: 'a,c', input: 'a,b' },
    {
      column: 'c_json',
      editor: 'text',
      display: '{"a":1,"b":[1,2]}',
      input: '{"z":9}',
    },
    // Known issue, not saved here: Query error! Cannot get geometry object from data you send to the GEOMETRY field
    {
      column: 'c_geometry',
      editor: 'json',
      nullEditor: 'text',
      display: '{ "x": 1, "y": 2 }',
    },
    // Known issue, not saved here: Query error! Cannot get geometry object from data you send to the GEOMETRY field
    {
      column: 'c_point',
      editor: 'json',
      nullEditor: 'text',
      display: '{ "x": 1, "y": 2 }',
    },
    {
      column: 'c_linestring',
      editor: 'json',
      nullEditor: 'text',
      display: '[ { "x": 0, "y": 0 }, { "x": 1, "y": 1 } ]',
    },
    {
      column: 'c_polygon',
      editor: 'json',
      nullEditor: 'text',
      display:
        '[ [ { "x": 0, "y": 0 }, { "x": 1, "y": 0 }, { "x": 1, "y": 1 }, { "x": 0, "y": 0 } ] ]',
    },
    {
      column: 'c_multipoint',
      editor: 'json',
      nullEditor: 'text',
      display: '[ { "x": 0, "y": 0 }, { "x": 1, "y": 1 } ]',
    },
    {
      column: 'c_multilinestring',
      editor: 'json',
      nullEditor: 'text',
      display:
        '[ [ { "x": 0, "y": 0 }, { "x": 1, "y": 1 } ], [ { "x": 2, "y": 2 }, { "x": 3, "y": 3 } ] ]',
    },
    {
      column: 'c_multipolygon',
      editor: 'json',
      nullEditor: 'text',
      display:
        '[ [ [ { "x": 0, "y": 0 }, { "x": 1, "y": 0 }, { "x": 1, "y": 1 }, { "x": 0, "y": 0 } ] ] ]',
    },
    {
      column: 'c_geomcoll',
      editor: 'json',
      nullEditor: 'text',
      display:
        '[ { "x": 1, "y": 1 }, [ { "x": 0, "y": 0 }, { "x": 1, "y": 1 } ] ]',
    },
    {
      column: 'c_uuid',
      editor: 'text',
      display: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      input: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
    },
    {
      column: 'c_inet4',
      editor: 'text',
      display: '192.168.1.10',
      input: '10.1.1.1',
    },
    {
      column: 'c_inet6',
      editor: 'text',
      display: '2001:db8::1',
      input: '2001:db8::2',
    },
  ],
});
