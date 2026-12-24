// N9 cross-surface matrix (deterministic, mocked model, no network/keys).
// Run: node scripts/test/cross-surface.mjs
// Wired into scripts/test/check.mjs (npm test / CI) and prepush.mjs.
// Asserts action/state per surface (route, offered tools, teach mode,
// enforce verdict, session grade), never source strings. Live Gemini /
// real-browser rows are NOT here — see brain/RELEASE-N9.md blockers.
import {
  answer, routePacks, offeredTools, systemFor, teachMode, enforceReply,
  enforceKind, BOARD_DRAW, assistScopeError, lessonPlan, completeLesson,
  learnerSignals, normalizeProviderResult, parseTextToolCalls,
  cleanTeacherSession, commitPendingCheck, applyCheckGrade,
  stopTeacherSession, verifyConceptFacts,
} from '../../tutor-server/tutor.mjs'

let passed = 0, failed = 0
const check = (name, cond, detail = '') => {
  if (cond) passed++
  else { failed++; console.error('FAIL cross-surface: ' + name + (detail ? ' [' + String(detail).slice(0, 300) + ']' : '')) }
}
const B = (q, extra = {}) => ({ mode: 'assist', surface: 'board', reads: [], question: q, history: [], ...extra })
const S = (surface, q, extra = {}) => ({ mode: 'assist', surface, reads: [], question: q, history: [], ...extra })
const noDraw = (b) => !offeredTools(b).includes('draw') && !systemFor(b).includes(BOARD_DRAW)
const DNS_DRAW = '[[draw]]\ntitle: DNS\nstep: :: DNS maps names to addresses so the browser can connect.\nbrowser[Browser] ->|name| dns[DNS resolver]\ndns -.->|IP address| browser\ntext explain[DNS maps names to addresses.]\ntext question[Why does the browser need an IP?]\n[[/draw]]\nCheck: Why does the browser need an IP?'

// ---- Board: short EN / Hindi / Hinglish / exact audit prompt ----
for (const q of ['DNS', 'मुझे DNS समझाओ', 'DNS samjhao', 'Load balancer',
  'Teach me system design from scratch. Draw and explain one idea at a time, like a teacher, and pause to check my understanding. Start with what happens when I open a website.']) {
  check('board interactive + draw offered: ' + q.slice(0, 40),
    teachMode(B(q)) === 'interactive' && routePacks(B(q)).tool === 'board-draw' &&
    offeredTools(B(q)).includes('draw') && systemFor(B(q)).includes(BOARD_DRAW))
}
check('board DNS concept accepted whole, no counter/HUD text, waits on Check',
  !enforceReply(B('DNS'), DNS_DRAW).repairHint &&
  !/\b(Step|concept|Chapter) \d+\/\d+|Replay|Next\/Previous/.test(DNS_DRAW) &&
  /Check: Why does the browser need an IP\?/.test(DNS_DRAW))
check('board Hindi topic canonicalises to DNS', learnerSignals(B('मुझे DNS समझाओ')).topic === 'DNS')

// ---- Board explicit modes: no compulsory tool, no hidden quiz keys ----
check('board text-only: no draw forced, draw stripped on final',
  teachMode(B('Just text, no drawing please: explain DNS')) === 'text-only' &&
  !enforceReply(B('Just text, no drawing please: explain DNS'),
    'DNS maps names to addresses so the browser can connect.\nCheck: Why does the browser need an IP?').repairHint &&
  !enforceReply(B('Just text, no drawing: explain DNS'), DNS_DRAW, { final: true }).text.includes('[[draw]]'))
check('board quiz: true quiz kind, rubric hidden, no draw grammar',
  teachMode(B('Quiz me on DNS with 5 questions')) === 'quiz' &&
  enforceKind(B('Quiz me on DNS with 5 questions')) === 'quiz' &&
  /rubric\/answers hidden/.test(systemFor(B('Quiz me on DNS'))) &&
  !systemFor(B('Quiz me on DNS')).includes(BOARD_DRAW))
