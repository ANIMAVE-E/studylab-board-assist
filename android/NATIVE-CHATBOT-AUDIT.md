# Native Chatbot (Assist / Composer) Audit — 2026-12-25 IST

Scope: `AssistPanel.java` (1,395 lines), its host wiring in `MainActivity.java`
(stars, attach, mic, `askAi`, live draw, chats), `AiClient.java`,
`ProviderRouter.java`, `Route.java`, `SecureKeys.java`, `IconView.java`,
`Model.parseDraw`, plus animations and the backend board-control harness A–Z.
**No app code was edited.** Method: full source read + grep for every
`setOnClickListener` / animator / harness entry point + running the existing
test suites. No emulator/device in VM, no live model calls, no live website
click-through in this pass — "likely web" values are from `DESIGN-FREEZE.md`,
`DESIGN-DIFF.md` (freeze geometry measured from the 390×844 reference PNGs)
and `ASSIST-BOARD-EXACT-AUDIT.md`. Anything marked *unverified* needs the
owner's phone / a live-web pass to confirm.

## 0. Baseline tests (before any change)

`bash tests/run-tests.sh` → exit 0, prints `run-tests: ALL TEST SUITES PASSED`,
**but that banner is false** (see §7.1):

| Suite | Result |
|---|---|
| ProviderRouterTest | **220/220 pass** |
| ModelTest | **301/301 pass** |
| UpdateManagerTest | **14/14 pass** |
| touch-routing-test.py | **42 PASS, ALL PASS** |
| assist-board-audit-test.py | **12/12 checks, ALL PASS** |
| board-audit-test.py (run directly) | **36/38 — FAIL `selection cursor icon`, FAIL `extra-tools order`, exit 1** |

`run-tests.sh` runs board-audit as `python3 … > /dev/null && echo …`; under
`set -e` a failure inside an `&&` list (not the last command) does not abort,
the echo is skipped, and the script still prints ALL TEST SUITES PASSED.
So the true baseline is **535 Java checks + 42 + 12 python checks passing,
2 board-audit checks failing, masked by the runner**.

## 1. Every button — what it actually does

### 1.1 Host (MainActivity)
| Control | Behaviour |
|---|---|
| Stars (top-right, 44dp cell, 20dp orange `#D65A31`, no bg/label) | `toggleAssist()` — adds/removes the whole panel; opening hides bottom toolbar/zoom/undo-redo. This is the **only** close control besides system Back. |
| System Back | Closes Assist if open (after overlay/zen). |

### 1.2 Composer card
| Control | Behaviour |
|---|---|
| Text field "Ask anything" | Multiline, min 1 / max 5 lines, min-height 44dp, 14sp. **No IME send action** — Enter inserts newline. Draft is not persisted (lost on process death; kept while panel object lives). |
| Attach (paperclip, circled, 44dp/16dp icon) | `listener.onAttach()` → `pickImage()` → image is **inserted onto the board** at (60,220), 260dp wide, selected, saved to files. It is **not attached to the message** (see §2.1). |
| Mic (44dp/16dp) | `listener.onMic()` → native `SpeechRecognizer` (offline-preferred, one online retry, system-UI fallback, tap again stops). Result is **auto-sent immediately** (see §2.2). No partial-result display, no listening state on the button (toast only). |
| Send (34dp filled circle, up-arrow) | Not busy + text → `dispatch()`: records user msg in Assist chat, hides picker, configures history/settings/deltas, `listener.onSend` → `askAi`. Busy + text → queues (cap 20). Busy + empty → **Stop** (icon swaps to `rect`, §2.5). Empty + not busy → **does nothing** (not disabled, no feedback). |

