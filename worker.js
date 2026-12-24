// Cloudflare Worker entry for Study Lab Board + AI Assist.
//
// Serves the static board from Workers Static Assets (env.ASSETS) and
// proxies POST /api/meta to the Meta Responses API using the
// META_API_KEY secret (set in the Cloudflare dashboard /
// `wrangler secret put META_API_KEY` — never commit the key).
//
// GitHub Pages keeps working unchanged: it serves index.html directly
// and never runs this file.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/meta") {
      return proxyMeta(request, env);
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
      return assistBoards(request, env, url);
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

// ---- Server chat storage (Cloudflare KV) ---------------------------
// Board chats (messages + drawing scene per chat) are stored on the
// server in KV so they survive refresh / device-storage clears and a
// delete stays deleted. Bind a KV namespace as CHATS (preferred) --
// see brain/CHAT-SYNC.md. The LOGS namespace is accepted as a fallback
// (chat records use the "chat:" key prefix, logs use "log:") so one
// namespace bound under either name works. Without any KV binding the
// endpoint answers 501 local-only and chats stay on the device
// (boardstore.js persists deletes locally in that mode too).
//
// Protocol (boardstore.js is the client):
//   GET  /api/assist-boards[?after=<cursor>]
//        -> { boards: [{id, revision, deleted}], next }
//   GET  /api/assist-boards?id=<chatId>
//        -> { board, revision, deleted }
//   PUT  /api/assist-boards?id=<chatId>  { base, op, board|null }
//        -> { revision } | 409 { revision } | 413 quota
// board:null is a delete: a tombstone record is kept (never removed)
// so refresh / another tab / another device cannot resurrect the chat.
// base is the revision the client based its change on; a mismatch is a
// 409 and the client merges or keeps a conflict copy. op makes a
// retried PUT idempotent. The owner header is a random per-device
// token the client generates (there is no login on this host), so one
// visitor's chats are not listed to another; it is not an account.

const CHAT_MAX_BODY = 8 * 1024 * 1024; // KV value limit is 25MB
const CHAT_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const CHAT_OWNER_RE = /^[A-Za-z0-9_-]{16,128}$/;

function chatKv(env) { return env.CHATS || env.LOGS || null; }

async function assistBoards(request, env, url) {
  const kv = chatKv(env);
  if (!kv) {
    return new Response(JSON.stringify({ error: "local_only",
      message: "Chats are saved on this device until a KV namespace is bound as CHATS (see brain/CHAT-SYNC.md)." }),
      { status: 501, headers: { "content-type": "application/json",
        "cache-control": "no-store",
        "x-assist-boards-mode": "local-only" } });
  }
  const owner = request.headers.get("x-board-owner") || "";
  if (!CHAT_OWNER_RE.test(owner)) {
    return json({ error: "bad_owner",
      message: "x-board-owner device token required." }, 400);
  }
  const prefix = "chat:" + owner + ":";
  const id = url.searchParams.get("id");

  if (request.method === "GET" && !id) {
    const after = url.searchParams.get("after") || undefined;
    const listed = await kv.list({ prefix, limit: 1000, cursor: after });
    const boards = (listed.keys || []).map((k) => ({
      id: k.name.slice(prefix.length),
      revision: (k.metadata && k.metadata.revision) || 0,
      deleted: !!(k.metadata && k.metadata.deleted),
    })).filter((b) => CHAT_ID_RE.test(b.id));
    return json({ boards, next: listed.list_complete ? null : listed.cursor }, 200);
  }

  if (!id || !CHAT_ID_RE.test(id)) {
    return json({ error: "bad_id", message: "Valid chat id required." }, 400);
  }
  const key = prefix + id;

  if (request.method === "GET") {
    const raw = await kv.get(key);
    if (!raw) return json({ board: null, revision: 0, deleted: true }, 200);
    let rec;
    try { rec = JSON.parse(raw); } catch { rec = null; }
    if (!rec || typeof rec.revision !== "number")
      return json({ board: null, revision: 0, deleted: true }, 200);
    return json({ board: rec.deleted ? null : rec.board,
      revision: rec.revision, deleted: !!rec.deleted }, 200);
  }

  if (request.method !== "PUT") {
    return json({ error: "method_not_allowed", message: "Use GET or PUT." }, 405);
  }
  const text = await request.text();
  if (text.length > CHAT_MAX_BODY) {
    return json({ error: "too_large",
      message: "Chat is too large to save on the server." }, 413);
  }
  let body;
  try { body = JSON.parse(text); } catch {
    return json({ error: "bad_request", message: "Body must be JSON." }, 400);
  }
  const base = body && body.base, op = body && body.op, board = body && body.board;
  if (!Number.isInteger(base) || base < 0 ||
      typeof op !== "string" || !op || op.length > 128 ||
      (board !== null && (typeof board !== "object" || Array.isArray(board) ||
        board.id !== id))) {
    return json({ error: "bad_request",
      message: "Expected { base, op, board|null } with board.id matching ?id=." }, 400);
  }
  let existing = null;
  const raw = await kv.get(key);
  if (raw) { try { existing = JSON.parse(raw); } catch { existing = null; } }
  const current = existing && typeof existing.revision === "number"
    ? existing.revision : 0;
  if (existing && existing.op === op) {
    return json({ revision: current, deduped: true }, 200); // retry of same PUT
  }
  if (base !== current) {
    return json({ error: "conflict", revision: current }, 409);
  }
  const revision = current + 1;
  const record = { id, revision, deleted: board === null,
    board: board === null ? null : board, op,
    updatedAt: new Date().toISOString() };
  await kv.put(key, JSON.stringify(record),
    { metadata: { revision, deleted: record.deleted,
        updatedAt: record.updatedAt } });
  return json({ revision }, 200);
}
