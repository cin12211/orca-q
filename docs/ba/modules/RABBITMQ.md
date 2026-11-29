# RabbitMQ Module

**Document Type:** Business Analysis - Module Detail  
**Module:** RabbitMQ Workspace  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Database Types & Families](./DATABASE_FAMILIES.md)
- [Connection Module](./CONNECTION.md)
- [Environment Tags Module](./ENV_TAGS.md)
- [Instance Insights Module](./INSTANCE_INSIGHTS.md)
- [MCP Server Module](./MCP_SERVER.md)

## 1. Module Purpose

RabbitMQ connections (family `rabbitmq`, beta, RabbitMQ 3.12+) work through the **Management HTTP API** (port 15672, 15671 over TLS). Users browse queues and exchanges, peek and publish test messages, manage users and permissions, change broker settings in Instance Insights, and export/import definitions.

Sidebar panels: Schemas (broker browser), Users & Roles (RabbitMQ users), Database Tools (broker tools). No SQL surfaces, query files, ERD or AI Agent.

## 2. Connection

- Method `string` (`amqp(s)://user:pass@host[:port]/vhost[?management_port=…]`; the AMQP port is ignored) or `form`.
- `broker.rabbitmq.vhost` is the default virtual host (`/` by default).
- SSL and SSH tunnel are available.

## 3. Broker Browser (Schemas panel)

| Area      | Content                                                                  |
| --------- | ------------------------------------------------------------------------ |
| Queues    | List per vhost; a queue with messages waiting and no consumer is flagged |
| Exchanges | List per vhost; exchange detail tab                                      |

### Queue detail

| Tab      | Content                                                                                                                                                                                 |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview | Messages, consumers, publish and deliver rates, backlog drain estimate ("Not draining" when not draining), arguments, effective policy, bindings; warning when backlog has no consumers |
| Messages | Peek N messages from the head of the queue; they are put back right away (`ack_requeue_true`)                                                                                           |

**Publish** (queue or exchange): routing key, content type, payload, optional JSON headers, persistent (delivery mode 2).

## 4. Broker Tools (Database Tools panel)

| Tool                   | Description                         |
| ---------------------- | ----------------------------------- |
| Overview               | Opens Instance Insights             |
| Connections & Channels | Opens the connections tab           |
| Management Definitions | Export or import broker definitions |

### Definitions

- **Export**: choose the scope (whole broker or one vhost) and download a JSON file.
- **Import**: drop a definitions file, choose the target vhost, confirm "Import definitions into <connection>?". Files that do not look like definitions are rejected.

## 5. Instance Insights

Sections: Overview (node alarms, backlog and message-rate sparklines), Nodes, Connections, Channels, Virtual Hosts, Policies, Limits, Feature Flags, Ports & Contexts. Auto refresh: Off / 5s / 10s / 30s (default 5s).

Management actions:

| Area          | Actions                                                                     |
| ------------- | --------------------------------------------------------------------------- |
| Virtual hosts | Add, edit, delete (delete needs the vhost name typed)                       |
| Policies      | Add, edit, delete user and operator policies                                |
| Limits        | Set or clear vhost limits (`max-connections`, `max-queues`) and user limits |
| Feature flags | Enable a feature flag                                                       |
| Connections   | Force-close a connection                                                    |
| Cluster       | Rename the cluster                                                          |

## 6. Users & Permissions (Users & Roles panel)

Available when the connected user has the `administrator` tag; otherwise adding users is disabled with "Adding users needs the "administrator" tag on this RabbitMQ user".

| Action            | Notes                                                   |
| ----------------- | ------------------------------------------------------- |
| Create user       | Name, password, tags                                    |
| Edit user         | Tags and password                                       |
| Permissions       | Set or clear configure/write/read permissions per vhost |
| Topic permissions | Set or clear per vhost and exchange                     |
| User limits       | Set or clear                                            |
| Delete user       | Needs the user name typed                               |

The connected user cannot delete itself or drop its own `administrator` tag.

## 7. Safety Rules

- Never delete messages, purge queues or consume messages permanently.
- Publish and every management change (vhosts, policies, limits, feature flags, connection close, cluster rename, users, permissions, definitions import) ask for Strict Mode confirmation on strict connections.
- MCP tools for RabbitMQ are read-only whatever the session's access level.

## 8. Business Rules

| ID        | Rule                                                                                  |
| --------- | ------------------------------------------------------------------------------------- |
| RMQ-BR-01 | OrcaQ talks only to the Management HTTP API                                           |
| RMQ-BR-02 | Peek always requeues                                                                  |
| RMQ-BR-03 | No action deletes messages or purges a queue                                          |
| RMQ-BR-04 | Management changes and publish ask for Strict Mode confirmation on strict connections |
| RMQ-BR-05 | Deleting a vhost or user needs its name typed                                         |
| RMQ-BR-06 | User management needs the `administrator` tag                                         |
| RMQ-BR-07 | The connected user cannot delete itself or remove its own `administrator` tag         |

## 9. Acceptance Criteria

- Given a user peeks 10 messages, when the peek finishes, then the queue depth is unchanged.
- Given a strict connection, when the user publishes a test message, then the Strict Mode confirmation appears first.
- Given a user deletes a vhost, when the name is not typed, then delete stays disabled.
- Given the connected user lacks `administrator`, when Users & Roles opens, then adding users is disabled with the reason.

## 10. Open Questions

| ID     | Question                                                      |
| ------ | ------------------------------------------------------------- |
| RMQ-Q1 | Should OrcaQ support AMQP directly for consume/publish tests? |
