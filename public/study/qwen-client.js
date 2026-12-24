// Qwen (OpenAI-compatible) client helpers for AI Assist.
// The model is served from a Kaggle session behind a Cloudflare tunnel
// and reached only through the Worker route POST /api/qwen, which holds
// the QWEN_API_KEY secret. No key ever reaches this browser code.
// Replies start with <think>...</think> reasoning, then the answer:
// the thinking is kept for the Live log, never shown as the answer.
(function (root) {
  "use strict";
  var MODEL = "qwen3.8-27b";
  var LABEL = "Qwen3.8-27B";

  // Split a (possibly partial, still-streaming) reply into thinking and
  // visible answer. An unclosed <think> means the model is still
  // reasoning: everything so far is thinking, answer is empty.
  function splitThink(raw) {
    var t = String(raw == null ? "" : raw);
    var open = t.indexOf("<think>");
    if (open < 0) {
      // A partial "<thi" at the very start is a think tag still arriving.
      if (/^\s*<\/?t?h?i?n?k?$/.test(t)) return { thinking: "", text: "", pending: true };
      return { thinking: "", text: t, pending: false };
    }
    var before = t.slice(0, open);
    var rest = t.slice(open + 7);
    var close = rest.indexOf("</think>");
    if (close < 0) return { thinking: rest, text: before, pending: true };
    return {
      thinking: rest.slice(0, close),
      text: (before + rest.slice(close + 8)).replace(/^\s+/, ""),
      pending: false,
    };
  }

  // One OpenAI-style SSE event -> content delta string ("" if none).
  function deltaText(ev) {
    if (!ev || typeof ev !== "object") return "";
    var c = ev.choices && ev.choices[0];
    if (!c) return "";
    if (c.delta && typeof c.delta.content === "string") return c.delta.content;
    if (c.message && typeof c.message.content === "string") return c.message.content;
    if (typeof c.text === "string") return c.text;
    return "";
  }
  function finishReason(ev) {
    var c = ev && ev.choices && ev.choices[0];
    return (c && c.finish_reason) || "";
  }

  // Plain words for every Qwen failure shape; never a raw code or key.
  function errorReason(status, j) {
    var e = String((j && (j.error && (j.error.message || j.error))) || "");
    if (e === "qwen_key_not_configured" || status === 501)
      return "Qwen is not connected yet: add QWEN_API_KEY (secret) and QWEN_BASE_URL in Cloudflare Worker studylab-board-assist1, Production runtime variables, then retry.";
    if (e === "qwen_upstream_unreachable" || e === "qwen_upstream_error" || status === 502 || status === 503 || status === 504)
      return "Qwen server is unreachable — the Kaggle session may have stopped, so its tunnel URL/key changed. Restart it and update QWEN_BASE_URL and QWEN_API_KEY in Cloudflare, then Retry.";
    if (status === 401 || status === 403)
      return "Qwen rejected the API key — update QWEN_API_KEY in Cloudflare (the key changes when the Kaggle session restarts), then Retry.";
    if (j && typeof j.message === "string" && /\s/.test(j.message))
      return j.message.replace(/Bearer\s+[^\s"']+/gi, "Bearer [REDACTED]").slice(0, 300);
    return "Qwen request failed (HTTP " + (status || 0) + "). Tap Retry.";
  }

  // Reasoning effort mapping (also enforced server-side in worker.js):
  // effort -> reasoning_effort param + chat_template_kwargs.enable_thinking
  // + max_tokens budget + a system instruction. If the upstream rejects
  // the optional params, the Worker retries without them, so the budget
  // and instruction still make the picker real, never decorative.
  var EFFORTS = {
    low:    { reasoning_effort: "low",    maxTokens: 1200, enableThinking: false,
      instruction: "Reasoning effort: low. Think briefly or not at all; answer directly and concisely." },
    medium: { reasoning_effort: "medium", maxTokens: 2500, enableThinking: true,
      instruction: "Reasoning effort: medium. Think through the problem briefly, then answer." },
    high:   { reasoning_effort: "high",   maxTokens: 5000, enableThinking: true,
      instruction: "Reasoning effort: high. Think carefully and thoroughly before answering." },
    max:    { reasoning_effort: "max",    maxTokens: 8000, enableThinking: true,
      instruction: "Reasoning effort: max. Reason exhaustively, check your work, then answer in full." },
  };
  function effort(name) { return EFFORTS[name] || EFFORTS.low; }

  var api = { MODEL: MODEL, LABEL: LABEL, EFFORTS: EFFORTS, effort: effort, splitThink: splitThink,
    deltaText: deltaText, finishReason: finishReason, errorReason: errorReason };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SLQwen = api;
})(typeof window !== "undefined" ? window : globalThis);
