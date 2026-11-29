# Workspace State Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Workspace State  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Workspace Module](./WORKSPACE.md)
- [Connection Module](./CONNECTION.md)
- [Tab Container Module](./TAB_CONTAINER.md)

## 1. Module Purpose

Workspace State remembers where the user was inside a workspace and connection: the active schema and the active tab per connection. When the user comes back, OrcaQ reuses that position.

Business meaning: the workspace is the project; workspace state is the user's position inside it.

## 2. Data Model

Source: `core/types/entities/workspace-state.entity.ts`.

```ts
interface WorkspaceConnectionState {
  id: string; // connectionId
  schemaId: string;
  tabViewId?: string;
  sideBarExplorer?: unknown;
  sideBarSchemas?: unknown;
}

interface WorkspaceState {
  id: string; // workspaceId, not a separate UUID
  connectionId?: string;
  connectionStates?: WorkspaceConnectionState[];
  openedAt?: string;
  updatedAt?: string;
}
```

| Field                               | Business Meaning                                      |
| ----------------------------------- | ----------------------------------------------------- |
| `id`                                | Workspace ID                                          |
| `connectionId`                      | Connection this state record belongs to               |
| `connectionStates`                  | Per-connection position: active schema and active tab |
| `sideBarExplorer`, `sideBarSchemas` | Always cleared (`null`) before the record is saved    |
| `openedAt`, `updatedAt`             | Refreshed whenever schema or tab changes              |

## 3. Lifecycle

Source: `core/contexts/useAppContext.ts`, `core/stores/useWSStateStore.ts`.

```mermaid
flowchart TD
    Open["User opens workspace with a connection"] --> Exists{"State for workspace + connection exists?"}
    Exists -->|No| Create["Create state record"]
    Exists -->|Yes| Connect["Connect and fetch schema names"]
    Create --> Connect
    Connect --> HasSchema{"Saved schemaId?"}
    HasSchema -->|No| Pick["Pick 'public' if present, else the first schema"]
    HasSchema -->|Yes| Load["Load full metadata for that schema"]
    Pick --> Load
    Load --> Work["User selects schema or tab"]
    Work --> Save["Save schemaId / tabViewId, clear sidebar objects, refresh timestamps"]
```

On connect only lightweight schema names are fetched; the active schema's tables, views and functions are loaded right away, and other schemas load when selected.

## 4. Business Rules

| ID        | Rule                                                                                          |
| --------- | --------------------------------------------------------------------------------------------- |
| WSS-BR-01 | State is found by workspace ID and connection ID                                              |
| WSS-BR-02 | State `id` is the workspace ID; each connection state uses the connection ID                  |
| WSS-BR-03 | A missing state is created when the workspace is opened with a connection                     |
| WSS-BR-04 | The first schema defaults to `public` when present, otherwise the first schema returned       |
| WSS-BR-05 | Selecting a schema or tab saves it for that connection and refreshes `openedAt` / `updatedAt` |
| WSS-BR-06 | Sidebar runtime objects are never persisted                                                   |
| WSS-BR-07 | State is deleted with its workspace                                                           |

## 5. Persistence

Stored through `workspaceStateStorage`: IndexedDB in the browser, the desktop SQLite store through the Electron adapter.

## 6. Acceptance Criteria

- Given a user opens a connection for the first time, when the schema list loads, then `public` (or the first schema) becomes active and is saved.
- Given a user selects a tab, when the state saves, then reopening the connection restores that tab.
- Given a workspace is deleted, when cleanup runs, then its state record is removed.

## 7. Open Questions

| ID     | Question                                                                |
| ------ | ----------------------------------------------------------------------- |
| WSS-Q1 | Should users have a "reset workspace state" action for troubleshooting? |
| WSS-Q2 | Should sidebar expanded/collapsed state become a persisted contract?    |
