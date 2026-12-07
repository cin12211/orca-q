# Connection Initialization SQL Implementation Plan

> **Revision (2026-12-03):** after code review the statement split was dropped. `IConnectionInitialization` is now `{ sql, onError }` and the server sends `sql` to the driver as one block, exactly as typed (MySQL/MariaDB sessions get `multipleStatements`; Oracle needs one statement or one `BEGIN … END;` block). Warnings are `{ message }`. Sections below that mention `statements`, `splitSqlStatements` or statement indexes describe the first version.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a saved SQL connection carry an Initialization SQL block that OrcaQ runs on every new database session before metadata loading and user queries, with Stop/Ignore error modes and no context leakage between connections.

**Architecture:** The frontend splits the user's SQL into statements on save (lang-sql parser) and sends `initialization` with every request like `ssh`/`ssl`. On the server, each adapter runs the statements in knex `pool.afterCreate` (DuckDB: in `openConnection`). `getDatabaseSource` adds a hash of the init config to the adapter cache key and verifies one session eagerly so failures surface fast.

**Tech Stack:** Nuxt 3, Vue 3 `<script setup lang="ts">`, knex/tarn, pg, mysql, tedious, oracledb, sqlite3, @duckdb/node-api, @codemirror/lang-sql, Vitest, Electron SQLite persistence.

**Spec:** `docs/superpowers/specs/2026-12-02-connection-initialization-sql-design.md`

## Global Constraints

- Branch `feat/connection-init-sql`. Version `1.1.18` → `1.1.19`; release note `docs/release-notes/v1.1.19.md`.
- **Do not run `git add` / `git commit` / `git mv`** — the user owns staging. Each task ends with a checkpoint instead of a commit.
- Every task must leave `bun run typecheck` and `bun test:unit` green (CLAUDE.md rule).
- Field name on `Connection`: `initialization?: IConnectionInitialization` (`{ sql: string; statements: string[]; onError: EInitializationErrorMode }`), enum values `'stop'` | `'ignore'`, default `Stop`.
- Empty / whitespace / comment-only SQL ⇒ `initialization` is `undefined` (feature off, cache key unchanged).
- Supported: postgres, cockroachdb, mysql, mariadb, mssql, oracledb, sqlite3 (file), duckdb. Not supported: D1, Turso (managed SQLite), redis, mongodb, rabbitmq, kafka — UI hidden, server ignores.
- Init SQL is trusted as written: not passed through the MCP SQL guard; runs for read-only MCP sessions. Skipped in the DuckDB MCP sandbox.
- No variables/placeholders, no re-apply per query, no `DELIMITER`/`GO` support.
- Error copy (exact): `Initialization SQL failed at statement {n} of {total}: {driver message}`.
- UI copy (exact): section title `Initialization SQL`; help `Runs on every new session before OrcaQ loads metadata or runs queries.`; radio labels `Stop and fail the connection` / `Ignore and continue`; counter `{n} statement(s)`.
- Icons: Hugeicons only, verified in `node_modules/@iconify-json/hugeicons/icons.json`.

## Review Focus

1. A statement containing `;` inside a string literal or a Postgres `$$ … $$` body must stay one statement (Task 1 test `keeps semicolons inside strings and dollar quotes`).
2. Editing the init SQL of a connection that already has a cached pool must take effect on the next request, never reusing the old pool (Task 4 test `uses a new adapter when initialization changes`).
3. Stop-mode failure must reject fast (no pool-timeout hang) and must not cache the broken adapter, so a fixed config works on retry (Task 4 test `does not cache an adapter whose initialization fails`; Task 8 timing assertion < 5 s).
4. Comment-only init SQL (`-- todo`) must behave as no init SQL (Task 1 test `drops comment-only fragments`; Task 7 test `saves undefined when sql has no statements`).
5. Desktop connections saved before this release must load after the `v005` migration with `initialization` undefined (Task 6 test `reads rows without initialization column value`).

---

### Task 1: Data model + statement splitter

**Files:**

- Modify: `core/types/entities/connection.entity.ts` (add enum + interface + `Connection.initialization`)
- Create: `components/base/code-editor/utils/splitSqlStatements.ts` (export from the utils barrel)
- Test: `test/unit/components/base/code-editor/splitSqlStatements.spec.ts`

