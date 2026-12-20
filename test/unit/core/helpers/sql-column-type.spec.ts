import { describe, expect, it } from 'vitest';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import { isBinaryColumnType } from '~/core/helpers/sql-column-type';

describe('isBinaryColumnType', () => {
  it.each([
    'bytea',
    'BLOB',
    'tinyblob',
    'mediumblob',
    'longblob',
    'binary(16)',
    'VARBINARY(255)',
    'varbinary(max)',
    'raw',
    'RAW(2000)',
    'long raw',
    'image',
    ' blob ',
  ])('%s is binary', type => {
    expect(isBinaryColumnType(type)).toBe(true);
  });

  it.each(['text', 'varchar(255)', 'json', 'bytea[]', '_bytea', 'bit', ''])(
    '%s is not binary',
    type => {
      expect(isBinaryColumnType(type)).toBe(false);
    }
  );

  describe('BIT', () => {
    it.each([
      DatabaseClientType.MYSQL,
      DatabaseClientType.MYSQL2,
      DatabaseClientType.MARIADB,
    ])('is binary on %s, whose driver returns it as bytes', dbType => {
      expect(isBinaryColumnType('bit(8)', dbType)).toBe(true);
      expect(isBinaryColumnType('BIT', dbType)).toBe(true);
    });

    it.each([
      DatabaseClientType.POSTGRES,
      DatabaseClientType.COCKROACHDB,
      DatabaseClientType.MSSQL,
      DatabaseClientType.DUCKDB,
      undefined,
    ])('is not binary on %s', dbType => {
      expect(isBinaryColumnType('bit(8)', dbType)).toBe(false);
    });

    it('leaves other types alone whatever the engine', () => {
      expect(
        isBinaryColumnType('varbinary(16)', DatabaseClientType.MYSQL)
      ).toBe(true);
      expect(isBinaryColumnType('bit varying', DatabaseClientType.MYSQL)).toBe(
        false
      );
    });
  });
});
