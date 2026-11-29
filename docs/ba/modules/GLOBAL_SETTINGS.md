# Global Settings Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Global Settings  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Environment Tags Module](./ENV_TAGS.md)
- [Quick Query Module](./QUICK_QUERY.md)
- [Raw Query Module](./RAW_QUERY.md)
- [MCP Server Module](./MCP_SERVER.md)
- [Desktop App Module](./DESKTOP_APP.md)
- [Agent Module](./AGENT.md)

## 1. Module Purpose

Global Settings is one modal (open with `⌘,` or from the Command Palette) where users configure appearance, editor, Quick Query safety, the AI agent, desktop behavior, the MCP server, environment tags, and backup/restore.

Settings are global user preferences, not per workspace.

## 2. Settings Navigation

Source: `components/modules/settings/constants/settings.constants.ts`.

| Area             | Contents                                                                                                                                                         | Runtime      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Appearance       | Theme (Light, Dark, System), space display (Compact, Default, Spacious), table appearance with live preview                                                      | All          |
| Editor           | Code editor theme, font size, minimap, indentation guides                                                                                                        | All          |
| Quick Query      | Safe Mode switch, null sort order (Unset, Nulls First, Nulls Last)                                                                                               | All          |
| Agent            | Chat font size, code font size, thinking animation (Shimmer, Scramble), default model, API keys for OpenAI, Google Gemini, Anthropic Claude, xAI, OpenRouter     | All          |
| Desktop          | Confirm before quit, background update checks, auto-download updates, update status and restart, data folders (native data path, web storage path, app log file) | Desktop only |
| MCP Server       | Turn the built-in MCP server on, manage sessions (see [MCP Server](./MCP_SERVER.md))                                                                             | Desktop only |
| Environment Tags | Create, edit and delete tags (see [Environment Tags](./ENV_TAGS.md))                                                                                             | All          |
| Backup & Restore | Create backup, restore from backup, reset all data                                                                                                               | All          |

## 3. Table Appearance

Inside Appearance: row font size, row height, cell spacing, accent color (light and dark), header font size, header font weight, header background (light and dark). Changes show in a live preview and apply to data grids. A reset action restores the defaults.

## 4. Backup & Restore (App Data)

This is app data backup, not database backup (database backup lives in [Database Tools](./DATABASE_TOOLS.md)).

| Action         | Behavior                                                                                                                                                                                     |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Create Backup  | Downloads one file with workspaces, connections (including credentials), query files, Quick Query history, agent chat history, app settings, migration history and compatible local UI state |
| Restore        | Paste backup JSON. Items with the same ID are updated, missing items are added, everything else stays                                                                                        |
| Reset all data | Deletes every workspace, connection, query file and setting. The user must type `Reset all data`. Cannot be undone                                                                           |

The workspace list also offers **Restore Data** with the same restore flow.

## 5. Persistence

Source: `core/stores/appConfigStore.ts`.

- App config is saved through `appConfigStorage` after it has loaded, with a debounced write.
- Persisted values include layout and panel sizes, Raw Query layout and custom layouts, code editor and chat UI configs, agent API keys, selected provider and model, Quick Query Safe Mode, space display and table appearance.
- Raw Query custom layouts: names must be unique, at most 10 layouts; deleting the active custom layout returns to a preset.

## 6. Business Rules

| ID        | Rule                                                                                     |
| --------- | ---------------------------------------------------------------------------------------- |
| SET-BR-01 | Settings are global, not per workspace                                                   |
| SET-BR-02 | Desktop and MCP Server areas appear only in the desktop app                              |
| SET-BR-03 | Changes save automatically with a debounced write; no Save button                        |
| SET-BR-04 | Quick Query Safe Mode is a global switch; Strict Mode connections force it on regardless |
| SET-BR-05 | A backup file contains connection credentials and should be treated as secret            |
| SET-BR-06 | Restore merges by ID and never removes items missing from the backup                     |
| SET-BR-07 | Reset all data needs the typed phrase `Reset all data`                                   |
| SET-BR-08 | At most 10 custom Raw Query layouts, with unique names                                   |

## 7. Acceptance Criteria

- Given the app runs in a browser, when settings opens, then Desktop and MCP Server are hidden.
- Given the user turns Safe Mode off, when they save rows on a non-strict connection, then no SQL preview appears.
- Given the user restores a backup, when an item with the same ID exists, then it is updated and other items stay.
- Given the user has not typed `Reset all data`, when they look at the reset button, then it is disabled.

## 8. Open Questions

| ID     | Question                                                                           |
| ------ | ---------------------------------------------------------------------------------- |
| SET-Q1 | Should some settings become workspace-level overrides?                             |
| SET-Q2 | Should API keys and connection passwords move to platform-specific secure storage? |
| SET-Q3 | Should the backup file be encrypted?                                               |
