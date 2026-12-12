import { spawnSync } from "node:child_process";

export const AI_PROCESSES = ["ollama app.exe", "ollama.exe", "llama-server.exe", "LM Studio.exe"];

// force-closes local model runtimes, then reports any that survived
export function stopLocalAi() {
  if (process.platform !== "win32") throw new Error("the AI off switch only works on Windows");
  const run = (cmd, args) => spawnSync(cmd, args, { encoding: "utf8", windowsHide: true });
  for (const name of AI_PROCESSES) run("taskkill", ["/F", "/T", "/IM", name]);
  const list = run("tasklist", ["/FO", "CSV", "/NH"]);
  if (list.status !== 0) throw new Error("could not verify, check Task Manager");
  return AI_PROCESSES.filter((name) => list.stdout.toLowerCase().includes(`"${name.toLowerCase()}"`));
}
