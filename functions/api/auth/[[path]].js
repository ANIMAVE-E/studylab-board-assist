// Cloudflare Pages Function: Study Lab accounts and the admin panel. /api/auth/<...>
// Storage: Cloudflare D1 bound as DB (tables are created on first use). Admin login comes from two Pages secrets:
//   ADMIN_EMAIL     the admin's Gmail address (also log in as "admin")
//   ADMIN_PASSWORD  the admin's password (use 12+ characters; the admin panel warns when it is weak)
// Security (brain/architecture/08-accounts.md): PBKDF2-SHA256 password hashes; one error message for a wrong login
// name or password, with the same work done either way; limits per account (5 failures: 15-minute lock) and per IP
// (10 failures in 15 minutes); random session tokens, only their SHA-256 stored, in a __Host- HttpOnly Secure
// SameSite=Strict cookie; the site cookie (lib/gate.js) lives 1 hour and is renewed from the session; requests that
// change data must be JSON from our own origin; every login attempt is logged for the admin.
import { dbStats } from '../../../lib/dbstats.js'
import { makeGate, GATE, GATE_LIFE } from '../../../lib/gate.js'
import { ROLES, TOOLS, accessOf, checkAccess, normAccess, packAccess, windowState, windowMessage, istDay, tutorDaily, AI_MAX, READS } from '../../../lib/access.js'

const SESSION = '__Host-sl_session'
const DAY = 86400
const MAX_PROGRESS = 1024 * 1024
const MAX_RESTORE = 20 * 1024 * 1024
const ITER = 50000 // PBKDF2 rounds, kept moderate for the Workers CPU limit; stored in each hash so it can be raised later
const IP_MAX = 10, ACCT_MAX = 5, WINDOW = 15 * 60
const BAD_LOGIN = 'Incorrect login details. Check your email, username or mobile number and your password.'
const EFFORTS = ['none', 'low', 'medium', 'high', 'xhigh', 'max']
const enc = new TextEncoder()

function json(status, body, cookies = []) {
  const h = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' })
  for (const c of cookies) h.append('set-cookie', c)
  return new Response(JSON.stringify(body), { status, headers: h })
}
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)))
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const now = () => Math.floor(Date.now() / 1000)
const isoDay = (t) => new Date(t * 1000).toISOString().slice(0, 10)
const sessionCookie = (v, life) => `${SESSION}=${v}; Path=/; HttpOnly; Secure; SameSite=Strict` + (life != null ? `; Max-Age=${life}` : '')
const gateCookie = (v, life) => `${GATE}=${v}; Path=/; HttpOnly; Secure; SameSite=Lax` + (life != null ? `; Max-Age=${life}` : '')
const CLEAR = [sessionCookie('', 0), gateCookie('', 0)]
const J = (s, d) => { try { const v = JSON.parse(s); return v == null ? d : v } catch (e) { return d } }

// ---- field rules (the admin panel uses the same rules) ----
const RULES = {
  name: (v) => /^[A-Za-z]+(?: [A-Za-z]+)*$/.test(v) && v.length <= 60,
  username: (v) => /^\S{3,30}$/.test(v),
  email: (v) => /^[a-z0-9](?:[a-z0-9.+_-]{0,62}[a-z0-9])?@gmail\.com$/i.test(v),
  mobile: (v) => /^[1-9][0-9]{9}$/.test(v),
  // strong: 10 to 64 characters, no spaces, with a lower-case and an upper-case letter, a digit and a special character
  password: (v) => /^\S{10,64}$/.test(v) && /[a-z]/.test(v) && /[A-Z]/.test(v) && /[0-9]/.test(v) && /[^A-Za-z0-9]/.test(v),
}

async function hashPassword(pw, salt = crypto.getRandomValues(new Uint8Array(16)), iter = ITER) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256)
  return `pbkdf2$${iter}$${b64(salt)}$${b64(bits)}`
}
function same(a, b) { // constant-time string compare
  const x = enc.encode(String(a)), y = enc.encode(String(b))
  let d = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0)
  return d === 0
}
const DUMMY = 'pbkdf2$' + ITER + '$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='
async function checkPassword(pw, stored) {
  const p = String(stored || DUMMY).split('$')
  if (p.length !== 4 || p[0] !== 'pbkdf2') return false
  return same(await hashPassword(pw, unb64(p[2]), +p[1]), stored || DUMMY) && !!stored
}
async function sha256(s) { return b64(await crypto.subtle.digest('SHA-256', enc.encode(s))) }

