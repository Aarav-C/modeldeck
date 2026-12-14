import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { HOME_DIR } from "./config.mjs";

export const REPO_FILE = path.join(HOME_DIR, "repos.json");
export const GUIDE_LIMIT = 8192;

const SKIP = new Set([
  "node_modules",
  ".git",
  ".next",
  ".turbo",
  ".cache",
  "dist",
  "build",
  "out",
  "coverage",
  "vendor",
  "target"
]);

const MARKERS = ["package.json", "AGENTS.md", ".git", "Cargo.toml", "go.mod", "pyproject.toml"];

const guideCache = new Map();

// directory scans are the slowest part of /api/state, so results live for a moment
const REPO_TTL_MS = 2000;
let rootsCache = { stamp: "", list: [] };
let allCache = { stamp: "", list: [] };
let reposCache = { stamp: "", at: 0, list: [] };

function isDir(dir) {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

function lower(value) {
  return process.platform === "win32" ? value.toLowerCase() : value;
}

function same(a, b) {
  return lower(path.resolve(a)) === lower(path.resolve(b));
}

function inside(child, root) {
  const rel = path.relative(root, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function looksLikeRepo(dir) {
  return MARKERS.some((name) => fs.existsSync(path.join(dir, name)));
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    return null;
  }
}

function workspaceRoot() {
  const guess = path.join(os.homedir(), "Documents", "Default Project");
  return isDir(guess) ? guess : "";
}

function launchRoot() {
  return path.resolve(process.cwd());
}

function uniqueDirs(list) {
  const out = [];
  for (const dir of list) {
    if (!dir || !isDir(dir)) continue;
    const full = path.resolve(dir);
    if (!out.some((seen) => same(seen, full))) out.push(full);
  }
  return out;
}

function defaultRoots() {
  return uniqueDirs([workspaceRoot(), launchRoot()]);
}

function rootsStamp() {
  try {
    const stat = fs.statSync(REPO_FILE);
    return `${stat.mtimeMs}:${stat.size}`;
  } catch {
    return "missing";
  }
}

function readRoots() {
  const stamp = rootsStamp();
  if (rootsCache.stamp === stamp) return rootsCache.list;
  const data = readJson(REPO_FILE);
  const stored = Array.isArray(data?.roots) ? data.roots.map(String) : [];
  rootsCache = { stamp, list: uniqueDirs(stored) };
  return rootsCache.list;
}

// stored roots plus the folders that must always work (workspace + launch folder)
export function allRoots() {
  const stamp = `${rootsStamp()}|${launchRoot()}`;
  if (allCache.stamp === stamp) return allCache.list;
  allCache = { stamp, list: uniqueDirs([...readRoots(), ...defaultRoots()]) };
  return allCache.list;
}

function writeRoots(roots) {
  fs.mkdirSync(path.dirname(REPO_FILE), { recursive: true });
  fs.writeFileSync(REPO_FILE, JSON.stringify({ roots: uniqueDirs(roots) }, null, 2) + "\n", "utf8");
}

function baseName(dir) {
  return path.basename(dir) || dir;
}

function describe(dir, root) {
  const full = path.resolve(dir);
  const agent = path.join(full, "AGENTS.md");
  const rel = path.relative(root, full) || ".";
  const workspace = workspaceRoot();
  return {
    id: full,
    name: rel === "." && workspace && same(root, workspace) ? "workspace" : baseName(full),
    path: full,
    rel: rel === "." ? "." : rel.replace(/\\/g, "/"),
    root,
    hasAgents: fs.existsSync(agent),
    hasGit: fs.existsSync(path.join(full, ".git")),
    exists: true
  };
}

function scanRoot(root) {
  const found = [];
  const push = (dir) => {
    if (found.some((repo) => same(repo.id, dir))) return;
    found.push(describe(dir, root));
  };

  push(root);
  let children = [];
  try {
    children = fs
      .readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith(".") && !SKIP.has(entry.name))
      .map((entry) => path.join(root, entry.name))
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return found;
  }

  for (const child of children) {
    if (looksLikeRepo(child)) {
      push(child);
      continue;
    }
    // one extra level: catches saas/invoicepilot, apps/*, packages/*
    let grand = [];
    try {
      grand = fs
        .readdirSync(child, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith(".") && !SKIP.has(entry.name))
        .map((entry) => path.join(child, entry.name));
    } catch {
      continue;
    }
    for (const dir of grand) {
      if (looksLikeRepo(dir)) push(dir);
      if (found.length > 80) return found;
    }
  }
  return found;
}

export function listRepos() {
  if (!fs.existsSync(REPO_FILE)) writeRoots(allRoots());
  const stamp = `${rootsStamp()}|${launchRoot()}`;
  if (reposCache.stamp === stamp && Date.now() - reposCache.at < REPO_TTL_MS) return reposCache.list;

  const out = [];
  for (const root of allRoots()) {
    for (const repo of scanRoot(root)) {
      if (!out.some((seen) => same(seen.id, repo.id))) out.push(repo);
    }
  }
  const counts = new Map();
  for (const repo of out) counts.set(repo.name, (counts.get(repo.name) ?? 0) + 1);
  for (const repo of out) {
    if (counts.get(repo.name) > 1) repo.name = `${repo.name} (${baseName(path.dirname(repo.path))})`;
  }
  out.sort((a, b) => {
    if (same(a.root, b.root)) return a.rel.localeCompare(b.rel);
    return a.name.localeCompare(b.name);
  });
  reposCache = { stamp, at: Date.now(), list: out };
  return out;
}

export function resolveRepo(spec) {
  const full = path.resolve(String(spec || launchRoot()));
  if (!isDir(full)) throw new Error(`not a folder: ${full}`);
  const root = allRoots().find((candidate) => inside(full, candidate));
  if (!root) {
    throw new Error(`outside the registered repos: ${full}. Add that folder first.`);
  }
  return describe(full, root);
}

export function repoForPath(spec) {
  try {
    return resolveRepo(spec);
  } catch {
    return null;
  }
}

export function addRoot(spec) {
  const full = path.resolve(String(spec ?? "").trim());
  if (!String(spec ?? "").trim()) throw new Error("paste a folder path first");
  if (!isDir(full)) throw new Error(`not a folder: ${full}`);
  const roots = allRoots();
  if (roots.some((root) => same(root, full))) return describe(full, full);
  writeRoots([...roots, full]);
  reposCache = { stamp: "", at: 0, list: [] };
  return describe(full, full);
}

// the guide is the cwd's own AGENTS.md, capped so a big one cannot eat the window
export function repoGuide(cwd) {
  if (!cwd) return { name: "", text: "", chars: 0, hasAgents: false, truncated: false };
  const file = path.join(cwd, "AGENTS.md");
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return { name: baseName(cwd), text: "", chars: 0, hasAgents: false, truncated: false };
  }
  const key = `${file}:${stat.mtimeMs}:${stat.size}`;
  const hit = guideCache.get(key);
  if (hit) return hit;

  let raw = "";
  try {
    raw = fs.readFileSync(file, "utf8");
  } catch {
    return { name: baseName(cwd), text: "", chars: 0, hasAgents: false, truncated: false };
  }
  const truncated = raw.length > GUIDE_LIMIT;
  const body = truncated ? `${raw.slice(0, GUIDE_LIMIT)}\n… [truncated at ${Math.round(GUIDE_LIMIT / 1024)} KB]` : raw;
  const info = repoForPath(cwd);
  const name = info?.name ?? baseName(cwd);
  const rel = info?.rel ?? ".";
  const text = `<repo name="${name}" path="${rel}">\n${body.trim()}\n</repo>`;
  const guide = { name, text, chars: body.length, hasAgents: true, truncated };
  guideCache.clear();
  guideCache.set(key, guide);
  return guide;
}
