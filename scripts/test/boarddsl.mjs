// Board DSL compiler tests (Rewire R3): golden fixtures per Excalidraw
// tool (KIRO-HARNESS.md S5.1 census) + geometric assertions A1-A10 from
// research/board.md. Run: node scripts/test/boarddsl.mjs
// prepush archived 2026-12-24.
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
// boarddsl.js is a browser IIFE that also sets globalThis.SLBoardDSL.
// Do NOT createRequire() it: the repo package.json is "type": "module", so
// in a full checkout Node loads the .js as ESM, `module` is undefined, the
// module.exports branch never runs and require returns an empty namespace
// (DSL.compile is not a function — deploy run #543, 2026-12-22). A partial
// tree without package.json loads it as CJS and hides the bug. Importing it
// runs the IIFE under either module system; take the global it sets.
await import(pathToFileURL(join(root, 'public/study/boarddsl.js')).href)
const DSL = globalThis.SLBoardDSL
if (!DSL || typeof DSL.compile !== 'function') throw new Error('boarddsl.js did not expose globalThis.SLBoardDSL.compile')
let passed = 0, failed = 0, knownFails = 0
const check = (name, cond, detail = '') => {
  if (cond) { passed++; console.log('ok  ' + name) }
  else { failed++; console.log('FAIL ' + name + (detail ? ' - ' + detail : '')) }
}
// N0 strict known-fail (see eval-assist): XPASS fails until promoted in N1-N9.
const knownFail = (name, cond) => {
  if (cond) { failed++; console.log('XPASS (promote to check) ' + name) }
  else { knownFails++; console.log('known-fail ' + name) }
}
const byId = (c, id) => c.all.find((e) => e.id === id)
const edgesOf = (c) => c.all.filter((e) => e.type === 'arrow' || e.type === 'line')
const nodesOf = (c) => c.all.filter((e) => ['rectangle', 'diamond', 'ellipse'].includes(e.type))
function geomOk(name, c) {
  const v = DSL.verifyGeometry(c)
  check(name + ': geometry A1/A2/A3/A4/A6 (no overlap, no segment through box, label clearance, ports, frames)',
    v.ok && c.geometry.verifyOk, v.issues.join('; '))
  check(name + ': compiles zero-error', c.errors.length === 0, c.errors.join('; '))
}
// A9 phone fit: step fit at 443x900 inside the real chrome insets
// (left 20, right 66 stars FAB, top 82 toolbar, bottom 280 player)
// must reach zoom >= 0.5, or the new-step fallback must. Bounds mirror
// the fit contract: boxes/notes + arrows between wanted boxes + their
// labels + the diagram TITLE and chapter (frame) names -- a fit that
// excludes titles clips them (long-topic WhatsApp defect). Element
// rects use arrow POINTS, never x+width (x is the first point, so
// x+width overshoots on leftward chapter lanes).
const INSETS = { left: 20, right: 66, top: 82, bottom: 280 }
function elementRect(e) {
  if (e.points?.length) {
    const xs = e.points.map((p) => e.x + p[0]), ys = e.points.map((p) => e.y + p[1])
    return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) }
  }
  const r = { x1: e.x, y1: e.y, x2: e.x + e.width, y2: e.y + e.height }
  if (e.type === 'frame') { // chapter name above the rect, single line
    r.y1 = Math.min(r.y1, e.y - 30)
    r.x2 = Math.max(r.x2, e.x + Math.ceil(DSL.measure(e.name || '', 16)) + 16)
  }
  return r
}
function fitZoom(c, uptoStep, width = 443, height = 900) {
  const ids = new Set(c.steps.slice(0, uptoStep + 1).flatMap((s) => s.ids))
  const arrowIds = new Set(c.all.filter((e) => (e.type === 'arrow' || e.type === 'line') &&
    (ids.has(e.id) || (ids.has(e.start?.id) && ids.has(e.end?.id)))).map((e) => e.id))
  const els = c.all.filter((e) => arrowIds.has(e.id) ||
    (e.customData?.slLabelFor && arrowIds.has(e.customData.slLabelFor)) ||
    (ids.has(e.id) && e.type !== 'arrow' && e.type !== 'line' &&
     (e.type !== 'text' || e.customData?.slAnnotation || e.customData?.slTitle)))
  if (!els.length) return 1
  const rs = els.map(elementRect)
  const x1 = Math.min(...rs.map((r) => r.x1)), x2 = Math.max(...rs.map((r) => r.x2))
  const y1 = Math.min(...rs.map((r) => r.y1)), y2 = Math.max(...rs.map((r) => r.y2))
  return Math.min((width - INSETS.left - INSETS.right) / Math.max(1, x2 - x1),
    (height - INSETS.top - INSETS.bottom) / Math.max(1, y2 - y1)) * 0.92
}
// Overview/recap contract: WHOLE diagram framed on compiled.bounds
// (title + chapter names + notes/labels included) fits the insets at
// some zoom >= 0.1 (below 0.5 allowed, cropping not).
function overviewZoom(c, width = 443, height = 900) {
  const b = c.overviewBounds || c.bounds
  return Math.min((width - INSETS.left - INSETS.right) / Math.max(1, b.x2 - b.x1),
    (height - INSETS.top - INSETS.bottom) / Math.max(1, b.y2 - b.y1)) * 0.92
}
function readableAt443(name, c) {
  // mirrors boardpage fitCamera: revealed fit, else last-3-boxes fallback
  const ok = c.steps.every((s, i) => {
    if (fitZoom(c, i) >= 0.5) return true
    const isBox = (id) => { const e = byId(c, id); return e && ['rectangle', 'diamond', 'ellipse'].includes(e.type) }
    let recent = s.ids.filter(isBox)
    const neighbours = []
    s.skeletons.forEach((e) => { if (e.start && e.end) { if (isBox(e.start.id)) neighbours.push(e.start.id); if (isBox(e.end.id)) neighbours.push(e.end.id) } })
    const bboxOf = (list) => list.length ? {
      w: Math.max(...list.map((id) => byId(c, id).x + byId(c, id).width)) - Math.min(...list.map((id) => byId(c, id).x)),
      h: Math.max(...list.map((id) => byId(c, id).y + byId(c, id).height)) - Math.min(...list.map((id) => byId(c, id).y)) } : { w: 0, h: 0 }
    const fits = (list) => { const b = bboxOf(list); return b.w <= 640 && b.h <= 980 }
    const isSticky = (id) => !!byId(c, id).customData?.slSticky
    const stickyIds = recent.filter(isSticky)
    recent = recent.filter((id) => !isSticky(id))
    ;[...new Set(neighbours)].forEach((id) => { if (!recent.includes(id) && (!recent.length || fits(recent.concat(id)))) recent.push(id) })
    stickyIds.forEach((id) => { if (!recent.length || fits(recent.concat(id))) recent.push(id) })
    if (!recent.length) recent = c.steps.slice(0, i + 1).flatMap((x) => x.ids).filter(isBox).slice(-3)
    while (recent.length > 2 && !fits(recent)) {
      const cx = recent.reduce((sum, id) => sum + byId(c, id).x + byId(c, id).width / 2, 0) / recent.length
      const cy = recent.reduce((sum, id) => sum + byId(c, id).y + byId(c, id).height / 2, 0) / recent.length
      const far = recent.slice().sort((a, b) =>
        Math.hypot(byId(c, b).x + byId(c, b).width / 2 - cx, byId(c, b).y + byId(c, b).height / 2 - cy) -
        Math.hypot(byId(c, a).x + byId(c, a).width / 2 - cx, byId(c, a).y + byId(c, a).height / 2 - cy))[0]
      recent = recent.filter((id) => id !== far)
    }
    const b = bboxOf(recent)
    return Math.min((443 - INSETS.left - INSETS.right) / b.w,
      (900 - INSETS.top - INSETS.bottom) / b.h) * 0.92 >= 0.5
  })
  check(name + ': A9 readable at 443 (step fit or chapter/new-step fallback zoom >= 0.5)', ok,
    c.steps.map((s, i) => fitZoom(c, i).toFixed(2)).join(','))
}

// ---- A10 regression: the screenshot (URL Shortener cache-miss mess) ----
const shot = DSL.compile(`title: URL Shortener - Cache Miss Flow
step: :: A click arrives at the API.
user((User)) -> api[API Server|service]
step: :: Check the cache first.
api -> hit{In Cache?}
step: :: Miss: read the store, then fill the cache.
hit -.->|No| store[(URL Store)]
store -> api
api -> redis[(Redis Cache)]`)
geomOk('screenshot regression', shot)
check('screenshot: dialect [(URL Store)] normalised + kind inferred db/cache, labels clean',
  byId(shot, 'store').label.text === 'URL Store' && byId(shot, 'store').customData.slKind === 'db' &&
  byId(shot, 'redis').label.text === 'Redis Cache' && byId(shot, 'redis').customData.slKind === 'cache')
check('screenshot: layer order user < api < hit < store (no layer spin)',
  byId(shot, 'user').x < byId(shot, 'api').x && byId(shot, 'api').x < byId(shot, 'hit').x &&
  byId(shot, 'hit').x < byId(shot, 'store').x)
check('screenshot: store->api return enters api NEAR (right) face via a lane, never round the far side (A5)',
  shot.geometry.returnEdges.includes('e4_store_api') &&
  (() => { const e = byId(shot, 'e4_store_api'); const api = byId(shot, 'api'); const store = byId(shot, 'store')
    const pts = e.points.map((p) => [e.x + p[0], e.y + p[1]])
    return pts[0][0] === store.x && pts[pts.length - 1][0] === api.x + api.width &&
      Math.min(...pts.map((p) => p[1])) < api.y })()) // lane above (ports lean up), near faces both ends
check('screenshot: No label standalone, never inside API box (A3)',
  !!byId(shot, 'e3_hit_store-label') || byId(shot, 'e3_hit_store').label?.text === 'No')
readableAt443('screenshot', shot)

