// Mocked AI board tool/toggle access test: extracts the real block from
// boardpage.js and runs it against a fake Excalidraw API. No credits.
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
await import('../../public/study/board-awareness.js')
const bp = readFileSync(join(root, 'public/study/boardpage.js'), 'utf8')
const block = bp.split('// __BOARD_TOOL_BLOCK_START__')[1]
  .split('// __BOARD_TOOL_BLOCK_END__')[0]
let pass = 0, fail = 0
const check = (name, ok) => { ok ? pass++ : fail++
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name) }

// fake Excalidraw: setActiveTool + updateScene(appState) + getAppState
let state, logs
function freshApi(broken) {
  state = { activeTool: { type: 'selection' }, theme: 'dark',
    gridModeEnabled: false, zenModeEnabled: false, viewModeEnabled: false,
    objectsSnapModeEnabled: false, isBindingEnabled: true,
    isMidpointSnappingEnabled: true, showHints: true,
    boxSelectionMode: 'contain', inputDevice: 'trackpad',
    viewBackgroundColor: '#000000' }
  logs = []
  state.selectedElementIds = {}; state.openSidebar = null
  state.openMenu = null; state.openDialog = null; state.openPopup = null
  state.zoom = { value: 1 }; state.scrollX = 0; state.scrollY = 0
  let elements = [
    { id: 'a', type: 'rectangle', x: 0, y: 0, width: 100, height: 60, text: 'Client' },
    { id: 'b', type: 'ellipse', x: 200, y: 0, width: 80, height: 80, text: 'DB' }]
  const files = {}
  const api = {
    id: 'fake-api',
    setActiveTool: ({ type }) => { if (!broken) state.activeTool = { type } },
    updateScene: (u) => { if (broken) return
      if (u.appState) Object.assign(state, u.appState)
      if (u.elements) elements = u.elements },
    getSceneElements: () => elements,
    getFiles: () => files,
    addFiles: (fs) => fs.forEach(f => { files[f.id] = f }),
    scrollToContent: () => { state._scrolled = true } }
  return { api, getAppState: () => state,
    _els: () => elements.filter(e => !e.isDeleted) }
}
const undoBtn = { disabled: false, title: 'Undo',
  getAttribute: () => 'Undo', click() { this.clicked = (this.clicked || 0) + 1 } }
const redoBtn = { disabled: false, title: 'Redo',
  getAttribute: () => 'Redo', click() { this.clicked = (this.clicked || 0) + 1 } }
let exported = [], importedLib = [], panelCalls = [], openedUrls = []
let S = { api: freshApi(false), chatId: 'chat-1', scene: { files: {} },
  library: [{ id: 'lib1', status: 'published', elements: [
    { id: 'L1', type: 'rectangle', x: 10, y: 10, width: 90, height: 50,
      text: 'Server box', groupIds: ['g1'], boundElements: [{ id: 'L2', type: 'text' }] },
    { id: 'L2', type: 'text', x: 20, y: 20, width: 70, height: 20,
      text: 'Server', containerId: 'L1', groupIds: ['g1'] }] }],
  el: { querySelectorAll: (q) => q.includes('undo-redo') ? [undoBtn, redoBtn] : [],
        querySelector: () => null } }
const rawApi = () => S.api.api
const blog = (k, t) => logs.push(k + ': ' + t)
const sceneElements = () => S.api._els()
const sceneElementsAll = () => S.api.api.getSceneElements()
const exportAs = (kind) => { exported.push(kind); return true }
const importLibrary = async (url) => { importedLib.push(url); return true }
const setPanel = (open) => panelCalls.push(open)
const fakeDocument = { body: { appendChild() {} },
  createElement: () => ({ click() { this.clicked = true } }) }
const fakeWindow = { SLBoardAwareness: globalThis.SLBoardAwareness, open: (u) => openedUrls.push(u) }
const fakeFetch = async () => ({ ok: true, json: async () => ({
  elements: [{ id: 'z', type: 'diamond', x: 0, y: 0, width: 60, height: 60,
    text: 'Loaded?' }], files: {} }) })
const fn = new Function('S', 'rawApi', 'blog', 'sceneElements',
  'sceneElementsAll', 'exportAs', 'importLibrary',
  'setPanel', 'document', 'window', 'fetch', 'location',
  block + '; return { activateBoardTool, setBoardToggle, parseToolDirectives,' +
  ' toolIntentFromQuestion, toggleIntentFromQuestion, executeToolDirectives,' +
  ' boardAction, actionIntentFromQuestion, boardFullStateText,' +
  ' cursorRevealOrder, cursorScreenPoint, pureCommandIntent,' +
  ' userIntentDirs, executeToolDirectivesAsync, activateBoardToolAsync,' +
  ' laserTrailDemo,' +
  ' BOARD_TOOL_TYPES, BOARD_TOGGLES }')
