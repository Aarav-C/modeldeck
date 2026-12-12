import readline from "node:readline/promises";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { stdin as input, stdout as output } from "node:process";

import { c, humanSeconds, humanTokens, spinner, table, truncate } from "./ui.mjs";
import { buildMessages, estimateTokens, summarize } from "./chat.mjs";
import { streamWithFallback } from "./fallback.mjs";
import { hasKey, listProviderModels, ProviderError } from "./provider.mjs";
import { HISTORY_FILE, providerOf, resolveModel } from "./config.mjs";
import { createSession, listSessions, loadSession, saveSession } from "./session.mjs";
import { runDoctor } from "./doctor.mjs";

const VERSION = "0.1.0";

function splitCommand(line) {
  const body = line.slice(1);
  const match = body.match(/^(\S+)\s*([\s\S]*)$/);
  return { cmd: (match?.[1] ?? "").toLowerCase(), arg: (match?.[2] ?? "").trim() };
}

export async function startRepl({ cfg, entry, session, opts = {} }) {
  const rl = readline.createInterface({
    input,
    output,
    terminal: Boolean(input.isTTY),
    historySize: 500
  });

  let active = null;
  let lastInput = "";
  let ctxWarned = false;

  if (fs.existsSync(HISTORY_FILE)) {
    try {
      const lines = fs
        .readFileSync(HISTORY_FILE, "utf8")
        .split(/\r?\n/)
        .filter(Boolean)
        .slice(-500)
        .reverse();
      if (lines.length) rl.history = lines;
    } catch {
      // history is best effort
    }
  }

  function persistHistory() {
    try {
      fs.mkdirSync(path.dirname(HISTORY_FILE), { recursive: true });
      const lines = (rl.history ?? []).slice(0, 500).reverse();
      fs.writeFileSync(HISTORY_FILE, lines.join("\n") + "\n", "utf8");
    } catch {
      // never block exit on history
    }
  }

  const prompt = () => `${c.cyan(entry.label)} ${c.dim(">")} `;

  const queue = [];
  let waiter = null;
  let closed = false;

  rl.on("line", (line) => {
    if (waiter) {
      const resolve = waiter;
      waiter = null;
      resolve(line);
    } else {
      queue.push(line);
    }
  });

  rl.on("SIGINT", () => {
    if (active) {
      active.abort();
      return;
    }
    rl.close();
  });

  rl.on("close", () => {
    closed = true;
    if (waiter) {
      const resolve = waiter;
      waiter = null;
      resolve(null);
    }
    persistHistory();
  });

  function ask(text) {
    if (text) output.write(text);
    if (queue.length) return Promise.resolve(queue.shift());
    if (closed) return Promise.resolve(null);
    return new Promise((resolve) => {
      waiter = resolve;
    });
  }

  function banner() {
    console.log("");
    console.log(`${c.bold("modeldeck")} ${c.dim(VERSION)}  ${c.dim("local first, cloud when you need it")}`);
    console.log(`${c.dim("model ")} ${c.bold(entry.label)} ${c.dim(`(${entry.provider} / ${entry.model})`)}`);
    console.log(`${c.dim("ctx   ")} ${humanTokens(entry.ctx ?? 0)} tokens  ${c.dim(entry.note ?? "")}`);
    console.log(`${c.dim("cwd   ")} ${session.cwd}`);
    console.log(`${c.dim("type  ")} /help for commands, /model to switch, /quit to leave`);
    console.log("");
  }

  function printModels() {
    const rows = cfg.models.map((m, i) => {
      const provider = cfg.providers[m.provider];
      const mark = m.id === entry.id ? ">" : " ";
      const key = provider?.kind === "local" ? "local" : hasKey(provider) ? "ready" : "no key";
      return [`${mark}${String(i + 1).padStart(2)}`, m.label, `${m.provider}`, m.model, humanTokens(m.ctx ?? 0), key];
    });
    console.log("");
    console.log(table(["#", "model", "provider", "id", "ctx", "access"], rows));
    console.log("");
    console.log(c.dim("switch: /model 3   |   /model 7b   |   /model gemini   |   /model groq/llama-3.1-8b-instant"));
  }

  async function switchModel(spec) {
    const next = resolveModel(cfg, spec);
    const provider = providerOf(cfg, next);
    entry = next;
    session.model = next.id;
    session.modelLabel = next.label;
    session.provider = next.provider;
    saveSession(session);

    console.log(`${c.green("model")} -> ${c.bold(next.label)} ${c.dim(`(${provider.label} / ${next.model})`)}`);
    if (next.note) console.log(c.dim(`  ${next.note}`));
    if (!hasKey(provider)) {
      console.log(c.yellow(`  missing $env:${provider.apiKeyEnv}`));
      console.log(c.dim(`  free key: ${provider.signup ?? "provider dashboard"}`));
    }
    if (provider.kind === "local") {
      try {
        const models = await listProviderModels(provider, { timeoutMs: 4000 });
        const ids = models.map((m) => m.id);
        if (ids.length && !ids.includes(next.model)) {
          console.log(c.yellow(`  not pulled on this machine: ${next.model}`));
          console.log(c.dim("  run .\\scripts\\pull-models.ps1"));
        }
      } catch {
        console.log(c.yellow("  ollama is not answering - run .\\scripts\\ai-start.ps1"));
      }
    }
  }

  async function pickModel() {
    printModels();
    const raw = await ask(`${c.dim("select number, name, or Enter to cancel")} ${c.dim(">")} `);
    if (raw === null) return;
    const answer = raw.trim();
    if (!answer) return;
    if (/^\d+$/.test(answer)) {
      const picked = cfg.models[Number(answer) - 1];
      if (!picked) {
        console.log(c.red(`no model at ${answer}`));
        return;
      }
      await switchModel(picked.id);
      return;
    }
    await switchModel(answer);
  }

  function attachFile(spec) {
    if (!spec) {
      console.log(c.dim("usage: /file src/lib/db.ts"));
      return;
    }
    const full = path.resolve(session.cwd, spec);
    if (!fs.existsSync(full)) {
      console.log(c.red(`not found: ${full}`));
      return;
    }
    if (fs.statSync(full).isDirectory()) {
      console.log(c.yellow("that is a directory - attach files one at a time"));
      return;
    }
    const raw = fs.readFileSync(full, "utf8");
    const content = raw.length > 40000 ? `${raw.slice(0, 40000)}\n... [${raw.length - 40000} chars cut]` : raw;
    const rel = path.relative(session.cwd, full) || full;
    const existing = session.files.findIndex((f) => f.path === rel);
    if (existing >= 0) session.files[existing] = { path: rel, content };
    else session.files.push({ path: rel, content });
    saveSession(session);
    console.log(`${c.green("attached")} ${rel} ${c.dim(`(${content.length} chars)`)}`);
  }

  function runShell(command) {
    if (!command) {
      console.log(c.dim("usage: /run git status   (or start a line with ! )"));
      return;
    }
    console.log(c.dim(`$ ${command}`));
    const result = spawnSync(command, {
      shell: true,
      cwd: session.cwd,
      encoding: "utf8",
      timeout: 180000,
      maxBuffer: 20 * 1024 * 1024,
      windowsHide: true
    });
    const text = [result.stdout, result.stderr].filter(Boolean).join("\n").trim();
    const code = result.status ?? (result.error ? 1 : 0);
    if (text) console.log(truncate(text, 6000));
    else console.log(c.dim("(no output)"));
    console.log(c.dim(`[exit ${code}]`));
    if (text) {
      session.messages.push({
        role: "user",
        content: `Shell command: ${command}\nExit code: ${code}\nOutput:\n${truncate(text, 4000)}`
      });
      saveSession(session);
      console.log(c.dim("output added to context"));
    }
  }

  async function listCloud(providerId) {
    const ids = providerId
      ? [providerId]
      : Object.keys(cfg.providers).filter((id) => cfg.providers[id].apiKeyEnv && hasKey(cfg.providers[id]));

    if (!ids.length) {
      console.log(c.yellow("no cloud keys set yet"));
      for (const [id, provider] of Object.entries(cfg.providers)) {
        if (!provider.apiKeyEnv) continue;
        console.log(`  $env:${provider.apiKeyEnv}="..."   ${c.dim(provider.signup ?? "")}   ${c.dim(id)}`);
      }
      return;
    }

    for (const id of ids) {
      const provider = cfg.providers[id];
      if (!provider) {
        console.log(c.red(`unknown provider ${id}`));
        continue;
      }
      try {
        let models = await listProviderModels(provider);
        if (id === "openrouter") {
          models = models.filter(
            (m) =>
              String(m.id).endsWith(":free") ||
              (Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0)
          );
        }
        console.log("");
        console.log(c.bold(`${provider.label} - ${models.length} model(s)`));
        if (!models.length) {
          console.log(c.dim("  none available for this key"));
          continue;
        }
        const rows = models.slice(0, 30).map((m) => [
          String(m.id),
          m.context_length ? humanTokens(m.context_length) : "",
          m.owned_by ?? ""
        ]);
        console.log(table(["model id", "ctx", "owner"], rows));
        console.log(c.dim(`use it: /model ${id}/${rows[0][0]}`));
      } catch (err) {
        console.log(c.red(`${id}: ${err.message}`));
        if (err.hint) console.log(c.dim(`  ${err.hint}`));
      }
    }
  }

  async function printSessions() {
    const sessions = listSessions().slice(0, 20);
    if (!sessions.length) {
      console.log(c.dim("no saved sessions yet"));
      return [];
    }
    const rows = sessions.map((s, i) => [
      String(i + 1),
      s.id,
      truncate(s.title, 44),
      s.model,
      String(s.turns),
      s.updated.slice(0, 16).replace("T", " ")
    ]);
    console.log("");
    console.log(table(["#", "id", "title", "model", "turns", "updated"], rows));
    return sessions;
  }

  async function resumeSession(spec) {
    let target = spec;
    if (!target) {
      const sessions = await printSessions();
      if (!sessions.length) return;
      const raw = await ask(`${c.dim("resume number or id (Enter to cancel)")} ${c.dim(">")} `);
      if (raw === null) return;
      const answer = raw.trim();
      if (!answer) return;
      target = /^\d+$/.test(answer) ? sessions[Number(answer) - 1]?.id : answer;
      if (!target) {
        console.log(c.red("no such session"));
        return;
      }
    }
    const loaded = loadSession(target);
    session = loaded;
    if (!cfg.models.some((m) => m.id === session.model)) {
      session.model = entry.id;
      session.modelLabel = entry.label;
      session.provider = entry.provider;
    }
    entry = resolveModel(cfg, session.model);
    console.log(`${c.green("resumed")} ${session.id} ${c.dim(`(${session.messages.length} messages, ${session.modelLabel})`)}`);
  }

  function printTokens() {
    const now = estimateTokens(buildMessages(session));
    console.log("");
    console.log(`  model      ${c.bold(entry.label)} ${c.dim(entry.model)}`);
    console.log(`  context    ~${humanTokens(now)} / ${entry.ctx ? humanTokens(entry.ctx) : "?"} tokens`);
    console.log(`  turns      ${session.usage?.turns ?? 0}`);
    console.log(`  sent       ${humanTokens(session.usage?.prompt ?? 0)} tokens`);
    console.log(`  received   ${humanTokens(session.usage?.completion ?? 0)} tokens`);
    console.log(`  files      ${session.files.length}`);
    console.log(`  session    ${session.id}`);
  }

  function printHelp() {
    const rows = [
      ["/model [n|name]", "switch model, mid-conversation"],
      ["/models", "table of every configured model"],
      ["/cloud [provider]", "list live free models your key can use"],
      ["/new [model]", "start a fresh session"],
      ["/sessions", "list saved sessions"],
      ["/resume [n|id]", "load a session"],
      ["/retry", "resend the last message"],
      ["/undo", "drop the last exchange"],
      ["/clear", "forget messages, keep files"],
      ["/file <path>", "attach a file to context"],
      ["/files, /drop <n|all>", "manage attachments"],
      ["/run <cmd>  or  !cmd", "run a shell command and add output"],
      ["/sys [text]", "show or set the system prompt"],
      ["/temp <0-2>", "set temperature"],
      ["/title <text>", "name this session"],
      ["/tokens", "context and usage counters"],
      ["/doctor", "check ollama, keys, disk"],
      ["/quit", "leave"]
    ];
    console.log("");
    console.log(table(["command", "what"], rows));
    console.log("");
    console.log(c.dim("Ctrl+C cancels a reply. Ctrl+C again at the prompt exits."));
    console.log(c.dim("Multi-line input: end a line with \\ to continue."));
  }

  function printStats(result) {
    const stats = summarize(result, entry, session);
    const ctx = entry.ctx ? `ctx ~${humanTokens(stats.ctxAfter)}/${humanTokens(entry.ctx)}` : `ctx ~${humanTokens(stats.ctxAfter)}`;
    const tps = stats.tokPerSec >= 10 ? stats.tokPerSec.toFixed(0) : stats.tokPerSec.toFixed(1);
    console.log(
      c.dim(
        `[${humanSeconds(stats.elapsedMs)} | ${stats.completion} tok | ${tps} tok/s | ${ctx}]`
      )
    );
  }

  async function send(text) {
    lastInput = text;
    session.messages.push({ role: "user", content: text });
    if (!session.title) session.title = text.replace(/\s+/g, " ").trim().slice(0, 64);

    const messages = buildMessages(session);
    const before = estimateTokens(messages);
    if (entry.ctx && !ctxWarned && before > entry.ctx * 0.85) {
      ctxWarned = true;
      console.log(
        c.yellow(`context is nearly full (~${humanTokens(before)} of ${humanTokens(entry.ctx)}) - try /new or /clear`)
      );
    }

    const provider = providerOf(cfg, entry);
    const controller = new AbortController();
    active = controller;
    const spin = spinner(`${entry.label}`);
    spin.start();
    let wrote = false;
    let result = null;
    let failure = null;

    try {
      result = await streamWithFallback({
        cfg,
        entry,
        onNotice: (text) => console.log(c.dim(`\n  ${text}`)),
        messages,
        temperature: session.temperature,
        maxTokens: session.maxTokens,
        signal: controller.signal,
        onDelta: (delta) => {
          if (!wrote) {
            spin.stop();
            wrote = true;
            console.log("");
          }
          output.write(delta);
        }
      });
    } catch (err) {
      failure = err;
    } finally {
      spin.stop();
      active = null;
    }

    if (failure) {
      if (wrote) console.log("");
      session.messages.pop();
      console.log(c.red(`! ${failure.message}`));
      if (failure.hint) console.log(c.dim(`  ${failure.hint}`));
      console.log(c.dim("  not saved - /retry to resend, /model to switch"));
      return;
    }

    if (wrote) console.log("");
    else console.log("");

    if (result.aborted && !result.content) {
      session.messages.pop();
      console.log(c.dim("[aborted]"));
      return;
    }

    session.messages.push({ role: "assistant", content: result.content });
    session.usage ??= { prompt: 0, completion: 0, turns: 0 };
    session.usage.turns += 1;
    session.usage.prompt += result.usage?.prompt_tokens ?? before;
    session.usage.completion += result.usage?.completion_tokens ?? Math.ceil(result.content.length / 4);
    saveSession(session);

    if (result.aborted) console.log(c.dim("[stopped early - partial reply saved]"));
    printStats(result);
  }

  if (!opts.quiet) banner();

  if (opts.initialPrompt) {
    await send(opts.initialPrompt);
  }

  while (true) {
    const line = await ask(prompt());
    if (line === null) break;

    let text = line.trim();
    while (text.endsWith("\\")) {
      text = text.slice(0, -1).trimEnd();
      const more = await ask(c.dim("... "));
      if (more === null) break;
      text += `\n${more}`;
    }
    if (!text) continue;

    if (text.startsWith("/") || text.startsWith("!")) {
      if (text.startsWith("!")) {
        runShell(text.slice(1).trim());
        continue;
      }
      const { cmd, arg } = splitCommand(text);
      try {
        switch (cmd) {
          case "help":
          case "?":
            printHelp();
            break;
          case "models":
            printModels();
            break;
          case "model":
            if (!arg) await pickModel();
            else if (/^\d+$/.test(arg)) {
              const picked = cfg.models[Number(arg) - 1];
              if (!picked) console.log(c.red(`no model at ${arg}`));
              else await switchModel(picked.id);
            } else await switchModel(arg);
            break;
          case "cloud":
            await listCloud(arg || undefined);
            break;
          case "new":
            if (arg) await switchModel(arg);
            session = createSession({ entry, system: session.system, cwd: session.cwd });
            saveSession(session);
            ctxWarned = false;
            console.log(c.dim(`new session ${session.id}`));
            break;
          case "sessions":
            await printSessions();
            break;
          case "resume":
            await resumeSession(arg || undefined);
            break;
          case "retry":
            if (!lastInput) console.log(c.dim("nothing to retry"));
            else await send(lastInput);
            break;
          case "undo": {
            if (!session.messages.length) {
              console.log(c.dim("nothing to undo"));
              break;
            }
            if (session.messages.at(-1).role === "assistant") session.messages.pop();
            if (session.messages.at(-1)?.role === "user") session.messages.pop();
            saveSession(session);
            console.log(c.dim(`undone - ${session.messages.length} messages left`));
            break;
          }
          case "clear":
            session.messages = [];
            ctxWarned = false;
            saveSession(session);
            console.log(c.dim("messages cleared"));
            break;
          case "file":
            attachFile(arg);
            break;
          case "files":
            if (!session.files.length) console.log(c.dim("no files attached"));
            else
              console.log(
                table(
                  ["#", "path", "chars"],
                  session.files.map((f, i) => [String(i + 1), f.path, String(f.content.length)])
                )
              );
            break;
          case "drop": {
            if (!arg) {
              console.log(c.dim("usage: /drop 2   or   /drop all"));
              break;
            }
            if (arg === "all") {
              session.files = [];
              console.log(c.dim("all files dropped"));
            } else if (/^\d+$/.test(arg)) {
              const removed = session.files.splice(Number(arg) - 1, 1);
              console.log(removed.length ? c.dim(`dropped ${removed[0].path}`) : c.red("no such file"));
            }
            saveSession(session);
            break;
          }
          case "run":
            runShell(arg);
            break;
          case "sys":
            if (!arg) {
              console.log(c.dim("system prompt:"));
              console.log(session.system || c.dim("(empty)"));
            } else {
              session.system = arg;
              saveSession(session);
              console.log(c.dim("system prompt updated"));
            }
            break;
          case "temp":
            if (!arg) {
              console.log(c.dim(`temperature: ${session.temperature}`));
              break;
            }
            {
              const value = Number(arg);
              if (!Number.isFinite(value) || value < 0 || value > 2) {
                console.log(c.red("temperature must be 0 to 2"));
                break;
              }
              session.temperature = value;
              saveSession(session);
              console.log(c.dim(`temperature: ${value}`));
            }
            break;
          case "title":
            if (!arg) console.log(c.dim(`title: ${session.title ?? "(untitled)"}`));
            else {
              session.title = arg;
              saveSession(session);
              console.log(c.dim(`title: ${arg}`));
            }
            break;
          case "tokens":
          case "usage":
            printTokens();
            break;
          case "doctor":
            await runDoctor(cfg);
            break;
          case "quit":
          case "exit":
          case "q":
            rl.close();
            break;
          default:
            console.log(c.red(`unknown command /${cmd}`));
            console.log(c.dim("try /help"));
        }
      } catch (err) {
        console.log(c.red(`! ${err.message}`));
        if (err instanceof ProviderError && err.hint) console.log(c.dim(`  ${err.hint}`));
      }
      continue;
    }

    await send(text);
  }

  rl.close();
  persistHistory();
  console.log(c.dim("bye"));
}
