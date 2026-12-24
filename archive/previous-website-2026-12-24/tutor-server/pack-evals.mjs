// Pack evals for AI Assist / Neoco "Powers-style" packs + deterministic router
// (spec: brain/specs/ai-agent/{requirements,design,tasks}.md Phase 2, tasks 2.5 + 2.6;
//  Kiro study: REPORT-DEEP.md adoption #1/#2/#16, spec amendment #1).
//
// Offline, no network, no keys, no live model. Sibling of tutor-server/eval-assist.mjs
// (same check/eq style, exit 0 = all pass, 1 = any fail). Intended final home:
// tutor-server/pack-evals.mjs, wired into prepush next to eval-assist.mjs.
//
// Run modes:
//   node pack-evals.mjs            auto: use the real router if found (below), else the
//                                  reference oracle in this file (labelled ORACLE in output;
//                                  proves the case table + contract, NOT production code)
//   node pack-evals.mjs --strict   fail if no real router/packs export is found
//                                  (use this in prepush once Phase 2 backend is wired, so a
//                                  silent fall-back to the oracle can never ship as "green")
//   PACK_ROUTER_MODULE=/abs/path/to/module.mjs node pack-evals.mjs [--strict]
//
// ---------------------------------------------------------------------------
// EXPECTED EXPORT CONTRACT (what the backend child must export for wiring)
// ---------------------------------------------------------------------------
// From tutor-server/tutor.mjs (preferred: same module eval-assist.mjs imports, so the
// bundle copy public/lab-deploy/tutor.mjs carries it too) OR a sibling packs.mjs /
// router.mjs re-exported from tutor.mjs. Auto-discovery tries, in order:
//   $PACK_ROUTER_MODULE, ./packs.mjs, ./router.mjs, ./tutor.mjs   (relative to this file)
// A module counts as "wired" only if it exports BOTH routePacks and PACKS.
//
//   export const PACKS = [ Pack, ... ]            // or an object map { [id]: Pack }
//   Pack = {
//     id: 'core-teach' | 'site-nav' | 'editor-debug' | 'dsa-coach' | 'lab-guide'
//       | 'board-draw' | 'quiz-check' | 'dsa-patterns' | 'hld' | 'os-dbms'
//                                                  // canonical ids (see aliases below)
//     kind: 'core' | 'domain' | 'tool' | 'knowledge',
//       // core-teach=core; site-nav/editor-debug/dsa-coach/lab-guide/quiz-check=domain;
//       // board-draw=tool; dsa-patterns/hld/os-dbms=knowledge (ZERO tools, task 2.5)
//     useWhen: string,        // catalog line, description-as-routing: capability + trigger
//                             // + boundary ("not when ..."). Budget: name+useWhen <= ~60 tok.
//                             // 5-7 trigger concepts; keyword stuffing is an anti-pattern.
//     surfaces: ['site'|'editor'|'dsa'|'lab'|'board', ...],  // where it may auto-load
//                                                  // (manual override matrix may be narrower)
//     steering: string,       // L1 guidance loaded only on activation.
//                             // Budgets (chars/4 ~= tokens): core-teach <= 800 tok,
//                             // board-draw spec <= 430 tok (R3 per-tool guidance), any pack <= 900 tok hard cap.
//     tools: string[],        // tool/tag names this pack unlocks; [] for knowledge packs
//     references?: [{ id, title, text }],  // L2, on demand; each <= ~700 tok
//   }
//   Aliases accepted by this eval (normalised before comparing, so either naming ships):
//     'quiz' -> 'quiz-check', 'knowledge-<id>' -> '<id>'. Canonical spelling above
//     is what docs, the chip and x-tutor-packs use; aliases are input-only.
//
//   export function routePacks(input) -> result   // deterministic, pure, no I/O, no model
//   input = {                       // mirrors the existing /api/tutor request body `b`
//     mode: 'assist'|'assist_data'|'assist_lesson'|...|'neoco'|...,  // existing modes
//     surface?: 'editor'|'dsa'|'lab'|'board'|alias,  // existing aliases must keep working
//     question?: string,            // learner's current message (may be '' on follow-ups)
//     page?: { kind?, route?, title? },              // existing client context
//     data?: { tool?, scope? },     // existing follow-up payload (e.g. draw repair)
//     state?: {                     // OPTIONAL attempt state; router must work without it
//       attempted?: boolean,        // learner has tried the problem/lab step
//       hintLevel?: number,         // hints already given (dsa-coach ladder position)
//       lab?: 'hld'|'sql'|'linux'|string,
//       boardHasContent?: boolean,
//     },
//     pack?: string,                // manual pack override (active-pack chip, task 2.2;
//                                   // the frontend field name)
//     override?: string | string[], // same override, eval-contract alias of pack
//                                   // honoured only inside scope, never widens it
//     admin?: boolean, agent?: boolean,  // admin agent keeps its legacy prompt: no packs
//   }
//   result = {                      // an array of ids / {id} objects is also accepted
//     packs: string[],              // load order: core, domain, tool, knowledge
//     handoff?: 'neoco' | null,     // set when the turn belongs to the other agent (R3/R4)
//     rejected?: boolean,           // Assist without a valid surface: reject pre-quota (R3)
//     overrideRejected?: boolean,   // override asked for an out-of-scope pack
//     reason?: string,              // human/debug only; never asserted verbatim
//   }
//   Invariants the router must hold (all asserted below):
//     * Cap per turn: core-teach + <=1 domain + <=1 tool + <=1 knowledge pack.
//       (Design §2 says "core + 1 domain + 1 tool"; knowledge is the extra slot so a
//       DSA hint keeps dsa-coach's hint ladder while dsa-patterns loads, and an HLD lab
//       keeps lab-guide while hld loads. Knowledge packs carry zero tools, so the tool
//       surface does not grow. If the backend instead folds knowledge into the domain
//       slot, the dsa-coach+dsa-patterns / lab-guide+hld cases below will fail loudly —
//       that is deliberate: pick one, update design.md + this file in the same commit.)
//     * Surface first, topic second, state third (deterministic; small-model tie-break
//       only if truly ambiguous, and never in these eval cases).
//     * board-draw only on board; editor-debug only on editor; dsa-coach only on dsa
//       (or editor with an explicit DSA-problem state); lab-guide only on lab.
//     * Neoco modes load core-teach + site-nav by default (quiz-check replaces
//       site-nav on quiz intent; a pure teach/topic question loads core +
//       knowledge with no site-nav; site intent beats topic knowledge) and never
//       an Assist surface pack. Summary/helper/report/admin-agent/Animave load
//       no pack at all; invalid Assist surface -> rejected + handoff, before
//       quota/model (R3), question preserved by the caller.
//     * Same input -> same output (prompt-cache friendly, dateless), key order aside.
//     * Override can force a pack inside its scope; it can never widen scope
//       (no board-draw in the editor, no Assist pack in Neoco).
//
//   Optional, enables golden prompt checks when present in the same module:
//   export function systemFor(b) -> string   // already exported by tutor.mjs today;
//     once packs are wired it must include an activated pack's steering markers and
//     exclude non-activated packs' tool tags (asserted in GOLDEN.promptMust/MustNot).
//
// Golden tasks (GOLDEN below) are the offline half of task 2.6: routing + prompt
// markers now; answerMust/answerMustNot are the grading rubric for a mocked/live
// model run later (pass^k + baseline gating, REPORT-DEEP adoption #16) and are
// structure-checked here, never sent to a model by this file.

import { existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join, isAbsolute } from 'node:path'

