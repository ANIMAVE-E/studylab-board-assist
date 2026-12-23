# Study Lab — Excalidraw Board + AI Assist (only)

Separate repo, focus ONLY: Excalidraw board + AI Assist teacher. Copied from
ANIMAVE-E/neotech `develop` @ 9d545700 (2026-12-24). No course content, no secrets.

## Principle
AI Assist is the teacher, the model is its brain, Excalidraw is its tool.
Model-independent harness: weak model at low effort must still teach well.
Work within the rules, not bounded by them. One concept at a time, learner-paced,
draw step-by-step, verify rendered canvas, never loop.

## Layout (paths preserved from neotech)
- `public/study/boardpage.js/.css` board page + Assist sheet host
- `public/study/board/` embedded Excalidraw bundle (board.js/css; chunks/ 327 files, 18.9MB incl. stale duplicates — prune to referenced chunks before first deploy)
- `public/study/assist.js/.css`, `agentcore.js`, `boarddsl.js`, `boardstore.js`, `assistlib.js`
- `public/study/tokens.css`, `index.html` shell refs
- `functions/api/tutor.js`, `assist-boards.js`; `lib/providers.js`
- `tutor-server/` tutor.mjs (+ byte-identical `public/lab-deploy/tutor.mjs`), tests/evals
- `scripts/test/` boarddsl, agentcore, assist-*, cross-surface, prepush
- `brain/` KIRO-HARNESS, MINDMAP, TUNING, AGENT-TOOLS, ai-assist docs, 11-ai-tutor

## Turn state machine (friend-agent findings, 2026-12-24)
States: IDLE → RESPOND (greeting, bypass teaching/canvas) | DEFINE_CONCEPT |
EXECUTE_TOOL → EXPLAIN → CHECK → DONE / ONE_RETRY. Max 1 concept/turn,
max 1 retry/tool, explicit transitions, never retry after confirmed success.
Canonical turn state (persisted, not inferred from chat text):
`turn_id, status, concept_id, canvas_revision, next_op_seq, last_acked_seq,
stream_id, last_event_id, owner_tab_id, lease_expires_at`.

## Tool protocol — idempotent, exactly-once
Request: `request_id/op_id (turn:seq), op_seq, base_revision, tool, args,
attempt, deadline_ms=1500`. Response: same id, `status =
success|retryable_failure|failure|conflict`, `canvas_revision`.
Committed op_id returns original result; stale base_revision → conflict,
discard_and_replan; timeout = retryable_failure, never implicit success.
Erase is idempotent: definitive tool result, not visual-change waiting;
empty canvas = terminal `canvas_empty`, clear status, no repair call.
Malformed tool JSON: one schema repair attempt, then pause_turn, canvas unchanged.

## Interrupt / manual edit / network / two tabs
- Interrupt: pause stops new ops, cancel discards unsent, continue resumes
  `last_acked_seq`. Show "Paused. I'm listening." Stop = immediate.
- Manual edit bumps revision; AI op on older base → conflict, never overwrite
  student work. Show "Canvas changed, updating my drawing."
- Streaming events carry `stream_id,event_id,kind`; reconnect with
  `after_event_id`, missed events only, else state snapshot.
- Two-tab lease: `owner_tab_id + lease_token + expiry` on every write;
  non-owner read-only ("active in another tab"); expiry → new token, resume
  from durable turn state.

## Latency budget
Greeting classify 50ms, "Hi" total <300ms (1 compact call, no tools/verifier),
intent+concept 300ms, first teaching token 1.5s, tool 1.5s, one retry 1.5s,
normal teaching turn 4–6s. Effort exact low/medium/high/max, default low.
Real error reasons surfaced (status/provider/timeout/length), keys redacted.
Timing logs per stage, no prompt/reply/key.

## Failure tests (must pass offline before live)
1. Greeting bypass: Hi → no planning/retrieval/canvas.
2. Erase replay idempotent; erase timeout → 1 retry → clear error.
3. Weak-model scope: multi-topic ask → one concept, ask before continuing.
4. Stale revision result rejected, state unchanged.
5. Interrupt/manual-edit/network-drop/malformed-JSON/two-tab cases above.
Plus existing suites: tutor, eval-assist, pack-evals, boarddsl (CI type:module),
cross-surface, prepush before every push.

## Rules
Preserve tokens.css colours, light/dark/AMOLED, Space Grotesk/Inter/JetBrains Mono,
plain HTML/CSS/vanilla JS (Excalidraw React island only), Lucide sprite,
routes/IDs/data-*/form names, `studylab:*` localStorage shapes (additive only),
cache-bust `?v=` = content hash, bundle copies byte-identical.
Live tests: board AI Assist only, never Neoco; confirm surface/model/spend first.
