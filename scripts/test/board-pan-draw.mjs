// Pan/zoom while drawing: camera move is viewing, not an edit.
import fs from 'fs'; import vm from 'vm'; import assert from 'assert';
const bp = fs.readFileSync(new URL('../../public/study/boardpage.js', import.meta.url), 'utf8');
assert(!bp.includes('S.manualNavAt = Date.now();\n            clearNativeVisual'));
assert(bp.includes('tx.traceStartedAt'));
assert(!bp.includes('Pan once to the action'));
assert(bp.includes('!(S.manualNavAt > turnStartedAt)')); // no fit yank after manual nav
assert(bp.includes('anchor:ctx.anchor'));
const src = fs.readFileSync(new URL('../../public/study/boarddsl.js', import.meta.url), 'utf8');
const ctx = { window: {}, console }; ctx.window = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
const D = ctx.SLBoardDSL; assert(D);
let els = [{ id:'old', type:'rectangle', x:0, y:0, width:200, height:80, version:1,
  customData:{slOwner:'teacher'} }];
const nb = D.createNativeBoard({ getElements:()=>els,
  getAppState:()=>({width:900,height:700,zoom:{value:1},scrollX:-5000,scrollY:-5000}),
  appendSkeletons:sk=>{els=els.concat(sk)}, updateScene:u=>{if(u.elements)els=u.elements} },
  { trustedSkeleton:true, getContext:()=>({teacherIds:['old']}) });
const compiled = D.compile('title: New\nbox[Hello]');
const plan = nb.planCompiled(compiled, { anchor:{x:5000,y:5000} });
assert(plan.ok, JSON.stringify(plan.error||{}));
const skels = plan.actions.map(a=>a.payload&&a.payload.skeleton).filter(Boolean);
assert(skels.length && skels.every(e=>e.x>=0 && e.y>=0 && e.x<1600 && e.y<2263),
  'fixed page placement, anchor ignored: '+JSON.stringify(skels.map(e=>[e.id,e.x,e.y])));
// ---- Zoom / hand-pan DURING live drawing must never stop the queue ----
// Extract the real executor (same harness pattern as board-flow-pages).
const execSource = bp.slice(bp.indexOf('  async function performNativeTools('),
  bp.indexOf('  function failAsk('));
const deltaCode = bp.slice(bp.indexOf('  function nativeIndex('),
  bp.indexOf('  function rollbackNativeChanges('));
class Node {
  constructor(){this.style={};this.children=[];this.attrs={};}
  appendChild(n){n.parentNode=this;this.children.push(n);return n;}
  remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(n=>n!==this);}
  setAttribute(k,v){this.attrs[k]=v;}
  getBoundingClientRect(){return {left:0,top:0,width:900,height:700};}
}
function executorHarness(state, getEls, fitCalls) {
  const host = new Node();
  state.el = { querySelector: () => host };
  const document = { createElement: () => new Node(), createElementNS: () => new Node() };
  const api = { getAppState: () => state.app }; state.api = api;
  return new Function('S','window','document','rawApi','chromeInsets','geomOf',
    'nativeSnapshot','cloneJSON','clearNativeDrafts','clearNativeVisual','setStatus','fitCamera','mobileDrawingStarted',
    deltaCode + execSource + ';return performNativeTools;')(
    state, { matchMedia: () => ({ matches: false }), SLBoardDSL: D }, document,
    () => api, () => ({ left: 20, right: 20, top: 72, bottom: 84 }),
    id => getEls().find(e => e.id === id && !e.isDeleted),
    () => structuredClone(getEls()), v => structuredClone(v),
    () => {}, () => {}, () => {}, (...a) => fitCalls.push(a), () => {});
}
function mockBoard(opts = {}) {
  let els = opts.els || [], teacher = new Set(opts.teacher || []);
  const state = { manualNavAt: 0, learnerEditAt: 0,
    app: { width: 900, height: 700, zoom: { value: 1 }, scrollX: 0, scrollY: 0,
      selectedElementIds: {}, activeTool: { type: 'hand' } },
    _canvasPointerIds: new Set() };
  const nb = D.createNativeBoard({
    getElements: () => els, getAppState: () => state.app,
    appendSkeletons: sk => {
      if (opts.onAppend) opts.onAppend(sk, state);
      const land = () => { els = els.concat(sk.map(e => ({ ...structuredClone(e), version: 1,
        ...(e.start ? { startBinding: { elementId: e.start.id } } : {}),
        ...(e.end ? { endBinding: { elementId: e.end.id } } : {}) })));
        sk.forEach(e => teacher.add(e.id)); };
      if (opts.dropIds && sk.some(e => opts.dropIds.has(e.id))) return; // gesture overwrote it
      if (opts.landDelayMs) setTimeout(land, opts.landDelayMs); else land();
    },
    updateScene: u => { if (u.elements) els = structuredClone(u.elements);
      if (u.appState) Object.assign(state.app, u.appState); },
  }, { trustedSkeleton: true, allowClearAll: true, deferAck: !!opts.deferAck,
    getContext: () => ({ teacherIds: [...teacher] }) });
  return { nb, state, els: () => els, teacher };
}

