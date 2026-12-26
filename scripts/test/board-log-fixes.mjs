// Regressions for the 2026-12-25 uploaded board log:
// (1) insert-library piled every icon at scroll+160,160
// (2) Uncaught TypeError reading 'boundElements' x9 after inserts
// (3) erase of model-inserted library elements blocked student-owned,
//     every error reporting the same first id
// (4) whole draw rejected 'Connection crosses existing work'
// (5) 201 library notifications -> input 42939 cached 0
// Mocked only, no model credits.
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
await import('../../public/study/board-awareness.js')
await import('../../public/study/boarddsl.js')
const DSL = globalThis.SLBoardDSL
const bp = readFileSync(join(root, 'public/study/boardpage.js'), 'utf8')
const block = bp.split('// __BOARD_TOOL_BLOCK_START__')[1]
  .split('// __BOARD_TOOL_BLOCK_END__')[0]
let pass = 0, fail = 0
const check = (name, ok, extra) => { ok ? pass++ : fail++
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + (ok ? '' : ' :: ' + (extra || ''))) }

// ---- fake board for the tool block (same pattern as board-tools) ----
let state, elements, logs
function fresh() {
  state = { activeTool: { type: 'selection' }, theme: 'dark',
    selectedElementIds: {}, openSidebar: null, openMenu: null,
    openDialog: null, openPopup: null, zoom: { value: 1 },
    scrollX: 0, scrollY: 0, viewBackgroundColor: '#000' }
  elements = [{ id: 'dead1', type: 'rectangle', x: 0, y: 0, width: 10,
    height: 10, isDeleted: true, boundElements: null }]
  logs = []
}
fresh()
const api = { id: 'fake',
  updateScene: (u) => { if (u.appState) Object.assign(state, u.appState)
    if (u.elements) elements = u.elements },
  getSceneElements: () => elements.filter(e => !e.isDeleted),
  getFiles: () => ({}), addFiles: () => {} }
// Library item with the malformed shapes seen in the wild: missing
// boundElements/groupIds, dangling bound/container/binding refs.
const icon = (n) => ({ id: 'item' + n, name: 'Icon' + n, elements: [
  { id: 'box' + n, type: 'rectangle', x: 100, y: 100, width: 120, height: 90 },
  { id: 'lbl' + n, type: 'text', x: 110, y: 130, width: 100, height: 24,
    text: 'Icon' + n, containerId: 'box' + n,
    boundElements: [{ id: 'ghost-deleted', type: 'arrow' }] },
  { id: 'arr' + n, type: 'arrow', x: 100, y: 190, width: 60, height: 30,
    points: [[0, 0], [60, 30]],
    startBinding: { elementId: 'box' + n, focus: 0, gap: 1 },
    endBinding: { elementId: 'not-in-item', focus: 0, gap: 1 },
    groupIds: ['g' + n] },
  { id: 'orphan' + n, type: 'text', x: 100, y: 230, width: 80, height: 20,
    text: 'cap', containerId: 'missing-container' },
] })
let S = { api: { api, getAppState: () => state }, chatId: 'c1',
  scene: { files: {} }, library: [icon(1), icon(2), icon(3), icon(4)],
  el: { querySelectorAll: () => [], querySelector: () => null } }
const fn = new Function('S', 'rawApi', 'blog', 'sceneElements',
  'sceneElementsAll', 'exportAs', 'importLibrary', 'setPanel',
  'document', 'window', 'fetch', 'location',
  block + '; return { boardAction, boardFullStateText }')
const T = fn(S, () => api, (k, t) => logs.push(k + ': ' + t),
  () => elements.filter(e => !e.isDeleted), () => elements,
  () => true, async () => true, () => {},
  { body: { appendChild() {} }, createElement: () => ({ click() {} }) },
  { SLBoardAwareness: globalThis.SLBoardAwareness, open: () => {} },
  async () => ({ ok: true, json: async () => ({}) }),
  { origin: 'https://x.test', pathname: '/' })

// (1) spaced inserts: 4 successive inserts, pairwise non-overlapping
const placed = []
for (let i = 1; i <= 4; i++) {
  const before = new Set(elements.map(e => e.id))
  const r = T.boardAction('insert-library', String(i))
  check('insert-library ' + i + ' ok + verified line', r.ok && /free slot/.test(r.line), r.error || r.line)
  const freshEls = elements.filter(e => !before.has(e.id) && !e.isDeleted)
  const xs = freshEls.map(e => e.x), ys = freshEls.map(e => e.y)
  placed.push({ x1: Math.min(...xs), y1: Math.min(...ys),
    x2: Math.max(...freshEls.map(e => e.x + (e.width || 0))),
    y2: Math.max(...freshEls.map(e => e.y + (e.height || 0))) })
}
let overlap = false
for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
  const a = placed[i], b = placed[j]
  if (a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1) overlap = true
}
check('successive library inserts do not overlap (no pile)', !overlap,
  JSON.stringify(placed))
