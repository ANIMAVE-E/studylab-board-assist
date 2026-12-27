import { assistBoards, BoardChatStore } from "./chat-store.js";
import { connectorRelay, connectPage } from "./connector-relay.js";
import providerClient from "./public/study/provider-client.js";
const { PROVIDERS, providerCatalog, cleanKeyMessage, upstreamRequest,
  translateJson, translateStream, modelsRequest, parseModels, modelError } = providerClient;
export { BoardChatStore };
// Cloudflare Worker entry for Study Lab Board + AI Assist.
//
// Serves the static board from Workers Static Assets (env.ASSETS) and
// proxies POST /api/provider (Meta/Claude/Gemini/ChatGPT) using the
// user's own API key, entered in Settings and sent per-request in
// the x-user-api-key header. No provider key is stored on Cloudflare
// or in this repo. POST /api/meta stays as the Meta alias.
//
// GitHub Pages keeps working unchanged: it serves index.html directly
// and never runs this file.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/models") {
      return proxyModels(request);
    }
    if (url.pathname === "/api/provider") {
      return proxyProvider(request, null);
    }
    if (url.pathname === "/api/meta") {
      return proxyProvider(request, "meta");
    }
    if (url.pathname === "/api/self-fix") {
      return selfFix(request, env);
    }
    if (url.pathname === "/api/log") {
      return receiveLog(request, env);
    }
    if (url.pathname === "/api/log/latest") {
      return latestLog(request, env, url);
    }
    if (url.pathname === "/api/tutor") {
      if (request.method === "GET" && url.searchParams.get("info"))
        return json({ mode: "user-api-keys", model: "muse-spark-1.3",
          choices: { models: Object.values(PROVIDERS).flatMap((x) => x.models),
            efforts: ["low", "medium", "high", "max"] },
          providers: providerCatalog() }, 200);
      return json({ error: "local_only",
        message: "Use /api/provider on this host." }, 501);
    }
    if (url.pathname === "/api/assist-boards") {
      return assistBoards(request,env,url);
    }
    if (url.pathname === "/connect") return connectPage();
    if (url.pathname.startsWith("/api/connector/")) {
      return connectorRelay(request, env, url);
    }

    // Everything else: static assets (index.html, public/study/**, ...).
    return env.ASSETS.fetch(request);
  },
};

// Meta agent self-fix: POST {error} with Bearer SELF_FIX_TOKEN
// dispatches the GitHub Actions workflow where the Meta model
// (META_API_KEY Actions secret) edits code, regression-gates, PRs
// and merges. GITHUB_TOKEN is a Cloudflare runtime secret (fine-
// grained, this repo, Actions write only). Names only in code.
async function selfFix(request, env) {
  if (request.method === "GET") {
    return json({ ok: true,
      githubDispatch: !!env.GITHUB_TOKEN, auth: !!env.SELF_FIX_TOKEN,
      setup: "Cloudflare secrets GITHUB_TOKEN + SELF_FIX_TOKEN; GitHub Actions secret META_API_KEY" }, 200);
  }
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!env.GITHUB_TOKEN || !env.SELF_FIX_TOKEN)
    return json({ error: "self_fix_not_configured",
      message: "Set Cloudflare runtime secrets GITHUB_TOKEN and SELF_FIX_TOKEN, and GitHub Actions secret META_API_KEY." }, 501);
  const auth = request.headers.get("authorization") || "";
  if (!tokenOk(auth.startsWith("Bearer ") ? auth.slice(7) : "", env.SELF_FIX_TOKEN))
    return json({ error: "unauthorized" }, 401);
  let body = {}; try { body = await request.json(); } catch {}
  const r = await fetch("https://api.github.com/repos/ANIMAVE-E/studylab-board-assist/actions/workflows/self-heal.yml/dispatches", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json", "User-Agent": "studylab-self-fix",
      "Content-Type": "application/json" },
    body: JSON.stringify({ ref: "main",
      inputs: { log: String(body.error || "").slice(0, 8000) } }),
  });
  return json({ ok: r.status === 204, dispatched: r.status === 204, status: r.status },
    r.status === 204 ? 202 : 502);
}

