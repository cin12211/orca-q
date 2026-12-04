# Connection Initialization SQL — Design

> **Revision (2026-12-03):** after code review the statement split was dropped. `IConnectionInitialization` is now `{ sql, onError }` and the server sends `sql` to the driver as one block, exactly as typed (MySQL/MariaDB sessions get `multipleStatements`; Oracle needs one statement or one `BEGIN … END;` block). Warnings are `{ message }`. Sections below that mention `statements`, `splitSqlStatements` or statement indexes describe the first version.

Date: 2026-12-02 · Branch: `feat/connection-init-sql` · Target release: `v1.1.19`

## Intent

Users with PostgreSQL Row-Level Security need session settings such as
`SET app.user_id = '42'` and `SET app.tenant_id = 'acme'` in place before any
query runs, so RLS policies (`current_setting('app.tenant_id')`) can identify
the user and tenant. OrcaQ has no way to do this today. The feature lets a user
attach an **Initialization SQL** block to a saved SQL connection; OrcaQ runs it
on every database session it opens for that connection, before metadata loading
and user queries. It is generic: any session-level setup (search_path, time
zone, `sp_set_session_context`, `ALTER SESSION SET ...`, `PRAGMA ...`) works.

Prior art: DataGrip "Startup script" (per data source, runs on each new
connection), TablePlus "Bootstrap commands", DBeaver "Bootstrap queries" (list
of statements + one "Ignore SQL errors" switch). All use fixed values per
connection; none prompt for variables. OrcaQ follows the same model.

## Goals

- One Initialization SQL block per saved SQL connection, multiple statements.
- Runs on **every new physical session** OrcaQ opens for the connection, before
  that session serves any metadata, Quick Query, Raw Query, export, Instance
  Insights or MCP request.
- One error mode for the whole block: **Stop on error** (default) or **Ignore
  errors**.
- No session context ever leaks between two connections whose init SQL differs.
- "Test connection" runs the init SQL and reports which statement failed.

## Non-goals

- No variables / placeholders (`${tenant_id}`), no prompting at connect time.
  Changing tenant = edit the connection or duplicate it.
- No re-applying init SQL before every query. If a user's own Raw Query runs
  `SET app.tenant_id = 'other'` or `RESET ALL`, that pooled session keeps the
  change until it is recycled — same as DataGrip/DBeaver.
- No support for D1 and Turso (HTTP, no persistent session), Redis, MongoDB,
  RabbitMQ, Kafka.
- No MySQL `DELIMITER` handling or SQL Server `GO` batch separator support.

## Anti-goals (failure even if it "works")

- Two connections with the same credentials but different init SQL sharing one
  pool (tenant A's session serving tenant B).
- A failing init block making every request hang until a pool timeout instead
  of failing fast with a clear message.
- A failed re-test deleting or mutating an already saved connection (existing
  business rule).

## Constraints from the codebase

- The server is stateless: each request carries the connection fields
  (`core/helpers/connection-helper.ts` `getConnectionParams`), and
  `server/infrastructure/driver/db-connection/get-database-source.ts` caches one
  adapter per `cacheKey` (credentials + SSH + SSL) in `adapterCache`, idle-evicted
  after 5 minutes.
- Each knex-backed adapter owns a tarn pool (Postgres/CockroachDB/MySQL/MariaDB/
  SQL Server/Oracle: 1–10 sessions; SQLite: 1). Knex's `pool.afterCreate(conn,
done)` runs once per new physical session before it is handed out, and knex
  sets `propagateCreateError: true`, so a `done(err)` rejects the pending
  acquire immediately.
- DuckDB does not use a knex pool: `DuckDbAdapter.openConnection()` opens the
  catalog, query and raw sessions.
- Health check builds a throwaway adapter via `createDatabaseAdapter`
  (`health-check.ts`), separate from `getDatabaseSource`.
- MCP (`server/infrastructure/mcp/mcp-server.ts`) reads saved connections from
  the desktop store and calls `getDatabaseSource(toAdapterParams(connection))`;
  DuckDB MCP queries use a throwaway read-only sandbox instance.
- Desktop persists connections column-per-field in SQLite
  (`electron/persist/schema/connections.ts`, `ConnectionSQLiteStorage.ts`);
  new fields need a migration (`electron/persist/migration/versions/`).
- Raw Query finds statements with the CodeMirror `@codemirror/lang-sql`
  parser, but only through a live `EditorView` and only at the cursor/selection
  (`components/base/code-editor/utils/getCurrentStatement.ts`). There is no
  reusable whole-text splitter yet; one must be written on the same parser.

## Approaches considered

- **A. One SQL editor, split into statements on save (chosen).** User writes a
  free SQL block. The frontend splits it with the same lang-sql parser Raw Query
  uses (respects strings, comments, `$$` bodies) and stores both the raw text
  and the statement array. The server runs the array. Familiar (DataGrip/
  DBeaver), consistent with Raw Query splitting. Risk: an odd statement split
  wrong — surfaced by Test connection.
- **B. A list of one-statement rows.** No parsing, exact per-row errors, but a
  clunky UI and awkward for pasting or multi-line statements.
- **C. Send the whole block to the driver as one batch.** Rejected: MySQL needs
  `multipleStatements` (widens injection surface for every query), Oracle and
  SQLite run only the first statement — inconsistent per engine.

User picked **A**.

## Design

### Data model

`core/types/entities/connection.entity.ts`:

```ts
export enum EInitializationErrorMode {
  Stop = 'stop',
  Ignore = 'ignore',
}

