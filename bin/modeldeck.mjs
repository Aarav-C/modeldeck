#!/usr/bin/env node
import process from "node:process";

import { loadConfig, providerOf, resolveModel } from "../src/config.mjs";
import { createSession, ensureDirs, latestSessionForCwd, listSessions, loadSession } from "../src/session.mjs";
import { startRepl } from "../src/repl.mjs";
import { runDoctor } from "../src/doctor.mjs";
import { openBrowser, printServerBanner, startServer } from "../src/server.mjs";
import { streamChat } from "../src/provider.mjs";
import { buildMessages, summarize } from "../src/chat.mjs";
import { c, humanSeconds, humanTokens, table } from "../src/ui.mjs";
import { safeDir } from "../src/config.mjs";

process.chdir(safeDir(process.cwd()));

const VERSION = "0.1.0";

const USAGE = `modeldeck ${VERSION} - one prompt line, many models

  modeldeck                        chat with the default local model
  modeldeck -m 7b                  chat with a specific model
  modeldeck "explain this repo"    one-shot answer, then exit
  modeldeck -m gemini "..."        one-shot through a cloud model
  git diff | modeldeck "review"    pipe stdin in as context
  modeldeck --continue             resume the last session in this folder
  modeldeck web                    the same chat, in the browser

  -m, --model <name>     alias (3b, 7b, gemini, groq) or provider/model id
  -s, --system <text>    override the system prompt
  -t, --temp <0..2>      temperature (default 0.3)
      --max-tokens <n>   cap the reply length
      --json             one-shot: print structured JSON
      --list             show every configured model
      --doctor           check ollama, keys, network
      --sessions         list saved sessions
      --continue         resume the newest session for this folder
  -h, --help             this text
  -v, --version          version

Inside the REPL: /help, /model, /file, /run, /retry, /doctor, /quit
Config: ${"~/.modeldeck/config.json"} overrides the bundled one.
`;

function printModels(cfg, currentId) {
  const rows = cfg.models.map((m) => {
    const provider = cfg.providers[m.provider];
    const access =
      provider?.kind === "local" ? "local" : process.env[provider?.apiKeyEnv] ? "ready" : "no key";
    return [
      `${m.id === currentId ? "* " : "  "}${m.label}`,
      m.provider,
      m.model,
      m.ctx ? humanTokens(m.ctx) : "",
      access,
      m.aliases?.join(", ") ?? ""
    ];
  });
  console.log(table(["model", "provider", "id", "ctx", "access", "aliases"], rows));
  console.log("");
  console.log(c.dim("switch inside the REPL with /model 3, or here with -m 3b"));
}

function printSessions() {
  const sessions = listSessions().slice(0, 25);
  if (!sessions.length) {
    console.log(c.dim("no saved sessions"));
    return;
  }
  const rows = sessions.map((s) => [
    s.id,
    s.title.slice(0, 48),
    s.model,
    String(s.turns),
    s.updated.slice(0, 16).replace("T", " ")
  ]);
  console.log(table(["id", "title", "model", "turns", "updated"], rows));
  console.log("");
  console.log(c.dim("resume with: modeldeck --resume <id>   (or /resume inside the REPL)"));
}

