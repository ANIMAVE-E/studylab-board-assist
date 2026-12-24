// Qwen integration tests: Worker /api/qwen with a mocked upstream
// (no live Kaggle call, no real key) + client think-strip/SSE helpers
// + picker/routing wiring in boardpage.js.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import worker from '../../worker.js'
import qwen from '../../public/study/qwen-client.js'

const assets = { fetch: () => new Response('asset-ok', { status: 200 }) }
const post = (body) => new Request('https://example.test/api/qwen',
  { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body) })
const msgs = [{ role: 'system', content: 'board tools…' },
  { role: 'user', content: 'Hi' }]

// 1. Missing key -> clear 501, no upstream call.
let upstreamCalls = 0
globalThis.fetch = async () => { upstreamCalls++; throw new Error('must not call') }
let res = await worker.fetch(post({ messages: msgs }), { ASSETS: assets })
assert.equal(res.status, 501)
let j = await res.json()
assert.equal(j.error, 'qwen_key_not_configured')
assert.match(j.message, /QWEN_API_KEY/)
assert.match(j.message, /Production runtime/)
assert.equal(upstreamCalls, 0)

// Health probe never leaks the key.
res = await worker.fetch(new Request('https://example.test/api/qwen'),
  { ASSETS: assets, QWEN_API_KEY: 'test-key-not-real' })
j = await res.json()
assert.equal(j.configured, true)
assert.ok(!JSON.stringify(j).includes('test-key-not-real'))

// 2. Non-streaming: auth header, model mapping, think stripped.
let seen = null
globalThis.fetch = async (url, init) => {
  seen = { url, init }
  return Response.json({ model: 'Qwen3.8-27B', choices: [{ finish_reason: 'stop',
    message: { content: '<think>reasoning here</think>\nHello from Qwen' } }] })
}
res = await worker.fetch(post({ model: 'qwen3.8-27b', messages: msgs,
  temperature: 0.4, max_tokens: 99999 }),
  { ASSETS: assets, QWEN_API_KEY: 'test-key-not-real',
    QWEN_BASE_URL: 'https://tunnel.example/' })
assert.equal(res.status, 200)
j = await res.json()
assert.equal(j.text, 'Hello from Qwen')
assert.equal(j.thinking, 'reasoning here')
assert.equal(seen.url, 'https://tunnel.example/v1/chat/completions')
assert.equal(seen.init.headers.Authorization, 'Bearer test-key-not-real')
const sent = JSON.parse(seen.init.body)
assert.equal(sent.model, 'Qwen3.8-27B Q4_K_M')
assert.equal(sent.max_tokens, 1200) // default effort low budget
assert.equal(sent.reasoning_effort, 'low')
assert.equal(sent.chat_template_kwargs.enable_thinking, false)
assert.match(sent.messages.at(-1).content, /Reasoning effort: low/)
assert.equal(sent.messages.length, 3) // + effort instruction

// 3. Streaming passes SSE through untouched (client strips think).
const sse = 'data: {"choices":[{"delta":{"content":"<think>a"}}]}\n\n' +
  'data: {"choices":[{"delta":{"content":"</think>Hi"},"finish_reason":"stop"}]}\n\n' +
  'data: [DONE]\n\n'
globalThis.fetch = async () => new Response(sse,
  { headers: { 'content-type': 'text/event-stream' } })
res = await worker.fetch(post({ messages: msgs, stream: true }),
  { ASSETS: assets, QWEN_API_KEY: 'test-key-not-real' })
assert.equal(res.status, 200)
assert.equal(await res.text(), sse)

// 4. Upstream down (Kaggle stopped) -> understandable 502.
globalThis.fetch = async () => { throw new Error('fetch failed') }
res = await worker.fetch(post({ messages: msgs }),
  { ASSETS: assets, QWEN_API_KEY: 'test-key-not-real' })
assert.equal(res.status, 502)
j = await res.json()
assert.equal(j.error, 'qwen_upstream_unreachable')
assert.match(j.message, /Kaggle session may have stopped/)
assert.match(j.message, /QWEN_BASE_URL/)

