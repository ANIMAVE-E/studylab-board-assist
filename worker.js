import { assistBoards, BoardChatStore } from "./chat-store.js";
export { BoardChatStore };
// Cloudflare Worker entry for Study Lab Board + AI Assist.
//
// Serves the static board from Workers Static Assets (env.ASSETS) and
// proxies POST /api/meta to the Meta Responses API using the
// META_API_KEY secret (set in the Cloudflare dashboard /
// `wrangler secret put META_API_KEY` — never commit the key), and
// POST /api/qwen to the Qwen OpenAI-compatible endpoint using the
// QWEN_API_KEY secret + QWEN_BASE_URL runtime variable (see
// brain/QWEN-API.md — never commit the key).
//
// GitHub Pages keeps working unchanged: it serves index.html directly
// and never runs this file.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/meta") {
      return proxyMeta(request, env);
    }
    if (url.pathname === "/api/qwen") {
      return proxyQwen(request, env);
    }
    if (url.pathname === "/api/log") {
      return receiveLog(request, env);
    }
    if (url.pathname === "/api/log/latest") {
      return latestLog(request, env, url);
    }
    if (url.pathname === "/api/tutor") {
      if (request.method === "GET" && url.searchParams.get("info"))
        return json({ model: "muse-spark-1.3",
          choices: { models: [], efforts: [] }, providers: [] }, 200);
      return json({ error: "local_only",
        message: "Use /api/meta on this host." }, 501);
    }
    if (url.pathname === "/api/assist-boards") {
      return assistBoards(request,env,url);
    }

    // Everything else: static assets (index.html, public/study/**, ...).
    return env.ASSETS.fetch(request);
  },
};

async function proxyMeta(request, env) {
  if (request.method !== "POST") {
    return json({ error: "method_not_allowed", message: "Use POST." }, 405);
  }

  const apiKey = env.META_API_KEY;
  if (!apiKey) {
    return json(
      {
        error: "meta_key_not_configured",
        message:
          "No Meta API key: set META_API_KEY secret on this Worker.",
      },
      501
    );
  }

  let body;
  try {
    body = await request.text();
    JSON.parse(body); // validate before forwarding
  } catch {
    return json({ error: "bad_request", message: "Body must be JSON." }, 400);
  }

  let upstream;
  try {
    upstream = await fetch("https://api.meta.ai/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body,
    });
  } catch (err) {
    return json(
      { error: "upstream_unreachable", message: String(err && err.message || err) },
      502
    );
  }

  // Stream the response straight through (SSE when stream:true).
  const headers = new Headers();
  const contentType = upstream.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  headers.set("cache-control", "no-store");

  return new Response(upstream.body, {
    status: upstream.status,
    headers,
  });
}

// ---- Qwen (Kaggle session, OpenAI-compatible) ----------------------
// POST /api/qwen {model?, messages[], temperature?, top_p?,
// max_tokens?, stream?} -> upstream POST {QWEN_BASE_URL}/v1/chat/completions
// with Bearer QWEN_API_KEY. Both are Production *runtime* variables on
// Worker studylab-board-assist1 (QWEN_API_KEY as a secret), NOT Builds
// variables. The tunnel URL/key change whenever the Kaggle session
// restarts, so QWEN_BASE_URL is a variable; the default below is only
// the current tunnel so the first setup needs just the key. Optional
// QWEN_MODEL overrides the upstream model id. Setup: brain/QWEN-API.md.
const QWEN_DEFAULT_BASE_URL =
  "https://characterized-rush-isaac-classics.trycloudflare.com";
const QWEN_DEFAULT_MODEL = "Qwen3.8-27B Q4_K_M";

