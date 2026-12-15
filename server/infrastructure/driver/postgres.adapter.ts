import knex, { type Knex } from 'knex';
import type { Readable } from 'node:stream';
import pg from 'pg';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import { BaseDatabaseAdapter, type InitializationState } from './base.adapter';
import { withInitializationPool } from './initialization';
import type { DatabaseAdapterOptions, RawQueryResult } from './types';

// Disable pg's automatic type conversions for temporal and precision-sensitive types.
const RAW = (val: string) => val;

const TEMPORAL_OIDS = [
  1082, // date
  1083, // time
  1114, // timestamp
  1184, // timestamptz
  1266, // timetz
  1182, // date[]
  1183, // time[]
  1115, // timestamp[]
  1185, // timestamptz[]
  1270, // timetz[]
] as const;

// pg decodes these into objects (`{ x, y }`, `{ hours, minutes }`), which the
// grid can only edit as JSON, and Postgres rejects JSON text for them. Keep
// Postgres' own text form, which it accepts back on save.
const OBJECT_DECODED_OIDS = [
  600, // point
  718, // circle
  1186, // interval
  1017, // point[]
  719, // circle[]
  1187, // interval[]
] as const;

// const PRECISION_OIDS = [
//   1700, // numeric
//   1231, // numeric[]
//   20, // int8 (bigint)
//   1016, // int8[] (bigint[])
// ] as const;

[
  ...TEMPORAL_OIDS,
  ...OBJECT_DECODED_OIDS,
  //...PRECISION_OIDS
].forEach(oid =>
  pg.types.setTypeParser(
    oid as Parameters<typeof pg.types.setTypeParser>[0],
    RAW
  )
);

export class PostgresAdapter extends BaseDatabaseAdapter {
  constructor(
    connection: string | Knex.Config['connection'],
    applicationName: string = 'OrcaQ',
    // Postgres-compatible engines (CockroachDB) reuse this adapter with their
    // own knex client, which shares the `pg` driver and result shape.
    dbType: DatabaseClientType = DatabaseClientType.POSTGRES,
    options: DatabaseAdapterOptions = {}
  ) {
    const initializationState: InitializationState = { warnings: [] };
    let connectionConfig: string | Knex.Config['connection'] = connection;

    if (typeof connectionConfig === 'string') {
      const url = new URL(connectionConfig);
      url.searchParams.set('application_name', applicationName);
      connectionConfig = url.toString();
    } else if (
      typeof connectionConfig === 'object' &&
      connectionConfig !== null
    ) {
      connectionConfig = {
        ...(connectionConfig as object),
        application_name: applicationName,
      };
    }

    const knexInstance = knex({
      client: dbType,
      connection: connectionConfig,
      pool: withInitializationPool(
        {
          min: 1,
          max: 10,
          idleTimeoutMillis: 5 * 60 * 1000,
        },
        options.initialization,
        (client: pg.Client, sql) => client.query(sql),
        warnings => {
          initializationState.warnings = warnings;
        },
        (client: pg.Client) => client.end()
      ),
      useNullAsDefault: true,
      log: {
        warn(message) {
          console.warn('[PostgresAdapter]', message);
        },
        error(message) {
          console.error('[PostgresAdapter]', message);
        },
        deprecate(message) {
          console.warn('[PostgresAdapter] Deprecation:', message);
        },
        debug(message) {
          console.debug('[PostgresAdapter]', message);
        },
      },
    });

    super(dbType, connection, knexInstance);
    this.initializationState = initializationState;
  }

  protected async _rawQuery<T = any>(
    sql: string,
    bindings: any[]
  ): Promise<T[]> {
    const result = await this.knex.raw(sql, bindings);
    return result.rows || [];
  }

  protected async _rawOut<T = any>(
    sql: string,
    bindings: any[]
  ): Promise<RawQueryResult<T>> {
    const result = await this.knex
      .raw(sql, bindings)
      .options({ rowMode: 'array' });
    return {
      rows: result.rows || [],
      fields: result.fields || [],
      rowCount: result.rowCount || 0,
      command: result.command || '',
    };
  }

  protected _streamQuery(
    sql: string,
    bindings: any[],
    options: Record<string, any>
  ): Readable {
    // Knex's .stream() method returns a readable stream.
    // For pg, we can pass options which are passed to pg-query-stream.
    return this.knex.raw(sql, bindings).stream(options) as unknown as Readable;
  }

  protected _getNativeSql(
    sql: string,
    bindings: Knex.RawBinding
  ): Knex.SqlNative {
    return this.knex.raw(sql, bindings).toSQL().toNative();
  }
}
