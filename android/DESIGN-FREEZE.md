# Design Freeze — Study Lab Board (Native Android)

Date: 2026-12-25 IST. **The design is frozen. The native app reproduces it
exactly — same layout, same colours, same type, same spacing, same
behaviour. No redesign, no "improvement", no simplification.** Any deviation
needs the owner's explicit approval first, screenshot in hand.

Reference app: current APK source `~/workspace/studylab-android`
(Capacitor build of Project One @ `bde83093` + stars/menu fixes).
Reference screenshots copied to [`design-freeze/`](design-freeze/)
(sha256-verified identical to the originals):

| File | Size | Shows |
|---|---|---|
| `design-freeze/board-390-stars.png` | 390×844 | Board, light theme, stars-only AI button |
| `design-freeze/tools-menu-390-after.png` | 780×1688 (390×844 @2x) | More-tools menu, dark theme, Add/Draw/Generate |
| `design-freeze/model-picker-390-after.png` | 780×1688 (390×844 @2x) | Model picker + composer + shelf, dark theme |

Token/style sources of truth in the reference app: `www/tokens.css`,
`www/boardpage.css`, `www/assist.css`, `www/app-overrides.css` (stars-only +
menu alignment), `www/styles.css`. Native theme values are transcribed from
these, not re-invented.

## 1. Board screen (board-390-stars.png)

- Full-screen canvas, white/near-white in light theme, near-black in dark.
- **Top-left:** hamburger menu button — rounded-square card, thin border,
  three-line icon.
- **Top-right:** library sidebar button — same rounded-square card style.
  Immediately to its left: **AI Assist stars button — stars only.** Orange
  sparkle stars, **no circle, no pill, no border, no label, no background**
  (owner rule). 35px touch target, same position as reference.
- **Welcome state (empty board):** centred Excalidraw wordmark (purple
  pencil mark + dark navy hand-lettered text in light theme; light text in
  dark), grey handwriting subtitle **"Study Lab board"**, then left-aligned
  **Open** (folder icon) and **Help** (question icon) rows in muted grey.
- **Undo / redo:** small muted curved arrows bottom-right, above the
  toolbar; disabled state visibly faded.
- **Bottom toolbar:** floating rounded bar (light lavender-grey in light
  theme, dark navy in dark), full width with small side margins, icons in
  this exact order: **Hand, Selection, Pencil, Eraser, Rectangle, Arrow,
  Text (A), More tools (⋯ in its own bordered rounded square at the right
  end).** Selected tool = soft purple/lavender filled rounded square behind
  the icon (Selection shown selected in the reference). Icon stroke style
  matches Excalidraw's line icons exactly.
- Canvas content, grid (when on), selection handles, and shape rendering
  (hand-drawn sloppiness, fonts) match Excalidraw's rendering as in the
  reference — this is part of the freeze, not an approximation target.

## 2. More-tools menu (tools-menu-390-after.png)

- Opens above the toolbar, right-aligned with a **14px screen margin**
  (never flush to the edge), **248px wide** card (max `100vw − 28px`),
  14px corner radius, dark navy surface in dark theme, internal padding 8px.
- **44px touch rows**, 18px icons, 14px/20px labels, icon and text columns
  aligned; pressed/selected row = lighter filled rounded row (9px radius).
- Category headings, exact text and order — small uppercase letterspaced
  muted labels (11px/14px, semibold):
  - **ADD** — Insert image, Sticky note, Frame tool, Web Embed
  - **DRAW** — Draw to shape, Laser pointer, Bucket fill
  - **GENERATE** — Text to diagram (with small purple **AI** pill badge at
    the right edge), Mermaid to Excalidraw
- Menu scrolls internally if needed (max 72dvh); nothing touches the screen
  edge; the board stays visible behind/around it.

## 3. AI Assist panel, composer, model picker (model-picker-390-after.png)

- Assist opens from the stars; panel/card surfaces are dark navy in dark
  theme with a thin muted border and large corner radius (~20px), floating
  with side margins over the board. Close = simple **×** cross everywhere
  (owner rule). Minimise chevron where the reference shows it.
- **Composer card:** "Ask anything" placeholder in muted blue-grey,
  multiline growing input, bottom row: attach (paperclip, circled) left;
  mic and circular send (up-arrow) right. Send disabled state faded.
  Thinking state shows the animated trace around the card border as in the
  reference build.
- **Shelf below composer:** separate rounded bar with its own border —
  settings gear, web-search globe, Board On/Off chip, model button
  (name + chevron), mobile toolbar dots (⋯) — same order/look as reference.
