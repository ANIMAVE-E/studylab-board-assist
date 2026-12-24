# N9 release report — native whiteboard teacher (N0–N9)

Status: **built and verified locally in a partial tree; NOT pushed,
NOT deployed, NOT live-verified.** A green build is a necessary gate,
never enough. Dot/owner independently rechecks after deployment.

## Commits / push state

| Task | State |
|---|---|
| N0 | commit `29a5308e` (as reported by coordinator) |
| N1 | commit `c1d0a059` |
| N2 | commit `886311e4` |
| N3 | commit `13fb1e15` |
| N4 | commit `b9a5cad8` |
| N5 | built locally on N4, **push approval expired — not pushed** |
| N6 | built locally on N5, not pushed |
| N7 | built locally on N6, not pushed |
| N8 | built locally on N7, not pushed |
| N9 | built locally on N8 (this tree), not pushed; suggested commit `test: native teacher end-to-end acceptance` |

Deploy run numbers for N0–N4 and any later deploy: **unverified**
(no browser/GitHub Actions check was run for this report; do not
cite a deploy number from here). Base reviewed by the audit:
`33787f80`, Deploy #559 (per audit runbook).

## What N9 added

- `scripts/test/check.mjs` §14: CI (`npm test`) now **requires**
  `tutor-server/eval-assist.mjs`, `tutor-server/pack-evals.mjs
  --strict` (oracle can never pass as the production router),
  `scripts/test/cross-surface.mjs`, and
  `scripts/test/browser-e2e.mjs`. This is the check.mjs integration
  route: `.github/workflows/deploy.yml` was **not** edited or pushed
  (workflow-file pushes via the GitHub integration are known
  403-blocked; no attempt was made). If the owner later edits the
  workflow directly, no change is needed — `npm test` already gates.
- `scripts/test/cross-surface.mjs` (42 checks): deterministic mocked
  matrix — board short EN/Hindi/Hinglish + exact audit system-design
  prompt, text-only/quiz/critique/full/stop/thanks, formative vs true
  quiz (rubric hidden), correct-advances/wrong-stays grading, editor
  (C++ starter, Square Star Pattern, Python loop), DSA (Binary
  Search, Two Sum hints), lab (run ls, Terraform, short DNS, HLD),
  Neoco (navigation, concise DNS, real quiz), admin/scope (learner
  never widened, no board draw off-surface), provider contract
  (OpenRouter native ids/usage, truncated ≠ complete, text
  fallback), WhatsApp/Uber/Instagram long-topic shape (one concept,
  Check, no chapter counter), false-DNS factuality, mocked
  `answer()` end to end. Asserts route/tools/mode/verdict/state,
  not source strings.
- `scripts/test/browser-e2e.mjs` (17 checks): deterministic
  mocked-model browser E2E, documented in its header. Scripted mock
  provider → real `answer()` → real DSL compile → real native-board
  executor against a fake Excalidraw API that actually
  mutates/inspects: DNS concept + explanation/question on canvas,
  student work kept, exact relation ids, host-verified wait (no
  model recall), correct → HTTPS new region below, wrong → no
  advance, unknown-id typed failure, stop, idempotent retry,
  viewport geometry fit 1280×720/1366×768/1440×900/390/443.
  **Not** a real browser/device/live-model run.
- `scripts/test/prepush.mjs`: same four suites run pre-push
  (eval/pack already ran; cross-surface + browser-e2e added).

## Commands actually run (partial tree, 2026-12-23)

| Command | Result |
|---|---|
| `node scripts/test/cross-surface.mjs` | 42 passed, 0 failed |
| `node scripts/test/browser-e2e.mjs` | 17 passed, 0 failed |
| `node tutor-server/eval-assist.mjs` | 544 passed, 0 failed, 0 known-fail |
| `node tutor-server/pack-evals.mjs --strict` | 1221 passed, 0 failed (real router) |
| `node tutor-server/test.mjs` | all 270 passed |
| `node scripts/test/boarddsl.mjs` | 290 passed, 0 failed |
| `node scripts/test/agentcore.mjs` | pass (n5 loop ok, 0 known-fail) |
| `node scripts/test/prepush.mjs <changed files>` (`umask 022`) | see SUMMARY/prepush.log for this tree |
| `npm test` | **not available in partial tree** — no `package.json`/generated content; `check.mjs` content sections 2–4 need the full checkout. CI/full checkout must run it. |
| `npm run build` | **not available in partial tree** — no `package.json`/`vite.config`; build + 25 MiB/file-count gates unverified here. |

No tests were deleted or weakened. Two new-suite fixtures initially
used the wrong session-commit/grade call shape; they were corrected
to the real host-verified contract (stronger, not weaker).

## Live evidence

**None.** Live Gemini Flash was **not run** (credits/approval), no
browser/phone screenshots were taken, and no provider/model/usage/
latency numbers exist for N5–N9. The mocked suites above must not
be cited as live proof. Still required before calling the release
done: short `DNS` + exact audit prompt on the live board with
Gemini Flash (actual provider recorded), correct then intentionally
wrong reply, on-canvas question + reply input, pan/new-region,
student edits, stop/reload, 1280/1366/1440 laptop + 390/443 phone,
Chats/Options visible, no clipping/overlay.

## Blockers / remaining problems (honest list)

1. **Push approval expired** for N5–N9; nothing in N5–N9 is on
   `develop` or deployed. Push specific paths only, one coherent
   commit per task, prepush first.
2. **Workflow file**: CI gating was done via `check.mjs` §14
   instead of `deploy.yml` because workflow pushes are 403-blocked
   for the integration. No workflow change is required, but the
   owner may still want the suites named in the workflow for
   visibility — that edit is owner-side.
3. **Live Gemini/credits**: not run; model quality, first-draw
   latency, repair/fallback counts unverified. No paid fallback
   was used or authorised here.
4. **Deploy/runtime revisions unverified**: Cloudflare deploy,
   direct vs AWS Lambda tutor runtime revision, and actual model
   metadata were not checked (no browser). `functions/api/tutor.js`
   Lambda path / `tutor-server/deploy.sh` AWS redeploy may be
   needed owner-side; bundle copies in-tree are byte-identical
   (prepush-checked), which does not prove the deployed Lambda.
5. **Full-tree gates unverified here**: `npm test` content
   sections, `npm run build`, file-size/count limits.
6. **Device/browser unverified**: real Excalidraw bundle mount,
   library return, touch pan/zoom, keyboard/accessibility on
   phone/laptop.
7. OpenRouter live selection unverified (mocked contract only);
   same-model benchmark across compatible models not run.
