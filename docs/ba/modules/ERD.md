# ERD Module

**Document Type:** Business Analysis - Module Detail  
**Module:** ER Diagram  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Database Types & Families](./DATABASE_FAMILIES.md)
- [Quick Query Module](./QUICK_QUERY.md)
- [Tab Container Module](./TAB_CONTAINER.md)
- [Global Settings Module](./GLOBAL_SETTINGS.md)

## 1. Module Purpose

The ERD module draws tables and their foreign-key relationships so users understand a schema without reading constraint definitions. It offers a full-schema diagram, a focused diagram per table, expandable related tables, and five auto layouts.

ERD is available for the SQL family only (all SQL types, including DuckDB foreign keys).

## 2. Entry Points

| Entry point                   | Result                                                                                               |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| ER Diagram sidebar panel      | Table tree with "Search in diagram..."; opens the full diagram (`AllERD`) or one table (`DetailERD`) |
| Quick Query → ERD view        | Focused diagram of the open table                                                                    |
| Command Palette `erd:` prefix | Opens a table's ERD                                                                                  |

## 3. Main Capabilities

| Capability        | Description                                                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Load metadata     | Tables, columns and foreign keys from `POST /api/metadata/erd`                                                                                                |
| Full diagram      | All tables, centered on the most connected table; isolated tables placed outside the main area                                                                |
| Focused diagram   | One table with referenced tables on the left and referencing tables on the right                                                                              |
| Expand / collapse | Expand a table to add its related tables; collapse a table header to pack it tighter                                                                          |
| Highlight         | Selecting or hovering a table highlights related columns and edges; selecting an edge highlights its endpoints; double-click an edge focuses the source table |
| Auto layout       | Five layouts (see §4); the choice is remembered                                                                                                               |
| Arrange           | "Arrange the diagram" re-runs the selected layout over visible tables, resetting dragged positions                                                            |
| Drag tables       | Dragged positions are kept when tables are expanded or collapsed                                                                                              |
| Canvas controls   | Show/hide grid, show/hide minimap, pan mode (or Space / middle mouse drag), zoom in/out, fit to view                                                          |
| Performance       | Only tables on screen are drawn, so large diagrams stay smooth                                                                                                |

## 4. Auto Layouts

Source: `components/modules/erd-diagram/constants/index.ts`. The selection is saved in app config (`erdLayoutAlgorithm`).

| Layout        | Description                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------ |
| Default       | Around the focused table: referenced tables on the left, referencing tables on the right         |
| Left to right | Left to right along foreign-key relationships; best for long relationship chains                 |
| Pipeline      | Left to right along data-dependency lineage; groups become stages with tables stacked vertically |
| Snowflake     | Most connected tables in the center; for dense diagrams such as data warehouses                  |
| Compact       | Compact rectangle; for diagrams with few relationships                                           |

## 5. Flow

```mermaid
flowchart TD
    Open["Open ERD tab"] --> Fetch["POST /api/metadata/erd"]
    Fetch --> Graph["Build relationship graph from foreign keys"]
    Graph --> Mode{"Table given?"}
    Mode -->|No| Full["Full diagram"]
    Mode -->|Yes| Focus["Focused diagram with related tables"]
    Full --> Layout["Apply saved auto layout"]
    Focus --> Layout
    Layout --> Render["Render visible nodes and edges"]
    Render --> Interact["Select, expand, drag, arrange, change layout"]
```

## 6. Business Rules

| ID        | Rule                                                                 |
| --------- | -------------------------------------------------------------------- |
| ERD-BR-01 | ERD needs an active SQL-family connection                            |
| ERD-BR-02 | Edges come from foreign-key metadata                                 |
| ERD-BR-03 | Isolated tables still appear in the full diagram                     |
| ERD-BR-04 | The chosen auto layout is remembered across sessions                 |
| ERD-BR-05 | Expanding or collapsing keeps dragged positions; Arrange resets them |
| ERD-BR-06 | Only on-screen tables are rendered                                   |
| ERD-BR-07 | Redis, MongoDB, RabbitMQ and Kafka hide ERD with a reason            |

## 7. Acceptance Criteria

- Given tables have foreign keys, when the full ERD opens, then relationships render as edges.
- Given the user picks Snowflake, when they reopen ERD later, then Snowflake is still selected.
- Given the user dragged a table, when they expand another table, then the dragged table stays in place.
- Given the user clicks Arrange, when the layout reruns, then dragged positions reset to the computed layout.

## 8. Open Questions

| ID     | Question                                            |
| ------ | --------------------------------------------------- |
| ERD-Q1 | Should users save custom ERD layouts per workspace? |
| ERD-Q2 | Should ERD export to image or PDF?                  |
