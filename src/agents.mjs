import fs from "node:fs";
import path from "node:path";
import { HOME_DIR } from "./config.mjs";

export const AGENTS_FILE = path.join(HOME_DIR, "agents.json");
const MAX_SYSTEM = 12000;

const DEFAULTS = [
  {
    id: "daily",
    name: "Daily driver",
    emoji: "⌘",
    model: "local-3b",
    system: "You are a senior full-stack engineer. Be concise, show code when it helps, and state one assumption instead of asking when the request is clear.",
    temperature: 0.3,
    ctx: 16384,
    skills: [],
    mcp: [],
    tools: true,
    builtin: true
  },
  {
    id: "reviewer",
    name: "Reviewer",
    emoji: "🔍",
    model: "local-3b",
    system: "You review code for defects. Cite file and line, prove each finding, and say when there is nothing wrong.",
    temperature: 0.2,
    ctx: 16384,
    skills: ["code-review"],
    mcp: [],
    tools: true,
    builtin: true
  },
  {
    id: "planner",
    name: "Planner",
    emoji: "🗺",
    model: "gemini-flash",
    system: "You plan before anyone codes. Produce a numbered plan with files, risks and a done-when check. No code until the plan is accepted.",
    temperature: 0.5,
    ctx: 200000,
    skills: [],
    mcp: [],
    tools: false,
    builtin: true
  }
];

function readFile() {
  try {
    const data = JSON.parse(fs.readFileSync(AGENTS_FILE, "utf8").replace(/^\uFEFF/, ""));
    return Array.isArray(data?.agents) ? data.agents : null;
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw new Error(`Cannot parse ${AGENTS_FILE}: ${err.message}`);
  }
}

function writeFile(agents) {
  fs.mkdirSync(HOME_DIR, { recursive: true });
  fs.writeFileSync(AGENTS_FILE, JSON.stringify({ agents }, null, 2) + "\n", "utf8");
}

export function listAgents() {
  let agents = readFile();
  if (!agents) {
    agents = DEFAULTS.map((a) => ({ ...a }));
    writeFile(agents);
  }
  return agents.map(normalize);
}

function normalize(input) {
  const id = String(input.id ?? "").trim() || slug(input.name ?? "agent");
  return {
    id,
    name: String(input.name ?? id).trim().slice(0, 60),
    emoji: String(input.emoji ?? "").trim().slice(0, 4),
    model: String(input.model ?? "").trim(),
    system: String(input.system ?? "").slice(0, MAX_SYSTEM),
    temperature: Math.min(2, Math.max(0, Number(input.temperature ?? 0.3))),
    ctx: Math.max(512, Math.min(1048576, Math.round(Number(input.ctx ?? 8192)))),
    skills: (input.skills ?? []).map(String).slice(0, 40),
    mcp: (input.mcp ?? []).map(String).slice(0, 40),
    tools: Boolean(input.tools),
    builtin: Boolean(input.builtin)
  };
}

function slug(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function getAgent(id) {
  return listAgents().find((a) => a.id === id) ?? null;
}

export function writeAgent(input) {
  const agent = normalize(input);
  if (!agent.name) throw new Error("agent needs a name");
  if (!agent.model) throw new Error("agent needs a model");
  const agents = listAgents();
  const index = agents.findIndex((a) => a.id === agent.id);
  if (index >= 0) agents[index] = agent;
  else agents.push(agent);
  writeFile(agents);
  return agent;
}

export function deleteAgent(id) {
  const agents = listAgents().filter((a) => a.id !== id || a.builtin);
  writeFile(agents);
}
