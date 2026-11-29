# Tab Container Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Tab Container  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Database Types & Families](./DATABASE_FAMILIES.md)
- [Workspace State Module](./WORKSPACE_STATE.md)
- [Quick Query Module](./QUICK_QUERY.md)
- [Raw Query Module](./RAW_QUERY.md)
- [Explorer Module](./EXPLORER.md)

## 1. Module Purpose

The Tab Container holds the main working tabs for the current workspace and connection. Users open tables, SQL files, ERD, tools and broker views as tabs, switch between them, reorder and close them. The active tab is saved in workspace state.

Business meaning: the tab container is the user's workbench.

## 2. Tab Model

Source: `core/types/entities/tab-view.entity.ts`.

```ts
type TabView = {
  workspaceId: string;
  connectionId: string;
  schemaId: string;
  id: string;
  index: number;
  name: string;
  icon: string;
  iconClass?: string;
  type: TabViewType;
  routeName: string;
  routeParams?: Record<string, string | number>;
  metadata?: TabMetadata; // object-specific context (table name, file id, vhost, topic, ...)
};
```

## 3. Tab Types by Family

Which tab types a connection may open comes from its family profile (`connection-capabilities.ts`).

| Family     | Tab types                                                                                                                                                                                                                                                       |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sql`      | `TableOverview`, `TableDetail`, `ViewOverview`, `ViewDetail`, `FunctionsOverview`, `FunctionsDetail`, `CodeQuery`, `AllERD`, `DetailERD`, `UserPermissions`, `DatabaseTools`, `InstanceInsights`, `SchemaDiff`, `Connection`, `Explorer`, `Export`, `AgentChat` |
| `redis`    | `CodeQuery`, `RedisBrowser`, `RedisPubSub`, `InstanceInsights`, `Connection`, `Explorer`, `AgentChat` (plus `RedisGroupOverview` from the key tree)                                                                                                             |
| `mongodb`  | `MongoDatabaseOverview`, `MongoCollectionDetail`, `InstanceInsights`, `Connection`, `Explorer`, `AgentChat`                                                                                                                                                     |
| `rabbitmq` | `RabbitQueueList`, `RabbitQueueDetail`, `RabbitExchangeDetail`, `RabbitConnections`, `RabbitUserDetail`, `RabbitDefinitions`, `InstanceInsights`, `Connection`                                                                                                  |
| `kafka`    | `KafkaTopicList`, `KafkaTopicDetail`, `KafkaConsumerGroupList`, `KafkaConsumerGroupDetail`, `KafkaLive`, `InstanceInsights`, `Connection`                                                                                                                       |

## 4. Opening Tabs

| Entry point                  | Behavior                                                                                           |
| ---------------------------- | -------------------------------------------------------------------------------------------------- |
| Sidebar / schema tree        | Opens the object's tab, or selects it if already open                                              |
| SQL button (`⌘Q`)            | Opens a starter SQL tab (families with query files: SQL, Redis)                                    |
| "+" menu → New SQL file      | Creates a new SQL file and opens it                                                                |
| "+" menu → Schema browser    | Opens the Command Palette to find a table, view or function                                        |
| "+" menu → Instance insights | Opens Instance Insights for the connection                                                         |
| Command Palette              | Opens tables, views, functions, ERD or switches tabs (see [Command Palette](./COMMAND_PALETTE.md)) |

The SQL button and "+" menu show only when the family supports query files, and are disabled until a workspace and connection are active.

## 5. Tab Lifecycle

```mermaid
flowchart TD
    OpenRequest["Open tab request"] --> Exists{"Tab already exists?"}
    Exists -->|No| Persist["Persist tab and add to tab bar"]
    Exists -->|Yes| Select["Select existing tab"]
    Persist --> Select
    Select --> Navigate["Navigate to tab route"]
    Navigate --> SaveActive["Save tabViewId in workspace state"]
    SaveActive --> Scroll["Scroll tab into view"]
```

Closing:

```mermaid
flowchart TD
    Close["Close tab"] --> Active{"Is active tab?"}
    Active -->|Yes| Adjacent{"Adjacent tab exists?"}
    Adjacent -->|Yes| SelectAdjacent["Select adjacent tab"]
    Adjacent -->|No| ConnectionRoot["Go to connection root (empty state)"]
    Active -->|No| Delete["Delete persisted tab"]
    SelectAdjacent --> Delete
    ConnectionRoot --> Delete
```

The connection root shows a family-specific empty state, for example "No table is open" for SQL or "No Kafka tab is open" for Kafka.

## 6. Capabilities and Shortcuts

| Capability         | Access                                                              |
| ------------------ | ------------------------------------------------------------------- |
| Close              | Context menu or `⌘W` / `Ctrl+W`                                     |
| Close other        | Context menu or `⌘⌥T` / `Ctrl+Alt+T`                                |
| Close to the right | Context menu (disabled when no tab to the right)                    |
| Reorder            | Drag and drop in the tab bar (in-memory order)                      |
| Restore active tab | Reopening a connection selects its saved `tabViewId`                |
| Auto close         | A tab closes when its underlying query file or Redis key is deleted |

## 7. Business Rules

| ID        | Rule                                                                           |
| --------- | ------------------------------------------------------------------------------ |
| TAB-BR-01 | Tabs need an active workspace and connection                                   |
| TAB-BR-02 | Tabs are loaded by workspace ID and connection ID                              |
| TAB-BR-03 | A connection may only open tab types allowed by its family                     |
| TAB-BR-04 | Opening an existing tab selects it instead of duplicating it                   |
| TAB-BR-05 | Selecting a tab saves its ID in workspace state                                |
| TAB-BR-06 | Closing the active tab selects an adjacent tab, or the connection root if none |
| TAB-BR-07 | Drag-and-drop reorder changes the visible order; it is not saved               |

## 8. Acceptance Criteria

- Given a user opens a table, when no tab exists, then a table detail tab is created.
- Given the same table is opened again, when its tab exists, then that tab becomes active.
- Given a user presses `⌘W`, when a tab is active, then it closes and an adjacent tab becomes active.
- Given a Kafka connection, when the tab bar renders, then the SQL button and "+" menu are hidden.
- Given a user switches connection, when tabs load, then only that connection's tabs appear.

## 9. Open Questions

| ID     | Question                                                     |
| ------ | ------------------------------------------------------------ |
| TAB-Q1 | Should tab order persist after drag-and-drop reorder?        |
| TAB-Q2 | Should users be able to pin tabs?                            |
| TAB-Q3 | Should closing a modified SQL tab ask about unsaved changes? |
