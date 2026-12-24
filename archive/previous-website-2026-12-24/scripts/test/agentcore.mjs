import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const script = readFileSync(new URL('../../public/study/agentcore.js', import.meta.url), 'utf8')
const window = {}
const requests = []
runInNewContext(script, { window, fetch: async (url, init) => {
  requests.push([url, JSON.parse(init.body), init.credentials])
  return new Response(JSON.stringify({ text: 'Answer' }), { headers: { 'x-tutor-left': '3' } })
} })
const body = { mode: 'assist_page', question: 'Here is the page.', history: [{ role: 'user', text: 'What is here?' }] }
let left
assert.equal((await window.SL.agent.json(body, undefined, h => { left = h.get('x-tutor-left') }))._status, 200)
assert.equal(left, '3')
assert.deepEqual(requests, [['/api/tutor', body, 'same-origin']])
const events = []
await window.SL.agent.run({
  limit: 1, ask: async result => result ? 'Done' : 'Read',
  parse: text => text === 'Read' ? { tool: 'read' } : { text },
  execute: async () => 'file contents', emit: (name, value) => events.push([name, value])
})
assert.deepEqual(events.map(([name]) => name), ['tool-start', 'tool-done', 'text', 'done'])
// R2: streamed done replacement + memory/hooks/context extras ride the result
{
  const w2 = {}
  runInNewContext(script, { window: w2, TextDecoder, TextEncoder, fetch: async () => new Response(
    'event: text\ndata: "partial [P9]"\n\nevent: done\ndata: {"text":"corrected","memory":[{"t":"dns","k":"preference","txt":"examples"}],"hooks":[{"id":"check.citations","action":"strip"}]}\n\n',
    { headers: { 'content-type': 'text/event-stream' } }) })
  const j = await w2.SL.agent.json({ mode: 'assist', question: 'hi' })
  assert.equal(j.text, 'corrected')
  assert.equal(j.memory[0].t, 'dns')
  assert.equal(j.hooks[0].id, 'check.citations')
}

// Typed live teacher decisions/session/grade must survive SSE done transport.
{
  const w = {}
  const done = { text: '', boardDecision: { kind: 'ask', turnId: 'loop1',
    question: 'Why DNS?' }, teacherSession: { phase: 'running' },
    grade: { outcome: 'correct', checkId: 'check1', answerId: 'answer1' },
    logicalTurnId: 'loop1', providerResult: { complete: true } }
  runInNewContext(script, { window: w, TextDecoder, TextEncoder,
    fetch: async () => new Response('event: done\ndata: ' + JSON.stringify(done) + '\n\n',
      { headers: { 'content-type': 'text/event-stream' } }) })
  const j = await w.SL.agent.json({ mode: 'assist_data', teacherLoop: true })
  assert.deepEqual(JSON.parse(JSON.stringify(j.boardDecision)), done.boardDecision)
  assert.deepEqual(JSON.parse(JSON.stringify(j.teacherSession)), done.teacherSession)
  assert.equal(j.grade.checkId, 'check1')
  assert.equal(j.logicalTurnId, 'loop1')
}

// fix-all F: weak-model actions JSON repaired client-side too (no repair round for punctuation)
{
  const agent = window.SL.agent
  assert.equal(agent.repairActsJson("[{do:'tap',ref:'#3',}]")[0].do, 'click')
  assert.equal(agent.repairActsJson('[{"do":"click","ref":3},{"do":"fill","ref":5,"text":"x"').length >= 1, true)
  assert.equal(agent.toolIssue('```actions\n[{do:\'tap\',ref:3}]\n```', 'assist'), null)
  assert.equal(agent.toolIssue('```actions\n[{"do":"point","ref":3}]', 'assist'), null) // unclosed but parseable: salvaged
}


