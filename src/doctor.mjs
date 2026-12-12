import fs from "node:fs";
import os from "node:os";
import { c, table } from "./ui.mjs";
import { checkProvider, hasKey, listProviderModels } from "./provider.mjs";
import { HOME_DIR, SESSION_DIR, USER_CONFIG } from "./config.mjs";
import { listSessions } from "./session.mjs";

export async function runDoctor(cfg) {
  const rows = [];

  rows.push(["node", process.version, "ok"]);

  const freeRam = Math.round(os.freemem() / 1024 ** 3);
  rows.push(["ram free", `${freeRam} GB of ${Math.round(os.totalmem() / 1024 ** 3)} GB`, freeRam >= 6 ? "ok" : "low, close Chrome/Steam"]);

  const ollama = cfg.providers.ollama;
  let installed = [];
  if (ollama) {
    try {
      const models = await listProviderModels(ollama);
      installed = models.map((m) => m.id);
      rows.push(["ollama", `up, ${installed.length} models`, "ok"]);
    } catch (err) {
      rows.push(["ollama", err.message, "run .\\scripts\\ai-start.ps1"]);
    }
  }

  for (const entry of cfg.models.filter((m) => m.provider === "ollama")) {
    const present = installed.includes(entry.model);
    rows.push([`  ${entry.model}`, present ? "installed" : "missing", present ? "ok" : "scripts\\pull-models.ps1"]);
  }

  const cloud = Object.entries(cfg.providers).filter(([, p]) => p.apiKeyEnv);
  const results = await Promise.allSettled(cloud.map(([, p]) => checkProvider(p)));
  cloud.forEach(([id, provider], i) => {
    const r = results[i];
    const value = r.status === "fulfilled" ? r.value : { state: "error", detail: String(r.reason?.message ?? r.reason) };
    const state =
      value.state === "ok" ? "ok" : value.state === "no-key" ? "no key" : "unreachable";
    rows.push([`${id} (${provider.apiKeyEnv})`, value.detail, state]);
  });

  let sessions = [];
  try {
    sessions = listSessions();
  } catch {
    // fresh install
  }
  rows.push(["sessions", `${sessions.length} saved in ${SESSION_DIR}`, "ok"]);
  rows.push(["config", fs.existsSync(USER_CONFIG) ? `${USER_CONFIG} (overrides bundled)` : "bundled only", "ok"]);
  rows.push(["keys", cloud.filter(([, p]) => hasKey(p)).length + ` of ${cloud.length} set`, "optional"]);

  console.log(c.bold("modeldeck doctor"));
  console.log(table(["check", "value", "state"], rows));
  console.log("");
  console.log(c.dim("Local models need no key. Cloud models need the env var in the same shell."));
  console.log(c.dim("Example: $env:GEMINI_API_KEY=\"...\"; modeldeck"));
}
