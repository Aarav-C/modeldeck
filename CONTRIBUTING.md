# Contributing

Thanks for helping. modeldeck has **no runtime dependencies** and no build step; please keep it that way.

## Setup

```
git clone https://github.com/Aarav-C/modeldeck.git
cd modeldeck
npm run check      # syntax-checks every file
node bin/modeldeck.mjs web
```

Requires Node.js 20 or newer. Ollama is needed only to try local models.

## Pull requests

- Keep each PR to one change, and describe how you tested it.
- Run `npm run check` before pushing. CI runs it on Windows and Linux.
- Do not add dependencies without opening an issue first.
- Never commit API keys, chat sessions or anything from `~/.modeldeck`.
- Windows scripts (`.cmd`, `.ps1`) must keep CRLF line endings; `.gitattributes` handles this.

## Reporting bugs

Use the bug template and include your Node and Ollama versions, the model, and the message from
`~/.modeldeck/error.log` if the background launcher was used. Security problems go through
[SECURITY.md](SECURITY.md), not public issues.
