# Study Lab Board — Full Standalone Native Android: Plan

Date: 2026-12-25 IST. Status: **all 6 phases (0-5) built 2026-12-25, tests 521/521, APK built; owner phone check pending. Nothing pushed, no live credits.**

Companion documents: [`DESIGN-FREEZE.md`](DESIGN-FREEZE.md) (exact look/work
that must not change) and [`OFFLINE-CHECKLIST.md`](OFFLINE-CHECKLIST.md)
(every tool/menu/setting tested one by one with the network off).

## 1. Owner rules (strict, non-negotiable)

1. **Full standalone native Android app. NO WebView, NO website rendering
   anywhere inside the app** — no Capacitor, no embedded browser view, no
   HTML/CSS/JS UI, no remote page loaded into the app. The current APK in
   `~/workspace/studylab-android` (Capacitor + `www/`) is the *reference for
   design and behaviour only*; it is not the base to keep shipping.
2. **Design stays exactly the same, work/functionality stays exactly the
   same.** The current design is running great — do not redesign, "improve",
   simplify, or drop anything. Reference: `design-freeze/` screenshots +
   `DESIGN-FREEZE.md`.
3. **Offline-first:** even with no internet and no AI, drawing and everything
   else must work fully in the app. AI is the only online feature (plus the
   explicitly online items listed in §6). Nothing else may block, spinner, or
   fail because the network is off.
4. **Meta Direct and Meta via Cloudflare are separate routes. No silent
   fallback, ever.** If the user picked Meta Direct (their key) and it fails,
   the app shows that failure — it must not quietly retry via Cloudflare, and
   vice versa. Same for every provider: the picked provider/model/route is
   the only one called. (Note: the current `www/direct-provider.js` does have
   silent reroutes — e.g. Assist tutor with Meta picked but no Meta key
   quietly switches to another keyed provider. The native app must **not**
   reproduce that; it must ask/show an error instead. This is a deliberate,
   owner-directed behaviour correction, not a design change.)
5. **Rule No. 1 (owner, 2026-12-25):** fix/build without breaking anything
   that already worked. Every change gets full regression before merge/push:
   all test suites compared before/after, plus end-to-end flows that
   previously worked. If anything previously passing breaks, do not merge.
6. Source of truth for scope is Project One only
   (`ANIMAVE-E/studylab-board-assist`, board + AI Assist). Not the Neotech
   website, no Neotech login dependency, no admin/courses/Neoco.
7. Pushes need the owner's approval each time. Build one phase, owner checks
   on phone, then next phase.

## 2. What exists today (audited 2026-12-25)

Reference app: `~/workspace/studylab-android` — Capacitor 7.6.11 wrapping
Project One `public/study/` @ `bde83093` (see its `README.md`/`PATCHES.md`).
Audited for this plan: `www/boardpage.js` (7,116 lines — board + Assist panel
+ chats + model settings + live log), `www/direct-provider.js` (631 lines —
provider routing, API-key settings section, menu categorisation),
`www/keystore.js` (provider catalog), `www/boardstore.js` (IndexedDB chats/
boards + optional cloud backup), `www/app-overrides.css` (stars-only button,
menu alignment), `www/tokens.css` (colours/fonts), `screenshots/`.

Current identity: app name **Study Lab Board**, placeholder applicationId
`in.neotech.studylab.board` (must be confirmed before any Play upload — it is
immutable after), minSdk 23, compile/targetSdk 35, versionName 1.0.
Known current gaps the native app must close (from its README): mic/speech
dead in WebView, Google Fonts need network, library-browse return flow
untested on device, direct non-Meta replies don't stream, data lives in
WebView localStorage/IndexedDB.

## 3. Native architecture (proposed, to confirm at Phase 0)

- **Language/UI:** Kotlin + Jetpack Compose, single Activity. All UI native;
  the board is a custom native canvas (Compose `Canvas` / Android `Canvas`
  with a retained element model), not a web canvas.