**Interfaces:**

- Produces: `enum EInitializationErrorMode { Stop = 'stop', Ignore = 'ignore' }`, `interface IConnectionInitialization { sql: string; statements: string[]; onError: EInitializationErrorMode }`, `splitSqlStatements(sql: string, dbType?: DatabaseClientType): string[]`, `buildConnectionInitialization(sql: string, onError: EInitializationErrorMode, dbType?: DatabaseClientType): IConnectionInitialization | undefined`.

- [ ] **Step 1: Write failing tests**

```ts
describe('splitSqlStatements', () => {
  it('splits on semicolons and trims', () => {
    expect(
      splitSqlStatements(
        "SET app.user_id = '42';\n SET app.tenant_id = 'acme';",
        DatabaseClientType.POSTGRES
      )
    ).toEqual(["SET app.user_id = '42'", "SET app.tenant_id = 'acme'"]);
  });
  it('keeps semicolons inside strings and dollar quotes', () => {
    const sql = "SELECT 'a;b';\nDO $$ BEGIN PERFORM 1; END $$;";
    expect(splitSqlStatements(sql, DatabaseClientType.POSTGRES)).toEqual([
      "SELECT 'a;b'",
      'DO $$ BEGIN PERFORM 1; END $$',
    ]);
  });
  it('drops comment-only fragments', () => {
    expect(
      splitSqlStatements('-- todo\n/* x */', DatabaseClientType.POSTGRES)
    ).toEqual([]);
  });
  it('accepts a last statement without semicolon', () => {
    expect(
      splitSqlStatements('SET NAMES utf8mb4', DatabaseClientType.MYSQL)
    ).toEqual(['SET NAMES utf8mb4']);
  });
});
describe('buildConnectionInitialization', () => {
  it('returns undefined for blank or comment-only sql', () => {
    expect(
      buildConnectionInitialization('  -- x ', EInitializationErrorMode.Stop)
    ).toBeUndefined();
  });
  it('keeps raw sql, statements and mode', () => {
    expect(
      buildConnectionInitialization(
        'SET a = 1; SET b = 2',
        EInitializationErrorMode.Ignore,
        DatabaseClientType.POSTGRES
      )
    ).toEqual({
      sql: 'SET a = 1; SET b = 2',
      statements: ['SET a = 1', 'SET b = 2'],
      onError: 'ignore',
    });
  });
});
```

- [ ] **Step 2: Run** `bunx vitest run test/unit/components/base/code-editor/splitSqlStatements.spec.ts` — Expected: FAIL (module not found).

- [ ] **Step 3: Implement** in `splitSqlStatements.ts`: parse with `resolveParserDialect(dbType).language.parser.parse(sql)` (from `../states/sqlParserConfig`), walk top-level children, take each `Statement` node's text, strip a trailing `;`, trim, drop fragments that are empty after removing `--`/`/* */`/`#` comments. `buildConnectionInitialization` returns `undefined` when the split is empty.

- [ ] **Step 4: Run** the same command — Expected: PASS. Then `bun run typecheck` — Expected: no errors.

- [ ] **Step 5: Checkpoint** — list changed files for the user; no git staging.

---

### Task 2: Server initialization runner + error mapping

**Files:**

- Create: `server/infrastructure/driver/initialization.ts`
- Modify: `server/infrastructure/driver/connection-error.ts` (map the new error in `normalizeConnectionError`)
- Modify: `server/infrastructure/driver/index.ts` (export)
- Test: `test/unit/server/infrastructure/driver/initialization.spec.ts`, extend `test/unit/server/infrastructure/driver/connection-error.spec.ts`

**Interfaces:**