async function readStdin() {
  if (process.stdin.isTTY) return "";
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function parseArgs(argv) {
  const opts = { prompt: [], json: false };
  const alias = { list: "--list", doctor: "--doctor", sessions: "--sessions", models: "--list" };

  for (let i = 0; i < argv.length; i += 1) {
    let arg = argv[i];
    if (alias[arg] && i === 0) arg = alias[arg];

    if (arg === "--") {
      opts.prompt.push(...argv.slice(i + 1));
      break;
    }
    if (arg === "-h" || arg === "--help") opts.help = true;
    else if (arg === "-v" || arg === "--version") opts.version = true;
    else if (arg === "--list") opts.list = true;
    else if (arg === "--doctor") opts.doctor = true;
    else if (arg === "--sessions") opts.sessions = true;
    else if (arg === "--json") opts.json = true;
    else if (arg === "-c" || arg === "--continue") opts.continue = true;
    else if (arg === "-m" || arg === "--model") opts.model = argv[++i];
    else if (arg.startsWith("--model=")) opts.model = arg.slice(8);
    else if (arg === "-s" || arg === "--system") opts.system = argv[++i];
    else if (arg === "-t" || arg === "--temp") opts.temperature = Number(argv[++i]);
    else if (arg === "--max-tokens") opts.maxTokens = Number(argv[++i]);
    else if (arg === "--resume") opts.resume = argv[++i];
    else if (arg.startsWith("-m") && arg.length > 2) opts.model = arg.slice(2);
    else if (arg.startsWith("-")) {
      console.error(`unknown flag: ${arg}`);
      console.error("see modeldeck --help");
      process.exit(2);
    } else opts.prompt.push(arg);
  }
  return opts;
}

async function startWeb(args) {
  let port = 4747;
  let open = true;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--port" || arg === "-p") port = Number(args[++i]);
    else if (arg.startsWith("--port=")) port = Number(arg.split("=")[1]);
    else if (arg === "--no-open") open = false;
    else if (arg === "-h" || arg === "--help") {
      console.log("modeldeck web [--port 4747] [--no-open]");
      return;
    }
  }

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error("modeldeck: invalid port");
    process.exit(2);
  }

  const cfg = loadConfig();
  let info;
  try {
    info = await startServer({ cfg, port });
  } catch (err) {
    if (err?.code === "EADDRINUSE") {
      console.error(`modeldeck: port ${port} is busy. Try: modeldeck web --port ${port + 1}`);
      process.exit(1);
    }
    throw err;
  }

  console.log(printServerBanner({ url: info.url, cwd: process.cwd() }));
  if (open) openBrowser(info.url);

  const shutdown = () => {
    info.server.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

async function main() {
  const first = process.argv[2];
  if (first === "web" || first === "serve" || first === "ui") {
    await startWeb(process.argv.slice(3));
    return;
  }

  const opts = parseArgs(process.argv.slice(2));

  if (opts.help) {
    console.log(USAGE);
    return;
  }
  if (opts.version) {
    console.log(VERSION);
    return;
  }

  const cfg = loadConfig();

  if (opts.list) {
    printModels(cfg, opts.model ? resolveModel(cfg, opts.model).id : null);
    return;
  }
  if (opts.sessions) {
    printSessions();
    return;
  }
  if (opts.doctor) {
    await runDoctor(cfg);
    return;
  }

  const entry = resolveModel(cfg, opts.model ?? cfg.defaultModel);
  const provider = providerOf(cfg, entry);
  const promptText = opts.prompt.join(" ").trim();

  if (!promptText) {
    ensureDirs();
    let session;
    if (opts.resume) session = loadSession(opts.resume);
    else if (opts.continue) session = latestSessionForCwd(process.cwd());
    if (!session) session = createSession({ entry, system: opts.system ?? cfg.system, cwd: process.cwd() });

    let activeEntry = entry;
    if (!opts.model && session.model) {
      try {
        activeEntry = resolveModel(cfg, session.model);
      } catch {
        // stale session model, keep the requested default
      }
    }
    session.model = activeEntry.id;
    session.modelLabel = activeEntry.label;
    session.provider = activeEntry.provider;
    if (opts.system) session.system = opts.system;
    await startRepl({ cfg, entry: activeEntry, session, opts });
    return;
  }

  const stdinText = await readStdin();
  const session = createSession({
    entry,
    system: opts.system ?? cfg.system,
    cwd: process.cwd()
  });
  if (Number.isFinite(opts.temperature)) session.temperature = opts.temperature;
  if (Number.isFinite(opts.maxTokens)) session.maxTokens = opts.maxTokens;

  const content = stdinText.trim()
    ? `${promptText}\n\n<input>\n${stdinText.trim()}\n</input>`
    : promptText;
  session.messages.push({ role: "user", content });

  const messages = buildMessages(session);
  const started = Date.now();

  try {
    const result = await streamChat({
      provider,
      entry,
      messages,
      temperature: session.temperature,
      maxTokens: session.maxTokens,
      onDelta: opts.json ? undefined : (delta) => process.stdout.write(delta)
    });
    if (!opts.json) process.stdout.write("\n");

    const stats = summarize(result, entry, session);
    if (opts.json) {
      process.stdout.write(
        JSON.stringify(
          {
            model: entry.id,
            provider: entry.provider,
            content: result.content,
            usage: result.usage ?? null,
            elapsedMs: Date.now() - started,
            tokPerSec: Number(stats.tokPerSec.toFixed(1)),
            finishReason: result.finishReason
          },
          null,
          2
        ) + "\n"
      );
    } else if (process.stderr.isTTY) {
      process.stderr.write(
        c.dim(
          `[${entry.label} | ${humanSeconds(stats.elapsedMs)} | ${stats.completion} tok | ${stats.tokPerSec.toFixed(1)} tok/s]\n`
        )
      );
    }
  } catch (err) {
    console.error(`\nmodeldeck: ${err.message}`);
    if (err.hint) console.error(`  ${err.hint}`);
    process.exit(1);
  }
}

main().catch((err) => {
  if (err?.code === "ERR_USE_AFTER_CLOSE") process.exit(0);
  console.error(`modeldeck: ${err?.message ?? err}`);
  if (err?.hint) console.error(`  ${err.hint}`);
  process.exit(1);
});