- **Board engine:** own element model mirroring the current scene format
  (rectangle, diamond, ellipse, arrow, line, freedraw, text, image, frame,
  sticky note, embed placeholder, laser trail) so `.excalidraw` JSON
  import/export stays compatible with files the current app/web produce.
  Camera (pan/zoom), selection, transform handles, bound labels, bound
  arrows, grouping, z-order, undo/redo history — all native.
- **Storage (offline, on-device):** Room/SQLite for chats, boards/scenes,
  library items, live log; DataStore for settings/selection; app-private
  files for images/exports. Autosave on every change; delete = tombstone so
  a deleted chat/board never resurrects after restart or sync.
- **API keys:** Android Keystore-backed encrypted storage (AES-256-GCM,
  wrapping key in Keystore, ciphertext only at rest — same guarantee as the
  current `SecureKeysPlugin.java`). Keys shown only as `••••last4`, never
  logged, never in URLs, sent only to the picked provider.
- **Networking (AI + optional sync only):** OkHttp with true streaming (SSE)
  for every provider that supports it — this also fixes the current
  "non-Meta replies arrive whole" limit. One explicit route per request
  (see §5). No analytics/tracking SDKs.
- **Fonts/icons bundled in the APK** (Space Grotesk, Inter, JetBrains Mono,
  Excalidraw handwriting font, icon set) so first launch offline looks
  identical — no Google Fonts fetch.
- **System integration:** share sheet for exports, Storage Access Framework
  for open/save/import, native speech recognition for the mic, deep link
  `studylab://board` for library-add return, back-button behaviour and
  exit-confirm exactly as the current app.
- **No WebView dependency at all** — enforced by a build/test guard (no
  `WebView` class reference, no Capacitor, no `www/` assets in the APK).

## 4. Feature inventory to reproduce 1:1

From the audit — every item below must exist and work the same; the offline
test for each is in `OFFLINE-CHECKLIST.md`.

**Board tools (19):** Hand (pan), Selection, Lasso, Pencil/freedraw,
Draw to shape (autoshape), Eraser, Rectangle, Diamond, Ellipse, Arrow, Line,
Text, Insert image, Sticky note, Frame, Web Embed, Laser pointer,
Bucket fill, Text to diagram (AI frame). Bottom toolbar shows Hand,
Selection, Pencil, Eraser, Rectangle, Arrow, Text, More-tools (⋯);
More-tools menu groups **Add** (Insert image, Sticky note, Frame tool,
Web Embed) / **Draw** (Draw to shape, Laser pointer, Bucket fill) /
**Generate** (Text to diagram [AI badge], Mermaid to Excalidraw).

**Board chrome/menus:** hamburger main menu (Open, Save to…, Export image…,
Find on canvas, Help, Reset the canvas, Preferences, theme, canvas
background…), library sidebar (browse/install/insert/remove library items),
shape-properties panel (stroke, background, fill style, stroke width/style,
sloppiness, edges, opacity, font, text align, layers, duplicate, delete,
group/ungroup, lock, flip, align/distribute, link, copy/paste style),
context menu, undo/redo, zoom controls + zoom-to-fit, scroll/pan, pinch
zoom, preferences toggles (grid, zen mode, view mode, snap to objects,
arrow binding, snap to midpoints, toolbar hints, box-selection mode,
input device, theme light/dark, canvas background, tool lock),
welcome screen (logo, "Study Lab board", Open, Help), find-on-canvas,
command palette, help/shortcuts dialog.

