// Shared provider client: catalog, upstream request shaping and
// Claude/Gemini -> Responses translation. Used by the browser for
// direct provider calls with the user's Settings key, and by the
// Cloudflare Worker stateless proxy fallback (key forwarded
// per-request, never stored or logged). No key lives in this file.
(function (root) {
"use strict";
const PROVIDERS = {
  meta: { label: "Meta", models: ["muse-wonder-1.0", "muse-ember-1.1", "muse-spark-1.3"] },
  claude: { label: "Claude", models: ["claude-sonnet-4-5"] },
  gemini: { label: "Gemini", models: ["gemini-2.5-flash", "gemini-2.5-flash-lite"] },
  chatgpt: { label: "ChatGPT", models: ["gpt-5-mini"] },
};
function providerCatalog() {
  return Object.keys(PROVIDERS).map((id) => ({
    id, label: PROVIDERS[id].label, models: PROVIDERS[id].models,
    available: false, userKey: true,
  }));
}
function cleanKeyMessage(text, apiKey) {
  let t = String(text || "").slice(0, 400);
  if (apiKey) t = t.split(apiKey).join("[REDACTED]");
  return t.replace(/Bearer\s+[^\s"']+/gi, "Bearer [REDACTED]");
}
function msgText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content))
    return content.map((c) => (c && typeof c.text === "string" ? c.text : "")).join("");
  return "";
}
function splitMsgs(input) {
  const system = [], messages = [];
  for (const m of Array.isArray(input) ? input : []) {
    if (!m || typeof m !== "object") continue;
    const text = msgText(m.content);
    if (!text) continue;
    if (m.role === "system" || m.role === "developer") system.push(text);
    else messages.push({ role: m.role === "assistant" ? "assistant" : "user", content: text });
  }
  if (!messages.length) messages.push({ role: "user", content: "Hi" });
  // Claude/Gemini want the first turn to be the user's.
  if (messages[0].role === "assistant") messages.unshift({ role: "user", content: "Continue." });
  return { system: system.join("\n\n"), messages };
}
function num(v, d, min, max) {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d;
}
function upstreamRequest(provider, payload, apiKey, opts) {
  const stream = payload.stream !== false;
  const maxTokens = Math.round(num(payload.max_output_tokens, 2500, 64, 32000));
  const tools = Array.isArray(payload.tools) ? payload.tools : [];
  const webSearch = tools.some((t) => t && t.type === "web_search");
  const fns = tools.filter((t) => t && t.type === "function" && /^[A-Za-z0-9_.-]{1,64}$/.test(t.name || ""));
  if (provider === "meta" || provider === "chatgpt") {
    const effort = ["low", "medium", "high", "max"].includes(payload.reasoning?.effort)
      ? payload.reasoning.effort : "low";
    const body = { model: payload.model, input: payload.input, stream,
      max_output_tokens: maxTokens,
      reasoning: { effort: provider === "chatgpt" && effort === "max" ? "high" : effort } };
    if (provider === "meta") {
      body.temperature = num(payload.temperature, 0.4, 0, 2);
      body.top_p = num(payload.top_p, 0.95, 0, 1);
      if (payload.prompt_cache_key) body.prompt_cache_key = String(payload.prompt_cache_key).slice(0, 128);
      if (payload.prompt_cache_retention) body.prompt_cache_retention = "24h";
    } else if (payload.prompt_cache_key) {
      body.prompt_cache_key = String(payload.prompt_cache_key).slice(0, 128);
    }
    if (tools.length) body.tools = tools;
    if (payload.text) body.text = payload.text;
    return {
      url: provider === "meta" ? "https://api.meta.ai/v1/responses" : "https://api.openai.com/v1/responses",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", Accept: "text/event-stream" },
      body,
    };
  }
  const { system, messages } = splitMsgs(payload.input);
  if (provider === "claude") {
    const body = { model: payload.model, max_tokens: maxTokens, stream,
      temperature: num(payload.temperature, 0.4, 0, 1), messages };
    if (system) body.system = system;
    const ct = [];
    if (webSearch) ct.push({ type: "web_search_20250305", name: "web_search" });
    for (const t of fns) ct.push({ name: t.name, description: String(t.description || "").slice(0, 500),
      input_schema: t.parameters && typeof t.parameters === "object" ? t.parameters : { type: "object", properties: {} } });
    if (ct.length) body.tools = ct;
    return { url: "https://api.anthropic.com/v1/messages",
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01",
        // Anthropic allows direct browser calls only with this opt-in.
        ...(opts && opts.direct ? { "anthropic-dangerous-direct-browser-access": "true" } : {}),
        "Content-Type": "application/json", Accept: "text/event-stream" }, body };
  }
  // gemini
  const body = {
    contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }] })),
    generationConfig: { temperature: num(payload.temperature, 0.4, 0, 2),
      topP: num(payload.top_p, 0.95, 0, 1), maxOutputTokens: maxTokens },
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  const gt = [];
  if (webSearch) gt.push({ google_search: {} });
  if (fns.length) gt.push({ functionDeclarations: fns.map((t) => ({ name: t.name,
    description: String(t.description || "").slice(0, 500),
    parameters: t.parameters && typeof t.parameters === "object" ? t.parameters : { type: "object", properties: {} } })) });
  if (gt.length) body.tools = gt;
  return { url: "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(payload.model) + ":" + (stream ? "streamGenerateContent?alt=sse" : "generateContent"),
    headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json", Accept: "text/event-stream" }, body };
}
function responsesJson(text, calls, usage, incompleteReason) {
  const output = [];
  if (text) output.push({ type: "message", role: "assistant",
    content: [{ type: "output_text", text, annotations: [] }] });
  for (const c of calls || []) output.push({ type: "function_call", name: c.name,
    arguments: typeof c.arguments === "string" ? c.arguments : JSON.stringify(c.arguments || {}),
    call_id: c.call_id || c.name });
  const out = { status: incompleteReason ? "incomplete" : "completed",
    output_text: text || "", output, usage: usage || null };
  if (incompleteReason) out.incomplete_details = { reason: incompleteReason };
  return out;
}
function translateJson(provider, j) {
  if (provider === "claude") {
    let text = ""; const calls = [];
    for (const b of Array.isArray(j.content) ? j.content : []) {
      if (b?.type === "text") text += b.text || "";
      else if (b?.type === "tool_use") calls.push({ name: b.name, arguments: b.input || {}, call_id: b.id });
    }
    return responsesJson(text, calls,
      j.usage ? { input_tokens: j.usage.input_tokens ?? null, output_tokens: j.usage.output_tokens ?? null } : null,
      j.stop_reason === "max_tokens" ? "max_output_tokens" : "");
  }
  const cand = (Array.isArray(j.candidates) ? j.candidates[0] : null) || {};
  let text = ""; const calls = [];
  for (const part of cand.content?.parts || []) {
    if (typeof part.text === "string" && !part.thought) text += part.text;
    else if (part.functionCall) calls.push({ name: part.functionCall.name,
      arguments: part.functionCall.args || {}, call_id: part.functionCall.name });
  }
  const u = j.usageMetadata || {};
  return responsesJson(text, calls,
    { input_tokens: u.promptTokenCount ?? null, output_tokens: u.candidatesTokenCount ?? null },
    cand.finishReason === "MAX_TOKENS" ? "max_output_tokens" : "");
}
function translateStream(provider, upstreamBody) {
  const enc = new TextEncoder(), dec = new TextDecoder();
  let buf = "", text = "", usage = null, incomplete = "", tool = null;
  const calls = [];
  return new ReadableStream({
    async start(controller) {
      const send = (obj) => controller.enqueue(enc.encode("data: " + JSON.stringify(obj) + "\n\n"));
      const delta = (t) => { if (t) { text += t; send({ type: "response.output_text.delta", delta: t }); } };
      const onEvent = (ev) => {
        if (!ev || typeof ev !== "object") return;
        if (provider === "claude") {
          if (ev.type === "content_block_start" && ev.content_block?.type === "tool_use")
            tool = { name: ev.content_block.name, args: "", call_id: ev.content_block.id };
          else if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") delta(ev.delta.text || "");
          else if (ev.type === "content_block_delta" && ev.delta?.type === "input_json_delta" && tool)
            tool.args += ev.delta.partial_json || "";
          else if (ev.type === "content_block_stop" && tool) { calls.push({ name: tool.name, arguments: tool.args || "{}", call_id: tool.call_id }); tool = null; }
          else if (ev.type === "message_delta") {
            if (ev.delta?.stop_reason === "max_tokens") incomplete = "max_output_tokens";
            if (ev.usage) usage = { input_tokens: usage?.input_tokens ?? null, output_tokens: ev.usage.output_tokens ?? null };
          } else if (ev.type === "message_start" && ev.message?.usage)
            usage = { input_tokens: ev.message.usage.input_tokens ?? null, output_tokens: null };
          else if (ev.type === "error") incomplete = incomplete || "provider_error";
        } else { // gemini chunk
          const cand = (Array.isArray(ev.candidates) ? ev.candidates[0] : null) || {};
          for (const part of cand.content?.parts || []) {
            if (typeof part.text === "string" && !part.thought) delta(part.text);
            else if (part.functionCall) calls.push({ name: part.functionCall.name,
              arguments: part.functionCall.args || {}, call_id: part.functionCall.name });
          }
          if (cand.finishReason === "MAX_TOKENS") incomplete = "max_output_tokens";
          if (ev.usageMetadata) usage = { input_tokens: ev.usageMetadata.promptTokenCount ?? null,
            output_tokens: ev.usageMetadata.candidatesTokenCount ?? null };
        }
      };
      const reader = upstreamBody.getReader();
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let idx;
          while ((idx = buf.indexOf("\n\n")) >= 0) {
            const block = buf.slice(0, idx); buf = buf.slice(idx + 2);
            for (const line of block.split("\n")) {
              const t = line.replace(/\r$/, "");
              if (!t.startsWith("data:")) continue;
              const data = t.slice(5).trim();
              if (!data || data === "[DONE]") continue;
              try { onEvent(JSON.parse(data)); } catch {}
            }
          }
        }
        buf += dec.decode();
        for (const line of buf.split("\n")) {
          const t = line.replace(/\r$/, "");
          if (t.startsWith("data:")) { try { onEvent(JSON.parse(t.slice(5).trim())); } catch {} }
        }
      } catch { incomplete = incomplete || "stream_error"; }
      const final = responsesJson(text, calls, usage, incomplete);
      send({ type: incomplete ? "response.incomplete" : "response.completed", response: final });
      controller.close();
    },
  });
}
// Live model list: GET the provider's own models endpoint with the
// user's key (no generation, no credits). Parse to plain model ids.
function modelsRequest(provider, apiKey, opts) {
  if (provider === "gemini") return {
    url: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=200",
    headers: { "x-goog-api-key": apiKey, Accept: "application/json" } };
  if (provider === "claude") return {
    url: "https://api.anthropic.com/v1/models?limit=100",
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01",
      ...(opts && opts.direct ? { "anthropic-dangerous-direct-browser-access": "true" } : {}),
      Accept: "application/json" } };
  if (provider === "meta") return {
    url: "https://api.meta.ai/v1/models",
    headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" } };
  return { url: "https://api.openai.com/v1/models",
    headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" } };
}
function parseModels(provider, j) {
  let ids = [];
  if (provider === "gemini") {
    for (const m of (j && j.models) || []) {
      const methods = m.supportedGenerationMethods || m.supportedActions || [];
      if (methods.length && !methods.includes("generateContent")) continue;
      const id = String(m.name || "").replace(/^models\//, "");
      if (id) ids.push(id);
    }
  } else {
    for (const m of (j && j.data) || []) if (m && m.id) ids.push(String(m.id));
  }
  return [...new Set(ids)].sort();
}
function modelError(provider, status, j, text, apiKey) {
  const detail = (j && ((j.error && (j.error.message || j.error.status)) || j.message)) || text || "";
  const label = (PROVIDERS[provider] || {}).label || provider;
  return cleanKeyMessage(detail || (label + " model list failed (HTTP " + status + ")."), apiKey) +
    " (HTTP " + status + ")";
}
const api = { PROVIDERS, providerCatalog, cleanKeyMessage, upstreamRequest,
  translateJson, translateStream, responsesJson, modelsRequest, parseModels, modelError };
if (typeof module !== "undefined" && module.exports) module.exports = api;
root.SLProviderClient = api;
})(typeof window !== "undefined" ? window : globalThis);
