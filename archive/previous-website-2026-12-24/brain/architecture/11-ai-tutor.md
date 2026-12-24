# The AI engine behind AI Assist (`/api/tutor`)

How AI Assist (the assistant on every page and in the code editor) reaches a model: the server function, the three engines,
the Kiro connection (a private backend, no official chat API), model and effort, who may use it and how much, security,
errors, the problems we hit, and how to change things safely. File names and details are given so someone who has never
seen the code can follow it.

**For the user-facing description (what it is, every button and tool, with diagrams and examples, for a beginner up to a
developer) read `brain/features/ai-assist.md` first.** This file is the engineering side.

> **Teaching mode was removed in Dec 2026 (owner's decision: "completely a failure").** It was the AI teacher tab in the
> code editor (`tutor.js`): a guided-build chat with Watch me code, Apply / Insert, a learner profile with numbers,
> lesson lookups, practice problems and an admin "Full solutions" setting. All of it is deleted: `tutor.js`, the practice
> problems (`#/code/ai/<id>`), `SYSTEM` and the teaching modes in `tutor-server/tutor.mjs`, `fullOk`/`hasSolution` and
> `solutionsFor` on the server, the Full solutions settings in the admin panel, and the tests. The code editor has the same
> AI Assist button as the labs. What AI Assist borrowed from `tutor.js` (a small safe markdown, the course search, opening a
> lesson with the right part highlighted) now lives in `public/study/assistlib.js`. The six `studylab:*` keys Teaching mode
> used (`ideTutor`, `tutorMe`, `tutorLog`, `tutorPractice`, `ideTeach`, `ideAssist`) are no longer read or written; old values
> stay in users' saved records and are documented as legacy in `03-state-and-routing.md`. To see what it was, use git history
> before the commit "Remove Teaching mode".

Contents

1. [The server: /api/tutor](#7-the-server-apitutor) · 2. [Three ways to reach a model](#8-three-ways-to-reach-a-model) · 3. [The Kiro connection](#9-the-kiro-connection-in-detail-the-tricks) · 4. [Model and effort](#10-model-and-effort) · 5. [Who may use it](#11-who-may-use-it-and-how-much) · 6. [Admin panel](#12-admin-panel-controls) · 7. [Security](#13-security) · 8. [Errors](#14-errors-and-what-the-user-sees) · 9. [Problems we faced](#15-the-problems-we-faced-in-order) · 10. [Pros and cons](#16-pros-and-cons) · 11. [Settings](#17-settings-reference) · 12. [Tests](#18-tests) · 13. [Files](#19-files) · 14. [Changing things](#20-how-to-change-things-safely) · 15. [AI Assist: engineering notes](#6b-ai-assist-the-assistant-on-every-page-dec-2026)

---

## 7. The server: /api/tutor

`functions/api/tutor.js` (a Cloudflare Pages Function). For every POST:

```
1. same origin only (Origin header), body ≤ 64 KB
2. who is it: the user id from the site cookie (already verified by _middleware.js)
3. rights (rightsOf): read the user's row in D1
      tutor turned off by the admin?  → 403 "no-access"
      daily limit: their own, else the site default, else 150
      engine: the direct key (admins, users given "Your key", or everyone if TUTOR_LLM_USERS=all), else the Lambda
4. limit: read tutor_usage for (user, today in India time); at the limit → 429; else +1
5. model and effort: from the admin panel (config tutor_model, tutor_effort), else the Cloudflare settings
6. answer(): build the prompt (tutor.mjs) and ask the engine
      watch mode answered "PASS" → { text: "", say: false }
7. reply { text, say } with x-tutor-left and x-tutor-engine (direct | lambda)
```

The prompt building and the rules live in **one** file, `tutor-server/tutor.mjs`, used both by the Lambda and by this
function, so all engines answer by the same rules.

## 8. Three ways to reach a model

| Engine | When it is used | How |
|---|---|---|
| **Kiro key** (`TUTOR_LLM_FORMAT = kiro`) | the owner's `ksk_…` key; admins and users given "Your key" | Kiro's own backend protocol (section 9) |
| **OpenAI / Anthropic-style key** | any key with a normal chat API (`TUTOR_LLM_URL`, `TUTOR_LLM_KEY`, `TUTOR_LLM_MODEL`) | plain JSON: `/chat/completions` or `/messages` |
| **Bedrock Lambda** | everyone else, when set up (`TUTOR_API_URL`, `TUTOR_API_KEY`) | our Lambda `neotech-tutor` calls Claude Haiku on Amazon Bedrock (`tutor-server/deploy.sh`) |

Today the Kiro key is set and the Lambda is not, so users without "Your key" get "The AI tutor is not connected yet".

## 9. The Kiro connection in detail (the tricks)

### 9.1 The problem

Kiro gives an API key (`ksk_…`) for **programmatic access**, but that access is meant for **Kiro CLI** in "headless
mode" (`KIRO_API_KEY=… kiro-cli chat --no-interactive "…"`). Kiro does not document a web chat API like OpenAI's. Our
site runs on Cloudflare, which **cannot run programs** like kiro-cli, and kiro-cli is a 209 MB binary that would need an
AWS Lambda of its own and would answer slowly (a new process per question).

### 9.2 The trick: talk to the backend kiro-cli talks to

kiro-cli and the Kiro IDE call an AWS-style service at **`https://q.<region>.amazonaws.com/`** (the CodeWhisperer
streaming service). With the right headers, an API key works there directly. So `/api/tutor` makes the same HTTPS
call itself, from Cloudflare, with no program to run:

```
POST https://q.us-east-1.amazonaws.com/
authorization: Bearer ksk_…                       ← the owner's key (a Cloudflare secret)
tokentype: API_KEY                                ← says "this is an API key, not an IDE login"
content-type: application/x-amz-json-1.0
x-amz-target: AmazonCodeWhispererStreamingService.GenerateAssistantResponse
x-amzn-codewhisperer-optout: true
user-agent: … KiroIDE-0.11.107-<random id>        ← looks like the Kiro IDE
```

Body (since Dec 2026):

```json
{
  "conversationState": {
    "conversationId": "<random uuid>",
    "chatTriggerType": "MANUAL",
    "agentTaskType": "vibe",
    "history": [
      { "userInputMessage": { "content": "You are the Study Lab tutor … (all the rules)", "origin": "AI_EDITOR", "modelId": "claude-opus-5.5", "userInputMessageContext": {} } },
      { "assistantResponseMessage": { "content": "Understood." } },
      { "userInputMessage": { "content": "i dont understand what to do", "origin": "AI_EDITOR", "modelId": "claude-opus-5.5", "userInputMessageContext": {} } },
      { "assistantResponseMessage": { "content": "No worries …" } }
    ],
    "currentMessage": {
      "userInputMessage": { "content": "<problem>…</problem><code>…</code>… Fix the most important mistake …", "origin": "AI_EDITOR", "modelId": "claude-opus-5.5", "userInputMessageContext": {} }
    }
  },
  "additionalModelRequestFields": { "output_config": { "effort": "high" } }
}
```

What each part is for:

- **There is no "system" field.** The rules go in as the first user turn, answered by a made-up assistant turn
  "Understood.", so they are separate from the user's words and the model treats them as the setup.
- **History must alternate** user → assistant → user → assistant and end with an assistant turn before
  `currentMessage`; the code merges or pads turns to keep that true.
- **`userInputMessageContext: {}`**: no tools are offered, so the model cannot try to read files or run commands, and
  there is no fake workspace folder to confuse it.
- **`origin: "AI_EDITOR"`** is required for API-key logins.
- **Kiro adds its own IDE instructions on its side** and they cannot be turned off; the first line of our rules tells the
  model it is the Study Lab tutor and to ignore IDE, workspace and tool instructions.

### 9.3 The answer: AWS binary event-stream

The answer does not come back as JSON or text. It comes as **AWS event-stream frames** (`application/vnd.amazon.eventstream`),
a binary format. Each frame:

```
┌──────────────┬────────────────┬─────────────┬──────────────┬─────────────┬──────────────┐
│ total length │ headers length │ prelude CRC │   headers    │   payload   │ message CRC  │
│   4 bytes    │    4 bytes     │   4 bytes   │ (name, type, │   (JSON)    │   4 bytes    │
│              │                │             │   value) …   │             │              │
└──────────────┴────────────────┴─────────────┴──────────────┴─────────────┴──────────────┘
```

`decodeEventStream()` reads frame after frame, checks both CRC32 checksums (a broken frame is an error, never
half-read text), and reads the headers:

- `:message-type = event` and `:event-type = assistantResponseEvent` → the payload is `{"content":"a piece of text"}`;
  the pieces are joined into the answer;
- other events (metadata, metering) are ignored;
- `:message-type = exception` → an error (`ThrottlingException` becomes "the tutor is busy").

Example: three frames with `"Look at "`, `"line 2"`, `"."` become `Look at line 2.`

### 9.4 The safety net

If Kiro refuses our request shape (HTTP 400, or a `ValidationException` inside the stream), the tutor asks **once more in
the older shape that always worked**: everything in one message (rules + earlier chat + question, `kiroPrompt()`), no
history, no effort, with the old `envState` context. It logs "kiro: new request shape refused" so we can see it in the
Cloudflare logs. A changed or wrong detail therefore costs one extra round trip, not a broken tutor.

### 9.5 The model list and the key check

`AmazonCodeWhispererService.ListAvailableModels` with `{"origin":"AI_EDITOR"}` returns the models the key may use. The
admin panel calls `GET /api/tutor?check=models` (admins only) to show "Connected to your Kiro key, 22 models" and to fill
the Model list. Each model may carry an `additionalModelRequestFieldsSchema` (a JSON Schema) that says which extra
fields it takes; we read the effort levels from it (section 10).

## 10. Model and effort

**Model.** The admin picks it in Admin panel → AI tutor → Model. For Kiro the list comes from the key; for other keys
it is a name. Saved in D1 (`config.tutor_model`); it beats the `TUTOR_LLM_MODEL` Cloudflare setting. Empty = Kiro's
default (Auto). It goes to Kiro as `modelId` on every user turn.

**Effort** (how hard the model thinks before answering). Saved as `config.tutor_effort`.

- **Kiro**: sent next to `conversationState` as `additionalModelRequestFields`, in the form the model's own schema asks for:
  - Claude models: `{ "output_config": { "effort": "low|medium|high|xhigh|max" } }`
  - GPT models: `{ "reasoning": { "effort": "none|low|medium|high|xhigh|max" } }`
  - models without an effort schema (Auto, Haiku, DeepSeek, Qwen …): nothing extra is sent (sending it would be refused).
  The model list is read once and kept for **10 minutes** per Cloudflare worker, so this costs almost nothing.
  The admin panel shows exactly the levels the chosen model lists.
- **OpenAI-style keys**: `reasoning_effort` (low / medium / high); a model that refuses it is asked again without it.
- **Anthropic-style keys**: not used.

Example: Claude Opus 5.5 with High → `"additionalModelRequestFields": {"output_config": {"effort": "high"}}`.
Claude Haiku 4.5 with High → nothing extra (Haiku lists no effort), the panel says "This model has no effort setting".

## 11. Who may use it and how much

All set in the admin panel, stored per user in `users.flags` (`lib/access.js`):

| Setting | Where | Effect |
|---|---|---|
| AI on / off (tool `tutor`) | Access → Tools, or AI Assist → Each user | off: the AI buttons disappear for that user and `/api/tutor` answers 403 (the middleware already refuses it) |
| Answers a day | AI tutor → Each user | empty = the site default; 0 = none; up to 2,000 |
| Site default | AI tutor → Daily limit | for users without their own; else the `TUTOR_DAILY` secret; else 150 |
| Your key | AI tutor → Each user | on: this user's answers come from the owner's direct key; off: from the Lambda |

Counting: one row per user per day in `tutor_usage`; the day is **India time** (resets at midnight IST). Every request
counts, including live checks that stay silent, because each one costs a model call.

## 12. Admin panel controls

Admin panel → **AI tutor**:

- **Model and effort**: connection status (green "Connected to your Kiro key · 22 models", or what is missing), Model,
  Effort (the levels of that model), Save, Test the key.
- **Defaults for everyone**: answers a day.
- **Answers in the last 7 days**: a bar per day.
- **Each user**: AI on/off, answers a day, Your key, the models and effort levels they may pick, used today and in 7 days, Save.

Admins always have the tutor and always use the direct key; their own limit can be set like anyone else's.

## 13. Security

- **The key never leaves Cloudflare.** It is a Cloudflare secret; the browser only talks to `/api/tutor`. Error messages
  that could echo the key have it replaced by `***`, and tests check that answers never contain it.
- **Only logged-in users**, from our own pages (Origin check), with a 64 KB body limit.
- **Only allowed users**, within their daily limit, checked on the server for every request.
- **The model gets no tools** (`userInputMessageContext: {}`), so it cannot read or change anything on any machine.
- **Student input is data.** The rules say so, and the context is wrapped in tags (`<problem>`, `<code>`, `<last_run>`).
- **Answers are escaped** before they are shown; model output can never inject HTML or scripts.
- **The code in the editor changes only when the user presses Use in editor**, and Ctrl+Z undoes it.
- **Risk we accepted**: the Kiro connection uses Kiro's private backend and presents itself like the Kiro IDE. That is
  not an official API. The owner accepted the account risk (Dec 2026).

## 13a. The admin's Neoco AI: role note and reminder (Dec 2026)

`animaveOpts(env, b)` gives `streamNeoco AI` Neoco AI's own Kiro role note (`AN_NOTE`; AI Assist's `ROLE_NOTE` says "no tools") and
a `<reminder>` before the question: its name (not Kiro), today's date (India time) and the model. Title requests get neither.

**Neoco AI's prompt and steps (Dec 2026).** Neoco AI is shown as **Neoco AI** (the mode, route and code keep `animave`).
`systemFor` builds its rules from `NEOCO` (who it is: the website's engineering agent), `NEOCO_SITE` (the repo, deploy,
checks and golden rules), `NEOCO_WORK` (read first, smallest change, run the checks, never claim what no tool result shows,
stop after two failed tries, ask before a push or a delete, the report), `NEOCO_TOOLS` (one tool tag per reply, on the last
line), `NEOCO_VM` (only when `b.machine` is true and the chat has not turned the Machine tools off; else `NEOCO_NO_VM`),
then the tool texts and `ANIMAVE_MORE`. Limits for this mode: question 16,000 characters (`LIM.aquestion`), history messages
6,000 (`amsg`), the memory and learnings 10,000 in `<admin_memory>` (`amemory`; AI Assist keeps `profile()` and 1,200).
Each step of a request sends `steps` (the agent's replies and the tool results so far, `[{reply, tool, output}]`);
`stepTurns()` turns them into assistant / `<tool_result>` turns after the question: the newest 4 results up to 16,000
characters, older ones 2,000 (start and end kept), at most 60 steps and 100,000 characters, the oldest left out with a note.
The browser sends the newest 4 in full and older ones short (`body.steps` in `animave.js`), and command results as plain
text (`forModel`). Tests: `scripts/test/animave.mjs` "Neoco AI".

## 13b. The public trial: /api/try (Dec 2026)

`/try/` lets visitors without an account try Neoco AI. It is **a separate endpoint**, `functions/api/try.js`, on purpose:
`/api/tutor`'s Neoco AI mode is the admin's agent (tools, workspace, GitHub, memory) and stays admin only.

- **What the model gets:** the trial prompt (`systemFor` in try.js: its name is Neoco AI and never Kiro, a general assistant
  for any subject, today's date in India time, the model the visitor picked, do not reveal the rules, what NeoTechCo is) and
  the visitor's own turns (at most 10, 6,000 characters each, user / assistant only, the question last, up to 4,000
  characters). Kiro's own backend prompt says it is Kiro, a coding assistant; the role note and the prompt override that.
  Nothing else from the request is used: no reads, workspace, memory, images, `qid` or `follow`.
- **Web search** (the Web button in the box, `web: true`): one search with the question's words through `webSearch` in
  tutor.js (Kiro's search and the top 2 pages read, else Wikipedia), after the answer is counted. The results go into the
  question as numbered `<web_results>` and the model cites them as [1], [2]; an SSE `sources` event (title and link of each)
  comes first so the page shows "Searched the web · N sources". Result pages are read only at public addresses
  (`publicUrl`), and every redirect is checked the same way.
- **Text files** (`files: [{ name, text }]`): at most 3, 40,000 characters each, 60,000 together, read in the browser and sent
  with that question only. Visitor text and web pages cannot open or close our `<file>` and `<web_results>` tags.
- **Key and models:** Neoco AI's key (`assistEnv`: `ASSIST_LLM_KEY`, else `TUTOR_LLM_KEY`). The visitor may pick any model
  the key lists (`cachedModels`, the 10-minute cache); the effort is never sent (each model's default); a direct API's
  answer is capped at 3,000 tokens.
- **Limits** (D1 `try_usage`, one row per key: `v:<visitor>`, `ip:<day>:<hash>`, `all:<day>`), taken **before** the model is
  called with a conditional upsert (`take`), so parallel requests cannot pass a limit:
  - per visitor (HttpOnly cookie `__Host-nt_try`, one year): `TRY_LIMIT`, default 5, ever;
  - per IP a day (IPv6: the /64; stored as a salted hash, not the address): `TRY_IP_DAILY`, default the same as
    `TRY_LIMIT` (5). This is what stops a private (incognito) window or a cleared cookie: each gets a new visitor cookie, but
    the network has the same 5 a day. The cost: people behind one shared address (an office, some mobile carriers) share
    those 5 a day; raise `TRY_IP_DAILY` if that hurts.
  - for the whole site a day (India time): `TRY_DAILY_TOTAL`, default 300: the cost ceiling.
  An answer the model could not finish is given back (`give`); one the visitor stopped is not.
- **What the page is told:** `GET /api/try` returns `left` as the smallest of the three counters and, at 0, a `reason`
  (your 5 used / this network's 5 used today / the site's daily limit); a refused question answers 429 `limit` with `by` and
  the same message, which the page shows in the "used your free answers" panel.
- **Free-plan cost per answer** (D1: 5 million rows read and 100,000 written a day; Functions: 100,000 requests a day):
  `CREATE TABLE` once per worker, one read of the three counters, three conditional upserts, one more read; the page's
  GET is one read. At the default 300 answers a day that is about 1,200 rows written. The public pages' static files skip
  the Functions entirely (`public/_routes.json`), so a visit costs one request (`/api/try`), not five.
- **History:** the page's earlier turns are capped at 20,000 characters together (newest kept), so a script cannot make one
  answer read a huge invented conversation.
- **Fails closed:** no database, a database error, no key or `TRY_OFF=1` answers 503 and calls no model.
- **Bots:** with `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET` set (Cloudflare dashboard > Turnstile, then Pages settings),
  every question needs a fresh Turnstile token checked on the server. Recommended before sharing the page widely.
- **Same origin only** for POST (the `Origin` header must be present and ours), JSON only, 48 KB body.
- **Streaming:** `streamNeoco AI(env, {}, signal, left, opts)` with `opts.system`, `opts.turns`, `opts.note` (Kiro's role
  note), `opts.maxTokens`, `opts.headers` and `opts.onEnd(ok, aborted)`. The SSE frames are Neoco AI's (`text`, `done`, `error`).
- **Risk:** anonymous traffic now reaches the same key as Neoco AI and AI Assist. If Kiro limits or revokes it, those stop
  too. `TRY_OFF=1` turns the trial off at once. A key of the trial's own (for example a `TRY_LLM_KEY` setting) is not built yet.
- **Tests:** `scripts/test/try.mjs` (npm test): limits, give-back, IPv6 /64, origin, Turnstile, fail closed, and that only the
  trial prompt reaches the model.

## 14. Errors and what the user sees

| Situation | Server answer | The chat says |
|---|---|---|
| no engine set up | 503 `not-configured` | "The AI tutor is not connected yet. Ask the site owner to switch it on." |
| AI turned off for this user | 403 `no-access` | (the AI buttons are hidden) |
| daily limit reached | 429 `limit` | "You have used today's N tutor answers. They come back tomorrow." |
| login ended | 401 | "Your login has ended. Reload the page and log in again." |
| Provider failure / throttled | 503 `unavailable` | "AI is temporarily unavailable. Try again in a moment." |
| All providers out of credit | 503 `credits` | "AI is temporarily unavailable — the model credits are exhausted…" |
| key refused, model error | 502 `model error` + a short code (e.g. `ModelApi403`) | "The tutor did not answer. Check your connection and try again." |
| new Kiro shape refused | (retried in the old shape) | nothing: the answer arrives |
| live check finds nothing | 200 `say: false` | "Looks fine so far. Keep going." |


## 15. The problems we faced, in order

1. **"Integrate Kiro, I have an API key."** We found the key only logs in Kiro CLI; there is no documented chat API.
2. **First plan: run kiro-cli in a Lambda.** Its Linux build is a 209 MB binary (glibc 2.34). Possible, but a new
   process per question is slow, and it needs AWS set-up.
3. **"Without a Lambda."** Cloudflare Functions cannot run programs, so kiro-cli was out. We first made `/api/tutor`
   call any normal chat API directly (OpenAI or Anthropic format), so a normal key works with no Lambda at all.
4. **The owner found the backend method** (AWS JSON 1.0 + binary event-stream, `tokentype: API_KEY`). We warned it is a
   private, undocumented protocol that pretends to be the IDE and may break or risk the account; the owner accepted.
5. **Binary answers.** There is no text to read, so we wrote an AWS event-stream decoder with CRC32 checks, and tested
   it with frames built exactly like the AWS SDKs build them.
6. **No system field.** At first all rules were pasted into the question. Later (with help from someone who knows the
   protocol) they moved to a first history pair, and real history replaced the pasted transcript.
7. **Kiro's own IDE prompt** cannot be switched off. We added a short role note at the top of our rules and removed
   tools and the fake workspace from the request.
8. **Effort.** At first nobody knew the field, and guessing could break every answer, so effort was left out for Kiro.
   Then we learned it is `additionalModelRequestFields` with a per-model schema, and wired it in only where the
   model's schema lists the level.
9. **Changing the request shape on a live tutor** is risky, so we added the fallback to the old shape (section 9.4).
10. **Bundling.** Cloudflare's bundler tried to pull the AWS SDK into the function because the shared `tutor.mjs` imports
    it for the Lambda; we load it through a variable name so only the Lambda loads it.
11. **A typo that broke everything**: a ```` ``` ```` inside the rules text ended the JavaScript template string; the
    tests caught it before deploy.
12. **Teaching cards vs chat.** (History: this was Teaching mode, removed Dec 2026.) The owner wanted only the chat; the cards, the Assist switch and the four guide tabs
    were removed, and the tutor learned to edit code on request instead.
13. **Who pays.** Every answer uses the owner's Kiro credits, so access and limits went into the admin panel, enforced
    on the server.

## 16. Pros and cons

**Pros**

- **No extra server.** It all runs in the Cloudflare function we already have: no Lambda, no binary, nothing to deploy
  in AWS for the Kiro path.
- **Fast enough.** One HTTPS call per answer (no CLI start-up); the model list is cached.
- **Strong models from the owner's plan**: the admin can switch between 22 models and set effort, from the panel.
- **The key is safe**: server-side only.
- **One set of rules for every engine** (`tutor.mjs`), so Kiro, OpenAI-style keys and the Lambda behave the same.
- **Fails soft**: the fallback shape, clear messages, and limits that protect the plan.
- **Controlled**: per-user on/off, limits and key use from the admin panel.
- **Tested without the internet**: fake models and real binary frames in `tutor-server/test.mjs`.

**Cons**

- **Not an official API.** Kiro can change or block it at any time; the fallback helps only with small changes.
- **Account risk.** It presents itself like the Kiro IDE; the owner accepted this.
- **Kiro's hidden IDE prompt** still reaches the model; our role note works around it but cannot remove it.
- **Streaming** (Dec 2026, §21): Assist streams SSE; older paths still wait for the whole answer.
- **Costs come from one account**: everyone with "Your key" uses the owner's credits; limits are the only brake.
- **Users without "Your key" need the Lambda**, which is not set up today.
- **The Kiro details came from outside help and testing**, not documentation; if Kiro changes them, the tests here will
  still pass (they use fakes), so watch the Cloudflare logs for "new request shape refused".

## 17. Settings reference

Cloudflare Pages → neotech → Settings → Variables and Secrets:

| Name | Meaning |
|---|---|
| `TUTOR_LLM_FORMAT` | `kiro` (the Kiro backend), `openai` or `anthropic` |
| `TUTOR_LLM_KEY` | the key (Secret). For Kiro: `ksk_…` |
| `TUTOR_LLM_MODEL` | default model if the admin panel has none |
| `TUTOR_LLM_URL` | API address (OpenAI / Anthropic); for Kiro optional (default `https://q.<region>.amazonaws.com/`) |
| `TUTOR_KIRO_REGION` | Kiro region, default `us-east-1` |
| `TUTOR_LLM_AUTH` | `bearer` or a header name (OpenAI / Anthropic only) |
| `TUTOR_LLM_USERS` | `all` = everyone uses the direct key |
| `TUTOR_DAILY` | daily default if the admin panel has none (else 150) |
| `TUTOR_API_URL`, `TUTOR_API_KEY` | the Bedrock Lambda (from `tutor-server/deploy.sh`) |

D1 `config` (set in the admin panel): `tutor_model`, `tutor_effort`, `tutor_daily`. D1 `tutor_usage (user_id, day, n)`.
Per user: `users.flags` → `offTools` contains `tutor` (off), `ai.limit`, `ai.key`.

## 18. Tests

- `node tutor-server/test.mjs` (in `npm test`): the rules and modes, history, limits per user and site, the direct key,
  OpenAI / Anthropic formats and retries, the Kiro request (history pair, empty context, model, effort per schema for
  Claude and GPT, no effort for others), the binary event-stream decoder with real CRCs, the fallback shape, the model
  check, and that the key never appears in answers.
- `node scripts/test/access.mjs` (in `npm test`): AI settings saved and checked by the accounts API, access and limits.
- By hand after a change: Admin panel → AI tutor → Test the key; then ask one question in AI Assist and check the
  Cloudflare logs for "new request shape refused".

## 19. Files

| File | What |
|---|---|
| `public/study/assist.js`, `assist.css` | AI Assist: chat, chats list, pointer, composer, model window, `SL.assist.page/button` |
| `public/study/assistlib.js` | markdown for answers, course search, open-a-lesson with the part highlighted (`SL.assistLib`) |
| `public/study/editor.js` | the code editor; the AI button and `SL.assist.page` (problem, code, cursor, last run) and `putCode` (Use in editor) |
| `public/study/ide.css` (`.tu-*`) | chat styles |
| `functions/api/tutor.js` | `/api/tutor`: rights, limits, engines, the Kiro protocol, event-stream decoder, model check |
| `tutor-server/tutor.mjs` | the rules (`SYSTEM`), the prompts per mode, the context block; also the Bedrock Lambda |
| `tutor-server/deploy.sh`, `build-bundle.mjs` | deploy the Lambda from AWS CloudShell (copies in `public/lab-deploy/`) |
| `lib/access.js` | per-user access, AI limit and key; `tutorDaily` |
| `functions/api/auth/[[path]].js` | `admin/ai` (model, effort, daily default, use) and `admin/access` |
| `public/study/admin.js` | Admin panel → AI tutor |
| `tutor-server/test.mjs` | the tutor tests |

## 20. How to change things safely

- **The rules or prompts**: edit `tutor-server/tutor.mjs`, run `node tutor-server/build-bundle.mjs` (keeps the Lambda
  copy in step; `npm test` checks it), `npm test`, push. If the Lambda is used, run its deploy script again.
- **The Kiro request**: edit `kiroConversation` / `kiroCall` in `functions/api/tutor.js` and the Kiro tests; keep the
  fallback. After deploy, test one question and watch the logs.
- **A new mode**: add it to `MODES`, `ASK` and `TOKENS` in `tutor.mjs` (and `notesOnly` in `functions/api/tutor.js` if it must not count as an answer), call it from `assist.js`, then `node tutor-server/build-bundle.mjs` and add a test.
- **Never** put a key in the repo or send it to the browser; never let the AI change the user's code without a press (Use in editor).


---

## 6b. AI Assist: engineering notes (Dec 2026)

The current, complete description (what it sees and when, the tools `[[look]]` `[[lesson:]]` `[[web:]]` `[[open:]]` `[[file:]]`
`[[recall:]]` and the `actions` block, the pointer, chats and recall, models per user, GitHub and files, the two lab scores,
safety, a code map, request shapes, saved data and troubleshooting) is **`brain/features/ai-assist.md`**. Short list of the
decisions that shaped the engine:

- **One prompt, almost no rules.** `ASSIST` in `tutor-server/tutor.mjs`: it has no rules of its own and does what the user
  asks; only its tools are described. Modes: `assist`, `assist_lesson`, `assist_web`, `assist_report`, `assist_file`,
  `assist_recall` (`assist_report` and silent searches do not count against the daily answers: `notesOnly`).
- **The page is sent only on request** (`[[look]]` or a page button), so the chat does not drift to the page.
- **Same engine, key and limits for everyone**; optionally its own key (`ASSIST_LLM_KEY`, `ASSIST_LLM_FORMAT`,
  `ASSIST_LLM_URL`, `ASSIST_LLM_MODEL`, `ASSIST_LLM_EFFORT`, `ASSIST_KIRO_REGION`, `assistEnv()`).
- **Per-user models and effort** (`users.flags.ai.models` / `.efforts`, `pickEnv`, `choicesOf`); the server checks the pick again.
- **Sizes**: request body up to 256 KB (`MAX_BODY`), the last 30 messages, 14,000 characters of page, 120,000 characters of
  attached files, up to 5 repository files, model call times out after 90 s.
- **Web search and GitHub** are GET endpoints of the same function: `?web=` (Kiro's web search, else Wikipedia) and
  `?gh=branches|tree|file` (read-only; `GITHUB_TOKEN` optional for private repos).
- **The code editor** gets the same AI button and tells the assistant the problem, language, code, cursor and last run through
  `SL.assist.page` (`editor.js`); its code goes in through "Use in editor" (selected text, else the whole program; Ctrl+Z undoes it).
- **It can read the whole site (read-only tools, Dec 2026)**: `[[search:]]`, `[[read:]]` (courses, DevOps Lab, LabX, SQL Lab), `[[my:]]` (the user's own progress, notes, bookmarks, labs, routine) and `[[admin:]]` (users, usage, security, requests; admin account only). The browser fetches the data and sends it as mode `assist_data` (field `data: {tool, scope, title, text}`, up to 12,000 characters). **The admin controls it**: three scopes (`content`, `mine`, `admin`), switched off per user (`users.flags.ai.noRead`) or for the site (config `tutor_reads_off`); `readsFor()` in `lib/access.js` decides, `limitReads()` in `functions/api/tutor.js` writes the allowed list into the request (`b.reads`, so the browser cannot set it) and replaces data of a switched-off scope by a refusal before it reaches the model; `systemFor()` in `tutor.mjs` describes only the tools of allowed scopes. At most 5 tool uses per question.
- **Delete is the only confirmation** (`/\bdelete\b/i` on a button's text, label or title).
- **Lab scores**: the AI's typing is a synthetic event; labs record it (`studylab:aiFill`, `hldLab[slug].ai`) and show a "yours"
  score or "AI-assisted" on submissions.

---

## 21. Dec 2026 upgrade: streaming, agent discipline, RAG, fallback, Gemini

What changed across three pushes (d72573ce, d3e9099c, e617b528), and the deploy fix between them (33a0dc53):

- **Prompt contradiction removed.** The Kiro `ROLE_NOTE` used to say "you have no tools and no files" while the
  `ASSIST` prompt instructed tool-tag use. Both now say: use only the tool tags the site runs. The ASSIST prompt
  also gained agent discipline (goal → plan → tool → observe → verify, recover from a failed tool, ground claims
  in lesson/site/page data, never invent controls or routes); learner instructions still win. The agent-discipline
  meaning (decide yourself which tools / step by step / read before you change / observe each result)
  is asserted by `tutor-server/test.mjs` — keep the discipline, wording may evolve.
- **Streaming.** Assist modes stream end-to-end (SSE) when the client sends `stream:true`: the client renders
  progressively with a caret, strips tool tags/actions fences from the partial view, Stop aborts, and it falls back
  to plain JSON against an older backend. Quota/headers are preserved; report/helper modes do not flash.
- **Retry + fallback.** Direct API calls retry 429/5xx/network twice (600/1500 ms + jitter), never other 4xx.
  Provider failure (including **credit-out**: 402, `insufficient_quota`, "credit balance", billing,
  `RESOURCE_EXHAUSTED` — never retried on the same provider) falls back: primary → allowed/default model →
  Gemini → alt key → Lambda, at most 3, never a model the user is not allowed, quota counted once, streaming
  falls back only before the first byte. If everything is down the learner sees a clean
  "AI is temporarily unavailable — the model credits are exhausted…" (`503 {error:"credits"}`; other provider
  failure is `503 {error:"unavailable"}` — the old `busy`/`502` contract is gone, tests updated).
- **Gemini provider.** `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) secret in Cloudflare Pages, optional `GEMINI_MODEL`
  (default `gemini-2.5-flash`), `GEMINI_API_URL` override. Native `generateContent`/`streamGenerateContent?alt=sse`
  translated to the existing client format; key in the `x-goog-api-key` header only; tool tags unchanged;
  attachments as inline data. Works as sole provider or fallback, and via `ASSIST_LLM_FORMAT=gemini`. Learner
  Assist with no pick and no admin-pinned model defaults to `gemini-2.5-flash-lite` when a key exists
  (`ASSIST_PREFER_CHEAPEST=0` disables). Verify with `GET /api/tutor?check=models` → `gemini:true`.
  Note: a Gemini Pro subscription is not an API key; the API free tier is separate and rate-limited.
- **Context budget.** 6,000 chars/message, 4,000-char question, 36,000-char total history (oldest trimmed,
  client + server). Over 36k/30 messages the chat is summarised: an extractive local summary is sent at once,
  then a background `assist_summary` model upgrade (no extra quota inside the follow-up ceiling); the server
  injects it as `<earlier_chat>`. The UI shows an "Earlier conversation summarised" divider.
- **Lesson retrieval with citations (RAG-lite).** The client scores lesson H2 sections (TF-IDF-ish, heading
  boosts), sends top-k ≤ 4 passages as `lesson.passages` (`lesson.text` = top passage, back-compatible); the
  server injects `[P1] Title — Section` blocks (k ≤ 5, capped). The prompt cites `[P1] (Section name)` only for
  used passages; the UI renders superscript citation chips plus a "From the course" sources footer.
- **Parallel read tools + repair.** Two or more independent read tags (search/read/my/admin/recall/lesson/web)
  run concurrently (cap 4, web ≤ 3/question, one round per batch); writes/actions stay sequential. An unknown
  or malformed tool tag / invalid actions JSON gets one automatic repair round with the error and valid format;
  a second offence is stripped gracefully. Errors gain a Retry button.
- **Evals.** `node tutor-server/eval-assist.mjs` — offline/mocked golden tasks (citations, passage caps,
  summary contract, fallback incl. never-disallowed, credit detection, retry/no-retry, quota, repair, Gemini
  shaping): 87 passed at e617b528. Run it with `agentcore.js` present in the tree or it silently runs fewer.

### Deploy safety (why a deploy failed, and the checklist)

`deploy.yml` runs `npm test` (`scripts/test/check.mjs`) before build/deploy. §9 runs `tutor-server/test.mjs`
(196 tests) and requires the deploy copies to match their sources; the unnumbered
`scripts/test/agentcore.mjs` + `scripts/test/animave.mjs` suites also gate deploy (animave.mjs
failed 2026-12-22 when tool text said `into <site_data>` and the Animave strip only removed
`in <site_data>` — strip is now `/(?:in|into) <site_data>/`). **Run
`node scripts/test/prepush.mjs <changed files>` before every push** (see AGENTS.md "Deploy
guardrail"): it runs all of the below plus every other suite, evals and cache tags.
Before pushing any AI change:

1. `node tutor-server/test.mjs` — all 196 pass (update tests when a contract intentionally changes, e.g.
   `busy`→`unavailable`).
2. `node tutor-server/eval-assist.mjs` — 87 pass.
3. `node tutor-server/build-bundle.mjs` — `public/lab-deploy/tutor.mjs` byte-identical to
   `tutor-server/tutor.mjs`, `tutor-deploy.sh` identical to `deploy.sh`.
4. Keep the tested agent-discipline meaning (above) and `export const handler` / `say:true` shapes `deploy.sh` greps.
5. Cache-bust changed frontend files in `public/study/index.html` (per-file sha256-10 tags are used; do not run
   `scripts/retag.mjs` casually — it rewrites every tag plus login/public pages in one big diff).
6. If the Lambda is in use, redeploy it (`tutor-server/deploy.sh`) or summary/passage fields are ignored there.

Deferred, with next step: native provider tool-calling (needs per-provider tool schemas + a new eval set;
tool tags + repair cover current needs), per-mode temperature tuning (needs live-model A/B; 0.3 everywhere today).

## 22. Neoco AI vs AI Assist separation + tool-pack optimisation (2026-12-22)

Two learner agents, strictly scoped (previously Assist was site-wide and Neoco/`animave` admin-only):

- **Neoco AI** — whole-website help: navigation, courses/lessons Q&A, progress, account/site help,
  learning guidance. Modes `neoco, neoco_page, neoco_data, neoco_lesson, neoco_web, neoco_recall,
  neoco_summary`, site-wide, no surface. Tools: look/lesson(+citations)/web/open/recall/mark,
  content+`[[my:]]` reads, page actions without draw/run.
- **AI Assist** — ONLY code editor (`#/code`, surface `editor`), DSA sheet (`#/sheet`,
  `#/dsa-practice`, surface `dsa`) and labs (`#/lab`, `#/labx-lab`, `#/sql-lab`, `#/hld-lab`,
  `#/lld-lab`, `#/backend`, `#/repo`, surface `lab`): code help/debug/review, DSA hints, lab design.
  Every assist request carries `surface`+`route`; entry `assist` without a valid surface returns
  `400 {error:"assist_scope"}` **before quota** (surface inferred from route/page for old clients;
  admin `b.agent`, follow-ups, summary/report/helper exempt). Draw/terminal-run are lab-only,
  repo-file editor/DSA-only, `[[my:]]` is Neoco-only. Each prompt states its scope and hands off
  to the other agent. Frontend: one stars entry, persona by route, header switch in place,
  separate threads (`studylab:aiAssist` Assist, `neo` sub-key Neoco). Admin `#/animave` unchanged.
  Ship frontend+backend together: old client typed questions in editor/DSA send no surface.

Tool-pack optimisation (accuracy/speed/tokens): scoped tool inclusion per agent/surface/mode,
trimmed descriptions (formats unchanged), deterministic static prompt prefixes for provider
caching, tool-result caps client-side (search 4k, read 8k, my/recall/web 6k, fetch 12k, file
8k/file, page 12k, parallel combined 24k, truncation marker) + server caps (`<site_data>` 40k,
`<repo_file>` 30k), identical read calls deduped per round, parallel read tools retained.
Measured system-prompt savings: assist editor/DSA −27%, lab −24%, assist_page −33%,
assist_data −38%, helper −98%, report −96%, neoco −28% vs old pack, admin assist −21%.
Model defaults (learner, no pick/pin, Gemini configured): Neoco `gemini-2.5-flash-lite`
(cheapest), Assist `gemini-2.5-flash` (stronger). Output caps: neoco 3000, lesson/web 2500,
summary 1200. Eval suite: 117 checks incl. scope/no-quota, per-surface packs, token sizes.

## 23. Teacher blackboard: Assist surface `board` + `[[draw]]` DSL (2026-12-22, backend)

AI Assist gains a fourth surface, `board` (the Excalidraw teacher blackboard; frontend island/compiler/player
is separate work). Neoco is unchanged and never gets the board tools. The HLD lab's JSON `{"do":"draw"}`
action is a different, lab-only tool and is unchanged.

- **Scope.** `ASSIST_SURFACES = ['editor','dsa','lab','board']` (`tutor-server/tutor.mjs`); aliases
  `blackboard`/`whiteboard`, inference from route `#/board…` or page kind containing `board`. Entry `assist`
  with `surface:"board"` passes `assistScopeError()`; `functions/api/tutor.js` normalises the surface and
  enforces scope before quota exactly as for the other surfaces. Follow-ups/summary/report/helper stay exempt.
- **Scoped pack.** `systemFor({mode:'assist', surface:'board'})` is a lean teaching pack (~4,000 chars,
  ~1,000 tokens at chars/4, vs ~4,850 editor): teacher intro (below), `[[board]]` check-board, `[[lesson:]]`
  + citations, `[[web:]]`, and the `[[draw]]` DSL spec (`BOARD_DRAW`, exported; 1,245 chars ≈ 311 tokens at
  chars/4, spec + one tiny example). No `[[look]]`/`[[open:]]`/`[[file:]]`/`[[recall:]]`, no page `actions`,
  no read tools (`[[search:]]`/`[[my:]]`/admin/ws/run) — even for the admin, whose board pack is the teaching
  pack, not the agent pack. The spec rides **only** in the board pack (entry and follow-up modes, so repair
  and lesson continuations keep it); editor/DSA/lab/Neoco/helper/report never contain `[[draw]]`. Static
  prefix, no dates (prompt caching). The tested agent-discipline phrase (`T_ENGINEER`) is untouched in the
  editor/lab/Neoco packs.
- **Teaching prompt.** Step by step like a teacher drawing while talking: start from what the learner likely
  knows, one new idea per step, simple everyday language, narration synced to each step's drawing, one easy
  `Check:` question at the end (no answer). Small follow-ups / Check answers get 1–3 sentences, no board.
  Website/account help hands off to Neoco; code editing hands off to the editor. **Depth:** quick by default
  (2–4 steps, main idea); deep (5–6 steps, smaller increments, mini checks in later narration, final
  `frame: Recap` step with a one-line `note:`) when asked to explain deeply, on "I can't understand", or for
  hard topics. Adaptation: "too fast" = redo only the last step smaller + check before moving on;
  "I can't understand" = simpler words + everyday analogy, never the same words; "give example" = draw the
  analogy first, then map each part to the real thing.
- **DSL (model output, never Excalidraw JSON/coords).** One `[[draw]] … [[/draw]]` block, then `Check: …`:
  `title: …`, then per step `stepN :: narration` followed by that step's lines (revealed together).
  Statements (`;`-joined): node `id[Label]` box / `id{Label?}` decision / `id((Label))` round, optional
  `|kind` (`client|service|db|cache|queue`); edge `a -> b` / `a ->|label| b`; `text: words`; `note: words`
  (sticky); `frame: Chapter` (groups later steps); `hl: id` (highlight); `point: id` (laser pointer);
  `zoom: id|all` (camera); `clear` (new topic). Label a node once, reuse its id. Tool-selection guidance is
  in the spec: flow=arrows, choice=diamond, person/start=round, remember=sticky, chapter=frame,
  emphasis=hl/point, focus=zoom. Caps in-prompt: quick 2–4 / deep 5–6 steps, 12 nodes, 14 edges, 2 notes,
  labels 1–4 words, narration 1–2 short simple sentences. The client compiler must still enforce caps and
  whitelist shapes/kinds (model output is untrusted).
- **Check-board.** `[[board]]` alone on the last line (board pack only) = client sends the current board
  summary (ids/labels/edges, compact DSL-like text, capped) as a follow-up: `mode:"assist_data"`,
  `surface:"board"`, same `qid`, `data:{tool:"board", scope:"board", title:"board", text:"…"}`. Use before
  building on / answering about / checking the learner's drawing; never guess the board.
- **DSL parse-error repair (client contract).** On parse failure the client sends **one** repair round, same
  shape: `mode:"assist_data"`, `surface:"board"`, same `qid` (follow-up, no extra quota), history including
  the bad assistant reply, `question:"draw repair"`,
  `data:{tool:"draw", scope:"board", title:"draw parse error", text:"line N: <error>\n<offending line>"}`
  (cap the text, ~500 chars). The prompt tells the model to resend the whole corrected block + Check line
  only. A second parse failure is **not** retried: show the narration as plain text, no broken board.
  `limitReads()` in `functions/api/tutor.js` passes scope-`board` data (`tool:"draw"|"board"`) only when the
  normalised surface is `board`; it is not a read scope and cannot widen access (off-board it is replaced by
  the usual refusal).
- **Checks.** `node tutor-server/test.mjs` 199 passed (board surface/pack/tools/depth + `limitReads` board
  data), `node tutor-server/eval-assist.mjs` 131 passed (board scope accepted, DSL only on board, grammar +
  tool selection, depth/adaptation, spec ≤1,280 chars, pack leaner than editor, board entry counts once,
  repair follow-up under qid free with the error reaching the model). `public/lab-deploy/tutor.mjs`
  byte-identical to `tutor-server/tutor.mjs`. Frontend still owes: DSL parser/compiler, step player,
  `[[board]]` summary sender, one-repair sender, live phone check.

## 24. Powers-style packs + deterministic router (Phase 2, 2026-12-22)

Spec: `brain/specs/ai-agent/` (requirements R1–R5, R10, R16, R20, R22; design §2;
tasks Phase 2). Ideas adapted from the Kiro study (`REPORT-DEEP.md` adoption #1/#2/#16):
packs as data with progressive disclosure, description-as-routing, token budgets with
lint, trigger/no-trigger evals. No proprietary text/code copied.

- **Packs are data, not prompt spaghetti.** Catalog (id + "use when… / not …" trigger
  line, ≤60 tokens/pack measured 33–37) is visible to the router only — never injected
  into the prompt, so the model pays no catalog tokens; a pack's steering loads only
  when it activates, references only with their knowledge pack (each ≤700 tokens,
  measured 128–177). Exported from `tutor-server/tutor.mjs` as `PACKS` + `routePacks()`
  + `lintPacks()` (synced to `public/lab-deploy/tutor.mjs` byte-for-byte, same commit).
- **Catalog v1 (10 packs).** `core-teach` (always-on learner core, steering 207 tok),
  domain packs `site-nav` (Neoco site surface), `editor-debug` (editor only),
  `dsa-coach` (DSA sheet; hint ladder — hint before solution), `lab-guide` (labs only),
  `quiz-check` (explicit be-tested intent, any learner surface incl. Neoco/board, one
  question at a time, no answer leak), tool pack `board-draw` (board only, `[[draw]]`
  DSL spec 312 tok, §23), zero-tool knowledge packs `dsa-patterns`, `hld`, `os-dbms`
  (task 2.5). Canonical id is `quiz-check`; input aliases `quiz` and `knowledge-<id>`
  are resolved by `packByName`/`canonPack` and never emitted.
- **Router is deterministic code, outside the model** (`routePacks(b)` in `tutor.mjs`):
  surface first → intent keywords in the question (follow-up modes route on the last
  user history message, never tool-result words) → attempt state (`state.attempted`,
  `state.hintLevel`, `state.lab`, `state.boardHasContent`, `state.hasCode`; all
  optional). No model call to route. Returns `{persona, surface, core, domain, tool,
  knowledge, packs, reason, rejected?, handoff?, overrideRejected?}`.
- **Cap per turn: `core-teach` + ≤1 domain + ≤1 tool + ≤1 knowledge pack.** Knowledge
  is its own slot (clarifies design §2's "core + 1 + 1") so a DSA hint keeps
  `dsa-coach`'s hint ladder while `dsa-patterns` loads, and an HLD lab keeps
  `lab-guide` while `hld` loads; zero-tool knowledge does not grow the tool surface.
  Assembled guidance budget ≤2,500 tokens/turn (linted worst case); prompt stays a
  deterministic, dateless static prefix per pack combination (provider prompt caching).
- **Domain packs load on intent, not mere presence** — the token win. A pure concept
  question in the editor/DSA sheet loads `core-teach` (+ knowledge on topic match) and
  skips the surface pack. Quiz replaces the surface domain; on the board quiz
  suppresses `board-draw` unless drawing was explicitly requested, and small board
  follow-ups / check answers load no `board-draw` (text-only prompt, no DSL spec paid;
  draw-repair and check-board follow-ups keep it). Neoco: `site-nav` by default, quiz
  replaces it, a pure teach/topic question loads core + knowledge with no `site-nav`,
  and site intent ("find a lesson on binary search") beats topic knowledge. Debugging
  actual code suppresses topic knowledge. Scope is unchanged and enforced before
  quota (§22/§23): Neoco loads no Assist surface pack; `assist_summary`/`assist_helper`/
  `assist_report`/admin agent/Animave load no pack; Assist without a valid surface is
  rejected pre-quota with a Neoco handoff (`rejected` + `handoff:'neoco'`).
- **Manual override + active-pack chip** (task 2.2): the client sends `pack: '<id>'`
  only when the learner pinned a pack for that surface (Auto sends no field; stored
  per surface in the existing `studylab:aiAssist` object as `pk.*`). The router honours
  it only inside the chip matrix (`OVERRIDE_SURFACES`, narrower than auto-load surfaces
  for knowledge packs), replaces that slot (`core-teach` clears the other slots), and
  reports `overrideRejected` otherwise — an override can never widen scope (no
  `board-draw` in the editor, no Assist pack in Neoco). Routed packs return on every
  stream + JSON response as the `x-tutor-packs` header (canonical ids, load order);
  the direct JSON body also carries `pack` (chip pick: quiz > board-draw > knowledge >
  domain > site-nav > core, `activePackName()`) + `packs`. The chip (second header row
  in the Assist/Neoco panel; chat-sheet pack bar on the board)
  shows Manual > server Active > client router mirror (Auto).
- **Tool descriptions** (task 2.4): verb-first, one-line use-when / not-when, minimal
  args (`TOOL_DESCRIPTIONS`, each ≤120 tokens, linted); tag grammar unchanged. Every
  pack tool has a working handler; dead tools are removed, not documented (R16).
- **Knowledge packs v1 (task 2.5), zero tools.** `dsa-patterns` (pattern signals:
  sliding window, two pointers, binary search, BFS/DFS, DP, backtracking, heap, trie,
  union-find, monotonic stack, prefix sum, linked list, greedy — invariant + complexity
  per signal), `hld` (building blocks: load balancing, URL shortener, caching/TTL,
  sharding, consistent hashing, rate limiting, queues, replication, CAP, CDN, capacity
  estimation — failure it solves + trade-off), `os-dbms` (deadlock conditions,
  semaphore/mutex, scheduling, paging, normal forms, ACID/isolation anomalies,
  indexing costs). Grounding unchanged (R10): course passages are cited as `[P1]`;
  knowledge-pack material is never dressed up as a course citation.
- **Prompt tokens, measured 2026-12-22** (chars/4, `systemFor` before Phase 2 → after;
  concept/generic turns down, topic turns pay for the knowledge reference on purpose):
  Neoco notes 1196→1123, Neoco teach load-balancer 1196→1281, editor concept
  1213→1101, editor debug 1213→1162, editor patterns 1213→1289, DSA concept
  1212→1101, DSA hint 1212→1366, lab generic 1249→1201, lab HLD 1249→1402, board
  teach 1085→1179, board quiz 1085→652, board small follow-up 1085→381.
- **Evals (task 2.6).** `tutor-server/pack-evals.mjs` (offline, no keys, sibling of
  `eval-assist.mjs`): 136 routing cases (6 trigger + 6 no-trigger per pack × 10 packs,
  + 16 cross-cutting scope/cap/override/alias/follow-up), 30 golden tasks (3 per pack:
  routing + prompt markers checked offline; answer must/must-not rubric for
  mocked/live grading, pass^k + baseline gating), catalog contract + budget lint, and
  per-case invariants (cap, surface scope, determinism). `node
  tutor-server/pack-evals.mjs --strict` runs in prepush and fails if the real
  `routePacks`+`PACKS` exports disappear, so the reference oracle inside the eval can
  never pass as production. Measured at merge: pack-evals `--strict` 1218 passed,
  0 failed against the real router; `eval-assist.mjs` 169 passed; tutor tests 199.
- **Rollback.** Router falls back to the previous scoped packs (§22) by reverting the
  Phase 2 commit; stored chats/scenes and localStorage keys are untouched (the `pk`
  sub-key is additive and ignored by older clients).

## 25. Phases 3–6: steering tiers, slash, playbooks, hooks, lesson specs, memory (2026-12-22)

Backend in `tutor-server/tutor.mjs` (≡ `public/lab-deploy/tutor.mjs`, synced
byte-for-byte) + `functions/api/tutor.js`; frontend in `assist.js`/`boardpage.js`/
`boarddsl.js`/`agentcore.js`. Spec/evidence/gaps: `brain/specs/ai-agent/tasks.md`
Phases 3–6. Live phone exit checks for every phase are still pending.

- **Steering tiers (3.1).** `ALWAYS_CORE` named parts per persona/surface variant
  (`alwaysCoreParts()`), hard budget `STEERING_BUDGETS.alwaysCore = 800` tok;
  `lintSteering()` fails evals/prepush on over-budget (naming the largest part to
  demote), unnamed or dated parts, over-budget playbook (220) / slash (160) /
  lesson-spec (180) steering, trigger stuffing, and worst-case steering
  >2,500 tok/turn. Conditional guidance lives in packs/playbooks/slash, never
  in the always-core. `BOARD_DRAW` is 350 tok (`PACK_BUDGETS.boardDraw = 350`;
  an interim raise to 380 during this phase was reverted and the spec trimmed).
- **Playbooks (3.2).** `PLAYBOOKS` debug/exam/proof/design-review: deterministic
  `routePlaybook()`, ≤1/turn, own slot beside packs, surface/persona scoped
  (Neoco never gets debug), priority design-review > proof > debug > exam.
  Exam playbook and `/exam` share one text and never double-load; quiz domain
  suppresses the exam playbook. Steering carries why + example + anti-pattern.
- **Slash modes (3.3).** Request contract: `slash?: "quiz"|"eli5"|"deep"|"exam"`,
  `depth?: "quick"|"deep"`, `memory?: string[]` (≤4 lines). Server parse is
  authoritative: leading slash in the question wins over the field, unknown or
  mid-sentence slashes pass through untouched, empty rest = current topic,
  follow-up rounds inherit from history, literal token stripped before the
  model. Precedence slash > pack override > intent; scope never widens (Neoco
  `/deep` = no board tool; board `/quiz` suppresses draw unless asked, `/exam`
  never draws; `/deep`+`/eli5` on board force `board-draw`). Response:
  `x-tutor-slash` header + JSON `slash`/`playbook` beside `x-tutor-packs`.
  UI: composer slash menu + chip (panel and board sheet), clearable.
- **Included context (3.4).** `contextBreakdown(b)` → packs/slash/playbook/depth/
  reason, per-part steering chars+tokens, passage count/chars, memory chars,
  system chars/tokens. Counts/labels only (no memory/passage text). Admins only:
  `x-tutor-context` header (compact) + JSON `context`; learners receive neither
  and a client-sent `context` field is ignored. No admin UI renders it yet.
- **Hooks + verifier (4.1–4.5).** Pure functions + `HOOKS` registry
  (id/phase/severity/surfaces/run): `validateToolCall` (routed pack-tool
  allowlist), `validateActions` (schema/refs/lab-only run+draw/caps),
  `stripSolution` (hint/quiz leak strip), `checkCitations` (invented `[Pn]`
  flagged+stripped; prompt states the `[P1]..[Pk]` bound when passages exist),
  `stopCheck` (deep = exactly one unanswered Check), `verifyLesson`
  (deterministic spec+draw artifact check: objectives/checks/steps/labels/edge
  endpoints/check-asked, both step grammars). Wired live today: board
  `guardCitations()` + `ensureCheck()` + DSL-error repair round. Not yet wired:
  server enforcement of the pre-tool/strip gates, `verifyLesson` in the reply
  path, fresh-context model verifier, run/test-result checker, panel-wide
  citation strip. Evals are invariant/probe-based (no generated fuzz corpus,
  no pass^k live grading while credits are out).
- **Lesson specs + board mastery (5.1–5.5).** Deep board turns inject
  `LESSON_SPEC`: hidden `[[lesson]]` (topic, obj O#, mis M#, check C# @O# with
  expect, recap; caps 4/3/4) before `[[draw]]`, steps serve objectives, reply
  ends with the check verbatim; quick turns skip it (Quick Spec). The compiler
  strips the spec from prose (`boarddsl.js extract()` → `specs[]`). Repair
  shape current/expected/unchanged + adaptation steering. Chapters are frames
  (`frame id[Chapter] {a, b}`) + deep recap frame + final zoom-out; actions
  highlight/laser(point)/zoom/clear validated against declared ids.
  Draw-it-yourself: Check-my-board sends `summarizeScene()` (ids/labels/kinds/
  frames/arrow labels, scene-JSON or skeletons) for model judgement — not a
  deterministic expected-graph diff. Kinds: prompt-canonical
  client/service/db/cache/queue/note (server = `|service`); compiler also
  accepts `|server`, `stepN ::`, `hl:`, `frame: Chapter`, bare `clear`,
  chained edges, `layout: array|list|tree` (canonical `lr|tb`) — one taught
  grammar, tolerant parser. Palette colours are distinct per kind
  (`customData.slKind`); sticky notes render as labelled rects (island
  stickynote skeleton quirk, §23).
- **Memory + personalisation (6.1–6.3).** Storage: `mm` sub-key inside the
  existing `studylab:aiAssist` object only —
  `mm:{items:[{t,k,txt,ts,mastered}],off}`, ≤60 items, normalised on load
  (corrupt/oversized → safe), no existing key reshaped. Client
  (`SL.assist.memory`: lines/list/add/forget/clear/setOff) topic-matches ≤4
  lines; server `memoryBlock()` sanitises (no tool tags, no block escape),
  scope-filters `(surface)` lines, caps `<learner_memory>` at
  `MEM_BUDGETS.totalChars = 900`, and excludes admin/helper/summary/report/
  animave turns; no `memory` field = byte-identical old behaviour. Mastered
  items sort last and inject as light-check-only; recency breaks ties.
  Visible/editable: "What I remember" (panel me-view + board sheet), Forget /
  Forget everything / Pause (`mm.off`). Depth resolves slash > `depth` field >
  prefs; style/pace prefs are explicit-only. **Not wired yet:** nothing calls
  `memory.add()` in production (no model-proposed delta parsing), nothing sets
  `mastered`, no tombstone/decay/consolidation/style inference — memory cannot
  populate itself until the write path lands. 6.4 guided/autopilot not built.
- **Evals at merge.** `eval-assist.mjs` 251 passed (Phases 3–6 section incl.
  header/JSON contract through `functions/api/tutor.js` with fake D1/model),
  `pack-evals.mjs --strict` 1218 passed, tutor tests 199, board DSL compile
  tests 10 passed,
  real-code frontend harness (board sheet + Assist composer, stubbed bundle +
  `/api/tutor` only) green at 443px and 1440px, no page errors.
- **Rollback.** Revert the phase commit; `mm`/`slash`/`depth`/`memory` are
  additive (old clients ignore them, old servers ignore the fields), stored
  chats/scenes/progress untouched.

## 26. Rewire R2: enforcement, memory write path (2026-12-22, prepared, not pushed)

- **Enforcement.** `enforceReply(b, text, opts)` in `tutor.mjs` is pure and
  runs on every learner reply: in `answer()` and at streaming completion
  in `functions/api/tutor.js` (done event may carry corrected `text` +
  `memory`/`hooks`/`context` extras; hint/quiz turns are buffered so a
  solution never streams). `offeredTools(b)` derives allowed `[[tag]]`s
  from prompt assembly, not pack union; a drift eval proves every tag
  named in sampled prompts is offered. Gates: tool tags, actions fence
  (labels validated against page-control labels), invented `[Pn]`
  citations, quiz/hint solution strip, deep-board `verifyLesson`
  (missing `[[lesson]]` spec = issue). One bounded repair round inside
  the same counted question; second failure/repair error ships the
  final-stripped text. Admin/helper/summary/report/animave turns pass
  byte-identical. Hook reasons never reach learners (`hooks:[{id,action}]`).
- **Memory write path.** Model proposes `[[remember: topic |
  misconception|preference|mastered | line]]` (steering-taught, max 1,
  durable only); server validates/strips and returns `memory:[...]`;
  client asks consent first (chip in panel + board sheet), then
  auto-saves with Undo. Additive `mm.consent/tomb/pending` in
  `studylab:aiAssist`; forget/decline/undo tombstone (never re-added);
  pause drops proposals; age decay (full/half/quarter), prune
  unmastered >180d, per-topic cap 6.
- **Model-agnostic.** Adapter seam in `functions/api/tutor.js`: each
  provider normalises to `converse({system,messages,maxTokens}) -> text`
  or SSE deltas, strips leading `<think>`, ignores reasoning fields,
  classifies credit/rate errors for fallback. Named slots are
  Gemini/Claude/ChatGPT only (owner 2026-12-22); fallback Gemini ->
  alt-env -> Lambda. Prompts teach tool use vendor-neutrally;
  within-rules steering: rules are guardrails, not a template.
- **Context surface.** `contextBreakdown(b, {model, fallback})`; admin
  JSON `context`, `x-tutor-context` header, stream-done `context`, and
  a panel admin row (me-view). Learners never receive it.
- **Gaps.** Owner live phone check pending; Lambda bundle redeploy
  needed for Lambda-native repair/memory (proxy final-strips old
  bundle); board admin context row not added.
