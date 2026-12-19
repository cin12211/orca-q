# AI Agent — Architecture

## Runtime

AI runs only on a local runtime: the desktop app (Electron sidecar) or an NPX
server started with `ORCAQ_LOCAL_RUNTIME=1`, and only for loopback requests
(`server/infrastructure/ai/runtime.ts`). The web build answers `GET
/api/ai/runtime` with `enabled: false` and the UI shows a "desktop only" state.

## Request flow

```mermaid
flowchart LR
  UI["AgentChatContainer\n(tab or right panel)"] -->|"newest message +\nselection + provider + connection"| R["/api/ai/agent"]
  R -->|"selection.kind = cli"| CLI["runCliAgentChat\n(Claude Code / Codex / ACP)"]
  R -->|"family = sql"| SQL["Mastra agent\nDB tools (render_table, ERD…)"]
  R -->|"redis / mongodb / rabbitmq / kafka"| NOSQL["Mastra agent\nread-only MCP tools (in-memory client)"]
  CLI -->|"MCP over HTTP\n(chat grant token)"| MCP["OrcaQ MCP server"]
  NOSQL --> MCP
  SQL --> MEM[("Mastra Memory\nLibSQL file")]
  NOSQL --> MEM
  CLI --> MEM
```

- **Providers** (`core/types/ai.types.ts`): a registry of API providers
  (API type, base URL, headers, key, models). The client decrypts the key
  (desktop `safeStorage`) and sends it with each request.
- **Mastra** (`server/infrastructure/ai/mastra`): one agent whose model, tools
  and instructions are resolved per request from a `RequestContext`. Memory is a
  LibSQL file next to the desktop persist DB (or `~/.orcaq/` on NPX). The client
  sends only the newest message; Mastra loads the thread.
- **Threads**: `/api/ai/threads` lists, loads, renames and deletes threads per
  workspace (`resourceId`). The sidebar Agent panel shows them.
- **CLI agents** (`server/infrastructure/ai/cli-agents`): each turn spawns the
  CLI in its headless protocol, mounts OrcaQ's MCP server with a short-lived
  token scoped to the open connection, and maps the CLI's events to an AI SDK
  UI stream. The CLI session id is kept in thread metadata for `--resume`.
- **Local tool scan** (`server/infrastructure/ai/local-tools`): on request,
  finds the CLIs, asks each for its version and sign-in state, and reports which
  config files exist without opening them.

## Safety

- API agent: `render_table` / `export_query_result` with SQL that changes data
  pause for approval (`requireToolApproval`). Strict/Safe Mode does not apply.
- CLI agents: their own shell/file tools are off (Claude `--tools ""`) or
  read-only (Codex sandbox). Data changes pause inside OrcaQ's MCP `run_query`
  until the user answers the `data-cli-approval` card.
- Redis, MongoDB, RabbitMQ and Kafka tools only read.

## Query file tools

The workspace's raw-query files live in the app, not on the server, so the
file tools (`server/infrastructure/mcp/query-file-tools.ts`) reach them through
the chat that sent the turn:

1. The tool calls `bridge.request(action, args)`
   (`server/infrastructure/ai/query-file-actions.ts`). It streams a transient
   `data-query-file-action` part carrying the chat's own `workspaceId` (the
   request's `resourceId`, never an agent argument) and waits.
2. `useAgentChat` gets the part through `onData` and `useQueryFileActions`
   does it on the explorer store. It refuses another workspace, and an id
   outside the open one reads as missing (`utils/queryFileScope.ts`).
3. The chat posts the result to `POST /api/ai/query-file-actions/:id`.

`run_query_in_file` opens the file's tab and runs the statement in its editor
(`useRawQueryAgentRunner`, found through `core/composables/useRawQueryRunners`),
so the result lands in the file's result tab. A statement that changes data and
every delete wait on the `data-cli-approval` card, with a title and detail for
deletes. Edits apply at once; the editor's undo reverts them.

From the side panel of a raw-query file the request also carries
`openQueryFile` (id, name, folder), which adds one line to the system prompt.

## UI

`components/modules/agent/` uses AI Elements Vue (`components/ai-elements/`):
`containers/AgentChatContainer.vue` composes `components/chat/*`. DB result
blocks (`components/tool-message/*`) render under API tool calls.
