# OrcaQ Product Brief

**Document Type:** Business Analysis - Product Brief  
**Product:** OrcaQ  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](./OVERVIEW.md)
- [Requirements](./REQUIREMENTS.md)
- [User Flows](./USER_FLOWS.md)
- [Module index](./README.md#module-detail-documents)

## 1. Product Overview

OrcaQ is a database and message-broker client with a friendly interface. One app covers SQL databases, Redis, MongoDB, RabbitMQ and Kafka, runs in the browser, through npx, in Docker or as a desktop app, and can expose saved connections to AI clients through a local MCP server.

## 2. Vision

Make data work easier, safer and more understandable by organizing access around workspaces, environments and clear visual context.

## 3. Positioning

| Area            | Position                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------- |
| Category        | Database client, data workspace and broker browser                                          |
| Primary value   | One friendly app for many engines, organized by project                                     |
| Differentiators | Workspace-first model, environment tags with Strict Mode, family-aware UI, local MCP server |
| UX goal         | Clear for non-specialists, powerful for technical users                                     |
| Delivery        | Web, npx, Docker, desktop (macOS, Linux)                                                    |

## 4. Target Users

| User Group                | Needs                                                               |
| ------------------------- | ------------------------------------------------------------------- |
| Backend / full-stack devs | Run SQL, inspect schemas, edit data, switch environments            |
| Data analysts             | Query, chart and export results                                     |
| QA engineers              | Compare dev, test, uat data with clear environment context          |
| Support / operations      | Look up data under production guardrails                            |
| DBAs / DevOps             | Instance health, roles, backups, schema diff, broker administration |
| AI-assisted developers    | Let AI clients query saved connections safely through MCP           |

## 5. Scope

| Area          | In scope                                                                                |
| ------------- | --------------------------------------------------------------------------------------- |
| Engines       | See [Database Types & Families](./modules/DATABASE_FAMILIES.md)                         |
| SQL workflows | Quick Query, Raw Query (incl. multi-statement, charts, export), ERD, roles (PostgreSQL) |
| NoSQL         | MongoDB documents; Redis keys, Pub/Sub, commands                                        |
| Brokers       | Non-destructive browsing, peek/read, test publish/produce; RabbitMQ administration      |
| Operations    | Instance Insights, Backup & Restore, Schema Diff                                        |
| Safety        | Environment tags, Strict Mode, Safe Mode                                                |
| Integrations  | Built-in MCP server (desktop)                                                           |

## 6. Default Environment Tags

| Tag     | Strict Mode | Meaning     |
| ------- | ----------- | ----------- |
| `local` | No          | Local       |
| `dev`   | No          | Development |
| `test`  | No          | Test        |
| `uat`   | No          | UAT         |
| `prod`  | Yes         | Production  |

## 7. Business Value

- Less confusion when switching environments.
- Production access is visible and deliberate (typed phrase, forced SQL preview).
- One tool replaces separate SQL, Redis, MongoDB and broker consoles.
- Several deployment paths for different teams.

## 8. Out of Scope for This BA Pack

- Technical architecture and API contracts (see `docs/` and module code docs).
- Test strategy.
- Detailed AI agent behavior (see [Agent](./modules/AGENT.md), owned by the AI work).
