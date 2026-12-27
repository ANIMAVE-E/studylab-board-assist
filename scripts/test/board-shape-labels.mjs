// Regression: empty boxes/diamond, text outside shapes, disconnected
// diamond arrows. Labels must be inscribed inside rectangle / ellipse /
// diamond / sticky (grow/wrap, never empty when a label was given) and
// arrow endpoints must sit on the shape boundary (diamond faces and
// vertices included), pinned by fixedPoint.
import assert from 'node:assert/strict';
await import('../../public/study/boarddsl.js');
const D = globalThis.SLBoardDSL;

function boundaryError(el, pt) {
  const cx = el.x + el.width / 2, cy = el.y + el.height / 2;
  const dx = pt[0] - cx, dy = pt[1] - cy;
  if (el.type === 'diamond')
    return Math.abs(Math.abs(dx) / (el.width / 2) + Math.abs(dy) / (el.height / 2) - 1);
  if (el.type === 'ellipse')
    return Math.abs(Math.hypot(dx / (el.width / 2), dy / (el.height / 2)) - 1);
  return Math.min(Math.abs(Math.abs(dx) - el.width / 2),
                  Math.abs(Math.abs(dy) - el.height / 2)) / 50;
}
function assertInscribed(el, label) {
  const text = el.label && el.label.text;
  assert(text && text.trim(), `${el.id} (${el.type}) label must not be empty`);
  assert.equal(text.replace(/\s+/g, ' ').trim(), label.replace(/\s+/g, ' ').trim(),
    `${el.id} label text preserved`);
  const lines = text.split('\n'), lh = 26, textH = lines.length * lh;
  lines.forEach((l, li) => {
    const lw = D.measure(l, 20) + 12;
    const ly = Math.abs((li + 0.5) * lh - textH / 2) * 2 + lh + 8;
    if (el.type === 'diamond')
      assert(lw / el.width + ly / el.height <= 1.001,
        `${el.id} line "${l}" inscribed in diamond ${el.width}x${el.height}`);
    else if (el.type === 'ellipse')
      assert(Math.pow(lw / el.width, 2) + Math.pow(ly / el.height, 2) <= 1.001,
        `${el.id} line "${l}" inscribed in ellipse ${el.width}x${el.height}`);
    else {
      assert(lw <= el.width, `${el.id} line "${l}" fits width ${el.width}`);
      assert(textH + 8 <= el.height, `${el.id} text fits height ${el.height}`);
    }
  });
}
function assertArrowsConnected(compiled, what) {
  const by = {}; compiled.all.forEach(e => { by[e.id] = e; });
  for (const e of compiled.all) {
    if (e.type !== 'arrow' && e.type !== 'line') continue;
    const pts = e.points.map(p => [e.x + p[0], e.y + p[1]]);
    for (const [end, pt] of [['start', pts[0]], ['end', pts[pts.length - 1]]]) {
      const target = by[e[end] && e[end].id];
      assert(target, `${what}: ${e.id} ${end} endpoint element exists`);
      if (!['rectangle', 'diamond', 'ellipse'].includes(target.type)) continue;
      assert(boundaryError(target, pt) < 0.06,
        `${what}: ${e.id} ${end} on ${target.id} (${target.type}) boundary, ` +
        `pt=${pt} box=${target.x},${target.y},${target.width}x${target.height}`);
      const fp = e[end].fixedPoint;
      assert(fp, `${what}: ${e.id} ${end} fixedPoint pinned`);
      assert(Math.abs(fp[0] - (pt[0] - target.x) / target.width) < 0.02 &&
             Math.abs(fp[1] - (pt[1] - target.y) / target.height) < 0.02,
        `${what}: ${e.id} ${end} fixedPoint matches endpoint`);
    }
    const from = by[e.start && e.start.id], to = by[e.end && e.end.id];
    if ([from, to].some(t => t && (t.type === 'diamond' || t.type === 'ellipse')))
      assert.notEqual(e.elbowed, true,
        `${what}: ${e.id} route preserved (no native auto-elbow off a curved/slanted face)`);
  }
}

