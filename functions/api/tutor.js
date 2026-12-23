// Cloudflare Pages Function: POST /api/tutor, the engine behind Neoco AI (mode neoco*, whole-website help) and
// AI Assist (mode assist*, code editor / DSA sheet / labs / teacher blackboard only; surface enforced below, before quota).
// functions/_middleware.js has already checked the login cookie. Here: same-origin only, a size limit, a daily limit per
// user (D1 table tutor_usage); the browser never sees a key. Two ways to answer:
//
// 1. Directly from a chat API (no Lambda): set these in Cloudflare Pages (Settings > Variables and Secrets)
//      TUTOR_LLM_URL    the API address, e.g. https://api.openai.com/v1/chat/completions or .../v1/messages
//                       (a base ending in /v1 also works: the path is added for the format)
//      TUTOR_LLM_KEY    the API key (add it as a Secret)
//      TUTOR_LLM_MODEL  the model name the API expects
//      TUTOR_LLM_FORMAT optional: openai (default) or anthropic (default when the URL ends in /messages)
//      TUTOR_LLM_AUTH   optional: bearer (Authorization: Bearer <key>, default for openai) or a header name such as
//                       x-api-key (default for anthropic)
//      TUTOR_LLM_USERS  optional: all = everyone uses this key. Otherwise admins, and users the admin gave "Uses the
//                       direct key" in the admin panel (AI tutor), use it; the rest go to the Lambda below
//    Kiro key (ksk_...): TUTOR_LLM_FORMAT = kiro and TUTOR_LLM_KEY; optional TUTOR_LLM_MODEL (empty = Kiro's default
//    model), TUTOR_KIRO_REGION (default us-east-1), TUTOR_LLM_URL (default https://q.<region>.amazonaws.com/).
//    This uses Kiro's private backend (the one kiro-cli and the IDE use), not a documented public API: it may stop
//    working when Kiro changes it. Admins can test it with GET /api/tutor?check=models (lists the models of the key).
//    Composer model selector (AI Assist/Neoco): the request may carry pick.provider =
//    auto|gemini|claude|chatgpt. Named slots: GEMINI_API_KEY,
//    ANTHROPIC_API_KEY (or CLAUDE_API_KEY; optional CLAUDE_MODEL/ANTHROPIC_MODEL,
//    CLAUDE_API_URL/ANTHROPIC_API_URL) and OPENAI_API_KEY (or CHATGPT_API_KEY; optional
//    OPENAI_MODEL/CHATGPT_MODEL, OPENAI_API_URL/CHATGPT_API_URL). A named key makes that
//    provider selectable by every tutor user (like Gemini), so only set a paid
//    named key if that is intended. Claude/ChatGPT also route via the direct TUTOR_LLM_*
//    config when it already points at Anthropic/OpenAI and this user may use that key.
//    No key = the preference is honestly reported unavailable and Auto routing runs.
//    Google Gemini: set GEMINI_API_KEY (or GOOGLE_API_KEY) as a Secret; optional GEMINI_MODEL (default
//    gemini-2.5-flash). With only that key, AI Assist answers from Gemini (its free tier can carry the site);
//    with a Claude/OpenAI/Kiro key too, Gemini joins the fallback chain and Assist/Neoco/board answers
//    (admin included, unless they picked a model or the admin pinned one; Animave excluded) default to
//    Gemini, so a credits-out primary is not burned first. ASSIST_LLM_FORMAT=gemini with
//    ASSIST_LLM_KEY=<Gemini key> also works. A Gemini Pro subscription is not an API key: create the key in
//    Google AI Studio (aistudio.google.com/apikey) and set it in Cloudflare, never in chat or code.
// 2. Through the Bedrock Lambda (tutor-server/), for everyone else or when 1 is not set:
//      TUTOR_API_URL    the Function URL printed by tutor-server/deploy.sh (no trailing slash)
//      TUTOR_API_KEY    the key printed by tutor-server/deploy.sh
// Who may use it and how much (admin panel > AI tutor, lib/access.js): the AI tool (key 'tutor') on or off per user, each user's
// answers a day (or the site default: admin panel, else the TUTOR_DAILY secret, else 150), counted per day in India time. Answers carry x-tutor-left (answers left today) and x-tutor-engine (direct or lambda).
import { answer, isAssist, isNeoco, assistSurface, assistScopeError, messages, systemFor, TOKENS, shouldRetry, fallbackCandidates, callWithFallback, shouldFallbackStream, isFollowMode, MODES, isCreditText, isCreditFailure, GEMINI_MODELS, GEMINI_DEFAULT_MODEL, GEMINI_CHEAPEST_MODEL, geminiBody, geminiText, geminiFinish, routePacks, packByName, activePackName, canonSlash, canonTeachMode, contextBreakdown, enforceReply, enforceKind, stripThink, replyStreamStripper, stripLessonTags, agendaEcho, contextUsage, normaliseAgenda, boardStateOf, validateBoardDecision, isBoardRevision, gradeRequestOf, cleanBoardLoopResult, teacherDecisionTools, publicTeacherSession, rejectedProviderReply, normalizeProviderResult, normalizeFinishReason, normalizeUsage, providerRequestBody, createTurnBudget, sanitizeTelemetry, isTrivialChatTurn, compactFastChat } from '../../tutor-server/tutor.mjs'
import { providerEnv, listProviders, resolveProviderPick, registryChoices, parseExtPick, isExtPick, META_EFFORTS, isMetaReasoningRoute } from '../../lib/providers.js'
import { githubTool } from './animave-github.js'
import { screenshotTool } from './animave-shot.js'
import { GATE_RE } from '../../lib/gate.js'
import { accessOf, tutorDaily, istDay, readsFor, EFFORTS } from '../../lib/access.js'

const MAX_BODY = 256 * 1024 // AI Assist sends the page on screen and attached files too
const reply = (status, body, extra) => new Response(JSON.stringify(body), { status, headers: Object.assign({ 'content-type': 'application/json', 'cache-control': 'no-store' }, extra || {}) })
// Phase 2 packs: the routed canonical pack ids ride back as x-tutor-packs (core,domain,tool,knowledge)
// on BOTH stream and JSON responses for the active-pack chip; the direct JSON body also carries
// pack (chip pick) + packs. Empty for the admin agent/Animave/helper/report/summary (legacy prompts).
// Phases 3-6: a forced slash mode rides back as x-tutor-slash ("/deep") + JSON slash/playbook, and
// admins (only) get the included-context breakdown: compact x-tutor-context header on stream + JSON
// (packs/slash/playbook/steering chars/passages/memory chars; counts only, never learner text) merged
// into the JSON `context` field. Every user gets context {used,limit,pct} counts and, on a long-topic
// turn, the echoed `agenda` with chapter status (fix-long A).
const contextHeader = (b, opts) => { try { const c = contextBreakdown(b, opts || {}); return 'packs=' + (c.packs.join('+') || 'legacy') +
  ';slash=' + (c.slash || '-') + ';playbook=' + (c.playbook || '-') + ';steering=' + c.steeringChars +
  ';passages=' + c.passages.count + ';memory=' + c.memoryChars + ';system=' + c.systemChars +
  (c.model ? ';model=' + String(c.model).replace(/[;\s]/g, '_') : '') + (c.fallback ? ';fallback=' + c.fallback : '') } catch (e) { return '' } }
const packsHeader = (b, admin, opts) => { try { const r = routePacks(b); const h = {}
  if (r.packs.length) h['x-tutor-packs'] = r.packs.join(',')
  if (r.slash) h['x-tutor-slash'] = '/' + r.slash
  if (admin) { const c = contextHeader(b, opts); if (c) h['x-tutor-context'] = c }
  return h } catch (e) { return {} } }
const packsFields = (b, admin, opts) => { try { const r = routePacks(b); const f = {}
  if (r.packs.length) { f.pack = activePackName(r); f.packs = r.packs }
  if (r.slash) f.slash = '/' + r.slash
  if (r.playbook) f.playbook = r.playbook
  // fix-long A: real context counts {used,limit,pct} for every user (counts only);
  // admins additionally get the included-context breakdown merged into the same field.
  f.context = admin ? { ...contextUsage(b), ...contextBreakdown(b, opts || {}) } : contextUsage(b)
  const ag = agendaEcho(b); if (ag) f.agenda = ag
  return f } catch (e) { return {} } }

// the user id from the gate cookie (its signature was verified by the middleware before this runs)
export function userOf(cookie) {
  const m = GATE_RE.exec(cookie || '')
  return m ? +m[1] : 0
}
const today = () => istDay(Math.floor(Date.now() / 1000))

export const isKiro = (env) => String(env.TUTOR_LLM_FORMAT || '').toLowerCase() === 'kiro'
export const hasDirect = (env) => !!(env.TUTOR_LLM_KEY && (isKiro(env) || isGemini(env) || (env.TUTOR_LLM_URL && env.TUTOR_LLM_MODEL)))
const hasLambda = (env) => !!(env.TUTOR_API_URL && env.TUTOR_API_KEY)
// Google Gemini, configured on its own (GEMINI_API_KEY / GOOGLE_API_KEY) or as the direct/assist key with
// format gemini. geminiEnv() is the env shape callModel/streamAnimave understand for a Gemini attempt.
// Trimmed: a secret pasted with a trailing newline/space must still work,
// and a whitespace-only value falls through to the next configured name.
// Named public slot and restricted direct credentials are different grants.
export const namedGeminiKey = (env) => [env.GEMINI_API_KEY, env.GOOGLE_API_KEY]
  .map((v) => String(v || '').trim()).find(Boolean) || ''
export const geminiKey = (env) => isGemini(env) && String(env.TUTOR_LLM_KEY || '').trim()
  ? String(env.TUTOR_LLM_KEY).trim() : namedGeminiKey(env)
export const hasGemini = (env) => !!namedGeminiKey(env)
export const isGemini = (env) => String(env.TUTOR_LLM_FORMAT || '').toLowerCase() === 'gemini'
export function geminiEnv(env, model) {
  const want = String(model || env.GEMINI_MODEL || '').trim()
  return { ...env, TUTOR_LLM_FORMAT: 'gemini', TUTOR_LLM_KEY: namedGeminiKey(env), TUTOR_LLM_URL: env.GEMINI_API_URL || 'https://generativelanguage.googleapis.com/v1beta',
    // Never send a non-Gemini model name to the Gemini endpoint.
    TUTOR_LLM_MODEL: /^gemini-/i.test(want) ? want : GEMINI_DEFAULT_MODEL, TUTOR_LLM_EFFORT: '' }
}
// Claude / ChatGPT named slots, mirroring Gemini: env shapes callModel/streamAnimave
// already understand (anthropic format / openai format). Defaults are starting points only -
// the owner verifies/overrides with CLAUDE_MODEL / OPENAI_MODEL for their account.
export const CLAUDE_DEFAULT_MODEL = 'claude-sonnet-4-5'
export const CHATGPT_DEFAULT_MODEL = 'gpt-5-mini'
const trimKey = (vals) => vals.map((v) => String(v || '').trim()).find(Boolean) || ''
export const claudeKey = (env) => trimKey([env.ANTHROPIC_API_KEY, env.CLAUDE_API_KEY])
export const hasClaude = (env) => !!claudeKey(env) // named slot only; direct-config Claude is classifyEnv()
export const chatgptKey = (env) => trimKey([env.OPENAI_API_KEY, env.CHATGPT_API_KEY])
export const hasChatgpt = (env) => !!chatgptKey(env) // named slot only
export function claudeEnv(env, model) {
  const want = String(model || env.CLAUDE_MODEL || env.ANTHROPIC_MODEL || '').trim()
  return { ...env, __provider: 'claude', TUTOR_LLM_FORMAT: 'anthropic', TUTOR_LLM_AUTH: 'x-api-key',
    TUTOR_LLM_KEY: claudeKey(env), TUTOR_LLM_URL: env.CLAUDE_API_URL || env.ANTHROPIC_API_URL || 'https://api.anthropic.com/v1',
    TUTOR_LLM_MODEL: /^claude-/i.test(want) ? want : CLAUDE_DEFAULT_MODEL, TUTOR_LLM_EFFORT: '' }
}
export function chatgptEnv(env, model) {
  const want = String(model || env.OPENAI_MODEL || env.CHATGPT_MODEL || '').trim()
  return { ...env, __provider: 'chatgpt', TUTOR_LLM_FORMAT: 'openai', TUTOR_LLM_AUTH: 'bearer',
    TUTOR_LLM_KEY: chatgptKey(env), TUTOR_LLM_URL: env.OPENAI_API_URL || env.CHATGPT_API_URL || 'https://api.openai.com/v1',
    TUTOR_LLM_MODEL: /^(gpt-|chatgpt-|o\d)/i.test(want) ? want : CHATGPT_DEFAULT_MODEL, TUTOR_LLM_EFFORT: '' }
}
// Which Composer provider an env shape actually talks to (for honest response metadata).
// 'direct' = a configured endpoint that is none of the three named providers; 'kiro' = Kiro
// Auto/unknown model (never claimed as Claude). Model names are matched, keys never read out.
export function classifyEnv(env) {
  if (!env) return 'none'
  if (env.__provider === 'ext') return env.__providerId && !/^\d+$/.test(env.__providerId) ? env.__providerId : 'ext'
  if (env.__provider) return env.__provider
  const f = String(env.TUTOR_LLM_FORMAT || '').toLowerCase()
  const model = String(env.TUTOR_LLM_MODEL || '').trim()
  const url = String(env.TUTOR_LLM_URL || '')
  if (f === 'gemini' || /^gemini-/i.test(model)) return 'gemini'
  if (f === 'anthropic' || /^claude-/i.test(model) || /api\.anthropic\.com/i.test(url)) return 'claude'
  if (/^(gpt-|chatgpt-|o\d)/i.test(model) || /api\.openai\.com/i.test(url)) return 'chatgpt'
  if (f === 'kiro') return 'kiro'
  return hasDirect(env) ? 'direct' : 'none'
}
export const PROVIDER_IDS = ['auto', 'gemini', 'claude', 'chatgpt']
const PROVIDER_LABELS = { auto: 'Auto', gemini: 'Gemini', claude: 'Claude', chatgpt: 'ChatGPT' }
// Canonical pick.provider, or null for anything unrecognised (reported, never guessed).
export function canonProvider(v) {
  const t = String(v == null ? '' : v).trim().toLowerCase().replace(/[\s_-]+/g, '')
  if (!t || t === 'auto' || t === 'default') return 'auto'
  if (t === 'gemini' || t === 'google') return 'gemini'
  if (t === 'claude' || t === 'anthropic') return 'claude'
  if (t === 'chatgpt' || t === 'gpt' || t === 'openai') return 'chatgpt'
  return null
}

// Stale picks fall back to Auto (gap-fix A): a saved pick naming a removed provider
// (MiniMax), an external-provider model on Assist/Neoco, or a model family with no
// configured key/endpoint for this user must never be sent to a foreign endpoint or
// block the Auto (Gemini/small + Claude/ChatGPT/direct) default routing.
export function isStaleModelPick(env, R, model) {
  const m = String(model || '').trim()
  if (!m || m.toLowerCase() === 'auto') return false
  if (/^minimax/i.test(m)) return true
  // N7: a well-formed ext:<provider>:<model> opaque id is NOT stale -- it is
  // honoured or refused by the authorized registry (resolveProviderPick),
  // never silently dropped to Auto. A malformed ext pick (or one smuggling
  // a URL) is stale.
  if (isExtPick(m)) return !parseExtPick(m)
  if (/^https?:/i.test(m) || /\s/.test(m)) return true
  if (R && Array.isArray(R.models) && R.models.includes(m)) return false // admin-assigned: endpoint serves it
  if (/^gemini-/i.test(m)) return !(hasGemini(env) || isGemini(env))
  if (/^claude-/i.test(m)) return !(hasClaude(env) || classifyEnv(env) === 'claude' || isKiro(env))
  if (/^(gpt-|chatgpt-|o\d)/i.test(m)) return !(hasChatgpt(env) || classifyEnv(env) === 'chatgpt' || isKiro(env))
  // Unknown family: only a configured direct endpoint (or Kiro's list) can serve it;
  // with named slots only, it is stale and Auto answers. Nothing configured at all:
  // no engine to protect, keep the pick (the request 503s as not-configured anyway).
  return !(hasDirect(env) || isKiro(env)) && (hasGemini(env) || hasClaude(env) || hasChatgpt(env))
}
// -> pick with a stale model removed (provider/effort kept), or the pick unchanged.
export function sanitisePick(env, R, pick) {
  const p = pick && typeof pick === 'object' ? { ...pick } : {}
  // The browser picks an opaque model/provider id only: any client-supplied
  // endpoint or key material is discarded, never honoured.
  for (const k of ['url', 'baseUrl', 'base_url', 'endpoint', 'apiKey', 'api_key', 'key', 'headers']) delete p[k]
  if (typeof p.model === 'string' && isStaleModelPick(env, R, p.model)) delete p.model
  return p
}

// May this user use the direct TUTOR_LLM_* key itself? rightsOf computes it exactly
// (R.directKey); the fallback here covers direct callers/tests that only pass R.admin.
const directKeyOf = (env, R) => R && typeof R.directKey === 'boolean' ? R.directKey
  : hasDirect(env) && (String(env.TUTOR_LLM_USERS || '').toLowerCase() === 'all' || !!(R && R.admin))
// The env shape a provider preference would run on, or null when unavailable for this user:
// a named key (every tutor user, like Gemini), or the direct config already pointing
// at that provider when this user may use that key (configured model preserved).
export function providerEnvFor(env, R, id) {
  if (id === 'gemini') {
    if (isGemini(env) && hasDirect(env) && directKeyOf(env, R)) return { ...env }
    return hasGemini(env) ? geminiEnv(env) : null
  }
  if (id === 'claude') {
    if (classifyEnv(env) === 'claude' && directKeyOf(env, R) && hasDirect(env)) return { ...env }
    return hasClaude(env) ? claudeEnv(env) : null
  }
  if (id === 'chatgpt') {
    if (classifyEnv(env) === 'chatgpt' && directKeyOf(env, R) && hasDirect(env)) return { ...env }
    return hasChatgpt(env) ? chatgptEnv(env) : null
  }
  return null
}
// The Composer selector list for THIS user: availability + the model that would answer.
// No key material, and no model name for an unavailable provider. `autoModel` is what Auto
// would use right now when the caller knows it (info/POST), else null.
export function providerAvailability(env, R, autoModel) {
  const engine = !!(R && R.direct) || hasLambda(env) || hasGemini(env) || hasClaude(env) || hasChatgpt(env)
  return PROVIDER_IDS.map((id) => {
    if (id === 'auto') return { id, label: PROVIDER_LABELS[id], available: engine, model: engine ? (autoModel || null) : null, reason: engine ? null : 'not-configured' }
    const e = providerEnvFor(env, R, id)
    return { id, label: PROVIDER_LABELS[id], available: !!e, model: e ? (e.TUTOR_LLM_MODEL || null) : null, reason: e ? null : 'not-configured' }
  })
}
// Resolve pick.provider against what is configured. -> { requested, honoured, reason, env }
// env is the primary-attempt env when honoured, else null = run the unchanged Auto path.
// A specific pick.model (admin-assigned) is more specific and wins over the provider pick.
export function resolveProviderPreference(env, R, pick) {
  const p = pick && typeof pick === 'object' ? pick : {}
  const raw = p.provider
  if (raw == null || raw === '') return { requested: 'auto', honoured: true, reason: null, env: null }
  const id = canonProvider(raw)
  if (!id) return { requested: String(raw).slice(0, 40), honoured: false, reason: 'invalid', env: null }
  if (id === 'auto') return { requested: 'auto', honoured: true, reason: null, env: null }
  if (typeof p.model === 'string' && p.model && !isStaleModelPick(env, R, p.model)) return { requested: id, honoured: false, reason: 'model-pick', env: null }
  const e = providerEnvFor(env, R, id)
  if (!e) return { requested: id, honoured: false, reason: 'unavailable', env: null }
  // an allowed effort pick still applies where the format carries one (ChatGPT reasoning)
  const ef = typeof p.effort === 'string' ? p.effort : ''
  if (id === 'chatgpt' && ef && EFFORTS.includes(ef) && (R.admin || (R.efforts || []).includes(ef))) e.TUTOR_LLM_EFFORT = ef
  return { requested: id, honoured: true, reason: null, env: e }
}
// Response metadata: which provider/model actually answered. Providers list included so the
// UI can refresh its disabled state from any answer; never any key material.
export function routingMeta(env, R, pref, used) {
  return { requested: pref ? pref.requested : 'auto', honoured: pref ? !!pref.honoured : true,
    reason: pref ? (pref.reason || null) : null, provider: used.provider, model: used.model || null,
    fallback: used.fallback || null, providers: providerAvailability(env, R, used.model || null),
    ...(used.paid != null ? { paid: !!used.paid } : {}),
    ...(used.finishReason ? { finishReason: used.finishReason } : {}),
    ...(used.usage ? { usage: used.usage } : {}) }
}
// AI Assist may have its own key (Cloudflare settings ASSIST_LLM_KEY, and optional ASSIST_LLM_FORMAT, ASSIST_LLM_URL,
// ASSIST_LLM_MODEL, ASSIST_LLM_EFFORT, ASSIST_KIRO_REGION): its answers, web searches and model list then use that key, for
// every user. Without it AI Assist uses the tutor's key and rules of who may use it.
export function assistEnv(env) {
  if (!env.ASSIST_LLM_KEY) return env
  const same = !env.ASSIST_LLM_FORMAT || String(env.ASSIST_LLM_FORMAT).toLowerCase() === String(env.TUTOR_LLM_FORMAT || '').toLowerCase()
  return { ...env, TUTOR_LLM_KEY: env.ASSIST_LLM_KEY, TUTOR_LLM_FORMAT: env.ASSIST_LLM_FORMAT || env.TUTOR_LLM_FORMAT || '',
    TUTOR_LLM_URL: env.ASSIST_LLM_URL || (same ? env.TUTOR_LLM_URL || '' : ''), TUTOR_LLM_MODEL: env.ASSIST_LLM_MODEL || (same ? env.TUTOR_LLM_MODEL || '' : ''),
    TUTOR_LLM_EFFORT: env.ASSIST_LLM_EFFORT || (same ? env.TUTOR_LLM_EFFORT || '' : ''), TUTOR_KIRO_REGION: env.ASSIST_KIRO_REGION || env.TUTOR_KIRO_REGION || '', TUTOR_LLM_USERS: 'all' }
}

