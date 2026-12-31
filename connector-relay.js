// Connector relay: Muse <-> Study Lab Board Android app, via this Worker.
// Contract: ~/workspace/studylab-connector/API-CONTRACT.md (v1).
//
// Storage reuses the BoardChatStore Durable Object class (separate
// instance "connector-relay-v1", so no new class, migration, or wrangler
// change). Only SHA-256(secret) is stored; the raw pairing secret is
// hashed in the Worker and never persisted or logged. Commands are
// queue entries (3600s TTL, wider delivery window), state is latest-only (3600s TTL),
// nonces are single-use. No directive filtering: clear/erase/reset/
// action lines execute on the paired board when the owner orders them.
const MAX_BODY = 64 * 1024, MAX_DSL = 32768, QUEUE_MAX = 20;
const CMD_TTL = 3600, STATE_TTL = 3600, PAIR_TTL = 90 * 24 * 3600;
const TS_SKEW = 300, MAX_PAIRINGS = 512;
// Live board state posts up to ~3/s while the user draws/pans/lasers
// (client-throttled, changed-only + 5s heartbeat); reads match.
const RATE = { command: 60, next: 180, statePost: 300, stateGet: 300, pair: 60 };
const PAIRING_ID = /^[A-Za-z0-9_-]{16,64}$/;
const SECRET = /^[A-Za-z0-9_-]{32,128}$/;
const NONCE = /^[A-Za-z0-9_-]{16,64}$/;
const encoder = new TextEncoder();
// Explicit content-length: state payloads grew with live elements and
// some HTTP/1.1 clients (python urllib) saw truncated bodies
// (IncompleteRead) when length was left to the edge to infer.
const json = (o, status = 200) => { const b = JSON.stringify(o);
  return new Response(b, { status, headers: { "content-type": "application/json",
    "cache-control": "no-store", "content-length": String(encoder.encode(b).length) } }); };
// State reads: gzip when the client accepts it, identity otherwise.
// Measured live 2026-12-31: identity bodies over ~7KB truncated
// (IncompleteRead, 9s after client retries) while the same payload
// gzipped (~3.9KB) arrived whole in ~0.4s. The PR #32 gzip bug was
// setting content-length to the UNcompressed size; here gzip
// responses carry no content-length at all, identity keeps exact
// length. Clients must gunzip by magic bytes, not trust the header.
async function jsonMaybeGzip(o, acceptEncoding = "") {
  const bytes = encoder.encode(JSON.stringify(o));
  if (bytes.length > 2048 && /\bgzip\b/.test(acceptEncoding || "") &&
      typeof CompressionStream !== "undefined") {
    const gz = new Uint8Array(await new Response(
      new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"))
    ).arrayBuffer());
    return new Response(gz, { headers: { "content-type": "application/json",
      "cache-control": "no-store", "content-encoding": "gzip",
      "vary": "accept-encoding" } });
  }
  return new Response(bytes, { headers: { "content-type": "application/json",
    "cache-control": "no-store", "content-length": String(bytes.length) } });
}
// Default state read is a small summary page (visible/recent first as
// posted by the board); every element summary is reachable with
// ?cursor=<offset>&limit=<1..100>, or all at once with ?full=1.
function pageState(state, searchParams) {
  const live = state && typeof state.live === "object" && state.live ? state.live : null;
  const all = live && Array.isArray(live.allElements) ? live.allElements
    : live && Array.isArray(live.elements) ? live.elements : [];
  const full = searchParams.get("full") === "1";
  let cursor = Math.max(0, Math.floor(Number(searchParams.get("cursor") || 0)) || 0);
  if (cursor > all.length) cursor = all.length;
  let limit = Math.floor(Number(searchParams.get("limit") || 25)) || 25;
  limit = Math.max(1, Math.min(100, limit));
  const page = full ? all : all.slice(cursor, cursor + limit);
  const out = { ...state };
  if (live) {
    out.live = { ...live };
    delete out.live.allElements;
    if (full) out.live.allElements = all;
    else { // elementsPage below is the element list; sending
      // live.elements + recentElements too doubled the payload and
      // strict readers truncated it (IncompleteRead).
      delete out.live.elements;
      // recentElements duplicated the page (~2.5KB live) and events
      // duplicated delta/event; both pushed identity bodies past
      // the truncation threshold. Page + delta carry the same data.
      if (Array.isArray(out.live.recentElements))
        out.live.recentElements = out.live.recentElements.slice(0, 3);
      delete out.live.events;
    }
  }
  out.elementsPage = { cursor: full ? 0 : cursor, limit: full ? all.length : limit,
    total: all.length, elements: page,
    nextCursor: !full && cursor + limit < all.length ? cursor + limit : null };
  return out;
}

