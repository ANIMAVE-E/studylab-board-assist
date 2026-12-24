# Tuning guide: where to look and what to change (handoff, Dec 2026)

### 2026-12-23 — AI Assist & Board UI visual fixes (verified in headless Chrome)
- Shared AI Assist (`public/study/assist.css`): reset `flex-direction: row` and `flex: none` on `.as:not(.is-neoco) .as-ask` so the composer no longer stretches vertically to ~190px; removed `-4px` negative margin causing `"AI Assist142 left"` header overlap; added safe-area bottom margin on `.as-shelf`.
- Board AI Assist (`public/study/boardpage.css`): added explicit `--font-sans` on `.bd-chat`/`.bd-teacher`; widened desktop sheet (`>=1200px`) from 560px to 584px (492px inner composer) so laptop renders the single-row composer & model label instead of tripping the 470px phone breakpoint; docked `.bd-chat.is-agent-pop .bd-app` in flow above messages instead of overlapping the composer at `bottom: 150px`; anchored `#bdEffortMenu`, `#bdPaceMenu`, and `#bdOpts` cleanly above the full composer card; normalized bare header icons, mobile safe-area spacing, pack divider, compact error card with inline Retry, and Check answer bar stroke send icon.

### 2026-12-23 — Excalidraw AI Teacher reliability & open-topic grading fixes
- Backend (`functions/api/tutor.js`, `tutor-server/tutor.mjs` + synced `public/lab-deploy/tutor.mjs`): release `entryKey` turn lock on failed/aborted turns (`expireTurn`); fix `exchange` message order on repair rounds and preserve `b.attachments` in `streamAnimave`; raise `metaLow` board token floor to 4096; relax `verifyIssuedBoardEffect` float/point/hex tolerances; accept `finishReason: "stop"` with valid `teacher_decision` tool calls; allow model-judged `correct` mastery on non-DNS/non-arithmetic topics when backed by quote + reasoning + non-hedged answer (`parseBoundGrade`).
- Frontend (`public/study/boardpage.js`, `public/study/boarddsl.js`, `public/study/index.html`): fix literal `\\u2026` in `explanationText`; fall back to prose/`[[draw]]` when `boardDecision` is omitted but text exists; clear `stopped` phase on new learner messages; relax `postInspect` geometry/points tolerance to 4px.

### 2026-12-23 — AI Assist and Excalidraw audit review

- Board documents use an authenticated per-board revision API and an account-scoped IndexedDB outbox. The Chats pane shows sync status and offers JSON import and export. Conflicting edits to the same field preserve a copy in Chats. Unowned legacy snapshots move to an unowned quarantine.
- Model selections retain their exact provider ID. Meta setup adds a credential. Settings > Providers manages individual credentials with revision checks. Rotation verifies the new credential before replacing the stored one.
- Open-ended answers receive feedback with mastery unverified. Deterministic checks currently cover simple integer arithmetic.
- Dot owns test execution, builds, and live verification for this review. See [the audit handoff](features/assist-board-audit-review.md) for the remaining acceptance work.


### 2026-12-23 — independent PR #43 regression repair and model-in-place tests
- Correct native relation acknowledgement and focused effect evidence, exact visible Check binding, bounded accepted-ACK replay, no forced questions, and verified native geometry/style/cancel behavior. Preserve learner-owned work during async rollback and continue teaching when mastery is uncertain. Keep the existing composer.
- Coherent account board merging, scoped recovery, quota and account deletion checks, owner-verified legacy export, atomic model/effort preference and authenticated memory; server-scoped provider credential origin and encryption. Document `studylab:recovery:<uid>` as an account-tagged pending-progress recovery key, excluded from normal progress merge.
- Required deterministic CI fixtures now include actual tutor API + SQLite journal + native adapter with synthetic model decisions: DNS, complex load balancer, validated text adapter, tampered ACK and duplicate-ACK replay. See [audit review](features/assist-board-audit-review.md) for exact contract and deployment configuration. Real browser/two-device and live-provider acceptance remain separate; no paid calls.

### 2026-12-23 — simplified board Assist composer controls
- Remove quick shortcuts/demo strip and duplicate title/settings. Pace is a real persisted playback control with icon and compact picker; modes and pack retain actual callbacks. Agent activity, true context estimate and effort now appear below the card; style is scoped to the board. Only supported idle slash tips cycle, respecting reduced motion. Memory stays available separately. No backend or Neoco changes. JS syntax and source checks verified; full CI and visual acceptance pending.

### 2026-12-23 — Connect Meta API dialog visual alignment
- The native Meta connection dialog lives in the top layer outside the Assist chat's inherited dark tokens; give only this dialog its own approved Kiro gradient/graphite, violet focus/active color and 16px shell. Native password field, multi-select checkboxes/details, selected models and Load/Save/Cancel keep their existing semantics. Header close uses the same secure dispose; modal body, long model labels and footer are scroll-safe at narrow phone widths, with 44px touch rows, keyboard focus and forced-color fallback.
- Error status remains truthful/readable (including HTTP 424); no provider request/routing, credential persistence or backend changes. Mocked dialog UI checks verified open/focus, registry request, error rendering, re-enabled actions and key clearing/focus restore; 10/10 isolated checks passed, three source contract regressions added for full local CI. Actual browser/provider acceptance remains unverified.

### 2026-12-23 — AI Assist composer controls and mobile shelf
- KiroCrew ContextShelf.tsx uses measured compact bands and keeps effort distinct from the truncating model label. The AI Assist shelf now uses an actual capability-bound custom reasoning listbox with selected state, keyboard navigation, Escape/return-to-trigger, and outside dismissal; no visible native browser dropdown on Assist. The existing shared effort setter/API contract remains in place. Non-Meta/unknown capability handling remains honest. Narrow phone/dock uses the verified Meta mark only for the server's Meta route/provider metadata; desktop preserves model name and actual accessible title. Meta mark source: Simple Icons meta.svg (blob d9a1631d1a704ffa2d0c7dd79eb5270e4a8f2dca; CC0, trademark remains Meta's).
- Board Teach opens the existing Pack/Mode/Slash/Pace/Memory controls as a bounded anchored popover above the composer, not the widening side drawer. Shared Assist options use their existing actions and anchored popover; Plus, model and effort menus remain separate. AI Assist dark chrome uses the approved Kiro graphite/violet palette scoped away from Excalidraw and the other product. Mobile uses non-wrapping shelf and container responsive labels.
- Validation: syntax parse and 16 extracted deterministic UI assertions passed (capability restrictions, Meta identity, exact glyph, menu selected focus/keyboard/escape/disabled state, setters and narrow CSS). Five source/contract regressions added to boarddsl for CI. Full local suite and actual visual acceptance remain pending because the agent workspace was read-only; no real provider or live browser calls.

### 2026-12-23 — exact approved AI Assist composer visual correction
- The owner-approved standalone composer artifact is the visual contract, not the site's previous icon sprite or simplified shell demo. Match literal single-path plus/up glyphs, 1.65 stroke, neutral graphite gradient, 16px radius, 9px padding, 32px outlined plus, 34px violet Send, 44px writing area and inset attached 12px shelf. The exact narrow layout moves the textarea up at a 470px container or viewport (including a 441px dock); the model name shortens rather than pushing effort onto a new row. Light mode keeps equivalent existing theme tokens.
- Only the AI Assist composer is changed; real teaching/model, context, effort, microphone, Send/Stop and safe Queue are preserved. No invented approval setting, environment or project data. Neoco shell, backend, teacher guardrails and native board are unchanged.
- Pinned source regression: 335 board checks pass (three new checks cover exact glyphs, geometry and narrow shelf). Actual offline Chromium rendering was attempted but the installed launcher has no browser binary; no pixel-perfect live verification or paid model test claimed. Owner verifies production visuals.

