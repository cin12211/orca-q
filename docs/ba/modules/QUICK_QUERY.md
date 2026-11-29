# Quick Query Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Quick Query (SQL table browsing and editing)  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Connection Module](./CONNECTION.md)
- [Environment Tags Module](./ENV_TAGS.md)
- [Raw Query Module](./RAW_QUERY.md)
- [ERD Module](./ERD.md)
- [MongoDB Module](./MONGODB.md) (document browsing for MongoDB)
- [Global Settings Module](./GLOBAL_SETTINGS.md)

## 1. Module Purpose

Quick Query lets users browse, filter, inspect and edit SQL table data in a grid without writing SQL. It also shows the structure of tables, views and materialized views, and opens function and macro definitions.

Business meaning: Quick Query turns a table into an interactive grid with guarded changes.

## 2. Table Tab Views

Each table/view tab has three views (`QuickQueryTabView`):

| View      | Purpose                                                                                                                                                               |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data      | Data grid with filter, sort, pagination, editing and relation preview                                                                                                 |
| Structure | Table: meta info, columns, indexes, RLS status and policies, rules, triggers. View: meta info, columns, SQL definition, dependencies. Materialized view: adds indexes |
| ERD       | Focused ER diagram of this table (see [ERD](./ERD.md))                                                                                                                |

Views and materialized views open read-only in the Data view: add, save and delete actions are not offered.

## 3. Data View Capabilities

| Capability       | Description                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| Load rows        | `SELECT` with page size 100 by default, plus a `COUNT` for pagination                                  |
| Filter           | Visual filter rules combined with `AND` / `OR`; toggle with `⌘F`; "Filter by value" from the cell menu |
| Sort             | Column sort with null ordering (Unset, Nulls First, Nulls Last) where the engine supports it           |
| Paginate         | Previous / next page by `LIMIT` and `OFFSET`                                                           |
| Add record       | Insert a new local row, saved with `INSERT`                                                            |
| Edit cells       | Track changed cells, saved with `UPDATE`; discard reverts local edits                                  |
| Delete rows      | Delete selected rows with `DELETE` (`⌥⌘⌫`)                                                             |
| Save             | `⌘S`                                                                                                   |
| Copy             | Current cell, current row, column, rows as text/TSV, JSON or SQL; `⌘C` / `⌘V` / `⌘A` in the grid       |
| Export           | Selected rows or all rows as CSV, CSV with headers, JSON or SQL                                        |
| Row detail       | "View row detail" opens a form view of the selected row                                                |
| Relation preview | Preview referenced (forward) and back-referenced rows of foreign keys                                  |
| History logs     | Panel listing executed SQL, query time and error details                                               |
| Error popup      | Shows the database error when a query or change fails                                                  |

Bulk updates and deletes run in chunks of 500 inside a transaction (`BULK_CHUNK_SIZE`).

## 4. Safe Mode

Source: `useEffectiveSafeMode.ts`, `SafeModeConfirmDialog.vue`.

| Action | Safe Mode behavior                            |
| ------ | --------------------------------------------- |
| Save   | Shows generated `INSERT` / `UPDATE` SQL first |
| Delete | Shows generated `DELETE` SQL first            |

Safe Mode applies when **Settings → Quick Query → Safe Mode** is on **or** the connection carries a Strict Mode tag. On strict connections it cannot be turned off.

## 5. Flow

```mermaid
flowchart TD
    OpenTable["Open table tab"] --> Load["Load metadata, build SELECT and COUNT"]
    Load --> Grid["Render grid"]
    Grid --> Action{"User action"}
    Action --> Filter["Filter / sort / paginate"] --> Load
    Action --> Edit["Add, edit or delete rows"]
    Edit --> Save["Save (⌘S) or delete"]
    Save --> Safe{"Safe Mode on or connection strict?"}
    Safe -->|Yes| Preview["SQL preview confirmation"]
    Safe -->|No| Mutate["Run change"]
    Preview -->|Confirm| Mutate
    Preview -->|Cancel| Stop["Cancel"]
    Mutate --> Result{"Database accepted?"}
    Result -->|Yes| Refresh["Refresh rows and count"]
    Result -->|No| Error["Show database error, not success"]
```

## 6. Functions, Views and Macros

| Object       | Behavior                                                                                                                                                                    |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Function     | Definition editor: edit and save to the database, Reload (`⌘R` / `Ctrl+R` / `F5`) with a prompt if there are unsaved changes, "Preview changes" shows the SQL before saving |
| DuckDB macro | Read-only: list scalar and table macros and open the definition; no edit, rename or drop                                                                                    |

## 7. Query State Persistence

Filters, pagination, sort, filter visibility and compose operator are kept in renderer `localStorage` per workspace, connection, schema and table (`core/composables/useTableQueryBuilder.ts`). This state is not part of app backup or the desktop persistence store.

## 8. Business Rules

| ID       | Rule                                                                                        |
| -------- | ------------------------------------------------------------------------------------------- |
| QQ-BR-01 | Quick Query needs an active workspace, connection, schema and table                         |
| QQ-BR-02 | Save does nothing when no cell changed; delete does nothing with no selection               |
| QQ-BR-03 | Update and delete SQL depend on primary key values                                          |
| QQ-BR-04 | Safe Mode preview runs before save/delete when Safe Mode is on or the connection is strict  |
| QQ-BR-05 | A change refused by the database shows the database error, never "Data saved successfully!" |
| QQ-BR-06 | Views and materialized views are read-only in the grid                                      |
| QQ-BR-07 | Null ordering applies only where the engine supports it                                     |
| QQ-BR-08 | Query builder state is scoped by workspace, connection, schema and table                    |
| QQ-BR-09 | CockroachDB hides the internal `rowid` column                                               |

## 9. Acceptance Criteria

- Given a table opens, when metadata and rows load, then rows appear in the grid with a total count.
- Given Safe Mode is off and the connection is not strict, when the user saves, then the change runs without preview.
- Given the connection is tagged `prod`, when the user deletes rows, then the SQL preview appears even if Safe Mode is off.
- Given SQLite refuses a save, when the response returns, then the error is shown instead of success.
- Given a view is open, when the user looks at the control bar, then add and delete actions are not offered.

## 10. Open Questions

| ID    | Question                                                                  |
| ----- | ------------------------------------------------------------------------- |
| QQ-Q1 | Should tables without primary keys block update/delete with clearer copy? |
| QQ-Q2 | Should non-technical users get a read-only Quick Query mode?              |
| QQ-Q3 | Should query builder state be included in backup/restore?                 |
