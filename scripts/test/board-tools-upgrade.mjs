// Board tools upgrade: pencil aliases + tapered pressure, free arrow/line,
// generated shapes, stroke modifiers, sketch tool actions. Mocked, no credits.
import assert from 'node:assert/strict'
await import('../../public/study/boarddsl.js')
const D = SLBoardDSL
const byId = (d, id) => d.all.find(e => e.id === id)

const d = D.compile([
  'title: Tools',
  'pencil sig blue w3: 100,500 180,430 260,500 340,420 420,500',
  'pen flat1 red flat: 100,560 300,560',
  'arrow ptr green w4 both: 500,500 640,420 760,380',
  'line divider gray dotted: 80,600 800,600 800,600',
  'curve wave purple smooth rough0: 100,200 300,120 500,200 700,120',
  'path box1 orange closed fill gold: 100,80 220,80 220,160 100,160',
  'star badge gold fill yellow at 850,150 120x120',
  'hexagon cell teal fill sky at 850,320 140x120',
  'pentagon home brown at 850,480 130x130',
  'laser: sig',
  'erase: divider',
  'zoom: all'].join('\n'))
assert.equal(d.errors.length, 0, JSON.stringify(d.errors))
const sig = byId(d, 'sig')
assert.equal(sig.type, 'freedraw')
assert.equal(sig.pressures.length, sig.points.length, 'pressure per point')
assert(sig.pressures[0] < sig.pressures[3], 'tapered start')
assert.equal(sig.simulatePressure, false)
assert.deepEqual(byId(d, 'flat1').pressures, [])
assert.equal(byId(d, 'flat1').simulatePressure, true)
const ptr = byId(d, 'ptr')
assert.equal(ptr.type, 'arrow'); assert.equal(ptr.endArrowhead, 'arrow')
assert.equal(ptr.startArrowhead, 'arrow'); assert.equal(ptr.elbowed, false)
assert.equal(byId(d, 'divider').type, 'line')
assert.equal(byId(d, 'divider').strokeStyle, 'dotted')
assert.equal(byId(d, 'divider').points.length, 2, 'jitter duplicate dropped')
assert.equal(byId(d, 'wave').roughness, 0)
assert(byId(d, 'wave').points.length > 8)
const box = byId(d, 'box1')
assert.deepEqual(box.points[0], box.points[box.points.length - 1], 'closed stroke')
assert.equal(box.backgroundColor, '#fab005')
assert.equal(byId(d, 'badge').points.length, 11, 'star 10 points + close')
assert.equal(byId(d, 'cell').points.length, 7, 'hexagon + close')
assert.equal(byId(d, 'home').points.length, 6, 'pentagon + close')
const acts = d.steps[0].actions
assert.deepEqual(acts.map(a => a.type), ['laser', 'erase', 'zoom'])
assert.deepEqual(acts[0].ids, ['sig']); assert.deepEqual(acts[1].ids, ['divider'])
assert(D.decisionFromCompiled(d).ok, 'native decision accepts upgraded tools')
console.log('board-tools-upgrade: all pass')

// Bare pencil forms (live 2026-12-31 numbers-as-text bug): no id, or
// style-only, under a bare `sketch:` header -- strokes, never text.
const bare = D.compile(['title: Pencil Sketch Test', 'sketch:',
  'pencil 0,100 80,20 160,100 240,20 320,100',
  'freedraw: 0,160 320,160',
  'pencil blue w3: 0,200 160,140 320,200'].join('\n'))
const bareStrokes = bare.all.filter(e => e.type === 'freedraw')
assert.equal(bareStrokes.length, 3, JSON.stringify(bare.all.map(e => e.id + ':' + e.type)))
assert(!bare.all.some(e => e.type === 'text' && /0,100|sketch:/.test(e.text || '')),
  'pencil numbers must not land as text')
assert.equal(bareStrokes[2].strokeColor, '#1971c2', 'bare style colour kept')
console.log('PASS bare pencil forms compile to freedraw, not text')
