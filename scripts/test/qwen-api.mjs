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
assert.match(sent.messages[0].content, /Reasoning effort: low/)
assert.equal(sent.messages[0].role, 'system')
assert.equal(sent.messages.length, 2) // effort merged into first system, none appended after user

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
assert.match(calls[1].messages[0].content, /Reasoning effort: high/)
assert.equal(qwen.effort('max').maxTokens, 8000)
assert.equal(qwen.effort('bogus').maxTokens, 1200)

// 5c. Error kinds stay distinct: timeout vs tunnel-blocked (403)
// vs unreachable vs key-rejected (401 above).
globalThis.fetch = async () => {
  const e = new Error('The operation timed out'); e.name = 'TimeoutError'; throw e
}
res = await worker.fetch(post({ messages: msgs }),
  { ASSETS: assets, QWEN_API_KEY: 'test-key-not-real' })
assert.equal(res.status, 504)
j = await res.json()
assert.equal(j.error, 'qwen_upstream_timeout')
assert.equal(j.kind, 'timeout')
assert.match(j.message, /12 tokens\/sec/)

globalThis.fetch = async () => new Response(
  '<html><title>Attention Required! | Cloudflare</title>Your request was blocked.</html>',
  { status: 403, headers: { 'content-type': 'text/html' } })
res = await worker.fetch(post({ messages: msgs }),
  { ASSETS: assets, QWEN_API_KEY: 'test-key-not-real' })
assert.equal(res.status, 502)
j = await res.json()
assert.equal(j.error, 'qwen_tunnel_blocked')
assert.equal(j.kind, 'blocked')
assert.match(j.message, /not the model/)

globalThis.fetch = async () => Response.json(
  { error: { message: 'Invalid API key' } }, { status: 403 })
res = await worker.fetch(post({ messages: msgs }),
  { ASSETS: assets, QWEN_API_KEY: 'test-key-not-real' })
assert.equal(res.status, 401)
j = await res.json()
assert.equal(j.error, 'qwen_key_rejected')