- Consumes: `IConnectionInitialization`, `EInitializationErrorMode` (Task 1).
- Produces:

  - `class ConnectionInitializationError extends Error { statementIndex: number; total: number; statement: string; cause: unknown }` — `message` is the exact copy from Global Constraints.
  - `interface InitializationWarning { statementIndex: number; statement: string; message: string }`
  - `runInitialization(init: IConnectionInitialization | undefined, execute: (sql: string) => Promise<unknown>): Promise<InitializationWarning[]>`
  - `initializationCacheKeyPart(init?: IConnectionInitialization): string` — `''` when undefined, else `#init:` + sha256 hex of `onError + '\0' + statements.join('\0')`.
  - `withInitializationPool(pool: Knex.PoolConfig, init: IConnectionInitialization | undefined, execute: (conn: any, sql: string) => Promise<unknown>, onWarnings: (w: InitializationWarning[]) => void): Knex.PoolConfig` — returns `pool` unchanged when `init` is undefined, otherwise adds `afterCreate(conn, done)` that runs `runInitialization` and calls `done(err ?? null, conn)`.

- [ ] **Step 1: Write failing tests**

```ts
it('runs statements in order', async () => {
  const seen: string[] = [];
  await runInitialization(init(['A', 'B']), async s => {
    seen.push(s);
  });
  expect(seen).toEqual(['A', 'B']);
});
it('stop mode throws ConnectionInitializationError with 1-based index and skips the rest', async () => {
  const seen: string[] = [];
  await expect(
    runInitialization(init(['A', 'B', 'C']), async s => {
      seen.push(s);
      if (s === 'B') throw new Error('boom');
    })
  ).rejects.toMatchObject({
    statementIndex: 2,
    total: 3,
    message: 'Initialization SQL failed at statement 2 of 3: boom',
  });
  expect(seen).toEqual(['A', 'B']);
});
it('ignore mode continues and returns warnings', async () => {
  const w = await runInitialization(init(['A', 'B'], 'ignore'), async s => {
    if (s === 'A') throw new Error('nope');
  });
  expect(w).toEqual([{ statementIndex: 1, statement: 'A', message: 'nope' }]);
});
it('cache key part is empty without init and changes with statements or mode', () => {
  expect(initializationCacheKeyPart(undefined)).toBe('');
  expect(initializationCacheKeyPart(init(['A']))).not.toBe(
    initializationCacheKeyPart(init(['B']))
  );
  expect(initializationCacheKeyPart(init(['A']))).not.toBe(
    initializationCacheKeyPart(init(['A'], 'ignore'))
  );
});
it('afterCreate passes the error to done in stop mode', async () => {
  const pool = withInitializationPool(
    { min: 1, max: 1 },
    init(['A']),
    async () => {
      throw new Error('x');
    },
    () => {}
  );
  const done = vi.fn();
  await pool.afterCreate!({}, done);
  expect(done.mock.calls[0][0]).toBeInstanceOf(ConnectionInitializationError);
});
// connection-error.spec.ts
it('maps ConnectionInitializationError to its own message', () => {
  const r = normalizeConnectionError(
    new ConnectionInitializationError(/* index 1 of 2, 'SET x', new Error('bad') */),
    { type: DatabaseClientType.POSTGRES }
  );
  expect(r.message ?? r.errorMessage).toContain(
    'Initialization SQL failed at statement 1 of 2: bad'
  );
});
```

(`init(statements, mode = 'stop')` is a local test factory. Match the property name `normalizeConnectionError` already returns.)

