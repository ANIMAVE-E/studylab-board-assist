# Friend's AI agent test — 2026-12-24 IST

Page: 55CLUB AI Customer Service Agent (ar-ai-front.com, powered by Dify). Chat-only, copy-paste.

## Attempts
1. First link: "Sorry, something went wrong" twice, fast error. Parameter invalid seen by user.
2. Second tab/link: answered fast, no error.

## Question asked
Solve complex problem, small pieces only: whiteboard AI teacher, one concept at a time, weak model low effort; loops retries, stuck after canvas erase, "Hi" takes 30s. Diagnose, state machine, tool protocol, latency budget, 5 failure tests.

## Answer summary
Root causes: (1) Hi enters full teaching pipeline; (2) erase not idempotent, waits visual change not definitive tool result; (3) retries no hard budget; (4) weak model no scope constraint; (5) state inferred from text.
State machine: IDLE → RESPOND / DEFINE_CONCEPT / EXECUTE_TOOL; max 1 concept/turn, max 1 retry/tool, greetings bypass teaching/canvas.
Tool protocol: request_id uuid, tool, args, attempt, deadline_ms 1500; response same id, status success/retryable_failure/failure, canvas revision; idempotent; timeout = retryable_failure.
Latency: greeting classify 50ms, Hi total <300ms, intent+concept 300ms, first teaching 1.5s, tool 1.5s, retry 1.5s, normal turn 4–6s.
Failure tests: greeting bypass; erase replay idempotent; erase timeout → 1 retry → error; weak-model scope pick one concept; stale revision result rejected.
Glitches: mixed Chinese "CHECK理解", missing spaces, appended Game Problems element.

## Verdict
Usable for complex small-piece problems via chat copy-paste. Not a full app builder. Reliability depends on fresh link/session.

## Harder question
Interrupt mid-drawing, manual canvas edit, network drop streaming, malformed tool JSON, two-tab race. Conflict resolution, resumable state, exactly-once, student-facing messages.

## Answer summary
Turn state: turn_id, status, concept_id, canvas_revision, next_op_seq, last_acked_seq, stream_id, last_event_id, owner_tab_id, lease_expires_at.
Exactly-once op: op_id t123:7, op_seq, base_revision; committed op_id returns original; stale base = conflict.
Interrupt: pause stops new ops, cancel discards unsent, continue resumes last_acked_seq. Show "Paused. I'm listening."
Manual edit: older base_revision → conflict/discard_and_replan, never overwrite.
Network: events stream_id/event_id/kind; reconnect after_event_id, missed only or snapshot.
Malformed JSON: one repair attempt with schema, then pause_turn, canvas unchanged.
Two tabs: lease owner_tab_id+token+expiry; non-owner read-only.

## Chunk 1/5 phased plan
1 Reliable foundation: separate Assist/Model/Tool, turn state, ids/revisions/idempotent, 1 retry, Hi bypass.
2 One-concept: bounded concept_id, explain before draw, small ordered ops, interrupt pause.
3 Resumable: persist after every op, resume refresh/network, reject stale, never overwrite manual.
4 Model routing: strict JSON all models, low for classify/simple, escalate failure/ambiguity/request, measure.
5 Effort trust: effort = speed/depth/escalation, same format, change at turn boundary, show why escalated.
Never: model mutate canvas directly, infinite retry, regen whole canvas, infer state from chat, promise long lesson one turn, hide switching.
First: Phase1 fake model + deterministic tool, prove reliability before real models.

## Chunk 2/5 structure
src/board (host, adapter, state, ops), src/assist (UI, turnState), src/agent (core, toolProtocol), src/tutor (api, prompts, tools, schemas), src/providers, tests/eval+fixtures.
Boundaries: board never models; assist never edits canvas; agent owns turns/retries/conflicts; tutor validated requests; providers hide formats; DSL only drawing interface.
CI path: board→board+DSL, assist→UI+turn, agent→agent+protocol+DSL, tutor→schema+prompt, providers→contract, eval→eval. Full only main/release/shared schema.

## Chunk 3/5 clean diagram
Model: concept/nodes/edges/labels/groups, NO coordinates. Compiler: layout/spacing/routing/labels/bounds. Verifier: overlap/clipping/crossings/orphans/limits. Repair deterministic first, 1 model retry with verifier errors.
Limits/turn: frame1, rect8, diamond3, ellipse2, elbow12, curved2, line4, text20, sticky3; freedraw learner only, eraser/laser/lasso interaction never lesson output. Note: differs from our all-tools-per-need rule — treat as proposal, not adopted.

## Chunk 4/5 long topic
Agenda once, teach current only, advance only learner continue. Per chapter simple→diagram→optional deep→continue/deeper/stop, no forced question.
Memory durable only, transcript separate not state. Checkpoint after every explain/draw, resume checkpoint replay missing idempotent.
Verify math deterministic units, facts source+confidence mark uncertain, diagram DSL verifier; fail pauses.

## Chunk 5/5 first 10 tasks
1 board adapter, 2 Assist UI extract, 3 turn state machine, 4 ids/checkpoints, 5 idempotent drawing, 6 cap retries, 7 greeting fast path zero calls, 8 fake provider adapters same contract, 9 effort mapping exact payload test reject unknown, 10 deterministic E2E fixture fake model. No live credit burn.
Note effort payload proposed differs from our exact reasoning_effort mapping — keep ours.