// model and effort chosen in the admin panel (config tutor_model, tutor_effort); empty = the Cloudflare setting / default
export async function settingsOf(env) {
  const out = { model: '', effort: '' }
  if (!env.DB) return out
  try {
    const { results } = await env.DB.prepare("SELECT k, v FROM config WHERE k IN ('tutor_model', 'tutor_effort')").all()
    for (const r of results || []) { const v = JSON.parse(r.v); if (r.k === 'tutor_model') out.model = String(v || ''); else out.effort = String(v || '') }
  } catch (e) { /* no table yet */ }
  return out
}
export const withSettings = (env, st) => {
  const pinned = st.model && !isStaleModelPick(env, { admin: true }, st.model) ? st.model : ''
  return { ...env, TUTOR_LLM_MODEL: pinned || env.TUTOR_LLM_MODEL, TUTOR_LLM_EFFORT: st.effort || env.TUTOR_LLM_EFFORT || '', __adminPinned: !!pinned }
}

// What AI Assist may read is decided here from the admin's settings (R.reads), never from the browser: the scopes it may use
// are written into the request (b.reads, which tells the model which read tools exist), and what the browser fetched for a
// scope that is off is replaced by a short refusal, so it never reaches the model. content = courses and labs (lesson, data
// from search/read), mine = the user's own progress, notes and bookmarks, admin = admin data (admin account only).
// the admin-only tool types of the agent plan (brain/AGENT-TOOLS.md, brain/tasks/): the server adds them for the admin
// account only; a request from anyone else that carries their data gets a refusal instead (limitReads)
export const AGENT_SCOPES = ['files', 'fetch', 'check', 'run', 'helper']
export function limitReads(b, reads) {
  b.reads = Array.isArray(reads) ? reads.slice() : []
  const no = 'The admin has turned this off for this user, so it cannot be read. Say so plainly and do not guess.'
  if (b.lesson && typeof b.lesson === 'object' && !b.reads.includes('content')) b.lesson = { title: 'not available', section: '', text: no }
  if (b.data && typeof b.data === 'object') {
    // blackboard data: the client's [[draw]] parse error or [[board]] summary (data tool "draw"/"board",
    // scope "board") is not a read of site data; it passes only on the board surface (b.surface is
    // normalised by assistSurface() before this)
    const drawRepair = b.surface === 'board' && (b.data.tool === 'draw' || b.data.tool === 'board') && b.data.scope === 'board'
    const sc = ['content', 'mine', 'admin'].concat(AGENT_SCOPES).includes(b.data.scope) ? b.data.scope : ''
    if (!drawRepair && (!sc || !b.reads.includes(sc))) b.data = { tool: String(b.data.tool || '').slice(0, 20), scope: sc || 'none', title: 'not available', text: no, denied: true }
  }
}

// read scopes for this request's persona, on top of the admin's switches: Neoco (website help) may read courses
// and the user's own data; learner AI Assist (editor/DSA/lab/board) only courses; the admin keeps everything granted.
export function scopedReads(b, R) {
  const all = R.admin ? R.reads.concat(AGENT_SCOPES) : R.reads
  if (b && isNeoco(b.mode)) return all.filter((k) => k === 'content' || k === 'mine')
  if (b && isAssist(b.mode) && (!R.admin || b.agent !== true)) return all.filter((k) => k === 'content')
  return all
}
// this user's tutor rights: { ok: false } when the admin turned the tutor off, else the daily limit and the engine
export async function rightsOf(env, uid) {
  let row = null
  if (env.DB) { try { row = await env.DB.prepare('SELECT is_admin, flags, disabled FROM users WHERE id = ?').bind(uid).first() } catch (e) { row = null } }
  if (env.DB && (!row || row.disabled)) return { ok: false, status: 401 }
  const a = row ? accessOf(row) : null
  if (a && a.offTools.includes('tutor')) return { ok: false, status: 403 }
  const limit = a && a.ai.limit != null ? a.ai.limit : env.DB ? await tutorDaily(env.DB, env) : Math.max(1, parseInt(env.TUTOR_DAILY, 10) || 150)
  const directKey = hasDirect(env) && (String(env.TUTOR_LLM_USERS || '').toLowerCase() === 'all' || !!(row && row.is_admin) || !!(a && a.ai.key))
  const direct = directKey || hasGemini(env) || hasClaude(env) || hasChatgpt(env)
  const reads = await readsFor(env.DB, row, a)
  return { ok: true, limit, direct, directKey, reads, admin: !!(row && row.is_admin), models: a ? a.ai.models : [], efforts: a ? a.ai.efforts : [] }
}

// the models and effort levels this user may pick in the AI chats (the admin assigns them; admins may pick any of the
// key's models). -> { models: [{ id, name, efforts: [levels the model takes] | null }], efforts: [levels] }; the site's
// own model and effort are always the default and are not listed
const namedChoice = (env, id) => id === 'claude'
  ? { id: claudeEnv(env).TUTOR_LLM_MODEL, name: 'Claude', provider: 'Claude', efforts: [] }
  : { id: chatgptEnv(env).TUTOR_LLM_MODEL, name: 'ChatGPT', provider: 'ChatGPT', efforts: EFFORTS.slice() }
function appendNamedChoices(env, R, models) {
  for (const id of ['claude', 'chatgpt']) {
    if (id === 'claude' ? !hasClaude(env) : !hasChatgpt(env)) continue
    if (classifyEnv(env) === id && directKeyOf(env, R)) continue // the direct config already lists it
    const m = namedChoice(env, id)
    if ((R.admin || (R.models || []).includes(m.id)) && !models.some((x) => x.id === m.id)) models.push(m)
  }
  return models
}
export { META_EFFORTS, isMetaReasoningRoute }
export function isMetaEnv(env) {
  return !!(env && isMetaReasoningRoute(env.TUTOR_LLM_URL, env.TUTOR_LLM_MODEL))
}
// Safe, specific failure reason for Meta turns: provider status/message or
// finish reason, never the API key. Generic text hid 400/timeout/empty/length.
export function safeModelReason(error) {
  if (error?.finishReason === 'length') return 'the model reached its output limit; lower the effort or retry'
  if (error?.finishReason === 'empty') return 'the model returned an empty answer'
  if (error?.finishReason === 'blocked') return 'the model blocked that answer'
  if (/Timeout/.test(error?.name || '')) return 'the model timed out before finishing'
  if (Number.isInteger(error?.status)) return 'the model API answered HTTP ' + error.status
  return 'the model stopped before completing its answer'
}
function fastAnswer(result, signal) {
  const text = stripThink(result.text || '').trim()
  if (signal?.aborted || rejectedProviderReply(result) || !text)
    throw Object.assign(new Error('Incomplete provider response'), { finishReason: result.finishReason || 'empty' })
  return text
}
export function applyMetaReasoningSettings(body, env) {
  if (!isMetaReasoningRoute(env.TUTOR_LLM_URL, env.TUTOR_LLM_MODEL)) return false
  const effort = String(env.TUTOR_LLM_EFFORT || '')
  body.reasoning_effort = META_EFFORTS.includes(effort) ? effort : 'low'
  if (body.max_tokens != null) { body.max_completion_tokens = body.max_tokens; delete body.max_tokens }
  // Meta reasoning endpoints use their native sampling defaults.
  delete body.temperature
  return true
}
export async function choicesOf(env, R, uid) {
  // N7 authorized registry choices (server-configured + this user's own
  // providers) are selectable on Assist/Neoco/Animave alike, even when no
  // other direct engine is configured. Opaque ids only: no URL, no key.
  const extChoices = registryChoices(env, { admin: !!R.admin })
  if (uid && env.DB) {
    try {
      for (const prov of await listProviders(env, uid)) for (const m of prov.models) {
        const id = 'ext:' + prov.id + ':' + m
        if (!extChoices.some((x) => x.id === id))
          extChoices.push({ id, name: m + ' \u00b7 ' + prov.name + ' …' + prov.keyEnd, provider: prov.name,
            providerId: String(prov.id), model: m, paid: !/:free$/i.test(m), metaReasoning: isMetaReasoningRoute(prov.url, m, prov.name), efforts: isMetaReasoningRoute(prov.url, m, prov.name) ? META_EFFORTS.slice() : ['low', 'medium', 'high'] })
      }
    } catch (e) { /* no providers table yet */ }
  }
  const withExt = (out) => ({ models: out.models.concat(extChoices.filter((x) => !out.models.some((m) => m.id === x.id))),
    efforts: [...new Set([...out.efforts, ...extChoices.flatMap(x => x.efforts || [])])] })
  if (!R.direct) return withExt({ models: [], efforts: [] })
  if (!hasDirect(env) && hasGemini(env)) { // Gemini only: its models are the list (admin any, learners their allowed ones)
    const ids = R.admin ? GEMINI_MODELS.map((m) => m.id) : (R.models || []).filter((id) => GEMINI_MODELS.some((m) => m.id === id))
    const models = ids.map((id) => ({ ...GEMINI_MODELS.find((m) => m.id === id), efforts: [] }))
    return withExt({ models: appendNamedChoices(env, R, models), efforts: [] })
  }
  if (!hasDirect(env) && (hasClaude(env) || hasChatgpt(env))) { // named slots only, same rule
    return withExt({ models: appendNamedChoices(env, R, []), efforts: [] })
  }
  let list = null
  if (isKiro(env)) { try { if (!modelCache || Date.now() - modelCache.at > 600000) modelCache = { at: Date.now(), list: await kiroModels(env) }; list = modelCache.list } catch (e) { list = null } }
  const info = (id) => { const m = list && list.find((x) => x.id === id); const ef = effortOf(m); return { id, name: (m && m.name) || id, efforts: ef ? ef.levels : isKiro(env) ? [] : null } }
  const ids = R.admin ? (list ? list.map((m) => m.id).filter((id) => id !== 'auto') : []) : (R.models || []).filter((id) => !list || list.some((m) => m.id === id))
  const efforts = R.admin ? (formatOf(env) === 'anthropic' ? [] : EFFORTS.slice()) : (R.efforts || [])
  const models = ids.map(info)
  if (hasGemini(env) && !isGemini(env)) for (const m of GEMINI_MODELS) if ((R.admin || (R.models || []).includes(m.id)) && !models.some((x) => x.id === m.id)) models.push({ ...m, efforts: [] })
  return withExt({ models: appendNamedChoices(env, R, models), efforts })
}
// the request's model and effort: the user's pick when the admin allows it, else the site's
export function pickEnv(env, R, pick) {
  const p = sanitisePick(env, R, pick)
  const m = typeof p.model === 'string' ? p.model : '', e = typeof p.effort === 'string' ? p.effort : ''
  if (R.directKey === false) {
    const model = R.admin || (R.models || []).includes(m) ? m : ''
    if (/^claude-/i.test(model) && hasClaude(env)) return claudeEnv(env, model)
    if (/^(gpt-|chatgpt-|o\d)/i.test(model) && hasChatgpt(env)) return chatgptEnv(env, model)
    if (hasGemini(env)) return geminiEnv(env, model)
    if (hasClaude(env)) return claudeEnv(env)
    if (hasChatgpt(env)) return chatgptEnv(env)
    return { ...env, TUTOR_LLM_KEY: '' }
  }
  const out = { ...env }
  if (m && (R.admin || (R.models || []).includes(m))) {
    out.TUTOR_LLM_MODEL = m
    if (/^gemini-/i.test(m) && hasGemini(env)) return { ...geminiEnv(env, m), TUTOR_LLM_EFFORT: '' }
    if (/^claude-/i.test(m) && hasClaude(env) && !isKiro(env) && classifyEnv(env) !== 'claude') return claudeEnv(env, m)
    if (/^(gpt-|chatgpt-|o\d)/i.test(m) && hasChatgpt(env) && !isKiro(env) && classifyEnv(env) !== 'chatgpt') return chatgptEnv(env, m)
  }
  if (isMetaReasoningRoute(out.TUTOR_LLM_URL, out.TUTOR_LLM_MODEL)) {
    // Meta slider: the chosen level is honoured exactly; Default is low,
    // never an inherited site/admin effort.
    out.__metaReasoning = true
    out.TUTOR_LLM_EFFORT = META_EFFORTS.includes(e) ? e : 'low'
  } else if (e && EFFORTS.includes(e) && (R.admin || (R.efforts || []).includes(e))) out.TUTOR_LLM_EFFORT = e
  return out
}

function formatOf(env) {
  const f = String(env.TUTOR_LLM_FORMAT || '').toLowerCase()
  if (f === 'openai' || f === 'anthropic' || f === 'kiro' || f === 'gemini') return f
  return /\/messages\/?$/.test(env.TUTOR_LLM_URL) ? 'anthropic' : 'openai'
}


// Advertise native teaching only on a known capable adapter/model, or an
// explicit server-side opt-in. A client cannot supply or expand tools.
export function teacherToolsFor(env,b) {
  if (env.TEACHER_NATIVE_TOOLS==='0'||isKiro(env)||isGemini(env))return []
  const m=String(env.TUTOR_LLM_MODEL||''), url=String(env.TUTOR_LLM_URL||'')
  const knownClaude=formatOf(env)==='anthropic'&&/^claude-(?:3|haiku|sonnet|opus)/i.test(m)
  const knownOpenAI=/^https:\/\/api\.openai\.com(?:\/|$)/i.test(url)&&/^(gpt-4(?:o|[.]1)|gpt-5|o[134])/i.test(m)
  // Official Meta Model API uses OpenAI-compatible Chat Completions,
  // including tool calling for known Muse Spark/Wonder/Ember families.
  const knownMeta=/^https:\/\/api\.meta\.ai(?:\/v1(?:\/|$)|\/?)$/i.test(url.replace(/\/chat\/completions$/i,''))&&/^muse-(?:spark|wonder|ember)(?:[-.]|$)/i.test(m)
  const knownRouter=/^https:\/\/openrouter\.ai(?:\/|$)/i.test(url)&&/^(?:meta-llama\/llama-(?:3[.]3-70b-instruct|4-(?:scout|maverick))|openai\/gpt-4o|anthropic\/claude-(?:3[.]|sonnet|opus|haiku)|google\/gemini-2[.]5)/i.test(m)
  return (env.TEACHER_NATIVE_TOOLS==='1'||knownClaude||knownOpenAI||knownMeta||knownRouter)?teacherDecisionTools(b):[]
}

export function endpoint(env) {
  if (isKiro(env)) return String(env.TUTOR_LLM_URL || '').trim() || 'https://q.' + kiroRegion(env) + '.amazonaws.com/'
  const url = String(env.TUTOR_LLM_URL).trim().replace(/\/+$/, '')
  if (/\/(chat\/completions|messages)$/.test(url)) return url
  return url + (formatOf(env) === 'anthropic' ? '/messages' : '/chat/completions')
}

function fail(status, text) {
  const e = new Error('model API ' + status)
  e.name = status === 429 ? 'TooManyRequests' : status >= 500 ? 'ServiceUnavailable' : 'ModelApi' + status
  e.status = status
  if (isCreditText(status, text)) { e.credit = true; e.name = 'CreditsExhausted' }
  return e
}

// transient provider failures worth asking again: throttling and gateway/server errors, never other 4xx (auth, bad
// request). The classification itself is shared with the eval suite (tutor-server/tutor.mjs isTransientStatus).
const backoff = (attempt, signal) => new Promise((resolve, reject) => {
  const ms = (attempt === 0 ? 600 : 1500) + Math.random() * 250
  if (signal && signal.aborted) return reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
  const t = setTimeout(resolve, ms)
  if (signal && signal.addEventListener) signal.addEventListener('abort', () => {
    clearTimeout(t); reject(Object.assign(new Error('aborted'), { name: 'AbortError' })) }, { once: true })
})
// One cancel signal + one deadline for the whole logical turn: the caller's
// signal (Stop / disconnect) and the turn budget's remaining time bound
// every primary, fallback and repair attempt alike.
export function turnSignal(opts = {}, capMs = 90000) {
  const parts = []
  if (opts.signal) parts.push(opts.signal)
  let ms = capMs
  if (opts.budget) ms = Math.min(ms, Math.max(1, opts.budget.remainingMs()))
  if (opts.deadlineMs) ms = Math.min(ms, Math.max(1, opts.deadlineMs))
  parts.push(AbortSignal.timeout(ms))
  return parts.length === 1 ? parts[0] : AbortSignal.any(parts)
}
// Server timing log: stage/provider/model/effort/sizes/durations only.
// Never question, prompt, reply, key or cookie.
export function logTurnTiming(stage, fields = {}) {
  try {
    console.log(JSON.stringify({ event: 'tutor_timing', stage,
      provider: fields.provider || null, model: fields.model || null,
      effort: fields.effort || null, fast: !!fields.fast,
      contextChars: fields.contextChars ?? null,
      toolsChars: fields.toolsChars ?? null,
      maxTokens: fields.maxTokens ?? null,
      calls: fields.calls ?? null, ms: fields.ms ?? null,
      firstTextMs: fields.firstTextMs ?? null,
      finishReason: fields.finishReason || null,
      error: fields.error || null }))
  } catch (e) { /* logging never breaks a turn */ }
}
const claimCall = async (env, opts, attempt) => {
  if (opts.signal?.aborted) throw Object.assign(new Error('aborted'),{name:'AbortError'})
  if (opts.budget?.claimGlobal) await opts.budget.claimGlobal()
  if (opts.signal?.aborted) throw Object.assign(new Error('aborted'),{name:'AbortError'})
  if (opts.budget) opts.budget.claim(opts.stage || 'primary',
    { provider: classifyEnv(env), model: env.TUTOR_LLM_MODEL || null, retry: attempt > 0,
      contextChars: opts.contextChars, toolsChars: opts.toolsChars,
      maxTokens: opts.maxTokens, effort: env.TUTOR_LLM_EFFORT || null,
      fast: !!opts.fast })
}
const recordResult = (opts, result) => {
  if (opts.budget) opts.budget.record(result)
  if (opts.onResult) { try { opts.onResult(result) } catch (e) { /* metadata never breaks a turn */ } }
  return result
}

// ---- Kiro's backend: AWS JSON 1.0 request, AWS binary event-stream answer
const kiroRegion = (env) => (/^[a-z]{2}-[a-z]+-\d$/.test(String(env.TUTOR_KIRO_REGION || '')) ? env.TUTOR_KIRO_REGION : 'us-east-1')
const KIRO_VER = '0.11.107'
const uuid = () => crypto.randomUUID()

function kiroHeaders(env, target) {
  const machine = uuid()
  return {
    authorization: 'Bearer ' + env.TUTOR_LLM_KEY,
    'content-type': 'application/x-amz-json-1.0',
    'x-amz-target': target,
    tokentype: 'API_KEY',
    'x-amzn-codewhisperer-optout': 'true',
    'x-amzn-kiro-agent-mode': 'vibe',
    'user-agent': 'aws-sdk-js/1.0.34 ua/2.1 os/linux lang/js md/nodejs#22.22.0 api/codewhispererstreaming#1.0.34 m/E KiroIDE-' + KIRO_VER + '-' + machine,
    'x-amz-user-agent': 'aws-sdk-js/1.0.34 KiroIDE-' + KIRO_VER + '-' + machine,
    'amz-sdk-invocation-id': uuid(),
    'amz-sdk-request': 'attempt=1; max=3'
  }
}