- [ ] **Step 2: Run** `bunx vitest run test/unit/server/infrastructure/driver/initialization.spec.ts test/unit/server/infrastructure/driver/connection-error.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** per Interfaces. Hash with `node:crypto` `createHash('sha256')`. Truncate `statement` in the error to 200 chars. In `normalizeConnectionError`, check `instanceof ConnectionInitializationError` first and return its message verbatim (no SSL/SSH hint).
- [ ] **Step 4: Run** the same command — Expected: PASS; `bun run typecheck` clean.
- [ ] **Step 5: Checkpoint.**

---

### Task 3: Wire initialization into every SQL adapter

**Files:**

- Modify: `server/infrastructure/driver/types.ts` (`IDatabaseAdapter.initializationWarnings: InitializationWarning[]`; `interface DatabaseAdapterOptions { initialization?: IConnectionInitialization }`)
- Modify: `server/infrastructure/driver/base.adapter.ts` (public `initializationWarnings: InitializationWarning[] = []`)
- Modify: `server/infrastructure/driver/factory.ts` (`AdapterFactory = (connection, options: DatabaseAdapterOptions) => IDatabaseAdapter`; `createDatabaseAdapter(type, connection, options: ManagedSqliteAdapterOptions & DatabaseAdapterOptions = {})`; managed SQLite path ignores `initialization`)
- Modify: `postgres.adapter.ts`, `cockroachdb.adapter.ts`, `mysql.adapter.ts`, `mssql.adapter.ts`, `oracle.adapter.ts`, `sqlite.adapter.ts`, `duckdb.adapter.ts` (all in `server/infrastructure/driver/`)
- Test: extend `test/unit/server/infrastructure/driver/factory.spec.ts`, `duckdb.adapter.spec.ts`; create `test/unit/server/infrastructure/driver/adapter-initialization.spec.ts`

**Interfaces:**

- Consumes: `withInitializationPool`, `runInitialization`, `InitializationWarning` (Task 2).
- Produces: every adapter constructor accepts a trailing `options: DatabaseAdapterOptions = {}`; `adapter.initializationWarnings` holds the warnings of the most recent session creation.

Per-engine `execute(conn, sql)` on the raw pooled connection:

| Adapter                                | execute                                                                                                                                                             |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Postgres / CockroachDB (pg `Client`)   | `conn.query(sql)`                                                                                                                                                   |
| MySQL / MariaDB (`mysql` callback API) | promisify `conn.query(sql, cb)`                                                                                                                                     |
| SQL Server (tedious `Connection`)      | `conn.execSqlBatch(new Request(sql, cb))` wrapped in a Promise (`Request` from `tedious`)                                                                           |
| Oracle (oracledb `Connection`)         | `conn.execute(sql)`                                                                                                                                                 |
| SQLite (`sqlite3` Database)            | promisify `conn.exec(sql, cb)`                                                                                                                                      |
| DuckDB                                 | inside `openConnection()`: after `connect()`, `runInitialization(init, s => connection.run(s))`, store warnings; on throw, `closeSync()` the connection and rethrow |

- [ ] **Step 1: Write failing tests** in `adapter-initialization.spec.ts`: for Postgres, MySQL, SQL Server, Oracle and SQLite, construct the adapter with `{ initialization: init(['SET a = 1']) }` and assert `(adapter.knex.client.config.pool.afterCreate)` is a function; construct without options and assert `afterCreate` is undefined. For DuckDB (`duckdb.adapter.spec.ts`, in-memory path): `new DuckDbAdapter({ filename: ':memory:' }, { initialization: init(["SET threads = 1"]) })`, run `SELECT current_setting('threads') AS t` via `rawQuery`, expect `t` = `1`; with `init(['SELEC broken'])` in stop mode expect `rawQuery('SELECT 1')` to reject with `ConnectionInitializationError`. In `factory.spec.ts`: `createDatabaseAdapter(POSTGRES, conn, { initialization })` forwards options (afterCreate present).
- [ ] **Step 2: Run** `bunx vitest run test/unit/server/infrastructure/driver` — Expected: new tests FAIL.
- [ ] **Step 3: Implement**: each knex adapter builds its pool via `withInitializationPool(existingPool, options.initialization, execute, w => { this.initializationWarnings = w })` — since `super()` must run first, pass a closure that writes to a holder object assigned to `this` after `super()`. CockroachDB forwards options to `PostgresAdapter`. Keep existing pool sizes.
- [ ] **Step 4: Run** the same command — Expected: PASS; `bun run typecheck` clean.
- [ ] **Step 5: Checkpoint.**

---

### Task 4: Thread `initialization` through requests + cache key + fail-fast

**Files:**

- Modify: `core/helpers/connection-helper.ts` (`getConnectionParams` returns `initialization: connection.initialization`)
- Modify: `server/infrastructure/database/adapters/shared/types.ts` (`BaseDatabaseAdapterParams.initialization?: IConnectionInitialization`)
- Modify: `server/infrastructure/database/adapters/shared/base-domain-adapter.ts` (`resolveAdapter` forwards it)
- Modify: `server/infrastructure/driver/db-connection/get-database-source.ts`
- Modify: every server file that forwards `ssh` into `getDatabaseSource`/adapter params — find with `rg -l "ssh: (body|params|query|connection|source|target)" server` — today: `server/api/metadata/{meta-data,erd,reverse-schemas}.post.ts`, `server/api/schema-diff/index.post.ts`, `server/api/database-export/export-database.ts`, `server/api/database-import/import-database.ts`, `server/api/ai/agent.ts`, `server/infrastructure/agent/core/types.ts`, plus request-type interfaces they use. Redis routes are excluded.
- Modify: `server/infrastructure/mcp/mcp-server.ts` (`toAdapterParams` forwards `initialization`; DuckDB sandbox path unchanged = skipped)
- Modify: frontend callers that build params by hand instead of `getConnectionParams` — find with `rg -n "\.ssh\b" components core` (today `components/modules/raw-query/hooks/useQueryExecution.ts:189`); broker/redis callers excluded.
- Test: extend `test/unit/server/infrastructure/driver/db-connection.spec.ts`

**Interfaces:**

- Consumes: `initializationCacheKeyPart` (Task 2), adapter options (Task 3).
- Produces: `getDatabaseSource({ ..., initialization?: IConnectionInitialization })`.

- [ ] **Step 1: Write failing tests** (mock `createDatabaseAdapter` the way the existing spec does):

```ts
it('uses a new adapter when initialization changes', async () => {
  const a = await getDatabaseSource({
    ...pgParams,
    initialization: init(['SET a = 1']),
  });
  const b = await getDatabaseSource({
    ...pgParams,
    initialization: init(['SET a = 2']),
  });
  const c = await getDatabaseSource({
    ...pgParams,
    initialization: init(['SET a = 1']),
  });
  expect(a).not.toBe(b);
  expect(c).toBe(a);
});
it('keeps the old cache key when initialization is undefined', async () => {
  expect(await getDatabaseSource(pgParams)).toBe(
    await getDatabaseSource({ ...pgParams, initialization: undefined })
  );
});
it('verifies a session before caching when initialization is present', async () => {
  // mocked adapter.verifyConnection is called once on cache miss
});
it('does not cache an adapter whose initialization fails', async () => {
  // first call: verifyConnection rejects with ConnectionInitializationError -> getDatabaseSource rejects, adapter.destroy called
  // second call with same params creates a fresh adapter
});
it('passes initialization to createDatabaseAdapter', async () => {
  /* assert options arg */
});
```

- [ ] **Step 2: Run** `bunx vitest run test/unit/server/infrastructure/driver/db-connection.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**: append `initializationCacheKeyPart(initialization)` to every `cacheKey` branch except managed SQLite; pass `{ ..., initialization }` to `createDatabaseAdapter` (omit for managed); after `assertSupportedServerVersion`, `if (initialization) await newAdapter.verifyConnection()` inside the same try/catch that destroys the adapter and closes the tunnel. Then thread the field through the files listed above.
- [ ] **Step 4: Run** the spec — PASS; `bun run typecheck` clean; `bun test:unit` green.
- [ ] **Step 5: Checkpoint.**

