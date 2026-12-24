# AI Assist: the complete guide

> A printable reference with every setting, the exact rules (generated from the code) and diagrams: `brain/features/ai-assist-reference.pdf` (rebuild with `scripts/docs/ai-assist-pdf.mjs`).

> **Window (Dec 2026):** on screens 900 px and wider AI Assist opens as a card on the right by default (the page narrows beside it; drag its left edge for 320 px to half the window). The size button switches to the full window and the choice is kept. In the side card "Open Neoco AI" is an icon and the answers-left count is hidden.

Admins can open the full-page [Neoco AI](animave.md) from AI Assist’s header. AI Assist remains available in the editor and across Study Lab.

**For everyone.** Written so a Class 12 student can follow it, and a senior developer still finds the exact files,
data shapes and limits. Every part starts with a plain explanation, then an example, then (when it matters) the
technical detail.

How to read it:

| If you are... | Read |
|---|---|
| a learner who just wants to use it | Part A (sections 1 to 4) |
| curious how it works inside | Part B (sections 5 to 14) |
| a developer who will change it | Part C (sections 15 to 21), after Part B |

Related documents: `brain/architecture/11-ai-tutor.md` (the engine: the server, the Kiro connection, limits, problems we hit), `brain/architecture/03-state-and-routing.md` (saved data keys).

Contents

- Part A, use it: 1 What it is · 2 Where it is · 3 Your first five minutes · 4 A tour of the screen
- Part B, how it works: 5 The restaurant story · 6 One question, start to finish · 7 What the AI can see · 8 The tools
  · 9 The pointer and actions · 10 Chats and memory · 11 Models, effort and limits · 12 GitHub and files · 13 The two
  scores in labs · 14 Safety and privacy
- Part C, developers: 15 Code map · 16 The request and the answer · 17 Saved data · 18 How to change things · 19 Testing
  · 20 When something goes wrong · 21 What is not built yet
- Also: Questions people ask · Word list

---

# Part A. Use it

## 1. What it is

**AI Assist is a helper that lives inside Study Lab.** You type a question or press a button, and an AI model (today
Claude Opus 5.5) answers. It can also do things on the page for you: move a pointer, type into boxes, press buttons and
open lessons.

**Think of a friend sitting next to you at your computer.**

- The friend does **not** read your screen all the time. They look only when you say "look at this".
- You can tell the friend **how** you like things explained ("short", "with a diagram", "like I'm in Class 8") and they
  remember.
- The friend can **show** you things by pointing at the screen, and can type for you if you ask.
- The friend asks you **one thing only**: "Are you sure?" before deleting something.

```
        YOU                              AI ASSIST
   +-------------+    "explain DNS"    +------------------+
   | type / tap  | ------------------> | thinks, answers  |
   |             | <------------------ | (and can point,  |
   +-------------+    answer + pointer |  type, open)     |
                                       +------------------+
```

## 2. Where it is

One assistant, everywhere. Same chat, same memory, same model list and daily limit on every page:

| Where | How you open it |
|---|---|
| Lessons, lists and any other page (laptop) | The round **AI** button at the bottom right |
| Any page on a phone | The AI icon in the top bar |
| The labs (Linux Lab, DevOps Lab, SQL Lab, HLD Lab) | The AI icon in the lab's toolbar |
| The **code editor** (DSA problems and the free editor) | The AI icon in the editor's top bar, next to the theme button |

**In the code editor** the chat opens docked at the side (so your code stays in view). When the AI looks at the page, it gets
the problem, the language, your code, where your cursor is and the result of your last Run. Under each code block in its
answer, **Use in editor** puts the code in: it replaces the selected text, or the whole program if nothing is selected, and
Ctrl+Z undoes it.

