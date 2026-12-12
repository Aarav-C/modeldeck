import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

function inside(root, spec) {
  const full = path.resolve(root, spec);
  let probe = full;
  while (!fs.existsSync(probe)) probe = path.dirname(probe);
  // realpath stops symlinks and junctions from leading outside the folder
  const rel = path.relative(fs.realpathSync(root), path.join(fs.realpathSync(probe), path.relative(probe, full)));
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel) || /(^|[\\/])\.git([\\/]|$)/i.test(rel)) {
    throw new Error("that path is outside the chat folder or inside .git");
  }
  return full;
}

export function lineDiff(a, b) {
  if (a.length * b.length > 4e6) throw new Error("file too large to diff");
  const t = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) out.push(`  ${a[i++]}`), j++;
    else if (i < a.length && (j >= b.length || t[i + 1][j] >= t[i][j + 1])) out.push(`- ${a[i++]}`);
    else out.push(`+ ${b[j++]}`);
  }
  return out;
}

// preview when apply is false; writing requires the hash seen in the preview
export function editFile(root, { path: spec, content, apply, hash }) {
  const full = inside(root, String(spec));
  const exists = fs.existsSync(full);
  const old = exists ? fs.readFileSync(full, "utf8") : "";
  const now = crypto.createHash("sha1").update(old).digest("hex");
  const eol = old.includes("\r\n") ? "\r\n" : "\n";
  const next = String(content).replace(/\r?\n/g, "\n").replace(/\n?$/, "\n");
  const lines = (text) => (text ? text.replace(/\r/g, "").replace(/\n$/, "").split("\n") : []);
  if (!apply) return { path: full, isNew: !exists, hash: now, diff: lineDiff(lines(old), lines(next)) };
  if (hash !== now) throw new Error("file changed since the preview, review it again");
  fs.mkdirSync(path.dirname(full), { recursive: true });
  if (exists) fs.copyFileSync(full, `${full}.bak`);
  fs.writeFileSync(full, next.replace(/\n/g, eol), "utf8");
  return { path: full, written: true };
}
