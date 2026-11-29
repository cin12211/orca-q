import type {
  DbAgentDialect,
  DbAgentRequestBody,
} from '~/components/modules/agent/types';
import {
  DatabaseClientType,
  SQL_DATABASE_CLIENT_TYPES,
} from '~/core/constants/database-client-type';
import { getConnectionFamily } from '~/server/infrastructure/mcp/mcp-server';

/** The connection's client type: `dbType` (legacy) or `type` from its params. */
export function resolveRequestClientType(
  body: Pick<DbAgentRequestBody, 'dbType' | 'type' | 'connection'>
): DatabaseClientType | undefined {
  return (body.dbType ?? body.type ?? body.connection?.type) as
    | DatabaseClientType
    | undefined;
}

/** `sql`, `redis`, `mongodb`, `rabbitmq`, `kafka`, or `sql` when unknown. */
export function resolveRequestFamily(
  body: Pick<DbAgentRequestBody, 'dbType' | 'type' | 'connection'>
): string {
  const type = resolveRequestClientType(body);
  return (type && getConnectionFamily(type)) || 'sql';
}

export function resolveSqlClientType(
  body: Pick<DbAgentRequestBody, 'dbType' | 'type' | 'connection'>
): DatabaseClientType {
  const type = resolveRequestClientType(body);
  if (type === DatabaseClientType.MYSQL2) return DatabaseClientType.MYSQL;
  if (type === DatabaseClientType.BETTER_SQLITE3)
    return DatabaseClientType.SQLITE3;
  return type &&
    (SQL_DATABASE_CLIENT_TYPES as readonly DatabaseClientType[]).includes(type)
    ? type
    : DatabaseClientType.POSTGRES;
}

export function resolveSqlDialect(
  body: Pick<DbAgentRequestBody, 'dialect' | 'dbType' | 'type' | 'connection'>
): DbAgentDialect {
  if (body.dialect) return body.dialect;

  switch (resolveSqlClientType(body)) {
    case DatabaseClientType.MYSQL:
    case DatabaseClientType.MARIADB:
      return 'mysql';
    case DatabaseClientType.ORACLE:
      return 'oracle';
    case DatabaseClientType.SQLITE3:
      return 'sqlite';
    case DatabaseClientType.MSSQL:
      return 'mssql';
    case DatabaseClientType.DUCKDB:
      return 'duckdb';
    default:
      return 'postgresql';
  }
}
