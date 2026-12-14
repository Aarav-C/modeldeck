export class ProviderError extends Error {
  constructor(message, { status = 0, hint = "", body = "" } = {}) {
    super(message);
    this.name = "ProviderError";
    this.status = status;
    this.hint = hint;
    this.body = body;
  }
}

export function apiKey(provider) {
  if (!provider.apiKeyEnv) return null;
  const value = process.env[provider.apiKeyEnv];
  return value && value.trim() ? value.trim() : null;
}

export function hasKey(provider) {
  return !provider.apiKeyEnv || Boolean(apiKey(provider));
}

function endpoint(provider, suffix) {
  return `${String(provider.baseUrl).replace(/\/+$/, "")}${suffix}`;
}

function headersFor(provider) {
  const headers = { "content-type": "application/json" };
  const key = apiKey(provider);
  if (key) headers.authorization = `Bearer ${key}`;
  return headers;
}

function mapHttpError(status, body, provider, entry) {
  const snippet = String(body ?? "").replace(/\s+/g, " ").slice(0, 300);
  if (status === 401 || status === 403) {
    return new ProviderError(`${provider.label}: key rejected (${status})`, {
      status,
      body: snippet,
      hint: `Check $env:${provider.apiKeyEnv}. Free key: ${provider.signup ?? "provider dashboard"}`
    });
  }
  if (status === 404) {
    return new ProviderError(`${provider.label}: model "${entry.model}" not found`, {
      status,
      body: snippet,
      hint: "Run /cloud to list models this key can actually use."
    });
  }
  if (status === 429) {
    return new ProviderError(`${provider.label}: rate limited or daily quota hit`, {
      status,
      body: snippet,
      hint: "Free tier exhausted. Switch with /model 3b, or wait for the reset."
    });
  }
  if (status === 400 || status === 422) {
    return new ProviderError(`${provider.label}: request rejected (${status})`, {
      status,
      body: snippet,
      hint: "The model may not support this message shape. Try /new then resend."
    });
  }
  if (status >= 500) {
    return new ProviderError(`${provider.label}: provider error (${status})`, {
      status,
      body: snippet,
      hint: "Not your fault. Retry with /retry or switch models."
    });
  }
  return new ProviderError(`${provider.label}: HTTP ${status}`, { status, body: snippet });
}

function networkError(err, provider) {
  const code = err?.cause?.code ?? err?.code ?? "";
  if (code === "ECONNREFUSED" || code === "ECONNRESET") {
    return new ProviderError(`${provider.label}: cannot connect (${code})`, {
      hint:
        provider.kind === "local"
          ? "Ollama is down. Run .\\scripts\\ai-start.ps1 in the workspace root."
          : "Network blocked it. Check VPN / firewall, then /retry."
    });
  }
  if (err?.name === "TimeoutError") {
    return new ProviderError(`${provider.label}: no data for too long`, {
      hint: "Model may be loading. Wait a moment and /retry."
    });
  }
  return new ProviderError(`${provider.label}: ${err?.message ?? err}`, { hint: "Retry with /retry." });
}

// Ollama's native /api/chat wants tool arguments as objects, not JSON strings
function nativeMessages(messages) {
  return messages.map((message) => {
    const out = { role: message.role, content: typeof message.content === "string" ? message.content : "" };
    if (Array.isArray(message.tool_calls) && message.tool_calls.length) {
      out.tool_calls = message.tool_calls.map((call) => {
        let args = call.function?.arguments;
        if (typeof args === "string") {
          try {
            args = JSON.parse(args || "{}");
          } catch {
            args = {};
          }
        }
        return { function: { name: call.function?.name ?? "", arguments: args ?? {} } };
      });
    }
    return out;
  });
}