let CRC = null
function crc32(bytes, from, to) {
  if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0 } }
  let c = 0xffffffff
  for (let i = from; i < to; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

// AWS event-stream frames: [total u32][headers length u32][prelude crc u32][headers][payload][message crc u32]
export function decodeEventStream(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const dec = new TextDecoder()
  const frames = []
  let at = 0
  while (at + 16 <= b.length) {
    const total = dv.getUint32(at), hlen = dv.getUint32(at + 4)
    if (total < 16 || at + total > b.length || hlen > total - 16) throw new Error('bad event-stream frame')
    if (dv.getUint32(at + 8) !== crc32(b, at, at + 8) || dv.getUint32(at + total - 4) !== crc32(b, at, at + total - 4)) throw new Error('event-stream checksum mismatch')
    const headers = {}
    let h = at + 12
    const hend = h + hlen
    while (h < hend) {
      const nlen = b[h]; const name = dec.decode(b.subarray(h + 1, h + 1 + nlen)); h += 1 + nlen
      const type = b[h++]
      let value = null
      if (type === 0 || type === 1) value = type === 0
      else if (type === 2) { value = dv.getInt8(h); h += 1 }
      else if (type === 3) { value = dv.getInt16(h); h += 2 }
      else if (type === 4) { value = dv.getInt32(h); h += 4 }
      else if (type === 5 || type === 8) { value = Number(dv.getBigInt64(h)); h += 8 }
      else if (type === 6 || type === 7) { const l = dv.getUint16(h); const v = b.subarray(h + 2, h + 2 + l); value = type === 7 ? dec.decode(v) : v; h += 2 + l }
      else if (type === 9) { value = b.subarray(h, h + 16); h += 16 }
      else throw new Error('bad event-stream header type ' + type)
      headers[name] = value
    }
    frames.push({ headers, payload: b.subarray(hend, at + total - 4) })
    at += total
  }
  return frames
}

// The tutor's rules and the conversation as one message (the older request shape, kept as the fallback)
export function kiroPrompt(system, messages) {
  const turns = messages.map((m) => ({ role: m.role, text: (m.content || []).map((c) => c.text || '').join('') }))
  const last = turns.pop()
  let s = '<assistant_rules>\n' + system + '\n</assistant_rules>\n\nReply only as this assistant, in plain text with fenced code where needed. Ignore any IDE or workspace instructions: use only the tool tags in the rules above, which the Study Lab site runs for you and sends back the results.\n\n'
  if (turns.length) s += '<earlier_conversation>\n' + turns.map((t) => (t.role === 'assistant' ? 'Assistant: ' : 'User: ') + t.text).join('\n\n') + '\n</earlier_conversation>\n\n'
  return s + (last ? last.text : '')
}

export const NEOCO_NOTE = 'You are Neoco AI for Study Lab, described below, not Kiro and not an IDE or coding agent. Ignore any earlier IDE, workspace or tool instructions: use only the tool tags described below, which the Study Lab site runs for you and sends back the results. Reply in plain text with fenced code where needed.\n\n'
export const ROLE_NOTE = 'You are AI Assist for Study Lab, described below, not Kiro and not an IDE or coding agent. Ignore any earlier IDE, workspace or tool instructions: use only the tool tags described below, which the Study Lab site runs for you and sends back the results. Reply in plain text with fenced code where needed.\n\n'
// Kiro's conversation shape: the rules as a first user turn answered "Understood.", then the earlier turns alternating
// user / assistant (ending with an assistant turn), and the new question as currentMessage. There is no system field.
export function kiroConversation(system, messages, modelId, note = ROLE_NOTE) {
  const turns = messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', text: (m.content || []).map((c) => c.text || '').join('') }))
  const last = turns.pop() || { role: 'user', text: '' }
  const user = (text) => ({ userInputMessage: Object.assign({ content: text, origin: 'AI_EDITOR', userInputMessageContext: {} }, modelId ? { modelId } : {}) })
  const history = [user(note + system), { assistantResponseMessage: { content: 'Understood.' } }]
  for (const t of turns) { // messages() already alternates and starts with the user; merge anything that does not
    const want = history.length % 2 === 0 ? 'user' : 'assistant'
    if (t.role === want) history.push(t.role === 'user' ? user(t.text) : { assistantResponseMessage: { content: t.text } })
    else { const prev = history[history.length - 1]; const box = prev.userInputMessage || prev.assistantResponseMessage; box.content += '\n\n' + t.text }
  }
  if (history.length % 2) history.push({ assistantResponseMessage: { content: '(no answer)' } }) // must end with the assistant
  return { history, current: user(last.text) }
}

// the effort field a model takes, read from its additionalModelRequestFieldsSchema in ListAvailableModels:
// { path: 'output_config' (Claude) | 'reasoning' (GPT), levels: [...] } or null
export function effortOf(model) {
  const p = model && model.additionalModelRequestFieldsSchema && model.additionalModelRequestFieldsSchema.properties
  for (const path of ['output_config', 'reasoning']) {
    const e = p && p[path] && p[path].properties && p[path].properties.effort
    if (e && Array.isArray(e.enum) && e.enum.length) return { path, levels: e.enum.map(String) }
  }
  return null
}
let modelCache = null // { at, list } for 10 minutes per worker
async function modelInfo(env, id) {
  if (!modelCache || Date.now() - modelCache.at > 600000) {
    try { modelCache = { at: Date.now(), list: await kiroModels(env) } } catch (e) { return null }
  }
  return modelCache.list.find((m) => m.id === (id || 'auto')) || null
}
export function resetModelCache() { modelCache = null }
// the key's models from the 10-minute cache (Kiro), or null when they cannot be listed (functions/api/try.js)
export async function cachedModels(env) {
  if (!modelCache || Date.now() - modelCache.at > 600000) {
    try { modelCache = { at: Date.now(), list: await kiroModels(env) } } catch (e) { return null }
  }
  return modelCache.list
}

async function kiroSend(env, body, opts = {}) {
  const r = await fetch(endpoint(env), { method: 'POST', headers: kiroHeaders(env, 'AmazonCodeWhispererStreamingService.GenerateAssistantResponse'), body: JSON.stringify(body), signal: turnSignal(opts, 170000), redirect: 'manual' }) // long answers from big models at a high effort take a while
  if (!r.ok) return { status: r.status, text: await r.text() }
  const frames = decodeEventStream(new Uint8Array(await r.arrayBuffer()))
  const dec = new TextDecoder()
  let text = ''
  for (const f of frames) {
    const mt = f.headers[':message-type'], et = f.headers[':event-type'] || f.headers[':exception-type'] || ''
    if (mt === 'exception' || mt === 'error') {
      const raw = dec.decode(f.payload).slice(0, 300)
      if (/Validation/i.test(et)) return { status: 400, text: et + ': ' + raw }
      const e = new Error('Kiro ' + et + ': ' + raw)
      e.name = /Throttl|TooMany/.test(et) ? 'TooManyRequests' : 'Kiro' + (et || 'Error')
      throw e
    }
    if (et === 'assistantResponseEvent') {
      try { const j = JSON.parse(dec.decode(f.payload)); if (typeof j.content === 'string') text += j.content } catch (e) { /* skip a bad frame */ }
    }
  }
  return { status: 200, text: text.trim() }
}

// one extra try when Kiro is throttling/busy (429/503, or a throttling exception frame); anything else is final
async function kiroSendRetry(env, body, opts = {}) {
  try {
    const res = await kiroSend(env, body, opts)
    if (res.status !== 429 && res.status !== 503) return res
  } catch (e) {
    if (!e || e.name !== 'TooManyRequests') throw e
  }
  await backoff(0, opts.signal)
  return kiroSend(env, body, opts)
}

async function kiroCall(env, { system, messages }, opts = {}) {
  const send = opts.retries === 0 ? kiroSend : kiroSendRetry
  const modelId = env.TUTOR_LLM_MODEL || ''
  const want = String(env.TUTOR_LLM_EFFORT || '')
  let extra = null
  if (want) { // only when the model's own schema has an effort field with this level
    const ef = effortOf(await modelInfo(env, modelId))
    if (ef && ef.levels.includes(want)) extra = { [ef.path]: { effort: want } }
  }
  const conv = kiroConversation(system, messages, modelId)
  const body = { conversationState: { conversationId: uuid(), chatTriggerType: 'MANUAL', agentTaskType: 'vibe', currentMessage: conv.current, history: conv.history } }
  if (extra) body.additionalModelRequestFields = extra
  await claimCall(env, opts, 0)
  if(opts.signal?.aborted) throw Object.assign(new Error("aborted"),{name:"AbortError"})
  let res = await send(env, body, opts)
  if (res.status === 400) { // refused: once more in the shape that has always worked (one message, no history, no effort)
    console.error('kiro: new request shape refused, using the older one')
    const msg = { content: kiroPrompt(system, messages), origin: 'AI_EDITOR', userInputMessageContext: { envState: { operatingSystem: 'linux', currentWorkingDirectory: '/tmp' } } }
    if (modelId) msg.modelId = modelId
    await claimCall(env, opts, 1)
    if(opts.signal?.aborted) throw Object.assign(new Error("aborted"),{name:"AbortError"})
    res = await send(env, { conversationState: { conversationId: uuid(), chatTriggerType: 'MANUAL', agentTaskType: 'vibe', currentMessage: { userInputMessage: msg }, history: [] } }, opts)
  }
  if (res.status !== 200) throw fail(res.status, res.text)
  const text = stripThink(res.text).trim()
  return recordResult(opts, { text, toolCalls: [], ...normalizeFinishReason('', { hasText: !!text }),
    usage: null, provider: 'kiro', model: env.TUTOR_LLM_MODEL || null,
    requestedModel: env.TUTOR_LLM_MODEL || null, structured: null, continuation: null })
}

export async function kiroModels(env) {
  const r = await fetch(endpoint(env), { method: 'POST', headers: kiroHeaders(env, 'AmazonCodeWhispererService.ListAvailableModels'), body: JSON.stringify({ origin: 'AI_EDITOR' }), signal: AbortSignal.timeout(20000), redirect: 'manual' })
  const text = await r.text()
  if (!r.ok) throw fail(r.status, text)
  let j = null
  try { j = JSON.parse(text) } catch (e) { throw fail(502, 'not JSON') }
  return ((j && j.models) || []).map((m) => {
    const o = { id: m.modelId, name: m.modelName || '', additionalModelRequestFieldsSchema: m.additionalModelRequestFieldsSchema || null }
    if (typeof m.description === 'string' && m.description) o.description = m.description.slice(0, 160) // shown in the trial's model picker when Kiro sends it
    if (typeof m.rateMultiplier === 'number' && isFinite(m.rateMultiplier)) o.rate = m.rateMultiplier + 'x ' + (typeof m.rateUnit === 'string' && m.rateUnit ? m.rateUnit.slice(0, 20) : 'Credit')
    const ef = effortOf(o)
    if (ef) { o.effortLevels = ef.levels; o.effortPath = ef.path }
    return o
  })
}

// Ask the chat API. `messages` come in the tutor's format: [{ role, content: [{ text }] }].
// N7: callModelResult returns the normalized provider result (text, native
// or text tool calls with exact ids, finish reason, actual provider/model,
// usage, continuation metadata); callModel keeps the legacy text contract.
// opts: { retries, signal, budget, stage, tools, onResult } -- one cancel
// signal and the turn budget/deadline bound every attempt and retry.
export async function callModelResult(env, { system, messages, maxTokens }, opts = {}) {
  const startedAt = Date.now()
  const contextChars = String(system || '').length + JSON.stringify(messages || []).length
  const toolsChars = opts.tools ? JSON.stringify(opts.tools).length : 0
  opts = { ...opts, contextChars, toolsChars, maxTokens }
  try {
    if (isKiro(env)) return await kiroCall(env, { system, messages }, opts)
    if (isGemini(env)) return await geminiCall(env, { system, messages, maxTokens }, opts)
    const fmt = formatOf(env), url = endpoint(env)
    const auth = String(env.TUTOR_LLM_AUTH || (fmt === 'anthropic' ? 'x-api-key' : 'bearer')).trim()
    const headers = { 'content-type': 'application/json' }
    if (auth.toLowerCase() === 'bearer') headers.authorization = 'Bearer ' + env.TUTOR_LLM_KEY
    else headers[auth.toLowerCase()] = env.TUTOR_LLM_KEY
    if (fmt === 'anthropic') headers['anthropic-version'] = '2023-06-01'
    const metaRoute = isMetaEnv(env)
    const maxRetries = metaRoute
      ? Math.min(1, typeof opts.retries === 'number' ? opts.retries : 1)
      : (typeof opts.retries === 'number' ? opts.retries : 2)
    let attemptNo = 0
    const post = async (body) => {
      for (let attempt = 0; ; attempt++) {
        let out
        try {
          await claimCall(env, opts, attemptNo++)
          if(opts.signal?.aborted) throw Object.assign(new Error("aborted"),{name:"AbortError"})
          const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body),
            signal: turnSignal(opts), redirect: 'manual' })
          const text = await r.text()
          let j = null
          try { j = JSON.parse(text) } catch (e) { /* not JSON: kept as text for the error */ }
          out = { r, text, j }
        } catch (e) {
          if (opts.signal && opts.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
          if (e && (e.name === 'BudgetExceeded' || e.name === 'DeadlineExceeded' || e.name === 'AbortError')) throw e
          if (attempt >= maxRetries) throw e
          await backoff(attempt, opts.signal)
          continue
        }
        if (isCreditText(out.r.status, out.text)) return out
        if (!shouldRetry(out.r.status, attempt, maxRetries)) return out
        await backoff(attempt, opts.signal)
      }
    }
    const modelMessages = opts.tools?.length ? nativeTeacherMessages(messages, env, opts.exchange) : messages
    const body = providerRequestBody(fmt, { system, messages: modelMessages, maxTokens,
      tools: opts.tools, model: env.TUTOR_LLM_MODEL, effort: env.TUTOR_LLM_EFFORT })
    const metaReasoning = applyMetaReasoningSettings(body, env)
    let { r, text, j } = await post(body)
    if (!metaReasoning && body.reasoning_effort && r.status === 400 && /reasoning_effort|reasoning/.test(text)) {
      delete body.reasoning_effort; ({ r, text, j } = await post(body))
    }
    if (!metaReasoning && fmt !== 'anthropic' && r.status === 400 && /max_tokens|max_completion_tokens|temperature/.test(text)) {
      delete body.max_tokens; delete body.temperature
      body.max_completion_tokens = maxTokens
      ;({ r, text, j } = await post(body))
    }
    if (body.tools && r.status === 400 && /tool|function|schema/i.test(text)) {
      // A provider without native tools degrades loudly to the text-tag
      // contract (same normalized shape), never silently to no tools.
      delete body.tools
      if (modelMessages !== messages) body.messages = providerRequestBody(fmt, { system, messages }).messages
      ;({ r, text, j } = await post(body))
      if (r.ok) {
        const result = normalizeProviderResult(fmt, j,
          { provider: classifyEnv(env), model: env.TUTOR_LLM_MODEL || '' })
        result.nativeTools = false
        return recordResult(opts, result)
      }
    }
    if (!r.ok) throw fail(r.status, text)
    if (!j || typeof j !== 'object') throw fail(502, 'provider returned a malformed (non-JSON) answer')
    const result = normalizeProviderResult(fmt, j,
      { provider: classifyEnv(env), model: env.TUTOR_LLM_MODEL || '' })
    if (opts.tools && opts.tools.length) result.nativeTools = true
    logTurnTiming(opts.stage || 'primary', { provider: classifyEnv(env),
      model: env.TUTOR_LLM_MODEL || null, effort: env.TUTOR_LLM_EFFORT || null,
      fast: !!opts.fast, contextChars, toolsChars, maxTokens,
      ms: Date.now() - startedAt, finishReason: result.finishReason || null })
    return recordResult(opts, result)
  } catch (e) {
    if (opts.budget) opts.budget.recordError(e)
    logTurnTiming(opts.stage || 'primary', { provider: classifyEnv(env),
      model: env.TUTOR_LLM_MODEL || null, effort: env.TUTOR_LLM_EFFORT || null,
      fast: !!opts.fast, contextChars, toolsChars, maxTokens,
      ms: Date.now() - startedAt, error: (e && e.name) || 'Error' })
    throw e
  }
}
export async function callModel(env, x, opts = {}) {
  const result = await callModelResult(env, x, opts)
  if (!result.text && !(result.toolCalls || []).length)
    throw Object.assign(fail(502, 'empty model answer (' + (result.finishReason || 'empty') + ')'),
      { finishReason: result.finishReason, providerResult: result })
  return result.text
}

// Google Gemini generateContent (non-streaming). Retries transient 429/5xx like the other direct APIs,
// never a credit refusal. The key travels in the x-goog-api-key header, never in the URL or logs.
export function geminiEndpoint(env, stream) {
  const base = String(env.TUTOR_LLM_URL || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '')
  const want = String(env.TUTOR_LLM_MODEL || '').trim()
  const model = encodeURIComponent(/^gemini-/i.test(want) ? want : GEMINI_DEFAULT_MODEL) // last defence: no Claude/GPT name on a Gemini URL
  return base + '/models/' + model + ':' + (stream ? 'streamGenerateContent?alt=sse' : 'generateContent')
}
async function geminiCall(env, { system, messages, maxTokens }, opts = {}) {
  const maxRetries = typeof opts.retries === 'number' ? opts.retries : 2
  const body = providerRequestBody('gemini', { system, messages, maxTokens, tools: opts.tools })
  let shapeRetried=false, attemptNo=0
  for (let attempt = 0; ; attempt++) {
    let r, text
    try {
      await claimCall(env, opts, attemptNo++)
      if(opts.signal?.aborted) throw Object.assign(new Error("aborted"),{name:"AbortError"})
      r = await fetch(geminiEndpoint(env, false), { method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': geminiKey(env) },
        body: JSON.stringify(body), signal: turnSignal(opts), redirect: 'manual' })
      text = await r.text()
    } catch (e) {
      if (opts.signal && opts.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
      if (e && (e.name === 'BudgetExceeded' || e.name === 'DeadlineExceeded' || e.name === 'AbortError')) throw e
      if (attempt >= maxRetries) throw e
      await backoff(attempt, opts.signal); continue
    }
    if (r.ok) {
      let j = null; try { j = JSON.parse(text) } catch (e) { /* handled below */ }
      if (!j || typeof j !== 'object') throw fail(502, 'provider returned a malformed (non-JSON) answer')
      const result = normalizeProviderResult('gemini', j,
        { provider: 'gemini', model: env.TUTOR_LLM_MODEL || GEMINI_DEFAULT_MODEL })
      result.nativeTools=!!body.tools
      return recordResult(opts, result)
    }
    if (!shapeRetried&&body.tools&&r.status===400&&/tool|function|schema/i.test(text)) { shapeRetried=true; delete body.tools; attempt--; continue }
    if (isCreditText(r.status, text) || !shouldRetry(r.status, attempt, maxRetries)) throw fail(r.status, text)
    await backoff(attempt, opts.signal)
  }
}

// ---- model fallback for AI Assist: after the primary model's own retries, a provider failure (429/5xx/network/
// timeout, never auth or another 4xx) may fall back to another model or provider this user is allowed: the site
// default, another allowed model, the tutor's own direct key when AI Assist has its own (only when this user may
// use that key too), or the Bedrock Lambda. The pure choice is fallbackCandidates (tutor.mjs); quota was counted
// once, before any of this, and a fallback attempt asks once (no second round of retries).
// N7: an explicit ext selection has NO fallback to a different provider/model
// (a free model that is unavailable says why; it never silently switches to
// a paid one). Candidates are deduplicated by effective endpoint+model, and
// an unrelated allowed model is never mapped onto an unverified other model.
export async function assistFallbackPlan(env, envBase, envU, R, b, uid, opts = {}) {
  if (envU.__provider === 'ext' || (b?.pick?.model && b.pick.model !== 'auto') || (b?.pick?.provider && canonProvider(b.pick.provider) !== 'auto')) return []
  let altEnv = false
  if (env.ASSIST_LLM_KEY && envBase !== env && hasDirect(envBase)) {
    try { altEnv = (await rightsOf(envBase, uid)).directKey } catch (e) { altEnv = false }
  }
  const allowPaid = opts.allowPaid != null ? !!opts.allowPaid : envU.__paid !== false
  const candidates = fallbackCandidates({
    currentModel: envU.TUTOR_LLM_MODEL || '', defaultModel: env.TUTOR_LLM_MODEL || '',
    allowedModels: R.models || [], admin: !!R.admin, kiro: isKiro(envU), altEnv,
    lambda: b?.teacherLoop !== true && hasLambda(env), gemini: hasGemini(env) && !isGemini(envU),
    currentProvider: classifyEnv(envU), allowPaid
  })
  const plan = [], seen = new Set()
  const effective = (e) => e ? [String(e.TUTOR_LLM_FORMAT || ''), String(e.TUTOR_LLM_URL || ''),
    String(e.TUTOR_LLM_MODEL || '')].join('|') : 'lambda'
  seen.add(effective(envU))
  const push = (c) => {
    // Validate the actual credential, not a provider label. Named slots and
    // configured Lambda remain eligible without blanket direct-key rights.
    if (c.env && !directKeyOf(env, R) && c.env.TUTOR_LLM_KEY === env.TUTOR_LLM_KEY &&
        ![namedGeminiKey(env), claudeKey(env), chatgptKey(env)].filter(Boolean).includes(c.env.TUTOR_LLM_KEY)) return
    if (c.env && !hasDirect(c.env)) return
    const key = effective(c.env)
    if (seen.has(key)) return
    seen.add(key); plan.push(c)
  }
  for (const c of candidates) {
    if (c.kind === 'gemini') { push({ ...c, env: geminiEnv(env, isNeoco(b && b.mode) ? GEMINI_CHEAPEST_MODEL : undefined) }); continue }
    if (c.kind === 'model') {
      const model = c.model
      // Never substitute a different model for an unrelated allowed name:
      // a non-Gemini candidate on a Gemini endpoint (or a foreign name on a
      // named slot) is skipped, not mapped to an unverified sibling model.
      if (isGemini(envU) && !/^gemini-/i.test(model || '')) continue
      if (model && model === envU.TUTOR_LLM_MODEL) continue
      const slot = envU.__provider
      if (slot && slot !== 'gemini') {
        const own = slot === 'claude' ? /^claude-/i : slot === 'chatgpt' ? /^(gpt-|chatgpt-|o\d)/i : null
        if (!own || !own.test(model || '')) continue
      }
      if (/^gemini-/i.test(model || '') && hasGemini(env) && !isGemini(envU)) {
        push({ ...c, model, env: geminiEnv(env, model) }); continue
      }
      if (/^claude-/i.test(model || '') && hasClaude(env) && classifyEnv(envU) !== 'claude') {
        push({ ...c, model, env: claudeEnv(env, model) }); continue
      }
      if (/^(gpt-|chatgpt-|o\d)/i.test(model || '') && hasChatgpt(env) && classifyEnv(envU) !== 'chatgpt') {
        push({ ...c, model, env: chatgptEnv(env, model) }); continue
      }
      push({ ...c, model, env: { ...envU, TUTOR_LLM_MODEL: model } })
      continue
    }
    if (c.kind === 'alt-env') {
      let alt = pickEnv(envBase, { ...R, directKey: !!altEnv }, { effort: b && b.pick && b.pick.effort })
      if (isGemini(alt) && !/^gemini-/i.test(alt.TUTOR_LLM_MODEL || '')) alt = { ...alt, TUTOR_LLM_MODEL: GEMINI_DEFAULT_MODEL }
      push({ ...c, env: alt })
      continue
    }
    push(c) // lambda
  }
  return plan
}
async function lambdaAnswer(env, b, opts = {}) { // one answer from the Bedrock Lambda, as a fallback attempt
  if (opts.budget?.claimGlobal) await opts.budget.claimGlobal()
  if (opts.budget) opts.budget.claim(opts.stage || 'fallback', { provider: 'lambda', model: null })
  const r = await fetch(env.TUTOR_API_URL.replace(/\/+$/, '') + '/tutor', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-tutor-key': env.TUTOR_API_KEY },
    body: JSON.stringify({ ...b, stream: false }), signal: turnSignal(opts)
  })
  const text = await r.text()
  let j = null; try { j = JSON.parse(text) } catch (e) { /* not JSON: kept as text for the error */ }
  if (!r.ok) throw fail(r.status, (j && j.error) || text)
  return j || {}
}
async function lambdaText(env, b, opts = {}) { const j = await lambdaAnswer(env, b, opts); return { ...(j.providerResult || {}), text: j.text || '' } }
const fallbackAttempt = (env, b, c, x, opts = {}) => () => c.kind === 'lambda'
  ? lambdaText(env, b, { ...opts, stage: 'fallback' })
  : callModelResult(c.env, x, { ...opts, tools: teacherToolsFor(c.env,b), retries: 0, stage: 'fallback' })

