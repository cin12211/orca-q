# OrcaQ Business Requirements

**Document Type:** Business Analysis - Requirements  
**Product:** OrcaQ  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](./OVERVIEW.md)
- [Product Brief](./PRODUCT_BRIEF.md)
- [User Flows](./USER_FLOWS.md)
- [Module index](./README.md#module-detail-documents)

## 1. Business Goals

| ID    | Goal                                                                               |
| ----- | ---------------------------------------------------------------------------------- |
| BG-01 | Friendly client for technical and non-technical users                              |
| BG-02 | Many engines (SQL, Redis, MongoDB, RabbitMQ, Kafka) with one consistent experience |
| BG-03 | Web, npx, Docker and desktop delivery                                              |
| BG-04 | Organize work by workspace                                                         |
| BG-05 | Make environment context visible through tags                                      |
| BG-06 | Reduce production mistakes through Strict Mode and Safe Mode                       |
| BG-07 | Let AI clients use saved connections safely (MCP, desktop)                         |

## 2. Functional Requirements

Each module document holds the detailed rules; this list is the summary.

### 2.1 Workspace — [Workspace](./modules/WORKSPACE.md)

| ID       | Requirement                                                                     |
| -------- | ------------------------------------------------------------------------------- |
| FR-WS-01 | Create, edit (name, icon, description), search and delete workspaces            |
| FR-WS-02 | Deleting a workspace removes its connections, tabs, query files, state and logs |
| FR-WS-03 | Opening a workspace requires choosing a connection                              |

### 2.2 Connection — [Connection](./modules/CONNECTION.md), [Families](./modules/DATABASE_FAMILIES.md)

| ID        | Requirement                                                                              |
| --------- | ---------------------------------------------------------------------------------------- |
| FR-CON-01 | Create connections by `string`, `form`, `file` (SQLite, DuckDB) or `managed` (D1, Turso) |
| FR-CON-02 | A new connection is saved only after a successful health check                           |
| FR-CON-03 | Failed tests show driver message, hint and detail, and keep the form                     |
| FR-CON-04 | SSL and SSH tunnel for network engines (no SSH for Kafka)                                |
| FR-CON-05 | Create an empty SQLite or DuckDB file with creation options, never overwriting           |
| FR-CON-06 | Enforce minimum versions for SQL Server, CockroachDB, Oracle                             |

### 2.3 Environment Tags & Strict Mode — [Env Tags](./modules/ENV_TAGS.md)

| ID        | Requirement                                                                         |
| --------- | ----------------------------------------------------------------------------------- |
| FR-TAG-01 | Seed `prod` (strict), `uat`, `test`, `dev`, `local`                                 |
| FR-TAG-02 | Create, edit and delete custom tags (unique name, ≤10 chars, 14 colors)             |
| FR-TAG-03 | Opening a strict connection requires typing `this is prod`                          |
| FR-TAG-04 | Strict connections force Safe Mode for Quick Query and Schemas context-menu changes |
| FR-TAG-05 | Broker writes on strict connections ask for confirmation                            |

### 2.4 SQL Workflows

| ID        | Requirement                                                                                                             |
| --------- | ----------------------------------------------------------------------------------------------------------------------- |
| FR-SQL-01 | Browse schemas (incl. system schemas for PostgreSQL, MySQL, MariaDB), tables, views, functions; DuckDB macros read-only |
| FR-SQL-02 | Quick Query: filter, sort, paginate, edit, delete, export, structure view — [Quick Query](./modules/QUICK_QUERY.md)     |
| FR-SQL-03 | Raw Query: run one or several statements, stream, chart, export, edit results — [Raw Query](./modules/RAW_QUERY.md)     |
| FR-SQL-04 | ERD with five auto layouts — [ERD](./modules/ERD.md)                                                                    |
| FR-SQL-05 | PostgreSQL roles and permissions — [Role & Permission](./modules/ROLE_PERMISSION.md)                                    |

### 2.5 NoSQL and Brokers

| ID        | Requirement                                                                                          |
| --------- | ---------------------------------------------------------------------------------------------------- |
| FR-NSQ-01 | MongoDB: browse, filter, edit, insert, export documents — [MongoDB](./modules/MONGODB.md)            |
| FR-NSQ-02 | Redis: key browser, TTL, delete, commands, Pub/Sub — [Redis](./modules/REDIS.md)                     |
| FR-BRK-01 | RabbitMQ: browse, peek (requeue), publish, users, administration — [RabbitMQ](./modules/RABBITMQ.md) |
| FR-BRK-02 | Kafka: topics, read without commit, live tail, consumer lag, produce — [Kafka](./modules/KAFKA.md)   |
| FR-BRK-03 | Never delete messages, purge queues or reset offsets                                                 |

### 2.6 Operations

| ID        | Requirement                                                                                     |
| --------- | ----------------------------------------------------------------------------------------------- |
| FR-OPS-01 | Instance Insights for every family — [Instance Insights](./modules/INSTANCE_INSIGHTS.md)        |
| FR-OPS-02 | Backup & Restore with native tools; Schema Diff — [Database Tools](./modules/DATABASE_TOOLS.md) |

### 2.7 App

| ID        | Requirement                                                                               |
| --------- | ----------------------------------------------------------------------------------------- |
| FR-APP-01 | Global settings, app backup, restore and reset — [Settings](./modules/GLOBAL_SETTINGS.md) |
| FR-APP-02 | Built-in MCP server with per-session access — [MCP Server](./modules/MCP_SERVER.md)       |
| FR-APP-03 | Command Palette — [Command Palette](./modules/COMMAND_PALETTE.md)                         |

## 3. Business Rules

| ID    | Rule                                                                                        |
| ----- | ------------------------------------------------------------------------------------------- |
| BR-01 | A connection belongs to exactly one workspace; `workspaceId` never changes                  |
| BR-02 | Family decides visible panels, tabs and tools; hidden features carry a reason               |
| BR-03 | Users & Roles (SQL) and AI Agent are shown only for PostgreSQL                              |
| BR-04 | A failed re-test never deletes or changes a saved connection                                |
| BR-05 | SQLite file and DuckDB need the desktop app; DuckDB unavailable on Intel Mac                |
| BR-06 | System tags cannot be deleted; `prod` is strict by default                                  |
| BR-07 | Strict connections: typed phrase to open, forced Safe Mode, confirmation for broker writes  |
| BR-08 | Broker features stay non-destructive, except RabbitMQ administration guarded by Strict Mode |
| BR-09 | MCP read-only sessions cannot change data; DuckDB and broker MCP tools are always read-only |
| BR-10 | Multi-statement Raw Query runs stop at the first error and use no transaction               |

## 4. Non-Functional Requirements

| ID     | Requirement                                                                                         |
| ------ | --------------------------------------------------------------------------------------------------- |
| NFR-01 | Friendly UI for non-specialists                                                                     |
| NFR-02 | Environment context visible near risky actions                                                      |
| NFR-03 | Actionable errors (driver message, hint, detail)                                                    |
| NFR-04 | Large data stays responsive: streaming results, lazy schema metadata, ERD draws only visible tables |
| NFR-05 | MCP endpoint accepts only local requests                                                            |

## 5. Acceptance Criteria (cross-module)

- Given a project has dev, uat and prod, when connections are created, then each can be tagged and the prod one asks for `this is prod` on open.
- Given a Kafka connection, when the activity bar renders, then only Schemas and Database Tools appear.
- Given Safe Mode is off and the connection is strict, when the user saves rows, then the SQL preview appears.
- Given an MCP read-only session, when the client runs `DELETE`, then it is rejected.

## 6. Open Questions

| ID    | Question                                                                             |
| ----- | ------------------------------------------------------------------------------------ |
| OQ-01 | Should Raw Query, Redis and MongoDB changes on strict connections need confirmation? |
| OQ-02 | Should workspaces support sharing and roles?                                         |
| OQ-03 | Should credentials move to platform secure storage?                                  |
