import assert from 'node:assert/strict';
import { createHash, randomUUID, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import worker, { BoardChatStore } from '../../worker.js';

// Two instances of the same DO class, separate storage, like production:
// "standalone-chat-store-v1" and "connector-relay-v1".
function makeStore() {
  const sql = new DatabaseSync(':memory:');
  sql.exec('CREATE TABLE t(k text primary key, v text not null)');
  const kv = {
    get: k => { const r = sql.prepare('select v from t where k=?').get(k); return r ? JSON.parse(r.v) : undefined; },
    put: (k, v) => sql.prepare('insert into t values(?,?) on conflict(k) do update set v=excluded.v').run(k, JSON.stringify(v)),
    delete: k => sql.prepare('delete from t where k=?').run(k).changes > 0,
    list: ({ prefix = '', startAfter = '', limit = 1000 } = {}) =>
      new Map(sql.prepare('select k,v from t where k like ? and k>? order by k limit ?')
        .all(prefix + '%', startAfter, limit).map(r => [r.k, JSON.parse(r.v)])),
  };
  const obj = new BoardChatStore({ storage: { kv, transactionSync(fn) {
    sql.exec('BEGIN IMMEDIATE');
    try { const v = fn(); sql.exec('COMMIT'); return v; }
    catch (e) { sql.exec('ROLLBACK'); throw e; } } } });
  return { obj, kv };
}
const chat = makeStore(), relay = makeStore();
const stores = { 'standalone-chat-store-v1': chat.obj, 'connector-relay-v1': relay.obj };
const env = { ASSETS: { fetch: () => new Response('asset') },
  CHAT_STORE: { idFromName: x => x, get: id => ({ fetch: r => stores[id].fetch(r) }) } };
const sha = s => createHash('sha256').update(s).digest('hex');
const now = () => Math.floor(Date.now() / 1000);
const pairingId = randomUUID(), secret = randomBytes(32).toString('hex');
const auth = { 'x-pairing-id': pairingId, authorization: 'Bearer ' + secret };
const call = (path, method = 'GET', body, headers = auth, e = env) =>
  worker.fetch(new Request('https://demo.test' + path, { method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body) }), e);
const envelope = (dsl, extra = {}) => ({ v: 1, nonce: randomBytes(16).toString('hex'),
  ts: now(), kind: 'teach', dsl, sha256: sha(dsl), ...extra });

// Unpaired / bad auth / bad pairing shapes.
assert.equal((await call('/api/connector/next')).status, 401);
assert.equal((await call('/api/connector/pair', 'POST', { pairingId: 'x', secret })).status, 400);
assert.equal((await call('/api/connector/pair', 'POST', { pairingId, secret: 'short' })).status, 400);
assert.equal((await call('/api/connector/command', 'GET')).status, 405);
assert.equal((await call('/api/connector/nope')).status, 404);

// Pair, idempotent re-pair, conflicting secret, wrong-secret auth.
let r = await call('/api/connector/pair', 'POST', { pairingId, secret }, {});
assert.equal(r.status, 200); assert.equal((await r.json()).created, true);
r = await call('/api/connector/pair', 'POST', { pairingId, secret }, {});
assert.equal((await r.json()).created, false);
assert.equal((await call('/api/connector/pair', 'POST',
  { pairingId, secret: randomBytes(32).toString('hex') }, {})).status, 409);
assert.equal((await call('/api/connector/next', 'GET', undefined,
  { 'x-pairing-id': pairingId, authorization: 'Bearer ' + randomBytes(32).toString('hex') })).status, 401);
// Raw secret never stored; only its hash.
const dump = JSON.stringify([...relay.kv.list()]);
assert(!dump.includes(secret) && dump.includes(sha(secret)));

// Command -> next FIFO, deliver-once, empty queue.
assert.deepEqual(await (await call('/api/connector/next')).json(), { command: null });
const dsl1 = 'title: DNS\na[Client] ->|query| b[Resolver]';
r = await call('/api/connector/command', 'POST', envelope(dsl1));
assert.equal(r.status, 202); const { id, expiresAt } = await r.json();
assert(id && expiresAt > now() && expiresAt <= now() + 3600);
const dsl2 = 'note: cached next time';
assert.equal((await call('/api/connector/command', 'POST', envelope(dsl2))).status, 202);
let cmd = (await (await call('/api/connector/next')).json()).command;
assert.equal(cmd.dsl, dsl1); assert.equal(cmd.id, id); assert.equal(cmd.sha256, sha(dsl1));
cmd = (await (await call('/api/connector/next')).json()).command;
assert.equal(cmd.dsl, dsl2);
assert.deepEqual(await (await call('/api/connector/next')).json(), { command: null });