check('inserts not all at same 160,160 spot',
  new Set(placed.map(p => p.x1 + ',' + p.y1)).size === 4, JSON.stringify(placed))

// (2) clone normalization: no dangling refs, fields Excalidraw reads exist
const live = elements.filter(e => !e.isDeleted)
const liveIds = new Set(live.map(e => e.id))
check('clones: boundElements null-or-array of live ids only',
  live.every(e => e.boundElements === null ||
    (Array.isArray(e.boundElements) && e.boundElements.every(b => liveIds.has(b.id)))))
check('clones: groupIds array, containerId/binding live-or-null',
  live.every(e => Array.isArray(e.groupIds) &&
    (!e.containerId || liveIds.has(e.containerId)) &&
    (!e.startBinding || liveIds.has(e.startBinding.elementId)) &&
    (!e.endBinding || liveIds.has(e.endBinding.elementId)) &&
    (!e.frameId || liveIds.has(e.frameId))))
check('clones: reciprocal bound label + arrow links',
  live.filter(e => e.type === 'text' && e.containerId).every(t =>
    (live.find(e => e.id === t.containerId).boundElements || [])
      .some(b => b.id === t.id)) &&
  live.filter(e => e.startBinding).every(a =>
    (live.find(e => e.id === a.startBinding.elementId).boundElements || [])
      .some(b => b.id === a.id)))
check('clones: teacher-owned library marks + ownership registered',
  live.every(e => e.customData && e.customData.slOwner === 'teacher' &&
    e.customData.slLibrary === true && S.ownership[e.id] === e.customData.slProvenance))
check('deleted tombstone preserved across inserts (no dangling scene)',
  elements.some(e => e.id === 'dead1' && e.isDeleted))

// (5) batched notify: 201 new library items -> ONE capped summary
fresh(); S.library = [icon(1)]; S._notifyQueue = []; S._seenBoard = null
T.boardFullStateText() // seed seen
S.library = Array.from({ length: 202 }, (_, i) =>
  ({ id: 'pack' + i, name: 'PackItem' + i, elements: [
    { id: 'p' + i, type: 'rectangle', x: 0, y: 0, width: 50, height: 50,
      text: 'PackItem' + i }] }))
const full = T.boardFullStateText()
const upd = full.split('\n').find(l => /since your last turn/.test(l)) || ''
check('201 library items: one summary, capped, count + insert hint kept',
  /NEW library items loaded: 202 item/.test(upd) && /\+190 more/.test(upd) &&
  /insert-library <number>/.test(upd) && upd.length < 1200, upd.slice(0, 300))