### 1.3 Shelf bar
| Control | Behaviour |
|---|---|
| Gear (44/17) | Toggles settings card (Chats + Model settings + API keys + Live log, one 430dp scroll). Opening it hides messages + picker. |
| Globe (44/17) | Toggles `settings.webSearch`, persists, syncs settings chip, logs; alpha 1.0 on / 0.55 off. Real: adds provider web-search tool to request body. |
| Board On/Off pill | Toggles `boardOn`, persists into active chat (only if a chat exists, §2.9), logs. Effect is only prompt text + gating `liveDraw` (§5). |
| Provider logo (44 target, 18dp icon) | Toggles model picker. Icon = meta/gemini/claude/openai vector per route. **No model name, no chevron** — selected model is invisible until picker opens. |
| Dots ⋯ (44/17) | **Exact duplicate of logo**: toggles the same picker (§2.3). |

### 1.4 Model picker
| Control | Behaviour |
|---|---|
| 12 model rows (52dp min) | Auto (muse-spark-1.3, "Site default"); Meta Direct spark/ember/wonder; Meta via Cloudflare wonder/ember/spark; Gemini 2.5 Flash/Pro; Claude Sonnet 4.5; GPT-5 / GPT-5 mini. Tap sets route+model, persists to active chat, logs "no fallback", repaints check/wash. **Picker stays open** after picking. Keyless keyed rows show "Add API key in Model settings" but **stay selectable** (error only on send) — freeze says *disabled*. |
| Effort Low/Medium/High/Max | Sets effort, persists, logs. Real per-provider mapping (Meta/OpenAI `reasoning.effort`, OpenAI max→high; Claude thinking budget 0/2048/6144/12288; Gemini budget 1024/4096/8192/16384). Picker stays open. |

### 1.5 Settings card (gear)
| Control | Behaviour |
|---|---|
| New chat | Creates Assist chat (inherits current route/model/effort/board). Blocked while busy — **silently, log only**. Every tap creates another empty chat. Settings card stays open, composer not focused. |
| Export | Copies Assist chats JSON to clipboard. **No toast/feedback** (log line only, below the fold). |
| Import | Paste-JSON dialog → merge with tombstones. Invalid JSON → "Imported 0" in log, **no error shown**. |
| Chat row (tap) | Opens that Assist chat (route/model/effort/board restored, messages re-rendered). Blocked while busy, silently. **Board drawing does not switch** (dual store, §2.8). |
| Rename (per chat) | Dialog; empty name silently no-ops. Does not rename the BoardStore chat. |
| Delete (per chat) | Confirm dialog → deletes only that Assist chat + tombstone. **Board drawing/chat in BoardStore survive** (freeze: deleting a chat deletes its drawing+history). Blocked for the replying chat, silently. |
| Streaming / Web search chips | Toggle + persist immediately — and **wipe unsaved field edits** via `refreshSettingsUi()` (§2.7). |
| Format chip | Cycles text → json_object → json_schema → text, persists immediately. No dropdown. |
| Temp / Top P / Max tokens fields | Only applied on **Save model settings**; validated (temp 0–2, topP (0,1], maxTokens 0–200000). Default text keyboard (no numeric input type). |
| JSON schema / Custom tools / Examples fields | Same Save-only path; JSON validated on save. Custom tools are sent but **never executed** (§5.4). |
| Save model settings | Validates + persists + logs; error text in fixed red `#C84B4B` both themes. |
| API key Save ×4 (Meta/Gemini/Claude/OpenAI) | AES-GCM/KeyStore save, field cleared, status "Saved ••••last4", picker subs refreshed. **Save with empty field does nothing but logs "key saved"** (§2.7). |
| API key Clear ×4 | Clears immediately, no confirm, logs. |
| Copy log / Share log / Clear log | Clipboard (no feedback) / share chooser / clear+ persist. Log view shows last 60 of 800 entries, 11sp monospace, selectable. |

### 1.6 Queue card (while busy)
| Control | Behaviour |
|---|---|
| Edit (per queued msg) | Removes from queue, puts text in composer — **silently overwriting any current draft**. |
| Cancel (per queued msg) | Removes, logs. No confirm. |

### 1.7 Messages / busy
Bubbles are selectable text only — **no copy/retry/edit/regenerate/branch**.
Busy label is static text "Thinking… <route> / <model> · context ~N%"
(context % is chars/4 against a fixed 128k window for every model;
system/examples/board not counted). Error replies render as normal AI
bubbles (not recorded into history; the failed user message stays).

