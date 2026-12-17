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
import {
  MysqlAdapter,
  withMultipleStatements,
} from '~/server/infrastructure/driver/mysql.adapter';
import {
  ORACLE_SET_SESSION_DATE_FORMATS_SQL,
  OracleAdapter,
  toOracleInitializationSql,
} from '~/server/infrastructure/driver/oracle.adapter';
import { PostgresAdapter } from '~/server/infrastructure/driver/postgres.adapter';
import { SqliteAdapter } from '~/server/infrastructure/driver/sqlite.adapter';
import type { IDatabaseAdapter } from '~/server/infrastructure/driver/types';

const init = (
  sql: string,
  onError: EInitializationErrorMode = EInitializationErrorMode.Stop
): IConnectionInitialization => ({ sql, onError });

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

  it('postgres runs the block with client.query', async () => {
    const adapter = track(
      new PostgresAdapter(network, 'OrcaQ', DatabaseClientType.POSTGRES, {
        initialization: init('SET a = 1'),
      })
    );
    const conn = { query: vi.fn().mockResolvedValue({}) };

    const done = await runAfterCreate(adapter, conn);

    expect(conn.query).toHaveBeenCalledWith('SET a = 1');
    expect(done).toHaveBeenCalledWith(null, conn);
  });

  it('cockroachdb forwards initialization to the postgres pool', async () => {
    const adapter = track(
      new CockroachAdapter(network, { initialization: init('SET a = 1') })
    );
    const conn = { query: vi.fn().mockResolvedValue({}) };

    await runAfterCreate(adapter, conn);

    expect(conn.query).toHaveBeenCalledWith('SET a = 1');
  });

  it('mysql runs the block with the callback query API', async () => {
    const adapter = track(
      new MysqlAdapter(network, DatabaseClientType.MYSQL, {
        initialization: init('SET @a = 1'),
      })
    );
    const conn = {
      query: vi.fn((_sql: string, cb: (e: Error | null) => void) => cb(null)),
    };

    const done = await runAfterCreate(adapter, conn);

    expect(conn.query.mock.calls[0][0]).toBe('SET @a = 1');
    expect(done).toHaveBeenCalledWith(null, conn);
  });

  it('sql server runs the block as a tedious batch', async () => {
    const adapter = track(
      new MssqlAdapter(
        { ...network, port: 1433 },
        {
          initialization: init("EXEC sp_set_session_context 'tenant', 'acme'"),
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

  it('oracle runs the block with connection.execute', async () => {
    const adapter = track(
      new OracleAdapter(
        { user: 'u', password: 'p', connectString: 'localhost:1521/XE' },
        { initialization: init("ALTER SESSION SET TIME_ZONE = 'UTC'") }
      )
    );
    const conn = { execute: vi.fn().mockResolvedValue({}) };

    const done = await runAfterCreate(adapter, conn);

    // Session date formats first, then the user's block, so the user's own
    // ALTER SESSION wins.
    expect(conn.execute.mock.calls.map(([sql]) => sql)).toEqual([
      ORACLE_SET_SESSION_DATE_FORMATS_SQL,
      "ALTER SESSION SET TIME_ZONE = 'UTC'",
    ]);
    expect(done).toHaveBeenCalledWith(null, conn);
  });

  it('oracle skips the initialization when the date formats fail', async () => {
    const adapter = track(
      new OracleAdapter(
        { user: 'u', password: 'p', connectString: 'localhost:1521/XE' },
        { initialization: init("ALTER SESSION SET TIME_ZONE = 'UTC'") }
      )
    );
    const error = new Error('ORA-00922');
    const conn = { execute: vi.fn().mockRejectedValue(error) };

    const done = await runAfterCreate(adapter, conn);

    expect(conn.execute).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith(error, conn);
  });

  it('createDatabaseAdapter forwards initialization', () => {
    const adapter = track(
      createDatabaseAdapter(DatabaseClientType.POSTGRES, network, {
        initialization: init('SET a = 1'),
      })
    );
    expect(poolOf(adapter).afterCreate).toBeTypeOf('function');
  });

  it('closes a pg session whose initialization failed', async () => {
    const adapter = track(
      new PostgresAdapter(network, 'OrcaQ', DatabaseClientType.POSTGRES, {
        initialization: init('SELEC 1'),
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
        initialization: init('SELEC 1'),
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
        initialization: init('SELEC 1', EInitializationErrorMode.Ignore),
      })
    );
    const conn = { query: vi.fn().mockRejectedValue(new Error('syntax')) };

    await runAfterCreate(adapter, conn);

    expect(adapter.initializationWarnings).toEqual([{ message: 'syntax' }]);
  });
});

describe('sqlite initialization (real driver)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'orcaq-init-sqlite-'));
  const file = join(dir, 'init.sqlite');
  writeFileSync(file, '');

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('runs the block before the first query', async () => {
    const adapter = track(
      new SqliteAdapter(
        { filename: file },
        { initialization: init('PRAGMA cache_size = -4321') }
      )
    );

    const [row] = await adapter.rawQuery<{ cache_size: number }>(
      'PRAGMA cache_size'
    );

    expect(row.cache_size).toBe(-4321);
  });

  it('stop mode fails the query with ConnectionInitializationError', async () => {
    const adapter = track(
      new SqliteAdapter({ filename: file }, { initialization: init('SELEC 1') })
    );

    await expect(adapter.rawQuery('SELECT 1')).rejects.toMatchObject({
      code: 'ORCAQ_INITIALIZATION_SQL_FAILED',
    });
    expect(ConnectionInitializationError).toBeDefined();
  });
});

describe('driver-specific block handling', () => {
  const connectionOf = (adapter: IDatabaseAdapter) =>
    (adapter.knex.client as any).config.connection;

  it('mysql opens sessions with multipleStatements only when init sql is set', () => {
    expect(
      connectionOf(track(new MysqlAdapter(network))).multipleStatements
    ).toBeUndefined();
    expect(
      connectionOf(
        track(
          new MysqlAdapter(network, DatabaseClientType.MYSQL, {
            initialization: init('SET @a = 1; SET @b = 2'),
          })
        )
      ).multipleStatements
    ).toBe(true);
  });

  it('withMultipleStatements adds the flag to a connection url', () => {
    expect(
      withMultipleStatements('mysql://u:p@localhost:3306/db?ssl=false')
    ).toBe('mysql://u:p@localhost:3306/db?ssl=false&multipleStatements=true');
  });

  it('oracle keeps a PL/SQL block and strips the semicolon of plain sql', () => {
    expect(toOracleInitializationSql('BEGIN NULL; END;')).toBe(
      'BEGIN NULL; END;'
    );
    expect(
      toOracleInitializationSql("ALTER SESSION SET TIME_ZONE = 'UTC';\n")
    ).toBe("ALTER SESSION SET TIME_ZONE = 'UTC'");
  });

  it('sqlite runs a multi-statement block on one session', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orcaq-init-block-'));
    const file = join(dir, 'block.sqlite');
    writeFileSync(file, '');
    try {
      const adapter = track(
        new SqliteAdapter(
          { filename: file },
          {
            initialization: init(
              'PRAGMA cache_size = -1234;\nCREATE TEMP TABLE init_marker (v INTEGER);\nINSERT INTO init_marker VALUES (7);'
            ),
          }
        )
      );

      const [row] = await adapter.rawQuery<{ v: number }>(
        'SELECT v FROM init_marker'
      );
      expect(row.v).toBe(7);
      await adapter.destroy();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
