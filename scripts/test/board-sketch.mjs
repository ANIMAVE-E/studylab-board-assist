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
assert(bad.errors.length === 0 && bad.all.length >= 1, 'bad sketch line salvaged, never rejected')
console.log('PASS sketch extraction + bad-line salvage')
console.log('board-sketch: all pass')

// Dog sketch, no text labels: element ids (body/head/ear) are NOT board
// text. Regression for 2026-12-25 "missing dog body (exact text)".
const dog = D.compile([
  'title: Dog',
  'ellipse body brown fill tan at 480,400 420x220',
  'circle head brown fill tan at 760,300 190x190',
  'ellipse ear darkbrown fill brown at 720,240 70x130',
  'ellipse snout brown fill cream at 845,340 110x80',
  'circle eye black fill black at 790,280 r12',
  'curve tail brown w6: 275,360 200,300 185,220',
  'path leg1 brown w8: 360,500 360,620',
  'path leg2 brown w8: 430,505 430,620',
  'path leg3 brown w8: 560,505 560,620',
  'path leg4 brown w8: 630,500 630,620',
  'path ground green w4: 120,625 900,625'].join('\n'))
assert.equal(dog.errors.length, 0, JSON.stringify(dog.errors))
assert(D.decisionFromCompiled(dog).ok, 'dog decision ok without labels')
let scene = [], teacher = new Set()
const nb2 = D.createNativeBoard(
  { getElements: () => scene,
    getAppState: () => ({ width: 390, height: 844, zoom: { value: 1 } }),
    appendSkeletons: sk => { scene = scene.concat(sk.map(e =>
      ({...structuredClone(e), version: 1}))); sk.forEach(e => teacher.add(e.id)) },
    updateScene: u => { if (u.elements) scene = structuredClone(u.elements) } },
  { trustedSkeleton: true, getContext: () => ({ teacherIds: [...teacher] }) })
const dogResult = nb2.applyCompiled(dog, { turnId: 'dog' })
assert(dogResult.ok, 'dog applies: ' + JSON.stringify(dogResult.results?.filter(r => !r.ok)))
assert(scene.some(e => e.id === 'body' && e.type === 'ellipse'), 'dog body on board')
console.log(`PASS dog sketch no labels: ${scene.length} elements applied, no exact-text rejection`)

// Elephant complex sketch compiles + applies in model order.
const elephant = D.compile([
  'ellipse body gray fill gray at 470,380 460x300',
  'circle head gray fill gray at 770,330 220x220',
  'ellipse ear gray fill pink at 720,330 130x180',
  'curve trunk gray w10: 860,380 900,480 860,560',
  'path tusk cream w5: 830,430 890,470',
  'circle eye black fill black at 800,300 r11',
  'path leg1 gray w12: 330,520 330,650',
  'path leg2 gray w12: 430,530 430,650',
  'path leg3 gray w12: 560,530 560,650',
  'path leg4 gray w12: 640,520 640,650',
  'curve tail gray w5: 245,340 210,450 230,540'].join('\n'))
assert.equal(elephant.errors.length, 0, JSON.stringify(elephant.errors))
assert.deepEqual(elephant.all.map(e => e.id),
  ['body','head','ear','trunk','tusk','eye','leg1','leg2','leg3','leg4','tail'],
  'model order preserved for live drawing')
console.log('PASS elephant complex sketch, model order preserved')

// Realistic tree, pencil-first (owner 2026-12-25 phone test: circles
// used, tree failed). Mostly path/curve freedraw strokes, no ellipses.
const rtree = D.compile([
  'title: Tree',
  'curve trunkL brown w5: 470,630 478,500 488,390 500,320',
  'curve trunkR brown w5: 545,630 532,500 520,390 512,320',
  'path bark darkbrown w2: 495,600 500,520 492,450 505,380',
  'curve branch1 brown w4: 500,350 420,290 330,250 260,230',
  'curve branch2 brown w4: 512,340 600,280 690,240 760,220',
  'curve branch3 brown w3: 505,330 500,250 510,180',
  'curve leaves1 darkgreen w3: 240,260 300,200 380,215 420,160 500,185 560,130 640,170 720,140 780,200 740,260 650,250 600,300 510,275 430,305 340,285 270,300 240,260',
  'curve leaves2 green w2: 320,250 380,205 450,230 520,195 590,225 660,200 710,240',
  'curve leaves3 lightgreen w2: 380,190 450,155 530,180 600,150 670,180',
  'curve leaves4 darkgreen w2: 280,240 340,270 400,235 460,265 520,230 580,260 640,230 700,255 750,225',
  'curve leaves5 green w2: 300,210 370,180 440,205 510,175 580,200 650,175 720,205',
  'curve leaves6 darkgreen w2: 350,280 420,250 490,280 560,250 630,275 690,250',
  'path roots brown w3: 470,630 420,645 545,630 600,648',
  'path ground green w3: 150,650 860,650'].join('\n'))
assert.equal(rtree.errors.length, 0, JSON.stringify(rtree.errors))
const pencil = rtree.all.filter(e => e.type === 'freedraw')
const ellipses = rtree.all.filter(e => e.type === 'ellipse')
assert(pencil.length >= 10, `pencil strokes ${pencil.length}`)
assert.equal(ellipses.length, 0, 'realistic tree needs no diagram circles')
assert(pencil.every(e => e.points.length >= 2 && Array.isArray(e.pressures)))
assert(D.decisionFromCompiled(rtree).ok)
console.log(`PASS realistic tree pencil sketch: ${pencil.length} freedraw strokes, ${ellipses.length} ellipses`)
