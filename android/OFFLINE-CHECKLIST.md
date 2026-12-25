# Offline Checklist — Study Lab Board (Native Android)

Date: 2026-12-25 IST. Purpose: prove the native app is **full standalone** —
with the network completely off, drawing and everything else works; only AI
(and the named online items) needs internet, and those fail clearly without
hanging or losing data.

**How to run:** enable **Airplane mode** (Wi-Fi and mobile data off) before
item 1 and keep it off until the last section. Use a fresh install for the
first full run, then repeat key sections after an app restart. Every item is
pass/fail on the owner's phone; record device, Android version, app version,
and date per run. A single failure blocks release (Rule No. 1: nothing that
worked may break; compare before/after every change).

Expected result = what must happen **offline**. "Online-only" items must
show a clear message, keep all data/drafts, and return control immediately —
no spinner-forever, no crash, no silent route/provider switch.

## A. Cold start & shell (airplane mode)

| # | Test | Expected result |
|---|---|---|
| A1 | Fresh install, airplane mode, first launch | App opens straight to the board; no login, no loading spinner stuck, no network error |
| A2 | Welcome state on empty board | Excalidraw wordmark, "Study Lab board", Open, Help all render with bundled fonts (identical to design freeze) |
| A3 | Toolbar, hamburger, library button, stars button visible | Exact freeze layout; stars only — no circle/pill/border/label |
| A4 | Kill app, relaunch offline | Same board/chat restored; no re-login, no data loss |
| A5 | Rotate phone / resize window | Board, toolbar, panel reflow; drawing and camera preserved |
| A6 | Android back button on board | Same behaviour as reference (closes panel/menu first; single exit-confirm dialog only at root) |
| A7 | App switch away and back (recents) | State intact; no reload, no lost stroke |

## B. Board tools — one by one (draw with finger; stylus too if available)

| # | Tool | Test → expected result |
|---|---|---|
| B1 | Hand (pan) | Drag canvas → board pans smoothly; elements move with canvas; nothing gets selected/drawn |
| B2 | Selection | Tap element → selected with handles; drag → moves; corner drag → resizes; rotate handle → rotates |
| B3 | Selection (multi) | Drag box around several elements → all selected; move/resize together |
| B4 | Lasso | Draw loop around elements → enclosed elements selected |
| B5 | Pencil / freedraw | Draw stroke → smooth hand-drawn line follows finger live, no lag/flicker; stroke stays after lift |
| B6 | Pencil (pressure/width) | Change stroke width in properties → new strokes use it; old strokes unchanged |
| B7 | Draw to shape | Rough circle/box scribble → cleaned into the matching shape on lift |
| B8 | Eraser | Tap/drag over elements → each touched element deleted; untouched elements remain |
| B9 | Rectangle | Drag → rectangle with current stroke/fill; tap-drag with label edit → text centred inside |
| B10 | Diamond | Drag → diamond; label text fits centred |
| B11 | Ellipse | Drag → ellipse/circle; label text fits centred |
| B12 | Arrow | Drag from shape A to shape B → arrow binds; moving A or B keeps arrow attached; label can be added on arrow |
| B13 | Arrow variants | Elbow/curved arrow, arrowheads both ends, dashed style via properties → render as set |
| B14 | Line | Drag → straight line; multi-point line via taps → polyline; no arrowheads |
| B15 | Text | Tap canvas, type → text element placed; edit again by double-tap; font size/family/align from properties apply |
| B16 | Insert image (from device) | Pick photo from gallery/files → image placed on board, resizable, saved with board, still there after restart — fully offline |
| B17 | Sticky note | Place note, type → coloured note with text; move/resize works |
| B18 | Frame tool | Drag frame around elements → named frame contains them; moving frame moves contents; frame name editable |
| B19 | Web Embed | Place embed frame offline → placeholder card with URL shown, clear "needs internet to load" state; board otherwise fully usable; no crash/hang |
| B20 | Laser pointer | Drag → temporary glowing trail that fades; leaves no element on board |
| B21 | Bucket fill | Tap inside closed shape → fills with chosen colour; tap outside → no stray fill |
| B22 | Text to diagram (AI) | Tap offline → clear online-only message (AI needs internet); no hang, board unchanged |
| B23 | Tool lock | Lock pencil, draw several strokes → tool stays pencil after each; unlock → returns to selection after use |
| B24 | Tool switching | Switch through every toolbar + More-tools tool in sequence → each activates, selected highlight correct, no tool dead |

