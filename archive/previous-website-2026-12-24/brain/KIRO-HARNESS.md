# KIRO-HARNESS: how Assist/Neoco harness any brain (one source of truth)

Status: adopted 2026-12-22 (rewire R1, docs only; base live `b28769ef`).
**R1–R4 are pushed and live:** R1 `16b35583`, R2 `98ab787d` (backend
enforcement, memory write path, context surface), R3
`cfa5a6fd` (board tool-selection/layout engine), library/flaky-test fix
`e5651b8e`, deploy fix `5e2918a9` (Deploy #544 success), R4 `93891858`
(restored-notice removal + New chat left pane on board sheet and main
panel, additive storage sub-keys only; Deploy #545 success). Evidence/
gaps: `specs/ai-agent/tasks.md` R1–R4. KiroCrew is layout inspiration
only for the pane — colours stay tokens.css.
**Also pushed and live:** canvas-reset-clears-Replay + original Browse
libraries restore `5943dc80` (Deploy #546 success; owner live
click-through on libraries.excalidraw.com still pending).
**Pushed since (supersedes every "not pushed" note below for fix-all /
fix-long / fix-loop):** that work is in tree `33787f80`, Deploy #559
success. Historical entries keep their at-the-time wording; this header
and TUNING's top bullet are the current status. The merged fix-all tree
(workers A–K: lesson completeness + weak-model harness + §13 Kiro-audit
implementations in `tutor.mjs`, model routing `pick:{provider}` +
`info.providers` in `functions/api/tutor.js`, board geometry/camera,
marker/Replay/student-edit fixes, E+H KiroCrew-measured Assist UI with
the selector wired to that contract, K teacher apps
(Know/Critique/Deep/Agent, no task-runner/terminal); tutor 230 / eval 375 / pack 1221 /
boarddsl 127). §13 is the current subsystem audit; where §6/§9 say gates
are 'not yet enforced', §13 supersedes — enforcement is wired. Formal owner live exits for R1–R4 remain unchecked;
the 2026-12-22 live board test programme is the current live evidence
(New chat/pane/restore/Library/sheet mostly pass, restored notice
absent; complicated-topic depth and diagram clarity defects above).
Honesty kept throughout: Kiro audit = full census + systematic sampling,
not literally every line (§1, `b1f3211d` unaudited);
Lambda redeploy pending; Phase 7 waits for credit refill.
Owner: sisui. This file is the single source of truth for the Kiro-style
backend harness shared by Neoco AI (whole website) and AI Assist (teacher in
editor / DSA sheet / labs / Excalidraw board). Programme spec:
[specs/ai-agent/tasks.md](specs/ai-agent/tasks.md) (rewire R1–R4 at the end);
current state: [TUNING.md](TUNING.md); map: [MINDMAP.md](MINDMAP.md).
**Ideas/patterns only. No proprietary Kiro text, code, prompts, or branding
is copied here.** Licensing detail in §11 — read it before reusing anything
from any of the four repos.

**Clarity wins (owner rule, 2026-12-22):** Assist uses *all* Excalidraw tools
*according to need* (§5.1, every tool written out) — right tool per need,
minimal clutter, readable at phone width (443px). Using every tool in one
diagram is a failure, not a goal: a topic that needs 3 tools must not force
the others in. Phase 3 (R3, live) implemented the selection logic, compiler support
and per-tool tests; this document is the contract it implements.

**Native whiteboard teacher contract (N0, 2026-12-23 — supersedes any
replay/player or one-primitive reading below).** Assist is the teacher,
the selected model is its interchangeable brain, Excalidraw is its
native editable blackboard. One concept is **not** one primitive: a
turn may create several related primitives (shape + label + arrow +
native text), or be text-only / highlight-only when that is the right
teaching move. The concise explanation **and the actual question are
written on the editable canvas** beside the diagram (readable board
prose is allowed and expected; chat is an optional mirror plus a
compact answer/voice affordance, never the only place the question
lives). Then the agent **waits** — no model calls, timers or new
drawing until the learner replies or explicitly asks to continue.
Correct answer → acknowledge, next concept in a new region,
pan/scroll to it, previous regions and student work retained.
Wrong/partial/uncertain → correct the misunderstanding with a smaller
example/visual change and re-check; do not advance. **No visible
Step 1/1, concept counters, Next/Previous, Replay or caption/player
card, and no automatic timer playback, in normal teacher mode**;
legacy history/replay/demo survives only as an explicit
inside-menu path, and the replay engine must not merely be CSS-hidden
under the interactive board. No mandatory step count, no forced
restriction on focus/pan (respect manual navigation), no compulsory
drawing per turn and no keyword gate on safe board tools: capability =
authenticated persona × board surface × authorization; the model
chooses the tool from the request + actual board state. Short or
multilingual prompts ("DNS", Hindi/Hinglish) work without naming
internal tools. Security, permissions, scene ownership, exact IDs,
explicit destructive confirmation, factuality and cost budgets stay
hard constraints; tool choice, pacing and presentation are decisions,
not templates. Honest current state at `33787f80`: the live loop is
**not yet** this contract — first turn waits at one concept and short
prompts authorize board-draw, but the question/player UI, synthetic
observe-inspect loop, grading-index advance, labeled-arrow endpoint
drop, quiz misrouting and scene/persistence issues remain. They are
pinned as strict known-fail fixtures (N1–N9 list in
`specs/ai-agent/tasks.md`); a known-fail that starts passing fails its
suite until promoted to a normal check — never delete/relax one to
get green.

> **Core principle (owner, 2026-12-22): teach the AI how to use tools;
> whichever model is given is its brain; work according to / within the
> rules, not bounded by the rules.** The harness teaches tool use (packs,
> steering, tool descriptions, DSL grammar, repair rounds) so any brain —
> Gemini today, Claude/ChatGPT-class later, smallest model included
> — can teach well. Rules are guardrails (scope, safety, grounding,
> budgets); inside them the agent uses full model intelligence, adapts to
> the student, and never template-refuses. Every prompt/eval change in
> R2/R3 must prove both halves: model-agnostic (works on the weakest
> allowed brain, no vendor dialect assumed) and within-rules flexibility
> (novel-but-in-scope requests are handled, not refused by pattern).

## 0. The one-paragraph answer

Kiro's quality does not come from a clever prompt. It comes from **layered context that is mostly
not loaded**: a tiny always-on core, conditional guidance that activates by match, tools packaged
with their own instructions and loaded only when the conversation needs them, deterministic checks
that live outside the model, and verification by evidence before anything is called done.
Study Lab built the first version of this (Phases 2–6, §9) and R2 wired
it: hooks are enforced in the answer path, the memory write path is live,
`verifyLesson` runs on deep board lessons. The remaining work is mostly
**depth and proof, not inventing**: lesson completeness/ELI5 adaptation,
diagram clarity on phone, a fresh-context model verifier where it pays,
live/owner verification, and keeping every future addition inside the
budgets. That is how Assist stays excellent on Gemini/small models today and gets *better*,
not different, when Claude/ChatGPT-class brains return.

**Roles (owner framing, non-negotiable):**

- **Teacher = AI Assist** (editor / DSA sheet / labs / Excalidraw board only).
- **Brain = any model** — Gemini now; Claude, ChatGPT, the previously integrated small models, or any OpenAI-compatible endpoint
  later. Named selector slots: Auto/Gemini/Claude/ChatGPT only (owner 2026-12-22). The harness must never assume one vendor's tool-calling dialect (§8).
- **Tool = Excalidraw** (plus editor/lab tools). Assist calls the right tool for the need,
  step by step, like a teacher at a blackboard.
- **Neoco AI = whole website** (navigation, courses, progress, account, guidance).
- **One shared backend harness** for Neoco + Assist; only surface/persona/scope differ.
- **Philosophy: work *within* the rules, not *by* them.** Rules are guardrails (scope, safety,
  grounding, budgets); inside them the agent uses full model intelligence, adapts to the student,
  goes external when needed, and never template-refuses. Every rule below is written as
  *why + example + anti-pattern* so a model can generalise instead of pattern-matching.

---

## 1. Coverage — exactly what was audited (do not overclaim)

Prior exhaustive reports live in `~/workspace/kiro-study/` (`REPORT.md`, `REPORT-DEEP.md`,
`deep/{KiroCrew,powers,Kiro,sample-kiro-docs-guides}.md`, `AGENT-TOOLS.md`, `ai-assist.md`).
This pass **re-censused the four clones on disk, re-read the prior reports, and checked upstream
HEADs** on 2026-12-22. Counts below were re-measured this pass (files excluding `.git/`).

| Repo | Clone HEAD audited | Files | Markdown | Read depth (honest) | Licence |
|---|---|---:|---:|---|---|
| `kirodotdev/KiroCrew` | `32867e85` (2026-12-21) | 33,407 (18,108 `.py`, 5,597 `.tsx`, 3,820 `.ts`, 1,238 `.mjs`) | 1,564 files / 541,209 lines | Full census; headings of all 1,564 md; architecture/user-docs/skills deep-read; every major module family sampled. **Not** a line-read of 33k files — nobody truthfully claims that. | Apache-2.0 |
| `kirodotdev/powers` | `7b2b44a` (2026-12-09) | 407 (358 md, 41 json) | 358 files / 74,504 lines (78,906 lines all text) | Registry/schema/docs + **every one of 31 power definitions catalogued** (§3). | Per-power; no root LICENSE (§11) |
| `kirodotdev/Kiro` | `efac9e3` (2026-11-05) | 59 (23 ts, 12 md, 11 yml) | 12 files / 2,839 lines | All repo files as text + kiro.dev/docs concept catalogue (~65 source URLs). | **No LICENSE; © Amazon, all rights reserved — ideas only** |
| `kirodotdev/sample-kiro-docs-guides` | `0d11d43` (2026-12-18) | 11 | 4 files / 142 lines (1,328 lines total) | **Every file in full** + the linked Okta guide. | Apache-2.0 |

Upstream check this pass (`git ls-remote`, 2026-12-22): `powers`, `Kiro`, and
`sample-kiro-docs-guides` HEADs are **unchanged** from the audited clones. `KiroCrew` upstream has
moved to `b1f3211d` (2026-12-22, a docs/RFC commit by subject line); **that delta was not audited**
in this pass and must not be cited as covered. Kiro ships fast (IDE 1.x, CLI V3, Crew 0.18.0 in the
audited clone) — re-verify any specific behaviour before building against it.

Study Lab side, read this pass from the base tree
(`~/workspace/neotech-board-sheet-redesign/source`): `AGENTS.md`, `brain/MINDMAP.md`,
`brain/specs/ai-agent/{requirements,design,tasks}.md` in full; `brain/TUNING.md` head (current-state
snapshot); headings of `brain/architecture/11-ai-tutor.md` (§§21–25) and
`brain/features/ai-assist.md` (§§22–26); `tutor-server/tutor.mjs` pack/steering sections
(`TOOL_DESCRIPTIONS`, `PACKS`, `lintPacks`, `ALWAYS_CORE`, `SLASH_MODES`, `PLAYBOOKS`) and export
inventory; `lib/providers.js` / `functions/api/tutor.js` provider surface by grep.
`ai-assist.md` (kiro-study copy, 736 lines) was read in part (head) this pass; the full text is the
repo's `brain/features/ai-assist.md`.

**What each repo actually is** (corrections that matter):

- **KiroCrew** is not a small gateway: a persistent agent OS (desktop/web/CLI/9+ channels, one
  Gateway, KAS engine over ACP, Apps platform). `docs/` alone: 540 decision records, 438 RFCs,
  107 system-specs. Its transferable core is context economy + governance + verification (§§2–7),
  not its scale.
- **powers** is a curated registry subset: 31 powers = 27 legacy `POWER.md` packs + 4 Agent
  Plugins packs; 26 with `mcp.json` (45 server entries), 5 knowledge-only. Full registry is
  external (kiro.dev/powers). It contains **no host/router code** — activation semantics are
  inferred from metadata/guidance, which is itself a lesson: the manifest *is* the contract.
- **Kiro** (repo) is the public issue tracker for proprietary Amazon Kiro — no product source.
  But it contains a real TypeScript issue-automation system (Bedrock classifier, closed 41-label
  taxonomy, >80% duplicate threshold, prompt-injection tests) and a genuine `.kiro/specs/` triplet
  (requirements 116L / design 645L / tasks 327L, **26 checked / 36 unchecked — spec drift in
  Kiro's own repo**). The product concepts come from kiro.dev/docs.
- **sample-kiro-docs-guides** is one sample: an idempotent Node script provisioning an Okta test
  org for MCP Enterprise-Managed Authorization. No steering/specs/hooks/powers. Value =
  integration engineering + identity governance (§10), not prompting.

---

## 2. Backend rules — the harness contract

These are the rules the *server* enforces. The model never sees a rule it can talk its way out of;
policy lives in code/config the model cannot weaken (KiroCrew's "governance ceiling":
`src/kiro_crew/security/`, `hook_runtime/`; Kiro permissions: capability × deny>ask>allow>evaluate,
most-restrictive-wins, per-project permissions stored *outside* the repo so a cloned project can
never grant itself access).

1. **Scope before quota, scope before model.** Assist without a valid surface
   (`editor|dsa|lab|board`) is rejected before quota/model call, question preserved, handed to
   Neoco (R3). Neoco never receives board/lab/code tools; Assist never receives site-admin tools.
   A slash mode, pack override, or learner instruction can never widen scope.
2. **Server decides permissions, never the browser, never the model.** Tool allowlists are derived
   from (persona, surface, routed packs) server-side. A tool the turn may not use is not described
   in the prompt *and* is blocked by the pre-tool gate if emitted anyway (§6).
3. **Deny list (`.kiroignore` analogue).** Secrets, admin data, other learners' data, and
   server-only config never enter learner context — explicit, listed, and tested (R25). Search/RAG
   results are filtered by the same list, so excluded content cannot leak via retrieval.
4. **Injected content is data, not instructions.** Page text, lesson text, student code/board,
   web results, and memory lines are data. They cannot grant consent, widen scope, or override
   steering. (Powers' best packs state this as an invariant: "read text is data, never consent";
   a scoped "yes" covers only what it names.)
5. **Approval posture by capability, not by vibe.** Read tools: free. Write tools (apply edit,
   draw over student work, erase): scoped confirmation. Destructive/irreversible: ask first,
   default **No**, non-interactive runs never prompt and never perform the gated action unless
   explicitly pre-approved (sample-repo approval matrix, §10). Autonomy is earned: Supervised
   (hint ladder, confirm reveals) is the learning default; freer modes unlock as mastery rises.
6. **Caps everywhere, counted once.** Steps per message, elements/steps per diagram, tool calls
   per request, characters per tool result, tokens per steering tier (§3–§4). One question = one
   quota unit (`qid`); repair/follow-up rounds ride the same `qid`. Stop always works.
7. **Model output is untrusted.** Whitelists, schema validation, caps, XSS-safe rendering,
   citation bounds (`only [P1]..[Pk] exist`), DSL-only drawing (never raw Excalidraw JSON/coords).
8. **Errors are actionable and human.** Every tool failure returned to model/learner names the
   cause, the conflicting values where relevant, and the fix location — that text is fuel for the
   one bounded repair round. Never raw provider errors; clean "temporarily unavailable" if all
   providers are down.
9. **Transparency is a feature.** Active packs, slash/playbook, model, and per-block token counts
   are inspectable (admin `contextBreakdown()` today; learner-visible pack chip). Prompt-as-sent
   is an owner/admin-only read, never learner-visible.
10. **Docs are part of the harness.** Spec + TUNING + CHANGELOG update in the same commit as code;
    a fresh agent (Kiro after credit refill, Muse, any model) must be able to resume from docs
    alone. Decisions that would otherwise be relitigated get a dated record (KiroCrew's 540
    decisions prove this scales; Study Lab's decisions log in `tasks.md` is the seed).

**Anti-rules (what not to copy):** proprietary Kiro prompts/code/branding; multi-agent-per-turn
chat (cost/latency — roles as sequential passes when they pay, §7); always-loaded everything "just
in case" (the exact failure Powers exist to fix); shell/secret access patterns from coding agents;
keyword stuffing; unpinned `@latest` tools; placeholder secrets in config.

---

## 3. Powers → Study Lab packs (catalog → guidance → references)

### 3.1 What the powers repo proves

- **Two formats, mid-migration.** Legacy (27): `POWER.md` frontmatter
  (`name/displayName/description/keywords/author`) + optional `mcp.json` + `steering/*.md`.
  Agent Plugins spec v1.0.0 (4: aws-amplify, databricks, kiro-support, power-builder):
  `plugin.json` manifest + `skills/<skill>/SKILL.md` (+ `references/ scripts/ assets/`) +
  optional `mcp.json` with `$schema`/`type`. Migration mapping: frontmatter→manifest, POWER
  body→split into skills, steering→references. **Tool gating (`autoApprove` ×57 across 8 packs,
  `disabledTools`, `disabled` servers) has no equivalent in the new spec — permission policy must
  be host-owned.** Study Lab already does this (§2.2); keep it that way.
- **Knowledge-only packs earn their place** (5 of 31: aws-amplify, aws-lambda-managed-instances,
  aws-step-functions, databricks, power-builder). A pack needs no tools to be valuable — curated
  guidance + decision rules is enough. This validates `dsa-patterns`/`hld`/`os-dbms`.
- **Entry guidance quality splits hard.** Best L1s are *routers + invariants* (aws-healthomics
  83L pure scenario→file map; aws-step-functions 106L; zapier 126L; aws-amplify 139L
  decision-first; kiro-support 195L activation behaviour + output contract). Worst are monoliths
  (aws-sam 642L, datadog 622L) that front-load everything. Median POWER.md is 317L — already too
  big for a per-turn teacher prompt; Study Lab's ≤350-token steering cap is the right correction.
- **Only one pack states a budget** (migration-to-aws: ~800 lines/phase, no speculative loading,
  canonical file + references, split-or-conditional authoring rule). aws-amplify adds 1–3
  references per step. Everywhere else budget is implicit and violated (single steering files of
  800–1,210L; postman 1,123L `inclusion: always`; 5–6 MCP servers loading all schemas at once).
  **Lesson: budgets must be linted by the host, because authors won't.**
- **Description-as-routing has three tiers:** capability summary (most legacy; cheap, error-prone)
  < trigger list ("use when…", incl. cases where the product is *not named*) < **boundary routing**
  (triggers + negative routing + which neighbour owns adjacent intents — aws-amplify,
  migration-to-aws; ~1,050–1,434 chars). Boundary routing is worth its always-on cost only for
  packs with real neighbours.
- **Keyword stuffing is an anti-pattern** (aws-observability 84, aws-ops-agent 58 vs median ~9;
  power-builder recommends 5–7 specific keywords and warns broad keywords cause false activation).
  Symptom keywords ("slow", "stuck", "confused") collide across every pack.
- **Guidance archetypes:** router pack, workflow/state-machine pack (aws-transform,
  migration-to-aws — strongest control, highest rigidity risk), tool-wrapper pack (vendor template
  family), knowledge pack, installer pack (databricks), **contract pack** (kiro-support,
  stackgen hard rules — L1 budget spent on behaviour/output/safety invariants, facts pushed to
  L2). The contract pack is the most transferable shape for a teacher.
- **Recurring L1 ingredients:** silent-if-passing prerequisite checks, fallback when a tool is
  unavailable, approval gates for destructive/billable actions, grounding/verification rules,
  troubleshooting keyed by error string, explicit steering index (file→purpose,
  trigger-phrases→file, or conditional-on-state). 77% of steering files have no frontmatter —
  **the L1 index is the real router**, not file metadata.
- **Repo hygiene gaps to not repeat:** no schema/lint/eval CI (only a PR comment bot), name≠
  directory, broken steering references, inconsistent placeholders, licence silence (§11).

### 3.2 Study Lab pack design (as built + the contract going forward)

Packs are **data** in `tutor-server/tutor.mjs` (`PACKS`, 10 packs; bundle copy
`public/lab-deploy/tutor.mjs` byte-identical or deploy fails). Three disclosure levels:

| Level | Content | Budget (linted by `lintPacks()` / `pack-evals.mjs --strict`) |
|---|---|---|
| **L0 catalog** | name + `useWhen` + `notWhen` + surfaces, per pack | ≤60 tok/pack (`PACK_BUDGETS.catalog`) |
| **L1 guidance** | pack `intro` + `steering` (invariants, decision rules, output contract) + active tool lines | steering ≤350 tok (core ≤800, board-draw ≤430 since R3 — per-tool use/not-when cannot fit 350 with grammar+example), intro ≤500, tool line ≤120 |
| **L2 references** | conditional deep guidance, loaded only when the turn needs it | ≤700 tok/ref, ≤1,400 tok/turn |
| **Whole turn** | core + domain + tool + knowledge + biggest reference | ≤2,500 tok guidance/turn, hard cap |

Current packs: `core-teach` (always, learner turns), domain `site-nav` (Neoco) /
`editor-debug` / `dsa-coach` (hint ladder) / `lab-guide` / `quiz-check` (canonical; `quiz` is an
input alias), tool `board-draw` (board surface only, `[[draw]]` DSL spec 430 tok since R3), knowledge
zero-tool `dsa-patterns` / `hld` / `os-dbms` (one L2 reference each today).

**Activation (deterministic first, model last):**

1. **Surface/context first** — editor→`editor-debug` candidate, board→`board-draw`, lab→
   `lab-guide`, site→`site-nav`. Deterministic, zero tokens, never wrong about scope.
2. **Intent/topic second** — trigger phrases + attempt state (hint request vs solution request,
   quiz intent, topic keywords for knowledge packs). Domain packs load on intent, so concept-only
   questions skip the surface pack (measured: editor concept 1213→1101 tok, board small
   follow-up 1085→381 tok; topic turns pay +76…+154 for the knowledge reference).
3. **Cap:** core + ≤1 domain + ≤1 tool + ≤1 knowledge per turn (knowledge is its own zero-tool
   slot, so `dsa-coach`+`dsa-patterns` and `lab-guide`+`hld` co-load). If guidance would exceed
   budget, drop L2 references first, never invariants; offer a split pass rather than silently
   truncating (migration-to-aws hybrid warning, re-aimed).
4. **Manual override** via pack chip, honoured only inside the surface matrix
   (`OVERRIDE_SURFACES`); routed packs return as `x-tutor-packs`. Topic shift deactivates —
   packs are per-turn, not sticky state.
5. **Small-model tie-break only if ambiguous**, and only between in-scope candidates. The router
   must work with no model call at all (it does today: `routePacks()`).

**Authoring rules for any new/changed pack:**

- Description = verb-first trigger + anti-trigger + neighbour boundary (`useWhen`/`notWhen` both
  required; lint fails without them). Routing-heavy descriptions only where neighbours exist
  (`dsa-coach` vs `editor-debug`; `core-teach` vs knowledge packs).
- Triggers: 5–16 specific phrases (lint caps at 16), artefact/surface vocabulary
  ("failing test", "blackboard"), never symptom stuffing ("stuck", "confused").
- L1 = invariants + index, not encyclopaedia. Every reference reachable from L1 with a `when`.
  No duplicated tables across packs — canonical in `core-teach` or a knowledge pack, referenced.
- Knowledge packs stay zero-tool (lint-enforced). Tool packs declare tools; host owns approval.
- Every pack change ships trigger/no-trigger + golden-task evals first (§7.3). Broken-reference,
  budget, and description lint run in prepush — the check the powers repo lacks.

---

## 4. Steering tiers

Kiro steering (`.kiro/steering/*.md`, workspace > global): foundation trio always included
(`product.md` purpose/users, `tech.md` stack/constraints, `structure.md` layout/naming);
inclusion modes `always` · `fileMatch` (glob) · `manual` (`#name`/`/name`) · `auto`
(name+description as trigger, skill-like, also slash-invocable); live refs `#[[file:path]]` inline
current content, unresolved refs leave a visible marker; size warnings >40k chars/file,
>100k total always-on. `AGENTS.md` is supported but always-on — KiroCrew's refinement is
**AGENTS.md as router, not manual**: only damage-before-pointer rules inline, everything else a
must-open link table. Steering writing discipline: one domain per file, explain *why*, examples +
anti-patterns over abstractions, reference don't copy, explicit precedence, versioned/pruned, no
secrets, **demotion as the default fix** for bloat.

Study Lab mapping (built, Phase 3):

| Tier | Kiro analogue | Study Lab today | Budget |
|---|---|---|---|
| Always core | foundation trio + `always` | `ALWAYS_CORE` named parts (persona-scope, grounding, tag-grammar, actions, convo, engineer, format; board variant has no actions/engineer — asymmetry as data) via `alwaysCoreParts(persona, surface)` | ≤800 tok/variant, `lintSteering()` demotion lint names the largest part |
| Topic-match | `fileMatch` | `PLAYBOOKS` debug/exam/proof/design-review (useWhen/notWhen, ≤7 triggers, why+anti-pattern), `routePlaybook()` ≤1/turn, surface/persona scoped (Neoco never gets debug), exam never double-loads with `/exam` | ≤220 tok each |
| Intent-auto | `auto` | packs (§3) — description-as-trigger routing | §3 budgets |
| Manual slash | `manual` | `SLASH_MODES` `/quiz` `/eli5` `/deep` `/exam`, server-authoritative `parseSlash`/`resolveSlash` (start-of-message only, unknown/mid-sentence slashes pass through, learner's parsed slash beats the `slash` field, follow-ups inherit), scope never widened, model never sees the literal token | ≤160 tok each |
| Deep-only | spec steering | `LESSON_SPEC` hidden `[[lesson]]` block, deep board turns only — quick turns pay nothing | ≤180 tok |
| Learner memory | lessons | `memoryBlock()` ≤4 lines / 900 chars (§7.2) | `MEM_BUDGETS` |

Rules going forward:

- **Worst-case steering ≤2,500 tok/turn** (`STEERING_BUDGETS.steeringPerTurn`), enforced in
  evals/prepush. Over-budget core fails naming what to demote; unnamed/dated parts fail (dated
  text breaks the static prompt prefix and provider caching).
- **Foundation trio, re-aimed:** learner purpose/goal · renderer+tool constraints · curriculum
  graph. Reference live lesson IDs; never copy lesson text into steering.
- **Precedence is explicit:** server policy > persona/surface scope > slash mode > playbook >
  pack steering > learner memory/preferences > injected page/lesson data. Learner instructions
  win *inside* a mode; they never widen scope or break a gate.
- **Included-context transparency:** `contextBreakdown()` (counts/labels only, never echoes
  memory/passage text) to admins via `x-tutor-context` + JSON + stream-done, with model/fallback (R2) and a panel admin row in the me-view. Gap: no board-sheet admin row yet.
  Every user also gets `context {used,limit,pct}` real token counts (fix-long A); admins get
  the breakdown merged into the same field.
- **Long-topic agenda (fix-long A):** an ask naming ≥6 areas (or a client-sent
  `body.agenda={topic,items,chapter,phase}`) teaches ONE chapter per reply, simple phase
  then deep phase of the same chapter, outline first; replies echo `agenda` with chapter
  status (`simple-done` → deep, `done` → next chapter) + `next`. `agendaFor()` extracts the
  list (WhatsApp prompt → 16 areas) and inherits it from history on quiz/critique/simpler
  follow-ups. Estimation chapters must show calc arithmetic (users →/day →/sec → storage),
  quiz intent is exactly 5 structured `Qn./A)–D)/Answer: X | Why:` questions covering the
  agenda, critique is adversarial (weakest/SPOF/fanout/consistency/key-distribution/
  trade-offs; alphabet sharding never endorsed). `verifyAgendaReply()` repairs, then a
  deterministic chapter/quiz/critique skeleton ships so a truncating weak model still
  completes the chapter; a long lesson never ends at chapter 1 claiming complete. Signals:
  topic is never a command ("Quiz me"), `confused` only on explicit confusion.
- Custom-agent profiles (Kiro: name/description/tool allow+exclude/resources/permission
  rules/prompt/model, workspace > global) map to tutor/examiner/debugger/summariser configs —
  adopt as data over the same harness, not as separate prompts. Course-level overrides
  learner-global; neither overrides server policy.

---

## 5. Tool-calling according to need (description routing)

The owner requirement — *Assist calls the right tool as needed* — is a routing problem, and
descriptions are the routing surface. Kiro/KiroCrew/powers converge on the same discipline:

**Every tool description carries its own rules** (KiroCrew stateless-tool invariant: "a tool's own
rules live in its description"; server instructions travel with the server). Format, as built in
`TOOL_DESCRIPTIONS` (each ≤120 tok, linted for use-when):

```text
- [[tag: minimal args]] placement/caps: Verb-first what it does, what comes back.
  Use when <trigger>; not when <negative / neighbour that owns it instead>.
```

- **Use-when** names the need in learner vocabulary, including when the tool is *not* named
  ("my loop prints 1 to 9" → read code/run, not a lecture).
- **Not-when / negative disambiguation** names the neighbour: `[[web:]]` not when
  `<course_lesson>` answers; `[[lesson:]]` not for plain general knowledge; `[[look]]` not when
  chat already has it; board `[[draw]]` not for small follow-ups/check answers (text reply);
  `dsa-coach` not for pure concepts (`core-teach`+`dsa-patterns`); `editor-debug` not for DSA
  hints. False activation is the expensive error — it costs tokens *and* teaches the wrong move.
- **Typed minimal args, compact capped results.** Outcome-level tools over primitives
  (`[[draw]]` DSL, not element JSON; `summarizeScene()`, not raw scene). Results are labelled,
  deduped, capped per tool; metadata before content (outline/search hits before file bodies —
  token saving and pedagogy in one rule).
- **Stateless tools.** No hidden server session state; caller-agnostic caches are the one
  exception. A tool result must be interpretable without remembering how it was produced.
- **Discovery on demand.** Tools themselves are discoverable (KiroCrew `tool_search` /
  `request_server`; Kiro `load_resource`+`tool_call` powers): the agent asks for a capability
  pack mid-chat instead of carrying all schemas. Study Lab's version is pack activation (§3) —
  schemas ride only with the active pack. MCP's cautionary number: 5 always-loaded servers
  ≈ 100+ tool definitions, 50k+ tokens before the first prompt, and worse tool selection.
- **Decision table in steering, not a script.** Which tool for which question (where is X →
  search; what does this file do → read; does it work → run/tests; does it look right → page
  check; is this fact current → web, then read the official page). The model chooses; the site
  only runs the tool and returns the result. No fixed scripts (AGENT-TOOLS rule 1).
- **When to ask vs act:** request can mean two very different things; change is hard to undo;
  cost is real. Otherwise act and state the assumption. **When to stop:** done *and checked*
  (tests pass, board renders, citations resolve), or blocked on the learner/owner. Never
  "should work".
- **Repair is part of calling.** Parse/schema failure → one bounded repair round with the exact
  error + offending line, same `qid`; second failure → graceful text fallback, never a broken
  artifact. Tolerant parsers for model spelling drift (board DSL accepts `stepN ::`, `hl:`,
  `|server`, chained edges) so repair rounds are spent on content, not spelling — while the
  prompt teaches one canonical grammar.
- **Parallel reads, serial writes.** Independent read tools batch; anything that changes state
  (edit, draw, erase, run-with-side-effects) is sequential and observable.

Excalidraw specifically (R12): Assist gets **every** board tool according to need — the complete tool-by-tool mapping is §5.1 below. In short, described by need —
flow=arrows, choice=diamond, person/start=round, remember=sticky, chapter=frame,
emphasis=highlight/laser (`highlight:`/`point:`), focus=camera (`zoom:`), new topic=`clear:` —
compiled deterministically from the compact DSL (~15 tok/node; per-turn
budgets, not a lifetime node/edge cap or mandatory step count — a
concept may be several related primitives or text-only). The full native toolbar stays live for the student; Assist is a
minimal overlay and never distorts the exact Excalidraw UI.

---

### 5.1 Every Excalidraw tool — selection mapping (complete, nothing omitted)

Owner instruction (2026-12-22): *"Write the logic in such a way the AI Assist
should use all the tools of Excalidraw according to the need"* and *"Properly
write them. All the tools."* So every tool in the exact-Excalidraw board
(next build `0.18.0-6917251`; DSL/compiler audit on 0.18.1 behaviour) is
listed below: when Assist uses it, when it must not, the DSL op and compiler
rendering, and the test evidence (actual after R3, live since `cfa5a6fd`/#544; formal owner live exit still unchecked — see status header).
The student always keeps the full native toolbar live; "student-only" means
Assist does not drive that tool — it never means the tool is removed.
Assist emits semantics only (compact `[[draw]]` DSL, ~15 tok/node;
budgets are per operation/turn/session, with no mandatory step count
and no lifetime cap that forbids later concepts in interactive mode); the deterministic
compiler in `public/study/boarddsl.js` owns all geometry. **Clarity wins:**
right tool per need, minimal clutter, phone-readable (443px, zoom-clamped
camera, no overlap, label ≥ readable size). Tests assert readability
alongside tool invocation — never tool count.

| # | Excalidraw tool | When Assist uses it (need) | When NOT | DSL op → compiler rendering | Test evidence |
|---|---|---|---|---|---|
| 1 | Selection (arrow cursor) | Never as a drawing act; compiler assigns ids so student can select/move Assist elements afterwards | Assist must not select/drag student work unasked | No DSL op; skeletons carry stable ids, bound labels | Actual R3: boarddsl tests assert unique/stable ids; lesson elements unlocked/editable (no `locked` on Assist elements) |
| 2 | Hand / pan | Teacher pans/scrolls to a new region for the next concept (camera, #24); student pan always respected, never fought or reset | Panning over the student's own navigation, or shrinking the whole board to fit as it grows | No DSL op; `scrollTo`/pan host call only | Actual R3: step camera fits revealed-union-new with chrome insets + zoom clamp [0.5,1.1] (`fitCamera`, harness zoom 0.5-1.1 at 443/1440) |
| 3 | Rectangle | Default box: component, step, service, generic node | Not for a decision (diamond), actor/start (ellipse), or grouping (frame) | `id[Label\|kind]` → real rectangle, kind palette fill (client/service/db/cache/queue/note), `customData.slKind` | Actual R3: `scripts/test/boarddsl.mjs` (101 tests) rect/kind fixture, measured/wrapped labels, A1/A3 geometry |
| 4 | Rounded rectangle | Start/end-ish step, soft/process node, sticky-note stand-in (#17) | Not when kind colour already carries meaning and rounding adds noise | `id(Label)` → rectangle + roundness type 3 | Actual R3: rounded-rect fixture (roundness type 3 in skeleton + scene) |
| 5 | Diamond | Choice/branch only: cache hit?, valid?, loop condition — always with labelled exits (yes/no) | Not as decoration, not for a plain step, not unlabelled branches | `id{Label?}` → real diamond, inscribed-rectangle text sizing (R3) | Actual R3: diamond yes/no fixture, inscribed sizing (w/h x1.42), label clearance A3 |
| 6 | Ellipse / circle | Person/actor, start/end, state in a state machine | Not for components (rectangle) or data stores (db kind) | `id((Label))` → real ellipse | Actual R3: ellipse actor fixture (screenshot `User`), inscribed sizing /0.72 |
| 7 | Arrow — straight | Adjacent-layer forward flow, same cross-centre, single edge between the pair | Not for return/feedback, multi-layer, or parallel edges (elbow, #8) | `a -> b`, `->\|label\|`, `<->` both heads, `==>` emphasised → bound arrow, distinct ports (R3) | Actual R3: straight only adjacent+aligned+single-pair; distinct ports A4 (parallel fixture) |
| 8 | Arrow — elbow / bended | **Default for most flow**: fan-out/fan-in, branch exits, any edge that would cross a box; routes through inter-layer channels | Not when straight (#7) is already clear — bends are for clarity, not style | No new model syntax needed: compiler-chosen from `a -> b`; skeleton `{points, elbowed:true, start/end}` (spike round-trip first in R3) | Actual R3: elbow default via inter-layer channels, `points`+`elbowed:true` spike-verified round-trip in real bundle (4-6 elbowed arrows in harness scenes); screenshot regression A10 |
| 9 | Arrow — curved | Return/feedback crossing a frame boundary, self-loop (retry, recursion) | Not for ordinary forward flow (elbow reads clearer) | Compiler-chosen for classified return edges / self-loops; optional hint `a ~> b` (prompt need not teach it first); 3 points + roundness | Actual R3: curved self-loop + `~>` hint fixtures (roundness type 2, spike-verified); return edges elbow in lane unless hinted |
| 10 | Arrow — dashed (return/feedback style) | Feedback, retry, cache-miss return, health check, "goes back" — dashed already implies return to the compiler | Not for main forward flow; dashed ≠ optional unless narration says so | `a -.-> b`, `-.->\|No\|` → dashed bound arrow, excluded from layering, routed in return lane (R3 SCC classification) | Actual R3: DFS back-edge classification (teaching order) + return lane A5; dashed branch still layers forward, solid cycle edge takes lane (screenshot fixture) |
| 11 | Line (no arrowhead) | Undirected relation: association, "connected to", axis/partition divider | Not when direction matters (arrow) — direction is usually the lesson | `a -- b` → bound line (elbow routing in R3 like arrows) | Actual R3: line fixture (bound, elbow-routed, no arrowhead) |
| 12 | Freedraw (pencil) | Curve/trend/underline emphasis only (UI3 owner: use every tool per need) | Never a component/step; max 1 per diagram; never model coordinates | `sketch id[Label]` (alias `freedraw`) → compiler freedraw curve points + companion text label, below diagram | UI3: boarddsl tools fixture (freedraw points+label), eval normalise freedraw->sketch, plain topic forces none |
| 13 | Text (standalone) | **Board-native explanation and the actual question beside the diagram** (concise readable prose, editable), title, chapter caption, edge label, index caption, annotation anchored to a node | Not a wall of text, not a duplicate of chat, and never chat-only for the question — the learner must be able to read/answer it on the canvas with the panel closed | `title:`, `text id[..]`, `text: ..` → text element (22px today; R3: wrapped title block, collision-scored edge labels, standalone label `customData.slLabelFor`) | Actual R3: title wrap block, collision-scored standalone edge labels (segment+box+label clearance, never inside box A3), index captions |
| 14 | Image insert | Placeholder only: "here is a screenshot/diagram" slot the student can replace | Assist cannot reference real assets/files; never invent an image URL | `image id[Label]` → dashed rectangle placeholder `Image: Label` | Actual R3: placeholder fixture; real files student-only |
| 15 | Eraser | Remove a wrong/outdated Assist idea, say why (UI3) | Never erase student work; never mid-lesson tidy-up | `erase: id` (alias `eraser:`) → host real scene deletion of exact teacher-owned ids, undoable; student objects only with explicit permission (explicit replay path may re-erase in its isolated snapshot) | UI3: boarddsl action fixture + host eraseIds/teacherErased source check |
| 16 | Frame | Chapter: one frame per teaching chapter, members laid out as a block; recap frame = final overview | Not as a decorative border around arbitrary/non-adjacent nodes; no nested frames (flatten + warn) | `frame id[Chapter] {a,b}`, `frame: Chapter` → real frame, `frameId` on members, chapter-block layout (R3) | Actual R3: chapter-block layout, frames disjoint A6, `frameId` members; bundle `appendStep` crashes on frame skeletons (spike) so host glue injects frames via `api.updateScene` (harness: 2 frames, 6 members) |
| 17 | Sticky note | "Remember this" takeaway/warning, or the on-board question/explanation when a note reads better than plain text | Not for steps/components; not a text dump | `note: ..`, `sticky id[..]` → note-coloured rounded rectangle (native stickynote only after bundle verification — emitting an unsupported type NaN-poisons camera) | Actual R3: stand-in kept (native stickynote unverified in the pinned next build); wrapped note grid below diagram, no runaway row. Native stickynote = pending spike, not done |
| 18 | Embeddable / iframe | **Student-only, permanently out of DSL** (security: arbitrary embeds in a teacher-generated scene) | Always — no exceptions for Assist | No DSL op, compiler rejects/ignores | Student-only permanently: `embed`/`iframe` syntax rejected with repair error (negative test) |
| 19 | Magicframe / Text-to-diagram (AI) | **Student-only UI; Assist is the teacher.** Studied 2026-12-22 (see TTD note below): adopt patterns, never route through TTD | Assist never invokes TTD/magicframe to draw | No DSL op; Assist DSL is the declarative IR (stronger: steps/narration/erase/lasso) | UI3 study documented below; no code/prompt copied (MIT repo, AI backend/prompt not OSS) |
| 20 | Laser pointer | Point at the element the narration names, in narration order ("look here") | Not as decoration; not multiple simultaneous pointers; not when highlight (#23) already marks it | `laser: id`, `point: id` → scene-native pulse (ring+dot, locked, timed removal) via host glue; the old misregistered DOM overlay was deleted in R3 | Actual R3: scene-native locked ring+dot pulse via host glue, narration-order 700ms sequence, auto-remove; DOM overlay deleted (harness pulses=2) |
| 21 | Lasso selection | Group a subset to compare/move together (UI3) | Not whole diagram; 2+ ids | `lasso: a, b` (alias `select:`) → host real `selectedElementIds` + transient dashed outline | UI3: boarddsl action fixture + host lassoIds source check |
| 22 | Library | **Student's library stays fully usable** (imported items persist; library panel lifts above the Assist sheet, `e5651b8e`). Assist does not insert library items; a curated system-design icon set is a possible later addition only with tests. Original **Browse libraries** link only: restored live `5943dc80` — every other external link stays guarded to Study Lab login | Assist must not clear/replace the student's library (clear/remount must preserve it) | No DSL op today | Actual R3: clear/back-step preserve library (scene clear keeps appState/library). Live fix (`5943dc80`): saved library restored host-side on every mount (bundle wrapper drops `libraryItems`/`onLibraryChange`), Browse-libraries return imported host-side, canvas reset clears lesson/Replay but never library/chats. Gap: Assist library-insert / curated icon set later |
| 23 | Highlight (emphasis outline) | Emphasise 1–3 elements while explaining ("these two talk to each other") | Not whole-diagram highlighting; not permanent styling | `highlight: a,b`, `hl:` → scene-native rounded-rect outline pulse via host glue; DOM overlay deleted in R3 | Actual R3: scene-native rounded outline pulse, deduped vs laser on same id; DOM overlay deleted |
| 24 | Zoom / camera (fit, scroll) | Focus the current concept region **including its explanation and question text**; pan/scroll to a new region when space is used; recap zoom-out only on request; readable zoom, no hard floor that clips | Not all-board shrink-to-fit as the board grows; not overriding manual pan/zoom; not excluding standalone text from the fit | `zoom: id\|all` → host `scrollTo(ids,{insets,minZoom,maxZoom})` with player/FAB/toolbar insets (R3) | Actual R3: `scrollToContent` + `canvasOffsets` insets (player/FAB/toolbar), pre-fit zoom estimate, fallback to step/chapter, clamp [0.5,1.1]; A9 at 443 |
| 25 | Clear board | New topic / start over, explicitly; undoable scene clear keeping library/appState | Not mid-lesson to fix one element; never silently destroy student work | `clear:` / `clear` → host `clearBoard()` (`updateScene` isDeleted, undoable, library/appState kept; remount only as fallback). Student hamburger Reset-the-canvas clearing lesson/Replay: live `5943dc80` | Actual R3: host `clearBoard()` = `updateScene` isDeleted (undoable, library/appState kept), remount only as fallback |
| 26 | Group / ungroup | Compiler may group a chapter's elements only if it helps the student move a chapter; otherwise ungrouped so every element stays editable | Not grouping that locks the student out of editing parts | No DSL op; `frameId` membership is the grouping today | Actual R3: `group: a, b` -> `groupIds` (spike-verified preserved), `front:`/`back:` layer order; elements stay individually editable |
| 27 | Align / distribute | **Compiler's job, not a model tool**: layered layout, barycenter ordering, alignment pass straighten fan-in/out | Model never emits coordinates/alignment commands | No DSL op; `layout: lr\|tb\|array\|list\|tree` selects the layout engine | Actual R3: layered layout + barycenter both ways + dummy nodes + alignment pass; A1/A8 determinism byte-identical |
| 28 | Lock / unlock | Only transient pulse elements (laser/highlight) are locked so they don't intercept touch | Assist elements themselves never locked — student can edit everything Assist drew | No DSL op; host sets `locked:true` on pulse elements only | Actual R3: only pulse elements locked; lesson elements editable (asserted) |
| 29 | Link (hyperlink on element) | **Student-only**; Assist cites lessons in chat (`[[lesson:]]`), not as board hyperlinks that leave the board | No external links from Assist elements (board must not leave Study Lab) | No DSL op | Student-only: `link` syntax rejected; no Assist element carries `link` (asserted) |
| 30 | Style: fill, stroke, opacity, roughness, font | Meaning via kind palette only (client/service/db/cache/queue/note distinct fills, contrast-checked light/dark/AMOLED); emphasis via highlight, not restyle | No per-element style soup; no font/roughness changes — exact Excalidraw look, minimal clutter | `\|kind` suffix only; palette in compiler; dialect normalisation `[(Label)]`→db kind etc. (R3) | Actual R3: kind palette + `+dashed/+bold/+faded` modifiers, thick `==>`; label colour pinned `#1e1e1e` for dark/AMOLED contrast (spike+harness screenshots); dialect normalisation + kind inference fixture |
| 31 | Table / array cells / stack / queue slots | DSA teaching: array/list cells with index captions, pointer lane above cell, stack/queue slots | Not faking a table with unrelated rectangles when layout can express it | `layout: array\|list` row of boxes today; R3 adds index captions + pointer elbow to cell top port; `layout: tree` parent-centred (R3) | Actual R3: array index captions + pointer lane elbow to cell top; tree parent-centred over children span; linked-list insert/reverse fixtures |
| 32 | Undo / redo, duplicate, copy/paste, delete key, shortcuts | **Student-only** editing operations; teacher transactions are native-undoable and preserve student edits/positions; replay is an explicit isolated snapshot path, never the default lesson flow | Assist never simulates keyboard editing on student work; normal continuation never remounts/clears or loses student edits | No DSL op | Student-only editing; teacher undo/replay-preserves-student-work is an N4/N8 known-fail fixture until the native loop lands |

**Excalidraw text-to-diagram study (2026-12-22, UI3).** `excalidraw/excalidraw`
+ `mermaid-to-excalidraw` are MIT; the hosted AI backend/system prompt are
not in the OSS repo, so nothing was copied — patterns only, paraphrased.
TTD flow: chat prompt (3-10000 chars, last 3 messages only, no scene) ->
backend model emits plain Mermaid text (never geometry/JSON) -> client
`parseMermaidToExcalidraw` skeletons -> `convertToExcalidrawElements`
(regenerateIds) -> preview, nothing touches scene until Insert at viewport
centre fit-to-content. Streaming SSE typed chunks, abort silent, quota UI.
Repair: deterministic local fix first (original error preserved), parse
validation gate, then user-triggered AI Repair = broken artefact + exact
parser error -> regenerate artefact only. Magicframe is separate:
frame children exported as image + extracted texts + theme -> HTML
embeddable (host plugin, sketch is the prompt).
Adopted for Assist: model never emits geometry (already true; extended to
sketch/erase/lasso as named intent + stable ids, compiler/host owns
points/selection); deterministic normalise -> verifier -> bounded repair
carrying broken DSL + verifier error (already automated, stronger than
TTD manual repair); error taxonomy parse/network/quota with distinct
recovery; tiny context (recent turns + board id/label summary); per-step
stage-verify-reveal instead of whole-diagram preview. Not adopted:
Mermaid as primary DSL (no steps/narration/sticky/laser/erase/lasso,
brittle for small models; import adapter only if ever needed),
whole-diagram one-shot, image fallback for failures (non-editable,
un-narratable), insert-at-centre overwriting chapters. Future, gated:
student lasso/sketch as scope selector sending cropped image + structured
element texts to model; paste-Mermaid deterministic import, no quota.

Selection logic the model is taught (Phase 3 prompt, `BOARD_DRAW`, 430-tok budget — raised from 350 in R3 because per-tool use/not-when guidance cannot fit with grammar+example; board pack stays leaner than editor pack): flow =
arrows (elbow by default, straight when adjacent+aligned, curved/dashed for
return), choice = diamond with yes/no exits, person/start/state = ellipse,
component = rectangle + kind, remember = sticky (≤2), chapter = frame,
emphasis = highlight, point = laser, focus = zoom, new topic = clear,
relation without direction = line, data structure = array/list/tree layout.
Everything geometric (ports, routing, spacing, label placement, camera
insets) stays compiler-side; the model chooses *meaning*, the compiler
guarantees *clarity*. A diagram that needs only rectangles + arrows + one
diamond is complete — adding frames, stickies and highlights to "use more
tools" violates clarity-wins and fails review.


## 6. Hooks — deterministic code outside the model

Kiro hooks (`.kiro/hooks/*.json`): lifecycle triggers (Prompt Submit, Pre/Post Tool Use,
Permission Request, Agent/Subagent Stop, Session Start/End, Pre/Post Compaction, File
Create/Save/Delete, Pre/Post Task Execution), regex/tool matchers (`@mcp`/`@powers`/`@builtin`
selectors), `command` actions (deterministic, free) preferred over `agent` prompts for anything
checkable; Pre-Tool-Use can validate/block/**rewrite** tool input; hooks are a programmable
control plane around the loop. KiroCrew adds: independent PreToolUse gate on every call,
agent-*proposed* hooks through approval (`propose_hook`), governance ceiling the agent cannot
weaken. Discipline: one task per hook, narrow matchers, malformed-input tests.

Study Lab mapping — pure, data-described `HOOKS` registry in `tutor.mjs`
(phase + severity + surfaces), built Phase 4:

| Hook point | Gate | State today |
|---|---|---|
| Pre-tool | `validateToolCall()` pack-tool allowlist per routed turn; unknown/off-surface tags blocked with repair hint | **Enforced (R2, live)** via `enforceReply()` in `answer()` + streaming completion; `offeredTools()` derived from prompt assembly |
| Pre-action | `validateActions()` action schema: known `do`, refs from latest `page_controls`, run/draw lab-admin only, ≤12 steps, field caps | **Enforced (R2, live)**; label bug fixed (labels vs `knownLabels`) |
| Pre-display | `stripSolution()` long code + answer/solution lines stripped from hint/quiz turns; short hint code survives | **Enforced (R2, live)** for quiz/hint kind only (requested solutions untouched); hint/quiz streams buffered so no solution partial is forwarded |
| Post-tool | `checkCitations()` invented `[Pn]` beyond injected passages flagged+stripped; prompt states the bound | **Server-enforced (R2, live)** panel + board; panel `citeHTML` invented-`[P9]` strip fixed |
| Post-tool | Board DSL validity = compiler errors with known-id lists + one repair round | **Wired live** |
| Post-tool | Run/test-result checker (deterministic read of lab/editor results) | **Not built** — results still model-read |
| Stop | `stopCheck()` deep = exactly one unanswered `Check: …?`; board `ensureCheck()` appends a missing one | Board wired; `verifyLesson` on deep board lessons (R2, missing spec = issue, one repair round); panel deep turns still rely on steering + enforcement |
| Pre/post-compaction | Snapshot lesson state (objectives done, misconceptions open, board summary) before summarisation; re-inject verbatim after (KiroCrew work-ledger) | **Not built** — summarisation exists, ledger snapshot does not |

Rules: command-style checks preferred over model prompts for anything checkable; policy lives in
code the model cannot weaken; a hook Assist proposes (e.g. a saved learner rule) goes through
approval before it can gate anything; every hook ships malformed-input tests. R2 wired the gates
into `answer()` + streaming (one bounded repair round inside the same counted question, final
strip on second failure; admin/helper/summary/report/animave turns pass byte-identical; hook
reasons never sent to learners). Lambda caveat: the Lambda bundle must be redeployed for
Lambda-native repair/memory — until then the Cloudflare proxy final-strips an old bundle's
replies (safe, no repair round on that path). Remaining hook gaps: run/test-result checker and
work-ledger snapshot (table above), both not built.

---

## 7. Specs, verifier, memory, evals

### 7.1 Specs — plan before deep work, quick path for small work

Kiro specs (`.kiro/specs/<feature>/`): `requirements.md` (stories + numbered EARS acceptance
criteria, SHALL responses) → `design.md` → `tasks.md` (dependency graph, concurrent waves,
optional `*`); Requirements-/Design-First variants; **Bugfix spec (current / expected /
unchanged)**; Quick Spec (no gates); Analyze Requirements pass (contradictions, ambiguities,
assumptions, missing edge cases → clarifying questions); property-based correctness (universal
properties, generated inputs, failure shrinking, requirement↔test↔task traceability). Approval
gates between phases. Failure mode, from Kiro's own repo: optional verification tasks never run
and task state drifts from truth — **enforce status, make verification default-on**.

Study Lab has two spec layers, both already in use:

- **Programme spec** — `brain/specs/ai-agent/{requirements,design,tasks}.md` (R1–R25, phases
  0–7, `→R#` traces). Keep it the single source; docs-vs-build audit at every phase exit.
- **Lesson spec** — deep/board teaching plans first: hidden `[[lesson]]` block (topic, obj O#,
  mis M#, check C# @O# with expect, recap; caps 4/3/4), every draw step serves one objective,
  reply ends with the check verbatim; stripped from prose by `boarddsl.js extract().specs`.
  Quick answers skip it (Quick Spec path). **Misconception repair = bugfix shape:**
  current belief (their words) / expected model / unchanged (what stays true), smallest
  counterexample first, one re-check variant. Gaps: spec is prompt-generated and stripped, not
  parsed into a tracked lesson state machine (objective progress not persisted); no deterministic
  grading of the re-check answer; roadmap-first frame map is not a separate player mode.
- **Analyze Goal** (not built): before a deep path, flag ambiguous goals ("learn DSA fast"),
  conflicting constraints, missing prerequisites — clarifying questions with selectable fixes,
  instead of building the wrong curriculum confidently.
- **Invariant checks** (partial): extract universal properties from objectives ("for any input,
  learner predicts output"), generate varied probes, **shrink** to the smallest failing example
  to pinpoint the exact gap. Today: hand-built invariants in evals, not a generated corpus.

### 7.2 Memory — scoped, decaying, visible, provenance-tagged

KiroCrew memory (`memory*.py` family, `learn.py`, `lesson_tiers/triggers/validation.py`,
`memory_lesson_exposure.py`, `memory_origin_gate.py`): typed memory (preferences, projects,
lessons, pinned), corrections/failures → durable visible/editable lessons, optionally scoped;
exposure tracked (a lesson that never fires or always fires is data); async consolidation folds
history into preferences/summaries/skills; **crystallize** turns a session into a candidate
playbook — staged, live only on explicit approval, audited before going live; scope is an
explicit boundary (global / workspace / member-private), never one blob; facts carry provenance
and authority ranking; forget is built in; decaying history (recent full → summarized → one-line
markers → dropped); compaction ~70% of window with editable summary.

Study Lab today (Phase 6 + R2 write path, live): `mm` sub-key in existing
`studylab:aiAssist` (keys never reshaped), ≤60 items `{t,k,txt,ts,mastered}`,
≤4 topic-matched lines/turn, `<learner_memory>` ≤900 chars, sanitised,
out-of-scope surfaces dropped, admin/helper/summary/report/animave turns
excluded; visible/editable ("What I remember", per-item Forget, Forget
everything, Pause kill-switch); mastered items inject as light-check-only.
Write path (R2): model proposes `[[remember: topic | kind | line]]` (max 1,
durable only, learner turns only) → server validates/strips → consent chip
(panel + board sheet: Save/No/Never ask first time, then auto-save with
Undo) → `memory.add()` production caller; tombstone on forget/decline/undo
(never re-added); age decay (full ≤30d, half ≤90d, quarter after), prune
unmastered >180d, dedupe + per-topic (6) consolidation; pause/off drops
proposals; additive `mm.consent/tomb/pending` sub-keys only. **Honest
gaps:** style is explicit-only (no inference from don't-get/example
behaviour — the ELI5/confusion ladder is pending work, not done);
second-session remembering still needs owner live proof; guided vs
autopilot lesson modes + checkpoints/rewind (6.4) not built. Lambda-native
memory waits on the Lambda bundle redeploy (§6).

Blueprint rules: misconception lessons scoped per topic/surface; provenance on every item
(learner-stated > observed > inferred) with authority order; injected memory never outranks
system/owner steering; exposure/outcome tracking before consolidation; crystallize only to
*candidate* teaching playbooks with admin approval; compaction summary learner-readable/editable,
dropped steering/packs named for reload; work-ledger snapshot (objectives/misconceptions/board)
survives summarisation verbatim.

### 7.3 Verifier + evals — evidence, independently, only when it pays

KiroCrew TaskRunner: spec → steps with dependencies/acceptance/approval gates → fresh session
per step → tests → **independent reviewer inspects the actual artifact, not the executor's
self-report** → pass=checkpoint, fail=revert+bounded retry, then re-plan. Subagents: isolated
context, summary-only return, **anti-delegation guard** — delegate only for parallelism, bulk
distillation, fresh-context review, specialist, or explicit ask. Evals: pass^k (pass only if all
k runs pass), baseline gating vs saved run, save-a-chat-as-scenario, deterministic skill
validation in CI (no tokens), A/B measurement separately.

Study Lab today: deterministic `verifyLesson(spec, draw)` (artifact only, no model: objectives/
checks present, misconception warning, steps in both grammars, labelled nodes, edge endpoints
declared, check actually asked; issues carry fix hints for one bounded repair) — **exported and
called in the board reply path since R2 (live)** — issues feed the one
bounded repair round. Evals (fix-all merge, in machine): `eval-assist.mjs` 375 passed, tutor 230,
boarddsl 127 (also under CI `type:module` context),
`pack-evals.mjs --strict` 1218 passed (136 routing cases = 6 trigger + 6 no-trigger × 10 packs +
16 cross-cutting; 30 golden tasks), tutor tests 199, DSL compile tests 10 — all in prepush.

Blueprint: (1) ~~call `verifyLesson` in the reply path~~ done in R2; (2) fresh-context **model** verifier for deep lessons/graded feedback only, artifact-only
input, anti-delegation rule governs (extra pass must pay for itself; never multi-agent-per-turn);
(3) pass^k + baseline gating on golden teaching tasks once credits allow live grading;
(4) save-a-real-chat-as-scenario from owner/learner corrections; (5) property-style generated
probes with shrinking; (6) pack trigger/no-trigger evals on every pack change (already the rule —
keep it). Bounded retry, then re-plan; reversibility (checkpoints/fork per teaching step,
versioned board artifacts) makes autonomy safe.

---

## 8. Model-agnostic harness requirements (Gemini now, any brain later)

The brain is replaceable; the harness is the product. Requirements, with current state:

1. **Provider abstraction at the edge, one internal contract.** Today: `functions/api/tutor.js`
   speaks OpenAI-compatible (default), Anthropic, Gemini (`GEMINI_API_KEY`/`GOOGLE_API_KEY`,
   flash default, flash-lite cheapest; key configured in Cloudflare, board Assist live-verified
   teaching via Gemini), Kiro private backend, admin-configured OpenAI-compatible providers
   (`lib/providers.js`, `ext:<id>:<model>`). Named selector slots are
   Gemini/Claude/ChatGPT only (owner 2026-12-22 — no extra named provider;
   previously integrated direct/Kiro/small models stay). Leading `<think>`
   strip + credit phrasing apply to OpenAI-compatible endpoints. Never send a model name to the
   wrong endpoint (the Gemini guard already does this); never paste keys in chat/repo.
2. **Text tag grammar as the portable tool protocol.** `[[tool: args]]` lines + fenced
   `actions`/`draw` blocks work on every model, including small ones; native tool-calling is an
   optimisation for compatible direct models, never a requirement (spec out-of-scope stands:
   no native-tool-calling migration as a dependency). Tolerant parsing + one repair round absorbs
   dialect drift.
3. **Small-model-first budgets.** Always-core ≤800 tok, pack steering ≤350 (board-draw 430 since R3), scene
   summary ≤200, guidance ≤2,500/turn (§§3–4). If it works on flash-lite, strong models only add
   depth. No feature may require a paid model to verify (R17): offline demos + mocked evals +
   deterministic gates carry verification while credits are out.
4. **Cheap default, escalate hard, allowlist always.** Simple turns on the cheapest allowed
   model; deep teaching/design review/tricky debug escalate when credits refill (Phase 7, not built — waits for credit refill);
   never a model outside the user's allowlist (R19); quota counted once per question.
5. **Fallback is a harness behaviour, not luck.** Provider failure incl. credit-out → next
   allowed model (R2 fallback order: Gemini → alt-env → Lambda), streaming credit refusals classified so
   fallback fires, clean message if all down (R18). Fallback candidates are pure/tested
   (`fallbackCandidates()` in `tutor.mjs`).
6. **Stable prompt prefix.** Fixed block order, no dated text in steering, conditional blocks
   appended in fixed load order — provider prompt caching sees a stable prefix per
   (persona, surface, mode, packs). Budgeted context blocks with omission markers: named blocks
   (core, surface, topic, learner, RAG, history) each capped; what is dropped is named, never
   silent.
7. **Long-context use is budgeted, not dumped.** When 1M-token windows return: full
   lesson+board+history for deep sessions inside explicit block budgets; compaction threshold,
   decaying history, and work-ledger re-injection (§§6–7) still apply. A bigger window is not a
   licence for always-loaded everything.
8. **Harness parity checklist per provider** (KiroCrew `docs/architecture/harness-requirements.md`
   analogue): launch/auth, streaming, stop/retry, tool-tag round-trip, repair round, citation
   bounds, slash/pack headers, error classification (credit vs transient vs refusal), usage
   accounting. A provider that fails parity degrades loudly (fewer tools), never silently.
9. **Eval before escalation.** A/B small vs strong on golden tasks; routing thresholds from
   evidence (pass^k, baseline gating), not from model marketing. Cost dashboard per
   agent/model vs budget (Phase 7.4).

---

## 9. Already implemented (Phases 2–6) vs gaps — honest ledger

Source: `brain/specs/ai-agent/tasks.md` evidence per task + `brain/TUNING.md` snapshot.
Updated 2026-12-22 fix-all merge: R1–R4 + reset/Browse `5943dc80` pushed/live
(status header); fix-all A–K implemented in machine, not pushed (rows below note it). **Formal owner live exits are
still unchecked**; "live" below means deployed + harness/eval evidence + the 2026-12-22 live
board test programme, not a formal owner sign-off.

| Phase | Implemented (evidence) | Gap / not yet true |
|---|---|---|
| 2 Packs/router | `PACKS` 10 packs as data, `routePacks()` deterministic, cap core+1+1+1, chip + in-scope override, `x-tutor-packs`, `TOOL_DESCRIPTIONS` use-when/not-when ≤120 tok, knowledge packs zero-tool, `pack-evals --strict` 1218 passed, prompt tokens measured down | Live phone exit owed; knowledge L2 references are v1 single-reference — expand only with evals first |
| 3 Steering/slash | `ALWAYS_CORE` ≤800 tok/variant + demotion lint, `PLAYBOOKS` ≤1/turn scoped, `SLASH_MODES` server-authoritative, scope never widened, `contextBreakdown()` admin header/JSON/stream-done + model/fallback + panel admin row (R2) | No board-sheet admin row; "build warning" is eval/prepush lint, not a build step; formal live exit owed |
| 4 Hooks/verifier | `HOOKS` registry enforced in answer path (R2, live): `enforceReply` + `offeredTools`, buffered hint/quiz streams, server citation strip panel+board, `verifyLesson` on deep board, two repair rounds in the counted question (fix-all A, in machine) | No run/test-result checker; no fresh-context model verifier; probes hand-built, no pass^k live grading; Lambda-native repair waits on Lambda redeploy (proxy final-strips meanwhile) |
| 5 Lesson specs | `LESSON_SPEC` deep-board only, hidden `[[lesson]]` stripped by compiler, misconception current/expected/unchanged, frame chapters + recap, Check-my-board over `summarizeScene()`, kind palette + layouts, tolerant DSL compiler (R3 engine live) | Spec not a tracked state machine (progress unpersisted); re-check grading model-judged, no deterministic expected-graph diff; roadmap-first not a player mode; live tests 2026-12-22: complicated topics truncated — completeness fix implemented in fix-all A+F (coverage checklists, fallback skeleton; in machine, not pushed) |
| 6 Memory | `mm` sub-key, ≤60 items, ≤4 lines/900 chars, sanitised/scoped, visible/editable/forgettable + pause, mastered light-check; **write path wired (R2, live)**: `[[remember:]]` → consent chip → `memory.add()`, tombstones, age decay/consolidation/prune | No style inference (ELI5/confusion ladder implemented in fix-all A, in machine; inference from behaviour still open); 6.4 guided/autopilot + checkpoints not built; second-session live proof owed; Lambda-native memory waits on Lambda redeploy |
| 7 Escalation | Fallback chain (Gemini → alt-env → Lambda) + Gemini carry load today | Hard-task classifier, long-context budgeting, A/B thresholds, cost dashboard — **not built, waits for credit refill** |

Pre-Phase-2 foundations that already match Kiro patterns: streaming, tool-tag loop + repair,
parallel read tools, RAG citations, summarisation, retry + credit-out fallback, eval suite,
prepush guardrail, scoped tool packs, `brain/AGENT-TOOLS.md` (admin Assist workspace/run/check/
helper/plan/rules — the coding-agent powers, bounded: no shell, no secrets, no push).

---

## 10. Integration engineering (sample repo) — adopt when tools/institutions arrive

From `sample-kiro-docs-guides` (Okta MCP Enterprise-Managed Authorization), patterns only:

- **Entitlement ≠ capability.** Identity/roster decides who may use which packs/tools;
  Study Lab policy decides what a tool may do for this learner/surface/attempt. Neither the
  model nor the learner can widen either. Fail-closed managed mode: institution config overrides
  learner config, no silent fallback to personal sign-in.
- **Agent as registered principal.** Neoco and Assist get distinct identities with per-resource
  connections (resource + client + *narrow* scopes — not the sample's `ALL_SCOPES`/`*`), short-
  lived per-tool tokens brokered server-side; model never sees raw tokens; revoking one
  connection doesn't kill the rest. Revocation lag is honest: short TTLs + re-check points
  (new session, pack activation), stated in admin UI.
- **Ensure/reconcile + waiting state.** Any "connect a tool" flow (GitHub, Drive, LMS, runner)
  is find-or-create by stable identity, re-runnable, logs `reuse/create/wait/keep`; "human must
  click something with no API" is a first-class waiting state with exact values printed.
  Re-run = recovery. (Fix the sample's gap: reuse must also verify drift, not just existence.)
- **Pre-flight verification.** Before first use of a pack/external server, validate manifest/
  metadata against config with exact matching; `problems` (fix config) vs `unreachable`
  (check by hand) as separate buckets. For Study Lab, mismatch **blocks** activation (the sample
  only warns — do not copy that). Discovery with allowlist + admin pin override.
- **Wrong-target guard + approval matrix + resumable report** (§2.5, §2.8): verify ambient
  workspace/course/learner/environment matches the configured target before writing/running;
  every multi-step task ends warnings-first, then "still to do", then artifacts.
- **Metadata-before-content least privilege** (§5) and **pure-builder + injected-I/O** tool
  implementations, unit-testable without network/model — and actually ship the tests the sample
  omits.

Priority: lowest of the four repos for teaching quality today; mine §10 items when building
integrations, not before.

---

## 11. Licensing — what may be reused, what is ideas-only

| Source | Licence | Rule for Study Lab |
|---|---|---|
| `kirodotdev/Kiro` repo + Kiro product/docs | No LICENSE; © Amazon, all rights reserved; trademark in "Kiro"/ghost/wordmark | **Ideas/patterns only.** Do not copy code, workflows, templates, spec text, assets, branding, or doc text. Implement concepts originally, in Study Lab names/design system. |
| `kirodotdev/KiroCrew` | Apache-2.0 (`LICENSE` + `NOTICE`; third-party notices for bundled fonts OFL-1.1, vendored llama.cpp MIT, FFmpeg LGPL as separate executable, KAS/Node in releases) | Patterns *and* code reusable with attribution + NOTICE retention — still, adopt ideas in the vanilla stack; do not import the codebase. Any copied snippet needs licence/NOTICE carried with it. |
| `kirodotdev/powers` | **No root LICENSE.** README fallback: non-exclusive *use* licence for Kiro users unless a power says otherwise — not clearly redistribution/modification. Per-power: ~10 Apache-2.0, MIT ×4 (neon, strands, zapier distribution, power-builder), AWS Service Terms ×3 (+graviton similar), MPL-2.0 for terraform *server*, MCP-only licence named ×3, **none stated ×8** → fallback | Check the individual power before any reuse; separate pack licence from bundled-tool licence; never assume reuse rights from presence in a public repo. Guidance text: paraphrase patterns, don't copy. New-format manifests force a `license` field — Study Lab packs should carry one too if ever shared. |
| `kirodotdev/sample-kiro-docs-guides` | Apache-2.0 (`LICENSE` + `NOTICE`), no trademark grant | Reusable with attribution; this blueprint takes ideas only. |
| Open standards Kiro builds on | MCP, Agent Skills (`agentskills.io`), AGENTS.md, Agent Plugins, ACP — each on its own terms | Prefer open formats where portability matters. |
| Excalidraw | MIT; pin `@excalidraw/excalidraw` (next build `0.18.0-6917251` for exact-UI parity) | Already the board island; keep licence notices in bundle. |

---

**Assist UI geometry (2026-12-22, worker H).** The Assist sheet/panel
layout was measured from the local KiroCrew clone
(`website/src/index.css`, `styles/design-tokens.css`,
`styles/sidebar-and-side-panel.css`, `styles/scrollbars-and-touch-hit.css`,
`components/listShell.ts`, `components/ChatInput.tsx`,
`components/chat-input/{attach,VoiceControls,ContextShelf}.tsx`,
`pages/chat-sidebar/SidebarHeader.tsx`, `pages/chat/sidebarWidth.ts`,
`pages/chat/UserMessage.tsx`, `shell/nav/navRow.tsx`) and re-expressed
in Study Lab tokens (`boardpage.css`/`assist.css` "KiroCrew-faithful
geometry" + composer layers). **No KiroCrew code, CSS text, colours or
assets were copied** — only numeric measurements (radius 6/8/12/16,
row type 10/12+13/20+11/16, pane 260px, composer/shelf geometry) and
layout patterns, which is why no NOTICE file is carried in the site.
KiroCrew is Apache-2.0, Copyright Amazon.com, Inc. or its affiliates
(`LICENSE` + `NOTICE` in that repo); if a future change copies actual
KiroCrew code, carry that licence + NOTICE with it. New sprite icons
(settings, board, pen-square, plus, mic, wand, folder-open, bot) are
Lucide-style paths (Lucide, ISC) drawn into the existing sprite.

---

## 12. Prioritised adoption list — mapped to Phase 2/3 (and the wiring that follows)

Phase 2 (packs) and Phase 3 (steering) are built; the list below is ordered by
*quality-per-token* and mapped to where each item lands. P0 = do next, in order.

### P0 — done in R2 (live), kept for the record

1. ~~Enforce hooks in the answer path~~ — done R2 (`enforceReply`, panel+board citations).
   Panel deep-turn stop-check append remains steering-level.
2. ~~Call `verifyLesson` in the board reply path~~ — done R2.
3. ~~Memory write path~~ — done R2 (consent chip, tombstones, decay/consolidation).
4. **Live phone exits, phase by phase** — still owed formally (2 chip/override → 3
   slash/playbooks/admin context → 4 deep check/citation/DSL repair → 5 deep lesson
   end-to-end → 6 second-session memory). 2026-12-22 live programme covered part of this;
   A–G fixes (in progress) must land + be re-verified before exits are ticked.
   A pushed change the owner can't see live is not done.
5. **Ops parity (owner-env):** Lambda bundle redeploy (Lambda-native repair/memory);
   Lambda redeploy pending — do not claim either done.

### P1 — Phase 2/3 hardening (packs + steering depth)

5. **Knowledge-pack L2 expansion with evals first** — `dsa-patterns`/`hld`/`os-dbms` references
   split by sub-topic (1–3 refs/step, conditional only), trigger/no-trigger cases added before
   text. *Phase 2.5 follow-up.*
6. **Boundary-routing pass on neighbour packs** — `dsa-coach`↔`editor-debug`,
   `core-teach`↔knowledge, `quiz-check`↔`exam` playbook: anti-triggers + neighbour ownership in
   `useWhen`/`notWhen`, golden neighbour-confusion evals. *Phase 2.4/2.6.*
7. **Admin included-context UI** rendering `contextBreakdown()` (packs, steering parts,
   passages, memory chars, model, tokens/turn). *Phase 3.4 completion.*
8. **Budgeted context blocks with omission markers** formalised in assembly (named blocks,
   caps, dropped-block naming) + prompt-as-sent admin read. *Phase 3 / §8.6.*
9. **Teaching-mode playbooks** from KiroCrew skills: five-whys, explain-for (audience-pinned),
   grill (Socratic, one branch at a time), rubber-duck self-check — as playbooks/slash modes,
   not new personas. *Phase 3.2 extension.*

### P2 — verifier, specs, memory depth (Phases 4–6 depth)

10. **Fresh-context model verifier** for deep lessons/graded feedback, anti-delegation gated;
    deterministic run/test-result checker. *Phase 4.2/4.4.*
11. **Lesson state machine** — parse `[[lesson]]` into persisted objective progress;
    deterministic expected-graph diff for Check-my-board; roadmap-first frame map.
    *Phase 5.1/5.3/5.4.*
12. **Analyze Goal + invariant-check quizzes with shrinking** (generated probes).
    *Phase 5 extension / 4.5.*
13. **Memory exposure tracking + crystallize-to-candidate** playbooks (decay/consolidation done in R2)
    (admin-approved). *Phase 6.2.*
14. **Work-ledger snapshot across summarisation** (objectives/misconceptions/board re-injected
    verbatim) + editable compaction summary + usage meter. *Phase 6 / §6.*
15. **Eval upgrades:** pass^k + baseline gating, save-a-chat-as-scenario, delegation/pack-
    trigger scenarios. *Phase 4.5; live grading waits for credits.*

### P3 — when credits refill / institutions arrive (Phase 7+)

16. Hard-task classifier + long-context budgeting + A/B thresholds + cost dashboard. *Phase 7.*
17. Custom-agent profiles (tutor/examiner/debugger/summariser as data), guided/autopilot modes
    + checkpoints/fork per teaching step, typed cards (quiz/misconception/check/plan) in chat.
18. Integration governance (§10): entitlement≠capability, agent-as-principal, ensure/waiting
    flows — only when external tools/institutions are real.
19. Decisions log (`brain/decisions/`, one file per teaching/UX law) once the decisions log in
    `tasks.md` outgrows its home. Kiro IDE-like Assist UI remains **deferred** by owner
    direction — backend harness first, exact Excalidraw board always.

**Every item:** spec/task trace (`→R#`), evals extended, prepush green
(`node scripts/test/prepush.mjs <changed files>`), bundle copies synced, cache tags verified,
phone screenshots inspected (443/360, light/dark/AMOLED), docs + TUNING + CHANGELOG in the same
commit, quality checks never weakened. One phase at a time: build → push → owner checks live →
go → next.

### Teacher apps rail (worker K, 2026-12-22, not pushed)

Kiro's sidebar apps (Knowledge, Design Critique, fleet/research surfaces)
as teacher equivalents, in both Assist surfaces (panel rail + phone apps
strip; board rail + phone apps strip), bare icons + short labels
(Know/Critique/Deep/Agent), Study Lab tokens. **No task-runner app and no
terminal app** (owner direction). Every app is a working panel on existing
contracts only - no backend change:

- **Knowledge**: course search (`assistLib.findLessons`), open lesson,
  browse/use packs for the surface (knowledge packs labelled), Ask with
  citations = existing RAG (`lessonLookup` passages, [P#] chips; board:
  passages ride the board ask as `body.lesson`, citations guarded to the
  passages sent, Sources line appended).
- **Critique**: reads the student's current work (board: real
  `summarizeScene` summary; panel: `pageNow` context), focus chips,
  structured Strengths/Issues/Next fix/Check via the existing
  design-review playbook trigger wording. Board critique is text-only -
  it never replaces the student's drawing - and annotates with the
  existing scene-native highlight pulse + camera fit.
- **Deep**: research plan preview, Research + teach deep (RAG passages +
  slash `/deep` + depth deep), Deep lesson, Quiz me after (`/quiz`).
- **Agent**: visible agentic capability - pack/mode/model/memory facts,
  the tools callable on this surface in plain words, and a live
  plan/status step list fed by the tool loop's own notes; Stop while busy.

---

## 13. Worker J subsystem audit (2026-12-22) — exhaustive census, honest depth

Scope measured this pass (files excluding `.git/`): KiroCrew 33,407 files
(18,108 `.py`, 1,564 md; `src/kiro_crew/` = 116 subpackages + 1,084 top-level
`.py`, 5,666 `.py` / ~2.87M lines under `src/`), powers 407 (27 `POWER.md` +
4 `plugin.json` + 26 `mcp.json` + 216 steering md), Kiro 59 (23 ts, one
`.kiro/specs/` triplet), sample-kiro-docs-guides 11. Depth: full census +
per-subsystem module-family counts (below) + head-read of the named mechanism
files + prior reports (`REPORT-DEEP.md`, `deep/*.md`). **Not** a line-read of
KiroCrew's 33k files; no claim below rests on an uncounted sample. Assist side:
`tutor.mjs` 107 exports, 10 packs, 11 tool descriptions, 10 hooks (after J),
4 slash modes, 4 playbooks; client RAG/memory/compaction in `assist.js`,
tool loop in `agentcore.js`, providers in `functions/api/tutor.js`.

| Subsystem | Kiro mechanism (evidence) | Assist have / missing | J action |
|---|---|---|---|
| Agent loop | ACP/KAS engine (`acp/` 340 py/165k lines), repeat/doom-loop detector (`repeat_loop.py`, threshold 3 identical call+result, in-band notice, external-driving tools exempt), step caps | Have: client tool loop (`agentcore.js` rounds/tools/webs caps, parallel read batch ≤4, dedupe in batch), server repair ≤2 rounds. Missing: cross-round identical-call guard | **Pending P1**: guard in `agentcore.js` (client loop owner; not done here to avoid loop/UI merge risk) — strip 3rd identical read/lesson/web call, tell model to change strategy |
| Tool calling | MCP-first stateless tools, lazy `request_server`, tool gate (`agent_sdk/tool_gate`, `acp_tool_gate.py` shim), `mcp_gateway/` 98 py/56k, `mcp_tools/` 55 py/19k | Have: text-tag protocol, offered-tools gate from prompt assembly, tolerant parsing/normaliser (F), actions schema+refs, board DSL. Missing: native tool-calling (deliberate, §8.2), lazy tool-schema loading beyond packs | No change; packs already are the lazy-loading analogue |
| Steering | Tiers always/fileMatch/auto/manual, `steering_plan.py` read-only verdicts, folder steering cap | Have: ALWAYS_CORE+playbooks+slash+lesson-spec, budgets+lint, precedence (§4). Missing: per-chat steering verdict view for learner | Pending P3 (admin context breakdown exists; learner view is UI) |
| Powers/packs | 31 powers, 3-level disclosure, description routing, host-owned permissions (autoApprove dropped by new spec) | Have: 10 packs, L0/L1/L2 budgets linted, deterministic router, trigger/no-trigger evals (136 cases). Missing: L2 depth (1 ref/knowledge pack) | Pending P2: expand refs only eval-first (§3) |
| Hooks | `hooks.py` 1,744L + `hook_runtime/` 18 py/10k: pre/post-tool rewrite/block, permission-request, pre/post-compaction, governance ceiling, script hooks sandboxed | Have: `HOOKS` registry + `enforceReply` wired in answer+streaming (supersedes §6 'not enforced'). Missing before J: pre/post-compaction + citation-support points | **Implemented**: `check.citation-support`, `compact.work-ledger`, `context.omissions` hook points (registry now 9) |
| Memory | `memory.py` 1,915L + 84 top-level `memory*.py`, FTS5 index, vector lessons, decay, exposure, crystallize-to-candidate, tombstone/forget, scoped stores | Have: client `mm` (≤60, consent, tombstone, 180d decay, age-weighted ≤4 lines, mastered, visible/forget/pause), server scope/caps, `[[remember:]]` proposal path. Missing: exposure tracking, crystallize, semantic recall | Pending P2: exposure counters in `mm` (additive sub-key) before any consolidation |
| RAG / retrieval / knowledge | `knowledge/` 42 py/24k: chunker 800tok/200 overlap, hybrid FTS5+graph+vector RRF (k=60, vector weight 2.0, `retrieval.py` 1,381L), embedder Qwen3-0.6B in-process, dedup two-tier, kiroignore, citation sources attached | Have: client TF-IDF-ish rank (heading/title boost, coverage, phrase), ≤4 passages ≤2/lesson, near-dup drop, server caps/labels, invented-citation strip. Missing before J: citation *support* check, weak-retrieval signal; no embeddings/graph (course is small, client-side) | **Implemented**: `verifyCitationSupport()` (zero-overlap cited sentence → repair, strip on final) + `passageRelevance()` weak-retrieval steering. Embeddings pending P3 (needs index/hosting decision) |
| Context / compaction | `context_assembly/` 21 py/14k: ~30 named blocks, char budgets (`budget.py` base 33k, whole-block admission), omission notices + structured `context_omissions.py`, `session_compaction.py` 1,872L, work-ledger spec | Have: budgeted blocks, history budget+summary (extractive→model upgrade), cutMiddle markers on data. Missing before J: omission naming for silently truncated blocks; ledger surviving summarisation | **Implemented**: `contextOmissions()/omissionsBlock()` named in prompt + `contextBreakdown().omissions`; `workLedger()/preserveLedger()` (open-check/objective/misconception/topic) in extractive + model summary + resume injection |
| Model routing | `providers/` 26 files, `model_registry.py`, fallback spec (`docs/system-specs/modules/model-fallback.md`) | Have: provider abstraction, credit/transient classification, fallback chain | **Not touched** — Worker I owns routing in parallel; reference only |
| Verification / evals | TaskRunner independent reviewer (`taskrunner_parts/` 10 py), `eval/` 47 py/18k: scenarios, judge, baseline regression gate (`eval/baseline.py`, gate only adds failures), pass^k | Have: deterministic `verifyLesson`, completeness/coverage gates, eval-assist 368, pack-evals 1,218, tutor 202, prepush. Missing: fresh-context model verifier, baseline/pass^k live grading | Pending P1/P2: baseline file for golden tasks once live grading exists (needs credits); model verifier deep-only (§7.3) |
| Sessions | `session*.py` family (66 top-level), lifecycle/storage parts (30 py), resume/replay, checkpoints/fork, idle compaction | Have: persisted chats, summary resume (now + ledger), New chat, Stop. Missing: checkpoint/fork per teaching step, editable summary UI | Pending P2 (UI + storage design; ledger is the server half) |
| Specs | `.kiro/specs/` triplet, EARS, bugfix current/expected/unchanged, Analyze Requirements | Have: programme spec + lesson spec + misconception shape. Missing: Analyze Goal, tracked lesson state machine | Pending P2 (§7.1) |
| Permissions/security | `security/` 105 files/62k, capability × deny>ask>allow, sandbox, `.kiroignore` | Have: scope-before-quota/model, server allowlists, read scopes, deny-by-construction context, consent gates. Missing: formal capability matrix doc | Pending P3: write matrix from existing gates (docs only) |
| Subagents/helper | `subagent_manager/` 45 py/29k, anti-delegation guard, summary-only return | Have: admin `[[helper:]]` isolated sub-task. Missing: learner-facing verifier subagent (deliberate cost) | No change (anti-delegation: sequential passes only) |
| MCP/integrations | MCP gateway/pooling/shareability, sample repo ensure/waiting-state/approval matrix | Have: web/lesson/file/recall tools, GitHub read. Missing: external MCP tools for Assist | Pending P3: only when a real external tool is wanted (§10) |
| Observability | metrics/tracing/eventlog, context metering read back from markers, usage records with omissions | Have: `x-tutor-context` admin breakdown (now + omissions), hook verdict ids in reply. Missing: admin UI rendering, cost dashboard | Pending P2/P3 (Phase 7) |


### 13.1 Powers bundled tools, one by one (31 powers) vs Assist tools

Method: every power directory censused — `mcp.json` server entries (45 across
26 powers; 5 knowledge-only) + `autoApprove` tool names where declared
(81 named tools in 8 powers; the rest expose tools only via their MCP server,
not enumerable offline). Verdicts: **have** = Assist analogue exists,
**missing** = teacher-relevant gap, **not-needed** = cloud-account/deploy/
payment tool a teacher must not have. Assist tools today: look, lesson+mark,
web, open, file, board+draw, recall, remember, calc (J), search/read/my
(read scopes), actions, run/check/fetch/helper (admin).

| Power | Bundled tool(s) | Verdict |
|---|---|---|
| arm-soc-migration | arm-mcp-server (knowledge_base_search, sysreport) | not-needed (hardware migration); knowledge search = have (lesson/web) |
| aws-agentcore | agentcore-mcp (docs search/fetch, manage runtime/gateway/memory) | docs = have; memory manage = have (remember); deploy = not-needed |
| aws-amplify | none (knowledge) | have (knowledge packs) |
| aws-graviton-migration | arm-mcp | not-needed |
| aws-healthomics | aws-healthomics | not-needed (genomics runs) |
| aws-infrastructure-as-code | aws-iac (CDK docs search/read, samples, validate) | docs = have; IaC validate = not-needed (board verify is the analogue) |
| aws-lambda-managed-instances | none (knowledge) | have |
| aws-mcp | aws-mcp (docs, API calls, SOPs) | docs = have; AWS API = not-needed |
| aws-observability | cloudwatch/cloudtrail/prometheus/app-signals/docs (5 servers) | not-needed (real account telemetry); teach concepts on board; lab terminal = have |
| aws-ops-agent | aws-ops-agent + aws-mcp (24 autoApprove: docs, regions, pricing-ish, tasks) | not-needed; incident teaching = board/lab |
| aws-sam | aws-serverless + fetch | fetch = have (admin); deploy = not-needed |
| aws-step-functions | none (knowledge) | have (draw flow/state machine) |
| aws-transform | aws-transform-mcp | not-needed (code migration) |
| aws-transform-agent-toolkit | transform toolkit | not-needed |
| checkout | checkout-dx (payments) | not-needed (payments; safety) |
| cloud-architect | awsapi, awsknowledge, awspricing, context7, fetch | knowledge/fetch = have; **pricing/capacity maths = missing → implemented `[[calc:]]`** (estimation, not live prices) |
| databricks | none declared (knowledge/skills) | have |
| datadog | datadog (metrics/logs/APM query) | not-needed (account telemetry) |
| dynatrace | dynatrace (create/execute DQL) | not-needed; query teaching = SQL lab (have) |
| kiro-support | aws-support + aws-mcp | support search = have (lesson/web) |
| localstack | localstack (aws-client, docs, logs, management) | docs/logs teaching = have (lab); local cloud = not-needed |
| migration-to-aws | awsknowledge + awspricing (get_pricing*) | knowledge = have; **pricing maths = missing → `[[calc:]]`** |
| neon | Neon (Postgres branch/query) | DB query teaching = SQL lab actions (have); real DB = not-needed |
| postman | postman (API collections/testing) | **missing, pending**: learner HTTP-request playground — needs SSRF/consent design, server fetch is admin-only today; teach APIs on board meanwhile |
| power-builder | none (knowledge/skills) | have (pack lint/evals, dev-side) |
| saas-builder | aws-knowledge, serverless, dynamodb, fetch, playwright, stripe | fetch/browser = have (admin look/check/actions); DB/payments/deploy = not-needed |
| spark-troubleshooting-agent | sagemaker troubleshooting + code-rec | diagnostics guidance = have (editor-debug/lab-guide); account tools not-needed |
| stackgen | stackgen (35 autoApprove: appstack CRUD, connect resources, snapshots) | diagram build = have (draw/actions); IaC generation = not-needed |
| strands | strands-agents (agent framework docs/tools) | have (knowledge); framework deploy not-needed |
| terraform | terraform (registry/plan) | not-needed; teach IaC concepts on board |
| zapier | zapier (app automations) | not-needed (third-party automation, consent/safety) |

Net: of 31 powers, 5 knowledge-only (have), 24 cloud/account/deploy/payment
(not-needed for a teacher), and the generic capabilities buried inside them —
docs/knowledge search, fetch, browser, DB query, diagnostics, diagram build,
memory — already have Assist analogues. Two genuine gaps: exact
capacity/pricing arithmetic (**implemented**: `[[calc:]]` tool + lazy-loaded
guidance + `capacity-estimation`/`complexity-growth` references + evals) and
a learner API-testing playground (pending, SSRF/consent design first).

Implemented in J (all deterministic, teacher scope, eval-covered):
citation-support verification, weak-retrieval warning, context omission
markers + breakdown, compaction work-ledger (extractive/model/resume), three
new hook points. Known limit: citation-support is lexical zero-overlap only —
a synonym-only paraphrase sharing no content term with its passage gets one
repair round and, on final, loses the citation (claim stays). That is the
safe direction for grounding, but it is not semantic entailment.

## Sources

- Repos (audited clones + upstream HEAD check 2026-12-22): https://github.com/kirodotdev/KiroCrew ·
  https://github.com/kirodotdev/powers · https://github.com/kirodotdev/Kiro ·
  https://github.com/kirodotdev/sample-kiro-docs-guides
- Kiro docs (concept catalogue): https://kiro.dev/docs/ (steering, specs, hooks, powers, skills,
  MCP, custom agents, permissions, checkpoints, compaction, enterprise) — full URL index in
  `~/workspace/kiro-study/deep/Kiro.md` §6.
- Prior study: `~/workspace/kiro-study/REPORT.md`, `REPORT-DEEP.md`, `deep/*.md`,
  `AGENT-TOOLS.md`, `ai-assist.md`.
- Study Lab: `brain/specs/ai-agent/{requirements,design,tasks}.md`, `brain/TUNING.md`,
  `brain/MINDMAP.md`, `brain/architecture/11-ai-tutor.md`, `brain/features/ai-assist.md`,
  `tutor-server/tutor.mjs`, `functions/api/tutor.js`, `lib/providers.js`, `AGENTS.md`.
