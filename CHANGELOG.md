# Changelog

All notable changes are listed here. Format based on [Keep a Changelog](https://keepachangelog.com/).

## [Unreleased]

### Added
- Repos: every chat is anchored to a folder, with auto-discovery in `~/.modeldeck/repos.json`, a repo pill, add-folder and per-chat cwd for attachments and `/run`.
- The current folder's own `AGENTS.md` is injected as a `<repo>` guide (8 KB cap), with a composer tag to switch it off per chat.
- Local models keep 30 minutes in memory, and picking a model (or `/warm`) loads it before the first message.

### Changed
- `/api/state` no longer waits on Ollama every load: the probe is cached for 2 seconds with a
  700 ms timeout, and folder discovery is cached as well (cold scan 27 ms, warm 0.1 ms).
- Static assets answer `If-None-Match` with 304 instead of re-sending ~150 KB of CSS and JS.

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
