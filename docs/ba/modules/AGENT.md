# Agent Module

**Document Type:** Business Analysis - Module Detail  
**Module:** Agent (AI chat)  
**Last Updated:** 2026-11-29

---

## Related Documents

- [Overview](../OVERVIEW.md)
- [Connection Module](./CONNECTION.md)
- [Global Settings Module](./GLOBAL_SETTINGS.md)

## 1. Module Purpose

The Agent module is OrcaQ's AI chat. Users ask questions about the open
connection in natural language and get SQL, result tables, charts, ER
diagrams, explanations and exports, without leaving the workspace.

Business meaning: the agent lowers the barrier to database work while the
application keeps control of context, rendering and safety gates.

## 2. Business Value

| Value                     | Description                                                      |
| ------------------------- | ---------------------------------------------------------------- |
| Lower query barrier       | Non-technical users ask questions in natural language            |
| Faster technical workflow | Developers generate, explain and debug queries faster            |
| Bring your own AI         | Users pick an API provider with their key or an AI tool they own |
| Every connection family   | SQL engines, Redis, MongoDB, RabbitMQ and Kafka                  |
| Reusable history          | Chats are stored locally per workspace and can be reopened       |
| Safer AI behavior         | Data changes always wait for the user's confirmation             |

## 3. Design Principle

```text
Brain belongs to the app, not the AI.
```

OrcaQ controls the connection context, the tools offered to the model, the
approval of data changes, and where chat history is stored.

## 4. Where AI Is Available

| Runtime      | AI chat                                                                |
| ------------ | ---------------------------------------------------------------------- |
| Desktop app  | Yes                                                                    |
| NPX (local)  | Yes, when started with `ORCAQ_LOCAL_RUNTIME=1`; loopback requests only |
| Web (hosted) | No: AI surfaces show a "desktop only" state                            |

Reason: chat memory is a file on the machine running the server, and local AI
tools run as processes on it. A shared web server must not do either.

## 5. Who Answers (Model Sources)

| Source        | Description                                                                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| API provider  | Templates: OpenAI, Claude, xAI, OpenRouter, DeepSeek, Kimi, Custom. API types: OpenAI Chat Completions, OpenAI Responses, Anthropic Messages |
| Local AI tool | Claude Code, Codex (ChatGPT), Gemini CLI, OpenCode, using the account the user signed in with. Antigravity and ZCode are detected only       |

- Models can be fetched from the provider (`/models`) or typed in. Missing
  model metadata is filled from a bundled catalog; user edits always win.
- Each model can be tested with one short request.
- On desktop, API keys are encrypted with the system keychain.
- The chat model picker lists both sources; the model can change mid-chat.

## 6. Local AI Tool Scan

| Rule                 | Description                                                                          |
| -------------------- | ------------------------------------------------------------------------------------ |
| On request           | The scan runs only when the user clicks Scan (onboarding or Settings > AI)           |
| No file contents     | Config files are checked for existence, never opened; keys are never read            |
| CLI-reported sign-in | Sign-in state comes from the CLI itself (`claude auth status`, `codex login status`) |
| Transparent          | The UI lists programs found, commands run and paths checked                          |

## 7. Tools per Connection Family

| Family   | Tools                                                                                                    |
| -------- | -------------------------------------------------------------------------------------------------------- |
| SQL      | Generate query, run query (table), chart, export, describe, ERD, anomaly scan, explain (PostgreSQL only) |
| Redis    | Overview, databases, scan keys, read key (read-only)                                                     |
| MongoDB  | Collections, find, count, aggregate without `$out`/`$merge` (read-only)                                  |
| RabbitMQ | Overview, queues, exchanges, peek (requeued), users, policies (read-only)                                |
| Kafka    | Overview, topics, read messages (no offset commit), consumer groups (read-only)                          |

## 8. Business Rules

| ID        | Rule                                                                                     |
| --------- | ---------------------------------------------------------------------------------------- |
| AGT-BR-01 | AI is only available on the desktop app or a local NPX runtime                           |
| AGT-BR-02 | SQL that changes data (INSERT, UPDATE, DELETE, DDL) always waits for the user's approval |
| AGT-BR-03 | Redis, MongoDB, RabbitMQ and Kafka tools never write                                     |
| AGT-BR-04 | A local AI tool reaches only the connection of the chat, through a short-lived MCP token |
| AGT-BR-05 | Local AI tools run without their own shell or file-write tools                           |
| AGT-BR-06 | Chat history is stored per workspace in a local file and never leaves the machine        |
| AGT-BR-07 | Strict/Safe Mode does not apply to the agent; its own approval gate does                 |
| AGT-BR-08 | OAuth/subscription tokens of local AI tools are never read by OrcaQ                      |

## 9. Onboarding

After the welcome tour, a one-time dialog introduces the AI chat and offers
the local tool scan and provider setup. It can be skipped; the same settings
live in Settings > AI.
