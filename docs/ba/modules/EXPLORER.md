# Explorer Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Explorer (query files)  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Raw Query Module](./RAW_QUERY.md)
- [Tab Container Module](./TAB_CONTAINER.md)
- [Workspace Module](./WORKSPACE.md)

## 1. Module Purpose

The Explorer sidebar panel holds the workspace's query files and folders. Opening a file opens it in Raw Query. Available for families that support query files: SQL and Redis.

## 2. Capabilities

| Capability            | Description                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| Add new file / folder | From the context menu or toolbar; creating inside a closed folder opens it and focuses the name field |
| Rename                | `Rename...` with inline name editing (Backspace, Delete and arrow keys work)                          |
| Delete                | Deletes the file or folder; an open tab of a deleted file closes                                      |
| Move                  | Drag and drop                                                                                         |
| Search                | Tree search expands matching folders and restores expansion when cleared                              |
| Keyboard              | Keyboard navigation in the tree                                                                       |

While naming, a new item stays in place and moves to its sorted position after confirm; "Name cannot be empty" appears only on confirm.

## 3. Persistence

Files (content, variables, cursor position) are stored with the workspace and deleted when the workspace is deleted. The SQL button (`⌘N` / `Ctrl+N`) and "+" → New SQL file also create files (see [Tab Container](./TAB_CONTAINER.md)).

## 4. Business Rules

| ID        | Rule                                         |
| --------- | -------------------------------------------- |
| EXP-BR-01 | Query files belong to a workspace            |
| EXP-BR-02 | File names cannot be empty                   |
| EXP-BR-03 | Deleting a file closes its tab               |
| EXP-BR-04 | MongoDB, RabbitMQ and Kafka have no Explorer |
