import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUNDLED = path.join(HERE, "..", "config.json");

// never work inside the Windows folder (e.g. a terminal that opened in system32)
export function safeDir(dir, root = process.env.SystemRoot) {
  const rel = root && dir ? path.relative(root.toLowerCase(), dir.toLowerCase()) : "..";
  if (rel.startsWith("..") || path.isAbsolute(rel)) return dir;
  const fallback = path.join(os.homedir(), "md-test");
  fs.mkdirSync(fallback, { recursive: true });
  return fallback;
}

export const HOME_DIR = path.join(os.homedir(), ".modeldeck");
export const SESSION_DIR = path.join(HOME_DIR, "sessions");
export const HISTORY_FILE = path.join(HOME_DIR, "history");
export const USER_CONFIG = path.join(HOME_DIR, "config.json");

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw new Error(`Cannot parse ${file}: ${err.message}`);
  }
}

function merge(base, over) {
  const out = { ...base, ...over };
  out.providers = { ...(base.providers ?? {}) };
  for (const [id, provider] of Object.entries(over.providers ?? {})) {
    out.providers[id] = { ...(out.providers[id] ?? {}), ...provider };
  }
  const models = new Map((base.models ?? []).map((m) => [m.id, m]));
  for (const model of over.models ?? []) {
    models.set(model.id, { ...(models.get(model.id) ?? {}), ...model });
  }
  out.models = [...models.values()];
  return out;
}

export function loadConfig() {
  const base = readJson(BUNDLED);
  if (!base) throw new Error(`Missing bundled config at ${BUNDLED}`);
  const user = readJson(USER_CONFIG);
  const cfg = merge(base, user ?? {});
  cfg.models ??= [];
  cfg.providers ??= {};
  cfg.defaultModel ??= cfg.models[0]?.id ?? "local-3b";
  return cfg;
}

export function saveUserConfig(user) {
  fs.mkdirSync(HOME_DIR, { recursive: true });
  fs.writeFileSync(USER_CONFIG, JSON.stringify(user, null, 2) + "\n", "utf8");
}

export function providerOf(cfg, entry) {
  const provider = cfg.providers[entry.provider];
  if (!provider) {
    throw new Error(`Model "${entry.id}" points at unknown provider "${entry.provider}"`);
  }
  return provider;
}

function providerDefault(cfg, providerId) {
  const entry = cfg.models.find((m) => m.provider === providerId);
  if (!entry) throw new Error(`No model configured for provider "${providerId}"`);
  return entry;
}

function adhoc(cfg, providerId, modelName) {
  const provider = cfg.providers[providerId];
  if (!provider) return null;
  return {
    id: `${providerId}/${modelName}`,
    label: modelName,
    provider: providerId,
    model: modelName,
    aliases: [],
    ctx: 8192,
    note: "ad-hoc model id"
  };
}

function score(name, spec) {
  if (name === spec) return 100;
  if (name.startsWith(spec)) return 70 - (name.length - spec.length);
  if (spec.startsWith(name)) return 60 - (spec.length - name.length);
  if (spec.includes(name)) return 40 - (spec.length - name.length);
  if (name.includes(spec)) return 40 - (name.length - spec.length);
  return -1;
}

export function resolveModel(cfg, spec) {
  const wanted = String(spec ?? "").trim();
  if (!wanted) throw new Error("Empty model name");

  const lower = wanted.toLowerCase();
  const exact =
    cfg.models.find((m) => m.id.toLowerCase() === lower) ??
    cfg.models.find((m) => m.model.toLowerCase() === lower) ??
    cfg.models.find((m) => (m.aliases ?? []).some((a) => a.toLowerCase() === lower));
  if (exact) return exact;

  const slash = wanted.indexOf("/");
  if (slash > 0) {
    const head = wanted.slice(0, slash).toLowerCase();
    const tail = wanted.slice(slash + 1);
    const made = adhoc(cfg, head, tail);
    if (made) return made;
  }

  if (cfg.providers[lower]) return providerDefault(cfg, lower);

  const fuzzy = cfg.models
    .map((m) => ({
      m,
      s: Math.max(
        ...(m.aliases ?? []).map((a) => score(a.toLowerCase(), lower)),
        score(m.id.toLowerCase(), lower),
        score(m.model.toLowerCase(), lower)
      )
    }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);

  if (fuzzy.length) {
    const list = fuzzy
      .slice(0, 3)
      .map((x) => `${x.m.id} (${(x.m.aliases ?? []).join(", ")})`)
      .join(", ");
    throw new Error(`No model "${wanted}". Did you mean: ${list}?`);
  }

  const known = cfg.models.map((m) => m.id).join(", ");
  throw new Error(
    `No model "${wanted}". Known: ${known}. ` +
      `Any "<provider>/<model>" id also works, e.g. openrouter/qwen/qwen3-coder:free`
  );
}

export function isConfigured(cfg, entry) {
  return cfg.models.some((m) => m.provider === entry.provider && m.model === entry.model);
}