- **Model picker popover:** above the composer, full card width with
  margins, max height min(68dvh, 560px), one scroll region for the list,
  **reasoning effort as a fixed footer** (never overlapping rows):
  - **Auto** — sub "Site default"
  - **META DIRECT (YOUR KEY)** — muse-spark-1.3, muse-ember-1.1,
    muse-wonder-1.0; sub "Your Meta API key"
  - **META VIA CLOUDFLARE** — muse-wonder-1.0, muse-ember-1.1,
    muse-spark-1.3; sub "Cloudflare server key · no setup"
  - **OTHER PROVIDERS** — Gemini/Claude/OpenAI models; sub "Your <provider>
    API key", or disabled with sub **"Add API key in Model settings"**
  - Rows **52px min-height**: 13px/18px semibold name, 11px/15px muted sub,
    single line each with ellipsis; category headings 11px uppercase
    letterspaced muted. **Exactly one checkmark** (right side) and one
    selected-row wash (purple-tinted, name in light purple); selected row
    scrolls into view on open. No duplicate Meta row.
  - Footer: **"Reasoning effort"** label, segmented control
    **Low / Medium / High / Max**, selected segment filled purple-tinted
    with light-purple text (Low selected in reference).
- **Chats pane, settings grid, Model settings, API keys, Live log,
  Storage:** same cards, chips, `bd-*` visual language as reference —
  mobile settings grid pills (Board On, Chats, New chat, Model settings,
  Advanced, Live log, Storage) with their glyphs; settings fields as
  label-above-input rows; API key field masked, saved state
  "Saved ••••last4", Save key / Clear key chips; delete-chat confirm dialog
  with Cancel / Delete actions; suggestion cloud near the stars; memory
  chip with Save/Undo. Layouts transcribed from `boardpage.css`/`assist.css`
  at phone width (<900px rules) — phone is the primary freeze target,
  tablet/desktop widths keep the reference responsive behaviour.

## 4. Colour, type, shape tokens (transcribe, don't reinvent)

- Fonts: **Space Grotesk** (headings), **Inter** (UI), **JetBrains Mono**
  (mono/log), Excalidraw handwriting font for board text/welcome subtitle.
  All bundled in the APK (offline-identical).
- Light theme core (from `tokens.css`): bg `#F6F2E9`, surface `#FFFFFF`,
  surface-tint `#EEE9E0`, ink `#141312`, ink-muted `#5E5850`,
  border `#D3C9B9`, border-soft `#E4DCCF`, accent `#D65A31`,
  accent-hover `#C04E28`, green `#2F8F63`, blue `#2F6EA6`, rose `#C84B4B`,
  canvas `#FCFBF8`; tile/ink pairs (violet, orange, mint, green) as in file.
- Dark/AMOLED themes: exact values from `tokens.css` dark blocks and the
  board/Assist dark surfaces in the reference screenshots (deep navy cards
  `#162235`-family shelf/menu surfaces, muted blue-grey secondary text,
  light-purple selected text/wash). Light, dark, and AMOLED all preserved;
  theme follows the reference behaviour (board theme toggle + app theme).
- Shape language: rounded cards (12–20px radius by surface as in reference),
  thin 1px borders, soft shadows, 44px minimum touch rows in menus,
  compact phone UI — no extra chrome, no terminal/task-runner look.
- Provider logos in the picker: selected provider's own logo, same size for
  all (Gemini = Google spark, never Meta's mark); Neotech logo/favicon
  beside any board link unchanged (owner rule) — native app icon/splash to
  be confirmed by owner, layout unchanged.

## 5. Behaviour freeze (work exactly the same)

- Every tool, menu, toggle, and setting in `PLAN.md` §4 works as in the
  reference; offline behaviour per `OFFLINE-CHECKLIST.md`.
- Board On/Off toggle connects/disconnects board+tools to the model;
  model free/independent, no rule/guardrail layer of ours; light
  pre-context only; horizontal blackboard/A4 writing, diagram then
  explanation below, slow pace; pencil sketches for drawing requests;
  live stroke-by-stroke drawing, balanced speed, no flicker/stamping;
  small cute sharp black pointer arrow with thin purple outline when the
  AI points; occasional suggestion cloud; library additions known to the
  model automatically.
- Effort picker actually changes effort for every model; model picker
  route separation with **no silent fallback** (owner rule — see PLAN §5;
  this corrects the reference glue's silent reroute, UI unchanged).
- Chats/boards persist per chat; deleting a chat deletes only that chat
  (drawing + history) and it stays deleted after restart; reset/clear
  board deletes that chat's drawing as in reference.
- Back button, exit-confirm (single allowed dialog), keyboard resize,
  pinch/touch, safe-area insets behave as the reference app intended.
- English UI text exactly as reference (labels quoted in this document).

## 6. How the freeze is enforced

1. Screenshot-diff harness: native build vs `design-freeze/` references at
   390×844 (light + dark) and 360×800, every phase, before owner review.
2. UI tests asserting structure: toolbar order, menu categories/rows,
   picker categories/one-checkmark/effort footer, stars-only button
   (no background/border/label), 44px rows, 52px picker rows, 14px menu
   margin.
3. Rule No. 1 regression: before/after suites + end-to-end flows each
   change; a visual or functional break blocks merge.
4. Owner phone check is the final word — not "done" until confirmed there.