### 2026-12-23 — approved compact AI Assist composer
- Introduced the owner's approved KiroCrew-style standalone composer with one-row/multiline adaptive input, accessible plus menu, real context/model/effort shelf, mic and send/stop states across the existing AI Assist composer hosts. The board uses a safe, single queued draft that releases only after verified terminal success and holds/skips on pending checks, failure, stop or session switch. Existing teacher/backend permissions and native canvas are unchanged.
- The full KiroCrew-style desktop shell is a separate Neoco AI target; do not redesign AI Assist's entire chat shell. Unsupported live steering, screenshot or environment controls are not fabricated.
- Local evidence: board 332 passed, cross-surface 46, mocked E2E 17, agentcore passed; full prepush/CI separately verified before release. Real visual acceptance remains owner testing.


### 2026-12-23 — learner-controlled teaching and Meta model effort
- Native board teaching follows learner-directed pacing; checkpoints, teaching sequence, examples, questions and feedback are model decisions. A verified terminal grade no longer forces a new question. The legacy outline is opt-in rather than inferred solely from a broad topic.
- Meta Model API reasoning settings expose only Low, Medium, High, Max per selected model. Chat Completions sends the exact selected level and a bounded completion-token allowance; default Low, no exposed sampling knobs. Owner registry choice refresh updates the shared model picker so an explicitly selected model does not disappear into Auto.
- Regression coverage: mocked full-topic board turns complete without a Check, bound feedback completes without a new Check, and JSON/SSE Meta requests preserve effort. Security, exact target validation, budget and cancellation gates remain. Live provider/visual acceptance requires authenticated production verification.


For whoever works on the site next (Kiro Crew, a person, Neoco AI). Read `AGENTS.md` first (the rules), then
`brain/INDEX.md` (every file), then `brain/LESSONS-LEARNED.md` (what went wrong before). This page is the short list of
the knobs: the file, the function or constant, and the test that proves a change.

- **Native provider + presentation follow-up (2026-12-23):** supported OpenAI-compatible, Gemini, Anthropic and Meta Muse endpoints receive the registered `teacher_decision` tool; its exact normalized response passes the same typed decision, permission, grade and revision validator. Unknown or unsupported providers keep the text decision adapter; same-provider schema retry counts against the shared budget. One cursor now persists across decisions, glides between targets and draws shape/arrow previews and grapheme-by-grapheme text before native acknowledgment; Stop, cancellation, manual pan and reduced motion clean up previews. Meta setup uses a real model select, synchronized manual ID input and encrypted registry save. Actual browser and paid-provider acceptance must be confirmed separately.

- **AI Teacher target implementation, 2026-12-23 (review branch):** security and provider selection are credential-scoped; explicit unavailable models are refused, rejected/truncated responses cannot grade, mutate or store memory. The typed `teacherLoop:true` protocol accepts one model decision at a time and feeds verified native Excalidraw observations back through `SL.agent.runBoardTeacher`; explicit Check + bound typed grading controls progression. Native executor verifies actual effects, waits for delayed acknowledgment, uses scoped rollback, protects learner work and checks layout. The single teacher cursor shows visible drag/arrow/text previews coupled to actual native changes, not synthetic OS mouse input. Stop, current-turn/session guards, scoped memory and persistent request budgets protect shared surfaces. Strict text adapter works across compatible providers; native provider function-call dispatch and Lambda typed-loop route are still unsupported. Deterministic tests and full GitHub CI are required before deployment; real provider acceptance is not claimed and no paid API calls were made.

- N7 providers/budgets/telemetry (2026-12-23, prepared on N6, NOT
  pushed): authorized registry `lib/providers.js`
  (`resolveProviderPick`/`registryChoices`; own DB providers +
  `OPENROUTER_API_KEY`/`OPENROUTER_MODELS` + `TUTOR_PROVIDER_REGISTRY`
  naming key env vars; free=all users, paid=admin unless users=all;
  refused with reason before quota, ext = no fallback/paid switch).
  Normalized contract in tutor.mjs (`normalizeProviderResult`,
  `providerRequestBody`, `createTurnBudget`, `createRepeatGuard`);
  `callModelResult` + streaming metadata/progress in
  functions/api/tutor.js; atomic quota claims (`claimDailyQuota`/
  `claimFollowUp`/`claimFreeReport`, server logical turn ids).
  Tests: tutor `n7 ...` (n0 promoted, 0 known-fail).
- N6 factuality/labels/memory/geometry (2026-12-23, prepared on
  N5, NOT pushed): tutor `verifyConceptFacts`/`repairConceptFacts`
  semantic rubric (DNS/IP-TLS/HTTP/TCP-UDP/LB/cache false roles;
  negation/hedge/misconception/quiz-distractor guards) wired into
  verifyLesson + enforceReply all surfaces + agenda verifier; final
  round known-correct replacement. `fallbackLesson` honest retry, no
  filler boxes; missing parts labelled not-covered. Labels:
  escaped-whitespace decode (TeX-safe), grapheme wrap/measure in
  boarddsl, MAX_LABEL 160, oversized ellipsis + geometry flag.
  Postflight `verifySceneGeometry` + native-executor deterministic
  move/grow correction + boardpage inspect; compileBlocks once.
  Memory: accepted+verified+consent only (enforceReply/repair loops/
  agentcore/boardpage deferral; pending consent 7d expiry).
  Canonical topic: Hindi/Hinglish strip, assessment/confusion inherit,
  no word-cap truncation. Tests: eval-assist `n6 ...` (n0 promoted,
  0 known-fail), boarddsl `n6 ...`.
- N4 native scene observation/execution (2026-12-23, prepared on
  N3, NOT pushed): boarddsl `observeScene`/`sceneRevision`/
  `createNativeBoard` (adapter: getElements incl. deleted,
  getAppState, updateScene captureUpdate IMMEDIATELY/NEVER,
  appendSkeletons capture immediately/never, highlight/focus/pan).
  Actual ids/text/bounds/bindings/owner/viewport/region/question/
  revision; no stale skeleton fallback anywhere in boardpage
  (boardStateText/sceneSummary/geomOf live-only). Typed ops
  add/connect/annotate/update/erase/highlight/focus/pan/group/
  newRegion: atomic batch validation, actionId journal (teacher
  session) at-most-once, expectedRevision stale = typed failure,
  post-inspect required, erase teacher-owned only + dependents,
  student/library/files preserved, undoable (touch versionNonce or
  Excalidraw history ignores the mutation). Ordinary follow-up/
  chapter/check-grade: `applyCompiled` patches persistent scene
  (compile raw block vs exact live knownIds; no mergeDSL/remount).
  Ask/repair send typed boardState + boardRevision; tutor
  `boardStateOf` + api sanitiser keep bounds/owner/viewport/
  warnings in model context (bundle copy synced). Tests: boarddsl
  `n4 ...` fake-API + promoted n0 N4, eval-assist `n4 ...`,
  real-bundle harness n4 (443px, no remount, Undo, clear).
