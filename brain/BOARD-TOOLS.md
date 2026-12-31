# Board tools — knowledge note for every API model

Future agents: read `brain/AGENT-INSTRUCTIONS.md` first (first
principle: no rules/no guardrails set by us, API's own only).

Owner rule (2026-12-24): **any API model added to AI Assist — ChatGPT,
Claude, Gemini, Nvidia, Meta, or any other — must know which board tool
is where and what it is used for.** When Board is On, the board is part
of the model, not a separate tool. This is tool knowledge only, not
teacher/lesson rules (those were removed/archived; Assist is a simple
chat + optional Board drawing). **No rules and no guardrails are set
by us** (owner, 2026-12-24): there is no guardrail folder, layer, or
bounded rule set in this project — the only guardrails are the API
provider's own. **NO user-only restrictions: the AI can do
everything on the board.**

Implementation: `BOARD_TOOL_KNOWLEDGE` in `public/study/boardpage.js`
is appended to the system prompt whenever Board is On, and sent as
`body.boardTools` on every ask so any provider/server path can pass it
to its model. **A new provider path is not done until it sends this
note to the model.** Keep this doc and the constant in sync.
Source for locations: owner's 6 phone screenshots, 2026-12-24.

## Harness (how the model sees / acts / fails)

- Model input each Board-On ask: stable system capability map plus
  `[Current board full state]` from the live native Board Awareness API.
  Every element is discoverable by its exact ID and page; the live
  observation carries coordinates, viewport, arrow endpoints, style,
  selection, tool/toggle states and menus. Scope can be requested with
  `[[observe: viewport]]`, `[[observe: page 2]]` or
  `[[observe: ids a,b]]`. No screenshots or mandatory model warm-up.
  See [BOARD-AWARENESS.md](BOARD-AWARENESS.md).
- Model output: normal conversational prose + at most one `[[draw]]...[[/draw]]` DSL block.
  Client compiles (`boarddsl.js`) and applies directly
  (`nativeBoard.applyCompiled`); no lesson/check/player in between.
- Errors are visible, never silent: draw parse failure, apply failure
  and stream errors go to the Live log (`error` entries) and the chat
  shows "Drawing failed — tap Retry" with a Retry button. Successful
  applies log block count + element ids; board state sent to the model
  is logged (`board-state` entries).

## Screen layout (phone, from screenshots)

| Where | What |
|---|---|
| Top-left | Hamburger menu |
| Top-right | Sidebar toggle (Find / Library panel) |
| Bottom toolbar | Hand, selection, pencil, eraser, rectangle, arrow, text (A), more (⋮) |
| Above bottom toolbar, right | Undo / redo |
| Right side, orange stars | AI Assist chat open/close |

## Bottom toolbar (left → right)

| Tool | Use | DSL |
|---|---|---|
| Hand | Pan/move canvas by dragging | `zoom: a,b\|all` (responsive camera) |
| Selection (arrow) | Tap/drag select, move, resize | `lasso: a, b` selects |
| Pencil / freedraw | Hand-drawn strokes | `sketch id[Curve]`; free sketch: `path/curve/poly id #color w4 fill #color: x,y ...`, `pencil/pen/stroke` aliases (tapered pressure), `line`/`arrow id: x,y ...` free connectors, `star/hexagon/pentagon/ellipse/rect/triangle id #color fill #color at cx,cy 120x80`, modifiers dotted/closed/smooth/rough0-2/flat; laser/erase/zoom work in sketches (1000x700 canvas — draw a thing itself, e.g. a mango tree, not only diagrams) |
| Eraser | Tap element to delete it | `erase: a`; `clear:` all elements (chat stays) |
| Rectangle | Box / step / service | `id[Label\|kind]`; variants: diamond `id{Question?}`, ellipse `id((Label))`, rounded `id(Label)` |
| Arrow | Connect / flow | `a -> b`, `a ->\|label\| b`, `a ~> b` curved, `a -.-> b` dashed, `a ==> b` thick, `a <-> b` two-way; line `a -- b` |
| Text (A) | Explanations, examples, questions, notes and labels (any length; boxes grow/wrap, no element/step/label caps) | `text id[Caption]` |
| More (⋮) | Opens More tools menu | — |

## More menu (bottom-right ⋮)

| Option | Use | DSL |
|---|---|---|
| Insert image | Picture | `action: insert-image <url>` places real picture; `tool: image` picker; DSL `image id[Label]` placeholder |
| Sticky note | Note pinned on board | `sticky id[Text]` / `note: text` |
| Frame tool | Section/group boundary | `frame id[Name] {a, b}` |
| Web Embed | Embed web page/link on canvas | `action: web-embed <url>` places it; `tool: web embed` selects tool |
| Draw to shape | Rough stroke auto-cleaned to shape | `sketch …` or clean shape directly |
| Laser pointer | Temporary pointer trail | `laser: a` traces a temporary target ring using live viewport coordinates; `highlight: a` rings element |
| Bucket fill | Fill closed shape with colour | kind on shape, e.g. `id[Label\|service]` |
| Generate → Text to diagram (AI) | Excalidraw built-in text→diagram | model does this natively via `[[draw]]` |
| Generate → Mermaid to Excalidraw | Paste Mermaid → diagram | model outputs equivalent `[[draw]]` |

## Sidebar (top-right toggle)

| Tab | Use |
|---|---|
| Find (magnifier) | "Find text on canvas…" search, jumps to matching text |
| Library (book) | Saved shapes; "No items added yet…" when empty; **Browse libraries** opens original Excalidraw libraries to download shapes; ⋮ = library options. AI opens it (`action: open-library`), browses (`action: browse-libraries`), adds (`action: add-library <url>`, any https `.excalidrawlib`), inserts any item (`action: insert-library <number|id|text>`) |

## Hamburger menu (top-left)

| Option | Use |
|---|---|
| Open | Open saved `.excalidraw` file | `action: open-file` picker; `action: load-scene <url>` loads directly |
| Save to… | Save board file | `action: save` downloads `.excalidraw`; `action: save-dialog` |
| Export image… | Export PNG/SVG of canvas | `action: export png|svg|json`; `action: export-image` dialog |
| Command palette | Search/run any board command by name | `action: command-palette` |
| Find on canvas | Same as sidebar Find | `action: open-find`; `action: find <text>` selects matches |
| Help | Shortcuts / help | `action: help` |
| Reset the canvas | Deletes **this chat + its drawing completely**, fresh empty chat; other chats untouched. `action: reset-canvas` does exactly this; DSL `clear:` only removes elements |
| Light mode | Toggle light/dark theme |
| Canvas background | Board background colour swatch |
| Preferences | Opens Preferences submenu |

## Preferences submenu (hamburger → Preferences)

AI flips every toggle itself with `toggle:` lines, verified against
appState (see below).

| Toggle | Meaning |
|---|---|
| Select on: Wrap / Overlap | Wrap = selection box must fully contain element; Overlap = touching is enough |
| Input: Trackpad / Mouse | Gesture style for pan/zoom |
| Tool lock | Keep tool active after use instead of returning to selection |
| Snap to objects | Elements snap-align to each other while moving |
| Toggle grid | Show/hide background grid |
| Zen mode | Hide UI chrome, canvas only |
| View mode | Read-only viewing, no editing |
| Canvas & Shape properties | Stroke/fill/opacity/font panel for selected shapes |
| Arrow binding ✓ | Arrows stick to shapes, follow when moved (DSL arrows are bound) |
| Snap to midpoints ✓ | Connections snap to shape side midpoints |
| Toolbar hints ✓ | Tool name hints shown |

## DSL extras

Layouts: `layout: lr` left-right flow, `tb` top-bottom, `array` row of
cells, `list` linked list, `tree` hierarchy. `title: X` sets title.
`group: a, b`, `front: a` / `back: a` z-order.
Element kinds: `client service server db cache queue note`.
Free writing (owner, 2026-12-26): write labels/notes as you want — long
sentences with punctuation (`: , ; . = ?`) are fine, no safe/short-label
restriction. Shape aliases work: `ellipse id((Label));`,
`rectangle id[Label];`, `diamond id{Question?};` (trailing/semicolon
separators fine, several statements may share one line). Long notes:
`text id[1. Validate: check schema, clean fields; reject bad input]`.
Arrows may point at a not-yet-declared id; it is auto-created.

## Per-chat board rules (owner, 2026-12-24)

- Every chat is individual/separate: its drawing and messages are saved
  under that chat only and never leak into another chat.
- If not reset/deleted, the drawing stays saved under that chat and
  comes back when the chat is reopened.
- User Reset canvas / delete-all / Clear chat = that chat **and** its
  drawing are completely deleted (record removed, fresh empty chat,
  no resurrect on reload). Other chats and the shape library stay.
- AI `erase:`/`clear:` only changes elements; it never deletes a chat.
- Element ids in `[Current board]` belong to the current chat only.
  Declaring an id again (`client[New Label]`, title, arrows) always
  creates a NEW element, auto-renamed (`client-2`) when the id already
  exists — a new diagram never merges into or erases the old one, and
  its arrows/labels follow the renamed ids. A bare endpoint
  (`client -> cache[Cache]`) references the existing element, and
  explicit `erase:`/`zoom:`/`laser:`/`highlight:` target the existing
  id exactly. New drawings land as an organised A4 page (title
  top-left, diagram, notes below) anchored at the visible top-left,
  stepped clear of existing content.

## Tool selection + toggles (2026-12-24 fix)
Selecting a tool must really activate it: model emits `tool: sticky`
(any tool name) or the client executes the user's own "select X"
intent deterministically. Client calls Excalidraw `setActiveTool`,
verifies `appState.activeTool.type`, logs `board-tool: tool selected: …`,
closes the chat sheet on phone and shows a status pill. If verification
fails it says so + Retry — never claims selected in prose only.
Toggles: `toggle: grid on`, `theme dark`, `box-selection overlap`,
`input mouse`, `snap to objects on`, `arrow binding off`,
`snap to midpoints off`, `toolbar hints off`, `zen mode on`,
`view mode on`, `tool lock on`, `canvas background #112233` — each
verified against appState after updateScene.

## AI actions (no user-only, 2026-12-24)
Model emits `action: <name> <arg>` lines (or the client executes the
user's own intent deterministically: "open the library", "reset the
canvas", "export as png", "browse libraries", undo/redo…). Client
executes for real, verifies state/elements, logs `board-action`
(or `error` + honest failure + Retry — never a prose-only claim).
Actions: `open-library`, `open-find`, `close-sidebar`,
`browse-libraries`, `insert-library <number|id|text>`,
`add-library <url>`, `menu`, `preferences`, `shape-properties`,
`canvas-background`, `command-palette`, `help`, `text-to-diagram`,
`mermaid`, `charts`, `export-image`, `save-dialog`, `close-panels`,
`save`, `export png|svg|json`, `open-file`, `load-scene <url>`,
`insert-image <url>`, `web-embed <url>`, `reset-canvas`,
`clear-board`, `undo`, `redo`, `select <ids>`, `select-all`,
`deselect`, `delete-selected`, `duplicate-selected`, `find <text>`,
`zoom-in`, `zoom-out`, `zoom-fit`.
Browser limits only (not rules): `open-file` opens the picker, the
user chooses the file (browsers forbid picking for them);
`load-scene <url>` / `insert-image <url>` / `web-embed <url>` need
no picker. Downloads (save/export) start automatically.

## AI access audit (mocked, scripts/test/board-tools.mjs, 111 pass / 0 fail)
| Feature | AI access | Result |
|---|---|---|
| Tools (19 types) | `tool: X` activate+verify | PASS |
| Draw DSL shapes/arrows/sticky/text/frame/etc | `[[draw]]` | PASS |
| Toggles (all Preferences + theme/background) | `toggle: …` + verify | PASS |
| Sidebar Library/Find open+close, Browse libraries | `action: open-library/open-find/browse-libraries` | PASS |
| Insert library item, add library from URL | `action: insert-library/add-library` | PASS |
| Hamburger menu, Preferences, shape properties, canvas background | `action: menu/preferences/shape-properties/canvas-background` | PASS |
| Command palette, Help, Text-to-diagram, Mermaid, Charts | `action: …` dialog + verify | PASS |
| Open file / load scene URL, Save, Export PNG/SVG/JSON + dialogs | `action: open-file/load-scene/save/export…` | PASS |
| Insert image URL, Web Embed URL | `action: insert-image/web-embed <url>` placed+selected | PASS |
| Reset canvas (chat+drawing deleted), clear board | `action: reset-canvas/clear-board` + verify | PASS |
| Undo/redo, select/all/deselect, delete/duplicate selected, find text, zoom | `action: …` + verify | PASS |
| Full visibility: elements/selection/tool/toggles/menus/dialogs/files/library | `[Current board full state]` every Board-On ask | PASS |

## AI cursor (2026-12-24)
Little cute black arrow (16x20px, thin purple `#8b5cf6` outline, small
AI tag, sharp 1px shadow — no blur/big glow). When the AI draws, the
new elements are hidden same-tick and revealed step-by-step as the
cursor glides to each one (frame → shapes/labels → arrows last),
click ring on arrival, status "Drawing step i/N: <label>", total
capped ~5s, reduced-motion = instant. Tool/action directives: cursor
visits the toolbar/menu/library spot and clicks. Diagrams are drawn,
never printed all at once.


## Deterministic execution fix (2026-12-24, laser live bug)

Root cause: Excalidraw/React state updates are async. Sync verification
read the OLD activeTool (e.g. `lasso`) in the same tick, false-failed,
and the Assist sheet stayed covering the board -- tool looked unselected
/unusable, especially laser. Also user intent only ran after the model
reply and was skipped when the model drew or failed.

Fix: pure tool/action/toggle commands execute deterministically in
`ask()` before any model call (no hallucination, no credits); async
poll-verify (900ms) + real toolbar-button DOM fallback
(`data-testid="toolbar-<type>"`, extra-tools menu first); user intent
also merges into model replies even when a diagram drew; sheet closes
on phone for every board command; laser shows a visible red trail demo
(synthetic canvas drag + overlay) and stays active for the user's drag.
Teaching/question/draw requests are never hijacked as pure commands.

On mixed drawing + unrequested clear, new content is added without erasing existing material; a clear-only model action can clear its own generated elements. Explicit learner clear still uses the existing board action. Literal arrows, semicolons and pipes inside a text label are written as text, not interpreted as tools. Native action verification and trace distinguish chat output from actual board writes.
