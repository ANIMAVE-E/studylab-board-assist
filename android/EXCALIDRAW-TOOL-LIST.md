# Excalidraw board — full tool list (official reference)

Source: https://github.com/excalidraw/excalidraw @ c2afe49b0c37 (2026-12-22),
`packages/excalidraw/components/Tools.tsx`, `MobileToolbar.tsx`,
`css/theme.scss`, `packages/common/src/colors.ts|constants.ts`.
Native target: standalone Android, no website rendering, offline board.
AI Assist is separate and later; this list is board only.

## Mobile toolbar (official order)
Hand · Selection (popover: selection/lasso) · Draw/freedraw (popover) ·
Eraser · Rectangle/Diamond/Ellipse (popover, remembers last) ·
Arrow/Line (popover, remembers last) · Text (if fits) · Insert image
(if fits) · Frame (if fits) · More tools (⋯).
Tool button 36px, icon 16px, gap 4px, selected wash
`--color-surface-primary-container` (#e0dfff light / #403e6a dark),
selected icon `--color-brand-active` (#4440bf / #d0ccff).
Island bg white / #232329 dark, on-surface #1b1b1f / #e3e3e8,
primary #6965db, canvas bg white / #121212, logo text #190064 / #e2dfff.

## Tools — how each works
| Tool | Key | Behaviour |
|---|---|---|
| Hand (panning) | H | Drag pans canvas. Toggle tool: re-tap returns to previous. |
| Selection | V / 1 | Tap select, drag move, marquee box-select, handles resize, top handle rotate, endpoint handles on lines/arrows. Double-tap: edit text / bound label, empty = create text. |
| Lasso selection | — | Freeform loop selects enclosed elements. |
| Rectangle | R / 2 | Drag creates; fillable; rough double-stroke; bound label via double-tap. |
| Diamond | D / 3 | Same. |
| Ellipse | O / 4 | Same. |
| Arrow | A / 5 | Drag start→end, arrowhead, binds to shapes at ends (highlight), label double-tap. |
| Line | L / 6 | Drag, multi-point, binds, no arrowhead. |
| Draw (freedraw) | P/X / 7 | Freehand stroke, pressure/simulated pressure, smoothing. |
| Text | T / 8 | Tap places text editor; default font Excalifont 20px. |
| Sticky note | N | Note with bg #ffdf6b default, text inside. |
| Insert image | 9 | File picker, image element, resize keeps ratio option. |
| Eraser | E / 0 | Drag erases elements touched; toggle tool. |
| Frame tool | F | Drag creates named frame, elements inside belong to frame. |
| Draw to shape (autoshape) | Shift+X | Sketch recognised into shape/arrow. |
| Web Embed | — | Embed frame placeholder (content online only). |
| Laser pointer | K | Trail follows pointer, fades ~1s, not saved. |
| Bucket fill | B | Tap enclosed region/shape fills with background colour; error if no region. |
| More tools | ⋯ | Text, Insert image, Sticky note, Frame, Web Embed, Draw to shape, Laser, Bucket, then **Generate** heading: Text to diagram (AI), Mermaid to Excalidraw, Wireframe to code (AI, if enabled). Active extra tool replaces ⋯ icon and highlights. |
| Library | — | Sidebar: search, categories, tiles, tap insert, browse/install .excalidrawlib, save selection, rename/duplicate/delete/export item. |
| Lock | — | Keep selected tool active after drawing (tool lock toggle). |

## Gestures / canvas
- Pinch: two-finger zoom anchored at pinch midpoint + pan together;
  zoom range 10%–3000% (MIN_ZOOM 0.1, MAX_ZOOM 30). Half-drawn element
  cancelled; leftover finger must not jump-draw.
- One-finger drag: per active tool (draw/move/pan/marquee).
- Double-tap (selection): edit text/bound label; empty canvas creates text.
- Long-press shape/arrow toolbar cell: popover to pick rect/diamond/ellipse
  or arrow/line; remembers last choice and shows its icon.
- Zoom controls: − / % / + (step ×1.25 in native; official zoom in/out
  actions), tap % menu: zoom to fit, zoom to selection, levels, reset 100%.
- Undo/redo buttons; disabled state dimmed.
- Welcome (empty canvas): pencil-X logo + EXCALIDRAW wordmark
  (logo-text colour), heading, Open (load scene) + Help rows.
- Main menu: Open, Save to…, Export image…, Find on canvas, Help,
  Reset canvas, Preferences (grid, zen, view, snap, theme, canvas
  background…), theme toggle. (Native adds Library/Chats/Check updates —
  app features, kept below board items.)
- Context/selection actions: duplicate, delete, group/ungroup, lock,
  flip H/V, align/distribute, layer order, link, copy/paste style.

## Properties (official panel)
Stroke colour (top picks black #1e1e1e, red #e03131, green #2f9e44,
blue #1971c2, yellow #f08c00; full palette in colors.ts) ·
Background (transparent, #ffc9c9, #b2f2bb, #a5d8ff, #ffec99) ·
Fill style (hachure / cross-hatch / solid) ·
Stroke width (thin 1 / bold 2 / extra-bold 4) ·
Stroke style (solid / dashed / dotted) ·
Sloppiness/roughness (architect 0 / artist 1 / cartoonist 2) ·
Edges (sharp / round) · Opacity slider 0–100 ·
Font family (Excalifont default) + size S/M/L/XL (16/20/28/36) ·
Text align (left/centre/right) · Layers/actions as above.
Defaults: stroke #1e1e1e, background transparent, fill hachure,
width bold(2), style solid, roughness artist(1), opacity 100,
font Excalifont 20.

## Known native gaps vs official (fix list)
1. Palette tokens approximated navy/lavender → official tokens. [fixing]
2. Pinch zoom not midpoint-anchored, no pinch-pan, range 20–400% → 10–3000%.
3. Selection icon speech-bubble → official cursor arrow.
4. Shape/arrow long-press cycles instead of popover + remembered icon.
5. Properties: no fill style, dotted style, edges, font family/align;
   stroke/background picks differ from official top picks.
6. Extra-tools menu categorised Add/Draw vs official flat + Generate.
7. Font: system/cursive vs Excalifont (woff2 in repo; Android needs ttf —
   bundle if convertible, else closest hand font, honest gap).
8. Rough style: native double-stroke jitter vs rough.js exact.
9. Main menu order/labels vs official.