// Preserve last readable board content across summary/WS delta posts:
// full text elements, monotonic revisionSeq, event stream, delta merge.
function mergeLive(prevLive, newLive) {
  if (!newLive || typeof newLive !== "object") return prevLive;
  const prev = prevLive && typeof prevLive === "object" ? prevLive : {};
  const out = { ...prev, ...newLive };
  const prevSeq = Number(prev.revisionSeq || prev.delta?.seq || 0);
  const newSeq = Number(newLive.revisionSeq || newLive.delta?.seq || 0);
  out.revisionSeq = Math.max(prevSeq, newSeq);
  if (newSeq && newSeq < prevSeq) { // stale delta: keep newer content
    for (const k of ["revision","allElements","elements","recentElements","changedIds","deletedIds","delta","event","elementCount","boardBounds"])
      if (prev[k] !== undefined) out[k] = prev[k];
    return out;
  }
  let all = Array.isArray(newLive.allElements) ? newLive.allElements
    : Array.isArray(prev.allElements) ? prev.allElements.slice() : null;
  const d = newLive.delta || newLive.event;
  if (all && d && !Array.isArray(newLive.allElements)) {
    const byId = new Map(all.map(e => [e.id, e]));
    for (const id of d.deletedIds || []) byId.delete(id);
    for (const e of d.changedElements || []) if (e && e.id) byId.set(e.id, e);
    all = [...byId.values()];
  }
  if (all) out.allElements = all;
  const events = Array.isArray(prev.events) ? prev.events.slice() : [];
  if (d && newSeq > prevSeq) events.push(d);
  out.events = events.slice(-100);
  if (!out.delta && prev.delta) out.delta = prev.delta;
  if (!out.event && prev.event) out.event = prev.event;
  return out;
}
const err = (error, status, extra = {}) => json({ error, ...extra }, status);
async function sha256(t) {
  const buf = await crypto.subtle.digest("SHA-256", encoder.encode(t));
  return Array.from(new Uint8Array(buf)).map(x => x.toString(16).padStart(2, "0")).join("");
}
function hashEq(a, b) { // constant-time-ish over equal-length hex hashes
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
async function readBounded(req, cap) {
  if (Number(req.headers.get("content-length") || 0) > cap) return null;
  if (!req.body) return "";
  const reader = req.body.getReader(), decoder = new TextDecoder();
  let size = 0, str = "";
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > cap) { await reader.cancel(); return null; }
      str += decoder.decode(value, { stream: true });
    }
    return str + decoder.decode();
  } finally { reader.releaseLock(); }
}
const ROUTES = {
  "/api/connector/pair": "POST", "/api/connector/unpair": "POST",
  "/api/connector/command": "POST", "/api/connector/next": "GET",
  "/api/connector/claim": "POST", "/api/connector/ws": "GET",
  "/api/connector/state": null, // GET or POST
};

