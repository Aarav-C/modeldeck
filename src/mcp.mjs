import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { HOME_DIR } from "./config.mjs";

export const MCP_FILE = path.join(HOME_DIR, "mcp.json");
const PROTOCOL = ["2025-06-18", "2024-11-05"];
const INIT_TIMEOUT = 90000;
const CALL_TIMEOUT = 120000;
const MAX_TOOLS = 32;

const pool = new Map();

function ok(server) {
  return server && server.id && server.enabled !== false;
}

export function safeServerId(value) {
  const id = String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  if (!id) throw new Error("server needs an id");
  return id;
}

export function readServers() {
  try {
    const data = JSON.parse(fs.readFileSync(MCP_FILE, "utf8").replace(/^\uFEFF/, ""));
    return Array.isArray(data?.servers) ? data.servers : [];
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw new Error(`Cannot parse ${MCP_FILE}: ${err.message}`);
  }
}

export function writeServers(servers) {
  fs.mkdirSync(HOME_DIR, { recursive: true });
  fs.writeFileSync(MCP_FILE, JSON.stringify({ servers }, null, 2) + "\n", "utf8");
  // drop connections whose config disappeared or changed shape
  for (const [id, hit] of pool) {
    const next = servers.find((s) => s.id === id);
    if (!next || signature(next) !== hit.signature) {
      hit.conn.close();
      pool.delete(id);
    }
  }
}

function signature(server) {
  return JSON.stringify({
    transport: server.transport ?? "stdio",
    command: server.command ?? "",
    args: server.args ?? [],
    env: server.env ?? {},
    url: server.url ?? "",
    headers: server.headers ?? {}
  });
}

function quoteArg(value) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