---

### Task 5: Health check runs init SQL and reports warnings

**Files:**

- Modify: `server/api/managment-connection/health-check.ts` (read `body.initialization`)
- Modify: `server/infrastructure/driver/db-connection/health-check.ts` (accept `initialization`, pass to `createDatabaseAdapter`, return `initializationWarnings` on success)
- Modify: `components/modules/connection/services/connection.service.ts` (`ConnectionHealthCheckBody.initialization?`, response `initializationWarnings?: InitializationWarning[]` — re-declare the shape in `core/types` if importing from `server/` is disallowed by dependency-cruiser)
- Test: extend the existing health-check unit spec under `test/unit/server/` (find with `rg -l healthCheckConnection test/unit`), or create `test/unit/server/infrastructure/driver/health-check-initialization.spec.ts`

**Interfaces:**

- Consumes: Task 3 adapter options and `initializationWarnings`; Task 2 error mapping.
- Produces: health check response `{ isConnectedSuccess: true, initializationWarnings?: InitializationWarning[] }` (key present only when non-empty) or the existing failure shape with the init error message.

- [ ] **Step 1: Write failing tests** with a mocked adapter: stop-mode failure ⇒ `isConnectedSuccess: false` and message `Initialization SQL failed at statement 1 of 1: …`; ignore mode with one failure ⇒ `isConnectedSuccess: true`, `initializationWarnings` length 1; no init ⇒ no `initializationWarnings` key.
- [ ] **Step 2: Run** the spec — FAIL.
- [ ] **Step 3: Implement**; read `adapter.initializationWarnings` after `verifyConnection()` and before `destroy()`.
- [ ] **Step 4: Run** — PASS; typecheck clean.
- [ ] **Step 5: Checkpoint.**

