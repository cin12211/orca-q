# Workspace Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Workspace  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Workspace State Module](./WORKSPACE_STATE.md)
- [Connection Module](./CONNECTION.md)
- [Tab Container Module](./TAB_CONTAINER.md)
- [Global Settings Module](./GLOBAL_SETTINGS.md) (Backup & Restore)

## 1. Module Purpose

The Workspace module groups connections by project or business context. Instead of one global connection list, each workspace can represent a product, customer, team or system.

Examples: `Customer Portal`, `Internal Admin`, `Finance Reporting`, `QA Sandbox`.

## 2. Business Value

| Value                     | Description                                                         |
| ------------------------- | ------------------------------------------------------------------- |
| Project clarity           | Database work is separated by project                               |
| Reduced context switching | Connections, tabs, query files and state stay scoped to a workspace |
| Friendlier onboarding     | Users start from project names instead of database hosts            |
| Safer organization        | Production and test connections live under a clear project scope    |

## 3. Data Model

Source: `core/types/entities/workspace.entity.ts`.

```ts
interface Workspace {
  id: string;
  icon: string;
  name: string;
  desc?: string;
  lastOpened?: string;
  createdAt: string;
  updatedAt?: string;
}
```

## 4. Workspace List Screen

The home route (`/`) lists workspaces as cards.

| Element        | Behavior                                                                                                              |
| -------------- | --------------------------------------------------------------------------------------------------------------------- |
| Search         | "Search workspaces..." filters by name (debounced, case-insensitive)                                                  |
| New workspace  | Opens the create modal (name, icon, optional description)                                                             |
| Restore Data   | Opens the restore modal to import a backup file                                                                       |
| Take a tour    | Starts a guided product tour                                                                                          |
| Workspace card | Shows icon, name, description, connection count, "Last opened" and "Created" as relative time                         |
| Open workspace | Opens a connection picker for that workspace; each connection shows its tags; the picker can also create a connection |

Choosing a connection whose tags include Strict Mode shows the Production Environment Warning first (see [Environment Tags](./ENV_TAGS.md)).

## 5. Main Capabilities

| Capability       | Description                                                                          |
| ---------------- | ------------------------------------------------------------------------------------ |
| Create workspace | Name required; icon defaults to the configured default icon; description optional    |
| Update workspace | Change name, icon and description                                                    |
| Delete workspace | Confirm dialog: "All data will be permanently deleted this action cannot be undone." |
| Open workspace   | Route to `/[workspaceId]/[connectionId]` for the chosen connection                   |
| Track last open  | `lastOpened` is updated when the workspace is opened                                 |

## 6. Create Workspace Flow

```mermaid
flowchart TD
    Start["Workspace list"] --> OpenCreate["Open create workspace modal"]
    OpenCreate --> EnterInfo["Enter name, icon, optional description"]
    EnterInfo --> Save["Save workspace"]
    Save --> Card["Workspace card appears in the list"]
    Card --> AddConn["Open workspace and add the first connection"]
```

## 7. Delete Cascade

Deleting a workspace removes, in both the browser (IndexedDB) and desktop (SQLite) storage paths (`core/storage/factory.ts`, `core/persist/adapters/electron/workspace.ts`):

- Connections of that workspace
- Tab views of that workspace
- Raw Query files of that workspace
- The workspace state record
- Quick Query logs of that workspace

## 8. Business Rules

| ID       | Rule                                                                                |
| -------- | ----------------------------------------------------------------------------------- |
| WS-BR-01 | Workspace name is required                                                          |
| WS-BR-02 | Icon defaults to the configured default icon                                        |
| WS-BR-03 | Description is optional                                                             |
| WS-BR-04 | The app generates the workspace `id`                                                |
| WS-BR-05 | A workspace can hold many connections; it needs at least one to be useful           |
| WS-BR-06 | Deleting a workspace cascades to its connections, tabs, query files, state and logs |
| WS-BR-07 | Opening a workspace requires choosing a connection                                  |

## 9. Acceptance Criteria

- Given a user creates a workspace with a name, when the form is submitted, then a card appears in the list.
- Given a user types in the search box, when the debounce passes, then only workspaces whose names match remain.
- Given a user deletes a workspace, when they confirm, then its connections, tabs, query files, state and logs are removed.
- Given a user opens a workspace, when they pick a `prod` connection, then the Production Environment Warning appears before navigation.

## 10. Open Questions

| ID    | Question                                                            |
| ----- | ------------------------------------------------------------------- |
| WS-Q1 | Should workspaces support owners, teams or sharing?                 |
| WS-Q2 | Should users be able to archive a workspace instead of deleting it? |
| WS-Q3 | Should workspace deletion require typing the workspace name?        |
