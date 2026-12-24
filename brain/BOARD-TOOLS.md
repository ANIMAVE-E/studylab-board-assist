# Board tools — knowledge note for every API model

Owner rule (2026-12-24): **any API model added to AI Assist — ChatGPT,
Claude, Gemini, Nvidia, Meta, or any other — must know which board tool
is where and what it is used for.** When Board is On, the board is part
of the model, not a separate tool. This is tool knowledge only, not
teacher/lesson rules (those were removed/archived; Assist is a simple
chat + optional Board drawing). Guardrails only, no bounded rules.

Implementation: `BOARD_TOOL_KNOWLEDGE` in `public/study/boardpage.js`
is appended to the system prompt whenever Board is On, and sent as
`body.boardTools` on every ask so any provider/server path can pass it
to its model. **A new provider path is not done until it sends this
note to the model.** Keep this doc and the constant in sync.
Source for locations: owner's 6 phone screenshots, 2026-12-24.

## Harness (how the model sees / acts / fails)

- Model input each Board-On ask: system prompt + tool map below +
  `[Current board: ...]` live scene state (ids, labels, types,
  connections; explicit "empty board" when blank) + chat history.
- Model output: prose + at most one `[[draw]]...[[/draw]]` DSL block.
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
| Hand | Pan/move canvas by dragging | `zoom: a\|all` (camera) |
| Selection (arrow) | Tap/drag select, move, resize | `lasso: a, b` selects |
| Pencil / freedraw | Hand-drawn strokes | `sketch id[Curve]` |
| Eraser | Tap element to delete it | `erase: a`; `clear:` all elements (chat stays) |
| Rectangle | Box / step / service | `id[Label\|kind]`; variants: diamond `id{Question?}`, ellipse `id((Label))`, rounded `id(Label)` |
| Arrow | Connect / flow | `a -> b`, `a ->\|label\| b`, `a ~> b` curved, `a -.-> b` dashed, `a ==> b` thick, `a <-> b` two-way; line `a -- b` |
| Text (A) | Free label / title | `text id[Caption]` |
| More (⋮) | Opens More tools menu | — |

## More menu (bottom-right ⋮)

| Option | Use | DSL |
|---|---|---|
| Insert image | Picture from device | `image id[Label]` placeholder |
| Sticky note | Note pinned on board | `sticky id[Text]` / `note: text` |
| Frame tool | Section/group boundary | `frame id[Name] {a, b}` |
| Web Embed | Embed web page/link on canvas | none — user-only, suggest, never fake |
| Draw to shape | Rough stroke auto-cleaned to shape | `sketch …` or clean shape directly |
| Laser pointer | Temporary pointer trail | `laser: a`; `highlight: a` rings element |
| Bucket fill | Fill closed shape with colour | kind on shape, e.g. `id[Label\|service]` |
| Generate → Text to diagram (AI) | Excalidraw built-in text→diagram | model does this natively via `[[draw]]` |
| Generate → Mermaid to Excalidraw | Paste Mermaid → diagram | model outputs equivalent `[[draw]]` |

## Sidebar (top-right toggle)

| Tab | Use |
|---|---|
| Find (magnifier) | "Find text on canvas…" search, jumps to matching text |
| Library (book) | Saved shapes; "No items added yet…" when empty; **Browse libraries** opens original Excalidraw libraries to download shapes; ⋮ = library options. Library items are user-added; model can refer to them, not insert via DSL |

## Hamburger menu (top-left)

| Option | Use |
|---|---|
| Open | Open saved `.excalidraw` file |
| Save to… | Save board file |
| Export image… | Export PNG/SVG of canvas |
| Command palette | Search/run any board command by name |
| Find on canvas | Same as sidebar Find |
| Help | Shortcuts / help |
| Reset the canvas | Deletes **this chat + its drawing completely**, fresh empty chat; other chats untouched. User-only — model `clear:` never does this |
| Light mode | Toggle light/dark theme |
| Canvas background | Board background colour swatch |
| Preferences | Opens Preferences submenu |

## Preferences submenu (hamburger → Preferences)

User-controlled toggles. Model knows where/what and can tell the user
to flip one; DSL does not change them.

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

## Per-chat board rules (owner, 2026-12-24)

- Every chat is individual/separate: its drawing and messages are saved
  under that chat only and never leak into another chat.
- If not reset/deleted, the drawing stays saved under that chat and
  comes back when the chat is reopened.
- User Reset canvas / delete-all / Clear chat = that chat **and** its
  drawing are completely deleted (record removed, fresh empty chat,
  no resurrect on reload). Other chats and the shape library stay.
- AI `erase:`/`clear:` only changes elements; it never deletes a chat.
- Element ids in `[Current board]` belong to the current chat only:
  reuse an id to edit/connect/erase it, new short id = new element.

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

## AI access audit (mocked, scripts/test/board-tools.mjs, 53 pass)
| Feature | AI access | Result |
|---|---|---|
| Tools: hand/selection/lasso/pencil/draw-to-shape/eraser/rectangle/diamond/ellipse/arrow/line/text/image/sticky/frame/web-embed/laser/bucket-fill/text-to-diagram | `tool: X` activate+verify | PASS (19/19 types) |
| Draw: rectangle/rounded/ellipse/diamond/sticky/text/sketch/image/frame, arrows (label/curved/dashed/thick/two-way), line, group, front/back | `[[draw]]` DSL compile | PASS (19 elements, 0 errors) |
| Actions: highlight/laser/zoom/lasso/erase/clear | DSL actions | PASS |
| Toggles: grid/zen/view/snap-objects/arrow-binding/snap-midpoints/hints/box-selection/input/theme/canvas-bg/tool-lock | `toggle: …` + verify | PASS |
| Sidebar Find/Library, Browse libraries | knows location/use; cannot open panel or insert library items | USER-ONLY |
| Hamburger Open/Save/Export/Command palette/Help | knows location/use; file dialogs are user actions | USER-ONLY |
| Insert image file, Web Embed URL entry | tool activates; picker/URL entry is user's | PARTIAL |
| Reset canvas | user-only by design (deletes chat+drawing); AI `clear:` only removes elements | USER-ONLY |
