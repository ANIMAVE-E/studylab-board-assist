// What each user may open: one model for the accounts API, the site cookie (lib/gate.js), the middleware, the lab proxy and
// AI Assist. Stored as JSON in users.flags; the admin sets it in the admin panel (Access). brain/architecture/08-accounts.md
//   { roles: [workspace ids], offPaths: [learning path slugs], offTools: [tool keys], from: "YYYY-MM-DD", until: "YYYY-MM-DD",
//     ai: { limit: answers a day or null (= the site default), key: true = answers from the owner's direct API key,
//           models: the models this user may pick in the AI chats (ids of the key's models; empty = only the site's model),
//           efforts: the effort levels they may pick (empty = only the site's effort); admins may pick any,
//           noRead: what AI Assist may NOT read for this user: content (courses, labs) | mine (their own progress, notes) | admin (admin data) },
//     labx: where this user's Linux Lab by LabX labs run: "vm" = the LabX VM (a full machine with root, functions/api/vm.js)
//           | "bash" = the bash sandbox (the lab Lambda) | null = the default: bash, admins the VM }
// Everything not listed as off is allowed, so new paths and tools are open until the admin turns them off.
// Admins always have full access. Dates are whole days in India time (IST, UTC+5:30), both ends included.

export const ROLES = ['ai-engineer', 'devops-engineer', 'sde']
export const TOOLS = ['devopsLab', 'linuxLab', 'sqlLab', 'hldLab', 'backend', 'code', 'notes', 'routine', 'buddy', 'tutor']
export const AI_MAX = 2000 // highest daily limit the admin can set
export const LABX = ['vm', 'bash'] // where a user's LabX labs run
export const READS = ['content', 'mine', 'admin'] // what AI Assist may read: the courses and labs, the user's own progress and notes, the admin's data (admin account only)
export const EFFORTS = ['none', 'low', 'medium', 'high', 'xhigh', 'max'] // effort levels a user may be given
const MODEL_RE = /^[A-Za-z0-9._:/-]{1,100}$/
const IST = 5.5 * 3600
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,40}$/

const J = (s, d) => { if (s && typeof s === 'object') return s; try { const v = JSON.parse(s); return v == null ? d : v } catch (e) { return d } }
const day = (v) => (typeof v === 'string' && DAY_RE.test(v) && !isNaN(Date.parse(v + 'T00:00:00Z')) ? v : '')
const uniq = (a) => Array.from(new Set(a))

// a clean access object from what is stored (also reads the older { roles, labs, notes } switches)
export function normAccess(raw) {
  const f = J(raw, {}) || {}
  const roles = Array.isArray(f.roles) ? uniq(f.roles.filter((r) => ROLES.includes(r))) : []
  let offTools = Array.isArray(f.offTools) ? f.offTools.filter((t) => TOOLS.includes(t)) : []
  if (f.labs === false) offTools.push('devopsLab', 'linuxLab')
  if (f.notes === false) offTools.push('notes')
  offTools = uniq(offTools)
  const offPaths = Array.isArray(f.offPaths) ? uniq(f.offPaths.filter((p) => typeof p === 'string' && SLUG_RE.test(p))).slice(0, 60) : []
  const ai = f.ai && typeof f.ai === 'object' ? f.ai : {}
  const lim = ai.limit == null || ai.limit === '' ? null : Math.floor(+ai.limit)
  return {
    roles: roles.length ? roles : ROLES.slice(),
    offPaths,
    offTools,
    from: day(f.from),
    until: day(f.until),
    ai: { limit: lim == null || isNaN(lim) ? null : Math.max(0, Math.min(AI_MAX, lim)), key: ai.key === true,
      models: Array.isArray(ai.models) ? uniq(ai.models.filter((m) => typeof m === 'string' && MODEL_RE.test(m))).slice(0, 20) : [],
      efforts: Array.isArray(ai.efforts) ? EFFORTS.filter((e) => ai.efforts.includes(e)) : [],
      noRead: Array.isArray(ai.noRead) ? READS.filter((r) => ai.noRead.includes(r)) : [] },
    labx: LABX.includes(f.labx) ? f.labx : null,
  }
}

// what the admin sent, checked: an error message, or the access object to store
export function checkAccess(input) {
  const f = input && typeof input === 'object' ? input : {}
  if (Array.isArray(f.roles) && !f.roles.some((r) => ROLES.includes(r))) return { error: 'Leave at least one workspace on.' }
  for (const k of ['from', 'until']) if (f[k] && !day(f[k])) return { error: 'Dates must look like 2026-12-31.' }
  const a = normAccess(f)
  if (a.from && a.until && a.until < a.from) return { error: 'The end date is before the start date.' }
  return { access: a }
}