// Qwen-only long timeouts: idle 180s, overall scales with effort
// budget at ~12 tok/s + headroom; other models keep board defaults.
assert.equal(qwen.timeouts('low').idle, 180000)
assert.ok(qwen.timeouts('low').overall >= 240000)
assert.ok(qwen.timeouts('max').overall > qwen.timeouts('high').overall)
assert.ok(qwen.timeouts('max').overall >= 800000)
assert.match(qwen.errorReason(504, { error: 'qwen_upstream_timeout' }), /timed out/)
assert.match(qwen.errorReason(502, { error: 'qwen_tunnel_blocked' }), /blocked/)
assert.match(qwen.errorReason(403, {}), /blocked/)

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
// Picker must stay visible after selecting Qwen: button is labelled
// with the selected model and tagged is-qwen-model, and phone CSS
// only hides the name for Meta (which shows the Meta mark instead).
assert.match(board, /is-qwen-model/)
assert.match(board, /qwenSel \? "Qwen3\.8-27B" : metaSel\(\)\.model/)
const boardCss = fs.readFileSync(new URL('../../public/study/boardpage.css', import.meta.url), 'utf8')
assert.doesNotMatch(boardCss, /\.bd-modelbtn \.bd-model-name \{display:none/)
assert.match(boardCss, /\.bd-modelbtn\.is-meta-model \.bd-model-name \{display:none!important;\}/)
assert.match(boardCss, /\.bd-modelbtn\.is-qwen-model \.bd-model-name \{display:block!important;/)
const index = fs.readFileSync(new URL('../../public/study/index.html', import.meta.url), 'utf8')
assert.match(index, /qwen-client\.js\?v=[0-9a-f]+/)
assert.ok(index.indexOf('qwen-client.js') < index.indexOf('boardpage.js'))

console.log('qwen-api: passed (worker route, think-strip, SSE, errors, wiring)')

// 9. Live-500 regressions: upstream 500 on optional params retries
// plain once; base URL pasted as full endpoint is normalized; client
// shows upstream 500 as server error, never "unreachable".
calls = []
globalThis.fetch = async (url, init) => {
  calls.push({ url, body: JSON.parse(init.body) })
  if (calls.length === 1) return new Response('Internal Server Error', { status: 500 })
  return Response.json({ choices: [{ message: { content: 'ok after retry' } }] })
}
res = await worker.fetch(post({ messages: [{ role: 'user', content: 'Hi' }], effort: 'low' }),
  { ASSETS: assets, QWEN_API_KEY: 'test-key-not-real',
    QWEN_BASE_URL: 'https://tunnel.example/v1/chat/completions/' })
assert.equal(res.status, 200)
j = await res.json()
assert.equal(j.text, 'ok after retry')
assert.equal(calls.length, 2)
assert.equal(calls[0].url, 'https://tunnel.example/v1/chat/completions')
assert.equal(calls[0].body.messages[0].role, 'system') // prepended, not after user
assert.equal(calls[1].body.reasoning_effort, undefined)
assert.equal(calls[1].body.chat_template_kwargs, undefined)
assert.match(qwen.errorReason(502, { error: 'qwen_upstream_error', upstream_status: 500,
  message: 'Qwen server error (HTTP 500): Internal Server Error' }), /HTTP 500/)
assert.doesNotMatch(qwen.errorReason(502, { error: 'qwen_upstream_error', upstream_status: 500,
  message: 'Qwen server error (HTTP 500)' }), /unreachable/)
console.log('qwen-api live-500 regressions: passed')

// 10. No-answer regressions (live 2026-12-24): upstream ignores
// stream:true, returns JSON whose content is reasoning with NO
// opening <think>, then </think>, then the answer.
assert.deepEqual(qwen.splitThink('greeting reasoning\n</think>\n\nHey!'),
  { thinking: 'greeting reasoning\n', text: 'Hey!', pending: false })
// Chunk-split tags: accumulate deltas, then split once.
let acc = ''
for (const d of ['<thi', 'nk>reas', 'oning</th', 'ink>Ans', 'wer']) acc += d
assert.equal(qwen.splitThink(acc).text, 'Answer')
acc = ''
for (const d of ['reason', 'ing</th', 'ink>\n\nHey!']) acc += d
assert.equal(qwen.splitThink(acc).text, 'Hey!')
assert.equal(qwen.splitThink(acc).thinking, 'reasoning')
// Only thinking arrived -> finalText shows it, never empty.
assert.equal(qwen.finalText('<think>only this').text, 'only this')
assert.equal(qwen.finalText('', 'reasoning field only').text, 'reasoning field only')
assert.equal(qwen.finalText('reasoning</think>').text, 'reasoning')
assert.equal(qwen.deltaText({ choices: [{ delta: { content: [{ type: 'text', text: 'Hi' }] } }] }), 'Hi')
assert.equal(qwen.reasoningText({ choices: [{ delta: { reasoning_content: 'r' } }] }), 'r')
// Worker: stream requested, upstream returns JSON completion.
globalThis.fetch = async () => Response.json({ model: 'Qwen3.8-27B Q4_K_M',
  choices: [{ finish_reason: 'stop', message: { role: 'assistant',
    content: 'The user said Hii.\n</think>\n\nHey! How is it going?' } }] })
res = await worker.fetch(post({ messages: msgs, stream: true, effort: 'low' }),
  { ASSETS: assets, QWEN_API_KEY: 'test-key-not-real' })
assert.equal(res.status, 200)
j = await res.json()
assert.equal(j.text, 'Hey! How is it going?')
assert.match(j.thinking, /user said Hii/)
// Worker non-stream: reasoning_content only -> text falls back.
globalThis.fetch = async () => Response.json({ choices: [{ finish_reason: 'stop',
  message: { content: '', reasoning_content: 'answer in reasoning' } }] })
res = await worker.fetch(post({ messages: msgs }),
  { ASSETS: assets, QWEN_API_KEY: 'test-key-not-real' })
j = await res.json()
assert.equal(j.text, 'answer in reasoning')
console.log('qwen-api no-answer regressions: passed')

// Board-action wiring: concrete [[draw]] example in tool knowledge +
// one repair round when a board request gets chat-only text.
{
  const bp = fs.readFileSync(new URL('../../public/study/boardpage.js', import.meta.url), 'utf8')
  assert.match(bp, /EXACT FORM \(copy it; NEVER a code fence/)
  assert.match(bp, /board-repair/)
  assert.match(bp, /repaired: true/)
  console.log('qwen board-action wiring: passed')
}

// 11. Oversized-context 500 (live 2026-12-24): total prompt >~25-30k
// chars 500s fast upstream. Worker caps prompt at 22k (board state
// shrunk first, question kept) and retries plain -> 14k -> minimal.
{
  const big = 'element '.repeat(4000)
  const seen = []
  globalThis.fetch = async (url, init) => {
    const b = JSON.parse(init.body); seen.push(b)
    const total = b.messages.reduce((n, m) => n + m.content.length, 0)
    if (total > 22000) return new Response('Internal Server Error', { status: 500 })
    return Response.json({ choices: [{ message: { content: 'shrunk ok' } }] })
  }
  res = await worker.fetch(post({ effort: 'low', stream: true, messages: [
    { role: 'system', content: 'sys '.repeat(1750) },
    { role: 'user', content: 'Explain firmware\n[Current board full state:\n' + big + ']' },
  ] }), { ASSETS: assets, QWEN_API_KEY: 'test-key-not-real' })
  assert.equal(res.status, 200)
  j = await res.json(); assert.equal(j.text, 'shrunk ok')
  const firstTotal = seen[0].messages.reduce((n, m) => n + m.content.length, 0)
  assert.ok(firstTotal <= 22000, 'prompt capped: ' + firstTotal)
  assert.match(seen[0].messages.at(-1).content, /Explain firmware/)
  assert.match(seen[0].messages.at(-1).content, /truncated to fit Qwen context/)
  // Ladder: 500 twice, then success on the smaller retry.
  let n = 0; const totals = []
  globalThis.fetch = async (url, init) => {
    const b = JSON.parse(init.body); n++
    totals.push(b.messages.reduce((a, m) => a + m.content.length, 0))
    if (n <= 2) return new Response('Internal Server Error', { status: 500 })
    return Response.json({ choices: [{ message: { content: 'ladder ok' } }] })
  }
  res = await worker.fetch(post({ effort: 'low', messages: [
    { role: 'system', content: 'sys '.repeat(1750) },
    { role: 'user', content: 'Explain firmware\n[Current board full state:\n' + big + ']' },
  ] }), { ASSETS: assets, QWEN_API_KEY: 'test-key-not-real' })
  assert.equal(res.status, 200)
  j = await res.json(); assert.equal(j.text, 'ladder ok')
  assert.ok(totals[2] <= 14000, 'shrunk retry: ' + totals[2])
  console.log('qwen-api oversized-context 500 regressions: passed')
}
