import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import {
  EInitializationErrorMode,
  type IConnectionInitialization,
} from '~/core/types/entities/connection.entity';
import { CockroachAdapter } from '~/server/infrastructure/driver/cockroachdb.adapter';
import { createDatabaseAdapter } from '~/server/infrastructure/driver/factory';
import { ConnectionInitializationError } from '~/server/infrastructure/driver/initialization';
import { MssqlAdapter } from '~/server/infrastructure/driver/mssql.adapter';
import { MysqlAdapter } from '~/server/infrastructure/driver/mysql.adapter';
import { OracleAdapter } from '~/server/infrastructure/driver/oracle.adapter';
import { PostgresAdapter } from '~/server/infrastructure/driver/postgres.adapter';
import { SqliteAdapter } from '~/server/infrastructure/driver/sqlite.adapter';
import type { IDatabaseAdapter } from '~/server/infrastructure/driver/types';

const init = (
  statements: string[],
  onError: EInitializationErrorMode = EInitializationErrorMode.Stop
): IConnectionInitialization => ({
  sql: statements.join(';\n'),
  statements,
  onError,
});

const network = {
  host: 'localhost',
  port: 5432,
  user: 'u',
  password: 'p',
  database: 'db',
};

const poolOf = (adapter: IDatabaseAdapter) =>
  (adapter.knex.client as any).config.pool as {
    afterCreate?: (
      conn: unknown,
      done: (...args: unknown[]) => void
    ) => unknown;
  };

const runAfterCreate = async (adapter: IDatabaseAdapter, conn: unknown) => {
  const done = vi.fn();
  await poolOf(adapter).afterCreate!(conn, done);
  return done;
};

const created: IDatabaseAdapter[] = [];
const track = <T extends IDatabaseAdapter>(adapter: T) => {
  created.push(adapter);
  return adapter;
};

afterEach(async () => {
  await Promise.all(created.splice(0).map(a => a.destroy().catch(() => {})));
});