// Worker side: validate shape, hash the secret, forward to the DO.
// The DO only ever sees the hash.
export async function connectorRelay(request, env, url = new URL(request.url)) {
  if (!(url.pathname in ROUTES)) return err("not_found", 404);
  const want = ROUTES[url.pathname];
  if (want ? request.method !== want : !["GET", "POST"].includes(request.method))
    return err("method_not_allowed", 405);
  if (!env.CHAT_STORE) return err("connector_not_configured", 501,
    { message: "CHAT_STORE Durable Object binding is not set on this Worker." });
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) return err("origin_denied", 403);

  if (url.pathname === "/api/connector/ws") {
    // Push channel: browser WebSocket cannot set auth headers, so the
    // board authenticates in its first message inside the DO. Origin
    // is checked above; nothing is trusted until that auth succeeds.
    if ((request.headers.get("upgrade") || "").toLowerCase() !== "websocket")
      return err("upgrade_required", 426);
    const stub = env.CHAT_STORE.get(env.CHAT_STORE.idFromName("connector-relay-v1"));
    const headers = new Headers(request.headers);
    headers.set("x-connector-relay", "1");
    return stub.fetch(new Request(request, { headers }));
  }
  let pairingId, secretHash, body = null;
  if (url.pathname === "/api/connector/pair") {
    const raw = await readBounded(request, 4096);
    if (raw === null) return err("too_large", 413);
    let b; try { b = JSON.parse(raw); } catch { return err("bad_request", 400); }
    pairingId = String(b?.pairingId || "");
    const secret = String(b?.secret || "");
    if (!PAIRING_ID.test(pairingId) || !SECRET.test(secret))
      return err("bad_pairing", 400,
        { message: "pairingId 16-64 chars, secret 32-128 chars, [A-Za-z0-9_-]." });
    secretHash = await sha256(secret);
    body = null; var inviteExpiresAt = Number(b?.inviteExpiresAt || 0) || 0;
  } else {
    pairingId = request.headers.get("x-pairing-id") || "";
    const auth = request.headers.get("authorization") || "";
    const secret = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!PAIRING_ID.test(pairingId) || !SECRET.test(secret))
      return err("unauthorized", 401);
    secretHash = await sha256(secret);
    if (request.method === "POST" && !["/api/connector/unpair","/api/connector/claim"].includes(url.pathname)) {
      const raw = await readBounded(request, MAX_BODY);
      if (raw === null) return err("too_large", 413);
      try { body = JSON.parse(raw); } catch { return err("bad_request", 400); }
      if (!body || typeof body !== "object" || Array.isArray(body))
        return err("bad_request", 400);
    }
  }
  const headers = new Headers({
    "x-connector-relay": "1", "x-pairing-id": pairingId,
    "x-secret-hash": secretHash, "x-invite-expires": String(typeof inviteExpiresAt!=="undefined"?inviteExpiresAt:0), "content-type": "application/json",
    "accept-encoding": request.headers.get("accept-encoding") || "",
    "x-known-updated-at-ms": request.headers.get("x-known-updated-at-ms") || "",
  });
  const stub = env.CHAT_STORE.get(env.CHAT_STORE.idFromName("connector-relay-v1"));
  return stub.fetch(new Request(url, {
    method: request.method, headers,
    body: body === null ? undefined : JSON.stringify(body),
  }));
}

