# AI Agent — Tasks (phased, task by task)

Rules for every task: small, independently shippable, prepush-gated
(`node scripts/test/prepush.mjs <changed files>`), evals extended, phone screenshots
inspected, docs + CHANGELOG + Kiro tracking doc updated in the same commit, quality
checks never weakened. No phase starts until the previous phase is verified live.
No hurry. `→R#` traces to requirements.md. Optional tasks marked `*`.

**State 2026-12-22 (docs-truth pass):** Phases 2–6 + rewire R1–R4 pushed/live
(R1 `16b35583`, R2 `98ab787d`, R3 `cfa5a6fd`, library `e5651b8e`, deploy fix
`5e2918a9` #544, R4 `93891858` #545, canvas-reset/Browse `5943dc80`
#546). Fix-all A–K (2026-12-22 test-report defects + weak-model harness
+ model routing + Kiro audit + UI): **implemented + merged in machine,
not pushed** — see Post-R4 section at the end. Formal owner live exits remain unchecked where
marked; the 2026-12-22 live board programme is partial evidence. Honesty:
Kiro audit = census + systematic sampling (not every line; `b1f3211d`
unaudited); Lambda redeploy pending; Phase 7 waits for
credit refill. Pre-R2 gap text below is annotated closed-by-R2 — do not
rebuild done work.

## Phase 0 — Foundation and tracking
Goal: any agent resumes without confusion; deploy never fails from agent work.
- [x] 0.1 Land this spec in repo (`brain/specs/ai-agent/`), link from brain index,
  AGENTS.md, Kiro tracking doc. →R22 (live; KIRO-HARNESS linked likewise in R1)
- [x] 0.2 Confirm tracking doc is single source of current state (commits, open items,
  Gemini key status, credits) + update protocol. →R22 (`brain/TUNING.md`; Gemini
  key configured in Cloudflare; credits refill pending → Phase 7)
- [x] 0.3 Baseline measurements: prompt tokens per surface, eval pass counts, board
  bundle size; record in tracking doc. →R20 (prompt tokens + eval counts in
  Phase 2 evidence/TUNING; bundle size not separately recorded)
- [x] 0.4 Verify prepush covers every deploy check; negative-test it. →R22,R23
  (prepush green every phase; R3/deploy-fix added CI `type:module` staging —
  partial trees must reproduce CI module context)
Exit: fresh agent can state current state from docs alone; prepush green.

## Phase 1 — Board prototype polish and ship
Goal: Excalidraw Assist live from profile menu, demos flawless offline.
- [x] 1.1 Fix phone header overflow (export buttons clipped at 443px); re-screenshot. →R14
  (superseded by exact-Excalidraw full-bleed shell, 1.7–1.9, owner-confirmed)
- [ ] 1.2 Final zoom-out label readability (min font / fit padding). →R6
  (still open: 2026-12-22 audit — zoom floor 0.5 crops wide diagrams, edge
  labels 8px effective; fix in A–G programme, in progress, not done)
- [ ] 1.3 Font/bundle pruning: only runtime-needed woff2; confirm push path for
  binaries; measure gzip vs budget. →R25 (not evidenced as done)