function qwenBaseUrl(env) {
  // Accept the bare tunnel origin, but also tolerate QWEN_BASE_URL
  // pasted as .../v1 or the full .../v1/chat/completions endpoint.
  return String(env.QWEN_BASE_URL || QWEN_DEFAULT_BASE_URL).trim()
    .replace(/\/+$/, "")
    .replace(/\/v1\/chat\/completions$/, "")
    .replace(/\/v1$/, "");
}
function qwenContentText(v) {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map((p) =>
    typeof p === "string" ? p : String((p && (p.text || p.content)) || "")).join("");
  return "";
}
function splitQwenThink(raw, reasoning) {
  const t = String(raw == null ? "" : raw);
  const open = t.indexOf("<think>");
  const close = t.indexOf("</think>");
  let thinking = String(reasoning || ""), text = "";
  if (close >= 0 && (open < 0 || close < open)) {
    // Live shape: reasoning with no opening tag, then </think>, answer.
    const inner = splitQwenThink(t.slice(close + 8));
    thinking += t.slice(0, close) + inner.thinking;
    text = inner.text.replace(/^\s+/, "");
  } else if (open < 0) {
    text = t;
  } else {
    const rest = t.slice(open + 7);
    const closeAt = rest.indexOf("</think>");
    if (closeAt < 0) {
      thinking += rest;
      text = t.slice(0, open);
    } else {
      const tail = splitQwenThink(rest.slice(closeAt + 8));
      thinking += rest.slice(0, closeAt) + tail.thinking;
      text = (t.slice(0, open) + tail.text).replace(/^\s+/, "");
    }
  }
  // Never return empty when the model sent anything: if only
  // thinking arrived, surface it as the answer.
  if (!text.trim() && thinking.trim()) text = thinking.trim();
  return { thinking, text };
}
function qwenJsonReply(data, fallbackModel) {
  const choice = (data.choices && data.choices[0]) || {};
  const msg = choice.message || choice.delta || {};
  const raw = qwenContentText(msg.content) || qwenContentText(choice.text) ||
    qwenContentText(data.text);
  const reasoning = qwenContentText(msg.reasoning_content) ||
    qwenContentText(msg.reasoning) || qwenContentText(choice.reasoning_content);
  const parts = splitQwenThink(raw, reasoning);
  return { ok: true, model: data.model || fallbackModel,
    text: parts.text, thinking: parts.thinking.slice(0, 4000),
    finish_reason: choice.finish_reason || "" };
}