// ---- load balancer + health-check return (demo DSL from boardpage) ----
const boardpage = readFileSync(join(root, 'public/study/boardpage.js'), 'utf8')
const demoDsl = [...boardpage.matchAll(/dsl: \[([\s\S]*?)\]\.join/g)].map((m) =>
  [...m[1].matchAll(/"([^"]*)"/g)].map((x) => x[1]).join('\n'))
check('demos: 3 built-in demos extracted from boardpage', demoDsl.length === 3)
demoDsl.forEach((dsl, i) => { const c = DSL.compile(dsl); geomOk('demo ' + i, c); readableAt443('demo ' + i, c) })
const lb = DSL.compile(demoDsl[0])
check('lb: fan-out/fan-in elbow, health return in lane, sticky note present',
  lb.geometry.routes.elbow >= 4 && lb.geometry.returnEdges.length === 1 &&
  lb.all.some((e) => e.customData?.slSticky))

// ---- linked list insert + reverse return; array pointers/index ----
const ll = DSL.compile(`title: Linked List — insert at head
layout: lr
step: :: Head points at the first node.
head[Head|client] -> a[10|service]; a -> b[20|service]
step: :: Point new at old head first.
new[5|cache] -> a
step: :: Then move head.
head -> new
note: Reverse the order and you lose the list`)
geomOk('linked list insert', ll)
const rev = DSL.compile(`layout: lr
prev[Prev|client] -> cur[Cur|service]
cur -> nxt[Next|service]
cur -.->|rewire| prev`)
geomOk('linked list reverse', rev)
check('reverse: rewire edge classified return', rev.geometry.returnEdges.length === 1)
const arr = DSL.compile(`title: Two Pointers
layout: array
a[2|service] -> b[7|service]; b -> c[11|service]; c -> d[15|service]
left[Left|client] -> a
right[Right|client] -> d`)
geomOk('array pointers', arr)
check('array: index captions 0..3 + pointer lane above cells',
  ['a', 'b', 'c', 'd'].every((id, i) => byId(arr, id + '-index')?.text === String(i)) &&
  byId(arr, 'left').y < byId(arr, 'a').y && byId(arr, 'right').y < byId(arr, 'd').y)

// ---- deep topic with frame chapters ----
const deep = DSL.compile(`title: Raft Leader Election
step: :: Followers wait for heartbeats.
frame elect[Election] {fol, cand, lead}
fol[Follower|client] -> cand[Candidate|service]
cand -> lead[Leader|service]
lead -.->|heartbeat| fol
step: :: Leader replicates entries.
frame repl[Replication] {log, q, db}
lead -> log[AppendEntries RPC heartbeat|service]
log -> q[Entry Queue|queue]
q -> db[(Log Store)]
step: :: Remember the rule.
note: Majority must agree before commit
highlight: lead, db
point: lead
zoom: all`)
geomOk('deep chapters', deep)
check('deep: 2 chapter frames disjoint, frameId on members, inter-chapter edge routed',
  deep.geometry.chapters === 2 && byId(deep, 'fol').frameId === 'elect' &&
  byId(deep, 'db').frameId === 'repl' && byId(deep, 'e4_lead_log').customData.slClass === 'chapter')
check('deep: long label wrapped inside box (A3 inscribed/measured)',
  byId(deep, 'log').label.text.includes('\n') && byId(deep, 'log').width >= 160)
check('deep: actions parsed (highlight/laser/zoom) with known ids',
  deep.steps[2].actions.map((a) => a.type).join() === 'highlight,laser,zoom')
readableAt443('deep chapters', deep)
const recap = DSL.compile(`a[A] -> b[B]
frame recap[Recap] {a, b}`)
check('recap frame: all-covering frame is recap, not a chapter block',
  recap.geometry.chapters === 0 && byId(recap, 'recap').customData.slRecap === true)

// ---- one fixture per Assist-driven tool (census rows) ----
const toolCases = [
  ['rect+kind (3)', 'api[API|service] -> db[DB|db]', (c) => byId(c, 'api').type === 'rectangle' && byId(c, 'api').customData.slKind === 'service'],
  ['rounded rect (4)', 'go(Start Here) -> api[API|service]', (c) => byId(c, 'go').roundness?.type === 3],
  ['diamond yes/no (5)', 'hit{Cache hit?} ->|yes| fast[Fast|cache]\nhit ->|no| slow[Slow|db]',
    (c) => byId(c, 'hit').type === 'diamond' && c.all.some((e) => e.text === 'yes' || e.label?.text === 'yes')],
  ['ellipse actor/state (6)', 'user((User)) -> api[API|service]', (c) => byId(c, 'user').type === 'ellipse'],
  ['straight arrow adjacent (7)', 'a[Start] -> b[Next]', (c) => edgesOf(c)[0].customData.slRoute === 'straight' && !edgesOf(c)[0].elbowed],
  ['elbow arrow fan-out (8)', 'lb[LB|service] -> s1[S1|service]; lb -> s2[S2|service]; lb -> s3[S3|service]',
    (c) => edgesOf(c).some((e) => e.elbowed && e.points.length >= 4)],
  ['curved self-loop (9)', 'job[Job|service] ~> job', (c) => edgesOf(c)[0].roundness?.type === 2 && edgesOf(c)[0].customData.slClass === 'self'],
  ['dashed return (10)', 'a[A] -> b[B]\nb -.->|again| a', (c) => edgesOf(c)[1].strokeStyle === 'dashed' && c.geometry.returnEdges.length === 1],
  ['line undirected (11)', 'a[Table] -- b[Index]', (c) => edgesOf(c)[0].type === 'line' && !edgesOf(c)[0].endArrowhead],
  ['text caption (13)', 'a[A] -> b[B]\ntext cap[Figure 1]', (c) => byId(c, 'cap').type === 'text'],
  ['image placeholder (14)', 'image shot[Login Screen] -> api[API|service]',
    (c) => byId(c, 'shot').customData.slPlaceholder === 'image' && byId(c, 'shot').strokeStyle === 'dashed'],
  ['frame chapter (16)', 'frame ch[Chapter] {a, b}\na[A] -> b[B]\nc[C] -> d[D]',
    (c) => byId(c, 'ch').type === 'frame' && byId(c, 'a').frameId === 'ch'],
  ['sticky (17)', 'a[A] -> b[B]\nnote: Remember this', (c) => c.all.some((e) => e.customData?.slSticky)],
  ['laser point (20)', 'a[A] -> b[B]\npoint: b', (c) => c.steps[0].actions[0].type === 'laser'],
  ['highlight (23)', 'a[A] -> b[B]\nhighlight: a, b', (c) => c.steps[0].actions[0].type === 'highlight'],
  ['zoom camera (24)', 'a[A] -> b[B]\nzoom: b', (c) => c.steps[0].actions[0].type === 'zoom'],
  ['clear (25)', 'clear:\na[A] -> b[B]', (c) => c.steps[0].actions[0].type === 'clear'],
  ['group (26)', 'a[A] -> b[B]\ngroup: a, b', (c) => byId(c, 'a').groupIds?.length === 1 && byId(c, 'b').groupIds?.[0] === byId(c, 'a').groupIds[0]],
  ['layer order front/back (26)', 'a[A] -> b[B]\nback: a\nfront: b',
    (c) => c.steps[0].ids.indexOf('a') < c.steps[0].ids.indexOf('b')],
  ['styles bold/faded/dashed (30)', 'a[Main|service+bold] -> b[Old|db+faded]\nc[Opt|cache+dashed] -> a',
    (c) => byId(c, 'a').strokeWidth === 4 && byId(c, 'b').opacity === 55 && byId(c, 'c').strokeStyle === 'dashed'],
  ['thick arrow (30)', 'a[A] ==> b[B]', (c) => edgesOf(c)[0].strokeWidth === 4],
  ['both-ways arrow (7)', 'a[A] <-> b[B]', (c) => edgesOf(c)[0].startArrowhead === 'arrow' && edgesOf(c)[0].endArrowhead === 'arrow'],
  ['tree layout (31)', 'layout: tree\nroot[8] -> l[3]; root -> r[10]; l -> ll[1]; l -> lr[6]',
    (c) => byId(c, 'root').y < byId(c, 'l').y && Math.abs((byId(c, 'l').x + byId(c, 'r').x) / 2 - byId(c, 'root').x) < 90],
  ['tb layout (27)', 'layout: tb\na[A] -> b[B] -> c[C]', (c) => byId(c, 'a').y < byId(c, 'b').y && byId(c, 'b').y < byId(c, 'c').y],
]
for (const [name, dsl, fn] of toolCases) {
  const c = DSL.compile(dsl)
  check('tool ' + name, c.errors.length === 0 && fn(c), c.errors.join('; '))
  const v = DSL.verifyGeometry(c)
  check('tool ' + name + ' geometry', v.ok, v.issues.join('; '))
}

// minimal topic: tools NOT forced (clarity wins)
const minimal = DSL.compile('step: :: One idea only.\na[Start] -> b[Next]')
check('minimal topic: only rect+straight arrow, no frame/sticky/highlight/diamond forced',
  minimal.all.length === 3 && nodesOf(minimal).every((e) => e.type === 'rectangle') &&
  !minimal.all.some((e) => e.type === 'frame' || e.customData?.slSticky) &&
  minimal.steps[0].actions.length === 0 && minimal.warnings.length === 0)

// student-only tools: rejected/never rendered (embed/iframe/link;
// freedraw/eraser/lasso are Assist tools since UI3, tested below)
for (const [name, dsl] of [['embed', 'embed page[https://example.com]'],
                           ['iframe', 'iframe x[y]'], ['link', 'link a[https://example.com]']]) {
  const c = DSL.compile('a[A] -> b[B]\n' + dsl)
  check('student-only ' + name + ': error for repair, no such element rendered',
    c.errors.some((e) => /student-only/.test(e)) &&
    !c.all.some((e) => ['embeddable', 'freedraw', 'image'].includes(e.type) || e.link))
}
check('no Assist element carries a link or lock (29/28)',
  deep.all.every((e) => !e.link && !e.locked))

// edge cases
for (const [name, dsl] of [
  ['single node', 'a[Alone]'],
  ['disconnected', 'a[Alpha] -> b[Beta]\nx[Xray] -> y[Yankee]'],
  ['parallel labelled', 'a[Client|client] ->|read| b[DB|db]\na ->|write| b\nb ->|result| a'],
  ['12-node chain', Array.from({ length: 12 }, (_, i) => 'n' + i + '[Step ' + i + ']').join('\n') + '\n' +
    Array.from({ length: 11 }, (_, i) => 'n' + i + ' -> n' + (i + 1)).join('\n')],
  ['unknown action id', 'a[A] -> b[B]\nhighlight: ghost'],
]) {
  const c = DSL.compile(dsl)
  if (name === 'unknown action id')
    check('edge case unknown id: repair error naming known ids', c.errors.some((e) => /unknown id 'ghost'.*known: a, b/.test(e)))
  else geomOk('edge case ' + name, c)
}
const par = DSL.compile('a[Client|client] ->|read| b[DB|db]\na ->|write| b')
check('parallel edges: distinct ports + separated shafts >=24 scene px (A4)',
  Math.abs(edgesOf(par)[0].y - edgesOf(par)[1].y) >= 24)

// A7 reveal order + A8 determinism
check('A7 reveal: every edge step >= endpoint steps, elements in exactly one step',
  deep.steps.every((s) => s.ids.length === new Set(s.ids).size) &&
  new Set(deep.allIds).size === deep.allIds.length)
const again = DSL.compile(deep && `title: Raft Leader Election
step: :: Followers wait for heartbeats.
frame elect[Election] {fol, cand, lead}
fol[Follower|client] -> cand[Candidate|service]
cand -> lead[Leader|service]
lead -.->|heartbeat| fol
step: :: Leader replicates entries.
frame repl[Replication] {log, q, db}
lead -> log[AppendEntries RPC heartbeat|service]
log -> q[Entry Queue|queue]
q -> db[(Log Store)]
step: :: Remember the rule.
note: Majority must agree before commit
highlight: lead, db
point: lead
zoom: all`)
check('A8 determinism: compile twice byte-identical',
  JSON.stringify(again.all) === JSON.stringify(deep.all))
check('clarity budget warning: >3 new boxes in one step warns, does not error',
  DSL.compile('a[A] -> b[B]\nc[C] -> d[D]\ne[E] -> f[F]').warnings.some((w) => /clarity budget/.test(w)))

// ---- 2026-12-22 diagram audit: 4 complicated topics, defects B + C ----
// B: return routing mess 4/4, label-in-box verifier failures, parallel
// port pile-up. C: overview cropped at zoom floor 0.5, 8px edge labels.
const AUDIT = {
  consistency: `title: Distributed Consistency - Quorum Write
step: :: A client writes x = 2. The leader takes the write first.
client((Client)) -> leader[Leader Node|service]
step: :: The leader replicates the write to every follower.
leader ->|replicate x=2| f1[Follower A|server]
leader ->|replicate x=2| f2[Follower B|server]
leader ->|replicate x=2| f3[Follower C|server]
step: :: Followers acknowledge. A majority must confirm.
f1 -.->|ack| leader
f2 -.->|ack| leader
f3 -.->|ack| leader
step: :: Majority reached, so the write commits and the client is told.
leader -> ok(Committed x=2|cache)
note: Write quorum + read quorum must overlap
highlight: leader, ok`,
  urlshortener: `title: URL Shortener - Cache Miss Flow
step: :: A click arrives at the API.
user((User)) -> api[API Server|service]
step: :: Check the cache first.
api -> hit{In Cache?}
step: :: Miss: read the store, then fill the cache.
hit -.->|No| store[(URL Store)]
store -> api
api -> redis[(Redis Cache)]
step: :: Next click hits the cache and redirects at once.
hit ->|Yes| redis
redis -> redir(Redirect 302|service)`,
  recursion: `title: Recursion - Factorial Call Stack
layout: tb
step: :: fact(4) cannot finish until fact(3) returns.
f4[fact(4) = 4 x fact(3)|service] -> f3[fact(3) = 3 x fact(2)|service]
step: :: Each call pauses and calls a smaller problem.
f3 -> f2[fact(2) = 2 x fact(1)|service]
step: :: fact(1) is the base case. The calls stop here.
f2 -> base{fact(1) base case?}
step: :: Now the stack unwinds, multiplying on the way back up.
base -.->|return 1| f2
f2 -.->|return 2| f3
f3 -.->|return 6| f4
note: No base case = stack overflow`,
  tcp: `title: TCP Three-Way Handshake
step: :: The client opens with a SYN and its starting sequence number.
client((Client)) ->|1 SYN seq=x| server[Server|server]
step: :: The server agrees and sends its own sequence number back.
server -.->|2 SYN-ACK seq=y ack=x+1| client
step: :: The client confirms. Both sides now agree on sequence numbers.
client ->|3 ACK ack=y+1| server
step: :: The connection is established and data can flow.
server -> est(Established|cache)
client ->|data| server
note: Three messages, then data flows`,
}
const auditCompiled = {}
for (const [name, dsl] of Object.entries(AUDIT)) {
  const c = DSL.compile(dsl); auditCompiled[name] = c
  geomOk('audit ' + name, c) // incl. label-in-box + label-vs-label verifier
  readableAt443('audit ' + name, c)
  const oz = overviewZoom(c)
  check('audit ' + name + ': overview fits WHOLE diagram in chrome insets (zoom ' + oz.toFixed(2) + ' >= 0.1)',
    oz >= 0.1 && oz <= 1.1)
  const labels = c.all.filter((e) => e.customData?.slLabelFor)
  check('audit ' + name + ': edge labels >=20px scene (10px effective at 0.5 step floor), no words dropped',
    labels.every((e) => e.fontSize >= 20 && !e.text.includes('…')))
}
{ // B1: adjacent returns are near-side parallel shafts, distinct ports
  const c = auditCompiled.consistency, leader = byId(c, 'leader')
  const acks = edgesOf(c).filter((e) => e.customData.slClass === 'return')
  check('audit consistency: 3 ack returns enter leader RIGHT face from follower LEFT faces, distinct ports',
    acks.length === 3 && acks.every((e) => {
      const pts = e.points.map((p) => [e.x + p[0], e.y + p[1]])
      return pts[pts.length - 1][0] === leader.x + leader.width &&
        pts[0][0] === byId(c, e.start.id).x
    }) && new Set(acks.map((e) => e.y + e.points[e.points.length - 1][1])).size === 3)
  check('audit consistency: identical replicate/ack labels deduped to one each',
    c.all.filter((e) => e.text?.startsWith('replicate')).length === 1 &&
    c.all.filter((e) => e.text === 'ack').length === 1)
}
{ // B1 tb: recursion unwind is a straight parallel shaft per gap
  const c = auditCompiled.recursion
  const rets = edgesOf(c).filter((e) => e.customData.slClass === 'return')
  check('audit recursion: returns straight, offset from call shafts, enter target bottom face',
    rets.length === 3 && rets.every((e) => e.customData.slRoute === 'straight' &&
      e.y + e.points[e.points.length - 1][1] === byId(c, e.end.id).y + byId(c, e.end.id).height))
}
{ // B3: TCP parallel arrows: 4 shafts between client/server, >=24 apart
  const c = auditCompiled.tcp
  const shafts = edgesOf(c).filter((e) =>
    [e.start.id, e.end.id].sort().join() === 'client,server')
    .map((e) => e.y + e.points[0][1]).sort((a, b) => a - b)
  check('audit tcp: 4 parallel shafts, ports >=24 scene px apart (was ~14 = 7px on screen)',
    shafts.length === 4 && shafts.every((y, i) => i === 0 || y - shafts[i - 1] >= 24),
    shafts.join(','))
  check('audit tcp: overview zoom below 0.5 allowed and still whole (urlshortener)',
    overviewZoom(auditCompiled.urlshortener) < 0.5 && overviewZoom(auditCompiled.urlshortener) >= 0.1)
}
{ // B2: verifier blocks label-in-box / label-vs-label (negative control)
  const bad = { all: [
    { id: 'a', type: 'rectangle', x: 0, y: 0, width: 100, height: 80 },
    { id: 'e1-label', type: 'text', x: 10, y: 10, width: 60, height: 24, fontSize: 20, customData: { slLabelFor: 'e1' } },
    { id: 'e2-label', type: 'text', x: 200, y: 10, width: 60, height: 24, fontSize: 20, customData: { slLabelFor: 'e2' } },
    { id: 'e3-label', type: 'text', x: 220, y: 14, width: 60, height: 24, fontSize: 16, customData: { slLabelFor: 'e3' } },
  ] }
  const v = DSL.verifyGeometry(bad)
  check('verifier negative control: label-in-box, label-vs-label, small font all flagged',
    !v.ok && v.issues.some((i) => i.includes('inside box')) &&
    v.issues.some((i) => i.includes('labels overlap')) &&
    v.issues.some((i) => i.includes('font below')))
}

// census doc: 32 rows written out (nothing omitted silently)
const harness = readFileSync(join(root, 'archive/previous-website-2026-12-24/brain/KIRO-HARNESS.md'), 'utf8')
const census = harness.slice(harness.indexOf('### 5.1'), harness.indexOf('## 6.'))
const rows = [...census.matchAll(/^\| (\d+) \|/gm)].map((m) => +m[1])
check('census S5.1: all 32 tools written out in order',
  rows.length === 32 && rows.every((n, i) => n === i + 1), rows.join(','))


// ---- gap-fix B regressions (live defects after 1089215d) ----
{ // TCP bundled in one step: split per message, narration in order
  const c = DSL.compile(`title: TCP Three-Way Handshake
step: :: Step 1/3 SYN opens it. SYN-ACK answers with its sequence. ACK confirms both sides.
client((Client)) ->|1 SYN seq=x| server[Server|server]
server -.->|2 SYN-ACK seq=y ack=x+1| client
client ->|3 ACK ack=y+1| server
step: :: Established, data flows.
client ->|data| server
note: Takeaway: three messages synchronise sequence numbers before any data flows, so both sides can detect lost segments and put them back in order every time`)
  geomOk('gap tcp split', c)
  check('gap tcp: one reveal per message, no early SYN-ACK/ACK, narration matches',
    c.steps.length === 4 &&
    c.steps[0].ids.some((id) => id.includes('e1_')) && !c.steps[0].ids.some((id) => id.includes('e2_') || id.includes('e3_')) &&
    c.steps[1].ids.some((id) => id.includes('e2_')) && c.steps[1].narration.includes('SYN-ACK') &&
    c.steps[2].ids.some((id) => id.includes('e3_')) && c.steps[2].narration.includes('ACK confirms'))
  check('gap tcp: narration carries no duplicate Step x/y numbering',
    c.steps.every((st) => !/^step\s*\d/i.test(st.narration)))
  const note = c.all.find((e) => e.customData?.slSticky)
  check('gap takeaway: sticky note full text, no ellipsis truncation, >=20px',
    note && !note.label.text.includes('…') && note.label.text.includes('every time') && note.label.fontSize >= 20)
  const labels = c.all.filter((e) => e.customData?.slLabelFor)
  check('gap tcp: edge labels >=22px scene (11px at 0.5 step floor), words intact',
    labels.length >= 2 && labels.every((e) => e.fontSize >= 22 && !e.text.includes('…')))
  readableAt443('gap tcp split', c)
}
{ // intro/title-only step must not shift captions off their drawing
  const c = DSL.compile(`title: Intro Topic
step: :: First the idea in words.
step: :: Step 2: Now the SYN arrow.
a[A] ->|SYN| b[B]`)
  check('gap caption: narration-only step merged, caption aligns with elements',
    c.steps.length === 1 && c.steps[0].narration.includes('First the idea') &&
    c.steps[0].narration.includes('Now the SYN') && c.steps[0].ids.includes('a'))
}
{ // endpoint declared later: box pulled earlier, arrow not delayed
  const c = DSL.compile(`step: :: SYN goes to the server.
client((Client)) ->|SYN| server
step: :: The server is the listener.
server[Server|server]`)
  const synStep = c.steps.findIndex((s) => s.ids.some((id) => id.includes('e1_')))
  const srvStep = c.steps.findIndex((s) => s.ids.includes('server'))
  check('gap reveal: arrow in its narrated step, endpoint box pulled with it',
    synStep === 0 && srvStep === 0)
}
{ // <lesson>/<draw> XML drift: extracted, never leaked in prose
  const ex = DSL.extract('Here you go. <lesson>title: T\na[A] -> b[B]</lesson> Check: why?')
  check('gap lesson-tag: <lesson> DSL extracted as block, prose clean',
    ex.blocks.length === 1 && !ex.prose.includes('<lesson') && !ex.prose.includes('a[A]'))
  const stream = DSL.extract('Drawing now <lesson>title: T\na[A] ->')
  check('gap lesson-tag streaming: unterminated <lesson> pending + hidden from prose',
    stream.pending === true && stream.prose === 'Drawing now')
  const stray = DSL.extract('Done </lesson> ok')
  check('gap lesson-tag: stray closing tag stripped', !stray.prose.includes('lesson'))
}
{ // pair labels kept (ACK both ways), fan labels still deduped
  const c = DSL.compile('a[A] ->|ack| b[B]\nb -.->|ack| a')
  check('gap labels: identical pair labels both kept',
    c.all.filter((e) => e.text === 'ack' || e.label?.text === 'ack').length === 2)
}
{ // bounds include arrow points + frame name (right/top clipping)
  const c = DSL.compile('a[A] -> b[B]\nb -.->|back| a\nframe ch[Chapter] {a, b}')
  check('gap bounds: whole-diagram bounds cover every skeleton + frame name',
    c.all.every((e) => e.x >= c.bounds.x1 - 1 && e.y >= c.bounds.y1 - 1 &&
      e.x + e.width <= c.bounds.x2 + 1 && e.y + e.height <= c.bounds.y2 + 1) &&
    c.bounds.y1 < byId(c, 'ch').y)
}
{ // boardpage player/camera source regressions (no browser in unit suite)
  const bp = readFileSync(join(root, 'public/study/boardpage.js'), 'utf8')
  check('gap player: step count never Step 0, prev disabled at step 1',
    bp.includes('Math.max(1, S.step + 1)') && bp.includes('disabled = S.step <= 0'))
  check('gap nav: deletions need live->missing transition + appending guard',
    bp.includes('S.liveIdsPrev') && bp.includes('S.appending'))
  check('gap camera: zoom never clamped up past fit (no right crop)',
    bp.includes('A.fit(els,v,{maxZoom:1.1,minZoom:.1})') && bp.includes('Target larger than minimum zoom permits'))
  check('gap streaming: stripMarkers removes <lesson> blocks',
    bp.includes('(?:draw|lesson)'))
}

{ // label anchoring: SYN-ACK/Timeout/Window/cwnd stay on their shafts
  const c = DSL.compile(`title: TCP Three-Way Handshake
step: :: The client opens.
client((Client)) ->|1 SYN seq=x| server[Server|server]
server -.->|2 SYN-ACK seq=y ack=x+1| client
client ->|3 ACK ack=y+1| server
step: :: Congestion.
client ->|Window grows: cwnd doubles| server
server -.->|Timeout: window halves, cwnd resets| client
client ->|data| server
server -> est(Established|cache)`)
  const labs = c.all.filter((e) => e.customData?.slLabelFor)
  const anchored = labs.every((lab) => {
    const own = byId(c, lab.customData.slLabelFor)
    const cy = lab.y + lab.height / 2
    return Math.abs(cy - own.y) <= lab.height / 2 + 12 &&
      lab.x >= byId(c, 'client').x + byId(c, 'client').width - 24 &&
      lab.x + lab.width <= byId(c, 'server').x + 24
  })
  check('label anchoring: SYN-ACK/ACK/Window/Timeout labels beside own shaft, in channel', anchored && labs.length >= 5)
  check('label anchoring: Timeout/cwnd wraps <=2 lines, no overlap (verifier)',
    labs.every((e) => e.text.split('\n').length <= 2) && DSL.verifyGeometry(c).ok)
  const neg = DSL.verifyGeometry({ all: [
    { id: 'e1', type: 'arrow', x: 0, y: 0, width: 100, height: 0, points: [[0, 0], [100, 0]] },
    { id: 'e1-label', type: 'text', x: 0, y: 300, width: 80, height: 30, fontSize: 22, customData: { slLabelFor: 'e1' } },
  ] })
  check('label anchoring: verifier flags detached label (negative control)',
    neg.issues.some((i) => i.includes('detached')))
}

// ---- long-topic WhatsApp fixtures (2026-12-22 live test, fault 8:
// title clipped, duplicate "Split" labels; many-node chapters) ----
const WA_ARCH = `title: WhatsApp Architecture - Two Billion Users
step: :: Clients connect.
frame conn[Connection Layer] {user, lb, gw, chat}
user((Users)) ->|connect| lb[Load Balancer|service]
lb ->|route| gw[Gateway|service]
gw ->|session| chat[Chat Server|service]
step: :: Messages are stored and queued.
frame msg[Messaging Core] {router, queue, store, shard}
chat ->|send message| router[Message Router|service]
router ->|Split| shard[Shard Router|service]
router ->|enqueue offline| queue[Offline Queue|queue]
shard ->|write| store[(Message Store)]
step: :: Media, presence and push.
frame extra[Media Presence Push] {media, cdn, presence, push}
chat ->|upload media| media[Media Service|service]
media ->|serve| cdn[CDN|cache]
chat ->|online status| presence[Presence|cache]
queue ->|notify| push[Push Service|service]
step: :: Delivery back.
store -.->|deliver| chat
push -.->|wake phone| user
note: Shard by phone number, keep hot shards balanced`
{
  const c = DSL.compile(WA_ARCH)
  geomOk('whatsapp architecture (13 nodes, 3 chapters)', c)
  readableAt443('whatsapp architecture', c)
  check('whatsapp: overview bounds include title + chapter names, whole diagram fits insets',
    c.overviewBounds === c.bounds && c.titleBounds &&
    c.titleBounds.x1 >= c.bounds.x1 && c.titleBounds.y1 >= c.bounds.y1 &&
    c.titleBounds.x2 <= c.bounds.x2 && c.titleBounds.y2 <= c.bounds.y2 &&
    c.all.filter((e) => e.type === 'frame').every((f) =>
      f.y - 30 >= c.bounds.y1 - 1 &&
      f.x + Math.ceil(DSL.measure(f.name, 16)) + 16 <= c.bounds.x2 + 1 &&
      Math.ceil(DSL.measure(f.name, 16)) + 16 <= f.width + 2) &&
    overviewZoom(c) >= 0.1, 'overviewZoom=' + overviewZoom(c).toFixed(3) +
      ' bounds=' + JSON.stringify(c.bounds))
  check('whatsapp: bounds are the true point union (no x+width overshoot on leftward lanes)',
    c.all.every((e) => { const r = elementRect(e)
      return r.x1 >= c.bounds.x1 - 1 && r.y1 >= c.bounds.y1 - 1 &&
             r.x2 <= c.bounds.x2 + 1 && r.y2 <= c.bounds.y2 + 1 }) &&
    c.bounds.x2 - c.bounds.x1 < 2800,
    'width=' + Math.round(c.bounds.x2 - c.bounds.x1))
  check('whatsapp: chapter edges cross no box, labels anchored (verifier incl. duplicates/titles)',
    DSL.verifyGeometry(c).ok, DSL.verifyGeometry(c).issues.join('; '))
  check('whatsapp: "Split" written once, no duplicate node/edge labels',
    c.all.filter((e) => (e.text || e.label?.text || '').replace(/\n/g, ' ') === 'Split').length === 1)
}
{ // duplicate Split: same-label nodes merge, fan labels shown once
  const c = DSL.compile(`title: WhatsApp Sharding
step: :: Split users across shards by phone number.
users((Users)) -> s1[Split|service]
users -> s2[Split|service]
s1 ->|Split| shardA[Shard A|db]
s2 ->|Split| shardB[Shard B|db]
s1 ->|Split| shardA
step: :: Each shard owns a phone-number range.
s1 -> shardC[Shard C|db]
s1 -> shardD[Shard D|db]`)
  geomOk('whatsapp sharding duplicate Split', c)
  check('duplicate Split: nodes merged to one, edge labels deduped, shards kept distinct',
    nodesOf(c).filter((e) => e.label?.text === 'Split').length === 1 &&
    !byId(c, 's2') && ['shardA', 'shardB', 'shardC', 'shardD'].every((id) => byId(c, id)) &&
    c.all.filter((e) => (e.text || e.label?.text || '') === 'Split').length === 1 &&
    c.warnings.some((w) => /duplicate node label 'Split'/.test(w)) &&
    c.warnings.some((w) => /duplicate edge/.test(w)),
    c.warnings.join('; '))
  const fan2 = DSL.compile('gw[Gateway|service] ->|Split| a[Shard A|db]\ngw ->|Split| b[Shard B|db]')
  check('duplicate Split: fan of two labels the first shaft only',
    fan2.all.filter((e) => (e.text || e.label?.text || '') === 'Split').length === 1 &&
    DSL.verifyGeometry(fan2).ok)
  const replicas = DSL.compile('lb[LB|service] -> s1[Server 1|server]\nlb -> s2[Server 2|server]\nlb -> s3[Server 3|server]')
  check('duplicate dedupe: numbered replicas are not merged',
    ['s1', 's2', 's3'].every((id) => byId(replicas, id)) && DSL.verifyGeometry(replicas).ok)
}
{ // long title + long chapter names: wrapped, never ellipsised/clipped
  const c = DSL.compile(`title: WhatsApp at Two Billion Users - Complete System Design Architecture
step: :: Connection and presence first.
frame conn[Chapter 1 - Connection and Presence Layer] {user, gw}
user((Users)) ->|connect| gw[Gateway|service]
step: :: Then storage and sharding.
frame store[Chapter 2 - Storage, Sharding and Hot Shards] {queue, db}
queue[Offline Queue|queue] ->|write| db[(Message Store)]
gw -> queue`)
  geomOk('whatsapp long title + chapter names', c)
  const title = byId(c, 'sl-title')
  check('long title: full text wrapped (no ellipsis), inside overview bounds, phone-readable width',
    title && !title.text.includes('…') &&
    title.text.replace(/\n/g, ' ') ===
      'WhatsApp at Two Billion Users - Complete System Design Architecture' &&
    title.width <= 648 && c.titleBounds.x2 <= c.bounds.x2 && c.titleBounds.y1 >= c.bounds.y1)
  check('long chapter names: fit their frames, clear of the diagram title, inside bounds',
    c.all.filter((e) => e.type === 'frame').every((f) =>
      Math.ceil(DSL.measure(f.name, 16)) + 16 <= f.width + 2 &&
      f.y - 30 >= title.y + title.height &&
      f.y - 30 >= c.bounds.y1 - 1))
  readableAt443('whatsapp long title + chapter names', c)
}
{ // verifier negative controls: duplicates + title out of bounds
  const dupNodes = DSL.verifyGeometry({ all: [
    { id: 's1', type: 'rectangle', x: 0, y: 0, width: 112, height: 76, label: { text: 'Split' } },
    { id: 's2', type: 'rectangle', x: 0, y: 128, width: 112, height: 76, label: { text: 'split' } },
  ] })
  check('verifier flags duplicate node labels',
    dupNodes.issues.some((i) => i.includes('duplicate node label')))
  const dupEdges = DSL.verifyGeometry({ all: [
    { id: 'gw', type: 'rectangle', x: 0, y: 0, width: 112, height: 76, label: { text: 'Gateway' } },
    { id: 'a', type: 'rectangle', x: 320, y: 0, width: 112, height: 76, label: { text: 'Shard A' } },
    { id: 'b', type: 'rectangle', x: 320, y: 160, width: 112, height: 76, label: { text: 'Shard B' } },
    { id: 'e1', type: 'arrow', x: 112, y: 38, width: 208, height: 0, points: [[0, 0], [208, 0]], start: { id: 'gw' }, end: { id: 'a' } },
    { id: 'e2', type: 'arrow', x: 112, y: 50, width: 208, height: 148, points: [[0, 0], [208, 148]], start: { id: 'gw' }, end: { id: 'b' } },
    { id: 'e1-label', type: 'text', x: 180, y: 8, width: 54, height: 36, fontSize: 22, text: 'Split', customData: { slLabelFor: 'e1' } },
    { id: 'e2-label', type: 'text', x: 180, y: 96, width: 54, height: 36, fontSize: 22, text: 'Split', customData: { slLabelFor: 'e2' } },
  ] })
  check('verifier flags duplicate fan edge labels',
    dupEdges.issues.some((i) => i.includes('duplicate edge label')),
    dupEdges.issues.join('; '))
  const titleOob = DSL.verifyGeometry({
    bounds: { x1: 0, y1: 130, x2: 400, y2: 600 },
    all: [
      { id: 'sl-title', type: 'text', x: 56, y: 36, width: 420, height: 34,
        text: 'WhatsApp Architecture', fontSize: 26, customData: { slTitle: true } },
      { id: 'ch', type: 'frame', x: 26, y: 150, width: 200, height: 200,
        name: 'Chapter 1 - Connection and Presence Layer', customData: { slMembers: [] } },
    ] })
  check('verifier flags title out of bounds + clipped/out-of-bounds frame title',
    titleOob.issues.some((i) => i.includes('title out of bounds')) &&
    titleOob.issues.some((i) => i.includes('frame title clipped')) &&
    titleOob.issues.some((i) => i.includes('frame title out of bounds')),
    titleOob.issues.join('; '))
}

// Fix-long2 B: raw DSL/marker leaks never render as prose/captions.
{
  const leak = 'Step [Recap]{a, b} objectives ]]'
  check('scrub: Step [Recap]{...} objectives ]] removed whole',
    DSL.scrubLeaks(leak) === '', JSON.stringify(DSL.scrubLeaks(leak)))
  check('scrub: leak line dropped, real prose + Check kept',
    DSL.scrubLeaks('Here is the idea.\n' + leak + '\nCheck: why?') ===
      'Here is the idea.\nCheck: why?')
  check('scrub: bare DSL lines removed',
    DSL.scrubLeaks('title: Foo\nstep: :: Draw it\nuser((Users|client)) -> lb[Load Balancer|service]') === '')
  check('scrub: frame/member fragment + stray ]] removed',
    DSL.scrubLeaks('frame recap[Recap] {a, b}\nReal sentence here. objectives ]]') ===
      'Real sentence here.')
  check('scrub: markers + streaming tail removed',
    DSL.scrubLeaks('[[web: search]] Hello there friend.') === 'Hello there friend.' &&
    DSL.scrubLeaks('Partial marker [[les') === '' &&
    DSL.scrubLeaks('Streaming [[draw]] title: X') === '')
  check('scrub: legit prose survives (Step 1:, Note:, links, A -> B)',
    DSL.scrubLeaks('Step 1: First do X. Note: remember Y.') ===
      'Step 1: First do X. Note: remember Y.' &&
    DSL.scrubLeaks('See [the docs](https://example.com) and A -> B means flow.') ===
      'See the docs and A -> B means flow.')
  const ex = DSL.extract('Intro sentence here.\n[[draw]]\ntitle: T\nstep: :: Cap one.\na[A|service] -> b[B|db]\n[[/draw]]\n' + leak)
  check('extract: prose scrubbed, draw block kept',
    ex.prose === 'Intro sentence here.' && ex.blocks.length === 1, JSON.stringify(ex))
  const c = DSL.compile('title: [Recap]{a,b}\nstep: :: ' + leak + '\na[A|service]\nstep: :: Real caption here.\na -> b[B|db]')
  check('compile: title unwrapped, leaked narration scrubbed, real caption kept',
    c.title === 'Recap' && !/Recap\]|objectives|\]\]/.test(c.steps.map((x) => x.narration).join(' ')) &&
    c.steps.some((x) => x.narration.includes('Real caption')),
    JSON.stringify({ t: c.title, n: c.steps.map((x) => x.narration) }))
}