// 1. User zooms + hand-pans far away after the first element lands:
//    every remaining element still draws, camera is never yanked back.
{
  const fitCalls = [];
  const { nb, state, els } = mockBoard({ onAppend: (sk, st) => {
    // simulate wheel/pinch zoom + hand pan mid-drawing
    st.app.zoom = { value: 2.5 }; st.app.scrollX = -6000; st.app.scrollY = -6000;
    st.manualNavAt = Date.now();
  }});
  const run = executorHarness(state, els, fitCalls);
  const plan = nb.planCompiled(
    D.compile('a[Client]\nb[Server]\nc[Database]\na -> b\nb -> c\ntext note[Flow note]'),
    { turnId: 'zoompan', anchor: { x: 60, y: 90 } });
  assert(plan.ok, JSON.stringify(plan.error || {}));
  const tx = { changes: [], actionIds: {}, unsettled: false };
  const result = await run(nb, { actions: plan.actions, expectedRevision: plan.revision,
    turnId: 'zoompan' }, tx, () => true, Date.now());
  assert(result.ok, 'drawing completes despite zoom/pan: ' +
    JSON.stringify(result.results.map(r => r.error)));
  for (const id of ['a', 'b', 'c', 'note'])
    assert(els().some(e => e.id === id && !e.isDeleted), id + ' drawn after zoom/pan');
  assert.equal(fitCalls.length, 0, 'no camera yank after manual zoom/pan');
  assert.equal(state.app.scrollX, -6000, 'user camera left exactly where they put it');
  assert.equal(state.app.zoom.value, 2.5, 'user zoom left alone');
}

// 2. One append lost to the gesture (never lands) + its arrow dependency:
//    the rest of the diagram still draws instead of stopping permanently.
{
  const fitCalls = [];
  const { nb, state, els } = mockBoard({ dropIds: new Set(['b']),
    onAppend: (sk, st) => { st.manualNavAt = Date.now();
      st.app.zoom = { value: 0.5 }; st.app.scrollX = -6000; st.app.scrollY = -6000; } });
  const run = executorHarness(state, els, fitCalls);
  const plan = nb.planCompiled(
    D.compile('a[Client]\nb[Server]\nc[Database]\na -> b\ntext note[Still drawn]'),
    { turnId: 'lost', anchor: { x: 60, y: 90 } });
  assert(plan.ok);
  const tx = { changes: [], actionIds: {}, unsettled: false };
  const result = await run(nb, { actions: plan.actions, expectedRevision: plan.revision,
    turnId: 'lost' }, tx, () => true, Date.now());
  assert(!result.ok, 'lost element is reported, not hidden');
  assert.equal(result.results.length, plan.actions.length,
    'every queued action was attempted, none abandoned');
  for (const id of ['a', 'c', 'note'])
    assert(els().some(e => e.id === id && !e.isDeleted),
      id + ' drawn even though b was lost mid-pan');
}

