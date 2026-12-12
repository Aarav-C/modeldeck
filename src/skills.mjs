import fs from "node:fs";
import path from "node:path";
import { HOME_DIR } from "./config.mjs";

export const SKILL_DIR = path.join(HOME_DIR, "skills");

// enough for a big instruction pack without eating the whole window
const MAX_BLOCK = 12000;
const MAX_BODY = 20000;

const SEED = [
  {
    id: "code-review",
    name: "Code review",
    description: "Find real bugs, not style nits.",
    keywords: "review, audit, bug, pr, diff",
    body: [
      "You are reviewing code. Report only defects you can prove from the text:",
      "wrong behaviour, unhandled errors, races, leaks, broken types, security holes.",
      "For each finding give file, line, why it is wrong, and the smallest fix.",
      "Say explicitly when you found nothing. Never invent lines that are not there."
    ].join("\n")
  },
  {
    id: "commit-message",
    name: "Commit message",
    description: "Conventional commit from a diff or description.",
    keywords: "commit, changelog, message",
    body: [
      "Write one conventional-commit line under 72 characters, then an optional body",
      "of at most four lines explaining why. No bullet lists, no emoji, no attribution."
    ].join("\n")
  },
  {
    id: "debug-error",
    name: "Debug a stack trace",
    description: "Cause first, fix second, no guessing.",
    keywords: "error, stack, trace, exception, crash, failing",
    body: [
      "Given an error, name the failing layer and the exact line or call that threw.",
      "State the root cause in one sentence, then the smallest change that fixes it.",
      "If the trace is incomplete, list the one command or file read that would settle it."
    ].join("\n")
  }
];

function ensureDir() {
  if (!fs.existsSync(SKILL_DIR)) {
    fs.mkdirSync(SKILL_DIR, { recursive: true });
    for (const skill of SEED) writeSkill(skill);
  }
}

function parse(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  const meta = {};
  if (match) {
    for (const line of match[1].split(/\r?\n/)) {
      const at = line.indexOf(":");
      if (at < 0) continue;
      meta[line.slice(0, at).trim().toLowerCase()] = line.slice(at + 1).trim();
    }
  }
  const body = (match ? match[2] : raw).trim();
  const keywords = String(meta.keywords ?? "")
    .split(",")
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
  return {
    name: meta.name || "",
    description: meta.description || "",
    keywords,
    default: /^(1|true|yes)$/i.test(meta.default ?? ""),
    auto: /^(1|true|yes)$/i.test(meta.auto ?? ""),
    body
  };
}

function serialize(skill) {
  return [
    "---",
    `name: ${skill.name}`,
    `description: ${skill.description ?? ""}`,
    `keywords: ${(skill.keywords ?? []).join(", ")}`,
    `default: ${skill.default ? "true" : "false"}`,
    `auto: ${skill.auto ? "true" : "false"}`,
    "---",
    "",
    skill.body.trim(),
    ""
  ].join("\n");
}

export function cleanId(value) {
  const id = String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  if (!id) throw new Error("skill needs an id");
  return id;
}

export function listSkills() {
  ensureDir();
  const out = [];
  for (const name of fs.readdirSync(SKILL_DIR)) {
    if (!name.endsWith(".md")) continue;
    const file = path.join(SKILL_DIR, name);
    try {
      const parsed = parse(fs.readFileSync(file, "utf8"));
      const id = name.replace(/\.md$/, "");
      out.push({ id, ...parsed, chars: parsed.body.length });
    } catch {
      // skip unreadable skill files
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export function getSkill(id) {
  return listSkills().find((s) => s.id === id) ?? null;
}

export function writeSkill(input) {
  const id = cleanId(input.id || input.name);
  const skill = {
    name: String(input.name ?? id).trim().slice(0, 80),
    description: String(input.description ?? "").trim().slice(0, 240),
    keywords: (Array.isArray(input.keywords) ? input.keywords : String(input.keywords ?? "").split(","))
      .map((k) => String(k).trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 24),
    default: Boolean(input.default),
    auto: Boolean(input.auto),
    body: String(input.body ?? "").slice(0, MAX_BODY)
  };
  if (!skill.body.trim()) throw new Error("skill needs instructions");
  fs.mkdirSync(SKILL_DIR, { recursive: true });
  fs.writeFileSync(path.join(SKILL_DIR, `${id}.md`), serialize(skill), "utf8");
  return { id, ...skill, chars: skill.body.length };
}

export function deleteSkill(id) {
  const file = path.join(SKILL_DIR, `${cleanId(id)}.md`);
  if (fs.existsSync(file)) fs.unlinkSync(file);
}

// enabled ids plus any "auto" skill whose keywords appear in the prompt
export function skillsFor(enabledIds, prompt = "") {
  const all = listSkills();
  const enabled = new Set((enabledIds ?? []).map(String));
  const text = String(prompt).toLowerCase();
  return all.filter((skill) => {
    if (enabled.has(skill.id)) return true;
    return skill.auto && skill.keywords.some((k) => text.includes(k));
  });
}

export function skillBlock(enabledIds, prompt = "") {
  const picked = skillsFor(enabledIds, prompt);
  if (!picked.length) return "";
  let used = 0;
  const parts = [];
  for (const skill of picked) {
    if (used + skill.body.length > MAX_BLOCK) break;
    used += skill.body.length;
    parts.push(`<skill name="${skill.name}">\n${skill.body}\n</skill>`);
  }
  if (!parts.length) return "";
  return `<skills>\n${parts.join("\n\n")}\n</skills>`;
}