// Envelope guards: replay, stale, hash, kind, destructive (incl. action:).
const e1 = envelope('title: again');
const e1first = await call('/api/connector/command', 'POST', e1);
assert.equal(e1first.status, 202); const e1id = (await e1first.json()).id;
// Idempotent retry (lost 202): same nonce + same DSL dedupes, no redraw.
const e1retry = await call('/api/connector/command', 'POST', e1);
assert.equal(e1retry.status, 202);
const e1retryBody = await e1retry.json();
assert.equal(e1retryBody.id, e1id); assert.equal(e1retryBody.deduped, true);
// Same nonce, different DSL is still a conflict.
assert.equal((await call('/api/connector/command', 'POST',
  envelope('title: different', { nonce: e1.nonce }))).status, 409);
assert.equal((await call('/api/connector/command', 'POST',
  envelope('title: old', { ts: now() - 1000 }))).status, 400);
assert.equal((await call('/api/connector/command', 'POST',
  envelope('title: x', { sha256: sha('other') }))).status, 400);
assert.equal((await call('/api/connector/command', 'POST',
  envelope('title: x', { kind: 'control' }))).status, 400);
for (const bad of ['clear:', 'action: delete-all-chats', 'reset: board',
    'title: ok\ninsert-image: https://x.test/a.png', 'export: png']) {
  r = await call('/api/connector/command', 'POST', envelope(bad));
  assert.equal(r.status, 202, bad + ' must execute, not be refused'); await r.json();
}
// Non-destructive lookalikes pass: label text and node ids.
assert.equal((await call('/api/connector/command', 'POST',
  envelope('note: delete means remove\ndelete[Delete node]'))).status, 202);
while ((await (await call('/api/connector/next')).json()).command) { /* drain */ } // incl. clear/erase/action lines

// State post/get, overwrite, bad shape.
const emptyState = await (await call('/api/connector/state')).json();
assert.equal(emptyState.state, null); assert.equal(emptyState.updatedAt, null);
assert(typeof emptyState.serverAt === 'number'); // latency timestamps
r = await call('/api/connector/state', 'POST',
  { state: { boardStateText: 'a -> b', ackNonce: e1.nonce, status: 'idle' } });
assert.equal(r.status, 200);
let s = await (await call('/api/connector/state')).json();
const unchanged = await (await call('/api/connector/state', 'GET', undefined,
  { ...auth, 'x-known-updated-at-ms': String(s.updatedAtMs || Date.now()) })).json();
assert.equal(unchanged.unchanged, true, 'known revision -> tiny unchanged reply');
assert.equal(s.state.boardStateText, 'a -> b'); assert(s.updatedAt >= now() - 2);
assert.equal((await call('/api/connector/state', 'POST', { state: 'nope' })).status, 400);

// State paging + size (IncompleteRead fix): default read is a
// small summary page, cursor pages reach every element, full returns
// all, summary re-post keeps the full copy, identity carries exact length.
{
  const allElements = Array.from({ length: 120 }, (_, i) => ({
    id: 'el' + i, type: 'rectangle', x: i * 10, y: 0, w: 100, h: 60,
    text: 'Element number ' + i + ' with some label text' }));
  const bigState = { boardStateText: 'x'.repeat(2000), status: 'web',
    live: { revision: 'r-big', elementCount: 120,
      viewport: { viewportSquare: { x: 0, y: 0, w: 800, h: 600 } },
      elements: allElements.slice(0, 20), allElements } };
  assert.equal((await call('/api/connector/state', 'POST',
    { state: bigState })).status, 200);
  const def = await call('/api/connector/state');
  const defText = await def.text();
  const defJson = JSON.parse(defText);
  assert(defText.length < 8000, 'default state page small: ' + defText.length);
  assert.equal(Number(def.headers.get('content-length')),
    new TextEncoder().encode(defText).length);
  assert.equal(defJson.state.elementsPage.total, 120);
  assert.equal(defJson.state.elementsPage.elements.length, 25);
  assert.equal(defJson.state.elementsPage.nextCursor, 25);
  assert.equal(defJson.state.live.allElements, undefined);
  const page2 = await (await call(
    '/api/connector/state?cursor=100&limit=100')).json();
  assert.equal(page2.state.elementsPage.elements.length, 20);
  assert.equal(page2.state.elementsPage.elements[0].id, 'el100');
  assert.equal(page2.state.elementsPage.nextCursor, null);
  const full = await (await call('/api/connector/state?full=1')).json();
  assert.equal(full.state.live.allElements.length, 120);
  assert.equal(full.state.elementsPage.elements.length, 120);
  // Summary re-post (same revision, no allElements) keeps paging complete.
  const summary = { ...bigState, live: { ...bigState.live } };
  delete summary.live.allElements;
  assert.equal((await call('/api/connector/state', 'POST',
    { state: summary })).status, 200);
  const afterSummary = await (await call(
    '/api/connector/state?cursor=119&limit=1')).json();
  assert.equal(afterSummary.state.elementsPage.total, 120);
  assert.equal(afterSummary.state.elementsPage.elements[0].id, 'el119');
  // Gzip when accepted (identity >~7KB truncated live, IncompleteRead):
  // content-encoding gzip, NO content-length (PR#32 bug was a length
  // that did not match the gzipped body), gunzips to the full state.
  const gz = await call('/api/connector/state?full=1', 'GET', undefined,
    { ...auth, 'accept-encoding': 'gzip' });
  assert.equal(gz.headers.get('content-encoding'), 'gzip');
  assert.equal(gz.headers.get('content-length'), null);
  const gzBuf = Buffer.from(await gz.arrayBuffer());
  assert.equal(gzBuf[0], 0x1f); assert.equal(gzBuf[1], 0x8b);
  const { gunzipSync } = await import('node:zlib');
  assert.equal(JSON.parse(gunzipSync(gzBuf)).state.live.allElements.length, 120);
  // Default page carries no duplicated recentElements/events.
  assert(!defJson.state.live.recentElements || defJson.state.live.recentElements.length <= 3);
  assert.equal(defJson.state.live.events, undefined);
}

