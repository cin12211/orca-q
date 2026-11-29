# Database Types & Families

**Document Type:** Business Analysis - Module Detail  
**Module:** Database Types, Families and Feature Gating  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Connection Module](./CONNECTION.md)
- [Environment Tags Module](./ENV_TAGS.md)
- [Database Tools Module](./DATABASE_TOOLS.md)
- [Instance Insights Module](./INSTANCE_INSIGHTS.md)
- [MongoDB Module](./MONGODB.md), [Redis Module](./REDIS.md), [RabbitMQ Module](./RABBITMQ.md), [Kafka Module](./KAFKA.md)

## 1. Module Purpose

OrcaQ connects to relational databases, NoSQL stores and message brokers. Each connection resolves to a **family**, and the family decides which sidebar panels, tabs, tools and empty states the user sees. Some features are further limited per database type.

Business meaning: users only see workflows that work for the engine they opened, and unsupported features are hidden or explained instead of failing.

## 2. Supported Database Types

| Type value    | Product name          | Family     | Status in the type picker | Notes                                                                |
| ------------- | --------------------- | ---------- | ------------------------- | -------------------------------------------------------------------- |
| `postgres`    | PostgreSQL            | `sql`      | Supported                 | Broadest feature set                                                 |
| `mysql`       | MySQL                 | `sql`      | Beta                      |                                                                      |
| `mariadb`     | MariaDB               | `sql`      | Beta                      |                                                                      |
| `oracledb`    | Oracle                | `sql`      | Beta                      | Oracle 19c and newer; form uses `serviceName`                        |
| `mssql`       | SQL Server            | `sql`      | Beta                      | SQL Server 2017+ or Azure SQL                                        |
| `cockroachdb` | CockroachDB           | `sql`      | Beta                      | v23.2+; uses the PostgreSQL code path                                |
| `sqlite3`     | SQLite                | `sql`      | Beta                      | Local file (desktop only)                                            |
| `sqlite3`     | Cloudflare D1         | `sql`      | Beta                      | Managed SQLite over the Cloudflare API, own card in the picker       |
| `sqlite3`     | Turso                 | `sql`      | Beta                      | Managed libSQL endpoint with optional branch, own card in the picker |
| `duckdb`      | DuckDB                | `sql`      | Beta                      | Local file, desktop only, not available on Intel Mac                 |
| `redis`       | Redis                 | `redis`    | Beta                      |                                                                      |
| `mongodb`     | MongoDB               | `mongodb`  | Beta                      |                                                                      |
| `rabbitmq`    | RabbitMQ              | `rabbitmq` | Beta                      | RabbitMQ 3.12+ through the Management HTTP API                       |
| `kafka`       | Apache Kafka          | `kafka`    | Beta                      | Kafka 3.5+                                                           |
| —             | MotherDuck, Snowflake | —          | Coming soon (disabled)    | Shown in the picker but cannot be selected                           |

Source: `components/modules/connection/constants/index.ts`, `core/constants/database-client-type.ts`.

## 3. Minimum Server Versions

| Engine      | Minimum         | Behavior                                                    |
| ----------- | --------------- | ----------------------------------------------------------- |
| SQL Server  | SQL Server 2017 | Azure SQL is supported. Older servers fail the health check |
| CockroachDB | v23.2           | Older servers fail the health check                         |
| Oracle      | Oracle 19c      | Older servers fail the health check                         |
| RabbitMQ    | 3.12            | Stated in product copy                                      |
| Kafka       | 3.5             | Stated in product copy                                      |

The connection form shows the minimum version note for SQL Server, CockroachDB and Oracle (`core/constants/minimum-server-versions.ts`).

## 4. Family Capability Profiles

Source: `core/constants/connection-capabilities.ts`.

| Family     | Sidebar panels (activity bar)                                   | Default panel | Raw SQL | Query files | ERD | Users & Roles        | Database Tools |
| ---------- | --------------------------------------------------------------- | ------------- | ------- | ----------- | --- | -------------------- | -------------- |
| `sql`      | Explorer, Schemas, ERD, Users & Roles, Database Tools, AI Agent | Schemas       | Yes     | Yes         | Yes | Yes (see §5)         | Yes            |
| `redis`    | Explorer, Schemas (Redis browser), Database Tools, AI Agent     | Schemas       | No      | Yes         | No  | No                   | Yes            |
| `mongodb`  | Schemas (database / collection tree)                            | Schemas       | No      | No          | No  | No                   | No             |
| `rabbitmq` | Schemas (broker browser), Users & Roles, Database Tools         | Schemas       | No      | No          | No  | Yes (RabbitMQ users) | Yes            |
| `kafka`    | Schemas (broker browser), Database Tools                        | Schemas       | No      | No          | No  | No                   | Yes            |

