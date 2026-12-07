# AI Agent — Overview

The AI chat lets users ask questions about the open connection and get SQL,
result tables, charts, ER diagrams and explanations. It works on every
connection family: SQL engines get the full DB tool set; Redis, MongoDB,
RabbitMQ and Kafka get read-only tools.

Who answers is the user's choice:

- **API providers** with the user's own key (OpenAI, Claude, xAI, OpenRouter,
  DeepSeek, Kimi, or any OpenAI/Anthropic-compatible endpoint).
- **AI tools already installed** on the machine (Claude Code, Codex, Gemini
  CLI, OpenCode), using the account the user signed in with.

Principle: the app owns context and safety gates; the model never changes data
without the user's confirmation. See `architecture.md` for the flow and
`agent-tools.md` for the SQL tools.
