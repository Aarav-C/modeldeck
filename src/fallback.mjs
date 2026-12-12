import { streamChat } from "./provider.mjs";
import { providerOf, resolveModel } from "./config.mjs";
import { estimateTokens, trimMessages } from "./chat.mjs";

// Retries on 429/5xx with the model named in "fallback". Never goes local -> cloud.
export async function streamWithFallback({ cfg, entry, messages, onNotice = () => {}, ...options }) {
  const tried = new Set();
  let current = entry;
  while (true) {
    tried.add(current.id);
    const provider = providerOf(cfg, current);
    const trimmed = trimMessages(messages, current.ctx);
    const dropped = messages.length - trimmed.length;
    if (dropped) onNotice(`${dropped} old message(s) left out to fit ${current.label}`);
    if (current.ctx && estimateTokens(trimmed) > current.ctx) onNotice("attached files may not fit this model's context");

    let wrote = false;
    try {
      const result = await streamChat({
        ...options,
        provider,
        entry: current,
        messages: trimmed,
        onDelta: (delta) => {
          wrote = true;
          options.onDelta?.(delta);
        }
      });
      return { ...result, entry: current };
    } catch (err) {
      const retryable = err.status === 429 || err.status >= 500;
      if (wrote || !retryable || !current.fallback || provider.kind === "local") throw err;
      const next = resolveModel(cfg, current.fallback);
      if (tried.has(next.id)) throw err;
      onNotice(`${current.label} failed (${err.status}), using ${next.label}`);
      current = next;
    }
  }
}