// gap-fix A: streamed <lesson> tags (split across chunks) never reach user text
{
  const agent = window.SL.agent
  const full = 'Start. <lesson>obj O1: hidden plan</lesson>Real answer. Takeaway: caching trades freshness for speed.'
  for (let cut = 0; cut <= full.length; cut++) {
    const st = agent.lessonStripper()
    const joined = st.feed(full.slice(0, cut)) + st.feed(full.slice(cut)) + st.flush()
    assert.ok(!/<\s*\/?\s*l/i.test(joined) && !joined.includes('hidden plan') && joined.includes('Real answer'),
      'lesson tag split at ' + cut + ' leaked: ' + joined)
  }
  assert.equal(agent.stripLessonTags('Hi <lesson>secret'), 'Hi ')
  assert.ok(agent.stripLessonTags('```html\n<lesson>x</lesson>\n```').includes('<lesson>x</lesson>'))
  // partialView hides angle + [[lesson]] specs, closed or still being typed
  assert.ok(!agent.partialView('Answer <lesson>obj O1: secret</lesson> more').includes('secret'))
  assert.ok(!agent.partialView('[[lesson]]\nobj O1: secret plan').includes('secret'))
  assert.ok(!agent.partialView('Answer [[les').includes('[['))
  assert.ok(!agent.partialView('Answer <les').includes('<les'))
  // SSE stream: tag split across text events; onText partials stay clean; signals ride done
  const w3 = {}, partials = []
  const ev = (t) => 'event: text\ndata: ' + JSON.stringify(t) + '\n\n'
  runInNewContext(script, { window: w3, TextDecoder, TextEncoder, fetch: async () => new Response(
    ev('Caching stores copies. <le') + ev('sson>obj O1: secret plan</les') +
    ev('son>Takeaway: caching trades freshness for speed.') +
    'event: done\ndata: {"signals":{"rung":1,"confused":true}}\n\n',
    { headers: { 'content-type': 'text/event-stream' } }) })
  const j = await w3.SL.agent.json({ mode: 'assist', question: 'caching?' }, undefined, undefined,
    (t) => partials.push(t))
  assert.ok(partials.every((t) => !t.includes('secret') && !/<\s*\/?\s*l/i.test(t)), JSON.stringify(partials))
  assert.ok(!j.text.includes('secret') && j.text.includes('Takeaway: caching trades freshness for speed.'))
  assert.equal(j.signals.rung, 1)
  // JSON (non-stream) reply with an angle-lesson leak is stripped too
  const w4 = {}
  runInNewContext(script, { window: w4, fetch: async () => new Response(
    JSON.stringify({ text: 'Answer. <lesson>obj O1: secret</lesson> Done.' }),
    { headers: { 'content-type': 'application/json' } }) })
  const j4 = await w4.SL.agent.json({ mode: 'assist', question: 'hi' })
  assert.ok(!j4.text.includes('secret') && j4.text.includes('Done.'))
}

console.log('agent core tests: all passed (incl. gap-fix A lesson-stream)')
const parse = window.SL.agent.parse
const valid = [
  ['[[ws.read: a]]', 'read'], ['[[ ws.read : x ]]', 'read'], ['[[WS.READ:x]]', 'read'],
  ['- `[[ws.read: x]]`', 'read'], ['1. [[ws.find: x]]', 'find'], ['* [[ws.list: ]]', 'list'],
  ['+ [[ws.outline: x]]', 'outline'], ['[[ws.grep: x]]', 'grep'], ['[[check]]', 'check'],
  ['[[ws.delete: x]]', 'delete'], ['[[ws.write: file]]\n```txt\nnew\n```', 'write'],
  ['[[ws.append: file]]\n~~~txt\nnew\n~~~', 'append'], ['[[ws.edit: a]]\n```old\nx\n```\n```new\ny\n```', 'edit']
]
for (const [text, op] of valid) {
  assert.equal(parse(text).tool.op, op)
  assert.equal(parse(text).tool.error, undefined)
}
assert.equal(parse('```text\n[[ws.delete: x]]\n```').tool, undefined)
assert.equal(parse('~~~~text\n~~~\n[[ws.delete: x]]\n~~~~').tool, undefined)
assert.match(parse('[[ws.chmod: x]]').tool.error, /Unknown tool/)
for (const [text, op] of [['[[ws.symbols: parseDate]]', 'symbols'], ['[[ws.refs: parseDate]]', 'refs'], ['[[ws.rename: a | b]]', 'rename'], ['[[learn: tech_choices | Use Go]]', 'learn'], ['[[learn.list]]', 'learn.list'], ['[[learn.forget: 3]]', 'learn.forget'], ['[[research: how uploads work]]', 'research'], ['[[review]]', 'review']]) {
  assert.equal(parse(text).tool.op, op); assert.equal(parse(text).tool.error, undefined)
}
{ const h = parse('[[helpers]]\n```\nsummarise A\nsummarise B\n```').tool; assert.equal(h.op, 'helpers'); assert.equal(h.text, 'summarise A\nsummarise B') }
assert.match(parse('[[ws.write: x]]').tool.error, /block/)
assert.match(parse('[[ws.edit: x]]\n```old\nx\n```').tool.error, /block/)

