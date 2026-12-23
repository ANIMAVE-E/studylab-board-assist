const reply = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
const MAX_IMAGE = 1_000_000
async function limited(response, max) {
  if (!response.body) return null
  const reader = response.body.getReader(), chunks = []
  let total = 0
  try {
    for (;;) {
      const part = await reader.read()
      if (part.done) break
      total += part.value.length
      if (total > max) return null
      chunks.push(part.value)
    }
  } finally { await reader.cancel().catch(() => {}) }
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.length }
  return out
}

export async function screenshotTool({ request, env, uid, day, publicUrl, plainHtml }) {
  const incoming = new URL(request.url)
  if (request.headers.get('sec-fetch-site') === 'cross-site') return reply(403, { error: 'Other origin.' })
  const target = publicUrl(incoming.searchParams.get('shot')), width = Number(incoming.searchParams.get('width') || 1280)
  if (!target || target.protocol !== 'https:' || ![390, 1280].includes(width)) return reply(400, { error: 'Choose a public HTTPS page at width 390 or 1280.' })
  if (!env.CF_ACCOUNT_ID) return reply(503, { error: 'not set up: add CF_ACCOUNT_ID in Cloudflare' })
  if (!env.CF_BROWSER_TOKEN) return reply(503, { error: 'not set up: add CF_BROWSER_TOKEN in Cloudflare' })
  if (!/^[a-f0-9]{32}$/i.test(env.CF_ACCOUNT_ID)) return reply(503, { error: 'Invalid Cloudflare account ID.' })
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS an_shot_usage (user_id INTEGER NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(user_id,day))').run()
  const used = await env.DB.prepare('INSERT INTO an_shot_usage VALUES(?,?,1) ON CONFLICT(user_id,day) DO UPDATE SET n=n+1 WHERE n<20 RETURNING n').bind(uid, day).first()
  if (!used) return reply(429, { error: 'Daily limit of 20 screenshots reached.' })
  const opts = { url: target.href, viewport: { width, height: 850 }, gotoOptions: { waitUntil: 'domcontentloaded', timeout: 10000 } }
  // Use only the signed Study Lab gate, scoped to the exact production host.
  if (target.origin === incoming.origin && target.hostname === 'neotechco.in') {
    const gate = (request.headers.get('cookie') || '').match(/(?:^|;\s*)__Host-sl_gate=([A-Za-z0-9._-]+)(?:;|$)/)
    if (gate) opts.cookies = [{ name: '__Host-sl_gate', value: gate[1], url: incoming.origin + '/', path: '/', secure: true, httpOnly: true, sameSite: 'Strict' }]
  }
  const browser = (op, payload) => fetch('https://api.cloudflare.com/client/v4/accounts/' + env.CF_ACCOUNT_ID + '/browser-rendering/' + op, {
    method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(25000),
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.CF_BROWSER_TOKEN },
    body: JSON.stringify(payload)
  })
  try {
    const response = await browser('screenshot', { ...opts, screenshotOptions: { type: 'jpeg', quality: 65 } })
    if (!response.ok || !/^image\/jpeg\b/.test(response.headers.get('content-type') || '')) return reply(502, { error: 'Browser Rendering could not capture the page.' })
    const bytes = await limited(response, MAX_IMAGE)
    if (!bytes || bytes[0] !== 255 || bytes[1] !== 216) return reply(502, { error: 'The captured image was too large or invalid.' })
    let raw = '', text = ''
    for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192))
    if (incoming.searchParams.get('text') === '1') {
      const content = await browser('content', opts)
      const page = content.ok && await limited(content, 500_000)
      if (page) {
        const html = new TextDecoder().decode(page)
        let body = html
        try { const parsed = JSON.parse(html); body = typeof parsed.result === 'string' ? parsed.result : '' } catch { /* HTML response */ }
        text = plainHtml(body.replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, '')).slice(0, 6000)
      }
    }
    return reply(200, { width, url: target.href, image: btoa(raw), text })
  } catch { return reply(502, { error: 'Browser Rendering did not answer.' }) }
}