export async function streamChat({
  provider,
  entry,
  messages,
  temperature,
  maxTokens,
  tools = null,
  signal,
  onDelta = () => {},
  onReasoning = () => {},
  idleTimeoutMs = 120000
}) {
  if (!hasKey(provider)) {
    throw new ProviderError(`${provider.label}: missing $env:${provider.apiKeyEnv}`, {
      hint: `Set it, then restart modeldeck: $env:${provider.apiKeyEnv}="your-key"  (free: ${provider.signup})`
    });
  }

  const body = {
    model: entry.model,
    messages,
    stream: true,
    stream_options: { include_usage: true }
  };
  if (temperature != null) body.temperature = temperature;
  if (maxTokens) body.max_tokens = maxTokens;
  if (tools?.length) body.tools = tools;

  // Ollama's /v1 endpoint ignores context size, so local models use /api/chat
  const native = provider.kind === "local" && /\/v1\/?$/.test(provider.baseUrl);
  let url = endpoint(provider, "/chat/completions");
  if (native) {
    url = provider.baseUrl.replace(/\/v1\/?$/, "/api/chat");
    body.messages = nativeMessages(messages);
    delete body.stream_options;
    delete body.temperature;
    delete body.max_tokens;
    body.options = { num_ctx: entry.ctx, temperature: temperature ?? undefined, num_predict: maxTokens };
    body.keep_alive = "30m";
  }

  const controller = new AbortController();
  let abortedByUser = false;
  const onAbort = () => {
    abortedByUser = true;
    controller.abort();
  };
  signal?.addEventListener("abort", onAbort, { once: true });

  let watchdog = null;
  const kick = () => {
    if (watchdog) clearTimeout(watchdog);
    watchdog = setTimeout(() => controller.abort(new Error("idle timeout")), idleTimeoutMs);
  };

  let content = "";
  let usage = null;
  let finishReason = null;
  let firstByteAt = 0;
  const started = Date.now();
  const calls = [];

  const mergeCall = (raw) => {
    if (!raw?.function?.name && !raw?.function?.arguments) return;
    const key = raw.index ?? calls.length;
    let call = calls.find((c) => c.key === key);
    if (!call) {
      call = { key, id: raw.id ?? "", type: "function", function: { name: "", arguments: "" } };
      calls.push(call);
    }
    if (raw.id) call.id = raw.id;
    if (raw.function?.name && !call.function.name.endsWith(raw.function.name)) {
      call.function.name += raw.function.name;
    }
    const args = raw.function?.arguments;
    if (typeof args === "string") call.function.arguments += args;
    else if (args && typeof args === "object") call.function.arguments += JSON.stringify(args);
  };

  const finalCalls = () =>
    calls
      .filter((c) => c.function.name)
      .map(({ key, ...rest }, index) => ({ ...rest, id: rest.id || `call_${index}` }));

  try {
    kick();
    const response = await fetch(url, {
      method: "POST",
      headers: headersFor(provider),
      body: JSON.stringify(body),
      signal: controller.signal
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw mapHttpError(response.status, text, provider, entry);
    }
    if (!response.body) throw new ProviderError(`${provider.label}: empty response body`);

    firstByteAt = Date.now();
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    read: while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      kick();
      buffer += decoder.decode(value, { stream: true });

      let newline;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).replace(/\r$/, "");
        buffer = buffer.slice(newline + 1);
        if (!native && !line.startsWith("data:")) continue;
        const data = native ? line.trim() : line.slice(5).trim();
        if (data === "[DONE]") break read;
        if (!data) continue;

        let event;
        try {
          event = JSON.parse(data);
        } catch {
          continue;
        }
        if (native && !event.error) {
          event = {
            choices: [
              {
                delta: {
                  content: event.message?.content ?? "",
                  tool_calls: event.message?.tool_calls
                },
                finish_reason: event.done_reason
              }
            ],
            usage: event.done ? { prompt_tokens: event.prompt_eval_count, completion_tokens: event.eval_count } : null
          };
        }
        if (event.error) {
          throw new ProviderError(
            `${provider.label}: ${event.error.message ?? JSON.stringify(event.error)}`,
            { status: event.error.code ?? 0, hint: "Switch models with /model." }
          );
        }
        if (event.usage) usage = event.usage;
        const choice = event.choices?.[0];
        if (!choice) continue;
        const delta = choice.delta ?? {};
        if (typeof delta.content === "string" && delta.content.length) {
          content += delta.content;
          onDelta(delta.content);
        } else if (typeof delta.reasoning_content === "string" && delta.reasoning_content.length) {
          onReasoning(delta.reasoning_content);
        }
        if (Array.isArray(delta.tool_calls)) for (const call of delta.tool_calls) mergeCall(call);
        if (choice.finish_reason) finishReason = choice.finish_reason;
      }
    }

    return {
      content,
      usage,
      finishReason,
      toolCalls: finalCalls(),
      aborted: false,
      firstByteMs: firstByteAt - started,
      elapsedMs: Date.now() - started
    };
  } catch (err) {
    if (abortedByUser) {
      return {
        content,
        usage,
        finishReason: "aborted",
        toolCalls: finalCalls(),
        aborted: true,
        firstByteMs: firstByteAt ? firstByteAt - started : 0,
        elapsedMs: Date.now() - started
      };
    }
    if (err instanceof ProviderError) throw err;
    if (err?.name === "AbortError") {
      if (content) {
        return {
          content,
          usage,
          finishReason: "timeout",
          toolCalls: finalCalls(),
          aborted: true,
          firstByteMs: firstByteAt ? firstByteAt - started : 0,
          elapsedMs: Date.now() - started
        };
      }
      throw new ProviderError(`${provider.label}: timed out before any output`, {
        hint: "If this is a local model it may still be loading. /retry in a few seconds."
      });
    }
    throw networkError(err, provider);
  } finally {
    if (watchdog) clearTimeout(watchdog);
    signal?.removeEventListener("abort", onAbort);
  }
}

export async function listProviderModels(provider, { timeoutMs = 15000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(endpoint(provider, "/models"), {
      headers: headersFor(provider),
      signal: controller.signal
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw mapHttpError(response.status, text, provider, { model: "*" });
    }
    const json = await response.json();
    return Array.isArray(json.data) ? json.data : [];
  } catch (err) {
    if (err instanceof ProviderError) throw err;
    if (err?.name === "AbortError") {
      throw new ProviderError(`${provider.label}: /models timed out`, { hint: "Try again." });
    }
    throw networkError(err, provider);
  } finally {
    clearTimeout(timer);
  }
}

export async function checkProvider(provider) {
  if (!hasKey(provider)) {
    return { state: "no-key", detail: `set $env:${provider.apiKeyEnv}` };
  }
  const started = Date.now();
  try {
    const models = await listProviderModels(provider);
    return { state: "ok", detail: `${models.length} models`, ms: Date.now() - started };
  } catch (err) {
    return { state: "error", detail: err.message, ms: Date.now() - started };
  }
}
