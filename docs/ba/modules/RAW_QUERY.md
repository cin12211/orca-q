# Raw Query Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Raw Query (SQL editor)  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Explorer Module](./EXPLORER.md) (query files)
- [Quick Query Module](./QUICK_QUERY.md)
- [Environment Tags Module](./ENV_TAGS.md)
- [Redis Module](./REDIS.md) (Redis commands in the editor)
- [Global Settings Module](./GLOBAL_SETTINGS.md)

## 1. Module Purpose

Raw Query is the SQL editor inside each workspace and connection. Users write SQL in a query file, run one statement or several, stream results, compare result tabs, chart and export results, edit result cells, use variables and run `EXPLAIN` on PostgreSQL.

Raw Query is available for the families that support query files: SQL and Redis (Redis runs commands, see [Redis](./REDIS.md)).

## 2. Main Capabilities

| Capability             | Description                                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| SQL editing            | CodeMirror editor with highlighting and schema-aware autocomplete (`⌘I` to trigger, `Tab` to accept)                      |
| Run current statement  | `⌘↵` / Execute runs the statement under the cursor                                                                        |
| Run several statements | A selection spanning several statements runs all of them (see §4)                                                         |
| Streaming              | Rows render progressively; Stop cancels the running statement                                                             |
| Result tabs            | Each run opens a new tab; close, close others, close to the right; fullscreen view (`Esc` exits)                          |
| Result views           | Result, Error, Info, Raw, Explain, Chart                                                                                  |
| Chart                  | Line, Bar, Pie, Heatmap, Radar, Scatter with x/y axis, group-by, row limit, sort and aggregate (Sum, Count, Average, Max) |
| Export results         | CSV, JSON or TSV from the result control bar                                                                              |
| Edit results           | Edit result cells inline and preview the generated update before saving; preview related rows                             |
| JSON preview           | JSON cells open in a preview popup; read-only results (for example a function's output) stay read-only                    |
| Variables              | Named parameters such as `:your_variable`, defined per file; a dialog asks for missing values                             |
| Explain                | `⌘E` / footer button / context menu runs `EXPLAIN` with chosen options (PostgreSQL only)                                  |
| Format                 | Format current statement (`⌘S`) or the whole file (`⇧⌥F`)                                                                 |
| Context menu           | Execute, Analyze Query, Format Current, Format All, Copy Statement, Copy All, Delete Statement                            |
| Error diagnostics      | Error tab with message and line; the failing position is underlined in the editor                                         |
| Toggle result panel    | `⌘J` / `Ctrl+J`                                                                                                           |
| Connection selection   | A file can run against another connection of the workspace (see §5)                                                       |

## 3. Engine Notes

| Engine     | Behavior                                                                                                                                       |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| PostgreSQL | Only engine with Explain                                                                                                                       |
| SQL Server | T-SQL scripts with `GO` batch separators, including `GO 5`; the grid shows the last result set                                                 |
| DuckDB     | Variables leave list slices and struct literals alone; results stream; Stop cancels the statement; a long query does not block schema browsing |
| SQLite     | Variables are not supported                                                                                                                    |
| Redis      | One command per line; variables are not supported                                                                                              |

## 4. Running Several Statements

Source: `components/modules/raw-query/docs/04-features.md`, `ResultTabMultiStatementView.vue`.

- When the selection spans several statements, Execute runs every statement it touches. The footer shows a stack icon with `N Statements` and the button reads `Execute N statements`.
- Statements are split on `;` (strings, comments and PostgreSQL dollar quotes respected).
- They run one after another. The first error stops the run; later statements are marked `skipped`. Nothing is wrapped in a transaction, so statements that already ran stay applied.
- One result tab lists every statement as a block with status, SQL preview, rows or rows affected, error and time.
- Blocks are read-only. "Open in its own tab" copies a finished block into a regular tab (nothing runs again) with Result, Raw, Info and Chart views and cell editing.
- Stop cancels the running statement; it and later ones are marked `cancelled`.
- Explain is disabled while several statements are selected.
- The connection confirmation and missing-variables prompt are asked once for the whole selection.

## 5. Connection Guard

| Situation                                            | Behavior                                                               |
| ---------------------------------------------------- | ---------------------------------------------------------------------- |
| File's selected connection differs from the open one | "Confirm query execution" dialog names both connections before running |
| Current connection has a Strict Mode tag             | The connection selector in the editor header is locked                 |

Raw Query does not show a Safe Mode SQL preview before running statements.

## 6. Execution Flow

```mermaid
flowchart TD
    User["User presses Execute"] --> Scope{"Selection spans several statements?"}
    Scope -->|No| One["Resolve statement under cursor"]
    Scope -->|Yes| Many["Split selection into statements"]
    One --> Guard["Connection confirm + missing variables"]
    Many --> Guard
    Guard -->|Cancelled| Stop["Do nothing"]
    Guard -->|OK| Tab["Create result tab"]
    Tab --> Run["Run (stream rows / EXPLAIN / each statement in order)"]
    Run --> Done["Show rows, row count and time"]
    Run --> Err["Error view + editor underline; multi-run stops, rest skipped"]
```

## 7. File Persistence

Raw Query works on query files from the [Explorer](./EXPLORER.md). File content, file variables and cursor position are saved with the file.

## 8. Business Rules

| ID       | Rule                                                                                           |
| -------- | ---------------------------------------------------------------------------------------------- |
| RQ-BR-01 | Raw Query needs an open query file and a selected connection                                   |
| RQ-BR-02 | Without a selection, only the statement under the cursor runs                                  |
| RQ-BR-03 | Several statements run in order, stop at the first error, and are not wrapped in a transaction |
| RQ-BR-04 | Multi-statement results are read-only until opened in their own tab                            |
| RQ-BR-05 | Explain is available only for PostgreSQL and only for a single statement                       |
| RQ-BR-06 | Running a file on another connection than the open one asks for confirmation                   |
| RQ-BR-07 | A strict connection cannot be switched in the editor header                                    |
| RQ-BR-08 | Variables are not supported for SQLite and Redis                                               |
| RQ-BR-09 | Errors appear in the result tab and as editor diagnostics                                      |

## 9. Acceptance Criteria

- Given a user selects three statements, when they press Execute, then one tab shows three blocks with status, rows and time.
- Given the second of three statements fails, when the run finishes, then the third is marked `skipped` and the first stays applied.
- Given a MySQL connection, when the user presses `⌘E`, then nothing runs because Explain is PostgreSQL-only.
- Given a query uses `:status` with no value, when the user runs it, then the Missing Query Variables dialog asks for it.
- Given a result has rows, when the user picks Export → CSV, then a CSV file is produced.

## 10. Open Questions

| ID    | Question                                                                         |
| ----- | -------------------------------------------------------------------------------- |
| RQ-Q1 | Should mutation SQL on strict connections require confirmation like Quick Query? |
| RQ-Q2 | Should result tabs persist across app restart?                                   |
| RQ-Q3 | Should a multi-statement run offer an optional transaction?                      |
