# OrcaQ Overview

**Document Type:** Business Analysis - Product Overview  
**Product:** OrcaQ  
**Last Updated:** 2026-11-29

---

## 1. Product Summary

OrcaQ is a database client for SQL databases, Redis, MongoDB and message brokers (RabbitMQ, Kafka). It organizes work by workspace, marks environments with tags, and adds Strict Mode guardrails for production.

- A **workspace** is a project or business context.
- A **connection** is one database or broker target inside a workspace.
- A connection resolves to a **family** (`sql`, `redis`, `mongodb`, `rabbitmq`, `kafka`) that decides which features appear.
- An **environment tag** (`local`, `dev`, `test`, `uat`, `prod` or custom) marks the environment; a Strict Mode tag adds confirmations.
- **Workspace state** remembers the active schema and tab per connection.

## Related Documents

- [Product Brief](./PRODUCT_BRIEF.md)
- [Requirements](./REQUIREMENTS.md)
- [User Flows](./USER_FLOWS.md)
- [Module index](./README.md#module-detail-documents)

## 2. Supported Platforms

| Platform    | Notes                                                                 |
| ----------- | --------------------------------------------------------------------- |
| Web app     | Browser storage; no file databases                                    |
| npx         | Quick local start                                                     |
| Docker      | Self-hosted                                                           |
| Desktop app | macOS and Linux; file databases (SQLite, DuckDB), MCP server, updater |

See [Desktop App](./modules/DESKTOP_APP.md).

## 3. Supported Engines

| Family     | Engines                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `sql`      | PostgreSQL, MySQL, MariaDB, Oracle 19c+, SQL Server 2017+ / Azure SQL, CockroachDB v23.2+, SQLite (file), Cloudflare D1, Turso, DuckDB (desktop, beta) |
| `redis`    | Redis                                                                                                                                                  |
| `mongodb`  | MongoDB                                                                                                                                                |
| `rabbitmq` | RabbitMQ 3.12+ (Management HTTP API)                                                                                                                   |
| `kafka`    | Apache Kafka 3.5+                                                                                                                                      |

PostgreSQL is fully supported; the others are beta. MotherDuck and Snowflake are listed as coming soon. Details and feature gating: [Database Types & Families](./modules/DATABASE_FAMILIES.md).

## 4. Domain Model

```mermaid
flowchart TD
    User["User"] --> Workspace["Workspace"]
    Workspace --> WorkspaceState["Workspace State"]
    Workspace --> Conn["Connections"]
    Workspace --> Files["Query files"]
    Conn --> Family["Family: sql / redis / mongodb / rabbitmq / kafka"]
    Conn --> Tags["Environment tags (global)"]
    Tags --> Strict["Strict Mode"]
    WorkspaceState --> ActiveSchema["Active schema per connection"]
    WorkspaceState --> ActiveTab["Active tab per connection"]
```

## 5. Modules

| Module                                                                                                                       | Purpose                                       |
| ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| [Workspace](./modules/WORKSPACE.md)                                                                                          | Project container                             |
| [Workspace State](./modules/WORKSPACE_STATE.md)                                                                              | Remembered schema and tab                     |
| [Connection](./modules/CONNECTION.md)                                                                                        | Targets, methods, health check                |
| [Database Types & Families](./modules/DATABASE_FAMILIES.md)                                                                  | Engines and feature gating                    |
| [Environment Tags & Strict Mode](./modules/ENV_TAGS.md)                                                                      | Environment labels and guardrails             |
| [Tab Container](./modules/TAB_CONTAINER.md)                                                                                  | Workbench tabs                                |
| [Explorer](./modules/EXPLORER.md)                                                                                            | Query files                                   |
| [Command Palette](./modules/COMMAND_PALETTE.md)                                                                              | Keyboard search and commands                  |
| [Quick Query](./modules/QUICK_QUERY.md)                                                                                      | SQL table grid, structure, editing            |
| [Raw Query](./modules/RAW_QUERY.md)                                                                                          | SQL editor, multi-statement runs, charts      |
| [ERD](./modules/ERD.md)                                                                                                      | Relationship diagrams, auto layouts           |
| [Role & Permission](./modules/ROLE_PERMISSION.md)                                                                            | PostgreSQL users and roles                    |
| [MongoDB](./modules/MONGODB.md), [Redis](./modules/REDIS.md), [RabbitMQ](./modules/RABBITMQ.md), [Kafka](./modules/KAFKA.md) | Family workspaces                             |
| [Instance Insights](./modules/INSTANCE_INSIGHTS.md)                                                                          | Server health per family                      |
| [Database Tools](./modules/DATABASE_TOOLS.md)                                                                                | Backup & Restore, Schema Diff, family tools   |
| [Global Settings](./modules/GLOBAL_SETTINGS.md)                                                                              | Preferences, app backup                       |
| [MCP Server](./modules/MCP_SERVER.md)                                                                                        | AI clients access saved connections (desktop) |
| [Desktop App](./modules/DESKTOP_APP.md)                                                                                      | Distribution, startup, updates                |
| [Agent](./modules/AGENT.md)                                                                                                  | AI chat (PostgreSQL only)                     |

## 6. Main Journey

```mermaid
flowchart LR
    Start["Open OrcaQ"] --> WS["Select or create workspace"]
    WS --> Conn["Create connection + tag"]
    Conn --> Test["Health check, then save"]
    Test --> Open["Open connection (Strict Mode phrase if prod)"]
    Open --> Work["Browse, query, edit, monitor"]
    Work --> Save["State and tabs saved"]
```

## 7. BA Principles

- Speak project and environment language, not only driver language.
- Keep workspace, connection and environment visible to prevent wrong-environment mistakes.
- Production work needs deliberate confirmation (Strict Mode).
- Hide or explain features an engine cannot support.
