# Design diff — native vs frozen reference (2026-12-25, Phase 0/5 shell pass)

Method: freeze geometry **measured from the reference PNGs** (board 390×844;
tools/picker 780×1688 = 390×844 @2x), native spec-rendered at exactly
390×844 by `render-diff.py` → `screenshots/native-{board,tools,picker}-390.png`
+ `diff-*-390.png` heatmaps, with pixel-diff metrics. VM has **no emulator**,
so this is a spec render mirroring Java layout constants, **not a device
screenshot — not "exact" until the owner checks on phone** (Phase 1 design was
rejected as not exact; this pass fixes the measured shell geometry).

## Freeze geometry measured (390×844) vs old native → now
| Element | Freeze | Old native | Now |
|---|---|---|---|
| Top cards | 32×32 at (12,12)/(346,12), r≈8 | 42×42 at top margin 40 | 32 visual in 44 touch cell, margin 12 ✓ |
| Stars centre | (321,28), orange only | (305,61) | (321,28) ✓ |
| Toolbar | x8–382, y790–834 (44 high, bottom 10, r12) | 62 high, bottom 14, side 12 | 44 high, bottom 10, side 8 ✓ |
| Tool cells | 8 cells pitch ≈45.5, selected/more visual 36×36 r9 | full-cell wash 48 high | 36×36 wash in 44 cell ✓ |
| Undo/redo centres | (322,763)/(358,763) | y≈730 | (322,763)/(358,763) ✓ |
| Tools card | x128–376 (248, right 14), y270–786, row pitch 46 | bottom margin 84 (25 too high), rows 44 | bottom 58, rows 46, height 511 → top 275 (≈5 off: heading heights) |
| Main/library menus | below top card | top 90 | top 52 (card bottom 44 + 8) |
| Picker/composer/shelf | card y112–671, composer 683–786, shelf 794–835, margins 14 | (AssistPanel) | rendered for diff; AssistPanel-owned |

## Pixel diff (spec render vs freeze, mean abs diff / % pixels >24)
| Screen | Overall | Regions |
|---|---|---|
| board | 4.69 / 2.82% | top-chrome 2.25/2.15% · welcome 10.97/6.67% · toolbar 5.65/2.64% |
| tools | 7.61 / 4.91% | top-chrome 2.68/1.70% · tools-card 12.93/7.98% · toolbar 11.79/9.88% |
| picker | 12.93 / 11.23% | picker-card 15.26/13.15% · composer 9.30/7.97% · shelf 16.07/16.13% |

Remaining diff is mostly font family/metrics (DejaVu in render, system fonts
on device vs Excalidraw hand font + Inter/Space Grotesk), icon artwork
(hand/pencil-mark approximations), and AssistPanel surfaces. Welcome wordmark
has no purple pencil mark in the render (BoardView-owned).

## Shell work in this pass (MainActivity/IconView/manifest/res only)
- **Mic = native speech**: in-process `SpeechRecognizer` (offline-preferred,
  one online retry on network/language errors, tap again to stop), runtime
  `RECORD_AUDIO` permission, `<queries>` for recogniser visibility, system
  recogniser UI only as fallback. Spoken text is now **sent** like a typed
  message (before: echoed as "You" and never sent). Recogniser stopped on
  pause, destroyed on destroy.
- **Deep link**: `studylab://board[/assist|/library|/menu|/tools]` with
  `?tool=hand|select|pencil|eraser|rect|arrow|text&theme=dark|light&text=…`.
  Text lands on the board — a link never auto-sends to AI (no surprise spend).
