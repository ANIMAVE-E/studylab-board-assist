// Authorized provider registry (N7): the ONLY way an "ext:" model pick is
// honoured, for Animave, AI Assist and Neoco alike. A pick is an opaque id
// "ext:<provider>:<model>" -- the browser never supplies a URL or a key.
// Two registry sources, both server-side:
//  1. The user's own providers (Settings > Providers): any OpenAI-compatible
//     API the owner added with a base URL, an API key and model names. The
//     key is stored encrypted (AES-GCM) in D1 table an_providers and never
//     sent back to the browser (only its last 4 characters). Numeric
//     provider id: "ext:<id>:<model>", owner-scoped -- another user's
//     provider is refused, and the model must be configured for it.
//  2. Server-configured registry entries (Cloudflare variables/secrets):
//     OPENROUTER_API_KEY (+ OPENROUTER_MODELS="model-a:free,model-b",
//     optional OPENROUTER_BASE_URL, OPENROUTER_USERS=all|admin) gives
//     "ext:openrouter:<model>"; TUTOR_PROVIDER_REGISTRY is a JSON array of
//     {id,name,url,keyEnv,models:[{id,paid,context,capabilities}],users,
//     enabled} where keyEnv names the secret variable holding the key --
//     a key value inside the JSON is rejected. Free models are selectable
//     by every tutor user; paid models are admin-only unless users:"all".
//     Unknown cost counts as paid. An unavailable/unauthorized ext pick is
//     refused with a reason: never silently dropped to Auto, never switched
//     to a paid model.
export const PROVIDER_SCHEMA = 'CREATE TABLE IF NOT EXISTS an_providers (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT NOT NULL, url TEXT NOT NULL, key_enc TEXT NOT NULL, key_end TEXT NOT NULL, models TEXT NOT NULL, created INTEGER NOT NULL)'
export const MODEL_RE = /^[A-Za-z0-9._:/@-]{1,100}$/
export const EXT_RE = /^ext:([A-Za-z0-9][A-Za-z0-9_-]{0,63}):([A-Za-z0-9][A-Za-z0-9._:/@-]{0,99})$/
export function parseExtPick(pick) {
  const m = EXT_RE.exec(String(pick || '').trim())
  return m ? { provider: m[1], model: m[2] } : null
}
export const isExtPick = (pick) => /^ext:/i.test(String(pick || '').trim())
// Meta (Muse) reasoning effort: exactly the four slider levels. A route is
// Meta only when it uses the exact official API host and v1 route. A Muse-named
// model on an arbitrary endpoint is NOT assumed Meta: sending reasoning_effort
// 'max' there could be refused with no safe retry.
export const META_EFFORTS = ['low', 'medium', 'high', 'max']
export function isMetaReasoningRoute(url, model, provider = '') {
  const m = String(model || '').trim()
  let host = '', path = ''
  try { const u = new URL(String(url || '')); host = u.hostname.toLowerCase(); path = u.pathname } catch (e) { /* no url */ }
  if (host === 'api.meta.ai' && /^\/v1(?:\/|$)/.test(path) && m) return true
  return false // never infer provider capability from a user-chosen label
}
const enc = new TextEncoder(), dec = new TextDecoder()
const b64 = (u8) => { let s = ''; for (const c of u8) s += String.fromCharCode(c); return btoa(s) }
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
async function storedSecret(env, name, create = false) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS config (k TEXT PRIMARY KEY, v TEXT NOT NULL)').run()
  if (create) await env.DB.prepare('INSERT OR IGNORE INTO config (k,v) VALUES (?,?)')
    .bind(name, b64(crypto.getRandomValues(new Uint8Array(32)))).run()
  return (await env.DB.prepare('SELECT v FROM config WHERE k=?').bind(name).first())?.v || null
}
function activeVersion(env) {
  const version = String(env.PROVIDER_KEY_VERSION || '1')
  if (!/^[0-9]{1,6}$/.test(version)) throw new Error('Invalid provider key version')
  return version
}
async function providerSecret(env, version, create) {
  const configured = env['PROVIDER_KEY_V' + version]
  if (typeof configured === 'string' && configured.length >= 32) return configured
  if (version === '1') return storedSecret(env, 'provider_key_v1', create)
  return null
}
async function aesKey(namespace, secret) {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(namespace + '\n' + secret))
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
}
export async function seal(env, text, scope = null) {
  if (scope) {
    const version = activeVersion(env), secret = env['PROVIDER_KEY_V' + version] || env.AUTH_SECRET
    if (typeof secret !== 'string' || secret.length < 32) throw new Error('Provider encryption secret must be configured')
    const key = await aesKey('neoco-providers/scoped/' + version, secret)
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const aad = enc.encode(JSON.stringify([String(scope.uid), new URL(scope.url).origin]))
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, enc.encode(text)))
    return 's' + version + '.' + b64(iv) + '.' + b64(ct)
  }
  const version = activeVersion(env), secret = await providerSecret(env, version, true)
  if (!secret) throw new Error('Provider key unavailable')
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await aesKey('neoco-providers/v2/' + version, secret)
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text)))
  return 'v' + version + '.' + b64(iv) + '.' + b64(ct)
}
export async function open(env, sealed, scope = null) {
  const parts = String(sealed).split('.')
  const version = /^v([0-9]{1,6})$/.exec(parts[0])?.[1]
  try {
    const scopedVersion = /^s([0-9]{1,6})$/.exec(parts[0])?.[1]
    if (scopedVersion && parts.length === 3) {
      if (!scope) return null
      const secret = env['PROVIDER_KEY_V' + scopedVersion] || env.AUTH_SECRET
      if (typeof secret !== 'string' || secret.length < 32) return null
      const key = await aesKey('neoco-providers/scoped/' + scopedVersion, secret)
      const aad = enc.encode(JSON.stringify([String(scope.uid), new URL(scope.url).origin]))
      return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(parts[1]), additionalData: aad }, key, unb64(parts[2])))
    }
    if (version && parts.length === 3) {
      const secret = await providerSecret(env, version, false)
      if (!secret) return null
      const key = await aesKey('neoco-providers/v2/' + version, secret)
      return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(parts[1]) }, key, unb64(parts[2])))
    }
    if (parts.length !== 2) return null
    const gate = await storedSecret(env, 'gate_key')
    for (const legacy of [env.PROVIDER_LEGACY_AUTH_SECRET && 'auth:' + env.PROVIDER_LEGACY_AUTH_SECRET,
      env.AUTH_SECRET && 'auth:' + env.AUTH_SECRET, gate && 'gate:' + gate].filter(Boolean)) {
      try {
        const key = await aesKey('neoco-providers/v1', legacy)
        return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(parts[0]) }, key, unb64(parts[1])))
      } catch { /* try the next historical key */ }
    }
  } catch { /* unreadable credential */ }
  return null
}
export async function providerRevision(row) {
  const digest = await crypto.subtle.digest('SHA-256',
    enc.encode(JSON.stringify([row.id, row.name, row.url, row.key_enc, row.models])))
  return b64(new Uint8Array(digest))
}
export const providerUrl = (u) => String(u || '').trim().replace(/\/+$/, '')
// A configured endpoint is trusted only as a public https address: no
// credentials, no port, no localhost/private/link-local host. Re-checked at
// resolve time, not only when the provider was saved.
export function trustedProviderUrl(u) {
  let url
  try { url = new URL(providerUrl(u)) } catch (e) { return null }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || /[?#]/.test(url.href)) return null
  const h = url.hostname.toLowerCase().replace(/\.$/, '')
  if (!h || h.includes(':') || h.startsWith('[') || !h.includes('.') || /^(?:localhost|local|internal|metadata)\./.test(h)) return null
  if (/^\d+(?:\.\d+){3}$/.test(h) || /\.(local|localhost|internal|lan|home|corp|intranet)$/.test(h)) return null
  url.hostname = h
  return providerUrl(url.href)
}
const OFFICIAL_PROVIDER_ORIGINS = new Set([
  'https://api.meta.ai', 'https://api.openai.com', 'https://api.anthropic.com',
  'https://generativelanguage.googleapis.com', 'https://openrouter.ai',
  'https://api.groq.com', 'https://api.deepseek.com', 'https://api.mistral.ai',
  'https://api.cohere.com', 'https://api.together.xyz', 'https://api.fireworks.ai',
  'https://api.x.ai', 'https://api.cerebras.ai', 'https://api.perplexity.ai',
  'https://integrate.api.nvidia.com'
])
// Personal endpoints require an operator-allowed exact origin. Env registry
// endpoints are operator-configured separately. This is not DNS pinning.
export function approvedProviderUrl(env, raw) {
  const url = trustedProviderUrl(raw)
  if (!url) return null
  const origin = new URL(url).origin
  if (OFFICIAL_PROVIDER_ORIGINS.has(origin)) return url
  const configured = String(env.PROVIDER_ALLOWED_ORIGINS || '').split(/[\s,]+/)
    .map(value => trustedProviderUrl(value)).filter(Boolean)
    .filter(value => new URL(value).pathname === '/').map(value => new URL(value).origin)
  return configured.includes(origin) ? url : null
}
const modelEntry = (m) => {
  if (typeof m === 'string') return MODEL_RE.test(m) ? { id: m, paid: !/:free$/i.test(m) } : null
  if (!m || typeof m.id !== 'string' || !MODEL_RE.test(m.id)) return null
  return { id: m.id, paid: m.paid != null ? !!m.paid : !/:free$/i.test(m.id),
    ...(Number(m.context) > 0 ? { context: Math.round(Number(m.context)) } : {}),
    ...(Array.isArray(m.capabilities) ? { capabilities: m.capabilities.map(String).slice(0, 8) } : {}) }
}
export function envRegistry(env) {
  const out = []
  const orKey = String(env.OPENROUTER_API_KEY || '').trim()
  if (orKey) {
    const models = String(env.OPENROUTER_MODELS || env.OPENROUTER_MODEL || '')
      .split(/[\s,]+/).map(modelEntry).filter(Boolean)
    const url = trustedProviderUrl(env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1')
    if (url && models.length) out.push({ id: 'openrouter', name: 'OpenRouter', url, key: orKey,
      models, users: String(env.OPENROUTER_USERS || '').toLowerCase() === 'all' ? 'all' : 'free-or-admin' })
  }
  let list = []
  try { list = JSON.parse(String(env.TUTOR_PROVIDER_REGISTRY || '[]')) } catch (e) { list = [] }
  for (const e of Array.isArray(list) ? list.slice(0, 16) : []) {
    if (!e || typeof e !== 'object' || e.enabled === false) continue
    if ('key' in e || 'apiKey' in e) continue
    const id = String(e.id || '')
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(id) || out.some((x) => x.id === id)) continue
    const url = trustedProviderUrl(e.url)
    const key = /^[A-Z][A-Z0-9_]{2,63}$/.test(String(e.keyEnv || ''))
      ? String(env[e.keyEnv] || '').trim() : ''
    const models = (Array.isArray(e.models) ? e.models : []).map(modelEntry).filter(Boolean).slice(0, 64)
    if (!url || !key || !models.length) continue
    out.push({ id, name: String(e.name || id).slice(0, 60), url, key, models,
      users: e.users === 'all' ? 'all' : 'free-or-admin' })
  }
  return out
}
const mayUse = (entry, model, admin) => !!admin || entry.users === 'all' || model.paid === false
export function registryChoices(env, { admin = false } = {}) {
  const out = []
  for (const e of envRegistry(env)) for (const m of e.models) {
    if (!mayUse(e, m, admin)) continue
    const meta = isMetaReasoningRoute(e.url, m.id, e.id + ' ' + e.name)
    out.push({ id: 'ext:' + e.id + ':' + m.id, name: m.id + ' · ' + e.name,
      provider: e.name, providerId: e.id, model: m.id, paid: m.paid,
      ...(m.context ? { context: m.context } : {}),
      ...(m.capabilities ? { capabilities: m.capabilities } : {}),
      ...(meta ? { metaReasoning: true } : {}),
      efforts: meta ? META_EFFORTS.slice() : ['low', 'medium', 'high'] })
  }
  return out
}
export async function listProviders(env, uid) {
  await env.DB.prepare(PROVIDER_SCHEMA).run()
  const { results } = await env.DB.prepare('SELECT id, name, url, key_enc, key_end, models, created FROM an_providers WHERE user_id = ? ORDER BY id').bind(uid).all()
  return Promise.all((results || []).map(async (r) => ({ id: r.id, name: r.name, url: r.url, keyEnd: r.key_end, models: JSON.parse(r.models || '[]'), created: r.created, revision: await providerRevision(r) })))
}
// Resolve an ext pick through the authorized registry. -> null when not ext;
// { error, code, status } when refused; { env, name, model, providerId,
// paid, context, capabilities } when honoured.
export async function resolveProviderPick(env, uid, pick, { admin = false } = {}) {
  const raw = String(pick || '').trim()
  if (!isExtPick(raw)) return null
  const parsed = parseExtPick(raw)
  if (!parsed) return { error: 'That model pick is not a valid provider model. Pick another model.', code: 'invalid-pick', status: 400 }
  const { provider, model } = parsed
  if (/^\d+$/.test(provider)) {
    if (!env.DB) return { error: 'This model\'s provider is not available. Pick another model.', code: 'provider-unavailable', status: 424 }
    await env.DB.prepare(PROVIDER_SCHEMA).run()
    const row = await env.DB.prepare('SELECT name, url, key_enc, models FROM an_providers WHERE id = ? AND user_id = ?').bind(+provider, uid).first()
    if (!row) return { error: 'This model\'s provider was deleted or belongs to another account. Pick another model.', code: 'provider-unauthorized', status: 424 }
    let models = []
    try { models = JSON.parse(row.models || '[]') } catch (e) { models = [] }
    if (!models.includes(model)) return { error: 'That model is not configured on this provider. Pick another model.', code: 'model-not-configured', status: 424 }
    const url = approvedProviderUrl(env, row.url)
    if (!url) return { error: 'This provider\'s address is not a trusted public https endpoint. Fix it in Settings > Providers.', code: 'provider-untrusted', status: 424 }
    const key = await open(env, row.key_enc, { uid, url })
    if (!key) return { error: 'The API key of ' + row.name + ' can no longer be read (the site\'s secret changed). Enter it again in Settings > Providers.', code: 'provider-key', status: 424 }
    if (!row.key_enc.startsWith('s' + activeVersion(env) + '.') && (env['PROVIDER_KEY_V' + activeVersion(env)] || env.AUTH_SECRET || '').length >= 32) {
      const migrated = await seal(env, key, { uid, url })
      const result = await env.DB.prepare('UPDATE an_providers SET key_enc=? WHERE id=? AND user_id=? AND key_enc=?')
        .bind(migrated, +provider, uid, row.key_enc).run()
      if (!result.meta?.changes) return { error: 'Provider changed. Refresh the model list and retry.', code: 'provider-conflict', status: 409 }
    }
    const meta = isMetaReasoningRoute(url, model, row.name)
    return { env: { ...env, __provider: 'ext', __providerId: provider, __paid: !/:free$/i.test(model),
        ...(meta ? { __metaReasoning: true, TUTOR_LLM_EFFORT: 'low' } : {}),
        TUTOR_LLM_FORMAT: 'openai', TUTOR_LLM_URL: url, TUTOR_LLM_KEY: key,
        TUTOR_LLM_MODEL: model, TUTOR_LLM_AUTH: 'bearer' },
      name: row.name, model, providerId: provider, paid: !/:free$/i.test(model) }
  }
  const entry = envRegistry(env).find((e) => e.id === provider)
  if (!entry) return { error: 'That provider is not configured on the server. Pick another model.', code: 'provider-unconfigured', status: 424 }
  const m = entry.models.find((x) => x.id === model)
  if (!m) return { error: 'That model is not configured on ' + entry.name + '. Pick another model.', code: 'model-not-configured', status: 424 }
  if (!mayUse(entry, m, admin)) return { error: 'That is a paid ' + entry.name + ' model and is not enabled for your account. Pick a free model or ask the admin.', code: 'model-paid-not-authorized', status: 403 }
  const meta = isMetaReasoningRoute(entry.url, model, entry.id + ' ' + entry.name)
  return { env: { ...env, __provider: 'ext', __providerId: entry.id, __paid: m.paid,
      ...(meta ? { __metaReasoning: true, TUTOR_LLM_EFFORT: 'low' } : {}),
      ...(m.context ? { __contextTokens: m.context } : {}),
      TUTOR_LLM_FORMAT: 'openai', TUTOR_LLM_URL: entry.url, TUTOR_LLM_KEY: entry.key,
      TUTOR_LLM_MODEL: model, TUTOR_LLM_AUTH: 'bearer' },
    name: entry.name, model, providerId: entry.id, paid: m.paid,
    ...(m.context ? { context: m.context } : {}),
    ...(m.capabilities ? { capabilities: m.capabilities } : {}) }
}
export async function providerEnv(env, uid, pick) {
  return resolveProviderPick(env, uid, pick, { admin: true })
}