// AI Assist streaming with fallback + R2 enforcement: the primary stream runs as before; only
// when it fails with a provider failure before any answer text has been SENT is the next
// attempt tried (a Lambda fallback arrives as one text event). Once text has gone to the
// client the stream is never restarted. On completion enforceReply runs on the full text;
// if it changed anything (or carries memory/hooks/admin context) the final `done` event
// carries the corrected full text + extras - agentcore already replaces on done.text, so no
// client contract change. A repairHint gets ONE non-streamed repair call on the same env
// (same counted question); failure ships the stripped original. Hint/quiz turns are
// BUFFERED (nothing forwarded until enforced) because a leaked solution/answer in a partial
// is the harm itself; other turns stream live and are corrected in `done`.
function assistStream(env, envU, b, signal, left, opts, plan) {
  const encoder = new TextEncoder()
  const attempts = [{ kind: 'primary', env: envU }].concat(plan)
  // Board turns are buffered too (fix-all A): a streamed [[web:]]/[[lesson:]] marker or a
  // truncated lesson must never reach the learner before enforceReply strips/repairs it.
  const buffered = !!enforceKind(b) || routePacks(b).surface === 'board'
  // N7: one cancel signal + one deadline/budget for primary, fallback,
  // repair and Lambda alike. Cancelling the response aborts all of them.
  const abort = new AbortController()
  if (signal) {
    if (signal.aborted) abort.abort()
    else if (signal.addEventListener) signal.addEventListener('abort', () => abort.abort(), { once: true })
  }
  const budget = opts.budget || createTurnBudget()
  let reader = null
  const body = new ReadableStream({
    async start(controller) {
      const send = (event, data) => { if (!abort.signal.aborted) controller.enqueue(encoder.encode('event: ' + event + '\n' + 'data: ' + JSON.stringify(data) + '\n\n')) }
      const doneExtras = (attempt, enforced, resultMeta) => {
        const extra = {}
        if (opts.routing) extra.modelRouting = routingMeta(env, opts.routing.R, opts.routing.pref,
          { provider: (resultMeta && resultMeta.provider) || (attempt.kind === 'lambda' ? 'lambda' : classifyEnv(attempt.env || envU)),
            model: (resultMeta && resultMeta.model) || (attempt.kind === 'lambda' ? null : ((attempt.env && attempt.env.TUTOR_LLM_MODEL) || null)),
            fallback: attempt.kind !== 'primary' ? attempt.kind : null,
            paid: attempt.env ? attempt.env.__paid : undefined,
            finishReason: resultMeta && resultMeta.finishReason,
            usage: resultMeta && resultMeta.usage })
        extra.telemetry = budget.snapshot({ surface: routePacks(b).surface || null,
          provider: (resultMeta && resultMeta.provider) || classifyEnv(attempt.env || envU),
          model: (resultMeta && resultMeta.model) || (attempt.env && attempt.env.TUTOR_LLM_MODEL) || null })
        if (opts.logicalTurnId) extra.logicalTurnId = opts.logicalTurnId
        if (enforced.signals) extra.signals = enforced.signals
        if (enforced.memory && enforced.memory.length) extra.memory = enforced.memory
        if (enforced.verdicts && enforced.verdicts.length) extra.hooks = enforced.verdicts.map((v) => ({ id: v.id, action: v.action }))
        if (enforced.agenda) extra.agenda = enforced.agenda
        if (enforced.decision) extra.boardDecision = enforced.decision
        if (enforced.toolResult && !enforced.toolResult.ok) extra.toolResult = enforced.toolResult
        if (enforced.grade) extra.grade = enforced.grade
        if (enforced.teacherSession) extra.teacherSession = enforced.teacherSession
        if (resultMeta) extra.providerResult = { finishReason: resultMeta.finishReason || null,
          nativeTools: resultMeta.nativeTools===true, toolCalls:(resultMeta.toolCalls||[]).map(c=>({id:c.id,name:c.name,source:c.source})),
          complete: resultMeta.complete !== false, truncated: !!resultMeta.truncated, blocked: !!resultMeta.blocked,
          provider: resultMeta.provider || null, model: resultMeta.model || null, usage: resultMeta.usage || null }
        try { const ctxOpts = { contextTokens: attempt.env && attempt.env.__contextTokens,
            outputReserve: opts.maxTokens || TOKENS[b.mode] || 3000,
            usage: resultMeta && resultMeta.usage }
          extra.context = opts.admin
            ? { ...contextUsage(b, ctxOpts), ...contextBreakdown(b, { model: (attempt.env && attempt.env.TUTOR_LLM_MODEL) || null, fallback: attempt.kind !== 'primary' ? attempt.kind : null }) }
            : (enforced.context || contextUsage(b, ctxOpts)) } catch (e) { /* context counts never break a turn */ }
        return extra
      }
      const finishEnforced = async (attempt, fullText, priorMemory, finishReason, resultMeta) => {
        let acceptedMeta = resultMeta || { finishReason }
        let enforced = enforceReply(b, fullText, { finishReason, providerResult: acceptedMeta })
        let lastText = fullText
        // Meta: at most ONE repair round (no retry loop burning credits).
        // Other providers keep the existing two-round behaviour.
        const maxRepairRounds = isMetaEnv(attempt.env) ? 1 : 2
        for (let round = 0; enforced.repairHint && round < maxRepairRounds; round++) {
          try {
            if (buffered) send('progress', { stage: 'repair', round: round + 1 })
            const baseTurns = nativeTeacherMessages(messages(b), attempt.env, opts.boardJournal?.exchange)
            const repairedResult = await callModelResult(attempt.env, {
              system: systemFor(b), maxTokens: opts.maxTokens || TOKENS[b.mode] || 3000,
              messages: baseTurns.concat([
                { role: 'assistant', content: [{ text: lastText || '(no valid decision returned)' }] },
                { role: 'user', content: [{ text: 'Your last reply was not shown to the learner. Fix only this: ' + enforced.repairHint +
                  ' Send the whole reply again corrected and complete, keeping your teaching approach otherwise - the rules are guardrails, not a template.' }] }
              ])
            }, { retries: 0, signal: abort.signal, budget, stage: 'repair', tools: teacherToolsFor(attempt.env,b) })
            lastText = repairedResult.text || ''
            acceptedMeta = repairedResult
            const again = enforceReply(b, lastText, { final: round === maxRepairRounds - 1, fallback: round === maxRepairRounds - 1,
              finishReason: repairedResult.finishReason, providerResult: repairedResult })
            enforced = { ...again, memory: again.memory, // N6: rejected proposal never carries over
              verdicts: enforced.verdicts.concat(again.verdicts) }
          } catch (e) {
            if (abort.signal.aborted) throw e // Stop: no late repair, no shipped text
            console.error('stream enforce repair failed, shipping stripped original', (e && e.name) || 'Error')
            enforced = enforceReply(b, lastText, { final: true, fallback: true, providerResult: acceptedMeta })
            break
          }
        }
        void priorMemory // N6: only the accepted reply's own proposal counts
        return { enforced, acceptedMeta }
      }
      let lastAttempt = attempts[0]
      try {
        for (let i = 0; i < attempts.length; i++) {
          const c = attempts[i], last = i === attempts.length - 1
          lastAttempt = c
          if (c.kind === 'lambda') {
            try {
              const j = await lambdaAnswer(env, b, { signal: abort.signal, budget, stage: 'fallback' })
              if (abort.signal.aborted || rejectedProviderReply(j.providerResult)) { if (!abort.signal.aborted) send('error', 'The model did not finish. Please retry.'); return }
              const enforced = enforceReply(b, j.text || '', { final: true, providerResult: j.providerResult }) // old Lambda bundle: strip here; new bundle already repaired
              const merged = { ...enforced, memory: enforced.toolResult?.ok === false ? [] :
                enforced.memory.length ? enforced.memory : (Array.isArray(j.memory) ? j.memory : []),
                signals: enforced.signals || j.signals, agenda: enforced.agenda || j.agenda || null,
                grade: enforced.grade || undefined,
                teacherSession: enforced.teacherSession || publicTeacherSession(j.teacherSession) || undefined,
                context: j.context && typeof j.context.used === 'number' ? j.context : enforced.context }
              if (merged.text) send('text', merged.text)
              const extra = doneExtras(c, merged, j.providerResult || null)
              send('done', Object.keys(extra).length ? { text: merged.text, ...extra } : null)
              return
            } catch (e) { if (last || !shouldFallbackStream({ error: e, remaining: attempts.length - i - 1 })) { send('error', isCreditFailure(e) ? 'AI is temporarily unavailable — the model credits are exhausted and the admin has been notified. Try again later.' : 'The model did not finish. Please ask again.'); return } }
            continue
          }
          let attemptError = null, sentText = 0, decided = false, fullText = '', finishReason = '', resultMeta = null
          if (buffered) send('progress', { stage: c.kind === 'primary' ? 'model' : 'fallback',
            provider: classifyEnv(c.env || envU), model: (c.env && c.env.TUTOR_LLM_MODEL) || null })
          // Leak guard on the forwarded stream: partial/streamed <lesson>/[[...]]
          // markers and spec/DSL lines are held back/discarded here; fullText stays
          // raw so enforceReply can rescue a spec-shaped block into [[lesson]].
          const lessonStrip = replyStreamStripper()
          const inner = streamAnimave(c.env, b, abort.signal, left, { ...opts, budget,
            stage: c.kind === 'primary' ? 'primary' : 'fallback', rawLesson: true,
            onError: (e) => { attemptError = e },
            onFinish: (r) => { finishReason = r || finishReason },
            onResult: (r) => { resultMeta = r; if (r && r.finishReason) finishReason = r.finishReason } })
          reader = inner.body.getReader()
          const dec = new TextDecoder()
          let buf = ''
          const handle = async (block) => { // -> 'forward' | 'retry' | 'done'
            const ev = (/^event: (.+)$/m.exec(block) || [])[1] || ''
            const dataLine = (/^data: (.*)$/m.exec(block) || [])[1]
            let data = null
            try { data = dataLine != null ? JSON.parse(dataLine) : null } catch (e) { data = dataLine }
            if (ev === 'text' && typeof data === 'string') fullText += data
            if (ev === 'error' && !decided && shouldFallbackStream({ sentText, error: attemptError, remaining: attempts.length - i - 1 })) return 'retry'
            if (ev === 'progress') { send('progress', data); return 'forward' }
            if (ev === 'done') {
              const hasTool = !!(resultMeta && resultMeta.toolCalls && resultMeta.toolCalls.length)
              if (!fullText.trim() && !hasTool && ['blocked', 'empty', 'length'].includes(finishReason)) {
                // A blocked/empty/length finish is not a complete teacher
                // action. Name it: reasoning can consume the output limit.
                if (opts.onFail) await opts.onFail()
                send('error', isMetaEnv(c.env)
                  ? 'AI Assist could not answer: ' + safeModelReason({ finishReason }, c.env) + '. Tap Retry.'
                  : finishReason === 'blocked'
                    ? 'The model blocked that answer. Try asking in another way.'
                    : finishReason === 'length'
                      ? 'The model used its output limit and returned no answer. Please ask again.'
                      : 'The model returned an empty answer. Please ask again.')
                return 'done'
              }
              if (buffered) send('progress', { stage: 'validating' })
              if (!buffered) { const tail = lessonStrip.flush(); if (tail) { sentText++; decided = true; send('text', tail) } }
              const { enforced, acceptedMeta } = await finishEnforced(c, fullText, null, finishReason, resultMeta)
              if (abort.signal.aborted) { if (opts.onFail) await opts.onFail(); return 'done' }
              if (enforced.rejected || rejectedProviderReply(acceptedMeta)) {
                if (opts.onFail) await opts.onFail()
                send('error', isMetaEnv(c.env)
                  ? 'AI Assist could not answer: the Meta model reply was incomplete or invalid' +
                    (finishReason ? ' (finish_reason=' + finishReason + ')' : '') + '. Tap Retry.'
                  : 'The model did not finish. Please retry.')
                return 'done'
              }
              if (opts.boardJournal && enforced.decision)
                enforced.decision = await opts.boardJournal.issue(enforced.decision, c.env, acceptedMeta, d=>({
                  stream:true,headers:{...(opts.headers||{}),'x-tutor-left':left},
                  payload:{text:enforced.text,...doneExtras(c,{...enforced,decision:d},acceptedMeta)}
                }))
              const extra = doneExtras(c, enforced, acceptedMeta)
              if (buffered && enforced.text) send('text', enforced.text)
              if (enforced.text !== fullText || Object.keys(extra).length) send('done', { text: enforced.text, ...extra })
              else send('done', null)
              return 'done'
            }
            if (ev === 'error') { if (opts.onFail) await opts.onFail(); controller.enqueue(encoder.encode(block + '\n\n')); return 'done' }
            if (!buffered) {
              if (ev === 'text' && typeof data === 'string') {
                const safe = lessonStrip.feed(data)
                if (safe) { sentText++; decided = true; send('text', safe) }
              } else controller.enqueue(encoder.encode(block + '\n\n'))
            }
            return 'forward'
          }
          let outcome = 'forward'
          while (outcome === 'forward') {
            const { done, value } = await reader.read()
            if (done) break
            buf += dec.decode(value, { stream: true })
            let at
            while ((at = buf.indexOf('\n\n')) >= 0 && outcome === 'forward') { const block = buf.slice(0, at); buf = buf.slice(at + 2); if (block.trim()) outcome = await handle(block) }
          }
          if (outcome === 'forward') { buf += dec.decode(); if (buf.trim()) outcome = await handle(buf.trim()); buf = '' }
          try { await reader.cancel() } catch (e) { /* already closed */ }
          reader = null
          if (outcome === 'retry') { console.error('assist stream fallback after', (attemptError && attemptError.name) || 'error', '->', attempts[i + 1].kind); continue }
          return
        }
      } catch (e) {
        if (!abort.signal.aborted) {
          try {
            send('error', lastAttempt && isMetaEnv(lastAttempt.env)
              ? 'AI Assist could not answer: ' + safeModelReason(e, lastAttempt.env) + '. Tap Retry.'
              : 'The model did not finish. Please ask again.')
          } catch (e2) { /* client gone */ }
        }
      } finally { try { await opts.boardJournal?.release() } catch {} try { controller.close() } catch (e) { /* already closed */ } }
    },
    cancel() { abort.abort(); if (reader) reader.cancel().catch(() => {}) }
  })
  return new Response(body, { headers: Object.assign({ 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-tutor-left': left }, opts.headers || {}) })
}

// GET /api/tutor?check=models, admins only: is the direct key set up, and (Kiro) which models does it offer?
async function check(request, env) {
  const uid = userOf(request.headers.get('Cookie'))
  if (!uid) return reply(401, { error: 'Please log in.' })
  const admin = env.DB ? await env.DB.prepare('SELECT is_admin FROM users WHERE id = ?').bind(uid).first().catch(() => null) : null
  if (!admin || !admin.is_admin) return reply(403, { error: 'admins only' })
  const out = { direct: hasDirect(env), format: hasDirect(env) ? formatOf(env) : null, model: env.TUTOR_LLM_MODEL || null, users: String(env.TUTOR_LLM_USERS || 'admin'), lambda: hasLambda(env), gemini: hasGemini(env), geminiModel: hasGemini(env) ? (env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL) : null, claude: hasClaude(env), claudeModel: hasClaude(env) ? claudeEnv(env).TUTOR_LLM_MODEL : null, chatgpt: hasChatgpt(env), chatgptModel: hasChatgpt(env) ? chatgptEnv(env).TUTOR_LLM_MODEL : null }
  if (out.direct && isKiro(env)) {
    try { out.models = await kiroModels(env); out.ok = true } catch (e) { out.ok = false; out.error = safeModelReason(e) }
    // Kiro's web search (the tutor's internet lookups): the tools the backend lists, and one test search
    try { const t = await kiroMcp(env, 'tools/list', {}); out.webTools = ((t && t.tools) || []).map((x) => x.name) } catch (e) { out.webTools = 'error: ' + safeModelReason(e) }
    try { const r = await kiroWeb(env, 'python for loop range'); out.web = { ok: true, results: r.length, first: r[0] && { title: r[0].title, url: r[0].url, page: !!r[0].page } } } catch (e) { out.web = { ok: false, error: safeModelReason(e), fallback: 'Wikipedia' } }
  }
  return reply(200, out)
}

// GET /api/tutor?info=1: what the chat header shows: the model's name, the effort that is really sent, answers left today
async function info(request, env) {
  const client = new URL(request.url).searchParams.get('for')
  if (client === 'assist' || client === 'neoco' || client === 'animave') env = assistEnv(env)
  const uid = userOf(request.headers.get('Cookie'))
  if (!uid) return reply(401, { error: 'Please log in.' })
  const expectedOwner = request.headers.get('x-assist-owner')
  if (expectedOwner != null && expectedOwner !== String(uid)) return reply(403, { error: 'account-changed' })
  const R = await rightsOf(env, uid)
  if (!R.ok) return reply(R.status === 403 ? 403 : 401, { error: R.status === 403 ? 'no-access' : 'Please log in.' })
  if (client === 'animave' && !R.admin) return reply(403, { error: 'Admin only.' })
  let used = 0
  if (env.DB) { try { const row = await env.DB.prepare('SELECT n FROM tutor_usage WHERE user_id = ? AND day = ?').bind(uid, today()).first(); used = row ? row.n : 0 } catch (e) { used = 0 } }
  const out = { left: Math.max(0, R.limit - used), limit: R.limit, engine: R.direct ? 'direct' : hasLambda(env) ? 'lambda' : 'none', model: '', effort: '', reads: R.reads }
  out.choices = await choicesOf(env, R, uid)
  if (out.choices.models.some((m) => isExtPick(m.id)) && out.engine === 'none') out.engine = 'direct'
  const u = new URL(request.url) // the chat's own pick (?model=&effort=), when the admin allows it
  if (isExtPick(u.searchParams.get('model'))) { // authorized registry preview, every surface
    const ext = await resolveProviderPick(env, uid, u.searchParams.get('model'), { admin: !!R.admin })
    if (ext && !ext.error) { out.model = ext.model + ' \u00b7 ' + ext.name; out.effort = ext.env.__metaReasoning ? (META_EFFORTS.includes(u.searchParams.get('effort')) ? u.searchParams.get('effort') : 'low') : (u.searchParams.get('effort') || '')
      out.providers = providerAvailability(env, R, ext.model)
      out.routing = { requested: u.searchParams.get('model'), honoured: true, reason: null,
        provider: ext.providerId, model: ext.model, paid: ext.paid }
      return reply(200, out) }
    if (ext && ext.error) { out.routing = { requested: u.searchParams.get('model'), honoured: false,
      reason: ext.code || 'unavailable', provider: null, model: null }
      out.providers = providerAvailability(env, R, null); return reply(200, out) }
  }
  const env0 = env
  env = pickEnv(env, R, { model: u.searchParams.get('model') || '', effort: u.searchParams.get('effort') || '' })
  if (R.direct && isKiro(env)) {
    const m = await modelInfo(env, env.TUTOR_LLM_MODEL || '')
    out.model = (m && m.name) || env.TUTOR_LLM_MODEL || 'Auto'
    const ef = effortOf(m), want = String(env.TUTOR_LLM_EFFORT || '')
    out.effort = want && ef && ef.levels.includes(want) ? want : ''
  } else if (R.direct && !hasDirect(env) && hasGemini(env)) {
    out.model = env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL
  } else if (R.direct && !hasDirect(env) && hasClaude(env)) {
    out.model = claudeEnv(env).TUTOR_LLM_MODEL
  } else if (R.direct && !hasDirect(env) && hasChatgpt(env)) {
    out.model = chatgptEnv(env).TUTOR_LLM_MODEL
  } else if (R.direct) {
    out.model = env.TUTOR_LLM_MODEL || ''
    out.effort = formatOf(env) === 'openai' ? String(env.TUTOR_LLM_EFFORT || '') : ''
  } else if (hasLambda(env)) out.model = 'Claude Haiku (Bedrock)'
  // Composer selector: honest availability for this user + what ?provider= would really run
  out.providers = providerAvailability(env0, R, out.model || null)
  const pref = resolveProviderPreference(env0, R, { provider: u.searchParams.get('provider') || '', model: u.searchParams.get('model') || '', effort: u.searchParams.get('effort') || '' })
  out.routing = { requested: pref.requested, honoured: pref.honoured, reason: pref.reason,
    provider: pref.env ? classifyEnv(pref.env) : null, model: pref.env ? (pref.env.TUTOR_LLM_MODEL || null) : null }
  if (pref.env) { out.model = pref.env.TUTOR_LLM_MODEL || out.model; out.effort = pref.env.TUTOR_LLM_EFFORT || '' }
  return reply(200, out)
}

// ---- Kiro's web search: the backend's own MCP tool (kiro-cli's web_search calls AmazonCodeWhispererStreamingService.InvokeMCP
//      with a JSON-RPC body; the search runs inside AWS). Not a documented API either: it may change like the chat call.
let mcpId = 0
export async function kiroMcp(env, method, params) {
  const r = await fetch(endpoint(env), { method: 'POST', headers: kiroHeaders(env, 'AmazonCodeWhispererStreamingService.InvokeMCP'), body: JSON.stringify({ jsonrpc: '2.0', id: ++mcpId, method, params }), signal: AbortSignal.timeout(20000), redirect: 'manual' })
  const text = await r.text()
  if (!r.ok) throw fail(r.status, text)
  let j; try { j = JSON.parse(text) } catch (e) { throw fail(502, 'not JSON: ' + text) }
  if (j.error) throw fail(400, JSON.stringify(j.error))
  return j.result
}
const plainHtml = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
// [{title, url, text}] from the tool's answer: MCP content blocks whose text is JSON (a list of results, or {results}) or plain text
export function webResults(result) {
  const out = []
  for (const c of (result && result.content) || []) {
    const t = c && typeof c.text === 'string' ? c.text : ''
    let j = null; try { j = JSON.parse(t) } catch (e) { j = null }
    const list = Array.isArray(j) ? j : j && Array.isArray(j.results) ? j.results : null
    if (list) for (const x of list) { if (x && (x.snippet || x.text || x.content)) out.push({ title: plainHtml(x.title || x.domain || 'Result'), url: String(x.url || x.link || ''), text: plainHtml(x.snippet || x.text || x.content).slice(0, 700) }) }
    else if (t.trim()) out.push({ title: 'Web search', url: '', text: plainHtml(t).slice(0, 2500) })
  }
  return out.filter((x) => !x.url || /^https?:\/\//.test(x.url)).slice(0, 5)
}
async function kiroWeb(env, q, pages = 1, chars = 2500) {
  const res = webResults(await kiroMcp(env, 'tools/call', { name: 'web_search', arguments: { query: q } }))
  if (!res.length) throw new Error('no results')
  // the top page(s) themselves, as plain text, so the answer can use more than a snippet
  for (const top of res.filter((x) => x.url && publicUrl(x.url)).slice(0, pages)) { // only public addresses: no localhost or private networks
    try {
      let u = publicUrl(top.url), r = null
      for (let hop = 0; hop < 4 && u; hop++) { // every redirect is checked the same way
        r = await fetch(u.toString(), { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (compatible; StudyLab-tutor/1.0)', accept: 'text/html' }, signal: AbortSignal.timeout(6000) })
        const loc = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null
        if (!loc) break
        try { u = publicUrl(new URL(loc, u).toString()) } catch (e) { u = null }
        r = null
      }
      if (r && r.ok && /html|text/.test(r.headers.get('content-type') || '')) {
        const page = plainHtml((await r.text()).slice(0, 400000).replace(/<(script|style|nav|header|footer|svg|noscript)[\s\S]*?<\/\1>/gi, ' ')).replace(/\s+/g, ' ').trim()
        if (page.length > 200) top.page = page.slice(0, chars)
      }
    } catch (e) { /* the snippets are enough */ }
  }
  return res
}

// GET /api/tutor?fetch=<url>: the admin's AI Assist reads one whole web page as text (brain/tasks/T4-1). Admin only. Only
// public http(s) addresses (publicUrl): no localhost, no private or link-local networks, no IP v6 literals, no user names;
// every redirect is checked the same way (at most 3). At most 2 MB read, 8 s, 30,000 characters of text back.
export function publicUrl(s) {
  let u
  try { u = new URL(String(s || '').trim()) } catch (e) { return null }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port) return null
  const h = u.hostname.toLowerCase().replace(/\.$/, "")
  if (!h || h.includes(':') || h.startsWith('[') || !h.includes('.')) return null
  if (h === 'localhost' || /\.(local|localhost|internal|lan|home|corp|intranet)$/.test(h)) return null
  if (/^(0|10|127)\./.test(h) || /^169\.254\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h)) return null
  return u
}
async function readCapped(r, max) { // the body as text, at most max bytes (the rest is not downloaded)
  if (!r.body || !r.body.getReader) return (await r.text()).slice(0, max)
  const rd = r.body.getReader(), parts = []
  let n = 0
  while (n < max) {
    const { done, value } = await rd.read()
    if (done) break
    parts.push(value); n += value.length
  }
  if (n >= max) rd.cancel().catch(() => {})
  const all = new Uint8Array(Math.min(n, max)); let o = 0
  for (const p of parts) { const k = Math.min(p.length, all.length - o); all.set(p.subarray(0, k), o); o += k; if (o >= all.length) break }
  return new TextDecoder().decode(all)
}
export async function fetchPage(request, env) {
  const uid = userOf(request.headers.get('Cookie'))
  if (!uid) return reply(401, { error: 'Please log in.' })
  const R = await rightsOf(env, uid)
  if (!R.ok) return reply(R.status === 403 ? 403 : 401, { error: R.status === 403 ? 'no-access' : 'Please log in.' })
  if (!R.admin) return reply(403, { error: 'Reading whole web pages is for the admin only.' })
  let u = publicUrl(new URL(request.url).searchParams.get('fetch'))
  if (!u) return reply(400, { error: 'Give a full public web address that starts with http:// or https://.' })
  const headers = { 'user-agent': 'Mozilla/5.0 (compatible; StudyLab-assist/1.0)', accept: 'text/html,text/plain,application/json;q=0.9,*/*;q=0.5' }
  let r = null
  for (let hop = 0; hop < 4; hop++) {
    try { r = await fetch(u.toString(), { headers, redirect: 'manual', signal: AbortSignal.timeout(8000) }) } catch (e) { return reply(502, { error: 'The page did not answer (' + ((e && e.name) || 'error') + ').' }) }
    const loc = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null
    if (!loc) break
    if (hop === 3) return reply(502, { error: 'Too many redirects.' })
    let nx
    try { nx = publicUrl(new URL(loc, u).toString()) } catch { /* invalid redirect */ }
    if (!nx) return reply(400, { error: 'The page sent us to an address that is not allowed.' })
    u = nx
  }
  if (!r.ok) return reply(502, { error: 'The page answered ' + r.status + '.' })
  const type = (r.headers.get('content-type') || '').toLowerCase()
  if (!/html|text|json|xml/.test(type)) return reply(415, { error: 'That is not a text page (' + (type.split(';')[0] || 'unknown type') + ').' })
  const raw = await readCapped(r, 2 * 1048576) // stop reading at 2 MB, so a huge page cannot fill the function's memory
  const title = plainHtml((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(raw) || [])[1] || '').trim().slice(0, 200)
  const text = /html/.test(type)
    ? plainHtml(raw.replace(/<(script|style|nav|header|footer|svg|noscript|iframe)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|div|li|h[1-6]|tr|pre|section|article)>|<br\s*\/?>/gi, '$&\n')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*/g, '\n\n').trim()
    : raw.trim()
  return reply(200, { url: u.toString(), title, text: text.slice(0, 30000), cut: text.length > 30000 })
}

// GET /api/tutor?web=<words>: the tutor's internet lookup, run only after the learner allowed it in the chat. With the
// Kiro key: Kiro's own web search (above) and the top page's text; otherwise, or when that fails, Wikipedia (no key
// needed: the best 2 matching articles, their plain-text summaries). Logged-in users with the tutor on only; it does not
// count as an answer (the tutor's answer that uses it does). -> { q, source: "web"|"wikipedia", results: [{title, url, text, page?}] }
export async function web(request, env, q) {
  const client = new URL(request.url).searchParams.get('for')
  const forAssist = client === 'assist' || client === 'neoco' || client === 'animave' // Neoco/Assist: their key, two pages read
  if (forAssist) env = assistEnv(env)
  const uid = userOf(request.headers.get('Cookie'))
  if (!uid) return reply(401, { error: 'Please log in.' })
  const R = await rightsOf(env, uid)
  if (!R.ok) return reply(R.status === 403 ? 403 : 401, { error: R.status === 403 ? 'no-access' : 'Please log in.' })
  if (client === 'animave' && !R.admin) return reply(403, { error: 'Admin only.' })
  q = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 120)
  if (q.length < 2) return reply(400, { error: 'empty' })
  const out = await webSearch(env, q, R.direct, forAssist ? 2 : 1, forAssist ? 3000 : 2500)
  if (out.status !== 200) return reply(out.status, { error: out.error })
  return reply(200, { q, source: out.source, results: out.results })
}
// one web search: Kiro's own (when the key is a Kiro key and may be used) with the top page(s) read, else Wikipedia.
// -> { status: 200, source: 'web'|'wikipedia', results } or { status, error } (the public trial uses it too: functions/api/try.js)
export async function webSearch(env, q, direct = true, pages = 1, chars = 2500) {
  if (direct && isKiro(env)) {
    try { return { status: 200, source: 'web', results: await kiroWeb(env, q, pages, chars) } } catch (e) { console.error('kiro web search failed, using Wikipedia') }
  }
  const H = { 'user-agent': 'StudyLab-tutor/1.0 (https://neotechco.in/study/)', accept: 'application/json' }
  const plain = plainHtml
  try {
    const s = await fetch('https://en.wikipedia.org/w/rest.php/v1/search/page?limit=3&q=' + encodeURIComponent(q), { headers: H, signal: AbortSignal.timeout(8000) })
    if (!s.ok) return { status: 502, error: 'search failed' }
    const found = ((await s.json()).pages || []).slice(0, 2)
    const out = []
    for (const p of found) {
      const r = await fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(p.key), { headers: H, signal: AbortSignal.timeout(8000) })
      const j = r.ok ? await r.json() : {}
      const text = plain(j.extract || p.excerpt || '').trim()
      if (text) out.push({ title: plain(j.title || p.title), url: (j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page) || 'https://en.wikipedia.org/wiki/' + encodeURIComponent(p.key), text: text.slice(0, 1400) })
    }
    if (!out.length) return { status: 404, error: 'nothing found' }
    return { status: 200, source: 'wikipedia', results: out }
  } catch (e) {
    return { status: 502, error: 'search failed' }
  }
}

// GET /api/tutor?gh=branches|tree|file&repo=owner/name&ref=&path= : AI Assist reads a GitHub repository the user linked.
// Public repositories work without a key; GITHUB_TOKEN (Cloudflare setting, optional) gives private ones and a higher limit.
const REPO_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/, REF_RE = /^[A-Za-z0-9_./-]{1,200}$/
export async function gh(request, env) {
  const uid = userOf(request.headers.get('Cookie'))
  if (!uid) return reply(401, { error: 'Please log in.' })
  const R = await rightsOf(env, uid)
  if (!R.ok) return reply(R.status === 403 ? 403 : 401, { error: R.status === 403 ? 'no-access' : 'Please log in.' })
  const u = new URL(request.url), what = u.searchParams.get('gh'), repo = String(u.searchParams.get('repo') || '').replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '')
  if (u.searchParams.get('for') === 'animave' && !R.admin) return reply(403, { error: 'Admin only.' })
  let ref = String(u.searchParams.get('ref') || ''), path = String(u.searchParams.get('path') || '').replace(/^\/+/, '')
  if (!REPO_RE.test(repo)) return reply(400, { error: 'Write the repository as owner/name.' })
  if (ref && !REF_RE.test(ref)) return reply(400, { error: 'bad branch' })
  if (path && (path.length > 400 || /(^|\/)\.\.(\/|$)/.test(path))) return reply(400, { error: 'bad path' })
  const H = { 'user-agent': 'StudyLab-assist/1.0', accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' }
  // Admin may read any repo (private or public); learners only public repos (no token sent)
  if (R.admin && env.GITHUB_TOKEN) H.authorization = 'Bearer ' + env.GITHUB_TOKEN
  const api = (p, extra) => fetch('https://api.github.com/repos/' + repo + p, { headers: Object.assign({}, H, extra || {}), signal: AbortSignal.timeout(15000) })
  const bad = async (r) => reply(r.status === 404 ? 404 : r.status === 403 || r.status === 429 ? 429 : 502, { error: r.status === 404 ? 'Repository, branch or file not found' + (env.GITHUB_TOKEN ? '.' : ' (a private repository needs GITHUB_TOKEN in Cloudflare).') : r.status === 403 || r.status === 429 ? 'GitHub limit reached. Try again later' + (env.GITHUB_TOKEN ? '.' : ', or add GITHUB_TOKEN in Cloudflare.') : 'GitHub did not answer.' })
  try {
    if (what === 'branches') {
      const [ri, rb] = await Promise.all([api(''), api('/branches?per_page=100')])
      if (!ri.ok) return bad(ri)
      const info = await ri.json(), list = rb.ok ? (await rb.json()).map((b) => b.name) : []
      return reply(200, { repo: info.full_name, private: !!info.private, def: info.default_branch, branches: list })
    }
    if (!ref) { const ri = await api(''); if (!ri.ok) return bad(ri); ref = (await ri.json()).default_branch }
    if (what === 'tree') {
      const r = await api('/git/trees/' + encodeURIComponent(ref) + '?recursive=1'); if (!r.ok) return bad(r)
      const j = await r.json(), paths = (j.tree || []).filter((x) => x.type === 'blob').map((x) => x.path)
      return reply(200, { repo, ref, paths: paths.slice(0, 3000), total: paths.length, truncated: !!j.truncated || paths.length > 3000 })
    }
    if (what === 'file') {
      if (!path) return reply(400, { error: 'no path' })
      const r = await api('/contents/' + path.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(ref), { accept: 'application/vnd.github.raw' }); if (!r.ok) return bad(r)
      const buf = new Uint8Array(await r.arrayBuffer())
      if (buf.subarray(0, 8000).includes(0)) return reply(200, { repo, ref, path, binary: true, text: '', size: buf.length })
      const text = new TextDecoder().decode(buf)
      return reply(200, { repo, ref, path, text: text.slice(0, 60000), size: buf.length, cut: text.length > 60000 })
    }
    return reply(400, { error: 'unknown request' })
  } catch (e) { return reply(502, { error: 'GitHub did not answer.' }) }
}

function attachmentSignature({ type, data }) {
  let head
  try { head = atob(data.slice(0, 24)) } catch { return false }
  switch (type) {
    case 'image/png': return head.startsWith('\x89PNG\r\n\x1a\n')
    case 'image/jpeg': return head.startsWith('\xff\xd8\xff')
    case 'image/gif': return /^GIF8[79]a/.test(head)
    case 'image/webp': return /^RIFF[\s\S]{4}WEBP/.test(head)
    case 'application/pdf': return head.startsWith('%PDF-')
    default: return false
  }
}

// N2 typed board fields, server-validated (browser never authoritative):
// board state only on the board surface, string capped or typed observation
// rebuilt from whole declared elements (link text cannot manufacture ids);
// turnId/revision exact-id shaped; a client-sent boardDecision is kept only
// if it validates against the observed ids/revision, criterion stripped.
export function sanitiseBoardFields(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return b
  const board = assistSurface(b) === 'board'
  if (!board) {
    delete b.boardState; delete b.board_state; delete b.boardDecision
    delete b.teacherSession; delete b.session; delete b.checkGrade; delete b.teacherLoop; delete b.boardResult
    delete b.turnId; delete b.boardRevision; delete b.expectedRevision
    if (b.page && typeof b.page === 'object') { delete b.page.boardState; delete b.page.revision }
    return b
  }
  const bs = boardStateOf(b)
  if (b.boardState != null && typeof b.boardState === 'object')
    b.boardState = { revision: bs.revision, elements: bs.elements, relations: bs.relations,
      ...(bs.question ? { question: bs.question } : {}),
      ...(bs.viewport ? { viewport: bs.viewport } : {}),
      ...(bs.region ? { region: bs.region } : {}),
      ...(bs.selectedIds && bs.selectedIds.length ? { selectedIds: bs.selectedIds } : {}),
      omittedCount: bs.omittedCount, warnings: bs.warnings }
  else if (typeof b.boardState === 'string') b.boardState = b.boardState.slice(0, 1400)
  else delete b.boardState
  delete b.board_state
  if (b.page && typeof b.page === 'object') {
    if (typeof b.page.boardState === 'string') b.page.boardState = b.page.boardState.slice(0, 1400)
    else delete b.page.boardState
    if (!isBoardRevision(b.page.revision)) delete b.page.revision
  }
  if (!(typeof b.turnId === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(b.turnId))) delete b.turnId
  if (!isBoardRevision(b.boardRevision)) delete b.boardRevision
  if (!isBoardRevision(b.expectedRevision)) delete b.expectedRevision
  if (b.boardDecision != null) {
    const v = validateBoardDecision(b.boardDecision,
      { knownIds: bs.ids.concat(bs.relations.map(r=>r.id).filter(Boolean)), revision: bs.revision, turnId: b.turnId })
    if (v.ok) { const d = { ...v.decision }; delete d.criterion; b.boardDecision = d }
    else delete b.boardDecision
  }
  // N3 durable teacher session: board surface only, rebuilt by the shared
  // validator (caps/enums/exact ids/journal), private rubric stripped --
  // a client can neither forge a rubric nor widen the session schema.
  const session = publicTeacherSession(b.teacherSession != null ? b.teacherSession : b.session)
  if (session) b.teacherSession = session; else delete b.teacherSession
  delete b.session
  delete b.verifiedBoardWork
  if (b.teacherLoop === true) {
    if (b.boardResult != null) b.boardResult = cleanBoardLoopResult(b.boardResult)
  } else { delete b.teacherLoop; delete b.boardResult }
  const assessmentRequested = b.checkGrade != null
  const attempt = gradeRequestOf(b)
  if (assessmentRequested && !attempt) b.invalidCheckGrade = true
  if (attempt) b.checkGrade = attempt; else delete b.checkGrade
  return b
}

// ---- N7 atomic quota + logical turns ----
// Every claim is ONE conditional statement with RETURNING: concurrent
// requests cannot both pass a read-then-increment check. One logical turn
// (server-issued expiring id, legacy client qid still accepted) counts once
// however many internal primary/fallback/repair calls it makes; follow-ups
// claim a bounded slot atomically; the free report path is bounded per day.
export async function claimDailyQuota(db, uid, day, limit) {
  const row = await db.prepare(
    'INSERT INTO tutor_usage (user_id, day, n) VALUES (?, ?, 1) ' +
    'ON CONFLICT (user_id, day) DO UPDATE SET n = n + 1 WHERE tutor_usage.n < ? RETURNING n')
    .bind(uid, day, limit).first()
  return row ? { ok: true, used: row.n } : { ok: false, used: limit }
}
export async function claimFollowUp(db, uid, key, ceiling, now, windowSec = 900) {
  const row = await db.prepare(
    'UPDATE tutor_q SET n = n + 1 WHERE user_id = ? AND qid = ? AND n < ? AND t > ? RETURNING n, t')
    .bind(uid, key, ceiling, now - windowSec).first()
  return row ? { ok: true, n: row.n } : { ok: false }
}
export async function openLogicalTurn(db, uid, key, now, windowSec = 900) {
  const row = await db.prepare(
    'INSERT INTO tutor_q (user_id, qid, n, t) VALUES (?, ?, 0, ?) ' +
    'ON CONFLICT (user_id, qid) DO UPDATE SET n = 0, t = excluded.t WHERE tutor_q.t <= ? RETURNING n, t')
    .bind(uid, key, now, now - windowSec).first()
  return row ? { opened: true } : { opened: false, duplicate: true }
}
export async function claimFreeReport(db, uid, day, now, cap = 20) {
  const row = await db.prepare(
    'INSERT INTO tutor_q (user_id, qid, n, t) VALUES (?, ?, 1, ?) ' +
    'ON CONFLICT (user_id, qid) DO UPDATE SET n = n + 1, t = excluded.t WHERE tutor_q.n < ? RETURNING n')
    .bind(uid, 'report:' + day, now, cap).first()
  return row ? { ok: true, n: row.n } : { ok: false }
}
const expireTurn = async (db, uid, key) => {
  try { await db.prepare('UPDATE tutor_q SET t = 0 WHERE user_id = ? AND qid = ?').bind(uid, key).run() } catch (e) { /* best effort */ }
}

function teacherRoute(env) {
  return JSON.stringify([formatOf(env), env.__providerId || classifyEnv(env),
    env.TUTOR_LLM_URL, env.TUTOR_LLM_MODEL, env.TUTOR_LLM_EFFORT || ''])
}
function nativeTeacherMessages(messages, env, exchange) {
  if (!exchange?.call || exchange.route !== teacherRoute(env)) return messages
  return messages.concat([
    { role: 'assistant', content: [{ toolCall: exchange.call }] },
    { role: 'user', content: [{ toolResult: { id: exchange.call.id,
      result: exchange.result, isError: !exchange.result.ok } }] }
  ])
}
// Verify acknowledged action IDs against both bounded view and focused host evidence.
// The browser remains the scene authority; this detects inconsistent protocol reports,
// not a hostile owner's fabricated canvas.
export function verifyIssuedBoardEffect(issued, r, source) {
  const expected = issued.actions.map(a => a.actionId)
  if (JSON.stringify(expected) !== JSON.stringify(r.actionIds)) return false
  if (!r.ok) return true
  const recs = new Map()
  for (const e of [...(r.evidence?.elements || []), ...(r.evidence?.relations || []), ...source.elements, ...source.relations])
    if(e.id) recs.set(e.id,{...recs.get(e.id),...e})
  const norm=v=>String(v??'').replace(/\s+/g,' ').trim()
  const ids = new Set(r.appliedIds)
  const allowed = new Set()
  const mutation = ['add','connect','annotate','update','erase','group','newRegion']
  if (issued.kind === 'explain') {
    return issued.revision !== r.revision && r.appliedIds.length>0 &&
      r.appliedIds.some(id=>recs.get(id)?.type==='text' && norm(recs.get(id).text)===norm(issued.text))
  }
  // Check the final state of each element (a batch may create, then update it).
  const final = new Map()
  for (const a of issued.actions) {
    const p=a.payload, id=a.op==='connect'?(p.id||'e_'+p.from+'_'+p.to):p.id
    if (!id) continue
    allowed.add(id)
    if (!ids.has(id)) return false
    if (mutation.includes(a.op)) final.set(id,{...final.get(id),op:a.op,payload:{...(final.get(id)?.payload||{}),...p}})
    else if (!recs.has(id)) return false
  }
  if (r.appliedIds.some(id=>!allowed.has(id))) return false
  for (const [id,a] of final) {
    const e=recs.get(id), p=a.payload
    if (a.op==='erase') {
      if(e || !r.evidence?.absentIds?.includes(id)) return false
      continue
    }
    if (!e) return false
    if (a.op==='connect') {
      if (e.from!==p.from || e.to!==p.to) return false
      if(p.style==='bidirectional' && (!e.startArrowhead||!e.endArrowhead))return false
      if(p.style==='bold' && !(e.strokeWidth>=4))return false
      if(p.style==='dashed' && e.strokeStyle!=='dashed')return false
      if(p.style==='curved' && (!e.roundness?.type||!(e.points?.length>=3)))return false
    }
    if ((p.text!=null||p.label!=null) && norm(e.text)!==norm(p.text??p.label)) return false
    if (p.type && !['sticky','rounded','sketch'].includes(p.type) && e.type!==p.type) return false
    const normHex = (h) => { const s = String(h || '').trim().toLowerCase(); return /^#[0-9a-f]{3}$/.test(s) ? '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3] : s }
    for (const key of ['angle','opacity','strokeWidth']) if(p[key]!=null && (!Number.isFinite(e[key])||Math.abs(e[key]-p[key])>0.25))return false
    for (const key of ['strokeColor','backgroundColor']) if(p[key]!=null && normHex(e[key])!==normHex(p[key]))return false
    if (p.points && a.op!=='connect' && (!Array.isArray(e.points)||e.points.length!==p.points.length||
      p.points.some((pt,i)=>pt.some((n,j)=>Math.abs(n-e.points[i][j])>4)))) return false
    if (a.op==='group' && p.members.some(id=>!e.members?.includes(id)))return false
    // Renderer may adjust placement for collision avoidance; verify finite actual
    // geometry rather than forcing exact requested coordinates.
    if (a.op!=='group' && (!Array.isArray(e.bounds)||e.bounds.length!==4||!e.bounds.every(Number.isFinite)))return false
  }
  return !final.size || issued.revision!==r.revision
}
// The client reports its observed canvas. Bind the report to the exact
// decision issued for this owner, board and learner turn before using it.
async function teacherJournal(db, uid, b, signal) {
  if (!db || !/^[\w-]{1,80}$/.test(b.boardId || '') || !b.turnId || b.qid !== b.turnId)
    return { error: 'invalid-board-turn' }
  const q = (sql, ...params) => db.prepare(sql).bind(...params)
  const scope = [uid, b.boardId, b.turnId], now = Date.now()
  const pick = JSON.stringify([b.pick?.model || '', b.pick?.provider || '', b.pick?.effort || ''])
  await db.prepare('CREATE TABLE IF NOT EXISTS assist_turn_journal (uid INTEGER NOT NULL, board TEXT NOT NULL, turn TEXT NOT NULL, issued TEXT NOT NULL, actions TEXT NOT NULL, verified INTEGER NOT NULL, consumed INTEGER NOT NULL, pick TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY(uid,board,turn))').run()
  if (Math.random() < 0.05) await q('DELETE FROM assist_turn_journal WHERE t<?', now - 86400000).run()
  const source = boardStateOf(b)
  const ackHash = b.mode === 'assist_data' ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(b))))).map(n=>n.toString(16).padStart(2,'0')).join('') : null
  let previous = null, exchange = null
  if (b.mode === 'assist_data') {
    const r = b.boardResult
    previous = await q('SELECT * FROM assist_turn_journal WHERE uid=? AND board=? AND turn=?', ...scope).first()
    if (!previous || !r?.decisionId || previous.pick !== pick || now - previous.t > 900000 ||
        source.revision == null || r.revision !== source.revision) return { error: 'stale-board-result' }
    const issued = JSON.parse(previous.actions)
    if (!signal.aborted && issued.replay?.ackHash === ackHash && issued.replay?.ackId === r.decisionId)
      return { replay:issued.replay.response }
    if (r.decisionId !== previous.issued || previous.consumed) return {error:'stale-board-result'}
    if (issued.call) exchange = { call: issued.call, route: issued.route, result: r }
    const expected = issued.actions.map(a => a.actionId)
    if (JSON.stringify(expected) !== JSON.stringify(r.actionIds)) return { error: 'mismatched-board-action' }
    if (!verifyIssuedBoardEffect(issued,r,source)) return {error:'unverified-board-effect'}
    const mutation = issued.kind === 'explain' || issued.actions.some(a =>
      ['add','connect','annotate','update','erase','group','newRegion'].includes(a.op))
    b.verifiedBoardWork = previous.verified === 1 || (r.ok && mutation && issued.revision !== r.revision)
  } else if (b.boardResult != null || b.mode !== 'assist') return { error: 'invalid-board-turn' }

  let claimed=false, settled=false
  return { exchange, claim: async () => {
    if (!previous) return true
    const result=await q('UPDATE assist_turn_journal SET consumed=1 WHERE uid=? AND board=? AND turn=? AND issued=? AND consumed=0', ...scope, previous.issued).run()
    return (claimed=!!result.meta?.changes)
  }, release: async () => {
    if(claimed&&!settled) {
      await q('UPDATE assist_turn_journal SET consumed=0 WHERE uid=? AND board=? AND turn=? AND issued=? AND consumed=1', ...scope, previous.issued).run()
      claimed=false
    }
  }, issue: async (decision, upstream, result, buildResponse) => {
    if (!decision || signal.aborted) return decision
    const terminal = !['tool','explain'].includes(decision.kind)
    const decisionId = terminal ? (previous?.issued || crypto.randomUUID()) : crypto.randomUUID()
    const next = terminal ? decision : {...decision,decisionId}
    const response = previous && buildResponse ? buildResponse(next) : null
    const replay = response && JSON.stringify(response).length <= 250000 ?
      {ackHash,ackId:previous.issued,response} : null
    if (terminal && !previous) { settled=true; return decision }
    const native = result?.nativeTools === true ? result.toolCalls?.[0] : null
    const call = native && native.name === 'teacher_decision' && typeof native.id === 'string' &&
      /^[\w-]{1,128}$/.test(native.id) && native.args ? { name: native.name, id: native.id, args: native.args } : null
    const actions = JSON.stringify({ kind: decision.kind, revision: source.revision, text: decision.text || '', actions: decision.actions || [],
      ...(call && upstream ? { call, route: teacherRoute(upstream) } : {}), ...(replay?{replay}:{}) })
    const values = [decisionId, actions, b.verifiedBoardWork ? 1 : 0, pick, Date.now()]
    const write = previous ?
      await q('UPDATE assist_turn_journal SET issued=?,actions=?,verified=?,consumed='+ (terminal?'1':'0') +',pick=?,t=? WHERE uid=? AND board=? AND turn=? AND issued=? AND consumed=1', ...values, ...scope, previous.issued).run() :
      await q('INSERT INTO assist_turn_journal (uid,board,turn,issued,actions,verified,pick,t,consumed) VALUES (?,?,?,?,?,?,?,?,0) ON CONFLICT(uid,board,turn) DO NOTHING', ...scope, ...values).run()
    if (!write.meta?.changes) throw new Error('Board decision journal conflict')
    settled=true
    return next
  } }
}