// 5. Key rejected -> 401 with update instruction, key never echoed.
globalThis.fetch = async () => Response.json(
  { error: { message: 'bad key Bearer test-key-not-real' } }, { status: 401 })
res = await worker.fetch(post({ messages: msgs }),
  { ASSETS: assets, QWEN_API_KEY: 'test-key-not-real' })
assert.equal(res.status, 401)
j = await res.json()
assert.equal(j.error, 'qwen_key_rejected')
assert.ok(!JSON.stringify(j).includes('test-key-not-real'))

// 5b. Effort mapping: high raises budget + thinking on; upstream 400
// on optional params retries without them, budget/instruction kept.
let calls = []
globalThis.fetch = async (url, init) => {
  calls.push(JSON.parse(init.body))
  if (calls.length === 1) return Response.json({ error: { message: 'unknown field' } }, { status: 400 })
  return Response.json({ choices: [{ message: { content: 'ok' } }] })
}
res = await worker.fetch(post({ messages: msgs, effort: 'high', max_tokens: 8000 }),
  { ASSETS: assets, QWEN_API_KEY: 'test-key-not-real' })
assert.equal(res.status, 200)
assert.equal(calls.length, 2)
assert.equal(calls[0].reasoning_effort, 'high')
assert.equal(calls[0].max_tokens, 5000)
assert.equal(calls[0].chat_template_kwargs.enable_thinking, true)
assert.equal(calls[1].reasoning_effort, undefined)
assert.equal(calls[1].max_tokens, 5000)
assert.match(calls[1].messages.at(-1).content, /Reasoning effort: high/)
assert.equal(qwen.effort('max').maxTokens, 8000)
assert.equal(qwen.effort('bogus').maxTokens, 1200)

// 6. Bad body / empty messages.
res = await worker.fetch(post({ messages: [] }),
  { ASSETS: assets, QWEN_API_KEY: 'test-key-not-real' })
assert.equal(res.status, 400)

// 7. Client helpers: think split (closed, streaming-partial, none),
// SSE delta extraction, plain-word errors.
assert.deepEqual(qwen.splitThink('<think>x</think>Answer'),
  { thinking: 'x', text: 'Answer', pending: false })
assert.deepEqual(qwen.splitThink('<think>still reasoning'),
  { thinking: 'still reasoning', text: '', pending: true })
assert.deepEqual(qwen.splitThink('plain'), { thinking: '', text: 'plain', pending: false })
assert.equal(qwen.splitThink('<thi').pending, true)
assert.equal(qwen.deltaText({ choices: [{ delta: { content: 'Hi' } }] }), 'Hi')
assert.equal(qwen.deltaText({ choices: [{ message: { content: 'Yo' } }] }), 'Yo')
assert.match(qwen.errorReason(501, { error: 'qwen_key_not_configured' }), /QWEN_API_KEY/)
assert.match(qwen.errorReason(502, { error: 'qwen_upstream_unreachable' }), /Kaggle/)
assert.match(qwen.errorReason(401, {}), /rejected the API key/)

// 8. Frontend wiring: picker entry, routing, think-strip, script tag.
const board = fs.readFileSync(new URL('../../public/study/boardpage.js', import.meta.url), 'utf8')
assert.match(board, /Qwen3\.8-27B/)
assert.match(board, /\/api\/qwen/)
assert.match(board, /SLQwen\.splitThink/)
assert.match(board, /ALL_MODELS = META_MODELS\.concat\(\[QWEN_MODEL\]\)/)
const index = fs.readFileSync(new URL('../../public/study/index.html', import.meta.url), 'utf8')
assert.match(index, /qwen-client\.js\?v=[0-9a-f]+/)
assert.ok(index.indexOf('qwen-client.js') < index.indexOf('boardpage.js'))

console.log('qwen-api: passed (worker route, think-strip, SSE, errors, wiring)')