for (const name of ['search', 'read', 'lesson', 'my', 'admin', 'open', 'look', 'mark', 'recall', 'helper', 'web', 'file']) {
  assert.deepEqual({ ...parse('[[ ' + name + ' : example ]]').tool }, { op: name, arg: 'example', site: true })
}
assert.equal(parse('[[run: bash]]\n~~~bash\nread -r line\n~~~\n~~~input\nhello\n~~~').tool.stdin, 'hello')

// fix-long4 C: stream interruption recovery contract (panel auto-resume relies on it)
{
  const ev = (t) => 'event: text\ndata: ' + JSON.stringify(t) + '\n\n'
  const runStream = async (body) => {
    const w = {}
    runInNewContext(script, { window: w, TextDecoder, TextEncoder, fetch: async () => new Response(body,
      { headers: { 'content-type': 'text/event-stream' } }) })
    return w.SL.agent.json({ mode: 'assist', question: 'hi' })
  }
  // EOF with no done: incomplete + retryable, partial scrubbed of raw spec
  let j = await runStream(ev('Feed ranking. [[agenda: {"topic":"Instagram","items":["Feed","Feed"]}]') + ev(' more [[web: x]] text'))
  assert.equal(j.incomplete, true)
  assert.equal(window.SL.agent.isRetryable(j), true)
  assert.ok(!j.partial.includes('[[agenda') && !j.partial.includes('"items"'), 'partial leak: ' + j.partial)
  // server error event mid-stream: partial kept scrubbed, quota errors never auto-retry
  j = await runStream(ev('Partial chapter words. ') + 'event: error\ndata: {"error":"quota exceeded"}\n\n')
  assert.equal(j._status, 502)
  assert.ok(j.partial.includes('Partial chapter words'))
  assert.equal(window.SL.agent.isRetryable(j), false)
  j = await runStream(ev('Partial. ') + 'event: error\ndata: {"error":"model unavailable"}\n\n')
  assert.equal(window.SL.agent.isRetryable(j), true)
  // done with no words = interrupted, not a finished chapter
  j = await runStream('event: done\ndata: {}\n\n')
  assert.equal(j.incomplete, true)
  assert.equal(window.SL.agent.isRetryable(j), true)
  // bare agenda object + inline internal tags never show in a partial
  const pv = window.SL.agent.partialView('Words [[web: secret query]] more.\n{"topic":"Instagram","items":["Feed","Stories"],"chapter":2}\nAfter.')
  assert.ok(!pv.includes('secret query') && !pv.includes('"items"') && pv.includes('After.'), 'partialView leak: ' + pv)
  assert.ok(!window.SL.agent.scrubLeaks('Hi [[agenda]] there').includes('[['))
  assert.ok(!window.SL.agent.scrubLeaks('[[lesson]]\nobj O1: secret plan\n[[/lesson]]Real.').includes('secret'))
  console.log('agent core tests: fix-long4 stream interruption passed')
}