// Live 2026-12-24: upstream 500s fast when the total prompt grows past
// ~25-30k chars (board system ~7k + full board state + history).
// Cap the Qwen prompt, shrinking board state first, then oldest
// history, then system middle — question and draw format survive.
const QWEN_MAX_PROMPT_CHARS = 22000;
function shrinkQwenMessages(messages, cap) {
  let msgs = messages.map((m) => ({ role: m.role, content: m.content }));
  const total = () => msgs.reduce((n, m) => n + m.content.length, 0);
  if (total() <= cap) return msgs;
  // 1. Truncate the board-state block in the last user message.
  for (let i = msgs.length - 1; i >= 0 && total() > cap; i--) {
    const at = msgs[i].content.indexOf("[Current board");
    if (at < 0) continue;
    const head = msgs[i].content.slice(0, at);
    const keep = Math.max(0, cap - (total() - msgs[i].content.length) - head.length - 80);
    msgs[i] = { role: msgs[i].role, content: head +
      msgs[i].content.slice(at, at + keep) +
      "\n...[board state truncated to fit Qwen context]]" };
  }
  // 2. Drop oldest history (keep system + last message).
  while (total() > cap && msgs.length > 2) {
    const idx = msgs.findIndex((m, i) => i < msgs.length - 1 && m.role !== "system");
    if (idx < 0) break;
    msgs.splice(idx, 1);
  }
  // 3. Truncate remaining non-system, non-last messages.
  for (let i = 0; i < msgs.length - 1 && total() > cap; i++) {
    if (msgs[i].role === "system") continue;
    msgs[i] = { role: msgs[i].role, content: msgs[i].content.slice(0, 400) };
  }
  // 4. System middle out (head holds chat/board + draw format).
  for (let i = 0; i < msgs.length && total() > cap; i++) {
    if (msgs[i].role !== "system") continue;
    const over = total() - cap, c = msgs[i].content;
    const keep = Math.max(2000, c.length - over - 60);
    msgs[i] = { role: "system", content: c.slice(0, Math.floor(keep * 0.8)) +
      "\n...[tool knowledge truncated to fit Qwen context]...\n" +
      c.slice(c.length - Math.ceil(keep * 0.2)) };
  }
  // 5. Last message head (the question comes first).
  if (total() > cap) {
    const last = msgs[msgs.length - 1];
    const keep = Math.max(500, last.content.length - (total() - cap));
    msgs[msgs.length - 1] = { role: last.role,
      content: last.content.slice(0, keep) + "\n...[truncated]" };
  }
  return msgs;
}
async function proxyQwen(request, env) {
  if (request.method === "GET") {
    // Health/config probe for the UI and setup checks. Never the key.
    return json({ ok: true, configured: !!env.QWEN_API_KEY,
      baseUrlConfigured: !!env.QWEN_BASE_URL,
      model: env.QWEN_MODEL || QWEN_DEFAULT_MODEL }, 200);
  }
  if (request.method !== "POST") {
    return json({ error: "method_not_allowed", message: "Use POST." }, 405);
  }
  if (!env.QWEN_API_KEY) {
    return json({ error: "qwen_key_not_configured",
      message: "Qwen is not connected yet: add QWEN_API_KEY (secret) and QWEN_BASE_URL to Worker studylab-board-assist1 under Production runtime variables and secrets (not Builds variables), then retry." }, 501);
  }
  let body;
  try { body = JSON.parse(await request.text()); } catch {
    return json({ error: "bad_request", message: "Body must be JSON." }, 400);
  }
  const messages = Array.isArray(body.messages) ? body.messages
    .filter((m) => m && typeof m.content === "string" && m.content)
    .map((m) => ({ role: ["system", "user", "assistant"].includes(m.role) ? m.role : "user",
      content: m.content })) : [];
  if (!messages.length) {
    return json({ error: "bad_request", message: "messages[] with content is required." }, 400);
  }
  const num = (v, d, min, max) =>
    typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d;
  // Reasoning effort (low/medium/high/max, same picker as Meta models)
  // maps to: reasoning_effort param + chat_template_kwargs.enable_thinking
  // (off at low) + a max_tokens budget + a system instruction appended
  // here. ~12 tok/s upstream, so the budget also bounds reply time:
  // low 1200 / medium 2500 / high 5000 / max 8000 tokens. The client's
  // Model-settings Max tokens acts as a ceiling below the budget.
  const EFFORTS = {
    low:    { maxTokens: 1200, enableThinking: false,
      instruction: "Reasoning effort: low. Think briefly or not at all; answer directly and concisely." },
    medium: { maxTokens: 2500, enableThinking: true,
      instruction: "Reasoning effort: medium. Think through the problem briefly, then answer." },
    high:   { maxTokens: 5000, enableThinking: true,
      instruction: "Reasoning effort: high. Think carefully and thoroughly before answering." },
    max:    { maxTokens: 8000, enableThinking: true,
      instruction: "Reasoning effort: max. Reason exhaustively, check your work, then answer in full." },
  };
  const effortName = EFFORTS[body.effort] ? body.effort : "low";
  const effort = EFFORTS[effortName];
  // Effort instruction goes in the FIRST system message (merged with
  // the board system prompt when present), never as a system message
  // appended after the user turn: llama.cpp/Qwen chat templates can
  // reject that shape with HTTP 500 (live: fast upstream 500 while a
  // plain single-user test passed).
  const withEffort = messages.slice();
  const sysIdx = withEffort.findIndex((m) => m.role === "system");
  if (sysIdx >= 0) {
    withEffort[sysIdx] = { role: "system",
      content: withEffort[sysIdx].content + "\n\n" + effort.instruction };
  } else {
    withEffort.unshift({ role: "system", content: effort.instruction });
  }
  const payload = {
    model: env.QWEN_MODEL || QWEN_DEFAULT_MODEL,
    messages: shrinkQwenMessages(withEffort, QWEN_MAX_PROMPT_CHARS),
    temperature: num(body.temperature, 0.4, 0, 2),
    top_p: num(body.top_p, 0.95, 0, 1),
    max_tokens: Math.min(Math.round(num(body.max_tokens, effort.maxTokens, 64, 8000)),
      effort.maxTokens),
    stream: body.stream === true,
    reasoning_effort: effortName,
    chat_template_kwargs: { enable_thinking: effort.enableThinking },
  };
  const callUpstream = (p) => fetch(qwenBaseUrl(env) + "/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.QWEN_API_KEY}`,
      "Content-Type": "application/json",
      Accept: p.stream ? "text/event-stream" : "application/json" },
    body: JSON.stringify(p),
    // One request at a time upstream, ~12 tok/s: a full effort budget
    // alone takes maxTokens/12 seconds (max 8000 -> ~667s), plus queue
    // wait. Allow that plus headroom, but do not hang forever on a
    // dead tunnel. Qwen route only; other routes keep their timeouts.
    signal: AbortSignal.timeout(
      Math.round(payload.max_tokens / 12) * 1000 + 180000),
  });
  let upstream;
  try {
    upstream = await callUpstream(payload);
    if ([400, 429, 500, 502, 503].includes(upstream.status)) {
      // Retry ladder (live 2026-12-24): optional params can 400/500,
      // and oversized board context 500s fast upstream. Plain first,
      // then a much smaller context, then minimal — each step only
      // if the previous still failed. Effort budget/instruction stay.
      const { reasoning_effort, chat_template_kwargs, ...plain } = payload;
      upstream = await callUpstream(plain);
      if ([400, 500, 502, 503].includes(upstream.status)) {
        upstream = await callUpstream({ ...plain,
          messages: shrinkQwenMessages(plain.messages, 14000),
          max_tokens: Math.min(plain.max_tokens, 800) });
      }
      if ([400, 500, 502, 503].includes(upstream.status)) {
        const sys = plain.messages.find((m) => m.role === "system");
        const lastUser = [...plain.messages].reverse()
          .find((m) => m.role === "user") || plain.messages[plain.messages.length - 1];
        const q = String(lastUser.content).split("[Current board")[0].slice(0, 1500);
        upstream = await callUpstream({ ...plain,
          messages: [...(sys ? [{ role: "system",
            content: sys.content.slice(0, 2500) }] : []),
            { role: "user", content: q }],
          max_tokens: Math.min(plain.max_tokens, 512) });
      }
    }
  } catch (err) {
    // Distinguish a slow/queued model (timeout) from a dead tunnel
    // (network failure): they need different fixes and different words.
    const timedOut = err && (err.name === "TimeoutError" ||
      err.name === "AbortError" || /timed? ?out/i.test(String(err.message || "")));
    if (timedOut) {
      return json({ error: "qwen_upstream_timeout", kind: "timeout",
        message: "Qwen timed out — it runs at about 12 tokens/sec, one request at a time, so a long reply or a queued request can take minutes. Tap Retry, or lower the reasoning effort for a shorter reply." }, 504);
    }
    return json({ error: "qwen_upstream_unreachable", kind: "network",
      detail: String((err && err.name) || "fetch_failed").slice(0, 60),
      message: "Qwen server is unreachable — the Kaggle session may have stopped, so its tunnel URL/key changed. Restart it and update QWEN_BASE_URL and QWEN_API_KEY in Cloudflare, then Retry." }, 502);
  }
  if (!upstream.ok) {
    let detail = "", raw = "";
    try {
      raw = await upstream.clone().text();
      try {
        const j = JSON.parse(raw);
        detail = String((j.error && (j.error.message || j.error)) || j.message || "");
      } catch { detail = raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); }
      detail = detail.replace(/Bearer\s+[^\s"']+/gi, "Bearer [REDACTED]").slice(0, 200);
    } catch { /* unreadable upstream error body */ }
    // 401 = the model rejected the key. 403 from a trycloudflare
    // tunnel is usually Cloudflare blocking the request before it
    // reaches the model ("Your request was blocked") — not a key
    // problem, and saying so sends the owner to the wrong fix.
    const blocked = upstream.status === 403 &&
      !/api[_ ]?key|unauthor|invalid.*key|authentication/i.test(detail);
    const auth = upstream.status === 401 ||
      (upstream.status === 403 && !blocked);
    if (blocked) {
      return json({ error: "qwen_tunnel_blocked", kind: "blocked",
        upstream_status: 403,
        message: "Qwen tunnel blocked the request (HTTP 403 from Cloudflare, not the model) — the Kaggle session/tunnel needs restarting or a stable tunnel. Restart it and update QWEN_BASE_URL and QWEN_API_KEY in Cloudflare, then Retry." }, 502);
    }
    return json({ error: auth ? "qwen_key_rejected" : "qwen_upstream_error",
      kind: auth ? "auth" : "upstream", upstream_status: upstream.status,
      message: auth
        ? "Qwen rejected the API key — update QWEN_API_KEY in Cloudflare (the key changes when the Kaggle session restarts), then Retry."
        : "Qwen server error (HTTP " + upstream.status + ")" +
          (detail ? ": " + detail : "") +
          " — retried with a smaller board context and it still failed; the Kaggle session may need restarting (then update QWEN_BASE_URL/QWEN_API_KEY in Cloudflare). Tap Retry.",
      upstream_detail: detail || undefined }, auth ? 401 : 502);
  }
  if (payload.stream) {
    const upstreamType = upstream.headers.get("content-type") || "";
    if (/application\/(?:[\w.+-]*\+)?json/i.test(upstreamType)) {
      // Live upstream ignores stream:true and returns one JSON
      // chat.completion. Passing it through made the client read
      // j.text (absent) and report "no answer text" — normalize it
      // to the same {text, thinking} shape as non-streaming.
      let data;
      try { data = await upstream.json(); } catch {
        return json({ error: "qwen_upstream_error",
          message: "Qwen returned an unreadable reply. Tap Retry." }, 502);
      }
      return json(qwenJsonReply(data, payload.model), 200);
    }
    // OpenAI-style SSE straight through; the client strips <think>.
    const headers = new Headers();
    headers.set("content-type", upstreamType || "text/event-stream");
    headers.set("cache-control", "no-store");
    return new Response(upstream.body, { status: 200, headers });
  }
  let data;
  try { data = await upstream.json(); } catch {
    return json({ error: "qwen_upstream_error",
      message: "Qwen returned an unreadable reply. Tap Retry." }, 502);
  }
  return json(qwenJsonReply(data, payload.model), 200);
}