---

### Task 6: Persistence (desktop migration + web)

**Files:**

- Create: `electron/persist/migration/versions/v005-add-connection-initialization.ts` (same shape as `v004-add-connection-broker.ts`, column `initialization` text nullable)
- Modify: `electron/persist/migration/runner.ts` (register `v005`)
- Modify: `electron/persist/schema/connections.ts` (add `t.text('initialization').nullable()`)
- Modify: `electron/persist/entities/ConnectionSQLiteStorage.ts` (JSON stringify/parse like `broker`)
- Check: `core/persist/normalize.ts` / `core/storage` connection normalizers keep unknown/new fields; add `initialization` if a whitelist exists
- Test: `test/unit/electron/connection-initialization-storage.spec.ts` (follow `recent-connections.spec.ts` setup)

**Interfaces:**

- Consumes: `IConnectionInitialization` (Task 1).

- [ ] **Step 1: Write failing tests**: `round-trips initialization` (save a connection with `initialization`, read back equal); `reads rows without initialization column value` (row with `initialization = null` ⇒ `connection.initialization` undefined); `v005 is idempotent` (running `up` twice does not throw).
- [ ] **Step 2: Run** `bunx vitest run test/unit/electron/connection-initialization-storage.spec.ts` — FAIL.
- [ ] **Step 3: Implement** per Files.
- [ ] **Step 4: Run** — PASS; typecheck clean.
- [ ] **Step 5: Checkpoint.**

---

### Task 7: Connection form UI

**Files:**

- Create: `components/modules/connection/components/ConnectionInitializationSql.vue` (export from `components/index.ts`)
- Modify: `components/modules/connection/hooks/useConnectionForm.ts` (formData `initSql: string`, `initOnError: EInitializationErrorMode` default `Stop`; hydrate from `connection.initialization` on edit; `buildConnectionInitialization(...)` into the save payload and into the health-check body; `canUseInitializationSql` computed = SQL family and not managed SQLite)
- Modify: `components/modules/connection/components/CreateConnectionModal.vue` (render the section in the `string`, `form` and `file` tabs next to SSH/SSL, only when `canUseInitializationSql`)
- Modify: `components/modules/connection/components/ConnectionStatusSection.vue` (warning list from `initializationWarnings`: `Statement {n}: {message}`)
- Test: `test/nuxt/components/modules/connection/ConnectionInitializationSql.spec.ts`; extend the existing `useConnectionForm` spec if one exists (`rg -l useConnectionForm test`)

**Interfaces:**

- Consumes: `buildConnectionInitialization`, `splitSqlStatements` (Task 1); health-check response (Task 5).
- Produces: `ConnectionInitializationSql.vue` props `{ dbType?: DatabaseClientType }`, `v-model:sql` (string), `v-model:on-error` (`EInitializationErrorMode`).

UI layout (copy is exact, from Global Constraints):

```
▸ Initialization SQL                  (Collapsible, open when sql non-empty)
  Runs on every new session before OrcaQ loads metadata or runs queries.
  [ compact base code editor, SQL highlight for dbType, ~6 lines ]
  On error: (•) Stop and fail the connection  ( ) Ignore and continue
  2 statement(s)
```

Use existing `components/ui` Collapsible + RadioGroup and the base code editor; follow `ConnectionSSHTunnel.vue` for structure.