// Isolation: second pairing sees empty queue/state.
const p2 = randomUUID(), s2 = randomBytes(32).toString('hex');
const auth2 = { 'x-pairing-id': p2, authorization: 'Bearer ' + s2 };
await call('/api/connector/pair', 'POST', { pairingId: p2, secret: s2 }, {});
assert.deepEqual(await (await call('/api/connector/next', 'GET', undefined, auth2)).json(),
  { command: null });
assert.equal((await (await call('/api/connector/state', 'GET', undefined, auth2)).json()).state, null);

// Queue cap + command rate limit (60/min): 20 queued ok, 21st queue_full.
for (let i = 0; i < 20; i++)
  assert.equal((await call('/api/connector/command', 'POST',
    envelope('note: q' + i), auth2)).status, 202);
r = await call('/api/connector/command', 'POST', envelope('note: over'), auth2);
assert.equal(r.status, 429); assert.equal((await r.json()).error, 'queue_full');

// Unpair revokes everything; re-pair with a fresh secret then works.
assert.equal((await call('/api/connector/unpair', 'POST')).status, 200);
assert.equal((await call('/api/connector/next')).status, 401);
assert.equal((await call('/api/connector/state')).status, 401);
const secret3 = randomBytes(32).toString('hex');
assert.equal((await call('/api/connector/pair', 'POST',
  { pairingId, secret: secret3 }, {})).status, 200);


// Awareness: full text, arrow names, monotonic seq, delta merge, stale guard.
{
  const auth3={...auth,authorization:'Bearer '+secret3};
  const long='x'.repeat(200);
  const mk=(seq,els,delta)=>({state:{status:'web',live:{revision:'r'+seq,revisionSeq:seq,elementCount:els?els.length:2,
    ...(els?{allElements:els}:{}),delta,event:delta}}});
  let els=[{id:'a',type:'rectangle',text:long},{id:'arr',type:'arrow',text:'calls api',label:'calls api',from:'a',to:'b',fromName:long,toName:'Lambda'}];
  assert.equal((await call('/api/connector/state','POST',mk(1,els,{seq:1,changedIds:['a','arr'],deletedIds:[],changedElements:els}),auth3)).status,200);
  // delta-only post: update a, delete arr, no allElements -> relay merges
  const d2={seq:2,changedIds:['a'],deletedIds:['arr'],changedElements:[{id:'a',type:'rectangle',text:'updated '+long}]};
  assert.equal((await call('/api/connector/state','POST',mk(2,null,d2),auth3)).status,200);
  let st=(await (await call('/api/connector/state?full=1','GET',undefined,auth3)).json()).state;
  assert.equal(st.live.revisionSeq,2); assert.equal(st.live.allElements.length,1);
  assert.equal(st.live.allElements[0].text,'updated '+long);
  assert.equal(st.live.events.length,2); assert.equal(st.live.events[1].deletedIds[0],'arr');
  // stale seq must not overwrite newer content
  assert.equal((await call('/api/connector/state','POST',mk(1,[{id:'z',type:'text',text:'stale'}],{seq:1,changedIds:['z'],deletedIds:[],changedElements:[]}),auth3)).status,200);
  st=(await (await call('/api/connector/state?full=1','GET',undefined,auth3)).json()).state;
  assert.equal(st.live.revisionSeq,2); assert.equal(st.live.allElements[0].id,'a');
  const src=await import('node:fs').then(fs=>fs.readFileSync(new URL('../../public/study/boardpage.js',import.meta.url),'utf8'));
  assert(!src.includes('slice(0,full?80:48)')); assert(src.includes('fromName')); assert(src.includes('revisionSeq'));
}

// Chat store instance untouched by relay traffic.
assert.equal([...chat.kv.list()].length, 0);
console.log('PASS connector relay: pair/hash-only, auth, FIFO deliver-once, nonce/stale/hash/kind guards, destructive refusal, state, isolation, queue cap, unpair');