// ---- Live-log sync -------------------------------------------------
// Client batches board live-log entries (chats, AI input/reply, taps,
// timings, errors — never any API key; values are redacted client-side
// and again here) to POST /api/log. Stored per browser session in the
// KV namespace bound as LOGS, last 800 entries, deduped by entry id.
// Reading back requires the LOG_READ_TOKEN runtime secret as a Bearer
// token. Without the KV binding / token the endpoints answer 501 with
// a clear reason and the board keeps its local log/export unchanged.
// Setup: brain/LOG-SYNC.md. No token or key is ever committed here.

const LOG_MAX_BODY = 256 * 1024;
const LOG_MAX_BATCH = 200;
const LOG_KEEP = 800;

function logRedact(t,kind) {
  t=String(t==null?"":t).replace(/tool call requested:\s*([A-Za-z0-9_.-]{1,64})\([\s\S]*$/i,"Tool call requested: $1 (legacy argument values omitted)");
  if(kind==="change"&&/ = /.test(t))t=t.split(" = ")[0]+" (legacy input value omitted)";
  return String(t == null ? "" : t)
    .replace(/Bearer\s+[^\s"']+/gi, "Bearer [REDACTED]")
    .replace(/\b(?:sk|api[_-]?key)[-_][A-Za-z0-9._-]{8,}/gi, "[REDACTED-KEY]")
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,"[REDACTED-KEY]")
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{16,}|github_pat_[A-Za-z0-9_]{16,}|AIza[A-Za-z0-9_-]{20,})\b/g, "[REDACTED-KEY]")
    .replace(/((?:\\?["'])?(?:api[_ -]?key|authorization|password|secret|client[_ -]?secret|private[_ -]?key|credential|token|access[_ -]?token|refresh[_ -]?token)(?:\\?["'])?\s*[:=]\s*)(?:\\"[^\n]*?\\"|"[^"]*"|'[^']*'|[^\s,;}]+)/gi, "$1[REDACTED]")
    .slice(0, 4000);
}
function logEntry(e) {
  if (!e || typeof e !== "object") return null;
  const at = String(e.at || "").slice(0, 40);
  const k = String(e.k || "").slice(0, 40);
  const t = logRedact(e.t,k);
  if (!at || !k || !t.trim()) return null;
  return {
    id: String(e.id || at + "|" + k + "|" + t.slice(0, 80)).slice(0, 160),
    at, k, t,
    chat: String(e.chat || "").slice(0, 40),
    turn: String(e.turn || "").slice(0, 40),
    phase: String(e.phase || "").slice(0, 40),
    pendingCheck: !!e.pendingCheck,
    awaiting: typeof e.awaiting === "number" ? e.awaiting : null,
    busy: !!e.busy,
  };
}
async function receiveLog(request, env) {
  if (request.method !== "POST") {
    return json({ error: "method_not_allowed", message: "Use POST." }, 405);
  }
  if (!env.LOGS) {
    return json({ error: "log_kv_not_configured", stored: false,
      message: "LOGS KV binding is not set on this Worker. Board log stays local-only until it is bound (see brain/LOG-SYNC.md)." }, 501);
  }
  const text = await request.text();
  if (text.length > LOG_MAX_BODY) {
    return json({ error: "too_large", message: "Log batch over 256KB." }, 413);
  }
  let body;
  try { body = JSON.parse(text); } catch {
    return json({ error: "bad_request", message: "Body must be JSON." }, 400);
  }
  const sessionId = String(body.sessionId || "");
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(sessionId)) {
    return json({ error: "bad_request", message: "sessionId required (1-64 chars, A-Za-z0-9_-)." }, 400);
  }
  const incoming = (Array.isArray(body.entries) ? body.entries : [])
    .slice(0, LOG_MAX_BATCH).map(logEntry).filter(Boolean);
  if (!incoming.length) {
    return json({ error: "bad_request", message: "entries[] required." }, 400);
  }
  const key = "log:" + sessionId;
  let existing = [];
  try {
    const raw = await env.LOGS.get(key);
    if (raw) existing = (JSON.parse(raw).entries || []).map(logEntry).filter(Boolean);
  } catch { existing = []; }
  const seen = new Set(existing.map((e) => e.id));
  let added = 0;
  for (const e of incoming) if (!seen.has(e.id)) { existing.push(e); seen.add(e.id); added++; }
  existing.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const entries = existing.slice(-LOG_KEEP);
  const updatedAt = new Date().toISOString();
  await env.LOGS.put(key, JSON.stringify({ sessionId, updatedAt, entries }),
    { metadata: { updatedAt, count: entries.length } });
  return json({ ok: true, stored: true, sessionId, added, total: entries.length, updatedAt }, 200);
}
function tokenOk(given, expected) {
  // Constant-time-ish: always compare the full expected length.
  let diff = given.length ^ expected.length;
  for (let i = 0; i < expected.length; i++) {
    diff |= (given.charCodeAt(i % Math.max(given.length, 1)) || 0) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}
async function latestLog(request, env, url) {
  if (request.method !== "GET") {
    return json({ error: "method_not_allowed", message: "Use GET." }, 405);
  }
  if (!env.LOGS || !env.LOG_READ_TOKEN) {
    return json({ error: "log_read_not_configured",
      message: "LOGS KV binding and/or LOG_READ_TOKEN secret is not set on this Worker (see brain/LOG-SYNC.md)." }, 501);
  }
  const auth = request.headers.get("authorization") || "";
  const given = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!given || !tokenOk(given, env.LOG_READ_TOKEN)) {
    return json({ error: "unauthorized", message: "Bearer LOG_READ_TOKEN required." }, 401);
  }
  const want = url.searchParams.get("session") || "";
  const listed = await env.LOGS.list({ prefix: "log:", limit: 100 });
  const sessions = (listed.keys || []).map((k) => ({
    sessionId: k.name.slice(4),
    updatedAt: (k.metadata && k.metadata.updatedAt) || "",
    count: (k.metadata && k.metadata.count) || 0,
  })).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const pick = want ? sessions.find((s) => s.sessionId === want) : sessions[0];
  if (!pick) return json({ ok: true, sessions, sessionId: null, entries: [] }, 200);
  const raw = await env.LOGS.get("log:" + pick.sessionId);
  const data = raw ? JSON.parse(raw) : { entries: [] };
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") || "800", 10) || 800, 1), LOG_KEEP);
  return json({ ok: true, sessions: sessions.slice(0, 20), sessionId: pick.sessionId,
    updatedAt: data.updatedAt || pick.updatedAt,
    entries: (data.entries || []).slice(-limit).map(logEntry).filter(Boolean) }, 200);
}

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}
