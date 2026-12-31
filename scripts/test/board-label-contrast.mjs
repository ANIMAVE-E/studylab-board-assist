// Regression: letters missing from some boxes + overlapping arrow lines.
// Plain boxes were transparent with near-black letters: invisible on the
// dark canvas wherever Excalidraw's invert filter does not reach (trace
// typing overlay, exports, minimap). Fan-out arrows shared one channel
// line, so shafts overlapped collinearly and read as a single bus line.
import assert from 'node:assert/strict';
import fs from 'node:fs';
await import('../../public/study/boarddsl.js');
const D = globalThis.SLBoardDSL;

const src = `title: Multi Agent Prototype - Complete
layout: vertical
u[User]
w[Web App]
a[Android App]
l[Main Leader]
e1[Employee A]
e2[Employee B]
e3[Employee C]
cb[Chatbot]
vm[AWS Workspace]
gh[GitHub]
mo[Monitor]
u -> w
u -> a
w -> l
a -> l
l -> e1
l -> e2
l -> e3
e1 -> cb
e2 -> cb
e3 -> cb
l -> vm
vm -> gh
l -> mo`;
const c = D.compile(src);
assert.deepEqual(c.errors, []);
for (const e of c.all) {
  if (!['rectangle', 'ellipse', 'diamond'].includes(e.type)) continue;
  assert(e.label && e.label.text.trim(), `${e.id} label present`);
  assert.notEqual(e.backgroundColor, 'transparent',
    `${e.id} (${e.label.text}) must carry a fill so dark letters stay visible on dark canvas`);
}
const v = D.verifyGeometry(c);
assert(v.ok, `no overlap / geometry issues: ${JSON.stringify(v.issues)}`);
assert(!v.issues.some(i => i.includes('overlapping arrow shafts')),
  'fan-out arrows must not share a channel line');

// verifyGeometry must actually catch a hand-made overlapping pair.
const bad = D.verifyGeometry({ all: [
  { id: 'a', type: 'rectangle', x: 0, y: 0, width: 100, height: 60, label: { text: 'A' } },
  { id: 'b', type: 'rectangle', x: 0, y: 200, width: 100, height: 60, label: { text: 'B' } },
  { id: 'c2', type: 'rectangle', x: 300, y: 200, width: 100, height: 60, label: { text: 'C' } },
  { id: 'e1', type: 'arrow', x: 50, y: 60, width: 0, height: 140,
    points: [[0, 0], [0, 70], [0, 140]], start: { id: 'a' }, end: { id: 'b' } },
  { id: 'e2', type: 'arrow', x: 50, y: 60, width: 300, height: 140,
    points: [[0, 0], [0, 70], [300, 70], [300, 140]], start: { id: 'a' }, end: { id: 'c2' } },
]});
assert(bad.issues.some(i => i.includes('overlapping arrow shafts')),
  `verifyGeometry flags shared shaft line: ${JSON.stringify(bad.issues)}`);

// Trace typing overlay flips dark ink to light in dark theme.
const page = fs.readFileSync(new URL('../../public/study/boardpage.js', import.meta.url), 'utf8');
assert(page.includes('lum<90') && page.includes('ink="#f1f3f5"'),
  'trace typing ink flips in dark theme');

console.log('PASS board-label-contrast');