**AI Assist panel:** stars-only open button (no circle/pill/border/label),
simple chat (single Chat mode; Lesson/Deep/Quiz/Check stay archived),
composer ("Ask anything", attach text file, Refine prompt, Slash commands,
mic, send/stop, queue-while-busy with Edit/Cancel, context-% meter),
Board On/Off toggle, model picker (Auto / Meta direct (your key) /
Meta via Cloudflare / Other providers, one checkmark, disabled providers
read "Add API key in Model settings", reasoning-effort footer
Low/Medium/High/Max), web-search toggle, settings gear + mobile settings
grid (Board On, Chats, New chat, Model settings, Advanced, Live log,
Storage), chats pane (new/open/rename/delete with confirm dialog,
export/import chats JSON, legacy export when present, cloud-backup
enable/pause), Model settings (temperature, max tokens, top P, streaming,
web search, Advanced: example messages, response format + JSON schema,
custom tools), API keys section (provider, free-text model, masked key,
Save/Clear), Live log (export/copy/clear, credential redaction), storage
status line, thinking indicator, live step-by-step drawing on the board
(stroke-by-stroke, pace Slow/Normal/Fast), suggestion cloud near the stars,
memory chip (Save/Undo), lesson player controls (play/back/next, overview/
focus, minimise) where the current build shows them, error/status lines.

**AI behaviour (unchanged):** model is free/independent, no guardrail/rule
layer of ours, light pre-context only (board + all tools connected and
known to the model), horizontal blackboard/A4-style writing, diagram then
explanation below, slow human pace, pencil/freedraw for sketches, sketches
never rejected for missing labels, library additions reach the model
automatically, chat-management actions (list/delete chats) only after the
user confirms in the dialog. Board Off = normal chat. Effort picker must
actually change effort per model.

**Providers/models (current catalog):** Meta (`muse-spark-1.3`,
`muse-ember-1.1`, `muse-wonder-1.0`), Gemini (`gemini-2.5-flash`,
`gemini-2.5-pro`), Claude (`claude-sonnet-4-5`), OpenAI (`gpt-5`,
`gpt-5-mini`) — plus free-text model field so any model id can be chosen.
Effort mapping per provider as today (Meta/OpenAI reasoning effort with
OpenAI `max`→`high`, Claude thinking budget, Gemini thinkingBudget).

## 5. AI routes — separate, explicit, no silent fallback

| Pick in UI | Route | Key |
|---|---|---|
| Auto | Resolves to one named route **shown to the user before/at send** (current default: Meta via Cloudflare); never switches mid-request | as resolved |
| Meta direct (your key) | `https://api.meta.ai/v1/responses` direct from device | user's Meta key |
| Meta via Cloudflare | Project One Worker `https://studylab-board-assist1.rdsubham27.workers.dev/api/meta` | server key, none needed |
| Gemini / Claude / OpenAI | that provider's HTTPS API direct from device | user's key for that provider |

Rules: the selected route is stored with the chat turn and shown in the live
log; a failure (no key, offline, HTTP error, timeout) surfaces as an error
naming the route and model, draft/message preserved, **no automatic retry
on a different route/provider**; retry is a user tap and retries the same
route. Missing key for a picked provider = clear "Add API key in Model
settings" message, not a switch to another provider. Assist-panel chat uses
the same picked route (today's tutor path silently substituting another
provider is removed). Optional cloud backup (`/api/assist-boards`) and log
sync (`/api/log`) are separate, opt-in, and defer silently-but-visibly
(status line) when offline — they never block local work and never change
the AI route.

## 6. Online vs offline boundary

**Works fully offline (must, tested one by one):** everything in §4 except
the online list below — all drawing tools, menus, library items already
installed, chats/boards open/edit/delete, settings, API-key entry/storage,
import/export files, Mermaid-to-diagram conversion (local parser),
find, help, themes, log view/export.

**Online only (clear offline message, no hang, no data loss):** AI replies
and AI drawing, Text to diagram (AI), Refine prompt, web search grounding,
Web Embed page content (placeholder frame stays, content loads when online),
Browse libraries (remote catalog; pasted/installed `.excalidrawlib` works
offline), cloud backup sync, log backend sync. Sending a chat message while
offline keeps the draft and shows "You're offline — AI needs internet.
Your drawing and chats work offline." (exact wording to match current tone
at build time); nothing auto-sends on reconnect without the user tapping
send again.

## 7. Phases (build → regression → owner phone check → next)

- **Phase 0 — Confirm & freeze.** Owner confirms: this plan, design freeze,
  applicationId, app name/icon, min Android version, data-migration
  expectation from the Capacitor APK (§8). Set up native project skeleton,
  CI, test harness, no-WebView guard, screenshot-diff harness against
  `design-freeze/` at 390×844 (and 360×800).
