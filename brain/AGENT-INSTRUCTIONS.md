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
- Board Off = plain chat only. Board On = chat + full board access.
- Model settings in the left pane mirror the dev.meta.ai playground,
  per model: Temperature, Max tokens, Top P, Reasoning effort (also
  in the composer picker, default Low; both stay in sync), Streaming
  toggle, Web search toggle, and Advanced — Add message/example
  turns, Response format (Text / JSON object / JSON schema), Tools →
  Add tool (function-tool definitions). All are wired to the Meta
  Responses API, not UI-only: web search sends
  `tools: [{type: "web_search"}]` (search grounding; cited sources are
  listed under the answer), response format sends `text.format`,
  example messages are sent before the chat history, function tools
  are sent flat (`{type: "function", name, description, parameters}`).
  A user-defined function has no local code attached here: if the
  model calls one, the call is shown in the chat and logged, never
  silently executed or faked. There is no in-interface API-key field;
  the Meta key lives
  only as the Cloudflare Worker runtime secret `META_API_KEY`. Never
  ask the owner to paste a key in chat.
- The Live log window stays. It records taps, chats, AI input/reply,
  timings, tool/action results, and errors (never any API key).
- Chats are stored on the server in Cloudflare KV (`CHATS` binding,
  `GET/PUT /api/assist-boards` in `worker.js`; setup in
  `brain/CHAT-SYNC.md`), with a local IndexedDB cache/outbox for
  offline work. A delete is a tombstone on server and device: it must
  never resurrect after refresh. Without the KV binding the endpoint
  answers 501 local-only and deletes persist as local tombstones.
  Ownership is a random per-device token (no login on this host), so
  phone and laptop have separate server lists until pairing exists.

## How teaching works

Teaching is the model's own work, done on the board like a teacher at
a blackboard (the owner likes the Zach system-design video style):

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
  menu/dialog/popup, files, and library items by number. Also sent
  as `body.boardState`.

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