## C. Editing operations & shape properties

| # | Test | Expected result |
|---|---|---|
| C1 | Undo / redo buttons | Each undoes/redoes exactly one step (draw, move, delete, style); disabled state faded at history ends |
| C2 | Duplicate | Selected element duplicates offset; copy is independent |
| C3 | Delete selected | Element removed; undo restores it |
| C4 | Copy / paste | Copy element, paste → pasted at offset/centre; paste again → another copy |
| C5 | Group / ungroup | Grouped elements select/move as one; ungroup restores individual selection |
| C6 | Lock element | Locked element cannot move/edit; unlock restores |
| C7 | Flip horizontal / vertical | Element mirrors correctly incl. label readability |
| C8 | Align / distribute | Multi-selection aligns (left/centre/right/top/middle/bottom) and distributes evenly |
| C9 | Layers (bring forward/send backward/to front/to back) | Z-order changes visibly with overlapping shapes |
| C10 | Stroke colour, background colour | Pickers apply to selection and to next drawn element |
| C11 | Fill style (solid/hachure/cross-hatch), stroke width, stroke style (solid/dashed/dotted), sloppiness, edges (sharp/round), opacity | Each renders as chosen on shapes and freedraw where applicable |
| C12 | Font family/size, text alignment | Apply to selected text/labels; wrapping reflows inside shape |
| C13 | Add link to element | Link stored; tap behaviour offline shows link without crashing (opening external page is online-only, clear message) |
| C14 | Copy style / paste style | Style transfers exactly |
| C15 | Context menu (long-press element) | Full menu opens (duplicate, delete, group, lock, flip, layers, link…); every entry works offline |
| C16 | Select all / deselect | All elements selected; tap empty canvas deselects |
| C17 | Zoom in / out / pinch / zoom-to-fit | Smooth zoom 10%–1000% range as reference; fit frames all content; zoom % indicator correct |
| C18 | Scroll/pan with two fingers, mouse/trackpad if attached | Pans without drawing; input-device preference respected |

## D. Main menu, preferences, find, help

| # | Test | Expected result |
|---|---|---|
| D1 | Hamburger main menu | Opens with freeze layout; every row tappable offline |
| D2 | Open (file) | File picker opens; choosing a saved `.excalidraw` loads it offline; cancel returns cleanly |
| D3 | Save to… / Save as | Saves scene file to chosen location offline; file reopens identical |
| D4 | Export image… | PNG and SVG export with background/quality options as reference; saved/shared file correct (see §F) |
| D5 | Find on canvas | Search text → matches highlighted, next/previous jumps camera; no match shows clear empty state |
| D6 | Help | Shortcuts/help dialog opens fully offline; closes cleanly |
| D7 | Reset the canvas | Confirm dialog → board cleared; cancel → nothing changes; chat behaviour matches reference |
| D8 | Preferences: grid mode | Grid shows/hides; persists after restart |
| D9 | Preferences: zen mode | Chrome hides for focus; exit restores |
| D10 | Preferences: view mode | Editing disabled, pan/zoom still work; exit restores editing |
| D11 | Preferences: snap to objects / snap to midpoints / arrow binding | Each toggle changes snapping/binding behaviour as named; persists |
| D12 | Preferences: toolbar hints, box-selection mode (contain/overlap), input device (mouse/trackpad) | Each applies immediately and persists |
| D13 | Canvas background colour | Picker changes canvas colour; export respects it |
| D14 | Theme light / dark (and AMOLED where reference offers it) | Whole app + board switch; freeze colours in both; persists after restart |
| D15 | Command palette | Opens offline; commands run (tools, zoom, export…) |
| D16 | More-tools menu (⋯) | Add/Draw/Generate categories, 44px rows, 14px margin, AI badge on Text to diagram — matches freeze screenshot |
| D17 | Mermaid to Excalidraw | Paste Mermaid code offline → diagram generated locally on board; invalid code → clear error, board unchanged |

## E. Library (offline parts)