- [ ] **Step 1: Write failing tests**: `shows statement count` (set sql `SET a=1; SET b=2` ⇒ text `2 statement(s)`); `emits on-error change`; form hook: `saves undefined when sql has no statements`, `hydrates sql and mode when editing`, `hidden for D1/Turso and Redis` (`canUseInitializationSql` false).
- [ ] **Step 2: Run** `bun test:nuxt -- ConnectionInitializationSql` — FAIL.
- [ ] **Step 3: Implement** per Files.
- [ ] **Step 4: Run** — PASS; `bun run typecheck`; `bun test:unit`.
- [ ] **Step 5: Manual check** with `bun run dev`: create a Postgres connection with init SQL, Test connection (good + broken statement in both modes), save, reopen edit — values persist.
- [ ] **Step 6: Checkpoint.**

---

### Task 8: Postgres RLS integration test

**Files:**

- Create: `test/api/pg/pg-initialization-sql.test.ts` (use `pgStringBody()` from `test/api/support/pg-connection`)

**Interfaces:**

- Consumes: the whole server path (Tasks 2–5).

- [ ] **Step 1: Write tests** (setup via `/api/query/execute` without init: create `orcaq_rls_items(tenant text, v int)`, insert rows for `acme` and `globex`, `ALTER TABLE … ENABLE ROW LEVEL SECURITY; ALTER TABLE … FORCE ROW LEVEL SECURITY; CREATE POLICY p ON … USING (tenant = current_setting('app.tenant_id', true))`; drop in `afterAll`). Note: FORCE RLS still exempts superusers — create and `SET ROLE` to a non-superuser role inside the init SQL if the fixture user is superuser.
  - `filters rows by tenant from initialization SQL`: body with `initialization: { sql, statements: ["SET app.tenant_id = 'acme'"], onError: 'stop' }` ⇒ only `acme` rows.
  - `different init SQL does not share sessions`: same creds with `globex` ⇒ only `globex` rows, then `acme` again ⇒ only `acme`.
  - `stop mode fails fast with statement index`: `['SELEC 1']` ⇒ request rejects, message contains `Initialization SQL failed at statement 1 of 1`, elapsed < 5000 ms.
  - `ignore mode still runs queries`: `['SELEC 1', "SET app.tenant_id = 'acme'"]`, `onError: 'ignore'` ⇒ `acme` rows.
  - `health check reports ignore-mode warnings`: `/api/managment-connection/health-check` ⇒ `initializationWarnings[0].statementIndex === 1`.
- [ ] **Step 2: Run** `bun test:fixtures:up` with the Postgres profile only (see `.claude/skills/testing-orcaq/SKILL.md`), then `bun test:api:raw -- pg-initialization-sql` — Expected: PASS (fix the server code, not the test, if not).
- [ ] **Step 3: Checkpoint.**

---

### Task 9: Docs, version, release note

**Files:**

- Modify: `package.json` (`"version": "1.1.19"`)
- Create: `docs/release-notes/v1.1.19.md` (style of `v1.1.18.md`: `# 🎉 v1.1.19 - Connection Initialization SQL`, `## ✨ New Features` entry **Connection Initialization SQL** covering: runs on every new session before metadata and queries, Stop/Ignore modes, Test connection reports the failing statement, works with PostgreSQL RLS (`SET app.tenant_id`), supported engines, not available for D1/Turso; plus any other unreleased changes already on `main` since `v1.1.18` — check `git log v1.1.18..HEAD --oneline`)
- Modify: `CLAUDE.md` Business Rules — new "Connection Initialization SQL" bullets: supported/unsupported engines, runs per new session via pool, part of adapter cache key, Stop default / Ignore, trusted as written and runs for read-only MCP sessions, skipped in DuckDB MCP sandbox, DuckDB instance-global settings shared per file
- Modify: `docs/STORAGE_ARCHITECTURE.md` (new `initialization` column / v005) if it lists connection columns

- [ ] **Step 1:** Edit files per above.
- [ ] **Step 2: Verify** `bun run format:check`, `bun run typecheck`, `bun test:unit`, `bun test:nuxt` — all green; report any failure and whether it relates to this change.
- [ ] **Step 3: Checkpoint** — hand the full changed-file list to the user for staging/commit.