const T = fn(S, rawApi, blog, sceneElements, sceneElementsAll,
  exportAs, importLibrary, setPanel, fakeDocument, fakeWindow, fakeFetch,
  { origin: 'https://x.test', pathname: '/public/study/' })

// every distinct tool type activates + verifies
const types = [...new Set(Object.values(T.BOARD_TOOL_TYPES))]
for (const type of types) {
  const name = Object.keys(T.BOARD_TOOL_TYPES)
    .find(k => T.BOARD_TOOL_TYPES[k] === type)
  const r = T.activateBoardTool(name)
  check('tool ' + type, r.ok && state.activeTool.type === type)
}
check('sticky note alias -> stickynote',
  T.activateBoardTool('sticky note').ok && state.activeTool.type === 'stickynote')
check('unknown tool fails honestly', !T.activateBoardTool('warp drive').ok)

// broken board: claim must fail, not pass
S.api = freshApi(true)
const bad = T.activateBoardTool('sticky note')
check('unverified selection reported as failure', !bad.ok && /not stickynote/.test(bad.error))
S.api = freshApi(false)

// every toggle flips + verifies
const toggleCases = [['grid','on'],['grid','off'],['zen mode','on'],['zen mode','off'],
  ['view mode','on'],['view mode','off'],['snap to objects','on'],
  ['arrow binding','off'],['snap to midpoints','off'],['toolbar hints','off'],
  ['box-selection','overlap'],['box-selection','wrap'],['input','mouse'],
  ['input','trackpad'],['theme','light'],['theme','dark'],
  ['canvas background','#112233'],['tool lock','on'],['tool lock','off']]
for (const [n, v] of toggleCases) {
  const r = T.setBoardToggle(n, v)
  check('toggle ' + n + '=' + v, r.ok)
}
check('unknown toggle fails', !T.setBoardToggle('warp','on').ok)
check('bad toggle value fails', !T.setBoardToggle('theme','purple').ok)

// directives + intent (the reported bug: prose-only claim)
const d = T.parseToolDirectives('Sticky note is selected.\ntool: sticky\ntoggle: grid on')
check('directive parse strips lines', d.tools[0] === 'sticky' &&
  d.toggles[0].name === 'grid' && !/tool:/.test(d.text))
check('intent: select sticky note',
  T.toolIntentFromQuestion('select sticky note') === 'sticky note')
check('intent: please activate eraser tool',
  T.toolIntentFromQuestion('please activate eraser tool') === 'eraser')
check('intent: plain question no tool',
  T.toolIntentFromQuestion('what is a sticky note?') === null)
check('toggle intent: turn on grid',
  JSON.stringify(T.toggleIntentFromQuestion('turn on grid')) ===
  JSON.stringify({ name: 'grid', value: 'on' }))
const res = T.executeToolDirectives({ tools: ['sticky'], toggles: [] })
check('execute sticky verified + visible hint', res.ok &&
  state.activeTool.type === 'stickynote' && /tap the board/.test(res.lines[0]))
check('log recorded selection', logs.some(l => /board-tool: tool selected: stickynote/.test(l)))

