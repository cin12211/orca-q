# Instance Insights Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Instance Insights  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Database Types & Families](./DATABASE_FAMILIES.md)
- [Database Tools Module](./DATABASE_TOOLS.md)
- [Redis Module](./REDIS.md), [MongoDB Module](./MONGODB.md), [RabbitMQ Module](./RABBITMQ.md), [Kafka Module](./KAFKA.md)
- [Environment Tags Module](./ENV_TAGS.md)

## 1. Module Purpose

Instance Insights gives an operational view of the connected server: activity, sessions, configuration, storage and replication. Some engines also allow admin actions such as cancelling a query or killing a session.

Business meaning: users check runtime health without leaving OrcaQ.

## 2. Entry Points

- Database Tools panel → Instance Insights (SQL), Redis Tools → Instance Insights, Broker Tools → Overview / Cluster Overview.
- "+" tab menu → Instance insights.
- Route `/[workspaceId]/[connectionId]/instance-insights`.

Disabled for Cloudflare D1 and Turso.

## 3. Panel by Family

Source: `components/modules/instance-insights/constants/insightsPanelRegistry.ts`. The host picks the panel from the connection family; every panel receives the same `connection` prop.

| Family / engine | Panel                             | Sections                                                                                                                | Admin actions                                                                 |
| --------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| PostgreSQL      | `PostgresInstanceInsightsPanel`   | Activity (dashboard), State (sessions, locks), Configuration (searchable), Replication                                  | Cancel query, terminate connection, drop replication slot, toggle slot status |
| MySQL, MariaDB  | `GenericSqlInstanceInsightsPanel` | Overview, Sessions & Locks (sessions, lock waits, metadata locks), Configuration (variables), Replication               | Kill query, kill connection                                                   |
| SQLite          | Generic SQL                       | Overview (incl. attached databases), Storage Health (freelist, WAL, table inventory), Configuration (PRAGMA), Integrity | None (vacuum is only recommended)                                             |
| DuckDB          | Generic SQL                       | Overview (attached databases, storage), Configuration (settings)                                                        | None (read-only)                                                              |
| SQL Server      | Generic SQL                       | Overview, Sessions (running statements), Configuration                                                                  | None (read-only)                                                              |
| CockroachDB     | Generic SQL                       | Overview (nodes), Sessions (sessions, running statements), Configuration (session settings)                             | None (read-only)                                                              |
| Oracle          | Generic SQL                       | Overview (throughput), Sessions & Locks, Memory & Limits (SGA, PGA), Configuration, Data Guard                          | None (read-only)                                                              |
| Redis           | `RedisInstanceInsightsPanel`      | Overview, Keyspace, Memory, Performance, Persistence, Replication, Clients, Config                                      | Kill a client (with confirmation)                                             |
| MongoDB         | `MongoInstanceInsightsPanel`      | Overview (version, uptime, connections, operation rates), Replication (replica set members)                             | None                                                                          |
| RabbitMQ        | `RabbitInstanceInsightsPanel`     | Overview, Nodes, Connections, Channels, Virtual Hosts, Policies, Limits, Feature Flags, Ports & Contexts                | See [RabbitMQ](./RABBITMQ.md)                                                 |
| Kafka           | `KafkaInstanceInsightsPanel`      | Cluster overview: brokers, topics, partitions, under-replicated, offline partitions, consumer groups                    | None                                                                          |

SQL engines other than PostgreSQL load one view from `POST /api/instance-insights/view`; PostgreSQL uses the per-section endpoints in §6.

## 4. Refresh Behavior

| Behavior       | Rule                                                                                                                                   |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Initial load   | Fetch the panel's data when the tab opens                                                                                              |
| Auto refresh   | SQL panels refresh every 5 seconds (on by default); RabbitMQ offers Off / 5s / 10s / 30s, default 5s; Kafka has an Auto refresh switch |
| Silent refresh | Auto refresh updates data without the full loading state                                                                               |
| Inactive tab   | Auto refresh skips while the tab is not active                                                                                         |
| Configuration  | Search is debounced                                                                                                                    |
| No connection  | Data resets                                                                                                                            |

## 5. Admin Action Flow

```mermaid
flowchart TD
    Action["User triggers admin action"] --> Strict{"Broker change on strict connection?"}
    Strict -->|Yes| Confirm["Strict Mode confirmation"]
    Strict -->|No| Run["Run action"]
    Confirm -->|Confirmed| Run
    Run --> Result{"Success?"}
    Result -->|Yes| Toast["Success toast + refresh affected section"]
    Result -->|No| Fail["Failure toast with driver message"]
```

## 6. PostgreSQL API Areas

| Area          | Endpoint                                          |
| ------------- | ------------------------------------------------- |
| Dashboard     | `/api/instance-insights/dashboard`                |
| State         | `/api/instance-insights/state`                    |
| Configuration | `/api/instance-insights/configuration`            |
| Replication   | `/api/instance-insights/replication`              |
| Cancel query  | `/api/instance-insights/cancel-query`             |
| Terminate     | `/api/instance-insights/terminate-connection`     |
| Drop slot     | `/api/instance-insights/drop-slot`                |
| Toggle slot   | `/api/instance-insights/toggle-slot-status`       |
| Generic view  | `/api/instance-insights/view` (other SQL engines) |

## 7. Business Rules

| ID        | Rule                                                                                        |
| --------- | ------------------------------------------------------------------------------------------- |
| INS-BR-01 | The panel is chosen by connection family, and PostgreSQL vs other SQL inside the SQL family |
| INS-BR-02 | SQL Server, CockroachDB, Oracle and DuckDB insights are read-only                           |
| INS-BR-03 | D1 and Turso cannot open Instance Insights                                                  |
| INS-BR-04 | Auto refresh refreshes silently and skips inactive tabs                                     |
| INS-BR-05 | Admin actions show success or failure feedback and refresh the affected data                |
| INS-BR-06 | MongoDB users without permission see a message to grant the `clusterMonitor` role           |
| INS-BR-07 | RabbitMQ management changes ask for Strict Mode confirmation on strict connections          |

## 8. Acceptance Criteria

- Given a PostgreSQL connection, when Instance Insights opens, then Activity, State, Configuration and Replication load.
- Given a SQL Server connection, when Instance Insights opens, then a read-only overview with sessions and settings appears.
- Given a MongoDB user lacks server status permission, when Overview loads, then the message asks to grant `clusterMonitor`.
- Given terminate connection succeeds on PostgreSQL, when the action completes, then state and dashboard refresh.

## 9. Open Questions

| ID     | Question                                                                   |
| ------ | -------------------------------------------------------------------------- |
| INS-Q1 | Should PostgreSQL and MySQL kill actions ask for Strict Mode confirmation? |
| INS-Q2 | Should insights snapshots be exportable for incident reports?              |