check('board formative check is teaching, not quiz',
  teachMode(B('Check my understanding')) === 'interactive' &&
  enforceKind(B('Check my understanding')) !== 'quiz')
check('board critique/full/stop/thanks modes distinguished',
  teachMode(B('Critique my design')) === 'critique' &&
  teachMode(B('Give me the full lesson, no pauses')) === 'full' &&
  teachMode(B('Stop')) === 'stop' &&
  !enforceReply(B('Stop'), 'Stopped.').repairHint &&
  !enforceReply(B('thanks, that makes sense'), 'Glad it helped.').repairHint)

// ---- Board grading state: correct advances, wrong does not ----
{
  const base = cleanTeacherSession({ sessionId: 'n9', topic: 'DNS', phase: 'running' })
  const committed = commitPendingCheck(base,
    { id: 'q1', conceptId: 'dns', question: 'Why does the browser need an IP?', visibleElementId: 'question' },
    { ok: true, appliedIds: ['browser', 'dns', 'explain', 'question'], observation: { elements: [{ id: 'question', text: 'Why does the browser need an IP?' }] } })
  const sess = committed.session || committed
  check('board pending check commits only host-verified + waits',
    sess.phase === 'waiting_answer' && sess.pendingCheck &&
    sess.pendingCheck.visibleElementId === 'question', JSON.stringify(sess).slice(0, 200))
  const wrong = applyCheckGrade(sess, 'Not quite - an IP does not encrypt data.', { answerId: 'a-wrong' })
  const wrongSess = wrong.session || wrong
  check('board wrong answer does not advance / keeps pending concept',
    !wrong.advance && wrongSess.pendingCheck && wrongSess.pendingCheck.conceptId === 'dns',
    JSON.stringify(wrongSess).slice(0, 200))
  const right = applyCheckGrade(sess, 'Right - to find and connect to the server.', { answerId: 'a-right' })
  const rightSess = right.session || right
  check('board correct answer grades correct (advance allowed)',
    right.advance && right.grade.outcome === 'correct' && !rightSess.pendingCheck,
    JSON.stringify(rightSess).slice(0, 200))
  const stopped = stopTeacherSession(sess)
  check('board stop: phase stopped, no pending advance',
    (stopped.session || stopped).phase === 'stopped')
}

// ---- Editor: C++ / Square Star / Python, no board tags ----
for (const [label, q, reply] of [
  ['cpp starter reads input', 'C++ starter already reads input; what is the next step?',
    'Your starter already reads n with cin. Next, loop rows from 1 to n and print one row at a time.'],
  ['square star pattern', 'Square Star Pattern: hint for the next step',
    'For each of n rows, print n stars, then a newline. Try the outer row loop first.'],
  ['python loop', 'Python loop hint', 'Try for i in range(n): and print one row at a time.'],
]) {
  const b = S('editor', q)
  check('editor ' + label + ': no board draw, hint accepted, no DNS lesson',
    noDraw(b) && !enforceReply(b, reply).repairHint &&
    !/DNS maps/.test(enforceReply(b, reply).text))
}

// ---- DSA: hints, no leaked-solution forcing, no board ----
for (const [label, q, reply] of [
  ['binary search', 'Binary Search hint', 'Hint: compare the middle value, then discard half. What happens if the target is smaller?'],
  ['two sum', 'Two Sum hint, do not give the solution', 'Hint: for each value, what partner would reach the target, and have you seen it?'],
]) {
  const b = S('dsa', q)
  check('dsa ' + label + ': dsa-coach, no board draw, hint accepted',
    routePacks(b).domain === 'dsa-coach' && noDraw(b) && !enforceReply(b, reply).repairHint)
}