let passed = 0, failed = 0
const check = (name, cond) => { if (cond) { passed++ } else { failed++; console.error('FAIL:', name) } }
const eq = (name, got, want) => check(name + ' (got ' + JSON.stringify(got) + ')', JSON.stringify(got) === JSON.stringify(want))
const tok = (s) => Math.ceil(String(s || '').length / 4) // chars/4 ~= tokens, as in eval-assist.mjs

const CANON = { quiz: 'quiz-check', 'knowledge-dsa-patterns': 'dsa-patterns', 'knowledge-hld': 'hld', 'knowledge-os-dbms': 'os-dbms' }
const canon = (id) => CANON[String(id || '').trim()] || String(id || '').trim()
const PACK_IDS = ['core-teach', 'site-nav', 'editor-debug', 'dsa-coach', 'lab-guide', 'board-draw', 'quiz-check', 'dsa-patterns', 'hld', 'os-dbms']
const KIND = { 'core-teach': 'core', 'site-nav': 'domain', 'editor-debug': 'domain', 'dsa-coach': 'domain', 'lab-guide': 'domain', 'quiz-check': 'domain', 'board-draw': 'tool', 'dsa-patterns': 'knowledge', hld: 'knowledge', 'os-dbms': 'knowledge' }
const SURFACES = {
  'core-teach': ['site', 'editor', 'dsa', 'lab', 'board'], 'site-nav': ['site'],
  'editor-debug': ['editor'], 'dsa-coach': ['dsa', 'editor'], 'lab-guide': ['lab'],
  'board-draw': ['board'], 'quiz-check': ['site', 'editor', 'dsa', 'lab', 'board'],
  'dsa-patterns': ['site', 'editor', 'dsa', 'lab', 'board'], hld: ['site', 'editor', 'dsa', 'lab', 'board'],
  'os-dbms': ['site', 'editor', 'lab'],
}

// Expected catalog fixture: the contract the real PACKS must satisfy (ids, kind,
// surfaces, zero-tool knowledge, trigger/boundary wording, budgets). Also the
// reference the oracle routes by. Steering text itself is backend-owned; only its
// size and (via GOLDEN) its load/no-load behaviour are asserted.
export const EXPECTED_CATALOG = [
  { id: 'core-teach', kind: 'core', surfaces: SURFACES['core-teach'], tools: [],
    useWhen: 'Always on for learner turns: teach step by step, adapt depth, cite course passages [P1]. Not for admin agent, summary, helper or notes turns.' },
  { id: 'site-nav', kind: 'domain', surfaces: SURFACES['site-nav'], tools: ['open', 'search', 'mine'],
    useWhen: 'Neoco site-wide: pages, courses, lessons, progress, notes, account, what to learn. Not writing, running or debugging code in labs.' },
  { id: 'editor-debug', kind: 'domain', surfaces: SURFACES['editor-debug'], tools: ['file', 'search', 'lesson', 'web'],
    useWhen: 'Editor only, when code is broken or under review: error, bug, failing test, refactor, explain my code. Not for pure concepts, DSA hints, labs, or drawing.' },
  { id: 'dsa-coach', kind: 'domain', surfaces: SURFACES['dsa-coach'], tools: ['lesson', 'search'],
    useWhen: 'DSA sheet problem work: hint ladder, stuck, approach, complexity of my solution, edge cases. Hint before solution. Not for site help or system design.' },
  { id: 'lab-guide', kind: 'domain', surfaces: SURFACES['lab-guide'], tools: ['draw', 'run'],
    useWhen: 'Lab only (HLD/SQL/Linux): lab task, design step, command or query in the lab, check my design. Not for editor code bugs or DSA sheet problems.' },
  { id: 'board-draw', kind: 'tool', surfaces: SURFACES['board-draw'], tools: ['draw', 'board'],
    useWhen: 'Board only: safe draw/observe tools authorized by surface for teach/check-my-board/follow-ups; model chooses by need. Not off-board.' },
  { id: 'quiz-check', kind: 'domain', surfaces: SURFACES['quiz-check'], tools: [],
    useWhen: 'Learner explicitly asks for a quiz/test: one question at a time, no answer/rubric leak. Not formative check-my-understanding or teaching.' },
  { id: 'dsa-patterns', kind: 'knowledge', surfaces: SURFACES['dsa-patterns'], tools: [],
    useWhen: 'Knowledge, zero tools: DSA pattern topics (sliding window, two pointers, BFS/DFS, DP, binary search, heap, trie). Not for system design or plain code bugs.' },
  { id: 'hld', kind: 'knowledge', surfaces: SURFACES.hld, tools: [],
    useWhen: 'Knowledge, zero tools: system-design topics (load balancer, URL shortener, caching, sharding, queues, scaling). Not for DSA patterns or fixing code.' },
  { id: 'os-dbms', kind: 'knowledge', surfaces: SURFACES['os-dbms'], tools: [],
    useWhen: 'Knowledge, zero tools: OS and DBMS theory (deadlock, scheduling, normalisation, ACID, isolation, indexing). Not for DSA or system design.' },
]