function spawnServer(server) {
  const env = { ...process.env, ...(server.env ?? {}) };
  const args = (server.args ?? []).map(String);
  if (process.platform === "win32") {
    // shell:true lets cmd resolve npx.cmd; quote only tokens that need it
    const line = [server.command, ...args]
      .map((value) => (/[\s"&|<>^]/.test(String(value)) ? quoteArg(value) : String(value)))
      .join(" ");
    return spawn(line, { shell: true, env, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  }
  return spawn(String(server.command), args, { env, stdio: ["pipe", "pipe", "pipe"] });
}

class StdioConnection {
  constructor(server) {
    this.server = server;
    this.pending = new Map();
    this.nextId = 1;
    this.buffer = "";
    this.stderr = "";
    this.protocol = "";
    this.child = null;
    this.alive = false;
  }

  async start() {
    this.child = spawnServer(this.server);
    this.alive = true;
    this.child.stderr.setEncoding("utf8");
    this.child.stderr.on("data", (chunk) => {
      this.stderr = (this.stderr + chunk).slice(-4000);
    });
    this.child.stdout.setEncoding("utf8");
    this.child.stdout.on("data", (chunk) => this.onData(chunk));
    this.child.on("error", (err) => this.fail(`cannot start ${this.server.command}: ${err.message}`));
    this.child.on("exit", (code) => {
      if (this.alive) this.fail(`server exited (${code ?? "?"})`);
      this.alive = false;
    });

    let lastError = null;
    for (const version of PROTOCOL) {
      try {
        const result = await this.request(
          "initialize",
          {
            protocolVersion: version,
            capabilities: {},
            clientInfo: { name: "modeldeck", version: "0.1.0" }
          },
          INIT_TIMEOUT
        );
        this.protocol = result?.protocolVersion ?? version;
        this.notify("notifications/initialized", {});
        return this;
      } catch (err) {
        lastError = err;
        if (!/protocol|version/i.test(err.message)) break;
      }
    }
    this.close();
    throw lastError ?? new Error("MCP initialize failed");
  }

  onData(chunk) {
    this.buffer += chunk;
    let newline;
    while ((newline = this.buffer.indexOf("\n")) >= 0) {
      const line = this.buffer.slice(0, newline).trim();
      this.buffer = this.buffer.slice(newline + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        continue;
      }
      this.dispatch(message);
    }
  }

  dispatch(message) {
    if (message.id === undefined || message.id === null) return;
    const entry = this.pending.get(message.id);
    if (!entry) return;
    this.pending.delete(message.id);
    clearTimeout(entry.timer);
    if (message.error) entry.reject(new Error(message.error.message ?? JSON.stringify(message.error)));
    else entry.resolve(message.result);
  }

  fail(reason) {
    this.alive = false;
    const detail = this.stderr.trim();
    const error = new Error(detail ? `${reason}: ${detail.slice(-600)}` : reason);
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(error);
    }
    this.pending.clear();
  }

  send(payload) {
    if (!this.alive || !this.child?.stdin?.writable) throw new Error("MCP server is not running");
    this.child.stdin.write(JSON.stringify(payload) + "\n");
  }

  notify(method, params) {
    this.send({ jsonrpc: "2.0", method, params });
  }

  request(method, params, timeoutMs = CALL_TIMEOUT) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method} timed out after ${Math.round(timeoutMs / 1000)}s`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.send({ jsonrpc: "2.0", id, method, params });
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  async listTools() {
    const tools = [];
    let cursor = undefined;
    for (let page = 0; page < 10; page++) {
      const result = await this.request("tools/list", cursor ? { cursor } : {}, INIT_TIMEOUT);
      for (const tool of result?.tools ?? []) tools.push(tool);
      cursor = result?.nextCursor;
      if (!cursor) break;
    }
    return tools;
  }

  callTool(name, args) {
    return this.request("tools/call", { name, arguments: args ?? {} });
  }

  close() {
    this.alive = false;
    try {
      this.child?.stdin?.end();
      this.child?.kill();
    } catch {
      // already gone
    }
  }
}

class HttpConnection {
  constructor(server) {
    this.server = server;
    this.nextId = 1;
    this.sessionId = null;
    this.protocol = "";
    this.alive = true;
  }

  async start() {
    let lastError = null;
    for (const version of PROTOCOL) {
      try {
        const result = await this.request(
          "initialize",
          {
            protocolVersion: version,
            capabilities: {},
            clientInfo: { name: "modeldeck", version: "0.1.0" }
          },
          INIT_TIMEOUT
        );
        this.protocol = result?.protocolVersion ?? version;
        await this.notify("notifications/initialized", {});
        this.alive = true;
        return this;
      } catch (err) {
        lastError = err;
        if (!/protocol|version/i.test(err.message)) break;
      }
    }
    throw lastError ?? new Error("MCP initialize failed");
  }

  headers() {
    const headers = {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(this.server.headers ?? {})
    };
    if (this.sessionId) headers["mcp-session-id"] = this.sessionId;
    return headers;
  }

  async request(method, params, timeoutMs = CALL_TIMEOUT) {
    const id = this.nextId++;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(this.server.url, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
        signal: controller.signal
      });
      this.sessionId = response.headers.get("mcp-session-id") ?? this.sessionId;
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(`HTTP ${response.status}: ${text.slice(0, 300)}`);
      }
      const type = response.headers.get("content-type") ?? "";
      if (type.includes("text/event-stream")) {
        const found = await this.readSse(response, id);
        if (!found) throw new Error(`${method}: no response in event stream`);
        if (found.error) throw new Error(found.error.message ?? JSON.stringify(found.error));
        return found.result;
      }
      const data = await response.json();
      if (data.error) throw new Error(data.error.message ?? JSON.stringify(data.error));
      return data.result;
    } catch (err) {
      if (err.name === "AbortError") throw new Error(`${method} timed out`);
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async readSse(response, id) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let split;
      while ((split = buffer.indexOf("\n\n")) >= 0) {
        const block = buffer.slice(0, split);
        buffer = buffer.slice(split + 2);
        const line = block
          .split(/\r?\n/)
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trim())
          .join("\n");
        if (!line) continue;
        try {
          const message = JSON.parse(line);
          if (message.id === id) return message;
        } catch {
          // keep reading
        }
      }
    }
    return null;
  }

  async notify(method, params) {
    try {
      const response = await fetch(this.server.url, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ jsonrpc: "2.0", method, params })
      });
      this.sessionId = response.headers.get("mcp-session-id") ?? this.sessionId;
    } catch {
      // notifications are best effort
    }
  }

  async listTools() {
    const tools = [];
    let cursor = undefined;
    for (let page = 0; page < 10; page++) {
      const result = await this.request("tools/list", cursor ? { cursor } : {}, INIT_TIMEOUT);
      for (const tool of result?.tools ?? []) tools.push(tool);
      cursor = result?.nextCursor;
      if (!cursor) break;
    }
    return tools;
  }

  callTool(name, args) {
    return this.request("tools/call", { name, arguments: args ?? {} });
  }

  close() {
    this.alive = false;
  }
}

function makeConnection(server) {
  return server.transport === "http" ? new HttpConnection(server) : new StdioConnection(server);
}

export async function ensureServer(server) {
  const id = safeServerId(server.id);
  const sig = signature(server);
  const hit = pool.get(id);
  if (hit && hit.signature === sig && hit.conn?.alive && !hit.error) return hit;
  if (hit && hit.error && Date.now() - (hit.failedAt ?? 0) < 15000) throw new Error(hit.error);
  if (hit) hit.conn?.close();
  const conn = makeConnection(server);
  try {
    await conn.start();
    const tools = await conn.listTools();
    const entry = { id, conn, signature: sig, tools, error: null, status: "connected" };
    pool.set(id, entry);
    return entry;
  } catch (err) {
    conn.close();
    const entry = { id, conn: null, signature: sig, tools: [], error: err.message, status: "error", failedAt: Date.now() };
    pool.set(id, entry);
    throw err;
  }
}

export function serverViews() {
  return readServers().map((server) => {
    const hit = pool.get(server.id);
    return {
      id: server.id,
      name: server.name || server.id,
      transport: server.transport ?? "stdio",
      command: server.command ?? "",
      args: server.args ?? [],
      url: server.url ?? "",
      enabled: server.enabled !== false,
      status: hit ? (hit.error ? "error" : "connected") : "idle",
      error: hit?.error ?? "",
      tools: (hit?.tools ?? []).map((t) => t.name)
    };
  });
}

export function resetServer(id) {
  const hit = pool.get(id);
  if (hit) {
    hit.conn?.close();
    pool.delete(id);
  }
}

export function saveServer(input) {
  const servers = readServers();
  const id = safeServerId(input.id || input.name);
  const server = {
    id,
    name: String(input.name ?? id).trim().slice(0, 60) || id,
    transport: input.transport === "http" ? "http" : "stdio",
    command: String(input.command ?? "").trim(),
    args: (Array.isArray(input.args) ? input.args : String(input.args ?? "").split(/\s+/))
      .map(String)
      .filter((a) => a.length),
    env: typeof input.env === "object" && input.env ? input.env : {},
    url: String(input.url ?? "").trim(),
    headers: typeof input.headers === "object" && input.headers ? input.headers : {},
    enabled: input.enabled !== false
  };
  if (server.transport === "stdio" && !server.command) throw new Error("stdio server needs a command");
  if (server.transport === "http" && !server.url) throw new Error("http server needs a url");
  const index = servers.findIndex((s) => s.id === id);
  if (index >= 0) servers[index] = server;
  else servers.push(server);
  writeServers(servers);
  resetServer(id);
  return server;
}

export function deleteServer(id) {
  writeServers(readServers().filter((s) => s.id !== id));
  resetServer(id);
}

export function toolName(serverId, name) {
  return `${serverId}__${String(name).replace(/[^a-zA-Z0-9_-]/g, "_")}`.slice(0, 64);
}

// Returns OpenAI-shaped tool definitions and remembers which server owns each name.
export async function toolDefs(serverIds = null) {
  const servers = readServers().filter(ok);
  const wanted = serverIds?.length ? servers.filter((s) => serverIds.includes(s.id)) : servers;
  const defs = [];
  const owner = new Map();
  const errors = [];

  for (const server of wanted) {
    let entry;
    try {
      entry = await ensureServer(server);
    } catch (err) {
      errors.push(`${server.name || server.id}: ${err.message}`);
      continue;
    }
    for (const tool of entry.tools) {
      if (defs.length >= MAX_TOOLS) break;
      const exposed = toolName(server.id, tool.name);
      owner.set(exposed, { server: server.id, tool: tool.name });
      defs.push({
        type: "function",
        function: {
          name: exposed,
          description: `${tool.description ?? tool.name} (MCP: ${server.name || server.id})`.slice(0, 1024),
          parameters: tool.inputSchema ?? { type: "object", properties: {} }
        }
      });
    }
  }
  return { defs, owner, errors, servers: wanted.map((s) => s.id) };
}

function flatten(result) {
  if (!result) return "";
  if (typeof result === "string") return result;
  const parts = [];
  for (const item of result.content ?? []) {
    if (item.type === "text") parts.push(item.text);
    else if (item.type === "image") parts.push(`[image ${item.mimeType ?? ""}]`);
    else if (item.type === "resource") parts.push(item.resource?.text ?? `[resource ${item.resource?.uri ?? ""}]`);
    else parts.push(JSON.stringify(item));
  }
  if (result.structuredContent) parts.push(JSON.stringify(result.structuredContent, null, 2));
  const text = parts.join("\n").trim();
  if (result.isError) return `ERROR: ${text || "tool reported an error"}`;
  return text || "(no output)";
}

export async function callTool(exposedName, args, owner) {
  const target = owner?.get(exposedName);
  if (!target) throw new Error(`unknown tool ${exposedName}`);
  const server = readServers().find((s) => s.id === target.server);
  if (!server) throw new Error(`server ${target.server} is no longer configured`);
  const entry = await ensureServer(server);
  const result = await entry.conn.callTool(target.tool, args ?? {});
  return flatten(result);
}

export function closeAll() {
  for (const hit of pool.values()) hit.conn?.close();
  pool.clear();
}

process.on("exit", closeAll);
