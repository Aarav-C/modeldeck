import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import { hasKey, listProviderModels, ProviderError } from "./provider.mjs";
import { loadConfig, providerOf, resolveModel } from "./config.mjs";
import {
  createSession,
  deleteSession,
  listSessions,
  loadSession,
  saveSession
} from "./session.mjs";
import { stopLocalAi } from "./power.mjs";
import { USER_CONFIG } from "./config.mjs";
import { editFile } from "./edits.mjs";
import { streamWithFallback } from "./fallback.mjs";
import { buildMessages, estimateTokens, summarize } from "./chat.mjs";
import { deleteSkill, listSkills, skillBlock, writeSkill } from "./skills.mjs";
import { deleteAgent, getAgent, listAgents, writeAgent } from "./agents.mjs";
import { addRoot, listRepos, resolveRepo } from "./repo.mjs";
import {
  callTool,
  closeAll,
  deleteServer,
  ensureServer,
  readServers,
  resetServer,
  saveServer,
  serverViews,
  toolDefs
} from "./mcp.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.join(HERE, "..", "web");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

const MAX_BODY = 12 * 1024 * 1024;
const MAX_FILE = 400 * 1024;

function json(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("request too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function modelView(cfg, entry) {
  const provider = cfg.providers[entry.provider];
  return {
    id: entry.id,
    label: entry.label,
    provider: entry.provider,
    model: entry.model,
    ctx: entry.ctx ?? 0,
    aliases: entry.aliases ?? [],
    note: entry.note ?? "",
    access: provider?.kind === "local" ? "local" : hasKey(provider) ? "ready" : "no key"
  };
}

// probing Ollama on every /api/state made the app feel slow with it stopped; cache briefly
let localCache = { at: 0, value: null };
let localFlight = null;

async function localStatus(cfg) {
  const provider = cfg.providers.ollama;
  if (!provider) return { up: false, count: 0 };
  if (localCache.value && Date.now() - localCache.at < 2000) return localCache.value;
  if (!localFlight) {
    localFlight = listProviderModels(provider, { timeoutMs: 700 })
      .then((models) => ({ up: true, count: models.length }))
      .catch(() => ({ up: false, count: 0 }))
      .then((value) => {
        localCache = { at: Date.now(), value };
        localFlight = null;
        return value;
      });
  }
  return localFlight;
}

async function stateFor(cfg) {
  return {
    version: "0.1.0",
    cwd: process.cwd(),
    defaultModel: resolveModel(cfg, cfg.defaultModel).id,
    local: await localStatus(cfg),
    models: cfg.models.map((m) => modelView(cfg, m)),
    providers: Object.fromEntries(
      Object.entries(cfg.providers).map(([id, p]) => [
        id,
        { label: p.label, kind: p.kind ?? "cloud", hasKey: hasKey(p), keyEnv: p.apiKeyEnv ?? "", signup: p.signup ?? "" }
      ])
    ),
    sessions: listSessions(),
    agents: listAgents(),
    skills: listSkills(),
    mcp: serverViews(),
    repos: listRepos()
  };
}

function serveStatic(req, res, file) {
  const full = path.join(WEB_DIR, file);
  if (!full.startsWith(WEB_DIR) || !fs.existsSync(full)) {
    res.writeHead(404).end("not found");
    return;
  }
  const stat = fs.statSync(full);
  const etag = `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const headers = {
    "content-type": MIME[path.extname(full)] ?? "application/octet-stream",
    "cache-control": "no-cache",
    etag
  };
  // a reload revalidates against the etag instead of re-reading the file
  if (req.headers["if-none-match"] === etag) {
    res.writeHead(304, headers).end();
    return;
  }
  headers["content-length"] = stat.size;
  res.writeHead(200, headers);
  fs.createReadStream(full).pipe(res);
}

export function openBrowser(url) {
  try {
    if (process.platform === "win32") {
      spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore", windowsHide: true }).unref();
      return;
    }
    const cmd = process.platform === "darwin" ? "open" : "xdg-open";
    spawn(cmd, [url], { detached: true, stdio: "ignore" }).unref();
  } catch {
    // the URL is printed anyway
  }
}

function readAttachedPath(cwd, spec) {
  const full = path.resolve(cwd, spec);
  if (!fs.existsSync(full)) throw new Error(`not found: ${full}`);
  const stat = fs.statSync(full);
  if (!stat.isFile()) throw new Error("only files can be attached");
  if (stat.size > MAX_FILE) throw new Error(`file is larger than ${Math.round(MAX_FILE / 1024)} KB`);
  const raw = fs.readFileSync(full, "utf8");
  if (raw.includes("\u0000")) throw new Error("binary file, not attached");
  return { path: path.relative(cwd, full) || full, content: raw };
}

// async so the server stays responsive while a command runs
function runCommand(command, cwd, timeoutMs = 180000) {
  return new Promise((resolve) => {
    const win = process.platform === "win32";
    const child = spawn(command, { shell: true, cwd, windowsHide: true, detached: !win, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    const add = (chunk) => (output = (output + chunk).slice(-40000));
    child.stdout.setEncoding("utf8").on("data", add);
    child.stderr.setEncoding("utf8").on("data", add);
    const timer = setTimeout(() => {
      add("\n[timed out]");
      // kill the whole process tree, not only the shell
      if (win) spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"]);
      else process.kill(-child.pid, "SIGKILL");
    }, timeoutMs);
    const done = (status) => {
      clearTimeout(timer);
      resolve({ stdout: output, status });
    };
    child.on("error", (err) => {
      add(err.message);
      done(1);
    });
    child.on("close", (status) => done(status ?? 1));
  });
}

// loads a local model into memory now, so the first reply does not wait for it
async function warmModel(cfg, id) {
  const entry = resolveModel(cfg, id);
  const provider = providerOf(cfg, entry);
  if (provider.kind !== "local") return { ok: false, error: "local models only" };
  const base = String(provider.baseUrl).replace(/\/v1\/?$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  const started = Date.now();
  try {
    const response = await fetch(`${base}/api/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: entry.model, prompt: "", stream: false, keep_alive: "30m" }),
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`ollama said ${response.status}`);
    await response.text();
    return { ok: true, id: entry.id, ms: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

export function startServer({ cfg, port = 4747, open = true }) {
  const token = crypto.randomBytes(16).toString("hex");
  let busy = false;

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const route = url.pathname;

    try {
      // blocks DNS rebinding: only our own loopback names are accepted
      if (![`127.0.0.1:${server.address().port}`, `localhost:${server.address().port}`].includes(req.headers.host)) {
        res.writeHead(403).end("forbidden host");
        return;
      }

      if (route === "/" || route === "/index.html") {
        if (url.searchParams.get("t") !== token) {
          res.writeHead(401).end("Open the URL printed in the terminal.");
          return;
        }
        const html = fs
          .readFileSync(path.join(WEB_DIR, "index.html"), "utf8")
          .replace(
            "</head>",
            `<script>window.__MD__=${JSON.stringify({
              token,
              cwd: process.cwd(),
              version: "0.1.0"
            })};</script>\n</head>`
          );
        res.writeHead(200, { "content-type": MIME[".html"], "cache-control": "no-store" });
        res.end(html);
        return;
      }

      if (route === "/app.css" || route === "/app.js") {
        serveStatic(req, res, route.slice(1));
        return;
      }

      if (route === "/favicon.ico") {
        res.writeHead(204).end();
        return;
      }

      if (!route.startsWith("/api/")) {
        res.writeHead(404).end("not found");
        return;
      }

      const supplied = req.headers["x-md-token"] ?? url.searchParams.get("t");
      if (supplied !== token) {
        json(res, 401, { error: "bad or missing token. Open the URL printed by the terminal." });
        return;
      }

      if (route === "/api/state" && req.method === "GET") {
        json(res, 200, await stateFor(cfg));
        return;
      }

      if (route === "/api/power-off" && req.method === "POST") {
        closeAll();
        const left = stopLocalAi();
        json(res, 200, { left });
        // modeldeck closes too, once everything else is confirmed stopped
        if (!left.length) setTimeout(() => process.exit(0), 500);
        return;
      }

      if (route === "/api/ctx" && req.method === "POST") {
        const body = await readBody(req);
        const ctx = Math.round(Number(body.ctx));
        const known = cfg.models.find((m) => m.id === body.model);
        let model = known;
        if (!model) {
          try {
            model = resolveModel(cfg, String(body.model ?? ""));
          } catch {
            model = null;
          }
          // an alias of a registered model keeps its ctx on that model, not a duplicate entry
          const twin = model && cfg.models.find((m) => m.provider === model.provider && m.model === model.model);
          if (twin) model = twin;
        }
        if (!model || cfg.providers[model.provider]?.kind !== "local" || !(ctx >= 512 && ctx <= 1048576)) {
          json(res, 400, { error: "pick a local model and 512 to 1048576 tokens" });
          return;
        }
        // a genuinely new "provider/model" id is registered in full so it can keep a ctx
        const patch = known || cfg.models.includes(model)
          ? { id: model.id, ctx }
          : { id: model.id, provider: model.provider, model: model.model, label: model.label, ctx };
        // a broken user config throws here rather than being overwritten
        const user = fs.existsSync(USER_CONFIG)
          ? JSON.parse(fs.readFileSync(USER_CONFIG, "utf8").replace(/^\uFEFF/, ""))
          : {};
        user.models ??= [];
        const entry = user.models.find((m) => m.id === model.id);
        if (entry) Object.assign(entry, patch);
        else user.models.push(patch);
        fs.mkdirSync(path.dirname(USER_CONFIG), { recursive: true });
        fs.writeFileSync(USER_CONFIG, JSON.stringify(user, null, 2));
        // pick the new overlay up now so an ad-hoc model lists without a restart
        Object.assign(cfg, loadConfig());
        json(res, 200, { ctx, id: model.id });
        return;
      }

      if (route === "/api/repos") {
        if (req.method === "GET") {
          json(res, 200, { repos: listRepos(), cwd: process.cwd() });
          return;
        }
        if (req.method === "POST") {
          const body = await readBody(req);
          try {
            const added = addRoot(body.path);
            json(res, 200, { added, repos: listRepos() });
          } catch (err) {
            json(res, 200, { error: err.message });
          }
          return;
        }
      }

      if (route === "/api/warm" && req.method === "POST") {
        const body = await readBody(req);
        if (busy) {
          json(res, 200, { ok: false, error: "busy" });
          return;
        }
        try {
          json(res, 200, await warmModel(cfg, body.model));
        } catch (err) {
          json(res, 200, { ok: false, error: err.message });
        }
        return;
      }

      if (route === "/api/attach" && req.method === "POST") {
        const body = await readBody(req);
        const session = body.sessionId ? loadSession(body.sessionId) : null;
        const file = readAttachedPath(session?.cwd ?? process.cwd(), String(body.path ?? ""));
        json(res, 200, file);
        return;
      }

      if (route === "/api/run" && req.method === "POST") {
        const body = await readBody(req);
        const session = loadSession(body.sessionId);
        const command = String(body.command ?? "").trim();
        if (!command) {
          json(res, 400, { error: "empty command" });
          return;
        }
        if (busy) {
          json(res, 409, { error: "wait for the current reply or command to finish" });
          return;
        }
        busy = true;
        const started = Date.now();
        const result = await runCommand(command, session.cwd).finally(() => (busy = false));
        const output = [result.stdout, result.stderr].filter(Boolean).join("\n").trim();
        const code = result.status;
        session.messages.push({
          role: "user",
          kind: "tool",
          content: `Shell command: ${command}\nExit code: ${code}\nOutput:\n${output.slice(0, 8000)}`
        });
        saveSession(session);
        json(res, 200, {
          command,
          output: output.slice(0, 40000),
          code,
          elapsedMs: Date.now() - started,
          sessionId: session.id
        });
        return;
      }

      if ((route === "/api/edit" || route === "/api/drop") && req.method === "POST") {
        const body = await readBody(req);
        if (busy) {
          json(res, 409, { error: "wait for the current reply or command to finish" });
          return;
        }
        const session = loadSession(body.sessionId);
        if (route === "/api/edit") {
          json(res, 200, editFile(session.cwd, body));
          return;
        }
        session.files = session.files.filter((f) => f.path !== body.path);
        saveSession(session);
        json(res, 200, { files: session.files });
        return;
      }

      if (route === "/api/skills") {
        if (req.method === "GET") {
          json(res, 200, { skills: listSkills() });
          return;
        }
        if (req.method === "POST") {
          const body = await readBody(req);
          json(res, 200, writeSkill(body));
          return;
        }
      }

      const skillMatch = route.match(/^\/api\/skills\/([^/]+)$/);
      if (skillMatch && req.method === "DELETE") {
        const id = decodeURIComponent(skillMatch[1]);
        deleteSkill(id);
        json(res, 200, { deleted: id });
        return;
      }

      if (route === "/api/agents") {
        if (req.method === "GET") {
          json(res, 200, { agents: listAgents() });
          return;
        }
        if (req.method === "POST") {
          const body = await readBody(req);
          json(res, 200, writeAgent(body));
          return;
        }
      }

      const agentMatch = route.match(/^\/api\/agents\/([^/]+)$/);
      if (agentMatch) {
        const id = decodeURIComponent(agentMatch[1]);
        if (req.method === "PATCH") {
          const body = await readBody(req);
          const current = getAgent(id);
          if (!current) {
            json(res, 404, { error: `no agent "${id}"` });
            return;
          }
          json(res, 200, writeAgent({ ...current, ...body, id }));
          return;
        }
        if (req.method === "DELETE") {
          deleteAgent(id);
          json(res, 200, { deleted: id });
          return;
        }
      }

      if (route === "/api/mcp") {
        if (req.method === "GET") {
          json(res, 200, { servers: serverViews() });
          return;
        }
        if (req.method === "POST") {
          const body = await readBody(req);
          json(res, 200, saveServer(body));
          return;
        }
      }

      if (route === "/api/mcp/test" && req.method === "POST") {
        const body = await readBody(req);
        const id = String(body.id ?? "");
        resetServer(id);
        const server = readServers().find((s) => s.id === id);
        if (!server) {
          json(res, 404, { error: `no server "${id}"` });
          return;
        }
        try {
          const entry = await ensureServer(server);
          json(res, 200, {
            ok: true,
            tools: entry.tools.map((t) => ({ name: t.name, description: t.description ?? "" }))
          });
        } catch (err) {
          json(res, 200, { ok: false, error: err.message });
        }
        return;
      }

      if (route === "/api/mcp/tools" && req.method === "POST") {
        const body = await readBody(req);
        const ids = Array.isArray(body.ids) ? body.ids.map(String) : null;
        try {
          const info = await toolDefs(ids);
          json(res, 200, {
            tools: info.defs.map((d) => ({ name: d.function.name, description: d.function.description })),
            errors: info.errors
          });
        } catch (err) {
          json(res, 200, { tools: [], errors: [err.message] });
        }
        return;
      }

      const mcpMatch = route.match(/^\/api\/mcp\/([^/]+)$/);
      if (mcpMatch) {
        const id = decodeURIComponent(mcpMatch[1]);
        if (req.method === "PATCH") {
          const body = await readBody(req);
          const current = readServers().find((s) => s.id === id);
          if (!current) {
            json(res, 404, { error: `no server "${id}"` });
            return;
          }
          json(res, 200, saveServer({ ...current, ...body, id }));
          return;
        }
        if (req.method === "DELETE") {
          deleteServer(id);
          json(res, 200, { deleted: id });
          return;
        }
      }

      if (route === "/api/sessions" && req.method === "GET") {
        json(res, 200, listSessions());
        return;
      }

      const sessionMatch = route.match(/^\/api\/sessions\/([^/]+)$/);
      if (sessionMatch) {
        const id = decodeURIComponent(sessionMatch[1]);
        if (req.method === "GET") {
          json(res, 200, loadSession(id));
          return;
        }
        if (req.method === "PATCH") {
          const body = await readBody(req);
          const session = loadSession(id);
          if (typeof body.title === "string") {
            const title = body.title.replace(/\s+/g, " ").trim().slice(0, 120);
            if (title) session.title = title;
          }
          if (typeof body.system === "string") session.system = body.system.slice(0, 8000);
          if (body.temperature !== undefined && Number.isFinite(Number(body.temperature))) {
            session.temperature = Math.min(2, Math.max(0, Number(body.temperature)));
          }
          if (Array.isArray(body.skills)) session.skills = body.skills.map(String).slice(0, 40);
          if (Array.isArray(body.mcp)) session.mcp = body.mcp.map(String).slice(0, 40);
          if (typeof body.tools === "boolean") session.tools = body.tools;
          if (typeof body.guide === "boolean") session.guide = body.guide;
          if (typeof body.cwd === "string" && body.cwd) {
            try {
              session.cwd = resolveRepo(body.cwd).path;
            } catch (err) {
              json(res, 400, { error: err.message });
              return;
            }
          }
          if (body.agent === null || typeof body.agent === "string") session.agent = body.agent || null;
          if (typeof body.model === "string" && body.model) {
            try {
              const entry = resolveModel(cfg, body.model);
              session.model = entry.id;
              session.modelLabel = entry.label;
              session.provider = entry.provider;
            } catch {
              // unknown id: keep the model the session already uses
            }
          }
          saveSession(session);
          json(res, 200, {
            id: session.id,
            title: session.title,
            model: session.model,
            system: session.system,
            temperature: session.temperature,
            skills: session.skills ?? [],
            mcp: session.mcp ?? [],
            tools: Boolean(session.tools),
            guide: session.guide !== false,
            cwd: session.cwd,
            agent: session.agent ?? null
          });
          return;
        }
        if (req.method === "DELETE") {
          deleteSession(id);
          json(res, 200, { deleted: id });
          return;
        }
      }

      if (route === "/api/rewind" && req.method === "POST") {
        const body = await readBody(req);
        if (busy) {
          json(res, 409, { error: "wait for the current reply or command to finish" });
          return;
        }
        const keep = Number(body.keep);
        if (!Number.isInteger(keep) || keep < 0) {
          json(res, 400, { error: "keep must be a whole number of messages" });
          return;
        }
        const session = loadSession(body.sessionId);
        session.messages = session.messages.slice(0, keep);
        saveSession(session);
        json(res, 200, { messages: session.messages, files: session.files });
        return;
      }

      if (route === "/api/chat" && req.method === "POST") {
        await handleChat({ cfg, req, res, busy: () => busy, setBusy: (v) => (busy = v) });
        return;
      }

      json(res, 404, { error: "no such endpoint" });
    } catch (err) {
      if (res.headersSent) {
        res.end();
        return;
      }
      json(res, 500, { error: err.message, hint: err.hint ?? "" });
    }
  });

  server.requestTimeout = 0;
  server.headersTimeout = 0;
  server.timeout = 0;

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      const address = `http://127.0.0.1:${port}`;
      resolve({ server, port, token, url: `${address}/?t=${token}` });
    });
  });
}