- **Phase 1 — Board core offline.** Canvas engine, camera, 19 tools,
  selection/transform, properties panel, undo/redo, zoom, main menu,
  preferences, welcome screen, themes. Exit: OFFLINE-CHECKLIST board
  sections pass on device in airplane mode; screenshots match freeze.
- **Phase 2 — Storage, library, files.** Chats/boards persistence + delete
  tombstones, library sidebar + install/insert/remove, open/save/export
  (`.excalidraw`, PNG, SVG, JSON), import/export chats, find, help,
  Mermaid local conversion. Exit: storage/library/export checklist pass
  offline; kill-and-reopen loses nothing.
- **Phase 3 — Assist panel UI (no AI yet).** Stars button, composer, chats
  pane, model picker, effort footer, settings grid, Model settings,
  API-keys section + Keystore storage, live log, Board On/Off. Exit: panel
  checklist passes offline; picker/settings persist across restart.
- **Phase 4 — AI online.** Explicit routes (§5), streaming, board drawing
  playback (live stroke-by-stroke, pace), tool awareness, error/offline
  handling, stop/queue. Exit: one short owner-approved ask per route
  (Meta Direct, Meta via Cloudflare, one other provider) — no credit spend
  without owner go-ahead; failure tests prove no silent fallback.
- **Phase 5 — Polish & release prep.** Mic (native speech), deep link,
  share intents, performance (cold start, large boards, 120 Hz touch),
  accessibility labels, signing, version bump, Play/internal-track build.
  Exit: full OFFLINE-CHECKLIST + full regression green; owner confirms on
  phone before anything is called done.

Each phase: unit + UI tests, before/after regression comparison (Rule
No. 1), screenshot comparison vs freeze, plain done/left table to owner.
No phase starts by redesigning the previous one.

## 8. Open decisions / risks (owner or Phase 0)

1. **applicationId** — `in.neotech.studylab.board` is a placeholder;
   confirm final id + signing keystore before first store upload.
2. **Data migration** — chats/boards/keys inside the Capacitor APK live in
   WebView storage; a native app with the same id/signing cannot reliably
   read them. Options: export/import chats JSON from old app (already
   supported), or accept fresh start. Needs owner call.
3. **Excalidraw parity is the hard part** — freedraw smoothing, text
   measurement/wrapping, bound arrows/labels, roughness (sloppiness),
   library item rendering, PNG/SVG export fidelity. Mitigation: element
   model mirrors the scene format; golden-file tests from current app
   exports; phase exit criteria are visual + functional, not "close".
4. **Welcome-screen Excalidraw logo/branding** — freeze says keep design
   exactly; confirm keeping the Excalidraw wordmark vs Study Lab branding
   before store release (trademark), without changing layout.
5. **Unauthenticated Worker `/api/meta`** — anyone extracting the URL can
   spend the server Meta key (existing risk). Decide rate-limit/app token/
   accept-risk before public release; native app must not worsen it.
6. **Web Embed offline** — placeholder only; embedded pages are website
   content and must never become a back-door WebView for app UI. If owner
   wants zero web rendering of any kind, embed becomes link/placeholder
   card only — needs owner call (current design has Web Embed).
7. **Text to diagram / Mermaid** — Mermaid converts locally (offline OK);
   Text to diagram is AI (online). Keep both menu items exactly as frozen.

## 9. Definition of done (whole app)

- Airplane-mode run of the full `OFFLINE-CHECKLIST.md` passes on the
  owner's phone, item by item.
- Screenshots at phone width match `design-freeze/` (layout, spacing,
  colours, type) in light and dark; stars-only button; menus categorised
  and aligned as frozen.
- AI works on each explicit route with streaming + live drawing; forced
  failures show errors with zero silent fallback (log proves route).
- No WebView/website rendering anywhere (guard test green).
- Full regression suite green before/after every merge (Rule No. 1);
  owner confirms on phone — not called done before that.
