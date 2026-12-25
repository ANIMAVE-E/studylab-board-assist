// Free sketch primitives (owner 2026-12-25): "draw a mango tree" must
// sketch the thing itself, not return a labelled diagram. Mocked model
// outputs only, no live calls.
import assert from 'node:assert/strict'
await import('../../public/study/boarddsl.js')
const D = SLBoardDSL
const byId = (d, id) => d.all.find(e => e.id === id)

// Mango tree: trunk path, filled canopy blobs, mango ellipses, ground.
const mango = D.compile([
  'title: Mango Tree',
  'path ground green w4: 120,620 880,620',
  'poly trunk brown fill tan: 470,620 485,430 500,340 530,340 545,430 560,620',
  'curve branch1 brown w5: 515,380 430,300 350,260',
  'curve branch2 brown w5: 520,370 610,290 690,250',
  'blob canopy1 darkgreen fill lightgreen at 360,220 340x240',
  'blob canopy2 darkgreen fill green at 640,210 360x260',
  'blob canopy3 darkgreen fill lightgreen at 500,150 380x240',
  'ellipse mango1 orange fill gold at 380,260 36x46',
  'ellipse mango2 orange fill gold at 520,300 36x46',
  'ellipse mango3 orange fill yellow at 650,240 36x46',
  'ellipse mango4 orange fill gold at 460,180 32x42',
  'text label darkgreen at 430,650 size28: Mango tree'].join('\n'))
assert.equal(mango.errors.length, 0, JSON.stringify(mango.errors))
assert.equal(mango.layout, 'sketch')
assert(byId(mango, 'trunk').type === 'line' && byId(mango, 'trunk').points.length >= 6)
assert(byId(mango, 'trunk').backgroundColor === '#d9a066', 'trunk filled tan')
assert(byId(mango, 'canopy1').type === 'ellipse' && byId(mango, 'canopy1').backgroundColor === '#94d82d')
assert(['mango1','mango2','mango3','mango4'].every(id => byId(mango, id).type === 'ellipse'))
assert(byId(mango, 'branch1').points.length > 10, 'curve smoothed into many points')
assert(byId(mango, 'ground').strokeColor === '#2b8a3e')
const mw = mango.bounds.x2 - mango.bounds.x1, mh = mango.bounds.y2 - mango.bounds.y1
assert(mw > 600 && mh > 500 && mw < 1100 && mh < 800, `sane bbox ${mw}x${mh}`)
assert(mango.all.every(e => Number.isFinite(e.x) && Number.isFinite(e.y)))
assert(D.decisionFromCompiled(mango).ok, 'sketch lines are adds, not broken connects')
const native = D.createNativeBoard(
  { getElements: () => [], getAppState: () => ({ width: 390, height: 844, zoom: { value: 1 } }),
    appendSkeletons: () => {}, updateScene: () => {} }, { trustedSkeleton: true })
const plan = native.planCompiled(mango, { turnId: 'mango' })
assert(plan.ok && plan.actions.length === mango.all.length, 'native plan places every sketch element')
console.log(`PASS mango tree sketch: ${mango.all.length} elements, bbox ${Math.round(mw)}x${Math.round(mh)}`)

// House + face sketches.
const house = D.compile([
  'rect walls brown fill cream at 500,430 360x260',
  'triangle roof red fill pink at 500,250 440x160',
  'rect door darkbrown fill brown at 500,490 80x140',
  'rect win1 blue fill sky at 400,400 70x70',
  'circle sun orange fill gold at 820,140 r55',
  'path ground green w4: 180,565 840,565'].join('\n'))
assert.equal(house.errors.length, 0, JSON.stringify(house.errors))
assert(byId(house, 'roof').type === 'line' && byId(house, 'roof').points.length === 4)
assert(byId(house, 'sun').width === 110, 'circle r55 -> 110 wide')
const face = D.compile([
  'circle head black fill cream at 500,320 320x380',
  'ellipse eye1 black fill black at 440,280 28x36',
  'ellipse eye2 black fill black at 560,280 28x36',
  'curve smile black w4: 430,400 500,450 570,400'].join('\n'))
assert.equal(face.errors.length, 0, JSON.stringify(face.errors))
assert(byId(face, 'smile').points.length > 6)
console.log('PASS house + face sketches compile')

// Mixed diagram + sketch: diagram unchanged, sketch lands below.
const mixed = D.compile('title: Flow\na[Client] -> b[API]\nblob cloud blue fill sky at 500,200 300x140')
assert.equal(mixed.errors.length, 0, JSON.stringify(mixed.errors))
assert(byId(mixed, 'a') && byId(mixed, 'b') && byId(mixed, 'cloud'))
assert(byId(mixed, 'cloud').y > byId(mixed, 'a').y, 'sketch below diagram')
console.log('PASS mixed diagram + sketch')

// Extraction: bare sketch lines salvage, fenced sketch accepted.
const bare = D.extract('Here it is:\nblob canopy darkgreen fill lightgreen at 500,220 380x260\npath ground green w4: 140,620 880,620\nDone')
assert.equal(bare.blocks.length, 1, JSON.stringify(bare))
assert.equal(D.compile(bare.blocks[0]).errors.length, 0)
const bad = D.compile('path broken green: no points here')
assert(bad.errors.length >= 1, 'bad sketch line is an honest error for repair')
console.log('PASS sketch extraction + bad-line error')
console.log('board-sketch: all pass')
