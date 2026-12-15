# OrcaQ User Flows

**Document Type:** Business Analysis - User Flows  
**Product:** OrcaQ  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](./OVERVIEW.md)
- [Requirements](./REQUIREMENTS.md)
- [Module index](./README.md#module-detail-documents)

## 1. Workspace Setup

```mermaid
flowchart TD
    Start["Open OrcaQ"] --> List["Workspace list (search, Restore Data, Take a tour)"]
    List --> Create["New workspace: name, icon, description"]
    Create --> Card["Workspace card"]
    Card --> Open["Open workspace"]
    Open --> Pick["Pick a connection or create one"]
```

Details: [Workspace](./modules/WORKSPACE.md).

## 2. Connection Setup

```mermaid
flowchart TD
    New["Create connection"] --> Type["Pick type card (SQL, D1, Turso, DuckDB, Redis, MongoDB, RabbitMQ, Kafka)"]
    Type --> Method["Method: string / form / file / managed"]
    Method --> Details["Details, SSL, SSH, tags (dev by default)"]
    Details --> Test["Health check"]
    Test -->|Pass| Save["Saved"]
    Test -->|Fail| Error["Message + hint + detail, form kept"]
    Error --> Details
```

Details: [Connection](./modules/CONNECTION.md).

## 3. Opening a Production Connection

```mermaid
flowchart TD
    Open["Open connection"] --> Strict{"Strict Mode tag?"}
    Strict -->|No| Work["Workspace opens"]
    Strict -->|Yes| Warn["Production Environment Warning"]
    Warn --> Type["Type 'this is prod'"]
    Type --> Work
    Warn -->|Cancel| Stop["Stay"]
```

Details: [Environment Tags & Strict Mode](./modules/ENV_TAGS.md).

## 4. Editing Data Safely (Quick Query)

```mermaid
flowchart TD
    Edit["Edit / add / delete rows"] --> Save["Save (⌘S)"]
    Save --> Safe{"Safe Mode on OR connection strict?"}
    Safe -->|Yes| Preview["SQL preview"] --> Confirm{"Confirm?"}
    Safe -->|No| Run["Run"]
    Confirm -->|Yes| Run
    Confirm -->|No| Cancel["Cancel"]
    Run --> Result["Refresh, or show database error"]
```

## 5. Running SQL (Raw Query)

```mermaid
flowchart TD
    Write["Write SQL in a query file"] --> Select{"Selection spans several statements?"}
    Select -->|No| One["Run statement under cursor"]
    Select -->|Yes| Many["Run each in order, stop at first error"]
    One --> Result["Result tab: Result / Info / Raw / Chart / Explain (PostgreSQL)"]
    Many --> Blocks["One tab, one block per statement"]
    Blocks --> OwnTab["Open a block in its own tab"]
```

## 6. Schema Exploration

```mermaid
flowchart TD
    Open["Open SQL connection"] --> Names["Load schema names"]
    Names --> Active["Load active schema objects"]
    Active --> Tree["Schemas tree / Command Palette"]
    Tree --> Object["Table / view / function tab"]
    Object --> Views["Data, Structure, ERD"]
```

## 7. Broker Work

```mermaid
flowchart TD
    Open["Open RabbitMQ or Kafka"] --> Browse["Browse queues / topics"]
    Browse --> Read["Peek (requeue) / read messages (no commit)"]
    Browse --> Write["Publish / produce test message"]
    Write --> Strict{"Strict connection?"}
    Strict -->|Yes| Confirm["Strict Mode confirmation"] --> Send["Send"]
    Strict -->|No| Send
```

Details: [RabbitMQ](./modules/RABBITMQ.md), [Kafka](./modules/KAFKA.md).

## 8. Role Review (PostgreSQL)

```mermaid
flowchart TD
    Panel["Users & Roles"] --> Tree["Categorized roles"]
    Tree --> Detail["Role tab: attributes, inheritance, permissions"]
    Detail --> Change["Grant / revoke"]
    Change --> Refresh["Refresh permissions"]
```

Details: [Role & Permission](./modules/ROLE_PERMISSION.md).

## 9. Connecting an AI Client (Desktop)

```mermaid
flowchart TD
    Settings["Settings → MCP Server"] --> On["Turn on"]
    On --> Session["Create session, set access per workspace / connection"]
    Session --> Copy["Copy client setup (Claude Code, Codex, Cursor)"]
    Copy --> Use["Client calls tools on 127.0.0.1"]
```

Details: [MCP Server](./modules/MCP_SERVER.md).
