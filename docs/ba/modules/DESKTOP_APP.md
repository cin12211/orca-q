# Desktop App Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Desktop App and Distribution  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Database Types & Families](./DATABASE_FAMILIES.md)
- [MCP Server Module](./MCP_SERVER.md)
- [Global Settings Module](./GLOBAL_SETTINGS.md)

## 1. Distribution

| Platform    | Notes                                                      |
| ----------- | ---------------------------------------------------------- |
| Web app     | Browser storage (IndexedDB); no local file databases       |
| npx         | Quick local start from the terminal (`npx-package/`)       |
| Docker      | Self-hosted container (`Dockerfile`, `docker-compose.yml`) |
| Desktop app | Electron for macOS and Linux; data in a local SQLite store |

## 2. Desktop-Only Capabilities

- SQLite file and DuckDB connections, and "New database file".
- Built-in MCP server.
- Desktop and MCP Server settings areas.
- Native backup tools path injection on macOS.

## 3. Startup

- A splash screen shows as soon as the app launches, then OrcaQ opens when the local server is ready.
- Compiled server code is cached between launches so later starts are faster.

## 4. Updates

Settings → Desktop: background update checks, auto-download updates, update status, download progress, **Restart to apply**, last checked time. Data folders: native data path, web storage path, app log file.

## 5. Confirm Before Quit

- `⌘Q` / `Ctrl+Q` (File > Exit on Windows/Linux) asks "Are you sure you want to quit?" with "Do not ask me again".
- Only the keyboard shortcut asks; menu Quit, Dock > Quit, closing the window, installing an update and OS shutdown quit straight away.
- Setting **Settings → Desktop → confirm before quit** (`confirmBeforeQuit`, on by default); ticking "Do not ask me again" turns it off.

## 6. GitHub Star Prompt

Source: `components/modules/github-star/`.

- Shows from the 3rd app launch, once.
- **Later**: asks again after the app version changes.
- **No thanks** or starring: never asks again.

## 7. Business Rules

| ID        | Rule                                                              |
| --------- | ----------------------------------------------------------------- |
| DSK-BR-01 | File databases (SQLite file, DuckDB) need the desktop app         |
| DSK-BR-02 | DuckDB is unavailable on Intel Mac                                |
| DSK-BR-03 | The star prompt never shows before the 3rd launch                 |
| DSK-BR-04 | Quitting by shortcut asks first unless `confirmBeforeQuit` is off |