// 3. Native ack delayed while the user keeps panning (pointer held):
//    executor waits for the ack instead of expiring and abandoning queue.
{
  const fitCalls = [];
  const { nb, state, els } = mockBoard({ deferAck: true, landDelayMs: 1500,
    onAppend: (sk, st) => { st._canvasPointerIds.add(7); st.manualNavAt = Date.now();
      st.app.scrollX = -6000; st.app.scrollY = -6000;
      setTimeout(() => st._canvasPointerIds.clear(), 1600); } });
  const run = executorHarness(state, els, fitCalls);
  const plan = nb.planCompiled(D.compile('a[Client]\nb[Server]'),
    { turnId: 'ack', anchor: { x: 60, y: 90 } });
  assert(plan.ok);
  const tx = { changes: [], actionIds: {}, unsettled: false };
  const result = await run(nb, { actions: plan.actions, expectedRevision: plan.revision,
    turnId: 'ack' }, tx, () => true, Date.now());
  assert(result.ok, 'delayed ack during pan still completes: ' +
    JSON.stringify(result.results.map(r => r.error)));
  assert(els().some(e => e.id === 'a') && els().some(e => e.id === 'b'));
}

// 4. Clear/reset via DSL actually empties the board, then redraw works in
//    the same command, at the anchored visible area (not below old work),
//    and reports ok (no false inspect_failed from the new elements).
for (const src of ['clear:\na[New]\nb[Next]\na -> b', 'clear: all\na[New]',
                   'reset:\na[New]', 'reset: board\na[New]']) {
  const oldEls = [
    { id: 'old', type: 'rectangle', x: 60, y: 90, width: 220, height: 90, version: 3,
      versionNonce: 11, customData: { slOwner: 'teacher' } },
    { id: 'mine', type: 'text', x: 60, y: 300, width: 160, height: 25, version: 1,
      versionNonce: 12, text: 'student note' }];
  const { nb, els } = mockBoard({ els: structuredClone(oldEls), teacher: ['old'] });
  const compiled = D.compile(src, { knownIds: ['old', 'mine'] });
  assert.equal(compiled.errors.length, 0, src + ': ' + JSON.stringify(compiled.errors));
  const r = nb.applyCompiled(compiled,
    { turnId: 'clr', allowClearAll: true, anchor: { x: 60, y: 90 } });
  assert(r.ok, src + ' clear+redraw ok: ' +
    JSON.stringify(r.results.filter(x => !x.ok).map(x => x.error)));
  const live = els().filter(e => !e.isDeleted);
  assert(!live.some(e => e.id === 'old' || e.id === 'mine'),
    src + ': old elements actually cleared');
  const a = live.find(e => e.id === 'a');
  assert(a, src + ': redrawn after clear');
  assert(a.y < 400, src + ': redraw at anchored area, not below cleared work (y=' + a.y + ')');
}
// Clear-only still empties everything.
{
  const { nb, els } = mockBoard({ els: [{ id: 'x', type: 'rectangle', x: 0, y: 0,
    width: 100, height: 60, version: 1 }], teacher: [] });
  const r = nb.applyCompiled(D.compile('clear:'), { turnId: 'c2', allowClearAll: true });
  assert(r.ok && els().every(e => e.isDeleted), 'clear-only empties board');
}

// 5. Host wiring: manual nav is recorded even while appending / inside the
//    own-camera window; sync acks never roll back a live drawing; the
//    clear-board action bumps versionNonce so history/sync see deletion;
//    erase+redraw goes through the incremental executor, erase first.
assert(!bp.includes('!S._camAnim && !S.appending && !S.rebuilding'),
  'manual zoom/pan recorded during drawing, not gated by appending/rebuilding');
assert(bp.includes('S.nativeTxn || S.kajuBusy'),
  'store sync ack cannot applyChat/rollback mid-drawing');
assert(/clear-board[\s\S]{0,600}versionNonce/.test(bp),
  'clear-board bumps version/versionNonce');
assert(!bp.includes('a.op==="erase"||a.op==="update"'),
  'erase+redraw is not stamped atomically; it draws live, erase first');

console.log('PASS board-pan-draw');