// fix-long5 A: page-tag + retry-noise scrub, partial tag split across chunks
{
  assert.ok(!window.SL.agent.scrubLeaks('Hi [[page: board]] there [[page]] end').includes('[['))
  assert.ok(!window.SL.agent.scrubLeaks('Hi <page>secret ctx</page> there').includes('secret'))
  const noisy = window.SL.agent.scrubLeaks('Retrying attempt 2...\n[stream interrupted]\nA retry must not duplicate the trip.')
  assert.ok(!/Retrying|interrupted/.test(noisy) && noisy.includes('A retry must not duplicate'), noisy)
  const pv = window.SL.agent.partialView('Words [[page: board]] more.\nRetrying...\nAfter. [[pa')
  assert.ok(!pv.includes('[[pa') && !pv.includes('page:') && !/Retrying/.test(pv) && pv.includes('After.'), pv)
  const ev = (t) => 'event: text\ndata: ' + JSON.stringify(t) + '\n\n'
  const seen = []
  const w = {}
  runInNewContext(script, { window: w, TextDecoder, TextEncoder, fetch: async () => new Response(
    ev('Matching pairs drivers. [[pa') + ev('ge: board]] Retrying attempt 2\n') +
    ev('Simple first: nearby driver wins.') + 'event: done\ndata: {}\n\n',
    { headers: { 'content-type': 'text/event-stream' } }) })
  const j = await w.SL.agent.json({ mode: 'assist', question: 'hi' }, null, null, (t) => seen.push(t))
  assert.ok(j.text.includes('Simple first') && !/\[\[pa|page:|Retrying/.test(j.text), j.text)
  assert.ok(seen.every((t) => !/\[\[pa|page:|Retrying/.test(t)), 'streamed leak: ' + seen.join('|'))
  console.log('agent core tests: fix-long5 page/retry scrub passed')
}

// Fix-loop: observe -> choose -> execute -> inspect -> correct once -> wait
{
  const order = []
  const okRun = await window.SL.agent.teachLoop({
    observe: async () => { order.push('observe'); return { ids: ['lb'] } },
    choose: async () => { order.push('choose'); return { draw: 'lb' } },
    execute: async () => { order.push('execute'); return { drawn: true } },
    inspect: async () => { order.push('inspect'); return { ok: true } },
    correct: async () => { order.push('correct'); return { draw: 'x' } }
  })
  assert.deepEqual(order, ['observe', 'choose', 'execute', 'inspect'])
  assert.equal(okRun.ok, true); assert.equal(okRun.waiting, true); assert.equal(okRun.corrections, 0)
  let tries = 0, feedback = null
  const fixed = await window.SL.agent.teachLoop({
    observe: async () => ({ ids: ['lb', 'db'] }),
    choose: async () => ({ draw: 'bad' }),
    execute: async (a) => a,
    inspect: async () => (++tries === 1
      ? { ok: false, code: 'unknown_id', errors: [{ code: 'unknown_id', fix: 'use lb' }] }
      : { ok: true }),
    correct: async (fb) => { feedback = fb; return { draw: 'lb' } }
  })
  assert.equal(fixed.ok, true); assert.equal(fixed.corrections, 1)
  assert.equal(feedback.code, 'unknown_id'); assert.deepEqual(feedback.known_ids, ['lb', 'db'])
  let tries2 = 0
  const stillBad = await window.SL.agent.teachLoop({
    observe: async () => ({ ids: [] }), choose: async () => ({}), execute: async (a) => a,
    inspect: async () => { tries2++; return { ok: false, code: 'geometry', errors: [] } },
    correct: async () => ({})
  })
  assert.equal(stillBad.ok, false); assert.equal(stillBad.corrections, 1); assert.equal(tries2, 2)
  console.log('agent core tests: fix-loop teachLoop observe-inspect-correct passed')
}


// N2 typed board contract mirror: single envelope, exact ids, stale
// revision, typed result -- unknown is actionable, never substituted.
{
  const agent = window.SL.agent
  const good = { kind: 'tool', turnId: 't1', actions: [
    { turnId: 't1', actionId: 'a1', expectedRevision: 'r7', op: 'add', payload: { id: 'dns', label: 'DNS' } },
    { turnId: 't1', actionId: 'a2', expectedRevision: 'r7', op: 'connect',
      payload: { from: 'browser', to: 'dns', label: 'domain name' } }] }
  assert.equal(agent.validateBoardDecision(good, { knownIds: ['browser'], revision: 'r7' }).ok, true)
  const unknown = agent.validateBoardDecision({ kind: 'tool', turnId: 't1', actions: [
    { actionId: 'a1', expectedRevision: 'r7', op: 'erase', payload: { id: 'dnss' } }] },
    { knownIds: ['dns'], revision: 'r7' })
  assert.equal(unknown.ok, false); assert.equal(unknown.errors[0].code, 'unknown_id')
  assert.equal(agent.validateBoardDecision(good, { knownIds: ['browser'], revision: 'r8' })
    .errors.some((e) => e.code === 'stale_revision'), true)
  assert.equal(agent.parseBoardEnvelope('[[draw]]\na[A]\n[[/draw]]\n[[draw]]\nb[B]\n[[/draw]]')
    .errors[0].code, 'multiple_draw_blocks')
  assert.equal(agent.parseBoardEnvelope('[[draw]]\na[A]\n[[/draw]]\n[[web: dns]]')
    .errors[0].code, 'mixed_read_write')
  assert.equal(agent.parseBoardEnvelope('[[lesson]]\nobj O1: x\n[[/lesson]]\n[[draw]]\na[A]\n[[/draw]]').ok, true)
  assert.equal(agent.validateBoardResult({ turnId: 't1', actionId: 'a1', ok: false,
    revision: 'r7', appliedIds: [], error: { code: 'unknown_id', message: 'x', recoverable: true } },
    { turnId: 't1' }).ok, true)
  assert.equal(agent.validateBoardResult({ turnId: 't1', actionId: 'a1', ok: true,
    appliedIds: [], error: null }, { turnId: 't2' }).ok, false)
  console.log('agent core tests: n2 typed board contract passed')
}


// N3 session mirror + turn gate with a fake clock: Stop during staggered
// append/camera/pulse/continue, pause holds future steps only, grading
// never advances on wrong, pending commits only after host verification.
{
  const agent = window.SL.agent
  const waiting = () => agent.cleanTeacherSession({ sessionId: 's1', topic: 'DNS',
    conceptIndex: 2, phase: 'waiting_answer', generation: 3,
    pendingCheck: { id: 'q1', question: 'Why does the browser need an IP?',
      visibleElementId: 'question', rubric: 'secret', attempts: 0 },
    camera: { scrollX: 5, scrollY: 6, zoom: 0.9 } })
  assert.equal('rubric' in waiting().pendingCheck, false)
  assert.equal(agent.applyCheckGrade(waiting(), 'Not quite.').session.conceptIndex, 2)
  assert.equal(agent.applyCheckGrade(waiting(), 'Partly right.').grade.outcome, 'partly_correct')
  assert.equal(agent.applyCheckGrade(waiting(), 'Right.').session.conceptIndex, 3)
  assert.equal(agent.applyCheckGrade(waiting(), '', { failed: true }).retryable, true)
  assert.equal(agent.applyCheckGrade(waiting(), null, { explicitSkip: true }).advance, true)
  assert.equal(agent.commitPendingCheck(
    { ...waiting(), pendingCheck: null, phase: 'running' },
    { id: 'q2', question: 'Why?', visibleElementId: 'question' },
    { ok: false }).ok, false)
  assert.equal(agent.commitPendingCheck(
    { ...waiting(), pendingCheck: null, phase: 'running' },
    { id: 'q2', question: 'Why?', visibleElementId: 'question' },
    { ok: true, verifiedIds: ['question'], generation: 3, observation: { elements: [{ id: 'question', text: 'Why?' }] } }).session.phase, 'waiting_answer')
  assert.equal(agent.beginTeacherTurn(waiting(), '', { internal: true }).blocked, true)
  assert.equal(agent.resumeTeacherSession(agent.pauseTeacherSession(waiting())).phase,
    'waiting_answer')
  assert.equal(agent.resetTeacherSession(waiting()).pendingCheck, null)
  assert.equal(agent.classifyLearnerTurn('samajh nahi aaya', waiting()), 'confusion')
  assert.equal(agent.classifyLearnerTurn('aage badho', waiting()), 'continue')
  const migrated = agent.migrateTeacherSession({ agenda: { topic: 'DNS', conceptWait: 0,
    checkChapter: 0, checkQ: 'Why IP?', conceptIndex: 1,
    items: [{ id: 'dns-1', label: 'DNS', status: 'current' }] } })
  assert.equal(migrated.phase, 'waiting_answer')
  assert.equal(migrated.pendingCheck.question, 'Why IP?')

  // Fake clock: timers fire only when ticked; cleared timers can also be
  // fired manually to prove stale callbacks no-op after Stop.
  function fakeClock() {
    let now = 0, next = 1
    const timers = new Map()
    return {
      setTimeout(fn, ms) { const id = next++; timers.set(id, { fn, at: now + ms }); return id },
      clearTimeout(id) { timers.delete(id) },
      tick(ms) {
        now += ms
        for (const [id, t] of [...timers]) if (t.at <= now) { timers.delete(id); t.fn() }
      },
      fireAllStale() { for (const t of [...timers.values()]) t.fn() },
      pending() { return timers.size }
    }
  }
  class FakeAbort {
    constructor() { this.signal = { aborted: false } }
    abort() { this.signal.aborted = true }
  }
  { // Stop during staggered append (160ms) + camera + pulse + continue
    const clock = fakeClock()
    const gate = agent.createTurnGate({ setTimeout: clock.setTimeout,
      clearTimeout: clock.clearTimeout, AbortController: FakeAbort })
    const fired = []
    gate.appending = true
    const gen = gate.generation()
    const signal = gate.signal()
    gate.schedule(() => fired.push('append-second'), 160)
    gate.schedule(() => fired.push('camera'), 500)
    gate.schedule(() => fired.push('pulse'), 700)
    gate.schedule(() => fired.push('continue'), 900, { future: true })
    clock.tick(100)
    gate.stop()
    assert.equal(gate.appending, false)
    assert.equal(signal.aborted, true)
    assert.equal(gate.isCurrent(gen), false)
    assert.equal(gate.pending(), 0)
    clock.tick(5000)
    clock.fireAllStale()
    assert.deepEqual(fired, [])
    // Explicit resume: new generation work runs, old stays dead
    gate.resume()
    gate.schedule(() => fired.push('resumed'), 50)
    clock.tick(60)
    assert.deepEqual(fired, ['resumed'])
  }
  { // Pause holds future steps; current-step completion may finish
    const clock = fakeClock()
    const gate = agent.createTurnGate({ setTimeout: clock.setTimeout,
      clearTimeout: clock.clearTimeout, AbortController: FakeAbort })
    const fired = []
    gate.schedule(() => fired.push('append-second'), 160)
    gate.schedule(() => fired.push('continue'), 900, { future: true })
    gate.schedule(() => fired.push('retry'), 1500, { future: true })
    gate.pause()
    clock.tick(5000)
    assert.deepEqual(fired, ['append-second'])
    assert.equal(gate.pending(), 0)
  }
  { // Stop during grade/repair: abort signal flips, late result is stale
    const clock = fakeClock()
    const gate = agent.createTurnGate({ setTimeout: clock.setTimeout,
      clearTimeout: clock.clearTimeout, AbortController: FakeAbort })
    const gen = gate.begin()
    const signal = gate.signal()
    let applied = false
    gate.schedule(() => { if (gate.isCurrent(gen)) applied = true }, 300)
    gate.stop()
    clock.tick(1000)
    assert.equal(signal.aborted, true)
    assert.equal(applied, false)
  }
  console.log('agent core tests: n3 session/grading/stop fake-clock passed')
}


// N5 promoted: missing/throwing inspection is never ok/waiting, and the
// real loop validates before mutation, inspects the actual result,
// feeds typed errors back, corrects boundedly, explains on canvas,
// then waits. Stop prevents late execution.
{
  const agent = window.SL.agent
  const noInspect = await agent.teachLoop({
    observe: async () => ({ ids: [] }), choose: async () => ({ draw: 'a' }),
    execute: async () => { throw new Error('must not execute uninspected') }
  })
  assert.equal(noInspect.ok, false)
  assert.equal(noInspect.waiting, false)
  assert.equal(noInspect.code, 'inspect_missing')
  const throwing = await agent.teachLoop({
    observe: async () => ({ ids: [] }), choose: async () => ({ draw: 'a' }),
    execute: async (a) => a,
    inspect: async () => { throw new Error('no scene') },
    correct: async () => ({})
  })
  assert.equal(throwing.ok, false)
  assert.equal(throwing.waiting, false)
  // Validate failure: nothing executes; correction re-observes first.
  {
    const order = []
    let round = 0
    const r = await agent.teachLoop({
      observe: async () => { order.push('observe'); return { ids: ['a'], revision: 'r' + round } },
      choose: async (state, feedback) => { order.push('choose:' + (feedback ? feedback.code : 'first')); return { kind: 'tool', actions: [{ op: 'add' }] } },
      validate: async () => (++round === 1
        ? { ok: false, errors: [{ code: 'unknown_id', message: 'nope' }] }
        : { ok: true }),
      execute: async () => { order.push('execute'); return { ok: true } },
      inspect: async () => { order.push('inspect'); return { ok: true } }
    })
    assert.equal(r.ok, true); assert.equal(r.waiting, true)
    assert.deepEqual(order, ['observe', 'choose:first', 'observe', 'choose:unknown_id', 'execute', 'inspect'])
  }
  // Execute failure still inspects what landed; explain phase runs
  // through the same cycle before waiting; events carry no raw text.
  {
    const scene = []
    let tries = 0
    const r = await agent.teachLoop({
      observe: async () => ({ ids: scene.slice(), revision: 'r' + scene.length }),
      choose: async () => ({ kind: 'tool', actions: [{ op: 'add', id: 'box' }] }),
      execute: async () => { if (++tries === 1) return { ok: false, error: { code: 'stale_revision', message: 'moved' } }; scene.push('box'); return { ok: true } },
      inspect: async (result) => ({ ok: !!(result && result.ok) && scene.includes('box') }),
      explain: async () => scene.includes('question') ? null
        : { kind: 'tool', actions: [{ op: 'add', id: 'question' }] },
      // explain execute/inspect reuse the same adapters: second
      // execute pushes via the wrapper below
    }).catch(e => ({ ok: false, err: String(e) }))
    assert.equal(r.ok, false) // explain execute did not add question: honest failure, not waiting
    assert.equal(r.waiting, false)
  }
  {
    const scene = []
    const r = await agent.teachLoop({
      observe: async () => ({ ids: scene.slice(), revision: 'r' + scene.length }),
      choose: async (state) => ({ kind: 'tool', turnId: 't1', expectedRevision: state.revision, actions: [{ actionId: 'a1', turnId: 't1', expectedRevision: state.revision, op: 'add',
        payload: { skeleton: { id: 'box', type: 'rectangle' } } }] }),
      execute: async (decision) => { decision.actions.forEach(a => scene.push(a.payload.skeleton.id)); return { ok: true } },
      inspect: async (result, state, decision) => ({
        ok: decision.actions.every(a => scene.includes(a.payload.skeleton.id)) }),
      explain: async (state) => ({ kind: 'tool', turnId: 't1', expectedRevision: state.revision, actions: [{ actionId: 'a2', turnId: 't1', expectedRevision: state.revision, op: 'add',
        payload: { skeleton: { id: 'question', type: 'text' } } }] })
    })
    assert.equal(r.ok, true); assert.equal(r.waiting, true)
    assert.deepEqual(scene, ['box', 'question'])
    assert.ok(r.events.every(e => !JSON.stringify(e).includes('question')),
      'progress events are safe summaries only')
  }
  // Stop mid-loop: no execute, no waiting.
  {
    let current = true, executed = false
    const r = await agent.teachLoop({
      isCurrent: () => current,
      observe: async () => { current = false; return { ids: [] } },
      choose: async () => ({ kind: 'tool', actions: [{ op: 'add' }] }),
      execute: async () => { executed = true; return { ok: true } },
      inspect: async () => ({ ok: true })
    })
    assert.equal(executed, false)
    assert.equal(r.stopped, true); assert.equal(r.waiting, false)
  }
  // Terminal reply decision waits after observation, no fake execute.
  {
    const r = await agent.teachLoop({
      observe: async () => ({ ids: ['a'] }),
      choose: async () => ({ kind: 'reply', text: 'answer' }),
      execute: async () => { throw new Error('no execute for reply') },
      inspect: async () => ({ ok: true })
    })
    assert.equal(r.ok, true); assert.equal(r.waiting, true)
  }
  console.log('agent core tests: n5 loop ok, 0 known-fail')
}

// F4 model-like chooser derives actions from actual observation and verified
// host results. No canned step index or prebuilt lesson queue.
{
  const agent = window.SL.agent
  const scene = new Map()
  let revision = 0, question = null
  const observe = async () => ({ revision: String(revision),
    elements: [...scene.values()], relations: [], question })
  const eventLog = []
  let calls = 0
  const action = (state, op, payload) => ({ kind: 'tool', turnId: 'f4',
    actions: [{ actionId: 'a' + calls, turnId: 'f4',
      expectedRevision: state.revision, op, payload }] })
  const opts = {
    turnId: 'f4', observe, emit: (name) => eventLog.push(name),
    decide: async (state, feedback) => {
      calls++
      const seen = state.elements.map(e => e.id)
      if (!seen.includes('browser')) return action(state, 'add', { id: 'browser' })
      assert.equal(feedback.ok, true)
      assert.equal(feedback.revision, state.revision)
      if (!seen.includes('resolver')) return action(state, 'add', { id: 'resolver' })
      if (!seen.includes('explain')) return { kind: 'explain', turnId: 'f4', text: 'DNS resolves a name.' }
      return { kind: 'ask', turnId: 'f4', question: 'Why do we need DNS?' }
    },
    execute: async (decision) => {
      const p = decision.actions[0].payload
      scene.set(p.id, { id: p.id }); revision++
      return { ok: true, appliedIds: [p.id] }
    },
    inspect: async (result) => ({ ok: result.appliedIds.every(id => scene.has(id)),
      observation: await observe() }),
    commitTerminal: async (decision) => {
      if (decision.kind === 'explain') scene.set('explain', { id: 'explain', text: decision.text })
      else {
        question = { id: 'q1', elementId: 'question', text: decision.question }
        scene.set(question.elementId, { id: question.elementId, text: question.text })
      }
      revision++
      return { ok: true, observation: await observe() }
    }
  }
  const done = await agent.runBoardTeacher(opts)
  assert.equal(done.ok, true)
  assert.equal(done.waiting, true)
  assert.equal(done.terminal, 'ask')
  assert.equal(calls, 4)
  assert.deepEqual(eventLog.filter(e => ['observe','choose','execute','inspect','terminal','wait'].includes(e)),
    ['observe','choose','execute','inspect','observe','choose','execute','inspect',
     'observe','choose','terminal','observe','choose','terminal','wait'])

  // A missing rendered observation never advances to another model decision.
  const broken = await agent.runBoardTeacher({ ...opts, maxCorrections: 0,
    decide: async state => action(state, 'add', { id: 'missing' }),
    inspect: async () => ({ ok: true }) })
  assert.equal(broken.ok, false)
  assert.equal(broken.waiting, false)
  assert.equal(broken.code, 'inspect_failed')

  // An apparently successful question that never appears on the actual board
  // must not turn the session into waiting.
  const ghost = await agent.runBoardTeacher({ ...opts, maxCorrections: 0,
    decide: async () => ({ kind: 'ask', turnId: 'f4', question: 'New question?' }),
    commitTerminal: async () => ({ ok: true, observation: await observe() }) })
  assert.equal(ghost.code, 'question_not_verified')
  assert.equal(ghost.waiting, false)

  let current = true, mutated = false
  const stopped = await agent.runBoardTeacher({ ...opts, isCurrent: () => current,
    decide: async state => { current = false; return action(state, 'add', { id: 'late' }) },
    execute: async () => { mutated = true; return { ok: true } } })
  assert.equal(stopped.stopped, true)
  assert.equal(mutated, false)
  console.log('agent core tests: F4 dynamic model-host feedback, verified terminal, Stop passed')
}
