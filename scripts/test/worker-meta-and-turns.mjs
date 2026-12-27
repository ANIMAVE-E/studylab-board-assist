// Regression tests for Cloudflare Worker API routes (/api/provider + /api/meta alias, /api/tutor, /api/assist-boards)
// and learner-turn classification cases from real board sessions.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import worker from '../../worker.js'

const assets = { fetch: () => new Response('asset-ok', { status: 200 }) }
const envNoKey = { ASSETS: assets }
const envWithKey = { ASSETS: assets } // no server provider key anymore

// 1. User API keys: no server key; per-request x-user-api-key only.
let res = await worker.fetch(new Request('https://example.test/api/provider'), envNoKey)
assert.equal(res.status, 200)
const health = await res.json()
assert.equal(health.configured, false)
assert.equal(health.userKeyRequired, true)
assert.deepEqual(health.providers.map((x) => x.id), ['meta', 'claude', 'gemini', 'chatgpt'])
assert.ok(health.providers.every((x) => x.available === false && x.userKey === true))

res = await worker.fetch(new Request('https://example.test/api/meta'), envWithKey)
assert.equal(res.status, 200)
assert.equal((await res.json()).configured, false)

res = await worker.fetch(new Request('https://example.test/api/meta', { method: 'POST', body: '{}' }), envNoKey)
assert.equal(res.status, 401)
assert.equal((await res.json()).error, 'api_key_required')

res = await worker.fetch(new Request('https://example.test/api/meta', { method: 'POST', body: '{bad',
  headers: { 'x-user-api-key': 'fake-test-key' } }), envWithKey)
assert.equal(res.status, 400)

// 2. /api/tutor info/fallback (no 404 console errors on Worker)
res = await worker.fetch(new Request('https://example.test/api/tutor?info=1&for=assist'), envWithKey)
assert.equal(res.status, 200)
const tutorInfo = await res.json()
assert.equal(tutorInfo.mode, 'user-api-keys')
assert.equal(tutorInfo.providers.length, 4)
assert.ok(tutorInfo.providers.every((x) => x.available === false))
assert.deepEqual(tutorInfo.choices.efforts, ['low', 'medium', 'high', 'max'])

res = await worker.fetch(new Request('https://example.test/api/tutor', { method: 'POST', body: '{}' }), envWithKey)
assert.equal(res.status, 501)

// 3. /api/assist-boards local-only mode
// No CHAT_STORE binding: explicit 501 + local-only header (client
// checks the header and stays on-device; see board-server.mjs).
res = await worker.fetch(new Request('https://example.test/api/assist-boards'), envWithKey)
assert.equal(res.status, 501)
assert.equal(res.headers.get('x-assist-boards-mode'), 'local-only')
assert.equal((await res.json()).error, 'local_only')

res = await worker.fetch(new Request('https://example.test/api/assist-boards', { method: 'PUT', body: '{}' }), envWithKey)
assert.equal(res.status, 501)
assert.equal(res.headers.get('x-assist-boards-mode'), 'local-only')

// 4. Static asset passthrough
res = await worker.fetch(new Request('https://example.test/public/study/'), envNoKey)
assert.equal(res.status, 200)
assert.equal(await res.text(), 'asset-ok')

// 5. Turn classifier & preference regressions from real chats/logs
const sandbox = { window: {}, console, Date, Math, JSON, RegExp, Object, Array, String, Number, Boolean, Error, Promise, setTimeout, clearTimeout }
sandbox.window = sandbox
sandbox.SL = {}
vm.runInNewContext(fs.readFileSync(new URL('../../public/study/agentcore.js', import.meta.url), 'utf8'), sandbox)
const agent = sandbox.SL.agent

const waitingSession = {
  v: 1,
  sessionId: 's1',
  topic: 'Load Balancing',
  phase: 'waiting_answer',
  pendingCheck: { id: 'check-1', question: 'After I draw, what do you do next?', visibleElementId: 'q1', attempts: 0 },
}

const cases = [
  ['Mmm teach me loadbalancing', 'new-topic', null],
  ['First tell me the full concept then you can ask questions', 'clarification', 'defer'],
  ['Grading again meaning', 'clarification', null],
  ['Clean the bord and teach me the load balancing', 'new-topic', null],
  ['Where did you saved my answer', 'clarification', null],
  ['I already give answer', 'clarification', null],
  ['What happened', 'clarification', null],
  ['Why did you stoped', 'clarification', null],
  ['Why are you stuck', 'clarification', null],
  ['Hlo', 'message', null],
  ['Hloo', 'message', null],
  ['Hii', 'message', null],
  ['Array is sett of instructions', 'answer', null],
  ['It distributes incoming traffic across multiple servers', 'answer', null],
  ['I am ready for questions', 'clarification', 'allow'],
  ['samajh nahi aaya', 'confusion', null],
  ['aage badho', 'continue', null],
]

for (const [text, expectedKind, expectedPref] of cases) {
  assert.equal(agent.classifyLearnerTurn(text, waitingSession), expectedKind, `classifyLearnerTurn(${JSON.stringify(text)})`)
  assert.equal(agent.questionPreference(text), expectedPref, `questionPreference(${JSON.stringify(text)})`)
}

console.log(`worker-meta-and-turns: passed (${cases.length} turn cases + Worker routes)`)