// Live model list proxy fallback (CORS-blocked providers, e.g.
// ChatGPT): forwards the user's key per-request to that provider's
// models endpoint only; stores/logs nothing, spends no credits.
async function proxyModels(request) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const provider = String(request.headers.get("x-provider") || "").trim().toLowerCase();
  if (!PROVIDERS[provider]) return json({ error: "unknown_provider" }, 400);
  const apiKey = String(request.headers.get("x-user-api-key") || "").trim();
  if (!apiKey || apiKey.length > 512 || /\s/.test(apiKey))
    return json({ error: "api_key_required", message: "Please enter your API in settings" }, 401);
  const up = modelsRequest(provider, apiKey);
  let r;
  try { r = await fetch(up.url, { headers: up.headers }); }
  catch (err) { return json({ error: "upstream_unreachable",
    message: cleanKeyMessage(err && err.message || err, apiKey) }, 502); }
  const t = await r.text().catch(() => "");
  let j = null; try { j = JSON.parse(t); } catch {}
  if (!r.ok) return json({ error: "provider_error",
    message: modelError(provider, r.status, j, t.slice(0, 300), apiKey) }, r.status);
  return json({ provider, models: parseModels(provider, j), live: true }, 200);
}

// ---- Provider proxy fallback (user API keys) ---------------------
// The browser calls providers directly with the user's Settings key
// where CORS allows (Claude/Gemini/Meta). This stateless proxy is
// only the fallback when a direct call is blocked (e.g. ChatGPT):
// the key arrives per-request in x-user-api-key, is forwarded to
// that provider only, and is never stored or logged here.
async function proxyProvider(request, forcedProvider) {
  if (request.method === "GET") {
    return json({ ok: true, configured: false, userKeyRequired: true,
      message: "Please enter your API in settings",
      providers: providerCatalog() }, 200);
  }
  if (request.method !== "POST") {
    return json({ error: "method_not_allowed", message: "Use POST." }, 405);
  }
  const provider = forcedProvider || String(request.headers.get("x-provider") || "").trim().toLowerCase();
  if (!PROVIDERS[provider]) {
    return json({ error: "unknown_provider",
      message: "Unknown provider. Choose Meta, Claude, Gemini or ChatGPT in the picker." }, 400);
  }
  const apiKey = String(request.headers.get("x-user-api-key") || "").trim();
  if (!apiKey || apiKey.length > 512 || /\s/.test(apiKey)) {
    return json({ error: "api_key_required", message: "Please enter your API in settings" }, 401);
  }
  let payload;
  try { payload = await request.json(); } catch {
    return json({ error: "bad_request", message: "Body must be JSON." }, 400);
  }
  if (!payload || typeof payload !== "object" || !Array.isArray(payload.input)) {
    return json({ error: "bad_request", message: "Body must include input[]." }, 400);
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._:\/-]{0,127}$/.test(String(payload.model || ""))) {
    return json({ error: "unknown_model",
      message: "Model " + String(payload.model || "").slice(0, 64) + " is not available for " + PROVIDERS[provider].label + "." }, 400);
  }
  const up = upstreamRequest(provider, payload, apiKey);
  let upstream;
  try {
    upstream = await fetch(up.url, { method: "POST", headers: up.headers, body: JSON.stringify(up.body) });
  } catch (err) {
    return json({ error: "upstream_unreachable",
      message: cleanKeyMessage(err && err.message || err, apiKey) }, 502);
  }
  if (!upstream.ok) {
    let detail = "";
    try {
      const t = await upstream.text();
      try { const j = JSON.parse(t); detail = j.error?.message || j.error?.status || j.message || ""; }
      catch { detail = t; }
    } catch {}
    const label = PROVIDERS[provider].label;
    const hint = upstream.status === 401 || upstream.status === 403
      ? " Check the " + label + " API key in Settings." : "";
    return json({ error: "provider_error",
      message: cleanKeyMessage(detail || (label + " API request failed (HTTP " + upstream.status + ")."), apiKey) + hint },
      upstream.status);
  }
  const stream = payload.stream !== false;
  if (stream && upstream.body) {
    const body = (provider === "claude" || provider === "gemini")
      ? translateStream(provider, upstream.body) : upstream.body;
    return new Response(body, { status: 200, headers: {
      "content-type": "text/event-stream", "cache-control": "no-store" } });
  }
  let j;
  try { j = await upstream.json(); } catch {
    return json({ error: "provider_error", message: PROVIDERS[provider].label + " returned a malformed answer." }, 502);
  }
  if (provider === "claude" || provider === "gemini") return json(translateJson(provider, j), 200);
  return json(j, 200);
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