- N3 durable teacher session/grading/interruption (2026-12-23,
  prepared on N2, NOT pushed): structured session in tutor.mjs
  (`cleanTeacherSession`/`migrateTeacherSession`/
  `classifyLearnerTurn`/`parseCheckGrade`/`applyCheckGrade`/
  `commitPendingCheck`/`beginTeacherTurn`/pause/resume/stop/reset,
  mirrored agentcore.js + `createTurnGate` fake-clock gate).
  Additive `teacherSession` in studylab:board:v1 (active + chats[])
  beside agenda/turnState; rubric stripped from client/API copies.
  Grade outcomes correct/partly_correct/incorrect/uncertain/
  skipped — wrong never advances conceptIndex (host
  `finishCheckGrade` + server `enforceReply` grade/session echo).
  Pending Check commits only after host canvas verification
  (boardpage `verifyLessonOnCanvas`/`commitSessionPending`;
  chapterSuccess deferred to onHostVerified). Waiting blocks
  internal steps; Stop invalidates generation/timers/reveal/
  camera/pulse/abort/appending; pause/resume/reload/reset/chat-
  switch have no ghost question/replay. Canonical topic survives
  confusion/next/multilingual. Tests: eval-assist `n3 ...`,
  agentcore fake-clock, boarddsl host block.
- N2 typed decision/action/result contract (2026-12-23, prepared on
  N1, NOT pushed): one typed envelope/turn in tutor.mjs
  (`validateBoardDecision`/`validateBoardResult`/`parseBoardEnvelope`/
  `actionsFromDrawDsl`, mirrored agentcore.js; boarddsl
  `decisionFromCompiled`); legacy [[draw]] DSL is only a parser
  adapter. Exact IDs + revision validated after normalization, before
  execution; unknown/duplicate/stale/malformed = actionable typed
  error, never substituted. `boardStateOf`: canonical typed
  observation {revision,elements,relations,question}; legacy text
  only ids:/frame: declarations create known IDs, links never
  manufacture. Two draw blocks / draw+lookup / two lookups repair;
  final ships one envelope, read before dependent write. Labeled
  endpoints + dashed return arrow + board text/question preserved.
  `enforceReply` returns `decision` + typed `toolResult`
  (appliedIds empty until host executes, N4); api/tutor.js
  `sanitiseBoardFields` server-validates board fields. Knobs/tests:
  eval-assist `n2 ...`, agentcore/boarddsl n2 blocks.
- N1 backend auth separated from intent (2026-12-23, prepared on
  N0, NOT pushed): safe tools = persona x surface (`routePacks`/
  `offeredTools`), never keyword; explicit `teachMode`
  interactive/quiz/text-only/critique/full/navigation/stop
  (server-validated `teachMode` field in functions/api/tutor.js).
  Check-my-understanding = formative teaching; true quiz hides
  rubric + omits draw grammar; text-only/quiz/critique/stop draw
  is repaired/stripped, capability itself stays authorized. No
  one-primitive/step-floor/lifetime caps interactive (related
  primitives share one concept; per-turn budget in
  `normaliseDraw`); waiting after Check ends turn, not drawing.
  `lessonPlan`: typed {id,label} concepts, topic stripped of
  pedagogical instructions, coverage only explicit deep/full/
  ELI5/agenda/confusion — plain DNS concise everywhere. Board
  grammar/rules never leak to Neoco/editor/DSA/lab. Knobs:
  `teachMode`, `lessonPlan`, `BOARD_TEACH`/`BOARD_DRAW`,
  `steeringLines`, `enforceReply` in tutor.mjs (+ bundle copy).
- N0 native-teacher contract + regression fixtures (2026-12-23,
  prepared on `33787f80`, NOT pushed): canonical contract is
  board-native explanation + question on the editable canvas, related
  primitives or text-only per concept, genuine wait, **no default
  Step/concept counter, Next/Previous, Replay/player or timer
  playback** (explicit inside-menu replay only). Docs corrected in
  KIRO-HARNESS (header contract + §5.1 rows 2/13/15/17/24/32 + caps),
  this file, CHANGELOG, `specs/ai-agent/tasks.md` (N0–N9 checklist +
  known-fail list). Obsolete visible `concept 1/4` test expectations
  replaced with stronger wait/no-counter assertions; desired
  behaviour that does not hold yet is pinned as **strict known-fail**
  fixtures (`knownFail`/`todo` helpers in tutor test, eval-assist,
  boarddsl, agentcore — XPASS fails the suite until promoted, so
  nothing is silently suppressed). No production code changed in N0.
- Fix-loop teaching turn (2026-12-22, **pushed `33787f80`, Deploy
  #559**; supersedes "prepared, NOT pushed" notes for fix-all /
  fix-long / fix-loop below): one board turn = ONE concept, ONE drawing action/step,
  ONE explanation, ONE open Check, then STOP/wait. (That
  one-primitive limit is itself superseded by the N0 contract above;
  N1/N2/N5 remove it.) Validator accepts
  one-step-and-wait (`verifyTeachingTurn`/`verifyLesson oneStep`);
  minimum-step floors removed for board teaching; deterministic
  completion never invents content (honest retry / one curated concept).
  Safe draw tool authorized by board surface/safety, never keyword-gated
  (`routePacks`/`offeredTools`); agent chooses from request + compact
  `<board_state>` ids/labels/links. Agenda chapters split into concept
  queues (`chapterConcepts`, `conceptIndex`, concept-wait echo); chapter
  done only on recap progress line; stop-after/outline preserved.
  Exact object ids only: unknown id = structured `unknown_id`
  TOOL_RESULT repair, never nearest/label-merge substitution.
  DNS factual verifier (`verifyDnsFacts`: cache/TTL, resolver->root->
  TLD->authoritative, A/AAAA/CNAME) + stronger unsupported-claim
  labelling. Client: resumable `turnState` (goal/conceptIndex/boardIds/
  pendingQuestion, additive in `studylab:board:v1`), short-request goal
  inference, immediate Stop (abort + stopSeq, no late draw), cumulative
  board merge preserving student edits, observe-inspect-correct once via
  `SL.agent.teachLoop` + geometry verify. (N5 superseded the
  synthetic loop: normal turns now execute native actions and inspect
  the rendered scene; compiler errors are honest typed feedback for
  one provider repair, never a fake execute/inspect.) Labels: literal `\n`/`<br>`
  breaks preserved through clean/wrap; sizing rewrap/grow, freedraw
  height by lines, Image: prefix measured, label-fit/ellipsis verify.
  Tests: eval-assist fixloop block, boarddsl fixloop block, agentcore
  teachLoop unit. Owner live check with Gemini Flash still pending.
- Board UI3 (2026-12-22): player card left on laptop, Assist FAB top-right under top bar, sheet 560/820/840/980px by open panes (board visible+clickable beside it), phone 82dvh. Knobs: UI3 block at end of boardpage.css; chromeInsets() in boardpage.js.
**Assist rewire R1–R4 (2026-12-22, base live `b28769ef`; plan + state).**
Contract: [`KIRO-HARNESS.md`](KIRO-HARNESS.md) — one source of truth for the
Kiro-style harness (core principle: teach the AI how to use tools; whichever
model is given is its brain; work within the rules, not bounded by them;
clarity wins — every Excalidraw tool according to need, §5.1 complete table).
- Gap-fix A backend (2026-12-22, in machine, NOT pushed; base `1089215d`):
  `<lesson>` stream leak guard (`lessonStreamStripper`/`stripLessonTags`
  in tutor.mjs + agentcore mirror), truncated-takeaway repair/finish,
  stale-pick -> Auto (`isStaleModelPick`/`sanitisePick` in
  functions/api/tutor.js), P1 #6 lesson-state compaction, #7
  mastery/confusion `signals` contract, #8 citation support+coverage,
  #9 planning checklist. Knobs/tests: tutor-server/eval-assist.mjs
  gapA block, tutor-server/test.mjs gapA block, scripts/test/agentcore.mjs.
  Pending other workers: persist `signals` client-side, retag
  agentcore.js in index.html.
