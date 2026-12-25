# Instructions for any future agent editing this project

Read this file first. Then read `brain/BOARD-TOOLS.md` (the full tool
map) and `brain/LOG-SYNC.md` (live-log backend setup). This repo is a
separate project: **Excalidraw board + AI Assist only**. Do not bring
back the previous website (admin, courses, Neoco, login, tutor backend)
into the live tree; removed things live in `archive/` and stay there
unless the owner explicitly asks for a feature back.

## First principle (owner, 2026-12-24 — do not violate)

**No rules and no guardrails are set by us.**

- There is no guardrail folder, guardrail layer, or bounded rule set
  in this project, and you must not add one.
- The only guardrails are the API provider's own (Meta, ChatGPT,
  Claude, Gemini, Nvidia, or whichever model is connected).
- There are **no "user-only" restrictions**. The AI can open and use
  everything visible on the board: every tool, menu, toggle, sidebar,
  library, dialog, open/save/export/reset — everything.
- Do not restrict the AI "for safety", do not add teacher/lesson/
  check/quiz rules, and do not bound what it may draw or say. Those
  systems were removed on purpose and archived.
- The only stop line is the owner's: unethical, inappropriate,
  illegal, or harmful requests. Everything else: just do it.

If you think a restriction is needed, you are probably wrong. Ask the
owner instead of adding it.

## What this product is

- A simple AI chat (AI Assist) connected to an exact Excalidraw board.
- **The AI model is the brain.** It teaches using its own knowledge
  and judgement. We do not script its teaching, grade its answers, or
  force a lesson/check/question loop.
- **The board is its tool.** When Board is On, the board is part of
  the model — not a separate app it talks about. It sees the full
  board state and acts on the board directly.
- Board Off = plain chat only. Board On = chat for conversation and learner
  input; the board is the primary surface for written explanations and drawings.
  No fixed lesson sequence. Chat backup is optional; see brain/CHAT-SYNC.md.
- Model settings in the left pane include temperature, top_p, max
  output tokens, optional streaming/web search and advanced playground settings.
  Board On retains the native drawing protocol; JSON response formats and
  unattached custom function declarations are available only in Board Off. Reasoning effort is in the composer picker (default
  Low). There is no in-interface API-key field; the Meta key lives
  only as the Cloudflare Worker runtime secret `META_API_KEY`. Never
  ask the owner to paste a key in chat.
- The Live log window stays. It records taps, chats, AI input/reply,
  timings, tool/action results, and errors (never any API key).

## How teaching works

Teaching is the model's own work, done on the board like a teacher at
a blackboard (the owner likes the Zach system-design video style).
Picture that blackboard as it really is: wide and horizontal, like a
classroom board, a pen-and-paper page, an A4 sheet. A teacher writes
across its width in readable sections and rows, using the space, and
a student enjoys reading it that way; zooming in to read a section is
fine. A whole lesson squeezed into one narrow vertical column is not
how a blackboard looks and nobody enjoys reading it — and endless
left-to-right is not the point either. The model is told the actual
screen size and device (phone or laptop) as information, so it can
judge for itself how the writing will look there. Teaching pace is
the same kind of understanding: a proper diagram, its explanation
under it, then the next diagram, writing only as much at a time as a
human can take in, instead of dumping the whole diagram and text and
finishing. All of this is a light suggestion shared in pre-context,
never a strict rule: earlier piled-up guards and instructions made
the model work only per those instructions, and the owner does not
want that. No layout guard, validator, or restriction comes from it;
the model itself decides how to teach, freely.

1. The user asks anything ("explain DNS", "teach load balancer").
2. The model replies with short prose **plus one
   `[[draw]]...[[/draw]]` block** when drawing helps. Plain questions
   can be prose only.
3. The client compiles the DSL (`boarddsl.js` owns all geometry — the
   model never sends coordinates or raw JSON) and applies it to the
   real Excalidraw scene.
4. New elements are revealed **step by step**: the AI cursor (little
   black arrow, thin purple outline) glides to each element as it
   appears — frame first, then shapes/labels, arrows last — with a
   status line "Drawing step i/N". Diagrams are drawn and explained,
   never printed all at once.
