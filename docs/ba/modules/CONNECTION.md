# Connection Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Connection  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Database Types & Families](./DATABASE_FAMILIES.md)
- [Workspace Module](./WORKSPACE.md)
- [Environment Tags Module](./ENV_TAGS.md)
- [Database Tools Module](./DATABASE_TOOLS.md)

## 1. Module Purpose

The Connection module manages database and broker targets inside a workspace. A connection usually represents one project environment, such as `local`, `dev`, `test`, `uat` or `prod`.

Business meaning: if a workspace is the project, a connection is one environment of that project.

## 2. Business Value

| Value                 | Description                                                                     |
| --------------------- | ------------------------------------------------------------------------------- |
| Environment mapping   | Users map each project environment to its own connection                        |
| Multi-engine access   | One app covers SQL databases, Redis, MongoDB, RabbitMQ and Kafka                |
| Safer setup           | New connections must pass a health check before they are saved                  |
| Flexible input        | Connect by connection string, structured form, local file or managed provider   |
| Clear project context | Each connection belongs to exactly one workspace and can carry environment tags |

## 3. Data Model

Source: `core/types/entities/connection.entity.ts`.

```ts
interface Connection {
  id: string;
  workspaceId: string;
  name: string;
  type: DatabaseClientType;
  method: EConnectionMethod; // 'string' | 'form' | 'file' | 'managed'
  providerKind?: EConnectionProviderKind;
  connectionString?: string;
  host?: string;
  port?: string;
  username?: string;
  password?: string;
  database?: string;
  serviceName?: string; // Oracle
  filePath?: string; // SQLite / DuckDB file
  managedSqlite?: IManagedSqliteConfig; // Cloudflare D1 / Turso
  broker?: IBrokerConfig; // RabbitMQ vhost / Kafka brokers + SASL
  ssl?: ISSLConfig;
  ssh?: ISSHConfig;
  tagIds?: string[];
  createdAt: string;
  updatedAt?: string;
}
```

| Field           | Business Meaning                                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`          | Database engine, see [Database Types & Families](./DATABASE_FAMILIES.md)                                                                             |
| `method`        | How the connection is defined: `string`, `form`, `file` or `managed`                                                                                 |
| `providerKind`  | Transport: `direct-sql`, `sqlite-file`, `duckdb-file`, `cloudflare-d1`, `turso`, `redis-direct`, `mongodb-direct`, `rabbitmq-direct`, `kafka-direct` |
| `serviceName`   | Oracle structured target, used instead of `database`                                                                                                 |
| `filePath`      | Local SQLite or DuckDB file (desktop only)                                                                                                           |
| `managedSqlite` | D1: account ID, database ID/name, API token. Turso: URL, auth token, optional branch                                                                 |
| `broker`        | RabbitMQ: default `vhost`. Kafka: `brokers` (`host:port` list), client ID, SASL mechanism                                                            |
| `ssl`           | Mode `disable`, `preferred`, `require`, `verify-ca` or `verify-full`, plus optional CA, cert and key                                                 |
| `ssh`           | SSH tunnel host, port, user, password or private key                                                                                                 |
| `tagIds`        | Environment tags on the connection                                                                                                                   |

## 4. Connection Methods

Source: `components/modules/connection/hooks/useConnectionForm.ts`, `useBrokerConnectionForm.ts`.

| Engine                                                                      | Methods offered               |
| --------------------------------------------------------------------------- | ----------------------------- |
| PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, CockroachDB, Redis, MongoDB | `string`, `form`              |
| SQLite                                                                      | `file`, `managed` (D1, Turso) |
| DuckDB                                                                      | `file`                        |
| RabbitMQ, Kafka                                                             | `string`, `form`              |

Connection string formats:

| Engine      | Format                                                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PostgreSQL  | `postgresql://user:password@host:port/database`                                                                                                        |
| MySQL       | `mysql://user:password@host:port/database`                                                                                                             |
| MariaDB     | `mariadb://user:password@host:port/database`                                                                                                           |
| Oracle      | `oracledb://user:password@host:port/serviceName`                                                                                                       |
| SQL Server  | ADO.NET `Server=host,1433;Database=db;User Id=user;Password=…` or `sqlserver://user:password@host:1433/database`                                       |
| CockroachDB | `postgresql://user:password@host:26257/database?sslmode=verify-full` with the CockroachDB type selected                                                |
| SQLite      | `sqlite3:///absolute/path/to/database.sqlite` (generated from the file path)                                                                           |
| DuckDB      | `duckdb:///absolute/path/to/database.duckdb` (generated from the file path)                                                                            |
| RabbitMQ    | `amqp(s)://user:pass@host[:port]/vhost[?management_port=15672]`. The AMQP port is ignored; OrcaQ talks to the Management API on 15672 (15671 over TLS) |
| Kafka       | `kafka://[user:pass@]host:port[,host:port][?sasl=PLAIN&ssl=true]`, `kafka+ssl://…`, or a bare broker list                                              |

Default ports: PostgreSQL 5432, MySQL/MariaDB 3306, Redis 6379, MongoDB 27017, SQL Server 1433, Oracle 1521, CockroachDB 26257, RabbitMQ 15672, Kafka 9092.

