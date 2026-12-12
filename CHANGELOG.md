# Changelog

All notable changes are listed here. Format based on [Keep a Changelog](https://keepachangelog.com/).

## [0.1.0] - 2026-12-13

### Added
- Terminal chat and browser UI for Ollama and free cloud providers (Gemini, Groq, Cerebras, OpenRouter).
- Switching models mid-conversation, with sessions saved as JSON.
- Fallback to another model on provider errors (429 and 5xx); local chats never fall back to the cloud.
- Agents (presets), Markdown skills and MCP servers (stdio and HTTP).
- Adjustable context size for local models.
- Diff preview before any file edit, with a `.bak` backup.
- AI on/off switch that stops and restarts Ollama (Windows).
- Double-click launchers (`Start modeldeck.cmd`, `Stop modeldeck.cmd`).