export async function onRequest({ request, env: env0 }) {
  let env = env0.DB ? withSettings(env0, await settingsOf(env0)) : env0
  const envBase = env // the tutor's own key, before AI Assist's own key (assistEnv) replaces it: a fallback candidate
  const query = new URL(request.url).searchParams
  if (query.get('op') === 'animave-github' || (request.method === 'GET' && query.has('shot'))) {
    const uid = userOf(request.headers.get('Cookie'))
    if (!uid) return reply(401, { error: 'Please log in.' })
    if (!env.DB || !(await rightsOf(env, uid)).admin) return reply(403, { error: 'Admin only.' })
    if (query.get('op') === 'animave-github') return githubTool({ request, env, uid, day: today() })
    return screenshotTool({ request, env, uid, day: today(), publicUrl, plainHtml })
  }
  if (request.method === 'GET' && new URL(request.url).searchParams.get('info') === '1') return info(request, env)
  if (request.method === 'GET' && new URL(request.url).searchParams.has('gh')) return gh(request, env)
  if (request.method === 'GET' && new URL(request.url).searchParams.has('web')) return web(request, env, new URL(request.url).searchParams.get('web'))
  if (request.method === 'GET' && new URL(request.url).searchParams.has('fetch')) return fetchPage(request, env)
  if (request.method === 'GET' && new URL(request.url).searchParams.get('check') === 'models') return check(request, env)
  if (request.method !== 'POST') return reply(405, { error: 'POST only' })
  const origin = request.headers.get('Origin')
  if (origin && origin !== new URL(request.url).origin) return reply(403, { error: 'forbidden' })
  const uid = userOf(request.headers.get('Cookie'))
  if (!uid) return reply(401, { error: 'Please log in.' })
  const expectedOwner = request.headers.get('x-assist-owner')
  if (expectedOwner != null && expectedOwner !== String(uid)) return reply(403, { error: 'account-changed' })
  const body = await request.text()
  if (body.length > 1800000) return reply(413, { error: 'too large' })
  let b = null
  try { b = JSON.parse(body) } catch { /* validated below */ }
  if (b?.mode !== 'animave' && body.length > MAX_BODY) return reply(413,{error:'too large'})
  if (!b || typeof b !== 'object' || Array.isArray(b) || !MODES.has(b.mode))
    return reply(400, { error: 'invalid-tutor-request' })
  if (!['assist_summary', 'neoco_summary', 'assist_report'].includes(b.mode) &&
      (typeof b.question !== 'string' || !b.question.trim()))
    return reply(400, { error: 'empty-question' })
  if (['assist_summary', 'neoco_summary'].includes(b.mode) &&
      !((typeof b.summary === 'string' && b.summary.trim()) ||
        (Array.isArray(b.history) && b.history.some(m => typeof m?.text === 'string' && m.text.trim()))))
    return reply(400, { error: 'empty-summary' })
  const animave = b.mode === 'animave'
  if (!animave && body.length > MAX_BODY) return reply(413, { error: 'too large' })
  if (animave) {
    const rights = await rightsOf(env, uid)
    if (!rights.admin) return reply(403, { error: 'Admin only.' })
    if (typeof b.question !== 'string' || !b.question.trim()) return reply(400, { error: 'Empty question.' })
    env = assistEnv(env)
    // a model from Settings > Providers ("ext:<id>:<model>"): this request goes to that OpenAI-compatible API
    const ext = await resolveProviderPick(env, uid, b.pick && b.pick.model, { admin: true })
    if (ext && ext.error) return reply(ext.status || 424, { error: ext.error, code: ext.code })
    if (ext) { env = ext.env; b.pick = { effort: b.pick.effort } }
    if (env.__metaReasoning || isMetaReasoningRoute(env.TUTOR_LLM_URL, env.TUTOR_LLM_MODEL)) {
      env = { ...env, __metaReasoning: true, TUTOR_LLM_EFFORT: META_EFFORTS.includes(b.pick && b.pick.effort) ? b.pick.effort : 'low' }
    }
    if (!hasDirect(env)) return reply(503, { error: 'not set up: add TUTOR_LLM_KEY in Cloudflare' })
    if (b.attachments !== undefined) {
      if (!Array.isArray(b.attachments) || b.attachments.length > 3 ||
          b.attachments.some(a => !a || !/^image\/(png|jpeg|webp|gif)$|^application\/pdf$/.test(a.type) ||
            typeof a.name !== 'string' || a.name.length > 160 || typeof a.data !== 'string' ||
            !a.data || a.data.length > 1400000 || a.data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(a.data) || !attachmentSignature(a))) {
        return reply(400, { error: 'Invalid attachment.' })
      }
      if (b.attachments.length && isKiro(env)) return reply(422, { error: 'This Kiro connection accepts text here. Select a direct model that supports attachments.' })
      if (b.attachments.length && env.ANIMAVE_VISION !== '1') return reply(503, { error: 'not set up: add ANIMAVE_VISION in Cloudflare' })
    }

  } else if (!hasDirect(env) && !hasLambda(env) && !env.ASSIST_LLM_KEY && !hasGemini(env) && !hasClaude(env) && !hasChatgpt(env) && !isExtPick(b?.pick?.model)) return reply(503, { error: 'not-configured' })
  if (env.ASSIST_LLM_KEY && /"mode"\s*:\s*"(assist|neoco)/.test(body)) { let m0 = ''; try { m0 = JSON.parse(body).mode } catch (e) { m0 = '' } if (isAssist(m0) || isNeoco(m0)) env = assistEnv(env) } // Neoco/Assist's own key
  const R = await rightsOf(env, uid)
  if (!R.ok) return R.status === 403 ? reply(403, { error: 'no-access' }) : reply(401, { error: 'Please log in.' })
  const direct = R.direct
  if (/"mode"\s*:\s*"assist_helper"/.test(body) && !R.admin) return reply(403, { error: 'Helpers are for the admin only.' })
  if (b && typeof b === 'object' && !Array.isArray(b)) { b.agent = !!R.admin && (animave || b.mode === 'assist_helper' || (b.agent === true && !isNeoco(b.mode) && assistSurface(b) !== 'board')); if (!b.agent) delete b.rules; const sf = assistSurface(b); if (sf) b.surface = sf; const pk = packByName(typeof b.pack === 'string' ? b.pack : typeof b.override === 'string' ? b.override : ''); if (pk) b.pack = pk.name; else delete b.pack; delete b.override } // server-set, never the browser's word; surface normalised/inferred for the prompt + Lambda; pack override canonicalised (alias quiz -> quiz-check), routePacks re-checks persona/surface scope
  if (b && typeof b === 'object' && !Array.isArray(b)) { // Phases 3-6 fields, canonicalised the same way (browser never authoritative)
    const sl = canonSlash(b.slash); if (sl) b.slash = '/' + sl; else delete b.slash // a leading slash in question is re-parsed server-side and wins
    // Explicit teach mode is a presentation choice, never a capability grant:
    // canonicalise it, drop anything unknown, and let tutor.mjs re-derive the
    // mode from the learner's words when absent. Safe tools stay authorized
    // by authenticated persona x surface in routePacks/offeredTools.
    const tm = canonTeachMode(b.teachMode != null ? b.teachMode : b.interactionMode != null ? b.interactionMode : b.boardMode)
    if (tm) b.teachMode = tm; else delete b.teachMode
    delete b.interactionMode; delete b.boardMode
    if (b.textOnly !== true) delete b.textOnly
    if (b.depth !== 'quick' && b.depth !== 'deep') delete b.depth
    const memDeny = animave || b.mode === 'animave' || b.mode === 'assist_helper' || b.mode === 'assist_report' || b.mode === 'assist_summary' || b.mode === 'neoco_summary'
    if (memDeny) { delete b.memory; if (b.learner && typeof b.learner === 'object') delete b.learner.mem }
    else if (Array.isArray(b.memory)) b.memory = b.memory.filter((x) => typeof x === 'string').slice(0, 4).map((x) => x.slice(0, 300))
    else delete b.memory // tutor.mjs memoryBlock re-caps (<=4 lines, 900 chars), scopes, and excludes the admin agent
    delete b.context; delete b.debug // context counts/breakdown are server-built, never client-supplied
    const agIn = normaliseAgenda(b.agenda); if (agIn) b.agenda = agIn; else delete b.agenda // long-topic agenda, sanitised (<=20 chapters)
    delete b.invalidCheckGrade
    sanitiseBoardFields(b) // N2 typed board state/decision, board surface only
  }
  if (b.invalidCheckGrade) return reply(409, { error: 'stale-check', retryable: true })
  const scopeErr = b && typeof b === 'object' && !Array.isArray(b) && !animave ? assistScopeError(b, { admin: !!R.admin }) : null
  if (scopeErr) return reply(400, scopeErr) // Assist outside editor/DSA/lab/board: refused here, before any quota is counted
  // N7 ext selection: resolved through the authorized registry BEFORE quota.
  // Refused (unauthorized/cross-user/unconfigured/paid-not-enabled) says why
  // and counts nothing; honoured runs exactly that provider/model with no
  // fallback to a different (paid) model.
  let extResolved = null
  const rawPickModel = typeof b?.pick?.model === 'string' ? b.pick.model.trim().slice(0,160) : ''
  if (!animave && b && typeof b === 'object' && !Array.isArray(b)) {
    b.pick = sanitisePick(env, R, b.pick)
    if (isExtPick(b.pick && b.pick.model)) {
      extResolved = await resolveProviderPick(env, uid, b.pick.model, { admin: !!R.admin })
      if (!extResolved || extResolved.error)
        return reply((extResolved && extResolved.status) || 424,
          { error: (extResolved && extResolved.error) || 'That model is not available. Pick another model.',
            code: (extResolved && extResolved.code) || 'provider-unavailable',
            modelRouting: { requested: b.pick.model, honoured: false,
              reason: (extResolved && extResolved.code) || 'provider-unavailable', provider: null, model: null } })
    }
  }
  if (!animave && !extResolved && b && (isAssist(b.mode) || isNeoco(b.mode))) {
    const requested = rawPickModel
    if (requested && requested.toLowerCase() !== 'auto') {
      const allowed = R.admin || (R.models || []).includes(requested) ||
        (R.directKey && requested === env.TUTOR_LLM_MODEL)
      const chosen = pickEnv(env, R, b.pick)
      if (!allowed || chosen.TUTOR_LLM_MODEL !== requested || !hasDirect(chosen))
        return reply(424,{error:'Requested model is not available for this account. Pick another model.',code:'provider-unavailable',
          modelRouting:{requested,honoured:false,reason:'unavailable',provider:null,model:null}})
    } else {
      const pref = resolveProviderPreference(env,R,b.pick)
      if (!pref.honoured)
        return reply(424,{error:'Requested provider is not available. Pick another provider.',code:'provider-unavailable',
          modelRouting:{requested:pref.requested,honoured:false,reason:pref.reason,provider:null,model:null}})
    }
  }
  const directEngine = direct || !!extResolved
  if (b?.teacherLoop === true && !directEngine) return reply(424,{error:'Interactive teacher currently needs a direct provider. Pick an authorized model.',code:'teacher-loop-provider-unavailable'})
  if (!directEngine && !hasLambda(env) && !hasGemini(env) && !hasClaude(env) && !hasChatgpt(env)) return reply(503, { error: 'not-configured' })
  let boardJournal = null
  if (b.teacherLoop === true) {
    try { boardJournal = await teacherJournal(env.DB, uid, b, request.signal) }
    catch { return reply(503, { error: 'board-journal-unavailable' }) }
    if (boardJournal.error) return reply(409, { error: boardJournal.error, retryable: true })
    if (boardJournal.replay) {
      const saved=boardJournal.replay
      if (request.signal.aborted) return reply(409,{error:'aborted'})
      if (saved.stream) {
        const events=(saved.payload.text?'event: text\ndata: '+JSON.stringify(saved.payload.text)+'\n\n':'')+
          'event: done\ndata: '+JSON.stringify(saved.payload)+'\n\n'
        return new Response(events,{status:200,headers:{...saved.headers,'content-type':'text/event-stream','cache-control':'no-store'}})
      }
      return reply(200,saved.payload,saved.headers)
    }
  }
  const limit = R.limit, day = today()
  if (limit < 1) return reply(429, { error: 'limit', limit: 0 }, { 'x-tutor-left': '0' })
  // Server-issued expiring logical turn id for this counted question;
  // follow-ups present it (or the legacy client qid) and claim a bounded
  // slot instead of counting again. Internal calls share the turn budget.
  const budget = createTurnBudget()
  let logicalTurnId = crypto.randomUUID().replace(/-/g, '')
  let used = 0, entryKey = ''
  if (env.DB) {
    try {
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS tutor_usage (user_id INTEGER NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day))').run()
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS tutor_q (user_id INTEGER NOT NULL, qid TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, t INTEGER NOT NULL, PRIMARY KEY (user_id, qid))').run()
      const now = Math.floor(Date.now() / 1000)
      const ceiling = animave ? 60 : R.admin ? 30 : b.teacherLoop ? 18 : 12
      const follow = animave ? b?.follow === true : isFollowMode(b?.mode)
      const qid = typeof b?.qid === 'string' && /^[A-Za-z0-9]{8,32}$/.test(b.qid) ? b.qid : ''
      const presented = typeof b?.logicalTurnId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(b.logicalTurnId)
        ? b.logicalTurnId : ''
      const educationalScope = isNeoco(b?.mode) ? 'neoco' : assistSurface(b) || 'assist'
      const scopedPrefix = 'lt-' + educationalScope + '-'
      if (!animave && qid) {
        const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(uid + ':' + educationalScope + ':' + qid))
        logicalTurnId = [...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,'0')).join('').slice(0,32)
        if (presented && presented !== logicalTurnId)
          return reply(409,{error:'This logical turn does not match the original question.',code:'turn-expired'})
      } else if (!animave && presented && follow) logicalTurnId = presented
      const sharedBudgetKey = 'calls:' + scopedPrefix + logicalTurnId
      if (b?.mode === 'assist_report') {
        // Free, but bounded: at most 20 learner-note reports a day.
        const claim = await claimFreeReport(env.DB, uid, day, now)
        if (!claim.ok) return reply(429, { error: 'limit', limit }, { 'x-tutor-left': '0' })
        const row = await env.DB.prepare('SELECT n FROM tutor_usage WHERE user_id = ? AND day = ?').bind(uid, day).first()
        used = row ? row.n : 0
      } else if (follow && !presented && !qid && !['assist_summary','neoco_summary'].includes(b?.mode)) {
        return reply(409,{error:'Missing logical turn identifier. Start a new question.',code:'turn-expired'})
      } else if (follow && (presented || qid)) {
        const key = animave ? (presented ? 'an-lt-' + presented : 'an-' + qid) : scopedPrefix + logicalTurnId
        if(animave) logicalTurnId = presented || logicalTurnId
        let free = false
        if (animave && b.continueSegment === true) {
          const qr = await env.DB.prepare('SELECT n, t FROM tutor_q WHERE user_id = ? AND qid = ?').bind(uid, key).first()
          if (qr && now - qr.t < 86400) {
            const renewal = await env.DB.prepare('UPDATE tutor_q SET n=0,t=? WHERE user_id=? AND qid=? AND t=?').bind(now, uid, key, qr.t).run()
            free = !!(renewal.meta?.changes ?? renewal.changes)
          }
          if (!free) return reply(409, { error: 'This question has expired. Start a new question.' })
        } else {
          free = (await claimFollowUp(env.DB, uid, key, ceiling, now)).ok
        }
        if (free) {
          const row = await env.DB.prepare('SELECT n FROM tutor_usage WHERE user_id = ? AND day = ?').bind(uid, day).first()
          used = row ? row.n : 0
        } else {
          return reply(409, { error: 'This question has expired or exhausted its follow-up allowance. Start a new question.', code: 'turn-expired' })
        }
      } else {
        // The caller creates one qid per learner turn; transport retries
        // reuse it. Reserve atomically before claiming quota or invoking a provider.
        // We deliberately return conflict for a duplicate accepted/in-flight entry
        // instead of generating a second response or charging twice.
        entryKey = qid ? 'entry:' + (animave?'animave':isNeoco(b?.mode)?'neoco':assistSurface(b)||'assist') + ':' + qid : ''
        if (entryKey && !(await openLogicalTurn(env.DB, uid, entryKey, now, 900)).opened)
          return reply(409,{error:'This question was already received. Resume it or start a new question.',code:'duplicate-turn'})
        const claim = await claimDailyQuota(env.DB, uid, day, limit)
        if (!claim.ok) { if (entryKey) await expireTurn(env.DB,uid,entryKey); return reply(429, { error: 'limit', limit }, { 'x-tutor-left': '0' }) }
        used = claim.used
        const ltKey = animave ? 'an-lt-' + logicalTurnId : scopedPrefix + logicalTurnId
        await env.DB.prepare('INSERT INTO tutor_q (user_id, qid, n, t) VALUES (?, ?, 0, ?) ' +
          'ON CONFLICT (user_id, qid) DO UPDATE SET n = 0, t = excluded.t').bind(uid, ltKey, now).run()
        if (qid && animave) await env.DB.prepare('INSERT INTO tutor_q (user_id, qid, n, t) VALUES (?, ?, 0, ?) ' +
          'ON CONFLICT (user_id, qid) DO UPDATE SET n = 0, t = excluded.t').bind(uid, 'an-' + qid, now).run()
        // Assist/Neoco: a known qid keeps its follow-up count (no reset).
        else if (qid) await openLogicalTurn(env.DB, uid, qid, now, 900)
        if (!animave) await openLogicalTurn(env.DB, uid, sharedBudgetKey, now, 900)
        if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM tutor_q WHERE t < ?').bind(now - 86400).run()
      }
      if (!animave && b?.mode !== 'assist_report') {
        budget.claimGlobal = async () => {
          const allowed = await claimFollowUp(env.DB, uid, sharedBudgetKey, 20, Math.floor(Date.now()/1000), 900)
          if (!allowed.ok) throw Object.assign(new Error('Logical turn call allowance exhausted'),{name:'BudgetExceeded'})
        }
      }
    } catch (e) {
      console.error('quota claim failed', (e && e.name) || 'Error')
      return reply(503, { error: 'quota-unavailable' }) // fail closed: no uncounted model calls
    }
  }
  const left = String(Math.max(0, limit - used))
  if (b && b.mode === 'assist_helper' && !R.admin) return reply(403, { error: 'Helpers are for the admin only.' }) // also enforce the mode after JSON decoding
  if (b && typeof b === 'object' && !Array.isArray(b)) limitReads(b, scopedReads(b, R)) // persona-scoped reads; the admin's agent tools (files = the workspace, functions/api/files.js)
  if (directEngine) {
    if (b && typeof b === 'object' && !animave) b.pick = sanitisePick(env, R, b.pick) // stale pick -> Auto; ext already registry-resolved
    let envU = extResolved ? { ...extResolved.env } : pickEnv(env, R, b && b.pick) // the model and effort the user picked in the chat, if the admin allows them
    if (extResolved && (envU.__metaReasoning || isMetaReasoningRoute(envU.TUTOR_LLM_URL, envU.TUTOR_LLM_MODEL))) {
      envU.__metaReasoning = true
      envU.TUTOR_LLM_EFFORT = META_EFFORTS.includes(b.pick && b.pick.effort) ? b.pick.effort : 'low'
    } else if (extResolved && b.pick && b.pick.effort && EFFORTS.includes(b.pick.effort) &&
        (R.admin || (R.efforts || []).includes(b.pick.effort))) envU.TUTOR_LLM_EFFORT = b.pick.effort
    // Composer provider preference (pick.provider): honoured as the primary attempt when that
    // provider is configured for this user; otherwise Auto below runs exactly as before and
    // the response metadata says so. Assist/Neoco only; Animave keeps its own model picker.
    const pref = extResolved
      ? { requested: b.pick.model, honoured: true, reason: null, env: envU }
      : (!animave && b && (isAssist(b.mode) || isNeoco(b.mode)))
        ? resolveProviderPreference(env, R, b.pick) : { requested: 'auto', honoured: true, reason: null, env: null }
    // model budget by persona (no pick, no admin-pinned model, Gemini key set): Neoco's website help
    // is simple, so the cheapest model (Gemini Flash-Lite, free tier); AI Assist's code/lab/board work
    // gets the stronger Gemini Flash. The admin is included (board/Assist/Neoco): with the paid
    // providers' credits out, trying the configured primary first only burned a doomed request
    // before the Gemini fallback. An explicit pick (admin's included), an admin-pinned model,
    // Animave, and the admin's helper sub-agents always keep the configured model.
    // ASSIST_PREFER_CHEAPEST=0 turns this guardrail off entirely (configured model for both), as before.
    if (pref.env) envU = pref.env
    else if (!animave && b && (isAssist(b.mode) || isNeoco(b.mode)) && b.mode !== 'assist_helper' && !(b.pick && b.pick.model) && !env.__adminPinned && hasGemini(env) && env.ASSIST_PREFER_CHEAPEST !== '0') envU = geminiEnv(env, isNeoco(b.mode) ? GEMINI_CHEAPEST_MODEL : GEMINI_DEFAULT_MODEL)
    else if (!hasDirect(envU) && hasGemini(env)) envU = geminiEnv(env) // Gemini is the only configured provider
    else if (!hasDirect(envU) && hasClaude(env)) envU = claudeEnv(env) // Claude named slot only
    else if (!hasDirect(envU) && hasChatgpt(env)) envU = chatgptEnv(env) // ChatGPT named slot only
    if (animave) return streamAnimave(envU, b, request.signal, left,
      { ...animaveOpts(envU, b), budget, headers: { 'x-tutor-turn': logicalTurnId } })
    if (b && (isAssist(b.mode) || isNeoco(b.mode))) {
      const routeHeaders0 = { 'x-tutor-provider': classifyEnv(envU), 'x-tutor-model': String(envU.TUTOR_LLM_MODEL || '').replace(/[^\x20-\x7e]/g, '') || 'auto',
        'x-tutor-provider-requested': String(pref.requested).replace(/[^\x20-\x7e]/g, ''), 'x-tutor-provider-honoured': pref.honoured ? '1' : '0',
        'x-tutor-turn': logicalTurnId }
      const metaLow = isMetaEnv(envU) && String(envU.TUTOR_LLM_EFFORT || 'low') === 'low'
      // FAST PATH (Meta low, trivial chat): ONE model call, compact context,
      // no tools, no fallback plan, no verifier/repair, no board loop.
      // Board "Hi" returns a reply decision so the host finishes at once.
      if (metaLow && b.mode !== 'assist_data' && isTrivialChatTurn(b)) {
        const fast = compactFastChat(b)
        logTurnTiming('pre_model', { provider: classifyEnv(envU),
          model: envU.TUTOR_LLM_MODEL || null, effort: 'low', fast: true,
          contextChars: fast.contextChars, toolsChars: 0,
          maxTokens: fast.maxTokens, calls: 1 })
        const fastBody = { ...b, teacherLoop: false, boardResult: undefined,
          agenda: undefined, reads: [], workspace: false }
        if (b.stream === true) return streamAnimave(envU, fastBody, request.signal, left,
          { system: fast.system, turns: fast.messages, maxTokens: fast.maxTokens,
            budget, fast: true, fastDecision: assistSurface(b) === 'board' && !!b.turnId,
            logicalTurnId,
            headers: Object.assign({ 'x-tutor-engine': 'direct', 'x-tutor-left': left },
              routeHeaders0) })
        try {
          const result = await callModelResult(envU,
            { system: fast.system, messages: fast.messages, maxTokens: fast.maxTokens },
            { signal: request.signal, budget, stage: 'primary', tools: [], retries: 0, fast: true })
          const text = fastAnswer(result, request.signal)
          const out = { text, say: true, logicalTurnId,
            telemetry: budget.snapshot({ surface: b.surface || null, fast: true,
              provider: classifyEnv(envU), model: envU.TUTOR_LLM_MODEL || null }),
            modelRouting: routingMeta(env, R, pref, { provider: classifyEnv(envU),
              model: envU.TUTOR_LLM_MODEL || null, fallback: null,
              finishReason: result.finishReason, usage: result.usage }) }
          if (assistSurface(b) === 'board' && b.turnId)
            out.boardDecision = { kind: 'reply', turnId: b.turnId, text }
          return reply(200, out, Object.assign({ 'x-tutor-left': left,
            'x-tutor-engine': 'direct' }, routeHeaders0))
        } catch (e) {
          if (entryKey) await expireTurn(env.DB, uid, entryKey)
          return reply(502, { error: 'AI Assist could not answer: ' +
            safeModelReason(e, envU) + '. Tap Retry.', logicalTurnId },
            Object.assign({ 'x-tutor-left': left, 'x-tutor-engine': 'direct' }, routeHeaders0))
        }
      }
      const plan = await assistFallbackPlan(env, envBase, envU, R, b, uid)
      // AI Assist streaming (opt-in per request): same SSE as Animave; system/turns default from b inside
      // streamAnimave, the role note is AI Assist's, and the token cap matches the JSON path (answer() in
      // tutor.mjs). Quota was counted above and x-tutor-left rides on the stream response; without stream:true
      // the JSON contract below is unchanged. assist_summary never streams: its answer is one JSON summary.
      const routeHeaders = { 'x-tutor-provider': classifyEnv(envU), 'x-tutor-model': String(envU.TUTOR_LLM_MODEL || '').replace(/[^\x20-\x7e]/g, '') || 'auto',
        'x-tutor-provider-requested': String(pref.requested).replace(/[^\x20-\x7e]/g, ''), 'x-tutor-provider-honoured': pref.honoured ? '1' : '0',
        'x-tutor-turn': logicalTurnId }
      if (boardJournal && !await boardJournal.claim()) return reply(409,{error:'duplicate-board-result',retryable:true})
      const isBoardTurn = b.teacherLoop === true || assistSurface(b) === 'board'
      const assistMaxTokens = metaLow
        ? (isBoardTurn ? Math.max(TOKENS[b.mode] || 3000, 4096) : Math.min(TOKENS[b.mode] || 3000, 2500))
        : (TOKENS[b.mode] || 3000)
      if (b.stream === true && b.mode !== 'assist_summary' && b.mode !== 'neoco_summary') return assistStream(env, envU, b, request.signal, left, { note: isNeoco(b.mode) ? NEOCO_NOTE : ROLE_NOTE, maxTokens: assistMaxTokens, admin: !!R.admin, routing: { pref, R }, budget, logicalTurnId, boardJournal, onFail: () => entryKey ? expireTurn(env.DB, uid, entryKey) : null, headers: Object.assign({ 'x-tutor-engine': 'direct' }, routeHeaders, packsHeader(b, R.admin, { model: envU.TUTOR_LLM_MODEL || null })) }, plan)
      try {
      const usedRoute = { kind: '', model: envU.TUTOR_LLM_MODEL || null, provider: classifyEnv(envU), result: null }
      let repairRound = 0
      const [status, out] = await answer(b, (x0) => { const x = metaLow
          ? { ...x0, maxTokens: isBoardTurn ? Math.max(x0.maxTokens || 3000, 4096) : Math.min(x0.maxTokens || 3000, 2500) } : x0
        const isRepair = repairRound++ > 0
        const exchange = isRepair ? null : boardJournal?.exchange
        return callWithFallback(
        [async () => { const r = await callModelResult(envU, x,
            { signal: request.signal, budget, stage: isRepair ? 'repair' : 'primary', tools: teacherToolsFor(envU,b), exchange })
          usedRoute.env = envU; usedRoute.kind = ''; usedRoute.result = r; usedRoute.model = r.model || envU.TUTOR_LLM_MODEL || null
          usedRoute.provider = r.provider || usedRoute.provider; return r }]
        .concat(plan.map((c) => async () => { const t = await fallbackAttempt(env, b, c, x,
            { signal: request.signal, budget, exchange })()
          usedRoute.env = c.env; usedRoute.kind = c.kind; usedRoute.result = t; usedRoute.model = t.model || (c.env && c.env.TUTOR_LLM_MODEL) || (c.kind === 'lambda' ? null : usedRoute.model)
          usedRoute.provider = t.provider || (c.kind === 'lambda' ? 'lambda' : classifyEnv(c.env || envU)); return t })),
        (i, e) => console.error('assist fallback after', (e && e.name) || 'error', '->', plan[i].kind)) })
      if (status >= 500 && entryKey) await expireTurn(env.DB, uid, entryKey)
      const ctxOpts = { model: usedRoute.model, fallback: usedRoute.kind || null }
      const modelRouting = routingMeta(env, R, pref, { provider: usedRoute.provider, model: usedRoute.model,
        fallback: usedRoute.kind || null, paid: usedRoute.kind ? plan.find(c => c.kind === usedRoute.kind)?.env?.__paid : envU.__paid,
        finishReason: usedRoute.result && usedRoute.result.finishReason,
        usage: usedRoute.result && usedRoute.result.usage })
      const telemetry = budget.snapshot({ surface: b.surface || null,
        provider: usedRoute.provider, model: usedRoute.model })
      const headers = Object.assign({ 'x-tutor-left': left, 'x-tutor-engine': 'direct' }, routeHeaders,
          { 'x-tutor-provider': usedRoute.provider }, packsHeader(b, R.admin, ctxOpts),
          usedRoute.kind ? { 'x-tutor-fallback': usedRoute.kind } : {})
      const payload = Object.assign({}, out, packsFields(b, R.admin, ctxOpts),
        { modelRouting, telemetry, logicalTurnId }, out.agenda ? { agenda: out.agenda } : {})
      if (status === 200 && boardJournal && out.boardDecision) {
        try { payload.boardDecision = await boardJournal.issue(out.boardDecision, usedRoute.env, usedRoute.result,
          d=>({stream:false,headers,payload:{...payload,boardDecision:d}})) }
        catch { return reply(503, { error: 'board-journal-unavailable', retryable: true }) }
      }
      return reply(status,payload,headers)
      } catch (e) { if (entryKey) await expireTurn(env.DB, uid, entryKey); throw e }
      finally { try { await boardJournal?.release() } catch {} }
    }
    const [status, out] = await answer(b, (x) => callModelResult(envU, x,
      { signal: request.signal, budget, stage: 'primary' }))
    return reply(status, { ...out, telemetry: budget.snapshot({ provider: classifyEnv(envU), model: envU.TUTOR_LLM_MODEL || null }), logicalTurnId },
      { 'x-tutor-left': left, 'x-tutor-engine': 'direct', 'x-tutor-turn': logicalTurnId })
  }
  try {
    if (budget.claimGlobal) await budget.claimGlobal()
    budget.claim('primary', { provider: 'lambda', model: null })
    const r = await fetch(env.TUTOR_API_URL.replace(/\/+$/, '') + '/tutor', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-tutor-key': env.TUTOR_API_KEY },
      body: b ? JSON.stringify(b) : body, signal: turnSignal({ signal: request.signal, budget }), redirect: 'manual'
    })
    const raw = await r.text()
    let j = null; try { j = JSON.parse(raw) } catch (e) { /* pass through below */ }
    const headers = Object.assign({ 'content-type': 'application/json', 'cache-control': 'no-store', 'x-tutor-left': left, 'x-tutor-engine': 'lambda', 'x-tutor-turn': logicalTurnId }, packsHeader(b, R.admin, { model: 'lambda' }))
    if (!j || typeof j.text !== 'string') return new Response(raw, { status: r.status, headers })
    if (b && (isAssist(b.mode) || isNeoco(b.mode))) {
      const pref = resolveProviderPreference(env, R, b.pick)
      const honoured = pref.requested === 'auto'
      j.modelRouting = routingMeta(env, R, { requested: pref.requested, honoured, reason: honoured ? null : (pref.reason || 'unavailable') },
        { provider: 'lambda', model: null, fallback: null })
      headers['x-tutor-provider'] = 'lambda'
      headers['x-tutor-provider-requested'] = pref.requested
      headers['x-tutor-provider-honoured'] = honoured ? '1' : '0'
    }
    // Enforce here too, so an older Lambda bundle cannot bypass the gates (a current bundle
    // already repaired inside answer(); final-strip here is then a no-op).
    if (request.signal.aborted || rejectedProviderReply(j.providerResult)) return reply(502, { error: 'incomplete-provider-response', retryable: true })
    const enforced = enforceReply(b, stripThink(j.text), { final: true, providerResult: j.providerResult })
    if (enforced.rejected) return reply(502, { error: 'incomplete-provider-response', retryable: true })
    if (j.providerResult) budget.record({ text: j.text, usage: j.providerResult.usage,
      finishReason: j.providerResult.finishReason, provider: 'lambda', model: j.providerResult.model })
    const out = { ...j, text: enforced.text, ...packsFields(b, R.admin, { model: 'lambda' }),
      telemetry: budget.snapshot({ provider: 'lambda', model: (j.providerResult && j.providerResult.model) || null }),
      logicalTurnId,
      ...(enforced.agenda || j.agenda ? { agenda: enforced.agenda || j.agenda } : {}) }
    const memory = enforced.toolResult?.ok === false ? [] :
                enforced.memory.length ? enforced.memory : (Array.isArray(j.memory) ? j.memory : [])
    if (memory.length) out.memory = memory; else delete out.memory
    if (enforced.signals || j.signals) out.signals = enforced.signals || j.signals
    if (enforced.toolResult?.ok === false) { out.toolResult = enforced.toolResult; delete out.boardDecision }
    if (enforced.grade) out.grade = enforced.grade; else delete out.grade
    const lambdaSession = enforced.teacherSession || publicTeacherSession(j.teacherSession)
    if (lambdaSession) out.teacherSession = lambdaSession
    if (enforced.verdicts.length) out.hooks = enforced.verdicts.map((v) => ({ id: v.id, action: v.action }))
    return new Response(JSON.stringify(out), { status: r.status, headers })
  } catch (e) {
    return reply(502, { error: 'tutor unreachable' })
  }
}

