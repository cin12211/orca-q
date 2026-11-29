# Redis Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Redis Workspace  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Database Types & Families](./DATABASE_FAMILIES.md)
- [Raw Query Module](./RAW_QUERY.md)
- [Instance Insights Module](./INSTANCE_INSIGHTS.md)

## 1. Module Purpose

Redis connections (family `redis`, beta) let users browse keys, view and edit values, manage TTL, delete keys, run Redis commands from query files, use Pub/Sub, and check instance insights.

Sidebar panels: Explorer (query files), Schemas (Redis key browser), Database Tools (Redis tools) and AI Agent (hidden for Redis by the per-type list, see [Database Types & Families](./DATABASE_FAMILIES.md)). Redis has no schema metadata, ERD, Users & Roles, Schema Diff or SQL backup.

## 2. Key Browser

Source: `components/modules/management/redis-browser/`, `components/modules/redis-workspace/`.

| Feature           | Description                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Database selector | Pick the Redis database index                                                                                            |
| Tree / List view  | Keys grouped by prefix folders, or a flat list                                                                           |
| Full scan         | The whole keyspace is scanned (no 500-key cutoff)                                                                        |
| Search            | Tree search expands matching folders                                                                                     |
| Key detail tab    | Value viewer (text, JSON editor or table depending on type), metadata, TTL                                               |
| Edit value        | Supported value kinds can be edited and saved                                                                            |
| TTL               | Shows the current TTL and sets a new one in seconds                                                                      |
| Group overview    | Clicking a prefix folder opens a tab with key count, approximate memory and a table of `Key`, `Size`, `TTL`, `Data Type` |
| Caching           | Key details load in parallel and are cached per connection and database                                                  |

## 3. Deleting Keys

| Entry point                                | Behavior                                                      |
| ------------------------------------------ | ------------------------------------------------------------- |
| Key detail panel                           | Delete the open key                                           |
| Tree context menu / `Delete` / `Backspace` | Delete one or several selected keys                           |
| Group delete                               | Checkbox per key plus select all, so users can keep some keys |

All deletes use a shared confirmation dialog that stays open until the delete finishes. Deleting the key open in a tab closes that tab.

## 4. Redis Commands in Raw Query

Query files on a Redis connection run Redis commands, one command per line (`/api/redis/workbench/execute`). Variables and Explain are not available.

## 5. Redis Tools

| Tool              | Description                                                                                                          |
| ----------------- | -------------------------------------------------------------------------------------------------------------------- |
| Instance Insights | Overview, Keyspace, Memory, Performance, Persistence, Replication, Clients (kill a client with confirmation), Config |
| Pub/Sub           | Subscribe to channels, watch live messages, publish test messages                                                    |

## 6. Business Rules

| ID        | Rule                                                                        |
| --------- | --------------------------------------------------------------------------- |
| RDS-BR-01 | Default port is 6379                                                        |
| RDS-BR-02 | Key scanning covers the whole keyspace                                      |
| RDS-BR-03 | Every key delete asks for confirmation; group delete allows unchecking keys |
| RDS-BR-04 | Deleting an open key closes its tab                                         |
| RDS-BR-05 | A test against an unreachable Redis reports failure instead of hanging      |
| RDS-BR-06 | Redis key changes are not guarded by Strict Mode today                      |

## 7. Acceptance Criteria

- Given a Redis connection, when the user opens a prefix folder, then a group overview tab lists its keys with size, TTL and type.
- Given a user selects three keys and presses `Delete`, when they confirm, then the keys are deleted and any open tab for them closes.
- Given a user sets TTL to 60, when they save, then the key's current TTL shows about 60 seconds.

## 8. Open Questions

| ID     | Question                                                                |
| ------ | ----------------------------------------------------------------------- |
| RDS-Q1 | Should key deletes on strict connections need Strict Mode confirmation? |