// prompt + wiring present in shipped code
check('prompt teaches tool: directive', /never claim a tool is selected/.test(bp))
check('finishAsk executes directives async', /executeToolDirectivesAsync\(dirs\)/.test(bp))
check('natural learner prose does not execute inferred actions', !/toolIntentFromQuestion\(ctx\.q/.test(bp) && !/userIntentDirs\(ctx\.q/.test(bp))

// ---- NO user-only: every action executes + verifies ----
const act = (name, arg) => T.boardAction(name, arg || '')
check('action open-library', act('open-library').ok &&
  state.openSidebar.tab === 'library')
check('action open-find', act('open-find').ok &&
  state.openSidebar.tab === 'search')
check('action browse-libraries', act('browse-libraries').ok &&
  openedUrls.some(u => u.includes('libraries.excalidraw.com')))
const beforeLib = sceneElements().length
check('action insert-library 1', act('insert-library', '1').ok &&
  sceneElements().length === beforeLib + 2 &&
  Object.keys(state.selectedElementIds).length === 2)
check('action insert-library by text', act('insert-library', 'server').ok)
check('action add-library', act('add-library',
  'https://libraries.excalidraw.com/x.excalidrawlib').ok)
check('action menu', act('menu').ok && state.openMenu === 'canvas')
check('action preferences', act('preferences').ok)
check('action shape-properties', act('shape-properties').ok &&
  state.openMenu === 'shape')
check('action canvas-background', act('canvas-background').ok &&
  state.openPopup === 'canvasBackground')
check('action command-palette', act('command-palette').ok &&
  state.openDialog.name === 'commandPalette')
check('action help', act('help').ok && state.openDialog.name === 'help')
check('action text-to-diagram', act('text-to-diagram').ok &&
  state.openDialog.name === 'ttd')
check('action mermaid', act('mermaid').ok && state.openDialog.tab === 'mermaid')
check('action export-image dialog', act('export-image').ok &&
  state.openDialog.name === 'imageExport')
check('action save-dialog', act('save-dialog').ok &&
  state.openDialog.name === 'jsonExport')
check('action close-panels', act('close-panels').ok &&
  !state.openSidebar && !state.openMenu && !state.openDialog && !state.openPopup)
check('action save', act('save').ok && exported.includes('json'))
check('action export png', act('export', 'png').ok && exported.includes('png'))
check('action export svg', act('export', 'svg').ok && exported.includes('svg'))
check('action open-file picker', act('open-file').ok)
check('action insert-image url', act('insert-image',
  'https://x.test/pic.png').ok &&
  sceneElements().some(e => e.type === 'image' && e.fileId))
check('action web-embed url', act('web-embed',
  'https://example.com/page').ok &&
  sceneElements().some(e => e.type === 'embeddable' &&
    e.link === 'https://example.com/page'))
check('action select a,b', act('select', 'a,b').ok &&
  state.selectedElementIds.a && state.selectedElementIds.b)
check('action duplicate-selected', act('duplicate-selected').ok)
check('action delete-selected', act('delete-selected').ok)
check('action select-all + deselect', act('select-all').ok &&
  Object.keys(state.selectedElementIds).length > 0 && act('deselect').ok &&
  Object.keys(state.selectedElementIds).length === 0)
check('action find Client', act('find', 'Client').ok &&
  state.selectedElementIds.a === true)
check('action find missing fails honestly', !act('find', 'nope-xyz').ok)
check('action zoom-in/out/fit', act('zoom-in').ok && state.zoom.value > 1 &&
  act('zoom-out').ok && act('zoom-fit').ok)
check('action undo', act('undo').ok && undoBtn.clicked === 1)
check('action redo', act('redo').ok && redoBtn.clicked === 1)
check('action unknown fails honestly', !act('warp-drive').ok)
check('action directive parse', (() => {
  const d = T.parseToolDirectives('Done.\naction: open-library\naction: export png')
  return d.actions.length === 2 && d.actions[1].arg === 'png' &&
    !/action:/.test(d.text) })())
check('intent open library', T.actionIntentFromQuestion(
  'open the library').name === 'open-library')
check('intent reset canvas', T.actionIntentFromQuestion(
  'reset the canvas').name === 'reset-canvas')
check('intent export png', JSON.stringify(T.actionIntentFromQuestion(
  'export as png')) === JSON.stringify({ name: 'export', arg: 'png' }))
check('intent browse libraries', T.actionIntentFromQuestion(
  'browse libraries').name === 'browse-libraries')
check('execute action directives', T.executeToolDirectives(
  { tools: [], toggles: [], actions: [{ name: 'open-library', arg: '' }] }).ok)
await new Promise(r => setTimeout(r, 10))
check('add-library imported async', importedLib.length === 1)
check('action load-scene url', act('load-scene',
  'https://x.test/scene.json').ok)
await new Promise(r => setTimeout(r, 10))
check('load-scene applied', sceneElements().some(e => e.id === 'z'))
check('unconfirmed clear leaves board untouched', !act('clear-board').ok && sceneElements().length > 0)
check('explicit action clear-board', T.boardAction('clear-board','',true).ok &&
  sceneElements().length === 0 && S.chatId === 'chat-1')
check('unconfirmed model reset preserves chat', !act('reset-canvas').ok && S.chatId === 'chat-1')
S.api = freshApi(false); S.msgs = [{r:'u',t:'preserve me'}];
check('explicit reset-canvas clears only scene', T.boardAction('reset-canvas','',true).ok && S.chatId === 'chat-1' && sceneElements().length === 0 && S.msgs[0].t === 'preserve me')
check('log recorded actions', logs.some(l => /board-action/.test(l)))

// ---- FULL VISIBILITY ----
S.api.api.updateScene({ elements: [
  { id: 'a', type: 'rectangle', x: 5, y: 6, width: 100, height: 60, text: 'Client' }],
  appState: { selectedElementIds: { a: true },
    openSidebar: { name: 'default', tab: 'library' } } })
const full = T.boardFullStateText()
check('full state: element id/type/text/pos', /a:rectangle "Client" @5,6 100x60/.test(full))
check('full state: selection', /selected=\[a\]/.test(full) && /SELECTED/.test(full))
check('full state: tool+toggles', /activeTool=/.test(full) &&
  /grid=/.test(full) && /arrowBinding=/.test(full) && /boxSelection=/.test(full))
check('full state: menus/dialogs', /openSidebar=default\/library/.test(full) &&
  /openMenu=/.test(full) && /openDialog=/.test(full))
check('full state: library items', /libraryItems=1/.test(full) &&
  /library\[1\] id=lib1/.test(full) && /Server/.test(full))
// Background awareness: new library item + user element between turns
// must reach the model as an updates line on the next board state.
S.library = S.library.concat([{ id: 'lib2', status: 'published', elements: [
  { id: 'L9', type: 'image', x: 0, y: 0, width: 64, height: 64, text: 'Mango icon' }] }])
S.api.api.updateScene({ elements: [
  { id: 'a', type: 'rectangle', x: 5, y: 6, width: 100, height: 60, text: 'Client' },
  { id: 'u1', type: 'freedraw', x: 300, y: 200, width: 80, height: 40 }] })
const full2 = T.boardFullStateText()
check('updates: new library item flagged with kind/text',
  /notifications\/updates since your last turn/.test(full2) && /NEW library item loaded/.test(full2) &&
  /lib2/.test(full2) && /Mango icon/.test(full2) && /insert-library 2/.test(full2))
check('updates: user-added element reported',
  /user added 1 element/.test(full2) && /freedraw u1/.test(full2))
check('updates: consumed once, not repeated', !/since your last turn/.test(T.boardFullStateText()))
check('notify queue: queued/delivered logged, watcher detects additions',
  /queueNotify/.test(bp) && /queued for model/.test(bp) &&
  /delivered .* queued notification/.test(bp) && /_watchElIds/.test(bp) &&
  /library-new/.test(bp))
check('icon knowledge: name/colours/size in summary',
  /name=\\"/.test(bp) && /colours=/.test(bp) && /size=/.test(bp))
check('suggestion cloud + watcher present, throttled/random, no auto-send',
  /bd-suggest/.test(bp) && /Shall I make something like this/.test(bp) &&
  /startBoardWatcher/.test(bp) && /Math\.random\(\) > 0\.6/.test(bp) &&
  /_suggestPrompt/.test(bp))
check('prompt: sketch primitives taught pencil-first with realistic example',
  /SKETCH \(draw a thing itself/.test(bp) && /pencil\/freedraw tool is your hand/.test(bp) &&
  /curve trunkL brown/.test(bp) && /curve leaves1 darkgreen/.test(bp) &&
  !/blob canopy/.test(bp) && /BOARD UPDATES/.test(bp))
check('prompt: no user-only, action directive taught',
  /NO user-only options/.test(bp) && /action: open-library/.test(bp))
check('prompt: full state sent', /boardFullStateText\(\)/.test(bp) &&
  /Current board full state/.test(bp))
check('no USER-ONLY restriction left in code',
  !/user-only, suggest|never do this via DSL|not insert via DSL/.test(bp))

// ---- AI CURSOR: step-by-step, shapes first, arrows last ----
const order = T.cursorRevealOrder(['arr', 'b', 'a', 'fr', 'lbl'], [
  { id: 'arr', type: 'arrow' }, { id: 'b', type: 'ellipse' },
  { id: 'a', type: 'rectangle' }, { id: 'fr', type: 'frame' },
  { id: 'lbl', type: 'text', containerId: 'a' }])
check('cursor order frame<shapes<arrow',
  JSON.stringify(order) === JSON.stringify(['fr', 'b', 'a', 'lbl', 'arr']))
const pt = T.cursorScreenPoint({ x: 100, y: 50, width: 40, height: 20 },
  { scrollX: 10, scrollY: -5, zoom: { value: 2 } })
check('cursor screen point', pt.x === 260 && pt.y === 110)
const css = readFileSync(join(root, 'public/study/boardpage.css'), 'utf8')
check('cursor css small sharp purple outline',
  /\.bd-ai-cursor \{[^}]*width: 16px; height: 20px/.test(css) &&
  /#8b5cf6/.test(css) && /pointer-events: none/.test(css))
check('cursor svg black arrow thin purple stroke',
  /fill="#111111" stroke="#8b5cf6" stroke-width="1\.2"/.test(bp))
check('draw branch uses step-by-step cursor',
  /await applyCompiledFlow\(nb,prep.compiled/.test(bp) && /await performNativeTools\(nb,/.test(bp) && /aiCursorVisit\(dirs\)/.test(bp))

// ---- DETERMINISTIC pure commands (no model, anti-hallucination) ----
const pureCases = [
  ['select laser pointer', 'tools', 'laser pointer'],
  ['use the laser pointer', 'tools', 'laser pointer'],
  ['laser pointer', 'tools', 'laser pointer'],
  ['select sticky note', 'tools', 'sticky note'],
  ['activate eraser', 'tools', 'eraser'],
  ['switch to rectangle tool', 'tools', 'rectangle'],
  ['open the library', 'actions', 'open-library'],
  ['open find', 'actions', 'open-find'],
  ['open menu', 'actions', 'menu'],
  ['export as png', 'actions', 'export'],
  ['undo', 'actions', 'undo'],
  ['select all', 'actions', 'select-all'],
  ['clear the board', 'actions', 'clear-board'],
  ['reset the canvas', 'actions', 'reset-canvas'],
  ['zoom in', 'actions', 'zoom-in'],
  ['close panels', 'actions', 'close-panels'],
  ['turn on grid', 'toggles', 'grid'],
  ['dark mode', 'toggles', 'theme'],
]
for (const [q, kind, want] of pureCases) {
  const d = T.pureCommandIntent(q)
  const got = d && (kind === 'tools' ? d.tools[0]
    : kind === 'actions' ? d.actions[0].name : d.toggles[0].name)
  check('pure command: ' + q, got === want)
}
for (const q of ['teach me load balancer', 'explain laser pointer',
    'draw a diagram of DNS', 'what is a sticky note?',
    'use laser pointer to explain this diagram step by step please',
    'how does export work?', "don't reset canvas", 'never undo', 'do not clear board', "please don't delete selected", 'clear board then write hello', 'constructor']) {
  check('not hijacked: ' + q, T.pureCommandIntent(q) === null)
}
check('ask() deterministic path wired before model',
  /pureCommandIntent\(q\)/.test(bp) && /deterministic \(no model\)/.test(bp))
check('inline quoted directive is not executable',T.parseToolDirectives('Example: [[action: reset-canvas]]').actions.length===0)
check('directive order preserved',T.parseToolDirectives('toggle: grid on\naction: open-library\ntool: laser').ordered.map(x=>x.kind).join(',')==='toggle,action,tool')
check('directive markdown tolerant', (() => {
  const d = T.parseToolDirectives('**tool: laser**\n`action: open-library`')
  return d.tools[0] === 'laser' && d.actions[0].name === 'open-library' })())

// ---- ASYNC verify: React-like delayed state (live laser bug) ----
S.api = freshApi(false)
const realSet = S.api.api.setActiveTool
S.api.api.setActiveTool = ({ type }) =>
  setTimeout(() => { state.activeTool = { type } }, 120)
const syncR = T.activateBoardTool('laser pointer')
check('sync verify false-fails on async state (root cause)', !syncR.ok)
const asyncR = await T.activateBoardToolAsync('laser pointer')
check('async verify laser selected', asyncR.ok &&
  state.activeTool.type === 'laser')
const execR = await T.executeToolDirectivesAsync(
  { tools: ['sticky'], toggles: [{ name: 'grid', value: 'on' }],
    actions: [{ name: 'open-library', arg: '' }] })
check('async execute all categories', execR.ok && execR.lines.length === 3)
check('laser trail demo guarded without host',
  (await T.laserTrailDemo()) === false)
check('laser trail code present', /bd-laser-trail/.test(bp) &&
  /laserTrailDemo\(\)/.test(bp))

check('phone: opening Assist closes library sidebar', /openSidebar: null, openMenu: null, openDialog: null/.test(bp))
check('worker tutor info + local-only boards', (() => {
  const w = readFileSync(join(root, 'worker.js'), 'utf8')
  return w.includes('"/api/tutor"') && w.includes('"/api/assist-boards"') })())
check('dsl tolerant box/arrow aliases', (() => {
  const dsl = readFileSync(join(root, 'public/study/boarddsl.js'), 'utf8')
  globalThis.window = globalThis
  eval(dsl)
  const c = globalThis.SLBoardDSL.compile('box dns "DNS"\nbox ip "IP address"\narrow dns ip')
  return !(c.errors || []).length && (c.all || []).length >= 2 })())

console.log('\n' + pass + ' pass, ' + fail + ' fail')
process.exit(fail ? 1 : 0)
