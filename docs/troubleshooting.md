# Troubleshooting

| Problem | Fix |
|---|---|
| `Cannot connect` / Ollama offline | Start the Ollama app, or run `ollama serve` |
| `node is not recognized` | Install Node.js 20+, then open a new terminal |
| `Open the URL printed in the terminal` | Use the full link including `?t=...`; it changes on every start |
| Port already in use | `modeldeck web --port 5000`, or stop the old instance |
| Provider error 503 | The provider is overloaded; retry, or switch model (`/retry`, `/model`) |
| Provider error 404 | The model id was retired; run `/cloud <provider>` for live ids |
| `no key` next to a model | Set its environment variable (see README) and open a new terminal |
| Local model is slow | Run `ollama ps`; if it shows a CPU/GPU split, lower the context size |
| Nothing opens with the double-click launcher | Read `~/.modeldeck/error.log` |

Chats are stored in `~/.modeldeck/sessions`.
