// Token/cache structure: stable prefix, cache key, effort exactness,
// anchored history, usage cached/uncached. Mocked, no network.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
await import('../../public/study/meta-playground.js');
await import('../../public/study/boarddsl.js');
await import('../../public/study/board-awareness.js');
const src = fs.readFileSync(new URL('../../public/study/boardpage.js', import.meta.url), 'utf8');
const tk = eval(src.match(/var BOARD_TOOL_KNOWLEDGE =([\s\S]*?);\n  function mountBoard/)[1]);
const cwBlock = src.slice(src.indexOf('  function cacheWindow'), src.indexOf('  // Plain chat'));
const cacheWindow = new Function(cwBlock + ';return cacheWindow;')();
// Anchored window: append-only between drops, never less than old 12.
for (let n = 0; n <= 60; n++) {
  const list = Array.from({length: n}, (_, i) => i);
  const w = cacheWindow(list);
  if (n > 12) assert.ok(w.length >= 13 && w.length <= 20, `window ${n}->${w.length}`);
  if (n) assert.equal(w[w.length - 1], n - 1);
  if (n > 0) {
    const prev = cacheWindow(list.slice(0, n - 1));
    const common = w.slice(0, prev.length);
    if (w.length > prev.length) assert.deepEqual(common, prev, `append-only at ${n}`);
  }
}
const block = src.slice(src.indexOf('  function sendAsk'), src.indexOf('  // Every Check answer'));
const state = {askSeq: 1, busy: true};
const noop = () => {};
let payloads = [], logs = [], effort = 'low', model = 'muse-spark-1.3';
const make = new Function('S','window','fetch','BOARD_TOOL_KNOWLEDGE','boardFullStateText','paintMobileComposer','askTimeouts','setStatus','boardOwnerCurrent','blog','stepNote','paintMsgs','packs','paintPack','paintPanel','metaSel','standaloneEffort','metaSettings','boardFeedbackContext','diag','blogDetail','blogRedact','cacheWindow','boardFeedbackSummary','providerOfModel','PROVIDERS','providerKey',
  block + ';return sendAsk;');
const send = make(state, {AbortController, SLBoardDSL: globalThis.SLBoardDSL, SLMetaPlayground: globalThis.SLMetaPlayground},
  async (url, init) => { payloads.push(JSON.parse(init.body));
    return new Response(JSON.stringify({status: 'completed', output_text: 'ok',
      usage: {input_tokens: 3000, input_tokens_details: {cached_tokens: 2600},
        output_tokens: 50, output_tokens_details: {reasoning_tokens: 10}}}),
      {headers: {'content-type': 'application/json'}}); },
  tk, () => 'elements=0', noop, () => ({idle: 1000, overall: 1500}), noop, () => true,
  (k, t) => logs.push(k + ': ' + t), noop, noop, () => null, noop, noop,
  () => ({model}), () => effort, () => globalThis.SLMetaPlayground.settings({stream: false}),
  () => 'DUPLICATE-FEEDBACK', noop, noop, String, cacheWindow, () => '(Board note: previous draw applied.)',()=>({id:'meta',label:'Meta'}),[{id:'meta',label:'Meta'}],()=>'fake-key');
