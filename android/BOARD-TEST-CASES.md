# Board test cases — Android native (official Excalidraw reference)

Run ALL before pushing any update. Board first; AI Assist later.
Automated: `tests/run-tests.sh` (ProviderRouter/Model/UpdateManager/
touch-routing) + `tests/board-audit-test.py` (official-reference guards).
Manual/phone: checklist below at 360/390/412dp widths, portrait+landscape.

## Toolbar & tools
- [ ] Order: Hand, Selection, Draw, Eraser, Rect/Diamond/Ellipse, Arrow/Line, Text, More (⋯)
- [ ] Each tool tap selects (wash #e0dfff, icon #4440bf), draws correctly
- [ ] Long-press Rect cell → popover Rectangle/Diamond/Ellipse, icon remembers choice
- [ ] Long-press Arrow cell → popover Arrow/Line, icon remembers choice
- [ ] Hand drag pans; re-tap Hand returns to previous tool
- [ ] Selection tap/marquee/lasso, move, resize handles, rotate, endpoints
- [ ] Draw freedraw smooth, variable width, no jump after pinch
- [ ] Eraser drag erases touched only, label goes with container
- [ ] Rect/Diamond/Ellipse drag, rough double-stroke, fill inside outline
- [ ] Arrow binds both ends, highlight shows, moves with shape
- [ ] Line multi-point, binds
- [ ] Text tap → editor, Excalifont look, size S/M/L/XL 16/20/28/36
- [ ] Sticky note default #ffdf6b, text inside
- [ ] Insert image, resize, persists after restart
- [ ] Frame drag, name, contents move with frame
- [ ] Web Embed placeholder offline, no crash
- [ ] Laser trail fades, not saved
- [ ] Bucket fill shape + enclosed region; no-region message
- [ ] Draw-to-shape sketch → recognised shape/arrow
- [ ] More-tools menu official order + Generate heading (Text to diagram AI, Mermaid)
- [ ] Mermaid to Excalidraw offline conversion
- [ ] Library: search, categories, tiles, insert, save selection, import/export .excalidrawlib, rename/duplicate/delete
- [ ] Tool lock keeps tool after drawing; off returns to Selection

## Gestures / zoom / double-tap
- [ ] Pinch zoom anchored at midpoint (point under fingers stays), pinch-pan together
- [ ] Zoom range 10%–3000%, zoom pill −/%/+ step, tap % menu fit/selection/levels/reset
- [ ] Double-tap shape → bound label edit; double-tap text → edit; double-tap empty → new text
- [ ] Double-tap does not fire on slow taps / far apart taps
- [ ] Two-finger pinch cancels half-drawn element, leftover finger no jump-draw
- [ ] Undo/redo buttons + disabled dim state; undo after every op type
- [ ] Welcome Open/Help rows tappable, disappear after first element

## Properties / options
- [ ] Stroke picks exact: #1e1e1e #e03131 #2f9e44 #1971c2 #f08c00 + palette
- [ ] Background picks: transparent #ffc9c9 #b2f2bb #a5d8ff #ffec99 + palette
- [ ] Fill style hachure/cross-hatch/solid (default solid)
- [ ] Width Thin/Medium/Bold 1/2/4; freedraw half
- [ ] Style solid/dashed/dotted exact dash pattern, single pass
- [ ] Sloppiness Architect/Artist/Cartoonist 0/1/2 visible difference
- [ ] Edges sharp/round, rect radius adaptive max 32
- [ ] Opacity 0–100 step 10, applies stroke+fill+text
- [ ] Font family/size/align; defaults persist for next element (all props)
- [ ] Mixed selection: no false highlight
- [ ] Group/ungroup, lock/unlock, flip, align×6, distribute×2, layers×4, duplicate, delete, link
- [ ] Selection box solid #6965db 1/zoom, padding 4/zoom, corner handles, rotate handle
- [ ] Dark theme: canvas #121212, island #232329, element colours readable (invert transform)

## Menus / files / offline
- [ ] Main menu official order; Open/Save/Export/Find/Help/Reset/Preferences/theme
- [ ] Export PNG/SVG/JSON, share, save-to-device; import .excalidraw JSON round-trip
- [ ] Preferences: grid, zen, view, snap objects/grid, angle snap, lasso, canvas background
- [ ] Airplane mode: every board tool/menu/library/export works, only AI/embeds/browse need net
- [ ] Restart app: scene, selection defaults, theme, library restored; deleted stays deleted

## Mobile optimisation (fully)
- [ ] Touch targets ≥44dp cells (36dp visual), menu rows ≥44dp, no overlap at 360dp
- [ ] Safe-area: status/gesture bars never cover chrome (portrait+landscape, cutout)
- [ ] One-hand reach: toolbar bottom, undo/redo + zoom above toolbar, Assist composer no overlap
- [ ] Gestures: pinch, pan, double-tap, long-press popovers; palm/stylus draw, finger pan option
- [ ] Performance: 500-element scene pan/zoom/draw 60fps feel, no onDraw allocation, debounced save
- [ ] Battery: no idle redraw loop, laser stops, autosave debounced, no network polling offline
- [ ] Phone widths 360/390/412 + landscape: toolbar fits, menus scroll, text not clipped
- [ ] Keyboard open: composer/text editor visible, board not covered wrongly
- [ ] Low memory / rotation / background-return: scene intact, no crash
