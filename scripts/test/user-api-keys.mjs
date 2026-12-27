// User API keys: Settings entry, picker gating, per-request key
// forwarding for Meta/Claude/Gemini/ChatGPT. Fake keys only; the
// upstream fetch is mocked, no credits are spent.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import worker from '../../worker.js'

const assets = { fetch: () => new Response('asset-ok', { status: 200 }) }
const env = { ASSETS: assets }
const calls = []
let upstreamReply = null
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), init, body: JSON.parse(init.body) })
  return upstreamReply(url, init)
}
const post = (provider, key, body) => worker.fetch(new Request('https://example.test/api/provider', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-provider': provider,
    ...(key ? { 'x-user-api-key': key } : {}) },
  body: JSON.stringify(body),
}), env)
const ask = (model, extra = {}) => ({ model, stream: false, max_output_tokens: 100,
  reasoning: { effort: 'low' }, temperature: 0.4, top_p: 0.95,
  input: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'Hi' }], ...extra })

// No key: refused before any upstream call, exact user wording.
let res = await post('meta', '', ask('muse-spark-1.3'))
assert.equal(res.status, 401)
assert.equal((await res.json()).message, 'Please enter your API in settings')
assert.equal(calls.length, 0)

// Unknown provider / model not in that provider: refused, no upstream.
res = await post('nope', 'fake-key', ask('muse-spark-1.3'))
assert.equal(res.status, 400); assert.equal(calls.length, 0)
res = await post('claude', 'fake-key', ask('muse-spark-1.3'))
assert.equal(res.status, 400); assert.equal(calls.length, 0)

// Meta: Bearer user key, Responses body, no key in body.
upstreamReply = async () => Response.json({ status: 'completed', output_text: 'hello meta' })
res = await post('meta', 'fake-meta-key', ask('muse-spark-1.3'))
assert.equal(res.status, 200)
assert.equal((await res.json()).output_text, 'hello meta')
assert.equal(calls.at(-1).url, 'https://api.meta.ai/v1/responses')
assert.equal(calls.at(-1).init.headers.Authorization, 'Bearer fake-meta-key')
assert.ok(!calls.at(-1).init.body.includes('fake-meta-key'))

// ChatGPT: OpenAI Responses, max effort mapped, no temperature.
upstreamReply = async () => Response.json({ status: 'completed', output_text: 'hello gpt' })
res = await post('chatgpt', 'fake-openai-key', ask('gpt-5-mini', { reasoning: { effort: 'max' } }))
assert.equal(res.status, 200)
assert.equal(calls.at(-1).url, 'https://api.openai.com/v1/responses')
assert.equal(calls.at(-1).body.reasoning.effort, 'high')
assert.equal(calls.at(-1).body.temperature, undefined)

// Claude: x-api-key header, system split out, reply translated.
upstreamReply = async () => Response.json({ content: [{ type: 'text', text: 'hello claude' }],
  stop_reason: 'end_turn', usage: { input_tokens: 3, output_tokens: 2 } })
res = await post('claude', 'fake-claude-key', ask('claude-sonnet-4-5'))
assert.equal(res.status, 200)
const claudeJson = await res.json()
assert.equal(claudeJson.output_text, 'hello claude')
assert.equal(claudeJson.status, 'completed')
assert.equal(calls.at(-1).url, 'https://api.anthropic.com/v1/messages')
assert.equal(calls.at(-1).init.headers['x-api-key'], 'fake-claude-key')
assert.equal(calls.at(-1).body.system, 'sys')
assert.deepEqual(calls.at(-1).body.messages, [{ role: 'user', content: 'Hi' }])
assert.ok(!calls.at(-1).init.body.includes('fake-claude-key'))

// Gemini: x-goog-api-key header (never in URL), reply translated.
upstreamReply = async () => Response.json({ candidates: [{ content: { parts: [{ text: 'hello gemini' }] },
  finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 2 } })
res = await post('gemini', 'fake-gemini-key', ask('gemini-2.5-flash'))
assert.equal(res.status, 200)
assert.equal((await res.json()).output_text, 'hello gemini')
assert.ok(calls.at(-1).url.includes('/models/gemini-2.5-flash:generateContent'))
assert.ok(!calls.at(-1).url.includes('fake-gemini-key'))
assert.equal(calls.at(-1).init.headers['x-goog-api-key'], 'fake-gemini-key')
assert.equal(calls.at(-1).body.systemInstruction.parts[0].text, 'sys')

// Claude streaming translated to Responses SSE deltas + completed.
upstreamReply = async () => new Response(
  'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"hel"}}\n\n' +
  'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"lo"}}\n\n' +
  'data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":2}}\n\n',
  { headers: { 'content-type': 'text/event-stream' } })
res = await post('claude', 'fake-claude-key', ask('claude-sonnet-4-5', { stream: true }))
assert.equal(res.status, 200)
const sse = await res.text()
assert.ok(sse.includes('response.output_text.delta') && sse.includes('"hel"') && sse.includes('"lo"'))
assert.ok(sse.includes('response.completed') && sse.includes('hello'))

// Provider error: key redacted from the message handed back.
upstreamReply = async () => Response.json(
  { error: { message: 'invalid key fake-claude-key supplied' } }, { status: 401 })
res = await post('claude', 'fake-claude-key', ask('claude-sonnet-4-5'))
assert.equal(res.status, 401)
const errText = await res.text()
assert.ok(!errText.includes('fake-claude-key'), 'key never echoed')
assert.ok(errText.includes('Check the Claude API key in Settings'))

// Client contract: masked fields, local storage only, picker gating,
// grouped settings cards, composer untouched by this change.
const js = fs.readFileSync(new URL('../../public/study/boardpage.js', import.meta.url), 'utf8')
const css = fs.readFileSync(new URL('../../public/study/boardpage.css', import.meta.url), 'utf8')
for (const s of ['studylab:api-keys-v1', 'type="password" data-api-key-input',
  'x-user-api-key', 'Please enter your API in settings', 'savedProviders()',
  'mobile-apikeys', 'bd-set-card', 'bd-set-sec', 'API key saved for ',
  '(value not logged)'])
  assert.ok(js.includes(s), 'boardpage.js missing ' + s)
assert.ok(!js.includes('META_API_KEY'), 'no server Meta key in client')
// Picker never shows Auto / Meta via Cloudflare rows (2026-12-27 phone
// screenshots): only saved-key providers, else the enter-API row.
assert.ok(!js.includes('Meta via Cloudflare'), 'no Cloudflare model rows in picker')
assert.ok(!js.includes('Site default'), 'no Auto/site-default row in picker')
assert.ok(js.includes('is-nokey'), 'shelf no-key label styling hook')
for (const s of ['.bd-set-card{border-radius:22px', '.bd-apikeys__card{border-radius:20px',
  'text-transform:uppercase', '.bd-apikey+.bd-apikey::before'])
  assert.ok(css.includes(s), 'boardpage.css missing ' + s)
for (const s of ['max-height:min(72dvh,580px)', // compact board menu card
  '.bd:has(.bd-board .dropdown-menu) .bd-msgs{visibility:hidden', // error never overlaps menu
  '.bd-modelbtn.is-nokey .bd-model-name', // shelf label clean placement
  'scroll-padding-top:6px']) // picker first row not clipped
  assert.ok(css.includes(s), 'boardpage.css missing ' + s)

console.log('user-api-keys: passed (worker forwarding/translation + client contract)')
