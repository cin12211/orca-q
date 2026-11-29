# OrcaQ BA Documentation

**Document Type:** Business Analysis Documentation  
**Product:** OrcaQ  
**Last Updated:** 2026-11-29 (matches release 1.1.18)

This folder holds business analysis documentation for OrcaQ, a multi-platform client for SQL databases, Redis, MongoDB, RabbitMQ and Kafka, built for technical and non-technical users.

## Document Map

| Document                            | Purpose                                                                                |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| [Overview](./OVERVIEW.md)           | Product overview, platforms, supported engines, domain model, modules and main journey |
| [Product Brief](./PRODUCT_BRIEF.md) | Positioning, audience, value proposition and scope                                     |
| [Requirements](./REQUIREMENTS.md)   | Business goals, functional requirements, business rules, NFRs and acceptance criteria  |
| [User Flows](./USER_FLOWS.md)       | Workspace, connection, Strict Mode, query, schema, broker and MCP flows                |

## Module Detail Documents

| Area            | Module                                                                       |
| --------------- | ---------------------------------------------------------------------------- |
| Core model      | [Workspace](./modules/WORKSPACE.md)                                          |
|                 | [Workspace State](./modules/WORKSPACE_STATE.md)                              |
|                 | [Connection](./modules/CONNECTION.md)                                        |
|                 | [Database Types & Families](./modules/DATABASE_FAMILIES.md)                  |
|                 | [Environment Tags & Strict Mode](./modules/ENV_TAGS.md)                      |
| Workbench       | [Tab Container](./modules/TAB_CONTAINER.md)                                  |
|                 | [Explorer](./modules/EXPLORER.md)                                            |
|                 | [Command Palette](./modules/COMMAND_PALETTE.md)                              |
| SQL             | [Quick Query](./modules/QUICK_QUERY.md)                                      |
|                 | [Raw Query](./modules/RAW_QUERY.md)                                          |
|                 | [ERD Diagram](./modules/ERD.md)                                              |
|                 | [Role & Permission](./modules/ROLE_PERMISSION.md)                            |
| NoSQL & brokers | [MongoDB](./modules/MONGODB.md)                                              |
|                 | [Redis](./modules/REDIS.md)                                                  |
|                 | [RabbitMQ](./modules/RABBITMQ.md)                                            |
|                 | [Kafka](./modules/KAFKA.md)                                                  |
| Operations      | [Instance Insights](./modules/INSTANCE_INSIGHTS.md)                          |
|                 | [Database Tools](./modules/DATABASE_TOOLS.md)                                |
| App             | [Global Settings](./modules/GLOBAL_SETTINGS.md)                              |
|                 | [MCP Server](./modules/MCP_SERVER.md)                                        |
|                 | [Desktop App](./modules/DESKTOP_APP.md)                                      |
|                 | [Agent](./modules/AGENT.md) (owned by the AI work, not updated in this pass) |

## Reading Paths

| Reader Goal        | Start Here                                                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Product scope      | [Overview](./OVERVIEW.md) → [Product Brief](./PRODUCT_BRIEF.md) → [Requirements](./REQUIREMENTS.md)                                                          |
| Core model         | [Workspace](./modules/WORKSPACE.md) → [Connection](./modules/CONNECTION.md) → [Families](./modules/DATABASE_FAMILIES.md) → [Env Tags](./modules/ENV_TAGS.md) |
| SQL workbench      | [Tab Container](./modules/TAB_CONTAINER.md) → [Quick Query](./modules/QUICK_QUERY.md) → [Raw Query](./modules/RAW_QUERY.md) → [ERD](./modules/ERD.md)        |
| Brokers & NoSQL    | [MongoDB](./modules/MONGODB.md), [Redis](./modules/REDIS.md), [RabbitMQ](./modules/RABBITMQ.md), [Kafka](./modules/KAFKA.md)                                 |
| Admin & operations | [Instance Insights](./modules/INSTANCE_INSIGHTS.md) → [Database Tools](./modules/DATABASE_TOOLS.md) → [Role & Permission](./modules/ROLE_PERMISSION.md)      |
| AI integrations    | [MCP Server](./modules/MCP_SERVER.md), [Agent](./modules/AGENT.md)                                                                                           |

## Core Concept

```mermaid
flowchart LR
    User["User"] --> Workspace["Workspace / Project"]
    Workspace --> ConnA["Connection: dev (PostgreSQL)"]
    Workspace --> ConnB["Connection: uat (Redis)"]
    Workspace --> ConnC["Connection: prod (Kafka)"]
    ConnA --> TagDev["Tag: dev"]
    ConnB --> TagUat["Tag: uat"]
    ConnC --> TagProd["Tag: prod + Strict Mode"]
```

## Writing Rules for This Folder

- Every statement must be traceable to code; module docs cite the source file where it helps.
- Product source of truth: `CLAUDE.md` (Business Rules), `core/data/changelogs/*.md`, `core/constants/`, `components/modules/`, `server/`, `electron/`.