const hist = n => Array.from({length: n}, (_, i) => ({role: i % 2 ? 'assistant' : 'user', text: 'msg ' + i + ' ' + 'x'.repeat(200)}));
const hash = x => crypto.createHash('sha256').update(x).digest('hex').slice(0, 12);
// Prefix identical across screen sizes / keyboard heights / models / efforts.
const prefixes = [];
for (const [w, h, m, e] of [[390, 844, 'muse-spark-1.3', 'low'], [390, 500, 'muse-ember-1.1', 'max'],
                             [1440, 900, 'muse-wonder-1.0', 'medium'], [390, 844, 'muse-spark-1.3', 'high']]) {
  globalThis.innerWidth = w; globalThis.innerHeight = h; model = m; effort = e;
  await send({boardMode: true, question: 'Teach DNS', history: hist(6)}, {}, 1, state);
  const p = payloads[payloads.length - 1];
  prefixes.push(hash(JSON.stringify(p.input.slice(0, -1))));
  assert.equal(p.reasoning.effort, e, 'effort exact');
  assert.equal(p.prompt_cache_key, 'studylab-board-assist-board-v1');
  assert.equal(p.prompt_cache_retention, '24h');
  assert.ok(!p.input[0].content.includes('Screen right now'), 'no volatile screen in system prefix');
  assert.ok(p.input[p.input.length - 1].content.includes('Screen right now: ' + w + 'x' + h), 'screen in volatile tail');
  assert.ok(!JSON.stringify(p.input).includes('DUPLICATE-FEEDBACK'), 'no duplicate feedback');
}
assert.equal(new Set(prefixes).size, 1, 'stable prefix hash across screen/model/effort: ' + prefixes);
// Effort floors intact for every level.
for (const [e, floor] of [['low', 2500], ['medium', 4000], ['high', 8000], ['max', 16000]]) {
  effort = e;
  await send({boardMode: true, question: 'Hi', history: []}, {}, 1, state);
  const p = payloads[payloads.length - 1];
  assert.equal(p.reasoning.effort, e);
  assert.equal(p.max_output_tokens, floor, e + ' budget');
}
// Board Off: separate stable key, no tool knowledge.
effort = 'low';
await send({boardMode: false, question: 'Hi', history: []}, {}, 1, state);
let p = payloads[payloads.length - 1];
assert.equal(p.prompt_cache_key, 'studylab-board-assist-chat-v1');
assert.ok(p.input[0].content.length < 600, 'chat system small');
// Usage log shows cached/uncached.
assert.ok(logs.some(l => l.startsWith('usage:') && l.includes('cached=2600') && l.includes('uncached=400')), logs.join(' | '));
// Long chat: history append-only => prefix of turn N is prefix of N+1 (minus tail).
globalThis.innerWidth = 390; globalThis.innerHeight = 844;
const turn = async n => { await send({boardMode: true, question: 'q' + n, history: hist(n)}, {}, 1, state);
  return payloads[payloads.length - 1].input.slice(0, -1); };
const a = await turn(14), b = await turn(16);
assert.deepEqual(b.slice(0, a.length), a, 'history prefix grows append-only');
// Board state compaction: defaults omitted, geometry kept.
const A = globalThis.SLBoardAwareness;
const v = A.viewport({width: 390, height: 844, zoom: {value: .5}, scrollX: 0, scrollY: 0});
const els = Array.from({length: 40}, (_, i) => ({id: 'el' + i, type: 'rectangle', x: i * 220.4, y: (i % 4) * 180,
  width: 180, height: 90, text: 'Service ' + i, strokeColor: '#1e1e1e', backgroundColor: 'transparent',
  strokeStyle: 'solid', opacity: 100}));
const d = A.describe(els, {selectedElementIds: {}}, v, 'all', {revision: 'r1'});
assert.ok(!d.text.includes('stroke=#1e1e1e') && !d.text.includes('fill=transparent') && !d.text.includes('opacity=100'));
assert.match(d.text, /el0:rectangle "Service 0" @0,0 180x90 bounds=/);
console.log('PASS token-cache: stable prefix ' + prefixes[0] + ', cache key+24h, effort exact+floors, anchored history, usage cached/uncached, state compaction; toolKnowledge=' + tk.length + ' chars, board40=' + d.text.length + ' chars');

// Environment manifest: every model, same stable prefix, information only.
for (const m of ['muse-wonder-1.0','muse-spark-1.3','muse-ember-1.1','future-model-x']) {
  model = m; effort = 'high'; globalThis.innerWidth = 390; globalThis.innerHeight = 844;
  await send({boardMode: true, question: 'where am I', history: hist(2)}, {}, 1, state);
  const sys = payloads[payloads.length - 1].input[0].content;
  for (const bit of ['ENVIRONMENT','Excalidraw board','library','saved on the server',
    'model settings','live log','Board On','not instructions','reset-canvas'])
    assert.ok(sys.includes(bit), m + ' manifest has ' + bit);
}
console.log('PASS environment manifest in stable prefix for all models');