// Fix-long3 B: markdown/LaTeX renders as clean plain words everywhere.
{
  const plain = (t) => DSL.scrubLeaks(t)
  check('plain: bold/italic/code/heading/bullet scrubbed',
    plain('## Estimation\n- **Users** are *many*, use `DAU` first') ===
      'Estimation\n\u2022 Users are many, use DAU first',
    JSON.stringify(plain('## Estimation\n- **Users** are *many*, use `DAU` first')))
  check('plain: $$ frac/times -> plain arithmetic',
    plain('$$\\frac{2B}{86400} \\times 3$$') === '2B/86400 \u00d7 3',
    JSON.stringify(plain('$$\\frac{2B}{86400} \\times 3$$')))
  check('plain: inline math, subscript, sqrt, le',
    plain('QPS = $\\frac{users}{86400}$, $x_{max}$ and $\\sqrt{16} \\le 4$') ===
      'QPS = users/86400, x_max and sqrt(16) \u2264 4',
    JSON.stringify(plain('QPS = $\\frac{users}{86400}$, $x_{max}$ and $\\sqrt{16} \\le 4$')))
  check('plain: bare frac + nested frac + text unwrap',
    plain('\\frac{\\frac{a}{b}}{c} \\text{per day}') === 'a/b/c per day',
    JSON.stringify(plain('\\frac{\\frac{a}{b}}{c} \\text{per day}')))
  check('plain: prices, snake_case, multiplication survive',
    plain('price $5 and $10, snake_case, a * b') ===
      'price $5 and $10, snake_case, a * b')
  check('plain: table row plain, rule dropped',
    plain('| Part | Count |\n|---|---|\n| **Shards** | 64 |') ===
      'Part \u00b7 Count\nShards \u00b7 64',
    JSON.stringify(plain('| Part | Count |\n|---|---|\n| **Shards** | 64 |')))
  const c = DSL.compile('title: **Estimation** $$x$$\nstep: :: **Cap** $\\frac{a}{b}$ now.\na[**Box** $x_{1}$|service] -> b[B|db]')
  const labels = c.all.map((e) => (e.label && e.label.text) || e.text || '').join(' ')
  check('plain: compile title/caption/labels scrubbed, no raw markdown/LaTeX',
    c.title === 'Estimation x' && !/\*\*|\$\$|\\frac/.test(
      c.title + ' ' + c.steps.map((x) => x.narration).join(' ') + ' ' + labels),
    JSON.stringify({ t: c.title, n: c.steps.map((x) => x.narration), labels }))
  check('plain: extract prose scrubbed',
    DSL.extract('**Intro** $$\\frac{a}{b}$$').prose === 'Intro a/b')
}


// Fix-long4 B: Instagram long-topic mechanics (boardpage source regressions;
// behaviour is exercised end-to-end in the 443px harness).
{
  const bp = readFileSync(join(root, 'public/study/boardpage.js'), 'utf8')
  check('long4 check-answer: colon/list answer consumed by gate, never re-parsed as outline',
    bp.includes('looksLikeOutline') && bp.includes('isAnswerLike(q)') &&
    !bp.includes('&& !parseAgenda(parseSlash(q).rest || q)'))
  check('long4 outline: active agenda replaced only by explicit long-topic ask, never while gated',
    bp.includes('isExplicitLongTopic(pre.rest || q)') &&
    bp.includes('S.agenda.awaitingCheck != null || S.agenda.stoppedAt'))
  check('long4 outline: dedupe/normalise + index remap on parse/persist/restore',
    bp.includes('function agendaKey') && bp.includes('byKey[key]') &&
    bp.includes('indexMap') && bp.includes('cleanAgenda(S.agenda, remap)') &&
    bp.includes('remapBoardChapter'))
  check('long4 progress: resume/next is first not-done, current normalised to it',
    bp.includes('function agendaNextIndex') &&
    bp.includes('it.status = i === nextIdx ? "current" : "todo"'))
  check('long4 stop-after: cleared only by Clear/Resume beyond, answer recorded while stopped',
    (bp.match(/\.stopAfter = null/g) || []).length === 1 &&
    bp.includes('explicit: the ONLY resume that clears stopAfter') &&
    bp.includes('forChapter: concept ? gateCh : final ? gateCh : gateCh + 1'))
  check('long4 exactly-once: done chapter never re-sent, success idempotent',
    bp.includes('ctx._chapterDone') &&
    bp.includes('a.items[i].status === "done"') &&
    bp.includes('localIdx < limit'))
  check('long4 stream: partial chapter retries same chapter, never marked done',
    bp.includes('got.errors.length && ctx.repaired') &&
    bp.includes('scheduleChapterRetry(ctx, { _status: 502, error: "empty" }, "incomplete")') &&
    bp.includes('ctx.continuation || ctx.checkGrade'))
  check('long4 persist: checkFeedback/lastAsk additive, sanitised on restore',
    bp.includes('cleanCheckFeedback(saved.checkFeedback, S.agenda)') &&
    bp.includes('cleanLastAsk(saved.lastAsk, S.agenda)'))
}

// Fix-long5 B: Uber long-topic faults (boardpage/boardpage.css source
// regressions; behaviour exercised end-to-end in the 443px harness).
{
  const bp = readFileSync(join(root, 'public/study/boardpage.js'), 'utf8')
  const css = readFileSync(join(root, 'public/study/boardpage.css'), 'utf8')
  check('long5 stop-parse: prompt stop/pause after chapter N (digits+words) sets stopAfter',
    bp.includes('function parseStopAfter') && bp.includes('NUM_WORDS') &&
    bp.includes('stopAfter: stopAfter && stopAfter < items.length ? stopAfter : null') &&
    bp.includes('stripStopClause(q)'))
  check('long5 labels: instruction clauses stripped on parse/persist/restore',
    bp.includes('function stripInstructionClause') &&
    bp.includes('stripInstructionClause(\n      stripMarkers(label') &&
    bp.includes('topic: stripInstructionClause(stripMarkers(topic))'))
  check('long5 dots: own full-width row, no clipping caps, visible minimised',
    css.includes('.bd-dots { flex: 1 1 100%; order: 9') &&
    css.includes('.bd-player.is-min .bd-dots { display: inline-flex; }') &&
    bp.includes('aria-current=\"step\"'))
  check('long5 feedback: every Check answer graded at once incl stopped/final',
    bp.includes('function gradeCheckAnswer') &&
    bp.includes('Check feedback: ') && !bp.includes('Check feedback (chapter ') &&
    bp.includes('pendCh') && bp.includes('finishCheckGrade(ctx, "", true); // Partial prose') && !bp.includes('finishCheckGrade(ctx, gprose, !gprose)'))
  check('long5 check-mismatch: check tied to chapter, stale replaced, last Check wins',
    bp.includes('checkChapter: checkChapter, checkQ: checkQ') &&
    bp.includes('function checkQFor') && !bp.includes('lastCheckQ') &&
    bp.includes('the LAST Check: is this chapter'))
  // N3 intentional contract change: progress paints+persists in
  // chapterSuccess, but chapterSuccess now runs only after the host
  // verifies the actual canvas (pending commit), not on model response.
  check('long5 progress: done paints+persists after host verify, bar has no lag transition',
    bp.includes('ctx.onHostVerified = function () { chapterSuccess(ctx, true)') &&
    bp.includes('paintAgenda(); paintPlayer(); saveNow();') &&
    css.includes('.bd-agenda__bar i { transition: none; }'))
  check('long5 page-tag: [[page...]] stripped at render/history/stream/compile',
    bp.includes('function stripPageTags') &&
    bp.includes('extract(stripPageTags(text))') &&
    bp.includes('t = stripPageTags(t);'))
  check('long5 stopped copy: one friendly paused banner, done/next/Resume beyond',
    bp.includes('function stoppedCopy') &&
    bp.includes('Paused here after chapter ') &&
    !bp.includes('Stopped after chapter'))
  check('long5 retry noise: silent auto-retry/repair, no retry toasts or counts',
    bp.includes('Still working on chapter ') &&
    !bp.includes('>Auto-retry') && !bp.includes('hiccup') &&
    !bp.includes('Fixing the drawing'))
  check('long5 simple-deep: labelled sections every chapter + caption label',
    bp.includes('Simple first:') && bp.includes('bd-sec') &&
    bp.includes('concept 1 Simple first, later'))
}

// UI3 tools: every Excalidraw tool by need compiles (frame/section,
// rectangle, diamond, ellipse, arrow, line, freedraw sketch, text,
// sticky, eraser, laser, lasso); plain topic forces none of them.
{
  const c = DSL.compile([
    'title: Tools', 'step: :: Start',
    'user((Users)); api[API|service]; ok{Cache hit?}; db[DB|db]',
    'user -> api; api -> ok; ok ->|yes| db; api -- db',
    'frame zone[Backend] {api, db}',
    'step: :: Emphasis',
    'note: Remember TTL', 'text cap[Figure 1]', 'sketch curve[Growth curve]',
    'laser: api', 'lasso: api, db', 'erase: cap'
  ].join('\n'))
  const types = new Set(c.all.map((e) => e.type))
  check('tools: frame/rectangle/diamond/ellipse/arrow/line/text/freedraw compile',
    ['frame', 'rectangle', 'diamond', 'ellipse', 'arrow', 'line', 'text', 'freedraw'].every((t) => types.has(t)),
    [...types].join(','))
  check('tools: sticky is note rectangle, sketch has freedraw points + label',
    byId(c, 'note1') && byId(c, 'note1').customData.slSticky &&
    byId(c, 'curve').points.length > 10 && !!byId(c, 'curve-label'))
  const acts = c.steps.flatMap((s) => s.actions.map((a) => a.type + ':' + a.ids.join(',')))
  check('tools: laser/lasso/erase actions with ids',
    acts.includes('laser:api') && acts.includes('lasso:api,db') && acts.includes('erase:cap'), acts.join(' '))
  check('tools: zero errors', c.errors.length === 0, c.errors.join('; '))
  const plain = DSL.compile('title: P\nstep: :: a\na[A] -> b[B]')
  check('tools: plain topic forces no frame/sketch/actions',
    !plain.all.some((e) => e.type === 'frame' || e.type === 'freedraw') &&
    plain.steps.every((s) => !s.actions.length))
  const bp = readFileSync(join(root, 'public/study/boardpage.js'), 'utf8')
  check('tools: host eraser deletes + lasso selects (real scene ops)',
    bp.includes('function eraseIds') && bp.includes('function lassoIds') &&
    bp.includes('selectedElementIds: sel') && bp.includes('teacherErased'))
}