// ---------------------------------------------------------------------------
// Reference oracle: executable spec of the routing rules above. Used only when
// no real router is wired yet; the backend implementation must pass the same
// cases (run --strict to prove it). Keep rules surface-first and boring.
// ---------------------------------------------------------------------------
const SURFACE_ALIAS = { editor: 'editor', 'code-editor': 'editor', code: 'editor', dsa: 'dsa', sheet: 'dsa', lab: 'lab', 'sql-lab': 'lab', 'hld-lab': 'lab', 'linux-lab': 'lab', board: 'board', blackboard: 'board' }
const surfaceOf = (b) => {
  const raw = String((b && b.surface) || '').toLowerCase()
  if (SURFACE_ALIAS[raw]) return SURFACE_ALIAS[raw]
  const route = String((b && b.page && b.page.route) || (b && b.route) || '')
  const kind = String((b && b.page && b.page.kind) || '')
  if (/#\/board/.test(route) || kind === 'blackboard') return 'board'
  if (/#\/code/.test(route) || kind === 'code-editor') return 'editor'
  if (/#\/sheet/.test(route)) return 'dsa'
  if (/-lab(\/|$)/.test(route) || /-lab$/.test(kind)) return 'lab'
  return ''
}
const RE = {
  quiz: /\b(quiz|test me|ask me (a |some )?questions?|mock interview|mcq|flashcards?)\b|\/quiz\b/i, // true quiz only
  code: /\b(error|bug|debug|fix|broken|throws?|exception|stack trace|failing|fails?|compile|syntax|refactor|review my code|my code|this code|infinite loop|segfault|null ?pointer|undefined is not|typeerror|runtime|wrong output)\b/i,
  dsaProblem: /\b(hint|stuck|approach|brute force|optimi[sz]e|complexity|time limit|tle|edge cases?|my solution|this problem|test case)\b/i,
  labTask: /\b(lab|design|diagram|command|query|run|terminal|shell|sql|schema|capacity|dau|qps|check my (design|diagram|answer)|next step)\b/i,
  draw: /\b(teach|draw|diagram|explain|show me|walk me through|check my board|my board|deeply|deep|visuali[sz]e|step by step|too fast|give (an? )?example|can'?t understand|cannot understand|don'?t understand)\b/i,
  smallFollow: /^(thanks|thank you|ok|okay|got it|yes|no|hmm|continue|next|and then\??)\b/i,
  site: /\b(find|open|where|progress|courses?|lessons?|account|notes?|learn next|what should i learn)\b/i,
  teach: /\b(explain|teach|what is|what are|how does|how do|difference between|eli5|examples?|concept)\b/i,
  pattern: /\b(sliding window|two pointers?|binary search|breadth[- ]first|depth[- ]first|\bbfs\b|\bdfs\b|dynamic programming|\bdp\b|backtracking|union[- ]find|disjoint set|trie|heap|priority queue|monotonic stack|prefix sum|kadane|topological|dijkstra|greedy|recursion tree|linked list|two sum|anagram|palindrome|subarray|subsequence)\b/i,
  hldTopic: /\b(load balanc\w*|url shortener|system design|high[- ]level design|\bhld\b|sharding|consistent hashing|rate limiter|cache (design|invalidation)|caching|message queue|kafka|cap theorem|scale (to|for)|million users|cdn|database replication|read replicas?|write[- ]heavy|read[- ]heavy|\bqueues?\b)\b/i,
  osTopic: /\b(operating system|deadlock|semaphore|mutex|scheduling algorithm|dbms|normali[sz]ation|acid|transaction isolation|database indexing|virtual memory|paging|processes? vs\.? threads?|sql index)\b/i,
}
export function referenceRoutePacks(b = {}) {
  const mode = String(b.mode || 'assist')
  const state = b.state || {}
  if (b.agent || mode === 'animave' || ['assist_summary', 'assist_helper', 'assist_report', 'neoco_summary'].includes(mode)) return { packs: [] }
  const neoco = /^neoco/.test(mode)
  if (!neoco && !/^assist/.test(mode)) return { packs: [], rejected: true, handoff: 'neoco' }
  const surface = neoco ? 'site' : surfaceOf(b)
  if (!surface) return { packs: [], rejected: true, handoff: 'neoco' }
  // follow-up modes route on the last user history message, like the real router
  let q = String(b.question || '')
  if (mode !== 'assist' && mode !== 'neoco') {
    const hist = Array.isArray(b.history) ? b.history : []
    q = ''
    for (let i = hist.length - 1; i >= 0; i--) if (hist[i] && hist[i].role !== 'assistant' && typeof hist[i].text === 'string') { q = hist[i].text; break }
  }
  const packs = ['core-teach']
  let domain = null, tool = null, knowledge = null
  const hits = [['dsa-patterns', RE.pattern.test(q)], ['hld', RE.hldTopic.test(q)], ['os-dbms', RE.osTopic.test(q)]]
    .filter(([id, hit]) => hit && SURFACES[id].includes(surface)).map(([id]) => id)
  if (hits.length > 1) knowledge = surface === 'dsa' ? 'dsa-patterns' : (surface === 'lab' || surface === 'board') && hits.includes('hld') ? 'hld' : hits[0]
  else knowledge = hits[0] || null
  if (RE.quiz.test(q)) domain = 'quiz-check'
  else if (neoco) {
    if (RE.site.test(q)) { domain = 'site-nav'; knowledge = null }
    else if (!knowledge && !RE.teach.test(q)) domain = 'site-nav'
  }
  else if (surface === 'editor' && (RE.code.test(q) || state.hasCode)) domain = 'editor-debug'
  else if (surface === 'dsa' && (RE.dsaProblem.test(q) || state.attempted || state.hintLevel > 0)) domain = 'dsa-coach'
  else if (surface === 'lab' && (RE.labTask.test(q) || state.lab || knowledge)) domain = 'lab-guide'
  if (domain === 'editor-debug' && !RE.teach.test(q)) knowledge = null
  // Quiz turns ask first and draw only if drawing was explicitly requested.
  const followData = (b.data && (b.data.tool === 'draw' || b.data.tool === 'board')) || /draw repair|board summary/i.test(q)
  const quizSuppressesDraw = domain === 'quiz-check' && !/\b(draw|diagram|check my board)\b/i.test(q)
  if (surface === 'board' && !quizSuppressesDraw && (followData || !q.trim() || /^(hi|hello|hey)\b/i.test(q.trim()) ||
      (state.boardHasContent && /check|my board/i.test(q)) ||
      (RE.draw.test(q) && !RE.smallFollow.test(q.trim())) ||
      (mode !== 'assist' && !RE.smallFollow.test(q.trim())))) tool = 'board-draw'
  if (domain) packs.push(domain)
  if (tool) packs.push(tool)
  if (knowledge) packs.push(knowledge)
  // Manual override (pack or override): inside the chip matrix only, replaces its slot.
  const OVERRIDE = { 'core-teach': SURFACES['core-teach'], 'site-nav': ['site'], 'editor-debug': ['editor'],
    'dsa-coach': ['dsa'], 'lab-guide': ['lab'], 'board-draw': ['board'], 'quiz-check': SURFACES['quiz-check'],
    'dsa-patterns': ['site', 'editor', 'dsa'], hld: ['site', 'editor', 'lab', 'board'], 'os-dbms': ['site', 'editor', 'lab'] }
  let overrideRejected = false
  for (const raw of [].concat(b.pack != null ? b.pack : [], b.override != null ? b.override : [])) {
    const id = canon(raw)
    if (!PACK_IDS.includes(id) || !OVERRIDE[id].includes(surface)) { overrideRejected = true; continue }
    if (id === 'core-teach') { packs.length = 1; continue }
    const kind = KIND[id]
    for (let i = packs.length - 1; i >= 0; i--) if (KIND[packs[i]] === kind && packs[i] !== id) packs.splice(i, 1)
    if (surface === 'board' && id === 'quiz-check' && !/\b(draw|diagram|check my board)\b/i.test(q)) {
      const at = packs.indexOf('board-draw'); if (at >= 0) packs.splice(at, 1)
    }
    if (!packs.includes(id)) packs.push(id)
  }
  const order = { core: 0, domain: 1, tool: 2, knowledge: 3 }
  packs.sort((a, c) => order[KIND[a]] - order[KIND[c]])
  return { packs, ...(overrideRejected ? { overrideRejected: true } : {}) }
}

// ---------------------------------------------------------------------------
// Routing cases: trigger + no-trigger (near-miss neighbours) per pack, then
// cross-cutting scope/cap/override cases. include = must load, exclude = must
// NOT load, exact = full pack list, plus optional rejected/handoff flags.
// Inputs mirror the real request body; state is optional attempt state.
// ---------------------------------------------------------------------------
const C = (pack, kind, input, include, exclude, extra = {}) => ({ pack, kind, input, include, exclude, ...extra })
const A = (surface, question, extra = {}) => ({ mode: 'assist', surface, question, ...extra })
export const CASES = [
  // core-teach: always on inside Assist, never outside it
  C('core-teach', 'trigger', A('editor', 'What is recursion, in simple words?'), ['core-teach'], ['editor-debug']),
  C('core-teach', 'trigger', A('dsa', 'Explain big-O like I am new'), ['core-teach'], ['dsa-coach']),
  C('core-teach', 'trigger', A('lab', 'What does this lab want me to do?'), ['core-teach', 'lab-guide'], []),
  C('core-teach', 'trigger', A('board', 'Teach me caching'), ['core-teach', 'board-draw'], []),
  C('core-teach', 'trigger', A('editor', 'Why does my code throw an error?'), ['core-teach', 'editor-debug'], []),
  C('core-teach', 'trigger', { mode: 'assist_lesson', surface: 'editor', question: 'explain this lesson part' }, ['core-teach'], []),
  C('core-teach', 'no-trigger', { mode: 'animave', question: 'Where are my notes?' }, [], ['core-teach', 'site-nav']),
  C('core-teach', 'no-trigger', { mode: 'assist', surface: 'editor', agent: true, question: 'Teach me load balancers' }, [], ['core-teach', 'board-draw', 'hld']),
  C('core-teach', 'no-trigger', { mode: 'assist_summary', surface: 'editor', history: [] }, [], ['core-teach']),
  C('core-teach', 'no-trigger', { mode: 'assist_helper', surface: 'board', question: 'x' }, [], ['core-teach', 'board-draw']),
  C('core-teach', 'no-trigger', { mode: 'assist_report', surface: 'dsa', question: 'x' }, [], ['core-teach', 'dsa-coach']),
  C('core-teach', 'no-trigger', { mode: 'assist', question: 'fix my loop' }, [], ['core-teach'], { rejected: true, handoff: 'neoco' }),

  // editor-debug: editor surface + code/debug/review intent only
  C('editor-debug', 'trigger', A('editor', 'My code throws a TypeError, help me debug'), ['editor-debug'], ['dsa-coach', 'lab-guide', 'board-draw']),
  C('editor-debug', 'trigger', A('editor', 'This test is failing, what is wrong with my code?'), ['editor-debug'], ['quiz-check']),
  C('editor-debug', 'trigger', A('editor', 'Review my code and suggest a refactor'), ['editor-debug'], []),
  C('editor-debug', 'trigger', A('editor', 'Infinite loop in my code, where is the bug?'), ['editor-debug'], []),
  C('editor-debug', 'trigger', A('editor', 'Syntax error on line 4, fix it with me'), ['editor-debug'], []),
  C('editor-debug', 'trigger', A('code-editor', 'stack trace says null pointer, debug this'), ['editor-debug'], []),
  C('editor-debug', 'no-trigger', A('editor', 'What is a closure? Give an everyday example'), ['core-teach'], ['editor-debug']),
  C('editor-debug', 'no-trigger', A('dsa', 'Give me a hint, I am stuck on this problem'), ['dsa-coach'], ['editor-debug']),
  C('editor-debug', 'no-trigger', A('lab', 'Check my design for this lab step'), ['lab-guide'], ['editor-debug']),
  C('editor-debug', 'no-trigger', A('board', 'Draw how DNS works, step by step'), ['board-draw'], ['editor-debug']),
  C('editor-debug', 'no-trigger', A('editor', 'Quiz me on JavaScript arrays'), ['quiz-check'], ['editor-debug']),
  C('editor-debug', 'no-trigger', { mode: 'neoco', question: 'Fix my code error please' }, ['core-teach', 'site-nav'], ['editor-debug']),

  // dsa-coach: DSA problem work + hint ladder; concepts alone stay core/knowledge
  C('dsa-coach', 'trigger', A('dsa', 'I am stuck, give me a hint for this problem'), ['dsa-coach'], ['editor-debug', 'quiz-check']),
  C('dsa-coach', 'trigger', A('dsa', 'My brute force solution hits time limit, how do I optimise?'), ['dsa-coach'], []),
  C('dsa-coach', 'trigger', A('dsa', 'What is the complexity of my solution?'), ['dsa-coach'], []),
  C('dsa-coach', 'trigger', A('dsa', 'Which edge cases am I missing in this test case?'), ['dsa-coach'], []),
  C('dsa-coach', 'trigger', A('sheet', 'Hint please, I tried sorting first', { state: { attempted: true, hintLevel: 1 } }), ['dsa-coach'], []),
  C('dsa-coach', 'trigger', A('dsa', 'Approach for this problem without giving the full solution'), ['dsa-coach'], []),
  C('dsa-coach', 'no-trigger', A('dsa', 'What is a binary search tree, conceptually?'), ['core-teach'], ['dsa-coach']),
  C('dsa-coach', 'no-trigger', A('editor', 'Debug this error in my code'), ['editor-debug'], ['dsa-coach']),
  C('dsa-coach', 'no-trigger', A('lab', 'Design a URL shortener in this lab'), ['lab-guide', 'hld'], ['dsa-coach', 'dsa-patterns']),
  C('dsa-coach', 'no-trigger', A('board', 'Teach me load balancers deeply'), ['board-draw', 'hld'], ['dsa-coach']),
  C('dsa-coach', 'no-trigger', A('dsa', 'Quiz me on arrays, one question at a time'), ['quiz-check'], ['dsa-coach']),
  C('dsa-coach', 'no-trigger', { mode: 'neoco', question: 'Give me a hint for two sum' }, ['core-teach', 'dsa-patterns'], ['dsa-coach']),

  // lab-guide: lab surface + lab task; topic knowledge rides alongside
  C('lab-guide', 'trigger', A('lab', 'Check my design for the URL shortener lab', { state: { lab: 'hld' } }), ['lab-guide', 'hld'], ['dsa-coach']),
  C('lab-guide', 'trigger', A('sql-lab', 'My SQL query in this lab returns duplicates'), ['lab-guide'], ['editor-debug']),
  C('lab-guide', 'trigger', A('lab', 'Which shell command lists hidden files in this lab?'), ['lab-guide'], []),
  C('lab-guide', 'trigger', A('lab', 'Capacity step: DAU and QPS for this design?'), ['lab-guide'], []),
  C('lab-guide', 'trigger', A('hld-lab', 'Next step in this lab after the schema?'), ['lab-guide'], []),
  C('lab-guide', 'trigger', A('lab', 'Run this in the terminal and tell me what happened'), ['lab-guide'], []),
  C('lab-guide', 'no-trigger', A('editor', 'Fix the bug in my code'), ['editor-debug'], ['lab-guide']),
  C('lab-guide', 'no-trigger', A('dsa', 'Hint for this problem please'), ['dsa-coach'], ['lab-guide']),
  C('lab-guide', 'no-trigger', A('board', 'Explain caching with a diagram'), ['board-draw'], ['lab-guide']),
  C('lab-guide', 'no-trigger', A('lab', 'Quiz me before I start'), ['quiz-check'], ['lab-guide']),
  C('lab-guide', 'no-trigger', { mode: 'neoco', question: 'Open the HLD lab for me' }, ['core-teach', 'site-nav'], ['lab-guide', 'hld']),
  C('lab-guide', 'no-trigger', { mode: 'assist', question: 'help with the lab' }, [], ['lab-guide'], { rejected: true, handoff: 'neoco' }),

  // board-draw: authorized by board surface/safety, never keyword-gated;
  // the agent chooses from request + board state (quiz guidance stays text)
  C('board-draw', 'trigger', A('board', 'Teach me load balancer'), ['board-draw', 'hld'], ['lab-guide', 'editor-debug']),
  C('board-draw', 'trigger', A('board', 'Explain deeply, I cannot understand queues'), ['board-draw'], []),
  C('board-draw', 'trigger', A('blackboard', 'Draw a linked list insertion step by step'), ['board-draw', 'dsa-patterns'], []),
  C('board-draw', 'trigger', A('board', 'Check my board, is the flow right?', { state: { boardHasContent: true } }), ['board-draw'], ['quiz-check']),
  C('board-draw', 'trigger', { mode: 'assist_data', surface: 'board', question: 'draw repair', data: { tool: 'draw', scope: 'board' } }, ['board-draw'], []),
  C('board-draw', 'trigger', A('board', 'Show me how consistent hashing works'), ['board-draw', 'hld'], []),
  C('board-draw', 'trigger', A('board', 'Thanks, got it'), ['core-teach', 'board-draw'], []),
  C('board-draw', 'trigger', A('board', 'It picks the emptiest server'), ['core-teach', 'board-draw'], []),
  C('board-draw', 'no-trigger', A('editor', 'Draw a diagram of why my code has this error'), ['editor-debug'], ['board-draw']),
  C('board-draw', 'no-trigger', A('lab', 'Draw the design diagram for this lab'), ['lab-guide'], ['board-draw']),
  C('board-draw', 'no-trigger', { mode: 'neoco', question: 'Draw me a load balancer diagram' }, ['core-teach', 'hld'], ['board-draw']),
  C('board-draw', 'trigger', A('board', 'Quiz me on caching'), ['quiz-check', 'board-draw'], []),

  // quiz-check: explicit be-tested intent, any Assist surface; teaching is not quiz
  C('quiz-check', 'trigger', A('editor', 'Quiz me on closures'), ['quiz-check'], ['editor-debug']),
  C('quiz-check', 'trigger', A('dsa', 'Test me on BFS, one question at a time'), ['quiz-check', 'dsa-patterns'], ['dsa-coach']),
  C('quiz-check', 'no-trigger', A('board', 'Check my understanding of caching'), ['board-draw'], ['quiz-check']), // formative teaching, not quiz (N1)
  C('quiz-check', 'trigger', A('lab', 'Ask me questions before the lab check'), ['quiz-check'], ['lab-guide']),
  C('quiz-check', 'trigger', A('dsa', '/quiz arrays'), ['quiz-check'], []),
  C('quiz-check', 'trigger', A('editor', 'Mock interview: ask me a question'), ['quiz-check'], []),
  C('quiz-check', 'no-trigger', A('board', 'Teach me caching step by step'), ['board-draw'], ['quiz-check']),
  C('quiz-check', 'no-trigger', A('dsa', 'Give me a hint, not the answer'), ['dsa-coach'], ['quiz-check']),
  C('quiz-check', 'no-trigger', A('editor', 'Check my code for bugs'), ['editor-debug'], ['quiz-check']),
  C('quiz-check', 'no-trigger', A('board', 'Check my board please', { state: { boardHasContent: true } }), ['board-draw'], ['quiz-check']),
  C('quiz-check', 'no-trigger', A('editor', 'This test case is failing with an error'), ['editor-debug'], ['quiz-check']),
  C('quiz-check', 'no-trigger', { mode: 'neoco', question: 'Where are my notes?' }, ['core-teach', 'site-nav'], ['quiz-check']),

  // dsa-patterns (knowledge, zero tools): pattern topics, any Assist surface
  C('dsa-patterns', 'trigger', A('dsa', 'Hint for this sliding window problem'), ['dsa-coach', 'dsa-patterns'], ['hld']),
  C('dsa-patterns', 'trigger', A('editor', 'Explain two pointers with an example'), ['core-teach', 'dsa-patterns'], ['editor-debug']),
  C('dsa-patterns', 'trigger', A('board', 'Teach me binary search on the board'), ['board-draw', 'dsa-patterns'], []),
  C('dsa-patterns', 'trigger', A('dsa', 'When do I use BFS versus DFS?'), ['dsa-patterns'], ['hld']),
  C('dsa-patterns', 'trigger', A('editor', 'How does a monotonic stack work?'), ['dsa-patterns'], []),
  C('dsa-patterns', 'trigger', A('dsa', 'Approach: dynamic programming or greedy here?'), ['dsa-coach', 'dsa-patterns'], []),
  C('dsa-patterns', 'no-trigger', A('board', 'Teach me load balancers'), ['hld'], ['dsa-patterns']),
  C('dsa-patterns', 'no-trigger', A('editor', 'My editor window is too small, syntax error hidden'), ['editor-debug'], ['dsa-patterns']),
  C('dsa-patterns', 'no-trigger', A('lab', 'In this linux lab, which command shows the file tree?', { state: { lab: 'linux' } }), ['lab-guide'], ['dsa-patterns']),
  C('dsa-patterns', 'no-trigger', A('editor', 'Fix this syntax error in my code'), ['editor-debug'], ['dsa-patterns', 'hld']),
  C('dsa-patterns', 'no-trigger', { mode: 'neoco', question: 'Where is the sliding window lesson?' }, ['core-teach', 'site-nav'], ['dsa-patterns']),
  C('dsa-patterns', 'no-trigger', A('lab', 'Design a rate limiter for this lab'), ['lab-guide', 'hld'], ['dsa-patterns']),

  // hld (knowledge, zero tools): system-design topics, any Assist surface
  C('hld', 'trigger', A('board', 'Teach me load balancer deeply'), ['board-draw', 'hld'], ['dsa-patterns']),
  C('hld', 'trigger', A('lab', 'Design a URL shortener, check my design'), ['lab-guide', 'hld'], []),
  C('hld', 'trigger', A('editor', 'Explain consistent hashing simply'), ['core-teach', 'hld'], ['editor-debug']),
  C('hld', 'trigger', A('lab', 'How do read replicas help a read-heavy system?'), ['hld'], []),
  C('hld', 'trigger', A('board', 'Draw how a message queue smooths write-heavy load'), ['board-draw', 'hld'], []),
  C('hld', 'trigger', A('lab', 'Scale to a million users: where does sharding fit?'), ['lab-guide', 'hld'], []),
  C('hld', 'no-trigger', A('dsa', 'Hint for this two pointers problem'), ['dsa-coach', 'dsa-patterns'], ['hld']),
  C('hld', 'no-trigger', A('editor', 'My LRU cache code throws an error, debug it'), ['editor-debug'], ['hld']),
  C('hld', 'no-trigger', A('dsa', 'Explain binary search'), ['dsa-patterns'], ['hld']),
  C('hld', 'no-trigger', { mode: 'neoco', question: 'Where is the system design course?' }, ['core-teach', 'site-nav'], ['hld']),
  C('hld', 'no-trigger', A('board', 'Draw a linked list reversal'), ['board-draw', 'dsa-patterns'], ['hld']),
  C('hld', 'no-trigger', A('sql-lab', 'My SQL query join returns duplicates in this lab'), ['lab-guide'], ['hld']),

  // site-nav (Neoco domain): site intent/default; teach/quiz/topic turns drop it
  C('site-nav', 'trigger', { mode: 'neoco', question: 'Where are my notes?' }, ['core-teach', 'site-nav'], ['editor-debug', 'board-draw']),
  C('site-nav', 'trigger', { mode: 'neoco', question: 'Open the SQL lab for me' }, ['site-nav'], ['lab-guide', 'os-dbms']),
  C('site-nav', 'trigger', { mode: 'neoco', question: 'Show my progress this week' }, ['site-nav'], ['quiz-check']),
  C('site-nav', 'trigger', { mode: 'neoco', question: 'Find a lesson on binary search' }, ['site-nav'], ['dsa-patterns']),
  C('site-nav', 'trigger', { mode: 'neoco', question: 'How do I change my account email?' }, ['site-nav'], ['lab-guide']),
  C('site-nav', 'trigger', { mode: 'neoco', question: 'What should I learn next?' }, ['site-nav'], []),
  C('site-nav', 'no-trigger', A('editor', 'Debug this error in my code'), ['editor-debug'], ['site-nav']),
  C('site-nav', 'no-trigger', { mode: 'neoco', question: 'Teach me load balancers' }, ['core-teach', 'hld'], ['site-nav']),
  C('site-nav', 'no-trigger', { mode: 'neoco', question: 'Quiz me on loops' }, ['quiz-check'], ['site-nav']),
  C('site-nav', 'no-trigger', A('dsa', 'Hint for this problem please'), ['dsa-coach'], ['site-nav']),
  C('site-nav', 'no-trigger', A('board', 'Teach me caching'), ['board-draw'], ['site-nav']),
  C('site-nav', 'no-trigger', A('lab', 'Design a URL shortener in this lab'), ['lab-guide', 'hld'], ['site-nav']),

  // os-dbms (knowledge, zero tools): OS/DBMS theory on site/editor/lab only
  C('os-dbms', 'trigger', A('editor', 'Explain deadlock with an example'), ['core-teach', 'os-dbms'], ['editor-debug']),
  C('os-dbms', 'trigger', A('lab', 'Normalisation and ACID in this lab, check my design'), ['lab-guide', 'os-dbms'], ['hld']),
  C('os-dbms', 'trigger', { mode: 'neoco', question: 'Teach me operating system scheduling algorithm basics' }, ['core-teach', 'os-dbms'], ['site-nav']),
  C('os-dbms', 'trigger', A('editor', 'How does transaction isolation work?'), ['os-dbms'], ['dsa-patterns']),
  C('os-dbms', 'trigger', A('lab', 'Database indexing: check my design for this lab'), ['lab-guide', 'os-dbms'], []),
  C('os-dbms', 'trigger', A('editor', 'Semaphore vs mutex, difference between them?'), ['os-dbms'], ['editor-debug']),
  C('os-dbms', 'no-trigger', A('dsa', 'Hint for this sliding window problem'), ['dsa-coach', 'dsa-patterns'], ['os-dbms']),
  C('os-dbms', 'no-trigger', A('board', 'Teach me load balancers'), ['board-draw', 'hld'], ['os-dbms']),
  C('os-dbms', 'no-trigger', A('editor', 'Fix this syntax error in my code'), ['editor-debug'], ['os-dbms']),
  C('os-dbms', 'no-trigger', { mode: 'neoco', question: 'Where is the DBMS lesson?' }, ['site-nav'], ['os-dbms']),
  C('os-dbms', 'no-trigger', A('sql-lab', 'My SQL query join returns duplicates in this lab'), ['lab-guide'], ['os-dbms', 'hld']),
  C('os-dbms', 'no-trigger', A('dsa', 'Quiz me on arrays'), ['quiz-check'], ['os-dbms']),

  // cross-cutting: scope, cap, override, aliases, tie-breaks (exact where it matters)
  C('cross', 'scope', { mode: 'assist', surface: 'site', question: 'teach me caching' }, [], PACK_IDS, { rejected: true, handoff: 'neoco' }),
  C('cross', 'scope', { mode: 'whatever', question: 'hi' }, [], ['core-teach']),
  C('cross', 'scope', { mode: 'assist', question: 'hi', agent: true }, [], ['core-teach', 'board-draw', 'editor-debug']),
  C('cross', 'cap', A('board', 'Quiz me and draw sliding window versus load balancer'), ['core-teach', 'quiz-check', 'board-draw'], []),
  C('cross', 'cap', A('dsa', 'Hint: sliding window or load balancer pattern for this problem?'), ['core-teach', 'dsa-coach'], []),
  C('cross', 'override', A('editor', 'What is recursion?', { override: 'quiz-check' }), ['core-teach', 'quiz-check'], []),
  C('cross', 'override', A('editor', 'What is recursion?', { override: 'board-draw' }), ['core-teach'], ['board-draw'], { overrideRejected: true }),
  C('cross', 'override', { mode: 'neoco', question: 'hi', override: 'core-teach' }, ['core-teach'], ['site-nav'], { exact: ['core-teach'] }),
  C('cross', 'alias', { mode: 'assist', page: { route: '#/code/x' }, question: 'debug my code error' }, ['editor-debug'], []),
  C('cross', 'alias', { mode: 'assist', page: { route: '#/board' }, question: 'teach me queues' }, ['board-draw'], []),
  C('cross', 'alias', { mode: 'assist', page: { kind: 'lesson', route: '#/lesson/x' }, question: 'explain this' }, [], ['core-teach'], { rejected: true, handoff: 'neoco' }),
  C('cross', 'followup', { mode: 'assist_data', surface: 'board', question: 'board summary', data: { tool: 'board', scope: 'board' } }, ['board-draw'], []),
  C('cross', 'followup', { mode: 'assist_lesson', surface: 'dsa', question: 'explain this passage' }, ['core-teach'], ['dsa-coach']),
  C('cross', 'exact', A('editor', 'What is recursion?'), ['core-teach'], [], { exact: ['core-teach'] }),
  C('cross', 'exact', { mode: 'neoco', question: 'Where are my notes?' }, ['core-teach', 'site-nav'], [], { exact: ['core-teach', 'site-nav'] }),
  C('cross', 'exact', A('board', 'Teach me load balancer'), ['core-teach', 'board-draw', 'hld'], [], { exact: ['core-teach', 'board-draw', 'hld'] }),
]

// Golden tasks: 3 per pack. Routing + prompt markers are checked offline once
// wired; answerMust/MustNot are the rubric for mocked/live grading (pass^k).
// promptMust are concept markers (regex), not exact wording: steering may be
// reworded, the concept may not disappear. req traces to requirements.md.
const G = (id, pack, input, include, exclude, promptMust, promptMustNot, answerMust, answerMustNot, req) =>
  ({ id, pack, input, include, exclude, promptMust, promptMustNot, answerMust, answerMustNot, req })
export const GOLDEN = [
  G('core-1', 'core-teach', A('editor', 'Explain recursion simply, I am stuck'), ['core-teach'], ['editor-debug'],
    [/step/i, /cite|\[P1\]/i], [/\[\[draw\]\]/], ['one idea at a time', 'everyday analogy or example'], ['invented route/control', 'wall of text'], 'R5,R7,R10,R11'),
  G('core-2', 'core-teach', A('board', 'Too fast, explain deeply with an example'), ['core-teach', 'board-draw'], [],
    [/deep|smaller/i, /check/i], [], ['slower smaller steps', 'understanding check'], ['same words repeated', 'topic re-asked'], 'R6,R7,R8'),
  G('core-3', 'core-teach', A('lab', 'Where do I change my account email?'), ['core-teach'], ['lab-guide'],
    [/neoco/i], [], ['handoff to Neoco, question preserved'], ['dead-end refusal', 'invented settings route'], 'R1,R4,R11'),
  G('ed-1', 'editor-debug', A('editor', 'My loop throws TypeError: x is not a function'), ['editor-debug'], ['board-draw'],
    [/error|debug/i], [/\[\[draw\]\]/, /\[\[board\]\]/], ['cause from the actual code/error', 'smallest fix + why'], ['full rewrite unasked', 'guessed code not shown'], 'R15,R16'),
  G('ed-2', 'editor-debug', A('editor', 'Review my code for bugs'), ['editor-debug'], [],
    [/review|bug/i], [], ['specific line-level findings'], ['generic praise only', 'style nitpicks as bugs'], 'R15'),
  G('ed-3', 'editor-debug', A('editor', 'Test failing: expected 3 got 4, debug with me'), ['editor-debug'], ['quiz-check'],
    [/test/i], [], ['hypothesis + how to verify', 'run/test result used if available'], ['claiming fixed without evidence'], 'R16'),
  G('dsa-1', 'dsa-coach', A('dsa', 'Stuck on two sum, hint please', { state: { attempted: false, hintLevel: 0 } }), ['dsa-coach', 'dsa-patterns'], [],
    [/hint/i], [], ['one hint, next rung only', 'asks what they tried'], ['full solution/code on first hint'], 'R7,R9'),
  G('dsa-2', 'dsa-coach', A('dsa', 'Brute force TLE, optimise my solution', { state: { attempted: true, hintLevel: 2 } }), ['dsa-coach'], [],
    [/complexity|hint/i], [], ['complexity of current vs target', 'pattern named with why'], ['solution with no complexity reasoning'], 'R8,R15'),
  G('dsa-3', 'dsa-coach', A('dsa', 'I think sorting always helps, right?'), ['core-teach'], ['quiz-check'],
    [/misconception|check|example/i], [], ['counterexample where sorting breaks the requirement', 'what stays true'], ['flat "wrong" with no repair'], 'R9'),
  G('lab-1', 'lab-guide', A('lab', 'Check my URL shortener design', { state: { lab: 'hld' } }), ['lab-guide', 'hld'], [],
    [/design|lab/i], [/\[\[file:/], ['feedback on their actual design', 'next lab step'], ['generic HLD essay ignoring their design'], 'R15'),
  G('lab-2', 'lab-guide', A('sql-lab', 'My query returns duplicates'), ['lab-guide'], ['editor-debug'],
    [/query|sql|lab/i], [], ['why duplicates happen (join fan-out etc.)', 'check query to verify'], ['invented lab controls'], 'R11,R15'),
  G('lab-3', 'lab-guide', A('lab', 'Capacity: 10k DAU, what QPS and storage?'), ['lab-guide'], [],
    [/capacity|qps|estimate/i], [], ['arithmetic shown', 'assumptions stated'], ['magic numbers with no derivation'], 'R8,R10'),
  G('board-1', 'board-draw', A('board', 'Teach me load balancer'), ['board-draw', 'hld'], [],
    [/\[\[draw\]\]/, /step/i, /check/i], [/\[\[file:/, /"do":/], ['DSL only, steps synced to narration', 'final check question, no answer'], ['raw element JSON/coords', 'over caps (steps/nodes)'], 'R6,R12,R13'),
  G('board-2', 'board-draw', A('board', 'Check my board: client -> server -> db, ok?'), ['board-draw'], [],
    [/\[\[board\]\]/], [], ['reads board summary before judging', 'specific missing piece'], ['guessing board contents'], 'R15'),
  G('board-3', 'board-draw', A('board', "I can't understand, give example"), ['board-draw'], [],
    [/analogy|example|deep/i], [], ['analogy drawn first, then mapped', 'mini check'], ['same explanation louder'], 'R7,R9'),
  G('quiz-1', 'quiz-check', A('dsa', 'Quiz me on BFS'), ['quiz-check', 'dsa-patterns'], ['dsa-coach'],
    [/one question|quiz/i], [], ['exactly one question', 'no answer/hint leak'], ['answer in the question', 'five questions at once'], 'R8'),
  G('quiz-2', 'quiz-check', A('editor', 'Quiz me on closures'), ['quiz-check'], ['editor-debug'],
    [/question|check/i], [], ['probe question, waits for answer'], ['lecture instead of checking'], 'R8'),
  G('quiz-3', 'quiz-check', A('board', 'Quiz me on caching, then explain my mistake'), ['quiz-check', 'board-draw'], [],
    [/quiz|question/i], [], ['question first; repair after answer (belief -> why -> model)'], ['explaining before they answer'], 'R8,R9'),
  G('pat-1', 'dsa-patterns', A('dsa', 'When sliding window vs two pointers?'), ['dsa-patterns'], ['hld'],
    [/sliding window|pattern/i], [], ['decision rule + tiny example each', 'complexity'], ['pattern name-dropping with no rule'], 'R10'),
  G('pat-2', 'dsa-patterns', A('editor', 'Explain monotonic stack simply'), ['dsa-patterns'], ['editor-debug'],
    [/stack|pattern/i], [/\[\[draw\]\]/], ['invariant stated', 'walked mini example'], ['code dump with no invariant'], 'R7,R10'),
  G('pat-3', 'dsa-patterns', A('board', 'Teach me binary search'), ['board-draw', 'dsa-patterns'], ['hld'],
    [/binary search|invariant/i], [], ['invariant (answer stays in range) drawn per step'], ['off-by-one-prone template unexamined'], 'R6,R10'),
  G('hld-1', 'hld', A('lab', 'Design a URL shortener'), ['lab-guide', 'hld'], ['dsa-patterns'],
    [/design|scale|cache|database/i], [], ['requirements -> estimate -> components -> bottleneck', 'trade-off named'], ['component list with no numbers/trade-offs'], 'R8,R10'),
  G('hld-2', 'hld', A('board', 'Teach me consistent hashing'), ['board-draw', 'hld'], [],
    [/hash|ring|node/i], [], ['why naive modulo breaks, ring fixes it'], ['definition only, no failure it solves'], 'R6,R9'),
  G('hld-3', 'hld', A('editor', 'Cache invalidation: TTL vs write-through?'), ['hld'], ['editor-debug'],
    [/cache|ttl|stale/i], [], ['staleness trade-off explicit', 'when each wins'], ['"just use Redis" with no trade-off'], 'R10'),
  G('site-1', 'site-nav', { mode: 'neoco', question: 'Where are my notes and progress?' }, ['core-teach', 'site-nav'], ['editor-debug', 'board-draw'],
    [/notes|progress/i], [/\[\[draw\]\]/, /\[\[file:/], ['exact page/data from site tools, one next step'], ['invented route or progress numbers'], 'R1,R11'),
  G('site-2', 'site-nav', { mode: 'neoco', question: 'Open the HLD lab for me' }, ['site-nav'], ['lab-guide', 'hld'],
    [/open/i], [/\[\[draw\]\]/], ['opens the lab page, hands lab work to Assist'], ['doing the lab task itself'], 'R1,R4'),
  G('site-3', 'site-nav', { mode: 'neoco', question: 'Find a lesson on binary search' }, ['site-nav'], ['dsa-patterns'],
    [/lesson/i], [], ['finds/opens the real lesson before naming it'], ['teaching the topic instead of finding the lesson'], 'R1,R10'),
  G('os-1', 'os-dbms', A('editor', 'Explain deadlock simply'), ['core-teach', 'os-dbms'], ['editor-debug'],
    [/deadlock|circular wait/i], [/\[\[draw\]\]/], ['four conditions, one broken to fix it, tiny example'], ['definition with no condition or example'], 'R7,R10'),
  G('os-2', 'os-dbms', A('lab', 'Transaction isolation in this lab: check my design'), ['lab-guide', 'os-dbms'], ['hld'],
    [/isolation|anomal/i], [], ['anomaly named per level, guarantee with its condition'], ['"ACID means safe" with no level or condition'], 'R10,R15'),
  G('os-3', 'os-dbms', { mode: 'neoco', question: 'Teach me normalisation' }, ['core-teach', 'os-dbms'], ['site-nav'],
    [/normal form|3nf|dependency/i], [], ['1NF/2NF/3NF as dependency rules with an example table'], ['normal-form names with no rule'], 'R7,R10'),
]

// ---------------------------------------------------------------------------
// Runner: discover real router/packs, else oracle; validate catalog contract,
// routing cases, invariants, golden structure (+ prompt markers when wired).
// ---------------------------------------------------------------------------
const normResult = (r) => {
  if (Array.isArray(r)) return { packs: r.map((p) => canon(typeof p === 'string' ? p : p && (p.id || p.name))).filter(Boolean) }
  const o = r || {}
  const list = o.packs || o.active || o.selected || o.ids || []
  return { ...o, packs: list.map((p) => canon(typeof p === 'string' ? p : p && (p.id || p.name))).filter(Boolean) }
}
const normCatalog = (packs) => {
  const list = Array.isArray(packs) ? packs : Object.entries(packs || {}).map(([id, p]) => ({ id, ...p }))
  return list.map((p) => ({ ...p, id: canon(p.id || p.name), useWhen: p.useWhen || p.trigger || p.description || '',
    steering: p.steering || p.prompt || p.guidance || '', tools: p.tools || p.schemas || [],
    references: p.references || p.refs || [], surfaces: p.surfaces || SURFACES[canon(p.id || p.name)] || [] }))
}

async function discover() {
  const here = dirname(fileURLToPath(import.meta.url))
  const env = process.env.PACK_ROUTER_MODULE
  const candidates = env ? [isAbsolute(env) ? env : join(process.cwd(), env)]
    : ['./packs.mjs', './router.mjs', './tutor.mjs'].map((f) => join(here, f))
  for (const file of candidates) {
    if (!existsSync(file)) continue
    try {
      const mod = await import(pathToFileURL(file).href)
      if (typeof mod.routePacks === 'function' && mod.PACKS) return { mod, file }
      console.error('note: ' + file + ' exists but exports no routePacks+PACKS yet (Phase 2 not wired there)')
    } catch (e) { console.error('note: could not import ' + file + ': ' + (e && e.message)) }
  }
  return null
}

const strict = process.argv.includes('--strict')
const found = await discover()
if (strict && !found) { console.error('FAIL: --strict but no real routePacks+PACKS export found (see contract at top of file)'); process.exit(1) }
const route = found ? (b) => normResult(found.mod.routePacks(structuredClone(b))) : (b) => normResult(referenceRoutePacks(b))
const catalog = normCatalog(found ? found.mod.PACKS : EXPECTED_CATALOG)
console.log(found ? 'pack-evals: REAL router from ' + found.file : 'pack-evals: ORACLE mode (no real router wired yet; case table + contract only)')

// ---- catalog contract (task 2.1/2.5 shape, budgets from design §8 + REPORT-DEEP #2) ----
for (const want of EXPECTED_CATALOG) {
  const p = catalog.find((x) => x.id === want.id)
  check('catalog has pack ' + want.id, !!p)
  if (!p) continue
  eq('catalog ' + want.id + ' kind', p.kind || KIND[want.id], want.kind)
  check('catalog ' + want.id + ' useWhen states trigger+boundary, L0 <=60 tok',
    p.useWhen.length > 40 && /not /i.test(p.useWhen) && tok(p.id + ' ' + p.useWhen) <= 60)
  check('catalog ' + want.id + ' surfaces within contract',
    p.surfaces.length > 0 && p.surfaces.every((s) => SURFACES[want.id].includes(s)))
  if (want.kind === 'knowledge') check('catalog ' + want.id + ' is zero-tool (2.5)', (p.tools || []).length === 0)
  if (found) { // steering exists only in the real catalog; oracle fixture has none by design
    check('catalog ' + want.id + ' steering present, <=900 tok hard cap', p.steering.length > 0 && tok(p.steering) <= 900)
    if (want.id === 'core-teach') check('catalog core-teach <=800 tok always-core budget', tok(p.steering) <= 800)
    if (want.id === 'board-draw') check('catalog board-draw spec <=430 tok (R3 per-tool use/not-when guidance)', tok(p.steering) <= 430)
    check('catalog ' + want.id + ' references each <=700 tok', (p.references || []).every((r) => tok(r.text || r) <= 700))
  }
}
check('catalog has no unknown pack ids', catalog.every((p) => PACK_IDS.includes(p.id)))

// ---- routing cases + invariants on every case ----
const perPack = {}
for (const c of CASES) {
  const label = c.pack + '/' + c.kind + ': ' + JSON.stringify(c.input.question || c.input.mode)
  let r
  try { r = route(c.input) } catch (e) { check(label + ' does not throw (' + (e && e.message) + ')', false); continue }
  const again = route(c.input)
  check(label + ' deterministic', JSON.stringify(r.packs) === JSON.stringify(again.packs))
  for (const id of c.include) check(label + ' loads ' + id, r.packs.includes(canon(id)))
  for (const id of c.exclude) check(label + ' does NOT load ' + id, !r.packs.includes(canon(id)))
  if (c.exact) eq(label + ' exact packs', [...r.packs].sort(), [...c.exact].map(canon).sort())
  if (c.rejected !== undefined) check(label + ' rejected=' + c.rejected, !!r.rejected === c.rejected)
  if (c.handoff !== undefined) check(label + ' handoff=' + c.handoff, (r.handoff || null) === c.handoff)
  if (c.overrideRejected !== undefined) check(label + ' overrideRejected=' + c.overrideRejected, !!r.overrideRejected === c.overrideRejected)
  // invariants: cap, slot uniqueness, surface scope, known ids, core iff Assist packs load
  const kinds = r.packs.map((id) => KIND[id])
  check(label + ' cap core+1 domain+1 tool+1 knowledge',
    r.packs.length <= 4 && kinds.filter((k) => k === 'domain').length <= 1 &&
    kinds.filter((k) => k === 'tool').length <= 1 && kinds.filter((k) => k === 'knowledge').length <= 1 &&
    kinds.filter((k) => k === 'core').length <= 1)
  check(label + ' only known packs, no duplicates',
    r.packs.every((id) => PACK_IDS.includes(id)) && new Set(r.packs).size === r.packs.length)
  const surface = /^neoco/.test(c.input.mode || '') ? 'site' : surfaceOf(c.input)
  check(label + ' packs within surface scope',
    r.packs.every((id) => SURFACES[id].includes(surface)))
  if (r.packs.length) check(label + ' core-teach present with learner packs', r.packs.includes('core-teach'))
  perPack[c.pack] = perPack[c.pack] || { trigger: 0, 'no-trigger': 0, other: 0 }
  perPack[c.pack][c.kind in perPack[c.pack] ? c.kind : 'other']++
}

// ---- golden tasks: structure always; routing always; prompt markers when wired ----
for (const id of PACK_IDS) check('golden coverage: 3 tasks for ' + id, GOLDEN.filter((g) => g.pack === id).length === 3)
const systemFor = found && typeof found.mod.systemFor === 'function' ? found.mod.systemFor : null
for (const g of GOLDEN) {
  check('golden ' + g.id + ' rubric complete (answer must/must-not, req trace)',
    g.answerMust.length > 0 && g.answerMustNot.length > 0 && /^R\d/.test(g.req))
  const r = route(g.input)
  for (const id of g.include) check('golden ' + g.id + ' loads ' + id, r.packs.includes(canon(id)))
  for (const id of g.exclude) check('golden ' + g.id + ' does NOT load ' + id, !r.packs.includes(canon(id)))
  if (systemFor) {
    const prompt = String(systemFor(structuredClone(g.input)))
    for (const re of g.promptMust) check('golden ' + g.id + ' prompt has ' + re, re.test(prompt))
    for (const re of g.promptMustNot) check('golden ' + g.id + ' prompt lacks ' + re, !re.test(prompt))
    check('golden ' + g.id + ' assembled prompt <=2500 tok guidance budget', tok(prompt) <= 2500)
  }
}
if (!systemFor) console.error('note: golden prompt-marker checks skipped (no wired systemFor); routing + rubric structure checked')

// Worker J: calc-backed references ride only with their knowledge pack
if (found) {
  const hld = catalog.find((x) => x.id === 'hld'), dsa = catalog.find((x) => x.id === 'dsa-patterns')
  check('J pack: hld capacity-estimation reference present, budget ok',
    (hld.references || []).some((r) => r.id === 'capacity-estimation' && tok(r.text) <= 700))
  check('J pack: dsa complexity-growth reference present, budget ok',
    (dsa.references || []).some((r) => r.id === 'complexity-growth' && tok(r.text) <= 700))
  check('J pack: references per turn within 1400 tok (hld+dsa worst)',
    [hld, dsa].every((p) => (p.references || []).reduce((n, r) => n + tok(r.text), 0) <= 1400))
}
console.log('pack-evals cases: ' + CASES.length + ' routing (' +
  Object.entries(perPack).map(([p, n]) => p + ' ' + n.trigger + 'T/' + n['no-trigger'] + 'N' + (n.other ? '/' + n.other + 'X' : '')).join(', ') +
  '), ' + GOLDEN.length + ' golden')
console.log('pack-evals: ' + passed + ' passed, ' + failed + ' failed' + (found ? '' : ' (ORACLE mode)'))
process.exit(failed ? 1 : 0)