- R1 Kiro harness documentation — **pushed `16b35583`, live (docs only)**:
  KIRO-HARNESS.md linked from MINDMAP/README/AGENTS, tasks.md R1–R4 section.
  Formal owner exit still unchecked.
- R2 Backend wiring — **pushed `98ab787d`, live (#544)**: `enforceReply`
  in answer + streaming (buffered hint/quiz, done-replacement, one repair
  round in the counted question), `offeredTools` from prompt assembly,
  memory write path with consent chip/tombstones/decay, `<think>` strip + credit phrasing, context model/fallback +
  panel admin row. Evidence/gaps: tasks.md R2. Owner live check pending.
- R3 Board tool-selection + layout/routing engine — **pushed `cfa5a6fd`,
  live (#544)**: deterministic compiler (return lane, elbow
  channels, ports, label placement, frame chapters), scene-native
  laser/highlight/clear + camera insets/zoom clamp host glue,
  `BOARD_DRAW` per-tool use/not-when (430 tok), `scripts/test/boarddsl.mjs`
  101 tests + real-bundle harness screenshots. Evidence/gaps: tasks.md R3.
  Knobs: `GAP_MAIN/GAP_CROSS` (88/52) + `PORT_SPACING` (26) +
  `EDGE_LABEL_FONT` (20) + palette in `boarddsl.js`; camera in
  `boardpage.js fitCamera()`: step zoom clamp [0.5,1.1], overview/
  recap [0.1,1.1] whole-diagram, chrome insets measured from DOM
  (toolbar/player/FAB/status/sheet). Return edges route near-side
  (geometry fix B+C, 2026-12-22, fix-all tree, not pushed).
- Deploy/library fix (2026-12-22, pushed `e5651b8e`): netlify-proxy
  forged case deterministic (flip FIRST signature char; last char has 2
  padding bits → ~1/16 flake in check.mjs §13) + zero-signature case;
  boardpage.css library safeguard — sheet open lifts native chrome
  (.App-top-bar/.layer-ui__wrapper) to z91 between scrim 90 and sheet 92,
  library panel .sidebar z93, so the library toggle stays clickable and
  the library fully usable; Browse-libraries link restored later same
  day (see reset/browse fix below).
  Deploy lesson: deploy.yml cancel-in-progress cancels a running deploy
  when the next push lands — push once, wait, judge only the latest run.
- Deploy fix 2 (pushed `5e2918a9`, deploy #544 success): R1–R3 + library fix were
  pushed (`16b35583`/`98ab787d`/`cfa5a6fd`/`e5651b8e`); CI failed only
  board DSL tests. Cause: repo `"type": "module"` + `createRequire()` of
  the `boarddsl.js` IIFE = empty namespace in CI, CJS success in a partial
  tree without package.json. Loaders now import + `globalThis.SLBoardDSL`
  (`scripts/test/boarddsl.mjs`, `tutor-server/eval-assist.mjs`); prepush
  stages the suite under `type: module`; check/prepush print suite tails.
  Lesson: partial trees must reproduce CI's module context, not just files.
- R4 Assist UI — **pushed `93891858`, live (Deploy #545 success)**: restored-board
  notice removed both branches (`setStatus("")`; restore/Replay/status
  mechanism kept, pane `data-bd="replay"` added); board chats in a left
  pane (static 248px >=1200, drawer min(300px,86vw) below) with additive
  `activeChat/chatMeta/chats[]/pane` sub-keys in `studylab:board:v1`
  (top-level = active chat, switch = swap, caps 12/~1.6MB prune oldest
  inactive with notice, library never pruned, clear re-scoped); panel
  list moved into `.as-pane` (static 264px full >=1100, drawer in
  side/phone), additive session `rn:1` rename + `pn` pref. Stores stay
  separate. Evidence/gaps: tasks.md R4. Knobs: caps in
  `boardpage.js saveNow()`, breakpoints in boardpage.css/assist.css.
- Fix-all C (in machine, not pushed): marker sanitise at render/save in
  `boardpage.js stripMarkers()` + `assist.js stripMarkers()` (code
  examples kept in assist); Retry button derived from
  `promisesRetry()` so words and button never disagree; Replay =
  `play(true)` rebuild via `showStep(0,"rebuild")`; chat explanation =
  `composeLessonText()` (narrations + Check last, old chats enriched);
  student edits captured in `captureEdits()`/re-applied in
  `applyEdits()` (capture BEFORE `S.step` moves or unrevealed steps
  read as deleted), edge/index labels follow in `followLabels()`.
- Assist UI redesign E+H (in machine, not pushed): Variant A "Quiet
  column" default + KiroCrew-measured rail/pane/composer in
  boardpage.css + assist.css (tokens only, touch >=44px; variants B/C
  owner-pick screenshots only). Model selector sends `pick:{provider}`
  (worker I contract; unavailable = disabled "Not set up on the
  server" from `info.providers`); context % is a labelled client
  estimate (128k window), not server usage.
- Reset/Browse fix (**pushed `5943dc80`, live, Deploy #546** — owner live click-through still pending): user canvas reset (live
  elements -> 0 outside internal clears) clears lesson/Replay in
  `boardpage.js onChange/resetLesson`; original Browse libraries link
  restored only (guard-exempt, hint hidden), addLibrary return imported
  host-side, library restored on every mount (wrapper drops
  libraryItems/onLibraryChange). Knobs: `expectInternalEmpty`,
  `validLibraryUrl` allowlist, `syncLibrary` sidebar-click capture.
Sequence: one phase → push → owner checks live → go → next. Do not start a
later phase's code inside an earlier phase's push.
- Full test programme 2026-12-22 (offline suites all green: prepush 34 ok/
  1 skip, boarddsl 101, tutor 202, eval-assist 300, pack-evals --strict
  1218; diagram audit 4 complicated topics; live board tests): defects =
  return-edge routing mess, zoom-floor 0.5 cropping + 8px edge labels,
  chrome occlusion, internal `[[web:]]`/`[[lesson:]]` marker leak, Replay
  showing final diagram at step 1, complicated topics truncated/second
  halves dropped, chat holding only the Check question. **Fix-all A–K
  for these is implemented + merged in machine — not pushed** (tutor
  230, eval 375, pack 1221, boarddsl 127); owner live check pending.
- Honesty ledger (do not overclaim): Kiro audit = full census + systematic
  sampling, NOT literally every line of 33,407 KiroCrew files, upstream
  delta `b1f3211d` unaudited; Lambda bundle
  redeploy pending (no Lambda-native repair/memory until then, Cloudflare
  proxy final-strips only); Phase 7 escalation not built, waits for
  credit refill.

**AI steering/slash/hooks/lesson/memory (Phases 3–6, 2026-12-22 — live;
formal phase exits still owner-pending).** On top of Phase 2 packs, one
shared harness for Neoco + Assist (`tutor-server/tutor.mjs` ≡
`public/lab-deploy/tutor.mjs`): steering tiers — `ALWAYS_CORE` named parts
≤800 tok/variant with demotion lint (`lintSteering()`, `STEERING_BUDGETS`),
`PLAYBOOKS` debug/exam/proof/design-review (≤1/turn, scoped, exam never
double-loads with `/exam`), `SLASH_MODES` `/quiz` `/eli5` `/deep` `/exam`
(server-authoritative parse, scope never widened, `x-tutor-slash` + JSON
`slash`/`playbook`; composer menu+chip in panel and board sheet), admin-only
included-context (`contextBreakdown()` counts/labels only, `x-tutor-context`
header + JSON `context`; R2 adds model/fallback opts and a panel admin
row). Hooks/verifier: pure `HOOKS` registry (`validateToolCall`,
`validateActions`, `stripSolution`, `checkCitations`, `stopCheck`,
`verifyLesson`) — **R2 enforces them** via `enforceReply` in `answer()`
and streaming completion; see tasks.md R2. Lesson specs:
deep board turns plan in a hidden `[[lesson]]` obj/mis/check block (stripped
from prose by `boarddsl.js extract().specs`), repair
current/expected/unchanged, frame chapters + recap frame, Check-my-board over
`summarizeScene()`; DSL prompt grammar canonical (`step: ::`, `highlight:`,
`frame id[Chapter] {a, b}`, kinds client/service/db/cache/queue/note,
`layout: lr|tb`, `BOARD_DRAW` 350 tok then, 430 tok since R3) with a tolerant compiler (both step
grammars, `hl:`, `frame: Chapter`, bare `clear`, `|server`, chained edges,
`layout: array|list|tree`). Memory: `mm` sub-key in `studylab:aiAssist`
(≤60 items, ≤4 lines/turn, `<learner_memory>` ≤900 chars, admin/helper/
summary/report excluded, What-I-remember UI with Forget/Pause) — **write path
write path wired in R2** (`[[remember:]]` proposal -> consent chip ->
`memory.add()`, tombstones, decay/consolidation; style inference and 6.4
guided/autopilot not built). Guards after R2/R3: `eval-assist.mjs` 300
passed, `pack-evals.mjs --strict` 1218 passed, tutor tests 202,
agentcore 7, boarddsl 101, consent-chip harness green 443
dark/light (stubbed bundle/API only).
Docs: `specs/ai-agent/tasks.md` Phases 3–6 + R2 (evidence+gaps per task),
`architecture/11-ai-tutor.md` §25–26, `features/ai-assist.md` §26, design
note, `MINDMAP.md`. R1–R4 all pushed/live (#544/#545); reset/Browse fix
fix-all A–K implemented in machine, not pushed. Phase 7 still waits for
credit refill.

**AI packs/router (Phase 2, 2026-12-22).** Prompts are Powers-style packs as data
(`PACKS` + deterministic `routePacks()` in `tutor-server/tutor.mjs` ≡
`public/lab-deploy/tutor.mjs`): `core-teach` always-on (steering 207 tok), domain
`site-nav`/`editor-debug`/`dsa-coach` (hint ladder)/`lab-guide`/`quiz-check`
(canonical; `quiz` = input alias), tool `board-draw` (board only, DSL spec 312 tok;
quiz/small follow-ups stay text), zero-tool knowledge `dsa-patterns` + `hld` +
`os-dbms`. Routing: surface → intent → attempt state, no model call; cap core+1
domain+1 tool+1 knowledge/turn; domain packs load on intent, so concept-only
questions skip the surface pack (editor concept 1213→1101 tok, board small
follow-up 1085→381; topic turns pay for the knowledge reference — table in
`architecture/11-ai-tutor.md` §24). Manual override (Pack chip in Assist/Neoco
panel + board chat sheet, stored as `pk.*` in `studylab:aiAssist`) inside scope
only; routed packs return as `x-tutor-packs` (stream + JSON). Scope unchanged:
Neoco loads no Assist pack, Assist off-surface still rejected pre-quota with Neoco
handoff. Guard: `node tutor-server/pack-evals.mjs --strict` (136 routing + 30
golden cases, catalog/budget lint; 1218 passed) in prepush next to
`eval-assist.mjs` (169 passed) — `--strict` fails if the real `routePacks`+`PACKS`
exports disappear. Spec/docs: `brain/specs/ai-agent/` Phase 2,
`architecture/11-ai-tutor.md` §24, `features/ai-assist.md` §25. (Superseded:
Phases 3–6 built in the merged tree above on owner go-ahead; Phase 2 live exit
check is still owed — see tasks.md.)

**Deploy guardrail.** Before every push:
`node scripts/test/prepush.mjs <changed-file ...>` — runs every runnable
deploy check + AI evals + cache-tag freshness; full-content sections print
`skip` (run full `npm test` in a full checkout if you touched them). Sync
bundle copies, retag changed JS/CSS, never weaken a check to get green.
Full text: `AGENTS.md` "Deploy guardrail".
**Deploy concurrency (2026-12-22):** the deploy workflow cancels an
in-progress run when a newer push lands (`cancel-in-progress`), so a
"cancelled" run (e.g. the `d370` run, superseded while the `2d932` run
was in progress) is NOT a code/test failure and needs no fix — only the
newest run deploys. Wait for the previous deploy to finish before
pushing again; rapid back-to-back pushes cancel each other's deploys
and make it look like nothing shipped. Judge a push by the latest
run's conclusion, not by a cancelled earlier run.

**Principles.** Work *within* the rules, not *by* the rules (intent over
letter). Keep Neoco/Assist surfaces scoped with lean per-surface tool packs.
Token efficiency: capped/deduped tool results, cheap defaults, summarisation.
Quality/prepush before push; verify UI at phone width by touch — a pushed
change the owner can't see live is not done. Preserve `tokens.css`, themes,
fonts, plain JS/CSS, existing routes/IDs/`data-*`.

**Open now (2026-12-22 docs-truth pass):**
- Reset/Browse fix: push on owner go, then owner live check (canvas reset
  clears Replay; Browse libraries original link only, download/import
  return flow incl. CORS from neotechco.in — unverified from here).
- Fix-all A–K (test-report defects + weak-model harness + model routing + Kiro audit): implemented in machine, not pushed; owner live check + UI variant pick pending.
- Formal owner live exits R1–R4 + Phases 2–6 still unchecked (live
  programme 2026-12-22 is partial evidence, not sign-off). Phase 2 chip/
  override + pack switching phone check still owed. Knowledge-pack
  references v1 are steering-level; expand `dsa-patterns`/`hld`/`os-dbms`
  L2 only with eval cases first.
- Ops parity: Lambda bundle redeploy; Gemini key is configured in Cloudflare and board
  Assist live-verified via Gemini — never paste keys in chat/repo.
- Live phone checks owed: paths dial, admin/navbar, stars-only AI button.
- Claude/OpenAI credits refill next month — Phase 7 + provider defaults
  then; reconnect Kiro to this repo after refill (this doc is its handoff).

## Current state (2026-12-23, live head `33787f80` on `develop`, Deploy #559 success; N0 docs/fixtures prepared on top, NOT pushed — older snapshot text below)

This section is the tracking snapshot — update it (and `brain/CHANGELOG.md`)
in **every** push, same commit, so the next agent/Kiro session does not
re-read the whole repo. Detail: `AGENTS.md` (rules + quick map),
`brain/README.md` (doc index), `brain/INDEX.md` (file/function map),
`brain/architecture/11-ai-tutor.md` (AI engine), `brain/features/ai-assist.md`
(Neoco/Assist for users) — AI changes update the last two together.

**AI — Neoco vs Assist vs board.** Neoco AI = site-wide teacher (navigation,
courses, lessons, progress; learner default Gemini flash-lite; admin
workspace `#/animave`). AI Assist = only code editor, DSA sheet, labs, and
the new board; backend rejects Assist without a valid `surface` before
spending quota (default Gemini flash; stars-only button). Board = fourth
Assist surface `board`, Excalidraw next-build `0.18.0-6917251` island (exact excalidraw.com UI, full-bleed, editable immediately; Assist = stars FAB + chat sheet overlay, closed by default; loading timeout+retry; Preferences submenu; external-link guard — no board link leaves Study Lab for excalidraw.com except the original Browse libraries link (restored, live in `5943dc80`), sign-in/up -> our login) at `#/board`
(`public/study/board/` lazy bundle, `boardpage.js`, `boarddsl.js` compiler;
scene in `studylab:board:v1`): model emits a lean `[[draw]]` DSL (`BOARD_DRAW`
430 tok since R3, never raw Excalidraw JSON/coords), step-synced narration + check
question, quick/deep depth, one DSL repair round; **all Excalidraw tools
stay live** for the user. Spec: `11-ai-tutor.md` §23, `ai-assist.md` §24.
Providers: Claude/OpenAI credits exhausted → credit errors fall back
immediately to Gemini (`e617b528`); clean "temporarily unavailable" if all down.
Admin board/Assist/Neoco go Gemini primary when `GEMINI_API_KEY` is set
(no pick, no admin-pinned model; Animave/helper keep the configured
model), and streaming 400 credit refusals (Anthropic/Kiro/OpenAI)
classify as credit so the fallback fires — see CHANGELOG 2026-12-22
"Gemini actually reachable for the admin".

## How to work (always)
1. Small, specific change. Read the file and its doc in `brain/` first.
2. After any JS or CSS change: `node scripts/retag.mjs`.
3. Checks: `node scripts/test/prepush.mjs <changed-file ...>` before every push (see Current state), plus `npm test` (fast, no browser) and `npm run build` in a full checkout. Browser tests (need Playwright):
   `PLAYWRIGHT_MODULE=<path to playwright/index.mjs> node scripts/test/<name>.mjs`.
4. Commit only the files you changed (never `git add -A`), push to `develop`: it deploys to neotechco.in in about 2 minutes. Update this file's Current state + `brain/CHANGELOG.md` in the same commit.
   No pull requests for this repo. The Netlify copy (myproject127.netlify.app) rebuilds from the same branch.
5. Prompt changes in `tutor-server/tutor.mjs`: run `node tutor-server/build-bundle.mjs` (copies it to `public/lab-deploy/`).

## The knobs
| To tune | File | Where | Test |
|---|---|---|---|
| AI Assist's rules (what the model is told) | `tutor-server/tutor.mjs` | `ASSIST` (everyone), `AGENT` (the admin), `READ_TOOLS` (tool texts), `ASK` (per mode), `TOKENS` (answer length) | `tutor-server/test.mjs` (in `npm test`) |
| Size limits of what the model sees | `tutor-server/tutor.mjs` | `LIM` (question, history, page 14,000, controls 7,000, files...) | `tutor-server/test.mjs` |
| The pointer: which controls it sees | `public/study/assist.js` | `controls()` (140 items, about 6,850 characters), `labelOf()`, `selOf()` | `scripts/test/assist-pointer.mjs` |
| The pointer: finding the target | `public/study/assist.js` | `resolve()` (selector, same element, same words, `label`), `reveal()` | `scripts/test/assist-pointer.mjs` |
| The pointer: speed and movement | `public/study/assist.js` | `pf()` (step 1.6, slow 2.2, normal 1, fast 0.4), `moveTo()`, `settle()`, `typeInto()` (letters per second) | `scripts/test/assist-pointer.mjs` |
| The pointer: which steps exist | `public/study/assist.js` `act()`, and the actions sentence in `ASSIST` | point, fill, check, choose, click, scroll, run, open, pace, next, draw | `scripts/test/assist-pointer.mjs`, `scripts/test/hld-draw.mjs` |
| Rounds per question | `public/study/assist.js` | `ROUNDS` (10, 25 for the admin) | - |
| Drawing on the HLD board | `public/study/hld-lab.js` | `drawFor()`: `BOX_W` 150, `BOX_H` 60, `CELL_W` 230, `CELL_H` 120, `COLS` 4; `describeBoard()` | `scripts/test/hld-draw.mjs` |
| Neoco AI's rules | `tutor-server/tutor.mjs` | `NEOCO` (who), `NEOCO_SITE` (this repo), `NEOCO_WORK` (how to work), `NEOCO_VM` (the machine), `ANIMAVE_MORE` (specs, learnings, helpers) | `scripts/test/animave.mjs` |
| Neoco AI's memory of a task | `tutor-server/tutor.mjs` `stepTurns()` and `LIM` steps / step / oldstep; `public/study/animave.js` `body.steps`, `forModel()`, `HIST_MAX` 30 / `HIST_KEEP` 18 | | `scripts/test/animave.mjs` |
| Steering tiers / playbooks / slash modes | `tutor-server/tutor.mjs` | `ALWAYS_CORE`, `STEERING_BUDGETS`, `PLAYBOOKS`, `SLASH_MODES`, `lintSteering()` | `eval-assist.mjs` Phases 3–6 section |
| Hooks / verifier / lesson spec | `tutor-server/tutor.mjs` | `HOOKS`, `validateToolCall/Actions`, `checkCitations`, `stopCheck`, `verifyLesson`, `LESSON_SPEC` | `eval-assist.mjs`; board wiring in `boardpage.js` |
| Learner memory (`mm`) | `public/study/assist.js` + `tutor-server/tutor.mjs` | `SL.assist.memory`, `memoryBlock()`, `MEM_BUDGETS`, `[[remember:]]` consent chip/tombstones/decay (R2, live) | `eval-assist.mjs` + frontend harness |
| Board DSL grammar/kinds/layouts | `public/study/boarddsl.js` + `BOARD_DRAW` in `tutor.mjs` (430 tok) | `compile/extract/summarizeScene`, `PALETTE`, `GAP_MAIN/GAP_CROSS`, zoom clamp [0.5,1.1] + insets in `boardpage.js fitCamera()` | `scripts/test/boarddsl.mjs` 101 + `eval-assist.mjs` grammar contract |
| Which model answers | Cloudflare settings `TUTOR_LLM_*` (site), `ASSIST_LLM_*` (AI Assist only); admin panel model and effort; Neoco AI Settings > Providers (`lib/providers.js`) | | `scripts/test/animave.mjs` |
| The side panels (cards on the right) | `public/study/assist.css` `.as.is-side`; `public/study/animave.css` `.an-docked`; `animave.js` `dockSide()`, `SL.animave.side()` | | `scripts/test/animave-browser.mjs` |
| LabX full machine | `functions/api/lab/[[path]].js` `labxOnVm()` (`WAITS`, the 22 s `deadline` for Netlify), `functions/api/vm.js` | | `scripts/test/labx-vm.mjs` |
| The Netlify copy | `netlify/edge-functions/cloudflare-proxy.js` (forwards `/api/*`, `/study/*`, signs), `lib/netlify.js` (checks it) | `NETLIFY_PROXY_SECRET` in both | `scripts/test/netlify-proxy.mjs` |
| Testing with the real model | `scripts/live-ai-test.mjs` (6 Neoco AI tasks on the live site) | run the workflow "Neoco AI live AI test" (Actions, manual) | its report artifact |

Docs to keep in step: `brain/features/ai-assist.md` (AI Assist), `brain/animave/PLAN.md` (Neoco AI),
`brain/architecture/11-ai-tutor.md` (the server), `brain/features/ai-assist-reference.pdf` (rebuild with
`scripts/docs/ai-assist-pdf.mjs` after AI Assist changes), `brain/AWS-ACCOUNTS.md` (where the AWS parts are).

## Open items (not done yet)
- **GitHub reading for learners works without the token now** (fixed by Kiro Crew, `4e55f2e9`: only the admin's requests send
  `GITHUB_TOKEN`). Side effect: a learner's public-repository reads are unauthenticated, so GitHub allows about 60 an
  hour per address, shared by everyone behind Cloudflare's outgoing addresses. If learners see "GitHub limit reached",
  keep the token for everyone and refuse private repositories to non-admins instead (read `private` from `/repos/<repo>`).
- **Web search has no limit of its own:** `GET /api/tutor?web=` does not count as an answer.
- **Error messages hidden by Cloudflare:** functions that answer 502 get Cloudflare's own HTML page instead of the JSON
  message. A fix (424 instead of 502 in `animave-github.js`, `animave-shot.js`, `animave-vm.js`) was written but not
  committed at the owner's request; redo it if wanted, with its test in `scripts/test/animave.mjs`.
- **AI Assist still has the short limits** Neoco AI had (question and history 2,000 characters, notes 1,200) and does not
  see its own earlier steps within a question. Neoco AI's fix (`stepTurns`, `LIM.a*`) shows how.
- **Neoco AI on the machine** needs a GitHub token on the machine to clone this private repository, and a decision on
  pushing (to `develop` after approval, or its own branch only).
- **Settings still empty:** `CF_ACCOUNT_ID` and `CF_BROWSER_TOKEN` (screenshots), Turnstile keys (the trial), the LabX
  budget email (`you@example.com` in AWS Budgets).
- **AWS:** the member account 288497659695 ("Moonshot Mode") is blocked from EC2 and Lambda by the organization's policy
  `p-wucdymwx`; the site's machines are in the managing account 334177992538 and are not affected (`brain/AWS-ACCOUNTS.md`).
- **The live AI test** covers Neoco AI only: add AI Assist tasks (the pointer, drawing on the HLD board, a lab).

## Done so far (December 2026, in order)
| What | Commit |
|---|---|
| Admin backup and restore include Neoco AI's data | `6b6b55cd` |
| Neoco AI: long chats summarised; activity log and usage per day and chat; a folder per chat on its machine | `789fa021`, `537c5815`, `24c0e802` |
| Neoco AI sees its whole task (each step's reply and full tool results), larger limits, rules for maintaining the site | `f038bc6e` |
| Animave renamed Neoco AI everywhere it is shown | `2420a48f` |
| AI Assist pointer: finds targets after redraws, by label, in closed sections; says what it missed; follows scrolling | `6750c1ef` |
| Live AI test fixed and running (6 real-model tasks); running code no longer crashes | `6c5d940b` and before |
| Neoco AI beside a lesson or lab sees the page's controls | `c58ccd42` |
| AI Assist reference PDF (rules generated from the code, 9 diagrams) | `eac508f6` |
| Neoco AI Settings > Providers (any OpenAI-compatible API, encrypted keys) | `007d5852` |
| Server fetch fix: Cloudflare rejects `redirect: 'error'` (broke the provider test, GitHub writes, screenshots, stats) | `1e926fd8` |
| Neoco AI says why an answer failed (the model API's message) | `31c48bfd` |
| Message actions are icon buttons | `f6552523` |
| The Netlify copy uses the Cloudflare APIs: an Edge Function forwards `/api/*` and `/study/*`, signed | `3f6d4500`, `76514591` |
| LabX full machine through Netlify answers within 22 s | `89a80832` |
| Both AIs open as a card on the right side | `c7ecdd15` |
| AI Assist draws on the HLD lab board (`draw` step) | `64ce9bf2` |
| AWS accounts written down; this tuning guide | `0e61b0d7`, `5e6c64dc` |
| GitHub token sent only for the admin (by Kiro Crew; verified: 196 tutor tests and `npm test` pass) | `4e55f2e9` |
| `retag.mjs` ignores line endings, so another machine does not change every tag | (this commit) |
| Complete admin makeover (desktop sidebar + mobile drawer), then floating-island phone navbar, stars-only AI button, admin card redesigns | `e8f81b88` + series |
| Paths dial v4 (3D ribbed wheel, touch-tested); contextual admin navbar; full admin audit fix (32 findings); admin phone fixes | `05dc8511`, `bfefd84c`, `4b18f7bf`, `e77f0672` |
| AI phase 1: prompt fix, agent discipline, streaming + Stop, retry/backoff, tool-tag repair (deploy fix `33a0dc53`) | `d72573ce` |
| AI phase 2: retrieval + `[P1]` citations, summarisation, parallel read tools, model fallback, eval suite | `d3e9099c` |
| Gemini provider + credit-out fallback (Claude/OpenAI credits out) | `e617b528` |
| AI verification + HLD lab fixes (196 tutor tests) | `e4cde18e` |
| Neoco AI vs AI Assist separated; scoped tool packs, prompts 24–38% smaller | `014e9119` |
| Deploy guardrail (`prepush.mjs`) + repo docs tidy (README tour, brain index, CHANGELOG) | `4a031c42` |
| Excalidraw teacher-blackboard prototype (`#/board`, Assist surface `board`) + tracking folded into this doc | `764cfcdc` |
| Board UI Kiro IDE-style dashboard (modes/packs/lesson/tools/export panel) | superseded — removed in exact-Excalidraw pass; KiroCrew layout only in Assist sheet/pane (R4 live) |
| Rewire R1 Kiro harness docs + R2 backend enforcement/memory + R3 board engine/all-tools + library fix + deploy fix | `16b35583`, `98ab787d`, `cfa5a6fd`, `e5651b8e`, `5e2918a9` (Deploy #544) |
| Rewire R4 New chat left pane + restored-notice removal | `93891858` (Deploy #545) |
| Canvas reset clears Replay + original Browse libraries restore | `5943dc80` (Deploy #546) |
| Fix-all A–K merge (completeness, weak-model harness, geometry, marker/Replay/edits, UI E+H, model routing I, Kiro audit J, teacher apps K) + docs-truth, fix-long, fix-loop | in `33787f80` (Deploy #559) — **pushed**; N0 contract/fixtures on top, not pushed |

## A starting prompt for an agent
```
You maintain the NeoTechCo website in the repository ANIMAVE-E/neotech (branch develop; a push deploys).
Read AGENTS.md, brain/INDEX.md and brain/TUNING.md before you change anything.
For every task: read the files involved, make the smallest change, run node scripts/retag.mjs after JS or CSS changes,
then node scripts/test/prepush.mjs <changed files> (and npm test / npm run build in a full checkout), and the browser test for the part you changed. Update brain/TUNING.md Current state and brain/CHANGELOG.md in the same commit. Commit only the files you changed
and push to develop. No pull requests. Never edit generated course content, never rename studylab:* storage keys,
never put secrets in files. Report what you changed, what you ran and what it showed.
```

## Docs-vs-build audit — Phases 3–6 (2026-12-22, merged tree vs develop `52be9d51`) — HISTORICAL SNAPSHOT

Claim-by-claim, checked against the merged source (not the blueprints).
MATCH = doc claim true in code; MISMATCH/GAP = written down, becomes a task.
**Superseded in part by R1–R4 (live) + docs-truth pass 2026-12-22:**
rows 5–7, 9, 16–17 (admin context UI panel row, hook/verifier enforcement,
panel citations, memory write path/tombstone/decay) were closed by R2;
row 20 `BOARD_DRAW` is 430 tok since R3; rows 26–28 stale TUNING blocks
deduped/updated in the docs-truth pass; row 29 Phases 3–6 + R1–R4 are
pushed/live. Rows below are kept as the dated record — do not read
pre-R2 gaps in them as current. Still-true gaps: run/test checker,
model verifier, lesson state machine, expected-graph diff, roadmap mode,
style inference, pass^k, 6.4, Phase 7 (credits), Lambda redeploy pending.

| # | Claim (doc) | Verdict |
|---|---|---|
| 1 | tasks 3.1 always-core named parts, ≤800 tok/variant, demotion lint | MATCH (`ALWAYS_CORE`, `lintSteering`, eval) |
| 2 | tasks 3.1 "build warning" | PARTIAL — warning is eval/prepush lint, no build step |
| 3 | tasks 3.2 playbooks debug/exam/proof/design-review ≤1/turn, scoped | MATCH (`PLAYBOOKS`, `routePlaybook`) |
| 4 | tasks 3.3 slash modes + UI, scope never widened | MATCH (server parse + panel/board UI, harness 443/1440) |
| 5 | tasks 3.4 admin included-context view | PARTIAL — admin header/JSON breakdown only, no UI; model not in breakdown |
| 6 | tasks 4.1 pre-tool gates (schema/allowlist/scope/hint strip) | PARTIAL — pure tested gates, not enforced in server answer path |
| 7 | tasks 4.2 post-tool checks incl. run/test results | PARTIAL — citations (board-wired) + DSL repair; no run/test checker, panel citation strip unwired |
| 8 | tasks 4.3 deep stop-check | MATCH board (steering + `ensureCheck`); panel steering-only |
| 9 | tasks 4.4 verifier + anti-delegation | PARTIAL — deterministic `verifyLesson` tested, not called live; no model verifier/graded-feedback pass |
| 10 | tasks 4.5 property-style evals | PARTIAL — invariant/probe evals (251 + 1218 + DSL 10); no generated fuzz, no pass^k |
| 11 | tasks 5.1 lesson spec deep-only, Quick Spec quick | MATCH (prompt + prose strip); spec not parsed into tracked state |
| 12 | tasks 5.2 misconception repair current/expected/unchanged | MATCH steering-level; no deterministic re-check grading |
| 13 | tasks 5.3 chapters/recap/roadmap zoom-out | PARTIAL — frames + recap + final zoom; no roadmap-first mode |
| 14 | tasks 5.4 draw-it-yourself vs expected nodes/edges | PARTIAL — Check-my-board is model-judged from `summarizeScene`, no expected-graph diff |
| 15 | tasks 5.5 shape library + DSA layouts | MATCH (palette kinds, array/list/tree; prompt server=`|service`, compiler also `|server`) |
| 16 | tasks 6.1 scoped memory visible/editable | PARTIAL at audit — **closed by R2 (live)**: write path + consent chip + tombstone |
| 17 | tasks 6.2 decay + consolidation | PARTIAL — mastered light-check + cap/dedupe/recency only; no time decay/consolidation, nothing sets `mastered` |
| 18 | tasks 6.3 style adaptation signals | PARTIAL — explicit style/pace/depth only; no behaviour inference |
| 19 | tasks 6.4 guided/autopilot + checkpoints | MATCH (doc says not built; task unticked) |
| 20 | design §3 steering tiers / §8 budgets (core ≤800, pack ≤350) | MATCH at audit (`BOARD_DRAW` 350 tok then, **430 tok since R3**, linted) |
| 21 | design §5 hooks outside the model | PARTIAL — see #6/#7/#9 |
| 22 | design §6 verifier fresh-context, anti-delegation | MISMATCH — deterministic artifact verifier only |
| 23 | design §7 memory recent-full/mastered-collapsed/async consolidation, admin deny-list | PARTIAL — deny-list MATCH (eval), consolidation MISMATCH |
| 24 | design companion `requirements.md` R1–R25 | MATCH — file exists on develop (verified at audit; local staging trees lacked it, blueprints wrongly called it missing); `→R#` traces resolve |
| 25 | design §4 board caps "40 elements / 12 steps", pin excalidraw ≥0.18.1 | STALE (pre-existing) — prompt caps are 12 nodes/14 edges/2 notes, 2–6 steps; island is `0.18.0-6917251` next build per tasks 1.7 |
| 26 | TUNING Phase 2 block: eval-assist 169, "do not start Phase 3 until Phase 2 verified live" | STALE — eval-assist now 251; Phases 3–6 built on owner go-ahead with Phase 2 live exit still unchecked (tasks.md) |
| 27 | TUNING "Current state base `4a031c42`" + duplicated Deploy/Principles/Open-now blocks | STALE/DUPLICATED (pre-existing) — develop head at audit `52be9d51`; dedupe is a separate docs task, not done here |
| 28 | TUNING Open-now: "create Gemini key", "board prototype: push once prepush green" | STALE (pre-existing) — key configured + board live per CHANGELOG/develop commits; left for owner-confirmed cleanup |
| 29 | CHANGELOG hashes/dates vs pushes | MATCH at audit; Phases 3–6 + R1–R4 since pushed/live (hashes in CHANGELOG) |
| 30 | architecture §25 / features §26 vs behaviour | MATCH as written (gaps stated in both) |
| 31 | MINDMAP modules/routes | MATCH after this phase (slash/memory/hooks/verifier noted); `requirements.md` line corrected |
| 32 | AGENTS rules: bundle copies identical, cache tags = sha256[:10], no generated content, `studylab:*` keys unrenamed (`mm` additive) | MATCH (verified at merge; see prepush run) |
| 33 | Frontend harness = live proof | MISMATCH if claimed — harness stubs Excalidraw bundle + `/api/tutor`; real board/model/phone still owed per phase exit |

Fix tasks created by this audit: memory write path + tombstone +
decay/consolidation, hook/verifier enforcement, panel citation strip —
**closed by R2 (live)**; admin context panel row closed by R2 (board row
open); TUNING dedupe/stale-open-items — closed by docs-truth pass
(in fix-all tree, not pushed). Still open: run/test checker, roadmap mode,
expected-graph diff, style inference/ELI5 ladder, panel deep-Check append.

- Teacher apps (2026-12-22, worker K, not pushed): Know/Critique/Deep/Agent
  panels on existing contracts (RAG citations, packs, /deep, design-review
  playbook, scene summary + highlight pulse); agent steps are the tool
  loop's own notes, not a separate tracker; no task-runner/terminal app.