// Fix-loop: label breaks, sizing, exact ids, compact scene, boardpage contract
{
  const c = DSL.compile('title: T\nstep: :: One\n' + 'a[Load\\nBalancer] -> b[Cache<br>Store]')
  const labels = c.all.map((e) => e.text || (e.label && e.label.text) || '').join('|')
  check('fixloop label: literal \\n and <br> preserve words + break',
    labels.includes('Load\nBalancer') && labels.includes('Cache\nStore'), labels)
  const c2 = DSL.compile('title: T\nstep: :: One\na[First Line Second Line Third Line Fourth Line Fifth Line Sixth] -> b[B]')
  check('fixloop label: long label rewraps/grows, no ellipsis, geometry fits',
    !c2.all.some((e) => ((e.text || (e.label && e.label.text) || '')).includes('…')) && DSL.verifyGeometry(c2).ok)
  const c3 = DSL.compile('title: T\nstep: :: Sketch\nsketch curve[One\\nTwo\\nThree]')
  const lab = c3.all.find((e) => e.type === 'text' && (e.text || '').includes('Two'))
  check('fixloop freedraw: companion label height grows with lines',
    !!lab && lab.height >= 78, lab && String(lab.height))
  const c4 = DSL.compile('title: T\nstep: :: Pic\nimage img[Architecture Overview Diagram] -> b[B]')
  check('fixloop image: prefix measured once, never doubled',
    c4.all.filter((e) => ((e.text || (e.label && e.label.text) || '')).includes('Image:')).length === 1 &&
    !c4.all.some((e) => ((e.text || (e.label && e.label.text) || '')).includes('Image: Image:')))
  const dup = DSL.compile(['title: T', 'step: :: One', 'a[Split] -> b[Left]', 'c[Split] -> d[Right]',
    'step: :: Mark', 'highlight: c'].join('\n'))
  check('fixloop exact-id: merged-away duplicate id is unknown, never substituted',
    dup.errors.some((e) => /unknown id 'c'/.test(e)), dup.errors.join(';'))
  const scene = DSL.summarizeScene(c.all)
  check('fixloop scene: compact ids/labels/links summary',
    /ids:/.test(scene) && /links:/.test(scene) && scene.length <= 1400, scene.slice(0, 200))
  const bp = readFileSync(join(root, 'public/study/boardpage.js'), 'utf8')
  check('fixloop client: resumable turnState persisted additive + restored',
    bp.includes('function cleanTurnState') && bp.includes('turnState: cleanTurnState(S.turnState)') &&
    bp.includes('pendingQuestion') && bp.includes('boardIds'))
  check('adaptive teacher: grade feedback leaves drawing and follow-up to model',
    bp.includes('function gradeCheckAnswer') && bp.includes('Ask a follow-up only if helpful') &&
    !bp.slice(bp.indexOf('function gradeCheckAnswer'), bp.indexOf('function finishCheckGrade')).includes('exactly ONE drawing action'))
  check('fixloop client: concept wait pauses, ok/next advances one concept',
    bp.includes('conceptWait') && bp.includes('function continueCheck') &&
    bp.includes('conceptIndex'))
  check('fixloop client: stop is immediate, late reply cannot draw',
    bp.includes('S.stopSeq = S.askSeq') && bp.includes('ctx.seq <= (S.stopSeq || 0)') &&
    bp.includes('cancelRetry(); cancelContinue();'))
  // N5 contract: compile errors are honest typed feedback (nothing
  // pretends to execute/inspect); the REAL teachLoop runs in
  // drawLessons over native actions with actual inspection.
  check('fixloop client: board state sent + structured TOOL_RESULT repair, real teachLoop in drawLessons',
    bp.includes('boardState: obsA || boardStateText()') && bp.includes('TOOL_RESULT ') &&
    bp.includes('agent.teachLoop({') &&
    bp.includes('buildDecision(state, lesson') &&
    bp.includes('performTools(nb, decision)') && bp.includes('nb.execute(Object.assign({}, action') &&
      bp.includes('revision !== nb.revision()') &&
    !bp.includes('execute: function (action) { return action; }'))
  check('fixloop client: short request infers goal from board/turn state',
    bp.includes('infer the goal from the board state'))
}

// N0 native whiteboard teacher fixtures (2026-12-23, base 33787f80):
// compiler already keeps board-native explanation/question text (protect
// it); scene observation blindness is pinned for N4.
{
  const c = DSL.compile([
    'title: DNS',
    'step: :: DNS maps names to addresses so the browser can connect.',
    'browser[Browser] ->|name| dns[DNS resolver]',
    'text explain[DNS maps names to addresses so the browser can connect.]',
    'text question[Why does the browser need an IP?]'
  ].join('\n'))
  const explain = byId(c, 'explain'), question = byId(c, 'question')
  check('n0 N5 pass: board-native explanation + question compile as editable text beside diagram',
    c.errors.length === 0 && explain && explain.type === 'text' &&
    /DNS maps names to/.test(explain.text) && explain.text.split(/\s+/).length > 4 &&
    question && question.type === 'text' && /Why does the browser need/.test(question.text) &&
    !!byId(c, 'browser') && !!byId(c, 'dns') && edgesOf(c).length === 1,
    c.errors.join('; '))
  check('n0 N5 pass: explanation/question geometry verifies (no overlap/clip at compile)',
    DSL.verifyGeometry(c).ok, DSL.verifyGeometry(c).issues.join('; '))
  const wrong = c.all.map((e) => e.id === 'explain'
    ? { ...e, text: 'DNS stores all website pages.' } : e)
  check('n0 N4: scene observation reflects standalone explanation text change',
    DSL.summarizeScene(wrong) !== DSL.summarizeScene(c.all) &&
    DSL.summarizeScene(wrong).includes('stores all website pages'))
  const overlapped = c.all.map((e) => e.id === 'dns' ? { ...e, x: 0, y: 0 } : e)
  check('n0 N4: scene observation reflects actual bounds/overlap change',
    DSL.summarizeScene(overlapped) !== DSL.summarizeScene(c.all))
  check('n0 N4 pass: empty scene summarizes empty (no stale skeleton at this layer)',
    DSL.summarizeScene([]) === '')
}


// N2 typed adapter: compiled DSL -> typed decision, exact endpoints/labels,
// unknown/duplicate are typed errors, known ids reused not redeclared.
{
  const c = DSL.compile([
    'title: DNS', 'step: :: DNS maps names to addresses.',
    'browser[Browser] ->|domain name| dns[DNS resolver]',
    'dns -.->|IP address| browser',
    'text question[Why does the browser need an IP?]', 'highlight: dns'
  ].join('\n'))
  const d = DSL.decisionFromCompiled(c, { turnId: 't1', revision: 'r7' })
  const conn = d.decision.actions.filter((a) => a.op === 'connect')
  check('n2 adapter: labeled forward+return edges keep both exact endpoints',
    d.ok && conn.length === 2 && conn[0].payload.from === 'browser' &&
    conn[0].payload.to === 'dns' && conn[0].payload.label === 'domain name' &&
    conn[1].payload.style === 'dashed' &&
    d.decision.actions.every((a) => a.turnId === 't1' && a.expectedRevision === 'r7'),
    JSON.stringify(d.errors))
  const bound = DSL.decisionFromCompiled(c, { knownIds: ['browser', 'dns'] })
  check('n2 adapter: known ids reused by exact id, not redeclared',
    bound.ok && !bound.decision.actions.some((a) => a.op === 'add' &&
      ['browser', 'dns'].includes(a.payload.id)), JSON.stringify(bound.errors))
  const bad = DSL.decisionFromCompiled(
    DSL.compile('step: :: x\na[A]\nhighlight: ghost'), {})
  check('n2 adapter: unknown id is typed error, never substituted',
    !bad.ok && bad.errors.some((e) => e.code === 'unknown_id' && e.id === 'ghost'),
    JSON.stringify(bad.errors))
}

// N3 host contract (boardpage source regressions; behaviour is pinned in
// eval-assist n3 + agentcore fake-clock): pending commits only after host
// verification, wrong grade never advances, Stop invalidates everything,
// session storage is additive beside agenda/turnState.
{
  const bp = readFileSync(join(root, 'public/study/boardpage.js'), 'utf8')
  const draw = bp.slice(bp.indexOf('function drawLessons'), bp.indexOf('function failAsk'))
  const grade = bp.slice(bp.indexOf('function finishCheckGrade'), bp.indexOf('function finishAsk'))
  const stop = bp.slice(bp.indexOf('function stopTurn'), bp.indexOf('function stopAgenda'))
  const reset = bp.slice(bp.indexOf('function resetLesson'), bp.indexOf('function mountBoard'))
  check('n3 host: pending candidate commits only after verifyLessonOnCanvas',
    draw.includes('S.pendingCommit') && draw.includes('verifyLessonOnCanvas(lessons, candidateQ, verifiedVisibleId)') &&
    draw.indexOf('verifyLessonOnCanvas') < draw.indexOf('commitCandidate();') &&
    !draw.includes('setTurnState(chapter ? chapter.label : (first0Title(lessons)),\n      extractCheck'))
  check('n3 host: chapter success deferred to onHostVerified, rejected replies never draw',
    bp.includes('ctx.onHostVerified = function () { chapterSuccess(ctx, true)') &&
    !bp.includes('drawLessons(salv.lessons') &&
    bp.includes('if (!failed) captureEcho(j, ctx)') &&
    bp.includes('error: "incomplete-drawing"') &&
    !bp.includes('That chapter arrived incomplete') &&
    !bp.includes('ctx.noPendingCommit = true; // partial chapter'))
  check('n3 host: wrong/partly/uncertain/failure never increments conceptIndex',
    grade.includes('applyCheckGrade') && grade.includes('gradeFailed') &&
    !grade.includes('a.conceptIndex = (a.conceptIndex || 0) + 1') &&
    grade.includes('a.conceptIndex = S.teacherSession'))
  check('n3 host: duplicate grade reply guarded by answerId + busy',
    bp.includes('function gradeAnswerId') && bp.includes('Already graded') &&
    bp.includes('if (!a || S.busy) return false; // duplicate reply'))
  check('n3 host: Stop invalidates generation/timers/reveal/camera/pulse/abort',
    stop.includes('invalidateTurnWork("stop")') &&
    bp.includes('S.revealSeq++; S._camSeq') && bp.includes('S.appending = false') &&
    bp.includes('S.turnGen===turn&&S.mountGen===mount') && bp.includes('!current()||!svg.isConnected'))
  check('n3 host: reset clears pending/gates (no ghost), pause/resume explicit',
    reset.includes('clearCheckGate(S.agenda); clearConceptGate(S.agenda)') &&
    reset.includes('resetTeacherSession') && bp.includes('function pauseAgenda') &&
    bp.includes('waiting resumes as waiting, no replay/advance'))
  check('n3 host: teacherSession additive in save/chat/restore, camera restored',
    bp.includes('teacherSession: cleanTeacherSession(S.teacherSession)') &&
    bp.includes('migrateTeacherSession({ teacherSession: saved.teacherSession') &&
    bp.includes('applySessionCamera(); // reload') &&
    bp.includes('teacherSession: cleanTeacherSession(S.teacherSession), turnId: qid'))
}