export interface IConnectionInitialization {
  /** Raw text as the user typed it (re-shown in the editor). */
  sql: string;
  /** Statements split from `sql` on save; what the server executes, in order. */
  statements: string[];
  onError: EInitializationErrorMode;
}

export interface Connection {
  // ...existing fields
  initialization?: IConnectionInitialization;
}
```

Empty/whitespace-only `sql` is stored as `undefined` (feature off).

### Splitting

New pure helper `splitSqlStatements(sql, type)` in `core/helpers/`, written
from scratch on `@codemirror/lang-sql` (parse the whole text with
`dialect.language.parser.parse(sql)` and collect top-level `Statement` nodes;
no `EditorView` needed) (dialect picked from the connection type the same way
the code editor picks it). Returns trimmed, non-empty statement texts without
trailing `;`. Comment-only fragments are dropped. Called when the connection
form saves and when it runs Test connection.

### Server execution

- `getConnectionParams`, `BaseDatabaseAdapterParams`, `getDatabaseSource`,
  `resolveHealthCheckConnection`/`healthCheckConnection`, MCP
  `toAdapterParams`, the AI agent path and every API route that forwards `ssh`
  also forward `initialization`.
- `createDatabaseAdapter(type, connection, { ..., initialization })` passes it
  to the adapter constructor.
- New module `server/infrastructure/driver/initialization.ts`:
  `runInitialization(init, execute: (sql) => Promise<void>, log)` runs each
  statement in order. Stop mode: throws
  `ConnectionInitializationError` with `statementIndex` (1-based), the statement
  text (truncated) and the driver message. Ignore mode: logs a warning per
  failure, collects them, continues, and returns the warnings.
- Each knex adapter wires `pool.afterCreate` to `runInitialization` with an
  engine-specific `execute` on the raw driver connection (pg `client.query`,
  mysql2 `conn.query`, SQL Server via tedious `connection.execSqlBatch(new Request(sql, cb))` (the pooled raw connection is a tedious `Connection`, see `mssql.adapter.ts`), oracledb
  `conn.execute`, sqlite driver `exec`/`run`), calling `done(err, conn)`.
  CockroachDB inherits Postgres. DuckDB runs it inside `openConnection()` for
  every session it opens. Managed SQLite (D1/Turso) ignores it.
- **Cache key:** `getDatabaseSource` appends `#init:<sha256(onError + "\0" +
statements.join("\0"))>` when initialization is present. Editing the init SQL
  produces a new key, so the old pool is never reused for the new config and is
  evicted by the existing idle sweep.
- **Fail fast:** on a cache miss, after `assertSupportedServerVersion`, the
  adapter acquires and releases one session (forcing init to run) before the
  adapter is cached; on error it is destroyed and the error is rethrown, like
  the version check today.
- `normalizeConnectionError` maps `ConnectionInitializationError` to an
  actionable message: "Initialization SQL failed at statement 2 of 3: <driver
  message>".

### Health check (Test connection)

Runs init SQL through the same adapter path. Stop mode failure → test fails
with the statement message. Ignore mode → test succeeds and returns
`initializationWarnings: { statementIndex, message }[]`, shown in
`ConnectionStatusSection.vue` as a warning list. Saving still works after a
failed test (existing rule), and a failed re-test never mutates the saved
record.

### MCP

Init SQL applies to MCP sessions on pooled adapters (Postgres, CockroachDB,
MySQL/MariaDB, SQL Server, Oracle, SQLite), so RLS-scoped AI queries see what
the user sees. Init SQL runs when a session is created, i.e. before and outside
the read-only transaction/scope MCP opens per query. Init SQL is trusted as
written by the connection owner (user decision): it is not passed through the
MCP SQL guard, and a write statement in it runs for read-only MCP sessions too.
The AI cannot edit init SQL, so "read-only" still means AI-issued SQL cannot
write. The settings/connection docs and CLAUDE.md state this.

DuckDB MCP sandbox: init SQL is **skipped**. The sandbox opens with
`access_mode=READ_ONLY`, `enable_external_access=false` and
`lock_configuration=true` (`duckdb.adapter.ts`), so most `SET` statements would
fail, and unlocking it would weaken a documented guarantee. DuckDB has no RLS,
so the RLS use case is unaffected.

DuckDB shared instance: `DuckDbAdapter` uses `DuckDBInstance.fromCache(filename)`,
one instance per file per process. Session-scoped settings stay per session,
but instance-global settings and `ATTACH` carry over between two connections to
the same file. Documented as a known limit (local, single-user desktop file).

### UI

`CreateConnectionModal.vue` gets a collapsible **Initialization SQL** section
(new component `ConnectionInitializationSql.vue` in
`components/modules/connection/components/`, next to SSH/SSL), shown for SQL
family connections except D1/Turso. Contents:

```
▸ Initialization SQL                                  (collapsed when empty)
  Runs on every new session before OrcaQ loads metadata or runs queries.
  ┌──────────────────────────────────────────────────────────┐
  │ SET app.user_id = '42';                                  │
  │ SET app.tenant_id = 'acme';                              │
  └──────────────────────────────────────────────────────────┘
  On error:  (•) Stop and fail the connection   ( ) Ignore and continue
  2 statements
