# Native Board Awareness (2026-12-24)

The board is an interactive workspace shared by the learner and a model.
The host doesn't decide what to teach, how much to teach, when to ask a
question, or how to use the board. A single lightweight context sentence
describes the shared workspace; there are no mandatory teaching steps,
modes, quizzes, lesson gates, or automatic model preflight calls.

## Native interface

`public/study/board-awareness.js` is provider-independent JavaScript.
`boardpage.js` reads live embedded Excalidraw state through the existing
native imperative API, not screenshots, OCR, or a third-party Excalidraw
service. `boardFullStateText` uses this adapter in the real request path.
The common dispatch supplies `boardTools` and `boardState` to any future
provider adapter; the existing Meta endpoint is the only live provider
verified here. API models are stateless between requests; the stable tool
catalog prefix and latest board state are included in each request, with
no paid warm-up. No claim is made that a model itself stays loaded
permanently.

## Token / prompt-cache structure (2026-12-25)

Meta Model API caches the identical leading prompt prefix automatically
(dev.meta.ai/docs/prompt-caching): stable content first, volatile last,
optional stable `prompt_cache_key` per shared prefix and
`prompt_cache_retention: "24h"` on Responses. Usage reports
`usage.input_tokens_details.cached_tokens`; the live log prints
input/cached/uncached/output/reasoning per attempt.

- System prompt + tool knowledge are byte-identical every Board-On turn
  (all models, all efforts). Exact screen size, board state and
  notifications live only in the final user message; screen px in the
  system prompt changed with keyboard/panel/rotation and broke the
  prefix before the tool knowledge.
- History grows append-only: 13-20 messages kept, oldest 8 dropped at
  once (`cacheWindow`), instead of a sliding last-12 that changed the
  first history message every turn. More context, never less.
- One stable cache key per prefix (`studylab-board-assist-board-v1` /
  `-chat-v1`), never per chat/user/model/effort.
- Lossless compaction only: duplicate board-feedback removed from the
  tail (already in history), duplicate chat-management line removed
  from tool knowledge (already in system), default element styles and
  duplicate header counts omitted from board state, integer geometry.
  No capability, context or quality cut.
- Reasoning effort options unchanged; exact effort sent, PR #10 token
  floors intact (low 2500 default, medium 4000, high 8000, max 16000).

- Native live element IDs, geometry and viewport in scene coordinates
  and canvas-local CSS pixels; exact arrow bindings, styles, label data,
  selected/current objects, tool state, file IDs, group/frame membership.
- Scene rotation, path points, negative coordinates, canvas offset,
  zoom and scroll are preserved. Native text is escaped as data. Large
  scenes are paged by serialized size (not silently truncated through
  an ID), current selection and visible objects first. An abbreviated
  preview is explicitly marked; exact-ID observation retrieves detail.
- Spatial-grid diagnostics report overlapping object bounds and
  connectors crossing unrelated objects, including standalone edge
  labels. These are geometric evidence, not a model behavior rule or
  an automatic instruction to change the student's work.
- A model can request read-only `[[observe: viewport]]`,
  `[[observe: selection]]`, `[[observe: page 2]]`, or
  `[[observe: ids aws,lambda]]` before or after a draw block. Only such
  an explicit model observation request triggers an extra inference
  round (at most two per user turn to avoid uncontrolled provider cost).
  The model sees the updated native state and previous action result.
- The existing DSL remains native: `zoom: aws,lambda` fits a combined
  target; `zoom: all` aims to fit the whole scene; `laser: aws` animates
  a transient target-aware ring. No fresh shape is required to operate
  a camera or pointer. Existing content and all IDs remain available.

## Camera and pointer

Camera math fits native geometry to actual available viewport after
board toolbar, open Assist pane, sidebar, and status overlays have
been measured. It includes rotated bounds, member frames and attached
labels; normal focus caps at 110% instead of extreme magnification.
On tiny screens, a full-cover Assist panel is closed when focus needs
the canvas. An exceptionally large target may not fit even at native
minimum zoom; report that outcome to the model instead of pretending
a clipped region is fully visible. The model can select a smaller
section. No automatic teaching camera sequence.

Laser rings are viewport overlays tied to the real target ID. They
follow pan and zoom live, are drawn and faded without modifying or
saving any board object, and vanish on Stop/chat switch/route change.
If the requested ring would lie offscreen, camera focus makes it
visible first. Existing manual navigation remains interruptible.
Camera actions are checked against live app state; the model can see
the resulting zoom, scroll and geometry. The visible AI cursor is
retained with a shorter, grouped label reveal; no forced extra model
calls for animation.

## Verification

- `node scripts/test/board-awareness.mjs`: native geometry and 700-element
  paging, exact-ID query, projection, offset/zoom/rotation, desktop and
  phone inset fit, laser ring coordinates, connector binding, action-only
  DSL, group focus, invalid IDs, and unchanged simple-chat mode.
- `node scripts/test/board-tools.mjs`: tool/toggle regression suite.
- The repository's pre-existing legacy full `boarddsl.mjs` suite has
  assertions about archived teacher rules and a mock mount crash, and
  `worker-meta-and-turns.mjs` expects a GET Meta route differently from
  the current worker. The untouched baseline reproduces these failures.
  No legacy teaching workflow was restored or worker behavior changed
  to hide them. Actual paid-model and cross-device visual acceptance
  are separate from deterministic tests. A local Chromium integration attempt
  was blocked by the missing browser binary and HTTP 403 downloading it;
  no live model/provider calls were made for this change.