// ---- compiled DSL: every shape kind, short + long labels ----
const long = 'A very long label with many words that must wrap and grow the shape instead of spilling outside it';
for (const src of [
  'a[Client] -> d{Cache hit?}\nd ->|yes| c[Cache]\nd ->|no| db[Database]',
  'layout: tb\na[Client] -> d{Cache hit?}\nd ->|yes| c[Cache]\nd ->|no| db[Database]',
  'ellipse e((User)) -> diamond q{Logged in?}\nq -> home[Home]\nq -> login[Login]',
  'sticky n[Remember: token expiry] -> a[API]',
  `a[${long}] -> d{${long}?} -> e((${long}))`,
  `sticky n[${long}] -> a[API]`,
  'd{Valid?} -> d',
  'a[Start] -> a',
  'layout: array\nhead[head] -> a[10] -> b[20] -> c[30]',
]) {
  const c = D.compile(src);
  assert.deepEqual(c.errors, [], src);
  for (const e of c.all)
    if (['rectangle', 'ellipse', 'diamond'].includes(e.type) &&
        !(e.customData && e.customData.slSketch))
      assert(e.label && e.label.text && e.label.text.trim(),
        `${src}: ${e.id} (${e.type}) not empty`);
  assertArrowsConnected(c, src);
  assert(D.verifyGeometry(c).ok, `${src}: verifyGeometry ${JSON.stringify(D.verifyGeometry(c).issues)}`);
}
{
  const c = D.compile(`a[${long}] -> d{${long}?} -> e((${long}))\nsticky n[${long}]`);
  assertInscribed(c.all.find(e => e.id === 'a'), long);
  assertInscribed(c.all.find(e => e.id === 'd'), long + '?');
  assertInscribed(c.all.find(e => e.id === 'e'), long);
  assertInscribed(c.all.find(e => e.id === 'n'), long);
}
console.log('PASS compiled shapes inscribed + arrows on boundaries (lr/tb/self/pointer)');

// ---- typed native ops ----
function board(initial = []) {
  let els = structuredClone(initial);
  const nb = D.createNativeBoard({
    getElements: () => els,
    getAppState: () => ({ width: 1400, height: 900, zoom: { value: 1 }, scrollX: 0, scrollY: 0 }),
    appendSkeletons: sk => {
      els = els.concat(sk.map(e => ({ ...structuredClone(e), version: 1, isDeleted: false,
        ...(e.start ? { startBinding: { elementId: e.start.id, fixedPoint: e.start.fixedPoint, focus: 0, gap: 1 } } : {}),
        ...(e.end ? { endBinding: { elementId: e.end.id, fixedPoint: e.end.fixedPoint, focus: 0, gap: 1 } } : {}) })));
    },
    updateScene: u => { if (u.elements) els = structuredClone(u.elements); },
  }, { trustedSkeleton: true, allowClearAll: true,
       getContext: () => ({ teacherIds: els.map(e => e.id) }) });
  return { nb, els: () => els };
}
const REAL = ['rectangle', 'diamond', 'ellipse', 'text', 'frame', 'line', 'arrow', 'freedraw'];
for (const t of ['rectangle', 'diamond', 'ellipse', 'rounded', 'sticky', 'box', 'card',
                 'circle', 'oval', 'cylinder', 'database', 'cloud', 'hexagon',
                 'decision', 'stadium', 'actor', 'component']) {
  const { nb, els } = board();
  const r = nb.execute({ turnId: 't', actionId: 'a1', op: 'add',
    payload: { id: 'x', type: t, label: long } });
  assert(r.ok, `${t} add ok: ${JSON.stringify(r.error)}`);
  const e = els().find(e => e.id === 'x');
  assert(REAL.includes(e.type), `${t} normalized to a real Excalidraw type, got ${e.type}`);
  assertInscribed(e, long);
}
{ // empty label given no text: shape still never renders empty
  const { nb, els } = board();
  const r = nb.execute({ turnId: 't', actionId: 'a1', op: 'add',
    payload: { id: 'gateway', type: 'diamond', label: '' } });
  assert(r.ok, JSON.stringify(r.error));
  assert(els().find(e => e.id === 'gateway').label.text.trim(), 'fallback label non-empty');
}
{ // explicit tiny placement must grow to fit the label, not spill
  const { nb, els } = board();
  const r = nb.execute({ turnId: 't', actionId: 'a1', op: 'add',
    payload: { id: 'd', type: 'diamond', label: long, x: 0, y: 0, width: 80, height: 50 } });
  assert(r.ok, JSON.stringify(r.error));
  assertInscribed(els().find(e => e.id === 'd'), long);
}
console.log('PASS typed add: aliases normalized, labels inscribed, never empty, grows to fit');