// ---- Lab: run ls / Terraform / short DNS / HLD separate path ----
for (const [label, q] of [['run ls', 'run ls'], ['terraform', 'Terraform plan?'],
  ['short dns', 'explain DNS'], ['hld lab', 'design a URL shortener in the HLD lab']]) {
  const b = S('lab', q)
  check('lab ' + label + ': lab surface, no board draw offered', noDraw(b) && routePacks(b).surface === 'lab')
}
check('lab short DNS concise accepted',
  !enforceReply(S('lab', 'explain DNS'), 'DNS maps names to IP addresses.').repairHint)

// ---- Neoco: navigation / concise DNS / real quiz, no board ----
check('neoco navigation routes site-nav, no board draw',
  routePacks({ mode: 'neoco', reads: [], question: 'where is the load balancer lesson?', history: [] }).domain === 'site-nav' &&
  noDraw({ mode: 'neoco', reads: [], question: 'where is the load balancer lesson?', history: [] }))
check('neoco concise DNS accepted, no coverage repair',
  !enforceReply({ mode: 'neoco', reads: [], question: 'explain DNS', history: [] },
    'DNS maps names to IP addresses so the browser can connect.').repairHint)
check('neoco real quiz is quiz domain',
  routePacks({ mode: 'neoco', reads: [], question: 'Quiz me on DNS with 5 questions', history: [] }).domain === 'quiz-check')

// ---- Admin / scope: learner never widened ----
check('admin animave: no learner packs, no board draw',
  routePacks({ mode: 'animave', reads: [], question: 'quiz me', history: [] }).packs.length === 0 &&
  !offeredTools({ mode: 'animave', reads: [], question: 'draw DNS', history: [] }).includes('draw'))
check('scope: assist off-surface refused, board allowed',
  !!assistScopeError({ mode: 'assist', surface: 'bogus' }) &&
  !assistScopeError({ mode: 'assist', surface: 'board' }) &&
  ['editor', 'dsa', 'lab'].every((s) => !offeredTools(S(s, 'draw DNS diagram')).includes('draw')))

// ---- Provider contract (mocked): OpenRouter native + JSON fallback ----
{
  const native = normalizeProviderResult('openai',
    { choices: [{ message: { content: 'hi', tool_calls: [{ id: 'c1', function: { name: 'draw', arguments: '{}' } }] }, finish_reason: 'tool_calls' }],
      usage: { prompt_tokens: 3, completion_tokens: 2 } },
    { provider: 'openrouter', model: 'example/model:free' })
  check('provider openrouter native: exact id/model/usage preserved',
    native.toolCalls[0].id === 'c1' && native.model === 'example/model:free' &&
    native.usage.totalTokens === 5 && native.complete === true)
  const trunc = normalizeProviderResult('openai',
    { choices: [{ message: { content: 'partial' }, finish_reason: 'length' }] },
    { provider: 'openrouter', model: 'example/model:free' })
  check('provider truncated finish is never complete', trunc.complete === false || trunc.truncated === true)
  const textCalls = parseTextToolCalls('[[draw]]\nstep: :: x\n[[/draw]]')
  check('provider text fallback parser returns array (no crash)', Array.isArray(textCalls))
}

// ---- Prior long-topic failures: WhatsApp/Uber/Instagram agenda shape ----
for (const topic of ['WhatsApp', 'Uber', 'Instagram']) {
  const q = 'Design ' + topic + ' for 2 billion users. Cover: requirements, estimation, APIs, storage, tradeoffs. Explain simple then deep.'
  const c = completeLesson(B(q),
    '[[draw]]\nstep: :: Requirements only: send and receive messages first.\nreq[Requirements]\n[[/draw]]')
  check('long-topic ' + topic + ': one concept, Check present, no chapter counter/filler',
    !/\b(Step|concept|Chapter) \d+\/\d+/.test(c.text) && /Check:/.test(c.text) &&
    (c.text.match(/^step:/gm) || []).length <= 1, c.text.slice(0, 200))
  check('long-topic ' + topic + ': plan topic retained', /Design/.test(lessonPlan(B(q)).topic))
}

