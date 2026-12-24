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
    var close = t.indexOf("</think>");
    // Live shape (2026-12-24): reasoning with NO opening tag, then
    // "</think>", then the answer. Everything before that first
    // closing tag is thinking; the answer follows it. (Also covers
    // an answer that arrived before a later think block.)
    if (close >= 0 && (open < 0 || close < open)) {
      var after = t.slice(close + 8);
      var inner = splitThink(after);
      return { thinking: t.slice(0, close) + inner.thinking,
        text: inner.text.replace(/^\s+/, ""), pending: inner.pending };
    }
    if (open < 0) {
      // A partial "<thi" at the very start is a think tag still arriving.
      if (/^\s*<\/?t?h?i?n?k?$/.test(t)) return { thinking: "", text: "", pending: true };
      // A partial "</thi" at the end may still become a closing tag:
      // hold only that fragment back, show the rest.
      var partial = t.match(/<\/?t?h?i?n?k?$/);
      if (partial && partial[0].length > 1)
        return { thinking: "", text: t.slice(0, t.length - partial[0].length), pending: true };
      return { thinking: "", text: t, pending: false };
    }
    var before = t.slice(0, open);
    var rest = t.slice(open + 7);
    var closeAt = rest.indexOf("</think>");
    if (closeAt < 0) return { thinking: rest, text: before, pending: true };
    var tail = splitThink(rest.slice(closeAt + 8));
    return {
      thinking: rest.slice(0, closeAt) + tail.thinking,
      text: (before + tail.text).replace(/^\s+/, ""),
      pending: tail.pending,
    };
  }

  // Content can be a string or an array of parts ({type:"text",text}).
  function contentText(v) {
    if (typeof v === "string") return v;
    if (Array.isArray(v)) return v.map(function (p) {
      return typeof p === "string" ? p : String((p && (p.text || p.content)) || "");
    }).join("");
    return "";
  }
  // One OpenAI-style SSE event -> content delta string ("" if none).
  function deltaText(ev) {
    if (!ev || typeof ev !== "object") return "";
    var c = ev.choices && ev.choices[0];
    if (!c) return contentText(ev.text);
    if (c.delta) return contentText(c.delta.content);
    if (c.message) return contentText(c.message.content);
    return contentText(c.text);
  }
  // Reasoning may ride in its own field (llama.cpp reasoning_content)
  // instead of <think> tags inside content.
  function reasoningText(ev) {
    if (!ev || typeof ev !== "object") return "";
    var c = ev.choices && ev.choices[0];
    if (!c) return "";
    var d = c.delta || c.message || {};
    return contentText(d.reasoning_content) || contentText(d.reasoning) ||
      contentText(c.reasoning_content) || "";
  }
  // Final visible text: never empty when the model sent anything.
  // If only thinking arrived (unclosed think / reasoning field only),
  // show that rather than "no answer text".
  function finalText(raw, reasoning) {
    var parts = splitThink(raw);
    var thinking = String(reasoning || "") + parts.thinking;
    var text = parts.text.trim() ? parts.text : thinking.trim();
    return { thinking: thinking, text: text, pending: parts.pending };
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
    if (e === "qwen_upstream_timeout" || status === 504)
      return "Qwen timed out — it runs at about 12 tokens/sec, one request at a time, so a long reply or a queued request can take minutes. Tap Retry, or lower the reasoning effort for a shorter reply.";
    if (e === "qwen_tunnel_blocked")
      return "Qwen tunnel blocked the request (HTTP 403 from Cloudflare, not the model) — the Kaggle session/tunnel needs restarting or a stable tunnel. Restart it and update QWEN_BASE_URL and QWEN_API_KEY in Cloudflare, then Retry.";
    if (e === "qwen_upstream_unreachable")
      return "Qwen server is unreachable — the Kaggle session may have stopped, so its tunnel URL/key changed. Restart it and update QWEN_BASE_URL and QWEN_API_KEY in Cloudflare, then Retry.";
    if (e === "qwen_upstream_error" || status === 502 || status === 503)
      // Upstream answered with an error (e.g. HTTP 500): do NOT call
      // it unreachable — show the real status/detail for debugging.
      return (j && typeof j.message === "string" && /\s/.test(j.message))
        ? j.message.replace(/Bearer\s+[^\s"']+/gi, "Bearer [REDACTED]").slice(0, 300)
        : "Qwen server error (HTTP " + ((j && j.upstream_status) || status || 0) + "). Tap Retry.";
    if (e === "qwen_key_rejected" || status === 401)
      return "Qwen rejected the API key — update QWEN_API_KEY in Cloudflare (the key changes when the Kaggle session restarts), then Retry.";
    if (status === 403)
      return "Qwen tunnel blocked the request (HTTP 403) — restart the Kaggle session/tunnel and update QWEN_BASE_URL and QWEN_API_KEY in Cloudflare, then Retry.";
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

  // Qwen-only client timeouts (other models keep the board defaults).
  // ~12 tok/s, one request at a time upstream: the first token can wait
  // in queue, and a full effort budget takes maxTokens/12 seconds.
  // Idle (no chunk at all) 180s; overall = budget time + 180s queue/
  // startup headroom, so low 280s / medium 389s / high 597s / max 847s.
  function timeouts(name) {
    return { idle: 180000,
      overall: Math.round(effort(name).maxTokens / 12) * 1000 + 180000 };
  }

  var api = { MODEL: MODEL, LABEL: LABEL, EFFORTS: EFFORTS, effort: effort, timeouts: timeouts,
    splitThink: splitThink, deltaText: deltaText, reasoningText: reasoningText,
    contentText: contentText, finalText: finalText, finishReason: finishReason,
    errorReason: errorReason };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SLQwen = api;
})(typeof window !== "undefined" ? window : globalThis);