## 2. Dead / stub / wrong

1. **Attach is wrong-semantics.** Web composer attach = attach to message.
   Native attach inserts a board image; nothing is sent to the model, no
   preview chip, no remove, works even with Board Off, and the model is
   never told an image exists (no vision payload anywhere).
2. **Mic auto-sends and bypasses the harness.** `sendSpeech()` calls
   `addMessage("You",…)` + `askAi()` directly — no composer review, no
   queue/busy check (a second concurrent request overwrites
   `AiClient.ACTIVE`; Stop then cancels only the latest), and crucially no
   `AiClient.configure()`, so history = that one utterance and settings =
   defaults (web search, temperature, format, tools, examples all lost).
3. **Dots = duplicate picker toggle.** Freeze shelf: gear, globe, Board
   chip, **model button (name + chevron)**, mobile toolbar dots. Native
   has logo-only (no name/chevron) and dots doing the same thing — the
   web dots menu (settings grid) does not exist.
4. **No close × / minimise chevron in the panel** (freeze §3: "Close =
   simple × everywhere", minimise where reference shows it). Only stars
   (top of screen) or Back closes Assist.
5. **Stop icon is the rectangle-tool icon.** `updateSendIcon()` sets icon
   name `"rect"`; `IconView` has no stop case, so Stop draws a hollow
   rounded-rect outline, not a filled stop square. Send touch target is
   **34dp** (layout params override the 44dp `iconBtn`), below the 44dp
   freeze/Android minimum; effort segments ≈34dp, chips ≈34dp,
   Save/Clear/Rename/Delete/Edit/Cancel ≈32dp, Board pill ≈36dp.
6. **Settings surface is one long scroll, not the web settings grid.**
   Freeze: mobile grid pills (Board On, Chats, New chat, Model settings,
   Advanced, Live log, Storage) with glyphs, separate panes, memory chip
   (Save/Undo), suggestion cloud. Native: Chats/Model settings/API
   keys/Live log stacked in one 430dp scroll; no Advanced pane, Storage
   is one label line, **no memory chip, no suggestion cloud**.
7. **Settings/key feedback bugs.** Chips/globe/settings-open call
   `refreshSettingsUi()`, wiping typed-but-unsaved temp/schema/tools/
   examples. Empty-field key Save logs success. Export/Copy-log give no
   visible confirmation. Busy-blocked New chat / open chat / delete give
   no visible feedback (log only). Import failure is silent.
8. **Dual chat stores diverge.** AssistPanel `ChatStore`
   (prefs `assist/chats`) vs MainActivity `LibraryStore.BoardStore`:
   different IDs, switch/rename/delete in one does not touch the other,
   switching a BoardStore chat loads its board but Assist keeps showing/
   sending the previous chat's history (reply is recorded to Assist's
   pending chat but mirrored to BoardStore's active chat), Assist delete
   keeps the drawing, board reset keeps the Assist chat. Export formats
   differ (clipboard JSON vs file); file import feeds both, Assist import
   feeds only Assist. This breaks freeze "per-chat drawing + history,
   delete deletes both, stays deleted".
9. **Picker state can be lost.** `persistPickerState()` only writes if an
   active Assist chat exists; before the first message/new chat, route/
   model/effort/Board toggle live only in memory. MainActivity separately
   reads `board` prefs route/model/effort at startup but **never passes
   them to AssistPanel** (dead read; overwritten on each `askAi`).
10. **Dead code:** `logoGlyphFor()` + `logoGlyph` view (always GONE),
    `showPicker()`, `getSettings()`, `getActiveChatId()`,
    `AiClient.isActive()`, `SecureKeys.keyForRoute()`/`remove()`,
    `SendQueue.edit()/peek()/clear()` (UI Edit is cancel+composer).
    Class javadoc is stale (claims composer radius 20 / 18dp padding /
    17sp hint / picker 15-13-13sp; code is 16 / 9dp / 14sp / 13-11-11sp).
11. **No pressed/ripple/selected accessibility states** on most controls:
    no foreground ripple anywhere, picker rows/effort segments never
    `setSelected`, gear/dots have no expanded state, text-buttons
    (Save/Clear/Rename/Delete/Edit/Cancel/chips) have no role or
    content description beyond their label.

## 3. Layout values vs likely web (390×844 freeze)

| Element | Freeze / likely web | Native code | Verdict |
|---|---|---|---|
| Card side margin | 14px | host 4 + panel padding 6 = **10dp** | 4dp too wide |
| Picker card | y112–671 (559 high), r~20 | scroll **430dp fixed** + effort footer ≈546 high, r20 | close; fixed height ignores dvh/keyboard/small screens |
| Composer | y683–786 (103 high) | ≈112dp (pad 9×2 + input 44 + gap 6 + row 44), **r16** | ~9dp taller |
| Shelf | y794–835 (41 high), gap 8 | **54dp** (44dp targets + 5×2 pad), gap 10, bottom inset 16 vs freeze 9 | 13dp taller, stack ≈176dp vs freeze 152dp |
| Picker rows | 52px, name 13/18, sub 11/15, heading 11 uppercase | min 52dp, name 13sp, sub 11sp, heading 11sp ls 0.12, pad 12/6, check 20dp | matches |
| Effort footer | label + segmented, selected purple wash | 13sp bold label, segment r12 pad 4, buttons 13sp pad 9v | matches visually; ~34dp tall |
| Composer icons | attach circled left, mic + circular send right, send faded when disabled | attach/mic 44dp target 16dp icon, send 34dp circle 16dp icon, idle fill muted / active purple (`#AC91EE` dark, `#7559B5` light) | send target small (§2.5) |
| Shelf icons | gear/globe/Board/model-name+chevron/dots | gear/globe 17dp in 44, Board pill 14sp, logo 18dp, dots 17dp | name+chevron missing |
| Messages | (web chat bubbles) | cap 38% of screen height, bubble r14 pad 12/8, who 11sp bold, body 15sp, max-width 78% | plausible, unverified vs web |
| Colours dark | navy `#162235`-family, muted blue-grey, light-purple selected | card `#1B2638`, border `#3A4A63`, text `#EDF1F8`, muted `#A8B6CC`, selected `#373354`, accent `#B7A6FF`, segment `#141E2E` | close family |
| Colours light | cream `#F6F2E9`, ink `#141312`, muted `#5E5850`, border `#D3C9B9`, accent `#D65A31` | white card, border `#D6DCE8`, ink `#17202E`, muted `#5B6B82`, selected `#E9E4FF`, accent `#6D4BD8` | **wrong family** (blue-grey/purple, no cream/orange) |
| Fonts | Space Grotesk / Inter / JetBrains Mono bundled | system sans / system monospace; nothing bundled | mismatch (known, ASSIST audit) |
| Shadow | soft shadows | no card elevation (panel elevation 8 only), 1dp border | flatter |
| Settings fields | label-above-input `bd-*` rows | label + default Android EditText (material underline, unthemed background) | mismatch |
| Keyboard | resize behaviour as reference | `adjustResize`, bottom-anchored wrap panel; 430dp picker/settings + composer can overflow with keyboard up | unverified on device |

## 4. Animations vs website

**There is no animation framework in the app at all** — zero
`Animator`/`ValueAnimator`/`Transition`/`.animate()` in any source file.
Everything is instant visibility swaps or direct `invalidate()`.

| Web / freeze behaviour | Native |
|---|---|
| Thinking trace animated around composer border | **Absent.** Static "Thinking…" text label only. |
| Panel / picker / settings open-close motion | Instant add/remove + `GONE/VISIBLE`. No slide/fade/scale. |
| Message enter, streaming caret/typing dots | Bubble appears whole; streaming replaces text per delta; "…" placeholder is static. |
| Live drawing stroke-by-stroke, pen pointer (small black arrow, purple outline), balanced speed | **Not live and not stroke-wise:** drawing happens only after the *complete* reply (`onText`), then whole elements stamp in every 260ms regardless of size/path length; text stamps whole; no pointer/pen at all. |
| Suggestion cloud near stars (occasional, minimal) | Absent. |
| Minimise chevron motion, memory chip Save/Undo | Absent (controls absent). |
| Effort segment / check / wash transitions, pressed states | Instant repaint; no ripple/pressed state anywhere. |
| Mic listening pulse / partial transcript | Toast only; icon unchanged. |
| Smooth scroll to bottom / selected row | `fullScroll` / `scrollTo` — instant jumps. |
| Zoom/pan | Direct 1:1 (fine); zoom buttons step ×1.25 instantly, no easing. |
| Laser pointer trail | Trail drawn while touching, hard-expires after 1200ms (no fade; only redrawn on next invalidate). |
| Theme switch | Instant full chrome rebuild. |
| Queue / busy / send↔stop swap | Instant; queue card pops in/out. |

Net: of the website's Assist motion language, native has only token
streaming text and 260ms element stamping. This is the largest
"same animations as website" gap after the harness (§5).

## 5. Backend harness A–Z (board control / awareness / chats / settings / log)

### 5.1 What the model actually gets
One system prompt built in `askAi()`: "Board tools are connected: you may
draw by ending your reply with `[[draw]]` lines: rect/ellipse/diamond/
text/arrow/path … Canvas about 390 wide, horizontal layout… Library items
available: {counts by category}. {library-change notice} Board is ON.
Current elements: {count}." / "Board is OFF: chat only, do not draw."
Plus full chat history, examples prepended, and provider request body
from `ProviderRouter.buildBody`. That is the entire harness — there is
**no tool/function-calling loop, no element model, no readback**.

### 5.2 Board control — can / cannot
- **Can (undocumented extras in `Model.parseDraw`):** rect, ellipse,
  diamond, triangle, sticky, frame, text, arrow, line, path/curve/poly
  (freedraw points). Prompt only documents rect/ellipse/diamond/text/
  arrow/path, so triangle/sticky/frame/line are undiscoverable.
- **Cannot:** select/move/resize/rotate/edit/delete/duplicate existing
  elements; undo/redo; zoom/pan/fit; switch tools; set stroke/fill/
  width/style/roughness/opacity/font/align; group/lock/flip/align/
  distribute/layer-order; insert library items or images; open/save/
  export/reset board; toggle grid/snap/zen/view/theme or any board
  option; point with the pointer arrow. No element IDs exist in the
  protocol, so even "move that box" is inexpressible.
- **No validation/feedback:** malformed draw lines are silently ignored,
  coordinates are unclamped (off-canvas allowed), label width is guessed
  (`len*11`), arrows aren't bound to shapes, freedraw has no smoothing/
  colour/width, and the model never learns what actually landed
  (no verify/retry loop). Draw block must be at the end; streaming UI
  truncates everything from `[[draw]]` onward until the final bubble.
- **Live draw is post-hoc** (§4) and uncancellable: `liveDraw` posts
  delayed adds that keep landing after Stop/new chat/close/undo;
  one snapshot is taken up front so a single Undo removes the batch
  only if nothing else interleaved.

### 5.3 Awareness
Model knows: element **count**, library **counts by category**, library
changes since last turn (raw JSON notice), Board On/Off, nominal 390
width. It does **not** know: element types/text/positions/bounds,
selection, current tool, zoom/camera/viewport, actual screen size
(phone vs laptop), theme, library item names/icons, attached/board
images (no vision), or what the user drew/changed between turns beyond
the count. `drainChanges()` is consumed even if the request then fails
(route error/offline/Board Off), so that notice is lost permanently.
Board Off still sends library counts/changes and still records history.

### 5.4 Settings / tools / web search
- Temp/topP/maxTokens/streaming/format/schema/examples are wired into
  per-provider bodies (mock-tested in ProviderRouterTest). For
  Meta-via-Cloudflare/Auto-no-key they are sent to the Worker in the
  body; **whether the Worker honours them is unverified from native**.
- **Custom tools are a stub:** `toolsJson` is forwarded as provider
  `tools`, but SSE/JSON parsing ignores `function_call`/`tool_use`
  blocks, nothing executes a tool, no result is returned — a model that
  calls a tool produces an empty-reply error.
- Web search adds the provider search tool; **citations/sources are
  never parsed or shown**. JSON response formats are not validated on
  receipt (raw JSON shown, still draw-parsed).
- Examples: `system`-role examples are coerced to `user` by `Msg`;
  examples are re-sent every turn (token cost, not in context %).
- History: full history every turn, no truncation/compaction; failed
  user turns remain; context meter fixed 128k (§1.7).
- Concurrency: static `AiClient.configure()` pending slot + single
  `ACTIVE` handle — speech/second sends race it (§2.2); queue only
  serialises typed sends through the panel.

### 5.5 Chats
Per-chat route/model/effort/board + tombstoned delete + import merge
work **inside AssistPanel** (unit-tested store), but dual-store
divergence (§2.8) breaks the web contract (one chat = history +
drawing; delete removes both; reset clears that chat's drawing —
native reset keeps Assist history; switching chats must switch both).
No server sync (web: server chats per device) — local prefs only,
whole-store JSON rewritten on every message/log entry.

### 5.6 Live log
Local-only (no backend sync/KV), cap 800, redaction of key-shaped
strings, copy/share/clear work. Gaps: most taps are not logged (attach,
mic, gear, dots, logo, rename, export, copy/share/clear, empty send);
AI reply text is not logged (chars/ms/first-token only) while **user
prompt text is logged in full** and included in share/export; UI shows
last 60, no filter/search; timestamps are time-only in UI.

### 5.7 Routing / keys (sound parts)
No silent fallback: explicit route errors by name; Auto = Meta key →
Direct else Cloudflare, by definition. Keys AES-GCM + AndroidKeyStore,
masked last4, never logged, sent only to the picked route. Effort
mapping per provider is real. Streaming SSE parsing covers
Meta/OpenAI/Claude/Gemini + non-stream JSON fallback; Stop keeps
partial text; offline error message is honest. These are the strongest
parts of the harness and are covered by the 220 ProviderRouter checks.

## 6. Priority gap list (for the exact-match pass)

1. Harness: real board tool protocol (IDs, read state, edit/delete/
   select/zoom/library/properties/toggles) + tool-call execution loop +
   awareness snapshot (elements/selection/viewport/library names) +
   draw verification. Today: append-only `[[draw]]` text.
2. Animations: thinking trace, panel/picker/message motion, true
   stroke-by-stroke live drawing with pointer, suggestion cloud,
   pressed states. Today: none.
3. Attach → message attachment (+vision), mic → composer (not auto-send,
   through queue/configure), dots → real menu, model name+chevron,
   close ×/minimise, stop icon + 44dp targets.
4. One chat store (history+drawing together) or a sync bridge;
   picker-state persistence before first chat.
5. Settings grid panes + Advanced/Storage/memory chip; fix
   unsaved-edit wipe, silent failures, empty-key Save.
6. Light-theme palette + bundled fonts + field styling; shelf/composer
   heights and 14dp margins to freeze geometry.
7. Fix `run-tests.sh` masking (§7.1) and the 2 failing board-audit
   checks; add Assist UI/harness tests (today: source-string checks
   only — no test taps a button, sends, stops, queues, or draws).

## 7. Test-suite findings
1. `run-tests.sh` masks board-audit failure (see §0) — baseline banner
   cannot be trusted until fixed.
2. Failing: `selection cursor icon`, `extra-tools order`
   (board-audit-test.py, 36/38) — pre-existing, unrelated to Assist,
   but they are part of the Rule-No.1 baseline.
3. Assist coverage is static string matching (12 checks) + touch-routing
   geometry simulation (42). No behavioural test exists for send/stop/
   queue/picker/settings/keys/chats/log/attach/mic/draw parsing
   end-to-end; `Model.parseDraw` and `AiClient` have no direct tests.

*Unverified (needs device/live web): actual pixels vs freeze, keyboard
behaviour, Worker honouring model settings, provider web-search/tool
shapes live, speech recogniser quality, TalkBack order.*
