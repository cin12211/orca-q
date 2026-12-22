# CLAUDE.md

OrcaQ (repo name HeraQ) is a next-gen database client: Nuxt 3 + Vue 3 +
TypeScript, with Electron desktop support.

## Repo Layout

- `components/base` holds reusable primitives; `components/ui` holds
  shadcn-style components.
- `components/base/data-grid/` is the shared AG Grid wrapper (copy context menu,
  generic renderers/headers). Read `components/base/data-grid/docs/USAGE_GUIDE.md`
  before changing shared grid behavior or adding a generic grid feature.
- `components/modules/` holds feature modules, e.g. `quick-query`, `raw-query`,
  `connection`, `management` (sidebar panels: `explorer`, `schemas`,
  `erd-diagram`, `agent`, broker/redis browsers, database tools), `erd-diagram`,
  `workspace`, `settings`, and the per-engine `*-workspace` modules.
- `components/modules/quick-query/` is table browsing/editing. Keep extracted
  composables in its `hooks/` and pure helpers in its `utils/`.
- `core/` holds shared frontend logic: `composables`, `stores`, `contexts`,
  `helpers`, `constants`, `types`, `persist`/`storage`, `sql-dialect`.
- `server/` holds Nuxt API routes and backend infrastructure (DB adapters,
  drivers, metadata, query execution, Redis, AI, MCP).
- `electron/` holds the desktop wrapper, persistence schema and desktop-only code.
- `pages/` holds Nuxt file-based routes.
- `plugins/` holds Nuxt plugins. Be careful with app initialization and storage
  hydration: many Nuxt tests depend on them.
- `test/unit`, `test/nuxt`, `test/api` and `test/playwright` hold the test suites.
- `docs/` holds architecture, structure, module flow, business rules, storage and
  testing docs. Read the matching doc before changing broad behavior.
- Issues are tracked as local markdown files under `.scratch/<feature-slug>/`
  (git-ignored).

## Code Patterns

### Vue Components

All components use `<script setup lang="ts">` with this order:

1. Imports
2. Props & Emits (`defineProps`, `defineEmits`)
3. Stores & Composables
4. Refs & Reactive State
5. Computed Properties
6. Functions
7. Lifecycle Hooks
8. Watchers

File order: `<script setup>`, then `<template>`, then `<style scoped>` (if needed).
Prefer Tailwind utilities; use `<style scoped>` only when Tailwind cannot do it.

### TypeScript

- `interface` for object shapes, `type` for unions/intersections, `enum` for
  fixed sets with semantic meaning (e.g. `enum TabViewType { AllERD = 'AllERD' }`).
- Avoid `any`; prefer explicit types or `unknown` with type guards.

### Imports

- Use the `~/` alias: `import { useSchemaStore } from '~/core/stores'`.
- Avoid relative paths across modules (`../../../`).
- Each module has an `index.ts` barrel export.

### State Management

