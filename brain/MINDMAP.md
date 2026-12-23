# MINDMAP: reach anything in 30 seconds

Visual top layer only. Detail lives in [INDEX.md](INDEX.md) (file/function),
[TUNING.md](TUNING.md) (current state), [CHANGELOG.md](CHANGELOG.md) (history),
[../AGENTS.md](../AGENTS.md) (rules). Read this, jump, read only those files.

```text
neotech (develop = live, Cloudflare Pages)
├─ public/study/        THE APP — plain JS/CSS, hash routes #/…
│  ├─ index.html        shell + script load order + cache tags ?v=
│  ├─ app.js            router, header/dial, rail, reader, search
│  ├─ roles.js          workspaces/sections/cards      overview.js  role home
│  ├─ tokens.css        ALL colours/fonts/radii (only hex) + themes
│  ├─ admin.js/.css     #/admin/* (markup generated here, no admin HTML)
│  ├─ account.js        profile menu (board entry: small "a" icon)
│  ├─ assist.js/.css    Neoco AI + AI Assist (slash modes, mm memory UI)
│  ├─ agentcore.js      AI tool-tag loop   assistlib.js  md/search/cites
│  ├─ boardpage.js/.css #/board shell + Assist sheet (exact Excalidraw)
│  ├─ board/            lazy React island bundle (Excalidraw, fonts inlined)
│  ├─ boarddsl.js       diagram DSL → elements (both grammars, kinds/layouts, lesson-spec strip, summarizeScene)
│  ├─ editor.js         #/code      sheet.js    #/sheet (DSA)
│  ├─ lab.js            #/lab #/labx-lab   hld-lab.js  #/hld-lab/*
│  ├─ sqllab-page.js    #/sql-lab   solve.js    #/backend #/repo
│  └─ ⛔ GENERATED: content*.js c/ packs/ assets/ (never hand-edit)
├─ functions/api/       Cloudflare backend (auth, tutor.js AI, lab proxy)
├─ lib/                 shared server helpers (access, providers, dbstats)
├─ tutor-server/        AI brain: tutor.mjs packs/steering/playbooks/slash/hooks/verifier/memory, evals
│  └─ ≡ public/lab-deploy/tutor.mjs  (byte-identical copy, or deploy fails)
├─ lab-server/          AWS Lambda: DevOps sandbox + code runner
├─ scripts/             importers/builders (generate content), retag.mjs
│  └─ test/             check.mjs (CI) · prepush.mjs (run before EVERY push)
└─ brain/               docs: this map, INDEX, TUNING, CHANGELOG, specs/
   └─ specs/ai-agent/   AI programme: requirements/design/tasks (phases 0–7)
```

## Route → file (phone-first check: 443/375/320 + 1440, light/dark/AMOLED)

| Route | File(s) |
|---|---|
| `#/mode/<role>/*` paths, dial, navbar | `app.js`, `roles.js`, `navphone.css`, `pathsdial.js` |
| Lesson reader | `app.js` renderReader, `learn.js`, `lesson.css`, `calm.css` |
| `#/admin/*` | `admin.js`, `admin.css` (contextual navbar in `navphone.css`) |
| `#/code`, `#/sheet`, `#/dsa-practice` | `editor.js`/`ide.css`, `sheet.js`/`sheet.css` |
| `#/lab` `#/labx-lab` `#/sql-lab` `#/hld-lab/*` `#/lld-lab` `#/backend` `#/repo` | `lab.js`, `sqllab-page.js`, `hld-lab.js`, `solve.js` |
| `#/board` Excalidraw + Assist teacher | `boardpage.js/.css`, `board/` bundle, `boarddsl.js` |
| `#/animave` admin Neoco workspace | `animave*` + `brain/animave/PLAN.md` |
| `#/notes` `#/me` routine | `notes.js`, `mine.js`, `routine.js` |

## AI: one harness, two personas (shared backend)

```text
Neoco AI  = whole-website teacher/guide        ┐
AI Assist = teacher in editor/DSA/labs/board   ┘ same Kiro-style harness
  assist.js (UI, stars-only, slash menu/chip, What-I-remember) → agentcore.js
  boardpage.js (sheet slash bar, memory bar, citation strip, deep Check)
  → functions/api/tutor.js (auth/quota/Gemini/fallback, x-tutor-slash/-context)
  → tutor-server/tutor.mjs (PACKS router + ALWAYS_CORE/PLAYBOOKS/SLASH_MODES
    steering tiers, HOOKS gates, verifyLesson, LESSON_SPEC, memoryBlock)
  memory: studylab:aiAssist mm sub-key (≤60 items, ≤4 lines/turn, 900-char cap;
    write path NOT wired yet — see TUNING audit)
  evals: eval-assist.mjs (251) · pack-evals.mjs --strict (1218) · DSL tests (10)
  docs: KIRO-HARNESS.md (harness contract + every Excalidraw tool §5.1) ·
        architecture/11-ai-tutor.md §25 · features/ai-assist.md §26 · specs/
```
Assist scope is backend-enforced (`surface: editor|dsa|lab|board`);
Neoco has no board/draw tools. Credits-out → Gemini fallback
(`GEMINI_API_KEY` Cloudflare secret; never paste keys in chat).

## Change → do this

| Task | Start | Then |
|---|---|---|
| Any JS/CSS edit | edit file | retag `?v=` hash in `index.html`, prepush |
| Colour/font/spacing | `tokens.css` only | check light/dark/AMOLED |
| AI prompt/tool/pack | `tutor-server/tutor.mjs` | sync `public/lab-deploy/tutor.mjs`, evals |
| Board UI/tool | `boardpage.*` (shell) / `board/` (island) | tool checklist, 443+1440 |
| Content | `scripts/` importer, re-run | never edit generated output |
| Docs/state | `brain/TUNING.md` + `CHANGELOG.md` same commit | INDEX if files moved |

## ⛔ Do not touch / break

- Generated: `public/study/content*.js`, `c/`, `packs/`, `assets/`, `scripts/content/`
- `localStorage` keys `studylab:*` — never rename/reshape (saved progress)
- IDs, `data-*`, form names, routes — preserve unless fixing consistently
- No frameworks in Study Lab (sole exception: isolated Excalidraw React island)
- No inline `style=`/handlers; icons via Lucide sprite `<use href="#i-…">`
- Commit specific paths only, never `git add -A` (repo ≈2.7 GB)
- Push = deploy: run `node scripts/test/prepush.mjs <changed files>` first,
  bundle chunks before shell/`index.html` last for board pushes
