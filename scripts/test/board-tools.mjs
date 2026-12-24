// Mocked AI board tool/toggle access test: extracts the real block from
// boardpage.js and runs it against a fake Excalidraw API. No credits.
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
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
  const api = {
    setActiveTool: ({ type }) => { if (!broken) state.activeTool = { type } },
    updateScene: ({ appState }) => { if (!broken && appState)
      Object.assign(state, appState) } }
  return { api, getAppState: () => state }
}
let S = { api: freshApi(false) }
const rawApi = () => S.api.api
const blog = (k, t) => logs.push(k + ': ' + t)
const fn = new Function('S', 'rawApi', 'blog',
  block + '; return { activateBoardTool, setBoardToggle, parseToolDirectives,' +
  ' toolIntentFromQuestion, toggleIntentFromQuestion, executeToolDirectives,' +
  ' BOARD_TOOL_TYPES, BOARD_TOGGLES }')
const T = fn(S, rawApi, blog)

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
check('finishAsk executes directives', /executeToolDirectives\(dirs\)/.test(bp))
check('intent guard wired', /toolIntentFromQuestion\(ctx\.q/.test(bp))

console.log('\n' + pass + ' pass, ' + fail + ' fail')
process.exit(fail ? 1 : 0)