- **Share-in**: `ACTION_SEND` text/plain (→ board text), image/* (→ inserted,
  downsampled), application/json (→ opens board, Undo restores previous);
  `ACTION_VIEW` for `.excalidraw`/JSON files. Share-out unchanged (Exporter),
  failures now toast instead of failing silently. Export SVG uses
  `Exporter.shareSvg`.
- **Accessibility**: human labels on every chrome control ("AI Assist",
  "Selection tool", …), focusable cells, selected state on tools, menu rows
  labelled (+badge), scrim "Close menu", icons hidden from a11y (parent cell
  speaks, no double-read), undo/redo disabled state, 44dp touch cells around
  32dp visuals, toolbar cells ≈45×44, menu rows 46.
- **Icon**: adaptive icon (`mipmap-anydpi-v26`, foreground pencil-X + orange
  stars in safe zone, monochrome themed variant, round icon) + full-bleed
  legacy vector (old icon had transparent corners). Owner confirmation of
  icon art still pending per DESIGN-FREEZE §4.
- **Version/signing prep**: manifest `versionCode 1 / versionName 1.0.0`
  (verified in built APK badging; manifest wins over build-apk.sh aapt2
  flags), min 23 / target 35, app label from strings, theme with light
  status/nav bars (switched programmatically for dark theme), backup rules
  excluding `secure_keys.xml` (cloud + device transfer), cleartext traffic
  off (all provider endpoints HTTPS), mic/touchscreen `required=false`.
  **Release still needs**: owner's release keystore (outside repo, never
  committed) instead of `debug.keystore` (current signer CN=StudyLab Debug),
  version bump per release, `apksigner verify --print-certs` on the release
  APK. build-apk.sh is outside this pass's edit scope.
- **Performance**: scene save debounced 400ms + flush on pause (was full JSON
  serialise per change event), image insert/restore downsampled to 2048px +
  streams closed + PNG write off UI thread, 12MB cap on opened files,
  IconView reuses one Path (no onDraw allocation) and skips redundant
  invalidates, selected-wash drawable cached, undo/redo alpha only on change.
- Theme toggle + Reset canvas were unreachable (dead code) → main-menu rows;
  theme toggle now preserves an open Assist panel and updates system bars.
  Corrupt saved scene no longer crashes startup.

## E2E / regression (Rule No. 1)
- Before: ProviderRouter 109/109, Model 174/174. After (suites expanded by
  parallel phases meanwhile): **ProviderRouter 220/220, Model 301/301 — ALL
  PASS**. One transient ModelTest failure mid-pass was a parallel agent's
  in-flight edit, green on re-run.
- Full `build-apk.sh`: **APK builds** (146K, sha256 5d4ad004…), no-WebView
  guard passes, `apksigner verify` OK (debug cert), aapt2 badging/xmltree
  confirm version, permissions, deep-link/SEND/VIEW intent filters in the APK.
- No emulator/device in VM: mic, deep link, share-in, TalkBack and exact
  on-device pixels are **not yet device-verified** — owner phone check is
  the final word. Nothing pushed.

## Integration pass (MainActivity wiring, 2026-12-25)
MainActivity (458→~1070 lines) now wires the new BoardView/LibraryStore/
BoardStore/Exporter APIs, exact frozen chrome preserved (top cards, stars,
toolbar, undo/redo unchanged); additions use the same overlay-card language:
- Welcome Open→file picker (scene/library/chats dispatch by
  `Exporter.detectKind`), Help→offline-tools dialog.
- Menus: main (Open/Save/Export/Library/Chats/Find/Select-all/Zoom-fit/
  Preferences/Theme/Reset/Help), Preferences (grid, snap-to-objects,
  snap-to-grid, lasso, zen, view, angle-snap, dark — all persisted),
  tools (+lasso row, card 46 taller), selection/properties (group/ungroup,
  lock/unlock-all, flip H/V, align ×6, distribute ×2, layer order, rotate).
- Zen hides all chrome (small ✕ exit, Back exits); view mode dims/disables
  toolbar + badge tap-to-exit; board stays pan/zoom-only (BoardView-enforced).
- Library: `tiles()`/`searchTiles()` 3-col grid with live TilePreview
  rendering of `previewEls`, search field, category chips with counts,
  tap=insertInto+select, long-press=insert/rename/duplicate/export-item/
  delete (builtins: duplicate-to-mine), save-selected (named, multi-element),
  import (any kind), export/share + save-to-device.
- BoardStore chats & boards: list/switch/new/rename/delete (tombstoned),
  per-chat drawing saved/restored on switch, user+AI messages mirrored,
  library `drainChanges()` notice injected into AI system prompt,
  export/import chats merge. AssistPanel keeps its own ChatStore UI;
  switching a BoardStore chat does not re-point AssistPanel's active chat
  (no such API) — known gap.
- Exporter: options menu (PNG scale 1/2/3, padding 0/20/40, transparent,
  embed images, background theme/white/dark; persisted), share
  PNG/SVG/scene/JSON/library/chats, SAF save-to-device for PNG/SVG/scene.
- Find on board (match select + camera jump + next/prev card), reset
  canvas/zoom/preferences, theme toggle (preserves Assist + zen/view),
  zoom pill bottom-left (−/%/+, tap % = fit/selection/50–400%/reset).
  Zoom pill + lasso row are new chrome vs freeze: board diff 4.69→5.01,
  tools 7.61→9.62 (spec render updated to match; picker unchanged).
- Properties panel full: stroke/background swatches, width, solid/dashed,
  sloppiness (roughness), opacity (alpha in stroke/fill colour — no El
  opacity field), font size, arrange/align/distribute/order/rotate/edit/
  duplicate/save-to-library/delete; no selection = defaults for new
  elements (persisted). No fill-style (hachure) or font-family/align:
  Model.El has no such fields — gap, not faked.
- Deep links extended: /chats /export /preferences /find /properties,
  ?tool=laser|bucket. Overlay re-renders preserve scroll position.
- Spec renders added: screenshots/native-{library,properties}-390.png
  (no freeze counterpart; geometry mirrors Java constants, not device shots).
- Regression: ProviderRouter 220/220, Model 301/301 before and after;
  build-apk.sh OK, no-WebView guard passes. No emulator: on-device
  verification still pending owner phone check.