When a feature is hidden for a family, the profile carries a reason string, for example "ER diagrams are not available for message brokers."

## 5. Per-Type Limits Inside the SQL Family

Source: `components/modules/app-shell/activity-bar/constants/activityBarVisibility.ts`, `core/constants/database-client-type.ts`, `components/modules/management/database-tools/ManagementDatabaseTools.vue`.

| Feature             | Available for                             | Hidden or disabled for                                                      |
| ------------------- | ----------------------------------------- | --------------------------------------------------------------------------- |
| Users & Roles panel | PostgreSQL                                | MySQL, MariaDB, SQLite, DuckDB, SQL Server, CockroachDB, Oracle (and Redis) |
| AI Agent panel      | PostgreSQL                                | MySQL, MariaDB, Oracle, SQLite, DuckDB, SQL Server, CockroachDB (and Redis) |
| Backup & Restore    | PostgreSQL, MySQL, MariaDB, SQLite (file) | Not listed: SQL Server, CockroachDB, Oracle. Disabled: DuckDB, D1, Turso    |
| Instance Insights   | All SQL types                             | Disabled for D1 and Turso                                                   |
| Schema Diff         | All SQL types                             | Disabled for D1 and Turso                                                   |
| Functions section   | SQL types                                 | DuckDB shows a read-only **Macros** section instead                         |

D1 and Turso stay on the SQL family path; their limited tools show a clear unavailable message instead of redirecting away.

## 6. Desktop-Only Types

| Rule                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SQLite file connections need the desktop app; outside it the test reports "file connections are available only in the desktop app"                                                     |
| DuckDB needs the desktop app. The server refuses DuckDB connections and new database files unless `ORCAQ_DESKTOP_RUNTIME=1`, because DuckDB SQL can read any file the server can reach |
| DuckDB is unavailable on Intel Mac: the card and saved DuckDB connections are locked there and the server refuses them                                                                 |

## 7. Message Broker Safety Rules

- Broker features are non-destructive: browse, peek (RabbitMQ requeues, Kafka reads without committing), and a test publish/produce.
- No delete messages, purge queues or reset offsets.
- Publishing, producing and every RabbitMQ management change ask for Strict Mode confirmation on strict connections (see [Environment Tags](./ENV_TAGS.md)).
- Exceptions to "non-destructive" are the RabbitMQ management actions described in [RabbitMQ](./RABBITMQ.md).

## 8. Business Rules

| ID        | Rule                                                                                    |
| --------- | --------------------------------------------------------------------------------------- |
| FAM-BR-01 | Every connection resolves to exactly one family from its type, method and provider kind |
| FAM-BR-02 | D1 and Turso use type `sqlite3` with method `managed` and resolve to the `sql` family   |
| FAM-BR-03 | The family decides visible sidebar panels, allowed tab types and the default panel      |
| FAM-BR-04 | Per-type lists further hide Users & Roles and AI Agent inside the SQL family            |
| FAM-BR-05 | Hidden features carry a user-facing reason instead of failing silently                  |
| FAM-BR-06 | Redis hides Schemas metadata, ERD, Users & Roles, Schema Diff and SQL Backup & Restore  |
| FAM-BR-07 | RabbitMQ and Kafka have no SQL surfaces, no query files, no ERD and no AI Agent         |

## 9. Acceptance Criteria

- Given a MySQL connection is open, when the activity bar renders, then Users & Roles and AI Agent are not shown.
- Given a Cloudflare D1 connection is open, when Database Tools opens, then Instance Insights and Schema Diff are disabled with an explanation.
- Given the app runs in a browser, when the user tests a DuckDB or SQLite file connection, then the test explains it needs the desktop app.
- Given a Kafka connection is open, when the activity bar renders, then only Schemas and Database Tools are shown.
