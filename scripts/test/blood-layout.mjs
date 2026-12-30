// Blood WASM layout: large diagram (>80 nodes) must produce IDENTICAL
// geometry to the JS barycenter sweeps, and small diagrams stay on JS.
// Run: node scripts/test/blood-layout.mjs
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
await import(pathToFileURL(join(root, 'public/study/bloodlayout.js')).href)
const Blood = globalThis.SLBloodLayout
if (!Blood) throw new Error('bloodlayout.js did not expose SLBloodLayout')
const ready = await Blood.ready
let passed = 0, failed = 0
const check = (name, cond, detail = '') => {
  if (cond) { passed++; console.log('ok  ' + name) }
  else { failed++; console.log('FAIL ' + name + (detail ? ' - ' + detail : '')) }
}
check('blood wasm instantiates', ready && Blood.isReady())
await import(pathToFileURL(join(root, 'public/study/boarddsl.js')).href)
const DSL = globalThis.SLBoardDSL

function largeDsl(layers, width) {
  const lines = ['title: Big', 'layout: lr']
  let seed = 1234567
  const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed }
  for (let l = 0; l < layers; l++)
    for (let i = 0; i < width; i++) lines.push(`n${l}_${i}[Node ${l}-${i}|service]`)
  for (let l = 0; l < layers - 1; l++)
    for (let i = 0; i < width; i++)
      for (let k = 0; k < 3; k++) lines.push(`n${l}_${i} -> n${l + 1}_${rnd() % width}`)
  return lines.join('\n')
}
const geom = (c) => c.all.map((e) => [e.id, e.type, Math.round(e.x), Math.round(e.y),
  Math.round(e.width || 0), Math.round(e.height || 0)].join(':')).sort().join('|')

for (const [layers, width] of [[12, 10], [8, 15], [20, 6]]) {
  const dsl = largeDsl(layers, width)
  globalThis.window = { SL_BLOOD_LAYOUT: false }
  const t0 = Date.now(); const js = DSL.compile(dsl); const jsMs = Date.now() - t0
  delete globalThis.window
  const t1 = Date.now(); const bl = DSL.compile(dsl); const blMs = Date.now() - t1
  check(`identical geometry ${layers}x${width} (${layers * width} nodes)`,
    geom(js) === geom(bl) && js.errors.length === bl.errors.length,
    `js ${js.all.length} els vs blood ${bl.all.length} els`)
  console.log(`     compile ms: js=${jsMs} blood=${blMs}`)
}
// small diagram: threshold keeps JS path, still compiles clean
const small = DSL.compile('title: S\nlayout: lr\na[Alpha|client]\nb[Beta|service]\na -> b')
check('small diagram compiles', small.errors.length === 0 && small.all.length > 0)
// malformed input -> null fallback, never throws
check('malformed input falls back', Blood.order(new Uint32Array([1]), 1) === null)
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
