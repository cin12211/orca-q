# MCP Server Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Built-in MCP Server (desktop only)  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Database Types & Families](./DATABASE_FAMILIES.md)
- [Global Settings Module](./GLOBAL_SETTINGS.md)
- [Desktop App Module](./DESKTOP_APP.md)

## 1. Module Purpose

The desktop app can act as an MCP server so AI clients (Claude Code, Codex, Cursor, Claude Desktop) work with saved connections. Credentials are never sent to the client.

## 2. Setup

- Turn on in **Settings → MCP Server** (desktop only; off by default).
- Endpoint shares the app's port, for example `http://127.0.0.1:29092/mcp`, over Streamable HTTP.
- Only local requests are accepted: the request must come from loopback and `Host` / `Origin` must be loopback too, which blocks DNS rebinding (`server/infrastructure/mcp/request-guard.ts`).

## 3. Sessions

| Feature                | Description                                                                                                                  |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| One session per client | Each has its own bearer token (hidden by default, reveal, copy, regenerate)                                                  |
| Access                 | **No access**, **Read only** or **Read & write**, per workspace and per connection                                           |
| Require auth token     | Can be turned off so a local client connects without `Authorization`; only one session at a time may do this                 |
| Client setup           | Copy-ready config for Claude Code (`claude mcp add`), Codex (`~/.codex/config.toml`), Claude Desktop / Cursor (`mcp-remote`) |

## 4. Tools

| Family   | Tools                                                                                                                                                         |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All      | `list_connections` (reports each connection's `family`: `sql`, `rabbitmq`, `kafka`)                                                                           |
| SQL      | `list_schemas`, `list_tables`, `describe_table`, `run_query`, `explain_query` for PostgreSQL, CockroachDB, MySQL, MariaDB, SQL Server, SQLite, DuckDB, Oracle |
| RabbitMQ | Read-only `rabbitmq_*`: overview, queues, exchanges, peek (requeued), users, policies                                                                         |
| Kafka    | Read-only `kafka_*`: overview, topics, read messages (no commit), consumer groups                                                                             |

`explain_query` is not available for SQL Server or Oracle. Redis and MongoDB are not served.

## 5. Read-Only Enforcement

| Engine                                          | How a read-only session is enforced                                                                                              |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| All SQL                                         | SQL guard first: single statement, no write keywords                                                                             |
| PostgreSQL, CockroachDB, MySQL, MariaDB, Oracle | Query runs inside a database read-only scope that is rolled back                                                                 |
| SQLite                                          | `PRAGMA query_only`                                                                                                              |
| SQL Server                                      | Transaction that is always rolled back                                                                                           |
| DuckDB                                          | Always read-only, whatever the access level: each query opens a throwaway read-only instance with `enable_external_access=false` |
| Brokers                                         | Broker tools never write, whatever the access level                                                                              |

## 6. Business Rules

| ID        | Rule                                                                |
| --------- | ------------------------------------------------------------------- |
| MCP-BR-01 | The MCP server exists only in the desktop app and is off by default |
| MCP-BR-02 | Only loopback requests with loopback `Host` / `Origin` are accepted |
| MCP-BR-03 | Access is set per workspace and per connection for each session     |
| MCP-BR-04 | At most one session can skip the auth token                         |
| MCP-BR-05 | Credentials are never returned to the client                        |
| MCP-BR-06 | DuckDB and broker tools are always read-only                        |