// typed connect: diamond/ellipse endpoints in every direction
for (const [name, ax, ay, bx, by] of [['right', 0, 0, 560, 0], ['below', 0, 0, 0, 420],
    ['diag', 0, 0, 560, 420], ['left', 560, 0, 0, 0], ['above', 0, 420, 0, 0]]) {
  const { nb, els } = board();
  assert(nb.execute({ turnId: 't', actionId: 'a1', op: 'add',
    payload: { id: 'd', type: 'diamond', label: 'Cache hit?', x: ax, y: ay } }).ok);
  assert(nb.execute({ turnId: 't', actionId: 'a2', op: 'add',
    payload: { id: 'b', type: 'ellipse', label: 'Cache', x: bx, y: by } }).ok);
  const r = nb.execute({ turnId: 't', actionId: 'a3', op: 'connect',
    payload: { id: 'e1', from: 'd', to: 'b', label: 'yes' } });
  assert(r.ok, `${name}: ${JSON.stringify(r.error)}`);
  const d = els().find(e => e.id === 'd'), b = els().find(e => e.id === 'b');
  const e = els().find(e => e.id === 'e1');
  const pts = e.points.map(p => [e.x + p[0], e.y + p[1]]);
  assert(boundaryError(d, pts[0]) < 0.06, `${name}: start on diamond face ${pts[0]}`);
  assert(boundaryError(b, pts[pts.length - 1]) < 0.06, `${name}: end on ellipse curve`);
  assert(e.start.fixedPoint && e.end.fixedPoint, `${name}: fixedPoints pinned`);
}
console.log('PASS typed connect pinned to diamond faces / ellipse curve');

// update label: container with NO bound text child (the empty-box state)
// must gain real bound text inside; a bound arrow must re-pin when the
// container grows for the new label.
{
  const diamond = { id: 'd', type: 'diamond', x: 100, y: 100, width: 168, height: 112,
    version: 1, versionNonce: 7, isDeleted: false, boundElements: [{ id: 'e1', type: 'arrow' }],
    customData: { slOwner: 'teacher' } };
  const box = { id: 'b', type: 'rectangle', x: 560, y: 120, width: 140, height: 76,
    version: 1, versionNonce: 8, isDeleted: false,
    boundElements: [{ id: 'e1', type: 'arrow' }, { id: 'b-label', type: 'text' }],
    customData: { slOwner: 'teacher' } };
  const boxLabel = { id: 'b-label', type: 'text', containerId: 'b', x: 570, y: 145,
    width: 120, height: 26, text: 'Cache', fontSize: 20, version: 1, isDeleted: false };
  const arrow = { id: 'e1', type: 'arrow', x: 268, y: 156, width: 292, height: 0,
    points: [[0, 0], [292, 0]], version: 1, versionNonce: 9, isDeleted: false,
    startBinding: { elementId: 'd', fixedPoint: [1, 0.5], focus: 0, gap: 1 },
    endBinding: { elementId: 'b', fixedPoint: [0, 0.5], focus: 0, gap: 1 },
    customData: { slOwner: 'teacher', slRoute: 'native' } };
  const { nb, els } = board([diamond, box, boxLabel, arrow]);
  const r = nb.execute({ turnId: 't', actionId: 'u1', op: 'update',
    payload: { id: 'd', label: long } });
  assert(r.ok, `update ok: ${JSON.stringify(r.error)}`);
  const d = els().find(e => e.id === 'd');
  const bound = els().find(e => e.type === 'text' && e.containerId === 'd' && !e.isDeleted);
  assert(bound, 'bound text child created for previously empty diamond');
  assert.equal(bound.text.replace(/\s+/g, ' ').trim(), long);
  assert(bound.x >= d.x && bound.y >= d.y &&
         bound.x + bound.width <= d.x + d.width + 1 &&
         bound.y + bound.height <= d.y + d.height + 1,
    'bound text inside grown diamond');
  assert((d.boundElements || []).some(b => b.id === bound.id && b.type === 'text'),
    'container boundElements lists its label');
  const e = els().find(e => e.id === 'e1');
  const pts = e.points.map(p => [e.x + p[0], e.y + p[1]]);
  assert(boundaryError(d, pts[0]) < 0.06,
    `arrow re-pinned to grown diamond boundary, pt=${pts[0]} box=${d.x},${d.y},${d.width}x${d.height}`);
  assert(boundaryError(box, pts[pts.length - 1]) < 0.06, 'arrow end still on box');
}
console.log('PASS update creates bound text in empty shape + arrow re-pins after grow');
console.log('PASS board-shape-labels');
