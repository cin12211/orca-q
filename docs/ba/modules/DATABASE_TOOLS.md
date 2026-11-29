# Database Tools Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Database Tools (Backup & Restore, Schema Diff, family tools)  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Database Types & Families](./DATABASE_FAMILIES.md)
- [Instance Insights Module](./INSTANCE_INSIGHTS.md)
- [Redis Module](./REDIS.md), [RabbitMQ Module](./RABBITMQ.md), [Kafka Module](./KAFKA.md)
- [Global Settings Module](./GLOBAL_SETTINGS.md) (app data backup, not database backup)

## 1. Module Purpose

The Database Tools sidebar panel groups maintenance tools for the active connection. Its content depends on the family.

| Family     | Tools                                                    |
| ---------- | -------------------------------------------------------- |
| `sql`      | Backup & Restore, Instance Insights, Schema Diff         |
| `redis`    | Instance Insights, Pub/Sub                               |
| `rabbitmq` | Overview, Connections & Channels, Management Definitions |
| `kafka`    | Cluster Overview, Topics, Consumer Groups                |
| `mongodb`  | No Database Tools panel                                  |

## 2. SQL Tool Availability

Source: `components/modules/management/database-tools/ManagementDatabaseTools.vue`.

| Engine                                  | Backup & Restore                                  | Instance Insights | Schema Diff |
| --------------------------------------- | ------------------------------------------------- | ----------------- | ----------- |
| PostgreSQL, MySQL, MariaDB, SQLite file | Yes                                               | Yes               | Yes         |
| DuckDB                                  | Disabled ("not available for DuckDB connections") | Yes               | Yes         |
| SQL Server, CockroachDB, Oracle         | Not listed                                        | Yes (read-only)   | Yes         |
| Cloudflare D1, Turso                    | Disabled                                          | Disabled          | Disabled    |

## 3. Backup & Restore

Uses native command-line tools on the machine running OrcaQ.

| Engine     | Tools                                | Formats       |
| ---------- | ------------------------------------ | ------------- |
| PostgreSQL | `pg_dump` / `pg_restore` / `psql`    | custom, plain |
| MySQL      | `mysqlpump` or `mysqldump` / `mysql` | plain         |
| MariaDB    | `mysqlpump` or `mysqldump` / `mysql` | plain         |
| SQLite     | `sqlite3 .dump` / `sqlite3`          | plain         |

- Backup asks for a save folder when it runs and shows transfer progress.
- A tool selector shows which tools were found; **Check Again** rescans after installing tools. On packaged macOS the app adds common Homebrew, `/usr/local/bin` and Postgres.app paths.
- Restore takes a dropped file and requires typing `restore backup` before it runs.

## 4. Schema Diff

- Compares the current connection (source) with another saved connection (target).
- Shows a diff tree of tables, views and functions, and generates sync SQL in the target's dialect (correct quoting for SQL Server, Oracle and MySQL).
- Counts destructive statements in the generated SQL. OrcaQ shows the SQL; it does not run it from this screen.
- Form-based connections are used with their own fields, so passwords with special characters work.

## 5. Business Rules

| ID        | Rule                                                                                                             |
| --------- | ---------------------------------------------------------------------------------------------------------------- |
| DBT-BR-01 | Tools shown depend on the connection family                                                                      |
| DBT-BR-02 | Backup & Restore is not offered for SQL Server, CockroachDB and Oracle, and is disabled for DuckDB, D1 and Turso |
| DBT-BR-03 | D1 and Turso disable Instance Insights and Schema Diff with an explanation                                       |
| DBT-BR-04 | Restore requires typing `restore backup`                                                                         |
| DBT-BR-05 | Schema Diff generates SQL but does not execute it                                                                |

## 6. Acceptance Criteria

- Given a DuckDB connection, when Database Tools opens, then Backup & Restore is disabled with its reason.
- Given `pg_dump` is installed after opening the tool, when the user clicks Check Again, then it is detected.
- Given two PostgreSQL connections, when Schema Diff runs, then a diff tree and sync SQL appear.
