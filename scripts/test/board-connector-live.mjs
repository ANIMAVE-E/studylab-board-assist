import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomUUID, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import worker, { BoardChatStore } from '../../worker.js';

const js = fs.readFileSync('public/study/boardpage.js', 'utf8');
const relay = fs.readFileSync('connector-relay.js', 'utf8');
const ok = (n, c) => { assert(c, n); console.log('ok', n); };

// Issue 1: continuous live state, not connect-time snapshot only.
ok('live state builder', js.includes('function kajuLiveState()'));
ok('signature check 80ms', js.includes('S.kajuStateTimer=setInterval') && js.includes('},80);'));
ok('post throttle 300ms + heartbeat', js.includes('var wait=300-') && js.includes('>5000)kajuPostState(true)'));
ok('viewport scroll/zoom in state', js.includes('visibleScene:visibleScene') && js.includes('viewportSquare') && js.includes('scrollX:kajuRound(scrollX)'));
ok('active tool + selection', js.includes('activeTool:(st.activeTool') && js.includes('selectedIds:selected.slice(0,40)'));
ok('pointer tracking', js.includes('host.addEventListener("pointermove"') && js.includes('sceneX:sx,sceneY:sy'));
ok('laser trail', js.includes('laserTrail') && js.includes('"laser: "'));
ok('changed/deleted/recent first', js.includes('changedIds:changed.slice()') && js.includes('revisionSeq') && js.includes('fromName') && js.includes('recentElements:recent') && js.includes('"changed: "'));
ok('resume on mount/refresh', js.includes('startBoardWatcher(); kajuPollStart();'));
ok('relay rate allows live posts', relay.includes('statePost: 300') && relay.includes('stateGet: 300'));
ok('state summary small + allElements paging source', js.includes('allElements:ordered.slice(0,800)') && js.includes('elements:ordered.slice(0,20)') && relay.includes('function pageState') && relay.includes('elementsPage'));
ok('state gzip when accepted, identity exact length otherwise', relay.includes('CompressionStream') && relay.includes('"content-encoding": "gzip"') && relay.includes('content-length'));
ok('ui panels + viewport square in state', js.includes('openSidebar:st.openSidebar') && js.includes('viewportSquare='));
ok('connector compile knownIds for laser/zoom/erase', js.includes('knownIds:knownIds,paperWidth'));

// Issue 2: connector drawing goes through the traced native executor.
ok('connector uses traced flow', js.includes('await applyCompiledFlow(nb,compiled,') && js.includes('{connector:true,'));
ok('no direct stamp in connector', !js.includes('nb.applyCompiled(compiled,{})'));
ok('connector anchor = visible area', js.includes('anchor:kajuAnchor()'));
ok('serial commands while drawing', js.includes('S.kajuBusy'));
ok('connector current() own seq', js.includes('applyOpts.connector?genCurrent(gen)&&S.kajuDrawSeq===ctx.seq'));

// Relay: >60 state posts in a minute must not 429 (live laser/pan posts),
// and the latest live payload round-trips intact.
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
  return new BoardChatStore({ storage: { kv, transactionSync(fn) {
    sql.exec('BEGIN IMMEDIATE');
    try { const v = fn(); sql.exec('COMMIT'); return v; }
    catch (e) { sql.exec('ROLLBACK'); throw e; } } } });
}
const relayStore = makeStore();
const env = { ASSETS: { fetch: () => new Response('asset') },
  CHAT_STORE: { idFromName: x => x, get: () => ({ fetch: r => relayStore.fetch(r) }) } };
const pairingId = randomUUID(), secret = randomBytes(32).toString('hex');
const auth = { 'x-pairing-id': pairingId, authorization: 'Bearer ' + secret };
const call = (path, method = 'GET', body, headers = auth) =>
  worker.fetch(new Request('https://demo.test' + path, { method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body) }), env);

assert.equal((await call('/api/connector/pair', 'POST', { pairingId, secret }, {})).status, 200);
for (let i = 0; i < 75; i++) {
  const r = await call('/api/connector/state', 'POST', { state: {
    boardStateText: 'live: tool=laser\nlaser: active points=' + i + ',2',
    live: { activeTool: 'laser', pointer: { sceneX: i, sceneY: 2, down: true },
      laser: { active: true, points: [[i, 2]] }, changedIds: ['circle1'],
      recentElements: [{ id: 'circle1', type: 'ellipse', x: i, y: 2, w: 80, h: 80 }] },
    status: 'web', ackNonce: '', userMessage: '' } });
  assert.equal(r.status, 200, 'state post ' + i + ' must not rate-limit');
}
const got = await (await call('/api/connector/state')).json();
assert.equal(got.state.live.activeTool, 'laser');
assert.equal(got.state.live.pointer.sceneX, 74);
assert.deepEqual(got.state.live.changedIds, ['circle1']);
assert.equal(got.state.live.recentElements[0].type, 'ellipse');
console.log('ok relay live state round-trip, 75 posts no 429');
console.log('PASS board-connector-live');