describe('adapter initialization hooks', () => {
  it('adds no afterCreate hook without initialization', () => {
    expect(
      poolOf(track(new PostgresAdapter(network))).afterCreate
    ).toBeUndefined();
    expect(
      poolOf(track(new MysqlAdapter(network))).afterCreate
    ).toBeUndefined();
  });

  it('postgres runs statements with client.query', async () => {
    const adapter = track(
      new PostgresAdapter(network, 'OrcaQ', DatabaseClientType.POSTGRES, {
        initialization: init(['SET a = 1']),
      })
    );
    const conn = { query: vi.fn().mockResolvedValue({}) };

    const done = await runAfterCreate(adapter, conn);

    expect(conn.query).toHaveBeenCalledWith('SET a = 1');
    expect(done).toHaveBeenCalledWith(null, conn);
  });

  it('cockroachdb forwards initialization to the postgres pool', async () => {
    const adapter = track(
      new CockroachAdapter(network, { initialization: init(['SET a = 1']) })
    );
    const conn = { query: vi.fn().mockResolvedValue({}) };

    await runAfterCreate(adapter, conn);

    expect(conn.query).toHaveBeenCalledWith('SET a = 1');
  });

  it('mysql runs statements with the callback query API', async () => {
    const adapter = track(
      new MysqlAdapter(network, DatabaseClientType.MYSQL, {
        initialization: init(['SET @a = 1']),
      })
    );
    const conn = {
      query: vi.fn((_sql: string, cb: (e: Error | null) => void) => cb(null)),
    };

    const done = await runAfterCreate(adapter, conn);

    expect(conn.query.mock.calls[0][0]).toBe('SET @a = 1');
    expect(done).toHaveBeenCalledWith(null, conn);
  });

  it('sql server runs statements as a tedious batch', async () => {
    const adapter = track(
      new MssqlAdapter(
        { ...network, port: 1433 },
        {
          initialization: init([
            "EXEC sp_set_session_context 'tenant', 'acme'",
          ]),
        }
      )
    );
    const conn = {
      execSqlBatch: vi.fn((request: any) => request.callback(null)),
    };

    const done = await runAfterCreate(adapter, conn);

    expect(conn.execSqlBatch.mock.calls[0][0].sqlTextOrProcedure).toBe(
      "EXEC sp_set_session_context 'tenant', 'acme'"
    );
    expect(done).toHaveBeenCalledWith(null, conn);
  });

  it('oracle runs statements with connection.execute', async () => {
    const adapter = track(
      new OracleAdapter(
        { user: 'u', password: 'p', connectString: 'localhost:1521/XE' },
        { initialization: init(["ALTER SESSION SET TIME_ZONE = 'UTC'"]) }
      )
    );
    const conn = { execute: vi.fn().mockResolvedValue({}) };

    await runAfterCreate(adapter, conn);

    expect(conn.execute).toHaveBeenCalledWith(
      "ALTER SESSION SET TIME_ZONE = 'UTC'"
    );
  });

  it('createDatabaseAdapter forwards initialization', () => {
    const adapter = track(
      createDatabaseAdapter(DatabaseClientType.POSTGRES, network, {
        initialization: init(['SET a = 1']),
      })
    );
    expect(poolOf(adapter).afterCreate).toBeTypeOf('function');
  });

  it('closes a pg session whose initialization failed', async () => {
    const adapter = track(
      new PostgresAdapter(network, 'OrcaQ', DatabaseClientType.POSTGRES, {
        initialization: init(['SELEC 1']),
      })
    );
    const conn = {
      query: vi.fn().mockRejectedValue(new Error('syntax')),
      end: vi.fn().mockResolvedValue(undefined),
    };

    await runAfterCreate(adapter, conn);

    expect(conn.end).toHaveBeenCalled();
  });

  it('destroys a mysql session whose initialization failed', async () => {
    const adapter = track(
      new MysqlAdapter(network, DatabaseClientType.MYSQL, {
        initialization: init(['SELEC 1']),
      })
    );
    const conn = {
      query: vi.fn((_sql: string, cb: (e: Error | null) => void) =>
        cb(new Error('syntax'))
      ),
      destroy: vi.fn(),
    };

    await runAfterCreate(adapter, conn);

    expect(conn.destroy).toHaveBeenCalled();
  });

  it('records ignore-mode warnings on the adapter', async () => {
    const adapter = track(
      new PostgresAdapter(network, 'OrcaQ', DatabaseClientType.POSTGRES, {
        initialization: init(['SELEC 1'], EInitializationErrorMode.Ignore),
      })
    );
    const conn = { query: vi.fn().mockRejectedValue(new Error('syntax')) };

    await runAfterCreate(adapter, conn);

    expect(adapter.initializationWarnings).toEqual([
      { statementIndex: 1, statement: 'SELEC 1', message: 'syntax' },
    ]);
  });
});

describe('sqlite initialization (real driver)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'orcaq-init-sqlite-'));
  const file = join(dir, 'init.sqlite');
  writeFileSync(file, '');

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('runs statements before the first query', async () => {
    const adapter = track(
      new SqliteAdapter(
        { filename: file },
        { initialization: init(['PRAGMA cache_size = -4321']) }
      )
    );

    const [row] = await adapter.rawQuery<{ cache_size: number }>(
      'PRAGMA cache_size'
    );

    expect(row.cache_size).toBe(-4321);
  });

  it('stop mode fails the query with ConnectionInitializationError', async () => {
    const adapter = track(
      new SqliteAdapter(
        { filename: file },
        { initialization: init(['SELEC 1']) }
      )
    );

    await expect(adapter.rawQuery('SELECT 1')).rejects.toMatchObject({
      code: 'ORCAQ_INITIALIZATION_SQL_FAILED',
      statementIndex: 1,
    });
    expect(ConnectionInitializationError).toBeDefined();
  });
});
