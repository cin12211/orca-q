# 🎉 AI overhaul (draft release notes — version to be decided)

## ✨ New Features

- **Bring Your Own AI**: Add AI providers in Settings > AI: OpenAI, Claude, xAI, OpenRouter, DeepSeek, Kimi, or any OpenAI- or Anthropic-compatible endpoint (Ollama, LM Studio, vLLM, gateways). Fetch the model list from the provider or type model ids, adjust each model's details, and test any model with one short request.
- **Use the AI Tools You Already Have**: OrcaQ can run chats on Claude Code, Codex (ChatGPT), Gemini CLI or OpenCode with the account you already signed in with. A scan, only when you ask for it, shows what it found and exactly what it checked. It never opens your config files or reads your keys.
- **AI for Every Database**: The AI Agent now works on MySQL, MariaDB, SQLite, SQL Server, Oracle, DuckDB and CockroachDB, and on Redis, MongoDB, RabbitMQ and Kafka with read-only tools.
- **AI Chat Beside Your Work**: Open the AI chat in the right panel from the title bar, next to row detail, and keep your table or query in view.
- **New Chat Experience**: A rebuilt chat with streaming answers, collapsible thinking, tool calls you can expand, and one model picker for providers and local tools.

## 🔧 Improvements

- **Chats Remembered Locally**: Chat history is stored on your machine per workspace and loads when you reopen a chat.
- **Keys in Your Keychain**: On desktop, API keys are encrypted with your system keychain.
- **Data Changes Ask First**: Every statement that changes data waits for your confirmation, whichever AI runs it.
- **AI Onboarding**: After the welcome tour, a short step introduces the AI chat and helps you connect an AI.

## ⚠️ Changes

- **AI Is Desktop-Only**: AI features are available in the desktop app and when running OrcaQ locally with npx (`ORCAQ_LOCAL_RUNTIME=1`). The hosted web version hides them.
- **Google Gemini Provider Removed**: The built-in Google provider is gone; use Gemini through OpenRouter or a compatible endpoint. Saved OpenAI, Anthropic, xAI and OpenRouter keys move to the new provider list automatically.
- **Old Chat History Not Migrated**: Chats from earlier versions are not carried over.
