<div align="center">
  <img src="https://orca-q.com/images/logo.png" width="160" alt="OrcaQ logo">
  <h3>OrcaQ - Next Generation database editor</h3>
  <p>Open-source desktop and web client for SQL databases, Redis, MongoDB, RabbitMQ and Kafka, with a built-in AI agent and MCP server.</p>

[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE.txt)
[![npx version](https://img.shields.io/npm/v/orcaq?label=npx)](https://www.npmjs.com/package/orcaq)
[![Downloads](https://img.shields.io/npm/dm/orcaq?label=downloads)](https://www.npmjs.com/package/orcaq)
[![GitHub stars](https://img.shields.io/github/stars/cin12211/orca-q?style=social)](https://github.com/cin12211/orca-q/stargazers)
[![GitHub issues](https://img.shields.io/github/issues/cin12211/orca-q)](https://github.com/cin12211/orca-q/issues)
[![GitHub pull requests](https://img.shields.io/github/issues-pr/cin12211/orca-q)](https://github.com/cin12211/orca-q/pulls)

**[Website](https://orca-q.com)** · **[Docs](https://orca-q.com/docs)** · **[Download](https://github.com/cin12211/orca-q/releases/latest)** · **[Release notes](docs/release-notes)**

</div>

<img src="https://orca-q.com/images/editor-preview.png" alt="OrcaQ editor preview" style="border: 1px solid #ccc; border-radius: 8px;">

## Overview

**OrcaQ** is a modern database editor for managing, querying and exploring your data in a fast, intuitive and secure way. One app covers:

- **SQL databases**: PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, CockroachDB, SQLite (local files, Cloudflare D1, Turso) and DuckDB.
- **Key-value and document stores**: Redis and MongoDB.
- **Message brokers**: RabbitMQ and Apache Kafka.

It runs as a desktop app on macOS and Linux, or in the browser through `npx` or Docker.

## Installation

#### <img src=".github/readme/icons/desktop.svg" height="20" alt=""> Desktop App

The recommended way to get every feature, including SQLite and DuckDB files, encrypted AI keys and the MCP server.

Download the latest build from [GitHub Releases](https://github.com/cin12211/orca-q/releases/latest).

**Available for:** `macOS` (`.dmg`, `.zip`) · `Linux` (`.AppImage`, `.deb`) · `Windows` coming soon.

#### <img src=".github/readme/icons/npm.svg" height="20" alt=""> NPX

Best for a quick local run without cloning the repo.

```sh
npx orcaq
```

Requires `Node.js >= 18`. OrcaQ starts on [http://localhost:9432](http://localhost:9432).

> `npx` does not support SQLite or DuckDB file connections. Use the desktop app for those.

#### <img src=".github/readme/icons/docker.svg" height="20" alt=""> Docker

Best for a clean local or server deployment without installing Node.js tooling.

```sh
docker run -d \
  --name orcaq \
  --restart unless-stopped \
  -p 9432:9432 \
  cinny09/orcaq:latest
```

Open [http://localhost:9432](http://localhost:9432).

#### <img src=".github/readme/icons/cloud.svg" height="20" alt=""> One-Click Deploy

[![Deploy on RepoCloud](https://d16t0pc4846x52.cloudfront.net/deploylobe.svg)](https://repocloud.io/details/OrcaQ/)

#### <img src=".github/readme/icons/terminal.svg" height="20" alt=""> From Source

Best for contributing or running the source locally. Requires `Bun >= 1.2` and `Node.js >= 18`.

```sh
git clone https://github.com/cin12211/orca-q.git
cd orca-q
bun install
bun run nuxt:dev       # web app on http://localhost:3000
bun run electron:dev   # desktop app
```

## <img src=".github/readme/icons/database.svg" height="22" alt=""> Supported Connections

PostgreSQL has the widest feature coverage. Every other connection type is in **beta**.

### SQL databases

| Database | Connect with | Notes |
| --- | --- | --- |
| <img src=".github/readme/icons/postgresql.svg" height="16" alt=""> PostgreSQL | Connection string, form | Full feature set, including roles, instance insights, backup and restore |
| <img src=".github/readme/icons/mysql.svg" height="16" alt=""> MySQL | Connection string, form | Query, browse and edit tables, ERD |
| <img src=".github/readme/icons/mariadb.svg" height="16" alt=""> MariaDB | Connection string, form | Query, browse and edit tables, ERD |
| <img src=".github/readme/icons/oracle.svg" height="16" alt=""> Oracle | Connection string, form | Oracle 19c and newer; the form uses `serviceName` |
| <img src=".github/readme/icons/sqlserver.svg" height="16" alt=""> SQL Server | Connection string, form | SQL Server 2017+ and Azure SQL; scripts with `GO` batches |
| <img src=".github/readme/icons/cockroachdb.svg" height="16" alt=""> CockroachDB | Connection string, form | v23.2 and newer |
| <img src=".github/readme/icons/sqlite.svg" height="16" alt=""> SQLite | File (desktop only) | Local SQLite database files |
| <img src=".github/readme/icons/cloudflare.svg" height="16" alt=""> Cloudflare D1 | Account ID and API token | Remote SQLite over the Cloudflare API |
| <img src=".github/readme/icons/turso.svg" height="16" alt=""> Turso | Database URL and auth token | libSQL endpoint with optional branch routing |
| <img src=".github/readme/icons/duckdb.svg" height="16" alt=""> DuckDB | File (desktop only) | Local analytical database files, schema diff, macros |

### Key-value, document and messaging

| Service | Connect with | Notes |
| --- | --- | --- |
| <img src=".github/readme/icons/redis.svg" height="16" alt=""> Redis | Connection string, form | Key browser with server-side search, workbench, analysis |
| <img src=".github/readme/icons/mongodb.svg" height="16" alt=""> MongoDB | Connection string, form | Collections, visual and JSON filters, instance insights |
| <img src=".github/readme/icons/rabbitmq.svg" height="16" alt=""> RabbitMQ | Management HTTP API | RabbitMQ 3.12+; queues, exchanges, message peek, users and permissions |
| <img src=".github/readme/icons/kafka.svg" height="16" alt=""> Apache Kafka | Connection string, form | Kafka 3.5+ with optional SASL; topics, messages, consumer lag |

**Coming soon:** <img src=".github/readme/icons/snowflake.svg" height="14" alt=""> Snowflake and MotherDuck.

## Features

### <img src=".github/readme/icons/workspace.svg" height="20" alt=""> Workspaces and Connections

- **Workspaces**: Group related connections into named workspaces with icons and descriptions.
- **Connections**: Connect with a form, a connection string or a local file, with SSH tunnels and SSL modes.
- **Initialization SQL**: Run your own SQL on every new session, for example to set a tenant for Row-Level Security or a time zone.
- **Safety**: Environment tags, strict mode and a production warning confirm changes before they reach sensitive databases.

### <img src=".github/readme/icons/explore.svg" height="20" alt=""> Explore and Query

- **Schema Explorer**: Browse schemas, tables, views, functions and sequences, with search and sorting (A → Z, Z → A, folders first).
- **Quick Query**: Browse table data in a grid with filters, sorting, inline editing (binary, date and JSON values included), bulk actions and related-row previews.
- **Raw SQL Editor**: Multi-statement SQL with autocomplete, formatting, variables, EXPLAIN, result tabs, charts and export.
- **File Explorer**: Keep SQL files in folders with rename, delete, search and drag and drop.
- **Command Palette**: Jump to tables, views, functions, files and actions from the keyboard.

### <img src=".github/readme/icons/tools.svg" height="20" alt=""> Database Tools

- **ERD Diagram**: Interactive relationship diagrams for a table or a whole schema, with five auto layouts.
- **Schema Diff**: Compare two schemas and generate migration SQL, with a safe mode that limits destructive changes.
- **Instance Insights**: Sessions, locks, replication and configuration for PostgreSQL, plus panels for MongoDB, Redis, RabbitMQ and Kafka.
- **Roles and Permissions**: Manage roles, grants and revokes from a visual interface.
- **Backup and Restore**: Native export and import with format, scope and compression options.

### <img src=".github/readme/icons/ai.svg" height="20" alt=""> AI Agent

- **Works with every connection**: Ask questions in plain language about SQL databases, Redis, MongoDB, RabbitMQ and Kafka. The agent reads your schema and data through OrcaQ's own tools.
- **Safe by default**: Any query that changes data waits for your confirmation.
- **Your own models**: Add OpenAI, Claude, xAI, OpenRouter, DeepSeek, Kimi or any compatible endpoint. On the desktop app, keys are encrypted on your machine.
- **AI tools on your computer**: Run chats on Claude Code, Codex, Gemini CLI or OpenCode installed locally.
- **Useful results**: Query tables, charts, ER diagrams and file exports right in the chat, with chat history per workspace.
- **In the SQL editor**: The Raw Query side panel holds the chat, and you can attach SQL, CSV, JSON and other text files.

### <img src=".github/readme/icons/mcp.svg" height="20" alt=""> MCP Server (Desktop)

- Let AI clients such as Claude Code, Codex and Cursor use your saved connections through a local MCP endpoint.
- Give each client its own session with **No access**, **Read only** or **Read & write** per workspace and connection.
- Read-only access is checked twice, and connection credentials are never sent to the client. The server is off by default.

### <img src=".github/readme/icons/app.svg" height="20" alt=""> App Experience

- **Multi-tab workspace**: Open tables, queries, ERDs, admin panels and AI chats side by side.
- **Custom layout**: Resizable sidebars, multiple panels and saved layout presets.
- **Settings**: Appearance, editor, table display, AI providers and environment tags in one searchable place.
- **App data backup**: Export and restore workspaces, connections, query files, settings and AI chat history.
- **Desktop extras**: Automatic updates, recent connections and multiple windows.

## Contributing

We welcome all contributions!

1. **Fork the repo and create a new branch**:

   ```sh
   git checkout -b feat/my-feature
   ```

2. **Follow commit conventions**:

   - `feat: ...` Add a new feature
   - `fix: ...` Fix a bug
   - `chore: ...` Miscellaneous tasks
   - `docs: ...` Update documentation
   - `refactor: ...` Improve code without changing logic

3. **Create a Pull Request**: Describe the changes clearly and link related issues, if any.

4. **Review and merge**: The core team will review and give feedback promptly.

**See more**: [CONTRIBUTING.md](CONTRIBUTING.md)

## Community / Contact

- **Issues**: [GitHub Issues](https://github.com/cin12211/orca-q/issues)
- **Discussions**: [GitHub Discussions](https://github.com/cin12211/orca-q/discussions)
- **Email**: taccin03@gmail.com

## License

This project is licensed under the [MIT License](LICENSE.txt).

## Acknowledgements

- [Nuxt](https://nuxt.com/) and [Vue 3](https://vuejs.org/) - The web framework OrcaQ is built on
- [Electron](https://www.electronjs.org/) - Cross-platform desktop app
- [TypeScript](https://www.typescriptlang.org/)
- [Zod](https://zod.dev/) - TypeScript-first schema validation
- [@vueuse/core](https://vueuse.org/) - Vue Composition API utilities
- [Iconify](https://iconify.design/) - Icon sets used in the app and this README
- Icon design: [Figma Community](https://www.figma.com/design/wAm0jjPdhpKsEGXjtUw3tk/macOS-App-Icon-Template--Community-?node-id=102-4&t=B0v343GshmaCBMqU-0)
- Contributions from the open-source community

## Contributors

Many thanks to everyone who has contributed to OrcaQ.

<a href="https://github.com/cin12211/orca-q/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=cin12211/orca-q" alt="OrcaQ contributors">
</a>

## ⭐ Star History

Many thanks to the kind individuals who leave a star. Your support is much appreciated!

<a href="https://star-history.com/#cin12211/orca-q&Date">
  <img src="https://api.star-history.com/svg?repos=cin12211/orca-q&type=Date" alt="OrcaQ star history chart" width="600">
</a>

> _Made with ❤️ by the OrcaQ team and open-source contributors._
