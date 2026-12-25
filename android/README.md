# Study Lab Board — standalone native Android

Owner strict rule (2026-12-25): full standalone app, **no website
rendering / no WebView**, design exactly same, work/functionality
exactly same, offline drawing/everything without internet and without
AI; AI only needs internet.

- Pure native Android (Java, framework Views + custom Canvas).
  No Capacitor, no Cordova, no WebView, no bundled website.
  `build-apk.sh` fails the build if any website-rendering reference
  appears in source/manifest.
- Current Capacitor APK in `../studylab-android/` stays untouched and
  working until this native build matches it (Rule No. 1 regression).
- Design reference frozen in `design-freeze/` (board, tools menu,
  model picker at 390px). Plan: `PLAN.md`. Every-tool offline checks:
  `OFFLINE-CHECKLIST.md`.
- AI routes separate, no silent fallback: Meta Direct = your key
  (`api.meta.ai`), Meta via Cloudflare = server key (Worker),
  Gemini/Claude/OpenAI = your key direct. Direct without key errors
  "Add API key in Model settings" — never falls back to Cloudflare.
- Keys: AES-256-GCM, AndroidKeyStore wrapping key, ciphertext only.
- Offline: board canvas/tools/library/text-to-diagram/Mermaid/
  storage/export/share all work with no internet.

## Build (offline, no Gradle network)
```bash
./build-apk.sh        # aapt2 + javac + d8 + apksigner -> app-debug.apk
bash tests/run-tests.sh
```
Package `in.neotech.studylab.board.nativeapp` (side-by-side with the
current APK for comparison), minSdk 23, targetSdk 35, label
"Study Lab Board", deep link `studylab://board`.
