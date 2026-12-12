# Security policy

## Reporting a vulnerability

Please do **not** open a public issue. Use GitHub's private reporting: **Security tab →
Report a vulnerability**. You should get a reply within a week.

## What to know when using modeldeck

- The web UI listens on `127.0.0.1` only and needs the token printed at startup. Do not share
  that link.
- MCP servers and the **run command** feature execute commands as your user account. Only add
  servers you trust.
- Cloud providers receive your messages and any attached files, including `AGENTS.md` and
  `docs/PLAN.md` when present. Use a local model for private code.
- API keys are read from environment variables and are never written to the repo.

## Supported versions

Only the latest release receives fixes.