| State Type             | Use For                         | Location                                     |
| ---------------------- | ------------------------------- | -------------------------------------------- |
| Local `ref`/`reactive` | UI state (modals, forms, temp)  | Component                                    |
| Pinia Store            | Shared state across components  | `core/stores/`                               |
| Composable             | Reusable logic with local state | `core/composables/` (or a module's `hooks/`) |
| Provide/Inject         | Deep component tree data        | `core/contexts/`                             |

Use `storeToRefs()` for reactive store state: `const { workspaceId } = storeToRefs(wsStateStore)`.

### Components And Icons

- Before creating a UI component, check `components/base` and `components/ui`
  and reuse one that fits. Create a new one only when none fits or the behavior
  is clearly feature-specific.
- Prefer Hugeicons (`hugeicons:`). Before adding or changing a `hugeicons:*`
  name, verify it exists in `node_modules/@iconify-json/hugeicons/icons.json`.
  Use another collection (e.g. `lucide:chart-pie`) only when no verified
  Hugeicons equivalent exists, with its prefix written explicitly.
- For shadcn-vue work (`components/ui`), use the `shadcn-vue` skill and the
  `shadcnVue` MCP server (in `.mcp.json`) to search, read docs and add
  components (`bunx --bun shadcn-vue@latest ...`). Where the skill disagrees
  with this file, this file wins: Hugeicons over its lucide default, and the
  existing patterns in `components/ui` and the settings panels.

## Business Rules

### Database Connections

- Supported types: `postgres`, `mysql`, `mariadb`, `oracledb`, `sqlite3`, `duckdb`, `redis`, `mssql`, `cockroachdb`, `mongodb`, `rabbitmq`, `kafka`
- Connection string formats:
  - PostgreSQL: `postgresql://user:password@host:port/database`
  - MySQL: `mysql://user:password@host:port/database`
  - MariaDB: `mariadb://user:password@host:port/database`
  - Oracle: `oracledb://user:password@host:port/serviceName`
  - SQLite: `sqlite3:///absolute/path/to/database.sqlite`
  - DuckDB: `duckdb:///absolute/path/to/database.duckdb`
  - SQL Server: `Server=host,1433;Database=db;User Id=user;Password=…` (ADO.NET) or `sqlserver://user:password@host:1433/database`
  - CockroachDB: `postgresql://user:password@host:26257/database?sslmode=verify-full` (with the CockroachDB type selected)
- Oracle structured-form connections use `serviceName` instead of `database`
- Managed SQLite (Cloudflare D1, Turso) uses `managed` method and stays on SQL family path
- Local SQLite uses `file` method (desktop runtime only)
- DuckDB (beta) uses `file` method only (desktop runtime only); a typed path must already exist, and "New database file" (SQLite and DuckDB) creates an empty file in a chosen folder without overwriting anything, with Advanced options written to the file at creation (SQLite journal mode, page size, encoding, auto vacuum; DuckDB storage compatibility, block size). The server refuses it unless `ORCAQ_DESKTOP_RUNTIME=1`, because DuckDB SQL can read any file the server can reach
- DuckDB hides Users & Roles and disables Backup & Restore
- DuckDB is not available on Intel Mac: the release only ships the Apple Silicon binding, so the card and saved connections are locked there and the server refuses it
- DuckDB shows a read-only Macros section in place of Functions: macros can be opened but not edited, renamed or dropped
- The built-in MCP server keeps DuckDB read-only whatever the session's access level: each query opens a throwaway read-only instance with `enable_external_access=false`, so it cannot read files outside the database.
- SQL Server and CockroachDB enforce a minimum server version (SQL Server 2017+ or Azure SQL, CockroachDB v23.2+); older servers fail the health check and every data request
- SQL Server, CockroachDB and Oracle hide Users & Roles and Backup & Restore; they keep Schema Diff, and their Instance Insights is read-only
- RabbitMQ and Kafka use the `form` method only, with broker settings in `connection.broker`:
  - RabbitMQ goes through the Management HTTP API (port 15672); `broker.rabbitmq.vhost` is the default vhost. Requires RabbitMQ 3.12+
  - Kafka uses `broker.kafka.brokers` (`host:port` list) and optional SASL PLAIN/SCRAM; no SSH tunnel. Requires Kafka 3.5+
- Failed health checks return actionable driver messages but connections are still saved
- A failed re-test must not delete or mutate an already saved connection record

### Connection Initialization SQL

- A SQL connection can carry `initialization` (`{ sql, onError }`): `sql` runs on every new database session before metadata or queries. It is never split: the server sends the text to the driver as one block, exactly as typed (blank or comment-only text turns the feature off)
- Per-driver block handling: MySQL/MariaDB sessions of a connection with init SQL are opened with `multipleStatements`, so user queries on that connection accept several statements too. Oracle runs one statement per call: a plain statement loses its trailing `;`, several statements must be wrapped in `BEGIN … END;` (`EXECUTE IMMEDIATE` for `ALTER SESSION`). PostgreSQL runs the block as one implicit transaction, so a failure skips the rest of it
- Supported: PostgreSQL, CockroachDB, MySQL, MariaDB, SQL Server, Oracle, SQLite file, DuckDB. Not D1/Turso (no session; UI hidden, server ignores), Redis, MongoDB or brokers
- Knex adapters run it in `pool.afterCreate`; DuckDB runs it in `openConnection()`. A hash of `onError` + `sql` is part of the adapter cache key, so connections with different init SQL never share a pool
- `onError` is `stop` (default: the session fails with `Initialization SQL failed: <driver message>`, the adapter is verified before caching and never cached broken) or `ignore` (the failure is logged; Test connection returns it in `initializationWarnings`)
- Init SQL is trusted as written: it is not passed through the MCP SQL guard and runs for read-only MCP sessions too. It is skipped in the DuckDB MCP sandbox (locked configuration)
- DuckDB shares one instance per file in the process, so instance-wide settings and `ATTACH` from init SQL carry over between connections to the same file
- Not re-applied per query: a user-run `SET`/`RESET` on a pooled session lasts until that session is recycled. Export/import (native dump tools) do not run it

### Database Family Gating

- Connection family drives visible tabs, sidebar panels, empty states, and unsupported-feature fallbacks
- D1 and Turso stay on `sqlite3` type but resolve to the `sql` family
- Redis hides SQL-only surfaces: `Schemas`, `ERD`, `UsersRoles`, schema diff, SQL backup/restore
- RabbitMQ and Kafka have their own families: the Schemas activity shows the broker browser, Database Tools shows broker tools; no SQL surfaces
- Broker features stay non-destructive: browse, peek (RabbitMQ requeues, Kafka reads without committing), and test publish/produce guarded by Strict Mode. No delete, purge or offset reset
- Exception: RabbitMQ Instance Insights can add/edit/delete virtual hosts and policies (user and operator), set/clear vhost and user limits, enable feature flags, force-close connections and rename the cluster, all guarded by Strict Mode; deleting a vhost needs its name typed
- Exception: RabbitMQ Users & Permissions supports full user management (create, edit tags/password, set/clear permissions, topic permissions and user limits, delete user) for `administrator` users, guarded by Strict Mode; deleting needs the user name typed, and the connected user can neither delete itself nor drop its own `administrator` tag
- The built-in MCP server (desktop only) serves SQL connections (PostgreSQL, CockroachDB, MySQL, MariaDB, SQL Server, SQLite, DuckDB, Oracle) through `list_schemas` / `list_tables` / `describe_table` / `run_query` / `explain_query`. Read-only sessions run inside a database read-only scope (SQL Server: a transaction that is always rolled back) after the SQL guard; `explain_query` is not available for SQL Server or Oracle
- The built-in MCP server (desktop only) serves RabbitMQ, Kafka, Redis and MongoDB through read-only `rabbitmq_*` / `kafka_*` / `redis_*` / `mongo_*` tools (overview, queues, exchanges, peek, users, policies; topics, read messages, consumer groups; overview, databases, scan keys, read key; collections, find, count, aggregate without `$out`/`$merge`). `list_connections` reports each connection's `family` (`sql`, `rabbitmq`, `kafka`, `redis`, `mongodb`). These tools never write, whatever the session's access level
- Provider-limited SQL tools for D1/Turso must show clear unavailable state instead of redirecting away from SQL family

### AI Agent

- AI runs only on a local runtime: the desktop app or an NPX server with `ORCAQ_LOCAL_RUNTIME=1`, and only for loopback requests; the web build hides AI (`GET /api/ai/runtime`)
- The agent runs on Mastra inside Nuxt `server/`; chat history is Mastra Memory in a LibSQL file next to the desktop persist DB (`~/.orcaq/` on NPX, `ORCAQ_AI_MEMORY_PATH` overrides), per workspace; the client sends only the newest message
- The agent sidebar (`components/modules/management/agent/`) shows New chat, Projects (each with its threads) and History (threads outside a project, with search and a connection filter when threads come from 2+ connections). A thread that is answering shows a spinner; `useAiChat` keeps a thread's chat streaming in the background when another thread is opened, and shows it live again on return
- Chat projects belong to one workspace and live in the `orcaq_ai_projects` table of the chat memory file (name, icon, instructions up to 32,768 characters, settings: default model, effort, connection). A thread points at its project in Mastra thread metadata (`projectId`); the server sets it only when the first message creates the thread, and `PATCH /api/ai/threads/:id` moves a thread (`projectId: null` back to History). API agents get the project instructions appended to the system prompt; CLI threads can be grouped but get no instructions yet. Deleting a project keeps its threads. Routes: `GET/POST /api/ai/projects`, `PATCH/DELETE /api/ai/projects/:id`
- Agent memory is Mastra resource-scoped working memory in the chat memory file (`server/infrastructure/ai/mastra/memory.ts`): the workspace's on the workspace resource (`resourceId` = workspace id), a project's on resource `orcaq-project:<id>`, Markdown up to 16,384 characters. API agents get the memory in the system prompt (a project chat reads both) and save with the `update_memory` tool, which replaces the whole text of the memory the chat writes to (project chats write the project's, or the workspace's with `scope: "workspace"` when the user asks). Users edit it in Settings > AI > Memory and Project settings > Memory. Routes: `GET/PUT /api/ai/memory` (`resourceId`), `GET/PUT /api/ai/projects/:id/memory`. Deleting a project clears its memory. CLI agents get no memory yet
- Agent skills use Mastra agent skills (`skills` resolver on the agent, inline `createSkill` per turn): Mastra adds the catalog and the `skill` / `skill_search` / `skill_read` tools. Skills live in the `orcaq_ai_skills` table of the chat memory file (`server/infrastructure/ai/mastra/skills.ts`), shared by every workspace; OrcaQ seeds 4 (`builtin-skills.ts`, ids `builtin:<key>`) that can be edited, reset or turned off but not deleted. Typing `/` in the chat box attaches a skill: it rides in the message text as `<use-skill name="…" />` (`core/helpers/chat-attachments.ts`) and the server adds its instructions to that turn's prompt. The agent also gets `create_skill` and `update_skill` tools (used only when asked) with the same validation. Routes: `GET/POST /api/ai/skills`, `PATCH/DELETE /api/ai/skills/:id`, `POST /api/ai/skills/:id/reset`. OrcaQ's own tables (projects, skills) are created in `local-db.ts`. CLI agents get no skills yet
- API agent runs are traced by Mastra observability (`@mastra/observability`, `MastraStorageExporter`) into the same LibSQL file as chat memory: one trace per chat turn with model, tool and memory spans (streamed chunk spans are skipped). Settings > AI > Logs reads them through `GET /api/ai/traces` (filters: thread, errors only), `GET /api/ai/traces/:id` and `DELETE /api/ai/traces`; spans older than 7 days are pruned (storage `retention`, at most once an hour when Logs loads). Local CLI chats are not traced
- API providers are a registry (`aiProviders`): templates OpenAI, Claude, xAI, OpenRouter, DeepSeek, Kimi, Custom; API types OpenAI Chat Completions, OpenAI Responses, Anthropic Messages. Desktop encrypts keys with Electron `safeStorage`; model metadata is filled from a bundled catalog and user edits win
- Local AI tools (Claude Code, Codex, Gemini CLI, OpenCode) run chats in their headless protocol with OrcaQ's MCP mounted through a short-lived token scoped to the chat's connection; their own shell/file tools are off or read-only. Antigravity and ZCode are detected only. The scan runs on request, never opens config files and never reads OAuth tokens. It asks each CLI for its models (`codex debug models`; an empty ACP session for Gemini CLI and OpenCode, with no prompt sent); Claude Code has no model list, so the real model behind an alias is learned from its `init` frame when a chat runs
- The AI Agent tab shows for every family. API models and local CLIs share one tool set, OrcaQ's MCP tools (the API path mounts them through an in-memory MCP client): SQL gets `list_schemas` / `list_tables` / `describe_table` / `run_query` / `explain_query` (explain for PostgreSQL, MySQL/MariaDB, SQLite and DuckDB; not SQL Server or Oracle); Redis, MongoDB, RabbitMQ and Kafka get their read-only MCP tools. The API agent's only tool of its own is `update_memory`
- Chats also get chat-only MCP tools, registered only for OrcaQ's own chat sessions and never for external MCP clients: `ask_clarification` (a question card; the turn ends, the answers come back as a `[Quiz answers]` message, and the card shows answered from that message), `render_chart` (bar, horizontal/stacked bar, line, area, stacked area, pie, donut, scatter, funnel, heatmap; read-only SQL), `render_erd`, `get_time` (the user's time zone, sent by the client), `calculate`, `export_query_result` and `export_content` (csv, tsv, json, sql, markdown, html, xml, yaml, txt). Exports are saved next to chat memory (`orcaq-ai-exports/`) and downloaded through `GET /api/ai/exports/:id`
- Chats also get query file tools for the open workspace's raw-query files: `list_query_files`, `read_query_file`, `update_query_file` (whole SQL, one exact replace, or variables), `run_query_in_file` (runs one statement in the file's editor; only when asked), `create_query_file`, `create_query_folder`, `rename_query_item`, `delete_query_item`. The server streams each action to the chat with the chat's own workspace id, and the chat refuses any other workspace. Running SQL that changes data and every delete wait for the confirmation card. The raw-query page shows only the AI chat in its right panel, and that chat tells the agent the open file's id, name and folder
- Chats take text files (attach button or drop on the chat; up to 5 files of 200 KB, text by extension or `text/*`, binary refused). Each file travels inside the message text as an `<attached-file name="…">` block (`core/helpers/chat-attachments.ts`), so API and CLI agents and chat memory read it alike; the chat shows it as a file chip and thread titles leave it out
- SQL that changes data always waits for the user's approval (API: `requireToolApproval`; CLI: the MCP `run_query` pauses for the chat's confirmation card). Strict/Safe Mode does not apply to the agent

