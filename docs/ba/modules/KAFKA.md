# Kafka Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Apache Kafka Workspace  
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

Kafka connections (family `kafka`, beta, Kafka 3.5+) let users browse topics and consumer groups, read messages without joining a group or committing offsets, tail live messages and produce a test message.

Sidebar panels: Schemas (broker browser) and Database Tools (broker tools). No SQL surfaces, query files, ERD, Users & Roles or AI Agent.

## 2. Connection

- Method `string` (`kafka://[user:pass@]host:port[,host:port][?sasl=PLAIN&ssl=true]`, `kafka+ssl://…`, or a bare broker list) or `form`.
- `broker.kafka.brokers` holds the `host:port` list; optional client ID.
- SASL: None (PLAINTEXT), PLAIN, SCRAM-SHA-256, SCRAM-SHA-512. SSL is available; SSH tunnel is not.

## 3. Broker Browser

| Area            | Content                                        |
| --------------- | ---------------------------------------------- |
| Topics          | Every topic with partitions, messages and size |
| Consumer Groups | Group state, members and lag per partition     |

### Topic detail

KPIs: partitions, messages, size, under-replicated, consumer lag.

| Tab        | Content                                                                                             |
| ---------- | --------------------------------------------------------------------------------------------------- |
| Messages   | Read by partition, start from Newest, Oldest, an offset or a time, with a limit                     |
| Partitions | Partition offsets and replicas                                                                      |
| Consumers  | Groups with committed offsets for this topic ("No consumer group has committed offsets…" when none) |
| Config     | Topic config, with an option to show only overrides                                                 |

### Consumer group detail

Total lag, members, topics, and offsets with lag per partition.

### Live tail

`KafkaLive` tab shows incoming messages, newest first, keeping the last 500.

### Produce

Key (optional), partition, value, optional JSON headers. Result shows the partition and offset.

## 4. Broker Tools

| Tool             | Description                                                                    |
| ---------------- | ------------------------------------------------------------------------------ |
| Cluster Overview | Brokers, controller and partitions without enough replicas (Instance Insights) |
| Topics           | Opens the topic list                                                           |
| Consumer Groups  | Opens the consumer group list                                                  |

Instance Insights shows brokers, topics, partitions, under-replicated and offline partitions, and consumer groups, with an Auto refresh switch.

## 5. Business Rules

| ID        | Rule                                                              |
| --------- | ----------------------------------------------------------------- |
| KFK-BR-01 | Reading messages never joins a group or commits offsets           |
| KFK-BR-02 | No delete topic, delete records or offset reset exists            |
| KFK-BR-03 | Produce asks for Strict Mode confirmation on strict connections   |
| KFK-BR-04 | Kafka connections have no SSH tunnel                              |
| KFK-BR-05 | MCP Kafka tools are read-only whatever the session's access level |

## 6. Acceptance Criteria

- Given a user reads from Oldest, when messages load, then the consumer group lag of other groups does not change.
- Given a strict connection, when the user produces a message, then the Strict Mode confirmation appears first.
- Given the Live tab runs, when more than 500 messages arrive, then only the latest 500 are kept.
