import knex, { type Knex } from 'knex';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import {
  EConnectionMethod,
  EInitializationErrorMode,
  type Connection,
} from '~/core/types/entities/connection.entity';
import { up as v005 } from '~/electron/persist/migration/versions/v005-add-connection-initialization';

vi.mock('~/electron/persist/knex-db', () => ({ getKnex: () => ({}) }));

const { connectionSQLiteStorage } = await import(
  '~/electron/persist/entities/ConnectionSQLiteStorage'
);

const baseConnection: Connection = {
  id: 'c1',
  workspaceId: 'w1',
  name: 'pg',
  type: DatabaseClientType.POSTGRES,
  method: EConnectionMethod.FORM,
  host: 'localhost',
  createdAt: '2026-12-02T00:00:00.000Z',
};

describe('ConnectionSQLiteStorage initialization', () => {
  it('round-trips initialization', () => {
    const connection: Connection = {
      ...baseConnection,
      initialization: {
        sql: "SET app.tenant_id = 'acme';",
        statements: ["SET app.tenant_id = 'acme'"],
        onError: EInitializationErrorMode.Ignore,
      },
    };

    const row = connectionSQLiteStorage.toRow(connection);

    expect(typeof row.initialization).toBe('string');
    expect(connectionSQLiteStorage.fromRow(row).initialization).toEqual(
      connection.initialization
    );
  });

  it('stores null when there is no initialization', () => {
    expect(
      connectionSQLiteStorage.toRow(baseConnection).initialization
    ).toBeNull();
  });

  it('reads rows without initialization column value', () => {
    const row = {
      ...connectionSQLiteStorage.toRow(baseConnection),
      initialization: null,
    };

    expect(connectionSQLiteStorage.fromRow(row).initialization).toBeUndefined();
  });
});

describe('v005 add connection initialization', () => {
  let db: Knex | undefined;

  afterEach(async () => {
    await db?.destroy();
    db = undefined;
  });

  it('adds the column and is idempotent', async () => {
    db = knex({
      client: 'sqlite3',
      connection: { filename: ':memory:' },
      useNullAsDefault: true,
    });
    await db.schema.createTable('connections', t => {
      t.text('id').primary();
    });

    await v005(db);
    await v005(db);

    expect(await db.schema.hasColumn('connections', 'initialization')).toBe(
      true
    );
  });
});
