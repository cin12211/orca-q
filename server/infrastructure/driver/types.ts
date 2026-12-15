import { Knex } from 'knex';
import type { Readable } from 'node:stream';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import type {
  IConnectionInitialization,
  InitializationWarning,
} from '~/core/types/entities/connection.entity';

/** Options every SQL adapter constructor accepts. */
export interface DatabaseAdapterOptions {
  initialization?: IConnectionInitialization;
}

export interface RawQueryResult<T = object> {
  rows: T[];
  fields?: any[];
  rowCount?: number;
  command?: string;
}

export interface IDatabaseAdapter {
  readonly knex: Knex;
  readonly dbType: DatabaseClientType;
  readonly connection: string | Knex.Config['connection'];
  /** Ignore-mode failures from the most recent session's Initialization SQL. */
  readonly initializationWarnings: InitializationWarning[];

  rawQuery<T = any>(sql: string, bindings?: any[]): Promise<T[]>;
  rawOut<T = any>(sql: string, bindings?: any[]): Promise<RawQueryResult<T>>;
  streamQuery(
    sql: string,
    bindings?: any[],
    options?: Record<string, any>
  ): AsyncIterable<any> | Readable;
  acquireRawConnection(): Promise<any>;
  releaseRawConnection(connection: any): Promise<void>;
  healthCheck(): Promise<boolean>;
  /**
   * Like healthCheck, but throws the underlying driver error instead of
   * swallowing it — used so connection failures can be reported with detail.
   */
  verifyConnection(): Promise<void>;
  /**
   * Rejects servers older than the minimum version OrcaQ supports for this
   * engine (see `server-version.ts`). A no-op for engines without a minimum.
   */
  assertSupportedServerVersion(): Promise<void>;
  getNativeSql(sql: string, bindings: Knex.RawBinding): Knex.SqlNative;
  destroy(): Promise<void>;
}
