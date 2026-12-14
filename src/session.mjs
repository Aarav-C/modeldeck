import fs from "node:fs";
import path from "node:path";
import { SESSION_DIR, safeDir } from "./config.mjs";

export function newId(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, "-");
}

export function ensureDirs() {
  fs.mkdirSync(SESSION_DIR, { recursive: true });
}

export function createSession({ entry, system, cwd }) {
  const now = new Date().toISOString();
  return {
    id: newId(),
    title: null,
    model: entry.id,
    modelLabel: entry.label,
    provider: entry.provider,
    cwd,
    system,
    temperature: 0.3,
    skills: [],
    mcp: [],
    tools: false,
    guide: true,
    agent: null,
    files: [],
    messages: [],
    usage: { prompt: 0, completion: 0, turns: 0 },
    created: now,
    updated: now
  };
}

export function saveSession(session) {
  ensureDirs();
  session.updated = new Date().toISOString();
  const file = path.join(SESSION_DIR, `${session.id}.json`);
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(session, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, file);
  return file;
}

export function listSessions() {
  ensureDirs();
  const out = [];
  for (const name of fs.readdirSync(SESSION_DIR)) {
    if (!name.endsWith(".json")) continue;
    try {
      const data = JSON.parse(fs.readFileSync(path.join(SESSION_DIR, name), "utf8"));
      if (!data.messages?.length) continue;
      out.push({
        id: data.id ?? name.replace(/\.json$/, ""),
        title: data.title ?? "(untitled)",
        model: data.modelLabel ?? data.model ?? "?",
        provider: data.provider ?? "?",
        cwd: data.cwd ?? "",
        turns: data.usage?.turns ?? 0,
        updated: data.updated ?? ""
      });
    } catch {
      // ignore unreadable session files
    }
  }
  return out.sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
}

export function loadSession(idOrPrefix) {
  ensureDirs();
  const wanted = String(idOrPrefix);
  const files = fs.readdirSync(SESSION_DIR).filter((n) => n.endsWith(".json"));
  const match =
    files.find((n) => n === `${wanted}.json`) ??
    files.filter((n) => n.startsWith(wanted)).sort().at(-1);
  if (!match) throw new Error(`No session matching "${wanted}"`);
  const session = JSON.parse(fs.readFileSync(path.join(SESSION_DIR, match), "utf8"));
  session.cwd = safeDir(session.cwd);
  return session;
}

export function latestSessionForCwd(cwd) {
  const withCwd = listSessions().filter((s) => s.cwd === cwd);
  if (!withCwd.length) return null;
  return loadSession(withCwd[0].id);
}

export function deleteSession(id) {
  const file = path.join(SESSION_DIR, `${id}.json`);
  if (fs.existsSync(file)) fs.unlinkSync(file);
}
