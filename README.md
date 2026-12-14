# modeldeck

[![check](https://github.com/Aarav-C/modeldeck/actions/workflows/check.yml/badge.svg)](https://github.com/Aarav-C/modeldeck/actions/workflows/check.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![node >=20](https://img.shields.io/badge/node-%3E%3D20-brightgreen)
![dependencies: 0](https://img.shields.io/badge/dependencies-0-success)

![modeldeck web UI](docs/screenshot.png)

One prompt line. Every model you own. Local first, cloud when a job needs it.

`modeldeck` is a small terminal chat app that talks to Ollama and to any OpenAI-compatible
free cloud provider through a single interface. Switching models mid-conversation is one
command. No `npm install`, no build step, no database.

- Local: `qwen2.5-coder` 1.5B / 3B / 7B through Ollama
- Cloud: Gemini, Groq, Cerebras, OpenRouter (any free-tier key you set)
- Sessions are saved as JSON in `~/.modeldeck/sessions`
- Streaming replies, live tok/s, context estimate, `Ctrl+C` to cancel a reply
- Agents: one-click presets for model, system prompt, skills and tools
- Skills: markdown instruction packs, on by default, by keyword, or per chat
- Repos: each chat is anchored to a folder; its own `AGENTS.md` is the guide
- MCP servers: real stdio / HTTP tool servers, called in a capped tool loop
- Any context window from 512 to 1,048,576 tokens on local models
- Quick: no build step, state and folder scans cached, static files revalidated by ETag, and local models stay warm in VRAM

## Requirements

Node.js 20 or newer and [Ollama](https://ollama.com) for local models. Windows is the main
target (the AI on/off switch and the `.cmd` launchers are Windows-only); the chat itself runs
anywhere Node does.

## Quick start

```powershell
cd path\to\modeldeck

node bin/modeldeck.mjs                 # REPL on the 3B
node bin/modeldeck.mjs -m 7b           # REPL on the 7B
node bin/modeldeck.mjs "explain this"  # one-shot, prints and exits
```

Put the folder on your user `PATH` once and then just type `modeldeck`:

```powershell
$dir = (Get-Location).Path   # run from inside the modeldeck folder
[Environment]::SetEnvironmentVariable(
  "Path",
  [Environment]::GetEnvironmentVariable("Path", "User") + ";$dir",
  "User"
)
```

Open a new terminal afterwards. The `modeldeck.cmd` shim is what makes the bare name work.

## Inside the REPL

| Command | Does |
|---|---|
| `/model` | numbered picker, or `/model 7b`, `/model gemini` |
| `/models` | every configured model and whether its key is set |
| `/cloud [provider]` | live list of free models your key can use |
| `/file src/lib/db.ts` | attach a file to the conversation |
| `/run npm run build` or `!npm run build` | run it, show output, add output to context |
| `/retry` | resend the last message after a rate limit or bad switch |
| `/undo` | drop the last exchange |
| `/new`, `/sessions`, `/resume` | session management |
| `/tokens` | context used, tokens sent and received |
| `/doctor` | Ollama, keys, RAM, installed models |
| `/quit` | leave (state stays on disk) |

`Ctrl+C` while a reply is streaming cancels the reply and keeps the partial text.
`Ctrl+C` at an empty prompt exits. End a line with `\` to write a multi-line prompt.

Model switching mid-conversation keeps the history, so you can start on the 3B, hit
something hard, and run `/model gemini` without retyping anything.

## Cloud keys

Free tiers only. Set the key in the shell that launches `modeldeck`, or permanently with
`setx`, then open a new terminal:

```powershell
setx GEMINI_API_KEY "..."       # https://aistudio.google.com/apikey
setx GROQ_API_KEY "..."         # https://console.groq.com/keys
setx CEREBRAS_API_KEY "..."     # https://cloud.cerebras.ai
setx OPENROUTER_API_KEY "..."   # https://openrouter.ai/keys
```

Without a key the model stays in the list but marked `no key`; lookups fail fast with the
exact variable to set. Nothing is ever written into the repo.

Any model id works ad hoc, without editing config:

```powershell
node bin/modeldeck.mjs -m groq/openai/gpt-oss-120b "hi"
node bin/modeldeck.mjs -m openrouter/qwen/qwen3-coder:free "hi"
node bin/modeldeck.mjs -m ollama/qwen2.5-coder:7b "hi"
```

## Configuration

`config.json` in this folder is the registry: providers, models, aliases, context sizes,
the default model and the system prompt. To change something without touching the repo,
create `~/.modeldeck/config.json` with only the keys you want to override, for example:

```json
{
  "defaultModel": "1.5b",
  "models": [{ "id": "local-3b", "aliases": ["3b", "local", "work"] }]
}
```

Entries are merged by `id`, so a partial entry is enough.

## One-shot mode

Content goes to stdout, timing goes to stderr, so it pipes cleanly:

```powershell
git diff | modeldeck -m 7b "review this diff for bugs"
npm run build 2>&1 | modeldeck -m groq "why did this fail?" --json
```

`--json` returns `{model, content, usage, elapsedMs, tokPerSec, finishReason}`.

## Browser UI

```powershell
modeldeck web                       # opens http://127.0.0.1:4747/?t=<token>
modeldeck web --port 5000 --no-open # other port, do not open a browser
```

Same engine, same sessions, same `config.json`. Sidebar lists past chats, the top-right
picker switches models, the composer attaches files, and "run command" runs in the folder of
the current repo (the folder in the header's repo pill).

The token in the URL is the only credential and the server binds to `127.0.0.1`, so it is
not reachable from the network. Do not paste the link around; anyone on this machine who has
it can chat. `Ctrl+C` in the terminal stops the server.

Local models are pinned with `keep_alive: 30m`, and choosing one in the picker warms it in
the background, so the first reply does not sit silent while a slow disk loads 2 GB of
weights. `ctrl K` → **Warm current model**, or `/warm`, loads it on demand.

### Agents

A preset that sets the model, system prompt, temperature, context size, skills and tools in
one click. The rail above the chat list is every agent; click one to apply it to the current
chat, or open the Agents dialog (`ctrl K` → Agents, or `/agent`) to edit, create or delete.

Presets are saved to `~/.modeldeck/agents.json` and seeded on first run with `daily`,
`reviewer` and `planner`. The model field takes any id or alias, so `gemini-flash`,
`groq/openai/gpt-oss-120b` and `local-7b` all work without touching `config.json`.

### Skills

Markdown files in `~/.modeldeck/skills/`, one per skill, with frontmatter:

```md
---
name: Code review
description: Find real bugs, not style nits.
keywords: review, bug, diff
default: false
auto: true
---

Read the diff first. Report only defects you can point at, with file and line.
```

Enabled skills join the system prompt for the chat. `auto` skills also switch on by
themselves when a keyword appears in your message; the total injected size is capped so a
long skill cannot eat the context window. Skills, Agents and MCP buttons sit at the bottom of
the sidebar; the composer shows what is active as small tags.

### MCP servers

Real MCP clients (stdio or streamable HTTP) start on demand, list their tools, and expose
them to the model as `<server>__<tool>` functions. Add one in the MCP dialog, press **Test**
to see its tools, then leave **use in this chat** ticked. The Filesystem, Memory, Sequential
thinking and Everything presets fill in the `npx` command for you; the first run downloads
the package, so it can take a minute.

Tools are opt-in per chat (`tools on` tag) because a 3B model will call them forever
otherwise. The loop stops after 6 rounds or 32 tools, results are truncated, and a tool error
is handed back to the model instead of ending the reply. Commands run as your user account,
so only add servers you trust.

### Repos and AGENTS.md

Every chat is anchored to one folder. The repo pill next to the model picker shows the
current one; click it to switch, or press **+ add folder** to register a path outside the
workspace. The list is discovered on first run from your workspace root plus the folder the
server started in, and saved to `~/.modeldeck/repos.json`. Nested folders are found one level
deep, so `saas/invoicepilot` and `saas/linknest` show up without configuration.

The current folder's own `AGENTS.md` is loaded as `<repo name="…" path="…">` in the system
prompt, capped at 8 KB. Only that file goes in — when an app has its own guide, the root
contract stays out. The composer shows `repo: <name>`; click the tag to switch the guide off
for that chat. Switching repo while a chat already has messages asks first and starts a new
chat, so one conversation never mixes two folders.

Attachments by relative path and `run command` both use the chat's folder. MCP servers are
spawned once with the roots you gave them, so a filesystem server does not follow the pill.

### Context size

Local models take any integer from 512 to 1,048,576 in the header field or the settings
dialog (quick chips: 4.1k … 1M). It is written to `~/.modeldeck/config.json` for that model.
Any `provider/model` id works too, not just the registered ones: setting a size for
`ollama/qwen3:8b` registers it, and an alias of a known model (`ollama/qwen2.5-coder:7b`)
reuses that model instead of adding a duplicate. Past what the model was trained for,
quality drops; past what fits in VRAM, Ollama spills to RAM and slows down.
Cloud models keep their own window.

## Troubleshooting

See [docs/troubleshooting.md](docs/troubleshooting.md).

## Contributing and security

Issues and pull requests are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md). To report a
vulnerability privately, see [SECURITY.md](SECURITY.md). Version history is in
[CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE)

## Design limits, on purpose

- No autonomous file editing. The tool loop only calls the MCP servers you enable; it does
  not rewrite your files on its own. Agentic editing stays in Aider and Cline, where it is
  battle-tested.
- No Markdown rendering. Terminal output is the model's text, as written.
- One reply at a time. `OLLAMA_NUM_PARALLEL=1` on this machine anyway.
- Sessions store full text, so a long session file grows. `/new` when you change topic.

## Files

```
bin/modeldeck.mjs   arg parsing, REPL vs one-shot
src/config.mjs      provider + model registry, alias resolution
src/provider.mjs    SSE streaming, tool-call assembly, model listing
src/session.mjs     JSON sessions under ~/.modeldeck/sessions
src/chat.mjs        message assembly, skill + repo blocks, token estimate
src/repo.mjs        folder discovery, repos.json, AGENTS.md guide
src/skills.mjs      markdown skills, keyword activation
src/agents.mjs      agent presets in ~/.modeldeck/agents.json
src/mcp.mjs         MCP client pool, tools/list, tools/call
src/repl.mjs        commands and the prompt loop
src/server.mjs      localhost HTTP + SSE for the browser UI
src/doctor.mjs      environment checks
src/ui.mjs          color, tables, spinner
web/                index.html, app.css, app.js (no framework, no build)
```
