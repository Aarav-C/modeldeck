import fs from "node:fs";
import path from "node:path";

export function fileBlock(files) {
  if (!files.length) return "";
  const blocks = files
    .map((f) => `<file path="${f.path}">\n${f.content}\n</file>`)
    .join("\n\n");
  return `These files are attached as context. Use them, do not invent their contents.\n\n${blocks}`;
}

// shared project knowledge, read fresh from the session folder
function projectBlock(cwd) {
  if (!cwd) return "";
  return ["AGENTS.md", "docs/PLAN.md"]
    .map((name) => {
      try {
        return `<project path="${name}">\n${fs.readFileSync(path.join(cwd, name), "utf8").slice(0, 8000)}\n</project>`;
      } catch {
        return "";
      }
    })
    .filter(Boolean)
    .join("\n\n");
}

// drops the oldest turns, leaving a quarter of the window for the reply
export function trimMessages(messages, ctx) {
  const out = [...messages];
  const first = out[0]?.role === "system" ? 1 : 0;
  while (ctx && out.length > first + 1 && estimateTokens(out) > ctx * 0.75) {
    out.splice(first, 1);
    while (out.length > first + 1 && out[first].role === "assistant") out.splice(first, 1);
  }
  return out;
}

export function buildMessages(session, { skillText = "", toolHint = "" } = {}) {
  const editRule =
    "To change a file, reply with its COMPLETE new content in a fenced block whose first line is ```<lang> file=<relative path>. Never abbreviate with ... inside such a block.";
  const system = [
    session.system,
    skillText,
    toolHint,
    editRule,
    projectBlock(session.cwd),
    fileBlock(session.files ?? [])
  ]
    .filter(Boolean)
    .join("\n\n");

  const raw = [];
  if (system) raw.push({ role: "system", content: system });
  for (const message of session.messages) {
    if (!message.content) continue;
    raw.push({ role: message.role, content: message.content });
  }

  const merged = [];
  for (const message of raw) {
    const last = merged.at(-1);
    if (last && last.role === message.role && message.role !== "system") {
      last.content += `\n\n${message.content}`;
    } else {
      merged.push({ ...message });
    }
  }
  return merged;
}

export function estimateTokens(messages) {
  let chars = 0;
  for (const m of messages) {
    chars += (typeof m.content === "string" ? m.content.length : 0) + (m.role?.length ?? 0);
    if (m.tool_calls) chars += JSON.stringify(m.tool_calls).length;
  }
  return Math.ceil(chars / 4);
}

export function summarize(result, entry, session, extras = {}) {
  const completion = result.usage?.completion_tokens ?? Math.ceil(result.content.length / 4);
  const prompt = result.usage?.prompt_tokens ?? estimateTokens(buildMessages(session, extras));
  const generationMs = Math.max((result.elapsedMs ?? 0) - (result.firstByteMs ?? 0), 1);
  return {
    prompt,
    completion,
    total: prompt + completion,
    tokPerSec: completion / (generationMs / 1000),
    elapsedMs: result.elapsedMs ?? 0,
    ctxAfter: estimateTokens(buildMessages(session, extras)),
    ctxMax: entry.ctx ?? 0
  };
}
