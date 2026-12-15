import { $fetch, setup } from '@nuxt/test-utils/e2e';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pgConfig, pgStringBody } from '../support/pg-connection';

// The fixture user is a superuser, which bypasses RLS even with FORCE ROW
// LEVEL SECURITY, so the init SQL switches to a plain role first.
const ROLE = 'orcaq_rls_reader';
const TABLE = 'orcaq_rls_items';

const tenantInit = (tenant: string, onError = 'stop') => ({
  sql: `SET ROLE ${ROLE};\nSET app.tenant_id = '${tenant}';`,
  onError,
});

const run = (query: string, initialization?: unknown) =>
  $fetch<{ result: Record<string, unknown>[] }>('/api/query/execute', {
    method: 'POST',
    body: { ...pgStringBody(), query, initialization },
  });

const tenantsOf = (rows: Record<string, unknown>[]) =>
  [...new Set(rows.map(r => r.tenant))].sort();

const errorText = (error: any) =>
  String(error?.data?.message ?? error?.statusMessage ?? error?.message ?? '');

describe('Initialization SQL — PostgreSQL RLS', async () => {
  await setup();

  beforeAll(async () => {
    await run(`DROP TABLE IF EXISTS ${TABLE}`);
    await run(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${ROLE}') THEN
        CREATE ROLE ${ROLE} NOLOGIN;
      END IF;
    END $$`);
    await run(`CREATE TABLE ${TABLE} (tenant text NOT NULL, v int NOT NULL)`);
    await run(
      `INSERT INTO ${TABLE} VALUES ('acme', 1), ('acme', 2), ('globex', 3)`
    );
    await run(`ALTER TABLE ${TABLE} ENABLE ROW LEVEL SECURITY`);
    await run(`ALTER TABLE ${TABLE} FORCE ROW LEVEL SECURITY`);
    await run(
      `CREATE POLICY tenant_only ON ${TABLE} USING (tenant = current_setting('app.tenant_id', true))`
    );
    await run(`GRANT SELECT ON ${TABLE} TO ${ROLE}`);
  });

  // The Nuxt test server is already closed when afterAll runs, so clean up
  // through a direct client instead of the API.
  afterAll(async () => {
    const client = new pg.Client({ connectionString: pgConfig.url });
    await client.connect();
    try {
      await client.query(`DROP TABLE IF EXISTS ${TABLE}`);
      await client.query(`DROP ROLE IF EXISTS ${ROLE}`);
    } finally {
      await client.end();
    }
  });

  it('filters rows by tenant from initialization SQL', async () => {
    const res = await run(`SELECT tenant, v FROM ${TABLE}`, tenantInit('acme'));

    expect(tenantsOf(res.result)).toEqual(['acme']);
    expect(res.result).toHaveLength(2);
  });

  it('different init SQL does not share sessions', async () => {
    const globex = await run(
      `SELECT tenant FROM ${TABLE}`,
      tenantInit('globex')
    );
    const acme = await run(`SELECT tenant FROM ${TABLE}`, tenantInit('acme'));
    const globexAgain = await run(
      `SELECT tenant FROM ${TABLE}`,
      tenantInit('globex')
    );

    expect(tenantsOf(globex.result)).toEqual(['globex']);
    expect(tenantsOf(acme.result)).toEqual(['acme']);
    expect(tenantsOf(globexAgain.result)).toEqual(['globex']);
  });

  it('runs before metadata requests too', async () => {
    const res = await run(
      `SELECT current_setting('app.tenant_id', true) AS tenant, current_user AS who`,
      tenantInit('acme')
    );

    expect(res.result[0]).toMatchObject({ tenant: 'acme', who: ROLE });
  });

  it('stop mode fails fast with the driver message', async () => {
    const started = Date.now();
    let caught: unknown;

    try {
      await run('SELECT 1', {
        sql: 'SELEC 1',
        onError: 'stop',
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeDefined();
    expect(errorText(caught)).toContain('Initialization SQL failed:');
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it('ignore mode still runs queries when the block fails', async () => {
    // The whole block runs as one: a failure stops the rest of it, so the
    // session keeps the fixture's superuser role and sees every tenant.
    const res = await run(`SELECT tenant FROM ${TABLE}`, {
      sql: `SELEC 1;\nSET ROLE ${ROLE};`,
      onError: 'ignore',
    });

    expect(tenantsOf(res.result)).toEqual(['acme', 'globex']);
  });

  it('health check reports ignore-mode warnings', async () => {
    const res = await $fetch<{
      isConnectedSuccess: boolean;
      initializationWarnings?: { message: string }[];
    }>('/api/managment-connection/health-check', {
      method: 'POST',
      body: {
        type: 'postgres',
        method: 'string',
        stringConnection: pgStringBody().dbConnectionString,
        initialization: {
          sql: 'SELEC 1',
          onError: 'ignore',
        },
      },
    });

    expect(res.isConnectedSuccess).toBe(true);
    expect(res.initializationWarnings?.[0]?.message).toMatch(/syntax error/);
  });

  it('health check fails with the driver message in stop mode', async () => {
    const res = await $fetch<{ isConnectedSuccess: boolean; message?: string }>(
      '/api/managment-connection/health-check',
      {
        method: 'POST',
        body: {
          type: 'postgres',
          method: 'string',
          stringConnection: pgStringBody().dbConnectionString,
          initialization: {
            sql: 'SELEC 1',
            onError: 'stop',
          },
        },
      }
    );

    expect(res.isConnectedSuccess).toBe(false);
    expect(res.message).toContain('Initialization SQL failed:');
  });
});