### Workspaces

- Workspace must have at least one connection to be functional
- Deleting workspace cascades to all associated connections and state
- Connections belong to exactly one workspace; `workspaceId` is immutable after creation
- Deleting connection removes all associated tabs and state

## Commands

Defined in `package.json` (Bun or npm scripts).

- Install: `bun install`
- Web dev server: `bun run dev` (or `bun run nuxt:dev`)
- Nuxt build / static output: `bun run nuxt:build`, `bun run nuxt:generate`
- Electron: `bun run electron:dev`, `bun run electron:compile`, and packaging via
  `bun run electron:build`, `bun run electron:pack`, `bun run electron:build:mac-m`
- Storybook: `bun run storybook`
- Format / check: `bun run format`, `bun run format:check`
- Typecheck: `bun run typecheck`

## Tests And Verification

For any test task, load `.claude/skills/testing-orcaq/SKILL.md` first (exact
commands, fixture profiles, decision rules). Full reference: `docs/TESTING_GUIDE.md`.

- Unit: `bun test:unit` · Nuxt/component: `bun test:nuxt` · all Vitest: `bun test:all`
- API/integration: `bun test:api` (starts fixtures) or `bun test:api:raw` (fixtures already up)
- Playwright E2E: `bun test:e2e` or `bun test:e2e:raw`
- Fixtures: `bun test:fixtures:up`, `bun test:fixtures:down`

Rules:

- Any source change must pass `bun run typecheck` + `bun test:unit`; never call a
  task done while typecheck fails.
- Run the smallest relevant suite first; never start all fixtures to test one DB.
  Broaden only when the change scope requires it.
- Report the commands run, which failed, and whether failures relate to the change.