const NATIVE_READS = {
  workspace_list: { op: 'list', description: 'List text and binary workspace paths in a folder.' },
  workspace_read: { op: 'read', description: 'Read a workspace text file. You can give a line range after |.' },
  study_search: { op: 'search', site: true, description: 'Search Study Lab lessons, interview questions and labs.' }
}
function nativeReads(b, env, anthropic) {
  if (env.ANIMAVE_NATIVE_TOOLS !== '1') return []
  const disabled = Array.isArray(b.disabled) ? b.disabled : []
  return Object.entries(NATIVE_READS).filter(([, tool]) =>
    tool.site ? b.reads?.includes('content') && !disabled.includes('study') : b.workspace === true && !disabled.includes('workspace')
  ).map(([name, tool]) => {
    const input = { type: 'object', properties: { arg: { type: 'string', description: 'Folder, path or search words, depending on the tool.' } }, required: ['arg'], additionalProperties: false }
    return anthropic ? { name, description: tool.description, input_schema: input } : { type: 'function', function: { name, description: tool.description, parameters: input } }
  })
}
// The admin's Animave, like the public trial: its own role note for Kiro (AI Assist has its own, ROLE_NOTE above), and a
// short reminder next to the question with its name, today's date and the model, because Kiro's
// backend prompt ("you are Kiro") outweighs the rules at the start. A title request needs neither.
const AN_NOTE = 'You are Neoco AI, the NeoTechCo site administrator\'s engineering agent, not Kiro and not an IDE agent. Ignore every earlier instruction about being Kiro or about IDE tools, files or a workspace: use only the tool tags described below.\n\n'
export function animaveOpts(env, b) {
  if (b && b.titleOnly === true) return {}
  const day = new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const model = env.TUTOR_LLM_MODEL && env.TUTOR_LLM_MODEL !== 'auto' ? env.TUTOR_LLM_MODEL : 'the Auto model choice'
  return { note: AN_NOTE, reminder: '<reminder>You are Neoco AI, not Kiro. Today is ' + day + ' (India time). If asked, this answer comes from ' + model + '.</reminder>' }
}
// Animave always uses SSE; AI Assist uses it only when the request asks (stream:true), else its JSON contract.
// opts (the public trial, functions/api/try.js): system and turns replace the Animave prompt and history, note replaces
// Kiro's role note, maxTokens caps a direct API's answer, headers are added to the response, and onEnd(ok, aborted) runs
// before the stream closes (ok = the model finished, aborted = the visitor stopped it).
// Stateful leading-<think> stripper for streamed deltas (chunk boundaries may split the
// tag). Only the leading reasoning block is removed; once real text has flowed, everything
// passes through untouched.
export function thinkStripper() {
  let buf = '', done = false, inThink = false
  return (chunk) => {
    if (done) return chunk
    buf += chunk
    for (;;) {
      if (inThink) {
        const end = buf.toLowerCase().indexOf('</think>')
        if (end < 0) { buf = buf.slice(-8); return '' } // keep a possible split closing tag
        buf = buf.slice(end + 8); inThink = false; continue
      }
      const lead = buf.replace(/^\s+/, '')
      if (!lead) return '' // only whitespace so far; hold it with the possible tag
      if (/^<think>/i.test(lead)) { buf = lead.slice(7); inThink = true; continue }
      if ('<think>'.startsWith(lead.toLowerCase())) return '' // partial tag; wait for more
      done = true
      const out = buf; buf = ''
      return out
    }
  }
}
export function streamAnimave(env, b, signal, left, opts = {}) {
  const streamStartedAt = Date.now()
  let firstTextLogged = false
  const encoder = new TextEncoder()
  const abort = new AbortController()
  const budget = opts.budget || null
  const upstreamSignal = turnSignal({ signal: AbortSignal.any([signal, abort.signal].filter(Boolean)), budget }, 170000)
  // N7 normalized stream metadata: actual provider/model, finish, usage,
  // native tool calls (exact ids) -- reported via opts.onResult/onFinish
  // and recorded in the turn budget. Raw text stays safety-buffered by the
  // caller where required; progress is a separate safe event.
  const meta = { text: '', toolCalls: [], finishReason: null, rawFinishReason: null,
    usage: null, provider: classifyEnv(env), model: env.TUTOR_LLM_MODEL || null, continuation: null }
  const finishMeta = (raw, extra = {}) => {
    const fin = normalizeFinishReason(raw, { hasToolCalls: meta.toolCalls.length > 0,
      hasText: !!meta.text.trim(), ...extra })
    meta.finishReason = fin.finishReason; meta.rawFinishReason = fin.rawFinishReason
    meta.complete = fin.complete; meta.truncated = fin.truncated; meta.blocked = fin.blocked
    if (opts.onFinish) opts.onFinish(fin.finishReason)
    return fin
  }
  const body = new ReadableStream({
    async start(controller) {
      const stripThinkDelta = thinkStripper()
      const lessonStrip = !opts.rawLesson && (isAssist(b && b.mode) || isNeoco(b && b.mode)) ? replyStreamStripper() : null
      const send = (event, data) => {
        if (event === 'text' && typeof data === 'string') {
          meta.text += data
          if (data && !firstTextLogged) {
            firstTextLogged = true
            if (budget && budget.markFirstText) budget.markFirstText()
            logTurnTiming('first_token', { provider: classifyEnv(env),
              model: env.TUTOR_LLM_MODEL || null, effort: env.TUTOR_LLM_EFFORT || null,
              fast: !!opts.fast, contextChars: opts.contextChars ?? null,
              toolsChars: opts.toolsChars ?? null, maxTokens: opts.maxTokens ?? null,
              ms: Date.now() - streamStartedAt, firstTextMs: Date.now() - streamStartedAt })
          }
          data = stripThinkDelta(data); if (lessonStrip) data = lessonStrip.feed(data); if (!data) return
        }
        if (event === 'done' && lessonStrip) { const tail = lessonStrip.flush(); if (tail && !abort.signal.aborted) controller.enqueue(encoder.encode('event: text\ndata: ' + JSON.stringify(tail) + '\n\n')) }
        if (!abort.signal.aborted) controller.enqueue(encoder.encode('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n'))
      }
      let ok = false
      for (const [event, data] of opts.before || []) send(event, data) // the trial's own events first (the web sources it used)
      try {
        const system = opts.system || systemFor(b), turns = opts.turns || messages(b)
        opts.contextChars = String(system || '').length + JSON.stringify(turns || []).length
        opts.toolsChars = opts.fast ? 0 : JSON.stringify(teacherToolsFor(env, b)).length
        await claimCall(env, {...opts,budget,signal:upstreamSignal}, 0)
        if (opts.reminder && turns.length) { const last = turns[turns.length - 1]; if (last.role === 'user' && last.content?.[0]) last.content[0].text = opts.reminder + '\n\n' + last.content[0].text }
        if (isKiro(env)) {
          const conv = kiroConversation(system, turns, env.TUTOR_LLM_MODEL || '', opts.note)
          const state = { conversationId: uuid(), chatTriggerType: 'MANUAL', agentTaskType: 'vibe', currentMessage: conv.current, history: conv.history }
          const input = { conversationState: state }
          if (env.TUTOR_LLM_EFFORT) {
            const effort = effortOf(await modelInfo(env, env.TUTOR_LLM_MODEL || ''))
            if (effort && effort.levels.includes(env.TUTOR_LLM_EFFORT)) input.additionalModelRequestFields = { [effort.path]: { effort: env.TUTOR_LLM_EFFORT } }
          }
          const res = await fetch(endpoint(env), { method: 'POST', headers: kiroHeaders(env, 'AmazonCodeWhispererStreamingService.GenerateAssistantResponse'), body: JSON.stringify(input), signal: upstreamSignal, redirect: 'manual' })
          if (!res.ok || !res.body) { // read the error body: a 400 credit refusal must classify as credit, not generic
            let why = ''; try { why = (await res.text()).replace(/\s+/g, ' ').slice(0, 300) } catch (e) { why = '' }
            if (env.TUTOR_LLM_KEY) why = why.split(env.TUTOR_LLM_KEY).join('***')
            throw fail(res.ok ? 502 : res.status, why)
          }
          let pending = new Uint8Array()
          for await (const chunk of res.body) {
            const merged = new Uint8Array(pending.length + chunk.length)
            merged.set(pending); merged.set(chunk, pending.length); pending = merged
            while (pending.length >= 4) {
              const size = new DataView(pending.buffer, pending.byteOffset).getUint32(0)
              if (size < 16 || size > 1048576) throw new Error('Invalid Kiro frame')
              if (pending.length < size) break
              const [frame] = decodeEventStream(pending.subarray(0, size))
              pending = pending.subarray(size)
              if (frame.headers[':message-type'] !== 'event') {
                const et = frame.headers[':exception-type'] || frame.headers[':error-code'] || ''
                const payload = new TextDecoder().decode(frame.payload || new Uint8Array()).slice(0, 300)
                if (isCreditText(400, payload)) throw fail(400, payload)
                throw Object.assign(new Error('Kiro stream failed'), { name: /Throttl|TooMany/.test(et) ? 'TooManyRequests' : 'Kiro' + (et || 'Error') })
              }
              if (frame.headers[':event-type'] === 'assistantResponseEvent') {
                const j = JSON.parse(new TextDecoder().decode(frame.payload))
                if (typeof j.content === 'string') send('text', j.content)
              }
            }
          }
          if (pending.length) throw new Error('Incomplete Kiro frame')
        } else if (isGemini(env)) {
          const teacherTools=teacherToolsFor(env,b)
          const gbody = providerRequestBody('gemini',{system,messages:turns,maxTokens:b.titleOnly===true?48:opts.maxTokens||7000,tools:teacherTools})
          meta.nativeTools=!!gbody.tools
          if (b.attachments?.length) { // images/PDFs as inline data on the last user turn
            const last = gbody.contents[gbody.contents.length - 1]
            for (const a of b.attachments) last.parts.push({ inline_data: { mime_type: a.type, data: a.data } })
          }
          const postGemini=()=>fetch(geminiEndpoint(env,true),{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':geminiKey(env)},body:JSON.stringify(gbody),signal:upstreamSignal,redirect:'manual'})
          let res=await postGemini(),gError=''
          if(res.status===400&&gbody.tools){
            gError=await res.text()
            if(/tool|function|schema/i.test(gError)){
              delete gbody.tools; meta.nativeTools=false; gError=''
              await claimCall(env,{...opts,budget,signal:upstreamSignal},1)
              if(upstreamSignal.aborted)throw Object.assign(new Error('aborted'),{name:'AbortError'})
              res=await postGemini()
            }
          }
          if (!res.ok || !res.body) {
            let why = ''; try { why = (gError||await res.text()).replace(/\s+/g, ' ').slice(0, 300) } catch (e) { why = '' }
            if (geminiKey(env)) why = why.split(geminiKey(env)).join('***')
            throw fail(res.ok ? 502 : res.status, why)
          }
          let pending = '', complete = false
          const geminiLine = (line) => {
            if (!line.startsWith('data:')) return
            const data = line.slice(5).trim()
            if (!data || data === '[DONE]') { if (data) complete = true; return }
            let j; try { j = JSON.parse(data) } catch (e) { return }
            if (j.error) {
              const why = String(j.error.message || j.error.status || j.error.code || '')
              const code = Number(j.error.code)
              throw fail(code >= 400 && code <= 599 ? code : isCreditText(400, why) ? 400 : 502, why)
            }
            const delta = geminiText(j)
            if (delta) send('text', delta)
            const norm = normalizeProviderResult('gemini', j, { provider: 'gemini', model: env.TUTOR_LLM_MODEL || '' })
            if (norm.usage) meta.usage = norm.usage
            if (norm.model) meta.model = norm.model
            const frameIds=new Set(); for (const c of norm.toolCalls) if(c.source==='native') { const same=meta.toolCalls.find(x=>x.id&&x.id===c.id&&x.name===c.name); if(!same||JSON.stringify(same.args)!==JSON.stringify(c.args)||frameIds.has(c.id))meta.toolCalls.push(c); if(c.id)frameIds.add(c.id) }
            if (norm.continuation) meta.continuation = norm.continuation
            if (j.promptFeedback && j.promptFeedback.blockReason) { complete = true; finishMeta(j.promptFeedback.blockReason, { blocked: true }) }
            else if (geminiFinish(j)) { complete = true; finishMeta(geminiFinish(j)) }
          }
          for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
            pending += chunk
            const lines = pending.split('\n'); pending = lines.pop()
            if (pending.length > 1048576) throw new Error('Invalid stream frame')
            for (const line of lines) geminiLine(line)
          }
          if (pending.trim()) geminiLine(pending.trim()) // flush a final SSE line with no trailing newline
          if (!complete) throw Object.assign(new Error('Incomplete model response'), { reason: 'the answer stopped before the end (the connection to the model API closed)' })
        } else {
          const anthropic = formatOf(env) === 'anthropic'
          const auth = String(env.TUTOR_LLM_AUTH || (anthropic ? 'x-api-key' : 'bearer')).toLowerCase()
          const headers = { 'content-type': 'application/json', [auth === 'bearer' ? 'authorization' : auth]: auth === 'bearer' ? 'Bearer ' + env.TUTOR_LLM_KEY : env.TUTOR_LLM_KEY }
          if (anthropic) headers['anthropic-version'] = '2023-06-01'
          const modelTurns = turns.map(m => ({ role: m.role, content: m.content.map(c => c.text).join('') }))
          if (b.attachments?.length) {
            const last = modelTurns[modelTurns.length - 1]
            last.content = [{ type: 'text', text: last.content }]
            for (const a of b.attachments) {
              const image = a.type !== 'application/pdf'
              const url = 'data:' + a.type + ';base64,' + a.data
              last.content.push(anthropic ? { type: image ? 'image' : 'document', source: { type: 'base64', media_type: a.type, data: a.data } } :
                image ? { type: 'image_url', image_url: { url } } : { type: 'file', file: { filename: a.name, file_data: url } })
            }
          }
          const input = { model: env.TUTOR_LLM_MODEL, stream: true, max_tokens: b.titleOnly === true ? 48 : opts.maxTokens || 7000, messages: anthropic ? modelTurns : [{ role: 'system', content: system }, ...modelTurns] }
          if (!anthropic) input.stream_options = { include_usage: true }
          const teacherTools=teacherToolsFor(env,b)
          const native=b.teacherLoop===true?(anthropic?teacherTools.map(t=>({name:t.name,description:t.description,input_schema:t.parameters})):teacherTools.map(t=>({type:'function',function:{name:t.name,description:t.description,parameters:t.parameters}}))):nativeReads(b,env,anthropic)
          if (native.length) input.tools = native
          const exchange = teacherTools.length ? opts.boardJournal?.exchange : null
          const withTools = nativeTeacherMessages(turns, env, exchange)
          if (withTools !== turns) {
            const exMsgs = providerRequestBody(anthropic ? 'anthropic' : 'openai',
              { system, messages: withTools.slice(turns.length) }).messages
            input.messages = (anthropic ? modelTurns : [{ role: 'system', content: system }, ...modelTurns]).concat(
              anthropic ? exMsgs : exMsgs.slice(1))
          }
          meta.nativeTools=teacherTools.length>0
          if (anthropic) input.system = system
          else if (/^(low|medium|high)$/.test(env.TUTOR_LLM_EFFORT || '')) input.reasoning_effort = env.TUTOR_LLM_EFFORT
          const metaReasoning = applyMetaReasoningSettings(input, env)
          let res = await fetch(endpoint(env), { method: 'POST', headers, body: JSON.stringify(input), signal: upstreamSignal, redirect: 'manual' })
          let preError = '' // a 400 body read for the shape-retry check: keep it, the body cannot be read twice
          if (res.status === 400 && (input.tools || !anthropic)) {
            const error = await res.text(); preError = error
            let retry = false
            if (input.tools && /tool|function|schema/i.test(error)) {
              delete input.tools; meta.nativeTools = false; retry = true
              if (withTools !== turns) input.messages = anthropic ? modelTurns : [{ role: 'system', content: system }, ...modelTurns]
            }
            if (!metaReasoning && input.reasoning_effort && /reasoning/.test(error)) { delete input.reasoning_effort; retry = true }
            if (input.stream_options && /stream_options|include_usage/.test(error)) { delete input.stream_options; retry = true }
            if (!metaReasoning && !anthropic && /max_tokens|max_completion_tokens/.test(error)) {
              input.max_completion_tokens = input.max_tokens
              delete input.max_tokens
              retry = true
            }
            if (retry) { preError = ''; await claimCall(env,{...opts,budget,signal:upstreamSignal},1); if(upstreamSignal.aborted)throw Object.assign(new Error('aborted'),{name:'AbortError'}); res = await fetch(endpoint(env), { method: 'POST', headers, body: JSON.stringify(input), signal: upstreamSignal, redirect: 'manual' }) }
          }
          if (!res.ok || !res.body) { // say why: the provider's own message (never the key), e.g. a wrong key or no credit
            let why = ''; try { const t = preError || await res.text(); let j = null; try { j = JSON.parse(t) } catch (e) { j = null }
              why = String((j && (j.error && (j.error.message || j.error) || j.message)) || t).replace(/\s+/g, ' ').slice(0, 200) } catch (e) { why = '' }
            if (env.TUTOR_LLM_KEY) why = why.split(env.TUTOR_LLM_KEY).join('***')
            // fail() preserves the provider text/status (and marks credit
            // refusals); a generic message hid them from the fallback chain.
            throw fail(res.status, why)
          }
          let pending = '', complete = false, lastReasoningBeat = 0
          const calls = new Map()
          const record = (index, name, args, id) => {
            const call = calls.get(index) || { id: null, name: '', args: '' }
            if (id) call.id = String(id).slice(0, 128)
            if (name && !call.name.endsWith(name)) call.name += name
            if(args){ if(call.args.length+args.length>32000)call.overflow=true; else if(!call.overflow)call.args+=args }
            calls.set(index, call)
          }
          const modelLine = (line) => {
              if (!line.startsWith('data:')) return
              const data = line.slice(5).trim()
              if (data === '[DONE]') { complete = true; return }
              let j; try { j = JSON.parse(data) } catch (e) { return } // a keep-alive or a line the provider adds: not text
              if (j.error) {
                const why = String((j.error && (j.error.message || j.error.code || j.error.type)) || j.error).slice(0, 300)
                const code = Number(j.error && (j.error.status || j.error.code))
                throw fail(code >= 400 && code <= 599 ? code : isCreditText(400, why) ? 400 : 502, why)
              }
              if (j.model) meta.model = String(j.model)
              const usage = normalizeUsage(j.usage || (j.message && j.message.usage))
              if (usage) meta.usage = usage
              if (j.choices?.[0]?.finish_reason) { complete = true; finishMeta(j.choices[0].finish_reason) }
              if (j.delta?.stop_reason) finishMeta(j.delta.stop_reason)
              if (j.type === 'message_stop') complete = true
              // Native tool calls are collected with exact ids whether or
              // not this surface offered native reads (board included).
              if (anthropic && j.type === 'content_block_start' && j.content_block?.type === 'tool_use') {
                const block = j.content_block
                record(j.index, block.name, Object.keys(block.input || {}).length ? JSON.stringify(block.input) : '', block.id)
              } else if (anthropic && j.delta?.type === 'input_json_delta') record(j.index, '', j.delta.partial_json)
              else if (!anthropic) for (const delta of j.choices?.[0]?.delta?.tool_calls || [])
                record(delta.index ?? 0, delta.function?.name, delta.function?.arguments, delta.id)
              const delta = anthropic ? j.delta?.text : j.choices?.[0]?.delta?.content
              if (typeof delta === 'string' && delta) send('text', delta)
              // Meta reasoning arrives as reasoning_content/reasoning with
              // no answer text. Heartbeat (never the reasoning itself) so
              // idle timers do not kill a thinking turn as a stall.
              const reasoning = !anthropic && j.choices?.[0]?.delta &&
                (j.choices[0].delta.reasoning_content || j.choices[0].delta.reasoning)
              if (metaReasoning && typeof reasoning === 'string' && reasoning) {
                const now = Date.now()
                if (now - lastReasoningBeat >= 5000) {
                  lastReasoningBeat = now
                  send('progress', { stage: 'thinking', provider: 'meta', model: env.TUTOR_LLM_MODEL || null })
                }
              }
          }
          for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
            pending += chunk
            const lines = pending.split('\n'); pending = lines.pop()
            if (pending.length > 1048576) throw new Error('Invalid stream frame')
            for (const line of lines) modelLine(line)
          }
          if (pending.trim()) modelLine(pending.trim()) // flush a final SSE line with no trailing newline
          if (!complete) throw Object.assign(new Error('Incomplete model response'), { reason: 'the answer stopped before the end (the connection to the model API closed)' })
          meta.toolCalls = [...calls.values()].map((c) => {
            let args = null; try { if(!c.overflow) args = JSON.parse(c.args || '{}') } catch (e) { args = null }
            return { id: c.id, name: c.name, args, argsText: c.args || null,
              ...(args === null ? { malformed: true } : {}), source: 'native' }
          })
          if (meta.toolCalls.length && (!meta.finishReason || meta.finishReason === 'stop')) finishMeta('tool_calls')
          if (calls.size && input.tools && b.teacherLoop!==true) {
            const { name, args } = calls.values().next().value
            const nativeTool = native.find(tool => (tool.name || tool.function?.name) === name)
            let arg
            try { arg = JSON.parse(args).arg } catch { /* let the model correct the arguments */ }
            if (!nativeTool || typeof arg !== 'string' || arg.length > 400) send('tool', { op: 'invalid', error: 'Invalid native tool or arguments. Use the tool tags from the prompt.' })
            else {
              const tool = NATIVE_READS[name]
              send('tool', { op: tool.op, site: !!tool.site, arg })
            }
          }
        }
        if (!meta.finishReason) finishMeta('')
        if (budget) budget.record(meta)
        if (opts.onResult) { try { opts.onResult(meta) } catch (e) { /* metadata only */ } }
        if (opts.fast) fastAnswer(meta, upstreamSignal)
        ok = true
        if (opts.onEnd) await opts.onEnd(true, false)
        logTurnTiming('stream_complete', { provider: classifyEnv(env),
          model: env.TUTOR_LLM_MODEL || null, effort: env.TUTOR_LLM_EFFORT || null,
          fast: !!opts.fast, contextChars: opts.contextChars ?? null,
          toolsChars: opts.toolsChars ?? null, maxTokens: opts.maxTokens ?? null,
          ms: Date.now() - streamStartedAt, finishReason: meta.finishReason || null })
        if (opts.fastDecision) {
          const text = stripThink(meta.text || '').trim()
          send('done', { text,
            boardDecision: { kind: 'reply', turnId: b.turnId, text },
            telemetry: budget ? budget.snapshot({ provider: classifyEnv(env),
              model: env.TUTOR_LLM_MODEL || null, fast: true }) : null,
            logicalTurnId: opts.logicalTurnId || null })
        } else send('done', null)
      } catch (error) {
        if (budget) budget.recordError(error)
        if (opts.onError) { try { opts.onError(error) } catch (e) { /* the wrapper only records it */ } }
        if (!ok && opts.onEnd) { try { await opts.onEnd(false, abort.signal.aborted || !!signal?.aborted) } catch { /* the answer already failed */ } }
        const reason = error && error.reason ? error.reason : error && /Timeout/.test(error.name || '') ? 'the model took longer than 170 seconds' : ''
        if (!ok) {
          console.log('tutor_stream_failed', Number.isInteger(error?.status) ? error.status : null, opts.logicalTurnId || null)
          // Meta: surface the safe provider/finish reason instead of the
          // generic line (key already redacted in safeModelReason).
          send('error', isCreditFailure(error) && b.mode !== 'animave'
            ? 'AI is temporarily unavailable — the model credits are exhausted and the admin has been notified. Try again later.'
            : isMetaEnv(env)
              ? 'AI Assist could not answer: ' + safeModelReason(error, env) + '. Tap Retry.'
              : 'The model did not finish' + (reason && !opts.system && b.mode === 'animave' ? ': ' + reason : '') + '. Try again.')
        }
      }
      finally { if (!abort.signal.aborted) controller.close() }
    },
    cancel() { abort.abort() }
  })
  return new Response(body, { headers: Object.assign({ 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-tutor-left': left }, opts.headers || {}) })
}