| # | Test | Expected result |
|---|---|---|
| E1 | Open library sidebar | Opens/closes; installed items listed with previews, offline |
| E2 | Insert installed library item | Item placed on board, editable like native elements |
| E3 | Remove library item | Item removed from library; boards using past copies unchanged |
| E4 | Import `.excalidrawlib` file from device | Library installs offline; items insertable |
| E5 | Browse libraries (remote catalog) | Online-only: clear offline message, no hang; installed library still fully usable |
| E6 | Publish/share library | Online-only message offline; nothing lost |
| E7 | Library persists | Kill/relaunch offline → installed library intact |
| E8 | Library change awareness | Add/remove item offline → recorded so the model is informed next online turn (no re-telling needed) |

## F. Files: export / import / share

| # | Test | Expected result |
|---|---|---|
| F1 | Export PNG | Image saved/shared via Android share sheet; drawing, text, colours correct; transparent/background option honoured |
| F2 | Export SVG | Vector file correct; text/shapes present |
| F3 | Export `.excalidraw` / JSON scene | File re-imports (D2) to identical board |
| F4 | Export chats (JSON) | File contains chats+boards; share/save works offline |
| F5 | Import chats (JSON) | Chats restored; existing chats not wiped/duplicated wrongly |
| F6 | Export verified older chats (when legacy data present) | File produced offline; row hidden when no legacy data |
| F7 | Attach text file in composer | File picked and attached offline; shown in composer; removable |
| F8 | Open `.excalidraw` from Files app (intent) | App opens file onto board offline |
| F9 | Deep link `studylab://board` | Opens app to board; add-library parameters handled as reference (online fetch part shows clear message offline) |

## G. Chats, boards & storage (offline)

| # | Test | Expected result |
|---|---|---|
| G1 | New chat | Blank chat + blank board created offline |
| G2 | Draw in chat A, switch to chat B, back to A | Each chat keeps its own drawing and history |
| G3 | Rename chat | New title shows in list; persists after restart |
| G4 | Delete one chat (confirm dialog lists it) | Only that chat+its drawing deleted; others untouched; still gone after kill/relaunch (no resurrection) |
| G5 | Delete cancel | Nothing deleted |
| G6 | Autosave | Draw, immediately kill app, relaunch → drawing present (last stroke included) |
| G7 | Storage status line | Shows local-only/saved state truthfully offline |
| G8 | Cloud backup enable (offline) | Choice saved; status shows pending/unavailable offline; local work never blocked |
| G9 | Cloud backup pause | Pauses; local boards stay; status updates |
| G10 | Large board (hundreds of elements, images) | Opens, pans, zooms, saves offline without crash or multi-second freeze |
| G11 | Load older messages | Long chat history pages in offline; scroll position sane |
| G12 | Clear/reset board in a chat | That chat's drawing cleared per reference; other chats untouched |

## H. AI Assist panel UI (offline — panel itself must fully work)

| # | Test | Expected result |
|---|---|---|
| H1 | Tap stars | Assist panel opens; board still visible as reference; × closes |
| H2 | Minimise / expand panel | Sheet minimises, board usable; expand restores |
| H3 | Composer typing | Text entry, multiline growth, keyboard resize correct; draft survives panel close/reopen |
| H4 | Composer + menu: Attach a text file | Works offline (F7) |
| H5 | Composer + menu: Slash commands | Menu/insert behaviour as reference, offline |
| H6 | Composer + menu: Refine prompt | Online-only: clear offline message, draft unchanged |
| H7 | Mic button | Native speech input starts (device speech pack) or clear unavailable message; never dead/frozen |
| H8 | Send while offline | Clear "AI needs internet" error naming the picked route/model; message/draft preserved; **no silent switch to another provider/route**; drawing unaffected |
| H9 | Stop button state | Only during an active (online) reply; offline send never leaves a stuck busy/stop state |
| H10 | Queue while busy UI | Queue/Edit/Cancel controls behave as reference (verified online in §K; offline they never trap input) |
| H11 | Board On/Off toggle | Toggles label/state, persists after restart, works offline |
| H12 | Web-search toggle (globe) | Toggles and persists offline; only affects online replies |
| H13 | Context-% meter | Shows estimate; updates with history; no network needed |
| H14 | Chats pane from panel | List, open, new, rename, delete all work offline (see §G) |
| H15 | Mobile settings grid | Board On, Chats, New chat, Model settings, Advanced, Live log, Storage — each opens its page offline; back/× behaviour as reference |
| H16 | Suggestion cloud | Appears/dismisses as reference; dismiss never blocks board; tapping it offline leads to H8 behaviour, not a hang |
| H17 | Memory chip Save/Undo | Saves/undoes learner memory locally offline; persists |
| H18 | Lesson player controls (play/back/next/overview/minimise) on a saved lesson | Steps replay from local data offline; drawing steps render without AI |

