const COLOR = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;

const plain = (s) => String(s);
const wrap = (code) => (s) => (COLOR ? `\x1b[${code}m${s}\x1b[0m` : plain(s));

export const c = {
  dim: wrap(2),
  bold: wrap(1),
  cyan: wrap(36),
  green: wrap(32),
  yellow: wrap(33),
  red: wrap(31),
  mag: wrap(35),
  blue: wrap(34)
};

export const enabled = COLOR;

export function clearLine() {
  if (process.stdout.isTTY) process.stdout.write("\r\x1b[K");
}

export function spinner(label) {
  const frames = ["|", "/", "-", "\\"];
  let index = 0;
  let timer = null;
  let started = 0;
  const draw = () => {
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    process.stdout.write(`\r${c.dim(`${frames[index++ % 4]} ${label} ${secs}s`)}\x1b[K`);
  };
  return {
    start() {
      if (!process.stdout.isTTY) return this;
      started = Date.now();
      draw();
      timer = setInterval(draw, 120);
      return this;
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
      clearLine();
      return this;
    }
  };
}

export function table(headers, rows) {
  const widths = headers.map((h, i) =>
    Math.max(String(h).length, ...rows.map((r) => String(r[i] ?? "").length))
  );
  const line = (cells, paint) =>
    cells.map((cell, i) => paint(String(cell ?? "").padEnd(widths[i]))).join("  ");
  const rule = widths.map((w) => (w ? "-".repeat(w) : "")).join("  ").trimEnd();
  const out = [line(headers, c.bold), c.dim(rule)];
  for (const row of rows) out.push(line(row, (s) => s));
  return out.join("\n");
}

export function humanTokens(n) {
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n < 1000) return String(n);
  if (n < 1e6) {
    const k = n / 1000;
    return `${k < 10 ? k.toFixed(1) : Math.round(k)}k`;
  }
  const m = n / 1e6;
  return `${m < 10 ? m.toFixed(1) : Math.round(m)}M`;
}

export function humanSeconds(ms) {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m${Math.round((ms % 60000) / 1000)}s`;
}

export function truncate(text, max) {
  const s = String(text);
  return s.length <= max ? s : `${s.slice(0, max)}\n... [${s.length - max} chars cut]`;
}