// N4 native scene observation + verified canvas transactions: fake
// Excalidraw API that actually mutates/inspects (append converts labels
// to bound text + bindings, updateScene captures undo snapshots), so a
// no-op or stale-skeleton implementation cannot pass.
{
  const mkFake = (initial = [], opts = {}) => {
    let els = JSON.parse(JSON.stringify(initial))
    const teacherIds = new Set(initial.filter(e=>e.customData?.slOwner==='teacher').map(e=>e.id))
    let app = { width: 1280, height: 720, zoom: { value: 1 },
      scrollX: 0, scrollY: 0, selectedElementIds: {} }
    const calls = { get: 0, append: [], update: [], highlight: [], focus: [], pan: [] }
    const undoStack = []
    const snap = () => undoStack.push(JSON.parse(JSON.stringify(els)))
    const api = {
      getElements: () => { calls.get++; return opts.unreadable ? null : els },
      getAppState: () => app,
      updateScene: (u) => {
        calls.update.push(u.captureUpdate)
        if (u.captureUpdate === 'IMMEDIATELY') snap()
        if (u.elements) els = u.elements
        if (u.appState) Object.assign(app, u.appState)
      },
      appendSkeletons: (skels, o) => {
        calls.append.push([o && o.capture, skels.map((x) => x.id)])
        if (opts.noopAppend) return
        if (o && o.capture === 'immediately') snap()
        for (const sk of skels) {
          teacherIds.add(sk.id)
          const el = { ...JSON.parse(JSON.stringify(sk)), version: 1,
            boundElements: sk.label ? [{ id: sk.id + '-t', type: 'text' }] : null }
          if (sk.start) el.startBinding = { elementId: sk.start.id, focus: 0, gap: 1 }
          if (sk.end) el.endBinding = { elementId: sk.end.id, focus: 0, gap: 1 }
          els.push(el)
          if (sk.label) els.push({ id: sk.id + '-t', type: 'text', x: sk.x, y: sk.y,
            width: 80, height: 20, text: sk.label.text, containerId: sk.id, version: 1 })
          for (const endId of [sk.start && sk.start.id, sk.end && sk.end.id]) {
            const end = els.find((e) => e.id === endId)
            if (end) end.boundElements = [...(end.boundElements || []),
              { id: sk.id, type: sk.type }]
          }
        }
      },
      highlight: (id, kind) => calls.highlight.push([id, kind]),
      focus: (ids) => calls.focus.push(ids),
      pan: (p) => calls.pan.push(p)
    }
    const board = (opts={}) => DSL.createNativeBoard(api,{...opts, trustedSkeleton:true,
      getContext:()=>({...opts.getContext?.(), teacherIds:[...teacherIds]})})
    return { api, calls, undoStack, board, teacherIds,
      els: () => els, live: () => els.filter((e) => !e.isDeleted),
      undo: () => { els = undoStack.pop() || els } }
  }
  const student = [
    { id: 'mine', type: 'rectangle', x: 0, y: 0, width: 120, height: 64, version: 1,
      boundElements: [{ id: 'mine-t', type: 'text' }] },
    { id: 'mine-t', type: 'text', x: 8, y: 8, width: 100, height: 20,
      text: 'My box', containerId: 'mine', version: 1 },
    { id: 'lib1', type: 'ellipse', x: 400, y: 0, width: 80, height: 80, version: 1,
      customData: { slOwner: 'library' } }
  ]
  // Observation: actual ids/text/bounds/bindings/owner/viewport/selection
  {
    const f = mkFake([...student,
      { id: 'gone', type: 'rectangle', x: 0, y: 200, width: 10, height: 10, isDeleted: true },
      { id: 'sl-pulse-1', type: 'rectangle', x: 0, y: 0, width: 130, height: 74,
        customData: { slPulse: 'highlight', slPulseFor: 'mine' } }])
    f.api.getAppState().selectedElementIds = { mine: true }
    const board = f.board({ getContext: () => ({ region: 'dns' }) })
    const obs = board.observe()
    check('n4 observe: actual id/text/bounds/bindings/owner/viewport/selection/region/question',
      obs.elements.length === 2 &&
      obs.elements[0].id === 'mine' && obs.elements[0].text === 'My box' &&
      obs.elements[0].owner === 'student' &&
      obs.elements[0].bounds.join(',') === '0,0,120,64' &&
      obs.elements[0].bindings.includes('mine-t') &&
      obs.elements[1].owner !== 'teacher' &&
      obs.viewport.width === 1280 && obs.viewport.zoom === 1 &&
      obs.selectedIds.join() === 'mine' && obs.region === 'dns' &&
      obs.question === null && /^r/.test(obs.revision),
      JSON.stringify(obs))
    check('n4 observe: deleted + pulse excluded, empty board observes empty',
      !obs.elements.some((e) => e.id === 'gone' || e.id === 'sl-pulse-1') &&
      DSL.observeScene([]).elements.length === 0 &&
      DSL.summarizeScene([]) === '')
    const many = Array.from({ length: 90 }, (_, i) => ({
      id: 'b' + i, type: 'rectangle', x: i * 200, y: 0, width: 100, height: 60,
      customData: { slOwner: 'teacher' } }))
    const capped = DSL.observeScene(many, { focusIds: ['b89'] })
    check('n4 observe: whole-record cap, focus first, explicit omissions',
      capped.elements.length === 80 && capped.elements[0].id === 'b89' &&
      capped.omittedCount === 10 && capped.warnings.some((w) => /omitted/.test(w)))
  }
  // Typed batch: add/connect/annotate, post-inspect, undo, idempotency
  {
    const f = mkFake(student)
    const journal = []
    const board = f.board( { onJournal: (e) => journal.push(e) })
    const rev = board.revision()
    const decision = { kind: 'tool', turnId: 't1', actions: [
      { turnId: 't1', actionId: 'a1', expectedRevision: rev, op: 'add',
        payload: { id: 'browser', label: 'Browser', type: 'rectangle', kind: 'client' } },
      { turnId: 't1', actionId: 'a2', expectedRevision: rev, op: 'add',
        payload: { id: 'dns', label: 'DNS resolver', type: 'rectangle' } },
      { turnId: 't1', actionId: 'a3', expectedRevision: rev, op: 'connect',
        payload: { id: 'query', from: 'browser', to: 'dns', label: 'domain name' } },
      { turnId: 't1', actionId: 'a4', expectedRevision: rev, op: 'annotate',
        payload: { id: 'explain', text: 'DNS maps names to addresses.' } }
    ] }
    const out = board.executeDecision(decision)
    const obs = board.observe()
    check('n4 typed batch: add/connect/annotate applied + post-inspected actual scene',
      out.ok && out.results.every((r) => r.ok && r.observation) &&
      obs.relations.length === 1 && obs.relations[0].from === 'browser' &&
      obs.relations[0].to === 'dns' && obs.relations[0].text === 'domain name' &&
      obs.elements.some((e) => e.id === 'explain' && /maps names/.test(e.text)) &&
      obs.elements.some((e) => e.id === 'mine' && e.owner === 'student') &&
      f.calls.append.length === 1 && f.calls.append[0][0] === 'immediately' &&
      journal.length === 4, JSON.stringify(out.results.map((r) => r.error)))
    const dup = board.execute(decision.actions[0])
    check('n4 idempotent: committed actionId replays as duplicate, no second append',
      dup.ok && dup.duplicate === true && f.calls.append.length === 1 &&
      f.live().filter((e) => e.id === 'browser').length === 1)
    f.undo()
    check('n4 undo: one native undo removes the batch, student/library stay',
      !f.live().some((e) => ['browser', 'dns', 'query', 'explain'].includes(e.id)) &&
      f.live().some((e) => e.id === 'mine') && f.live().some((e) => e.id === 'lib1'))
    const stale = board.execute({ turnId: 't2', actionId: 's1',
      expectedRevision: 'r-stale', op: 'add',
      payload: { id: 'x1', label: 'X', type: 'rectangle' } })
    check('n4 stale revision: typed failure, nothing changed',
      !stale.ok && stale.error.code === 'stale_revision' &&
      !f.live().some((e) => e.id === 'x1'))
    const atomic = board.executeDecision({ kind: 'tool', turnId: 't3', actions: [
      { turnId: 't3', actionId: 'b1', expectedRevision: board.revision(), op: 'add',
        payload: { id: 'ok1', label: 'OK', type: 'rectangle' } },
      { turnId: 't3', actionId: 'b2', expectedRevision: board.revision(), op: 'connect',
        payload: { from: 'ok1', to: 'ghost' } }
    ] })
    check('n4 atomic validation: unknown endpoint blocks whole batch, no substitution',
      !atomic.ok && atomic.results[1].error.code === 'unknown_id' &&
      atomic.results[1].error.id === 'ghost' &&
      !f.live().some((e) => e.id === 'ok1'))
  }
  // Update exact id / erase teacher-owned with dependents / permissions
  {
    const f = mkFake(student)
    const board = f.board( {})
    const rev = board.revision()
    board.executeDecision({ kind: 'tool', turnId: 't1', actions: [
      { turnId: 't1', actionId: 'a1', expectedRevision: rev, op: 'add',
        payload: { id: 'dns', label: 'DNS', type: 'rectangle' } },
      { turnId: 't1', actionId: 'a2', expectedRevision: rev, op: 'connect',
        payload: { id: 'q', from: 'mine', to: 'dns', label: 'name' } },
      { turnId: 't1', actionId: 'a3', expectedRevision: rev, op: 'annotate',
        payload: { id: 'note', text: 'old text' } }
    ] })
    const upd = board.execute({ turnId: 't2', actionId: 'u1',
      expectedRevision: board.revision(), op: 'update',
      payload: { id: 'dns', label: 'DNS resolver' } })
    const updText = board.execute({ turnId: 't2', actionId: 'u2',
      expectedRevision: board.revision(), op: 'update',
      payload: { id: 'note', text: 'new text' } })
    check('n4 update: exact id only (bound label + standalone text), no duplicate',
      upd.ok && updText.ok &&
      f.live().filter((e) => e.id === 'dns').length === 1 &&
      board.observe().elements.find((e) => e.id === 'dns').text === 'DNS resolver' &&
      board.observe().elements.find((e) => e.id === 'note').text === 'new text' &&
      f.calls.update.every((c) => c === 'IMMEDIATELY'))
    const badUpd = board.execute({ turnId: 't2', actionId: 'u3',
      expectedRevision: board.revision(), op: 'update',
      payload: { id: 'ghost', label: 'Nope' } })
    const stuUpd = board.execute({ turnId: 't2', actionId: 'u4',
      expectedRevision: board.revision(), op: 'update',
      payload: { id: 'mine', label: 'Rewritten' } })
    check('n4 update: unknown id + student-owned are typed failures, untouched',
      !badUpd.ok && badUpd.error.code === 'unknown_id' &&
      !stuUpd.ok && stuUpd.error.code === 'permission_required' &&
      board.observe().elements.find((e) => e.id === 'mine').text === 'My box')
    // Owner direction 2026-12-25: no ownership restriction on erase
    // (model could not erase library icons it inserted itself).
    const stuErase = board.execute({ turnId: 't3', actionId: 'e0',
      expectedRevision: board.revision(), op: 'erase', payload: { id: 'lib1' } })
    const clear = board.execute({ turnId: 't3', actionId: 'e0b',
      expectedRevision: board.revision(), op: 'erase', payload: { scope: 'board' } })
    check('n4 erase: exact id free (library/student), clear-all still needs explicit permission',
      stuErase.ok && !f.live().some((e) => e.id === 'lib1') &&
      !clear.ok && clear.error.code === 'permission_required' &&
      f.live().some((e) => e.id === 'mine'))
    const oldRelationRev = board.revision()
    const duplicateRelation = board.execute({turnId:'t3',actionId:'new-q',expectedRevision:oldRelationRev,
      op:'connect',payload:{id:'q',from:'dns',to:'mine',label:'wrong direction'}})
    check('native relation cannot overwrite an existing relation ID', !duplicateRelation.ok &&
      duplicateRelation.error.code === 'duplicate_id' && board.revision() === oldRelationRev)
    const er = board.execute({ turnId: 't3', actionId: 'e1',
      expectedRevision: board.revision(), op: 'erase', payload: { id: 'dns' } })
    check('n4 erase: teacher id + bound label/arrow/label dependents go, student stays',
      er.ok && !f.live().some((e) => ['dns', 'dns-t', 'q', 'q-label'].includes(e.id)) &&
      f.live().some((e) => e.id === 'mine') &&
      !(f.live().find((e) => e.id === 'mine').boundElements || [])
        .some((b) => b.id === 'q'), JSON.stringify(f.live().map((e) => e.id)))
    f.undo()
    check('n4 erase undo: entire transaction restored',
      f.live().some((e) => e.id === 'dns') && f.live().some((e) => e.id === 'q'))
  }
  // Highlight/focus/pan/group/newRegion on actual ids
  {
    const f = mkFake(student)
    const denied = f.board( {})
    const before = denied.revision()
    const deniedGroup = denied.execute({turnId:'t1',actionId:'deny-g',expectedRevision:before,
      op:'group',payload:{id:'forbidden',members:['mine']}})
    check('native group requires explicit permission for learner elements', !deniedGroup.ok &&
      deniedGroup.error.code === 'permission_required' && denied.revision() === before)
    const board = f.board( {allowStudentGroup:true})
    const rev = board.revision()
    const out = board.executeDecision({ kind: 'tool', turnId: 't1', actions: [
      { turnId: 't1', actionId: 'g1', expectedRevision: rev, op: 'group',
        payload: { id: 'zone', label: 'Mine zone', members: ['mine'] } },
      { turnId: 't1', actionId: 'n1', expectedRevision: rev, op: 'newRegion',
        payload: { id: 'next', label: 'HTTPS' } },
      { turnId: 't1', actionId: 'h1', expectedRevision: rev, op: 'highlight',
        payload: { id: 'mine' } },
      { turnId: 't1', actionId: 'f1', expectedRevision: rev, op: 'focus',
        payload: { id: 'mine' } },
      { turnId: 't1', actionId: 'p1', expectedRevision: rev, op: 'pan',
        payload: { scope: 'all' } }
    ] })
    const mine = f.live().find((e) => e.id === 'mine')
    check('n4 group/newRegion/highlight/focus/pan: actual ids, frame membership, transient camera',
      out.ok && f.live().some((e) => e.id === 'zone' && e.type === 'frame') &&
      f.live().some((e) => e.id === 'next' && e.type === 'frame' && e.name === 'HTTPS') &&
      mine.frameId === 'zone' && mine.groupIds.includes('zone') &&
      f.calls.highlight.length === 1 && f.calls.focus.length === 1 &&
      f.calls.pan.length === 1, JSON.stringify(out.results.map((r) => r.error)))
    const ghost = board.execute({ turnId: 't2', actionId: 'h2',
      expectedRevision: board.revision(), op: 'highlight', payload: { id: 'ghost' } })
    check('n4 highlight: gone/unknown id fails, never targets a stale skeleton',
      !ghost.ok && ghost.error.code === 'unknown_id' && f.calls.highlight.length === 1)
  }
  // Delayed native append: the first inspection fails; the same submitted
  // action is acknowledged when the host actually reports it, no second write.
  {
    const f = mkFake(student)
    let held, appends = 0
    const api = {...f.api, appendSkeletons:(xs,o)=>{appends++;held=()=>f.api.appendSkeletons(xs,o)}}
    const board = DSL.createNativeBoard(api,{})
    const action = {turnId:'t-late',actionId:'late-1',expectedRevision:board.revision(),op:'add',
      payload:{id:'late-dns',type:'rectangle',label:'DNS'}}
    const first = board.execute(action);
    const still = board.confirmAction('late-1')
    held()
    const landed = board.confirmAction('late-1')
    check('native async acknowledgement confirms exact action only once',
      !first.ok && !still.ok && landed.ok && appends===1 &&
      board.execute(action).ok && f.live().filter(e=>e.id==='late-dns').length===1)
  }
  // Missing/failed inspection is never success
  {
    const unreadable = DSL.createNativeBoard(mkFake([], { unreadable: true }).api, {})
    const r1 = unreadable.execute({ turnId: 't', actionId: 'a1',
      expectedRevision: 'r0', op: 'observe', payload: {} })
    const f2 = mkFake([], { noopAppend: true })
    const board2 = DSL.createNativeBoard(f2.api, {})
    const r2 = board2.execute({ turnId: 't', actionId: 'a1',
      expectedRevision: board2.revision(), op: 'add',
      payload: { id: 'x', label: 'X', type: 'rectangle' } })
    check('n4 inspect: unreadable board + no-op append are typed failures, not ok',
      !r1.ok && r1.error.code === 'inspect_failed' &&
      !r2.ok && r2.error.code === 'inspect_failed' && f2.calls.append.length === 1)
  }
  // Ordinary follow-up: compiled batch patches persistent scene in place
  {
    const first = DSL.compile([
      'title: DNS', 'step: :: DNS maps names.',
      'browser[Browser] ->|name| dns[DNS resolver]',
      'text explain[DNS maps names to addresses.]'
    ].join('\n'))
    const f = mkFake(student)
    const board = f.board( {})
    const r1 = board.applyCompiled(first, { turnId: 't1', actionIdPrefix: 'n-t1' })
    const browserBefore = { ...f.live().find((e) => e.id === 'browser') }
    const mineBefore = JSON.stringify(f.live().find((e) => e.id === 'mine'))
    const follow = DSL.compile([
      'step: :: HTTPS adds identity.',
      'browser ->|connects| https[HTTPS server]',
      'text why[An IP alone does not prove identity.]',
      'highlight: https'
    ].join('\n'), { knownIds: ['browser', 'dns', 'explain'] })
    const r2 = board.applyCompiled(follow,
      { turnId: 't2', actionIdPrefix: 'n-t2', clearTeacherOnly: true })
    const browserAfter = f.live().find((e) => e.id === 'browser')
    const https = f.live().find((e) => e.id === 'https')
    check('n4 follow-up patch: no merge/remount, previous + student in place, new region below',
      r1.ok && r2.ok && follow.errors.length === 0 &&
      browserAfter.x === browserBefore.x && browserAfter.y === browserBefore.y &&
      f.live().filter((e) => e.id === 'browser').length === 1 &&
      JSON.stringify(f.live().find((e) => e.id === 'mine')) === mineBefore &&
      https && https.y > browserBefore.y + browserBefore.height &&
      board.observe().relations.some((r) => r.from === 'browser' && r.to === 'https') &&
      f.calls.highlight.some(([id]) => id === 'https'),
      JSON.stringify(r2.results.map((r) => r.error)))
    const appends = f.calls.append.length
    const r3 = board.applyCompiled(follow,
      { turnId: 't2', actionIdPrefix: 'n-t2', clearTeacherOnly: true })
    check('n4 follow-up retry: same actionIds duplicate, nothing appended twice',
      r3.ok && f.calls.append.length === appends &&
      f.live().filter((e) => e.id === 'https').length === 1)
    const clearBatch = DSL.compile('step: :: New topic.\nclear:\napi[API] -> db[Database]')
    const r4 = board.applyCompiled(clearBatch,
      { turnId: 't3', actionIdPrefix: 'n-t3', clearTeacherOnly: true })
    check('n4 compiled clear: teacher region erased, student/library preserved',
      r4.ok && !f.live().some((e) => e.id === 'browser') &&
      f.live().some((e) => e.id === 'api') &&
      f.live().some((e) => e.id === 'mine') &&
      f.live().some((e) => e.id === 'lib1'),
      JSON.stringify(r4.results.map((r) => r.error)))
  }
  // Host contract: actual observation, typed state, native follow-up
  {
    const bp = readFileSync(join(root, 'public/study/boardpage.js'), 'utf8')
    // N5 supersedes the N4 nativePatch branch: every normal lesson
    // (first included) plans+executes native actions in the loop.
    check('n4 host: no mergeDSL/remount follow-up, no stale skeleton fallback',
      !bp.includes('function mergeDSL') && !bp.includes('mergeDSL(S.dsl') &&
      !bp.includes('summarizeScene(S.skeletons)') &&
      bp.includes('nb.planCompiled(lesson.compiled') &&
      bp.includes('performTools(nb, decision)') && bp.includes('nb.execute(Object.assign({}, action') &&
      bp.includes('revision !== nb.revision()') &&
      !bp.includes('loadLesson(first.compiled') &&
      bp.includes('boardState: obsA || boardStateText()') &&
      bp.includes('boardRevision: obsA ? obsA.revision') &&
      bp.includes('getSceneElementsIncludingDeleted'))
    check('n4 host: geomOf live-only, clear preserves student unless confirmed',
      bp.includes('A deleted/planned skeleton must never be') &&
      bp.includes('opts.confirmed ? { allowClearAll: true }') &&
      bp.includes('capture: opts.capture || "never"'))
  }

// Regression: live DNS -> HTTP continuation with an old question below.
{
  const first = DSL.compile('title: DNS\nstep: Find IP\nuser[User] -> dns[DNS Server]')
  const f = mkFake([])
  const nb = f.board( {})
  const r1 = nb.applyCompiled(first, { turnId: 'dns', actionIdPrefix: 'dns' })
  const oldQuestion = { id: 'old-question', type: 'text', x: 56, y: 340,
    width: 540, height: 80, text: 'Where does the browser send the request next?',
    fontSize: 20, customData: { slOwner: 'teacher', slQuestion: true } }
  const questionAction = nb.execute({ turnId: 'dns', actionId: 'old-question-add',
    expectedRevision: nb.revision(), op: 'annotate',
    payload: { id: oldQuestion.id, skeleton: oldQuestion, text: oldQuestion.text } })
  const userBefore = f.live().find(e => e.id === 'user')
  const snapshot = JSON.stringify(f.live())
  const next = DSL.compile('title: HTTP\nstep: Request\nuser ->|IP address| web[Web Server]',
    { knownIds: ['user', 'dns'] })
  const plan = nb.planCompiled(next, { turnId: 'http', actionIdPrefix: 'http' })
  const arrow = plan.actions.find(a => a.op === 'connect').payload.skeleton
  const label = plan.actions.find(a => a.payload.skeleton?.customData?.slLabelFor === arrow.id).payload.skeleton
  const plannedWeb = plan.actions.find(a => a.payload.id === 'web').payload.skeleton
  check('continuation DNS to Web Server: plan keeps old scene and routes labeled arrow beside live anchor',
    r1.ok && questionAction.ok && JSON.stringify(f.live()) === snapshot &&
    arrow.points[1][1] === 0 && label.y + label.height < oldQuestion.y &&
    plannedWeb.y === userBefore.y && plannedWeb.x + plannedWeb.width < userBefore.x,
    JSON.stringify({ arrow, label, plannedWeb }))
  const longLabel = 'HTTP request for a resource at the resolved IP address'
  const complex = DSL.compile('step: Request\nuser ->|' + longLabel + '| web[Web Server]',
    { knownIds: ['user', 'dns'] })
  const complexPlan = nb.planCompiled(complex, { turnId: 'long', actionIdPrefix: 'long' })
  const rendered = complexPlan.actions.find(a => a.payload.skeleton?.customData?.slLabelFor)?.payload.skeleton
  check('mixed arrow keeps long labels and clears the anchor text',
    rendered?.text.replace(/\s+/g, ' ') === longLabel && !complex.errors.length &&
    arrow.x < userBefore.x && arrow.x + arrow.points[1][0] > plannedWeb.x + plannedWeb.width)
  const result = nb.executeDecision({ kind: 'tool', turnId: 'http',
    expectedRevision: plan.revision, actions: plan.actions })
  check('continuation DNS to Web Server: exact nodes and relation land, old Check preserved',
    result.ok && f.live().filter(e => e.id === 'user').length === 1 &&
    f.live().find(e => e.id === 'user').x === userBefore.x &&
    f.live().find(e => e.id === 'old-question').text === oldQuestion.text &&
    nb.observe().relations.some(r => r.from === 'user' && r.to === 'web'),
    JSON.stringify(result.results.map(r => r.error)))
}

// N5: planCompiled plans exact native actions without mutating; the
// host loop validates/executes/inspects them; normal teacher has no
// player/timer, replay is explicit-only, answer bar + panel preserved.
{
  const f = mkFake([])
  f.nb = f.board( {})
  const compiled = DSL.compile(
    'title: DNS\nstep: :: DNS maps names.\nbrowser[Browser] ->|name| dns[DNS resolver]')
  const before = JSON.stringify(f.live())
  const plan = f.nb.planCompiled(compiled, { turnId: 't5', actionIdPrefix: 'n5' })
  check('n5 planCompiled: plans without mutating scene or journal',
    plan.ok && plan.actions.length > 0 &&
    JSON.stringify(f.live()) === before &&
    plan.actions.every((a) => a.expectedRevision === plan.revision && a.turnId === 't5'),
    JSON.stringify(plan.actions.map((a) => a.op)))
  const out = f.nb.executeDecision({ kind: 'tool', turnId: 't5',
    expectedRevision: plan.revision, actions: plan.actions })
  check('n5 planCompiled: executing the plan lands + inspects native ids',
    out.ok && f.live().some((e) => e.id === 'browser') &&
    f.live().some((e) => e.id === 'dns') && !!out.observation,
    JSON.stringify(out.results))
  const stale = f.nb.executeDecision({ kind: 'tool', turnId: 't5',
    actions: [{ actionId: 'n5-stale', turnId: 't5', expectedRevision: 'old',
      op: 'erase', payload: { id: 'browser' } }] })
  check('n5 planCompiled: stale revision typed failure, nothing erased',
    !stale.ok && f.live().some((e) => e.id === 'browser'))
  const bp = readFileSync(join(root, 'public/study/boardpage.js'), 'utf8')
  const css = readFileSync(join(root, 'public/study/boardpage.css'), 'utf8')
  check('n5 host: normal teacher no player/timer; replay explicit only',
    bp.includes('bar.hidden = !(L && S.replayMode)') &&
    bp.includes('if (!L || !S.api || !S.replayMode)') &&
    bp.includes('enterReplay(); paintPlayer(); play(true)') &&
    bp.includes('data-bd="replay-exit"') &&
    !bp.includes('loadLesson(first.compiled') &&
    !bp.includes('Captions play with each step'))
  check('n5 host: explanation+question on canvas, region, answer bar, panel preserved',
    bp.includes('buildExplainDecision') && bp.includes('slExplain') &&
    bp.includes('slQuestion') && bp.includes('"region-" + gen') &&
    bp.includes('bd-answer-form') && bp.includes('answer-mic') &&
    bp.includes('manualNavAt > turnStartedAt') &&
    bp.includes('prefers-reduced-motion: reduce') &&
    css.includes('.bd-teacher') && css.includes('font-size: 16px'))
}
}