- [x] 1.4 Full prepush on merged tree; fix failures at root. →R22 (every phase;
  Deploy #544/#545 success)
- [x] 1.5 Push, deploy, live phone check: menu entry only, all tools present,
  3 demos play step-by-step, edit + export + persistence. →R12,R14 (board live
  at `#/board`, entry in profile icon; 146-check tool harness passed;
  owner confirmed exact UI phone + laptop)
- [x] 1.6 Owner live check with Gemini key: "teach me load balancer", deep mode. →R6,R7
  (Gemini configured; board Assist live-verified teaching via Gemini.
  Complicated-topic depth defects from 2026-12-22 live tests → A–G, pending)
Exit: owner confirms board teaches as wanted on real phone. (Exact-UI part
confirmed; teaching-depth part open via A–G.)

## Phase 2 — Powers packs and router
Goal: packs as data, progressive disclosure, token/accuracy win.
- [x] 2.1 Pack data model + catalog format (name, use-when trigger, steering, schemas,
  references). →R20
  Evidence: `PACKS` export (10 packs) in `tutor-server/tutor.mjs` (bundle copy
  synced byte-for-byte); catalog contract + budgets linted by `pack-evals.mjs`
  (L0 33–37 tok/pack ≤60, core steering 207 ≤800, board-draw 312 ≤350, any pack
  ≤900, references 128–177 ≤700) and `lintPacks()` in the evals.
- [x] 2.2 Deterministic router (surface → topic → state), cap core+1+1, active-pack
  chip + manual override. →R1,R2,R20
  Evidence: `routePacks()` export; cap as shipped is core + ≤1 domain + ≤1 tool +
  ≤1 knowledge (knowledge slot clarified in design §2 / 11-ai-tutor §24 so
  dsa-coach+dsa-patterns and lab-guide+hld can co-load); override (`pack` field,
  alias `quiz`→`quiz-check`) honoured only inside the chip matrix, routed packs
  return as `x-tutor-packs` on stream + JSON. Chip in Assist/Neoco panel (second
  header row) + board chat sheet pack bar (#bdPackBar; dashboard removed in
  exact-UI pass, merged 2026-12-22), verified by frontend harness +
  screenshots at 443/360px/desktop (dark/light/AMOLED).
- [x] 2.3 Migrate existing scoped packs (Neoco, editor, DSA, lab, board) into pack data;
  behaviour unchanged, token before/after measured. →R20
  Evidence: `eval-assist.mjs` 169 passed (golden route table updated to the pack
  contract in the same commit); prompt tokens per surface measured chars/4
  (editor concept 1213→1101, board quiz 1085→652, board small 1085→381, topic
  turns +76…+154 for knowledge references; full table 11-ai-tutor §24).
  Rollback = revert to previous scoped packs.
- [x] 2.4 Tool-description rewrite: verb-first, use-when/not-when, minimal args. →R16
  Evidence: `TOOL_DESCRIPTIONS` in `tutor.mjs`, each ≤120 tok with use-when,
  linted by `lintPacks()`; every pack tool has a working handler, no dead tools.
- [x] 2.5 Knowledge packs v1 (dsa-patterns, hld) zero-tool. →R10
  Evidence: catalog entries with `tools: []` + one L2 reference each asserted in
  `pack-evals.mjs`, plus `os-dbms` added at integration (frontend chip already
  offered it); topic lists + grounding rule in `architecture/11-ai-tutor.md` §24;
  6 trigger + 6 no-trigger cases per knowledge pack.
- [x] 2.6 Pack evals: trigger/no-trigger + golden tasks per pack. →R22
  Evidence: `tutor-server/pack-evals.mjs` — 136 routing cases (6T+6N × 10 packs
  + 16 cross-cutting scope/cap/override/alias/follow-up), 30 golden tasks
  (3/pack, prompt markers offline, answer rubric for pass^k grading), catalog/
  budget lint, per-case cap/scope/determinism invariants; `--strict` wired into
  prepush so the in-eval oracle can never pass as production. 1218 passed
  against the real router at merge.
Exit: prompt tokens down measurably, evals green, no behaviour regression live.
  [ ] Exit verified live on phone (chip, override, pack switching, themes).

## Phase 3 — Steering tiers and slash modes
- [x] 3.1 Always-core extraction + hard budget + build warning. →R20
  Evidence: `ALWAYS_CORE` named parts + `alwaysCoreParts(persona, surface)` +
  `STEERING_BUDGETS {alwaysCore:800, playbook:220, slashMode:160, lessonSpec:180,
  steeringPerTurn:2500}` + `lintSteering()` in `tutor-server/tutor.mjs` (bundle copy
  synced byte-for-byte); over-budget core fails naming the largest part to demote,
  unnamed/dated parts fail; every variant (neoco/site, assist editor/dsa/lab/board)
  ≤800 tok asserted in `eval-assist.mjs` (251 passed at merge). `BOARD_DRAW` back
  inside its then-350-tok budget (350 tok measured; **430 tok since R3**; an interim 380 budget was reverted,
  not kept). Gap: the "build warning" is the eval/prepush lint, not a separate
  build step.
- [x] 3.2 Topic-match playbooks (debug, exam, proof, design review). →R5
  Evidence: `PLAYBOOKS` (debug/exam/proof/design-review, each useWhen/notWhen +
  ≤7 triggers + why/anti-pattern steering ≤220 tok) + deterministic
  `routePlaybook()` (≤1/turn, priority design-review>proof>debug>exam,
  surface/persona scoped — Neoco never gets debug); exam playbook shares its core
  with `/exam` and never double-loads; proof-of-concept does not trigger proof.
  All asserted in eval-assist.
- [x] 3.3 Slash modes `/quiz` `/eli5` `/deep` `/exam` + UI affordance. →R7
  Evidence: `SLASH_MODES` + server-authoritative `parseSlash`/`resolveSlash`
  (start-of-message only, case/punctuation tolerant, unknown `/foo` and
  mid-sentence slashes pass through, learner's parsed slash beats the `slash`
  field, follow-up rounds inherit from history); scope never widened (Neoco
  `/deep` gains no board tool; board `/quiz` suppresses draw unless asked,
  `/exam` does not draw); model never sees the literal token; `x-tutor-slash`
  header + JSON `slash`/`playbook`. UI: slash menu + chip in Assist/Neoco
  composer (`assist.js` `#asSlashPop`/`#asSlashChip`) and board sheet
  (`boardpage.js` `#bdSlashPop`/`#bdSlashBar`), harness-verified at 443 + 1440.
- [x] 3.4 Included-context debug view (admin): packs, steering, passages, model,
  tokens per turn. →R19
  Evidence: `contextBreakdown()` (packs/slash/playbook/depth, per-part steering
  chars+tokens, passage count/chars, memory chars, system chars/tokens, reason;
  counts/labels only — never echoes memory or passage text) returned to admins
  only as `x-tutor-context` header + JSON `context` in `functions/api/tutor.js`;
  learners get neither, client-forged `context` is ignored (eval-asserted).
  Gap closed in part by R2 (live): breakdown now takes model/fallback, rides
  JSON + `x-tutor-context` + stream-done, panel admin row in me-view.
  Remaining gap: no board-sheet admin row.
Exit: learner can force a mode; admin can see exactly what loaded and cost.
  [ ] Exit verified live on phone (slash modes, playbook turns, admin context).

## Phase 4 — Hooks and verifier
- [x] 4.1 Pre-tool gates: schema, allowlist, scope, hint-mode solution stripping. →R25
  Evidence: `HOOKS` registry (data-described, phase+severity+surfaces) with
  `validateToolCall()` (pack-tool allowlist per routed turn; unknown/off-surface
  tags blocked with repair hint), `validateActions()` (action schema: known
  `do`, refs from latest page_controls, run/draw lab-admin only, ≤12 steps,
  field caps), `stripSolution()` (long code + answer/solution lines stripped
  from hint/quiz turns, short hint code survives). Eval-asserted.
  Gap **closed by R2 (live)**: `enforceReply()` enforces all three in
  `answer()` + streaming (buffered hint/quiz, done-replacement, one repair
  round in the counted question). Lambda-native enforcement waits on Lambda
  bundle redeploy; Cloudflare proxy final-strips meanwhile.
- [x] 4.2 Post-tool checks: run/test results, board DSL/render validity, citations. →R10,R13
  Evidence: `checkCitations()` flags+strips invented `[Pn]` beyond injected
  passages (prompt also states the bound `only [P1]..[Pk] exist`); board client
  `guardCitations()` strips invented citations before display (harness: `[P9]`
  removed, `[P1]` kept); DSL validity = compiler errors with known-id lists +
  one `assist_data` repair round, same qid (harness-asserted).
  Citation gap **closed by R2 (live)**: server-side strip panel + board,
  panel `[P9]` fix. Remaining gap: no deterministic run/test-result checker —
  lab/editor results are still model-read.
- [x] 4.3 Stop-checks: deep mode asks understanding check before done. →R8
  Evidence: `stopCheck()` (deep = exactly one unanswered `Check: ...?`, quick
  passes), deep steering requires the Check question, board `ensureCheck()`
  appends one when a deep lesson omitted it (harness-asserted).
  Gap: panel (non-board) deep turns rely on steering; no client append there.
- [x] 4.4 Verifier pass for deep lessons/graded feedback + anti-delegation rule. →R8
  Evidence: deterministic `verifyLesson(spec, draw)` — artifact only, no model:
  objectives/checks present, misconception warning, steps (both `step: ::` and
  `stepN ::` grammars), labelled nodes, edge endpoints declared, check actually
  asked; issues carry fix hints for one bounded repair. Eval-asserted.
  `verifyLesson` wiring **closed by R2 (live)**: called on deep board
  lessons, missing spec is an issue, issues feed the one repair round.
  Remaining gap: no fresh-context model verifier / graded-feedback verifier.
- [x] 4.5 Property-style evals (invariants + generated probes). →R22
  Evidence: eval-assist Phases 3–6 section (steering/slash/playbook/context/
  hooks/verifier/memory invariants incl. failure-path probes with injected
  over-budget parts) 251 passed; `pack-evals.mjs --strict` 1218 passed;
  board DSL compile tests 10 passed (workspace `test-dsl.mjs`).
  Gap (still true): probes are hand-built invariants, not a generated/fuzz
  corpus; no pass^k live-model grading (credits). Counts since: eval-assist
  300, boarddsl 101 (2026-12-22 test report).
Exit: wrong teaching caught by code/verifier, not by learner.
  [ ] Exit verified live on phone (deep check, citation strip, DSL repair).

## Phase 5 — Lesson specs and deep teaching
- [x] 5.1 Lesson-spec generation (objectives, misconceptions, acceptance checks)
  for deep/board teaching; Quick Spec for quick answers. →R8
  Evidence: `LESSON_SPEC` steering (≤180 tok) injected only on deep board turns
  (quick turns pay nothing — eval-asserted): hidden `[[lesson]]` block
  (topic/obj O#/mis M#/check C# @O# | expect:/recap, caps 4/3/4), every draw
  step serves one objective, reply ends with the check verbatim. Frontend
  `boarddsl.js extract()` strips the spec from prose into `specs[]` (never
  shown to the learner; eval + DSL test asserted). Quick path = no block.
  Gap: spec is prompt-generated and stripped, not yet parsed into a tracked
  lesson state machine (objective progress is not persisted).
- [x] 5.2 Misconception-repair flow (current/expected/unchanged). →R9
  Evidence: board teaching steering carries the repair shape
  (current: their words / expected: correct model / unchanged: what stays
  true, smallest counterexample first, one re-check variant) plus
  too-fast/can't-understand/give-example adaptation; eval-asserted in prompt.
  Gap: flow is steering-level; no deterministic grading of the re-check answer.
- [x] 5.3 Board chapters: frame per objective, recap frame, roadmap zoom-out. →R6
  Evidence: DSL `frame id[Chapter] {a, b}` chapters + deep recap frame steering
  (`frame recap[Recap] {ids}` + one-line note), final zoom-out fit in player,
  `zoom:`/`highlight:`/`laser:`/`clear:` actions; compiler validates frame
  members/action ids against declared ids (repair fuel). DSL tests cover
  frame/text/highlight/laser/zoom/clear.
  Gap: roadmap-first (whole-lesson frame map before step 1) is not a separate
  player mode; chapters appear as the lesson draws them.
- [x] 5.4 "Draw it yourself" check: student board summary vs expected nodes/edges. →R15
  Evidence: Check-my-board (`checkBoard()`) sends `summarizeScene()` (ids,
  labels, kinds, frames, arrow labels — scene-JSON and skeleton shapes, DSL
  test asserted) + lesson summary; model replies correct/missing/wrong and
  redraws corrected only if wrong, highlighting discussed parts.
  Gap (honest): comparison is model-judged from the summary, not a
  deterministic expected-nodes/edges diff; no stored expected graph.
- [x] 5.5 Shape library (server/db/queue/cache) + DSA layouts (array/list/tree). →R12
  Evidence: `boarddsl.js` kind palette (client/service/db/cache/queue/note,
  distinct colours, `customData.slKind`; prompt grammar teaches
  client/service/db/cache/queue/note with server = `|service`, while the
  compiler also accepts `|server` — both grammars compile, prompt stays
  canonical), chained edges with per-edge labels, `layout: array|list|tree`
  (plus canonical `lr|tb`), sticky/text/frame nodes. DSL tests: palette
  distinctness, array left-to-right, tree top-down, chained edges.
Exit: deep lesson on a new topic teaches, checks, repairs, recaps — owner-verified.
  [ ] Exit verified live on phone (deep lesson end to end, owner check).

## Phase 6 — Memory and personalisation
- [x] 6.1 Scoped misconception memory (topic/surface), visible/editable. →R9
  Evidence: new `mm` sub-key only in existing `studylab:aiAssist`
  (`mm:{items:[{t,k,txt,ts,mastered}],off}`, ≤60 items, corrupt/oversized
  normalised safe, other keys never reshaped — harness-asserted `p` unchanged);
  client selects ≤4 topic-matched lines, server `memoryBlock()` caps the
  `<learner_memory>` block at 900 chars total, sanitises tool tags/block
  escapes, drops out-of-scope surface lines, and excludes
  admin/helper/summary/report/animave turns (eval-asserted); old request shape
  (no `memory`) is unchanged. Visible/editable: "What I remember" in Assist
  me-view + board sheet, per-item Forget, Forget everything, Pause memory
  (`mm.off` kill-switch), harness-verified 443 + 1440.
  Gap **closed by R2 (live)**: `[[remember:]]` proposal → server
  validate/strip → consent chip (panel + board, Save/No/Never ask, Undo) →
  `memory.add()` production caller; tombstone on forget/decline/undo.
  Remaining: second-session remembering needs owner live proof;
  Lambda-native memory waits on Lambda redeploy.
- [x] 6.2 Decay + consolidation (recent full, mastered collapsed). →R20
  Evidence: mastered items sort after unmastered and inject as
  `[mastered: light check only]`; recency (`ts`) breaks ties; 60-item cap with
  dedupe-on-add bounds growth; injection stays ≤4 lines/900 chars however much
  is stored.
  Decay/consolidation **closed by R2 (live)**: age decay (full ≤30d, half
  ≤90d, quarter after), prune unmastered >180d, dedupe + per-topic (6)
  consolidation. Remaining: exposure tracking / crystallize not built.
- [x] 6.3 Learning-style adaptation signals (pace, analogy-first, example-first). →R7
  Evidence: existing style/pace/level prefs (auto/simple/examples/steps/visual/
  short/deep; pace step/slow/normal/fast) ride every learner turn; per-turn
  `depth` (quick/deep) resolves slash > depth field > prefs (`depthOf()`),
  deep injects stop-check steering, quick injects brevity; board prefs carry
  depth too (harness: `/deep` sends `slash/depth/prefs.depth = deep`).
  Gap (still true): style is explicit-only — no inference from behaviour.
  Repeated don't-get / failed checks do not yet infer simpler analogy-first
  teaching (ELI5/confusion ladder = pending advancement, not done).
- [ ] 6.4* Guided vs autopilot lesson modes + checkpoints/rewind. →R7
  (Optional, not built: player play/pause/next/back exists, but no guided/
  autopilot mode switch or lesson checkpoints/rewind.)
Exit: second session on same topic visibly remembers and adapts.
  [ ] Exit verified live on phone — write path live since R2; proof still owed.

## Phase 7 — Model escalation (when credits refill) — NOT BUILT, waits for credit refill
- [ ] 7.1 Hard-task classifier: deep teaching/design review/tricky debug → strong
  model; simple turns stay cheap. Allowlist + quota respected. →R19,R21
- [ ] 7.2 Long-context use: full lesson+board+history for deep sessions, budgeted. →R21
- [ ] 7.3 A/B eval: small vs strong on golden tasks; routing thresholds from evidence. →R21
- [ ] 7.4 Cost dashboard check: per-agent/model spend vs budget. →R18
Exit: quality ceiling rises, cost stays predictable, fallback still proven.

## Definition of done (per task)
Code + tests/evals + prepush green + screenshots inspected + docs/CHANGELOG/tracking
same commit + live check or explicit owner-check note. Anything less is not done.

## Rollback
Per-phase commits; revert phase to roll back. Board entry hideable from profile menu;
stored scenes/chats preserved. Pack router falls back to previous scoped packs.

## Decisions log (owner, 2026-12-22 — do not miss anything)
- **Exact Excalidraw board, 100%:** `#/board` must feel exactly like
  excalidraw.com on phone + laptop: full-bleed canvas, native UI/options,
  all features working, editable immediately. Assist is a minimal overlay
  (stars FAB + chat sheet + lesson player) and must never distort the
  native UI. Entry: profile icon (small "a", right next to the three-dot
  menu — NOT inside it) → Excalidraw Assist; direct link `#/board`.
- **Kiro = backend harness, shared:** Kiro powers/rules/steering/hooks/
  specs are how the agent harnesses models (within the rules, not by
  them), shared by Neoco AI + AI Assist. **Kiro UI is deferred** — discuss
  later, not now; the earlier Kiro-dashboard board panel is removed.
- **Scope:** Neoco = whole website; Assist = code editor, DSA sheet, labs,
  board only. Anti-hallucination grounding is essential (citations, board
  checks, say-don't-know) — the reason this agent exists.
- **Phase rhythm:** build one phase → push → owner checks live while next
  is prepared → owner says go → push next, one by one to Phase 6
  (Phase 7 waits for credit refill). No hurry, no broken tool, no rebuild.
  Proper testing; fix glitches/bugs phase by phase until all errors fixed.
- **Docs are the memory:** update this spec + `brain/TUNING.md` (Kiro's
  tracking doc — never a competing one) + CHANGELOG in every push, in
  detail: what we are doing, what is done, how the agent works — so any
  agent (or Kiro after refill) resumes without re-reading the whole repo.
- **Loading must never hang silently:** bundle load/mount timeouts +
  visible error + retry; cache-busted bundle URL.

## Phase 1 addendum — exact-Excalidraw UI (2026-12-22)
- [x] 1.7 Upgrade island to `@excalidraw/excalidraw@0.18.0-6917251`
  (next build matching excalidraw.com's new mobile bottom-toolbar UI,
  lasso, stickynote, minimap; latest stable 0.18.1 cannot match it).
  API adaptations: `onExcalidrawAPI`, `exportScene`, `restoreElements/
  AppState`, `setViewport` (was `scrollToContent`).
- [x] 1.8 Full-bleed shell: no topbar/title/chat column/panel; editable
  immediately (no Edit lock); WelcomeScreen; native menus incl. Socials;
  zen/grid/view toggles native (uncontrolled); library persists in
  `studylab:board:v1`; Assist = stars FAB + sheet (closed by default) +
  player overlay.
- [x] 1.9 Loading-hang fix: 20s bundle / 25s mount timeout, error state
  with Retry, cache-busted `board.js?v=6917251`.
- [ ] 1.10 Owner live check: board opens fast, exact UI phone + laptop,
  demo teaches, sheet opens/closes, draw with every tool.
Exit: owner confirms exact-Excalidraw feel on real phone.

## Docs-vs-build audit (every phase exit — final verification task)
After building each phase, go through ALL documents and match against the
build — 100% or not, written down:
- [ ] Spec (requirements/design/tasks + decisions log) vs shipped code:
  every claimed feature exists, every shipped feature is documented.
- [ ] `brain/TUNING.md` current-state snapshot vs `develop` head/commits.
- [ ] `brain/CHANGELOG.md` entries vs actual pushes (hashes, dates).
- [ ] `brain/architecture/11-ai-tutor.md` + `brain/features/ai-assist.md`
  vs backend/frontend behaviour (surfaces, packs, tools, models).
- [ ] AGENTS.md rules vs build (tokens, localStorage keys, cache tags,
  bundle copies, generated content untouched).
- [ ] Record audit result (100% / list of mismatches + fix tasks) in
  TUNING.md before the phase is called done.

## Rewire R1–R4 (2026-12-22, base live `b28769ef`)

Contract: [`../../KIRO-HARNESS.md`](../../KIRO-HARNESS.md). Core principle
(owner): **teach the AI how to use tools; whichever model is given is its
brain; work according to/within the rules, not bounded by the rules.**
Clarity wins: right Excalidraw tool per need, minimal clutter,
phone-readable (443px) — never tool-count for its own sake.

- [x] R1 Kiro harness documentation (docs only, no code).
  Evidence: `brain/KIRO-HARNESS.md` adapted from the 2026-12-22 Kiro audit
  blueprint into repo voice as one source of truth, with honest coverage
  limits (full census; docs/definitions read; code sampled systematically;
  KiroCrew upstream delta `b1f3211d` unaudited; NOT literally every line),
  core principle + clarity-wins rule up front, and §5.1 complete
  tool-by-tool Excalidraw selection table (32 tools: when Assist uses it,
  when not, DSL op/compiler mapping, test evidence actual/planned;
  student-only tools explicit with why). Linked from `brain/MINDMAP.md`,
  `brain/README.md`, `AGENTS.md`; tracking in `brain/TUNING.md` +
  `brain/CHANGELOG.md` same commit. Markdown links verified by grep;
  prepush run on changed files (result in TUNING/SUMMARY of the phase tree);
  no generated content touched, no code changed.
  Exit: owner reads KIRO-HARNESS.md and confirms it matches intent.
  [ ] Exit verified by owner.

- [x] R2 Backend wiring: enforce what is already tested.
  Evidence (2026-12-22; **pushed `98ab787d`, live #544**; formal owner exit unchecked):
  `enforceReply(b,text)` pure in `tutor-server/tutor.mjs` (bundle copy
  byte-identical), wired into `answer()` and streaming completion
  (done-replacement contract; hint/quiz turns buffered so no solution
  streams; one bounded repair round inside the same counted question,
  final strip on second failure/repair error). `offeredTools()` derives
  the gate from prompt assembly (pack-union mismatch fixed; drift eval
  proves every `[[tag]]` named in sampled prompts is offered);
  `[[lesson]]` spec vs `[[lesson:]]` lookup collision and
  `validateActions` label bug fixed; citations stripped server-side;
  solution-strip for quiz/hint only (requested solutions untouched);
  `verifyLesson` on deep board, missing spec is itself an issue.
  Memory write path: model `[[remember: topic | kind | line]]` proposal
  -> server validate/strip -> `memory` JSON/done field -> consent chip
  (panel + board sheet, Save/No/Never ask, Undo after save),
  `memory.add()` production caller, tombstone on forget/decline/undo
  (never re-added), age decay + consolidation/prune, pause respected;
  additive `mm.consent/tomb/pending` sub-keys only. Model-agnostic: named Gemini/Claude/ChatGPT slots only (owner
  2026-12-22 — no extra named provider), fallback order Gemini -> alt-env -> Lambda, leading `<think>` strip (stream-safe),
  credit phrasing, adapter seam documented in
  `functions/api/tutor.js`; within-rules steering + evals (guardrails
  not template, novel in-scope passes, vendor-neutral tag grammar).
  `contextBreakdown` now receives model/fallback; admin JSON/header/
  stream-done + panel admin row in me-view (board admin row not added).
  Panel invented `[P9]` strip fixed. Tests: tutor 202, eval-assist 299 at R2 (300 after R3),
  pack-evals --strict 1218, agentcore 7; consent chip harness 443px
  dark/light (Save/Undo tap flow, no overflow). Gaps: owner live phone
  check pending; Lambda bundle must be redeployed for
  Lambda-native repair/memory (Cloudflare proxy final-strips an old
  bundle but cannot repair); lesson-spec tracked state not in R2.
  [ ] Exit verified by owner.
  Acceptance: (a) `validateToolCall` + `validateActions` + `stripSolution`
  enforced in the answer path (repair hint on block, same `qid`), panel-wide
  `checkCitations`, deep-turn stop-check; (b) `verifyLesson` called in board
  reply path, issues feed the one repair round; (c) memory write path wired
  (model-proposed deltas via `memory.add()`, tombstones, `mastered`,
  provenance, consent/forget/pause respected); (d) model-agnostic adapter
  seam — prompts teach tool use vendor-neutrally (tag grammar, no dialect
  assumed), evals prove the same turn works on weakest allowed brain and
  degrades loudly per provider parity checklist (KIRO-HARNESS §8);
  (e) within-rules flexibility evals: novel in-scope requests handled (not
  template-refused), out-of-scope still scope-rejected pre-quota;
  (f) evals extended, prepush green, bundle copies byte-identical, docs +
  TUNING + CHANGELOG same commit, owner live phone check.

- [x] R3 Board: full Excalidraw tool-selection logic + layout/routing engine.
  Acceptance: (a) every tool in KIRO-HARNESS §5.1 implemented or explicitly
  student-only with reason — selection logic documented need→tool→DSL op→
  compiler rendering, `BOARD_DRAW` prompt teaches when to choose each tool
  (use-when/not-when, neighbour named), deterministic compiler support per
  tool (SCC return-edge classification, elbow routing through channels,
  curved return/self-loop, distinct ports, label wrap/collision placement,
  frame chapters, scene-native laser/highlight/clear, camera insets +
  zoom clamp, dialect normalisation/kind inference); (b) tests per tool:
  golden topic proving each Assist-driven tool is invoked when appropriate
  AND not invoked when not needed (a 3-tool topic must not force others),
  geometric assertions A1–A10 (no overlap, no segment through box, label
  clearance, ports distinct, return lane, frames disjoint, reveal order,
  determinism, phone fit/readability, URL-shortener screenshot regression);
  (c) clarity asserted, not eyeballed: spacing, label size/zoom ≥ readable
  at 443/390px, minimal clutter, screenshots inspected light/dark/AMOLED;
  (d) model-agnostic + within-rules: DSL prompt works on weakest brain,
  tolerant parser + one repair round, novel topics draw sensibly without
  new prompt rules per topic; (e) exact Excalidraw UI untouched, student
  library preserved, sign-up never leaves Study Lab; prepush green, retag,
  docs same commit, owner live check phone + laptop.
  Evidence (2026-12-22; **pushed `cfa5a6fd`, live #544**): compiler rewritten
  (`boarddsl.js`): DFS back-edge return classification + return lane,
  longest-path layers, barycenter both ways + dummies, GAP_MAIN 72 /
  GAP_CROSS 44, constructive no-overlap + `verifyGeometry` repair loop,
  measured/wrapped labels, diamond/ellipse inscribed sizing, dialect
  normalisation + kind inference, elbow routing through channels with
  distinct ports, curved self-loop/`~>`, collision-scored edge labels,
  frame-as-chapter blocks, array index/pointer lane, tree centring,
  `group:`/`front:`/`back:`, style modifiers. Host glue in
  `boardpage.js` (bundle spike: elbow/curved/groupIds/opacity round-trip
  OK; frame skeletons crash `appendStep`, so frames injected via
  `api.updateScene`): scene-native laser/highlight pulses (DOM overlay
  deleted), undoable clear, camera insets + zoom clamp [0.5,1.1] with
  step/chapter fallback, unit stagger, narration pace, deep 4-slice
  deleted. `BOARD_DRAW` per-tool use/not-when + clarity budget (430 tok).
  Tests: new `scripts/test/boarddsl.mjs` 101 passed (golden per tool,
  minimal-topic not-forced, student-only negatives, A1-A10, screenshot
  regression, census 32 rows), wired into prepush + check.mjs; eval R3
  prompt checks; real-bundle harness screenshots 443 dark/light +
  1440 (elbow/frames/pulses/zoom asserted, visually inspected).
  Gaps: formal owner exit unchecked (2026-12-22 live programme partial);
  native stickynote + library insert + magicframe `aiEnabled` decision
  await bundle/owner; back-step remount loses mid-lesson student edits;
  standalone edge labels do not follow student drags; diagram-clarity
  defects (return edges, overview crop, 8px labels, chrome occlusion)
  → A–G programme in progress, not done.
  [ ] Exit verified live on phone + laptop (R3 board).

- [x] R4 Assist UI: restored-notice removal + New chat left pane.
  Acceptance: (a) restored-board notice removed while restore itself and
  the status mechanism stay; replay access remains reachable; (b) New chat
  left pane (board sheet primary, main panel layout-only) with additive
  storage sub-keys only (`studylab:board:v1` / `studylab:aiAssist` shapes
  never reshaped, saved progress preserved); (c) tokens.css colours only,
  light/dark/AMOLED, phone widths 443/375/320 + 1440 inspected by touch,
  stars-only AI button unchanged; (d) harness/screenshot tests, prepush
  green, retag, docs + TUNING + CHANGELOG same commit, owner live check.
  Evidence (2026-12-22; **pushed `93891858`, live Deploy #545 success**): both load branches
  `setStatus("")` in boardpage.js (status pill/note mechanism kept for
  thinking/errors; restore + player Replay untouched; pane
  `data-bd="replay"` reuses `play()` since the player sits under the
  sheet scrim). Board chats: additive `activeChat/chatMeta/chats[]/pane`
  in `studylab:board:v1`, top-level = active chat (legacy restore
  byte-identical, migration in memory until next save), switch = swap
  (no duplicated scene), ephemeral new chat materialises on content
  (incl. manual drawing), grouped list, inline rename (`rn:1`, empty
  reverts to auto-title), delete active opens newest remaining, caps
  12 / ~1.6 MB prune oldest inactive never active/library with visible
  `setStatus` notice, quota failure surfaced, corrupt entries filtered,
  busy guards on new/switch/rename/delete, dormant clear re-scoped to
  active chat only (library + chats survive). Pane geometry: static
  248px >=1200 (sheet min(672px,92vw), collapse 420, pref saved),
  drawer min(300px,86vw) below (300/300/275 at 443/375/320), scrim,
  Esc order slash -> pack -> pane -> sheet, focus to New chat / back to
  toggle, aria-expanded/controls/current, inert when closed, 40px row
  actions, 44px New chat, header title hides <=340px. Panel: list moved
  from `#asLog` into `.as-pane` (static 264px full >=1100, drawer
  min(300px,86%) side/phone, conversation + composer stay visible,
  `A.view==="list"` retired, me/ws still replace log, handoff hides
  pane, persona lists separate), prominent New chat, inline rename
  `data-as="rens"` + additive session `rn:1` (`setMsgs` respects it),
  `pn` desktop pref, Esc pane-before-panel. Tokens only, no new hex,
  tokens.css unedited, stars-only unchanged, IDs/data-*/form names
  preserved (additive values only). Harness (real code, stub bundle +
  tutor, seed variants restored/manual/chats/corrupt/caps/big/panel):
  68 assertions passed; screenshots 443/375/320 dark/light/AMOLED +
  1024 + 1440 board and panel visually inspected (drawer widths,
  active bar, New chat contrast, AMOLED separation, no overflow).
  Gaps: formal owner exit unchecked (live programme: New chat/pane/
  restore/Library/sheet mostly pass, restored notice absent; Replay
  step-rebuild + marker leak → A–G, pending);
  `brain/architecture/03-state-and-routing.md` sync still owed if it lists
  sub-keys (storage documented in ai-assist.md + JS headers); search
  skipped in v1 by design (<=12 board chats); downgrade: old code saving
  drops inactive chats.
  [ ] Exit verified live on phone + laptop (R4 pane).

## Post-R4 fixes (2026-12-22) — reset live; fix-all A–K since pushed in `33787f80` (Deploy #559)

- [x] Reset/Browse fix (**pushed `5943dc80`, live, Deploy #546**): canvas
  Reset clears lesson/Replay (msgs/chats/library survive, reload cannot
  resurrect); original Browse libraries link only restored
  (guard-exempt, hint hidden, sign-up/Plus still guarded), addLibrary
  return imported host-side, library restored on every mount.
  Real-bundle harness 22 pass. Owner live click-through pending (incl.
  libraries.excalidraw.com CORS from neotechco.in).
- [x] Fix-all A–K implemented + merged in machine (**not pushed**):
  A completeness/confusion ladder/marker gate, F weak-model normalisers
  + fallback skeleton + capability matrix, J §13 audit implementations
  (citation support, omissions, work-ledger, `[[calc:]]`), I model
  routing (`pick:{provider}`, `info.providers`, `modelRouting`),
  B geometry/camera, C marker/Replay/student edits, E+H UI (variant A
  default; B/C owner pick), K teacher apps (Know/Critique/Deep/Agent,
  no task-runner/terminal), D docs truth. Tutor 230, eval 375,
  pack 1221, boarddsl 127. Re-run live ELI5 programme after push.
- [ ] Owner live check of fix-all after push (phone + laptop, UI
  variant pick, model selector honesty, complicated-topic ELI5).
- [ ] Ops parity: Lambda bundle redeploy (Lambda-native repair/memory);
  set
  ANTHROPIC_API_KEY / OPENAI_API_KEY only if paid selector options for
  every tutor user are intended (worker I cost warning).
- [ ] Phase 7 model escalation — waits for credit refill (above).


## Native whiteboard teacher N0–N9 (2026-12-23, base `33787f80` Deploy #559)

Contract: `brain/KIRO-HARNESS.md` header (board-native explanation +
question, related primitives or text-only, genuine wait, no default
step/concept counter or Replay/player/timer, capability ≠ keyword
intent, exact IDs, factuality + budgets hard). One task at a time,
backend first; mark complete only after its tests pass. Known-fail
fixtures are strict: XPASS fails the suite until the fixture is
promoted to a normal check in the task that fixes it. Never delete
or relax a fixture to get green.

- [x] N0 Correct docs contract + pin regressions (prepared, not
  pushed): KIRO-HARNESS/TUNING/CHANGELOG/this file; obsolete visible
  `concept 1/4` expectations replaced with stronger wait/no-counter
  assertions; strict known-fails below. Baseline before N0: tutor
  244, eval-assist 489, boarddsl 219, agentcore pass.
- [x] N1 Backend auth separated from intent (prepared, not pushed):
  safe tools by persona x surface, never keyword; explicit modes
  interactive/quiz/text-only/critique/full/navigation/stop
  (`teachMode`/`canonTeachMode`, server-validated in api/tutor.js);
  "Check my understanding" is formative, not quiz (true quiz hides
  rubric, omits draw grammar); text-only/greeting/thanks need no
  draw; no mandatory one-primitive/step floor/lifetime caps in
  interactive mode (related primitives share one concept, per-turn
  budget only); `lessonPlan` concepts typed {id,label}, topic apart
  from pedagogical instructions, coverage scoped to explicit
  deep/full/ELI5/agenda/confusion (plain DNS concise on every
  surface); board rules do not leak off-board. N0 N1 known-fails
  promoted to checks; labeled-edge fixture also promoted (the
  one-primitive filter was its cause; remaining N2 fixtures stay
  known-fail). Fixtures: eval-assist `n1 ...` + promoted checks.
- [x] N2 Typed decision/action/results, exact IDs (prepared on N1,
  not pushed): one typed envelope per turn
  (`validateBoardDecision`/`validateBoardResult`/`parseBoardEnvelope`
  in tutor.mjs, mirrored in agentcore.js; boarddsl
  `decisionFromCompiled` adapter; legacy DSL is only a parser adapter
  via `actionsFromDrawDsl`). Kinds tool/explain/ask/reply/wait/
  complete; actions {turnId,actionId,expectedRevision,op,payload},
  ops observe/add/connect/annotate/update/erase/highlight/focus/pan/
  group/newRegion; results {turnId,actionId,ok,revision,appliedIds,
  observation,warnings,error{code,message,recoverable}}. Labeled edge
  endpoints (fresh/existing/mixed, spaced labels) preserved; related
  primitives incl. dashed return arrow + board explanation/question
  accepted whole. `boardStateOf` takes canonical typed observations;
  legacy text only ids:/frame: declarations create known IDs (links
  never manufacture). Two draw blocks / draw+lookup / two lookups =
  typed repair, final ships one envelope (read first). Unknown/
  duplicate/stale-revision/malformed = actionable typed error, never
  substituted. Server-validated board fields in functions/api/
  tutor.js (`sanitiseBoardFields`). N0 N2 known-fails promoted.
  Fixtures: eval-assist `n2 ...`, agentcore/boarddsl n2 blocks.
- [x] N3 Durable state/grading/interruption (prepared on N2, not
  pushed): structured teacher session (sessionId/mode/canonical
  topic+concept/goal/plan/phase idle-running-waiting_answer-paused-
  stopped-done-error/pendingCheck{id,conceptId,question,
  visibleElementId,private rubric stripped from client copies,
  attempts}/lastGrade/boardRevision/turn+generation/action journal/
  region/camera) in tutor.mjs, mirrored agentcore.js, additive in
  studylab:board:v1 beside agenda/turnState (legacy migration).
  Typed grade correct/partly_correct/incorrect/uncertain/skipped:
  correct/explicit skip advance, wrong/partly/uncertain stay +
  verified recheck, grade failure retryable, duplicate answerId
  applies once. Pending commits only after host verifies actual
  canvas (drawLessons verifyLessonOnCanvas; chapterSuccess/grade
  deferred to onHostVerified; salvage/partial never commit).
  Waiting blocks internal continue/model/tool steps. Stop bumps
  generation + clears reveal/camera/pulse/continue/retry/playback
  timers, aborts call, releases appending; pause holds future
  steps, explicit resume restores waiting; reload/chat-switch
  restores waiting+camera without replay; reset clears pending/
  gates (no ghost). Canonical topic survives confusion/next/skip/
  short+multilingual answers; only explicit new topic replaces it.
  N0 N3 known-fail promoted. Fixtures: eval-assist `n3 ...`,
  agentcore fake-clock gate, boarddsl host-contract block.
- [x] N4 Native scene observation/execution (prepared on N3, NOT
  pushed): boarddsl `observeScene`/`sceneRevision`/`createNativeBoard`
  — actual ids/standalone+bound text/bounds/bindings/owner
  (teacher/student/library)/selection/viewport/region/question/
  revision, whole-record cap with explicit omissions, overlap/dangling
  warnings; empty/unreadable board never falls back to a stale
  skeleton. Typed ops add/connect/annotate/update exact-id/erase
  teacher-owned (dependents detached, student/library preserved,
  clear-all only explicit confirmed)/highlight/focus/pan/group/
  newRegion, actionId+expectedRevision idempotent (session journal),
  mandatory post-inspection (missing/failed inspect = typed failure,
  never success), native captureUpdate undo (versionNonce touched).
  Ordinary follow-up/chapter/check-grade patches the persistent scene
  (`applyCompiled`, new region below actual bounds, mixed-endpoint
  arrows re-routed) — no mergeDSL, no remount; legacy player only
  first lesson/demo/explicit replay. Host sends typed observation +
  boardRevision; server `boardStateOf`/api sanitiser preserve
  bounds/owner/viewport/region/selection/warnings into model context.
  Fixtures: boarddsl `n0 N4` promoted + `n4 ...` fake-API
  mutate/inspect/undo tests, eval-assist `n4 ...`, real-bundle
  browser harness (443px follow-up, Undo button, clear).
- [x] N5 Real live loop + on-board UX/camera (prepared, not pushed):
  teachLoop observe→choose→validate→execute native→inspect→typed
  feedback→bounded correction→explanation+question on canvas→wait;
  missing/failed inspection never ok/waiting; no default
  Step/Replay/Next/Previous HUD or timer (explicit menu replay only,
  Exit replay); compact answer bar, panel state preserved,
  new-region pan respecting manual navigation/reduced motion/mobile.
  Fixtures promoted; mocked three-turn DNS browser E2E 443+1440.
- [x] N6 Factuality/labels/memory/recovery (prepared, not pushed):
  semantic rubric (`verifyConceptFacts`) rejects/repairs false DNS
  ("stores all website pages and processes HTTP requests"), HTTP/TLS/IP
  and TCP/UDP false roles on every surface (quiz distractors exempt);
  correct/negated/hedged/unknown pass; final round replaces the false
  sentence with the known-correct statement. No synthetic filler
  (fallback = honest retry; missing parts labelled not-covered).
  Labels: escaped whitespace decoded before cleanup, ordinary `n`
  kept, grapheme-aware wrap/measure, long Hindi/Unicode fits whole,
  oversized ellipsized + geometry-flagged. Actual-scene postflight
  (`verifySceneGeometry`) with deterministic move/grow correction and
  re-inspection; compile once. Memory only from accepted, verified
  replies with consent (rejected proposals dropped everywhere, pending
  consent expires, tombstone/expiry kept). Canonical topic survives
  confusion/assessment/Hindi-Hinglish. Fixtures: eval-assist `n6 ...`
  (n0 N6 promoted), boarddsl `n6 ...`.
- [x] N7 Providers/OpenRouter, budgets, telemetry: configured
  eligible `ext:` model pick honoured for Assist/Neoco through the
  authorized registry (opaque ids, no client URL/key), unauthorized/
  cross-user/unconfigured/paid-not-enabled refused with a reason
  before quota, no silent paid switch (ext = no fallback).
  Normalized finish/usage/tool/continuation contract, one cancel
  signal + deadline/budget across primary/fallback/repair/stream,
  atomic quota + server logical turn ids, bounded free reports,
  telemetry without secrets/prompts, labelled context estimate.
  Fixtures: tutor test `n7 ...` (n0 N7 promoted, 0 known-fail).
- [x] N8 Async/persistence/replay safety: every async completion
  (mount/bundle/library/chat apply/ask/export/knowledge/theme) guarded
  by state identity + chat generation + mount generation, stale mount
  handles destroyed; canonical scene only persists (live
  non-ephemeral elements, referenced files, camera
  scrollX/scrollY/zoom in additive `scene.appState`), pulses/
  tombstones never saved, partial stagger never overwrites canonical;
  prune past 12 chats/~1.6MB moves victims to a bounded exportable
  stash (`studylab:board:v1:pruned`) with Export/Restore/Delete banner
  and near-cap warning, never silent loss; explicit replay/demo
  snapshots canonical scene/camera/lesson, replay never overwrites
  storage, exit restores snapshot + student work added during replay;
  reset clears pending check/agenda gates/lastAsk/replay (no ghost);
  delayed callbacks (160ms stagger, camera RAF, pulse/laser,
  continue/retry/playback) tracked and cancelled on
  Stop/chat-switch/reset/teardown; manual pan/zoom interrupts teacher
  camera mid-animation. Fixtures: boarddsl `n8 ...` host harness (real
  boardpage/agentcore/boarddsl in vm, fake DOM + controllable mount).
- [ ] N9 Integrated cross-surface/CI/live release: dedicated suites
  + deterministic mocked-model browser E2E in CI, editor/DSA/lab/
  Neoco/admin matrix, live Gemini Flash DNS correct-then-wrong run.
  Local part prepared on N8, NOT pushed: check.mjs section 14
  requires eval-assist + pack-evals --strict + cross-surface (42) +
  browser-e2e mocked (17) in npm test/CI (no workflow-file push,
  403-known); prepush runs the same. Live Gemini/browser/device/
  deploy verification still open — brain/RELEASE-N9.md. Do not
  check this box until the live run passes.
