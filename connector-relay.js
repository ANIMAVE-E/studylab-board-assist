// Connector relay: Muse <-> Study Lab Board Android app, via this Worker.
// Contract: ~/workspace/studylab-connector/API-CONTRACT.md (v1).
//
// Storage reuses the BoardChatStore Durable Object class (separate
// instance "connector-relay-v1", so no new class, migration, or wrangler
// change). Only SHA-256(secret) is stored; the raw pairing secret is
// hashed in the Worker and never persisted or logged. Commands are
// short-lived queue entries (600s TTL), state is latest-only (3600s TTL),
// nonces are single-use, and destructive DSL is refused server-side.
const MAX_BODY = 64 * 1024, MAX_DSL = 32768, QUEUE_MAX = 20;
const CMD_TTL = 600, STATE_TTL = 3600, PAIR_TTL = 90 * 24 * 3600;
const TS_SKEW = 300, MAX_PAIRINGS = 512;
// Live board state posts up to ~3/s while the user draws/pans/lasers
// (client-throttled, changed-only + 5s heartbeat); reads match.
const RATE = { command: 60, next: 180, statePost: 300, stateGet: 300, pair: 60 };
const PAIRING_ID = /^[A-Za-z0-9_-]{16,64}$/;
const SECRET = /^[A-Za-z0-9_-]{32,128}$/;
const NONCE = /^[A-Za-z0-9_-]{16,64}$/;
const DESTRUCTIVE = /^\s*(?:action\s*:\s*)?(clear|delete|erase|reset|load-scene|delete-chat|delete-all-chats|web-embed|insert-image|export|share)\b\s*(?::|\s|$)/i;
const json = (o, status = 200) => new Response(JSON.stringify(o),
  { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const err = (error, status, extra = {}) => json({ error, ...extra }, status);
const encoder = new TextEncoder();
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
  "/api/connector/claim": "POST",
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
export async function connectorStoreFetch(request, storage) {
  const u = new URL(request.url), kv = storage.kv;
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
    for (const line of b.dsl.split("\n")) {
      const m = DESTRUCTIVE.exec(line);
      if (m) return err("destructive_refused", 422, { directive: m[1].toLowerCase() });
    }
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

  return storage.transactionSync(() => {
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
    if (meta.rate.minute !== minute)
      meta.rate = { minute, command: 0, next: 0, statePost: 0, stateGet: 0 };
    const bucket = u.pathname === "/api/connector/command" ? "command"
      : u.pathname === "/api/connector/next" ? "next"
      : u.pathname === "/api/connector/state"
        ? (request.method === "POST" ? "statePost" : "stateGet") : null;
    if (bucket) {
      meta.rate[bucket]++;
      if (meta.rate[bucket] > RATE[bucket]) { kv.put(metaKey, meta); return err("rate_limited", 429); }
    }
    meta.lastSeen = now;

    if (u.pathname === "/api/connector/claim") {
      if (meta.claimedAt) { kv.put(metaKey, meta); return err("already_claimed", 409); }
      meta.claimedAt = now; meta.inviteExpiresAt = 0; kv.put(metaKey, meta);
      return json({ ok: true, pairingId, claimedAt: now });
    }
    if (u.pathname === "/api/connector/unpair") { wipe(); return json({ ok: true, revoked: true }); }

    if (u.pathname === "/api/connector/command") {
      for (const [h, exp] of Object.entries(meta.nonces))
        if (exp <= now) delete meta.nonces[h];
      if (meta.nonces[envelope.nonceHash]) { kv.put(metaKey, meta); return err("nonce_reused", 409); }
      if (pruneQueue().length >= QUEUE_MAX) { kv.put(metaKey, meta); return err("queue_full", 429); }
      const id = crypto.randomUUID(), expiresAt = now + CMD_TTL;
      const { nonceHash, ...cmd } = envelope;
      kv.put(queuePrefix + String(++meta.seq).padStart(12, "0"),
        { id, ...cmd, receivedAt: now, expiresAt });
      meta.nonces[nonceHash] = now + CMD_TTL;
      kv.put(metaKey, meta);
      return json({ ok: true, id, expiresAt }, 202);
    }
    if (u.pathname === "/api/connector/next") {
      const live = pruneQueue();
      kv.put(metaKey, meta);
      if (!live.length) return json({ command: null });
      kv.delete(live[0][0]); // deliver-once; app dedupes by nonce
      return json({ command: live[0][1] });
    }
    if (u.pathname === "/api/connector/state" && request.method === "POST") {
      kv.put(stateKey, { state: stateBody, updatedAt: now });
      kv.put(metaKey, meta);
      return json({ ok: true, updatedAt: now });
    }
    if (u.pathname === "/api/connector/state") {
      const s = kv.get(stateKey);
      kv.put(metaKey, meta);
      if (!s || now - s.updatedAt > STATE_TTL) return json({ state: null, updatedAt: null });
      return json({ state: s.state, updatedAt: s.updatedAt });
    }
    return err("not_found", 404);
  });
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
