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
// scene_bounds identical + benchmark (bridge core compute)
{
  const n = 5000, rects = new Int32Array(n * 4)
  let seed = 99; const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed }
  for (let i = 0; i < n; i++) { rects[i*4] = rnd() % 20000 - 10000; rects[i*4+1] = rnd() % 20000 - 10000; rects[i*4+2] = rnd() % 300; rects[i*4+3] = rnd() % 200 }
  const jsB = () => { let b = [1e18,1e18,-1e18,-1e18]; for (let i=0;i<n;i++){b[0]=Math.min(b[0],rects[i*4]);b[1]=Math.min(b[1],rects[i*4+1]);b[2]=Math.max(b[2],rects[i*4]+rects[i*4+2]);b[3]=Math.max(b[3],rects[i*4+1]+rects[i*4+3])} return b }
  check('scene_bounds identical', JSON.stringify(Blood.bounds(rects)) === JSON.stringify(jsB()))
  let t = Date.now(); for (let i=0;i<200;i++) jsB(); const jsMs = Date.now()-t
  t = Date.now(); for (let i=0;i<200;i++) Blood.bounds(rects); const blMs = Date.now()-t
  console.log(`     bounds 5000 rects x200: js=${jsMs}ms blood=${blMs}ms`)
}
// PR51 board-tools core: identical vs JS
{
  const gutterJS=(o)=>{let x=((o||0)+36)%90;if(x<0)x+=90;return 22+x}
  check('gutter_off identical',[-100,-36,0,20,54,200].every(v=>Blood.gutterOff(v)===gutterJS(v)))
  check('channel_clamp identical',Blood.channelClamp(10,20,99)===20&&Blood.channelClamp(10,20,-5)===10)
  const portJS=(n,len,want)=>{const sp=n<2?0:Math.min(want,Math.max(18,(len-36)/(n-1)));return Array.from({length:n},(_,i)=>(i-(n-1)/2)*sp)}
  check('port_offsets identical',[[1,100,34],[3,200,34],[5,120,34],[4,60,50]].every(([n,l,w])=>JSON.stringify(Blood.portOffsets(n,l,w))===JSON.stringify(portJS(n,l,w))))
  const rects=[];let sd=7;const rr=()=>{sd^=sd<<13;sd>>>=0;sd^=sd>>17;sd^=sd<<5;sd>>>=0;return sd}
  for(let i=0;i<300;i++)rects.push(rr()%2000-1000,rr()%2000-1000,rr()%200,rr()%150)
  const jsPairs=[];for(let i=0;i<300;i++)for(let j=i+1;j<300;j++){
    const a=rects.slice(i*4,i*4+4),b=rects.slice(j*4,j*4+4)
    if(a[0]-6<b[0]+b[2]+6&&b[0]-6<a[0]+a[2]+6&&a[1]-6<b[1]+b[3]+6&&b[1]-6<a[1]+a[3]+6)jsPairs.push([i,j])}
  check('overlap_pairs identical',JSON.stringify(Blood.overlapPairs(rects,6))===JSON.stringify(jsPairs),`${jsPairs.length} pairs`)
  check('centres identical',JSON.stringify(Blood.centres([0,0,101,51,-50,-20,33,17]))===JSON.stringify([[50.5,25.5],[-33.5,-11.5]]))
  const feedJS=(s)=>{let h1=0x811c9dc5,h2=0x01000193;for(let i=0;i<s.length;i++){h1=Math.imul(h1^s.charCodeAt(i),0x01000193)>>>0;h2=Math.imul(h2+s.charCodeAt(i),0x85ebca6b)>>>0}return[h1,h2]}
  const big='x'.repeat(5000)+'héllo→'.repeat(100)
  check('revision_hash identical',JSON.stringify(Blood.revisionHash(big,[0x811c9dc5,0x01000193]))===JSON.stringify(feedJS(big)))
  console.log(`\nPR51 total ${passed} passed, ${failed} failed`)
  process.exit(failed?1:0)
}