// N6 labels + geometry postflight correction on the actual scene.
{
  const hindi = DSL.compile(
    'title: बहुत लंबा हिंदी शीर्षक जो बोर्ड पर पूरा दिखना चाहिए\n' +
    'step: :: हिंदी में समझाओ।\n' +
    'a[यह एक बहुत लंबा हिंदी लेबल है जो डिब्बे में पूरा समाना चाहिए बिना कटे] ->|डोमेन नाम भेजता है| b[सर्वर]')
  check('n6 labels: long Hindi title/label/edge fit whole, no silent cut',
    hindi.errors.length === 0 && DSL.verifyGeometry(hindi).ok &&
    byId(hindi, 'a').label.text.replace(/\n/g, ' ').includes('बिना कटे') &&
    hindi.title.includes('पूरा दिखना चाहिए'),
    JSON.stringify(hindi.warnings) + DSL.verifyGeometry(hindi).issues.join(';'))
  const esc = DSL.compile(
    'title: DNS\nstep: :: x y z.\na[Client\\nBrowser] ->|domain\\nname| b[DNSnResolver]')
  check('n6 labels: escaped break decoded, ordinary n never stripped',
    byId(esc, 'a').label.text === 'Client\nBrowser' &&
    byId(esc, 'b').label.text === 'DNSnResolver' &&
    DSL.scrubPlain('a\\tb \\times 3') === 'a b \u00d7 3')
  const over = DSL.compile('title: X\nstep: :: x y z.\na[' +
    'word '.repeat(130).trim() + '] -> b[B]')
  check('n6 labels: oversized label ellipsized + geometry-flagged, not silent',
    DSL.verifyGeometry(over).issues.some((i) => /truncated|does not fit/.test(i)) ||
    over.warnings.some((w) => /truncated/.test(w)),
    JSON.stringify(over.warnings))
  check('n6 graphemes: ZWJ emoji + Hindi cluster wrap/measure as one unit',
    DSL.wrapLabel('👩‍💻👩‍💻👩‍💻👩‍💻', 2, 4).lines.length === 2 &&
    DSL.measure('👩‍💻', 20) < 30 && DSL.measure('ब्राउज़र', 20) < 70)
  // Postflight: teacher box landed overlapping student work + label
  // overflow -> deterministic move/grow, student untouched, re-inspected.
  let els = [
    { id: 'mine', type: 'rectangle', x: 0, y: 0, width: 160, height: 90,
      version: 1, boundElements: [{ id: 'mine-t', type: 'text' }] },
    { id: 'mine-t', type: 'text', x: 8, y: 8, width: 100, height: 20,
      text: 'My box', containerId: 'mine', version: 1 }]
  const api = {
    getElements: () => els,
    getAppState: () => ({ width: 1280, height: 720, zoom: { value: 1 },
      scrollX: 0, scrollY: 0, selectedElementIds: {} }),
    updateScene: (u) => { if (u.elements) els = u.elements },
    appendSkeletons: (skels) => {
      for (const sk of skels) {
        els.push({ ...JSON.parse(JSON.stringify(sk)), version: 1,
          boundElements: sk.label ? [{ id: sk.id + '-t', type: 'text' }] : null })
        if (sk.label) els.push({ id: sk.id + '-t', type: 'text',
          x: sk.x, y: sk.y, width: 80, height: 20,
          text: sk.label.text, containerId: sk.id, version: 1 })
      }
    } }
  const board = DSL.createNativeBoard(api, {trustedSkeleton:true,getContext:()=>({teacherIds:els.filter(e=>e.customData?.slOwner==='teacher').map(e=>e.id)})})
  const rev = board.revision()
  const out = board.executeDecision({ kind: 'tool', turnId: 't6', actions: [
    { actionId: 'n6-a1', turnId: 't6', expectedRevision: rev, op: 'add',
      payload: { id: 'dns', label: 'DNS resolver with a long label',
        skeleton: { id: 'dns', type: 'rectangle', x: 20, y: 10,
          width: 110, height: 60,
          label: { text: 'DNS resolver with a long label', fontSize: 20 },
          customData: { slOwner: 'teacher' } } } }] })
  const dnsEl = els.find((e) => e.id === 'dns')
  const mineEl = els.find((e) => e.id === 'mine')
  check('n6 postflight: overlap moved below student work, label grown to fit',
    out.ok && mineEl.x === 0 && mineEl.y === 0 &&
    dnsEl.y >= mineEl.y + mineEl.height &&
    DSL.verifySceneGeometry(els, { focusIds: ['dns'] }).ok &&
    out.results[0].warnings.some((w) => /geometry corrected/.test(w)),
    JSON.stringify(out.results))
  check('native four-line text respects actual Excalidraw line height',
    DSL.verifySceneGeometry([{ id:'four-line',type:'text',x:0,y:0,width:540,height:100,
      fontSize:20,lineHeight:1.25,text:'First line\nSecond line\nThird line\nFourth line',
      customData:{slOwner:'teacher'} }]).ok)
  // Uncorrectable: truncated teacher text is a typed geometry failure.
  const rev2 = board.revision()
  const out2 = board.executeDecision({ kind: 'tool', turnId: 't6', actions: [
    { actionId: 'n6-a2', turnId: 't6', expectedRevision: rev2, op: 'annotate',
      payload: { id: 'note1', text: 'cut off…',
        skeleton: { id: 'note1', type: 'text', x: 0, y: 600,
          width: 200, height: 30, text: 'cut off…', fontSize: 20,
          customData: { slOwner: 'teacher', slAnnotation: true } } } }] })
  check('n6 postflight: truncated text fails typed, not shipped as ok',
    !out2.ok && out2.results[0].error.code === 'geometry_postflight',
    JSON.stringify(out2.results))
  const bp = readFileSync(join(root, 'public/study/boardpage.js'), 'utf8')
  check('n6 host: compile once, inspect actual-scene geometry, memory after verify',
    bp.includes('compiledAll.forEach') &&
    bp.includes('verifySceneGeometry') &&
    bp.includes('ctx.proposeMemory') &&
    bp.includes('canvas-verified'))
}



// ---- N8 boardpage host harness: real boardpage.js + agentcore.js +
// boarddsl.js in a vm with a fake DOM and a controllable fake
// Excalidraw mount. Behavioural (mount/chat generations, canonical
// persistence, prune stash, replay isolation, delayed-callback
// cancellation, reset, manual-pan camera interrupt), not source
// strings. No browser/live verification here (N9).
const n8Tick = (ms = 0) => new Promise(r => setTimeout(r, ms))
class N8El {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.dataset = {}
    this.style = { setProperty() {} }; this.attrs = {}; this._q = new Map()
    this.textHistory = []; this.textContent = ''; this.value = ''; this.hidden = false; this.disabled = false
    this.inert = false; this.offsetParent = null; this.parentNode = null
    this.scrollTop = 0; this.scrollHeight = 0; this.clientHeight = 600
    const set = new Set()
    this.classList = { add: c => set.add(c), remove: c => set.delete(c),
      contains: c => set.has(c), toggle: (c, f) => { if (f === undefined ? !set.has(c) : f) set.add(c); else set.delete(c) } }
  }
  set textContent(v) { this._text = String(v); if (this.textHistory) this.textHistory.push(this._text) }
  get textContent() { return this._text || '' }
  set innerHTML(v) { this._html = String(v); this._q.clear() }
  get innerHTML() { return this._html || '' }
  get firstChild() { if (!this._first) this._first = new N8El(); return this._first }
  querySelector(sel) {
    if (!this._q.has(sel)) { const e = new N8El(); e._sel = sel; this._q.set(sel, e) }
    return this._q.get(sel)
  }
  querySelectorAll() { return [] }
  closest() { return null }
  setAttribute(k, v) { this.attrs[k] = String(v) }
  getAttribute(k) { return this.attrs[k] ?? null }
  addEventListener() {}
  appendChild(c) { this.children.push(c); c.parentNode = this; return c }
  focus() {} select() {} click() { this.clicked = true }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(x => x !== this); this.parentNode = null; this.removed = true }
  scrollIntoView() {}
  getBoundingClientRect() { return { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 } }
}

function n8World(seed = {}) {
  const store = new Map(Object.entries(seed))
  const records=new Map(); let prefs={}; const copy=x=>x==null?x:JSON.parse(JSON.stringify(x));
  const mounts = []; const downloads = []; const rafQ = []; const created = []
  const sandbox = {}
  sandbox.window = sandbox; sandbox.globalThis = sandbox
  sandbox.crypto = { randomUUID: (()=>{let n=0;return ()=>"id-"+(++n)})() }
  const scope={id:1}; sandbox.SLSync={capture:()=>scope,current:s=>s===scope}
  const fakeBoardStore={load:async()=>[...records.values()].map(copy),boards:()=>[...records.values()].map(copy),
    preferences:()=>copy(prefs),setPreferences:p=>{prefs=copy(p)},baseline:id=>copy(records.get(id)),
    stage:(id,value)=>value==null?records.delete(id):records.set(id,copy(value)),
    refresh:async()=>{},flush:async()=>{},status:()=> "Saved",legacyRecovery:()=>null,exportLegacy:()=>null}
  sandbox.SLBoardStore={open:()=>fakeBoardStore}
  sandbox.console = console; sandbox.setTimeout = setTimeout; sandbox.clearTimeout = clearTimeout
  sandbox.setInterval = setInterval; sandbox.clearInterval = clearInterval
  sandbox.performance = performance; sandbox.Blob = Blob; sandbox.AbortController = AbortController
  sandbox.URL = class extends URL { static createObjectURL(b) { downloads.push(b); return 'blob:x' + downloads.length } static revokeObjectURL() {} }
  sandbox.requestAnimationFrame = fn => { rafQ.push(fn); return rafQ.length }
  sandbox.innerWidth = 1280; sandbox.innerHeight = 800
  sandbox.matchMedia = () => ({ matches: false })
  sandbox.getComputedStyle = () => ({ display: 'block', visibility: 'visible', opacity: '1' })
  sandbox.confirm = () => true
  sandbox.fetch = () => Promise.reject(new Error('offline'))
  sandbox.location = { hash: '#/board', origin: 'https://example.test', pathname: '/study/', href: 'https://example.test/study/' }
  sandbox.history = { replaceState() {} }
  sandbox.navigator = {}
  sandbox.localStorage = {
    getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  }
  const documentEl = new N8El('html')
  documentEl.getAttribute = k => k === 'data-theme' ? 'light' : null
  sandbox.document = {
    body: new N8El('body'), documentElement: documentEl, head: new N8El('head'),
    title: '', hidden: false, activeElement: null,
    createElement: t => { const el = new N8El(t); created.push(el); return el },
    createElementNS: (_, t) => { const el = new N8El(t); created.push(el); return el },
    querySelector: () => null,
    getElementById: () => new N8El(), addEventListener() {},
  }
  sandbox.addEventListener = () => {}
  sandbox.MutationObserver = class { observe() {} disconnect() {} }
  // Fake Excalidraw bundle: controllable async mount.
  sandbox.SLBoard = {
    mount(el, opts) {
      const m = { el, opts, destroyed: false, elements: JSON.parse(JSON.stringify(opts.initialData?.elements || [])),
        files: JSON.parse(JSON.stringify(opts.initialData?.files || {})),
        appState: { width: 1280, height: 720, scrollX: opts.initialData?.appState?.scrollX || 0,
          scrollY: opts.initialData?.appState?.scrollY || 0,
          zoom: { value: opts.initialData?.appState?.zoom?.value || 1 }, selectedElementIds: {} } }
      m.fire = () => opts.onChange(m.elements, m.appState, m.files)
      const handle = {
        appendStep(skels) {
          for (const sk of skels) {
            const e = JSON.parse(JSON.stringify(sk)); e.version = 1; e.isDeleted = false
            if (sk.label) { e.boundElements = [{ id: sk.id + '-t', type: 'text' }]
              m.elements.push(e, { id: sk.id + '-t', type: 'text', x: sk.x, y: sk.y, width: 80, height: 20,
                text: sk.label.text, containerId: sk.id, version: 1, isDeleted: false }) }
            else m.elements.push(e)
          }
          m.fire()
        },
        setViewMode() {}, setTheme() {}, destroy() { m.destroyed = true },
        getAppState: () => m.appState,
        getElements: () => m.elements,
        scrollTo() {},
        api: {
          updateScene(u) {
            if (u.elements) m.elements = u.elements
            if (u.appState) Object.assign(m.appState, u.appState)
            m.fire()
          },
          getSceneElements: () => m.elements.filter(e => !e.isDeleted),
          getSceneElementsIncludingDeleted: () => m.elements,
          getAppState: () => m.appState,
          updateLibrary: async o => Array.isArray(o.libraryItems) ? o.libraryItems : [],
          addFiles() {}, scrollToContent() {},
        },
      }
      m.handle = handle
      m.promise = new Promise(res => { m.resolve = () => res(handle) })
      mounts.push(m)
      return m.promise
    },
  }
  vm.createContext(sandbox)
  for (const f of ['boarddsl.js', 'agentcore.js', 'boardpage.js'])
    vm.runInContext(readFileSync(join(root, 'public/study', f), 'utf8'), sandbox, { filename: f })
  const elInner = new N8El(); const elFoot = new N8El()
  function saved(){const active=records.get(prefs.active);return active&&{...copy(active),activeChat:prefs.active,scene:{...copy(active.scene),appState:prefs.camera&&{scrollX:prefs.camera.scrollX,scrollY:prefs.camera.scrollY,zoom:{value:prefs.camera.zoom}}},chats:[...records.values()].filter(x=>x.id!==prefs.active).map(copy)}}
  return { sandbox, store, saved, records, fakeBoardStore, mounts, downloads, rafQ, created, elInner, elFoot,
    BP: sandbox.SL.boardPage, T: sandbox.SL.boardPage._test,
    async settle() { let stable = 0
      for (let i = 0; i < 50 && stable < 3; i++) { let any = false
        for (const m of mounts) if (!m.resolved) { m.resolved = true; m.resolve(); any = true }
        await n8Tick(0); stable = any ? 0 : stable + 1 } },
  }
}
const n8El = (id, extra = {}) => ({ id, type: 'rectangle', x: 0, y: 0, width: 100, height: 60, version: 1, isDeleted: false, ...extra })

// 1 canonical pure
{
  const w = n8World()
  const c = w.T.canonicalScene({ elements: [
    n8El('a', { boundElements: [{ id: 'gone', type: 'arrow' }, { id: 'b', type: 'text' }] }),
    n8El('b', { type: 'text', text: 'hi' }),
    n8El('pulse', { customData: { slPulse: 'highlight' } }),
    n8El('dead', { isDeleted: true }),
    n8El('img', { type: 'image', fileId: 'f1' }),
  ], files: { f1: { id: 'f1' }, f2: { id: 'f2' } },
    appState: { scrollX: 12, scrollY: -3, zoom: { value: 0.8 }, selectedElementIds: { a: true } } })
  check('n8 canonical: pulse/tombstone dropped, retained file history and camera kept',
    c.elements.map(e => e.id).join() === 'a,b,img' && Object.keys(c.files).sort().join() === 'f1,f2' &&
    c.appState.scrollX === 12 && c.appState.zoom.value === 0.8 && !('selectedElementIds' in c.appState) &&
    c.elements[0].boundElements.length === 1, JSON.stringify(c))
}

// 2 render, onChange canonical persistence + camera + reload
{
  const w = n8World()
  w.BP.render(['board'], w.elInner, w.elFoot); await w.settle(); await n8Tick(50)
  const S = w.T.state(); const m = w.mounts.at(-1)
  check('n8 mount: api assigned for current mount', S.api === m.handle)
  m.elements = [n8El('mine'), n8El('pulse', { customData: { slPulse: 'laser' }, locked: true }),
    n8El('dead', { isDeleted: true })]
  m.appState.scrollX = 111; m.appState.scrollY = 222; m.appState.zoom = { value: 0.7 }
  m.fire(); w.T.saveNow()
  const saved = w.saved()
  check('n8 persist: canonical scene + camera, no ephemeral/tombstone',
    saved.scene.elements.map(e => e.id).join() === 'mine' &&
    saved.scene.appState.scrollX === 111 && saved.scene.appState.zoom.value === 0.7, JSON.stringify(saved.scene))
  check('n8 persist: live scene keeps tombstone for in-session undo',
    m.elements.some(e => e.id === 'dead'))
  const chatId = S.chatId
  S.teacherSession = w.T.cleanTeacherSession({ topic: 'DNS', phase: 'waiting_answer',
    pendingCheck: { id: 'check-1', question: 'What does DNS do?', visibleElementId:'real-question' },
    camera: { scrollX: 111, scrollY: 222, zoom: 0.7 } })
  m.elements.push(n8El('real-question',{type:'text',text:'Check: What does DNS do?',x:0,y:100,width:200,height:40}));m.fire();
  w.T.saveNow()
  w.BP.teardown()
  w.BP.render(['board'], w.elInner, w.elFoot); await w.settle()
  const S2 = w.T.state(); const m2 = w.mounts.at(-1)
  check('n8 reload: same chat/scene/camera restored, no replay',
    S2.chatId === chatId && S2.scene.elements.some(e => e.id === 'mine') &&
    m2.opts.initialData.appState.scrollX === 111 && !S2.replayMode &&
    m2.appState.scrollX === 111 && w.T.waitingForAnswer(), JSON.stringify(m2.opts.initialData))
}

// 3 stale mount / chat switch A->B, late A destroyed, never appends
{
  const w = n8World()
  w.BP.render(['board'], w.elInner, w.elFoot); await w.settle()
  const chatA = { id: 'chatA', t: 'A', u: 1, msgs: [{ r: 'u', t: 'a' }], dsl: '', summary: '',
    skeletons: [], scene: { elements: [n8El('a1')], files: {} } }
  const chatB = { id: 'chatB', t: 'B', u: 2, msgs: [{ r: 'u', t: 'b' }], dsl: '', summary: '',
    skeletons: [], scene: { elements: [n8El('b1')], files: {} } }
  w.T.applyChat(chatA); await n8Tick(0) // mount A pending
  const mA = w.mounts.at(-1)
  w.T.applyChat(chatB); await n8Tick(0) // mount B pending, A stale
  const mB = w.mounts.at(-1)
  mB.resolved = true; mB.resolve(); await n8Tick(0); await n8Tick(0)
  mA.resolved = true; mA.resolve(); await n8Tick(0); await n8Tick(0)
  const S = w.T.state()
  check('n8 stale mount: late handle destroyed, current chat/api untouched',
    mA.destroyed && S.chatId === 'chatB' && S.api === mB.handle &&
    S.scene.elements.some(e => e.id === 'b1'), `destroyed=${mA.destroyed} chat=${S.chatId}`)
  mA.elements = [n8El('evil')]; mA.fire(); w.T.saveNow()
  const saved = w.saved()
  check('n8 stale onChange: never saves into current chat',
    !JSON.stringify(saved).includes('evil') && saved.activeChat === 'chatB')
  // user object persists through switch away and back
  mB.elements = [n8El('b1'), n8El('student1')]; mB.fire()
  w.T.state().chats = [chatA]
  w.T.openBoardChat('chatA'); await w.settle()
  const stashed = w.T.state().chats.find(c => c.id === 'chatB')
  check('n8 switch: student object stashed canonically with chat B',
    !!stashed && stashed.scene.elements.some(e => e.id === 'student1'),
    JSON.stringify(w.T.state().chats.map(c => c.id)))
  if (stashed) { w.T.openBoardChat('chatB'); await w.settle() }
  check('n8 switch back: student object restored',
    w.T.state().scene.elements.some(e => e.id === 'student1'))
}

// 4 Durable owner-scoped records are not capped at twelve.
{
  const w=n8World();w.BP.render(['board'],w.elInner,w.elFoot);await w.settle()
  const S=w.T.state();
  for(let i=0;i<15;i++) w.fakeBoardStore.stage('old'+i,{id:'old'+i,t:'Old '+i,msgs:[{r:'u',t:'q'+i}],scene:{elements:[n8El('e'+i)],files:{}}})
  w.T.saveNow()
  check('n8 durable store: more than twelve boards retained without pruning',w.records.size>=15&&w.records.has('old0'))
  w.BP.teardown()
}

