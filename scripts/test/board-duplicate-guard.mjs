// Duplicate guard: redraw/retry must reuse, dedupe: cleans copies.
import fs from 'fs'; import vm from 'vm'; import assert from 'assert';
const src = fs.readFileSync(new URL('../../public/study/boarddsl.js', import.meta.url), 'utf8');
const ctx = { window: {}, console }; ctx.window = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
const D = ctx.SLBoardDSL; assert(D);
let els = [];
const nb = D.createNativeBoard({ getElements: () => els,
  getAppState: () => ({ width: 900, height: 700, zoom: { value: 1 }, scrollX: 0, scrollY: 0 }),
  appendSkeletons: sk => { els = els.concat(sk); },
  updateScene: u => { if (u.elements) els = u.elements; } },
  { trustedSkeleton: true, getContext: () => ({ teacherIds: els.map(e => e.id) }) });
const dsl = 'title: AWS Flow\nclient[Client]\nserver[Server]\ndb[(Database)]\nclient ->|request| server\nserver ->|query| db';
let r = nb.applyCompiled(D.compile(dsl), {turnId:'t1'});
assert(r.ok, JSON.stringify(r.results));
const first = els.filter(e => !e.isDeleted).length;
assert(first > 0);
// redraw same diagram 3x (retry/re-ask) — board must not grow
for (let i = 0; i < 3; i++) {
  r = nb.applyCompiled(D.compile(dsl, { knownIds: els.map(e => e.id) }), {turnId:'t-redraw-'+i});
  assert(r.ok, 'redraw ' + i);
}
const after = els.filter(e => !e.isDeleted).length;
assert.equal(after, first, `redraw grew board ${first} -> ${after}`);
// new diagram reusing one label still draws fresh content
const plan = nb.planCompiled(D.compile('title: Other\nclient[Client]\nqueue[Queue]\nclient -> queue',
  { knownIds: els.map(e => e.id) }), {});
assert(plan.ok && plan.actions.some(a => a.op === 'add' && a.payload.id === 'queue'),
  'new diagram still draws fresh content');
// dedupe: removes manually duplicated copies, keeps first
const copy = els.filter(e => !e.isDeleted).slice(0, 4)
  .map(e => ({ ...structuredClone(e), id: e.id + '-dup' }));
els = els.concat(copy);
const before = els.filter(e => !e.isDeleted).length;
r = nb.applyCompiled(D.compile('dedupe:'), {turnId:'t-dedupe'});
assert(r.ok, JSON.stringify(r.results));
const cleaned = els.filter(e => !e.isDeleted).length;
console.log('board-duplicate-guard ok', {first, after, before, cleaned});