let ready = false
async function schema(db) {
  if (ready) return
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE, mobile TEXT UNIQUE, pass TEXT, is_admin INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL, fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0, last_login INTEGER)`),
    db.prepare('CREATE TABLE IF NOT EXISTS user_id_sequence (id INTEGER PRIMARY KEY CHECK(id=1), high INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS progress (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS ipfail (ip TEXT PRIMARY KEY, n INTEGER NOT NULL, since INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS logins (id INTEGER PRIMARY KEY, t INTEGER NOT NULL, user_id INTEGER, ident TEXT, ip TEXT, ok INTEGER NOT NULL, note TEXT)'),
    db.prepare('CREATE TABLE IF NOT EXISTS activity (user_id INTEGER NOT NULL, day TEXT NOT NULL, secs INTEGER NOT NULL DEFAULT 0, lessons INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day))'),
    db.prepare('CREATE TABLE IF NOT EXISTS announcements (id INTEGER PRIMARY KEY, text TEXT NOT NULL, created INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS assignments (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, title TEXT NOT NULL, note TEXT, created INTEGER NOT NULL, done_at INTEGER)'),
    db.prepare('CREATE TABLE IF NOT EXISTS config (k TEXT PRIMARY KEY, v TEXT NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS activity_hours (user_id INTEGER NOT NULL, day TEXT NOT NULL, hour INTEGER NOT NULL, secs INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day, hour))'),
    db.prepare('CREATE TABLE IF NOT EXISTS requests (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, area TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT \'open\', note TEXT, created INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS problem_votes (user_id INTEGER NOT NULL, slug TEXT NOT NULL, v INTEGER NOT NULL, PRIMARY KEY (user_id, slug))'),
    db.prepare('CREATE TABLE IF NOT EXISTS tutor_usage (user_id INTEGER NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day))'),
    db.prepare('CREATE TABLE IF NOT EXISTS mocks (id INTEGER PRIMARY KEY, from_id INTEGER NOT NULL, to_id INTEGER NOT NULL, at INTEGER NOT NULL, topic TEXT NOT NULL, qs TEXT NOT NULL, scores TEXT, note TEXT, status TEXT NOT NULL, created INTEGER NOT NULL)'),
  ])
  const added = [['sessions', 'created INTEGER'], ['sessions', 'ip TEXT'], ['sessions', 'ua TEXT'], ['sessions', 'last_seen INTEGER'],
    ['progress', 'ver INTEGER NOT NULL DEFAULT 0'], ['users', 'disabled INTEGER NOT NULL DEFAULT 0'], ['users', 'must_change INTEGER NOT NULL DEFAULT 0'],
    ['users', "flags TEXT NOT NULL DEFAULT '{}'"], ['users', 'goal TEXT'], ['users', 'ann_seen INTEGER NOT NULL DEFAULT 0']]
  for (const [t, col] of added) { try { await db.prepare(`ALTER TABLE ${t} ADD COLUMN ${col}`).run() } catch (e) { /* already there */ } }
  ready = true
}

// New accounts use a durable high-watermark, not SQLite's implicit rowid
// which can recycle a deleted highest ID. Keep all existing IDs unchanged.
async function allocateUserId(db) {
  const row = await db.prepare('INSERT INTO user_id_sequence(id,high) SELECT 1,MAX(1099511627776,COALESCE(MAX(id),0)+1) FROM users WHERE 1 ON CONFLICT(id) DO UPDATE SET high=MAX(user_id_sequence.high+1,excluded.high) RETURNING high').first()
  if (!row || !Number.isSafeInteger(row.high) || row.high < 1099511627776 || row.high >= 281474976710656)
    throw new Error('Account ID allocation exhausted')
  return row.high
}

function cookieOf(request) {
  const m = /(?:^|;\s*)__Host-sl_session=([A-Za-z0-9_-]{43})(?:;|$)/.exec(request.headers.get('Cookie') || '')
  return m ? m[1] : null
}
export async function currentSession(db, request) {
  const t = cookieOf(request); if (!t) return null
  const th = await sha256(t)
  const row = await db.prepare('SELECT u.*, s.expires AS s_expires, s.token_hash AS s_hash FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires > ? AND u.disabled = 0').bind(th, now()).first()
  return row || null
}
// what the app reads about the user's access (lib/access.js); labs and notes are the older switches, kept for old pages
function flagsOf(u) {
  const a = accessOf(u)
  return { roles: a.roles, offPaths: a.offPaths, offTools: a.offTools, from: a.from, until: a.until, ai: a.ai, labx: a.labx,
    labs: !a.offTools.includes('devopsLab') && !a.offTools.includes('linuxLab'), notes: !a.offTools.includes('notes') }
}
const pub = (u) => ({ id: u.id, name: u.name, username: u.username, email: u.email, mobile: u.mobile || '', isAdmin: !!u.is_admin, mustChange: !!u.must_change, flags: flagsOf(u) })
// config rows (key -> JSON)
async function conf(db, k, d) { const r = await db.prepare('SELECT v FROM config WHERE k = ?').bind(k).first(); return r ? J(r.v, d) : d }
async function setConf(db, k, v) { await db.prepare('INSERT INTO config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, JSON.stringify(v)).run() }

const ipOf = (request) => request.headers.get('CF-Connecting-IP') || '0.0.0.0'
async function log(db, ok, userId, ident, ip, note) {
  await db.batch([
    db.prepare('INSERT INTO logins (t, user_id, ident, ip, ok, note) VALUES (?, ?, ?, ?, ?, ?)').bind(now(), userId || null, String(ident).slice(0, 80), ip, ok ? 1 : 0, note || null),
    db.prepare('DELETE FROM logins WHERE id <= (SELECT MAX(id) - 1000 FROM logins)'),
  ])
}
async function gateFor(env, user, sessionExpires) {
  const exp = Math.min(sessionExpires, now() + GATE_LIFE)
  return gateCookie(await makeGate(env, user.id, exp, packAccess(accessOf(user))), exp - now())
}

async function login(db, env, body, request) {
  const id = String(body.id || '').trim().slice(0, 100), pw = String(body.password || '').slice(0, 200), ip = ipOf(request), t = now()
  if (!id || !pw) return json(400, { error: 'Enter your email, username or mobile number and your password.' })
  const ipRow = await db.prepare('SELECT n, since FROM ipfail WHERE ip = ?').bind(ip).first()
  if (ipRow && ipRow.since > t - WINDOW && ipRow.n >= IP_MAX) {
    await log(db, false, null, id, ip, 'ip limit')
    return json(429, { error: 'Too many failed attempts from this network. Try again in ' + Math.ceil((ipRow.since + WINDOW - t) / 60) + ' minutes.' })
  }
  let user = await db.prepare('SELECT * FROM users WHERE email = ? OR username = ? OR mobile = ?').bind(id, id, id).first()
  const isAdminId = !!env.ADMIN_EMAIL && (same(id.toLowerCase(), env.ADMIN_EMAIL.toLowerCase()) || id.toLowerCase() === 'admin')
  if (user && user.locked_until > t) {
    await log(db, false, user.id, id, ip, 'locked')
    return json(429, { error: 'Too many failed attempts. Try again in ' + Math.ceil((user.locked_until - t) / 60) + ' minutes.' })
  }
  let ok
  if (user && user.is_admin && await ownAdminPassword(db, env, user)) ok = await checkPassword(pw, user.pass) // set on the site (My profile)
  else if ((isAdminId && (!user || user.is_admin)) || (user && user.is_admin)) {
    await checkPassword(pw, null) // same work as a user login, so timing does not tell the two apart
    ok = !!env.ADMIN_PASSWORD && same(pw, env.ADMIN_PASSWORD)
    if (ok && user && user.pass) await db.prepare('UPDATE users SET pass = NULL WHERE id = ?').bind(user.id).run() // ADMIN_PASSWORD was changed in Cloudflare: it wins again
    if (ok && !user) { // first admin login: create the admin's own profile, so the admin is a user too
      await db.prepare('INSERT INTO users (id, name, username, email, is_admin, created_at) VALUES (?, ?, ?, ?, 1, ?)').bind(await allocateUserId(db), 'Admin', 'admin', env.ADMIN_EMAIL.toLowerCase(), t).run()
      user = await db.prepare('SELECT * FROM users WHERE email = ?').bind(env.ADMIN_EMAIL).first()
    }
  } else ok = await checkPassword(pw, user ? user.pass : null) // unknown login name: a dummy check of the same cost
  if (!ok) {
    const n = ipRow && ipRow.since > t - WINDOW ? ipRow.n + 1 : 1
    const stmts = [db.prepare('INSERT INTO ipfail (ip, n, since) VALUES (?, ?, ?) ON CONFLICT(ip) DO UPDATE SET n = excluded.n, since = excluded.since').bind(ip, n, n === 1 ? t : ipRow.since)]
    if (user) {
      const fails = user.fails + 1, lock = fails >= ACCT_MAX
      stmts.push(db.prepare('UPDATE users SET fails = ?, locked_until = ? WHERE id = ?').bind(lock ? 0 : fails, lock ? t + WINDOW : 0, user.id))
    }
    await db.batch(stmts)
    await log(db, false, user && user.id, id, ip, user ? 'wrong password' : 'unknown login name')
    return json(401, { error: BAD_LOGIN })
  }
  if (user.disabled) { // only said after a correct password, so it tells nothing to someone guessing
    await log(db, false, user.id, id, ip, 'disabled')
    return json(403, { error: 'This account is disabled. Ask your admin.' })
  }
  if (windowState(accessOf(user), t) !== 'ok') { // outside the access dates the admin set
    await log(db, false, user.id, id, ip, 'outside access dates')
    return json(403, { error: windowMessage(accessOf(user), t) })
  }
  const token = b64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const life = body.remember ? 30 * DAY : DAY, exp = t + life
  await db.batch([
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires, created, ip, ua, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(await sha256(token), user.id, exp, t, ip, String(request.headers.get('User-Agent') || '').slice(0, 200), t),
    db.prepare('UPDATE users SET fails = 0, locked_until = 0, last_login = ? WHERE id = ?').bind(t, user.id),
    db.prepare('DELETE FROM sessions WHERE expires < ?').bind(t),
    db.prepare('DELETE FROM ipfail WHERE since < ?').bind(t - WINDOW),
  ])
  await log(db, true, user.id, id, ip)
  const cookies = [sessionCookie(token, body.remember ? life : null)]
  cookies.push(await gateFor(env, user, body.remember ? exp : t + GATE_LIFE)) // must_change only shows a reminder in the app (profile > Change password)
  return json(200, { user: pub(user) }, cookies)
}

// The admin's own password: the ADMIN_PASSWORD secret, until the admin sets one on the site (My profile). That one is kept
// as a hash in users.pass with a fingerprint of the secret it replaced (config admin_pw_env); a new ADMIN_PASSWORD in
// Cloudflare changes the fingerprint, so the secret works again (the way back when the site password is forgotten).
const envPrint = (env) => sha256('admin-env:' + String(env.ADMIN_PASSWORD || ''))
async function ownAdminPassword(db, env, user) { return !!(user && user.is_admin && user.pass) && (await conf(db, 'admin_pw_env', '')) === (await envPrint(env)) }
async function changePassword(db, env, user, body) {
  const cur = String(body.current || ''), pw = String(body.password || '')
  const own = user.is_admin && await ownAdminPassword(db, env, user)
  const curOk = user.is_admin && !own ? (await checkPassword(cur, null), !!env.ADMIN_PASSWORD && same(cur, env.ADMIN_PASSWORD)) : await checkPassword(cur, user.pass)
  if (!curOk) return json(400, { error: 'Your current password is not correct.', field: 'current' })
  if (!RULES.password(pw)) return json(400, { error: 'The new password needs 10 to 64 characters with upper and lower case, a number and a special character, and no spaces.', field: 'password' })
  if (cur === pw) return json(400, { error: 'Choose a password different from the current one.', field: 'password' })
  await db.batch([
    db.prepare('UPDATE users SET pass = ?, must_change = 0 WHERE id = ?').bind(await hashPassword(pw), user.id),
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(user.id, user.s_hash), // other devices must log in again
  ])
  if (user.is_admin) await setConf(db, 'admin_pw_env', await envPrint(env))
  return json(200, { ok: true }, [await gateFor(env, user, user.s_expires)])
}

function checkFields(f, which) {
  return which.filter((k) => !RULES[k](f[k]))
}
async function createUser(db, body) {
  const f = {}
  for (const k of ['name', 'username', 'email', 'mobile', 'password']) f[k] = String(body[k] == null ? '' : body[k])
  f.email = f.email.toLowerCase()
  const bad = checkFields(f, Object.keys(RULES))
  if (bad.length) return json(400, { error: 'Check the highlighted fields.', fields: bad })
  if (f.username.toLowerCase() === 'admin') return json(409, { error: 'The username admin is reserved.', fields: ['username'] })
  const clash = await db.prepare('SELECT username, email, mobile FROM users WHERE username = ? OR email = ? OR mobile = ?').bind(f.username, f.email, f.mobile).first()
  if (clash) {
    const field = clash.email.toLowerCase() === f.email ? 'email' : clash.mobile === f.mobile ? 'mobile' : 'username'
    return json(409, { error: 'A user with this ' + (field === 'mobile' ? 'mobile number' : field) + ' already exists.', fields: [field] })
  }
  const acc = normAccess(await conf(db, 'access_default', {}))
  await db.prepare('INSERT INTO users (id, name, username, email, mobile, pass, created_at, must_change, flags) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(await allocateUserId(db), f.name, f.username, f.email, f.mobile, await hashPassword(f.password), now(), body.mustChange === false ? 0 : 1, JSON.stringify(acc)).run()
  return json(201, { ok: true, user: { name: f.name, username: f.username, email: f.email } })
}
async function updateUser(db, body) {
  const u = await db.prepare('SELECT * FROM users WHERE id = ?').bind(Math.floor(+body.id) || 0).first()
  if (!u) return json(404, { error: 'No such user.' })
  const f = { name: String(body.name == null ? u.name : body.name), mobile: String(body.mobile == null ? (u.mobile || '') : body.mobile), password: String(body.password || '') }
  const which = ['name'].concat(u.is_admin && !f.mobile ? [] : ['mobile']).concat(f.password ? ['password'] : [])
  const bad = checkFields(f, which)
  if (bad.length) return json(400, { error: 'Check the highlighted fields.', fields: bad })
  if (f.password && u.is_admin) return json(400, { error: 'Change your own password in My profile (it needs your current password).', fields: ['password'] })
  if (f.mobile) {
    const clash = await db.prepare('SELECT id FROM users WHERE mobile = ? AND id != ?').bind(f.mobile, u.id).first()
    if (clash) return json(409, { error: 'Another user has this mobile number.', fields: ['mobile'] })
  }
  const stmts = [db.prepare('UPDATE users SET name = ?, mobile = ? WHERE id = ?').bind(f.name, f.mobile || null, u.id)]
  if (f.password) {
    stmts.push(db.prepare('UPDATE users SET pass = ?, must_change = ?, fails = 0, locked_until = 0 WHERE id = ?').bind(await hashPassword(f.password), body.mustChange === false ? 0 : 1, u.id))
    stmts.push(db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id)) // a reset password logs them out everywhere
  }
  await db.batch(stmts)
  return json(200, { ok: true })
}

function summary(r) { // what the admin panel needs from one user's progress
  const d = J(r.data, {}), g = (k, def) => J(d[k], def)
  const solved = (k) => { const v = g(k, null); return v && v.solved ? Object.keys(v.solved).length : 0 }
  const conf = g('studylab:conf', {})
  return { done: g('studylab:done', []), shaky: Object.keys(conf).filter((k) => conf[k] === 1), last: g('studylab:last', ''), role: g('studylab:role', ''),
    lab: solved('studylab:lab'), labx: solved('studylab:labx'), sql: solved('studylab:sqllab'), notes: Object.keys(g('studylab:notes', {})).length,
    tele: g('studylab:telemetry', null),
    routine: { days: g('studylab:routine', {}), done: g('studylab:routineDone', null), plan: g('studylab:routinePlan', null), sched: g('studylab:routineSched', {}), lang: g('studylab:routineLang', '') } }
}
async function listUsers(db) {
  const t = now(), since = isoDay(t - 370 * DAY)
  const [users, sess, act, asg, hrs, ai] = await db.batch([
    db.prepare('SELECT u.*, p.data, p.updated_at FROM users u LEFT JOIN progress p ON p.user_id = u.id ORDER BY u.created_at'),
    db.prepare('SELECT user_id, substr(token_hash, 1, 16) AS sid, created, last_seen, ip, ua, expires FROM sessions WHERE expires > ? ORDER BY last_seen DESC').bind(t),
    db.prepare('SELECT user_id, day, secs, lessons FROM activity WHERE day >= ? ORDER BY day').bind(since),
    db.prepare('SELECT * FROM assignments ORDER BY id DESC'),
    db.prepare('SELECT user_id, day, hour, secs FROM activity_hours WHERE day >= ?').bind(isoDay(t - 60 * DAY)),
    db.prepare('SELECT user_id, n FROM tutor_usage WHERE day = ?').bind(istDay(t)),
  ])
  const AI = {}; for (const r of ai.results || []) AI[r.user_id] = r.n
  const by = (rows, k) => { const m = {}; for (const r of rows.results || []) (m[r[k]] = m[r[k]] || []).push(r); return m }
  const S = by(sess, 'user_id'), A = by(act, 'user_id'), G = by(asg, 'user_id'), H = by(hrs, 'user_id')
  return json(200, { now: t, users: (users.results || []).map((r) => ({ ...pub(r), createdAt: r.created_at, lastLogin: r.last_login, updatedAt: r.updated_at,
    disabled: !!r.disabled, locked: r.locked_until > t, goal: J(r.goal, null), window: windowState(accessOf(r), t), aiToday: AI[r.id] || 0,
    sessions: (S[r.id] || []).map((s) => ({ sid: s.sid, created: s.created, lastSeen: s.last_seen, ip: s.ip, ua: s.ua, expires: s.expires })),
    activity: (A[r.id] || []).map((a) => [a.day, a.secs, a.lessons]),
    hours: (H[r.id] || []).map((a) => [a.day, a.hour, a.secs]),
    assignments: (G[r.id] || []).map((a) => ({ id: a.id, kind: a.kind, ref: a.ref, title: a.title, note: a.note, created: a.created, doneAt: a.done_at })),
    ...summary(r) })) })
}

async function alerts(db) { // for the admin badge: new since the admin last opened the Security tab
  const seen = +((await db.prepare("SELECT v FROM config WHERE k = 'alerts_seen'").first()) || { v: 0 }).v
  const [f, n, l] = await db.batch([
    db.prepare('SELECT COUNT(*) AS c FROM logins WHERE ok = 0 AND t > ?').bind(seen),
    db.prepare('SELECT COUNT(*) AS c FROM logins l WHERE l.ok = 1 AND l.t > ? AND NOT EXISTS (SELECT 1 FROM logins l2 WHERE l2.user_id = l.user_id AND l2.ok = 1 AND l2.ip = l.ip AND l2.id < l.id)').bind(seen),
    db.prepare('SELECT COUNT(*) AS c FROM users WHERE locked_until > ?').bind(now()),
  ])
  const c = (x) => (x.results && x.results[0] ? x.results[0].c : 0)
  return { failed: c(f), newIps: c(n), locked: c(l), seen }
}

async function health(db, env) {
  const t = now(), today = isoDay(t)
  const q = async (sql, ...a) => { try { return await db.prepare(sql).bind(...a).first() } catch (e) { return null } }
  const out = {
    users: (await q('SELECT COUNT(*) AS c FROM users')).c,
    sessions: (await q('SELECT COUNT(*) AS c FROM sessions WHERE expires > ?', t)).c,
    activeNow: (await q('SELECT COUNT(DISTINCT user_id) AS c FROM sessions WHERE last_seen > ?', t - 15 * 60)).c,
    loginsToday: (await q('SELECT COUNT(*) AS c FROM logins WHERE ok = 1 AND t >= ?', Math.floor(Date.parse(today) / 1000))).c,
    savesToday: (await q('SELECT COUNT(*) AS c FROM progress WHERE updated_at >= ?', Math.floor(Date.parse(today) / 1000))).c,
    progressBytes: ((await q('SELECT SUM(LENGTH(data)) AS c FROM progress')) || {}).c || 0,
    dbBytes: ((await q('SELECT page_count * page_size AS c FROM pragma_page_count(), pragma_page_size()')) || {}).c || null,
    lab: { configured: !!(env.LAB_API_URL && env.LAB_API_KEY) },
  }
  if (out.lab.configured) {
    const t0 = Date.now()
    try {
      const r = await fetch(env.LAB_API_URL.replace(/\/+$/, '') + '/health', { headers: { 'x-lab-key': env.LAB_API_KEY } })
      const j = await r.json().catch(() => ({}))
      out.lab = { configured: true, ok: r.ok && j.ok !== false, ms: Date.now() - t0, langs: j.langs || [], problems: j.problems || 0 }
    } catch (e) { out.lab = { configured: true, ok: false, ms: Date.now() - t0, error: 'unreachable' } }
  }
  return json(200, out)
}

// Animave's data in the backup: chats and messages, settings, learnings, chat options, change journals, chat summaries and the workspace
// files (their current text; older versions are not kept). Only the tables that exist are read, with the SQL that made
// them, so a restore can recreate them. Images and PDFs live in R2 (ws_assets): only their list is kept.
const AN_TABLES = ['an_chats', 'an_msgs', 'an_settings', 'an_permissions', 'an_defaults', 'an_learnings', 'an_chat_options', 'an_changes', 'an_summaries', 'ws_files', 'ws_assets']
async function animaveBackup(db) {
  const { results } = await db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name IN (" + AN_TABLES.map(() => '?').join(',') + ')').bind(...AN_TABLES).all()
  const have = AN_TABLES.filter((t) => (results || []).some((r) => r.name === t))
  const out = { schema: {}, tables: {} }
  if (!have.length) return out
  const res = await db.batch(have.map((t) => db.prepare('SELECT * FROM ' + t)))
  have.forEach((t, i) => { out.schema[t] = results.find((r) => r.name === t).sql; out.tables[t] = res[i].results || [] })
  return out
}
async function animaveRestore(db, a) {
  if (!a || typeof a !== 'object' || !a.tables || !a.schema) return []
  const stmts = [], col = /^[a-z_][a-z0-9_]{0,40}$/
  for (const t of AN_TABLES) {
    const rows = a.tables[t], sql = a.schema[t]
    if (!Array.isArray(rows) || typeof sql !== 'string') continue
    if (!new RegExp('^CREATE TABLE (?:IF NOT EXISTS )?"?' + t + '"?\\s*\\(', 'i').test(sql) || /;/.test(sql)) continue // only the table's own definition
    stmts.push(db.prepare(sql.replace(/^CREATE TABLE (IF NOT EXISTS )?/i, 'CREATE TABLE IF NOT EXISTS ')))
  }
  for (const t of AN_TABLES.slice().reverse()) if (Array.isArray(a.tables[t]) && typeof a.schema[t] === 'string') stmts.push(db.prepare('DELETE FROM ' + t))
  for (const t of AN_TABLES) {
    for (const row of Array.isArray(a.tables[t]) ? a.tables[t] : []) {
      if (!row || typeof row !== 'object') continue
      const cols = Object.keys(row).filter((c) => col.test(c))
      if (cols.length) stmts.push(db.prepare(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).bind(...cols.map((c) => row[c])))
    }
  }
  return stmts
}
async function backup(db) {
  const tables = ['users', 'progress', 'activity', 'activity_hours', 'announcements', 'assignments', 'mocks', 'requests', 'problem_votes']
  const res = await db.batch(tables.map((t) => db.prepare('SELECT * FROM ' + t)))
  const out = { kind: 'study-lab-backup', version: 1, created: now() }
  tables.forEach((t, i) => { out[t] = res[i].results || [] })
  out.animave = await animaveBackup(db)
  return new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store',
    'content-disposition': `attachment; filename="study-lab-backup-${isoDay(now())}.json"` } })
}
const COLS = {
  users: ['id', 'name', 'username', 'email', 'mobile', 'pass', 'is_admin', 'created_at', 'fails', 'locked_until', 'last_login', 'disabled', 'must_change', 'flags', 'goal', 'ann_seen'],
  progress: ['user_id', 'data', 'updated_at', 'ver'],
  activity: ['user_id', 'day', 'secs', 'lessons'],
  activity_hours: ['user_id', 'day', 'hour', 'secs'],
  announcements: ['id', 'text', 'created'],
  assignments: ['id', 'user_id', 'kind', 'ref', 'title', 'note', 'created', 'done_at'],
  mocks: ['id', 'from_id', 'to_id', 'at', 'topic', 'qs', 'scores', 'note', 'status', 'created'],
  requests: ['id', 'user_id', 'area', 'title', 'body', 'status', 'note', 'created'],
  problem_votes: ['user_id', 'slug', 'v'],
}
async function restore(db, body, me) {
  const b = body.backup
  if (!b || b.kind !== 'study-lab-backup' || b.version !== 1) return json(400, { error: 'This is not a Study Lab backup file.' })
  if (!Array.isArray(b.users) || !b.users.some((u) => u.is_admin)) return json(400, { error: 'The backup has no admin account; restoring it would lock you out.' })
  const stmts = Object.keys(COLS).map((t) => db.prepare('DELETE FROM ' + t))
  for (const [t, cols] of Object.entries(COLS)) {
    for (const row of b[t] || []) {
      stmts.push(db.prepare(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).bind(...cols.map((c) => (row[c] === undefined ? (c === 'flags' ? '{}' : ['ver', 'disabled', 'must_change', 'ann_seen', 'fails', 'locked_until', 'is_admin', 'secs', 'lessons'].includes(c) ? 0 : null) : row[c]))))
    }
  }
  stmts.push(db.prepare('DELETE FROM sessions WHERE user_id NOT IN (SELECT id FROM users) OR user_id != ?').bind(me.id)) // everyone else logs in again
  const an = await animaveRestore(db, b.animave) // a backup from before Animave was included leaves Animave as it is
  await db.batch(stmts.concat(an))
  const chats = b.animave && b.animave.tables && Array.isArray(b.animave.tables.an_chats) ? b.animave.tables.an_chats.length : null
  return json(200, { ok: true, users: b.users.length, chats })
}

async function addActivity(db, uid, day, secs, lessons) {
  await db.prepare('INSERT INTO activity (user_id, day, secs, lessons) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, day) DO UPDATE SET secs = MIN(86400, secs + excluded.secs), lessons = lessons + excluded.lessons').bind(uid, day, secs, lessons).run()
}

export async function onRequest({ request, env, params }) {
  const action = [].concat(params.path || []).join('/')
  if (!env.DB) return json(503, { error: 'Accounts are not set up yet: the D1 database is not bound as DB.' })
  if (request.method !== 'GET') { // changes only from our own pages (blocks cross-site requests)
    if (request.headers.get('Origin') !== new URL(request.url).origin) return json(403, { error: 'forbidden' })
    if (!(request.headers.get('content-type') || '').includes('application/json')) return json(415, { error: 'JSON only' })
  }
  const db = env.DB
  await schema(db)
  let body = {}
  if (request.method === 'POST' || request.method === 'PUT') {
    const text = await request.text()
    if (text.length > (action === 'admin/restore' ? MAX_RESTORE : MAX_PROGRESS + 1024)) return json(413, { error: 'too large' })
    try { body = JSON.parse(text || '{}') } catch (e) { return json(400, { error: 'bad JSON' }) }
  }
  if (action === 'login' && request.method === 'POST') return login(db, env, body, request)
  let user = await currentSession(db, request)
  const t = now()
  let ended = ''
  if (user && windowState(accessOf(user), t) !== 'ok') { ended = windowMessage(accessOf(user), t); user = null } // outside the access dates: as if logged out
  if (action === 'me') {
    if (!user) return json(200, Object.assign({ user: null, gate: false }, ended ? { access: ended } : {}), cookieOf(request) ? CLEAR : [])
    await db.prepare('UPDATE sessions SET last_seen = ? WHERE token_hash = ?').bind(t, user.s_hash).run()
    const out = { user: pub(user), gate: true }
    const ann = await db.prepare('SELECT id, text, created FROM announcements WHERE id > ? ORDER BY id DESC LIMIT 1').bind(user.ann_seen || 0).first()
    if (ann) out.announcement = ann
    if (user.is_admin) {
      out.ownPassword = await ownAdminPassword(db, env, user) // the admin changed it on the site
      out.weakAdminPassword = !out.ownPassword && (!RULES.password(String(env.ADMIN_PASSWORD || '')) || String(env.ADMIN_PASSWORD).length < 12)
      out.alerts = await alerts(db)
    }
    // renew the site cookie while the session lasts (it lives at most 1 hour)
    return json(200, out, [await gateFor(env, user, user.s_expires)])
  }
  if (action === 'logout' && request.method === 'POST') {
    const tk = cookieOf(request)
    if (tk) await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(tk)).run()
    return json(200, { ok: true }, CLEAR)
  }
  if (!user) return json(401, { error: ended || 'Please log in.' }, CLEAR)
  if (action === 'password' && request.method === 'POST') return changePassword(db, env, user, body)

  if (action === 'progress') {
    const expected = new URL(request.url).searchParams.get('expected')
    if (expected != null && expected !== String(user.id))
      return json(403, { error: 'This page belongs to a different account. Reload.', other: true })
    if (request.method === 'GET') {
      const row = await db.prepare('SELECT data, updated_at, ver FROM progress WHERE user_id = ?').bind(user.id).first()
      return json(200, row ? { data: JSON.parse(row.data), updatedAt: row.updated_at, ver: row.ver } : { data: null, updatedAt: 0, ver: 0 })
    }
    if (request.method === 'PUT') {
      const data = body.data
      // the page says which account its progress belongs to; a page left open from another user's login is refused
      if (body.uid !== user.id) return json(403, { error: 'This page belongs to a different account. Reload.', other: true })
      if (!data || typeof data !== 'object' || Array.isArray(data)) return json(400, { error: 'bad data' })
      const clean = {}
      for (const [k, v] of Object.entries(data)) if (/^studylab:[A-Za-z]+$/.test(k) && typeof v === 'string') clean[k] = v
      const text = JSON.stringify(clean)
      if (text.length > MAX_PROGRESS) return json(413, { error: 'progress too large' })
      // a save is only accepted on top of the version it was made from; another device's save in between gives 409
      // with the current progress, and the browser merges and tries again (sync.js), so no device overwrites another
      const base = Math.floor(+body.base) || 0
      const old = await db.prepare('SELECT data FROM progress WHERE user_id = ?').bind(user.id).first()
      let r = await db.prepare('UPDATE progress SET data = ?, updated_at = ?, ver = ver + 1 WHERE user_id = ? AND ver = ?').bind(text, t, user.id, base).run()
      if (base === 0 && !(r.meta && r.meta.changes)) r = await db.prepare('INSERT INTO progress (user_id, data, updated_at, ver) VALUES (?, ?, ?, 1) ON CONFLICT(user_id) DO NOTHING').bind(user.id, text, t).run()
      if (!r.meta || !r.meta.changes) {
        const row = await db.prepare('SELECT data, ver FROM progress WHERE user_id = ?').bind(user.id).first()
        return json(409, { error: 'Saved from another device just now.', stale: true, data: row ? JSON.parse(row.data) : {}, ver: row ? row.ver : 0 })
      }
      // lessons finished today, for the activity calendar
      const n0 = J(J(old && old.data, {})['studylab:done'], []).length, n1 = J(clean['studylab:done'], []).length
      if (n1 > n0) await addActivity(db, user.id, typeof body.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : isoDay(t), 0, n1 - n0)
      return json(200, { ok: true, updatedAt: t, ver: base + 1 })
    }
  }
  if (action === 'activity' && request.method === 'POST') { // study time from the app (seconds the tab was in use)
    const day = String(body.day || ''), secs = Math.max(0, Math.min(900, Math.floor(+body.secs) || 0))
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Math.abs(Date.parse(day) / 1000 - Date.parse(isoDay(t)) / 1000) > 2 * DAY) return json(400, { error: 'bad day' })
    if (secs) await addActivity(db, user.id, day, secs, 0)
    // the same seconds by hour of the day (the learner's local time), for peak-hours telemetry
    const hrs = body.hours && typeof body.hours === 'object' && !Array.isArray(body.hours) ? body.hours : {}, st = []
    let left = secs
    for (const [h, v] of Object.entries(hrs)) {
      const hour = Math.floor(+h), s = Math.min(left, Math.max(0, Math.floor(+v) || 0))
      if (!(hour >= 0 && hour <= 23) || !s) continue
      left -= s
      st.push(db.prepare('INSERT INTO activity_hours (user_id, day, hour, secs) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, day, hour) DO UPDATE SET secs = MIN(3600, secs + excluded.secs)').bind(user.id, day, hour, s))
    }
    if (st.length) await db.batch(st)
    return json(200, { ok: true })
  }
  if (action === 'mine' && request.method === 'GET') { // the user's own panel: activity, goal, assignments, devices
    const [act, asg, sess, hrs] = await db.batch([
      db.prepare('SELECT day, secs, lessons FROM activity WHERE user_id = ? AND day >= ? ORDER BY day').bind(user.id, isoDay(t - 370 * DAY)),
      db.prepare('SELECT id, kind, ref, title, note, created, done_at FROM assignments WHERE user_id = ? ORDER BY id DESC LIMIT 50').bind(user.id),
      db.prepare('SELECT substr(token_hash, 1, 16) AS sid, created, last_seen, ip, ua FROM sessions WHERE user_id = ? AND expires > ? ORDER BY last_seen DESC').bind(user.id, t),
      db.prepare('SELECT day, hour, secs FROM activity_hours WHERE user_id = ? AND day >= ?').bind(user.id, isoDay(t - 60 * DAY)),
    ])
    return json(200, { activity: (act.results || []).map((a) => [a.day, a.secs, a.lessons]), hours: (hrs.results || []).map((a) => [a.day, a.hour, a.secs]), goal: J(user.goal, null),
      assignments: (asg.results || []).map((a) => ({ id: a.id, kind: a.kind, ref: a.ref, title: a.title, note: a.note, created: a.created, doneAt: a.done_at })),
      sessions: (sess.results || []).map((s) => ({ sid: s.sid, created: s.created, lastSeen: s.last_seen, ip: s.ip, ua: s.ua, current: user.s_hash.startsWith(s.sid) })) })
  }
  // ---- study buddies: other users' Routine status (only plan, days done, today's blocks, study days) and mock interviews ----
  // feature requests: any signed-in user sends one to the admin and sees the admin's answer
  const AREAS = ['New content or topic', 'Routine and Ultra plan', 'Lessons, notes and highlights', 'Labs and code editor', 'Design and layout', 'Admin and accounts', 'Other']
  if (action === 'feature' && request.method === 'GET') {
    return json(200, { requests: ((await db.prepare('SELECT id, area, title, body, status, note, created FROM requests WHERE user_id = ? ORDER BY id DESC LIMIT 30').bind(user.id).all()).results || []), areas: AREAS })
  }
  if (action === 'feature' && request.method === 'POST') {
    const title = String(body.title || '').trim().slice(0, 120), text = String(body.body || '').trim().slice(0, 2000), area = AREAS.includes(body.area) ? body.area : 'Other'
    if (title.length < 3) return json(400, { error: 'Give the request a short title.', field: 'title' })
    if (text.length < 5) return json(400, { error: 'Describe what you would like.', field: 'body' })
    const recent = await db.prepare('SELECT COUNT(*) AS n FROM requests WHERE user_id = ? AND created > ?').bind(user.id, t - DAY).first()
    if (recent && recent.n >= 10) return json(429, { error: 'You have sent 10 requests today. Try again tomorrow.' })
    await db.prepare('INSERT INTO requests (user_id, area, title, body, status, created) VALUES (?, ?, ?, ?, ?, ?)').bind(user.id, area, title, text, 'open', t).run()
    return json(201, { ok: true })
  }
  // problem votes (Code editor): one thumbs up or down per user per problem, everybody sees the totals
  if (action === 'vote') {
    const slug = String(request.method === 'GET' ? new URL(request.url).searchParams.get('slug') : body.slug || '').trim()
    if (!/^[a-z0-9][a-z0-9\-\/]{2,160}$/.test(slug)) return json(400, { error: 'Unknown problem.' })
    if (request.method === 'POST') {
      const v = body.v === 1 ? 1 : body.v === -1 ? -1 : 0
      if (v === 0) await db.prepare('DELETE FROM problem_votes WHERE user_id = ? AND slug = ?').bind(user.id, slug).run()
      else await db.prepare('INSERT INTO problem_votes (user_id, slug, v) VALUES (?, ?, ?) ON CONFLICT (user_id, slug) DO UPDATE SET v = excluded.v').bind(user.id, slug, v).run()
    }
    const c = await db.prepare('SELECT SUM(CASE WHEN v = 1 THEN 1 ELSE 0 END) AS up, SUM(CASE WHEN v = -1 THEN 1 ELSE 0 END) AS down FROM problem_votes WHERE slug = ?').bind(slug).first()
    const m = await db.prepare('SELECT v FROM problem_votes WHERE user_id = ? AND slug = ?').bind(user.id, slug).first()
    return json(200, { up: (c && c.up) || 0, down: (c && c.down) || 0, mine: m ? m.v : 0 })
  }
  if (/^buddy(?:\/|$)/.test(action) && accessOf(user).offTools.includes('buddy')) return json(403, { error: 'Study buddies are turned off for your account.', access: 'off' })
  if (action === 'buddy' && request.method === 'GET') {
    const [us, act, mk] = await db.batch([
      db.prepare('SELECT u.id, u.name, u.username, p.data FROM users u LEFT JOIN progress p ON p.user_id = u.id WHERE u.id != ? AND u.disabled = 0').bind(user.id),
      db.prepare('SELECT user_id, day, secs, lessons FROM activity WHERE user_id != ? AND day >= ?').bind(user.id, isoDay(t - 40 * DAY)),
      db.prepare('SELECT m.*, a.name AS from_name, b.name AS to_name FROM mocks m JOIN users a ON a.id = m.from_id JOIN users b ON b.id = m.to_id WHERE (m.from_id = ? OR m.to_id = ?) AND m.status != ? ORDER BY m.at DESC LIMIT 40').bind(user.id, user.id, 'cancelled'),
    ])
    const A = {}; for (const a of act.results || []) (A[a.user_id] = A[a.user_id] || []).push([a.day, a.secs, a.lessons])
    const buddies = (us.results || []).map((u) => {
      const d = J(u.data, {}), g = (k, def) => J(d[k], def), sched = g('studylab:routineSched', {})
      if (sched.share === false) return { id: u.id, name: u.name, hidden: true }
      return { id: u.id, name: u.name, username: u.username, role: g('studylab:role', ''), activity: A[u.id] || [],
        routine: { plan: g('studylab:routinePlan', null), sched, done: g('studylab:routineDone', null), days: g('studylab:routine', {}), steps: g('studylab:routineSteps', {}) } }
    })
    const mocks = (mk.results || []).map((m) => ({ id: m.id, fromId: m.from_id, toId: m.to_id, fromName: m.from_name, toName: m.to_name, at: m.at, topic: m.topic,
      qs: J(m.qs, []), scores: J(m.scores, null), note: m.note, status: m.status, mine: m.from_id === user.id ? 'ask' : 'answer' }))
    return json(200, { buddies, mocks })
  }
  if (action === 'buddy/mock' && request.method === 'POST') { // the creator asks the questions (from_id) unless they asked to be interviewed
    const other = await db.prepare('SELECT id FROM users WHERE id = ? AND disabled = 0').bind(Math.floor(+body.with) || 0).first()
    if (!other || other.id === user.id) return json(400, { error: 'Choose your study buddy.' })
    const at = Math.floor(+body.at) || 0, topic = String(body.topic || '').slice(0, 120), qs = Array.isArray(body.qs) ? body.qs.slice(0, 10).map((q) => String(q).slice(0, 300)) : []
    if (at < t - DAY || at > t + 60 * DAY || !topic || !qs.length) return json(400, { error: 'Choose a time in the next 60 days and a topic.' })
    const ask = body.role !== 'answer'
    await db.prepare('INSERT INTO mocks (from_id, to_id, at, topic, qs, status, created) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(ask ? user.id : other.id, ask ? other.id : user.id, at, topic, JSON.stringify(qs), 'planned', t).run()
    return json(201, { ok: true })
  }
  if (action === 'buddy/mock/score' && request.method === 'POST') { // only the interviewer scores
    const m = await db.prepare('SELECT * FROM mocks WHERE id = ? AND from_id = ?').bind(Math.floor(+body.id) || 0, user.id).first()
    if (!m) return json(404, { error: 'Only the interviewer can score this mock.' })
    const scores = (Array.isArray(body.scores) ? body.scores : []).slice(0, 10).map((x) => Math.max(0, Math.min(5, Math.floor(+x) || 0)))
    await db.prepare('UPDATE mocks SET scores = ?, note = ?, status = ? WHERE id = ?').bind(JSON.stringify(scores), String(body.note || '').slice(0, 1000) || null, 'done', m.id).run()
    return json(200, { ok: true })
  }
  if (action === 'buddy/mock/cancel' && request.method === 'POST') {
    await db.prepare('UPDATE mocks SET status = ? WHERE id = ? AND (from_id = ? OR to_id = ?)').bind('cancelled', Math.floor(+body.id) || 0, user.id, user.id).run()
    return json(200, { ok: true })
  }
  if (action === 'ann/seen' && request.method === 'POST') {
    await db.prepare('UPDATE users SET ann_seen = MAX(ann_seen, ?) WHERE id = ?').bind(Math.floor(+body.id) || 0, user.id).run()
    return json(200, { ok: true })
  }
  if (action === 'assign/done' && request.method === 'POST') {
    await db.prepare('UPDATE assignments SET done_at = ? WHERE id = ? AND user_id = ? AND done_at IS NULL').bind(t, Math.floor(+body.id) || 0, user.id).run()
    return json(200, { ok: true })
  }

  if (action.startsWith('admin/')) {
    if (!user.is_admin) return json(403, { error: 'Admins only.' })
    const uid = Math.floor(+body.id) || 0
    const target = uid ? await db.prepare('SELECT * FROM users WHERE id = ?').bind(uid).first() : null
    const needUser = () => (target ? null : json(404, { error: 'No such user.' }))
    switch (action) {
      case 'admin/users': return request.method === 'POST' ? createUser(db, body) : listUsers(db)
      case 'admin/user/update': return updateUser(db, body)
      case 'admin/user/disable': {
        if (needUser()) return needUser()
        if (target.is_admin) return json(400, { error: 'The admin account cannot be disabled.' })
        await db.batch([db.prepare('UPDATE users SET disabled = ? WHERE id = ?').bind(body.disabled ? 1 : 0, uid), db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(body.disabled ? uid : -1)])
        return json(200, { ok: true })
      }
      case 'admin/user/delete': {
        if (needUser()) return needUser()
        if (target.is_admin) return json(400, { error: 'The admin account cannot be deleted.' })
        if (String(body.confirm || '') !== target.username) return json(400, { error: 'Type the username to confirm.' })
        // Optional AI tables are created lazily. Inspect only the fixed table
        // allowlist, delete dependent board chunks/journals before metadata
        // and delete the user last, in the same D1 transaction.
        const optional = [
          ['assist_board_parts', 'uid'], ['assist_turn_journal', 'uid'],
          ['assist_boards', 'uid'], ['tutor_q', 'user_id'], ['an_providers', 'user_id'],
        ]
        const present = await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN (" + optional.map(() => '?').join(',') + ")").bind(...optional.map(([name]) => name)).all()
        const tables = new Set((present.results || []).map(row => row.name))
        const owned = optional.filter(([name]) => tables.has(name)).map(([name, column]) => name + ' WHERE ' + column)
        await db.batch(owned.concat(['sessions WHERE user_id', 'progress WHERE user_id', 'activity WHERE user_id', 'activity_hours WHERE user_id', 'assignments WHERE user_id', 'mocks WHERE from_id', 'mocks WHERE to_id', 'requests WHERE user_id', 'problem_votes WHERE user_id', 'tutor_usage WHERE user_id', 'users WHERE id']).map((w) => db.prepare('DELETE FROM ' + w + ' = ?').bind(uid)))
        return json(200, { ok: true })
      }
      case 'admin/user/data': { // a user's progress and study time, for the admin's Ultra plan telemetry (no login log)
        const id = Math.floor(+new URL(request.url).searchParams.get('id')) || 0
        const [pr, ac, hr] = await db.batch([
          db.prepare('SELECT data FROM progress WHERE user_id = ?').bind(id),
          db.prepare('SELECT day, secs, lessons FROM activity WHERE user_id = ? AND day >= ?').bind(id, isoDay(t - 60 * DAY)),
          db.prepare('SELECT day, hour, secs FROM activity_hours WHERE user_id = ? AND day >= ?').bind(id, isoDay(t - 60 * DAY)),
        ])
        const row = (pr.results || [])[0]
        return json(200, { data: row ? J(row.data, {}) : {}, activity: (ac.results || []).map((a) => [a.day, a.secs, a.lessons]), hours: (hr.results || []).map((a) => [a.day, a.hour, a.secs]) })
      }
      case 'admin/user/progress': { // read-only "view as user" for the admin
        const id = Math.floor(+new URL(request.url).searchParams.get('id')) || 0
        const u = await db.prepare('SELECT u.id, u.name, u.username, p.data FROM users u LEFT JOIN progress p ON p.user_id = u.id WHERE u.id = ?').bind(id).first()
        if (!u) return json(404, { error: 'No such user.' })
        await log(db, true, user.id, 'viewed as @' + u.username, ipOf(request), 'admin view as')
        return json(200, { id: u.id, name: u.name, username: u.username, data: J(u.data, {}) })
      }
      case 'admin/signout': {
        if (needUser()) return needUser()
        await db.batch([db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid), db.prepare('UPDATE users SET fails = 0, locked_until = 0 WHERE id = ?').bind(uid)])
        return json(200, { ok: true })
      }
      case 'admin/session/end': {
        await db.prepare('DELETE FROM sessions WHERE user_id = ? AND substr(token_hash, 1, 16) = ?').bind(uid, String(body.sid || '')).run()
        return json(200, { ok: true })
      }
      case 'admin/flags': // the older name
      case 'admin/access': { // what one user may open (lib/access.js); the admin account keeps full access, only its AI limit is set
        if (needUser()) return needUser()
        const c = checkAccess(body.access || body.flags || {})
        if (c.error) return json(400, { error: c.error })
        const a = target.is_admin ? { ...normAccess({}), ai: c.access.ai, labx: c.access.labx } : c.access
        await db.prepare('UPDATE users SET flags = ? WHERE id = ?').bind(JSON.stringify(a), uid).run()
        return json(200, { ok: true, access: a })
      }
      case 'admin/access/default': { // the access new users start with (each user keeps their own dates, AI limit and LabX machine)
        if (request.method === 'GET') return json(200, { access: normAccess(await conf(db, 'access_default', {})), tools: TOOLS, roles: ROLES })
        const c = checkAccess(body.access || {})
        if (c.error) return json(400, { error: c.error })
        const a = { ...c.access, from: '', until: '' } // dates are per user
        await setConf(db, 'access_default', a)
        if (body.apply === true) { // also give it to every user now (not the admin; each keeps their own dates and AI limit)
          const { results } = await db.prepare('SELECT id, flags FROM users WHERE is_admin = 0').all()
          const stmts = (results || []).map((r) => { const o = normAccess(r.flags); return db.prepare('UPDATE users SET flags = ? WHERE id = ?').bind(JSON.stringify({ ...a, from: o.from, until: o.until, ai: o.ai, labx: o.labx }), r.id) })
          if (stmts.length) await db.batch(stmts)
          return json(200, { ok: true, access: a, applied: stmts.length })
        }
        return json(200, { ok: true, access: a })
      }
      case 'admin/ai': { // AI tutor: model, effort, the default daily limit, and use
        if (request.method === 'POST') {
          const out = { ok: true }
          if (body.daily !== undefined) {
            const n = Math.floor(+body.daily)
            if (!(n >= 1 && n <= AI_MAX)) return json(400, { error: 'Choose 1 to ' + AI_MAX + ' answers a day.' })
            await setConf(db, 'tutor_daily', n); out.daily = n
          }
          if (body.model !== undefined) {
            const m = String(body.model || '').trim()
            if (m && !/^[A-Za-z0-9][A-Za-z0-9._:\/-]{0,99}$/.test(m)) return json(400, { error: 'That model name is not valid.' })
            await setConf(db, 'tutor_model', m); out.model = m
          }
          if (body.newUserKey !== undefined) { // new users start with the owner's direct key (the key switch moved here from the Access page)
            const d = normAccess(await conf(db, 'access_default', {})); d.ai = { ...d.ai, key: body.newUserKey === true }
            await setConf(db, 'access_default', d); out.newUserKey = d.ai.key
          }
          if (body.reads !== undefined) { // what AI Assist may read, for everyone (a user's own setting can turn more off): the scopes left ON
            if (!Array.isArray(body.reads) || body.reads.some((r) => !READS.includes(r))) return json(400, { error: 'Choose from content, mine and admin.' })
            const off = READS.filter((r) => !body.reads.includes(r))
            await setConf(db, 'tutor_reads_off', off); out.reads = READS.filter((r) => !off.includes(r))
          }
          if (body.effort !== undefined) {
            const e = String(body.effort || '')
            if (e && !EFFORTS.includes(e)) return json(400, { error: 'Choose none, low, medium, high, xhigh or max.' })
            await setConf(db, 'tutor_effort', e); out.effort = e
          }
          return json(200, out)
        }
        const days = []; for (let i = 6; i >= 0; i--) days.push(istDay(t - i * DAY))
        const { results } = await db.prepare('SELECT user_id, day, n FROM tutor_usage WHERE day >= ?').bind(days[0]).all()
        const readsOff = [].concat(await conf(db, 'tutor_reads_off', []))
        const newUserKey = normAccess(await conf(db, 'access_default', {})).ai.key === true
        return json(200, { daily: await tutorDaily(db, env), envDaily: Math.max(1, parseInt(env.TUTOR_DAILY, 10) || 150), today: days[6], days,
          usage: (results || []).map((r) => [r.user_id, r.day, r.n]),
          model: await conf(db, 'tutor_model', ''), effort: await conf(db, 'tutor_effort', ''), efforts: EFFORTS, newUserKey, reads: READS.filter((r) => !readsOff.includes(r)),
          engine: { envModel: env.TUTOR_LLM_MODEL || null, direct: !!(env.TUTOR_LLM_KEY && (String(env.TUTOR_LLM_FORMAT || '').toLowerCase() === 'kiro' || (env.TUTOR_LLM_URL && env.TUTOR_LLM_MODEL))), format: String(env.TUTOR_LLM_FORMAT || '').toLowerCase() || null, model: env.TUTOR_LLM_MODEL || null, lambda: !!(env.TUTOR_API_URL && env.TUTOR_API_KEY), everyoneUsesKey: String(env.TUTOR_LLM_USERS || '').toLowerCase() === 'all' } })
      }
      case 'admin/goal': {
        if (needUser()) return needUser()
        const text = String(body.text || '').trim().slice(0, 200), minutes = Math.max(0, Math.min(900, Math.floor(+body.minutes) || 0))
        await db.prepare('UPDATE users SET goal = ? WHERE id = ?').bind(text || minutes ? JSON.stringify({ text, minutes, set: t }) : null, uid).run()
        return json(200, { ok: true })
      }
      case 'admin/assign': {
        if (request.method === 'GET') return json(405, { error: 'POST' })
        if (body.remove) { await db.prepare('DELETE FROM assignments WHERE id = ?').bind(Math.floor(+body.remove) || 0).run(); return json(200, { ok: true }) }
        if (needUser()) return needUser()
        const kind = String(body.kind || ''), ref = String(body.ref || '').slice(0, 300), title = String(body.title || '').slice(0, 200)
        if (!['lesson', 'lab', 'labx'].includes(kind) || !ref || !title) return json(400, { error: 'Choose what to assign.' })
        await db.prepare('INSERT INTO assignments (user_id, kind, ref, title, note, created) VALUES (?, ?, ?, ?, ?, ?)').bind(uid, kind, ref, title, String(body.note || '').slice(0, 300) || null, t).run()
        return json(201, { ok: true })
      }
      case 'admin/ann': {
        if (request.method === 'GET') return json(200, { announcements: ((await db.prepare('SELECT * FROM announcements ORDER BY id DESC LIMIT 30').all()).results || []) })
        if (body.remove) { await db.prepare('DELETE FROM announcements WHERE id = ?').bind(Math.floor(+body.remove) || 0).run(); return json(200, { ok: true }) }
        const text = String(body.text || '').trim().slice(0, 500)
        if (!text) return json(400, { error: 'Write the announcement first.' })
        await db.prepare('INSERT INTO announcements (text, created) VALUES (?, ?)').bind(text, t).run()
        await db.prepare('UPDATE users SET ann_seen = (SELECT MAX(id) FROM announcements) WHERE id = ?').bind(user.id).run() // the author does not get their own pop-up
        return json(201, { ok: true })
      }
      case 'admin/logins': {
        const { results } = await db.prepare('SELECT l.t, l.ident, l.ip, l.ok, l.note, u.username FROM logins l LEFT JOIN users u ON u.id = l.user_id ORDER BY l.id DESC LIMIT 50').all()
        return json(200, { logins: results, alerts: await alerts(db) })
      }
      case 'admin/alerts/seen': {
        await db.prepare("INSERT INTO config (k, v) VALUES ('alerts_seen', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(String(t)).run()
        return json(200, { ok: true })
      }
      case 'admin/requests': { // every feature request with who sent it; POST updates the status and the admin's answer, or removes one
        if (request.method === 'POST') {
          const id = Math.floor(+body.id) || 0
          if (body.remove) { await db.prepare('DELETE FROM requests WHERE id = ?').bind(id).run(); return json(200, { ok: true }) }
          const st = ['open', 'planned', 'done', 'declined'].includes(body.status) ? body.status : 'open'
          await db.prepare('UPDATE requests SET status = ?, note = ? WHERE id = ?').bind(st, String(body.note || '').trim().slice(0, 500) || null, id).run()
          return json(200, { ok: true })
        }
        return json(200, { requests: ((await db.prepare('SELECT r.id, r.area, r.title, r.body, r.status, r.note, r.created, u.name AS who FROM requests r LEFT JOIN users u ON u.id = r.user_id ORDER BY CASE r.status WHEN \'open\' THEN 0 WHEN \'planned\' THEN 1 ELSE 2 END, r.id DESC LIMIT 200').all()).results || []) })
      }
      case 'admin/health': return health(db, env)
      case 'admin/db': { const r = await dbStats(db, env, request.method === 'POST' ? (body || {}) : null); return json(r.status, r.body) } // lib/dbstats.js: the Database page
      case 'admin/backup': return backup(db)
      case 'admin/restore': return restore(db, body, user)
    }
  }
  return json(404, { error: 'not found' })
}
