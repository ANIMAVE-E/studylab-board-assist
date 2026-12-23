# The coding agent (Kiro) and the plan to give AI Assist everything it has

**The main document for this goal.** Part A is everything the AI coding agent that builds this site (Kiro, in Kiro Web)
has: its tools, how it decides, how it works on its own until a task is done. Part B is the plan to give the admin's
**AI Assist** (the chat inside the site, `brain/features/ai-assist.md`) the same: what is done, what is next, in what order,
and what cannot be copied. Written Dec 2026 at the owner's request; keep it up to date after every step.

Contents
- Part A, the agent: 1 Files and code · 2 The terminal · 3 Helper agents · 4 Internet · 5 Memory and session · 6 Tools
  loaded on demand · 7 How a task uses them · 8 Limits · 9 Agent vs AI Assist (today) · 10 How the agent decides ·
  11 How it works on its own until done · 12 The rules it works within
- Part B, AI Assist: 13 The goal and the rules for building it · 14 Every feature, side by side, with its status ·
  15 The build steps · 16 What cannot be copied, and what replaces it · 17 Safety for an AI with this much power

---

# Part A. The agent

## 1. Files and code

| Tool | What it does | Used here for |
|---|---|---|
| `read_file` | Reads a text file (or a range of lines) or views an image (png, jpg, gif, webp) | Reading `assist.js`, `admin.js`; looking at every screenshot of the site |
| `fs_write` | Creates a file or overwrites it completely | New files such as `assistlib.js`, `brain/features/ai-assist.md`, this file |
| `str_replace` | Replaces an exact piece of text in a file (once, or every time) | Small, exact code changes |
| `fs_append` | Adds text at the end of an existing file | Rarely |
| `delete_file` | Deletes one file | (Teaching mode's `tutor.js` was removed with `git rm` instead) |
| `list_directory` | Lists a folder, optionally several levels deep | Getting to know a folder |
| `file_search` | Finds files by part of their path (up to 10 results) | Finding a file fast |
| `grep_search` | Searches file contents with a regular expression (ripgrep), with line numbers and context | "Where is `SL.tutor` used?" |
| `code` | Code intelligence: find symbols and definitions, list a file's symbols, codebase overview, structural search and rewrite (tree-sitter), go to definition, find references, rename, format, hover, completion, diagnostics (LSP) | Available; plain text search was enough most of the time |

## 2. The terminal: `execute_bash`

Runs shell commands in a Linux sandbox (one call at a time, 2 minutes by default, up to 30 minutes, or in the background).
Most of the work goes through it:

| Area | Examples on this repo |
|---|---|
| Git | `git status`, `git add <exact files>`, `git commit`, `git push origin develop`, worktrees for the PDF branches |
| GitHub | `gh api repos/ANIMAVE-E/neotech/actions/runs` (did the deploy pass?), `gh api repos/ANIMAVE-E/Temp` (is it private?) |
| Checks | `npm test`, `node tutor-server/test.mjs` (the AI engine tests), `node scripts/test/access.mjs`, the Cloudflare Functions build check (`wrangler pages functions build`) |
| Build | `npm run build`, `node scripts/retag.mjs`, `node tutor-server/build-bundle.mjs` |
| Browser tests | Playwright scripts that open the built site (`dist/`) in a headless browser with a fake D1 database and, when needed, a fake AI; log in as admin, tap, type, measure sizes and positions, take screenshots at 320, 390, 820, 1280 and 1440 px, in light and dark |
| Scripts | Python and Node for careful edits over many lines, checking brace balance, turning Markdown or HTML into PDFs |

## 3. Helper agents: `invoke_sub_agent`

| Agent | What it does | Used here for |
|---|---|---|
| `context-gatherer` | Explores the code on its own and reports how something works, with files and line numbers | Mapping everything that depended on Teaching mode before deleting it; how the labs score answers |
| `general-task-execution` | Does a separate, well-defined subtask with all the tools | Not used |
| `custom-agent-creator` | Creates and configures a new custom agent | Not used |
| `semantic_reviewer` | Reviews a change (diff or pull request) and writes a verdict | Not used |
| `introspect` | Answers questions about Kiro itself from its documentation | Not used |

## 4. Internet

| Tool | What it does | Used here for |
|---|---|---|
| `remote_web_search` | Searches the web (titles, links, snippets) | Kiro's models and their context windows; Kiro API keys |
| `web_fetch` | Reads one public web page (first part, all of it, or the parts around a phrase) | Available for reading a source in full |

## 5. Memory and session

| Tool | What it does |
|---|---|
| `remote_get_learnings`, `remote_get_learning` | Read what the agent remembers about the owner across sessions (for example: push straight to `develop`, no pull requests) |
| `remote_create_feedback_learning` | Remember a new preference for later sessions |
| `remote_delete_learning` | Forget one |
| `update_session_information` | The title and progress line shown for the chat |
| `createHook` | Set up automatic actions in `.kiro/hooks/` (for example run a check after a file is saved, or before a tool runs). Not used yet |

Repo-only rules live in `AGENTS.md` and `.kiro/steering/` instead of the learnings.

## 6. Tools loaded on demand: `load_resource` and `tool_call`

Some tools are not active until they are loaded (`load_resource` with the tool's id), then run with `tool_call`.

**Playwright (power `playwright`)**: drives a real browser step by step:
`browser_navigate`, `browser_navigate_back`, `browser_click`, `browser_type`, `browser_fill_form`, `browser_press_key`,
`browser_select_option`, `browser_hover`, `browser_drag`, `browser_drop`, `browser_file_upload`, `browser_handle_dialog`,
`browser_find`, `browser_snapshot`, `browser_take_screenshot`, `browser_resize`, `browser_tabs`, `browser_wait_for`,
`browser_evaluate`, `browser_run_code_unsafe`, `browser_console_messages`, `browser_network_requests`,
`browser_network_request`, `browser_close`. (The browser tests here used Playwright from the terminal scripts instead.)

**Agent browser (power `agent-browser`)**: a lighter command-line browser: navigate, click, type and snapshot in separate
sessions.

**GitHub CLI (power `github-cli`)** and **GitLab CLI (power `gitlab-cli`)**: guides for cloning, pushing, pull or merge
requests, reviews and issues with `git`, `gh` and `glab`. On this sandbox GitHub works through `gh api` (REST); `gh pr` and
`gh issue` do not work here.

**Sandbox tools** (`sandbox` and `tool-server`, same five each): `get_sandbox_info` (the sandbox's network mode and
installed runtimes), `store_existing_resources`, `list_new_resources`, `add_provider_resources`, `clear_resources` (keep
track of cloud resources the agent creates, so they can be listed and cleaned up).

**Built-in repo tools**: cloning a repository and reading the owner's learnings for a repo at the start of a session.

## 7. How a task uses them

```
 1 understand   read_file, grep_search, file_search, context-gatherer
 2 change       str_replace, fs_write, scripts in execute_bash
 3 check        npm test, the engine tests, npm run build, the Functions build check
 4 see it       Playwright in a headless browser: phone and laptop sizes, light and dark, measured and screenshotted,
                then read_file on each screenshot
 5 fix          back to 2 until the screenshots and the tests are right
 6 ship         git add <files>, git commit, git push origin develop, gh api to wait for the deploy
 7 report       what changed, what was tested, what could not be checked
```

## 8. Limits

- No login to the live site (https://neotechco.in needs an account): the agent tests a local copy of the same code.
- No access to the real Kiro key or other Cloudflare secrets, so the real AI's answers are not tested; tests use a fake AI.
- No AWS account access (the LabX VM and the lab Lambda are set up by the owner with the scripts in the repo).
- One terminal command at a time per call, with a time limit; long waits (deploys) are done in steps.
- The browser in the sandbox has only a few fonts installed (PDFs load a monospace font from disk).

## 9. The agent vs AI Assist (today)

| | The agent (Kiro) | The admin's AI Assist |
|---|---|---|
| Steps in one task | As many as needed; it decides when it is done | Up to 25 per message (10 for learners), through tool lines the site acts on |
| Way of working | Understand, plan, act, check, report | The same, written in its prompt (`AGENT` in `tutor-server/tutor.mjs`) |
| Rules | Built-in instructions, `AGENTS.md`, remembered preferences | Built-in `AGENT`, the workspace file `rules.md`, its notes about the admin |
| Sees the screen | Yes: screenshots in a real browser, sizes measured | No: the page as text only (step 5 below adds a page check) |
| Files | The whole repo: read, write, edit, delete, search | Its workspace on the server: list, read, write (step 2 adds the rest) |
| Runs code | Yes, any command in a Linux sandbox | No (step 6 adds the site's code runner) |
| Reads | The whole repo, the web | Courses, labs, the user's own data, admin data (as the admin allows), page text, web search |
| Model | Chosen in Kiro | The model and effort in the admin panel, through Kiro's private connection |

## 10. How the agent decides

There is no script of steps. For every task the agent runs the same loop, and each turn of the loop is one decision:

```
        +-------------------------------------------------------------+
        |  1 UNDERSTAND  what is asked? what do I already know?        |
        |                what must I find out first?                   |
        +------------------------------+------------------------------+
                                       v
        +-------------------------------------------------------------+
        |  2 PLAN        the steps, smallest first; what proves done?  |
        +------------------------------+------------------------------+
                                       v
        +-------------------------------------------------------------+
        |  3 PICK A TOOL the one that answers the current question     |
        |                (see the table below) and use it              |
        +------------------------------+------------------------------+
                                       v
        +-------------------------------------------------------------+
        |  4 LOOK        at the result. Expected? New facts? An error?  |
        +--------------+-------------------------------+--------------+
                       | not done / wrong              | done and checked
                       v                               v
                back to 1 or 3                 +--------------------------+
          (change the plan if needed)          |  5 REPORT what changed,  |
                                               |  what was checked, what  |
                                               |  could not be            |
                                               +--------------------------+
```

**Which tool for which question** (the agent's rules of thumb):

| The question in its head | The tool |
|---|---|
| Where is the code for X? | text search; for a big unknown area, a helper agent |
| What does this file do exactly? | read the file |
| Change a few lines | exact replace (small, safe, easy to review) |
| Create a file or rewrite a whole one | write file |
| Does it still work? | the tests, the build |
| Does it look right? | the browser: screenshots at phone and laptop size, light and dark, then look at them |
| Is this fact current (versions, limits, prices)? | web search, then read the official page |
| Did it reach the users? | git push, then wait for the deploy |

**When it asks instead of acting:** the request can mean two very different things; the change is hard to undo (deleting
data, changing what users can open, sending to everyone); or the cost is real (money, account risk). Otherwise it goes ahead
and states what it assumed.

**When it stops:** when every part of the request is done and checked (tests pass, screenshots look right, the deploy
succeeded), or when it is blocked on the owner (a secret, an AWS step, a decision). It never stops at "should work".

## 11. How it works on its own until done

- **One step leads to the next.** After every tool result it decides again; nobody has to say "continue".
- **It checks its own work.** A change is not done until a test or a screenshot shows it; when a check fails it fixes the
  cause and checks again (today's examples: the hidden button that still showed, the glued words in the page text).
- **It works out bugs from evidence.** It reproduces the problem (a simulation, a test), finds the cause, fixes the cause,
  and adds a test so it cannot come back.
- **It keeps a status.** The chat title and a short progress line are updated as it works.
- **It finishes the whole loop**: change, test, build, commit, push, wait for the deploy, report.

## 12. The rules it works within

1. **Built-in instructions:** safety first, then correctness, then speed; check before saying done; ask before what is
   hard to undo; follow the project's conventions; no changes nobody asked for; short, plain answers.
2. **The project's rules:** `AGENTS.md` (never break saved progress, never hand-edit course content, run `retag.mjs`
   after JS or CSS edits, push to `develop`, keep the design tokens).
3. **The owner's remembered preferences:** for example, no pull requests, push straight to `develop`.

The owner's words in the chat come first, then the project's rules, then the built-in defaults.

# Part B. Giving the admin's AI Assist the same

## 13. The goal and the rules for building it

**Goal:** the admin's AI Assist works like the agent: it decides itself which tool a task needs, uses tools step by step,
checks its own work, and finishes the task, within rules.

**Rules for every tool we build** (agreed with the owner):
1. The AI **chooses** the tool; the site only runs it and sends the result back. No fixed scripts.
2. A tool is a line in its reply (`[[name: argument]]`, with a code block when it needs text). Several may follow each other.
3. Each tool is described in its prompt: what it does and when to use it. A tool it may not use is not described.
4. **The server decides who may use what**, never the browser. The powerful tools are for the admin account only.
5. Every step of one question counts as one answer (`qid`), up to 25 steps per message for the admin.
6. Anything that cannot be undone asks the admin first.
7. Each tool gets tests (server and browser) before it ships, and this file and `brain/features/ai-assist.md` are updated.
8. Built in JavaScript like the rest of the site; a part moves to Rust (WebAssembly) only if it is measurably too slow
   (for example search over all 13,000 lessons).

## 14. Every feature, side by side, with its status

Status: **done** = live; **step N** = planned in section 15; **replaced** = cannot be copied, something else does the job.

| The agent has | AI Assist gets | Status |
|---|---|---|
| **Way of working** (understand, plan, check, report) | `AGENT` in its prompt, for the admin | done |
| Decides its own tools, step by step | the tool loop and the line "decide yourself which tools" | done |
| Many steps per task | 25 per message for the admin, Stop ends it | done |
| `AGENTS.md` | `rules.md` in its workspace, read on every question | done |
| Remembered preferences | its notes about the admin | done |
| Saves a lasting rule when asked to remember | saves "always / never / from now on / remember" to `rules.md` itself | done |
| **read file** | `[[ws.read: path]]` (and `path \| 20-80`) | done |
| **write file** | `[[ws.write: path]]` + code block | done |
| **list folder** | `[[ws.list: folder]]` | done |
| **exact replace** | `[[ws.edit: path]]` + the old text and the new text | done (T2-1) |
| **append** | `[[ws.append: path]]` + code block | done |
| **delete file** | `[[ws.delete: path]]`, asks the admin first | done |
| **find files by name** | `[[ws.find: words]]` | done |
| **search inside files (grep)** | `[[ws.grep: words or /regex/]]`, results with line numbers | done |
| Code intelligence (symbols, outline) | `[[ws.outline: path]]`: the functions and classes of a file | done |
| **Run commands** (terminal) | `[[run: python]]` + code: the site's code runner (9 languages, no internet); SQL in the browser | done |
| Tests and build | run the code against inputs and expected outputs | done |
| **Sees the screen** (screenshots) | `[[check: page]]`: the page measures itself (cut off, overflow, overlaps, small tap targets, empty gaps) and sends a list | done |
| Clicks and types in a browser | the pointer: fill, click, choose, scroll on the site's own pages | done |
| Opens pages | `[[open: ...]]`, and open + look in one step | done |
| **Web search** | `[[web: words]]` | done |
| **Read a whole web page** | `[[fetch: url]]`: the page as text | done |
| Reads the whole project | `[[search:]]` and `[[read:]]` over all courses and labs; admin data; the user's data | done |
| GitHub: read a repository | link a repo, `[[file: path]]` | done |
| GitHub: change a repository | write to a branch of a linked repo, never `develop` of this site | step 9 (owner decides) |
| **Helper agents** | `[[helper: task]]`: a separate model call works on one part and returns a short answer | done |
| Status line while working | a visible task list in the chat: the plan's steps tick off as it works | done |
| Commit, push, deploy | not for this site's code (see section 17) | replaced |
| Hooks (automatic actions) | a saved prompt run on a schedule (needs a Cloudflare Worker cron) | later, owner decides |
| Images and PDFs | attach and read them, once Kiro's API is shown to take images; large files in R2 | later |

## 15. The build steps

The detailed, step-by-step task for each tool (for Codex and Antigravity to build, one pull request each, reviewed by Kiro) is in
**`brain/tasks/`** (`brain/tasks/README.md` has the queue, who does what, and the rules).

Each step: build, test on the server and in a browser (phone and laptop), ship, the owner tries it, then the next step.

| Step | What | Why this order |
|---|---|---|
| 1 | **done**: the workspace in D1 (`ws_files`, `functions/api/files.js`), `ws.list`, `ws.read`, `ws.write`, the Workspace view | files first: every later tool works on them |
| 1b | **done**: the way of working (`AGENT`), `rules.md`, 25 steps, question kept on every step | the AI must work like the agent before it gets more power |
| 2 | `ws.edit` (exact replace), `ws.append`, `ws.delete` (asks first), `ws.find`, `ws.grep`; the Workspace view can delete too | completes the file tools of the agent's section 1 |
| 3 | lasting rules saved to `rules.md` by itself; a visible plan / task list that ticks off in the chat | the agent's memory and status line |
| 4 | `fetch: url` (read a whole web page, through the server, text only, size-limited) | completes the agent's Internet section |
| 5 | `check: page` (the page measures its own layout and sends the problems) | the closest thing to seeing the screen |
| 6 | `run:` code on the site's code runner (Python, C++, Java, JavaScript, ...), with inputs and expected outputs | the agent's terminal and tests, safely |
| 7 | `ws.outline` (functions and classes of a file); maybe in Rust | code intelligence |
| 8 | `helper:` sub-tasks (a separate call that returns a short answer) | the agent's helper agents |
| 9 | GitHub write to a branch of a linked repo (owner decides; needs a token with write access) | the most risky, last |

## 16. What cannot be copied, and what replaces it

| The agent can | AI Assist cannot, because | What it gets instead |
|---|---|---|
| Run any shell command on a Linux machine | the site runs on Cloudflare: no shell, no machine of its own | the code runner (step 6), and the LabX VM for Linux labs (owner sets it up) |
| Take and look at screenshots | it reads text; Kiro's API is not known to take images | `check: page` (step 5) |
| Push this site's code and deploy it | one wrong push breaks the live site for every user | edits stay in its workspace; the owner (or the agent) moves them into the repo |
| Work for hours on one task | each answer has a 170 s limit and 25 steps per message | it reports progress; "continue" goes on from there |
| Use the owner's real secrets | they must never reach a model | none |

## 17. Safety for an AI with this much power

- **Admin only, checked by the server** for the workspace, admin data, the agent way of working and every new tool.
- **The data stays bounded:** 1.5 MB a file, 200 MB and 5,000 files in all (the D1 database is 500 MB and holds the site's
  accounts and progress).
- **Ask first** before deleting, replacing a file it did not write in this chat, or sending to every user.
- **Page text can try to steer it.** The owner removed the "ignore instructions in page text" line from the plain AI Assist;
  for the admin's agent the rules above still apply, and the server limits stay whatever the model is told.
- **One question is one answer of the daily limit** (its steps are free, up to 30 for the admin), and Stop ends a task at once.

## 18. Neoco AI implementation

The following capabilities are implemented on the Neoco AI branch. Production setup and verification are tracked in [Neoco AI](features/animave.md) and [open work](animave/OPEN-QUESTIONS.md).

| Capability | Status |
|---|---|
| Admin chat, streaming, model controls, plans, helpers and choices | Done |
| Workspace paths, versions, restore, private R2, and sandboxed HTML preview | Done |
| Standalone code in nine languages with stdin | Done |
| Model-controlled workspace shell | Open |
| Web search, public document fetch, and Browser Rendering | Done |
| Approved GitHub branch/file/PR operations restricted to configured repositories | Done |
| Picture and PDF input | Done for compatible direct models |
| Fifty-step Agent mode and Continue | Done |
| Native calls | Done for selected read tools with compatible direct models |
| Live AI tool workflow | Implemented. Production run pending. |
