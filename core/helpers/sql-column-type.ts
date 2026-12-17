import { DatabaseClientType } from '~/core/constants/database-client-type';

/**
 * Column type detection helpers — moved from quick-query/utils to be
 * reusable across modules (raw-query, etc.).
 */

export const isJsonColumnType = (type: string) =>
  ['object', 'json', 'jsonb'].includes(type.trim().toLowerCase());

export const isArrayColumnType = (type: string) => type.trim().endsWith('[]');

export const isStructuredColumnType = (type: string) =>
  isJsonColumnType(type) || isArrayColumnType(type);

/**
 * Declared binary column types across supported databases (Postgres `bytea`,
 * MySQL/MariaDB/SQLite blobs and (var)binary, Oracle raw, MSSQL image).
 */
const BINARY_COLUMN_TYPES = new Set([
  'bytea',
  'blob',
  'tinyblob',
  'mediumblob',
  'longblob',
  'binary',
  'varbinary',
  'raw',
  'long raw',
  'image',
]);

/** Engines whose driver returns `BIT(n)` as bytes (a Buffer). */
const BIT_AS_BINARY_DB_TYPES = new Set<string>([
  DatabaseClientType.MYSQL,
  DatabaseClientType.MYSQL2,
  DatabaseClientType.MARIADB,
]);

/**
 * True for a binary column, whatever its length / modifiers
 * (`varbinary(16)`, `BLOB`, `varbinary(max)`). Needed for NULL cells, which
 * carry no Buffer value to tell they hold bytes.
 *
 * `bit` counts only for MySQL / MariaDB, whose driver returns it as bytes;
 * Postgres and CockroachDB `bit` values are `0`/`1` text.
 */
export const isBinaryColumnType = (type: string, dbType?: string) => {
  const baseType = type
    .trim()
    .toLowerCase()
    .replace(/\s*\(.*\)$/, '');

  if (baseType === 'bit') {
    return !!dbType && BIT_AS_BINARY_DB_TYPES.has(dbType);
  }

  return BINARY_COLUMN_TYPES.has(baseType);
};