Network connections can add SSL and an SSH tunnel. Kafka connections have no SSH tunnel.

## 5. New Database File (SQLite and DuckDB)

From the connection form, the user can create an empty database file: pick a name and a folder, and set options written to the file at creation.

| Engine | Options                                                             |
| ------ | ------------------------------------------------------------------- |
| SQLite | Journal mode (DELETE or WAL), page size, text encoding, auto vacuum |
| DuckDB | Storage compatibility ("Compatible with"), block size               |

Existing files are never overwritten. A typed DuckDB path must already exist. Source: `core/constants/database-file-options.ts`, `server/api/managment-connection/create-database-file.post.ts`.

## 6. Create Connection Flow

```mermaid
flowchart TD
    Workspace["Open workspace"] --> OpenModal["Open create connection modal"]
    OpenModal --> SelectDb["Step 1: select database type card"]
    SelectDb --> SelectMethod["Step 2: choose method"]
    SelectMethod --> EnterDetails["Enter details, SSL / SSH, tags"]
    EnterDetails --> HealthCheck["Test connection (health check)"]
    HealthCheck --> Success{"Connected?"}
    Success -->|Yes| Save["Save connection"]
    Success -->|No| Error["Show message, hint and technical detail; keep form"]
    Error --> EnterDetails
    Save --> List["Connection appears in workspace"]
```

- The type picker supports arrow keys and `Enter`. Cloudflare D1 and Turso have their own cards that jump to the managed form.
- Pressing **Save** on a new connection runs the health check first; if it fails, nothing is saved.
- Failed tests show the real driver message, a hint and a collapsible technical detail.
- The health check endpoint is `POST /api/managment-connection/health-check`.

## 7. Edit, Open and Delete

| Action | Behavior                                                                                                                              |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Edit   | Loads the saved type, method, values and tags. Saving an edit does **not** re-run the health check                                    |
| Open   | If the connection carries a Strict Mode tag, the Production Environment Warning appears first (see [Environment Tags](./ENV_TAGS.md)) |
| Delete | Asks for confirmation in the connection list. On desktop, deleting also removes the connection's tabs and Quick Query logs            |

A failed re-test never deletes or changes a saved connection.

## 8. Default UX Behavior

| Default                    | Value                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------- |
| Selected type (SQL form)   | PostgreSQL                                                                                  |
| Connection name (SQL form) | `my-abc-db`; picking a file can rename it from the file name while the default is unchanged |
| Connection name (brokers)  | `my-rabbitmq`, `my-kafka`                                                                   |
| Method (network engines)   | `string`                                                                                    |
| Tags                       | `dev` when that tag exists                                                                  |
| RabbitMQ vhost             | `/`                                                                                         |

## 9. Business Rules

| ID        | Rule                                                                                                      |
| --------- | --------------------------------------------------------------------------------------------------------- |
| CON-BR-01 | A connection belongs to exactly one workspace; `workspaceId` does not change after creation               |
| CON-BR-02 | Connection name is required                                                                               |
| CON-BR-03 | A new connection is saved only after a successful health check                                            |
| CON-BR-04 | Editing a saved connection does not re-run the health check                                               |
| CON-BR-05 | A failed health check keeps the entered details and shows an actionable driver message                    |
| CON-BR-06 | SQLite (file) and DuckDB need the desktop app; the server refuses DuckDB unless `ORCAQ_DESKTOP_RUNTIME=1` |
| CON-BR-07 | DuckDB is unavailable on Intel Mac                                                                        |
| CON-BR-08 | Oracle structured form uses `serviceName`, not `database`                                                 |
| CON-BR-09 | D1 and Turso use method `managed` and stay on the SQL family path                                         |
| CON-BR-10 | SQL Server, CockroachDB and Oracle older than the minimum version fail the health check                   |
| CON-BR-11 | RabbitMQ settings live in `broker.rabbitmq`, Kafka settings in `broker.kafka`                             |
| CON-BR-12 | A connection can have several environment tags                                                            |
| CON-BR-13 | Opening a connection with a Strict Mode tag requires typing the confirmation phrase                       |

## 10. Acceptance Criteria

- Given a user creates a connection, when the health check succeeds, then the connection is saved in the current workspace.
- Given the health check fails, when the user reads the error, then the form keeps the entered details and shows message, hint and detail.
- Given a user selects Oracle and the form method, when entering the target, then the form asks for a service name.
- Given the app runs in a browser, when the user tests a SQLite or DuckDB file connection, then the app says file connections need the desktop app.
- Given a user pastes an `amqp://` string, when the connection is tested, then OrcaQ uses the Management API port, not the AMQP port.
- Given a user edits a saved connection, when they save, then no health check runs.

## 11. Open Questions

| ID     | Question                                                                                            |
| ------ | --------------------------------------------------------------------------------------------------- |
| CON-Q1 | Should editing a connection require re-testing before save?                                         |
| CON-Q2 | Should passwords move to a platform keychain by default?                                            |
| CON-Q3 | Should deleting a connection in the browser runtime also remove its tabs and logs, as desktop does? |