// 5 replay isolation + exit restore + student work during replay
{
  const w = n8World()
  w.BP.render(['board'], w.elInner, w.elFoot); await w.settle()
  const S = w.T.state(); const m = w.mounts.at(-1)
  const dsl = ['title: DNS', 'step: :: first', 'a[Client] -> b[Resolver]',
    'step: :: second', 'b -> c[Root]'].join('\n')
  S.dsl = dsl; S.lesson = w.sandbox.SLBoardDSL.compile(dsl); S.step = S.lesson.steps.length - 1
  S.skeletons = S.lesson.all
  m.elements = [...S.lesson.all.map(e => ({ ...JSON.parse(JSON.stringify(e)), isDeleted: false })), n8El('student1', { x: 900 })]
  m.appState.scrollX = 55; m.appState.scrollY = 66; m.appState.zoom = { value: 0.9 }
  m.fire(); w.T.saveNow()
  w.T.enterReplay()
  const p = w.T.showStep(0, 'rebuild'); await w.settle(); await p; await n8Tick(0)
  const mReplay = w.mounts.at(-1)
  w.T.saveNow()
  const savedMid = w.saved()
  check('n8 replay isolated: storage still canonical live scene mid-replay',
    savedMid.scene.elements.some(e => e.id === 'student1') &&
    savedMid.scene.appState.scrollX === 55 && savedMid.dsl === dsl,
    JSON.stringify(savedMid.scene?.elements?.map(e => e.id)))
  // student draws during replay
  mReplay.elements = [...mReplay.elements, n8El('during1', { x: 1200 })]; mReplay.fire()
  const exitP = w.T.exitReplay(); await w.settle(); await exitP; await n8Tick(0)
  const S2 = w.T.state(); const mExit = w.mounts.at(-1)
  check('n8 replay exit: canonical scene + during-replay work + camera restored',
    !S2.replayMode && mExit.elements.some(e => e.id === 'student1') &&
    mExit.elements.some(e => e.id === 'during1') && mExit.appState.scrollX === 55,
    JSON.stringify(mExit.elements.map(e => e.id)))
}

// 6 delayed 160ms append cancelled by Stop
{
  const w = n8World()
  w.BP.render(['board'], w.elInner, w.elFoot); await w.settle()
  const dsl = ['title: T', 'step: :: one', 'a[A] -> b[B]', 'step: :: two', 'b ->|lbl| c[C]'].join('\n')
  const loadP = w.BP.loadDSL(dsl, false); await w.settle(); await loadP; await n8Tick(0)
  const S = w.T.state()
  check('n8 replay load: step 0 shown', S.step === 0 && S.replayMode)
  w.T.showStep(1) // forward: boxes now, arrows/labels after 160ms
  w.T.stopTurn()
  await n8Tick(300)
  const m = w.mounts.at(-1)
  check('n8 stop: delayed second append never lands',
    !m.elements.some(e => e.customData?.slLabelFor) &&
    !m.elements.some(e => e.type === 'arrow' && e.id !== S.lesson.steps[0].ids.find(id => m.elements.some(x => x.id === id && x.type === 'arrow'))),
    JSON.stringify(m.elements.map(e => e.id + ':' + e.type)))
}

// 7 reset no ghost
{
  const w = n8World()
  w.BP.render(['board'], w.elInner, w.elFoot); await w.settle()
  const S = w.T.state(); const m = w.mounts.at(-1)
  const dsl = 'title: DNS\nstep: :: x\na[A] -> b[B]'
  S.dsl = dsl; S.lesson = w.sandbox.SLBoardDSL.compile(dsl); S.step = 0
  S.turnState = { goal: 'DNS', pendingQuestion: 'What does DNS do?', conceptIndex: 0, chapter: null, boardIds: [] }
  S.lastAsk = { q: 'DNS', instruction: '', opts: {} }
  S.agenda = { topic: 'DNS', phase: 'paused', conceptIndex: 0, awaitingCheck: 0, checkQ: 'What?',
    items: [{ id: 'dns', label: 'DNS', status: 'done' }] }
  S.teacherSession = w.T.cleanTeacherSession({ topic: 'DNS', phase: 'waiting_answer',
    pendingCheck: { id: 'check-1', question: 'What does DNS do?' } })
  m.elements = [n8El('a')]; m.fire()
  m.elements = []; m.fire() // native reset canvas
  const saved = w.saved()
  check('n8 reset: no ghost lesson/check/agenda gate/retry, saved empty',
    !S.lesson && !S.dsl && !S.turnState && !S.lastAsk && !S.replayMode &&
    S.agenda.awaitingCheck == null && S.agenda.items[0].status === 'todo' &&
    !w.T.waitingForAnswer() && saved.scene.elements.length === 0 && !saved.dsl,
    JSON.stringify({ lesson: !!S.lesson, agenda: S.agenda, savedDsl: saved.dsl }))
}

// 8 manual pan interrupts teacher camera animation
{
  const w = n8World()
  w.BP.render(['board'], w.elInner, w.elFoot); await w.settle()
  const S = w.T.state(); const m = w.mounts.at(-1)
  m.elements = [n8El('a', { x: 0 }), n8El('b', { x: 400 })]; m.fire()
  w.T.fitCamera(['a', 'b'], {})
  check('n8 camera: animation running', !!S._camAnim)
  const frame = w.rafQ.shift(); frame(performance.now() + 100)
  const expected = { ...S._camExpected }
  m.appState.scrollX = expected.x + 80; m.appState.scrollY = expected.y
  m.appState.zoom = { value: expected.z }; m.fire() // manual pan
  check('n8 camera: manual pan interrupts animation', !S._camAnim && S.manualNavAt > 0)
  const before = m.appState.scrollX
  while (w.rafQ.length) w.rafQ.shift()(performance.now() + 400)
  check('n8 camera: cancelled animation does not yank back', m.appState.scrollX === before)
}


// 9 chat switch cancels delayed append; teardown destroys late mount
{
  const w = n8World()
  w.BP.render(['board'], w.elInner, w.elFoot); await w.settle()
  const dsl = ['title: T', 'step: :: one', 'a[A] -> b[B]', 'step: :: two', 'b ->|lbl| c[C]'].join('\n')
  const loadP = w.BP.loadDSL(dsl, false); await w.settle(); await loadP; await n8Tick(0)
  w.T.showStep(1) // 160ms stagger pending
  w.T.applyChat({ id: 'other', t: 'Other', u: 3, msgs: [{ r: 'u', t: 'x' }], dsl: '',
    summary: '', skeletons: [], scene: { elements: [n8El('keep')], files: {} } })
  await n8Tick(300); await w.settle()
  const S = w.T.state()
  check('n8 chat switch: delayed append never lands in new chat',
    S.chatId === 'other' && S.scene.elements.map(e => e.id).join() === 'keep' &&
    !w.mounts.at(-1).elements.some(e => e.customData?.slLabelFor),
    JSON.stringify(w.mounts.at(-1).elements.map(e => e.id)))
  // teardown with mount in flight: late handle destroyed, no api
  const remountP = w.T.remount(S.scene); await n8Tick(0)
  const mLate = w.mounts.at(-1)
  w.BP.teardown()
  mLate.resolved = true; mLate.resolve(); await n8Tick(0); await remountP
  check('n8 teardown: late mount handle destroyed', mLate.destroyed)
}


