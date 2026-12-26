import assert from 'node:assert/strict';
import { createHash, randomUUID, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import worker, { BoardChatStore } from '../../worker.js';
import { connectorWsMessage } from '../../connector-relay.js';

// Simulated DO ctx with hibernation-style sockets.
function makeStore() {
  const sql = new DatabaseSync(':memory:');
  sql.exec('CREATE TABLE t(k text primary key, v text not null)');
  const kv = {
    get: k => { const r = sql.prepare('select v from t where k=?').get(k); return r ? JSON.parse(r.v) : undefined; },
    put: (k, v) => sql.prepare('insert into t values(?,?) on conflict(k) do update set v=excluded.v').run(k, JSON.stringify(v)),
    delete: k => sql.prepare('delete from t where k=?').run(k).changes > 0,
    list: ({ prefix = '', limit = 1000 } = {}) =>
      new Map(sql.prepare('select k,v from t where k like ? order by k limit ?')
        .all(prefix + '%', limit).map(r => [r.k, JSON.parse(r.v)])),
  };
  const sockets = [];
  const ctx = { storage: { kv, transactionSync(fn) {
      sql.exec('BEGIN IMMEDIATE');
      try { const v = fn(); sql.exec('COMMIT'); return v; }
      catch (e) { sql.exec('ROLLBACK'); throw e; } } },
    acceptWebSocket(ws) { sockets.push(ws); },
    getWebSockets() { return sockets; } };
  return { obj: new BoardChatStore(ctx), kv, ctx, sockets };
}
const relay = makeStore(), chat = makeStore();
const stores = { 'standalone-chat-store-v1': chat.obj, 'connector-relay-v1': relay.obj };
const env = { ASSETS: { fetch: () => new Response('asset') },
  CHAT_STORE: { idFromName: x => x, get: id => ({ fetch: r => stores[id].fetch(r) }) } };
const sha = s => createHash('sha256').update(s).digest('hex');
const pairingId = randomUUID(), secret = randomBytes(32).toString('hex');
const auth = { 'x-pairing-id': pairingId, authorization: 'Bearer ' + secret };
const call = (path, method = 'GET', body, headers = auth) =>
  worker.fetch(new Request('https://demo.test' + path, { method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body) }), env);
const envelope = dsl => ({ v: 1, nonce: randomBytes(16).toString('hex'),
  ts: Math.floor(Date.now() / 1000), kind: 'teach', dsl, sha256: sha(dsl) });
function fakeSocket() {
  return { sent: [], att: null, closed: null,
    send(m) { this.sent.push(JSON.parse(m)); },
    close(code) { this.closed = code; },
    serializeAttachment(a) { this.att = a; },
    deserializeAttachment() { return this.att; } };
}
await call('/api/connector/pair', 'POST', { pairingId, secret }, {});

// Explicit content-length on JSON (IncompleteRead fix).
let r = await call('/api/connector/state');
assert.equal(Number(r.headers.get('content-length')),
  new TextEncoder().encode(await r.clone().text()).length);

// Queue a command with no socket: stays queued for poll (Android path).
await call('/api/connector/command', 'POST', envelope('title: queued'));

// Bad auth socket is closed, receives nothing.
const bad = fakeSocket(); relay.sockets.push(bad);
await connectorWsMessage(bad, JSON.stringify({ type: 'auth', pairingId, secret: randomBytes(32).toString('hex') }), relay.ctx.storage, relay.ctx);
assert.equal(bad.closed, 4401); assert.equal(bad.sent.length, 0);

// Good auth: ready + queued command flushed instantly, queue drained.
const ws = fakeSocket(); relay.sockets.push(ws);
const t0 = Date.now();
await connectorWsMessage(ws, JSON.stringify({ type: 'auth', pairingId, secret }), relay.ctx.storage, relay.ctx);
assert.equal(ws.sent[0].type, 'ready');
assert.equal(ws.sent[1].type, 'command');
assert.equal(ws.sent[1].command.dsl, 'title: queued');
assert(ws.sent[1].pushedAt >= t0);
assert.equal((await (await call('/api/connector/next')).json()).command, null);

// New command is pushed in the same request, not left for polling.
r = await call('/api/connector/command', 'POST', envelope('title: pushed'));
assert.equal(r.status, 202);
const body = await r.json(); assert(typeof body.serverAt === 'number');
const pushed = ws.sent.at(-1);
assert.equal(pushed.type, 'command'); assert.equal(pushed.command.dsl, 'title: pushed');
assert.equal((await (await call('/api/connector/next')).json()).command, null);

// Live delta over socket merges into GET state with age timestamps.
await call('/api/connector/state', 'POST', { state: { boardStateText: 'x', status: 'web' } });
await connectorWsMessage(ws, JSON.stringify({ type: 'state',
  live: { at: Date.now(), activeTool: 'laser', laser: { points: [[1, 2]] } },
  ackNonce: 'n1' }), relay.ctx.storage, relay.ctx);
const s = await (await call('/api/connector/state')).json();
assert.equal(s.state.live.activeTool, 'laser');
assert.equal(s.state.ackNonce, 'n1');
assert(s.stateAgeMs >= 0 && s.stateAgeMs < 5000);
assert(typeof s.serverAt === 'number' && typeof s.updatedAtMs === 'number');

// Ping/pong for latency measurement.
await connectorWsMessage(ws, JSON.stringify({ type: 'ping', t: 123 }), relay.ctx.storage, relay.ctx);
assert.equal(ws.sent.at(-1).type, 'pong'); assert.equal(ws.sent.at(-1).t, 123);
console.log('PASS connector push: ws auth, queue flush, instant command push, live delta merge, content-length, ping');
// Partial success commits: one failed action must not roll back drawn work.
import fs from 'node:fs';
const bp = fs.readFileSync(new URL('../../public/study/boardpage.js', import.meta.url), 'utf8');
assert(bp.includes('finishNativeTxn(tx,true)') && !bp.includes('finishNativeTxn(tx,!!result.ok)'),
  'partial connector draw must commit, not vanish one by one');
console.log('PASS partial draw commits (no vanish rollback)');