// DO side (called from BoardChatStore.fetch for the relay instance).
// All check+write sequences run in transactionSync so nonce replay,
// queue caps, rate limits and unpair cannot race.
export async function connectorStoreFetch(request, storage, ctx = null) {
  const u = new URL(request.url), kv = storage.kv;
  if (u.pathname === "/api/connector/ws") {
    if (!ctx || typeof ctx.acceptWebSocket !== "function" ||
        typeof WebSocketPair === "undefined")
      return err("push_unavailable", 501);
    const pair = new WebSocketPair();
    ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  const pairingId = request.headers.get("x-pairing-id") || "";
  const secretHash = request.headers.get("x-secret-hash") || "";
  if (!PAIRING_ID.test(pairingId) || !/^[a-f0-9]{64}$/.test(secretHash))
    return err("unauthorized", 401);
  if (!kv || typeof storage.transactionSync !== "function")
    return err("atomic_storage_unavailable", 503);
  const now = Math.floor(Date.now() / 1000), minute = Math.floor(now / 60);
  const metaKey = "p:" + pairingId, stateKey = "s:" + pairingId;
  const queuePrefix = "q:" + pairingId + ":";

  // Envelope validation that needs async hashing happens before the txn;
  // auth/nonce/queue/rate are re-checked inside it.
  let envelope = null, stateBody = null;
  if (u.pathname === "/api/connector/command") {
    const raw = await readBounded(request, MAX_BODY);
    if (raw === null) return err("too_large", 413);
    let b; try { b = JSON.parse(raw); } catch { return err("bad_request", 400); }
    if (!b || b.v !== 1 || b.kind !== "teach" || !NONCE.test(String(b.nonce || "")) ||
        !Number.isSafeInteger(b.ts) || typeof b.dsl !== "string" || !b.dsl ||
        !/^[a-f0-9]{64}$/.test(String(b.sha256 || "")))
      return err("bad_envelope", 400,
        { message: "Need {v:1,kind:'teach',nonce,ts,dsl,sha256}." });
    if (b.dsl.length > MAX_DSL) return err("too_large", 413);
    if (Math.abs(now - b.ts) > TS_SKEW) return err("stale_timestamp", 400);
    if (!hashEq(await sha256(b.dsl), b.sha256)) return err("hash_mismatch", 400);
    // No destructive refusal: the paired board owner ordered Kaju to
    // be able to clear/erase/reset/open-library etc. through the
    // connector. Pairing auth is the gate, not directive filtering.
    envelope = { v: 1, nonce: b.nonce, ts: b.ts, kind: "teach", dsl: b.dsl,
      sha256: b.sha256, nonceHash: await sha256(b.nonce) };
  } else if (u.pathname === "/api/connector/state" && request.method === "POST") {
    const raw = await readBounded(request, MAX_BODY);
    if (raw === null) return err("too_large", 413);
    let b; try { b = JSON.parse(raw); } catch { return err("bad_request", 400); }
    if (!b || typeof b.state !== "object" || b.state === null || Array.isArray(b.state))
      return err("bad_request", 400, { message: "Body must be {state:{...}}." });
    stateBody = b.state;
  }

  let pushTarget = null;
  const response = storage.transactionSync(() => {
    const pruneQueue = () => { // drop expired, return live [key,cmd] pairs
      const live = [];
      for (const [k, c] of kv.list({ prefix: queuePrefix, limit: QUEUE_MAX + 5 })) {
        if (c.expiresAt <= now) kv.delete(k); else live.push([k, c]);
      }
      return live;
    };
    const wipe = () => {
      kv.delete(metaKey); kv.delete(stateKey);
      for (const [k] of kv.list({ prefix: queuePrefix, limit: QUEUE_MAX + 5 })) kv.delete(k);
      const g = kv.get("g:connector") || { pairings: 0, minute: 0, pairs: 0 };
      g.pairings = Math.max(0, g.pairings - 1); kv.put("g:connector", g);
    };

    if (u.pathname === "/api/connector/pair") {
      const g = kv.get("g:connector") || { pairings: 0, minute: 0, pairs: 0 };
      const pairs = (g.minute === minute ? g.pairs : 0) + 1;
      if (pairs > RATE.pair) return err("rate_limited", 429);
      g.minute = minute; g.pairs = pairs;
      const existing = kv.get(metaKey);
      if (existing && now - existing.lastSeen > PAIR_TTL) { wipe(); }
      const cur = kv.get(metaKey);
      if (cur) {
        if (!hashEq(cur.secretHash, secretHash)) { kv.put("g:connector", g); return err("pairing_exists", 409); }
        cur.lastSeen = now; kv.put(metaKey, cur); kv.put("g:connector", g);
        return json({ ok: true, pairingId, created: false });
      }
      if (g.pairings >= MAX_PAIRINGS) { kv.put("g:connector", g); return err("quota", 413); }
      g.pairings++; kv.put("g:connector", g);
      const inviteExpiresAt = Number(request.headers.get("x-invite-expires") || 0);
      kv.put(metaKey, { secretHash, createdAt: now, lastSeen: now, seq: 0,
        inviteExpiresAt: inviteExpiresAt > now && inviteExpiresAt <= now + 900 ? inviteExpiresAt : 0,
        claimedAt: inviteExpiresAt ? 0 : now,
        nonces: {}, rate: { minute, command: 0, next: 0, statePost: 0, stateGet: 0 } });
      return json({ ok: true, pairingId, created: true });
    }

    // Everything else needs a live pairing with matching secret hash.
    const meta = kv.get(metaKey);
    if (!meta || !hashEq(meta.secretHash, secretHash)) return err("unauthorized", 401);
    if (now - meta.lastSeen > PAIR_TTL) { wipe(); return err("unauthorized", 401); }
    if (meta.inviteExpiresAt && !meta.claimedAt && now > meta.inviteExpiresAt) { wipe(); return err("invite_expired", 410); }
    const rateRolled = meta.rate.minute !== minute;
    if (rateRolled)
      meta.rate = { minute, command: 0, next: 0, statePost: 0, stateGet: 0 };
    const bucket = u.pathname === "/api/connector/command" ? "command"
      : u.pathname === "/api/connector/next" ? "next"
      : u.pathname === "/api/connector/state"
        ? (request.method === "POST" ? "statePost" : "stateGet") : null;
    if (bucket) {
      meta.rate[bucket]++;
      if (meta.rate[bucket] > RATE[bucket]) { kv.put(metaKey, meta); return err("rate_limited", 429); }
    }
    const prevLastSeen = meta.lastSeen;
    meta.lastSeen = now;

    if (u.pathname === "/api/connector/claim") {
      if (meta.claimedAt) { kv.put(metaKey, meta); return err("already_claimed", 409); }
      meta.claimedAt = now; meta.inviteExpiresAt = 0; kv.put(metaKey, meta);
      return json({ ok: true, pairingId, claimedAt: now });
    }
    if (u.pathname === "/api/connector/unpair") { wipe(); return json({ ok: true, revoked: true }); }

    if (u.pathname === "/api/connector/command") {
      for (const [h, v] of Object.entries(meta.nonces))
        if ((typeof v === "object" ? v.exp : v) <= now) delete meta.nonces[h];
      const prior = meta.nonces[envelope.nonceHash];
      if (prior) {
        kv.put(metaKey, meta);
        // Idempotent retry: same nonce + same DSL = same command.
        // A lost 202 (connection closed after queueing) must never
        // draw the diagram again on retry.
        if ((typeof prior === "object" && prior.sha256 === envelope.sha256) ||
            envelope.nonce === envelope.sha256.slice(0, 32))
          return json({ ok: true, id: prior.id || envelope.nonce, expiresAt: prior.expiresAt || now + CMD_TTL,
            deduped: true, serverAt: Date.now() }, 202);
        return err("nonce_reused", 409);
      }
      if (pruneQueue().length >= QUEUE_MAX) { kv.put(metaKey, meta); return err("queue_full", 429); }
      const id = crypto.randomUUID(), expiresAt = now + CMD_TTL;
      const { nonceHash, ...cmd } = envelope;
      const queued = { id, ...cmd, receivedAt: now, receivedAtMs: Date.now(), expiresAt };
      const qKey = queuePrefix + String(++meta.seq).padStart(12, "0");
      kv.put(qKey, queued);
      meta.nonces[nonceHash] = { id, expiresAt, sha256: envelope.sha256, exp: now + CMD_TTL };
      kv.put(metaKey, meta);
      pushTarget = { qKey, queued };
      return json({ ok: true, id, expiresAt, serverAt: Date.now() }, 202);
    }
    if (u.pathname === "/api/connector/next") {
      const live = pruneQueue();
      kv.put(metaKey, meta);
      if (!live.length) return json({ command: null });
      kv.delete(live[0][0]); // deliver-once; app dedupes by nonce
      return json({ command: live[0][1] });
    }
    if (u.pathname === "/api/connector/state" && request.method === "POST") {
      // Summary posts omit allElements when the revision is unchanged;
      // keep the last full copy so cursor paging stays complete.
      const prev = kv.get(stateKey);
      if (stateBody.live)
        stateBody = { ...stateBody, live: mergeLive(prev?.state?.live, stateBody.live) };
      else if (prev?.state?.live)
        stateBody = { ...stateBody, live: prev.state.live };
      kv.put(stateKey, { state: stateBody, updatedAt: now, updatedAtMs: Date.now() });
      kv.put(metaKey, meta);
      return json({ ok: true, updatedAt: now, serverAt: Date.now() });
    }
    if (u.pathname === "/api/connector/state") {
      const s = kv.get(stateKey);
      // Speed: a state read used to write meta (rate+lastSeen) to DO
      // storage on every poll. Persist only on minute roll or hourly
      // lastSeen refresh; the in-memory rate count still gates this
      // request, and board posts/commands persist meta as before.
      if (rateRolled || now - prevLastSeen > 3600) kv.put(metaKey, meta);
      if (!s || now - s.updatedAt > STATE_TTL) return json({ state: null, updatedAt: null, serverAt: Date.now() });
      const state = { ...s.state };
      let updatedAtMs = s.updatedAtMs || s.updatedAt * 1000;
      const cached = liveCache.get(pairingId);
      if (cached && cached.at > updatedAtMs) {
        state.live = mergeLive(state.live, cached.live); updatedAtMs = cached.at;
        if (cached.ackNonce !== undefined) state.ackNonce = cached.ackNonce;
        if (cached.userMessage !== undefined) state.userMessage = cached.userMessage;
      }
      // Poller already holds this exact revision: tiny unchanged
      // reply instead of re-sending + re-gzipping the whole state.
      const knownMs = Number(request.headers.get("x-known-updated-at-ms") || 0);
      if (knownMs && knownMs >= updatedAtMs)
        return json({ unchanged: true, updatedAtMs, serverAt: Date.now() });
      // Marker for the async gzip/paging wrapper below (transactionSync
      // cannot await compression).
      return { __statePage: { state, updatedAt: s.updatedAt, updatedAtMs } };
    }
    return err("not_found", 404);
  });
  // Push instantly to a connected board; deliver-once like /next, so
  // the queued copy is dropped only when a socket actually took it.
  if (pushTarget && pushCommand(ctx, pairingId, pushTarget.queued) > 0)
    storage.kv.delete(pushTarget.qKey);
  if (response && response.__statePage) {
    const { state, updatedAt, updatedAtMs } = response.__statePage;
    return jsonMaybeGzip({ state: pageState(state, u.searchParams),
      updatedAt, updatedAtMs, serverAt: Date.now(),
      stateAgeMs: Math.max(0, Date.now() - updatedAtMs) },
      request.headers.get("accept-encoding"));
  }
  return response;
}

export function connectPage() {
  const html = `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1">
<title>Connect Study Lab Board</title>
<body style="font-family:system-ui;background:#121212;color:#eee;padding:24px;max-width:560px;margin:auto">
<h1>Connect Study Lab Board</h1><p id=s>One-time link ready. Your Muse claims it with the helper below — no code typing.</p>
<p>Any Muse: run the connector helper with this same link:</p>
<pre style="white-space:pre-wrap;background:#222;padding:12px;border-radius:12px">python3 board.py connect "&lt;this link&gt;"</pre>
<p>Link expires in 10 minutes and works once. Revoke anytime in the app: Connect Kaju → Revoke shared links / Stop.</p>
</body>`;
  return new Response(html,{headers:{"content-type":"text/html;charset=utf-8","cache-control":"no-store","referrer-policy":"no-referrer"}});
}

// ---- Push channel (WebSocket, hibernation API) ---------------------
// Board holds one socket open; commands are pushed the moment they are
// queued (no 1s poll), and the board streams small live-state deltas
// (pointer/laser/viewport/tool/recent) over the same socket. HTTP
// endpoints stay fully compatible for Android and as fallback.
// Live deltas are cached in memory and merged into GET state; the
// persisted state is refreshed at most 1/s from the socket.
const liveCache = new Map(); // pairingId -> {live, at, ackNonce, userMessage, persistedAt}
function socketsFor(ctx, pairingId) {
  if (!ctx || typeof ctx.getWebSockets !== "function") return [];
  return ctx.getWebSockets().filter(ws => {
    try { return ws.deserializeAttachment()?.pairingId === pairingId; }
    catch { return false; }
  });
}
function pushCommand(ctx, pairingId, cmd) {
  let sent = 0;
  for (const ws of socketsFor(ctx, pairingId)) {
    try { ws.send(JSON.stringify({ type: "command", command: cmd, pushedAt: Date.now() })); sent++; }
    catch {}
  }
  return sent;
}
export async function connectorWsMessage(ws, message, storage, ctx) {
  const kv = storage.kv;
  let m; try { m = JSON.parse(typeof message === "string" ? message : new TextDecoder().decode(message)); }
  catch { return; }
  if (!m || typeof m !== "object") return;
  const att = (() => { try { return ws.deserializeAttachment() || {}; } catch { return {}; } })();
  if (m.type === "ping") { try { ws.send(JSON.stringify({ type: "pong", t: m.t || 0, serverAt: Date.now() })); } catch {} return; }
  if (m.type === "auth") {
    const pairingId = String(m.pairingId || ""), secret = String(m.secret || "");
    if (!PAIRING_ID.test(pairingId) || !SECRET.test(secret)) { try { ws.close(4401, "unauthorized"); } catch {} return; }
    const meta = kv.get("p:" + pairingId);
    if (!meta || !hashEq(meta.secretHash, await sha256(secret))) { try { ws.close(4401, "unauthorized"); } catch {} return; }
    try { ws.serializeAttachment({ pairingId, msgs: 0, windowAt: Date.now() }); } catch {}
    try { ws.send(JSON.stringify({ type: "ready", serverAt: Date.now() })); } catch {}
    // Flush anything queued while the board was away (deliver-once,
    // same semantics as GET /next).
    const now = Math.floor(Date.now() / 1000), prefix = "q:" + pairingId + ":";
    for (const [k, c] of kv.list({ prefix, limit: QUEUE_MAX + 5 })) {
      if (c.expiresAt <= now) { kv.delete(k); continue; }
      kv.delete(k);
      try { ws.send(JSON.stringify({ type: "command", command: c, pushedAt: Date.now() })); } catch {}
    }
    return;
  }
  const pairingId = att.pairingId;
  if (!pairingId) return; // unauthenticated socket: ignore everything else
  // Flood guard: ~40 msgs/s sustained per socket, extras dropped.
  const nowMs = Date.now();
  if (nowMs - (att.windowAt || 0) > 1000) { att.windowAt = nowMs; att.msgs = 0; }
  if (++att.msgs > 40) return;
  try { ws.serializeAttachment(att); } catch {}
  if (m.type === "state" && m.live && typeof m.live === "object") {
    const prev = liveCache.get(pairingId) || {};
    const entry = { live: mergeLive(prev.live, m.live), at: nowMs,
      ackNonce: typeof m.ackNonce === "string" ? m.ackNonce : prev.ackNonce,
      userMessage: typeof m.userMessage === "string" ? m.userMessage : prev.userMessage,
      persistedAt: prev.persistedAt || 0 };
    liveCache.set(pairingId, entry);
    const urgent = entry.ackNonce !== prev.ackNonce || entry.userMessage !== prev.userMessage;
    if (urgent || nowMs - entry.persistedAt > 1000) {
      entry.persistedAt = nowMs;
      const sKey = "s:" + pairingId, cur = kv.get(sKey);
      const live = mergeLive(cur?.state?.live, entry.live);
      const state = { ...(cur?.state || {}), live, status: cur?.state?.status || "web" };
      if (entry.ackNonce !== undefined) state.ackNonce = entry.ackNonce;
      if (entry.userMessage !== undefined) state.userMessage = entry.userMessage;
      kv.put(sKey, { state, updatedAt: Math.floor(nowMs / 1000), updatedAtMs: nowMs });
    }
  }
}
