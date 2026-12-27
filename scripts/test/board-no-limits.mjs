// No-limits contract (owner 2026-12-27): free writing, text wrapped
// inside shapes, arrows bound to the exact written target/edge.
// Run: node scripts/test/board-no-limits.mjs
import assert from 'node:assert/strict'
await import('../../public/study/boarddsl.js')
const D = globalThis.SLBoardDSL
const byId = (c, id) => c.all.find((e) => e.id === id)
const edges = (c) => c.all.filter((e) => e.type === 'arrow' || e.type === 'line')
let n = 0
const ok = (name, cond, detail = '') => { assert(cond, name + ' ' + detail); n++; console.log('ok', name) }

// Caps gone: elements, steps, labels, notes, titles, edge labels, ids
{
  const many = D.compile(Array.from({ length: 60 }, (_, i) => `n${i}[Node ${i}]`).join('\n') +
    '\n' + Array.from({ length: 59 }, (_, i) => `n${i} -> n${i + 1}`).join('\n'))
  ok('60 nodes + 59 arrows all drawn', many.errors.length === 0 && many.counts.nodes === 60 && many.counts.edges === 59)
  const steps = D.compile(Array.from({ length: 20 }, (_, i) => `step: :: s${i}\nn${i}[Node ${i}]`).join('\n'))
  ok('20 steps kept', steps.counts.steps === 20 && steps.errors.length === 0)
  const longId = D.compile('aVeryLongIdentifierForTheAuthenticationServiceNode[Auth] -> café-DB[Database]')
  ok('long + unicode ids', longId.errors.length === 0 && edges(longId)[0].end.id === 'café-DB')
  const title = D.compile('title: ' + 'A very long title about distributed systems '.repeat(10) + '\na[A] -> b[B]')
  ok('long title whole, no ellipsis', !byId(title, 'sl-title').text.includes('…') && D.verifyGeometry(title).ok)
  const note = D.compile('note: ' + 'remember this point '.repeat(60))
  ok('long note whole', note.errors.length === 0 && !note.all[0].label.text.includes('…'))
  const el = D.compile('a[Client] ->|' + 'the request carries the token and idempotency key so retries stay safe and ordered '.repeat(3) + '| b[Server]')
  ok('long edge label whole + bound endpoints', el.errors.length === 0 && edges(el).length === 1 &&
    el.all.some((e) => e.customData?.slLabelFor && e.text.replace(/\s+/g, ' ').includes('retries stay safe')))
}
// Text inside every shape, any length (per-line inscribed corners)
for (const [name, src, id] of [
  ['diamond', 'd{Should we use Kafka when the request needs ordered replay, exactly-once processing, backpressure and long retention for auditing?}\na[Client] -> d\nd -> b[Database]', 'd'],
  ['ellipse', 'a((A very long state name describing the user session after authentication and token refresh completes successfully))\na -> b[Next]', 'a'],
  ['rectangle', 'a[' + 'word '.repeat(120) + ']\na -> b[Next]', 'a'],
  ['sticky', 'sticky s[' + 'remember this important point '.repeat(30) + ']', 's'],
  ['text', 'text: ' + 'explanation sentence here. '.repeat(80), 'text1'],
]) {
  const c = D.compile(src)
  const elx = byId(c, id)
  ok('long ' + name + ' text inside shape, geometry ok',
    c.errors.length === 0 && elx && D.verifyGeometry(c).ok && c.geometry.verifyOk,
    c.errors.join(';') + D.verifyGeometry(c).issues.join(';'))
  const txt = (elx.label?.text || elx.text || '')
  ok('long ' + name + ' not truncated', !txt.includes('…'))
}
// Rejected-line salvage: dialects, mermaid, prose, definitions, embed
{
  const c = D.compile('a[Client] --> b[Server]\nb => c[DB]\nc <- a\na -> d[Cache]: labelled\nb -[calls]-> c\na → d')
  ok('arrow dialects all draw, direction honoured', c.errors.length === 0 && edges(c).length === 6 &&
    edges(c).some((e) => e.start.id === 'a' && e.end.id === 'c'))
  const m = D.compile('graph LR\nA[Client] -->|request| B[Server]\nsubgraph Backend\nB --> C[(Database)]\nend')
  ok('mermaid graph/subgraph/cylinder', m.errors.length === 0 && byId(m, 'C') && edges(m).length === 2 &&
    m.all.some((e) => e.type === 'frame'), m.errors.join(';'))
  const prose = D.compile('The client sends a request first\nclient[Client] -> server[Server]\nclient: Client Browser')
  ok('free prose lands as text, definition refines box', prose.errors.length === 0 &&
    prose.all.some((e) => e.type === 'text' && e.text.includes('client sends')))
  const emb = D.compile('embed https://example.com\na[Client]')
  ok('embed salvaged as placeholder, no error', emb.errors.length === 0 &&
    emb.all.some((e) => e.customData?.slPlaceholder === 'image'))
  const phrase = D.compile('Client Browser -> API Gateway -> Order Database')
  ok('phrase endpoints are boxes with exact arrows', phrase.errors.length === 0 && edges(phrase).length === 2 &&
    edges(phrase)[0].end.id === 'api-gateway')
  const pipe = D.compile('a[Either this | or that] -> b[Server|frontend]')
  ok('pipe in label kept, kind synonym mapped', byId(pipe, 'a').label.text.replace(/\n/g, ' ').includes('or that') &&
    byId(pipe, 'b').customData.slKind === 'client')
  const dup = D.compile('s1[Server] -> db[DB]\ns2[Server] -> cache[Cache]\ns1 ->|yes| db\ns2 ->|yes| cache')
  ok('duplicate labels: distinct boxes, arrows to written targets',
    byId(dup, 's1') && byId(dup, 's2') && edges(dup).filter((e) => e.end.id === 'cache').length === 2 &&
    D.verifyGeometry(dup).ok)
}
// Arrows on the correct edge, head pointing into target, fixedPoint pinned
{
  const c = D.compile('layout: tb\na[Client] -> b[Server]\nb ->|response| a\na -> d{Cache hit?}\nd ->|yes| e[Cache]\nd ->|no| f[Database]')
  ok('tb + return + diamond branches geometry (boundary + direction verified)',
    D.verifyGeometry(c).ok, D.verifyGeometry(c).issues.join(';'))
  ok('every arrow carries fixedPoint bindings', edges(c).every((e) =>
    Array.isArray(e.start.fixedPoint) && Array.isArray(e.end.fixedPoint)))
  const ret = edges(c).find((e) => e.start.id === 'b' && e.end.id === 'a')
  const a = byId(c, 'a')
  ok('return head lands on target bottom edge', ret.y + ret.points.at(-1)[1] === a.y + a.height)
}
// Sketch caps gone
{
  const sk = D.compile(Array.from({ length: 100 }, (_, i) => `path p${i} #black: ${i},${i} ${i + 10},${i + 10}`).join('\n'))
  ok('100 sketch strokes kept', sk.all.length === 100 && sk.errors.length === 0)
  const pts = D.compile('path p #black: ' + Array.from({ length: 200 }, (_, i) => `${i * 4},${100 + (i * 37) % 200}`).join(' '))
  ok('200-point stroke kept whole', pts.all[0].points.length === 200)
}
console.log(`board-no-limits: ${n} passed`)
