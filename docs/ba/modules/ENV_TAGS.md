# Environment Tags & Strict Mode Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Environment Tags, Strict Mode and Safe Mode  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Connection Module](./CONNECTION.md)
- [Quick Query Module](./QUICK_QUERY.md)
- [RabbitMQ Module](./RABBITMQ.md)
- [Kafka Module](./KAFKA.md)
- [Global Settings Module](./GLOBAL_SETTINGS.md)

## 1. Module Purpose

Environment Tags mark the purpose and risk of a connection (`local`, `dev`, `test`, `uat`, `prod` or a custom name). A tag with **Strict Mode** turns on extra confirmation: before opening the connection, before risky data changes and before broker writes.

Business meaning: tags turn a technical connection into a recognizable project environment, and Strict Mode makes production work deliberate.

## 2. Business Value

| Value                  | Description                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| Environment visibility | Tags show in the connection list, workspace card, connection selector and status bar        |
| Production safety      | Strict Mode asks for a typed phrase before connecting and forces Safe Mode for data changes |
| Shared vocabulary      | Five default tags give every workspace the same language                                    |
| Flexible organization  | Custom tags cover organization-specific environments                                        |

## 3. Data Model

Source: `components/modules/environment-tag/types/environmentTag.types.ts`.

```ts
interface EnvironmentTag {
  id: string;
  name: string;
  color: TagColor; // red, orange, amber, yellow, lime, green, teal, cyan, blue, indigo, violet, purple, pink, rose
  strictMode: boolean;
  createdAt: string;
  updatedAt?: string;
  isSystem?: boolean; // true for the 5 seeded tags
}
```

Tags are global (not per workspace). Connections reference them through `tagIds`.

## 4. Default System Tags

Seeded on first load when no tags exist (`DEFAULT_ENV_TAGS.ts`).

| Tag     | Color  | Strict Mode | Meaning                       |
| ------- | ------ | ----------- | ----------------------------- |
| `prod`  | Red    | Yes         | Production or production-like |
| `uat`   | Orange | No          | User acceptance testing       |
| `test`  | Yellow | No          | QA or test                    |
| `dev`   | Blue   | No          | Development                   |
| `local` | Green  | No          | Local machine                 |

## 5. Tag Management

Tags are managed in **Settings → Environment Tags**.

| Rule               | Behavior                                                                 |
| ------------------ | ------------------------------------------------------------------------ |
| Name               | Required, at most 10 characters                                          |
| Duplicate name     | Blocked: "A tag with this name already exists"                           |
| Color              | Required, one of 14 colors                                               |
| Strict Mode        | Switch, off by default for new tags                                      |
| Edit               | Any tag, including system tags, can be edited (name, color, Strict Mode) |
| Delete             | Only non-system tags show a delete action                                |
| Delete side effect | The tag ID is removed from every connection that used it                 |

## 6. Strict Mode Behavior

A connection is **strict** when at least one of its tags has `strictMode: true`.

### 6.1 Production Environment Warning

Source: `StrictModeConfirmDialog.vue`, `useStrictModeGuard.ts`.

- Title "Production Environment Warning", lists the strict tags on the connection.
- The user must type `this is prod`; a copy button sits next to the phrase.
- The confirm button stays disabled until the phrase matches exactly. Cancel stops the action.

Where this dialog is used:

| Trigger                                               | Source                                                                            |
| ----------------------------------------------------- | --------------------------------------------------------------------------------- |
| Opening a connection from the connection list         | `ConnectionsList.vue`                                                             |
| Opening a workspace with a chosen connection          | `useWorkspaceCard.ts`                                                             |
| Switching connection in the connection selector       | `ConnectionSelector.vue`                                                          |
| RabbitMQ publish and every RabbitMQ management change | `useRabbitChange.ts`, `RabbitPublishDialog.vue`, user actions, definitions import |
| Kafka produce                                         | `KafkaProduceDialog.vue`                                                          |

Deleting a RabbitMQ vhost or user additionally needs its name typed.

### 6.2 Strict Mode Forces Safe Mode

Source: `useEffectiveSafeMode.ts`.

Effective Safe Mode = the global **Safe Mode** setting **or** the connection is strict. So on a strict connection the SQL preview confirmation always appears, even when Safe Mode is off in Settings. This covers:

- Quick Query: save and delete rows, and the referenced-table preview grid.
- Schemas context menu: delete or rename a table, rename or delete a view, refresh a materialized view, delete or rename a function.

### 6.3 Raw Query Connection Lock

In Raw Query, the connection selector in the editor header is locked when the current connection is strict, with the tooltip "Connection switch is locked because the current connection has a strict mode tag" (`RawQuery.vue`, `RawQueryEditorHeader.vue`). Raw Query itself does not show a Safe Mode preview before running SQL.

## 7. Flows

```mermaid
flowchart TD
    Action["User opens connection or runs a guarded action"] --> Strict{"Connection has a Strict Mode tag?"}
    Strict -->|No| SafeCheck{"Data change and Safe Mode on in Settings?"}
    Strict -->|Yes, open / broker write| Phrase["Production Environment Warning: type 'this is prod'"]
    Strict -->|Yes, data change| Preview["Safe Mode SQL preview"]
    Phrase --> OK{"Confirmed?"}
    OK -->|Yes| Run["Continue"]
    OK -->|No| Cancel["Cancel"]
    SafeCheck -->|Yes| Preview
    SafeCheck -->|No| Run
    Preview --> OK
```

## 8. Business Rules

| ID        | Rule                                                                       |
| --------- | -------------------------------------------------------------------------- |
| TAG-BR-01 | `prod`, `uat`, `test`, `dev` and `local` are seeded when no tags exist     |
| TAG-BR-02 | System tags cannot be deleted; they can be edited                          |
| TAG-BR-03 | `prod` has Strict Mode on by default                                       |
| TAG-BR-04 | A connection can have several tags                                         |
| TAG-BR-05 | Deleting a tag removes its ID from all connections                         |
| TAG-BR-06 | Tag names are unique and at most 10 characters                             |
| TAG-BR-07 | Opening a strict connection requires typing `this is prod`                 |
| TAG-BR-08 | On a strict connection, Safe Mode confirmations are always on              |
| TAG-BR-09 | Broker writes on a strict connection ask for Strict Mode confirmation      |
| TAG-BR-10 | New connections default to the `dev` tag when it exists                    |
| TAG-BR-11 | Raw Query cannot switch away from a strict connection in the editor header |

## 9. Acceptance Criteria

- Given no tags exist, when the tag store loads, then the five default tags are created.
- Given a user creates a tag whose name already exists, when they submit, then the dialog blocks it.
- Given a user deletes a custom tag used by connections, when deletion completes, then those connections no longer reference it.
- Given a connection is tagged `prod`, when the user opens it, then they must type `this is prod` before connecting.
- Given Safe Mode is off in Settings and the connection is strict, when the user saves rows in Quick Query, then the SQL preview still appears.
- Given a strict Kafka connection, when the user produces a test message, then the Strict Mode confirmation appears first.

## 10. Open Questions

| ID     | Question                                                                 |
| ------ | ------------------------------------------------------------------------ |
| TAG-Q1 | Should Raw Query mutations on strict connections also need confirmation? |
| TAG-Q2 | Should admins be able to lock required tags per workspace?               |
| TAG-Q3 | Should custom tags support descriptions for non-technical users?         |