function parseArgs(raw) {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return { value: String(raw) };
  }
}

async function handleChat({ cfg, req, res, busy, setBusy }) {
  if (busy()) {
    json(res, 409, { error: "a reply is already streaming. Wait for it or press Stop." });
    return;
  }

  const body = await readBody(req);
  const text = String(body.message ?? "").trim();
  if (!text) {
    json(res, 400, { error: "empty message" });
    return;
  }

  let session;
  let entry;
  let startCwd = process.cwd();
  if (body.cwd) {
    try {
      startCwd = resolveRepo(body.cwd).path;
    } catch (err) {
      json(res, 400, { error: err.message });
      return;
    }
  }
  if (body.sessionId) {
    session = loadSession(body.sessionId);
    entry = resolveModel(cfg, body.model ?? session.model);
  } else {
    entry = resolveModel(cfg, body.model ?? cfg.defaultModel);
    const agent = typeof body.agentId === "string" && body.agentId ? getAgent(body.agentId) : null;
    session = createSession({ entry, system: agent?.system || cfg.system, cwd: startCwd });
    session.guide = body.guide !== false;
    if (agent) {
      const chosen = agent.model ? resolveModel(cfg, agent.model) : entry;
      const localAgent = cfg.providers[chosen.provider]?.kind === "local";
      entry = localAgent && agent.ctx ? { ...chosen, ctx: agent.ctx } : chosen;
      session.model = entry.id;
      session.modelLabel = entry.label;
      session.provider = entry.provider;
      session.temperature = agent.temperature;
      session.skills = agent.skills ?? [];
      session.mcp = agent.mcp ?? [];
      session.tools = agent.tools;
      session.agent = agent.id;
    }
  }

  const provider = providerOf(cfg, entry);
  if (body.cwd) session.cwd = startCwd;
  if (typeof body.guide === "boolean") session.guide = body.guide;
  if (Number.isFinite(Number(body.temperature))) session.temperature = Number(body.temperature);
  if (typeof body.system === "string") session.system = body.system.slice(0, 8000);
  if (Array.isArray(body.skills)) session.skills = body.skills.map(String).slice(0, 40);
  if (Array.isArray(body.mcp)) session.mcp = body.mcp.map(String).slice(0, 40);
  if (typeof body.tools === "boolean") session.tools = body.tools;
  if (typeof body.agentId === "string") session.agent = body.agentId || null;

  for (const file of body.attachments ?? []) {
    if (!file?.path || typeof file.content !== "string") continue;
    const content =
      file.content.length > MAX_FILE
        ? `${file.content.slice(0, MAX_FILE)}\n... truncated`
        : file.content;
    const index = session.files.findIndex((f) => f.path === file.path);
    if (index >= 0) session.files[index] = { path: file.path, content };
    else session.files.push({ path: file.path, content });
  }

  session.messages.push({ role: "user", content: text });
  if (!session.title) session.title = text.replace(/\s+/g, " ").slice(0, 64);

  const skillText = skillBlock(session.skills, text);
  const messages = buildMessages(session, { skillText });
  const before = estimateTokens(messages);

  res.writeHead(200, {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-cache, no-transform",
    connection: "keep-alive",
    "x-accel-buffering": "no"
  });
  res.flushHeaders?.();
  res.socket?.setNoDelay(true);

  const send = (event, data) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const heartbeat = setInterval(() => {
    if (!res.writableEnded) res.write(": ping\n\n");
  }, 15000);

  setBusy(true);
  const controller = new AbortController();
  const onClose = () => controller.abort();
  res.on("close", onClose);

  send("meta", { sessionId: session.id, title: session.title, model: entry.label });

  let wrote = false;
  try {
    const notices = [];
    let toolInfo = { defs: [], owner: new Map(), errors: [] };
    if (session.tools) {
      try {
        toolInfo = await toolDefs(session.mcp);
      } catch (err) {
        notices.push(`MCP ${err.message}`);
      }
      for (const message of toolInfo.errors) notices.push(`MCP ${message}`);
    }
    const toolHint = toolInfo.defs.length
      ? "MCP tools are connected. Call them when real file, command or service data is required instead of guessing."
      : "";
    const extras = { skillText, toolHint };
    const convo = buildMessages(session, extras);

    const toolLog = [];
    let accumulated = "";
    let result = null;
    let rounds = 0;

    while (true) {
      result = await streamWithFallback({
        cfg,
        entry,
        onNotice: (text) => notices.push(text),
        messages: convo,
        tools: toolInfo.defs,
        temperature: session.temperature,
        signal: controller.signal,
        onDelta: (delta) => {
          wrote = true;
          send("delta", { text: delta });
        }
      });
      accumulated += result.content ?? "";
      if (!result.toolCalls?.length || controller.signal.aborted) break;
      rounds += 1;
      convo.push({ role: "assistant", content: result.content ?? "", tool_calls: result.toolCalls });
      for (const call of result.toolCalls) {
        const args = parseArgs(call.function.arguments);
        send("tool", { phase: "start", id: call.id, name: call.function.name, args });
        let output = "";
        let okFlag = true;
        try {
          output = await callTool(call.function.name, args, toolInfo.owner);
        } catch (err) {
          okFlag = false;
          output = `ERROR: ${err.message}`;
        }
        toolLog.push({ name: call.function.name, args, output: output.slice(0, 4000), ok: okFlag });
        send("tool", { phase: "end", id: call.id, name: call.function.name, output: output.slice(0, 4000), ok: okFlag });
        convo.push({ role: "tool", tool_call_id: call.id, content: output.slice(0, 12000) });
      }
      if (rounds >= 6) {
        notices.push("stopped after 6 tool rounds");
        break;
      }
    }

    const finalContent = accumulated || result.content || "";
    if (result.aborted && !finalContent) {
      session.messages.pop();
      saveSession(session);
      send("aborted", { ok: true });
      return;
    }

    const assistantMessage = { role: "assistant", content: finalContent, model: result.entry.label };
    if (toolLog.length) assistantMessage.tools = toolLog;
    session.messages.push(assistantMessage);
    session.model = entry.id;
    session.modelLabel = entry.label;
    session.provider = entry.provider;
    session.usage ??= { prompt: 0, completion: 0, turns: 0 };
    session.usage.turns += 1;
    session.usage.prompt += result.usage?.prompt_tokens ?? before;
    session.usage.completion += result.usage?.completion_tokens ?? Math.ceil(finalContent.length / 4);

    const stats = summarize({ ...result, content: finalContent }, result.entry, session, extras);
    // kept on the message so the web UI can show the same footer after a reload
    session.messages.at(-1).stats = {
      completionTokens: stats.completion,
      tokPerSec: Number(stats.tokPerSec.toFixed(1)),
      elapsedMs: stats.elapsedMs,
      tools: toolLog.length
    };
    session.ctx = stats.ctxAfter;
    saveSession(session);

    send("done", {
      sessionId: session.id,
      title: session.title,
      model: result.entry.label,
      notice: notices.join("; "),
      promptTokens: stats.prompt,
      completionTokens: stats.completion,
      tokPerSec: Number(stats.tokPerSec.toFixed(1)),
      elapsedMs: stats.elapsedMs,
      ctxAfter: stats.ctxAfter,
      ctxMax: result.entry.ctx ?? 0,
      tools: toolLog.length,
      aborted: Boolean(result.aborted)
    });
  } catch (err) {
    session.messages.pop();
    saveSession(session);
    send("error", {
      message: err?.message ?? String(err),
      hint: err?.hint ?? "",
      partial: wrote
    });
  } finally {
    clearInterval(heartbeat);
    res.off("close", onClose);
    setBusy(false);
    if (!res.writableEnded) res.end();
  }
}

export function printServerBanner({ url, cwd }) {
  return [
    "",
    `  modeldeck web is running`,
    `  ${url}`,
    "",
    `  folder: ${cwd}`,
    "  keep this window open; Ctrl+C stops the server",
    "  the token in the URL is the password - do not share the link",
    ""
  ].join("\n");
}
