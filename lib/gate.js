// The site cookie (__Host-sl_gate = "<userId>.<expiry>.<access>.<HMAC>"; <access> is lib/access.js packAccess, empty for full
// access; cookies from before Dec 2026 have no <access> part and mean full access). functions/_middleware.js checks only this signature, so
// pages and files load without a session lookup. It lives at most 1 hour and is renewed by /api/auth/me (the app calls it
// every 10 minutes) while the session is valid, so a copied cookie soon stops working and a logout or admin sign-out ends it.
// Key: the AUTH_SECRET secret if set, otherwise a random 256-bit key made once and kept in D1 (table config).
export const GATE = '__Host-sl_gate'
export const GATE_LIFE = 3600
const enc = new TextEncoder()
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0))

let cached = null
async function key(env) {
  if (cached) return cached
  let raw
  if (env.AUTH_SECRET && env.AUTH_SECRET.length >= 32) raw = enc.encode(env.AUTH_SECRET)
  else if (env.DB) {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS config (k TEXT PRIMARY KEY, v TEXT NOT NULL)').run()
    await env.DB.prepare("INSERT OR IGNORE INTO config (k, v) VALUES ('gate_key', ?)").bind(b64url(crypto.getRandomValues(new Uint8Array(32)))).run()
    const row = await env.DB.prepare("SELECT v FROM config WHERE k = 'gate_key'").first()
    raw = unb64url(row.v)
  } else return null
  cached = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
  return cached
}
export async function makeGate(env, uid, exp, acc = '') {
  const k = await key(env); if (!k) return null
  const p = uid + '.' + exp + '.' + acc
  return p + '.' + b64url(await crypto.subtle.sign('HMAC', k, enc.encode(p)))
}
export const GATE_RE = /(?:^|;\s*)__Host-sl_gate=(\d+)\.(\d+)\.(?:([A-Za-z0-9_-]*)\.)?([A-Za-z0-9_-]{43})(?:;|$)/
// false, or { uid, acc } with acc = the packed access text ('' = full access)
export async function checkGate(env, cookieHeader) {
  const m = GATE_RE.exec(cookieHeader || '')
  if (!m || +m[2] < Date.now() / 1000) return false
  const k = await key(env); if (!k) return false
  const signed = m[3] === undefined ? m[1] + '.' + m[2] : m[1] + '.' + m[2] + '.' + m[3]
  try { return (await crypto.subtle.verify('HMAC', k, unb64url(m[4]), enc.encode(signed))) ? { uid: +m[1], acc: m[3] || '' } : false } catch (e) { return false }
}
