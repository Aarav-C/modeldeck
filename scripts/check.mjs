// Syntax-checks every .mjs under bin/ src/ scripts/ and web/app.js; no dependencies.
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const files = ["bin", "src", "scripts"].flatMap((dir) =>
  readdirSync(dir).filter((f) => f.endsWith(".mjs")).map((f) => join(dir, f))
);
files.push(join("web", "app.js"));
let failed = 0;
for (const file of files) {
  const run = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (run.status !== 0) {
    failed++;
    console.error(run.stderr);
  }
}
console.log(`${files.length - failed}/${files.length} files OK`);
process.exit(failed ? 1 : 0);