```

Editor: the existing base code editor in compact mode with SQL highlighting for
the connection's dialect. Statement count updates live from the splitter.

### Persistence

- Desktop: migration `v005-add-connection-initialization.ts` adds nullable text
  column `initialization` (JSON), wired into `runner.ts`, `schema/connections.ts`
  and `ConnectionSQLiteStorage.ts` (JSON stringify/parse like `broker`).
- Web (IndexedDB): stored as part of the connection object; check
  `core/persist` normalizers keep the field.

### Docs, version, release

- `CLAUDE.md` Business Rules: add an "Initialization SQL" rule set.
- `components/modules/connection/docs/` and `docs/` storage notes as relevant.
- `package.json` `1.1.18` → `1.1.19`; new `docs/release-notes/v1.1.19.md` in
  the existing style (New Features entry).

### Tests

- Unit: `splitSqlStatements` (strings with `;`, `$$` bodies, comments, empty),
  `runInitialization` stop/ignore, cache key changes with init SQL, error
  normalization, persistence round-trip of `initialization`.
- Nuxt/component: `ConnectionInitializationSql.vue` hidden for D1/Turso/NoSQL,
  statement count, saves `undefined` when empty.
- API/integration (Postgres fixture only): RLS policy on a table +
  `SET app.tenant_id` init → rows filtered; failing init (stop) → clear error,
  no hang; ignore → query succeeds.

## Decided by the user

- Fixed init SQL per connection; no variables.
- Approach A (single editor, split into statements).
- Init SQL trusted as written; runs for read-only MCP sessions without the SQL guard.

## Builder's calls (marked as proposals)

- One error mode for the whole block, default Stop.
- Store both raw `sql` and split `statements`.
- Init skipped in the DuckDB MCP sandbox (locked configuration).
- DuckDB instance-global settings shared per file: documented limit, not fixed.
- D1/Turso unsupported (UI hidden).
- Cache-key hash + eager first acquire for fail-fast.
- No re-apply before each query; user-run `SET`/`RESET` on a pooled session is
  out of scope.