// Native teacher driver: exact typed model decisions, actual host
// execution, fresh observations, and one canonical canvas Check.
{
  const w = n8World()
  w.sandbox.matchMedia = () => ({ matches: true })
  w.BP.render(['board'], w.elInner, w.elFoot); await w.settle()
  const S = w.T.state(), m = w.mounts.at(-1)
  const bodies = []
  w.sandbox.SL.agent.json = async body => {
    bodies.push(JSON.parse(JSON.stringify(body)))
    const turnId = body.turnId, revision = body.boardRevision
    if (bodies.length === 1)
      return { _status: 200, text: '', boardDecision: { kind: 'tool', turnId, actions: [
        { op: 'observe', turnId, actionId: 'observe-1', expectedRevision: revision, payload: {} }
      ] } }
    if (bodies.length === 2)
      return { _status: 200, text: '', boardDecision: { kind: 'tool', turnId, actions: [
        { op: 'add', turnId, actionId: 'draw-1', expectedRevision: revision,
          payload: { id: 'dns-typed', type: 'rectangle', label: 'DNS' } }
      ] } }
    return { _status: 200, text: '', boardDecision: { kind: 'ask', turnId,
      text: 'DNS maps names to addresses.', question: 'What does DNS return?' } }
  }
  w.T.ask('Teach DNS', '')
  for (let i = 0; i < 100 && S.busy; i++) await n8Tick(25)
  const q = S.teacherSession?.pendingCheck
  check('native typed teacher: repeated model decisions receive fresh actual revision/result and one visible Check',
    bodies.length === 3 && bodies.every(b => b.teacherLoop && b.turnId === bodies[0].turnId) &&
    bodies[1].boardResult?.ok === true && bodies[2].boardResult?.appliedIds?.includes('dns-typed') &&
    bodies[2].boardState?.elements?.some(e => e.id === 'dns-typed') &&
    m.elements.some(e => !e.isDeleted && e.id === 'dns-typed') &&
    q?.question === 'What does DNS return?' && m.elements.some(e => !e.isDeleted && e.id === q.visibleElementId) &&
    !S.busy && w.T.waitingForAnswer(),
    JSON.stringify({calls:bodies.length, q, busy:S.busy, text:S.msgs.at(-1), events:S.loopEvents}).slice(0,1100))
}
// Scoped inverse: restore only the precise observed teacher change; retain
// concurrent learner work and a newer learner modification on same shape.
{
  const w = n8World()
  const old = n8El('old', {x: 40}), moved = {...old, x: 80, version: 2}
  const later = {...moved, x: 200, version: 3}
  const teacher = n8El('new', {customData:{slOwner:'teacher',slActionId:'draw'}})
  const learner = n8El('student', {x:600})
  const d = w.T.nativeDelta({actionId:'draw',op:'add',payload:{id:'new'}}, [old], [old,teacher,learner], ['new'])
  check('native concurrent edit: unplanned learner element is detected, not rolled back',
    d.unrelated.includes('student') && d.changed.length === 1 && d.changed[0].id === 'new')
  const rolled = w.T.rollbackNativeChanges([{id:'old',before:old,after:moved},{id:'new',before:null,after:teacher}],
    [later,teacher,learner])
  check('native scoped rollback: removes verified new teacher item but preserves learner edit and newer teacher-shape drag',
    rolled.changed && rolled.retained.includes('old') && rolled.elements.find(e=>e.id==='new').isDeleted &&
    rolled.elements.find(e=>e.id==='old').x===200 && rolled.elements.find(e=>e.id==='student').x===600)
}
// Late real native append after Stop: exact own action tag is reconciled;
// the existing learner scene is kept and no follow-up model decision runs.
{
  const w = n8World()
  w.sandbox.matchMedia = () => ({ matches: true })
  w.BP.render(['board'], w.elInner, w.elFoot); await w.settle()
  const S = w.T.state(), m = w.mounts.at(-1)
  m.elements = [n8El('learner-kept', {x:70})]; m.fire()
  let submitted = false, calls = 0
  const append = m.handle.appendStep
  m.handle.appendStep = (skels, opts) => {
    submitted = true; setTimeout(() => append(skels, opts), 120)
  }
  w.sandbox.SL.agent.json = async body => {
    calls++
    return {_status:200,text:'',boardDecision:{kind:'tool',turnId:body.turnId,actions:[
      {op:'add',actionId:'late-draw',turnId:body.turnId,expectedRevision:body.boardRevision,
        payload:{id:'late-box',type:'rectangle',label:'DNS'}}
    ]}}
  }
  w.T.ask('Teach DNS', '')
  for (let i=0;i<100 && !submitted;i++) await n8Tick(5)
  w.T.stopTurn()
  await n8Tick(350)
  check('native Stop: late tagged append discarded, learner retained, no followup model call',
    submitted && calls===1 && !S.busy && m.elements.some(e=>e.id==='learner-kept'&&!e.isDeleted) &&
    !m.elements.some(e=>e.id==='late-box'&&!e.isDeleted),
    JSON.stringify({submitted,calls,els:m.elements.map(e=>[e.id,e.isDeleted,e.version,e.customData])}))
}
// Meta API key setup is owner-scoped and uses only the secure existing provider registry.
{
  const source = readFileSync(join(root, 'public/study/boardpage.js'), 'utf8')
  const from = source.indexOf('  var META_API_BASE')
  const to = source.indexOf('  function openMetaProviderDialog', from)
  const SL = { account: { me: () => ({ id: 8, isAdmin: true }) }, viewAs: false }
  const api = vm.runInNewContext('(function(){' + source.slice(from, to) + ';return {body:metaProviderBody,owner:metaProviderOwner}})()', { SL, window: { SL } })
  const discovered = api.body('provider-models', 'dummy_test_key', '')
  const saved = api.body('provider-save', 'dummy_test_key', 'example-chat-model')
  check('Meta setup: fixed official endpoint, model discovery without generation', discovered.url === 'https://api.meta.ai/v1' && discovered.op === 'provider-models' && discovered.models.length === 0)
  check('Meta setup: explicit save selects exact chat model', saved.op === 'provider-save' && saved.models[0] === 'example-chat-model' && saved.url === discovered.url)
  check('Meta setup: only real admin owner can configure', api.owner() === '8')
  SL.viewAs = true
  check('Meta setup: view-as cannot configure provider', api.owner() === null)
  SL.viewAs = false; SL.account.me = () => ({ id: 8, isAdmin: false })
  check('Meta setup: learner cannot configure provider', api.owner() === null)
  for (const [op,key,model] of [['provider-save','short','model'], ['provider-save','dummy_test_key','https://bad.example'], ['generate','dummy_test_key','model']]) {
    let threw = false; try { api.body(op,key,model) } catch { threw = true }
    check('Meta setup refuses invalid credential/model/operation: ' + op + ' / ' + model, threw)
  }
  check('Meta setup: checkbox multi-select dropdown', source.includes('checkbox.type = "checkbox"') && source.includes('selected.add(id)') && source.includes('selected.delete(id)') && source.includes('Save selected models'))
  const multi = api.body('provider-save', '', ['muse-spark-1.3','muse-ember-1.1','muse-spark-1.3'], 22)
  check('Meta setup: save multiple selected models on existing encrypted provider without re-entering key', multi.id === 22 && multi.key === '' && multi.models.length === 2 && multi.models.includes('muse-ember-1.1'))
  const existing = api.body('provider-models', '', [], 22)
  check('Meta setup: fetch models using saved owner key', existing.id === 22 && existing.key === '' && existing.models.length === 0)
  check('Meta setup: masked form uses existing same-origin API and clears key', source.includes('data-meta-key type="password"') && source.includes('fetch("/api/animave"') && source.includes('key.value = ""') && source.includes('body.key = ""'))
}
// Give fake layout realistic chrome dimensions: the generic fake
// node defaults to a full-size 800x600 viewport, not a floating toolbar.
function visualTestLayout(w) {
  const rect=(left,top,width,height)=>({left,top,right:left+width,bottom:top+height,width,height})
  w.elInner.querySelector('.bd-board').getBoundingClientRect=()=>rect(0,0,1280,720)
  w.elInner.querySelector('.bd-fab').getBoundingClientRect=()=>rect(1190,70,44,44)
  w.elInner.querySelector('.bd-teacher:not([hidden])').getBoundingClientRect=()=>rect(150,642,960,60)
  w.elInner.querySelector('.bd-status').getBoundingClientRect=()=>rect(20,115,180,22)
}
// Actual visual host execution: one cursor persists between semantic
// decisions; box, arrow and text previews remain ephemeral. Accelerate
// waits but retain every animation frame and native acknowledgement.
{
  const w = n8World()
  w.BP.render(['board'], w.elInner, w.elFoot); await w.settle()
  const S=w.T.state(), m=w.mounts.at(-1)
  visualTestLayout(w)
  w.sandbox.setTimeout = (fn, ms) => setTimeout(fn, Math.min(ms, 1))
  const tx={gen:w.T.captureGen(),changes:[],actionIds:{},unsettled:false}
  S.nativeTxn=tx
  const current=()=>S.nativeTxn===tx&&!S.stopAsk
  const act = async (op,id,payload) => {
    const nb=w.T.nativeBoard({deferAck:true,trustedSkeleton:true}), revision=nb.revision()
    return w.T.performNativeTools(nb,{kind:'tool',turnId:'visual-turn',expectedRevision:revision,actions:[
      {actionId:id,turnId:'visual-turn',op,expectedRevision:revision,payload}
    ]},tx,current,Date.now())
  }
  const box=(id,x,label)=>({id,type:'rectangle',x,y:110,width:130,height:70,
    strokeColor:'#222222',backgroundColor:'transparent',label:{text:label,fontSize:20}})
  const first=await act('add','draw-a',{id:'a',skeleton:box('a',100,'DNS')})
  const pointer=tx.visual?.pointer, firstPoint=tx.visual?.point
  const second=await act('add','draw-b',{id:'b',skeleton:box('b',430,'Web')})
  const third=await act('connect','draw-arrow',{id:'a-b',from:'a',to:'b',label:'',skeleton:{
    id:'a-b',type:'arrow',x:230,y:145,width:200,height:0,points:[[0,0],[200,0]],
    start:{id:'a'},end:{id:'b'},strokeColor:'#222222'
  }})
  const arrowPreview=w.created.find(e=>e.attrs.class==='bd-teacher-arrow-draft')
  const fourth=await act('annotate','write',{id:'teacher-text',text:'ÁB',skeleton:{
    id:'teacher-text',type:'text',x:150,y:280,width:200,height:35,fontSize:20,lineHeight:1.25,text:'ÁB'
  }})
  const typing=w.created.filter(e=>e.className==='bd-teacher-typing')
  const textPreview=typing.at(-1)?.children[0]?.textHistory || []
  check('teacher visual: same single cursor across four verified native decisions with real box and arrow previews',
    first.ok&&second.ok&&third.ok&&fourth.ok&&tx.visual?.pointer===pointer&&pointer&&
    w.created.filter(e=>e.className==='bd-teacher-pointer').length===1&&firstPoint&&
    w.created.filter(e=>e.className==='bd-teacher-draft').length===2&&arrowPreview&&
    arrowPreview.children.some(e=>e.attrs.points&&e.attrs.points.includes(','))&&
    m.elements.some(e=>e.id==='a-b'&&!e.isDeleted),
    JSON.stringify({first:first.ok,second:second.ok,third:third.ok,fourth:fourth.ok,ptr:!!pointer}))
  check('teacher visual: text reveals individual grapheme prefixes, final native text exact, no draft scene content',
    textPreview.includes('Á')&&textPreview.includes('ÁB')&&!textPreview.includes('A')&&
    m.elements.find(e=>e.id==='teacher-text')?.text==='ÁB'&&tx.visual?.drafts.length===0,
    JSON.stringify(textPreview))
  w.T.finishNativeTxn(tx,true)
  check('teacher visual: terminal removes the one cursor and all previews',!!pointer&&pointer.removed&&tx.visual===null)
}
// Stop during the first cursor glide: no subsequent native add, pointer
// disappears immediately, and a suspended animation cannot recreate it.
{
  const w=n8World()
  w.BP.render(['board'],w.elInner,w.elFoot);await w.settle()
  const S=w.T.state(),m=w.mounts.at(-1),tx={gen:w.T.captureGen(),changes:[],actionIds:{},unsettled:false}
  visualTestLayout(w)
  S.nativeTxn=tx; S.busy=true
  const nb=w.T.nativeBoard({deferAck:true,trustedSkeleton:true}),revision=nb.revision()
  const pending=w.T.performNativeTools(nb,{kind:'tool',turnId:'stop-visual',expectedRevision:revision,
    actions:[{actionId:'a',turnId:'stop-visual',expectedRevision:revision,op:'add',payload:{
      id:'stopped-box',skeleton:{id:'stopped-box',type:'rectangle',x:210,y:150,width:120,height:70}}}]},
    tx,()=>S.nativeTxn===tx&&!S.stopAsk,Date.now())
  for(let i=0;i<100&&!tx.visual?.pointer;i++)await n8Tick(2)
  const pointer=tx.visual?.pointer
  w.T.stopTurn()
  check('teacher visual: Stop synchronously removes cursor',!!pointer&&pointer.removed&&tx.visual===null)
  await pending
  check('teacher visual: cancelled glide never executes or recreates pointer',
    !m.elements.some(e=>e.id==='stopped-box'&&!e.isDeleted)&&tx.visual===null&&
    w.created.filter(e=>e.className==='bd-teacher-pointer').length===1)
}
// A learner can request uninterrupted teaching and the real host must
// accept multiple drawing decisions plus a terminal without a Check.
{
  const w = n8World()
  w.sandbox.matchMedia = () => ({matches:true})
  w.BP.render(['board'], w.elInner, w.elFoot); await w.settle()
  const S = w.T.state(), m = w.mounts.at(-1), bodies = []
  w.sandbox.SL.agent.json = async body => {
    bodies.push(JSON.parse(JSON.stringify(body)))
    const turnId=body.turnId, revision=body.boardRevision
    if (bodies.length < 3) return {_status:200,text:'',boardDecision:{kind:'tool',turnId,actions:[
      {op:'add',turnId,actionId:'multi-'+bodies.length,expectedRevision:revision,payload:{
        id:'concept-'+bodies.length,type:'rectangle',label:bodies.length===1?'DNS':'Web server'}}
    ]}}
    return {_status:200,text:'',boardDecision:{kind:'complete',turnId,text:'DNS resolves the name and the browser contacts the web server.'}}
  }
  w.T.ask('Teach the complete system design topic first, questions later.', '')
  for(let i=0;i<120&&S.busy;i++) await n8Tick(25)
  check('adaptive native teacher: full topic uses multiple real actions without agenda or forced question',
    bodies.length===3 && bodies.every(b=>b.teacherLoop && !b.agenda) && !S.busy &&
    !S.teacherSession?.pendingCheck && !w.T.waitingForAnswer() &&
    m.elements.some(e=>e.id==='concept-1'&&!e.isDeleted) && m.elements.some(e=>e.id==='concept-2'&&!e.isDeleted),
    JSON.stringify({calls:bodies.length, agenda:S.agenda, busy:S.busy, msg:S.msgs.at(-1)}))
}
{
  const w=n8World()
  w.sandbox.matchMedia=()=>({matches:true})
  w.BP.render(['board'],w.elInner,w.elFoot);await w.settle()
  const S=w.T.state();let calls=0
  w.sandbox.SL.agent.json=async body=>{
    calls++
    if(calls===1)return {_status:200,text:'',boardDecision:{kind:'ask',turnId:body.turnId,text:'DNS maps names to addresses.',question:'What does DNS do?'}}
    const g=body.checkGrade
    return {_status:200,text:'',boardDecision:{kind:'reply',turnId:body.turnId,text:'Correct. DNS resolves a domain to an IP address.'},
      grade:{checkId:g.checkId,answerId:g.answerId,turnId:g.turnId,generation:g.generation,outcome:'correct',evidence:'Answer identifies name resolution.'}}
  }
  w.T.ask('Teach DNS','')
  for(let i=0;i<120&&S.busy;i++)await n8Tick(25)
  const asked=!!S.teacherSession?.pendingCheck
  w.T.ask('It maps names to IP addresses','')
  for(let i=0;i<120&&S.busy;i++)await n8Tick(25)
  check('adaptive native teacher: legitimate bound grade can finish without manufacturing a fresh Check',
    asked && calls===2 && !S.busy && !S.teacherSession?.pendingCheck && !w.T.waitingForAnswer() && S.teacherSession?.lastGrade?.outcome==='correct',
    JSON.stringify({calls,session:S.teacherSession,msg:S.msgs.at(-1)}))
}
// Meta/board stuck-loop regressions: erased canvas is terminal evidence,
// retries/repairs are bounded to one, Stop cancels a pending retry and
// clears the stuck drawing status immediately.
{
  const w = n8World()
  w.BP.render(['board'], w.elInner, w.elFoot); await w.settle()
  const S = w.T.state(), m = w.mounts.at(-1)
  m.elements = []
  const verified = w.T.verifyLessonOnCanvas(
    [{ compiled: { allIds: ['dns'] } }], 'What does DNS do?', 'question-1')
  check('board erased canvas: verify reports emptyCanvas/canvas_empty, not ok',
    verified.ok === false && verified.emptyCanvas === true &&
    verified.code === 'canvas_empty' && verified.liveCount === 0,
    JSON.stringify(verified))
  check('board erased canvas: error text names empty canvas, not generic',
    /canvas is empty/i.test(w.T.errorText({ error: 'canvas_empty' })) &&
    /output limit/i.test(w.T.errorText({ error: 'length' })) &&
    /HTTP 400/.test(w.T.errorText({ error: 'model_failed', reason: 'the model API answered HTTP 400: bad effort' })))
  S.agenda = { topic: 'DNS', phase: 'teaching', conceptIndex: 0,
    items: [{ id: 'a', label: 'Names', status: 'current' },
            { id: 'b', label: 'Addresses', status: 'todo' }] }
  S.agendaRun = { active: true, paused: false, error: false, pendingNext: null, waiting: false, retryAttempt: 0 }
  S.stopAsk = false
  const live = { r: 'a', t: 'Drawing and checking the canvas\u2026', busy: true }
  S.msgs.push(live)
  const ctx = { chapter: 0, retryAttempt: 0, live }
  check('board retry: first transient failure schedules exactly one retry',
    w.T.RETRY_MAX === 1 && w.T.scheduleChapterRetry(ctx, { _status: 502, error: 'empty' }, 'incomplete') === true && !!S.retry)
  check('board retry: repair-spent turn cannot schedule another retry loop',
    w.T.scheduleChapterRetry({ chapter: 0, retryAttempt: 0, repaired: true, live },
      { _status: 502, error: 'empty' }, 'incomplete') === false)
  w.T.stopTurn()
  check('board stop: pending retry cancelled and stuck drawing status cleared',
    !S.retry && !S.busy && live.busy === false && /^Stopped this turn\./.test(live.t),
    JSON.stringify({ retry: !!S.retry, busy: S.busy, live }))
  S.stopAsk = false
  check('board retry: attempt beyond one is refused (no infinite loop)',
    w.T.scheduleChapterRetry({ chapter: 0, retryAttempt: 1, live: { r: 'a', t: '', busy: false } },
      { _status: 502, error: 'empty' }, 'incomplete') === false && !S.retry)
}
// A queued composer draft never crosses a Stop, a pending learner question, or another chat.
{
  const w = n8World()
  w.BP.render(['board'], w.elInner, w.elFoot); await w.settle()
  const S = w.T.state()
  S.composerQueued = { text: 'next prompt', chatId: S.chatId, seq: S.askSeq, auto: true }
  w.T.holdComposerQueue()
  check('composer queue: failed turn keeps queued text editable without auto-send',
    S.composerQueued.text === 'next prompt' && !S.composerQueued.auto)
  S.composerQueued = { text: 'next prompt', chatId: S.chatId, seq: S.askSeq, auto: true }
  S.busy = true
  w.T.stopTurn()
  check('composer queue: Stop retains queued text for edit but forbids automatic dispatch',
    S.composerQueued.text === 'next prompt' && !S.composerQueued.auto)
  S.composerQueued = { text: 'next prompt', chatId: 'other-chat', seq: S.askSeq, auto: true }
  w.T.releaseComposerQueue()
  check('composer queue: stale chat is never dispatched', !!S.composerQueued && !S.composerQueued.auto)
  w.T.invalidateTurnWork('chat-switch')
  check('composer queue: stale held text cannot cross into another chat snapshot',
    !!S.composerQueued && !S.composerQueued.auto && !w.T.snapshotActive().queued)
  S.composerQueued = { text: 'save my held draft', chatId: S.chatId, seq: S.askSeq, auto: true }
  w.T.invalidateTurnWork('chat-switch')
  const held = w.T.snapshotActive().queued
  check('composer queue: current chat draft survives as held, never auto-sends', !!held && held.text==='save my held draft' && held.chatId===S.chatId && !held.auto)
  S.composerQueued = { text: 'not a check answer', chatId: S.chatId, seq: S.askSeq, auto: true }
  S.busy = false
  S.teacherSession = { phase: 'waiting_answer', pendingCheck: { id: 'check-1', question: 'What is DNS?' } }
  w.T.releaseComposerQueue()
  check('composer queue: a waiting Check never consumes queued text as its answer',
    !!S.composerQueued && !S.composerQueued.auto)
  S.composerQueued = { text: 'DNS next topic', chatId: S.chatId, seq: S.askSeq, auto: true }
  S.teacherSession = null; S.agendaRun = null; S.agenda = null
  S.stopAsk = false
  w.T.releaseComposerQueue()
  check('composer queue: clear idle context dispatches one explicitly queued learner message',
    !S.composerQueued && S.msgs.some(m => m.r === 'u' && m.t === 'DNS next topic'))
  w.T.stopTurn()

}
// Approved exact composer: fixed SVG glyphs are independent of the site's sprite.
{
  const w = n8World(), T = w.T
  const plus = T.composerIcon('plus'), send = T.composerIcon('up')
  check('exact composer: plus and Send use one canonical inline path (no sprite duplication)',
    plus.includes('M12 5v14M5 12h14') && send.includes('M12 19V5m-6 6 6-6 6 6') &&
    !plus.includes('<use') && !send.includes('<use') &&
    (plus.match(/<path/g)||[]).length===1 && (send.match(/<path/g)||[]).length===1 &&
    plus.includes('stroke-width="1.65"') && send.includes('stroke-width="1.65"'))
  const css=readFileSync(join(root,'public/study/boardpage.css'),'utf8')
  check('exact composer: canonical dark gradient, 16px card, and 34px Send',
    css.includes('#29292f,#242429') && css.includes('border-radius:16px; padding:9px') &&
    css.includes('width:34px; min-width:34px; height:34px'))
  check('exact composer: narrow dock expands textarea; attached shelf cannot wrap',
    css.includes('@container bdcomposer (max-width:470px)') &&
    css.includes('order:0; flex:0 0 100%; padding-left:7px') &&
    css.includes('margin:-3px 8px 0') && css.includes('flex-wrap:nowrap; padding:7px 6px 4px'))
}
// Actual model capabilities, keyboard behavior and provider branding for the custom shelf.
{
  const w = n8World(), T = w.T
  const meta = {metaReasoning:true, efforts:["low","medium","high","max"]}
  check("effort shelf: Meta exposes exactly four supported levels and Low default",
    JSON.stringify(T.effortChoices(meta,"").values)==='["low","medium","high","max"]' &&
    T.effortChoices(meta,"").value==="low" && T.effortChoices(meta,"max").value==="max")
  check("effort shelf: unsupported/stale values cannot become the shown selection",
    T.effortChoices(meta,"xhigh").value==="low" && T.effortChoices(null,"max").values.length===0 &&
    JSON.stringify(T.effortChoices({efforts:["low","high"]},"").values)==='["","low","high"]' &&
    JSON.stringify(T.effortChoices({efforts:["low","high"]},"high",["low"]).values)==='["","low"]' && T.effortChoices({efforts:["low","high"]},"high",["low"]).value==="")
  check("effort shelf: actual Meta descriptor, not lookalike name, shows the provider logo",
    T.actualMetaModel(meta,null) && !T.actualMetaModel({name:"muse-spark",provider:"Meta"},null))
  check("effort shelf: keyboard arrows, wrapping, Home and End",
    T.effortKeyIndex("ArrowDown",3,4)===0 && T.effortKeyIndex("ArrowUp",0,4)===3 &&
    T.effortKeyIndex("Home",2,4)===0 && T.effortKeyIndex("End",0,4)===3)
  const css=readFileSync(join(root,"public/study/boardpage.css"),"utf8")
  check("effort shelf: true popover and narrow icon without shelf wrapping",
    css.includes(".is-meta-model .bd-model-name{display:none;}") && css.includes(".kc-effort-menu[hidden]") &&
    css.includes("flex-wrap:nowrap") && css.includes("inset:auto auto calc(100% + 10px)"))
}
// Connect Meta Model API: visual and accessibility contract; credential path stays unchanged.
{
  const source=readFileSync(join(root,"public/study/boardpage.js"),"utf8")
  const css=readFileSync(join(root,"public/study/boardpage.css"),"utf8")
  check("Meta dialog: real native controls, accessible close, error feedback preserved",
    source.includes('document.createElement("dialog")') &&
    source.includes('data-meta-key type="password"') &&
    source.includes('checkbox.type = "checkbox"') &&
    source.includes('data-meta-close aria-label="Close Meta connection"') &&
    source.includes('role="status" aria-live="polite" aria-atomic="true"') &&
    source.includes('metaStatus(e.message === "Failed to fetch" ? "Connection failed. Try again." : e.message,"error")') &&
    source.includes('Request failed (HTTP '))
  check("Meta dialog: scoped Kiro dark palette rather than site orange, 16px modal",
    css.includes('[data-theme="dark"] .bd-meta-provider') &&
    css.includes('linear-gradient(135deg,#29292f,#242429)') &&
    css.includes('--mp-accent:#a58aeb;--mp-fill:#9b7be1') &&
    css.includes('border-radius:16px') &&
    css.includes('outline:2px solid var(--mp-accent)!important'))
  check("Meta dialog: phone width, scroll-safe body, touch checkbox navigation",
    css.includes('max-height:calc(100dvh - 24px') &&
    css.includes('min-height:0;flex:1 1 auto;overflow:auto') &&
    css.includes('appearance:none;-webkit-appearance:none') &&
    css.includes('@media(max-width:470px)') &&
    css.includes('min-height:44px') &&
    css.includes('@media(forced-colors:active)'))
}
{
 const source=readFileSync(join(root,"public/study/boardpage.js"),"utf8"), css=readFileSync(join(root,"public/study/boardpage.css"),"utf8")
 check("compact board composer: no static shortcuts, pace is real and persistent",!source.includes('aria-label="Quick actions and demos"')&&source.includes('id="bdPaceBtn"')&&/pace:\s*S\.pace/.test(source)&&source.includes('S.store.setPreferences(')&&source.includes('S.pace=saved.pace'))
 check("compact board composer: actual agent, context and effort outside card",source.includes('class="bd-extra-shelf"')&&source.includes('data-bd-app="agent"')&&css.includes('.bd-chat.is-agent-pop .bd-app'))
 check("compact board composer: actual slash hints, reduced motion and no unsupported example",source.includes('["Ask anything","Try /quiz","Try /eli5","Try /deep","Try /exam"]')&&css.includes('prefers-reduced-motion:no-preference'))
}

// Post-review native tools: directly inspect actual style, scoped reads,
// unlabeled strokes, and exact affected records outside compact cap.
{
  let elements=[{id:'a',type:'rectangle',x:0,y:100,width:120,height:80,version:1},
    {id:'b',type:'rectangle',x:350,y:100,width:120,height:80,version:1}]
  const ids=new Set(['a','b']),api={getElements:()=>elements,
    getAppState:()=>({width:800,height:600,zoom:1,selectedElementIds:{a:true}}),
    appendSkeletons:skels=>{for(const sk of skels){ids.add(sk.id);const e={...sk};
      if(e.start)e.startBinding={elementId:e.start.id};
      if(e.end)e.endBinding={elementId:e.end.id};elements.push(e)}},
    updateScene:u=>{if(u.elements)elements=u.elements},highlight:()=>{}}
  const board=DSL.createNativeBoard(api,{getContext:()=>({teacherIds:[...ids]})})
  const action=(op,id,payload)=>board.execute({turnId:'review',actionId:id,expectedRevision:board.revision(),op,payload})
  const bidi=action('connect','bidi',{id:'ab',from:'a',to:'b',style:'bidirectional'})
  check('typed bidirectional connector has both actual arrowheads and exact relation evidence',bidi.ok&&
    elements.find(e=>e.id==='ab').startArrowhead==='arrow'&&elements.find(e=>e.id==='ab').endArrowhead==='arrow'&&
    bidi.observation.evidence.relations[0].id==='ab')
  const bold=action('connect','bold',{id:'ab2',from:'a',to:'b',style:'bold'})
  check('typed bold connector has actual verified stroke width',bold.ok&&elements.find(e=>e.id==='ab2').strokeWidth===4)
  const scoped=action('observe','sel',{scope:'selection'})
  check('selection observation is actually scoped',scoped.ok&&scoped.observation.elements.map(e=>e.id).join()==='a')
  const stroke=action('add','free',{id:'stroke',type:'freedraw',x:400,y:300,points:[[0,0],[20,40]]})
  check('unlabeled freehand emits actual stroke points',stroke.ok&&elements.find(e=>e.id==='stroke').points.length===2,
    JSON.stringify(stroke.error))
  const laser=action('highlight','laser',{id:'a',kind:'laser'})
  check('typed and legacy laser are valid explicit tools',laser.ok)
}
{
  const w=n8World(),T=w.T
  const before=n8El('box',{x:0,y:0}),later={...before,x:99,y:234,version:3}
  const delta=T.nativeDelta({op:'update',payload:{id:'box',x:99}},[before],[later],['box'])
  const restored=T.rollbackNativeChanges(delta.changed,[later]).elements[0]
  check('native rollback before acknowledgement retains same-object learner y edit',restored.x===0&&restored.y===234&&delta.unrelated.includes('box'))
  const pending={...later,id:'new',customData:{slActionId:'draw'},version:2}
  const delayed=T.nativeDelta({op:'add',actionId:'draw',payload:{id:'new'}},[],[pending],['new'],true)
  check('delayed learner-edited addition is not inverse-deleted',delayed.changed.length===0&&delayed.unrelated.includes('new'))
}

// Board-action drift (2026-12-24): ```excalidraw fence + multi-line
// sticky + bare DSL must draw, not leak into chat as "No board action".
{
  const fw = 'Let me explain on the board.\n\n```excalidraw\n' +
    'text title[Firmware Explained]\n' +
    'text def[Firmware is software in device memory.]\n' +
    'sticky note1[Key points:\n- Lives in flash\n- Runs at power on]\n' +
    'arrow def -> note1\n```\n\nDone.'
  const ex = DSL.extract(fw)
  check('excalidraw fence extracted as draw block', ex.blocks.length === 1 && !ex.prose.includes('text title'), JSON.stringify(ex))
  const c = DSL.compile(ex.blocks[0])
  check('firmware block compiles zero-error with elements', c.errors.length === 0 && c.all.length >= 3, c.errors.join('; '))
  const bare = DSL.extract('Here:\ntext a[Hello]\nb[World|service]\na -> b')
  check('bare DSL lines salvaged as block', bare.blocks.length === 1 && DSL.compile(bare.blocks[0]).errors.length === 0)
  const code = DSL.extract('Code:\n```js\nconst x = [1,2];\nfunction f(){ return x; }\n```')
  check('real code fence stays prose', code.blocks.length === 0 && code.prose.includes('const x'))
}

console.log(`\nboarddsl tests: ${passed} passed, ${failed} failed, ${knownFails} known-fail (N0 strict)`)
process.exit(failed ? 1 : 0)