export const fullAccess = () => normAccess({})
export const accessOf = (u) => (u && u.is_admin ? { ...fullAccess(), ai: normAccess(u.flags).ai, labx: normAccess(u.flags).labx, admin: true } : normAccess(u && u.flags))
// where this user's LabX labs run: "vm" (the admin set it, or an admin who did not choose bash) or "bash"
export const labxMode = (u) => { if (!u) return 'bash'; const a = normAccess(u.flags); return a.labx === 'vm' || (u.is_admin && a.labx !== 'bash') ? 'vm' : 'bash' }

// first and last second (unix time) of a day in IST
export const dayStart = (d) => Math.floor(Date.parse(d + 'T00:00:00Z') / 1000) - IST
export const dayEnd = (d) => dayStart(d) + 86400 - 1
export const istDay = (t) => new Date((t + IST) * 1000).toISOString().slice(0, 10)

// 'ok', 'before' (access starts later) or 'after' (access has ended)
export function windowState(a, t) {
  if (!a || a.admin) return 'ok'
  if (a.from && t < dayStart(a.from)) return 'before'
  if (a.until && t > dayEnd(a.until)) return 'after'
  return 'ok'
}
const nice = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export function windowMessage(a, t) {
  const w = windowState(a, t)
  if (w === 'before') return 'Your access starts on ' + nice(a.from) + '. Ask your admin if you need it sooner.'
  if (w === 'after') return 'Your access ended on ' + nice(a.until) + '. Ask your admin to extend it.'
  return ''
}

// ---- the short form carried in the site cookie (signed with it): only what the middleware needs ----
// (ASCII only: path slugs, tool keys and a number)
const b64url = (s) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64url = (s) => atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
// '' = full access (admins, and users with nothing turned off and no end date)
export function packAccess(a) {
  if (!a || a.admin) return ''
  const o = {}
  if (a.offPaths.length) o.p = a.offPaths
  if (a.offTools.length) o.t = a.offTools
  if (a.until) o.u = dayEnd(a.until)
  return Object.keys(o).length ? b64url(JSON.stringify(o)) : ''
}
export function unpackAccess(s) {
  if (!s) return { p: [], t: [], u: 0 }
  try { const o = JSON.parse(unb64url(s)); return { p: Array.isArray(o.p) ? o.p : [], t: Array.isArray(o.t) ? o.t : [], u: +o.u || 0 } } catch (e) { return null }
}

// ---- which files and APIs belong to which learning path or tool ----
// Lesson text that loads on demand (c/<path>/, packs/<path>/, assets/<path>/) and tool data. The content-<path>.js files load
// with the page for everyone, so those paths are hidden in the app (account.js) rather than here.
const TOOL_FILES = [
  [/^\/study\/lab\/data\//, 'devopsLab'],
  [/^\/study\/labx-lab\/data\//, 'linuxLab'],
  [/^\/study\/sqllab\//, 'sqlLab'],
  [/^\/study\/hld-lab-data\.js$/, 'hldLab'],
  [/^\/study\/(?:backend-data|repo-data|repo-bundle)\.js$/, 'backend'],
  [/^\/study\/repo\//, 'backend'],
  [/^\/api\/lab\/(?:run|check|file)$/, 'devopsLab'],
  [/^\/api\/lab\/labx\//, 'linuxLab'],
  [/^\/api\/lab\/code$/, 'code'],
  [/^\/api\/tutor$/, 'tutor'],
]
const PATH_FILES = /^\/study\/(?:c|packs|assets)\/([a-z0-9][a-z0-9-]*)\//
// null when allowed, else { kind: 'tool'|'path', key }
export function blockedBy(pathname, acc) {
  if (!acc) return null
  const m = PATH_FILES.exec(pathname)
  if (m && acc.p.includes(m[1])) return { kind: 'path', key: m[1] }
  for (const [re, tool] of TOOL_FILES) if (re.test(pathname)) return acc.t.includes(tool) ? { kind: 'tool', key: tool } : null
  return null
}

// the site's default AI tutor answers a day: set in the admin panel (config tutor_daily), else the TUTOR_DAILY secret, else 150
export async function tutorDaily(db, env) {
  let v = null
  try { const r = await db.prepare("SELECT v FROM config WHERE k = 'tutor_daily'").first(); v = r ? JSON.parse(r.v) : null } catch (e) { v = null }
  return v != null && +v >= 1 ? Math.min(AI_MAX, Math.floor(+v)) : Math.max(1, parseInt(env.TUTOR_DAILY, 10) || 150)
}

// what AI Assist may read for this user: every scope in READS that this user's setting (ai.noRead) and the site default
// (config tutor_reads_off, set in the admin panel) leave on; 'admin' only for an admin account
export async function readsFor(db, row, a) {
  let off = []
  if (db) { try { const r = await db.prepare("SELECT v FROM config WHERE k = 'tutor_reads_off'").first(); const v = r ? JSON.parse(r.v) : []; if (Array.isArray(v)) off = v } catch (e) { off = [] } }
  const mine = a && a.ai && Array.isArray(a.ai.noRead) ? a.ai.noRead : []
  return READS.filter((r) => !off.includes(r) && !mine.includes(r) && (r !== 'admin' || !!(row && row.is_admin)))
}
