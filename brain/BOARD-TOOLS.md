# Board tools — knowledge note for every API model

Owner rule (2026-12-24): **any API model added to AI Assist — ChatGPT,
Claude, Gemini, Nvidia, Meta, or any other — must know which board tool
is where and what it is used for.** This is tool knowledge only, not
teacher/lesson rules (those were removed/archived; Assist is a simple
chat + optional Board drawing).

Implementation: `BOARD_TOOL_KNOWLEDGE` in `public/study/boardpage.js`
is appended to the system prompt whenever Board is On, and sent as
`body.boardTools` on every ask so any provider/server path can pass it
to its model. **A new provider path is not done until it sends this
note to the model.** Keep this doc and the constant in sync.

## Where the tools are

Excalidraw toolbar: left-to-right on desktop, top bar on phone. The
user uses the tools by touch; the model uses the same tools through
one `[[draw]]...[[/draw]]` DSL block (one statement per line, no
coordinates, no raw JSON).

## Tool map (tool — where/use — DSL)

| Tool | Use | DSL |
|---|---|---|
| Selection / hand | move, pan, select elements | `lasso: a, b` selects |
| Rectangle | boxes, services, steps | `id[Label\|kind]` |
| Diamond | decisions / branches | `id{Question?}` |
| Ellipse | start/end, states, nodes | `id((Label))` |
| Rounded rectangle | soft boxes, pills | `id(Label)` |
| Arrow | flow / connection | `a -> b`, `a ->\|label\| b`, `a ~> b` curved, `a -.-> b` dashed/optional, `a ==> b` thick/main, `a <-> b` two-way |
| Line | plain connector, divider, underline | `a -- b` |
| Freedraw | hand-drawn curve / check / circle | `sketch id[Curve]` |
| Text | free label / title | `text id[Caption]` |
| Sticky note | note pinned on board | `sticky id[Text]` or `note: text` |
| Image | image placeholder | `image id[Label]` |
| Frame | group / section boundary around elements | `frame id[Name] {a, b}` |
| Eraser | remove one element | `erase: a` |
| Clear | remove all board elements (chat stays; AI clear never deletes the chat) | `clear:` |
| Laser pointer | pointer pulse on an element | `laser: a` |
| Highlight | ring an element | `highlight: a` |
| Zoom | camera to element / whole board | `zoom: a` / `zoom: all` |
| Group | group elements | `group: a, b` |
| Z-order | bring to front / send to back | `front: a` / `back: a` |

Layouts: `layout: lr` left-right flow, `tb` top-bottom, `array` row of
cells, `list` linked list, `tree` hierarchy. `title: X` sets the title.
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