## I. Model picker, settings & API keys (offline)

| # | Test | Expected result |
|---|---|---|
| I1 | Open model picker | Categories Auto / Meta direct (your key) / Meta via Cloudflare / Other providers; freeze layout; one checkmark only |
| I2 | Picker scroll + effort footer | List scrolls in its region; Reasoning effort footer fixed, never overlaps selected row; selected row scrolls into view |
| I3 | Pick each Meta Direct model | Selection + checkmark move; composer model name updates; persists after restart |
| I4 | Pick each Meta via Cloudflare model | Same; route clearly Cloudflare, distinct from Direct |
| I5 | Pick Gemini/Claude/OpenAI without key | Row disabled with "Add API key in Model settings"; cannot select into a broken state |
| I6 | Reasoning effort Low/Medium/High/Max | Selectable offline; persists; applies to next online request for every provider |
| I7 | Model settings: temperature, max tokens, top P | Editable with reference ranges; persist after restart |
| I8 | Model settings: Streaming toggle, Web search toggle | Toggle + persist offline |
| I9 | Advanced: example messages add/edit/remove | Works offline; persists |
| I10 | Advanced: response format + JSON schema | Selectable/editable; Board On note ("Board On uses text format…") shown as reference |
| I11 | Advanced: custom tools add/edit/remove | Works offline; persists; no execution attempted offline |
| I12 | API keys: save key per provider | Masked field; after save shows "Saved ••••last4", field cleared; persists after kill/relaunch (Keystore) |
| I13 | API keys: clear key | Key removed; picker row returns to disabled/Add-key state; other providers' keys untouched |
| I14 | API keys: free-text model field | Any model id saved per provider; picker/composer reflect it; persists |
| I15 | Key secrecy | Key never appears in live log, exports, screenshots of settings, or error messages (only ••••last4) |
| I16 | Provider/model selection persistence | Kill/relaunch offline → same provider, model, route, effort selected |

## J. Live log (offline)

| # | Test | Expected result |
|---|---|---|
| J1 | Open Live log | Recent taps/actions/errors listed offline with timestamps |
| J2 | Export log file | `.log` file saved/shared offline; credential patterns redacted |
| J3 | Copy log | Clipboard contains log text, redacted |
| J4 | Clear log | Log emptied; new actions log again |
| J5 | Log sync status | Shows local-only/pending offline truthfully; never blocks UI |
| J6 | Route recorded | Every AI attempt (incl. offline failure H8) logs picked provider/model/route — proof of no silent fallback |

## K. Online boundary — verify once with network ON (owner-approved, minimal spend)

Not part of the airplane-mode run. One short ask per route only, with owner
go-ahead before any credit spend; confirm surface = board AI Assist and
model/route before sending.

| # | Test | Expected result |
|---|---|---|
| K1 | Meta via Cloudflare, Board On, short ask | Streams; draws live stroke-by-stroke on board; log shows Cloudflare route |
| K2 | Meta Direct (user key), same ask | Streams from api.meta.ai; log shows Direct route; Cloudflare not called |
| K3 | One other provider (user key) | Replies + draws; log shows that provider only |
| K4 | Force Direct failure (bad key) | Error names Meta Direct; **no Cloudflare fallback**; retry same route only on user tap |
| K5 | Force Cloudflare failure (offline mid-request) | Error names Cloudflare route; **no Direct fallback**; draft/board intact |
| K6 | Board Off chat | Normal conversation, no board drawing |
| K7 | Stop mid-reply | Generation stops; partial drawing/text kept; composer usable |
| K8 | Effort change | Low vs High visibly changes reasoning behaviour/time per provider mapping |
| K9 | Web Embed / Browse libraries online | Content/catalog loads; return-to-app flow works |
| K10 | Cloud backup + log sync online | Pending items sync; status clears; deleted chats stay deleted |

## Sign-off

| Run | Date | Device / Android | App version | Sections passed | Failures (item #s) | Owner confirmed |
|---|---|---|---|---|---|---|
| 1 | | | | | | |
| 2 | | | | | | |