// ---- Factuality spot row + mocked-model answer() end to end ----
check('factuality: false DNS flagged on board + editor',
  !verifyConceptFacts('DNS stores all website pages and processes HTTP requests.').ok &&
  !!enforceReply(S('editor', 'explain DNS'), 'DNS stores all website pages.').repairHint)
{
  let calls = 0
  const [status, out] = await answer(B('DNS'), async () => { calls++; return DNS_DRAW })
  check('mocked answer board DNS: 200, one call, draw+Check shipped, no counter',
    status === 200 && calls === 1 && out.text.includes('[[draw]]') &&
    /Check: Why does the browser need an IP/.test(out.text) &&
    !/\b(Step|Chapter) \d+\/\d+/.test(out.text), JSON.stringify(out).slice(0, 200))
  const [st2, out2] = await answer(S('editor', 'Python loop hint'),
    async () => 'Try for i in range(n): one row at a time.')
  check('mocked answer editor: 200, no board draw shipped',
    st2 === 200 && !out2.text.includes('[[draw]]'))
}

// ---- F5 learner memory and cross-persona generation isolation, real panel via VM ----
{
  const { readFileSync } = await import('node:fs')
  const { runInNewContext } = await import('node:vm')
  const stores = {}
  const window = { SL: { LS: { get: (k, d) => stores[k] ?? d,
    set: (k, v) => { stores[k] = v } }, ico: () => '', esc: String },
    addEventListener() {}, location: { hash: '#/code' } }
  let accountActive = true
  const SLSync = { capture: () => ({id:1,epoch:1}), current: () => accountActive }
  window.SLSync = SLSync
  window.window = window
  runInNewContext(readFileSync(new URL('../../public/study/assist.js', import.meta.url), 'utf8'), {
    window, SLSync, document: { readyState: 'loading', addEventListener() {},
      documentElement: { style: { setProperty() {} } } }, location: window.location,
    console, setTimeout, clearTimeout, innerWidth: 443 })
  const m = window.SL.assist.memory, T = window.SL.assist._test
  const pending = { t: 'DNS', k: 'preference', txt: 'likes network examples' }
  check('panel memory clear also forgets pending proposal', m.propose([pending]) === 'pending' &&
    (m.clear(), m.pending().length === 0) && m.propose([pending]) === 'none')
  const old = { t: 'DNS', k: 'note', txt: 'forgotten fact', ts: Date.now() }
  check('panel memory restore filters tombstoned item and proposal',
    T.memNorm({ items: [old], pending: [old], tomb: ['dns|forgotten fact'] }).items.length === 0 &&
    T.memNorm({ items: [old], pending: [old], tomb: ['dns|forgotten fact'] }).pending.length === 0)
  window.SL.viewAs = true
  const other = { t: 'HTTP', k: 'preference', txt: 'short analogies' }
  check('panel view-as cannot claim memory save or proposal', m.add(other) === false &&
    m.propose([other]) === 'off' && m.decide('save') === 'none' && m.list().length === 0)
  window.SL.viewAs = false
  accountActive = false
  check("panel disconnected account cannot claim memory saved",m.propose([other]) === "off" && m.add(other) === false)
  accountActive = true
  const token = { qid: 'q1', persona: 'assist', chat: 'chat-a', account: '1', viewAs: false, epoch: 2 }
  check('panel response scope: same active request only', T.scopeMatches(token, {...token}) &&
    !T.scopeMatches(token, {...token, persona:'neoco'}) &&
    !T.scopeMatches(token, {...token, chat:'chat-b'}) &&
    !T.scopeMatches(token, {...token, account:'2'}) &&
    !T.scopeMatches(token, {...token, viewAs:true}) &&
    !T.scopeMatches(token, {...token, epoch:3}) &&
    !T.scopeMatches(token, {...token, qid:'q2'}))
}

console.log('cross-surface: ' + passed + ' passed, ' + failed + ' failed')
process.exit(failed ? 1 : 0)
