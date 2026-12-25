# Web AI Assist chatbot — every button, composer, animation, harness (for Android port)

Source studied 2026-12-25 IST: `ANIMAVE-E/studylab-board-assist` @ `c9be655a`
(GitHub connector, no local clone existed; no model calls made).
Files: `public/study/boardpage.js` (7,116 lines — the board chatbot, `bd-*`),
`boardpage.css` (2,750), `boarddsl.js`, `board-awareness.js`, `boardstore.js`,
`agentcore.js`, `assist.js`/`assist.css` (site-wide Assist; board surface is
boardpage's own), `tokens.css`, `worker.js`, `chat-store.js`.
**Important:** many legacy features are archived/no-op in current code
(Lesson/Deep/Quiz/Check modes, packs, memory, Know/Critique/Deep apps,
slash list empty, agenda). Port only what is live below; archived items are
flagged so they are not rebuilt by mistake.

Breakpoints: **mobile <900px** (`mobileComposer()`), **900–1199** side panel,
**≥1200** nav rail + chats pane side-by-side. Phone is a *floating composer
over the board*, not a sheet: chat container transparent, header/navrail/
scrim hidden, only latest assistant msg + previous user msg shown above
composer (max-height 30dvh), full history via orb.

## 1. Entry point (board screen, Assist closed)

| Button | Location | Icon/label | Click |
|---|---|---|---|
| AI Assist FAB `data-bd=panel` | Desktop: right edge, vertically centred, 44×44, frosted square radius 6 (`--r-ctl`), border `--border-soft`, bg `--surface`, shadow-pop. Mobile: top-right `top:10px+safe`, `right:53px+safe` (left of library btn), 35×35 circle, bg `#202632`, border `#414b5b`, z-94 | Desktop: orange stars only (SPARK: two 4-point sparkles, 22×22, stroke `--accent` #D65A31 light, width 1.8, no fill/label/pill). Mobile: stars hidden, bot glyph (rounded rect head+antenna+eyes+mouth, 17px, near-white `#f3f5fb`) | Opens Assist (`setPanel(true)`); closes Excalidraw sidebar/menu/dialog first (desktop) so composer is clickable; phone drawers start closed |
| Suggestion cloud `data-bd=suggest` + `×` dismiss | Left of FAB (`right:62px`, `top:50%-86px`), max-w 260, padding 8/6/8/12, radius `16 16 4 16`, surface+shadow | Text: “New in your library: <name>. Shall I make something like this?” + × (28×28) | Main: opens panel, prefills composer `Use the new library item N ("name") and make something like this on the board`, focuses (does NOT send). ×: hides. Auto-hides 30s. Trigger: new library item while idle+panel closed, once/item/session, ≥10 min apart, 60% random |
| Status pill `.bd-status` | Top centre (112px desktop / 72px mobile), pill radius 9999, pointer-events none | — | Non-interactive; shows thinking/status text (hidden on mobile while thinking — trace shows instead) |

## 2. Assist header (≥900px only; hidden on phone)

Left→right: **Chats** (sidebar icon `M3 4h18v16H3zM9 4v16`, iconbtn) ·
spacer · **New chat** (pen-square) · **Minimise** (chevron-down; toggles
`is-mini`, board stays visible, label flips Expand/Minimise) ·
**Close** (× simple cross). Scrim click (desktop, ink 38%) also closes.
≥1200px: left **nav rail** replaces header duplicates: spark mark, **Chats**
(message icon + “Chats”), **New** (pen-square + “New”), **Board** (board icon
+ “Board”, closes Assist). Teacher apps list is empty (archived).

## 3. Composer card — exact layout/CSS (the freeze target)

DOM order inside `<form class=bd-form>`:
`.bd-card` → `#bdQueued` (hidden) → `.bd-shelf` → `.bd-extra-shelf` →
`#bdModelPop` (hidden). Form width `min(760px, 100%-28px)`, centred, gap 0,
container-query context `bdcomposer`.

### Card `.bd-card`
- flex, wrap, align centre, gap **7px**, padding **9px**, radius **16px**,
  1px border `--kc-edge`, bg `--kc-card`, shadow `--kc-shadow`, z-2,
  font 13px system (`-apple-system… "Segoe UI"`).
- Light: card `--surface` #FFF, edge `--border` #D3C9B9, focus border
  `--accent` #D65A31, text `--ink` #141312, muted #5E5850, hover
  `#14131312`, shadow `0 1px 2px rgba(20,19,18,.06)`.
- Dark: card `linear-gradient(135deg,#29292f,#242429)`, edge `#404048`,
  focus `#60566e`, text `#eeeef2`, muted `#b9b9c4`, hover `#ffffff0b`,
  shadow `0 8px 28px #0005, inset 0 1px 0 #ffffff07`, placeholder `#94949f`.
- Mobile (sheet open, navy): card gradient `145deg, color-mix(#232f44 89%,
  native island) → color-mix(#1a2639 89%, island)`, edge mix `#38455e`,
  focus `#816eb3`, text `#e2e8f5`, muted `#bdc9df`, placeholder `#a0adc5`,
  accent `#bca6fa`, accent-text `#d2c3ff`, tint `#bca6fa1c`.
  Board-On state: border `color-mix(accent 39%, edge)`.
- `:focus-within` → border `--kc-focus` (no outline).

### Inside card, visual order (flex `order`)
1. **Left group** (order 1, flex gap 5): **＋/clip button**
   `composer-plus` — 32×32 circle, 1px border `--kc-plus-edge`
   (light `--border`, dark `#4a4a53`, mobile `#485570`), icon 16px.
   Desktop icon = plus (`M12 5v14M5 12h14`); **mobile icon = paperclip**
   (plus hidden). Opens menu (below). Hidden file input beside it.
2. **Textarea** `#bdIn` (order 2; order 0 + full-width row when expanded
   or Queue visible): placeholder **“Ask anything”**, flex 1 1 100px,
   min-w 100, min-height **44**, height auto 44→**180 max** (JS:
   `max(44,min(scrollHeight,180))`), padding **11px 5px** (expanded
   padding-left 7), font **14px/22px** inherit, transparent, no border/
   outline, resize none, overflow-y auto. Expanded when text has newline
   or length >24. Enter sends, Shift+Enter newline, IME-safe.
   Placeholder hint-cycle animation 4.2s opacity .35↔1 (single hint now).
3. **Right group** (order 3, margin-left auto, gap 5):
   - **Queue** text button (hidden unless busy + text typed + none queued):
     “Queue”, min-h 32, radius 8, padding 4/8, 12px, bg `--hover`.
   - **Mic** `mic`: 32×32 circle, mic icon 16 (mobile stroke 2.1).
     Web Speech `en-IN`, interim off; appends transcript, does not auto-send;
     live state dark: color `#d5baff`, bg `#9b7be126`; unsupported →
     status “Voice input is not supported in this browser.”
   - **Send** `composer-send`: **34×34 circle**, up-arrow 16.
     Enabled bg `--kc-send` (light `--accent-fill` #B9481F, white icon;
     dark `#9b7be1` icon `#171220`, hover `#b39af0`; mobile `#ac91ee`/
     `#17122a`). Disabled (empty/busy): bg `--kc-send-disabled`
     (light `--hover`, dark `#42404a`, mobile `#354057`), icon muted
     (dark `#787580`, mobile `#8a99b2`), opacity 1 (not faded).
     Mobile: conic-gradient context ring around send
     (`--bd-context` %, 1px mask ring, accent).
   - **Stop** `data-bd-stop` (replaces Send while busy): 34×34 circle,
     filled rounded-square stop icon, same send colours. Stops turn:
     aborts request, cancels retry/continue/reveal/camera/pulse timers,
     message becomes “Stopped this turn.”
4. **Mobile-only orb** `mobile-history`: absolute top-right of card,
   32×32 hit area, visible dot 11×11 radial-gradient
   (`#7d879c→#374359 45%→#1b2535`), .5px border `#9590b5`, inset highlight;
   expanded → accent border. Toggles history card (see §6).
5. **Mobile settings overlay** inside card (hidden; §5) + thinking trace SVG.

All card buttons: transparent, muted colour, padding 7, radius 7, hover
bg `--kc-hover` + text colour, focus-visible 2px accent outline offset 1
(dark `#a58aeb`). Icons `.kiro-composer-icon` 16×16, stroke currentColor
1.65, round caps/joins; chevron 11×11 opacity .6. Icon paths (24 viewBox):
plus `M12 5v14M5 12h14`; up `M12 19V5m-6 6 6-6 6 6`; mic rect(9,2,6,13,rx3)
+`M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6`; down `m6 9 6 6 6-6`;
folder `M3 7a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9H3Z`;
spark `m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z`;
stop filled rect(6,6,12,12,rx2); clip `m8 13 7-7a3 3 0 0 1 4 4l-9 9a5 5 0 0 1-7-7l9-9`;
slash `m5 21 14-18`; shield/monitor defined but unused in card.

### ＋ menu `#bdComposerMenu`
Above card (`bottom:100%+10`, left 9), min-w 185 max-w 240, padding 5,
radius 10, bg `--kc-menu` (dark `#29292f`, mobile `#202b40`), border
`--kc-menu-edge`, shadow `0 10px 30px #0008`, z-20. Rows full-width,
padding 9/10, 12px, left-aligned, icon+label:
1. **Attach a text file** (clip) → file picker accept
   `.txt,.md,.json,.csv,.js,.py,.html,.css`; content appended into composer
   (10,000 char cap incl. attachment), status “Attached <name>…”.
2. **Refine prompt** (wand) → rewrites input to
   `Teach me step by step in simple words, with one example: <text>`
   (no model call); empty → status “Type a topic first…”.
3. **Slash commands** (slash) → prepends `/`, focuses, opens slash popover.
   **Slash list is currently empty** (`SLASH=[]`) so popover never shows;
   typed `/quiz|eli5|deep|exam` still parsed by assist.js if present.
   Popover CSS: margin 0/12/8, padding 6, radius 18, rows min-h 48.

### Queued bar `#bdQueued`
Below card when a message is queued: “Queued: <text>” (or “Held:” after
stop/failure), **Edit** (returns text to composer) + **×** (discard).
Flex gap 6, padding 4/8, radius 8, 12px muted, ellipsis. Auto-sends after
current turn verifies, same chat+seq only; otherwise held.

### Shelf `.bd-shelf` (attached under card)
Margin `-3px 8px 0` (tucks under card), border 1px `--kc-shelf-edge`,
no top border, radius `0 0 12px 12px`, bg `--kc-shelf` (light `--paper`
#F6F2E9, dark `#202025`, mobile mix `#162235`), padding **7px 6px 4px**,
font 11px system, nowrap. Chips: inline-flex gap 6, padding 6, min-h 25,
radius 7, icon 13, chevron 11.
Order: separator (1×14) · **Board** chip (folder icon + “Board”, closes
Assist; hidden mobile) · **⚙ gear** (mobile only, 33×26, glyph 17) ·
**🌐 web** (mobile only, toggles Meta web_search, pressed=accent-text) ·
spacer · **Board On/Off** chip (folder icon + label; `is-on` accent+600;
hidden on mobile shelf — lives in settings grid there; persisted
`studylab:board-ai-v1`; status “Board On — AI can draw with all board
tools.” / “Board Off — plain chat only.”) · **Model** chip (name ellipsis
max 155 + Meta mark 18px + chevron; on ≤470 container: name hidden, Meta
mark only) · pack bar (hidden/archived) · **⋯ toolbar dots** (mobile only,
absolute right -35, 30×32 circle, navy gradient, shows/hides native
Excalidraw bottom toolbar; shelf margin-right 42 to make room).

### Extra shelf `.bd-extra-shelf`
Context meter left: bar 24×4 pill + “0%” (estimate; hidden ≤470 bar only,
whole row visibility-hidden on mobile but keeps footprint) · spacer ·
**Effort chip** right: spark icon + label (Low/Medium/High/Max) + chevron,
trigger min-h 28 (32 coarse), padding 5/7, radius 7. Opens effort menu:
absolute right, bottom 100%+10, w 220 (min 190), max-h min(270,46dvh),
padding 5, radius 10, menu colours, shadow `0 10px 30px #0008`;
heading “REASONING EFFORT” 10px uppercase ls .06 muted, caption
“Faster to deeper reasoning” 11px, options min-h 36 (44 coarse) padding
9/10 13px radius 7, selected accent-tint bg + accent-text + ✓ 14px right.
Keyboard: arrows/Home/End/Enter/Space/Esc. Disabled while busy.

### Model popover `#bdModelPop`
Above form, right 8, bottom 100%+10, w min(360,100%), max-h min(320,52dvh),
padding 5, radius 10, menu colours, z-31, scroll. Rows: column, gap 2,
min-h 38, padding 8/28/8/10, radius 7; name bold + sub small; selected
accent-tint + ✓ absolute right 10 top 10. Contents in order:
Auto (“Site default”, only if server info present) → providers from
`GET /api/tutor?info=1&for=assist` (unavailable disabled, sub “Not set up
on the server”) → server models → **Meta models always**:
`muse-wonder-1.0`, `muse-ember-1.1`, `muse-spark-1.3`, sub
“Meta via Cloudflare /api/meta”, disabled while busy. Picking Meta sets
status “Assist will use <model> via Cloudflare /api/meta.”
Mobile footer inside popover: “Reasoning effort” + 4 segmented buttons
(grid 4, gap 3, bg `--paper` radius 9 padding 3; btn min-h 36 radius 7
11px; pressed accent-tint/accent-text).
Note: model button label always shows selected Meta model + Meta mark.

## 4. Chats pane (drawer ≥900; mobile via settings grid)

Width min(318,88vw) phone-drawer / 248 ≥1200; slide transform .26s;
scrim ink 38%. Contents top→bottom:
- Head: **Chats** bold + **×** close (hidden ≥1200).
- **＋ New chat** full-width min-h 44 accent-fill (disabled busy).
- Section “Chats”; groups **Today / Yesterday / Last 7 days / Older**.
  Row min-h 56 radius ctl; active: hover bg + inset 3px accent left bar.
  Main button: title 0.92rem/600 ellipsis + meta small muted
  (“<ago> · N messages · <lesson title>”). **✎ rename** 40×40 (inline
  input maxlength 60, Enter commit/Esc cancel/blur commit) · **× delete**
  40×40 (confirm “Delete this chat?”; deletes only that chat+board,
  tombstoned, stays deleted; busy disables all). Empty: “No board chats
  yet. Ask for a topic and it is saved here.”
- **Storage** card: sync status line; cloud backup text + **Enable
  backup/Pause backup** chip; **Export chats** (JSON download) ·
  **Import chats** (file picker .json) · conditional **Export verified
  older chats**; quarantine note if legacy boards exist.
- **Model settings** (§5) and **Live log** (§5) stacked in same pane.
- Foot: **Board** nav button (closes Assist).
Mobile: pane is moved inside composer card; head/foot/section/new hidden;
page filters show only list (Chats), only storage (Storage), only settings
(Model settings), only advanced (Advanced), only log (Live log).

## 5. Mobile settings (gear) + Model settings + Live log

Gear opens overlay filling composer card (inset 0, padding 6/8, gap 3):
head row: title 11px (“Settings/Chats/Model settings/Advanced/Storage”,
log = icon only) · **Stop** (only busy) · **×** (settings) / **‹** (subpage
→ back to settings). Grid 4 cols, gap 3, pills radius 999, 9px/11px,
gradient `#ffffff0b→#00000016`, .5px border `#9eabc42b`, glyph 13px
(board `#ba9bf4`, others `#a6b9e1`). Pills in order:
**Board On/Off** (board glyph, toggles) · **Chats** · **New chat** ·
**Model settings** · **Advanced** · **Live log** · **Storage**
(7 pills, 4+3). Double-tap card (not on controls) collapses Assist to
bot FAB; drawing start auto-collapses on mobile.

**Model settings** fields (label above input, 2-col grid gap 7; inputs
min-h pane-row, radius 7, 12px): model name banner (accent-tint);
**Temperature** 0–2 step .1; **Max tokens** 64–32000; **Top P** 0–1
step .05; note “Reasoning effort stays in the composer picker.”;
**Streaming** checkbox; **Web search** checkbox (+ explainer when on);
**Advanced +/−** toggle → **Add message/example** (max 8; role select
user/assistant/system/developer, textarea max 2000, **Remove message**),
**Response format** select Text/JSON object/JSON schema (disabled Board
On, note “Board On uses text format…” ; schema textarea max 8000 when
Board Off+json_schema), **Tools**: **Add tool** (max 8; name max 64,
description max 500, parameters JSON-schema textarea max 4000,
**Remove tool**; note custom tools Board-Off only, not executed).
Settings persist per model; effort floors max tokens (medium/high/max).

**Live log**: explainer, `<pre>` last 40 entries `HH:MM:SS [kind] text`
(10.5px mono, max-h clamp(120,25dvh,200)), **Export log file**
(`studylab-board-log-<ts>.log`) · **Copy log** · **Clear log**,
“N entries saved”, backend sync status. Local cap 800, redacted keys,
sync batches ≤100/44KB every 4s to `POST /api/log` (501 = KV not set,
local only).

## 6. Messages area

Desktop: padding 18/16/10, gap 18, scroll. Assistant: spark avatar 28×28
(padding 6, tinted circle) + plain text 0.97rem/1.58, no bubble.
User: right, max-w 88%, bubble padding 10/14, radius `18 18 6 18`,
accent-tint. Error: bubble radius 18, rose border. Empty: “Ask anything.
Simple AI chat.” Buttons in messages: **Stop this turn** (busy msg),
**Retry** (error/promised-retry msg; re-asks exact last question),
**Load older messages** chip (history paged 80 at a time, scroll kept).
Memory chip (archived API, normally absent): Save/No/Never ask, Undo.
Mobile: only latest assistant (surface card radius 12) + previous user
(80%, menu bg radius 12) above composer; orb opens history card
(max-h 40dvh, margin auto 14/7, padding 9, radius 14, surface+border,
scroll; busy placeholder hidden). While drawing, msgs fade out (.45s).

## 7. Panel geometry

Desktop ≥900: right side panel w min(420,92vw) (400 base), full height,
slide `translateX(105%)→0` .26s ease-out `cubic-bezier(.2,.7,.2,1)`,
z-92, scrim z-90. ≥1200 with pane: w min(672,92vw). Mini: centred clean.
Phone <900: full-width transparent overlay bottom, composer floating
(width 100%-28), board visible/tappable around it; collapse animation
`translate(23%,-62dvh) scale(.08)` origin right-bottom .35s ease-in +
opacity .3; bot FAB arrives scale .5→1 .38s ease-out.
Esc closes in order: mobile page/history → composer menu → effort →
controls → model → pack → chats → panel. Outside pointerdown closes
menus/popovers.

## 8. Animations (exact)

| Animation | Spec |
|---|---|
| Panel/pane/scrim | transform/visibility/opacity **.26s** `--ease-out cubic-bezier(.2,.7,.2,1)` |
| Mobile collapse/expand | chat .35s ease-in to scale .08; FAB `bd-bot-arrive` .38s ease-out scale .5→1 opacity .2→1 |
| Thinking trace (mobile, busy) | 16 overlapping SVG rect segments on card border (rx 15, pathLength 100, dash 1.13/98.87, droplet width .14–.77 alpha .12–.80), orbit **4.4s** `cubic-bezier(.45,.13,.55,.87)` infinite, stroke `#bca6fa`; head dash 2.2/97.8 blur .14 |
| Hint placeholder | 4.2s ease-in-out opacity .35↔1 |
| Toolbar dots show/hide native bar | form lift .32s `cubic-bezier(.2,.75,.25,1.06)`; bar clip-path inset right 96%→0 round 13 + opacity .24, .32s `cubic-bezier(.2,.75,.25,1)`; expand/collapse keyframes same .32s |
| Messages fade (drawing) | opacity/visibility .45s ease |
| Teacher pointer | 18×24 accent-fill clip-path arrow, drop-shadow, JS glide: duration clamp(dist×1.35, 240, 620)ms, smoothstep easing, ~25ms frames; legacy AI cursor 16×20 black arrow purple outline, transform 420ms `cubic-bezier(.45,.05,.25,1)`, click ring 380ms scale .45→1.5 fade, tag “AI” purple 8px |
| Laser/highlight pulse | SVG ellipse ring stroke 3 (laser `#ef4444` + dot r4; highlight `#f59e0b`), dash draw-on, ~1800ms, max 24 targets, fits camera first if off-screen |
| Live drawing | pointer glides to each action, draft stroke/text typed grapheme-by-grapheme (interval clamp(2500/len,3,50)ms ÷ speed 1/2/3 by queue >18/>40), caret 2px; shape drafts 2px border opacity .82; arrow draft polyline 2px; 90ms between actions; camera pan once per action bounds (margin 28), never per-frame; manual pan/zoom instantly cancels teacher camera |
| Context bar | width .25–.3s ease-out |
| Buttons/chips hover | background/color .16s ease; some transform .12s |
| Teacher bar in | .22s ease-out |
| Reduced motion | all above off; pointer/drafts/trace hidden; drawing instant |

## 9. Backend harness A–Z (port exactly)

**Turn flow** (`ask()` → `sendAsk()`): guard busy/empty → user msg +
busy placeholder “AI Assist is thinking…” → deterministic client intents
first (tool/toggle/chat-delete requests in plain words execute locally,
verified, no model claim needed) → POST model → stream text into msg →
parse directives + `[[draw]]` DSL → compile → live-draw actions in order
with pointer → verify actual scene (revision, applied ids, geometry) →
board-feedback summary appended to history for next turn → save chat.
One bounded repair/retry round only; Retry button replays exact last ask.
Timeouts generous with idle+overall abort, 1s thinking ticker after 4s,
Stop aborts everything (generation invalidation kills timers/reveal/
camera/pulse). Queue: one message queued while busy, auto-sent after
verified turn, held on stop/failure/chat-switch.

**Model routes**: Meta only on this host — `POST /api/meta` (Worker proxies
`api.meta.ai/v1/responses`, secret `META_API_KEY`, SSE passthrough);
models wonder-1.0/ember-1.1/spark-1.3, effort low/medium/high/max
(default low, persisted), temperature/top_p/max_tokens/stream/web_search/
examples/response-format/tools from Model settings; token floors by effort
so reasoning can't starve output. `GET /api/tutor?info=1` returns stub
info; tutor POST 501 `local_only`. No silent fallback/reroute.
Request order for prefix cache: stable system → examples → append-only
history (each ≤1500 chars + board feedback) → final user msg with volatile
screen size (`WxH CSS px, phone/laptop`), `[Current board full state]`,
attachment text ≤1400.

**Pre-context** (Board On only; Board Off = plain chat + chat-mgmt tools):
light system text — helpful assistant; chat-management actions; board as
shared classroom, write explanations/diagrams on board, wide horizontal
blackboard/A4 suggestion, diagram→explanation→next, sketch things with
pencil strokes, model decides; ENVIRONMENT info (canvas+all tools, library
updates, per-chat board, settings, log, screen size); then
`BOARD_TOOL_KNOWLEDGE` (~12.8k chars): DSL form, every tool/more-tool/
sidebar/menu/preference, undo/redo, stars, sketch grammar, board-updates,
DSL extras, action list, AI cursor, awareness/observe scopes, per-chat
board + id reuse. No guardrail/rule layer beyond tool knowledge.

**DSL** (`boarddsl.js`, model emits semantics, compiler owns geometry):
`title:`, `layout: lr|tb|array|list|tree`, `step:`, rect `id[Label|kind]`
(kinds client/service/server/db/cache/queue/note, modifiers
+dashed/+bold/+faded), diamond `id{Q?}`, ellipse `id((Label))`, rounded
`id(Label)`, `sticky id[Text]`/`note:`, `text id[..]` (≤980 chars),
`sketch id[..]`, free `path/curve/poly id #color w4 fill #color: x,y…`
(1000×700, curve smooth, poly closed filled), free shapes
`ellipse/rect/diamond/triangle id #color fill #color at cx,cy WxH`,
`text id #color at x,y size28:`, `image id[Label]` placeholder,
`frame id[Name] {a,b}`, arrows `->`, `->|label|`, `~>` curved, `-.->`
dashed, `==>` thick, `<->`, line `--`, `group:`, `front:/back:`,
actions `highlight:`, `laser:/point:`, `zoom: ids|all`, `erase:`,
`lasso:`, `clear:`. Paper width clamp(1180–1500) horizontal page.
Clear in a mixed reply preserves learner workspace (teacher-only clear)
unless user explicitly asked to clear whole board.

**Directives** (own line, in/out of draw block): `tool: <name>`,
`toggle: <name> <value>`, `action: <name> <arg>`, `[[observe: …]]`.
Tools (real `setActiveTool` + verify `activeTool`, DOM toolbar-click
fallback opening More-tools): hand/pan, selection, lasso, freedraw/
pencil/pen, autoshape/draw-to-shape, eraser, rectangle/box, diamond,
ellipse/circle, arrow, line, text, image, stickynote, frame, embeddable/
web-embed, laser, bucketfill, magicframe/text-to-diagram.
Toggles (verify appState): grid, zen, view, snap-to-objects, arrow
binding, snap-to-midpoints, toolbar hints, tool lock, box-selection
wrap(contain)/overlap, input trackpad/mouse, theme light/dark, canvas
background colour. Actions (execute+verify+log): open-library, open-find,
close-sidebar, browse-libraries, insert-library <n|id|text>,
add-library <url>, menu, preferences, shape-properties, canvas-background,
command-palette, help, text-to-diagram, mermaid, charts, export-image,
save-dialog, close-panels, save (.excalidraw download), export png|svg|json,
open-file, load-scene <url>, insert-image <url>, web-embed <url>,
clear-board, reset-canvas, undo, redo, select <ids>, select-all, deselect,
delete-selected, duplicate-selected, find <text>, zoom-in/out/fit.
Chat actions: `list-chats`, `delete-chat current|<id|title>`,
`delete-all-chats` — host approval dialog lists exact scope
(Cancel/Delete, 44px, radius 18, backdrop blur), deletion only on tap,
re-validated against live list. Verify polling: 60ms steps, 900ms timeout
(React async state).

**Awareness** (`board-awareness.js` + `boardFullStateText`): every Board-On
turn sends live native state — element count/byType/deleted, Assist open,
activeTool(+locked), theme/grid/zen/view/snap/binding/midpoints/hints/
boxSelection/input/background/zoom/scroll, openSidebar/menu/dialog/popup,
selection, editingText, per-element exact id/type/text/scene+screen
coords/bounds/arrow endpoints/container/frame/labelFor/colours, viewport
usable rect (chrome insets), files list, library inventory paged 60
(id/name/kind composition/colours/size/texts). Paged detail via
`[[observe: page N|viewport|ids a,b|library N]]`. Geometry warnings
(overlap etc.) fed back as evidence. No screenshot needed.

**Notifications**: idle watcher polls 4s (not hidden/busy/importing):
library add/remove (with summary + insert hint), user-added elements
(first 8), removals, tool/toggle signature changes → internal queue
(max 40), delivered once inside next turn's board state as
“notifications/updates since your last turn: …”, logged queued/delivered.
No model run/spend while idle. Library `onLibraryChange` + sidebar-click
sync (700ms) + addLibrary URL return import. Suggestion cloud as §1.

**Chats/storage** (`boardstore.js` + `chat-store.js`): IndexedDB
`studylab-assist-boards`; each chat = msgs + own scene/dsl/summary/
skeletons/draft/queue/camera; autosave debounced, flush on switch;
rename/delete per chat with tombstones (deleted stays deleted, incl.
server); optional cloud backup (off default) via `/api/assist-boards`
under private per-browser device token (32-byte hex, localStorage) —
backup, not cross-device sync; merge with conflict checks (bindings/
containers); export/import JSON; legacy recovery/quarantine handling.
Refresh every 5s when visible. Board state per chat restored with camera,
no replay. Student edits (moved/renamed/deleted lesson elements, own
elements/images) preserved across rebuilds; edge labels follow targets.

**Log**: every tap/tab/change/chat/AI input+output/board write (added/
updated/removed element diffs)/tool target+result/timing/error/state;
redaction client+server; 800 cap; export/copy/clear; sync §5.
Worker endpoints: `/api/meta`, `/api/log`, `/api/log/latest` (Bearer
`LOG_READ_TOKEN`, KV `LOGS`, keep 800, dedupe), `/api/tutor` stub,
`/api/assist-boards`, else static assets.

**Board mount**: full Excalidraw UI, editable immediately, zen off,
grid off, aiEnabled (magicframe), library return URL encoded; only
libraries.excalidraw.com browse link may leave site; sign-up/Plus links
blocked/redirected to login; theme flip remounts keeping scene/camera;
bundle load 20s timeout + one auto-retry; load-error card with
**Retry loading board**.

## 10. Port checklist / honest gaps

- Rebuild live items only; archived: modes/apps/packs/memory/slash/agenda/
  player (replay code exists but normal turns never start it).
- Phone ≠ scaled desktop: floating composer, bot FAB, orb history,
  gear/web shelf, settings-in-card, toolbar dots, thinking trace.
- Exact composer = §3 values; shelf attached -3px tuck is part of look.
- Harness must keep: verify-after-act, notifications queue, awareness
  text, DSL compiler geometry, live pointer drawing, stop/queue/retry,
  per-chat board+delete tombstone, log redaction. No rule layer added.
