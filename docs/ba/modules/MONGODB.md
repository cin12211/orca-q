# MongoDB Module

**Document Type:** Business Analysis - Module Detail  
**Module:** MongoDB Workspace  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Database Types & Families](./DATABASE_FAMILIES.md)
- [Connection Module](./CONNECTION.md)
- [Instance Insights Module](./INSTANCE_INSIGHTS.md)

## 1. Module Purpose

MongoDB connections (family `mongodb`, beta) let users browse databases and collections, query documents with a visual or raw filter, edit, insert and delete documents, export and import collections, and check indexes, validation and server insights.

MongoDB shows only the **Schemas** sidebar panel. It has no SQL editor, query files, ERD, Users & Roles or Database Tools panel.

## 2. Schemas Tree

Source: `components/modules/management/schemas/mongodb/ManagementMongoSchemas.vue`.

| Node       | Actions                                           |
| ---------- | ------------------------------------------------- |
| Database   | View Database, Create Collection, Delete Database |
| Collection | View Collection, Rename, Delete                   |

- Databases and collection names load in one request (`/api/mongodb/schemas`); collection stats load in batches when folders expand.
- Tree search expands matching folders and restores the previous expansion when cleared.
- Delete Database and Delete Collection ask for confirmation ("This action cannot be undone.").

## 3. Database Overview Tab

`MongoDatabaseOverview`: database stats (collections, views, objects, average object size, data size, storage size, indexes, index size, total size) and a collection grid with column filtering, sorting, byte-size comparators and auto-sized columns.

## 4. Collection Detail Tab

`MongoCollectionDetail` has two view modes:

| Mode | Content                                                                                                                                                          |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| List | Documents as an expandable JSON tree (theme and font size follow Editor settings), row index, copy-document button, in-place JSON edit, delete with confirmation |
| Info | Indexes and Validation of the collection                                                                                                                         |

### Filtering and query options

| Feature       | Description                                                                                          |
| ------------- | ---------------------------------------------------------------------------------------------------- |
| Visual filter | Rules of `Field` `Operator` `Value` with field autocomplete                                          |
| Raw filter    | BSON/JSON query in a dedicated editor with syntax highlighting                                       |
| More options  | Sort, projection, collation, hint, `maxTimeMS`                                                       |
| Shortcuts     | `⌘F` toggle filter and focus, `⌘↵` apply, `⌘I` add rule, `⌘⌫` delete rule, `Esc` close, `⌘R` refresh |

### Insert and export

| Feature | Description                                                                                          |
| ------- | ---------------------------------------------------------------------------------------------------- |
| Insert  | Batch insert from an array, NDJSON or comma-separated objects                                        |
| Export  | JSON or CSV, filename templates `{collection}`, `{database}`, `{date}`, `{timestamp}`, query preview |

## 5. Instance Insights

Overview (version, uptime, connections, operation rates) and Replication (replica set members and state). Without server status permission, OrcaQ says to grant the `clusterMonitor` role.

## 6. Business Rules

| ID        | Rule                                                                           |
| --------- | ------------------------------------------------------------------------------ |
| MDB-BR-01 | Default port is 27017                                                          |
| MDB-BR-02 | MongoDB shows only the Schemas panel                                           |
| MDB-BR-03 | Deleting a database, collection or document asks for confirmation              |
| MDB-BR-04 | Document, collection and database changes are not guarded by Strict Mode today |
| MDB-BR-05 | Missing `clusterMonitor` permission shows a clear message in Instance Insights |

## 7. Acceptance Criteria

- Given a MongoDB connection, when the activity bar renders, then only Schemas is shown.
- Given a user writes a raw filter, when they press `⌘↵`, then documents reload with that filter.
- Given a user deletes a collection, when they confirm, then it disappears from the tree.
- Given a user exports with the template `{collection}-{date}`, when export runs, then the file name follows the template.

## 8. Open Questions

| ID     | Question                                                                                      |
| ------ | --------------------------------------------------------------------------------------------- |
| MDB-Q1 | Should deleting databases or collections on strict connections need Strict Mode confirmation? |
| MDB-Q2 | Should MongoDB get an aggregation pipeline editor?                                            |