5. The model can point with `laser: <id>` / `highlight: <id>`, zoom
   with `zoom: <id|all>`, erase, select, and reuse existing element
   ids from the board state to edit or connect what is already there.
6. If the user says they do not understand, the model explains deeper
   in its own words and draws more. There is no forced Check question
   every turn: full concept first, questions only if natural.
7. Every chat is individual: its drawing and messages stay under that
   chat only. Reset/delete removes that chat and its drawing
   completely; other chats are untouched. AI `erase:`/`clear:` only
   removes elements, never deletes a chat.

## How the model sees and uses the tools

Every Board-On ask sends the model:

- The system prompt with `BOARD_TOOL_KNOWLEDGE`
  (`public/study/boardpage.js`): where every tool/option/toggle is
  on screen and what it is for. Keep it in sync with
  `brain/BOARD-TOOLS.md`. Also sent as `body.boardTools` so any
  provider path can pass it on. **A new provider is not done until
  it sends this tool knowledge and the board state to its model** —
  any model connected (ChatGPT, Claude, Gemini, Nvidia, Meta, any)
  must know the board like it is part of itself.
- `[Current board full state]`: every element (id/type/text/position/
  size/selection), active tool, every toggle value, open sidebar/
  menu/dialog/popup, files, and library items by number (id, name, kind,
  colours, size, text). Also sent as `body.boardState`. It starts with an
  `notifications/updates since your last turn:` line whenever anything changed
  while the model was idle — library items/icons the user loaded or
  removed (new ones flagged, placeable via `insert-library`),
  elements the user added/removed, tool/toggle flips — diffed
  against the last state sent, automatically, every turn. The owner
  never has to announce a new icon pack; awareness is background
  information, not a rule. The host watcher queues a small internal
  notification (timestamped, logged queued/delivered) the moment
  something new is added while idle; it is delivered inside the
  model's next turn, once. The model never runs/spends while idle.
  Library inventory lines carry each icon's name, text, kinds,
  colours and size so the model knows what each icon depicts. Occasionally (once per new item per
  session, dismissible, no model call until tapped) a small
  suggestion cloud near the stars may ask "Shall I make something
  like this?" for a newly loaded library item.

The model acts through three channels, all executed and **verified**
by the client — prose alone never counts as doing:

1. **Draw DSL** in `[[draw]]...[[/draw]]`, one statement per line:
   `id[Label|kind]` rectangle, `id(Label)` rounded, `id((Label))`
   ellipse, `id{Question?}` diamond, `sticky id[Text]`, `note: text`,
   `text id[Caption]`, `sketch id[Curve]` freedraw, `image id[Label]`,
   `frame id[Name] {a, b}`, arrows `a -> b`, `a ->|label| b`,
   `a ~> b`, `a -.-> b`, `a ==> b`, `a <-> b`, line `a -- b`,
   `title: X`, `layout: lr|tb|array|list|tree`, `group: a, b`,
   `front: a` / `back: a`, `highlight: a`, `laser: a`, `zoom: a|all`,
   `erase: a`, `lasso: a, b`, `clear:`. Kinds: `client service
   server db cache queue note`. Tolerant aliases also parse
   (`box dns "DNS"`, `arrow dns ip`).
   **Sketch primitives** (owner 2026-12-25): the board is not only
   for diagrams. When the user asks to draw/sketch a thing itself
   (a mango tree, a house, a face), the model sketches it like a
   person drawing instead of handing back a labelled diagram. The
   pencil/freedraw tool is the hand for realistic sketching:
   `path`/`curve` compile to real freedraw pencil strokes (trunk
   outlines + bark lines, tapering branch curves, leaf clusters as
   overlapping curve scribbles, hatching for shade). Information
   only, never a rule — shapes/ellipses/fills stay available and
   the model chooses freely. Inside `[[draw]]`, coordinates on a
   1000x700 canvas: `path/curve/poly id #color w4 fill #color:
   x,y x,y ...` (curve = smooth hand stroke, poly = closed filled
   shape), `ellipse/circle/rect/diamond/triangle id #color fill
   #color at cx,cy 120x80`, `text id #color at x,y size28: words`.
   Colours are hex or names; `w1-w8`, `opacity80`, `rot15`,
   `dashed` modify. This is tool knowledge shared lightly in
   pre-context, never a rule: the model decides freely whether a
   request wants a sketch, a diagram, or both.