check('notify queue coalesces library-new into one entry',
  /libraryBatchSummary\(fresh, items\)/.test(bp) &&
  !/fresh\.forEach\(function \(it\) \{\s*queueNotify\("library-new"/.test(bp))

// ---- DSL fake for (3) erase + per-id errors and (4) crossing ----
function mkBoard(initial) {
  let els = JSON.parse(JSON.stringify(initial))
  const teacherIds = new Set()
  const adapter = {
    getElements: () => els,
    getAppState: () => ({ zoom: { value: 1 }, scrollX: 0, scrollY: 0,
      selectedElementIds: {} }),
    updateScene: (u) => { if (u.elements) els = u.elements },
    appendSkeletons: (skels) => {
      for (const sk of skels) {
        teacherIds.add(sk.id)
        const el = { ...JSON.parse(JSON.stringify(sk)), version: 1,
          boundElements: sk.label ? [{ id: sk.id + '-t', type: 'text' }] : null }
        if (sk.start) el.startBinding = { elementId: sk.start.id, focus: 0, gap: 1 }
        if (sk.end) el.endBinding = { elementId: sk.end.id, focus: 0, gap: 1 }
        els.push(el)
        if (sk.label) els.push({ id: sk.id + '-t', type: 'text', x: sk.x,
          y: sk.y, width: 80, height: 20, text: sk.label.text,
          containerId: sk.id, version: 1 })
        for (const endId of [sk.start && sk.start.id, sk.end && sk.end.id]) {
          const end = els.find(e => e.id === endId)
          if (end) end.boundElements = [...(end.boundElements || []),
            { id: sk.id, type: sk.type }]
        }
      }
    },
    highlight: () => {}, focus: () => {}, pan: () => {},
  }
  const board = DSL.createNativeBoard(adapter, { trustedSkeleton: true,
    getContext: () => ({ teacherIds: [...teacherIds] }) })
  return { board, live: () => els.filter(e => !e.isDeleted) }
}
const libEls = [
  { id: 'lib-aaa', type: 'rectangle', x: 160, y: 160, width: 120, height: 90,
    boundElements: [{ id: 'lib-aaa-t', type: 'text' }],
    customData: { slOwner: 'teacher', slLibrary: true } },
  { id: 'lib-aaa-t', type: 'text', x: 170, y: 190, width: 100, height: 24,
    text: 'Cloud', containerId: 'lib-aaa' },
  { id: 'lib-bbb', type: 'ellipse', x: 400, y: 160, width: 90, height: 90,
    customData: { slLibrary: true } },
  { id: 'student1', type: 'rectangle', x: 700, y: 160, width: 100, height: 60 },
]
{ // (3) erase library/model-inserted + bound label goes too
  const { board, live } = mkBoard(libEls)
  const out = board.executeDecision({ kind: 'tool', turnId: 't1', actions: [
    { turnId: 't1', actionId: 'e1', expectedRevision: board.revision(),
      op: 'erase', payload: { id: 'lib-aaa' } },
    { turnId: 't1', actionId: 'e2', expectedRevision: board.revision(),
      op: 'erase', payload: { id: 'lib-bbb' } },
  ] })
  check('erase model-inserted library elements allowed, label dependent erased',
    out.ok && !live().some(e => ['lib-aaa', 'lib-aaa-t', 'lib-bbb'].includes(e.id)) &&
    live().some(e => e.id === 'student1'),
    JSON.stringify(out.results.map(r => r.error)))
}
{ // (3b) per-id errors: two bad ids + one good, each reports its own
  const { board, live } = mkBoard(libEls)
  const rev = board.revision()
  const out = board.executeDecision({ kind: 'tool', turnId: 't1', actions: [
    { turnId: 't1', actionId: 'e1', expectedRevision: rev, op: 'erase',
      payload: { id: 'ghost-one' } },
    { turnId: 't1', actionId: 'e2', expectedRevision: rev, op: 'erase',
      payload: { id: 'ghost-two' } },
    { turnId: 't1', actionId: 'e3', expectedRevision: rev, op: 'erase',
      payload: { id: 'lib-bbb' } },
  ] })
  check('per-id error mapping (not same first id for all)',
    !out.ok &&
    out.results[0].error.id === 'ghost-one' &&
    out.results[1].error.id === 'ghost-two' &&
    out.results[2].error.code === 'batch_blocked' &&
    out.results[2].error.id === 'lib-bbb' &&
    live().some(e => e.id === 'lib-bbb'),
    JSON.stringify(out.results.map(r => r.error)))
}
{ // (4) crossing connection: rest of draw applies, note only
  const wall = { id: 'wall', type: 'rectangle', x: 300, y: 0, width: 200,
    height: 600, customData: { slOwner: 'teacher' } }
  const left = { id: 'left', type: 'rectangle', x: 60, y: 260, width: 120,
    height: 70, customData: { slOwner: 'teacher' } }
  const right = { id: 'right', type: 'rectangle', x: 620, y: 260, width: 120,
    height: 70, customData: { slOwner: 'teacher' } }
  const { board, live } = mkBoard([wall, left, right])
  const rev = board.revision()
  const out = board.executeDecision({ kind: 'tool', turnId: 't1', actions: [
    { turnId: 't1', actionId: 'c1', expectedRevision: rev, op: 'connect',
      payload: { id: 'edge1', from: 'left', to: 'right', label: 'flow' } },
    { turnId: 't1', actionId: 'a1', expectedRevision: rev, op: 'annotate',
      payload: { id: 'note1', text: 'rest of the draw' } },
  ] })
  check('crossing connection non-fatal: edge + rest applied, warning noted',
    out.ok && live().some(e => e.id === 'edge1') &&
    live().some(e => e.id === 'note1') &&
    out.results.some(r => (r.warnings || []).some(w => /crosses|non-fatal/.test(w))),
    JSON.stringify(out.results.map(r => [r.ok, r.error, r.warnings])))
  // planCompiled path (the log's exact 'Connection crosses existing work')
  const compiled = DSL.compile('title: T\nleft[Left] -> right[Right]\ntext extra[Extra material]')
  const { board: b2, live: live2 } = mkBoard([wall,
    { ...left, id: 'left' }, { ...right, id: 'right' }])
  const plan = b2.planCompiled(compiled, { turnId: 't2' })
  // Declared left/right collide with live ids: they namespace to
  // left-2/right-2 in a new page below, so the arrow no longer crosses
  // the wall between the old boxes (duplicate-id fix, 2026-12-26).
  check('planCompiled crossing: plan ok, declared ids namespaced, actions kept',
    plan.ok && plan.actions.length > 0 &&
    plan.renamedIds.left === 'left-2' && plan.renamedIds.right === 'right-2' &&
    plan.actions.some(a => a.op === 'connect' &&
      a.payload.from === 'left-2' && a.payload.to === 'right-2'),
    JSON.stringify([plan.ok, plan.error, plan.warnings, plan.renamedIds]))
  const applied = b2.applyCompiled(compiled, { turnId: 't3' })
  check('applyCompiled crossing: applied, not whole-draw rejected',
    applied.ok && live2().length > 3,
    JSON.stringify([applied.ok, applied.error,
      (applied.results || []).map(r => r.error)]))
}

console.log('\n' + pass + ' pass, ' + fail + ' fail')
process.exit(fail ? 1 : 0)