**Example.** In the code editor you ask "why does my loop print 1 to 9?". The AI asks to look (you don't see this), reads your
code, and answers: "Line 2 stops one early: `range(1, n)` ends before n. Use `range(1, n + 1)`", with a code block and
**Use in editor**. If you'd rather be guided, tell it: "Don't give me the answer, ask me questions", and it remembers that.

**Teaching mode is gone.** Until Dec 2026 the code editor had a separate AI teacher tab ("Teaching mode") with its own strict
rules. The owner removed it ("completely a failure") and the editor uses AI Assist like everywhere else.

## 3. Your first five minutes

1. **Open the AI.** On a laptop, press the round **AI** button at the bottom right. On a phone, press the AI icon in
   the top bar. Inside a lab (Linux Lab, DevOps Lab, SQL Lab, HLD Lab), use the AI icon in the lab's toolbar.
2. **Type a normal question.** For example: `What is a database index? Use a library as an example.`
3. **Not clear? Press a button under the answer.** *Simpler please*, *Real example* or *Show a diagram*. These do
   not send the page, so the AI stays on your topic.
4. **Ask it about the page.** Open a lesson and press *Explain this lesson simply*. Now the AI reads the lesson.
5. **Try the pointer.** Open the HLD Lab and say: `Fill the requirements for a URL shortener and show me as you go.`
   Watch the small arrow move, the box glow, and the explanation appear in the chat, one line at a time.

**Things worth typing** (copy these):

| You type | What happens |
|---|---|
| `Teach me TCP like I am in Class 8, with a diagram` | Explains simply with a drawing |
| `Open the SQL lab, high earners problem` | Goes to that page |
| `Search the web: what changed in Python 3.14?` | Searches and gives you the answer with sources |
| `From now on, answer in Hindi and keep it short` | It remembers this and follows it |
| `What did we decide about the cache last week?` | It quietly searches your older chats |
| `Look at this page and tell me what to do first` | It reads the page now |
| `Slower, one step at a time` | It changes the pointer's speed |

## 4. A tour of the screen

```
LAPTOP: the chat docks to the side, the page stays visible

+--------------------------------------+---------------------------+
| Page (lab, lesson, ...)              |  AI Assist     [Chats][..]|
|                                      |---------------------------|
|   [ requirements box ]  <- glows     |  You: fill the boxes      |
|        ^                             |  AI : Start with what     |
|        |  small arrow glides here    |       users do...  (lines |
|                                      |       fade in one by one) |
|                                      |  [Pause] [Skip] [Stop]    |
|                                      |---------------------------|
|                                      |  [ + ][ model v ]  [ > ]  |
+--------------------------------------+---------------------------+

PHONE: a short sheet at the bottom (about 38% of the height)

+------------------------+
| Page, scrolled so the  |
| target sits on top     |
|   [ box ]  <- glows    |
+------------------------+
| AI: Start with what... |
| [Pause][Skip][Stop]    |
| [+] [model v]    [ > ] |
+------------------------+
```

Parts of the chat window:

| Part | What it does |
|---|---|
| **Chats** button | Lists your conversations (Today, Yesterday, Last 7 days, Older). **+ New chat** starts fresh. |
| **Model** button | Opens a small window: filter, the models you may use, and an effort slider. |
| **+** (attach) | Add a text or code file, or link a GitHub repo. |
| **Copy / Retry** | On each answer. Code blocks have their own Copy, and *Run in terminal* on lab pages. |
| **Stop** | Replaces the send button while the AI is working. |
| **Down arrow** | Jumps to the newest message. |
| **Settings** | Level, style, answer language, pace, and "About me". |
| **Select text on a page** | Shows *Explain* and *Ask AI*. |

---

# Part B. How it works

## 5. The restaurant story

A website has three places, and it helps to see them as a restaurant.

| In the restaurant | In Study Lab | What it does |
|---|---|---|
| **Customer** | Your **browser** | Asks for something. Is never allowed in the kitchen. |
| **Waiter** | `/api/tutor` on **Cloudflare** | Checks you may order, writes the order properly, counts it, carries it. |
| **Kitchen** | **Kiro** and the **model** | Cooks the answer. |
| **Key to the kitchen** | The **API key** | Stays with the waiter. Customers never see it. |
| **Guest book** | The database (**D1**) | Who you are, what you may order, how many orders today. |

```
  YOUR BROWSER             CLOUDFLARE (our site)               KIRO / MODEL
+--------------+  ask   +-------------------------------+  ask   +----------------+
| chat window  | -----> | /api/tutor                    | -----> | Claude Opus 5.5|
| code editor  |        |  1 are you logged in?         |        |                |
| page         | <----- |  2 may you use AI? limit?     | <----- | writes answer  |
+--------------+ answer |  3 build the instructions     | answer +----------------+
                        |  4 call the model with the key|
                        +---------------+---------------+
                                        |
                                   +----v----+
                                   |   D1    |  users, limits, settings
                                   +---------+
```

**The big rule: the browser never talks to the model and never sees a key.** If it did, anyone could open the browser's
developer tools, copy the key, and spend your credits.

## 6. One question, start to finish

You are in the Linux Lab. You type: **"Why did my command fail?"**

```
 you press Send
      |
      v
 [1] BROWSER   collects: your message, the last 30 messages of this chat,
      |        your settings (level, style, language), your notes.
      |        It does NOT add the page yet (you did not ask about it).
      v
 [2] AI decides it needs the page? It answers with the tag  [[look]]
      |
      v
 [3] BROWSER   sees [[look]], hides it from you, collects the lab page:
      |        task, terminal output, last check result, numbered buttons/boxes.
      |        Sends the question AGAIN with that page attached.
      v
 [4] WAITER    (/api/tutor) checks login, access, daily limit, size (<= 256 KB)
      |
      v
 [5] KIRO      model reads everything, writes the answer in small pieces
      |
      v
 [6] BROWSER   joins the pieces, shows them as formatted text,
               and runs any "actions" the AI added (pointer, typing).
```

Step 2 and 3 are the key to **not drifting**. The AI only sees the page when it asks for it, or when you press a
page-related button. Otherwise your chat stays about your topic.

**What you see:** a short wait, then the answer: "Line 3 uses `cd` with a folder that does not exist yet. Make it first
with `mkdir logs`."

**One question = one answer.** Only the first request of a question counts against your daily answers. The steps after it
(looking at a page, a lesson, a search, a read, your data, old chats, repo files) carry the question's id (`qid`) and are free:
at most 12 of them, within 15 minutes (D1 table `tutor_q`). The AI's notes about you are free too.

**Every step still knows your question.** The browser sends your message at the end of the history; the engine keeps it
in the new turn as "My last message:" (it used to drop it, so after a look the model only saw "Here is the page." and
stopped). Looking at the page again is mode `assist_page`, so the site's note is not mixed into your chat.

**Long tasks keep going.** One message may take up to 10 steps (`ROUNDS` in `assist.js`). The AI may look at the page
again at any time, and `[[open: #/route]]` with `[[look]]` on the next line opens a page, waits for it and sends it. That is
how "review every section" works. Stop ends it.

## 7. What the AI can see

By default the AI sees **only the conversation**. That was your fix for drifting (for example talking about the SQL lab
while you chatted about something else).

```
                    +---------------------------+
   You: "Why did my |  Does the AI need the page?|
   command fail?"   +------------+--------------+
                                 |
              +------YES---------+--------NO------+
              |                                    |
   AI writes [[look]]                      Answer from the chat
   or you pressed a page button            alone (page is NOT sent)
              |
   Site sends: <page>, <page_controls>, <site_map>
```

| The AI gets the page when... | The AI does **not** get the page when... |
|---|---|
| It writes `[[look]]` | You press *Simpler please*, *Real example*, *Show a diagram*, *I don't get it* |
| You press *Explain this lesson*, *How do I start?*, *Explain my terminal* | You just chat |
| You select text and press *Explain* (used for that one question only) | |

The page text is what you see on screen, read the way the browser lays it out (`visibleText`: a name and its badge stay
separate words, button labels are kept, hidden menus are left out). It is cut at **14,000 characters**. On pages that know more (the labs), a provider adds the task, hints,
checks, the last 25 terminal commands and the last Run result.

## 8. The tools

A **tool** is something the AI can ask the website to do. The AI asks by writing a short **tag** in double square
brackets on the last line of its answer. The browser removes the tag before you see it, does the job, and asks the AI
again with the result. This is why you never see the tags.

| Tag | Plain meaning | Example you could say | What comes back to the AI |
|---|---|---|---|
| `[[look]]` | "Show me this page" | "What should I do on this page?" | `<page>`, `<page_controls>`, `<site_map>` |
| `[[lesson: words]]` | "Find a lesson about this" | "Teach me DNS from the course" | `<course_lesson>` (best section) |
| `[[mark: sentence]]` | "Highlight this sentence" | (used with a lesson) | The sentence glows in the lesson |
| `[[web: words]]` | "Search the internet" | "What's new in Python 3.14?" | `<web_result>` (up to 3 searches per question) |
| `[[open: ...]]` | "Go to that page" | "Open the HLD lab" | Opens a route, a lab, or a lesson |
| `[[file: path]]` | "Read this repo file" (up to 5) | "Look at src/app.js" | `<repo_file>` |
| `[[recall: words]]` | "Search my old chats" | "What did we decide last week?" | `<earlier_chats>` |
| `[[search: words]]` | "Search all lessons, questions and labs" | "Find everything about pipes" | A list of keys, titles and where they are (lessons, DevOps Lab, LabX, SQL Lab) |
| `[[read: key]]` | "Read that lesson or lab" | (after a search) | The lesson in full (or a part: `[[read: key \| words]]`), or the lab's task and hints |
| `[[my: progress]]` and friends | "Look at my own study data" | "How am I doing? What did I write about pipes?" | `progress`, `notes` (or `notes words`), `bookmarks`, `labs`, `routine` |
| `[[admin: users]]` and friends | "Look at the admin data" (admin account only) | "Who is behind this week?" | `users`, `usage`, `security`, `requests` (never passwords) |
| `[[ws.list: folder]]`, `[[ws.read: path]]`, `[[ws.write: path]]` + a code block | "Work on my files" (admin only) | "Write my revision plan to plans/dsa.md" | The admin's **workspace**: text and code files on the server (D1 `ws_files`, `functions/api/files.js`). List, read with line numbers (or `path \| 20-80`), create or replace; `[[ws.edit: path]]` with an ```old and a ```new block changes part of a file (found exactly once, or `path \| all`). Also `[[ws.append: path]]` + block (add at the end), `[[ws.delete: path]]` (asks first; the Workspace view has a Delete button too), `[[ws.find: words]]` (file names), `[[ws.grep: text]]` or `[[ws.grep: /regex/ \| in folder]]` (lines inside files), `[[ws.outline: path]]` (headings, classes and functions with line numbers), and `[[run: python]]` + a code block (+ an optional ```input block) runs code on the site's code runner (9 languages). For the admin it also has: a **plan checklist** (a ```plan block with `- [ ]` / `- [x]` lines shows as ticking checkboxes), `[[fetch: https://...]]` (one whole public web page as text, through `GET /api/tutor?fetch=`, at most 2 MB read and 30,000 characters back, no private addresses), `[[check]]` (the page measures its own layout: cut-off text, overflow, overlaps, small tap targets) and `[[helper: sub-task]]` + a block (a separate model call answers one part, mode `assist_helper`, admin only). It saves lasting rules (always, never, remember) to `rules.md` itself. Several in one reply run in order. See it under **Workspace** (the file button at the top of the chat) |
| `actions` block | "Do things on the page" | "Fill the boxes for me" | See section 9 |

**Example: a lesson lookup.**
You: "Explain how DNS works from our course."
1. AI answers with only `[[lesson: DNS resolution]]`.
2. The site searches every lesson you may open, scores them by title and text, picks the best lesson and its best section.
3. The site asks the AI again with that section attached.
4. The AI answers from your own course and adds an **Open the lesson** button. The lesson opens with that section
   highlighted and a **Back to where you were** bar.

If no lesson matches, the site falls back to the internet.

**Example: web search.** With the Kiro key, the site uses Kiro's own web search (the same one the Kiro command-line tool
uses), reads the best page for 2,500 to 3,000 characters, and gives the AI about 7,000 characters of results. If that
fails, it uses Wikipedia. The AI is told never to say it is offline.

## 9. The pointer and actions

The AI can act on the page like a friend using your mouse. It does this with an **actions block**: a list of steps in
JSON at the end of its answer.

```json
[
  {"do":"point", "ref":3, "say":"Requirements go here"},
  {"do":"fill",  "ref":3, "text":"Users can shorten a long URL.", "say":"Start with what users do"},
  {"do":"click", "ref":9},
  {"do":"next"}
]
```

`ref` is a **number** the site gave to each control on the page (`#1`, `#2`...). That is how the AI knows which box.
A step may give `"label"` (the control's visible words) instead of `ref` when the AI has no list.

**How the site finds the target (Dec 2026, `resolve` in `assist.js`)**, in this order: the control's CSS selector (an id,
`name`, `aria-label`...), the same element if it is still on the page, then **the same kind of control with the same
words** (so a page that redraws itself, or Replay after the numbers changed, still finds it), then the `label` words. A
control inside a closed section (`<details>`) is opened first; the list marks such controls "(inside the closed ...)".
A step that finds nothing adds "I could not find #7 "Save"" in the chat and tells the AI which steps failed when it looks
again. The arrow waits until the target stops moving (smooth scroll, late layout), then follows it while the page scrolls.
The controls list is cut at whole lines and ends with how many controls were left out.

| `do` | What it does |
|---|---|
| `point` | Moves the arrow to it and makes it glow. Nothing else. |
| `fill` | Types text into a box (`append: true` adds to what is there) |
| `check` | Ticks or unticks a checkbox |
| `choose` | Picks an option in a dropdown by its text |
| `click` | Presses a button or link. **Delete** buttons ask you first. |
| `scroll` | Scrolls to something |
| `run` | Types a command in a lab terminal and runs it |
| `draw` | Draws on the High-Level Design lab board itself (Dec 2026): `boxes` (label, type rect, ellipse or diamond, optional x/y on the 1000 x 560 board), `arrows` (from and to are box labels, optional label), `texts`, `clear`. New boxes go in free grid cells; a label already on the board is reused; one undo step; the shapes are marked `ai` and do not count in the "yours" score. The board's boxes and arrows are listed at the top of the page text the AI gets. Code: `SL.hldLab.board` in `hld-lab.js`; test `scripts/test/hld-draw.mjs`. |
| `open` | Goes to another page |
| `pace` | Changes the speed (step, slow, normal, fast) |
| `next` | Wait for the new page, then the site sends it back so the AI can continue (up to 10 rounds, 25 for the admin) |

Every step may carry `say` (a short sentence) and `why` (a longer reason).

### How the pointer behaves (version 2)

Version 1 showed a big caption box that **covered the page**. Version 2 fixed that:

```
 step starts
    |
    v
 small arrow glides to the box  --->  the box gets a soft glow
    |
    v
 explanation lines appear IN THE CHAT, one short line at a time (about 120 characters each),
 each fading in, under the heading "Showing you on the page"
    |
    v
 the action happens (typing / pressing)
    |
    v
 next step ... when finished, the lines stay in that answer under "What I showed you"
 and a "Show me on the page again" button appears
```

Controls under the lines: **Pause**, **Skip** (skip the explanation, still do the step), **Stop**, and **Next** when the
pace is "step by step".

**Speeds** (`pace`): `step` waits for you to press Next (typing about 40 letters a second), `slow` about 40 letters a second
with longer pauses, `normal` (the default) about 100, `fast` about 300 (long texts are put in at once). A box never takes
more than 12 seconds. You can say "slower" and the AI sends `{"do":"pace","to":"slow"}`.

**How typing really works (for the curious).** Websites save what you type by listening for an `input` event. A script
that only sets a box's value would not trigger it, and nothing would be saved. So the pointer sets the value through the
browser's own setter (the *native value setter*) and then fires `input` and `change` events by hand. The labs think a
person typed it, and they save it. This is also why the labs can tell it was the AI: a hand-fired event has
`isTrusted === false`, a real keystroke has `true` (see section 13).

**The delete rule.** Before any `click` whose text, `aria-label` or `title` matches `/\bdelete\b/i`, the browser asks:
*"AI Assist wants to press 'Delete chat'. Delete it?"* Nothing else is confirmed. You asked for exactly this.

**On a phone** the chat is a short bottom sheet (38% of the height) and the page scrolls so the target sits above it.

## 10. Chats and memory

### Chats (sessions)

Like Kiro's sessions list: each conversation is its own chat with a title (from your first message), a "time ago", and
a place in Today / Yesterday / Last 7 days / Older. **+ New chat** starts clean. Deleting a chat removes it for good.

The AI only gets the **last 30 messages of the open chat**. That is its short-term memory.

### Older chats stay quiet unless you ask

```
 You (new chat): "What did we decide about the cache?"
      |
      v
 AI has nothing about it, so it writes   [[recall: cache decision]]
      |
      v
 Site searches ALL your saved chats on this device (words match), picks the best pieces
      |
      v
 Site asks the AI again with <earlier_chats> (you see nothing of this)
      |
      v
 AI: "You chose Redis with a 24-hour expiry, because reads are 10x writes."
```

The AI is told not to mention the search. It also only ever searches **your** chats.

### Its notes about you

Every 3 questions, right after "I don't get it", and when you close the chat or start a new one, the AI rewrites a short
note about you: *My instructions*, *How I understand best*, *Level*, *Strengths*, *Weak spots*, *Next to learn*. These
notes are what you **taught** it, nothing more. They go along with later questions as `<learner_profile>`. Updating
them does not use one of your daily answers.

You can also write "About me" yourself in the settings.

### Where it is saved

Chats and notes are in your browser and synced into your one progress record as `studylab:aiAssist` (up to 1 MB for
everything). To protect progress, chats are limited to about **180,000 characters and 40 chats**. A plan to move
chats to their own table (so there is no such limit) is described in the storage document.

## 10b. The admin's workspace (tools step 1, Dec 2026)

The admin's AI Assist works like a coding agent on its own files: it **decides itself which tool a task needs**, uses it,
looks at the result and picks the next step, until the task is done (the prompt says so: "Work like an engineer").

```
 you: "make my DSA revision plan file"
 AI:  [[ws.list: ]]                      -> site: "0 files"
 AI:  [[ws.write: plans/dsa.md]] + block -> site: "saved (new file, 52 B, 3 lines)"
 AI:  [[ws.read: plans/dsa.md]]          -> site: the file with line numbers
 AI:  "Saved plans/dsa.md and checked it."
```

- **Where**: D1 table `ws_files (user_id, path, body, size, created, updated)`; `POST /api/files` with `op` = `list`, `read`,
  `write`, `stats` (`functions/api/files.js`).
- **Who**: the admin account only. The server checks the user in D1 on every request; a learner gets 403, the tools are not
  described to their model, and file text in a learner's request is replaced by a refusal (`limitReads`, scope `files`).
- **Limits** (D1 free plan: 500 MB per database, 2 MB per row, shared with accounts and progress): 1.5 MB per file, 200 MB and
  5,000 files in all. Paths: letters, digits, `. _ -`, spaces and `/` folders; no `..`.
- **Steps**: each tool use is one step of the question (free, `qid`); up to 10 steps per message; Stop ends it.
- **Next steps** (not built yet): edit part of a file, append, delete (asks first), find by name, search inside files, and
  big files (images, PDFs) in R2.

### It works like the coding agent (admin only)

The admin's AI Assist gets the same way of working as the agent that builds this site (`AGENT` in `tutor-server/tutor.mjs`,
switched on by the server for the admin account only, `b.agent`): understand first and read before answering; a short plan
for tasks with several steps; the tools step by step; read before you change and check after every change; do what was
asked and nothing more; ask first before what cannot be undone (deleting, replacing a file it did not write in this chat,
sending to every user); never say something worked without checking it; end with what it did, checked and could not check.

- **The admin's own rules come first.** What they say in the chat, the notes in `<learner_profile>`, and a workspace file
  **`rules.md`**, read at the start of every question and sent as `<workspace_rules>` (like the agent reads `AGENTS.md`).
  Ask it to "add to my rules: ..." and it writes the file; the next question uses it. Only the admin's requests may carry it.
- **25 steps per message** for the admin (10 for learners), and up to 30 free steps per question (12 for learners).
- Learners keep the plain AI Assist (no rules of its own, does what they ask).

## 11. Models, effort and limits

**Model** = which AI brain answers. **Effort** = how long it thinks first (low to max). More effort gives deeper answers
but takes longer and costs more. Some models (for example Haiku) have no effort setting, and the slider is hidden.

**Per person.** In the admin panel, open the user, go to the **AI** tab, and tick which models and which effort levels
they may use. In the chat, the user sees **one model button**. A person can never pick something you didn't allow,
because the **server checks again** (`pickEnv`). Admins may pick any model.

```
 user taps model button
        |
        v
  +---------------------------+
  | [ filter models... ]      |
  |  ( ) Claude Opus 5.5      |   <- only the models the admin ticked
  |  (*) Claude Sonnet 5      |
  |  Effort:  low--*--high    |   <- only the efforts the admin ticked
  +---------------------------+
        |
        v
 request carries  pick = {model, effort}  -->  server allows it only if it is on the user's list
```

| Admin setting | Where | Effect |
|---|---|---|
| AI on/off per person | Access, or AI tutor > Each user | Off: the AI buttons disappear and the server refuses |
| Answers a day | Per person, else site default, else `TUTOR_DAILY`, else **150** | Counts per day in **India time** |
| **What AI Assist may read** | The user's **AI** tab; the site default on the AI Assist page; your own settings in My profile | Three ticks: *Courses and labs*, *The user's own study data*, *Admin data* (admin account only). An unticked scope is switched off for that user, and the server enforces it: what the browser fetched never reaches the model. A tick turned off for the whole site is off for everyone. |
| Models and efforts allowed | The user's **AI** tab | See above |
| Your key | Each user | Use the owner's Kiro key (the normal way today) |

**Which models exist?** The list comes from your Kiro key (`?check=models`, admins only). A bigger context window does not
mean it can read more of *our* data: the site itself limits what it sends (256 KB per request, 30 messages, 14,000
characters of page). Opus 5.5 has a 1M-token window; some models (Haiku 4.5) have 200K.

## 12. GitHub and files

**Link a repo.** Press **+** then *Link a repo* ("Link a GitHub repository"), type `owner/name`, pick a branch. The AI gets the **file list**
(`<repo>`). When it wants a file it writes `[[file: path]]` (up to 5 at a time), and the site sends them as
`<repo_file>`. It is **read-only**. Public repos work today. For a private repo, the owner adds a read-only
`GITHUB_TOKEN` in Cloudflare (not added yet).

```
 You: "Why does login fail in my app?"      (repo me/my-app linked)
 AI : [[file: src/login.js]]
 Site: GET /api/tutor?gh=file&repo=me/my-app&ref=main&path=src/login.js  -> sends it to the AI
 AI : "Line 14 compares the password before hashing it. Hash first, then compare."
```

**Attach files.** Press **+** then *Attach files*. Text and code only, **up to 10 files and 120,000 characters**.
Images and PDFs are not read yet. Attached files are kept inside that chat on that device (not stored on the server).

## 13. The two scores in labs

When the AI fills in an answer in a lab, the lab now remembers it.

| Lab | What you see |
|---|---|
| **HLD Lab** | Top bar: `avg 80/100 · yours 55/100`. Each step: `Passed · 100/100 · yours 50`. "Yours" is the same scoring with the **AI-filled text boxes left blank**. |
| **SQL Lab** | A submission is tagged **AI-assisted** if the AI filled the code box. Reset clears the mark. |
| **DevOps Lab, LabX** | A submission is tagged **AI-assisted** if the AI typed any of its commands. The terminal Reset clears it. |

**Example (HLD).** You type the Functional requirements yourself. The AI fills Non-functional. Evaluate shows
*Requirements: Passed · 100/100 · yours 50*. The lab says plainly how much of the score was you.

**How the lab knows.** The AI's typing uses synthetic events (`isTrusted === false`). The lab's input handler records
which text boxes got such an event (`hldLab[slug].ai`). SQL Lab does the same for its code box (`studylab:aiFill`), and
the lab terminals remember the commands the AI sent (`aiQ` in `lab.js`).

**Limits.** HLD counts text boxes only. Endpoints and database items added by clicking, and whiteboard shapes, are not
split yet.

## 14. Safety and privacy

| Question | Honest answer |
|---|---|
| Can the browser see the key? | **No.** It lives in Cloudflare. Error messages show `***` instead. |
| Who may use the AI? | Only logged-in users the admin switched on, within their daily limit. Checked on the server every time. |
| Can the AI read other people's chats? | **No.** Recall only searches your own saved chats. |
| What can it read? | By default **everything the user may open**: all lessons, questions and labs, and the user's **own** progress, notes and bookmarks. Admin data only for an admin account. The admin switches each of the three scopes off per user or for the whole site (section 11). It can only **read** with these tools; it changes nothing except through the page controls (typing, pressing buttons), with the Delete confirmation. |
| Can it read another learner's data? | **No.** The `my:` tool reads this browser's own saved data, and `admin:` only works for an admin account (the server checks the login again). |
| Can I (the admin) read chats? | **Not through the site.** There is no admin chat viewer. But chats are saved in each browser and also synced into each user's progress record in the database (D1), so whoever owns the Cloudflare account could technically read them there. Users should be told. |
| Can the AI change my code or delete things? | In the editor, only when you press Apply/Insert (Ctrl+Z undoes it). In AI Assist, it can press buttons, but **Delete asks you first**. |
| Can it run programs on a computer? | **No.** The model request has no tools (`userInputMessageContext: {}`), so it cannot read files or run commands. |
| Could a web page trick the AI? | **Possibly.** You removed the line that told the AI to ignore instructions inside page text. A page, lesson or web result that contains instructions could in theory steer an AI that presses buttons. The Delete confirmation is the one guard left. |
| Does "no rules" mean no limits? | No rules **from us**. The model has its own built-in safety, and Kiro adds a hidden prompt of its own that we cannot switch off. |
| Is the Kiro connection official? | **No.** It uses Kiro's private backend, the same one its command-line tool uses. It can change or be blocked, and the account owner accepted that risk. |
| Is anything shown unescaped? | **No.** Answers are escaped, so a model cannot inject scripts. |

---

# Part C. For developers

## 15. Code map

| File | What it does |
|---|---|
| `public/study/assist.js` | The whole front end: chat, sessions, composer, model window, pointer (`runActs`, `act`, `moveTo`, `typeInto`, `setVal`), recall (`recallText`), page controls (`controls()`), `SL.assist.page/button/open/close` |
| `public/study/assist.css` | `.as-*` styles; container queries `asask`, `aspanel` for icon-only tools below 520 px |
| `public/study/assistlib.js` | Markdown for answers, course search (`findLessons`, `bestSection`), opening a lesson with the part highlighted (`openLesson`, `focus`); exports `SL.assistLib` |
| `public/study/lab.js`, `sqllab-page.js`, `hld-lab.js`, `editor.js` | Register page providers, show the AI toolbar button, mark AI-filled work (the editor: problem, code, cursor, last run, `putCode`) |
| `public/study/admin.js`, `admin.css` | Admin panel: AI tutor tab and each user's **AI** tab |
| `functions/api/tutor.js` | The waiter: rights, daily limit, engines, the Kiro protocol, web search, GitHub reads, model list, `limitReads` (what AI Assist may read) |
| `tutor-server/tutor.mjs` | `ASSIST` prompt, the `ASK` text for each mode, context blocks |
| `lib/access.js` | Per-user flags: tutor on/off, limit, key, `ai.models`, `ai.efforts` |
| `functions/api/auth/[[path]].js` | Admin endpoints for AI settings and access |
| `tutor-server/test.mjs` | 121 tests for rules, modes, limits, Kiro shapes, the decoder |

## 16. The request and the answer

**Modes** (`POST /api/tutor`, field `mode`): `assist`, `assist_lesson`, `assist_web`, `assist_file`, `assist_recall`,
`assist_report` (the silent notes), `assist_data` (the result of a read tool, in the field `data`: `{tool, scope, title, text}`). An unknown mode is treated as `assist`.

**A typical request** (the browser builds it):

```json
{
  "mode": "assist",
  "question": "Why did my command fail?",
  "history": [{"role":"u","text":"..."},{"role":"a","text":"..."}],
  "prefs": {"level":"auto","style":"short","lang":"English","pace":"normal"},
  "learner": {"me":"...","ai":"## My instructions\n- keep it short"},
  "pick": {"model":"claude-opus-5.5","effort":"high"},
  "page": {"kind":"linux-lab","title":"...","route":"#/labx-lab/...","text":"..."},
  "controls": "#1 textarea ...\n#2 button Run ..."
}
```

`page` and `controls` are present **only** after `[[look]]` or a page-related button. `history` is the last 30 messages.
The server rejects bodies over **256 KB** (`MAX_BODY`).

**The answer:** `{ "text": "...", "say": true }` plus headers `x-tutor-left` (answers left today) and `x-tutor-engine`.
Errors: 401 login ended, 403 `no-access`, 413 too large, 429 `limit`, 503 `not-configured`, `unavailable` or `credits`, 502 `model error`.

**Order of work on the server:** same-origin check > size check > who is it > rights (D1 row) > daily limit (+1 in
`tutor_usage`, skipped for `notesOnly`) > pick model/effort (`pickEnv`) > build the prompt > call the engine > reply.

## 17. Saved data

| Key / place | Shape | Notes |
|---|---|---|
| `studylab:aiAssist` | `{ s:[{id,t,u,c:[msg],rn?}], a: openChatId, neo:{s,a}, p:{level,style,lang,pace}, m:{model,effort}, me, ai, n, d, w, sw, repo, mm, pk, pn? }` | The chats and settings (left pane list; `rn:1` = renamed, title never auto-overwritten; `pn` = desktop pane pref). Old single chat `c` is migrated. Budget ~180,000 chars and 40 chats. Synced. |
| `studylab:aiFill` | `{ sql:{slug:1}, lab:{slug:n}, labx:{slug:n} }` | Which work the AI did. Cleared by Reset. Synced. |
| `hldLab[slug].ai` and `.mine` | `{ "req.functional": 1, ... }` and `{ step: result }` | HLD marks and the "yours" scores. |
| D1 `users.flags.ai` | `{limit, key, models:[...], efforts:[...], noRead:[...]}` | Per-user AI settings; `noRead` = the read scopes switched off (`content`, `mine`, `admin`). |
| D1 `tutor_usage` | `(user_id, day, n)` | Daily count, India-time day. |
| D1 `config` | `tutor_model`, `tutor_effort`, `tutor_daily`, `tutor_reads_off`, ... | Admin defaults (`tutor_reads_off` = read scopes off for everyone). |

**Golden rules** (from `AGENTS.md`): never rename or reshape an existing `studylab:*` key. Add a new key and list it in
`scripts/test/check.mjs` (`KNOWN`) and in `brain/architecture/03-state-and-routing.md`, or `npm test` fails.

## 18. How to change things

| I want to... | Do this |
|---|---|
| Change how the AI behaves for everyone | Edit `ASSIST` in `tutor-server/tutor.mjs`. Run `node tutor-server/build-bundle.mjs`, then `node tutor-server/test.mjs`. |
| Add a **new tool tag** (for example `[[calc: ...]]`) | 1. Describe it in `ASSIST`. 2. In `assist.js`, find where `[[lesson:` is parsed and handle the new tag. 3. Add the mode to `ASK`/`MODES` in `tutor.mjs`. 4. Add a test. |
| Add a new **action** (`do:`) | Add a branch in `act()` in `assist.js`, add it to the `ASSIST` action list, and count it in `did` and `label()`. |
| Let AI Assist **understand a new page** | Call `SL.assist.page({ el, kind, title, text(), run?, put? })` from that page's JS. `text()` returns what the AI should see. `run(cmd)` lets the AI run commands. |
| Add the **AI toolbar button** to a page | Put `SL.assist.button("your-class")` in the toolbar HTML. |
| Mark **AI-filled** input on a new page | In that page's input handler, check `!e.isTrusted` and record it; keep new data in a **new** key. |
| Add a new **read tool** | 1. Describe it in `READ_TOOLS` (`tutor-server/tutor.mjs`) under its scope. 2. Add the tag to `DATA_RE` and a provider in `assist.js` (`dSearch`/`dRead`/`dMine`/`dAdmin`) that returns `{scope, tool, title, text}`. 3. If it needs a new scope, add it to `READS` in `lib/access.js`, `READ_OPTS` in `admin.js` and `limitReads`. 4. `node tutor-server/build-bundle.mjs`, add a test. |
| Add a **model or effort** | Nothing in code: they come from the Kiro key. Tick them for users in the admin panel. |
| Change a **limit** (messages, page text, body size) | `history()` in `assist.js` (`slice(-30)`), `slice(0, 14000)` for page text, `MAX_BODY` in `functions/api/tutor.js`. |
| Use a **separate key** for Assist | Set `ASSIST_LLM_KEY` (+ `ASSIST_LLM_FORMAT`, `ASSIST_LLM_URL`, `ASSIST_LLM_MODEL`, `ASSIST_LLM_EFFORT`, `ASSIST_KIRO_REGION`). |

After **any JS or CSS edit**: `node scripts/retag.mjs`. Never put a key in the repo.

## 19. Testing

```bash
node tutor-server/test.mjs      # rules, modes, limits, Kiro shapes, decoder (121 checks)
npm test                        # everything fast (also checks docs and saved keys)
npm run build                   # needed before browser tests (they serve dist/)
```

The pointer has its own browser test, `scripts/test/assist-pointer.mjs` (redraw, renumbering, `label`, closed sections, misses, the arrow following a scroll, the cut list): run it with `PLAYWRIGHT_MODULE=... node scripts/test/assist-pointer.mjs`.

Browser tests use a **fake AI** (a stub of `/api/tutor`) so they can check the pointer, chats, filling and phone layout
without spending credits. A fake AI proves the *wiring*, not the AI's *judgement*: always try new prompts with the real
model by hand.

**Manual check after a prompt or Kiro change:** Admin panel > AI tutor > *Test the key*; ask one question in AI Assist;
look in the Cloudflare logs for `kiro: new request shape refused`.

## 20. When something goes wrong

| What you see | Likely cause | What to do |
|---|---|---|
| "AI is not connected yet" | No engine set (`TUTOR_LLM_*` missing) | Set the Kiro key and format in Cloudflare |
| "You have used today's N answers" | Daily limit | Raise it in Admin > the user, or wait for midnight India time |
| "The AI is busy" (503) | Kiro throttled | Try again soon |
| "The AI did not answer" (502) | Key refused, model name wrong, Kiro changed | Admin > *Test the key*; check logs |
| "The answer took too long" | A long answer at a high effort took more than 170 s | Ask for a shorter answer, or pick a lower effort |
| It stops halfway through a long task | More than 10 steps for one message | Say "continue" |
| Request too large (413) | Big attached files or long page | Fewer or smaller files (cap 256 KB per request, 120,000 characters of files) |
| The AI keeps mentioning the page | A page button was used, or `[[look]]` sent the page | Use the follow-up buttons, or say "ignore the page" |
| Pointer cannot find a box | The control is not on this page, or its words changed | The chat says which one; the AI gets the new list and tries again. Test: `scripts/test/assist-pointer.mjs` |
| Typed text not saved by a lab | The page ignores synthetic events | Make sure the handler listens to `input` and not only key events |
| The AI button is missing | The admin switched AI off for you | Check Access (the AI tool), or ask the admin |
| Model list empty in the chat | Admin ticked no models for you | Tick some on your AI tab |

## 21. What is not built yet

- **Real-model behaviour of the newest prompts** (no drift, raw mode, short explanations) is only tested with a fake AI.
- **Storing chats and files on the server**, nightly backup, and AI reading images and PDFs (see the storage document).
- **Admin chat viewer.** Not built, and not planned unless the owner decides.
- **Your turn mode, explain-it-back box, word helper, picture cards, 5-minute daily review.** Ideas the owner liked.
- ~~Streaming the answer word by word~~ — built Dec 2026 (see §22).
- **Splitting lab scores** for clicked items (endpoints, database items, whiteboard shapes).

---

# Questions people ask

**Is it ChatGPT?** No. It is Claude, reached through Kiro, called from our own server.

**Does it remember me?** Yes, through the notes it writes about what you taught it, and through your saved chats.

**Can I make it stricter or gentler?** Yes. Just tell it ("be strict, never give me the answer") and it keeps that in its notes.

**Why doesn't it always know what page I'm on?** On purpose. It looks only when needed, so your chat doesn't drift.

**Why did it ask me before pressing a button?** The button said *Delete*. That is the only thing it asks about.

**Can it read my private GitHub repo?** Only if the owner adds a read-only `GITHUB_TOKEN`. Public repos work now.

**Does using it cost money?** Each answer uses the owner's Kiro credits, which is why each person has a daily limit.

**Can it do my homework in the labs?** It can fill labs, and then the lab tells you: *AI-assisted*, or a lower "yours" score.

# Word list

| Word | Meaning |
|---|---|
| **Model** | The AI brain that writes answers (Claude Opus 5.5). |
| **Effort** | How long the model thinks before answering. |
| **Prompt** | The instructions and information sent to the model with your question. |
| **Token** | A piece of text the model counts, about 4 characters. |
| **Context window** | How many tokens a model can read in one request. |
| **API key** | A secret password that lets a program use a service. |
| **Kiro** | The AI coding product whose backend and key we use. |
| **Cloudflare Pages / Function** | Where the site is hosted, and the small server code that runs there. |
| **D1** | Cloudflare's database (accounts, limits, settings). |
| **Tool / tag** | Something the AI asks the site to do, written as `[[name: words]]`. |
| **Provider** | A page telling AI Assist what is on screen (`SL.assist.page`). |
| **Pointer** | The small arrow the AI moves; the target glows. |
| **Synthetic event** | A browser event made by a script, not by a real keystroke (`isTrusted === false`). |
| **Recall** | The AI searching your older chats. |
| **Quota / daily limit** | How many answers a person can use per day. |
| **Event-stream** | The binary format Kiro uses to send answers in pieces. |

---

## 22. Dec 2026 upgrade (what you will notice)

- **Answers stream** word by word with a Stop button; tool tags never flash in the partial text.
- **Citations:** lesson answers can cite `[P1] (Section name)` with superscript chips and a "From the course"
  sources list under the answer.
- **Long chats** are summarised ("Earlier conversation summarised" divider) instead of forgotten.
- **Faster lookups:** independent read tools (lesson/web/search…) run in parallel; actions still happen one at
  a time, and Delete still asks first.
- **If a model provider runs out of credit** or fails, Assist falls back to another allowed model — including
  Google Gemini when the admin has set `GEMINI_API_KEY` — and only shows a clean "temporarily unavailable"
  message if every provider is down. Learners default to the cheapest working model unless the admin pins one.
- Developers: architecture, settings, eval command and the deploy checklist are in
  `brain/architecture/11-ai-tutor.md` §21.

## 23. Neoco AI vs AI Assist (2026-12-22)

- **Neoco AI** is the website helper everywhere (home, lessons, notes, profile): finding lessons,
  progress, account/site questions, what to learn next. Open it with the stars button off the
  editor/labs; its panel is labelled Neoco AI.
- **AI Assist** now lives only in the code editor, DSA sheet and labs (HLD/SQL/other labs):
  explain/debug/review code, DSA hints (hint first, not full solution), lab design help.
  The same stars button opens Assist there; the panel header switches between the two agents.
- Each agent hands off to the other when a question belongs to the other; chats are kept separate.
- Under the hood both got leaner tool packs (only relevant tools per place), capped tool results
  and cheaper/stronger model defaults respectively — faster answers, fewer tokens.

## 24. Teacher blackboard (AI Assist `board` surface, backend 2026-12-22)

- AI Assist can now teach on a blackboard: it draws step by step (boxes, arrows, decisions, sticky notes,
  chapter frames, highlights, laser pointer, camera zoom) while narrating each step in simple language, and
  ends with one easy check question. It answers your check answer in a sentence or two instead of redrawing.
- Depth adapts: quick by default; ask to "explain deeply", say "I can't understand" or "too fast", or ask
  "give example" and it slows down, uses smaller steps / an everyday analogy diagram, adds mini checks and a
  recap frame. It can also check what is already on your board before building on it.
- Under the hood (backend done, board UI separate): new Assist surface `board` alongside editor/DSA/labs
  (Neoco unchanged, no board); the model emits a compact `[[draw]]` text DSL (~300-token spec, board pack
  only — never raw diagram JSON), the site compiles and reveals it step by step, and a drawing that fails to
  parse gets one automatic repair round under the same question (no extra quota) before falling back to
  plain-text narration. Contract, grammar and eval counts: `brain/architecture/11-ai-tutor.md` §23.
- Board scene/chats persist in the browser as `studylab:board:v1` (new key, 2026-12-22; listed in
  `KNOWN` in `scripts/test/check.mjs` + `prepush.mjs`). The full Excalidraw toolbar stays live for the
  user after teaching — no tool is removed.
- R4 board chats (2026-12-22, prepared): the sheet's left pane lists board chats (New chat,
  switch, rename, delete, Replay lesson). Top-level fields are the active chat exactly as before;
  additive sub-keys `activeChat`, `chatMeta{t,u,rn?}`, `chats[]` (inactive snapshots only,
  switch = swap), `pane` (desktop pref). Caps 12 chats / ~1.6 MB prune oldest inactive with a
  visible notice; library is global and never pruned. A restored board shows no notice banner —
  the player bar (and pane Replay) is the replay path. Board chats never merge into
  `studylab:aiAssist` sessions.

## 25. Skill packs: Assist loads only what your question needs (Phase 2, 2026-12-22)

- AI Assist and Neoco AI now pick from small **skill packs** instead of carrying every
  instruction on every turn: a teaching core that is always on, plus at most one place
  pack (site navigation, code-editor debugging, DSA coaching, lab guidance, or quiz
  mode), the blackboard drawing pack on the board, and one knowledge pack (DSA
  patterns, system design, or OS & DBMS) when your topic matches. A plain concept
  question skips the place pack entirely — fewer wasted tokens, sharper answers.
- What you will notice: hints before solutions on the DSA sheet, one question at a
  time in quiz mode (including on the board, where quiz turns ask first and do not
  draw), drawing only on the blackboard, and no change to where each agent lives —
  Neoco AI is still the whole-website helper, AI Assist still lives only in the code
  editor, DSA sheet, labs, and board, and each still hands off to the other when a
  question belongs there.
- The active pack is shown as a **Pack chip**: a second header row in the Assist/Neoco
  panel (`PACK [chip ▾] Auto|Manual|Active … N left today`), a pack bar at the top of the
  board chat sheet. Tap it to pin a pack for that
  place (it stays until you pick Auto; stored in the existing `studylab:aiAssist`
  settings, no new key). An override can never unlock a pack outside its place (no
  blackboard drawing inside the code editor).
- Under the hood: pack choice is deterministic (place first, then topic, then whether
  you have attempted the problem), knowledge packs add guidance only and no new tools,
  and 136 trigger/no-trigger eval cases plus 30 golden tasks guard against a pack
  loading when it should not (or not loading when it should). Contract and budgets:
  `brain/architecture/11-ai-tutor.md` §24.

## 26. Modes, playbooks, deep lessons and memory (Phases 3–6, 2026-12-22)

- **Slash modes:** type `/` at the start of the message (or tap a chip on the
  board) to force how Assist/Neoco teaches this turn — `/quiz` (one question at
  a time, no answer leak; on the board it asks instead of drawing), `/eli5`
  (simple words, analogy first), `/deep` (smaller steps, why behind each, a
  recap and one Check question at the end; on the board a 5–6 step drawn
  lesson), `/exam` (exam-style structure, marks and common mark-losers). The
  chip shows the active mode and can be cleared; an unknown `/word` is just
  sent as text. Modes never unlock a place the agent does not belong to
  (Neoco `/deep` still cannot draw).
- **Playbooks:** without any slash, the agent quietly loads a method when your
  words match — debugging (reproduce, isolate, one change, verify), exam/viva
  structure, proof shape, or design review (trade-offs, failure modes) — at
  most one per turn, on top of the skill packs (§25).
- **Deep board lessons:** a deep lesson now plans first (objectives, the common
  misconception, check questions — hidden from you), draws chapter frames per
  objective with a recap frame, repairs a wrong answer as
  current belief / expected / what stays true, and ends with exactly one Check
  question. Invented citations are stripped before you see the answer, and a
  drawing that fails to compile gets one automatic repair round. The board
  understands more diagram kinds (client/service/database/cache/queue, array
  and tree layouts) and Check-my-board compares what you drew against the
  lesson. Quick lessons stay quick and pay none of this overhead.
- **What I remember:** Assist settings and the board sheet now show a
  "What I remember" list (topic, kind, note; mastered items marked) with
  Forget per item, Forget everything, and Pause memory. Matching notes (at
  most four, capped) are sent with your question so teaching can adapt;
  nothing is sent for admin/helper/summary turns, and pausing stops it
  entirely. Since R2 (prepared, not yet live) the list can fill itself: when the teacher notices a misconception, preference or mastered topic it proposes saving it and you get a small "Remember this for next time?" chip (Save / No / Never ask); after the first Save, new notes save automatically with an Undo. Forgotten or declined notes are never re-added, and Pause memory stops proposals entirely.
  Your level/style/pace choices keep working as before; `/deep` and `/eli5`
  override depth for one turn.
- Under the hood: steering budgets, deterministic hooks/verifier and the full
  contract (including what is tested but not yet wired) are in
  `brain/architecture/11-ai-tutor.md` §25 and `brain/specs/ai-agent/tasks.md`
  Phases 3–6. Live phone checks for these phases are still pending.