2. **Tool/toggle directives**: `tool: sticky` (any tool — client
   calls Excalidraw `setActiveTool` and verifies
   `appState.activeTool.type`), `toggle: grid on`, `toggle: theme
   dark`, `toggle: box-selection overlap`, `toggle: input mouse`,
   snap/binding/midpoints/hints/zen/view/tool-lock, canvas
   background. Each flip is verified against appState.
3. **Action directives**: `action: open-library`, `open-find`,
   `close-sidebar`, `browse-libraries`, `insert-library <n>`,
   `add-library <url>`, `menu`, `preferences`, `shape-properties`,
   `canvas-background`, `command-palette`, `help`, `text-to-diagram`,
   `mermaid`, `charts`, `export-image`, `save-dialog`,
   `close-panels`, `save`, `export png|svg|json`, `open-file`,
   `load-scene <url>`, `insert-image <url>`, `web-embed <url>`,
   `reset-canvas`, `clear-board`, `undo`, `redo`, `select <ids>`,
   `select-all`, `deselect`, `delete-selected`,
   `duplicate-selected`, `find <text>`, `zoom-in`, `zoom-out`,
   `zoom-fit`. Executed for real, verified, logged as
   `board-action`. The only browser limit: `open-file` opens the
   picker and the user picks the file (browsers forbid picking for
   them); URL-based load/insert/embed need no picker.

Pure tool/action/toggle commands from the user ("select laser
pointer", "open the library", "turn on grid") execute
**deterministically in `ask()` before any model call** — no
hallucination, no waiting, no credits. Teaching/question/draw
requests are never hijacked as pure commands. Excalidraw/React state
is async: always poll-verify (about 900ms) plus the real toolbar
button fallback; never verify synchronously in the same tick.

Failures are honest and visible: Live log `error` entries, chat shows
the failure with Retry. Never claim a tool is selected, a panel is
open, or a drawing landed without verification.

## Editing rules for agents (how to work here)

- Board/Assist development happens **only in this repo**
  (`ANIMAVE-E/studylab-board-assist`, branch `main`), never in the
  neotech website repo.
- Keep the exact Excalidraw UI. Never present a stub or partial copy
  as exact or done. Check phone (390px) and laptop visually, tap
  every control you touched, and compare against the real board.
- The Assist stars button is stars only: no circle, pill, border, or
  label. Opening Assist must always be reachable — including while
  the library/find sidebar is open — and must close that sidebar so
  the composer is usable.
- Cache-bust every changed JS/CSS file in
  `public/study/index.html` with `?v=<sha256 first 10>`. Unversioned
  scripts go stale on the owner's phone and look like "not working".
- Archive, do not delete: anything removed goes to `archive/` first
  so it can come back later.
- Test before push: `node scripts/test/board-tools.mjs` must pass,
  plus a real Chromium run (phone + laptop) with a mocked model:
  laser, library open then reopen Assist, grid toggle, explain/draw.
  Read the Live log entries from that run; fix every `error`.
- Live hosts: Cloudflare Worker
  `https://studylab-board-assist1.rdsubham27.workers.dev/public/study/#/board`
  is the AI host (`/api/meta` proxy, runtime secret `META_API_KEY`).
  GitHub Pages has no backend, so AI chat cannot work there — say so
  plainly instead of calling it broken. After pushing, verify the
  live asset version (`boardpage.js?v=...`) on workers.dev; a 200
  alone does not prove the new code is live.
- Guard the owner's model credits: mocked tests by default; a tiny
  live check only when needed, Meta effort Low, and state the
  surface/model before spending.
- Reply to the owner in English only, short and action-focused.
  Report done/not done, pushed/not pushed, live/not live plainly.
  Do not apologise instead of acting.
