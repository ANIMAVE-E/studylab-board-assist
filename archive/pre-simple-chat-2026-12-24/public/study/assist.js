/* Study Lab: ONE stars entry, two personas in the same panel (dual-persona, Dec 2026).
   - Neoco AI (learner, modes neoco*): whole-website help site-wide - navigation, courses, lessons,
     progress, account, learning guidance. This is what the stars open everywhere EXCEPT the surfaces below.
   - AI Assist (modes assist*): ONLY in the code editor, on the DSA sheet and in the labs (Linux Lab,
     DevOps Lab, SQL Lab, HLD lab, Real Backend / Repository workspaces); the stars open Assist there.
   The panel header names the current persona and carries one switch link to the other agent, so there
   is never a second floating button. Assist opened off-surface (a manual switch, navigating away
   mid-chat, a deep link) shows a handoff card whose button switches the panel to Neoco in place.
   The admin's Neoco (animave.js, #/animave, mode animave) is a separate admin-only page and is
   unchanged; learners never land there from this panel. brain/architecture/11-ai-tutor.md "AI Assist".

   - The round AI button (bottom right) opens the chat; Escape or the X closes it. Selecting text on a page shows
     "Explain" / "Ask AI" next to it.
   - Attach files (paper clip, drag and drop or paste: text and code, 10 files and 120,000 letters per chat) and link a
     GitHub repository (owner/name and a branch, saved as repo): its file list goes with every question and the AI reads
     files with [[file: path]]. Assist only; the Neoco composer hides both.
   - Raw (Dec 2026, the owner's wish): no rules of its own, and no page context unless it asks with [[look]] (or a page
     button or Explain on selected text is used). Settings that are "auto" are not sent.
   - Every question goes with what is on the screen (the page's provider below, or the page's own text), the selected
     text, the list of every course on the site, the learner's choices (level, style, language) and the learner profile
     AI Assist keeps (its own notes and chats). POST /api/tutor, modes neoco/neoco_page/neoco_data/
     neoco_lesson/neoco_web/neoco_recall/neoco_summary for Neoco and assist/assist_* (+surface) for Assist.
     Neoco tools: look/lesson/web/open/recall + search/read/my reads + page actions without draw/run.
   - The answer may ask for a course lesson ([[lesson: words]]) or the internet ([[web: words]], up to 3 searches for one
     question, two pages read each time): the site fetches it at once and asks again with it, no permission step. A lesson answer gets "Open the lesson" (highlighted there).
     A lesson lookup sends the best passages of the best lessons (lesson.passages, cited as [P1]..[P4] in the answer,
     listed under it); several independent read tags in one reply (search/read/my/admin/lesson/web/recall) run at
     once and come back in one follow-up (agentcore.js). A chat that outgrows the history budget sends an
     extractive local summary of its oldest turns as summary, plus the newest turns in full.
   - It acts on the page with a visible pointer: every question sends the page's controls (boxes with their text, buttons,
     links, headings) as #numbers; the answer may end with a ```actions JSON block of steps (point, fill, check, choose,
     click, scroll, run, open, next) that run one after another (risky buttons such as Delete ask first; "next" sends the
     new page back so it can continue, up to 10 rounds, 25 for the admin). The answer keeps "Show me on the page again".
   - Every step has a full "why" (depth fit to the learner): it shows in a card while the step is done, and the run waits
     for "Got it, next" (except at the fast pace). The answer keeps "What I did and why".
   - It opens pages for the learner: [[open: a route | lab: words | devops-lab: words | lesson words]] goes there and
     moves the chat to the side (on phones it closes); the answer keeps an "Open: ..." button.
   - Code blocks get Copy, and on lab pages "Run in terminal".
   - In the code editor (editor.js) the AI button sits in the top bar and the page (problem, language, code, cursor, last run)
     comes from SL.assist.page; "Use in editor" under a code block puts it into the editor (selected text, else everything).
   - In the labs (Linux Lab, DevOps Lab, SQL Lab, HLD lab) the stars sit in the lab's toolbar (SL.assist.button)
     instead of floating; on phones they sit in the site's top bar (icon only) on every page. Stars only,
     one entry everywhere: Neoco off-surface, Assist on editor/DSA/lab.
   - Every 8 questions the assistant rewrites its notes about the learner (studylab:aiAssist ai), so it keeps adapting.
   Pages give their context with SL.assist.page({ el, kind, title, text(), run?(cmd), put?(code) }); it counts while el is
   on the page (lab.js).
   - A full chat window by default; the size button docks it at the side so the page stays in view (saved as w).
   - Model and effort: the chat lists only what the admin assigned to the user (admin AI Assist, "Models each user can
     choose"); the server checks the pick again.
   Saved: studylab:aiAssist = { s: [Assist chats { id, t, u, c: [messages, newest 40], sum? }], a: current Assist chat id,
     neo: { s: [Neoco chats, same shape], a: current Neoco chat id } (separate threads per persona; older
     saves without neo keep working and gain it on first Neoco use),
     p: { level, style, lang }, n: questions since the last notes, w,
     m: { model, effort }, me: { t, u } (About me), ai: { t, u, n } (its notes), repo: { name, ref },
     mm: { items: [{ t: topic, k: kind, txt, ts, mastered }], off, consent?, tomb?: [keys], pending?: [proposals] } (learner memory, Phase 6 + R2 write path;
     new sub-key only, existing keys never reshaped; <=4 lines sent as memory: string[]),
     pk: { neoco|editor|dsa|lab|board: packId } (manual pack override per surface, Phase 2 task 2.2;
     absent surface = Auto, the server router decides),
     pn: 1 (R4: desktop left-pane preference; drawer modes always start closed),
     op: 1 (fix-ui2 B: desktop right options-pane preference, static full >=1280px only;
     drawer modes always start closed), sw: docked panel width px (fix-ui2 B: total width
     incl. rail; an old <=460 value was the pre-split default and upgrades to the wide dock) }
   R4 left pane: the chat list lives in .as-pane (static 264px in full mode
   >=1100px, slide-over drawer otherwise), conversation stays visible; a
   renamed chat carries additive rn:1 on its session so setMsgs never
   overwrites the title. Board chats are a separate store (boardpage.js). A chat may also carry agenda {topic,items,chapter,phase}, qz (quiz picks) and ctx (last j.context), all additive.
   Packs: the header chip shows the active pack - manual override first, then the server's last
   routed packs (x-tutor-packs header on stream + JSON, JSON pack/packs field as fallback), else a
   deterministic client mirror of the router (surface + intent keywords, packMirror). Canonical id
   is quiz-check (alias quiz accepted from server/storage, never sent). A manual override is sent
   as pack: "<id>" on every learner-turn request
   for that surface (follow-up tool rounds included; background notes/helper/summary excluded).
   No override = no pack field at all, so the server router stays in charge.
     (an answer taught from lesson passages also keeps ps: [{ title, section }] for its [P1] citations)
   Fix-long2 C (panel): a stalled/failed chapter auto-resumes on a fixed
   backoff (2s/5s/12s/30s, agentcore RETRY_DELAYS) instead of waiting for a
   manual Resume; Pause = finish/hold the lesson (resumable), Stop = cancel
   now (also cancels a pending auto-resume). Raw spec leaks
   (`Step [Recap]{...} objectives ]]`) are scrubbed at render/save/history/
   streaming (agentcore scrubLeaks) and duplicate text/captions are trimmed.
   Fix-long3 C (panel mirror of board): a chapter's Check question pauses
   auto-continue until the student answers (answering resumes the lesson),
   Continue/Skip proceed at once; the pause is a persisted toggle
   (studylab:aiAssist cq: 0|1, absent = on). The outline also carries a
   stop-after-chapter-N control (agenda.stopAt, additive; Resume clears a
   reached stop), the current chapter title synced in outline + chat
   (message ch:{n,total,title}, additive), and a fold toggle so the outline
   + composer never bury the chat on a phone. No welcome-back template is
   rendered, saved or sent as history. Markdown/LaTeX is scrubbed to plain
   readable text at render/save/history/streaming (agentcore cleanText).
   Fix-long4 C (panel parity): a Check answer with a colon/list never
   becomes a new outline (an outline needs teaching/design intent);
   agendas are canonicalised on parse/persist/restore (duplicate chapters
   merged, done = a prefix, chapter = next to teach, so progress/resume
   cannot be off by one); stop-after/check-wait survive server refines,
   reload and Resume-before-the-stop; a chapter finish/proceed is
   exactly-once; an interrupted stream auto-resumes the SAME chapter
   (or the Check feedback), the partial is never marked done and a
   failed reply's agenda echo is ignored.
   Fix-long5 C (panel, Uber long-topic faults): a stop-after-chapter-N
   clause in the prompt (variants incl. word numbers) sets agenda.stopAt
   and is never an outline label; teaching-style instruction clauses
   ("simple first then deep" etc.) are stripped from chapter labels/topic
   on parse/persist/restore; Simple/Deep sections render as visible
   headings; every chapter gets Check feedback (model Check line or a
   chapter-tied synthetic one; final, paused-after and stopped-at-N
   included, pause-off kept answerable as agenda.lastCheck, hold flag
   keeps a paused/stopped hold after feedback); stale/other-chapter
   Checks are cleared in agendaNorm; progress counts update the moment
   a chapter reply lands; [[page...]] tags are stripped at
   render/save/history/streaming and before the agent loop; stopped
   copy is friendly and explicit; auto-retry is silent (normal busy
   note, no snag/try-count/toast/duplicate).
   Fix-ui2 B (2026-12-22, owner: chat window too small): KiroCrew split layout. Options move
   out of the chat column: LEFT pane = nav + teacher apps + chats (rail + static pane on
   laptop full, drawer elsewhere), CENTER = navbar + chat (flex-1, column cap 1120px) +
   composer, RIGHT pane = persona switch, agent/project/context/model (+ its popover),
   pack (+ its popover) and option rows (static collapsible full >=1280px, drawer
   elsewhere). Phone: chat full width/height, both panes are navbar-toggled drawers,
   >=44px targets. Docked panel is much wider (720px default at 1440, drag 480-980).
   Same IDs, data-as actions, personas and storage shape (additive op/sw only).
   Fix-all C (2026-12-22 live-test defect D): internal tool markers
   ([[web:]], [[lesson:]], ...) are stripped at render/save time, so
   streamed, salvaged and OLD saved chats never show them (code fences
   and inline code keep theirs: those are examples), and any error or
   note promising Retry carries a working Retry button. */
(function () {
  "use strict";
  var SL = window.SL = window.SL || {};
  var KEY = "studylab:aiAssist", MAXM = 40, NOTES_EVERY = 3; // it rewrites its notes on the learner every 3 questions (and more often, below)
  var E = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var DONTGET = /\b(don'?t|do not|didn'?t|not) (get|understand|understood)\b|\bconfus|\bnot clear\b|\blost\b|\bsamajh|\bsamjh|^\s*\?+\s*$|^\s*huh/i;
  var LEVELS = [["auto", "Decide for me"], ["beginner", "Complete beginner (school level)"], ["basics", "I know the basics"], ["intermediate", "Intermediate"], ["advanced", "Advanced"], ["expert", "Expert, go deep"]];
  var STYLES = [["auto", "Decide for me"], ["simple", "Simple words and everyday analogies"], ["examples", "Examples first, theory after"], ["steps", "Step by step, slowly"], ["visual", "Diagrams and pictures"], ["short", "Short and direct"], ["deep", "Deep and detailed"]];
  var PACES = [["step", "Step by step: I press Next after every step"], ["slow", "Slow: it waits while I read each explanation"], ["normal", "Normal (default)"], ["fast", "Fast: explanations move on by themselves"]];
  var LANGS = [["auto", "Same as my question"], ["english", "English"], ["hinglish", "Hinglish"], ["hindi", "Hindi"]];
  var providers = [];
  var CLIP = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m21.4 11.1-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.8-7.8"/></svg>', GH = '<svg class="as-gh" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 0C3.6 0 0 3.6 0 8c0 3.5 2.3 6.5 5.5 7.6.4.1.5-.2.5-.4v-1.4c-2.2.5-2.7-1-2.7-1-.4-.9-.9-1.2-.9-1.2-.7-.5.1-.5.1-.5.8.1 1.2.8 1.2.8.7 1.2 1.9.9 2.3.7.1-.5.3-.9.5-1.1-1.8-.2-3.6-.9-3.6-4 0-.9.3-1.6.8-2.1-.1-.2-.4-1 .1-2.1 0 0 .7-.2 2.2.8.6-.2 1.3-.3 2-.3s1.4.1 2 .3c1.5-1 2.2-.8 2.2-.8.4 1.1.2 1.9.1 2.1.5.6.8 1.3.8 2.1 0 3.1-1.9 3.7-3.6 3.9.3.3.5.8.5 1.5v2.2c0 .2.1.5.6.4C13.7 14.5 16 11.5 16 8c0-4.4-3.6-8-8-8z"/></svg>';
  // ---------------------------------------------------------------- attached files and a linked GitHub repository
  // Files (text and code) stay attached to this chat until removed or a new chat; they go with every question. The
  // repository (owner/name and a branch) is saved; its file list goes with every question and the AI reads files with
  // [[file: path]] (GET /api/tutor?gh=...).
  var TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|jsonl|ya?ml|toml|ini|cfg|conf|env|log|xml|html?|css|scss|less|js|mjs|cjs|jsx|ts|tsx|py|ipynb|java|kt|c|h|cc|cpp|hpp|cs|go|rs|rb|php|swift|sql|sh|bash|zsh|ps1|bat|dockerfile|tf|hcl|gradle|properties|r|lua|pl|dart|vue|svelte|graphql|proto)$|^(dockerfile|makefile|readme|license|\.gitignore|\.env)$/i;
  function isDebugText(t) { return /(\b\d+\s+lines?\s+(were\s+)?skipped\b|line\(s\) were skipped|\[debug\]|stack trace|TypeError|ReferenceError|compiled\.errors)/i.test(String(t || "")); } // internal diagnostics never reach the learner
  function toast(t, k) { if (isDebugText(t)) return; if (window.SLToast) SLToast(t, k || "err"); else { A.note = t; A.bad = k !== "ok"; draw(); } }
  function addFiles(list) {
    var left = 120000 - A.files.reduce(function (n, f) { return n + f.text.length; }, 0);
    [].slice.call(list || []).forEach(function (f) {
      if (A.files.length >= 10) { toast("At most 10 files in one chat."); return; }
      if (!(TEXT_EXT.test(f.name) || /^text\/|json|xml|javascript|yaml|csv/.test(f.type || ""))) { toast(f.name + ": only text and code files can be read (not pictures or PDFs yet)."); return; }
      if (f.size > 400000) { toast(f.name + " is too big (more than 400 KB)."); return; }
      var r = new FileReader();
      r.onload = function () {
        var t = String(r.result || ""); if (t.length > left) { toast(f.name + " was cut: the files of one chat can hold 120,000 letters."); t = t.slice(0, Math.max(0, left)); }
        left -= t.length; if (!t) return;
        A.files = A.files.filter(function (x) { return x.name !== f.name; }).concat([{ name: f.name, text: t, size: f.size }]); drawFiles(); grow();
      };
      r.readAsText(f);
    });
  }
  function drawFiles() {
    var box = A.el && A.el.querySelector("#asFiles"); if (!box) return;
    var rp = st().repo;
    box.innerHTML = A.files.map(function (f, i) { return '<span class="as-fchip">' + CLIP + "<b>" + E(f.name) + "</b><small>" + Math.max(1, Math.round(f.size / 1024)) + ' KB</small><button type="button" data-as="unfile" data-i="' + i + '" aria-label="Remove ' + E(f.name) + '">' + ico("x") + "</button></span>"; }).join("");
    box.hidden = !A.files.length;
    var rb = A.el.querySelector("#asRepoBtn");
    if (rb) { rb.innerHTML = GH + "<span>" + (rp ? E(rp.name) + (rp.ref ? '<i class="as-ref">' + E(rp.ref) + "</i>" : "") : "Link a repo") + "</span>"; rb.classList.toggle("is-on", !!rp); }
  }
  function ghGet(q) { return fetch("/api/tutor?" + q, { credentials: "same-origin" }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); }); }
  var TREE = {};
  function treeOf(rp) {
    var k = rp.name + "@" + (rp.ref || ""); if (TREE[k]) return Promise.resolve(TREE[k]);
    return ghGet("gh=tree&repo=" + encodeURIComponent(rp.name) + "&ref=" + encodeURIComponent(rp.ref || "")).then(function (j) {
      if (j._status !== 200) return null;
      TREE[k] = j.paths.join("\n").slice(0, 12000) + (j.truncated || j.paths.join("\n").length > 12000 ? "\n\u2026 (" + j.total + " files, list cut)" : ""); return TREE[k];
    }, function () { return null; });
  }
  function repoBox(open) {
    var box = A.el.querySelector("#asRepoBox"), rp = st().repo;
    if (!open) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    box.innerHTML = '<p class="as-rb__h">' + GH + " GitHub repository</p>" +
      '<div class="as-rb__f" data-repoform><input name="repo" id="asRepoIn" placeholder="owner/name or a github.com link" value="' + E(rp ? rp.name : "") + '" autocomplete="off" spellcheck="false" aria-label="Repository"><button type="button" class="as-btn as-btn--go" data-as="linkrepo">' + (rp ? "Change" : "Link") + "</button></div>" +
      (rp ? '<label class="as-rb__b">Branch <select id="asBranch"><option>' + E(rp.ref || "") + '</option></select></label><button type="button" class="as-btn" data-as="unrepo">Unlink</button>' : "") +
      '<p class="as-rb__s" id="asRepoSt">' + (rp ? "The AI sees its file list and opens the files it needs." : "Public repositories work right away. Private ones need GITHUB_TOKEN in Cloudflare.") + "</p>";
    var inp = box.querySelector("[name=repo]"); if (!rp) inp.focus();
    if (rp) ghGet("gh=branches&repo=" + encodeURIComponent(rp.name)).then(function (j) {
      var sel = box.querySelector("#asBranch"); if (!sel || j._status !== 200) return;
      sel.innerHTML = j.branches.map(function (b) { return "<option" + (b === rp.ref ? " selected" : "") + ">" + E(b) + "</option>"; }).join("");
    });
  }
  function linkRepo(name) {
    var stEl = A.el.querySelector("#asRepoSt"); if (stEl) stEl.textContent = "Checking\u2026";
    ghGet("gh=branches&repo=" + encodeURIComponent(name.trim())).then(function (j) {
      if (j._status !== 200) { if (stEl) stEl.textContent = j.error || "Could not open that repository."; return; }
      save(function (v) { v.repo = { name: j.repo, ref: j.def }; }); drawFiles(); repoBox(true);
      treeOf(st().repo).then(function (t) { var e2 = A.el.querySelector("#asRepoSt"); if (e2) e2.textContent = t ? "Linked. The AI sees " + t.split("\n").length + " file names on " + j.def + "." : "Linked, but the file list did not load."; });
    });
  }
  var SPARK = '<svg class="ico as-spark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>';
  var A = { files: [], open: false, busy: false, note: "", bad: false, sel: "", view: "chat", left: null, leftBy: {}, built: false, persona: "neoco", pane: false, opts: false, renaming: null };

  function lib() { return SL.assistLib; } // assistlib.js: markdown, course search, opening a lesson
  function ro() { return !!SL.viewAs; }
  function ico(n) { return SL.ico ? SL.ico(n) : ""; }
  function activeAccount() { return window.SLSync && SLSync.current(SLSync.capture()); }
  function st() { var v = SL.LS && (ro() || activeAccount()) ? SL.LS.get(KEY, {}) : {}; return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }
  function save(fn) { if (ro() || !activeAccount() || !SL.LS) return; var v = st(); fn(v); SL.LS.set(KEY, v); }
  // ---- chats (like Kiro's session list): each has an id, a title, a time and its messages. They share the saved-progress
  // space (1 MB for everything) with all of the learner's progress, so the whole list is kept under about 180 KB.
  var BUDGET = 180000, NEO_BUDGET = 90000; // Assist chats keep their old budget; Neoco gets its own, smaller one (shared LS space)
  // ---- personas: "neoco" (learner website help, site-wide) and "assist" (editor/DSA/lab only)
  function persona() { return A.persona === "assist" ? "assist" : "neoco"; }
  function personaName(p) { return (p || persona()) === "assist" ? "AI Assist" : "Neoco AI"; }
  function modeFor(base) { return persona() + (base ? "_" + base : ""); } // neoco/neoco_page/... or assist/assist_page/...
  function threadOf(v, p) { // the {s, a} box of one persona inside the saved object
    if ((p || persona()) === "assist") return v;
    if (!v.neo || typeof v.neo !== "object" || Array.isArray(v.neo)) v.neo = { s: [], a: null };
    return v.neo;
  }
  function titleOf(list) { var f = (list || []).filter(function (m) { return m.r === "u" && !m.h && m.t; })[0]; var t = f ? f.t.replace(/\s+/g, " ").trim() : "New chat"; return t.length > 52 ? t.slice(0, 50) + "\u2026" : t; }
  function sessionsOf(v, p) {
    var t = threadOf(v, p);
    if (!Array.isArray(t.s)) { t.s = []; if ((p || persona()) === "assist" && Array.isArray(v.c) && v.c.length) { t.s.push({ id: "s" + Date.now().toString(36), t: titleOf(v.c), u: Date.now(), c: v.c }); t.a = t.s[0].id; } if ((p || persona()) === "assist") delete v.c; } // the single chat of older versions becomes the first Assist chat
    if ((p || persona()) === "assist" && v.deletedChats) t.s = t.s.filter(function (c) { return !Object.hasOwn(v.deletedChats, c.id); });
    return t.s;
  }
  function sessions(p) { var v = JSON.parse(JSON.stringify(st())); return sessionsOf(v, p); }
  function activeId(v, p) {
    var t = threadOf(v, p);
    if ((p || persona()) !== "assist") return t.a;
    if (A.assistActive === undefined) A.assistActive = t.a || null;
    return A.assistActive;
  }
  function setActive(v, id) {
    threadOf(v).a = id;
    if (persona() === "assist") A.assistActive = id;
  }
  function msgs(p) { var v = JSON.parse(JSON.stringify(st())), t = threadOf(v, p), s = sessionsOf(v, p), cur = s.filter(function (x) { return x.id === activeId(v, p); })[0]; return cur ? cur.c : []; }
  // a chat may carry sum: { t, n, k, u }, the extractive summary of its oldest messages (historyPlan below).
  // Older chats have no sum; that is fine, it is written the first time the chat outgrows the history budget.
  function chatSum() { var v = st(), t = threadOf(v), s = sessionsOf(v), cur = s.filter(function (x) { return x.id === activeId(v); })[0]; return cur && cur.sum && cur.sum.t ? cur.sum : null; }
  function saveSum(sum) {
    A.chatSum = sum;
    save(function (v) {
      var t = threadOf(v), s = sessionsOf(v), cur = s.filter(function (x) { return x.id === activeId(v); })[0];
      if (!cur) return;
      if (sum) cur.sum = sum; else delete cur.sum;
    });
  }
  function trimSessions(v) {
    var t = threadOf(v), s = t.s, budget = persona() === "assist" ? BUDGET : NEO_BUDGET, size = function () { return JSON.stringify(s).length; };
    s.sort(function (a, b) { return b.u - a.u; });
    while (s.length > 40) s.pop();
    while (s.length > 1 && size() > budget) { var k = s.length - 1; if (s[k].id === t.a) k--; if (k < 0) break; s.splice(k, 1); }
    var cur = s.filter(function (x) { return x.id === activeId(v); })[0];
    while (cur && cur.c.length > 4 && size() > budget) cur.c.shift();
  }
  function setMsgs(list) {
    var previous = A.savedAssistMsgs || [];
    list = list.slice(-MAXM).filter(function (m) { return !(m && m.r === "a" && isWelcomeTemplate(m.t)); }).map(function (m) { return m && m.r === "a" ? Object.assign(cleanMsg(m), { mid: m.mid, at: m.at }) : m; }); A.msgs = list;
    save(function (v) {
      var t = threadOf(v), s = sessionsOf(v), cur = s.filter(function (x) { return x.id === activeId(v); })[0];
      if (!cur) { if (!list.length) return; cur = { id: "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), t: "", u: 0, c: [] }; s.push(cur); setActive(v, cur.id); }
      if (persona() === "assist") list.forEach(function (m, i) {
        if (!m || m.mid) return;
        var prior = previous[i];
        if (prior && prior.r === m.r && prior.t === m.t) {
          if (prior.mid) { m.mid = prior.mid; m.at = prior.at; }
        } else { m.mid = crypto.randomUUID(); m.at = Date.now(); }
      });
      if (persona() === "assist") {
        list = SLSync.mergeAssistMessages(previous, list, cur.c);
        A.msgs = list;
        A.savedAssistMsgs = JSON.parse(JSON.stringify(list));
      }
      cur.c = list; if (!cur.rn) cur.t = titleOf(list); cur.u = Date.now();
      if (A.agenda) cur.agenda = agendaCanon(A.agenda); if (A.quizState && Object.keys(A.quizState).length) cur.qz = A.quizState;
      if (A.lastContext) cur.ctx = A.lastContext;
      trimSessions(v); // rn:1 = renamed, title is the student's; agenda/qz/ctx are additive per-chat keys
    });
  }
  function curSession() { var v = st(), t = threadOf(v), s = sessionsOf(v); return s.filter(function (x) { return x.id === activeId(v); })[0] || null; }
  function loadChatExtras() { cancelAgendaTimers(); A.agendaRetryN = 0; var cur = curSession(); A.agenda = cur && cur.agenda ? agendaNorm(cur.agenda) : null; A.quizState = cur && cur.qz && typeof cur.qz === "object" ? cur.qz : {}; A.lastContext = cur && cur.ctx ? cur.ctx : null; A.agendaAuto = false; A.agendaSentChapter = null; A.resumeAfterAnswer = false; A.checkAnswer = null; A.agendaFold = null; A.agendaFinishedKey = null; A.pendingCheckQ = null;
    if (A.agenda) saveAgenda(); } // persist the repaired (deduped/canonical) outline on restore
  function newChat() { cancelAgendaTimers(); A.agendaRetryN = 0; if (persona() === "assist") A.savedAssistMsgs = []; A.msgs = []; A.chatSum = null; A.citePs = null; A.agenda = null; A.quizState = {}; A.lastContext = null; A.agendaAuto = false; A.agendaSentChapter = null; A.resumeAfterAnswer = false; A.checkAnswer = null; A.agendaFold = null; A.agendaFinishedKey = null; A.pendingCheckQ = null; clearServerPack(packKey()); save(function (v) { sessionsOf(v); setActive(v, null); }); }
  function openSession(id) { save(function (v) { var s = sessionsOf(v); if (s.some(function (x) { return x.id === id; })) setActive(v, id); }); A.msgs = msgs(); if (persona() === "assist") A.savedAssistMsgs = JSON.parse(JSON.stringify(A.msgs)); A.chatSum = chatSum(); A.citePs = null; loadChatExtras(); clearServerPack(packKey()); }
  function deleteSession(id) {
    cancelAgendaTimers();
    var was = activeId(st()) === id;
    save(function (v) {
      var t = threadOf(v);
      t.s = sessionsOf(v).filter(function (x) { return x.id !== id; });
      if (persona() === "assist") v.deletedChats = Object.assign({}, v.deletedChats, { [id]: Date.now() });
      if (was) setActive(v, null);
    });
    if (was) {
      A.msgs = []; A.savedAssistMsgs = []; A.chatSum = null; A.citePs = null;
      A.agenda = null; A.quizState = {}; A.lastContext = null; A.agendaAuto = false;
    }
  }
  function ago(ms) { var d = (Date.now() - ms) / 1000; return d < 60 ? "just now" : d < 3600 ? Math.floor(d / 60) + "m ago" : d < 86400 ? Math.floor(d / 3600) + "h ago" : Math.floor(d / 86400) + "d ago"; }
  function prefs() { var p = st().p; return p && typeof p === "object" ? p : {}; }
  // the model and effort picked in the chat (only from the lists the admin assigned: GET /api/tutor?info=1 choices)
  var EFFICO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 14l4-4M3.3 19a10 10 0 1 1 17.4 0"/></svg>'; // a gauge
  var EFFN = { none: "None", minimal: "Minimal", low: "Low", medium: "Medium", high: "High", xhigh: "Extra high", max: "Max" };
  function isGoneModel(x) { return /minimax/i.test(String((x && (x.id || x.name || x.label)) || x || "")); } // removed provider: never listed, never shown as picked
  function modelOf(id) { if (isGoneModel(id)) return null; return ((A.choices && A.choices.models) || []).filter(function (m) { return m.id === id && !isGoneModel(m); })[0] || null; }
  function effortsFor(id) { // the allowed levels the chosen model takes (unknown = all allowed)
    var al = (A.choices && A.choices.efforts) || [], m = modelOf(id);
    if (m && m.metaReasoning && Array.isArray(m.efforts)) return m.efforts.slice(); // Meta slider levels are honoured server-side exactly
    return m && Array.isArray(m.efforts) ? al.filter(function (e) { return m.efforts.indexOf(e) >= 0; }) : id ? al : al;
  }
  function providerOf(id) { if (isGoneModel(id)) return null; return (A.providers || []).filter(function (p) { return p.id === id && !isGoneModel(p); })[0] || null; }
  function pick() {
    var m = st().m || {}, out = {};
    if (m.model) out.model = m.model;
    else if (m.provider && m.provider !== "auto") out.provider = m.provider;
    var effort = m.model && m.modelEfforts && m.modelEfforts[m.model] || m.effort;
    if (effort) out.effort = effort;
    return out.model || out.provider || out.effort ? out : null;
  }
  var CHIP = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></svg>';
  var CHEV = '<svg class="ico as-chev" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6"/></svg>';
  // one button for the model and the effort (icon only on narrow screens); it opens the popover below
  // Literal glyphs from the owner-approved standalone KiroCrew composer.
  // These are isolated from the site's sprite and icon CSS: no duplicate paths.
  var COMPOSER_PATHS = {"plus":"<path d=\"M12 5v14M5 12h14\"/>","up":"<path d=\"M12 19V5m-6 6 6-6 6 6\"/>","mic":"<rect x=\"9\" y=\"2\" width=\"6\" height=\"13\" rx=\"3\"/><path d=\"M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6\"/>","shield":"<path d=\"M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z\"/><path d=\"m9 12 2 2 4-4\"/>","down":"<path d=\"m6 9 6 6 6-6\"/>","monitor":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"13\" rx=\"2\"/><path d=\"M12 16v5m-4 0h8\"/>","folder":"<path d=\"M3 7a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9H3Z\"/>","spark":"<path d=\"m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z\"/>","stop":"<rect x=\"6\" y=\"6\" width=\"12\" height=\"12\" rx=\"2\" fill=\"currentColor\" stroke=\"none\"/>","clip":"<path d=\"m8 13 7-7a3 3 0 0 1 4 4l-9 9a5 5 0 0 1-7-7l9-9\"/>","slash":"<path d=\"m5 21 14-18\"/>"};
  function composerIcon(name) {
    return '<svg class="kiro-composer-icon'+(name === "down" ? ' kiro-composer-chevron' : '')+'" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+(COMPOSER_PATHS[name] || "")+'</svg>';
  }
  // Meta mark: Simple Icons meta.svg, blob d9a1631d1a704ffa2d0c7dd79eb5270e4a8f2dca (CC0; trademark remains Meta's).
  function metaModelMark() { return '<svg class="kc-meta-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z"/></svg>'; }
  function actualMetaModel(model, provider) {
    return !!((model && model.metaReasoning === true) || (provider && provider.id === "meta"));
  }
  function effortChoices(model, selected, allowed) {
    var levels = model && Array.isArray(model.efforts) ? Array.from(new Set(model.efforts.filter(function(v){return typeof v === "string" && !!v;}))) : [];
    if (model && model.metaReasoning === true) levels = ["low","medium","high","max"].filter(function(v){return levels.indexOf(v)>=0;});
    else if(Array.isArray(allowed)) levels=levels.filter(function(v){return allowed.indexOf(v)>=0;});
    var values = levels.length && model.metaReasoning !== true ? [""].concat(levels) : levels;
    var value = values.indexOf(selected || "") >= 0 ? selected || "" : model && model.metaReasoning !== true && values.indexOf("") >= 0 ? "" : values.indexOf("low") >= 0 ? "low" : values[0];
    return { values: values, value: value };
  }
  function effortName(v) { return v === "" ? "Default" : v === "xhigh" ? "Extra high" : v ? v.charAt(0).toUpperCase()+v.slice(1) : "Default"; }
  function effortKeyIndex(key, idx, n) {
    if (!n) return -1;
    if (key === "Home") return 0; if (key === "End") return n-1;
    if (key === "ArrowDown") return (idx+1+n)%n;
    if (key === "ArrowUp") return (idx<0?n-1:(idx-1+n)%n);
    return -1;
  }
  function setAssistEffortOpen(open, focus, last) {
    if(!A.el)return;
    var menu=A.el.querySelector("#asEffortMenu"), trigger=A.el.querySelector("#asEffortBtn");
    if(!menu||!trigger)return;
    open=!!open&&!trigger.disabled;
    if(open&&A.mpop) {A.mpop=false; modelPop(); var mb=A.el.querySelector("#asModelBtn"); if(mb)mb.setAttribute("aria-expanded","false");}
    A.effortpop=open; menu.hidden=!open; trigger.setAttribute("aria-expanded",String(open));
    if(focus){var tgt=open?(last?menu.querySelector("[role=option]:last-of-type"):menu.querySelector('[aria-selected="true"]')||menu.querySelector("[role=option]")):trigger;if(tgt)tgt.focus();}
  }
  function assistEffortKey(e) {
    var t=e.target, chip=t&&t.closest&&t.closest(".as-effort-chip");
    if(!chip||persona()!=="assist")return false;
    if(e.key==="Escape"&&A.effortpop){e.preventDefault();e.stopPropagation();setAssistEffortOpen(false,true);return true;}
    if(t.id==="asEffortBtn"&&(e.key==="ArrowDown"||e.key==="ArrowUp")){e.preventDefault();setAssistEffortOpen(true,true,e.key==="ArrowUp");return true;}
    var menu=chip.querySelector("#asEffortMenu"); if(!menu||menu.hidden)return false;
    var opts=Array.from(menu.querySelectorAll("[role=option]")), next=effortKeyIndex(e.key,opts.indexOf(t),opts.length);
    if(next>=0){e.preventDefault();opts[next].focus();return true;}
    if((e.key==="Enter"||e.key===" ")&&opts.indexOf(t)>=0){e.preventDefault();t.click();return true;}
    return false;
  }
  function pickHTML() { // Auto is the default and is always shown (plain text, no box), even before choices load
    var p = pick() || {}, m = p.model ? modelOf(p.model) : null, pv = p.provider ? providerOf(p.provider) : null,
      nm = m ? (m.name || m.id) : pv && pv.available ? (pv.label || pv.id) : p.model || p.provider ? "Model unavailable" : "Auto";
    if(persona()!=="assist") {
    return '<button type="button" class="as-mbtn' + (p.model || p.provider || p.effort ? " is-set" : " is-auto") + '" id="asModelBtn" data-as="model" aria-haspopup="dialog" aria-expanded="' + !!A.mpop + '" title="Model: ' + E(nm) + (p.effort ? ", " + E(EFFN[p.effort] || p.effort) + " effort" : "") + '" aria-label="Model and effort: ' + E(nm) + '">' +
      '<span class="as-mbtn__t">' + E(nm) + "</span>" + (persona() === "assist" ? composerIcon("down") : CHEV) + "</button>" + (m && effortsFor(m.id).length ? '<label class="as-effort-chip"><span class="as-sr">Reasoning effort</span>' + (persona() === "assist" ? composerIcon("spark") : "") + '<select id="asShelfEffort" aria-label="Reasoning effort"' + (A.busy ? " disabled" : "") + '>' +
      (m.metaReasoning ? [] : [""]).concat(effortsFor(m.id)).map(function(v){ return '<option value="' + E(v) + '"' + ((p.effort || (m.metaReasoning ? "low" : "")) === v ? " selected" : "") + '>' + E(v ? EFFN[v] || v.charAt(0).toUpperCase() + v.slice(1) : "Default") + '</option>'; }).join("") + "</select>" + (persona() === "assist" ? composerIcon("down") : "") + "</label>" : "");
    }
    var choice=effortChoices(m,p.effort,(A.choices&&A.choices.efforts)||[]), meta=actualMetaModel(m,pv), name="Model: "+nm+(choice.values.length ? ", reasoning effort "+effortName(choice.value):"");
    var model='<button type="button" class="as-mbtn'+(p.model||p.provider?" is-set":" is-auto")+(meta?" is-meta-model":"")+'" id="asModelBtn" data-as="model" aria-haspopup="dialog" aria-expanded="'+!!A.mpop+'" title="'+E(name)+'" aria-label="'+E(name)+'"><span class="as-mbtn__t">'+E(nm)+'</span>'+(meta?'<span class="as-model-brand">'+metaModelMark()+'</span>':"")+composerIcon("down")+'</button>';
    if(!choice.values.length)return model;
    return model+'<div class="as-effort-chip"><button type="button" class="kc-effort-trigger" id="asEffortBtn" data-as="effort-open" aria-haspopup="listbox" aria-expanded="false" aria-controls="asEffortMenu" aria-label="Reasoning effort: '+E(effortName(choice.value))+'"'+(A.busy?' disabled':'')+'>'+composerIcon("spark")+'<span class="kc-effort-label">'+E(effortName(choice.value))+'</span>'+composerIcon("down")+'</button><div id="asEffortMenu" class="kc-effort-menu" role="listbox" aria-label="Reasoning effort" hidden><div class="kc-menu-heading">Reasoning effort</div><div class="kc-menu-caption">Faster to deeper reasoning</div>'+choice.values.map(function(v){var on=v===choice.value;return '<button type="button" role="option" tabindex="-1" aria-selected="'+on+'" class="kc-effort-option'+(on?' is-on':'')+'" data-as="effort-pick" data-id="'+E(v)+'"><span>'+E(effortName(v))+'</span>'+(on?'<span class="kc-check" aria-hidden="true">✓</span>':'')+'</button>';}).join("")+'</div></div>';

  }
  function modelPop() { // the list, the filter and the effort slider
    var pop = A.el.querySelector("#asModelPop"), c = A.choices || { models: [], efforts: [] };
    if (!A.mpop) { pop.hidden = true; pop.innerHTML = ""; return; }
    var p = pick() || {}, q = (A.mq || "").toLowerCase(),
      provs = (A.providers || []).filter(function (x) { return x.id !== "auto" && !isGoneModel(x); })
        .map(function (x) { return { prov: x.id, name: x.label || x.id, sub: x.available ? (x.model || "Ready") : "Not set up on the server", dis: !x.available }; }),
      rows = [{ id: "", name: "Auto", sub: "Site default" + (A.model ? " \u00b7 " + A.model : "") }].concat(provs)
        .concat((c.models || []).filter(function (m) { return !isGoneModel(m); }).map(function (m) { return { id: m.id, name: m.name || m.id, sub: m.id }; }))
        .filter(function (r) { return !q || (r.name + " " + r.sub).toLowerCase().indexOf(q) >= 0; });
    pop.hidden = false;
    pop.innerHTML = ('<div class="as-mp__f"><label class="as-sr" for="asMq">Filter models</label><input id="asMq" type="search" placeholder="Filter models" value="' + E(A.mq || "") + '" autocomplete="off" spellcheck="false"></div>' +
      '<ul class="as-mp__l" role="listbox" aria-label="Model">' + (rows.length ? rows.map(function (r) { var on = r.prov ? p.provider === r.prov : !p.provider && (p.model || "") === r.id; return '<li><button type="button" role="option" aria-selected="' + on + '"' + (r.dis ? " disabled" : "") + ' class="as-mp__o' + (on ? " is-on" : "") + '" data-as="' + (r.prov ? "pickprovider" : "pickmodel") + '" data-id="' + E(r.prov || r.id) + '"><b>' + E(r.name) + "</b><small>" + E(r.sub) + "</small>" + (on ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg>' : "") + "</button></li>"; }).join("") : '<li class="as-mp__none">No model matches.</li>') + "</ul>");
    var mq = pop.querySelector("#asMq"); if (mq && A.mfocus) { mq.focus(); var n = mq.value.length; try { mq.setSelectionRange(n, n); } catch (e) { /* not a text type here */ } }
  }
  function contextInfo() { // real server context when sent (j.context), else an honest local estimate
    var c = A.lastContext;
    if (c && typeof c === "object") {
      var limit = +c.limit || +c.window || +c.maxTokens || +c.contextWindow || +c.modelWindow || 128000;
      var pct = c.percent != null ? +c.percent : c.pct != null ? +c.pct : c.usedPercent != null ? +c.usedPercent : null;
      if (pct != null && pct > 0 && pct <= 1) pct = pct * 100;
      var tokens = +c.usedTokens || +c.tokens || +c.totalTokens || +c.inputTokens || +c.contextTokens || 0;
      if (!tokens && Array.isArray(c.parts)) tokens = c.parts.reduce(function (n, x) { return n + (+x.tokens || 0); }, 0);
      if (!tokens) tokens = (+c.steeringTokens || 0) + (+c.systemTokens || 0) + Math.round((+c.memoryChars || 0) / 4);
      if (pct == null && tokens) pct = tokens / limit * 100;
      if (pct != null && isFinite(pct)) return { pct: Math.min(100, Math.max(0, pct)), tokens: tokens || Math.round(pct / 100 * limit), limit: limit, real: true };
    }
    var chars = (A.msgs || []).reduce(function (n, m) { return n + Math.min((m.q || m.t || "").length, 6000); }, 0);
    var inp = A.el && A.el.querySelector("#asIn"); if (inp) chars += inp.value.length;
    chars += (A.files || []).reduce(function (n, f) { return n + (f.text || "").length; }, 0);
    if (A.agenda) chars += JSON.stringify(A.agenda).length;
    if (A.chatSum && A.chatSum.t) chars += A.chatSum.t.length;
    var est = 1800 + Math.round(chars / 4); // system + packs/steering base, then ~4 chars/token: never a fake ~0%
    return { pct: Math.min(100, est / 128000 * 100), tokens: est, limit: 128000, real: false };
  }
  function paintCtx() {
    var el = A.el && A.el.querySelector("#asCtx"); if (!el) return;
    var info = contextInfo(), pct = info.pct;
    var shown = pct < 10 ? pct.toFixed(1) : String(Math.round(pct));
    el.querySelector(".as-ctx__pct").textContent = (info.real ? "" : "~") + shown + "%";
    el.querySelector(".as-ctx__bar i").style.width = Math.min(100, Math.max(pct, 2)) + "%";
    el.title = "Context " + (info.real ? "" : "~") + shown + "% \u00b7 " + info.tokens.toLocaleString() + " / " + info.limit.toLocaleString() + " tokens" + (info.real ? " (from the server)" : " (estimate incl. system + packs)");
    var proj = A.el.querySelector(".as-shelf__proj"), repo = st().repo;
    if (proj) proj.textContent = repo && repo.name ? repo.name.split("/").pop() + (repo.ref ? " · " + repo.ref : "") : "Project";
  }
  function drawPick() { var pk = A.el.querySelector("#asPick"), ph = pickHTML(); if(persona()!=="assist"||pk._kcHTML!==ph||!pk.querySelector("#asModelBtn")){pk.innerHTML=ph; pk._kcHTML=ph; A.effortpop=false;} pk.hidden = !ph; A.el.querySelector("#asForm").classList.toggle("has-pick", !!ph); paintCtx(); }
  function setPick(part, v) {
    save(function (o) {
      var m = Object.assign({}, o.m), old = m.model || "", levels = Object.assign({}, m.modelEfforts || {});
      if (part === "effort" && old && effortsFor(old).includes(v)) levels[old] = v;
      if (part === "effort" && old && !v) delete levels[old];
      m[part] = v;
      if (part === "model") {
        m.provider = "";
        if (old !== v) m.effort = levels[v] || "";
        if (m.effort && effortsFor(v).indexOf(m.effort) < 0) m.effort = "";
      }
      if (part === "provider" && v) { m.model = ""; m.effort = ""; }
      m.modelEfforts = levels; m.selectionAt = Date.now(); o.m = m;
    });
    if (A.el && A.el.querySelector("#asPick")) { drawPick(); if (part === "model" || part === "provider") modelPop(); }
  } // the slider keeps its focus while it moves
  function togglePop(on) {
    setAssistEffortOpen(false,false);
    A.mpop = on === undefined ? !A.mpop : on;
    if (A.mpop) loadLeft();
    if (A.mpop && A.packpop) togglePackPop(false); A.mq = ""; A.mfocus = A.mpop && innerWidth >= 700; drawPick(); modelPop(); A.mfocus = false;
    if (A.mpop && innerWidth < 700) { var cur = A.el.querySelector(".as-mp__o.is-on"); if (cur) cur.scrollIntoView({ block: "nearest" }); }
  }
  // AI Assist's own picture of the learner : what they wrote, its notes
  function learnerA() { var v = st(); return { me: (v.me && v.me.t) || "", ai: (v.ai && v.ai.t) || "", stats: "" }; }
  // ---- slash modes (Phase 3.3) + learner memory (Phase 6) -----------------
  // Contract with the backend: a leading /quiz|/eli5|/deep|/exam is parsed
  // client-side, stripped from the sent question, and sent as slash: "<mode>"
  // with depth: "quick"|"deep" and memory: string[] (<=4 lines from mm).
  var SLASH_MODES = [
    { id: "quiz", label: "/quiz", sub: "Quiz me, one question at a time" },
    { id: "eli5", label: "/eli5", sub: "Explain like I am five, analogy first" },
    { id: "deep", label: "/deep", sub: "Go deep: small steps, why behind each" },
    { id: "exam", label: "/exam", sub: "Exam-style answer with structure" }
  ];
  function parseSlash(q) {
    var m = /^\s*\/(quiz|eli5|deep|exam)\b[ \t:,-]?[ \t]*([\s\S]*)$/i.exec(String(q == null ? "" : q));
    if (!m) return { slash: null, rest: String(q == null ? "" : q) };
    return { slash: m[1].toLowerCase(), rest: m[2].trim() };
  }
  function isCommandTopic(t) { return /^(quiz( me)?|test me|critique( my.*)?|review( my.*)?|continue( the lesson)?|simpler( please)?|explain( it)? simpler|deep|exam|eli5|check my understanding)\.?$/i.test(String(t || "").trim()); } // a command is not a topic the learner is confused about
  function memFix(it) { // drop command-as-topic inferences; fix the grammar of what stays
    if (!it || typeof it !== "object") return null;
    var t = memClean(it.t, 60), txt = memClean(it.txt, 220);
    if (!txt || isCommandTopic(t)) return null;
    var m = /^you found (.+?) hard\.?$/i.exec(txt);
    if (m) { if (isCommandTopic(m[1])) return null; txt = "Found " + m[1] + " hard \u2014 reteach smaller, analogy first."; if (!t || t === "general") t = memClean(m[1], 60); }
    txt = txt.replace(/^still confused about (quiz me|critique.*|test me)\b.*$/i, "");
    if (!txt) return null;
    return Object.assign({}, it, { t: t || "general", txt: txt.charAt(0).toUpperCase() + txt.slice(1) });
  }
  function memClean(x, cap) { return String(x == null ? "" : x).replace(/\[\[[^\]]*\]\]/g, "").replace(/<\/?learner_memory[^>]*>/gi, "").replace(/\s+/g, " ").trim().slice(0, cap); }
  function memKey(it) { return (memClean(it && it.t, 60) + "|" + memClean(it && it.txt, 220)).toLowerCase(); }
  function memNorm(mm) { // corrupt/oversized mm -> safe shape; never touches other keys (additive sub-keys only)
    var out = { items: [], off: !!(mm && mm.off) };
    if (mm && typeof mm.consent === "boolean") out.consent = mm.consent;
    out.tomb = ((mm && Array.isArray(mm.tomb)) ? mm.tomb : []).filter(function (x) { return typeof x === "string" && x; }).slice(-60);
    out.pending = ((mm && Array.isArray(mm.pending)) ? mm.pending : []).slice(0, 1).map(function (it) {
      return it && typeof it === "object" ? { t: memClean(it.t, 60) || "general", k: memClean(it.k, 24) || "note", txt: memClean(it.txt, 220), ts: +it.ts || 0 } : null;
    }).filter(function (it) { // a stale consent ask expires; it is not stored memory
      return it && it.txt && out.tomb.indexOf(memKey(it)) < 0 && (!it.ts || Date.now() - it.ts <= 7 * 86400000); });
    var now = Date.now(), seen = {}, perTopic = {};
    ((mm && Array.isArray(mm.items)) ? mm.items : []).slice(0, 60).forEach(function (it) {
      if (!it || typeof it !== "object") return;
      var txt = memClean(it.txt, 220); if (!txt) return;
      var rec = { t: memClean(it.t, 60) || "general", k: memClean(it.k, 24) || "note",
        txt: txt, ts: +it.ts || 0, mastered: !!it.mastered };
      if (rec.ts && !rec.mastered && now - rec.ts > 180 * 86400000) return; // decay: prune stale unmastered
      var key = memKey(rec); if (seen[key] || out.tomb.indexOf(key) >= 0) return; seen[key] = 1; // consolidation: exact dupes fold
      perTopic[rec.t] = (perTopic[rec.t] || 0) + 1;
      if (perTopic[rec.t] > 6) return; // consolidation: at most 6 per topic, newest first
      out.items.push(rec);
    });
    return out;
  }
  function memLoad() { return memNorm(st().mm); }
  function memSave(mm) { save(function (v) { v.mm = memNorm(mm); }); }
  function memLinesFrom(mm, topic) {
    mm = memNorm(mm); if (mm.off) return [];
    var words = memClean(topic, 200).toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length > 2; });
    var now = Date.now();
    var scored = mm.items.map(function (it, i) {
      var hay = (it.t + " " + it.txt).toLowerCase(), score = it.t === "general" ? 1 : 0;
      words.forEach(function (w) { if (hay.indexOf(w) >= 0) score += it.t.toLowerCase().indexOf(w) >= 0 ? 3 : 1; });
      var age = it.ts ? now - it.ts : 45 * 86400000; // age decay: full <=30d, half <=90d, quarter after
      score *= age <= 30 * 86400000 ? 1 : age <= 90 * 86400000 ? 0.5 : 0.25;
      return { it: it, i: i, score: score };
    }).filter(function (x) { return !words.length || x.score > 0; })
      .sort(function (a, b) { return b.score - a.score || (a.it.mastered - b.it.mastered) || b.it.ts - a.it.ts; });
    return scored.slice(0, 4).map(function (x) {
      return (x.it.t + " (" + x.it.k + "): " + x.it.txt + (x.it.mastered ? " [mastered: light check only]" : "")).slice(0, 220);
    });
  }
  var memNotice = null; // { items } just auto-saved with consent, for the Undo chip (session only)
  function memTombstone(mm, items) {
    (items || []).forEach(function (it) { var k = memKey(it); if (mm.tomb.indexOf(k) < 0) mm.tomb.push(k); });
    mm.tomb = mm.tomb.slice(-60);
  }
  var memory = {
    lines: function (topic) { return memLinesFrom(memLoad(), topic); },
    list: function () { return memLoad().items.slice(); },
    off: function () { return memLoad().off; },
    consent: function () { return memLoad().consent; }, // true | false | undefined (never asked)
    pending: function () { return memLoad().pending.slice(); },
    notice: function () { return memNotice; },
    add: function (item, txt, kind) {
      var it = memFix(item && typeof item === "object" ? item : { t: item, txt: txt, k: kind });
      if (!it || ro() || !activeAccount()) return false;
      var mm = memLoad(); if (mm.off) return false;
      var rec = { t: memClean(it.t, 60) || "general", k: memClean(it.k, 24) || "note",
        txt: memClean(it.txt, 220), ts: Date.now(), mastered: !!it.mastered || memClean(it.k, 24).toLowerCase() === "mastered" };
      if (!rec.txt || mm.tomb.indexOf(memKey(rec)) >= 0) return false; // forgotten stays forgotten
      if (rec.k.toLowerCase() === "mastered") { // mastery updates the topic item, no duplicate
        var hit = null;
        mm.items.forEach(function (x) { if (!hit && x.t.toLowerCase() === rec.t.toLowerCase()) hit = x; });
        if (hit) { hit.mastered = true; hit.k = "mastered"; hit.txt = rec.txt; hit.ts = rec.ts; memSave(mm); return true; }
      }
      mm.items = mm.items.filter(function (x) { return !(x.t === rec.t && x.txt === rec.txt); });
      mm.items.unshift(rec); mm.items = mm.items.slice(0, 60); memSave(mm); return true;
    },
    // R2 write path: model proposes, server validated, client stores only with consent.
    // -> "off" (paused: dropped) | "pending" (consent chip) | "saved" (consent on file) | "none"
    propose: function (proposals) {
      if (ro() || !activeAccount()) return "off";
      var mm = memLoad();
      var items = (Array.isArray(proposals) ? proposals : []).slice(0, 1).map(function (it) {
        var fixed = memFix(it);
        return fixed ? { t: memClean(fixed.t, 60) || "general", k: memClean(fixed.k, 24) || "note", txt: memClean(fixed.txt, 220), ts: Date.now() } : null;
      }).filter(function (it) { return it && it.txt && mm.tomb.indexOf(memKey(it)) < 0 &&
        !mm.items.some(function (x) { return memKey(x) === memKey(it); }) &&
        !mm.pending.some(function (x) { return memKey(x) === memKey(it); }); });
      if (!items.length) return "none";
      if (mm.off) return "off"; // pause respected: proposal dropped silently
      if (mm.consent === true) {
        var saved = items.filter(function (it) { return memory.add(it); });
        if (saved.length) memNotice = { items: saved };
        return saved.length ? "saved" : "none";
      }
      mm.pending = items; memSave(mm); return "pending";
    },
    decide: function (action) { // save | no | never | undo (consent chip)
      if (ro() || !activeAccount()) return "none";
      var mm = memLoad(), pending = mm.pending.slice();
      if (action === "undo" && memNotice) {
        var gone = memNotice.items; memNotice = null;
        mm.items = mm.items.filter(function (x) { return !gone.some(function (g) { return memKey(g) === memKey(x); }); });
        memTombstone(mm, gone); memSave(mm); return "undone";
      }
      if (!pending.length) return "none";
      mm.pending = [];
      if (action === "save") {
        mm.consent = true; memSave(mm);
        var saved = pending.filter(function (it) { return memory.add(it); });
        if (saved.length) memNotice = { items: saved };
        return "saved";
      }
      memTombstone(mm, pending); // declined items are not re-proposed
      if (action === "never") mm.off = true;
      memSave(mm);
      return action === "never" ? "never" : "no";
    },
    forget: function (key) { // index (UI) or exact topic/text match; tombstoned, never re-added
      if (ro() || !activeAccount()) return false;
      var mm = memLoad(), gone = [];
      if (typeof key === "number") { if (mm.items[key]) gone = mm.items.splice(key, 1); }
      else { gone = mm.items.filter(function (x) { return x.t === key || x.txt === key; });
        mm.items = mm.items.filter(function (x) { return x.t !== key && x.txt !== key; }); }
      if (!gone.length) return false;
      memTombstone(mm, gone); memSave(mm); return true;
    },
    clear: function () { if (ro() || !activeAccount()) return; var mm = memLoad(); memTombstone(mm, mm.items.concat(mm.pending)); mm.items = []; mm.pending = []; memNotice = null; memSave(mm); },
    setOff: function (off) { if (ro() || !activeAccount()) return; var mm = memLoad(); mm.off = !!off; if (off) { mm.pending = []; memNotice = null; } memSave(mm); }
  };
  // ---- long-topic agenda (2026-12-22): one lesson, many chapters, never truncated at Step 1/1.
  // Contract: body.agenda = { topic, items, chapter, phase } on every learner turn (follow-ups
  // inherit it); the server may return j.agenda / j.context, which replace the local copy.
  // chapter = 0-based index of the chapter to teach next (items.length = complete);
  // phase = plan | teach | quiz | critique | complete. Persisted per chat as session.agenda
  // (additive; old chats simply have none). Auto-continue runs chapter by chapter until
  // complete; Stop pauses it and the outline keeps a Resume button. A quiz/critique/simpler
  // follow-up pauses auto-continue but keeps the agenda, so nothing is forgotten.
  function agendaKey(t) { return String(t == null ? "" : t).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  // ---- fix-long5 C: a stop instruction in the prompt is a control, never
  // an outline label, and teaching-style instructions ("simple first then
  // deep") never get absorbed into chapter labels. Both are stripped on
  // parse / persist / restore (agendaNorm is the one canonicaliser).
  var NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };
  var NUM_RE = "(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)";
  var STOP_RES = [
    new RegExp("\\b(?:please\\s+)?(?:stop|pause|halt|end)(?:\\s+the\\s+lesson)?\\s+(?:after|at|once\\s+you\\s+finish|when\\s+you\\s+finish|after\\s+finishing)\\s+(?:the\\s+)?(?:chapter|part|section|step)?\\s*" + NUM_RE + "\\b", "i"),
    new RegExp("\\b(?:please\\s+)?(?:stop|pause|halt|end)(?:\\s+the\\s+lesson)?\\s+after\\s+" + NUM_RE + "\\s+chapters?\\b", "i"),
    new RegExp("\\b(?:only|just)\\s+(?:(?:teach|cover|do)\\s+)?(?:the\\s+)?first\\s+" + NUM_RE + "\\s+chapters?(?:\\s+only)?\\b", "i"),
    new RegExp("\\b(?:teach|cover|do)\\s+(?:only\\s+)?(?:up\\s+to|through|until)\\s+(?:the\\s+)?chapter\\s*" + NUM_RE + "(?:\\s+only)?\\b", "i"),
    new RegExp("\\bup\\s+to\\s+chapter\\s*" + NUM_RE + "\\s+only\\b", "i"),
    new RegExp("\\b(?:don'?t|do\\s+not|never)\\s+go\\s+(?:past|beyond)\\s+(?:the\\s+)?chapter\\s*" + NUM_RE + "\\b", "i")
  ];
  function stopAfterIn(text) { // "stop after chapter 2" (and variants) -> 2, else null
    var s = String(text == null ? "" : text);
    for (var i = 0; i < STOP_RES.length; i++) {
      var m = STOP_RES[i].exec(s);
      if (m) { var n = NUM_WORDS[String(m[1]).toLowerCase()] || parseInt(m[1], 10); if (n >= 1) return n; }
    }
    return null;
  }
  function stripStopClause(text) { // the prompt/label with the stop instruction taken out
    var s = String(text == null ? "" : text);
    STOP_RES.forEach(function (re) { s = s.replace(new RegExp(re.source, "gi"), " "); });
    return s.replace(/\s*[,;:]\s*(?=[,;:.])/g, "").replace(/([,;:])\s*([,;:])/g, "$1")
      .replace(/\b(?:and|then)\s*([,;:.])/gi, "$1").replace(/^\s*(?:and|then|please)[\s,;:.]+/i, "")
      .replace(/[\s,;:]+(?:and|then|please)\s*$/i, "").replace(/\s{2,}/g, " ").trim();
  }
  function isStopOnlyAsk(text) { // the whole message is the stop instruction
    if (stopAfterIn(text) == null) return false;
    var rest = stripStopClause(text).toLowerCase()
      .replace(/\b(please|thanks|thank you|ok|okay|then|and|the lesson|for now|there)\b/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim();
    return !rest;
  }
  var INSTRUCT_RE = "(?:explain(?:\\s+(?:it|each\\s+chapter|every\\s+chapter|this))?\\s+)?" +
    "(?:simple\\s+first(?:\\s*,?\\s*(?:and\\s+)?then\\s+deep(?:\\s+dive)?)?|simply\\s+first(?:\\s*,?\\s*then\\s+deep)?|" +
    "simple\\s+then\\s+deep|simple\\s+words?\\s+first|in\\s+simple\\s+words|then\\s+deep(?:\\s+dive)?|go\\s+deep|in\\s+depth|" +
    "step\\s+by\\s+step|in\\s+detail|one\\s+chapter\\s+at\\s+a\\s+time|chapter\\s+by\\s+chapter|" +
    "(?:a\\s+)?check\\s+question\\s+(?:after|at\\s+the\\s+end\\s+of)\\s+each\\s+chapter|" +
    "pause\\s+(?:after|for)\\s+each\\s+chapter|show\\s+(?:the\\s+)?working(?:\\s+for\\s+every\\s+number)?|" +
    "eli5|like\\s+i'?m\\s+five|from\\s+scratch|with\\s+(?:real\\s+)?examples?|simply)";
  function cleanAgendaTitle(t) { // a chapter label with instruction clauses removed ("" = it WAS only an instruction)
    var s = stripStopClause(memClean(t, 120));
    if (!s) return "";
    if (new RegExp("^(?:please\\s+)?(?:teach|explain|cover|do)?\\s*" + INSTRUCT_RE + "\\s*[.!]?$", "i").test(s)) return "";
    var prev = "";
    while (s && s !== prev) {
      prev = s;
      s = s.replace(new RegExp("\\s*(?:[,;:.\\-\\u2013\\u2014(]|\\b(?:and|then|but)\\b|\\s)\\s*" + INSTRUCT_RE + "\\s*\\)?\\s*[.!]?$", "i"), "")
           .replace(new RegExp("^" + INSTRUCT_RE + "\\s*(?:[,;:.\\-\\u2013\\u2014)]|\\bthen\\b)\\s*", "i"), "")
           .replace(/\s*[-–—]\s*$/, "").replace(/[\s,;:]+$/, "").trim();
    }
    if (new RegExp("^(?:please\\s+)?(?:teach|explain|cover|do)?\\s*" + INSTRUCT_RE + "\\s*[.!]?$", "i").test(s)) return "";
    return s;
  }
  function agendaNorm(x) {
    if (!x || typeof x !== "object" || !Array.isArray(x.items)) return null;
    // Dedupe on parse/persist/restore: the same chapter listed twice (a
    // corrupted outline, a server echo that appended the outline again)
    // merges into one, done if either copy was done. Raw indices are
    // remapped so chapter / stopAt / checkWait still point at the same
    // chapter after the merge.
    var items = [], byKey = {}, indexMap = [], distinctBefore = [];
    x.items.slice(0, 24).forEach(function (it, rawI) {
      distinctBefore[rawI] = items.length;
      var title = "", done = false;
      if (typeof it === "string") title = cleanAgendaTitle(it);
      else if (it && typeof it === "object") {
        title = cleanAgendaTitle(it.title || it.t || it.name || it.label);
        var stt = String(it.status || it.state || "").toLowerCase();
        done = !!(it.done || stt === "done" || stt === "complete" || stt === "completed");
      }
      if (!title) { indexMap[rawI] = -1; return; }
      var k = agendaKey(title);
      if (byKey[k] != null) { items[byKey[k]].done = items[byKey[k]].done || done; indexMap[rawI] = byKey[k]; return; }
      byKey[k] = items.length; indexMap[rawI] = items.length;
      items.push({ title: title, done: done });
    });
    if (!items.length) return null;
    function remap(rawI) { // a raw 0-based index -> deduped index (or the count before it)
      rawI = Math.floor(+rawI);
      if (!isFinite(rawI) || rawI < 0) return 0;
      if (rawI >= indexMap.length) return items.length;
      return indexMap[rawI] >= 0 ? indexMap[rawI] : distinctBefore[rawI];
    }
    var chapter = x.chapter;
    if (chapter && typeof chapter === "object") chapter = chapter.index; // server echo {index,id,label}
    if (typeof chapter === "string" && !/^\s*\d+\s*$/.test(chapter)) {
      var byTitle = items.findIndex(function (it) { return agendaKey(it.title) === agendaKey(chapter); });
      chapter = byTitle >= 0 ? byTitle : parseInt(chapter, 10);
      chapter = isFinite(+chapter) ? Math.max(0, Math.min(items.length, Math.floor(+chapter))) : 0;
    } else {
      chapter = isFinite(+chapter) ? remap(+chapter) : 0;
    }
    // Canonical progress: done is exactly a prefix and chapter is the next
    // chapter to teach. A pointer behind the done flags advances past them
    // (resume must not reteach a finished chapter); done flags ahead of the
    // pointer are corruption and are cleared (that chapter is not done).
    for (var i = 0; i < chapter && i < items.length; i++) items[i].done = true;
    while (chapter < items.length && items[chapter].done) chapter++;
    items.forEach(function (it, i) { it.done = i < chapter; });
    var phase = memClean(x.phase, 24).toLowerCase() || "teach";
    if (chapter >= items.length) phase = "complete";
    else if (phase === "complete") phase = "teach"; // corrupt: complete flag, chapters left
    var out = { topic: cleanAgendaTitle(memClean(x.topic, 160)) || memClean(x.topic, 160) || "this topic",
      items: items, chapter: chapter, phase: phase };
    var stopAt = Math.floor(+x.stopAt); // additive: halt after chapter N (1-based count)
    if (isFinite(stopAt) && stopAt >= 1) out.stopAt = Math.max(1, Math.min(items.length, remap(stopAt - 1) + 1));
    // A held Check is only ever for the chapter just taught (chapter-1, or
    // chapter while its reply is still landing). A stale/other-chapter
    // Check is cleared here, on parse/persist/restore, never re-asked.
    function heldCheck(c) {
      if (!c || typeof c !== "object" || !memClean(c.q, 400)) return null;
      var at = remap(c.chapter);
      if (at < chapter - 1 || at > Math.min(chapter, items.length - 1)) return null;
      var held = { chapter: at, q: memClean(c.q, 400) };
      if (c.hold) held.hold = 1; // paused/stopped when it landed: feedback, then hold (no auto-resume)
      return held;
    }
    var cw = heldCheck(x.checkWait); if (cw) out.checkWait = cw;
    var lc = heldCheck(x.lastCheck); if (lc && !cw) out.lastCheck = lc; // pause-off: still answerable while halted/paused
    return out;
  }
  function agendaCanon(a) { // canonicalise in place: callers holding `a` keep the same object
    if (!a) return a;
    var n = agendaNorm(a); if (!n) return a;
    delete a.stopAt; delete a.checkWait; delete a.lastCheck;
    Object.assign(a, n);
    return a;
  }
  function agendaSameLesson(a, b) { // same lesson, even if the server renamed the topic a little
    if (!a || !b) return false;
    var ta = agendaKey(a.topic), tb = agendaKey(b.topic);
    var keysB = {}; (b.items || []).forEach(function (it) { keysB[agendaKey(it.title)] = 1; });
    var shared = (a.items || []).filter(function (it) { return keysB[agendaKey(it.title)]; }).length;
    var smaller = Math.min((a.items || []).length, (b.items || []).length) || 1;
    if (ta && ta === tb) return true;
    if (ta && tb && (ta.indexOf(tb) >= 0 || tb.indexOf(ta) >= 0) && shared >= 1) return true;
    return shared >= 2 && shared >= Math.ceil(smaller / 2);
  }
  function wireAgenda() { // backend contract: items {id,label,status}, chapter {index,id,label}, phase simple|deep
    var a = A.agenda; if (!a) return null;
    agendaCanon(a);
    var idx = Math.min(a.chapter, a.items.length - 1), cur = a.items[idx] || { title: "" };
    var idOf = function (t) { return String(t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); };
    return { topic: a.topic, phase: "deep", // panel teaches simple->deep in one chapter reply
      chapter: { index: idx, id: idOf(cur.title), label: cur.title },
      items: a.items.map(function (it) { return { id: idOf(it.title), label: it.title, status: it.done ? "done" : "pending" }; }) };
  }
  function agendaComplete(a) { a = a || A.agenda; return !!a && (a.phase === "complete" || a.chapter >= a.items.length || a.items.every(function (it) { return it.done; })); }
  function agendaPrefixDone(a) { var n = 0; while (a && n < a.items.length && a.items[n].done) n++; return n; }
  function agendaCurrent(a) { a = a || A.agenda; if (!a) return 0; return Math.min(a.items.length, Math.max(a.chapter || 0, agendaPrefixDone(a))); }
  function agendaDoneCount(a) { return agendaCurrent(a); } // one number everywhere: outline, progress, stop-at, resume
  function saveAgenda() {
    if (A.agenda) agendaCanon(A.agenda); // persist deduped/canonical, never the corrupted form
    save(function (v) { var t = threadOf(v), s = sessionsOf(v), cur = s.filter(function (x) { return x.id === activeId(v); })[0];
      if (cur) { if (A.agenda) cur.agenda = A.agenda; else delete cur.agenda; } });
  }
  function setAgenda(x, fromServer) {
    var next = agendaNorm(x); if (!next) return null;
    // A server agenda for the same lesson may refine the outline; it must
    // never lose the student's stop-at / check-wait, regress progress, or
    // resurrect a finished chapter as not-done. A different topic replaces.
    if (A.agenda && agendaSameLesson(A.agenda, next)) {
      var old = agendaCanon(A.agenda);
      var oldDone = {}; old.items.forEach(function (it) { if (it.done) oldDone[agendaKey(it.title)] = 1; });
      next.items.forEach(function (it) { if (oldDone[agendaKey(it.title)]) it.done = true; });
      if (agendaKey(old.topic) === agendaKey(next.topic) && next.chapter < old.chapter)
        next.chapter = Math.min(old.chapter, next.items.length);
      next = agendaNorm(next) || next;
      if (next.stopAt == null && old.stopAt != null) next.stopAt = Math.min(old.stopAt, next.items.length);
      // keep the held Check only while it still belongs to the chapter
      // just taught; a server echo of a Check already being graded (or
      // from another chapter) must not resurrect it
      var grading = A.checkAnswer || A.resumeAfterAnswer;
      if (!grading && !next.checkWait && old.checkWait) next.checkWait = old.checkWait;
      if (!grading && !next.checkWait && !next.lastCheck && old.lastCheck) next.lastCheck = old.lastCheck;
      if (grading && next.checkWait && A.checkAnswer && next.checkWait.chapter === A.checkAnswer.chapter)
        delete next.checkWait;
      next = agendaNorm(next) || next; // re-validate the held Check against the merged progress
    }
    A.agenda = next; saveAgenda();
    if (A.el && A.open) draw(); // progress counts move the moment the agenda does, not a turn later
    return next;
  }
  function isQuizAsk(q) { return parseSlash(q).slash === "quiz" || /\b(quiz me|test me|mcq|multiple choice|check my understanding|ask me questions)\b/i.test(String(q || "")); }
  function isCritiqueAsk(q) { return /\b(critique|review my (design|work|architecture)|attack my|what('s| is) wrong with my|poke holes)\b/i.test(String(q || "")); }
  function agendaFromQuestion(q) { // local outline at once, so a long topic is never one truncated step
    var stopAt = stopAfterIn(q); // a control, not a chapter: taken out before any label/topic is read
    var text = stripStopClause(String(q || "").trim());
    // A colon/list alone is NOT an outline request: a Check answer like
    // "The parts are: feed, stories, reels, DMs" (or "Answer: ...") must
    // never create/replace an agenda. An outline needs explicit teaching
    // or design intent, or an explicit outline/chapters introduction.
    if (/^(answer|my answer|the answer|because|it is|it'?s|i think|so|therefore|yes|no)\b/i.test(text) &&
        !/^(please\s+)?(teach|design|explain|cover|learn)\b/i.test(text)) return null;
    var intent = /\b(teach|explain|design|cover|learn|study|walk me through|deep dive|system design|complete|full|entire|from scratch|step by step|in detail)\b/i.test(text) ||
      /\b(outline|agenda|chapters?|topics?|syllabus|roadmap)\s*:/i.test(text);
    var listed = [];
    var tail = text.indexOf(":") >= 0 ? text.slice(text.indexOf(":") + 1) : "";
    if (tail) listed = tail.split(/[,;\n]+/).map(function (x) { x = cleanAgendaTitle(x.replace(/^\s*(?:[-*+]|\d+[.)])\s*/, "").split(/\.\s/)[0].replace(/\.+$/, "").trim()); return x.charAt(0).toUpperCase() + x.slice(1); })
      .filter(function (x) { return x.length >= 3 && x.length <= 60 && !/^(simple|deep|step by step|in detail)$/i.test(x); });
    var seenListed = {};
    listed = listed.filter(function (x) { var k = agendaKey(x); if (!k || seenListed[k]) return false; seenListed[k] = 1; return true; });
    var long = (listed.length >= 4 && intent) || (intent &&
      ((text.length > 90 && /\b(complete|full|entire|cover all|all of|step by step|system design|deep dive|from scratch)\b/i.test(text)) ||
       (text.length > 40 && /\bsystem design\b/i.test(text)))); // "Teach Uber system design, stop after chapter 2" is a long topic too
    if (!long) return null;
    var topic = cleanAgendaTitle(text.replace(/^(please\s+)?(teach me|explain|design|cover|go deep on|deep dive into)\s+/i, "").replace(/^(?:(?:the|a|an)\s+)?(?:complete|full|entire)\s+/i, "").replace(/^(?:the|a|an)\s+/i, "")
      .split(/[:.\n]/)[0].replace(/\s+(complete|in full).*$/i, "").trim().slice(0, 90)) || "this topic";
    var items = listed.length >= 4 ? listed.slice(0, 20)
      : /\b(system design|design|architecture|scale|whatsapp|instagram|youtube|uber|netflix)\b/i.test(text)
        ? ["Requirements + estimation (with working)", "API design", "Data model", "High-level architecture", "Deep dive: storage + sharding", "Caching + queues", "Real-time delivery", "Failure cases + hot spots", "Scaling + trade-offs", "Recap"]
        : ["Overview: why it matters", "Core idea, simply", "How it works, step by step", "Worked example", "Deep dive", "Edge cases + failures", "Trade-offs", "Recap"];
    var fresh = agendaNorm({ topic: topic, items: items, chapter: 0, phase: "plan" });
    if (fresh && stopAt != null) fresh.stopAt = Math.max(1, Math.min(fresh.items.length, stopAt));
    return fresh;
  }
  function agendaLines(a) { return a.items.map(function (it, i) { return (i + 1) + ". " + it.title; }).join("; "); }
  function augmentAsk(q) { // quiz / critique / simpler follow-ups stay tied to the agenda topic
    var a = A.agenda, topic = a ? a.topic : A.topic || q;
    if (isQuizAsk(q)) return q + "\n\n[Quiz on " + topic + (a ? " (agenda: " + agendaLines(a) + "; chapters covered so far: " + agendaDoneCount(a) + " of " + a.items.length + ")" : "") +
      ". Ask 5 multiple-choice questions, easy to hard, testing understanding not trivia. Format each exactly: a line \"Q1. <question>\", then options \"A. ...\" \"B. ...\" \"C. ...\" \"D. ...\" each on its own line, then \"Answer: <letter>\" and \"Why: <one line>\". The site hides each answer until I pick, then scores me. No answer-key summary at the end.]";
    if (isCritiqueAsk(q)) return q + "\n\n[Adversarial critique of my design for " + topic + (a ? " (agenda: " + agendaLines(a) + ")" : "") +
      ". Do NOT restate or endorse my design. Attack it: name the exact weak choice, give a concrete failure scenario or counterexample (load spike, hot shard / hot partition, node loss, retry storm), show the numbers where a claim needs estimation, and name agenda areas I have not covered. Headings: Verdict (one blunt line), What breaks first, Missing / unhandled, Numbers that do not add up, Next fix (ONE small step), Check (one question). If a choice is poor, say so plainly and say what to do instead.]";
    if (A.checkAnswer) return q + "\n\n[That is my answer to the Check question for chapter " + (A.checkAnswer.chapter + 1) +
      " (\u201c" + A.checkAnswer.q + "\u201d) of " + topic + ". Grade it briefly and visibly: start with exactly one of \"Right\", \"Partly right\" or \"Not quite\", then fix what is wrong in simple words with one example, and stop there. Do not teach the next chapter \u2014 the site continues the lesson by itself.]";
    if (a && A.agendaAuto && !isQuizAsk(q) && !isCritiqueAsk(q))
      return q + "\n\n[Teach only chapter " + (agendaCurrent(a) + 1) + " of " + a.items.length + ": " + chapterTitleAt(a, agendaCurrent(a)) +
        ". Use exactly two visible section headings, each alone on its own line: \"## Simple\" first (the plain-words idea with an everyday analogy), then \"## Deep\" (the real mechanism, trade-offs and numbers, showing the working for every number). End with exactly one line: Check: <one question that tests this chapter>. The site pauses there for my answer, then continues chapter by chapter. Agenda: " + agendaLines(a) + ".]";
    if (a && /\b(simpler|don't get it|do not get it|confus|eli5|another way)\b/i.test(q))
      return q + "\n\n[Stay on " + topic + ", chapter " + Math.min(agendaCurrent(a) + 1, a.items.length) + " (" + chapterTitleAt(a, Math.min(agendaCurrent(a), a.items.length - 1)) + "). Explain simpler with one everyday analogy, then reconnect it to " + topic + " concretely" +
        (/\bshard/i.test(q) ? " (the shard key, how a message/row finds its shard, and what a hot shard does)" : "") + ". Do not restart the whole lesson.]";
    return q;
  }

  // ---- Check-question pause + stop-at-N (fix-long3 C, board mirror) ----
  // cq is an additive sub-key of studylab:aiAssist: absent = pause ON.
  function checkPauseOn() { return st().cq !== 0; }
  function setCheckPause(on) {
    save(function (v) { v.cq = on ? 1 : 0; });
    if (!on && A.agenda && A.agenda.checkWait && !A.busy) { // turning it off releases a held lesson,
      A.agenda.lastCheck = { chapter: A.agenda.checkWait.chapter, q: A.agenda.checkWait.q }; // but the Check stays answerable while halted/paused
      delete A.agenda.checkWait; saveAgenda(); proceedAgenda();
    } else if (on && A.agenda && A.agenda.lastCheck && !A.agenda.checkWait && !A.busy) {
      A.agenda.checkWait = { chapter: A.agenda.lastCheck.chapter, q: A.agenda.lastCheck.q, hold: 1 };
      delete A.agenda.lastCheck; saveAgenda();
    }
    draw();
  }
  function extractCheckQuestion(text) { // the chapter's closing Check line/heading, if it asked one
    var src = stripMarkers(String(text || ""));
    var re = /(?:^|\n)[ \t]*(?:#{1,6}[ \t]*)?(?:[-*+][ \t]*)?(?:quick[ \t]+)?check(?:[ \t]+question)?[ \t]*(?:[:\-\u2013\u2014][ \t]*|\n[ \t]*)([^\n]+(?:\n(?![ \t]*(?:next chapter|chapter \d+\b|recap\b|#{1,6}\s))[^\n]+)*)/gi, m, last = "";
    while ((m = re.exec(src))) last = m[1];
    last = last.replace(/\s+/g, " ").trim();
    if (last.length < 8) return "";
    var qAt = last.indexOf("?");
    if (qAt >= 0) last = last.slice(0, qAt + 1);
    return last.slice(0, 400);
  }
  function lastReplyText() {
    for (var i = (A.msgs || []).length - 1; i >= 0; i--)
      if (A.msgs[i] && A.msgs[i].r === "a" && !A.msgs[i].e && A.msgs[i].t) return A.msgs[i].t;
    return "";
  }
  function chapterTitleAt(a, i) { return a && a.items[i] ? a.items[i].title : ""; }
  function stoppedNote(a) { // friendly, clear halt copy (stop-at reached)
    return "Stopped after chapter " + a.stopAt + ", as you asked \u2014 a good place to pause. " +
      "Your progress is saved. Tap \u201cResume beyond chapter " + a.stopAt + "\u201d whenever you are ready for chapter " +
      Math.min(a.chapter + 1, a.items.length) + ": " + chapterTitleAt(a, a.chapter) + ".";
  }
  function syntheticCheck(a, taught) { // the model forgot its Check line: the chapter still gets one
    return "In your own words, what is the main idea of \u201c" + chapterTitleAt(a, taught) + "\u201d, and why does it matter?";
  }
  function chapterHeadHTML(ch) { // same "Chapter n of total: title" in chat, outline and board
    if (!ch || !ch.title) return "";
    return '<p class="as-chapterhead">Chapter ' + ch.n + " of " + ch.total + ": " + E(ch.title) + "</p>";
  }
  function isWelcomeTemplate(t) { // greeting templates: never rendered, saved or sent as history
    var s = String(t == null ? "" : t).replace(/\*\*/g, "").trim();
    return s.length < 700 && /^(welcome back\b|hi,? i am (neoco ai|ai assist)\b|what do you want to do\?)/i.test(s);
  }
  function proceedAgenda() { // auto-continue gate: stop-at-N / check-wait halt here, resumably
    var a = A.agenda;
    if (!a) { A.agendaAuto = false; return false; }
    agendaCanon(a);
    if (a.checkWait) { A.agendaAuto = false; return false; } // waiting for the Check answer (final chapter included)
    if (agendaComplete(a)) { a.phase = "complete"; A.agendaAuto = false; saveAgenda(); draw(); return false; }
    if (a.stopAt != null && agendaDoneCount(a) >= a.stopAt) {
      A.agendaAuto = false; saveAgenda();
      A.note = stoppedNote(a);
      A.bad = false; draw(true); return false;
    }
    if (A.agendaProceedT) return true; // exactly once: a proceed is already pending
    A.agendaAuto = true;
    A.agendaProceedT = setTimeout(function () {
      A.agendaProceedT = null;
      if (!A.agendaAuto || A.stopped || !A.agenda) return;
      if (A.agenda.checkWait || agendaComplete()) { A.agendaAuto = false; draw(); return; }
      if (A.agenda.stopAt != null && agendaDoneCount() >= A.agenda.stopAt) { proceedAgenda(); return; } // set while pending: halt, with the note
      if (A.busy) scheduleAgendaWait(); else continueAgenda();
    }, 350);
    return true;
  }
  function checkContinue(skip) { // Continue / Skip on a held Check question
    var a = A.agenda; if (!a || A.busy || !a.checkWait) return; // exactly once: no held check, no proceed
    delete a.checkWait; delete a.lastCheck; A.resumeAfterAnswer = false; A.checkAnswer = null; saveAgenda();
    A.bad = false;
    if (agendaComplete(a)) { // final chapter's Check: skipping it finishes the lesson, kindly
      a.phase = "complete"; A.agendaAuto = false; saveAgenda();
      A.note = "Lesson complete \u2014 well done. Quiz me or ask for a critique whenever you like.";
      draw(true); return;
    }
    A.note = skip ? "No problem \u2014 skipping that Check question and carrying on." : "Continuing the lesson.";
    if (!proceedAgenda()) return; // stop-at-N reached: friendly halt note already shown
    draw(true);
  }
  function setStopAt(n) {
    var a = A.agenda; if (!a) return;
    n = Math.floor(+n);
    if (isFinite(n) && n >= 1 && n <= a.items.length) a.stopAt = n; else delete a.stopAt;
    saveAgenda();
    if (a.stopAt != null && agendaDoneCount(a) >= a.stopAt && !agendaComplete(a) && !A.busy && !a.checkWait) {
      A.agendaAuto = false;
      A.note = stoppedNote(a);
      A.bad = false;
    } else if (a.stopAt != null) {
      A.note = "Got it \u2014 I will stop after chapter " + a.stopAt + ": " + chapterTitleAt(a, a.stopAt - 1) +
        ". Your progress will be saved there.";
      A.bad = false;
    }
    draw();
  }
  function agendaHTML() {
    var a = A.agenda; if (!a) return "";
    var before = JSON.stringify(a); agendaCanon(a); // stale/other-chapter Check cleared before it can render
    if (JSON.stringify(a) !== before) saveAgenda();
    var done = agendaDoneCount(a), cur = agendaCurrent(a), complete = agendaComplete(a);
    // a chapter reply that has landed counts at once on screen; the
    // persisted advance still happens exactly once at finish
    var dispDone = A.agendaLanded != null && A.agendaLanded >= done
      ? Math.min(a.items.length, A.agendaLanded + 1) : done;
    var folded = A.agendaFold != null ? !!A.agendaFold
      : (typeof innerWidth !== "undefined" && innerWidth < 700); // phone: outline must not bury the chat
    var rows = a.items.map(function (it, i) {
      var state = it.done || i < dispDone ? "done" : i === cur && !complete ? "now" : "todo";
      if (folded && state !== "now" && !(complete && i === a.items.length - 1)) return "";
      return '<li class="is-' + state + '"' + (state === "now" ? ' aria-current="step"' : "") +
        '><span aria-hidden="true">' + (state === "done" ? ico("check") : i + 1) + "</span><span>" + E(it.title) +
        (state === "now" ? ' <small>now</small>' : "") + "</span></li>";
    }).join("");
    var chNow = Math.min(cur + 1, a.items.length);
    var waiting = !A.busy && a.checkWait; // incl. stopped-at-N and the final chapter: feedback is always on offer
    var halted = !complete && !A.busy && a.stopAt != null && done >= a.stopAt && done > 0;
    var acts = waiting ? "" // the check card below carries Continue / Skip
      : complete
      ? '<button type="button" class="as-btn" data-as="agendaquiz">Quiz me</button><button type="button" class="as-btn" data-as="agendacritique">Critique my design</button>'
      : A.busy && A.agendaAuto
        ? '<button type="button" class="as-btn" data-as="agendapause" title="Finish this chapter, then hold; Resume lesson continues">Pause after this chapter</button>' +
          '<button type="button" class="as-btn as-btn--stop" data-as="agendastopnow" title="Cancel now; the outline stays and Resume lesson restarts this chapter">Stop now</button>'
        : A.busy
          ? '<span class="as-agenda__state">Paused after this chapter</span>' +
            '<button type="button" class="as-btn as-btn--stop" data-as="agendastopnow" title="Cancel now; the outline stays and Resume lesson restarts this chapter">Stop now</button>'
          : '<button type="button" class="as-btn as-btn--go" data-as="agendaresume">' + (halted ? "Resume beyond chapter " + a.stopAt : done ? "Resume lesson" : "Start lesson") + "</button>" +
            (done ? '<span class="as-agenda__state">' + (halted
              ? "Stopped after chapter " + a.stopAt + ", as you asked \u2014 progress saved. Resume continues chapter " + chNow + " when you are ready."
              : "Paused \u2014 Resume continues chapter " + chNow) + "</span>" : "");
    var ctl = complete ? "" :
      '<div class="as-agenda__ctl">' +
      '<label class="as-agenda__tog"><input type="checkbox" data-as-checkpause' + (checkPauseOn() ? " checked" : "") +
        '> Pause for Check question</label>' +
      '<label class="as-agenda__stopat">Stop after <select data-as-stopat aria-label="Stop after chapter">' +
        '<option value="">off</option>' +
        a.items.map(function (it, i) {
          return '<option value="' + (i + 1) + '"' + (a.stopAt === i + 1 ? " selected" : "") + ">chapter " + (i + 1) + "</option>";
        }).join("") + "</select></label></div>";
    var checkCard = waiting
      ? '<div class="as-checkwait" role="group" aria-label="Check question"><b>Check question \u00b7 chapter ' + (a.checkWait.chapter + 1) + "</b><p>" + E(a.checkWait.q) + "</p>" +
        "<small>" + (complete ? "Answer in the box below for feedback \u2014 then the lesson is complete. Or finish now:"
          : halted ? "Answer in the box below for feedback \u2014 the lesson stays stopped after chapter " + a.stopAt + " until you resume. Or stay stopped:"
          : a.checkWait.hold ? "Answer in the box below for feedback \u2014 the lesson stays paused until you resume. Or continue now:"
          : "Answer in the box below for feedback \u2014 the lesson then continues by itself. Or continue now:") + "</small>" +
        '<div class="as-agenda__acts">' +
        (halted ? '<button type="button" class="as-btn as-btn--go" data-as="checkresume">Resume beyond chapter ' + a.stopAt + "</button>" +
          '<button type="button" class="as-btn" data-as="checkcontinue">Stay stopped</button>'
          : '<button type="button" class="as-btn as-btn--go" data-as="checkcontinue">' + (complete ? "Finish lesson" : "Continue") + "</button>" +
          (complete ? "" : '<button type="button" class="as-btn" data-as="checkskip">Skip</button>')) + "</div></div>"
      : (!A.busy && a.lastCheck && (halted || complete || !A.agendaAuto)
        ? '<div class="as-checkwait" role="group" aria-label="Check question"><b>Check question \u00b7 chapter ' + (a.lastCheck.chapter + 1) + "</b><p>" + E(a.lastCheck.q) + "</p>" +
          "<small>Optional: answer in the box below and I will give you feedback. " +
          (complete ? "The lesson is complete either way." : halted ? "The lesson stays stopped after chapter " + a.stopAt + " until you resume." : "The lesson stays paused until you resume.") +
          "</small></div>"
        : "");
    return '<section class="as-agenda' + (folded ? " is-folded" : "") + '" aria-label="Lesson outline"><div class="as-agenda__h"><b>' + E(a.topic) + "</b><small>" +
      (waiting ? "check \u00b7 " + dispDone + " / " + a.items.length + " done"
        : complete ? "complete \u00b7 " + dispDone + " / " + a.items.length + " done"
        : A.busy ? "teaching chapter " + chNow + " \u00b7 " + dispDone + " / " + a.items.length + " done"
        : halted ? "stopped \u00b7 " + dispDone + " / " + a.items.length + " done"
        : done ? "paused \u00b7 " + dispDone + " / " + a.items.length + " done"
        : dispDone + " / " + a.items.length + " chapters") + '</small>' +
      '<button type="button" class="as-btn as-agenda__fold" data-as="agendafold" aria-expanded="' + !folded + '" title="' +
        (folded ? "Show the full outline" : "Collapse the outline") + '">' + (folded ? "Show outline" : "Hide outline") + "</button>" +
      '<button type="button" class="as-ib as-agenda__x" data-as="agendaclear" aria-label="Clear this outline" title="Clear this outline">' + ico("x") + "</button></div>" +
      '<div class="as-agenda__bar" role="progressbar" aria-label="Lesson progress" aria-valuemin="0" aria-valuemax="' + a.items.length +
      '" aria-valuenow="' + dispDone + '" aria-valuetext="' + dispDone + " of " + a.items.length + ' chapters done"><i style="width:' +
      Math.round(dispDone / a.items.length * 100) + '%"></i></div>' +
      (complete ? '<p class="as-agenda__now">All ' + a.items.length + " chapters done</p>"
        : '<p class="as-agenda__now">Chapter ' + chNow + " of " + a.items.length + ": " + E(chapterTitleAt(a, cur)) + "</p>") +
      '<ol class="as-agenda__l">' + rows + "</ol>" + ctl + checkCard +
      (acts ? '<div class="as-agenda__acts">' + acts + "</div>" : "") + "</section>";
  }
  // Auto-resume: a transient failure mid-lesson (dropped/incomplete stream, busy
  // or timed-out model, no connection) retries the same chapter on agentcore's
  // fixed backoff instead of stalling on a manual Resume. Pause holds the lesson,
  // Stop cancels now - both clear the pending timer. Quota/login/credits never
  // auto-retry (agentcore isRetryable); those pause with Resume offered.
  function cancelAgendaTimers() {
    if (A.agendaRetryT) clearTimeout(A.agendaRetryT);
    if (A.agendaWaitT) clearTimeout(A.agendaWaitT);
    if (A.agendaProceedT) clearTimeout(A.agendaProceedT);
    A.agendaRetryT = null; A.agendaWaitT = null; A.agendaWaitN = 0;
    A.agendaProceedT = null; A.agendaRetryResume = null;
  }
  function scheduleAgendaRetry(j, resumeFn) { // -> true when a retry is pending (busy stays on, so Stop/Pause are live)
    var a = A.agenda, delays = (SL.agent && SL.agent.RETRY_DELAYS) || [2000, 5000, 12000, 30000];
    if (!a || A.stopped || (agendaComplete(a) && !resumeFn)) return false;
    if (!A.agendaAuto && !A.resumeAfterAnswer) return false; // paused by the student: manual Resume restarts the same chapter
    if (SL.agent && SL.agent.isRetryable && !SL.agent.isRetryable(j)) return false;
    if (A.qid && A.agendaRetryKey === A.qid) return true; // same failed turn reported twice: one silent retry, no duplicate noise
    var n = A.agendaRetryN || 0;
    if (n >= delays.length) return false;
    cancelAgendaTimers();
    A.agendaRetryKey = A.qid || "";
    A.agendaRetryN = n + 1; A.busy = true; A.bad = false; clearPartial(); // the partial is dropped, never marked done
    A.agendaRetryResume = resumeFn || null;
    // Silent auto-retry: the busy note is exactly the normal teaching /
    // grading note. No snag, no try-count, no toast, no Retry button.
    A.note = resumeFn ? "Grading your Check answer\u2026"
      : "Chapter " + Math.min(a.chapter + 1, a.items.length) + " / " + a.items.length + ": " +
        chapterTitleAt(a, Math.min(a.chapter, a.items.length - 1)) + "\u2026";
    A.agendaRetryT = setTimeout(function () {
      A.agendaRetryT = null;
      var resume = A.agendaRetryResume; A.agendaRetryResume = null;
      if (A.stopped || !A.agenda || (agendaComplete() && !resume)) { A.busy = false; draw(); return; }
      if (!resume && A.agenda.checkWait) { A.busy = false; A.agendaAuto = false; draw(); return; }
      if (!resume && A.agenda.stopAt != null && agendaDoneCount() >= A.agenda.stopAt) { A.busy = false; proceedAgenda(); return; }
      A.busy = false;
      if (resume) resume(); else continueAgenda(); // the SAME chapter: it was never marked done
    }, delays[n]);
    draw(true);
    return true;
  }
  function scheduleAgendaWait() { // finish fired while a turn/act still runs: re-check, never drop auto-continue
    if (A.agendaWaitT || !A.agendaAuto || A.stopped) return;
    if ((A.agendaWaitN || 0) >= 60) { A.agendaWaitN = 0; return; } // a minute of busy: give up to Pause/Resume, honestly
    A.agendaWaitN = (A.agendaWaitN || 0) + 1;
    A.agendaWaitT = setTimeout(function () {
      A.agendaWaitT = null;
      if (!A.agendaAuto || A.stopped || !A.agenda || agendaComplete()) return;
      if (A.busy) scheduleAgendaWait();
      else { A.agendaWaitN = 0; proceedAgenda(); } // through the gate: check-wait / stop-at still halt
    }, 1000);
  }
  function pauseAgenda() { // Pause: hold the lesson (resumable). A running chapter finishes first;
    var wasRetrying = !!A.agendaRetryT; // a pending auto-resume is held at once instead
    cancelAgendaTimers(); A.agendaAuto = false; A.agendaRetryN = 0;
    if (wasRetrying) A.busy = false;
    var a = A.agenda;
    A.note = a && !agendaComplete(a)
      ? (A.busy ? (a.chapter + 1 >= a.items.length ? "Pausing after this chapter \u2014 the lesson is then complete."
                    : "Pausing after this chapter \u2014 Resume lesson then continues chapter " + (a.chapter + 2) + ".")
                : "Paused \u2014 Resume lesson continues chapter " + Math.min(a.chapter + 1, a.items.length) + ".")
      : "Paused.";
    A.bad = false; draw();
  }
  function continueAgenda() { // next chapter, sequentially, without a fake user bubble
    var a = A.agenda;
    if (!a || agendaComplete(a)) { A.agendaAuto = false; return; }
    if (A.busy) { scheduleAgendaWait(); return; } // never silently drop auto-continue
    agendaCanon(a); // chapter = next to teach; stopAt is preserved across resume
    a.phase = "teach"; delete a.checkWait; delete a.lastCheck; // a previous chapter's Check never follows into this one
    A.agendaAuto = true; A.agendaSentChapter = a.chapter; A.agendaLanded = null; saveAgenda();
    var item = a.items[a.chapter];
    var q = "Continue the lesson on " + a.topic + ". Teach chapter " + (a.chapter + 1) + " of " + a.items.length + ": " + item.title +
      ". Use exactly two visible section headings, each alone on its own line: \"## Simple\" first (the plain-words idea with an everyday analogy), then \"## Deep\" (the real mechanism, trade-offs and numbers, showing the working for every number you claim, estimation included). Stay on this chapter, connect it to the chapters before it, name the next chapter, and end with exactly one line: Check: <one question that tests this chapter>. The site pauses there for my answer, then continues. Agenda: " + agendaLines(a) + ".";
    A.topic = a.topic; A.slash = null; A.depth = "deep"; A.look = false;
    A.surface = persona() === "assist" ? surface() || A.surface : null;
    ROUNDS = isAdmin() ? 25 : 10; A.webs = 0; A.round = 0; A.tools = 0; A.repaired = false; A.memProposals = []; clearPartial();
    A.qid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); A.logicalTurnId = "";
    stepStart("Chapter " + (a.chapter + 1) + " / " + a.items.length + ": " + item.title);
    A.busy = true; A.note = "Chapter " + (a.chapter + 1) + " / " + a.items.length + ": " + item.title + "\u2026"; A.bad = false; draw(true);
    loadRules().then(function () {
      if (A.stopped) return; // Stop already cleared busy
      if (!A.agendaAuto) { A.busy = false; A.note = "Paused \u2014 Resume lesson continues chapter " + Math.min(a.chapter + 1, a.items.length) + "."; draw(); return; }
      post(modeFor(""), q).then(function (j) { answered(j, modeFor("")); }, function () { fail({ _status: 0 }); }); // fail() auto-resumes transient faults
    });
  }
  function maybeAutoContinue() { // called when a turn fully finishes (agentcore finish hook)
    var a = A.agenda;
    if (!a || A.stopped) return;
    var finishKey = A.qid || "";
    if (finishKey && A.agendaFinishedKey === finishKey) return; // exactly once per turn
    A.agendaFinishedKey = finishKey;
    agendaCanon(a);
    if (A.resumeAfterAnswer) { // feedback on a Check answer landed.
      // This turn taught no chapter, so nothing advances here.
      var heldBack = A.checkAnswer && A.checkAnswer.hold;
      A.resumeAfterAnswer = false; A.checkAnswer = null; A.pendingCheckQ = null; A.agendaSentChapter = null; A.agendaRetryN = 0;
      delete a.checkWait; delete a.lastCheck;
      if (agendaComplete(a)) {
        a.phase = "complete"; A.agendaAuto = false; saveAgenda();
        A.note = "Lesson complete \u2014 well done. Quiz me or ask for a critique whenever you like.";
        A.bad = false; draw(true); return;
      }
      a.phase = "teach"; saveAgenda();
      if (heldBack) { // it landed while paused/stopped: feedback given, the hold stays until Resume
        A.agendaAuto = false;
        A.note = a.stopAt != null && agendaDoneCount(a) >= a.stopAt ? stoppedNote(a)
          : "Paused \u2014 Resume lesson continues chapter " + Math.min(a.chapter + 1, a.items.length) +
            ": " + chapterTitleAt(a, a.chapter) + " whenever you are ready.";
        A.bad = false; draw(true); return;
      }
      proceedAgenda(); return; // resume by itself; the stop-at gate still halts, kindly
    }
    if (agendaComplete(a) && A.agendaSentChapter == null) {
      a.phase = "complete"; A.agendaAuto = false; A.checkAnswer = null; A.pendingCheckQ = null; saveAgenda(); draw(); return;
    }
    if (a.phase === "quiz" || a.phase === "critique") { A.agendaAuto = false; draw(); return; } // follow-up: keep agenda, wait for Resume
    if (A.agendaSentChapter == null) return; // this turn taught no chapter (follow-up/simpler): progress does not move
    // the chapter just taught: if the server did not advance chapter itself, advance locally, once
    var taught = A.agendaSentChapter; A.agendaLanded = null;
    if (a.chapter <= taught) {
      if (a.items[taught]) a.items[taught].done = true;
      a.chapter = Math.min(a.items.length, taught + 1);
    }
    // a Check from any other chapter is stale now: cleared, never re-asked
    if (a.checkWait && a.checkWait.chapter !== taught) delete a.checkWait;
    if (a.lastCheck && a.lastCheck.chapter !== taught) delete a.lastCheck;
    agendaCanon(a);
    a.phase = agendaComplete(a) ? "complete" : "teach";
    A.agendaRetryN = 0; A.agendaSentChapter = null;
    // Every chapter gets its Check feedback chance: the model's Check
    // line, or a chapter-tied one if it forgot. Pause-on holds it (final
    // chapter, paused-after and stopped-at-N included); pause-off keeps
    // it answerable while the lesson is halted/paused (lastCheck).
    var checkQ = extractCheckQuestion(lastReplyText());
    if (checkPauseOn()) {
      if (!checkQ && !(a.checkWait && a.checkWait.chapter === taught)) checkQ = syntheticCheck(a, taught);
      if (checkQ) a.checkWait = { chapter: Math.max(0, taught), q: checkQ };
      if (a.checkWait && !A.agendaAuto && !agendaComplete(a)) a.checkWait.hold = 1;
      delete a.lastCheck;
    } else if (checkQ) {
      a.lastCheck = { chapter: Math.max(0, taught), q: checkQ };
      delete a.checkWait;
    }
    saveAgenda(); draw(); // progress counts update the moment the chapter lands
    if (a.checkWait) {
      A.agendaAuto = false; saveAgenda();
      A.note = agendaComplete(a)
        ? "Last chapter done \u2014 one Check question in the outline. Answer it for feedback, or tap Finish lesson."
        : a.stopAt != null && agendaDoneCount(a) >= a.stopAt
          ? "Chapter " + (taught + 1) + " done. Answer the Check question in the outline for feedback \u2014 the lesson then stays stopped after chapter " + a.stopAt + ", as you asked."
          : a.checkWait.hold
            ? "Chapter " + (taught + 1) + " done and paused. Answer the Check question in the outline for feedback whenever you like \u2014 Resume continues chapter " + Math.min(a.chapter + 1, a.items.length) + "."
            : "Check question \u2014 answer in the box below for feedback and the lesson continues by itself, or tap Continue / Skip in the outline.";
      A.bad = false; draw(true); return;
    }
    if (agendaComplete(a)) { A.agendaAuto = false; saveAgenda(); draw(); return; }
    if (!A.agendaAuto) { // Pause after this chapter: the chapter counts, the lesson holds for Resume
      A.note = "Paused \u2014 Resume lesson continues chapter " + Math.min(a.chapter + 1, a.items.length) +
        ": " + chapterTitleAt(a, a.chapter) + " whenever you are ready." +
        (a.lastCheck ? " The Check question in the outline is there if you want feedback first." : "");
      A.bad = false; draw(); return;
    }
    proceedAgenda(); // stop-at-N gate, then next chapter
  }
  // ---- structured quiz: parse, hide answers until picked, score interactively ----
  function quizHash(text) { var h = 5381; for (var i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0; return "q" + h.toString(36); }
  function parseQuiz(text) {
    var src = String(text || ""), questions = [], rest = src;
    var fence = /```[ \t]*quiz[^\n]*\n([\s\S]*?)```/i.exec(src);
    if (fence) {
      try {
        var v = JSON.parse(fence[1]), list = Array.isArray(v) ? v : v.questions || [];
        questions = list.map(function (x) {
          var opts = (x.options || x.choices || []).map(String);
          var ans = x.answer != null ? x.answer : x.correct;
          var ai = typeof ans === "number" ? ans : /^[A-Da-d]$/.test(String(ans || "").trim()) ? "ABCD".indexOf(String(ans).trim().toUpperCase()) : opts.indexOf(String(ans));
          return { q: String(x.q || x.question || ""), options: opts, answer: ai, why: String(x.why || x.explanation || "") };
        }).filter(function (x) { return x.q && x.options.length >= 2 && x.answer >= 0 && x.answer < x.options.length; });
        if (questions.length) rest = src.replace(fence[0], "").trim();
      } catch (e) { questions = []; }
    }
    if (!questions.length) {
      var lines = src.split("\n"), kept = [], cur = null;
      lines.forEach(function (line) {
        var qm = /^\s*(?:#{1,3}\s*)?(?:\*\*)?Q(?:uestion)?\s*\d+\s*[.)]\s*(.+?)(?:\*\*)?\s*$/i.exec(line) || /^\s*(?:\*\*)?(\d+)[.)]\s+(.+\?)\s*(?:\*\*)?\s*$/.exec(line);
        var om = /^\s*(?:[-*+]\s*)?(?:\*\*)?([A-D])[.)]\s+(.+?)\s*$/.exec(line);
        var am = /^\s*(?:\*\*)?(?:Answer|Correct(?: answer)?)\s*:\s*(?:\*\*)?\s*([A-D])\b/i.exec(line);
        var wm = /^\s*(?:\*\*)?(?:Why|Explanation)\s*:\s*(?:\*\*)?\s*(.+)$/i.exec(line);
        if (qm && (cur == null || cur.options.length)) { cur = { q: (qm[2] || qm[1]).replace(/\*\*/g, "").trim(), options: [], answer: -1, why: "" }; questions.push(cur); return; }
        if (cur && om && cur.options.length < 6) { cur.options.push(om[2].replace(/\*\*/g, "").trim()); return; }
        if (cur && am) { cur.answer = "ABCD".indexOf(am[1].toUpperCase()); return; } // answer line: consumed, never rendered
        if (cur && wm) { cur.why = wm[1].trim(); return; }
        if (cur && cur.options.length && line.trim() && !/^(quiz|questions?)\b/i.test(line.trim())) { /* outro after a question stays in rest */ }
        kept.push(line);
      });
      questions = questions.filter(function (x) { return x.q && x.options.length >= 2 && x.answer >= 0 && x.answer < x.options.length; });
      if (questions.length) rest = kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
      else rest = src.replace(/^\s*(?:\*\*)?(?:Answer|Correct(?: answer)?)\s*:.*$/gim, "").trim(); // unparsed: still hide answer keys
    }
    if (!questions.length) return null;
    return { questions: questions.slice(0, 10), rest: rest, hash: quizHash(JSON.stringify(questions)) };
  }
  function hideQuizSecrets(text) { // streaming draft: no answer/why lines, no raw quiz JSON
    return String(text || "").replace(/```[ \t]*quiz[^\n]*\n[\s\S]*?(?:```|$)/gi, "")
      .replace(/^\s*(?:\*\*)?(?:Answer|Correct(?: answer)?|Why|Explanation)\s*:.*$/gim, "");
  }
  function quizHTML(quiz) {
    var picks = (A.quizState && A.quizState[quiz.hash]) || [];
    var answered = picks.filter(function (x) { return x != null; }).length;
    var score = quiz.questions.reduce(function (n, x, i) { return n + (picks[i] === x.answer ? 1 : 0); }, 0);
    var h = '<div class="as-quiz" role="group" aria-label="Quiz"><div class="as-quiz__h"><b>Quiz</b><small>' +
      (answered === quiz.questions.length ? "Score " + score + " / " + quiz.questions.length : answered + " / " + quiz.questions.length + " answered") + "</small></div>";
    quiz.questions.forEach(function (x, qi) {
      var pick = picks[qi];
      h += '<div class="as-quiz__q"><p><b>Q' + (qi + 1) + ".</b> " + E(x.q) + '</p><div class="as-quiz__opts">';
      x.options.forEach(function (opt, oi) {
        var cls = pick == null ? "" : oi === x.answer ? " is-right" : oi === pick ? " is-wrong" : "";
        h += '<button type="button" class="as-quiz__o' + cls + '" data-as="quizopt" data-h="' + quiz.hash + '" data-q="' + qi + '" data-o="' + oi + '"' +
          (pick != null ? " disabled" : "") + ' aria-label="Option ' + "ABCD"[oi] + ": " + E(opt) + '"><span aria-hidden="true">' + "ABCD"[oi] + "</span>" + E(opt) +
          (pick != null && oi === x.answer ? ico("check") : pick != null && oi === pick ? ico("x") : "") + "</button>";
      });
      h += "</div>";
      if (pick != null) h += '<p class="as-quiz__why">' + (pick === x.answer ? "Correct. " : "Not quite \\u2014 the answer is " + "ABCD"[x.answer] + ". ") + E(x.why) + "</p>";
      h += "</div>";
    });
    if (answered === quiz.questions.length)
      h += '<div class="as-quiz__acts"><span>' + (score === quiz.questions.length ? "All correct \\u2014 mastered." : score >= Math.ceil(quiz.questions.length / 2) ? "Good \\u2014 review the misses above." : "Worth another pass \\u2014 resume the lesson, then retry.") +
        '</span><button type="button" class="as-btn" data-as="quizretry" data-h="' + quiz.hash + '">Retry quiz</button></div>';
    return h + "</div>";
  }
  function saveQuizState() {
    save(function (v) { var t = threadOf(v), s = sessionsOf(v), cur = s.filter(function (x) { return x.id === activeId(v); })[0];
      if (cur) cur.qz = A.quizState; });
  }
  function enabled() { return !(SL.account && SL.account.toolOff && SL.account.toolOff("tutor")); }
  // ---- surfaces: AI Assist lives only in the editor, on the DSA sheet and in the labs; Neoco AI is
  //      site-wide. The route decides which persona the stars open; a live page provider is the fallback
  //      (an editor/lab overlay whose route has not caught up). Every assist request carries
  //      surface: "editor" | "dsa" | "lab" plus route (backend contract); neoco requests carry route and
  //      NO surface. The existing page { kind, title, route, text } context is kept for back-compat.
  function surfaceOf(hash) {
    var h = String(hash == null ? (location.hash || "") : hash).split("?")[0];
    if (/^#\/code(\/|$)/.test(h)) return "editor";
    if (/^#\/(sheet|dsa-practice)(\/|$)/.test(h)) return "dsa";
    if (/^#\/(lab|labx-lab|sql-lab|hld-lab|lld-lab|backend|repo)(\/|$)/.test(h)) return "lab";
    if (/^#\/board(\/|$)/.test(h)) return "board"; // Excalidraw Assist prototype (boardpage.js)
    return null;
  }
  function surface() {
    var s = surfaceOf();
    if (s) return s;
    var p = provider();
    if (p && p.kind === "code-editor") return "editor";
    if (p && /lab/.test(p.kind || "")) return "lab";
    return null;
  }
  function routePersona() { return surface() ? "assist" : "neoco"; } // what the stars open on this route
  // ---- packs (Phase 2 task 2.2): active-pack chip + manual override. The catalog mirrors
  //      brain/specs/ai-agent/design.md section 2; the server router is authoritative and this
  //      client mirror only predicts the chip before the first response. Valid packs per surface
  //      key (neoco is its own key; Assist keys are its surfaces):
  //      neoco: site-nav core-teach quiz-check dsa-patterns hld os-dbms
  //      editor: editor-debug core-teach quiz-check dsa-patterns hld os-dbms
  //      dsa: dsa-coach dsa-patterns core-teach quiz-check
  //      lab: lab-guide hld os-dbms core-teach quiz-check
  //      board: board-draw hld core-teach quiz-check
  var PACKS = [
    { id: "core-teach", label: "Core teach", sub: "General teaching, no surface tools", on: ["neoco", "editor", "dsa", "lab", "board"] },
    { id: "site-nav", label: "Site nav", sub: "Find lessons, progress, account", on: ["neoco"] },
    { id: "editor-debug", label: "Editor debug", sub: "Debug and review your code", on: ["editor"] },
    { id: "dsa-coach", label: "DSA coach", sub: "Hints, approach, complexity", on: ["dsa"] },
    { id: "lab-guide", label: "Lab guide", sub: "Hands-on help in this lab", on: ["lab"] },
    { id: "board-draw", label: "Board draw", sub: "Draw and teach step by step", on: ["board"] },
    { id: "quiz-check", label: "Quiz check", sub: "Quiz me, check my understanding", on: ["neoco", "editor", "dsa", "lab", "board"] },
    { id: "dsa-patterns", label: "DSA patterns", sub: "Patterns and algorithm topics", on: ["neoco", "editor", "dsa"] },
    { id: "hld", label: "HLD", sub: "System design topics", on: ["neoco", "editor", "lab", "board"] },
    { id: "os-dbms", label: "OS & DBMS", sub: "OS, SQL and database theory", on: ["neoco", "editor", "lab"] }
  ];
  var PACK_DEF = { neoco: "site-nav", editor: "editor-debug", dsa: "dsa-coach", lab: "lab-guide", board: "board-draw" };
  function packKey(pers, surf) { // the pk sub-key / valid-list key for a persona + surface
    if ((pers || persona()) === "neoco") return "neoco";
    return surf || surface() || A.surface || null;
  }
  function packCanon(id) { id = String(id || "").trim().toLowerCase(); return id === "quiz" ? "quiz-check" : id.replace(/^knowledge-/, ""); }
  function packById(id) { id = packCanon(id); return PACKS.filter(function (x) { return x.id === id; })[0] || null; }
  function packsFor(key) { // valid packs for a surface, its default first (menu order)
    return PACKS.filter(function (x) { return x.on.indexOf(key) >= 0; })
      .sort(function (a, b) { return (b.id === PACK_DEF[key]) - (a.id === PACK_DEF[key]); });
  }
  function packValid(key, id) { var x = packById(id); return !!key && !!x && x.on.indexOf(key) >= 0; }
  function packIdValid(key, id) { return packValid(key, id) ? packCanon(id) : null; }
  function packOverride(key) { // manual override saved per surface in the existing studylab:aiAssist object (pk sub-key only)
    var pk = st().pk, id = pk && typeof pk === "object" && !Array.isArray(pk) ? pk[key] : null;
    return packIdValid(key, id); // stale/foreign values ignored, never sent; alias quiz sent as quiz-check
  }
  function setPackOverride(key, id) {
    if (!key) return;
    save(function (v) {
      var pk = v.pk && typeof v.pk === "object" && !Array.isArray(v.pk) ? v.pk : {};
      if (id && packValid(key, id)) pk[key] = packCanon(id); else delete pk[key]; // Auto: no override for this surface
      if (Object.keys(pk).length) v.pk = pk; else delete v.pk;
    });
    A.packpop = false; drawPack();
  }
  // deterministic mirror of the server router: surface first, then intent keywords.
  // Precedence: explicit quiz > surface tool intent (debug/board) > knowledge topic > surface default.
  var PK_QUIZ = /\b(quiz|test me|mcq|multiple choice|flash ?cards?|check my understanding|ask me questions)\b/i;
  var PK_DEBUG = /\b(debug|bug|error|exception|fix|broken|fails?|failing|compile|runtime|stack trace|review my code)\b/i;
  var PK_HLD = /\b(system design|hld|load balancer|rate limit(er|ing)?|url shortener|scal(e|ing|ability)|sharding|replication|consistent hashing|cdn|message queue|kafka|microservices?|capacity estimation)\b/i;
  var PK_DSA = /\b(patterns?|two pointers?|sliding window|binary search|dynamic programming|backtracking|trie|heap|union find|disjoint set|graph|bfs|dfs|linked list|hash ?map|recursion|greedy|prefix sum|monotonic stack)\b/i;
  var PK_OSDB = /\b(operating system|deadlock|semaphore|mutex|processes? (vs\.?|and) threads?|scheduling algorithm|dbms|normali[sz]ation|acid|transaction isolation|database indexing)\b/i;
  var PK_SITE = /\b(find|open|where|progress|courses?|lessons?|account|learn next|what should i learn|how does this (site|website) work)\b/i;
  var PK_TEACH = /\b(explain|teach|what is|how does|difference between|eli5|examples?)\b/i;
  function packMirror(key, q) {
    q = String(q || "");
    if (!PACK_DEF[key]) return null;
    if (parseSlash(q).slash === "quiz" || PK_QUIZ.test(q)) return "quiz-check";
    if (key === "board") return "board-draw"; // board teaching always draws (hld is a manual pick here)
    if (key === "editor") {
      if (PK_DEBUG.test(q)) return "editor-debug";
      if (PK_HLD.test(q)) return "hld";
      if (PK_DSA.test(q)) return "dsa-patterns";
      if (PK_OSDB.test(q)) return "os-dbms";
      return "editor-debug";
    }
    if (key === "dsa") return PK_DSA.test(q) ? "dsa-patterns" : "dsa-coach";
    if (key === "lab") {
      if (PK_HLD.test(q)) return "hld";
      if (PK_OSDB.test(q)) return "os-dbms";
      return "lab-guide";
    }
    // neoco: site intent first ("find a lesson on binary search" is navigation, not a topic pack)
    if (PK_SITE.test(q)) return "site-nav";
    if (PK_HLD.test(q)) return "hld";
    if (PK_DSA.test(q)) return "dsa-patterns";
    if (PK_OSDB.test(q)) return "os-dbms";
    if (PK_TEACH.test(q)) return "core-teach";
    return "site-nav";
  }
  function lastUserQ() {
    for (var i = (A.msgs || []).length - 1; i >= 0; i--) { var m = A.msgs[i]; if (m && m.r === "u" && !m.h && m.t) return m.q || m.t; }
    return "";
  }
  // what the chip shows: manual override, else the server's last reported pack for this
  // surface, else the router mirror on the last question. src: manual | server | auto.
  function activePack(key, q) { // q: last question on that surface (the board passes its own)
    key = key || packKey();
    if (!key || !PACK_DEF[key]) return null;
    var ov = packOverride(key);
    if (ov) return { id: ov, src: "manual", key: key };
    var sv = A.serverPack && A.serverPack[key];
    if (packValid(key, sv)) return { id: sv, src: "server", key: key };
    return { id: packMirror(key, q == null ? lastUserQ() : q), src: "auto", key: key };
  }
  // server response contract: x-tutor-packs header (comma list, stream + JSON) is primary;
  // JSON pack: "<id>" / packs: ["<id>", ...] (also activePack / active_pack / pack: {id}) is the
  // fallback. The chip shows one pack: quiz > board-draw > knowledge > domain > site-nav > core
  // (activePackName in tutor.mjs, same priority). Alias quiz records as quiz-check.
  var PACK_PICK = ["quiz-check", "board-draw", "dsa-patterns", "hld", "os-dbms", "editor-debug", "dsa-coach", "lab-guide", "site-nav", "core-teach"];
  function recordPackList(list, key) {
    key = key || packKey();
    var ids = (list || []).map(function (x) { return packCanon(x && typeof x === "object" ? x.id : x); });
    for (var i = 0; i < PACK_PICK.length; i++) {
      if (ids.indexOf(PACK_PICK[i]) >= 0 && packValid(key, PACK_PICK[i])) {
        A.serverPack = A.serverPack || {}; A.serverPack[key] = PACK_PICK[i];
        if (A.el && A.open) drawPack();
        return PACK_PICK[i];
      }
    }
    return null;
  }
  function recordServerPack(j, key) {
    if (!j || typeof j !== "object") return null;
    if (Array.isArray(j.packs) && j.packs.length) return recordPackList(j.packs, key);
    var raw = j.pack != null ? j.pack : j.activePack != null ? j.activePack : j.active_pack;
    return raw == null ? null : recordPackList([raw], key);
  }
  function recordPackHeader(headers, key) { // headers: fetch Headers (stream + JSON both carry it)
    var v = headers && headers.get ? headers.get("x-tutor-packs") : null;
    return v ? recordPackList(String(v).split(","), key) : null;
  }
  function clearServerPack(key) { if (A.serverPack && key) delete A.serverPack[key]; }
  function packMenuHTML(key) {
    var ov = packOverride(key), act = activePack(key);
    var autoSub = "Router picks for each question" + (act && !ov ? " \u00b7 now " + (packById(act.id) || {}).label : "");
    var rows = [{ id: "", label: "Auto", sub: autoSub }].concat(packsFor(key));
    return '<p class="as-packpop__h">Pack for ' + E(key === "neoco" ? "Neoco AI" : key) + '</p><ul class="as-mp__l" role="listbox" aria-label="Pack">' +
      rows.map(function (r) {
        var on = (ov || "") === r.id;
        return '<li><button type="button" role="option" aria-selected="' + on + '" class="as-mp__o' + (on ? " is-on" : "") + '" data-as="pickpack" data-id="' + E(r.id) + '"><b>' + E(r.label) + "</b><small>" + E(r.sub) + "</small>" +
          (on ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg>' : "") + "</button></li>";
      }).join("") + "</ul>" +
      '<p class="as-packpop__f">A manual pack stays for this surface until you pick Auto.</p>';
  }
  function drawPack() { // header chip + override menu; rewrites only when something changed (focus survives redraws)
    if (!A.el) return;
    var bar = A.el.querySelector(".as-packbar"), btn = A.el.querySelector("#asPackBtn"), pop = A.el.querySelector("#asPackPop");
    if (!bar || !btn || !pop) return;
    var key = A.handoff ? null : packKey(), act = key ? activePack(key) : null;
    bar.hidden = !act && !A.slash;
    var slashChip = A.el.querySelector("#asSlashChip");
    if (slashChip) { slashChip.hidden = !A.slash; slashChip.textContent = A.slash ? "/" + A.slash + " \u00d7" : "";
      slashChip.title = A.slash ? "Mode /" + A.slash + " for this turn. Tap to clear." : ""; }
    if (!act) { pop.hidden = true; A.packpop = false; A.packSig = ""; return; }
    var pack = packById(act.id), src = act.src === "manual" ? "Manual" : act.src === "server" ? "Active" : "";
    var sig = [key, act.id, act.src, A.left, !!A.packpop, A.slash || "", A.depth || ""].join("|");
    if (sig === A.packSig) return;
    A.packSig = sig;
    btn.className = "as-packbtn" + (act.src === "manual" ? " is-manual" : "");
    btn.setAttribute("aria-expanded", String(!!A.packpop));
    btn.title = "Active pack: " + pack.label + " (" + src.toLowerCase() + "). Tap to choose a pack for this surface.";
    btn.setAttribute("aria-label", btn.title);
    btn.innerHTML = "<b>" + E(pack.label) + "</b>" + CHEV;
    var srcEl = A.el.querySelector("#asPackSrc"); if (srcEl) srcEl.textContent = src;
    var leftEl = A.el.querySelector("#asPackLeft"); if (leftEl) leftEl.textContent = A.left != null ? A.left + " left today" : "";
    pop.hidden = !A.packpop;
    if (A.packpop) pop.innerHTML = packMenuHTML(key);
  }
  function togglePackPop(on) {
    A.packpop = on === undefined ? !A.packpop : on;
    if (A.packpop) { A.mpop = false; modelPop(); }
    A.packSig = ""; drawPack();
  }

  // ---- teacher apps (worker K): Knowledge / Critique / Deep / Agent ----
  // Kiro-sidebar equivalents for a teacher, not dead icons: each opens a
  // working panel (rail on laptop, apps strip on phone) and reuses the
  // existing contracts only - course RAG + [P#] citations (lookLesson),
  // packs (above), slash /deep + depth, the design-review playbook
  // (triggered by the critique wording), page context (pageNow) and the
  // agent tool loop (its notes become the Agent step list). No backend
  // change. Deliberately NO task-runner and NO terminal app.
  var APPS = [
    { id: "knowledge", label: "Know", title: "Knowledge: search the course, ask with citations", icon: "library" },
    { id: "critique", label: "Critique", title: "Design critique: review my current work", icon: "clipboard-check" },
    { id: "deep", label: "Deep", title: "Deep research: plan, research, teach deep", icon: "compass" },
    { id: "agent", label: "Agent", title: "Agent: plan, tools and live status", icon: "bot" }
  ];
  var KNOW_PACKS = { "dsa-patterns": 1, "hld": 1, "os-dbms": 1 }; // knowledge-kind packs (tutor.mjs)
  function appBtns(cls) {
    return APPS.map(function (a) {
      return '<button type="button" class="' + cls + '" data-as="app" data-app="' + a.id + '" title="' + E(a.title) +
        '" aria-label="' + E(a.title) + '" aria-pressed="false">' + ico(a.icon) + "<span>" + a.label + "</span></button>";
    }).join("");
  }
  // Agent visibility: the plan for this turn + every tool/status note the
  // loop already emits (A.note), kept as a short step list for the panel.
  function stepStart(plan) {
    A.steps = [{ t: plan, s: "run" }, { t: "Answer", s: "todo" }];
    A.stepsQid = A.qid || "";
  }
  function stepNote(t) {
    if (!t || !A.steps) return;
    if (A.steps.some(function (x) { return x.t === t; })) return; // no duplicate step/retry lines
    A.steps.forEach(function (x) { if (x.s === "run") x.s = "done"; });
    A.steps.splice(Math.max(0, A.steps.length - 1), 0, { t: t, s: "run" });
    if (A.steps.length > 9) A.steps.splice(1, A.steps.length - 9);
  }
  function stepEnd(bad) {
    if (!A.steps) return;
    A.steps.forEach(function (x) { if (x.s === "run" || x.s === "todo") x.s = bad ? "err" : "done"; });
  }
  function toolsHere() { // what the agent may call on this surface (plain words)
    var surf = surface() || A.surface;
    var base = ["Course lesson lookup", "Web lookup", "Read this page", "Open a lesson", "Quiz check"];
    if (persona() === "neoco") return base.concat(["Site search", "Your progress"]);
    if (surf === "board") return base.concat(["Draw on the board", "Highlight / laser", "Board summary"]);
    if (surf === "editor") return base.concat(["Review code", "Use in editor"]);
    if (surf === "dsa") return base.concat(["Hints, no spoilers", "Complexity check"]);
    return base.concat(["Lab guide"]);
  }
  function openApp(id) {
    if (A.view === "app" && A.app === id) { A.view = "chat"; draw(); return; }
    A.app = id; A.view = "app"; A.appNote = "";
    if (id === "critique") critSnap();
    if (id === "deep" && !A.deepTopic) A.deepTopic = lastUserQ().replace(/^\/(quiz|eli5|deep|exam)\b[ \t:,-]?[ \t]*/i, "");
    draw();
    var lg = A.el && A.el.querySelector("#asLog"); if (lg) lg.scrollTop = 0;
    var inp = A.el && A.el.querySelector(id === "knowledge" ? "#asKq" : id === "deep" ? "#asDeepIn" : null);
    if (inp && innerWidth >= 700) inp.focus();
  }
  function critSnap() { // what critique will read: the current page/work, named honestly
    try {
      var pg = pageNow("critique my current work");
      A.crit = { title: pg.title || pageName(), kind: pg.kind || "page",
        text: String(pg.text || "").replace(/\s+/g, " ").trim().slice(0, 700) };
    } catch (e) { A.crit = { title: pageName(), kind: "page", text: "" }; }
    return A.crit;
  }
  function searchKnowledge(q) {
    q = String(q || "").trim(); A.kq = q;
    if (!q) { A.appNote = "Type a topic first, then Search."; draw(); return; }
    A.kbusy = true; A.appNote = ""; draw();
    (SL.searchIndex ? SL.searchIndex() : Promise.resolve()).then(function () {
      var L = lib(), top = L && L.findLessons ? L.findLessons(q, "", 6) : [];
      A.kres = top.map(function (f) {
        return { key: f.key, title: f.lesson.title, course: f.course.title,
          path: (f.path && f.path.title) || f.pathSlug || "" };
      });
      A.kbusy = false;
      if (!A.kres.length) A.appNote = "Nothing in the course matches \u201c" + q + "\u201d. Ask with citations will check the web instead.";
      if (A.view === "app") draw();
    }).catch(function () { A.kbusy = false; A.appNote = "Course search did not load. Try again."; if (A.view === "app") draw(); });
  }
  // Ask grounded in the course: same setup as ask(), then the existing RAG
  // path (lookLesson -> passages -> [P#] citation chips, web fallback).
  function askKnowledge(q, opts) {
    opts = opts || {}; q = String(q || "").trim();
    if (A.busy || !q) return;
    if (persona() === "assist" && !surface()) { openPanel("assist"); return; }
    A.view = "chat"; A.slash = opts.deep ? "deep" : null; A.depth = opts.deep ? "deep" : "quick";
    var freshK = agendaFromQuestion(q) || (opts.deep ? agendaNorm({ topic: cleanAgendaTitle(stripStopClause(q)).slice(0, 90) || q.slice(0, 90), items: ["Overview: why it matters", "Core idea, simply", "How it works, step by step", "Worked example", "Deep dive", "Edge cases + failures", "Trade-offs", "Recap"], chapter: 0, phase: "plan" }) : null);
    if (freshK && freshK.stopAt == null && stopAfterIn(q) != null)
      freshK.stopAt = Math.max(1, Math.min(freshK.items.length, stopAfterIn(q)));
    cancelAgendaTimers(); A.agendaRetryN = 0;
    if (freshK && A.agenda && agendaSameLesson(A.agenda, freshK) && !agendaComplete()) {
      agendaCanon(A.agenda); delete A.agenda.checkWait; delete A.agenda.lastCheck; // same lesson: progress survives
      if (freshK.stopAt != null) A.agenda.stopAt = Math.min(freshK.stopAt, A.agenda.items.length); // a stop in the prompt wins
      A.agendaAuto = true; A.agendaSentChapter = A.agenda.chapter; saveAgenda();
    } else if (freshK) { A.agenda = freshK; A.agendaAuto = true; A.agendaSentChapter = A.agenda.chapter; saveAgenda(); }
    else A.agendaSentChapter = null;
    A.topic = A.agenda ? A.agenda.topic : q; A.surface = persona() === "assist" ? surface() : null;
    clearServerPack(packKey()); A.packpop = false; A.look = false;
    var shown = opts.shown || q;
    setMsgs(A.msgs.concat([{ r: "u", t: shown.slice(0, 2000), q: shown !== q ? q.slice(0, 4000) : undefined }]));
    A.selNow = ""; A.sel = "";
    ROUNDS = isAdmin() ? 25 : 10; A.live = null; A.webs = 0; A.round = 0; A.tools = 0;
    A.repaired = false; A.citePs = null; A.memProposals = []; clearPartial();
    A.qid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); A.logicalTurnId = "";
    stepStart(opts.deep ? "Plan: research the course, then teach deep" : "Plan: find course passages, answer with citations");
    A.busy = true; A.note = "Reading the course\u2026"; A.bad = false; draw(true);
    lookLesson(q);
  }
  var CRIT_FOCUS = [
    ["all", "Everything"], ["correct", "Correctness"], ["missing", "Missing parts"],
    ["simple", "Simpler"], ["trade", "Trade-offs"]
  ];
  function runCritique() {
    var f = A.critFocus || "all";
    var focus = { all: "correctness, what is missing, and whether it is simpler than it needs to be",
      correct: "correctness first: every wrong or misleading part, with a small counterexample",
      missing: "what is missing or unhandled (edge cases, failure cases, numbers)",
      simple: "whether it can be simpler: remove or merge parts without losing the idea",
      trade: "the trade-offs: what each choice gains, what it costs, and when it breaks" }[f];
    A.view = "chat";
    ask("Critique my design / current work on this page. Adversarial review for " + focus +
      ". Do not restate or endorse my design: attack the exact weak choices with a concrete failure scenario or counterexample, " +
      "show the numbers where a claim needs estimation, and name what is missing or unhandled" +
      (A.agenda ? " against the lesson agenda (" + agendaLines(A.agenda) + ")" : "") +
      ". Use exactly these headings: Verdict (one blunt line), What breaks first, Missing / unhandled, Numbers that do not add up, " +
      "Next fix (ONE small step I do next), Check (one question for me). If a choice is poor, say so plainly. Do not redo the whole thing for me.",
      "Critique my current work", true);
  }
  function appHead(a) {
    return '<div class="as-app__head">' + ico(a.icon) + "<b>" + E(a.title.split(":")[0]) + "</b>" +
      '<button type="button" class="as-app__back" data-as="chat" aria-label="Back to the chat" title="Back to the chat">' +
      ico("x") + "</button></div>" +
      (A.appNote ? '<p class="as-app__note" role="status">' + E(A.appNote) + "</p>" : "");
  }
  function knowledgeHTML(a) {
    var key = packKey(), ov = key ? packOverride(key) : null, act = key ? activePack(key) : null;
    var rows = (A.kres || []).map(function (r, i) {
      return '<li class="as-app__row"><span><b>' + E(r.title) + "</b><small>" +
        E([r.course, r.path].filter(Boolean).join(" \u00b7 ")) + '</small></span>' +
        '<button type="button" class="as-btn" data-as="kopen" data-i="' + i + '">Open</button></li>';
    }).join("");
    var packs = key ? packsFor(key).map(function (pk) {
      var on = ov === pk.id;
      return '<li class="as-app__row"><span><b>' + E(pk.label) + (KNOW_PACKS[pk.id] ? ' <small class="as-app__tag">knowledge</small>' : "") +
        "</b><small>" + E(pk.sub) + '</small></span>' +
        '<button type="button" class="as-btn' + (on ? " is-on" : "") + '" data-as="apppack" data-id="' + E(pk.id) +
        '" aria-pressed="' + on + '">' + (on ? "On" : "Use") + "</button></li>";
    }).join("") : "";
    return '<div class="as-app">' + appHead(a) +
      '<p class="as-app__sub">Search your course, open a lesson, or ask and get an answer grounded in lesson passages with [P1] citations.</p>' +
      '<div class="as-app__form"><label class="as-sr" for="asKq">Search the course</label>' +
      '<input id="asKq" type="search" placeholder="e.g. load balancer, binary search" value="' + E(A.kq || "") + '" autocomplete="off">' +
      '<button type="button" class="as-btn" data-as="ksearch"' + (A.kbusy ? " disabled" : "") + ">" + (A.kbusy ? "Searching\u2026" : "Search") + "</button></div>" +
      (rows ? '<ul class="as-app__list">' + rows + "</ul>"
            : '<p class="as-app__empty">' + (A.kres ? "No lessons found for that search." : "Lessons you find will show here.") + "</p>") +
      '<button type="button" class="as-btn as-btn--go as-app__wide" data-as="kask"' + (A.busy ? " disabled" : "") +
      ">Ask with citations</button>" +
      '<p class="as-app__lbl">Packs for ' + E(key === "neoco" ? "Neoco AI" : key || "this surface") +
      (act ? " \u00b7 now " + E((packById(act.id) || {}).label || act.id) + (ov ? " (manual)" : " (auto)") : "") + "</p>" +
      (packs ? '<ul class="as-app__list">' + packs + "</ul>" : "") +
      (ov ? '<button type="button" class="as-btn" data-as="apppack" data-id="">Back to Auto pack</button>' : "") +
      "</div>";
  }
  function critiqueHTML(a) {
    var c = A.crit || critSnap(), enough = c.text.length >= 40;
    return '<div class="as-app">' + appHead(a) +
      '<p class="as-app__sub">I read your current work on this page and review it like a teacher: strengths, issues, one next fix.</p>' +
      '<div class="as-app__snap"><b>' + E(c.title) + "</b><small>" + E(c.kind) + "</small>" +
      "<p>" + E(enough ? c.text.slice(0, 420) + (c.text.length > 420 ? "\u2026" : "")
                       : "Nothing readable here yet. Open your code, design or lab work first, then come back.") + "</p></div>" +
      '<p class="as-app__lbl">Focus</p><div class="as-app__chips" role="group" aria-label="Critique focus">' +
      CRIT_FOCUS.map(function (x) {
        var on = (A.critFocus || "all") === x[0];
        return '<button type="button" class="as-chip' + (on ? " is-on" : "") + '" data-as="critfocus" data-id="' + x[0] +
          '" aria-pressed="' + on + '">' + x[1] + "</button>";
      }).join("") + "</div>" +
      '<div class="as-app__acts"><button type="button" class="as-btn" data-as="critrefresh">Re-read page</button>' +
      '<button type="button" class="as-btn as-btn--go" data-as="critrun"' + (A.busy || !enough ? " disabled" : "") +
      ">Critique it</button></div></div>";
  }
  function deepHTML(a) {
    var plan = ["Objectives + the common misconception", "Course research first, cited [P1]\u2026",
      "Small steps, why behind each, one example", "Recap, then one Check question"];
    return '<div class="as-app">' + appHead(a) +
      '<p class="as-app__sub">Deep research mode: I plan first, research the course, then teach in small steps. Nothing is skipped.</p>' +
      '<div class="as-app__form"><label class="as-sr" for="asDeepIn">Topic</label>' +
      '<input id="asDeepIn" type="text" placeholder="Topic to go deep on" value="' + E(A.deepTopic || "") + '" autocomplete="off"></div>' +
      '<ol class="as-app__plan">' + plan.map(function (t, i) {
        return "<li><span>" + (i + 1) + "</span>" + E(t) + "</li>";
      }).join("") + "</ol>" +
      '<div class="as-app__acts"><button type="button" class="as-btn as-btn--go" data-as="deepresearch"' + (A.busy ? " disabled" : "") +
      ">Research + teach deep</button>" +
      '<button type="button" class="as-btn" data-as="deeplesson"' + (A.busy ? " disabled" : "") + ">Deep lesson</button>" +
      '<button type="button" class="as-btn" data-as="deepquiz"' + (A.busy ? " disabled" : "") + ">Quiz me after</button></div></div>";
  }
  function agentHTML(a) {
    var key = packKey(), act = key ? activePack(key) : null, pk = act && packById(act.id);
    var pickM = pick(), mem = memory.lines(A.topic || lastUserQ());
    var steps = (A.steps && A.steps.length ? A.steps : [{ t: "No turn yet \u2014 ask something and the plan shows here.", s: "todo" }])
      .map(function (x) {
        return '<li class="is-' + x.s + '"><span aria-hidden="true"></span>' + E(x.t) +
          '<small>' + (x.s === "run" ? "working" : x.s === "done" ? "done" : x.s === "err" ? "stopped" : "waiting") + "</small></li>";
      }).join("");
    return '<div class="as-app">' + appHead(a) +
      '<p class="as-app__sub">' + E(personaName()) + " on " + E(surface() || A.surface || "the website") +
      " \u00b7 " + (A.busy ? "working now" : "idle") +
      (A.left != null ? " \u00b7 " + A.left + " answers left today" : "") + "</p>" +
      '<dl class="as-app__facts">' +
      "<div><dt>Pack</dt><dd>" + E(pk ? pk.label + " (" + act.src + ")" : "Auto") + "</dd></div>" +
      "<div><dt>Mode</dt><dd>" + E(A.slash ? "/" + A.slash : "teach") + " \u00b7 " + E(A.depth === "deep" ? "deep" : "quick") + "</dd></div>" +
      "<div><dt>Model</dt><dd>" + E(pickM && pickM.model ? pickM.model : "Auto") + "</dd></div>" +
      (A.agenda ? "<div><dt>Lesson</dt><dd>" + E(A.agenda.topic) + " \u00b7 " + agendaDoneCount() + "/" + A.agenda.items.length + " chapters (" + E(A.agenda.phase) + ")</dd></div>" : "") +
      "<div><dt>Memory</dt><dd>" + (memory.off() ? "paused" : mem.length + " note" + (mem.length === 1 ? "" : "s") + " for this topic") + "</dd></div></dl>" +
      '<p class="as-app__lbl">Tools I can call here</p><div class="as-app__chips">' +
      toolsHere().map(function (t) { return '<span class="as-app__tool">' + E(t) + "</span>"; }).join("") + "</div>" +
      '<p class="as-app__lbl">Plan + status</p><ol class="as-app__steps">' + steps + "</ol>" +
      (A.busy ? '<button type="button" class="as-btn as-btn--stop" data-as="appstop" title="Cancel now; a lesson outline stays and can resume">Stop now</button>' : "") +
      "</div>";
  }
  function appHTML() {
    var a = APPS.filter(function (x) { return x.id === A.app; })[0] || APPS[0];
    return a.id === "knowledge" ? knowledgeHTML(a) : a.id === "critique" ? critiqueHTML(a)
      : a.id === "deep" ? deepHTML(a) : agentHTML(a);
  }
  // ---- tool-result caps: one choke point (post) truncates what goes back to the model, with a marker
  //      the model can act on (ask for a narrower part) instead of a silent cut.
  var TOOL_CAPS = { search: 4000, read: 8000, my: 6000, admin: 8000, recall: 6000, web: 6000, fetch: 12000,
    file: 8000, helper: 8000, check: 4000, run: 8000, ws: 24000, repair: 4000, page: 12000, lesson: 9000 };
  function capText(text, cap, what) {
    text = String(text == null ? "" : text);
    if (!cap || text.length <= cap) return text;
    var mark = "\n\u2026 [truncated: " + (what || "result") + " was " + text.length + " characters, capped at " + cap + ". Ask for a narrower part if you need the rest.]";
    return text.slice(0, Math.max(0, cap - mark.length)) + mark;
  }
  function capExtra(extra) { // cap every tool result riding in a follow-up post, by tool
    if (!extra || typeof extra !== "object") return extra;
    var out = Object.assign({}, extra);
    if (out.data && out.data.text != null) {
      var tool = String(out.data.tool || "").split("+")[0];
      out.data = Object.assign({}, out.data, { text: capText(out.data.text, TOOL_CAPS[tool] || 8000, tool || "tool") });
    }
    if (out.web && out.web.text != null) out.web = Object.assign({}, out.web, { text: capText(out.web.text, TOOL_CAPS.web, "web") });
    if (out.recall != null) out.recall = capText(out.recall, TOOL_CAPS.recall, "recall");
    if (Array.isArray(out.repoFiles)) out.repoFiles = out.repoFiles.map(function (f) {
      return Object.assign({}, f, { text: capText(f && f.text, TOOL_CAPS.file, "file " + ((f && f.path) || "")) });
    });
    if (out.lesson && Array.isArray(out.lesson.passages)) {
      var total = 0, ps = out.lesson.passages.map(function (x) {
        var t = capText(x && x.text, 3600, "lesson passage"); total += t.length;
        return Object.assign({}, x, { text: t });
      });
      if (total > TOOL_CAPS.lesson) { var left = TOOL_CAPS.lesson; ps = ps.map(function (x) { var t = capText(x.text, Math.max(0, left), "lesson passage"); left -= t.length; return Object.assign({}, x, { text: t }); }); }
      out.lesson = Object.assign({}, out.lesson, { passages: ps, text: capText(out.lesson.text, 5000, "lesson") });
    }
    return out;
  }

  // ---------------------------------------------------------------- what is on the screen
  function plainEl(el) {
    if (!el) return "";
    var L = lib();
    if (L) return L.plainOf([].slice.call(el.childNodes).filter(function (n) { return n.nodeType === 1 && !n.closest(".as, .as-fab"); }));
    return (el.innerText || el.textContent || "").trim();
  }
  // what is on screen, the way a person reads it: the browser's own layout text (innerText) of every part of the page except
  // the chat. It keeps a gap between things side by side (a name and its badge used to come out as "LeelamyeeMust set
  // password"), keeps button labels, and leaves out what is hidden (a closed menu, an inactive tab)
  function visibleText(el) {
    if (!el) return "";
    var parts = [].slice.call(el.children).filter(function (n) { return !n.matches(".as, .as-fab, .as-pill, .as-cur, script, style, svg"); }).map(function (n) { return n.innerText || ""; });
    return parts.join("\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  function inputsOf(el) { // what the learner typed (innerText leaves form values out): textareas in full,
    // plus labelled inputs/selects (e.g. HLD capacity DAU/QPS) so numbers survive controls truncation
    var areas = [].slice.call(el.querySelectorAll("textarea")).filter(function (t) { return t.value.trim() && !t.closest(".as"); })
      .map(function (t) { return "Typed in " + (t.getAttribute("aria-label") || t.id || "a box") + ":\n" + t.value.slice(0, 4000); });
    var fields = [].slice.call(el.querySelectorAll("input, select")).filter(function (t) {
      return t.value && String(t.value).trim() && !t.closest(".as") && !/^(password|hidden|checkbox|radio|file)$/.test(t.type || "");
    }).slice(0, 60).map(function (t) {
      var lab = t.getAttribute("aria-label") || t.getAttribute("data-path") || t.name || t.id || "field";
      return lab + " = " + String(t.value).slice(0, 220);
    });
    return areas.concat(fields.length ? ["Filled fields:\n" + fields.join("\n")] : []).join("\n\n");
  }
  function lessonNow() {
    var h = decodeURIComponent((location.hash || "").replace(/^#\/?/, "")).split("?")[0];
    return SL.byKey && SL.byKey[h] ? SL.byKey[h] : null;
  }
  // a long lesson: its outline, the part on screen and the part that matches the question
  function lessonText(f, q) {
    var prose = document.querySelector("#readerInner .prose") || document.getElementById("readerInner");
    var all = plainEl(prose);
    if (all.length <= 13000) return all;
    var L = lib(), html = f.lesson.html || "", outline = [].slice.call(prose.querySelectorAll(":scope > h2")).map(function (h) { return "- " + h.textContent.trim(); }).join("\n");
    var seen = "", hs = [].slice.call(prose.querySelectorAll(":scope > h2")), cur = null;
    hs.forEach(function (h) { if (h.getBoundingClientRect().top < innerHeight * 0.4) cur = h; });
    if (cur) { var part = [cur]; for (var n = cur.nextElementSibling; n && n.tagName !== "H2"; n = n.nextElementSibling) part.push(n); seen = L ? L.plainOf(part) : ""; }
    var best = L && html && q ? L.bestSection(html, q) : null;
    return "Outline of the lesson:\n" + outline + "\n\nThe part on screen" + (cur ? " (" + cur.textContent.trim() + ")" : "") + ":\n" + (seen || all.slice(0, 5000)).slice(0, 6000) +
      (best && best.text && best.h !== (cur && cur.textContent.trim()) ? "\n\nThe part that matches the question (" + (best.h || "start") + "):\n" + best.text.slice(0, 5000) : "");
  }
  function provider() {
    providers = providers.filter(function (p) { return p.el && p.el.isConnected; });
    return providers[providers.length - 1] || null;
  }
  function pageNow(q) {
    var p = provider();
    if (p) { var t = ""; try { t = p.text(); } catch (e) { t = ""; } return { kind: p.kind, title: p.title || document.title, route: location.hash || "#/", text: t, p: p }; }
    var f = lessonNow();
    if (f) return { kind: "lesson", title: f.lesson.title + " (course " + f.course.title + ", " + f.path.title + ")", route: location.hash, text: lessonText(f, q) };
    var main = overlay() || document.getElementById("readerInner") || document.querySelector("main") || document.body;
    var kind = /^#\/(sql-lab)/.test(location.hash) ? "sql-lab" : /^#\/hld-lab/.test(location.hash) ? "hld-lab" : /^#\/(lab|labx-lab)\/?$/.test(location.hash) ? "lab-list" : "page";
    var text = visibleText(main) || plainEl(main), typed = inputsOf(main);
    // the HLD lab's board is a drawing: say what is on it (boxes, places, arrows), first, so it is never cut off
    var drawn = kind === "hld-lab" && SL.hldLab && SL.hldLab.board ? SL.hldLab.board.describe() : "";
    if (drawn) text = drawn.slice(0, 3000) + "\n\n" + text;
    return { kind: kind, title: document.title.replace(/ \u00b7 (Study Lab|High Level Design Lab)$/, ""), route: location.hash || "#/", text: (text.slice(0, 11000) + (typed ? "\n\n" + typed : "")).slice(0, 14000) };
  }
  function pageName() {
    var p = provider(); if (p) return p.title || "this page";
    var f = lessonNow(); if (f) return f.lesson.title;
    return document.title.replace(/ \u00b7 (Study Lab|High Level Design Lab)$/, "") || "this page";
  }
  // every learning path with its courses, and the labs, so the assistant knows what the site has
  var siteMap = null;
  function site() {
    if (siteMap) return siteMap;
    var by = {}, order = [];
    (SL.flat || []).forEach(function (f) {
      if (SL.account && SL.account.pathOff && SL.account.pathOff(f.pathSlug)) return;
      var k = f.path.title || f.pathSlug; if (!by[k]) { by[k] = []; order.push(k); }
      if (by[k].indexOf(f.course.title) < 0) by[k].push(f.course.title);
    });
    var s = "Labs and tools: Linux Lab by LabX (#/labx-lab, real Linux terminal challenges), DevOps Lab (#/lab, 300 bash problems), SQL Lab (#/sql-lab), HLD lab (#/hld-lab, system design), DSA-31 Sheet (#/sheet), code editor (#/code), notes (#/notes).\n";
    order.forEach(function (k) { s += k + ": " + by[k].join("; ") + "\n"; });
    siteMap = s.slice(0, 5000);
    return siteMap;
  }

  // ---------------------------------------------------------------- the page's controls, the pointer, the steps
  // What the AI can act on: boxes, choices, buttons, links and headings on the screen, numbered (#1, #2...). Each number
  // keeps a CSS selector (id, data-path, name, aria-label...) so it still finds the element after the page redraws.
  var REFS = {};
  function cssq(v) { return window.CSS && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\]/g, "\\$&"); }
  function selOf(el) {
    if (el.id) return "#" + cssq(el.id);
    var at = ["data-path", "name", "data-act", "data-coldesc", "data-f", "data-x", "aria-label", "placeholder", "data-tab", "data-sw", "data-v"];
    for (var i = 0; i < at.length; i++) {
      var v = el.getAttribute(at[i]); if (!v) continue;
      var q = el.tagName.toLowerCase() + "[" + at[i] + '="' + String(v).replace(/"/g, '\\"') + '"]';
      try { if (document.querySelectorAll(q).length === 1) return q; } catch (e) { /* a strange value */ }
    }
    return "";
  }
  function labelOf(el) {
    var tx = function (n) { return n ? (n.innerText || n.textContent || "") : ""; }; // innerText keeps a gap between a name and its badge
    var t = el.getAttribute("aria-label") || (el.labels && el.labels[0] && tx(el.labels[0])) || el.getAttribute("placeholder") || el.getAttribute("title") || "";
    if (!t && /^(BUTTON|A|H1|H2|H3|SUMMARY)$/.test(el.tagName)) t = tx(el);
    if (!t) { var h = el.closest("section, fieldset, details, .hl-step, .adm-f, label"); var hh = h && h.querySelector("legend, h2, h3, h4, summary, .adm-f__l"); if (hh) t = tx(hh); }
    return String(t || "").replace(/\s+/g, " ").trim().slice(0, 90);
  }
  // the full-screen labs (HLD lab .hl, SQL Lab .sq) sit on top of the page: they are the page then
  function overlay() { return document.querySelector("body > .hl, body > .sq"); }
  function scopeEl() { var p = provider(); return (p && p.el) || overlay() || document.getElementById("readerInner") || document.querySelector("main") || document.body; }
  var CTRL_Q = "textarea, input, select, button, a[href], h1, h2, h3, summary, [contenteditable=\"true\"]";
  var norm = function (t) { return String(t || "").replace(/\s+/g, " ").trim().toLowerCase(); };
  function controls() {
    REFS = {};
    var root = scopeEl(), n = 0, out = [];
    [].forEach.call(root.querySelectorAll(CTRL_Q), function (el) {
      if (n >= 140 || el.closest(".as, .as-pill, .as-fab, .as-cur, .as-runbar") || !el.getClientRects().length) return;
      var tag = el.tagName.toLowerCase(), type = (el.getAttribute("type") || "").toLowerCase();
      if (tag === "input" && /^(hidden|file|submit|image)$/.test(type)) return;
      var lab = labelOf(el); if (!lab && !/^(textarea|input|select)$/.test(tag)) return;
      n++; REFS[n] = { sel: selOf(el), el: el, tag: el.tagName, lab: lab }; // tag + label find it again after a redraw
      var kind = tag === "input" ? (type === "checkbox" || type === "radio" ? type : "box") : tag === "textarea" || el.isContentEditable ? "textarea" : tag === "a" ? "link" : /^h\d$/.test(tag) ? "heading" : tag;
      var val = tag === "select" ? " chosen: \"" + ((el.options[el.selectedIndex] || {}).text || "") + "\" options: " + [].map.call(el.options, function (o) { return o.text; }).slice(0, 12).join(" / ")
        : kind === "checkbox" || kind === "radio" ? (el.checked ? " (on)" : " (off)")
        : /textarea|box/.test(kind) ? " value: " + (String(el.isContentEditable ? el.textContent : el.value).trim() ? JSON.stringify(String(el.isContentEditable ? el.textContent : el.value).slice(0, 220)) : "(empty)") : "";
      out.push("#" + n + " " + kind + ' "' + lab + '"' + val + (el.disabled ? " (disabled)" : "") + (el.closest("details:not([open])") ? " (inside the closed \"" + labelOf(el.closest("details").querySelector("summary") || el) + "\")" : ""));
    });
    // whole lines only, at most about 7,000 characters, and say what was left out (the server cuts at 7,000)
    var text = "", left = 0;
    out.forEach(function (l) { if (left || text.length + l.length + 1 > 6850) left++; else text += (text ? "\n" : "") + l; });
    return left ? text + "\n(" + left + " more controls not listed: scroll to them, then [[look]] again)" : text;
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function pace() { var v = prefs().pace; return /^(step|slow|normal|fast)$/.test(v) ? v : "normal"; }
  function pf() { return { step: 1.6, slow: 2.2, normal: 1, fast: 0.4 }[pace()]; } // how much longer each pause is
  var reduce = function () { return window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches; };
  function setPace(v) { if (/^(step|slow|normal|fast)$/.test(v)) save(function (o) { o.p = Object.assign({}, o.p, { pace: v }); }); }
  // Controls of a run (the buttons under the explanation): pause, skip this step's explanation, stop, next (step by step)
  var RC = { paused: false, skip: false, stop: false, next: false };
  // a pause that obeys Pause (the clock stops), Skip and Stop
  function rwait(ms) { return new Promise(function (res) { var t = 0; (function tick() { if (RC.stop || RC.skip || t >= ms) return res(); if (!RC.paused) t += 80; setTimeout(tick, 80); })(); }); }
  function pw(ms) { return rwait(reduce() ? Math.min(ms, 120) : ms * pf()); }
  function label(a) { return a.do === "fill" ? "Typing the answer" : a.do === "click" ? "Pressing it" : a.do === "run" ? "Running " + (a.cmd || "") : a.do === "check" ? "Ticking it" : a.do === "choose" ? "Choosing " + (a.option || "") : "Look here"; }

  // ---- the explanation goes in the chat, one short line at a time (the page keeps only the pointer and a glow)
  function pieces(a) { // the caption and the explanation, cut into short lines
    var out = []; if (a.say) out.push(String(a.say).trim());
    String(a.why || "").replace(/\r/g, "").replace(/```[^\n]*\n?/g, "").split(/\n+/).forEach(function (par) {
      par = par.replace(/^\s*([-*]|\d+[.)])\s+/, "").replace(/\*\*|__/g, "").trim(); if (!par) return;
      var sents = par.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) || [par], cur = "";
      sents.forEach(function (x) { x = x.trim(); if (!x) return; if (cur && (cur + " " + x).length > 120) { out.push(cur); cur = x; } else cur = cur ? cur + " " + x : x; });
      if (cur) out.push(cur);
    });
    var norms = out.map(normText);
    return out.filter(function (x, i) {
      if (!norms[i]) return false;
      if (norms.indexOf(norms[i]) !== i) return false; // exact repeat
      // caption repeated inside a longer line (or the reverse): keep only the longer
      return !norms.some(function (n, k) { return k !== i && norms[i].length >= 12 && n.length > norms[i].length && n.indexOf(norms[i]) >= 0; });
    }).slice(0, 14);
  }
  function lineHTML(t, k, fresh) { return '<p class="as-line' + (fresh ? " is-in" : "") + '" data-k="' + k + '"><i aria-hidden="true"></i><span>' + E(t).replace(/`([^`]+)`/g, "<code>$1</code>") + "</span></p>"; }
  function liveHTML(lines, running) {
    var clean = (lines || []).map(function (l) { return { t: stripMarkers(l && l.t), k: l && l.k }; }).filter(function (l) { return l.t; });
    return '<div class="as-live' + (running ? " is-running" : "") + '"><p class="as-live__h">' + SPARK + (running ? "Showing you on the page" : "What I showed you") + "</p><div class=\"as-live__l\">" + clean.map(function (l) { return lineHTML(l.t, l.k); }).join("") + "</div>" +
      (running ? '<div class="as-live__bar">' + liveControls() + "</div>" : "") + "</div>";
  }
  function liveAdd(t, k) { // a new line fades in
    if (!A.live) return;
    t = stripMarkers(String(t == null ? "" : t)); if (!t) return;
    var nt = normText(t);
    if (A.live.lines.some(function (l) { var nl = normText(l.t); return nl === nt || (nt.length >= 12 && nl.indexOf(nt) >= 0); })) return; // caption already shown
    A.live.lines.push({ t: t, k: k });
    var box = A.el && A.el.querySelector(".as-live.is-running .as-live__l");
    if (!box) { draw(true); return; }
    box.insertAdjacentHTML("beforeend", lineHTML(t, k, true));
    var lg = A.el.querySelector("#asLog"); if (lg) lg.scrollTop = lg.scrollHeight;
  }
  function liveBar(extra) { var b = A.el && A.el.querySelector(".as-live.is-running .as-live__bar"); if (b) b.innerHTML = extra; }
  function liveControls() { // Pause holds the showing (resumable); Stop ends the showing now
    return '<button type="button" class="as-lb" data-as="lpause" aria-pressed="' + !!RC.paused + '" title="Hold the showing here; Resume showing continues it">' + (RC.paused ? "Resume showing" : "Pause showing") + '</button>' +
      '<button type="button" class="as-lb" data-as="lskip" title="Skip this step\u2019s explanation">Skip step</button>' +
      '<button type="button" class="as-lb as-lb--stop" data-as="lstop" title="End the showing now">Stop showing</button>';
  }
  // step by step: after a step's lines, wait for Next
  function waitNext() {
    return new Promise(function (res) {
      liveBar('<button type="button" class="as-lb as-lb--stop" data-as="lstop" title="End the showing now">Stop showing</button><button type="button" class="as-lb as-lb--go" data-as="lnext">Next step</button>');
      (function tick() { if (RC.stop || RC.next || RC.skip) { RC.next = false; liveBar(liveControls()); return res(); } setTimeout(tick, 100); })();
      var nb = A.el && A.el.querySelector('[data-as="lnext"]'); if (nb) nb.focus({ preventScroll: true });
    });
  }

  // ---- the pointer: a small arrow that glides to the thing; the thing gets a soft glow while it is explained
  var cur = null, curT = 0, glowEl = null;
  function cursor() {
    if (cur && !cur.isConnected) document.body.appendChild(cur); // the page replaced everything: put the arrow back
    if (cur) return cur;
    cur = document.createElement("div"); cur.className = "as-cur"; cur.setAttribute("aria-hidden", "true");
    cur.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 2.5 19 13l-6.6 1.3L16 21l-2.7 1.2-3.5-6.8L4 20z"/></svg>';
    cur.style.left = innerWidth / 2 + "px"; cur.style.top = innerHeight / 2 + "px";
    document.body.appendChild(cur); return cur;
  }
  function unglow() { if (glowEl) { glowEl.classList.remove("as-glow"); glowEl = null; } }
  function place(el) {
    if (!cur || !el || !el.isConnected) return;
    var r = el.getBoundingClientRect();
    cur.style.left = Math.round(Math.max(4, Math.min(innerWidth - 20, r.left + Math.min(r.width / 2, 48)))) + "px"; cur.style.top = Math.round(Math.max(4, Math.min(innerHeight - 20, r.top + Math.min(r.height / 2, 18)))) + "px";
  }
  // the arrow stays on the thing while the page or a panel scrolls, or the window changes size
  window.addEventListener("scroll", function () { if (glowEl) place(glowEl); }, true);
  window.addEventListener("resize", function () { if (glowEl) place(glowEl); });
  function settle(el) { // until a smooth scroll or a late layout change stops moving it (at most 1.2 s)
    return new Promise(function (res) {
      var last = "", same = 0, t0 = Date.now();
      (function tick() {
        var r = el.getBoundingClientRect(), k = Math.round(r.top) + ":" + Math.round(r.left);
        same = k === last ? same + 1 : 0; last = k;
        if (same >= 3 || Date.now() - t0 > 1200 || RC.stop) return res();
        requestAnimationFrame(tick);
      })();
    });
  }
  function moveTo(el) {
    var c = cursor(); clearTimeout(curT); unglow(); c.classList.add("is-on"); c.style.setProperty("--as-move", ({ step: "0.8s", slow: "0.9s", normal: "0.45s", fast: "0.25s" })[pace()]);
    var phone = innerWidth < 700, mini = A.el && A.el.classList.contains("is-mini");
    try { if (mini) el.style.scrollMarginTop = "14vh"; el.scrollIntoView({ block: mini ? "start" : "center", behavior: reduce() ? "auto" : "smooth" }); } catch (e) { el.scrollIntoView(); }
    return pw(200).then(function () { return settle(el); }).then(function () {
      if (mini) el.style.scrollMarginTop = "";
      place(el);
      el.classList.add("as-glow"); glowEl = el;
      return pw(420);
    });
  }
  function hideCursor() { clearTimeout(curT); curT = setTimeout(function () { if (cur) cur.classList.remove("is-on"); unglow(); }, 1600); }
  function setVal(el, v) { // through the native setter, so pages that watch input events save it
    if (el.isContentEditable) { el.textContent = v; }
    else { var pr = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype; var d = Object.getOwnPropertyDescriptor(pr, "value"); if (d && d.set) d.set.call(el, v); else el.value = v; }
    el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function typeInto(el, text, append) {
    var base = append ? (el.isContentEditable ? el.textContent : el.value) + (/\S$/.test(el.value || "") ? "\n" : "") : "", full = base + text;
    try { el.focus({ preventScroll: true }); } catch (e) { /* not focusable */ }
    if (reduce() || pace() === "fast" && text.length > 400) { setVal(el, full); return wait(120); }
    // typed so you can read along: about 40 letters a second slow, 100 normal, 300 fast, at most 12 s per box
    var cps = { step: 40, slow: 40, normal: 100, fast: 300 }[pace()], ms = Math.max(300, Math.min(12000, text.length / cps * 1000)), ticks = Math.max(4, Math.round(ms / 40)), k = 0;
    return new Promise(function (res) { (function tick() { k++; setVal(el, base + text.slice(0, Math.ceil(text.length * k / ticks))); if (k < ticks) setTimeout(tick, 40); else res(); })(); });
  }
  var DELETE = /\bdelete\b/i; // the one button it asks about first (the owner's wish)
  function shown(el) { return !!el.getClientRects().length && !el.closest("details:not([open])"); }
  function byLabel(tag, lab, loose) {
    var want = norm(lab); if (!want) return null;
    var list = [].filter.call(scopeEl().querySelectorAll(CTRL_Q), function (el) { return (!tag || el.tagName === tag) && !el.closest(".as, .as-pill, .as-fab, .as-cur, .as-runbar"); });
    var hit = list.filter(function (el) { return norm(labelOf(el)) === want; });
    if (!hit.length && loose) hit = list.filter(function (el) { return norm(labelOf(el)).indexOf(want) >= 0; });
    return hit.filter(shown)[0] || hit[0] || null;
  }
  function reveal(el) { // open the closed sections it sits in, so it can be seen
    for (var d = el.closest("details:not([open])"); d; d = d.parentElement && d.parentElement.closest("details:not([open])")) d.open = true;
  }
  function resolve(a) {
    var r = REFS[a.ref] || {};
    if (a.lab && r.lab && (norm(a.lab) !== norm(r.lab) || a.tag !== r.tag)) r = {}; // renumbered since (Replay): the number is now something else
    var el = null, sel = a.sel || r.sel, lab = a.lab || r.lab;
    if (sel) { try { el = document.querySelector(sel); } catch (e) { el = null; } }
    if (!el && r.el && r.el.isConnected) el = r.el;
    if (!el && lab) el = byLabel(a.tag || r.tag, lab, false); // the page redrew it: the same kind of control with the same words
    if (!el && a.label) el = byLabel("", a.label, true);      // the AI named it by its visible words
    if (el) reveal(el);
    return el && el.getClientRects().length ? el : null;
  }
  function missName(a) { var r = REFS[a.ref] || {}, lab = a.lab || r.lab || a.label; return (a.ref ? "#" + a.ref : "a step") + (lab ? " \u201c" + lab + "\u201d" : ""); }
  // the steps of an answer, one after the other, with the pointer; -> a short summary, and whether the AI wants another look
  function runActs(acts, cont, mi) {
    if (!acts || !acts.length) return Promise.resolve();
    var phone = innerWidth < 700;
    // the chat must stay in view while it works: docked at the side (laptop) or a short sheet at the bottom (phone)
    if (A.open && phone) A.mini = true; else if (A.open && full()) { A.dock = true; }
    if (A.open) drawHead();
    RC.paused = false; RC.skip = false; RC.stop = false; RC.next = false;
    var did = { fill: 0, click: 0, point: 0, run: 0, draw: 0, miss: 0, missed: [] }, again = false, p = provider(), stopped = false, rid = A.runId = (A.runId || 0) + 1; // a newer run stops this one
    A.live = { lines: [], mi: mi, k: 0 }; if (A.open) draw(true);
    var chain = Promise.resolve(), list = acts.slice(0, 40).filter(function (a) {
      if (a && a.do === "pace") { setPace(a.to); return false; }
      if (persona() === "neoco" && a && (a.do === "draw" || a.do === "run")) return false; // Neoco: page actions only, no board, no terminal
      return true;
    });
    list.forEach(function (a) {
      chain = chain.then(function () {
        if (rid !== A.runId || RC.stop) stopped = true;
        if (stopped || !a || typeof a !== "object") return;
        if (a.do === "next") { again = true; return; }
        RC.skip = false;
        return one(a).then(function () { unglow(); if (RC.skip) RC.skip = false; });
      });
    });
    // one step: pointer + glow, the explanation line by line in the chat, then the action itself
    function one(a) {
      var ln = pieces(a), el = null, k = ++A.live.k;
      if (a.do === "run" || a.do === "open" || a.do === "draw") return explain(ln, k).then(function () { return act(a, null); });
      el = resolve(a);
      if (!el) { did.miss++; did.missed.push(missName(a)); liveAdd("I could not find " + missName(a) + " on the page.", k); return Promise.resolve(); }
      return moveTo(el).then(function () { return explain(ln, k); }).then(function () { return act(a, el); });
    }
    function explain(ln, k) {
      if (!ln.length) return Promise.resolve();
      var q = Promise.resolve();
      ln.forEach(function (t) {
        q = q.then(function () {
          if (RC.stop || RC.skip || rid !== A.runId) return;
          liveAdd(t, k);
          return pace() === "fast" ? wait(260) : rwait(reduce() ? 200 : (800 + t.length * 26) * pf());
        });
      });
      return q.then(function () { if (!RC.stop && prefs().pace === "step" && rid === A.runId) return waitNext(); });
    }
    function act(a, el) {
      if (RC.stop) return Promise.resolve();
      if (a.do === "draw") { // the HLD lab board: boxes and arrows drawn straight onto it (hld-lab.js SL.hldLab.board)
        var bd = SL.hldLab && SL.hldLab.board ? SL.hldLab.board.draw(a) : { ok: false, text: "There is no drawing board on this page." };
        if (bd.ok) did.draw++; else did.miss++, did.missed.push("the board");
        liveAdd(bd.text.charAt(0).toUpperCase() + bd.text.slice(1), A.live ? A.live.k : 0);
        if (bd.missing && bd.missing.length) again = true; // an arrow named a box that is not there: look again and fix it
        return pw(900);
      }
      if (a.do === "run") { if (p && p.run && a.cmd) { did.run++; p.run(String(a.cmd)); return pw(1600); } return Promise.resolve(); }
      if (a.do === "open") { if (a.to) return findOpen(String(a.to)).then(function (o) { if (o) { goTo(o); did.click++; } return pw(1500); }); return Promise.resolve(); }
      if (a.do === "fill" && !el.disabled && !el.readOnly) { did.fill++; return typeInto(el, String(a.text == null ? "" : a.text), !!a.append).then(function () { return pw(500); }); }
      if (a.do === "check") { did.fill++; if (el.checked !== (a.on !== false)) el.click(); return pw(400); }
      if (a.do === "choose" && el.tagName === "SELECT") { var o = [].filter.call(el.options, function (x) { return x.text.trim().toLowerCase() === String(a.option || "").trim().toLowerCase() || x.value === a.option; })[0]; if (o) { did.fill++; setVal(el, o.value); } return pw(400); }
      if (a.do === "click") {
        if (DELETE.test((el.textContent || "") + " " + (el.getAttribute("aria-label") || "") + " " + (el.getAttribute("title") || "")) && !confirm(personaName() + " wants to press \u201c" + labelOf(el) + "\u201d. Delete it?")) return Promise.resolve();
        did.click++; el.click(); return pw(700);
      }
      if (a.do === "point") { did.point++; return pw(500); }
      return pw(300);
    }
    return chain.then(function () {
      unglow(); hideCursor();
      if (rid !== A.runId) return; // replaced by a newer run
      stopped = stopped || RC.stop;
      // the lines stay in the chat with the answer
      var lv = A.live; A.live = null; A.mini = false; RC.stop = false; RC.paused = false;
      if (lv && lv.lines.length && lv.mi != null && A.msgs[lv.mi]) { var l2 = A.msgs.slice(); l2[lv.mi] = Object.assign({}, l2[lv.mi], { lines: lv.lines }); setMsgs(l2); }
      if (A.open) { drawHead(); draw(true); }
      var sum = [did.fill ? "filled " + did.fill + (did.fill === 1 ? " box" : " boxes") : "", did.click ? "pressed " + did.click : "", did.point ? "pointed at " + did.point : "", did.draw ? "drew on the board " + did.draw + (did.draw === 1 ? " time" : " times") : "", did.run ? "ran " + did.run + " command" + (did.run === 1 ? "" : "s") : "", did.miss ? did.miss + " not found" : ""].filter(Boolean).join(", ") || "nothing to do";
      var lost = did.missed.length ? " Not found: " + did.missed.slice(0, 6).join(", ") + " (the page changed, or it is not on this page). Use the numbers in the new <page_controls> below, or \"label\" with the exact words." : "";
      if (!stopped && (again || did.miss) && cont && (A.round || 0) < ROUNDS) { A.round = (A.round || 0) + 1; return wait(500).then(function () { cont("The site did your steps (" + sum + ")." + lost + " Here is the page now; continue from where you are."); }); }
      return sum;
    });
  }
  function parseActs(text) {
    var m = /```\s*actions[^\n]*\n([\s\S]*?)```/i.exec(text); if (!m) return null;
    var list = null; try { list = JSON.parse(m[1].trim()); } catch (e) { list = null; }
    if (list && !Array.isArray(list)) list = list.steps || [list];
    if (Array.isArray(list)) list.forEach(function (a) { var r = a && REFS[a.ref]; if (r) { if (r.sel) a.sel = r.sel; a.tag = r.tag; a.lab = r.lab; } }); // so Replay still finds them after a redraw
    return { text: text.replace(m[0], "").trim(), acts: list || [] };
  }

  // ---------------------------------------------------------------- talking to the server
  function why(j) {
    if (j.error === "assist_scope") return "AI Assist works in the code editor, DSA sheet and labs. Ask Neoco AI about the rest of the website.";
    if (j.error === "credits") return "AI is temporarily unavailable \u2014 the model credits are exhausted and the admin has been notified. Try again later.";
    if (j.error === "unavailable") return "AI is temporarily unavailable. Try again in a moment.";
    if (j.error === "not-configured" || /GEMINI_API_KEY|api[_ ]?key (is )?(missing|invalid|not)/i.test(String(j.error || j.detail || ""))) return "AI is not connected yet \u2014 the Gemini key is not set up on the server. Site owner: add GEMINI_API_KEY as a Cloudflare Pages secret, then redeploy.";
    if (j._status === 429) return "You have used today\u2019s " + (j.limit || "") + " AI answers. They come back tomorrow (the admin can raise the limit).";
    if (j._status === 403) return "The admin turned AI off for your account.";
    if (j._status === 401) return "Your login has ended. Reload the page and log in again.";
    if (j._status === 503) return "The AI is busy right now. Try again in a moment.";
    if (j._status === 413) return "That was too long to send. Ask about a smaller part.";
    if (j.detail === "TimeoutError" || j._status === 504) return "The answer took too long. Try again, or ask for a shorter answer (a lower effort is faster).";
    if (j._status === 502 && j.error && /\s/.test(j.error)) return stripMarkers(j.error); // a streamed answer that stopped: the server's own words, never its markers
    if (j._status === 502) return "The AI did not answer (" + (j.detail || "model error") + "). Try again in a moment.";
    return "The AI did not answer. Check your connection and try again.";
  }
  // [[recall: words]]: the AI looks through the saved chats (all of them, and the older part of this one) and asks again
  function recallText(q) {
    var ws = wordsOf(q).filter(function (w) { return w.length > 2; }); if (!ws.length) return "";
    var v = JSON.parse(JSON.stringify(st())), all = sessionsOf(v), curId = activeId(v), hits = [];
    all.forEach(function (x) {
      var c = x.c || [], to = x.id === curId ? Math.max(0, c.length - 30) : c.length; // the last 30 messages of this chat are already sent
      for (var i = 0; i < to; i++) {
        var m = c[i]; if (!m || m.h || !m.t || (m.r === "a" && isWelcomeTemplate(m.t))) continue;
        var low = String(m.t).toLowerCase(), sc = 0; ws.forEach(function (w) { if (low.indexOf(w) >= 0) sc++; });
        if (sc) hits.push({ x: x, i: i, sc: sc + (x.u || 0) / 1e14 });
      }
    });
    hits.sort(function (a, b) { return b.sc - a.sc; });
    var out = "", used = {};
    hits.slice(0, 8).forEach(function (h) {
      if (used[h.x.id + ":" + h.i]) return;
      var c = h.x.c, from = Math.max(0, h.i - (c[h.i].r === "a" ? 1 : 0)), to = Math.min(c.length - 1, h.i + (c[h.i].r === "u" ? 1 : 0)), seg = "";
      for (var k = from; k <= to; k++) { used[h.x.id + ":" + k] = 1; if (c[k] && c[k].t && !c[k].h && !(c[k].r === "a" && isWelcomeTemplate(c[k].t))) seg += (c[k].r === "u" ? "User: " : "AI: ") + (c[k].r === "a" ? stripMarkers(c[k].t) : String(c[k].t)).slice(0, 1500) + "\n"; }
      out += '[chat "' + h.x.t + '", ' + new Date(h.x.u).toLocaleDateString() + "]\n" + seg + "\n";
    });
    return (out || "(nothing found in the earlier chats)").slice(0, 8000);
  }
  var ROUNDS = 10; // how many steps one question may take (25 for the admin, below) (looking at pages, lookups, actions); Stop ends it at any time
  function follow(q, keepLook) { // after [[look]] or the AI's actions: the page, asked again. The site's note (q) is not a chat
    A.look = true;                 // message: it goes as mode neoco_page/assist_page, so the user's own last message stays their question
    A.busy = true; A.note = "Looking at the page\u2026"; A.bad = false; if (A.open) draw(true);
    post(modeFor("page"), q).then(function (j) { answered(j, modeFor("")); }, function () { fail({ _status: 0 }); });
  }
  function history() { // a button's full request, not its short label; newest first under a total budget, oldest dropped
    var out = A.msgs.filter(function (m) { return !m.e && !m.h && m.t && !(m.r === "a" && isWelcomeTemplate(m.t)); }).slice(-30).map(function (m) { return { role: m.r === "u" ? "user" : "assistant", text: (m.r === "u" ? (m.q || m.t) : stripMarkers(m.t)).slice(0, 6000) }; });
    var total = out.reduce(function (n, m) { return n + m.text.length; }, 0);
    while (out.length > 1 && total > 36000) total -= out.shift().text.length;
    return out;
  }
  // ---- conversation summarisation, extractive and local (Dec 2026): when a chat outgrows the history budget
  //      (36,000 letters or 30 messages) the oldest turns are no longer sent in full. Instead a short summary of
  //      them goes with the request as summary (the server puts it in <earlier_chat>) and the newest turns go in
  //      full as history. The summary sent at once is built here from the words already in the chat - goals and
  //      questions, conclusions, decisions and facts - so the request never waits and never fails for want of a
  //      summary; a better model summary is then fetched in the background (upgradeSummary) for later requests.
  //      It is kept on the chat (sum) so the panel can show where it starts.
  var SUM_BUDGET = 36000, SUM_KEEP = 24000, SUM_MAX = 4000;
  function sumPlain(t) { // an answer without its markup, tool tags or code, as plain sentences
    return stripMarkers(String(t || "").replace(/```[\s\S]*?```/g, " ")).replace(/\[\[[\s\S]*?\]\]/g, " ")
      .replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
  }
  function sumSentences(t) {
    var s = sumPlain(t).match(/[^.!?\n]+[.!?]+|[^.!?\n]+$/g) || [];
    return s.map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 12; });
  }
  function sumCut(t, n) { t = String(t || "").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "\u2026" : t; }
  var SUM_FACT = /\b(decided|decision|remember|prefer|preference|goal|must|always|never|chosen|choose|plan|deadline|exam|interview|weak|strong|confused|struggling|using|use|avoid)\b/i;
  // the extractive summary of some turns ([{ role, text }]), capped at SUM_MAX letters. prior is an older summary
  // whose turns have already left the chat (the 40-message cap); its lines are kept first.
  function summariseTurns(turns, prior) {
    var lines = [], seen = {};
    function add(line) {
      line = sumCut(line, 280);
      var k = line.toLowerCase().replace(/[^a-z0-9 ]/g, "").slice(0, 90);
      if (!line || seen[k]) return;
      seen[k] = 1; lines.push(line);
    }
    String(prior || "").split("\n").forEach(function (l) { if (l.trim()) add(l.replace(/^\s*-\s*/, "")); });
    (turns || []).forEach(function (m) {
      var sents = sumSentences(m.text);
      if (!sents.length) return;
      if (m.role === "user") add("Asked: " + sumCut(sents[0], 200));
      else {
        add("Answered: " + sumCut(sents[0], 220));
        var last = sents[sents.length - 1];
        if (sents.length > 2 && last !== sents[0]) add("Conclusion: " + sumCut(last, 200));
      }
      var fact = sents.filter(function (s) { return SUM_FACT.test(s) && s !== sents[0]; })[0];
      if (fact) add((m.role === "user" ? "Decided or noted: " : "Fact: ") + sumCut(fact, 200));
    });
    var out = lines.map(function (l) { return "- " + l; }).join("\n");
    if (out.length > SUM_MAX) { // keep the earliest goals and the newest conclusions, drop the middle
      var head = [], tail = [], used = 0, i;
      for (i = 0; i < lines.length && used + lines[i].length + 3 <= SUM_MAX * 0.4; i++) { head.push(lines[i]); used += lines[i].length + 3; }
      used = 0;
      for (i = lines.length - 1; i >= head.length && used + lines[i].length + 3 <= SUM_MAX * 0.55; i--) { tail.unshift(lines[i]); used += lines[i].length + 3; }
      out = head.concat(["- \u2026"], tail).map(function (l) { return l === "- \u2026" ? l : "- " + l; }).join("\n").slice(0, SUM_MAX);
    }
    return out;
  }
  function sumKey(m) { return m ? String(m.r || "") + ":" + String(m.t || "").slice(0, 80) + ":" + String(m.t || "").length : ""; }
  // pure core of historyPlan, so it can be tested without the panel: mapped is [{ role, text, m }] oldest first.
  // Under budget everything goes as history and no summary is sent. Over budget the newest turns (at least the
  // last 8, at most 30, about SUM_KEEP letters) go in full and the rest become the summary: the newest turns
  // are never the ones summarised away.
  function planHistory(mapped, prior) {
    var total = mapped.reduce(function (n, m) { return n + m.text.length; }, 0);
    if (total <= SUM_BUDGET && mapped.length <= 30) return { history: mapped, summary: "", dropped: [] };
    var keep = 0, used = 0;
    for (var i = mapped.length - 1; i >= 0 && keep < 30; i--) {
      if (keep >= 8 && used + mapped[i].text.length > SUM_KEEP) break;
      used += mapped[i].text.length; keep++;
    }
    if (mapped.length - keep < 2) keep = Math.max(1, mapped.length - 2); // always summarise something real
    var dropped = mapped.slice(0, mapped.length - keep), kept = mapped.slice(mapped.length - keep);
    return { history: kept, summary: summariseTurns(dropped, prior), dropped: dropped };
  }
  // The extractive summary goes with the request at once, so nothing waits. In the background the server is
  // asked for a better one (mode neoco_summary/assist_summary, with this question's qid, so it does not count as another
  // answer); when it lands it replaces the stored summary and later requests send that instead. Any failure
  // simply keeps the extractive summary. It never runs without a qid: standalone it would count as an answer.
  function upgradeSummary(dropped, prevSummary, key, n) {
    if (!A.qid || !key || A.sumPending === key || A.sumFailed === key + "@" + A.qid) return;
    A.sumPending = key;
    var body = { mode: modeFor("summary"), qid: A.qid, pick: pick(), modelChoice: (pick() && (pick().provider || pick().model)) || "auto",
      history: dropped.slice(-30).map(function (m) { return { role: m.role, text: m.text.slice(0, 4000) }; }) };
    if (prevSummary) body.summary = prevSummary.slice(0, 6000);
    SL.agent.json(body).then(function (j) {
      if (A.sumPending === key) A.sumPending = "";
      if (j && j._status === 200 && j.text && String(j.text).trim()) {
        var cur = A.chatSum || chatSum();
        if (cur && cur.k === key) { // still the same chat and the same boundary: upgrade it in place
          saveSum({ t: stripMarkers(String(j.text)).slice(0, 6000), n: n, k: key, u: Date.now(), src: j.extractive ? "local" : "model" });
          if (A.open && A.view === "chat") draw();
        }
      } else A.sumFailed = key + "@" + A.qid;
    }, function () { if (A.sumPending === key) A.sumPending = ""; A.sumFailed = key + "@" + A.qid; });
  }
  function historyPlan() {
    var mapped = A.msgs.filter(function (m) { return !m.e && !m.h && m.t && !(m.r === "a" && isWelcomeTemplate(m.t)); })
      .map(function (m) { return { role: m.r === "u" ? "user" : "assistant", text: (m.r === "u" ? (m.q || m.t) : stripMarkers(m.t)).slice(0, 6000), m: m }; });
    var prior = A.chatSum || chatSum();
    // the stored summary only carries over when the turns it covered have left the chat; while they are still
    // here the summary is rebuilt from them, so it can never drift from what was actually said
    var orphan = prior && prior.k && !A.msgs.some(function (m) { return sumKey(m) === prior.k; }) ? prior.t : "";
    var plan = planHistory(mapped, orphan);
    var summary = plan.summary;
    if (summary) {
      var last = plan.dropped[plan.dropped.length - 1], key = last ? sumKey(last.m) : (prior && prior.k) || "";
      if (prior && prior.k === key && prior.src === "model" && prior.t) {
        summary = prior.t; A.chatSum = prior; // the model's summary of exactly these turns: send it, ask no more
      } else {
        saveSum({ t: summary, n: plan.dropped.length, k: key, u: Date.now(), src: "local" });
        upgradeSummary(plan.dropped, orphan, key, plan.dropped.length);
      }
    } else if (prior && !orphan) saveSum(null); // back under budget with every turn present: no summary needed
    else A.chatSum = prior;
    return { history: plan.history.map(function (m) { return { role: m.role, text: m.text }; }), summary: summary };
  }
  function requestScope() { var me = SL.account && SL.account.me ? SL.account.me() : null; return { qid: A.qid, persona: persona(), chat: (curSession() || {}).id || null, account: me && me.id != null ? String(me.id) : null, viewAs: !!SL.viewAs, accountScope: window.SLSync && SLSync.capture(), epoch: A.postEpoch || 0 }; }
  function scopeMatches(saved, live) { return (!saved.accountScope || SLSync.current(saved.accountScope)) && saved.qid === live.qid && saved.persona === live.persona && saved.chat === live.chat && saved.account === live.account && saved.viewAs === live.viewAs && saved.epoch === live.epoch; }
  function post(mode, q, extra) {
    var neo = /^neoco/.test(mode); // Neoco: no repo, no attached files, no admin rules, no surface (backend contract)
    var rp = neo ? null : st().repo;
    if (rp && !TREE[rp.name + "@" + (rp.ref || "")] && !post.waiting) {
      var waitingScope = requestScope(); post.waiting = true;
      return treeOf(rp).then(function () { post.waiting = false;
        return !A.stopped && scopeMatches(waitingScope, requestScope()) ? post(mode, q, extra) : { _stale: true, _status: 0 };
      }, function () { post.waiting = false; return { _status: 0 }; });
    }
    extra = Object.assign(neo ? {} : { files: A.files.map(function (f) { return { name: f.name, text: f.text }; }) }, rp ? { repo: { name: rp.name, ref: rp.ref || "", tree: TREE[rp.name + "@" + (rp.ref || "")] || "" } } : {}, extra || {});
    var L = lib(), pg = A.look && mode !== "assist_report" ? pageNow(q) : null;
    // raw: the page, its controls and the site map go only when the AI asked to look ([[look]]) or a page button was used
    var bg = mode === "assist_report"; // the notes run in the background: no page, and they must not take over Stop
    var look = !!A.look && !bg;
    // the answer streams in and is shown as it is written, except the background notes and a
    // helper's sub-task, whose text is not the chat's answer and must never flash up in it
    var stream = !bg && mode !== "assist_helper";
    // a long chat: the newest turns in full plus summary, the extractive summary of the oldest ones (the server
    // puts it in <earlier_chat>). The background notes and a helper's sub-task keep the plain history: the
    // summary is this chat's context, not theirs.
    var plan = bg || mode === "assist_helper" ? { history: history(), summary: "" } : historyPlan();
    var surf = neo ? null : surface() || A.surface || null; // A.surface: the surface the question started on (a tool may have opened another page since)
    // manual pack override only: pack: "<id>" for this surface (neoco is its own key).
    // Auto sends NO pack field; background notes and helper sub-tasks never carry one.
    var pkOv = bg || mode === "assist_helper" ? null : packOverride(neo ? "neoco" : surf);
    var learnerTurn = !bg && mode !== "assist_helper";
    // agendaSentChapter is set only by the turn that actually teaches that
    // chapter (ask fresh/same-lesson, continueAgenda, askKnowledge deep):
    // a follow-up/simpler/quiz post must never mark the chapter done.
    var memTopic = A.agenda && (isQuizAsk(q) || isCritiqueAsk(q) || /continue the lesson/i.test(q)) ? A.agenda.topic : (A.topic || q);
    var depth = A.depth === "deep" || A.slash === "deep" ? "deep" : "quick";
    var body = Object.assign({ pick: pick(), modelChoice: (pick() && (pick().provider || pick().model)) || "auto", qid: A.qid || "", logicalTurnId: A.logicalTurnId || undefined, rules: bg || neo ? "" : A.rules || "", mode: mode, question: q || "", selection: String(A.selNow || "").slice(0, 3000), prefs: Object.assign({}, prefs(), { depth: depth }), history: plan.history, learner: learnerA(), route: location.hash || "#/" },
      learnerTurn ? Object.assign({ depth: depth, memory: memory.lines(memTopic) }, A.slash ? { slash: A.slash } : {}, A.agenda ? { agenda: wireAgenda() } : {}) : {},
      surf ? { surface: surf } : {},
      plan.summary ? { summary: plan.summary } : {},
      stream ? { stream: true } : {},
      look ? { controls: controls(), page: { kind: pg.kind, title: pg.title, route: pg.route, text: capText(pg.text, TOOL_CAPS.page, "page") }, site: site() } : {}, capExtra(extra) || {},
      pkOv ? { pack: pkOv } : {});
    var ctl = window.AbortController ? new AbortController() : null;
    if (!bg) { A.stopped = false; A.ctrl = ctl; A.postEpoch = (A.postEpoch || 0) + 1; }
    var turn = requestScope();
    function current() { return !bg && !A.stopped && A.ctrl === ctl && scopeMatches(turn, requestScope()); }
    return SL.agent.json(body, ctl ? ctl.signal : undefined, function (headers) {
      var left = headers.get("x-tutor-left"); if (left != null && current()) { A.left = +left; A.leftBy[neo ? "neoco" : "assist"] = +left; }
      if (current() && mode !== "assist_helper") recordPackHeader(headers, neo ? "neoco" : surf); // chip: server packs win over the mirror
    }, stream ? function (text) { if (current()) showPartial(text); } : null).then(function (j) {
      if (bg) return turn.accountScope && !SLSync.current(turn.accountScope) ? { _stale: true, _status: 0 } : j;
      if (!current()) return { _stale: true, _status: 0 };
      if (j && j.logicalTurnId) A.logicalTurnId = j.logicalTurnId; // server-issued turn: follow-ups claim its bounded slot
      if (j && j.telemetry) A.lastTelemetry = j.telemetry;
      if (j && j.context) { A.lastContext = j.context; save(function (v) { var t = threadOf(v), ss = sessionsOf(v), cur = ss.filter(function (x) { return x.id === activeId(v); })[0]; if (cur) cur.ctx = j.context; }); }
      if (j && j.agenda && j._status === 200 && !j.incomplete) setAgenda(j.agenda, true); // server agenda wins on success; a failed/interrupted reply's echo must not advance or reset progress
      if (A.el && A.open) paintCtx();
      return j;
    });
  }
  function codeLang() { var p = provider(); return p && /lab/.test(p.kind) ? "bash" : ""; }
  // one question: shown, sent, the answer shown; a lookup line fetches the lesson or the web and asks once more
  function ask(q, shown, look) {
    if (A.busy || !q.trim()) return;
    var parsedSlash = parseSlash(q);
    A.slash = parsedSlash.slash; A.depth = parsedSlash.slash === "deep" ? "deep" : "quick";
    if (parsedSlash.slash) { shown = shown || q; q = parsedSlash.rest || (A.agenda ? A.agenda.topic : "the current topic"); }
    if (A.agenda) agendaCanon(A.agenda); // a stale/other-chapter Check is cleared before it can be answered
    // "stop after chapter N" on its own is a lesson control, not a Check
    // answer and not a chat question: set stopAt, keep any held Check.
    if (A.agenda && !parsedSlash.slash && isStopOnlyAsk(q)) {
      var stopN = Math.max(1, Math.min(A.agenda.items.length, stopAfterIn(q)));
      A.agenda.stopAt = stopN; saveAgenda();
      setMsgs(A.msgs.concat([{ r: "u", t: (shown || q).slice(0, 2000) }]));
      A.bad = false;
      A.note = A.agenda.checkWait
        ? "Got it \u2014 I will stop after chapter " + stopN + ": " + chapterTitleAt(A.agenda, stopN - 1) +
          ". Answer the Check question in the outline for feedback first; your progress is saved."
        : agendaDoneCount(A.agenda) >= stopN && !agendaComplete(A.agenda) ? stoppedNote(A.agenda)
        : "Got it \u2014 I will stop after chapter " + stopN + ": " + chapterTitleAt(A.agenda, stopN - 1) +
          ". Your progress will be saved there.";
      if (agendaDoneCount(A.agenda) >= stopN && !A.agenda.checkWait) A.agendaAuto = false;
      draw(true); return;
    }
    cancelAgendaTimers(); A.agendaRetryN = 0;
    var fresh = agendaFromQuestion(q);
    var sameFresh = !!(fresh && A.agenda && agendaSameLesson(A.agenda, fresh) && !agendaComplete());
    // While a Check question is held, the student's message is its answer
    // unless it is an explicit new long-topic request for another topic:
    // a colon/list answer never creates or replaces the outline.
    if (fresh && A.agenda && A.agenda.checkWait && !sameFresh &&
        !/^(please\s+)?(teach|design|explain|cover|learn)\b[^:]{0,80}\b(system design|complete|full|entire|step by step|from scratch)\b/i.test(q))
      fresh = null;
    var teachingTurn = false;
    if (fresh && !sameFresh) { A.agenda = fresh; teachingTurn = true; }
    else if (A.agenda && stopAfterIn(q) != null) // a stop clause in any prompt sets the control, never a label
      A.agenda.stopAt = Math.max(1, Math.min(A.agenda.items.length, stopAfterIn(q)));
    if (A.agenda) {
      if (isQuizAsk(q) || parsedSlash.slash === "quiz") { A.agenda.phase = "quiz"; A.agendaAuto = false; }
      else if (isCritiqueAsk(q)) { A.agenda.phase = "critique"; A.agendaAuto = false; }
      else if (teachingTurn) { A.agendaAuto = true; } // long topic: teach chapter by chapter until complete
      else if (sameFresh && !A.agenda.checkWait) { teachingTurn = true; A.agendaAuto = true; } // re-ask of this lesson: teach the current chapter, progress/stop-at kept
      else A.agendaAuto = false; // a follow-up pauses auto-continue; outline keeps Resume
      if (teachingTurn) { agendaCanon(A.agenda); A.agendaSentChapter = A.agenda.chapter; }
      else A.agendaSentChapter = null;
      saveAgenda();
    } else A.agendaSentChapter = null;
    // answering a held Check question: grade this turn, then auto-resume
    // (or hold, when it landed paused/stopped, and for the pause-off
    // lastCheck). A quiz/critique/fresh topic supersedes the check.
    var questionLike = /\?\s*$/.test(q.trim()) &&
      /^(why|how|what|when|where|which|who|can|could|explain|simpler|i don'?t|do i|is it|are there)\b/i.test(q.trim());
    var heldCheck = A.agenda && !teachingTurn && !isQuizAsk(q) && !isCritiqueAsk(q) && parsedSlash.slash !== "quiz"
      ? (A.agenda.checkWait || (!questionLike && !/\b(simpler|don'?t get it|do not get it|confus|eli5|another way)\b/i.test(q)
          ? A.agenda.lastCheck : null))
      : null;
    if (heldCheck) {
      A.checkAnswer = { chapter: heldCheck.chapter, q: heldCheck.q,
        hold: (heldCheck.hold || heldCheck === A.agenda.lastCheck) ? 1 : undefined };
      delete A.agenda.checkWait; delete A.agenda.lastCheck; A.resumeAfterAnswer = true; saveAgenda();
    } else if (A.agenda && (A.agenda.checkWait || A.agenda.lastCheck) &&
        (teachingTurn || isQuizAsk(q) || isCritiqueAsk(q) || questionLike)) {
      delete A.agenda.checkWait; delete A.agenda.lastCheck;
      A.resumeAfterAnswer = false; A.checkAnswer = null; saveAgenda();
    }
    if (!shown) shown = q; // the bubble shows the student's words, never the augmented instruction
    q = augmentAsk(q);
    A.pendingCheckQ = A.checkAnswer ? q : null; // an interrupted feedback stream re-posts this exact turn
    A.topic = A.agenda ? A.agenda.topic : q;
    if (parsedSlash.slash === "quiz") { var qk = packKey(); if (qk && packValid(qk, "quiz-check")) setPackOverride(qk, "quiz-check"); }
    if (persona() === "assist" && !surface()) { openPanel("assist"); return; } // Assist off-surface: the handoff card, never a chat request (Neoco asks anywhere)
    A.surface = persona() === "assist" ? surface() : null;
    clearServerPack(packKey()); A.packpop = false; // new question: chip shows override, else the router mirror for it
    // the question is about what is on the screen (code, problem, lab, lesson, home): send the page on a
    // typed question too, so a tool-shy model does not answer blind
    if (look === undefined) look = true;
    A.look = !!look;
    var list = A.msgs.slice();
    list.push({ r: "u", t: (shown || q).slice(0, 2000), s: A.sel ? A.sel.slice(0, 160) : "", f: A.files.map(function (f) { return f.name; }), q: shown && shown !== q || q.length > 2000 ? q.slice(0, 4000) : undefined, lk: look ? 1 : undefined }); // q, lk: what was really asked, and whether the page went with it (Retry)
    setMsgs(list);
    A.selNow = A.sel; A.sel = ""; // selected text belongs to this question only, not to the ones after it
    if (persona() === "assist") save(function (v) { v.n = (v.n || 0) + 1; if (DONTGET.test(q)) { v.d = (v.d || 0) + 1; v.n = Math.max(v.n, NOTES_EVERY); } }); // lost: learn from it at once (the learner notes are Assist's)
    ROUNDS = isAdmin() ? 25 : 10; A.live = null; A.webs = 0; A.round = 0; A.tools = 0; A.repaired = false; A.citePs = null; A.memProposals = []; clearPartial(); A.qid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); A.logicalTurnId = ""; // one question: its follow-up steps are not counted again // web searches (at most 3) and look-again rounds after actions (at most 3) for this question; one tool-call repair
    stepStart("Plan: " + (parsedSlash.slash ? "/" + parsedSlash.slash + " mode" : "teach") +
      (look ? ", read this page first" : ""));
    A.busy = true; A.note = ""; A.bad = false; draw(true);
    var me0 = A.qid;
    loadRules().then(function () { if (A.qid !== me0 || A.stopped) return; post(modeFor(""), q).then(function (j) { answered(j, modeFor("")); }, function () { fail({ _status: 0 }); }); });
  }
  // the admin's standing rules for their AI Assist: the file rules.md in the workspace, read at the start of each question
  // (like the coding agent reads AGENTS.md); sent as rules, which the server passes on for the admin account only
  var rulesAt = 0;
  function loadRules() {
    if (!isAdmin() || persona() === "neoco") { A.rules = ""; return Promise.resolve(); } // standing rules are for the admin's Assist
    if (Date.now() - rulesAt < 20000) return Promise.resolve();
    return wsApi({ op: "read", path: "rules.md" }).then(function (r) { A.rules = r._status === 200 ? String(r.text || "").slice(0, 8000) : ""; rulesAt = Date.now(); }, function () { A.rules = A.rules || ""; });
  }
  function retryCheckAnswer() { // re-post the exact Check-answer turn after an interruption
    if (A.stopped || !A.checkAnswer || !A.pendingCheckQ) { A.busy = false; draw(); return; }
    A.busy = true; A.note = "Grading your Check answer\u2026"; A.bad = false; clearPartial();
    A.qid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); A.logicalTurnId = "";
    draw(true);
    post(modeFor(""), A.pendingCheckQ).then(function (j) { answered(j, modeFor("")); }, function () { fail({ _status: 0 }); });
  }
  function restoreCheckWait() { // an interrupted/stopped grading turn: the held Check question comes back
    if (A.agenda && A.checkAnswer && !A.agenda.checkWait) {
      A.agenda.checkWait = { chapter: A.checkAnswer.chapter, q: A.checkAnswer.q };
      if (A.checkAnswer.hold) A.agenda.checkWait.hold = 1;
      saveAgenda();
    }
    A.resumeAfterAnswer = false; A.checkAnswer = null; A.pendingCheckQ = null;
  }
  function fail(j) {
    A.agendaLanded = null;
    stepEnd(true);
    recordServerPack(j);
    if (A.stopped) { cancelAgendaTimers(); A.agendaAuto = false; A.stopped = false; A.agendaSentChapter = null; restoreCheckWait(); return; } // Stop cancels, incl. a pending auto-resume
    if (scheduleAgendaRetry(j, A.checkAnswer ? retryCheckAnswer : null)) return; // transient stall mid-lesson: resume the same chapter / feedback automatically
    var wasTeaching = A.agendaSentChapter != null, wasCheck = !!A.checkAnswer;
    A.agendaAuto = false; A.agendaSentChapter = null; restoreCheckWait(); // paused, not lost: outline offers Resume; the partial chapter is NOT done
    clearPartial(); A.busy = false;
    if (j && j.error === "assist_scope" && persona() === "assist") { // the server refused Assist here (pre-quota): become Neoco, keep the question ready to send
      var last = A.msgs.filter(function (m) { return m.r === "u" && !m.h; }).pop();
      switchPersona("neoco", "AI Assist works in the code editor, DSA sheet and labs \u2014 I switched you to Neoco AI for the rest of the website.");
      var inp = A.el && A.el.querySelector("#asIn"); if (inp && last && !inp.value) { inp.value = last.q || last.t || ""; grow(); }
      return;
    }
    A.note = why(j) + (wasCheck && A.agenda && A.agenda.checkWait
      ? " Your Check question is back in the outline \u2014 answer it again for feedback whenever you are ready."
      : A.agenda && !agendaComplete()
      ? (wasTeaching ? " Chapter " + Math.min(A.agenda.chapter + 1, A.agenda.items.length) + " was not finished \u2014 Resume lesson restarts it: " + chapterTitleAt(A.agenda, A.agenda.chapter) + "."
                     : " Lesson paused at chapter " + Math.min(A.agenda.chapter + 1, A.agenda.items.length) + " \u2014 Resume lesson when ready.")
      : "");
    A.bad = true; draw();
  }
  // [[open: ...]]: a page of the site the learner asked to see: a route, "lab: words", "devops-lab: words" or lesson words
  var OPEN_RE = /\[\[\s*open\s*:?\s*([^\]\n]{1,240})\]\]/i, labIdx = {};
  function labIndex(d) { return labIdx[d] || (labIdx[d] = fetch(d + "/index.json", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { delete labIdx[d]; return []; })); }
  function wordsOf(q) { return String(q || "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/[\s-]+/).filter(function (w) { return w.length > 1 && !/^(the|a|an|of|to|and|lab|labs|open|page)$/.test(w); }); }
  function namedOpen(q) {
    var name = q.trim().toLowerCase().replace(/\s+/g, " ");
    var pages = { "sql lab": "#/sql-lab", "hld lab": "#/hld-lab", "dsa sheet": "#/sheet", notes: "#/notes", "devops lab": "#/lab", "linux lab": "#/labx-lab" };
    if (Object.prototype.hasOwnProperty.call(pages, name)) return { h: pages[name], t: q };
    name = name.replace(/^lab\s*:\s*/, "");
    var editor = /^(code editor|editor|code|ide|compiler)(?:\s*\|\s*| |$)/.exec(name);
    if (editor) name = name.slice(editor[0].length);
    var aliases = { "c++": "cpp", "c ++": "cpp", "c#": "csharp", js: "javascript", ts: "typescript", py: "python", sqlite: "sql" };
    var lang = aliases[name] || name;
    if (/^(python|javascript|typescript|c|cpp|java|go|csharp|bash|sql)$/.test(lang)) return { h: "#/code", t: "Code editor (" + lang + ")", lang: lang };
    return editor && !name ? { h: "#/code", t: "Code editor" } : null;
  }
  function findOpen(q) {
    q = String(q || "").trim();
    if (/^#\/[\w\/.-]*$/.test(q)) return Promise.resolve({ h: q, t: q.replace(/^#\/?/, "") || "Home" });
    var named = namedOpen(q);
    if (named) return Promise.resolve(named);
    var m = /^(devops[ -]?lab|devops|linux[ -]?lab|labx|lab)\s*:\s*(.+)$/i.exec(q);
    if (m) {
      var dev = /devops/i.test(m[1]), ws = wordsOf(m[2]), num = /\b(\d{1,3})\b/.exec(m[2]);
      return labIndex(dev ? "lab/data" : "labx-lab/data").then(function (list) {
        var best = null, bs = 0;
        (Array.isArray(list) ? list : []).forEach(function (x) {
          var t = String(x.title || "").toLowerCase(), sc = 0;
          ws.forEach(function (w) { if (t.indexOf(w) >= 0) sc++; });
          if (num && +num[1] === x.n) sc += ws.length ? 0.5 : 1;
          if (sc > bs) { bs = sc; best = x; }
        });
        return best ? { h: "#/" + (dev ? "lab" : "labx-lab") + "/" + best.slug, t: best.title } : null;
      });
    }
    var L = lib();
    return (SL.searchIndex ? SL.searchIndex() : Promise.resolve()).then(function () {
      var top = L ? L.findLessons(q, "") : [];
      return top.length ? { h: "#/" + top[0].key, t: top[0].lesson.title } : null;
    });
  }
  function goTo(o, working) {
    if (!o || !o.h) return;
    if (o.h === "#/code" && o.lang) {
      var sel = location.hash === o.h && document.getElementById("ideLang");
      if (sel) {
        if (sel.value !== o.lang) { sel.value = o.lang; sel.dispatchEvent(new Event("change")); }
      } else {
        var v = SL.LS.get("studylab:editor", {});
        if (!v || typeof v !== "object" || Array.isArray(v)) v = {};
        v.lang = o.lang; SL.LS.set("studylab:editor", v);
      }
    }
    location.hash = o.h;
    if (innerWidth < 700) { if (working) A.mini = true; else closePanel(); }
    else if (A.open && full()) A.dock = true;
    if (A.open) drawHead();
  }
  function replyText(t) {
    return t.replace(/(^|[^`])`[ \t]*`(?!`)/g, "$1").trim();
  }
  // Internal tool markers must NEVER reach the student (live defect D).
  // The agent loop strips the tags it acts on, but a tag it could not
  // act on, a salvaged partial, or an OLD saved chat could still render
  // [[web:...]] / [[lesson:...]] verbatim. Strip at render and at save;
  // fenced code and `inline code` keep theirs (examples, not calls),
  // except a ```actions block, which is always internal.
  var MARKER_RE = /\[\[\s*(?:web|lesson|board|agenda|quiz|look|recall|search|read|my|admin|open|mark|remember|file|helper|check|fetch|run|ask|shot|draw|page|ws\.[\w]+)\b[^\]]*(?:\](?!\])[^\]]*)*\]\]/gi;
  // Structured tags a model may wrap a lesson in (<lesson>, <step>, <takeaway>, ...):
  // the tag itself is internal and must never show, streamed or saved; the words
  // inside are the teaching, so they stay (a takeaway with no closing tag yet
  // still displays in full). A tag still being typed at the end of a stream
  // (<, <le, <lesson, </takeaw) is held back until it completes.
  var XML_TAGS = "lesson|takeaway|step|steps|thinking|thought|earlier_chat|learner_memory|page_controls|system|plan";
  var XML_RE = new RegExp("<\\/?(?:" + XML_TAGS + ")\\b[^>]*>", "gi");
  function stripXmlTags(part) { return part.replace(XML_RE, ""); }
  function holdPartialTag(t) {
    t = t.replace(new RegExp("<\\/?(?:" + XML_TAGS + ")\\b[^>]*$", "i"), ""); // <lesson title="x still streaming
    var m = /<\/?([a-z_]*)$/i.exec(t); if (!m) return t;
    var frag = m[1].toLowerCase();
    var known = XML_TAGS.split("|").some(function (tag) { return tag.indexOf(frag) === 0; });
    return known ? t.slice(0, m.index) : t;
  }
  function normText(t) { // comparison form for duplicate trimming (agentcore's, when loaded)
    if (typeof SL !== "undefined" && SL.agent && SL.agent.normText) return SL.agent.normText(t);
    return String(t == null ? "" : t).toLowerCase().replace(/[*_`#>]/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
  }
  function sectionHead(line, prevBlank) { // Simple/Deep sections stay visible headings, however the model wrote them
    var m = /^\s*(?:#{1,6}\s*)?(?:\d+[.)]\s*)?(?:\*\*|__)?\s*(simple|simply|simple first|simple version|deep|deep dive|going deep|in depth|then deep|deep version)(?:\s+(?:version|part|explanation))?\s*(?:\*\*|__)?\s*[:\-\u2013\u2014.]?\s*$/i.exec(line);
    if (m) return "## " + (/simple|simply/i.test(m[1]) ? "Simple" : "Deep");
    m = /^\s*(?:\*\*|__)\s*(simple|deep)(?:\s+version)?\s*[:\-]?\s*(?:\*\*|__)\s*[:\-\u2013\u2014]?\s+(.+)$/i.exec(line) ||
        /^\s*(?:\*\*|__)\s*(simple|deep)(?:\s+version)?\s*[:\-]\s+(.+?)(?:\*\*|__)\s*$/i.exec(line);
    if (m) return "## " + (/simple/i.test(m[1]) ? "Simple" : "Deep") + "\n\n" + m[2].trim();
    if (prevBlank) {
      m = /^\s*(simple|deep)\s*[:\-\u2013\u2014]\s+(.{8,})$/i.exec(line);
      if (m) return "## " + (/simple/i.test(m[1]) ? "Simple" : "Deep") + "\n\n" + m[2].trim();
    }
    return line;
  }
  function stripMarkers(text) {
    var src = String(text == null ? "" : text);
    // raw spec leaks (Step [Recap]{...} objectives ]], [[agenda:{...}]], bare
    // {"objectives":[...]}): agentcore's scrubber, fence/inline-code aware,
    // also trims duplicate consecutive lines/paragraphs
    src = typeof SL !== "undefined" && SL.agent && SL.agent.scrubLeaks ? SL.agent.scrubLeaks(src)
      : src.replace(/\[(?:recap|objectives?|agenda|plan|lesson)\][ \t]*\{[\s\S]*?\}(?:[ \t]*objectives?[ \t]*)?\]\]/gi, "")
           .replace(/[ \t]+objectives?[ \t]*\]\][ \t]*$/gim, "")
           .replace(/\$\$([\s\S]*?)\$\$/g, "$1").replace(/\$\$/g, "")
           .replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "$1/$2")
           .replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*\*/g, ""); // no agentcore: still no raw ** / $$ / \frac
    var lines = src.split("\n"), fence = null, drop = false, out = [];
    lines.forEach(function (line) {
      var open = /^\s*(`{3,}|~{3,})([^\s`~]*)/.exec(line);
      if (fence) {
        if (open && open[1][0] === fence[0] && open[1].length >= fence.length && !open[2]) {
          if (!drop) out.push(line);
          fence = null; drop = false;
        } else if (!drop) out.push(line);
        return;
      }
      if (open) {
        fence = open[1]; drop = (open[2] || "").toLowerCase() === "actions";
        if (!drop) out.push(line);
        return;
      }
      var clean = line.split(/(`[^`\n]*`)/g).map(function (part, i) {
        return i % 2 ? part : stripXmlTags(part.replace(MARKER_RE, ""));
      }).join("");
      if (/^\s*\[\[[^\]\n]*\]\]\s*$/.test(clean)) clean = ""; // alone-on-a-line tag (incl. [[page...]])
      clean = sectionHead(clean, !out.length || !String(out[out.length - 1]).trim());
      out.push(clean);
    });
    var t = out.join("\n");
    t = t.replace(/\[\[\s*(?:web|lesson|board|agenda|quiz|look|recall|search|read|my|admin|open|mark|remember|file|helper|check|fetch|run|ask|shot|draw|page|ws\.[\w]+)\b[^\]]*$/, ""); // still streaming
    t = t.replace(/\s*\[\[\s*[a-z][\w.-]{1,30}\s*(?::[^\]\n]*)?$/i, ""); // a half-typed [[page / [[pag tag at the end
    t = holdPartialTag(t); // <lesson / </takeaw still being typed: hold it, show the words before it
    // one "Step x / y" label is enough: a repeated identical step line (the
    // player/board already counts steps) is dropped, the first one stays
    var seenStep = {};
    t = t.split("\n").filter(function (line) {
      var sm = /^\s*(?:\*\*)?step\s+(\d+)\s*(?:\/|of)\s*(\d+)(?:\*\*)?\s*[:.\-]?\s*$/i.exec(line);
      if (!sm) return true;
      var key = sm[1] + "/" + sm[2];
      if (seenStep[key]) return false;
      seenStep[key] = 1; return true;
    }).join("\n");
    return t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  function promisesRetry(text) {
    return /\b(?:tap|press|hit) Retry\b|\bRetry (?:for|to|in|when|and|again)\b|\bRetry[.!\u2014-]|try again/i
      .test(String(text || ""));
  }
  function cleanMsg(m) { // one saved assistant message, scrubbed everywhere it can show or be resent
    if (!m || m.r !== "a") return m;
    var out = Object.assign({}, m, { t: m.t ? stripMarkers(m.t) : m.t });
    if (Array.isArray(m.lines)) {
      var seen = {};
      out.lines = m.lines.map(function (l) { return { t: stripMarkers(l && l.t), k: l && l.k }; })
        .filter(function (l) { var n = normText(l.t); if (!l.t || seen[n]) return false; seen[n] = 1; return true; });
      if (!out.lines.length) delete out.lines;
    }
    if (Array.isArray(m.acts)) out.acts = m.acts.map(function (a) {
      return a && typeof a === "object" ? Object.assign({}, a,
        a.say ? { say: stripMarkers(a.say) } : {}, a.why ? { why: stripMarkers(a.why) } : {}) : a;
    });
    return out;
  }
  function addReply(m) {
    m = cleanMsg(Object.assign({}, m, { t: replyText(m.t || "") }));
    if (!m.t || (typeof isWelcomeTemplate === "function" && isWelcomeTemplate(m.t))) return; // greeting template: not a reply, never saved (guarded: extracted-function tests)
    if (!m.ch && A.agenda && A.agendaSentChapter != null && !A.checkAnswer &&
        A.chapterTagged !== A.qid + ":" + A.agendaSentChapter) {
      A.chapterTagged = A.qid + ":" + A.agendaSentChapter;
      A.agendaLanded = A.agendaSentChapter; // progress counts move now, not at the next draw/finish
      m.ch = { n: A.agendaSentChapter + 1, total: A.agenda.items.length,
               title: typeof chapterTitleAt === "function" ? chapterTitleAt(A.agenda, A.agendaSentChapter) : "" };
    }
    var list = A.msgs.slice(), prev = list[list.length - 1];
    if (prev && prev.r === "a" && !prev.e && prev.t) {
      var np = normText(prev.t), nm = normText(m.t);
      if (np && nm && (np === nm || (nm.length >= 40 && np.indexOf(nm) >= 0))) {
        // the same text again (tool round / retry echo): keep one copy, attach any new steps to it
        if (m.acts && m.acts.length && !(prev.acts && prev.acts.length)) list[list.length - 1] = Object.assign({}, prev, { acts: m.acts });
        setMsgs(list); return;
      }
      if (np.length >= 40 && (nm.indexOf(np) >= 0 || prev.t.slice(0, 80) === m.t.slice(0, 80))) { // fuller/newer version replaces its own draft
        list[list.length - 1] = Object.assign({}, prev, m, {
          acts: m.acts && m.acts.length ? m.acts : prev.acts,
          lines: m.lines && m.lines.length ? m.lines : prev.lines,
          op: m.op || prev.op, go: m.go || prev.go, src: m.src || prev.src, ps: m.ps || prev.ps
        });
        setMsgs(list); return;
      }
    }
    list.push(m); setMsgs(list);
  }
  var assistLoop;
  function answered(j, mode, extra) {
    if (j && j._stale) return; // Stop or chat switch invalidated this request
    // [[page...]] is not a tool here: strip it before the agent loop, so it
    // can neither leak nor trigger a repair round / retry noise
    if (j && typeof j.text === "string")
      j.text = j.text.replace(/\[\[\s*page\b[^\]]*(?:\](?!\])[^\]]*)*\]\]/gi, "")
                     .replace(/\s*\[\[\s*page\b[^\]]*$/i, "");
    recordServerPack(j, /^neoco/.test(mode || "") ? "neoco" : surface() || A.surface); // chip: server pack wins over the mirror
    if (!assistLoop) assistLoop = SL.agent.assistLoop(A, {
      persona: persona, mode: modeFor,
      openPattern: OPEN_RE, dataPattern: DATA_RE, rounds: function () { return ROUNDS; },
      route: function () { return location.hash || "#/"; },
      fail: fail, replyText: replyText, draw: draw, findOpen: findOpen, goTo: goTo,
      addReply: addReply, wait: wait, follow: follow, post: post, recallText: recallText,
      readTool: readTool, readOne: readOne, runCall: runCall, runCode: runCode, wsCalls: wsCalls, runWs: runWs,
      st: st, ghGet: ghGet, isAdmin: isAdmin, pageCheck: pageCheck, fetchUrl: fetchUrl,
      parseActs: parseActs, lib: lib, lookLesson: lookLesson, lookWeb: lookWeb, drawHead: drawHead,
      runActs: runActs, memoryPropose: function (items) { memory.propose(items); },
      finish: function () { maybeAutoContinue(); if (persona() === "assist" && (st().n || 0) >= NOTES_EVERY && !A.agendaAuto) notes(false); }
    });
    clearPartial(); // the streamed draft is replaced by the real reply (or the next step's note) below
    return assistLoop(j, mode, extra);
  }
  // ---- RAG-lite lesson retrieval (Dec 2026): [[lesson: words]] used to send the single best section of the
  //      single best lesson. Now the sections of the best few lessons are scored against the question
  //      (TF-IDF-ish: term frequency, inverse document frequency across the candidate sections, a boost for the
  //      section heading and the lesson title, stopwords left out) and the best passages - at most 4, at most 2
  //      from one lesson, near-duplicates dropped - go with the request as lesson.passages, so the model can
  //      cite them as [P1]..[P4] with their section names. lesson.text stays the top passage, as before.
  var RAG_STOP = {};
  "a an the of to in on for and or is are be how what why when which with about my me i do does it this that use using learn lesson course basics basic explain example examples difference between vs".split(" ").forEach(function (w) { RAG_STOP[w] = 1; });
  function ragStem(w) { // a light stem, so "balancers" meets "balancer" and "routing" meets "route"
    if (w.length > 5 && /ing$/.test(w)) w = w.slice(0, -3);
    else if (w.length > 4 && /ed$/.test(w)) w = w.slice(0, -2);
    if (w.length > 4 && /es$/.test(w)) w = w.slice(0, -2);
    else if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) w = w.slice(0, -1);
    return w;
  }
  function ragTerms(t) {
    return String(t || "").toLowerCase().replace(/[^a-z0-9+#\s-]/g, " ").split(/[\s-]+/)
      .filter(function (w) { return w.length > 1 && !RAG_STOP[w]; }).map(ragStem);
  }
  function ragCounts(terms) { var c = {}; terms.forEach(function (w) { c[w] = (c[w] || 0) + 1; }); return c; }
  // score candidate passages [{ title, section, text, ... }] for a question; returns them best first with .score
  function ragRank(q, cands) {
    var qt = ragTerms(q), qset = ragCounts(qt), docs = (cands || []).filter(function (c) { return c && c.text && c.text.trim(); });
    if (!qt.length || !docs.length) return docs.map(function (c) { return Object.assign({}, c, { score: 0 }); });
    var df = {};
    docs.forEach(function (c) {
      c._terms = ragTerms(c.text); c._counts = ragCounts(c._terms);
      Object.keys(c._counts).forEach(function (w) { df[w] = (df[w] || 0) + 1; });
    });
    var phrase = String(q || "").toLowerCase().replace(/\s+/g, " ").trim();
    docs.forEach(function (c) {
      var head = ragCounts(ragTerms(c.section)), title = ragCounts(ragTerms(c.title)), score = 0, hit = 0;
      Object.keys(qset).forEach(function (w) {
        var idf = Math.log(1 + docs.length / (1 + (df[w] || 0))) + 1;
        var tf = c._counts[w] ? 1 + Math.log(c._counts[w]) : 0;
        if (tf) hit++;
        score += idf * (tf + (head[w] ? 3 : 0) + (title[w] ? 2 : 0));
      });
      score = score / Math.sqrt(Math.max(20, c._terms.length)) * (0.5 + hit / Object.keys(qset).length); // coverage of the question counts
      if (phrase.length > 8 && c.text.toLowerCase().indexOf(phrase) >= 0) score *= 1.5;
      c.score = score;
    });
    return docs.slice().sort(function (a, b) { return b.score - a.score; });
  }
  function ragOverlap(a, b) { // how much of the smaller passage's vocabulary the other one repeats
    var sa = a._counts || ragCounts(ragTerms(a.text)), sb = b._counts || ragCounts(ragTerms(b.text));
    var ka = Object.keys(sa), kb = Object.keys(sb), both = 0;
    ka.forEach(function (w) { if (sb[w]) both++; });
    return both / Math.max(1, Math.min(ka.length, kb.length));
  }
  // the passages to send: best first, at most k, near-duplicates and a third passage from one lesson dropped,
  // each trimmed (the top one longest) so the whole set stays a sane size for the request
  function ragPick(q, cands, k) {
    var ranked = ragRank(q, cands).filter(function (c) { return c.score > 0; });
    if (!ranked.length) ranked = ragRank(q, cands).slice(0, 1); // nothing scored: the old behaviour, one passage
    var out = [], perLesson = {}, total = 0;
    ranked.forEach(function (c) {
      if (out.length >= (k || 4)) return;
      var lesson = c.key || c.title;
      if ((perLesson[lesson] || 0) >= 2 && ranked.some(function (x) { return (x.key || x.title) !== lesson; })) return;
      if (out.some(function (o) { return (o.key || o.title) === lesson && o.section === c.section; })) return;
      if (out.some(function (o) { return ragOverlap(o, c) > 0.78; })) return;
      var cap = out.length === 0 ? 3600 : 2200;
      var text = ragTrim(c.text, cap);
      if (total + text.length > 9000 && out.length) return;
      total += text.length; perLesson[lesson] = (perLesson[lesson] || 0) + 1;
      out.push({ title: c.title, section: c.section || "", text: text, key: c.key || "", i: c.i || 0, course: c.course || "", score: c.score });
    });
    return out;
  }
  function ragTrim(text, cap) { // cut at a sentence or paragraph end, never mid-word
    text = String(text || "").trim();
    if (text.length <= cap) return text;
    var cut = text.slice(0, cap), at = Math.max(cut.lastIndexOf("\n\n"), cut.lastIndexOf(". "), cut.lastIndexOf("\n"));
    return (at > cap * 0.5 ? cut.slice(0, at + 1) : cut.replace(/\s+\S*$/, "")).trim() + " \u2026";
  }
  // the sections of one lesson as candidate passages (the same H2 split assistlib's bestSection uses)
  function lessonSections(f) {
    var L = lib(), d = document.createElement("div"); d.innerHTML = f.lesson.html || "";
    var secs = [{ i: 0, h: "", nodes: [] }];
    [].forEach.call(d.children, function (el) { if (el.tagName === "H2") secs.push({ i: secs.length, h: el.textContent.trim(), nodes: [el] }); else secs[secs.length - 1].nodes.push(el); });
    return secs.map(function (s) {
      return { title: f.lesson.title, section: s.h, text: L ? L.plainOf(s.nodes) : "", key: f.key, i: s.i, course: f.course.title };
    }).filter(function (s) { return s.text && s.text.length > 40; });
  }
  // one lesson lookup, as data: { lesson: { title, route, section, text, passages }, go, ps } or null when the
  // course has nothing for these words. lookLesson posts it; a parallel read batch (agentcore) combines it.
  function lessonLookup(q) {
    var L = lib();
    return (SL.searchIndex ? SL.searchIndex() : Promise.resolve()).then(function () {
      var top = L ? L.findLessons(q, "", 3) : [];
      if (!top.length) return null;
      return Promise.all(top.map(function (f) { return f.lesson.html ? Promise.resolve() : SL.loadCourse(f.path, f.course); })).then(function () {
        var cands = [];
        top.forEach(function (f) { cands = cands.concat(lessonSections(f)); });
        var passages = ragPick(q, cands, 4);
        if (!passages.length) return null;
        var first = passages[0], f0 = top.filter(function (f) { return f.key === first.key; })[0] || top[0];
        return {
          lesson: {
            title: first.title + (first.course ? " (" + first.course + ")" : ""), route: first.key, section: first.section,
            text: first.text.slice(0, 5000),
            // best score first, score included: the server labels [P1].. in score order, and ps below is in
            // the same order, so a citation chip always names the passage the model meant
            passages: passages.map(function (p) { return { title: p.title, section: p.section, text: p.text, score: Math.round((p.score || 0) * 10000) / 10000 }; })
          },
          go: { k: first.key, h: first.section, i: first.i, t: f0.lesson.title, bl: "Back to where you were" },
          ps: passages.map(function (p) { return { title: p.title, section: p.section }; })
        };
      });
    });
  }
  function lookLesson(q) {
    A.note = "Reading the course\u2026"; draw(true);
    lessonLookup(q).then(function (r) {
      if (!r) { lookWeb(q); return; } // nothing in the course: the internet
      A.note = "Reading \u201c" + r.go.t + "\u201d\u2026"; A.citePs = r.ps; draw(true);
      post(modeFor("lesson"), q, { lesson: r.lesson }).then(function (j) {
        answered(j, modeFor("lesson"), { go: r.go, ps: r.ps });
      }, function () { fail({ _status: 0 }); });
    }).catch(function () { fail({ _status: 0 }); });
  }
  // [[check]] (admin only, task T5-1): the page that is open measures its own layout in this window and lists the problems
  function pageCheck() {
    var root = scopeEl(), vw = innerWidth, vh = innerHeight, out = [], coarse = !!(window.matchMedia && matchMedia("(pointer: coarse)").matches);
    var name = function (el) { var t = labelOf(el); if (t) return "\u201c" + t.slice(0, 60) + "\u201d"; var c = typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/)[0] : ""; return el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + c; };
    var seen = function (el) { if (!el.getClientRects().length) return false; var cs = getComputedStyle(el); return cs.visibility !== "hidden" && cs.opacity !== "0"; };
    var all = [].slice.call(root.querySelectorAll("*")).filter(function (el) { return !el.closest(".as, .as-fab, .as-pill, .as-cur") && seen(el); }).slice(0, 4000);
    var add = function (t) { if (out.length < 60 && out.indexOf(t) < 0) out.push(t); };
    if (document.documentElement.scrollWidth > vw + 1) add("The page scrolls sideways: it is " + document.documentElement.scrollWidth + " px wide in a " + vw + " px window.");
    all.forEach(function (el) {
      var r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
      var cs = getComputedStyle(el);
      if (r.right > vw + 1 && r.left < vw && cs.position !== "fixed") add("Sticks out on the right by " + Math.round(r.right - vw) + " px: " + name(el));
      if (!el.children.length && el.textContent.trim() && el.scrollWidth > el.clientWidth + 1 && /hidden|clip/.test(cs.overflowX + " " + cs.overflow)) add("Text is cut off: \u201c" + el.textContent.trim().slice(0, 60) + "\u201d in " + name(el));
      if (/^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName) && (r.height < (coarse ? 40 : 28) || r.width < (coarse ? 40 : 24))) add("Small to tap (" + Math.round(r.width) + "\u00d7" + Math.round(r.height) + " px): " + name(el));
      if (el.hidden && cs.display !== "none") add("Marked hidden but still shown (a CSS display rule beats it): " + name(el));
    });
    var ctl = all.filter(function (el) { return /^(A|BUTTON)$/.test(el.tagName); }).slice(0, 300), rs = ctl.map(function (el) { return el.getBoundingClientRect(); });
    for (var i = 0; i < ctl.length; i++) for (var k = i + 1; k < ctl.length; k++) {
      if (ctl[i].contains(ctl[k]) || ctl[k].contains(ctl[i])) continue;
      var a = rs[i], b = rs[k], ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 8 && oy > 8) add("On top of each other: " + name(ctl[i]) + " and " + name(ctl[k]));
    }
    var side = document.body.classList.contains("has-assist-side") ? "; the AI Assist panel takes the right part of the window" : A.mini ? "; the AI Assist sheet covers the bottom of the screen" : "";
    return "check " + (location.hash || "#/") + " in a " + vw + "\u00d7" + vh + " px window (" + (coarse ? "touch" : "mouse") + ", " + (document.documentElement.dataset.theme || "light") + " theme" + side + "): " +
      (out.length ? out.length + " problem" + (out.length === 1 ? "" : "s") + (out.length >= 60 ? " (the first 60)" : "") + "\n- " + out.join("\n- ") : "no layout problems found (nothing sticks out, no text cut off, nothing too small to tap, no overlaps)");
  }

  // [[fetch: url]] (admin only, task T4-1): the whole page as text, through the server (GET /api/tutor?fetch=), back as scope "fetch"
  function fetchUrl(url) {
    A.note = "Reading " + url.replace(/^https?:\/\//, "").slice(0, 60) + "\u2026"; draw(true);
    fetch("/api/tutor?fetch=" + encodeURIComponent(url), { credentials: "same-origin" })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); }, function () { return { _status: 0, error: "No connection." }; })
      .then(function (j) {
        var ok = j._status === 200;
        var d = ok ? { scope: "fetch", tool: "fetch", title: (j.title || j.url).slice(0, 200), text: "fetch " + j.url + (j.title ? " (" + j.title + ")" : "") + (j.cut ? " [only the first 30000 letters]" : "") + ":\n" + j.text }
          : { scope: "fetch", tool: "fetch", title: "fetch failed", text: "fetch " + url + ": " + (j.error || "failed") };
        return post("assist_data", "fetch: " + url, { data: d }).then(function (k) { answered(k, "assist", ok ? { src: [{ title: j.title || j.url, url: j.url }] } : null); });
      }).catch(function () { fail({ _status: 0 }); });
  }
  // one web search, as data: { web, src }. lookWeb posts it; a parallel read batch combines it.
  function webLookup(q) {
    return fetch("/api/tutor?for=" + persona() + "&web=" + encodeURIComponent(q.slice(0, 120)), { credentials: "same-origin" }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); }).then(function (j) {
      var res = j._status === 200 && j.results ? j.results : [];
      var wiki = j.source !== "web", text = res.map(function (x) { return x.title + (x.url ? " (" + x.url + ")" : "") + ":\n" + x.text + (x.page ? "\nFrom the page:\n" + x.page : ""); }).join("\n\n").slice(0, 7000);
      var web = res.length ? { title: res.map(function (x) { return x.title; }).join("; ").slice(0, 280), url: res[0].url, text: text, source: wiki ? "wikipedia" : "web" } : { title: "nothing found", url: "", text: "The search found nothing useful for: " + q, source: "web" };
      return { web: web, src: res.filter(function (x) { return /^https?:\/\//.test(x.url || ""); }).slice(0, 3).map(function (x) { return { title: x.title, url: x.url }; }) };
    });
  }
  function lookWeb(q) {
    A.note = "Searching the internet\u2026"; draw(true);
    webLookup(q).then(function (r) {
      post(modeFor("web"), q, { web: r.web }).then(function (k) {
        answered(k, modeFor("web"), { src: r.src });
      }, function () { fail({ _status: 0 }); });
    }, function () { fail({ _status: 0 }); });
  }
  // ---- run code (admin only, task T6-1): [[run: python]] + a fenced block with the program (+ an optional ```input block),
  //      on the site's code runner (SL.runner.run, POST /api/lab/code), the result goes back as scope "run"
  var RUN_RE = /\[\[\s*run\s*:\s*([a-z+#]{1,20})\s*\]\]/i;
  var RUN_LANG = { python: "python", py: "python", python3: "python", javascript: "javascript", js: "javascript", node: "javascript", typescript: "typescript", ts: "typescript", cpp: "cpp", "c++": "cpp", c: "c", java: "java", go: "go", golang: "go", csharp: "csharp", "c#": "csharp", cs: "csharp", bash: "bash", sh: "bash", shell: "bash" };
  function runCall(text) { // the [[run: ...]] line of an answer, the program right after it and an optional input block
    var m = RUN_RE.exec(text || ""); if (!m) return null;
    var rest = text.slice(m.index + m[0].length), cm = /^[^\S\n]*\n?```[^\n]*\n([\s\S]*?)\n?```(?:[^\S\n]*\n+```input[^\n]*\n([\s\S]*?)\n?```)?/.exec(rest);
    return { lang: m[1].toLowerCase(), tag: m[0], code: cm ? cm[1] : null, stdin: cm && cm[2] != null ? cm[2] + "\n" : "" };
  }
  function runCode(rc) {
    var lang = RUN_LANG[rc.lang];
    var done = function (t) { var d = { scope: "run", tool: "run", title: "run " + rc.lang, text: String(t).slice(0, 20000) }; return post("assist_data", d.title, { data: d }).then(function (k) { answered(k, "assist"); }); };
    var go;
    if (!isAdmin()) go = done("run: running code is for the admin only.");
    else if (!lang || !SL.runner || !SL.runner.run) go = done("run " + rc.lang + ": this language cannot run here. Use one of: python, javascript, typescript, cpp, c, java, go, csharp, bash.");
    else if (rc.code == null) go = done("run: nothing ran, the fenced block with the program must come right after the [[run: ...]] line.");
    else {
      A.note = "Running the " + lang + " program\u2026"; draw(true);
      go = SL.runner.run({ lang: lang, code: rc.code, stdin: rc.stdin }).then(function (j) {
        if (A.stopped) return;
        j = j || {};
        if (j._status && j._status !== 200 && !j.phase) return done("run " + lang + ": the code runner did not run it: " + (j.error || "HTTP " + j._status));
        var head = j.phase === "compile" ? "Compile error" : j.timedOut ? "Time limit exceeded" : j.exitCode ? "Runtime error, exit code " + j.exitCode : "Finished, exit code 0";
        return done("run " + lang + ": " + head + "\nstdout:\n" + (String(j.stdout || "") || "(nothing)").slice(0, 12000) + (j.stderr || j.compileOutput ? "\nstderr:\n" + String((j.compileOutput || "") + (j.stderr || "")).slice(0, 6000) : ""));
      }, function (e) { return done("run " + lang + ": the code runner could not be reached (" + ((e && e.message) || "network") + ")."); });
    }
    go.catch(function () { fail({ _status: 0 }); });
  }

  // ---- workspace tools (admin only, Dec 2026): files on the server (D1 ws_files, functions/api/files.js) that AI Assist
  //      lists, reads and writes like a coding agent. In a reply: [[ws.list: folder]], [[ws.read: path]] (or
  //      [[ws.read: path | 20-80]] for lines), [[ws.write: path]] followed by one fenced block with the whole new file.
  //      Several may follow each other; the site runs them in order and sends the results back as mode assist_data
  //      (scope "files", which the server only allows for the admin account).
  var WS_RE = /\[\[\s*ws\.(list|read|write|edit|append|delete|find|grep|outline)\s*:\s*([^\]\n]{0,240})\]\]/gi;
  function isAdmin() { var me = SL.account && SL.account.me && SL.account.me(); return !!(me && me.isAdmin); }
  function wsCalls(text) { // the workspace tool lines of an answer, each write with the fenced block right after it
    var calls = [], t = String(text || ""), out = t, m, re = new RegExp(WS_RE.source, "gi");
    while ((m = re.exec(t)) && calls.length < 8) {
      var op = m[1].toLowerCase(), arg = m[2].trim(), c = { op: op, path: arg, raw: m[0] };
      if (op === "read") { var pr = arg.split("|"); c.path = pr[0].trim(); var ln = /(\d+)\s*-\s*(\d+)/.exec(pr[1] || ""); if (ln) { c.from = +ln[1]; c.to = +ln[2]; } }
      if (op === "edit") { // the old text and the new text: two fenced blocks (old, then new) right after the line
        var pe = arg.split("|"); c.path = pe[0].trim(); c.all = /^\s*all\s*$/i.test(pe[1] || "");
        var re2 = t.slice(m.index + m[0].length), em = /^[^\S\n]*\n?```old[^\n]*\n([\s\S]*?)\n?```[^\S\n]*\n+```new[^\n]*\n([\s\S]*?)\n?```/.exec(re2);
        if (em) { c.old = em[1]; c.text = em[2]; out = out.replace(em[0], "\n**Changed " + c.path + "**\n"); } else c.text = null;
      }
      if (op === "write" || op === "append") {
        var rest = t.slice(m.index + m[0].length), fm = /^[^\S\n]*\n?```[^\n]*\n([\s\S]*?)\n?```/.exec(rest);
        if (fm) { c.text = fm[1]; out = out.replace(fm[0], "\n**" + (op === "append" ? "Added to " : "Saved to ") + c.path + "** (open it under Workspace, the file button at the top)\n"); } else c.text = null;
      }
      calls.push(c);
    }
    calls.forEach(function (c) { out = out.replace(c.raw, ""); });
    var seenWs = {};
    calls = calls.filter(function (c) {
      if (!/^(list|read|find|grep|outline)$/.test(c.op)) return true;
      var key = c.op + ":" + c.path + "|" + (c.from || "") + "-" + (c.to || "");
      if (seenWs[key]) return false; seenWs[key] = 1; return true;
    });
    return { calls: calls, text: out.replace(/\n{3,}/g, "\n\n").trim() };
  }
  function wsApi(body) {
    return fetch("/api/files", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); }, function () { return { _status: 0, error: "No connection." }; });
  }
  function kb(n) { return n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1).replace(/\.0$/, "") + " KB" : (n / 1048576).toFixed(1).replace(/\.0$/, "") + " MB"; }
  function numbered(text, from, to) { // the lines with their numbers (the numbers are not part of the file)
    var ls = String(text).split("\n"), a = Math.max(1, from || 1), b = Math.min(ls.length, to || ls.length), w = String(b).length, out = [];
    for (var i = a; i <= b; i++) out.push(String(i).padStart(w, " ") + "| " + ls[i - 1]);
    return { text: out.join("\n"), lines: ls.length, a: a, b: b };
  }
  function wsOne(c) {
    if (!isAdmin()) return Promise.resolve(c.op + " " + c.path + ": the workspace is for the admin only.");
    if (c.op === "list") return wsApi({ op: "list", dir: c.path }).then(function (r) {
      if (r._status !== 200) return "list " + (c.path || "(all)") + ": " + (r.error || "failed");
      var fs = r.files || [];
      return "list " + (c.path || "(all)") + ": " + fs.length + " file" + (fs.length === 1 ? "" : "s") + " (workspace " + kb(r.used || 0) + " of " + kb(r.max || 0) + ")" + (fs.length ? "\npath | size | changed\n" + fs.map(function (x) { return x.path + " | " + kb(x.size) + " | " + new Date(x.updated * 1000).toISOString().slice(0, 16).replace("T", " "); }).join("\n") : "");
    });
    if (c.op === "read") return wsApi({ op: "read", path: c.path }).then(function (r) {
      if (r._status !== 200) return "read " + c.path + ": " + (r.error || "failed");
      var nb = numbered(r.text, c.from, c.to), cut = nb.text.length > 38000;
      return "read " + r.path + " (" + nb.lines + " lines, " + kb(r.size) + (c.from ? ", lines " + nb.a + "-" + nb.b : "") + "; the numbers before | are line numbers, not part of the file):\n" + nb.text.slice(0, 38000) + (cut ? "\n(Cut here. Read the rest with [[ws.read: " + r.path + " | " + (nb.a + nb.text.slice(0, 38000).split("\n").length) + "-" + nb.b + "]].)" : "");
    });
    if (c.op === "edit") {
      if (c.text == null) return Promise.resolve("edit " + c.path + ": not changed. Right after the [[ws.edit: ...]] line put two fenced blocks: ```old with the exact text to replace, then ```new with the new text.");
      return wsApi({ op: "edit", path: c.path, old: c.old, new: c.text, all: !!c.all }).then(function (r) {
        if (r._status !== 200) return "edit " + c.path + ": not changed: " + (r.error || "failed");
        if (A.wsList) A.wsList = null;
        if (r.path === "rules.md") rulesAt = 0;
        return "edit " + r.path + ": changed (" + r.replaced + (r.replaced === 1 ? " place" : " places") + ", now " + kb(r.size) + ")";
      });
    }
    if (c.op === "append") {
      if (c.text == null) return Promise.resolve("append " + c.path + ": nothing added, the fenced block with the text must come right after the [[ws.append: ...]] line.");
      return wsApi({ op: "append", path: c.path, text: c.text }).then(function (r) {
        if (r._status !== 200) return "append " + c.path + ": not added: " + (r.error || "failed");
        if (A.wsList) A.wsList = null;
        if (r.path === "rules.md") rulesAt = 0;
        return "append " + r.path + ": added " + c.text.split("\n").length + " lines (" + (r.created ? "new file, " : "") + "now " + kb(r.size) + ")";
      });
    }
    if (c.op === "delete") { // the admin says yes first, every time
      if (!confirm("AI Assist wants to delete the file " + c.path + " from your workspace. Delete it?")) return Promise.resolve("delete " + c.path + ": the admin said no, so the file is kept. Do not try again unless they ask.");
      return wsApi({ op: "delete", path: c.path }).then(function (r) {
        if (r._status !== 200) return "delete " + c.path + ": not deleted: " + (r.error || "failed");
        if (A.wsList) A.wsList = null;
        if (r.path === "rules.md") rulesAt = 0;
        return "delete " + r.path + ": deleted (" + kb(r.size) + ")";
      });
    }
    if (c.op === "find") return wsApi({ op: "find", q: c.path }).then(function (r) {
      if (r._status !== 200) return "find " + c.path + ": " + (r.error || "failed");
      var fs = r.files || [];
      return "find " + c.path + ": " + (fs.length ? fs.length + " file" + (fs.length === 1 ? "" : "s") + "\n" + fs.map(function (x) { return x.path + " | " + kb(x.size); }).join("\n") : "no file name has all of these words");
    });
    if (c.op === "grep") { // "text", "/regex/" or "text | in folder"
      var gk = c.path.lastIndexOf(" | in "), gq = (gk >= 0 ? c.path.slice(0, gk) : c.path).trim(), gd = gk >= 0 ? c.path.slice(gk + 6).trim() : "", rx = /^\/(.+)\/i?$/.exec(gq);
      return wsApi({ op: "grep", q: rx ? rx[1] : gq, regex: !!rx, dir: gd }).then(function (r) {
        if (r._status !== 200) return "grep " + gq + ": " + (r.error || "failed");
        var hs = r.hits || [];
        return "grep " + gq + (gd ? " in " + gd : "") + ": " + (hs.length ? hs.length + " line" + (hs.length === 1 ? "" : "s") + " in " + r.files + " file" + (r.files === 1 ? "" : "s") + (r.more ? " (there are more: search more narrowly)" : "") + "\npath:line: text\n" + hs.map(function (h) { return h.path + ":" + h.line + ": " + h.text; }).join("\n") : "nothing found");
      });
    }
    if (c.op === "outline") return wsApi({ op: "outline", path: c.path }).then(function (r) {
      if (r._status !== 200) return "outline " + c.path + ": " + (r.error || "failed");
      var it = r.items || [];
      return "outline " + r.path + ": " + (it.length ? it.length + " item" + (it.length === 1 ? "" : "s") + " (line | kind name)\n" + it.map(function (x) { return String(x.line).padStart(5, " ") + " | " + new Array(Math.min(8, Math.floor((x.depth || 0) / 2)) + 1).join("  ") + x.kind + " " + x.name; }).join("\n") : "no headings, classes or functions found");
    });
    if (c.text == null) return Promise.resolve("write " + c.path + ": not saved, the fenced block with the file's text must come right after the [[ws.write: ...]] line.");
    return wsApi({ op: "write", path: c.path, text: c.text }).then(function (r) {
      if (r._status !== 200) return "write " + c.path + ": not saved: " + (r.error || "failed");
      if (A.wsList) A.wsList = null; // the Workspace view loads it again
      if (r.path === "rules.md") rulesAt = 0;
      return "write " + r.path + ": saved (" + (r.created ? "new file, " : "replaced, ") + kb(r.size) + ", " + c.text.split("\n").length + " lines)";
    });
  }
  function runWs(calls) {
    A.note = calls.length === 1 ? { list: "Looking at the files\u2026", read: "Reading " + calls[0].path + "\u2026", write: "Saving " + calls[0].path + "\u2026", edit: "Changing " + calls[0].path + "\u2026", append: "Adding to " + calls[0].path + "\u2026", delete: "Deleting " + calls[0].path + "\u2026", find: "Finding files\u2026", grep: "Searching the files\u2026", outline: "Mapping " + calls[0].path + "\u2026" }[calls[0].op] : "Working on " + calls.length + " files\u2026"; draw(true);
    var res = [], chain = Promise.resolve();
    calls.forEach(function (c) { chain = chain.then(function () { return wsOne(c).then(function (t) { res.push(t); }, function (e) { res.push(c.op + " " + c.path + ": failed (" + (e && e.message) + ")"); }); }); });
    chain.then(function () {
      if (A.stopped) return;
      var d = { scope: "files", tool: "ws", title: calls.map(function (c) { return c.op + " " + (c.path || "(all)"); }).join(", ").slice(0, 200), text: capText(res.map(function (t, i) { return capText(t, calls[i] && calls[i].op === "read" ? 20000 : 8000, "ws." + (calls[i] ? calls[i].op : "")); }).join("\n\n"), TOOL_CAPS.ws, "workspace results") };
      return post("assist_data", d.title, { data: d }).then(function (k) { answered(k, "assist"); });
    }).catch(function () { fail({ _status: 0 }); });
  }
  // the Workspace view of the chat (admin only): the files, and one file's text
  function wsHTML() {
    var h = '<div class="as-sess"><div class="as-sess__top"><b>' + (A.wsOpen ? '<button type="button" class="as-link" data-as="wsback">' + ico("arrow-left") + "Files</button>" : "Workspace") + "</b>" + (A.wsOpen ? "" : '<button type="button" class="as-btn" data-as="wsreload">Refresh</button>') + "</div>";
    if (A.wsOpen) {
      var f = A.wsFile;
      if (!f) return h + '<p class="as-sess__none">Loading\u2026</p></div>';
      if (f.error) return h + '<p class="as-sess__none">' + E(f.error) + "</p></div>";
      return h + '<p class="as-ws__p"><b>' + E(f.path) + "</b><small>" + kb(f.size) + " \u00b7 changed " + ago(f.updated * 1000) + '</small></p><div class="as-code"><div class="as-acts as-code__h"><span class="as-code__l">' + E(f.path.split("/").pop()) + '</span><button type="button" class="as-act" data-as="wscopy">' + ico("clipboard") + '<span>Copy</span></button><button type="button" class="as-act" data-as="wsdel">' + ico("x") + '<span>Delete</span></button></div><pre class="al-code"><code>' + E(f.text) + "</code></pre></div></div>";
    }
    var L = A.wsList;
    if (!L) return h + '<p class="as-sess__none">Loading\u2026</p></div>';
    if (L.error) return h + '<p class="as-sess__none">' + E(L.error) + "</p></div>";
    h += '<p class="as-ws__use">' + (L.files || []).length + ((L.files || []).length === 1 ? " file" : " files") + " \u00b7 " + kb(L.used || 0) + " of " + kb(L.max || 0) + '. Ask me to create, read or change them, for example \u201cwrite my revision plan to plans/dsa.md\u201d. A file <b>rules.md</b> holds your standing rules for me: I read it at the start of every question.</p>';
    if (!(L.files || []).length) return h + '<p class="as-sess__none">No files yet.</p></div>';
    (L.files || []).forEach(function (x) { h += '<div class="as-sess__i"><button type="button" class="as-sess__b" data-as="wsopen" data-p="' + E(x.path) + '"><b>' + E(x.path) + "</b><small>" + kb(x.size) + " \u00b7 " + ago(x.updated * 1000) + "</small></button></div>"; });
    return h + "</div>";
  }
  function wsLoad() { A.wsList = null; draw(); wsApi({ op: "list" }).then(function (r) { A.wsList = r._status === 200 ? r : { error: r.error || "Could not load the files." }; if (A.view === "ws") draw(); }); }
  function wsOpenFile(p) { A.wsOpen = p; A.wsFile = null; draw(); wsApi({ op: "read", path: p }).then(function (r) { A.wsFile = r._status === 200 ? r : { error: r.error || "Could not open it." }; if (A.view === "ws") draw(); }); }
  // ---- read tools: the AI can read the whole site. [[search: words]] and [[read: key]] (courses and labs), [[my: ...]] (the
  //      user's own progress, notes, bookmarks, labs, routine) and [[admin: ...]] (admin account only). The admin switches each
  //      scope on or off per user and for the site (AI Assist > "What AI Assist may read"); the server enforces it again, so a
  //      scope that is off never reaches the model. The results go back as mode neoco_data/assist_data in the field data.
  //      [[my:]] is Neoco's (progress/account); Assist's learner reads are content-only (search/read).
  var DATA_RE = /\[\[\s*(search|read|my|admin)\s*:\s*([^\]\n]{1,200})\]\]/i;
  function jget(u) { return fetch(u, { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function plainH(h) { var d = document.createElement("div"); d.innerHTML = String(h || "").replace(/<\/(p|li|h\d|div|tr|pre)>|<br\s*\/?>/gi, "$&\n").replace(/<li[^>]*>/gi, "$&- "); return (d.textContent || "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(); }
  function titleScore(title, topic, ws) { var t = (String(title || "") + " " + String(topic || "")).toLowerCase(), n = 0; ws.forEach(function (w) { if (t.indexOf(w) >= 0) n++; }); return n; }
  function gone(what, scope) { return { scope: scope || "content", tool: "read", title: "not found", text: "Nothing was found for \u201c" + what + "\u201d (it may not exist, or this user may not open it)." }; }
  function dSearch(q) {
    var L = lib(), ws = wordsOf(q);
    return Promise.all([SL.searchIndex ? SL.searchIndex() : 0, labIndex("lab/data"), labIndex("labx-lab/data"), jget("sqllab/index.json")]).then(function (r) {
      var out = [];
      (L ? L.findLessons(q, "", 8) : []).forEach(function (f) { out.push(f.key + " | " + f.lesson.title + " | " + f.course.title + " (" + ((f.path && f.path.title) || f.pathSlug) + ")"); });
      var labs = function (list, pre, name) {
        (Array.isArray(list) ? list : []).map(function (x) { return { x: x, s: titleScore(x.title, x.topic, ws) }; }).filter(function (o) { return o.s > 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 4)
          .forEach(function (o) { out.push(pre + o.x.slug + " | " + o.x.title + " | " + name + ", " + (o.x.topic || "") + ", " + (o.x.difficulty || o.x.diff || "")); });
      };
      labs(r[1], "lab:", "DevOps Lab"); labs(r[2], "labx:", "Linux Lab by LabX"); labs(r[3] && r[3].list, "sql:", "SQL Lab");
      return { scope: "content", tool: "search", title: "search: " + q, text: out.length ? "key | title | where\n" + out.join("\n") : "Nothing in the courses or labs matches \u201c" + q + "\u201d." };
    });
  }
  function dRead(arg) {
    var L = lib(), parts = String(arg).split("|"), key = parts[0].trim().replace(/^#\/?/, ""), q = (parts[1] || "").trim(), m = /^(lab|labx|sql):(.+)$/.exec(key);
    var done = function (title, text) { return { scope: "content", tool: "read", title: title, text: String(text).slice(0, 11500) }; };
    if (m && m[1] === "sql") return jget("sqllab/index.json").then(function (idx) {
      var it = ((idx && idx.list) || []).filter(function (x) { return x.slug === m[2]; })[0]; if (!it) return gone(key);
      var kp = it.key.split("/");
      return jget("sqllab/" + kp[1] + ".json").then(function (mm) {
        var p = mm && mm[kp[2]]; if (!p) return gone(key);
        return done(it.title, "SQL Lab: " + it.title + " (" + it.topic + ", " + it.diff + ")\n\n" + plainH(p.task) + "\n\nTables:\n" + JSON.stringify(p.tables || "").slice(0, 3000) + "\n\nHints:\n" + [].concat(p.hints || []).map(plainH).join("\n"));
      });
    });
    if (m) return jget((m[1] === "lab" ? "lab/data/p/" : "labx-lab/data/p/") + encodeURIComponent(m[2]) + ".json").then(function (p) {
      if (!p) return gone(key);
      return done(p.title, (m[1] === "lab" ? "DevOps Lab" : "Linux Lab by LabX") + " problem: " + p.title + " (" + (p.topic || "") + ", " + (p.difficulty || "") + ")\n\nTask:\n" + plainH(p.task) + (p.guide ? "\n\nGuide:\n" + plainH(p.guide) : "") + "\n\nHints:\n" + [].concat(p.hints || []).map(function (h) { return plainH(typeof h === "string" ? h : h && (h.text || h.t) || ""); }).join("\n"));
    });
    var f = SL.byKey && SL.byKey[key];
    if (!f || (SL.account && SL.account.pathOff && SL.account.pathOff(f.pathSlug))) return Promise.resolve(gone(key));
    return (f.lesson.html ? Promise.resolve() : SL.loadCourse(f.path, f.course)).then(function () {
      var d = document.createElement("div"); d.innerHTML = f.lesson.html || "";
      var full = L ? L.plainOf([].slice.call(d.children)) : plainH(f.lesson.html), text = full, head = f.lesson.title + " (" + f.course.title + ")\n\n";
      if (q && L) { var sec = L.bestSection(f.lesson.html || "", q); text = (sec.h ? sec.h + "\n" : "") + sec.text; }
      var cut = text.length > 11000;
      return done(f.lesson.title, head + text.slice(0, 11000) + (cut ? "\n\n(Cut here. Read a part with [[read: " + key + " | words about it]].)" : ""));
    });
  }
  function dMine(arg) {
    var ws0 = String(arg).trim().split(/\s+/), what = (ws0[0] || "progress").toLowerCase(), words = wordsOf(ws0.slice(1).join(" ")), LS = SL.LS.get;
    var ok = function (title, text) { return { scope: "mine", tool: "my", title: "my " + what, text: String(text).slice(0, 11500) }; };
    var titleOf = function (k) { var f = SL.byKey && SL.byKey[k]; return f ? f.lesson.title + " (" + f.course.title + ")" : k; };
    if (what === "notes") {
      var notes = LS("studylab:notes", {}) || {}, ids = Object.keys(notes).sort(function (a, b) { return (notes[b].u || 0) - (notes[a].u || 0); });
      if (words.length) ids = ids.filter(function (id) { var t = ((notes[id].t || "") + " " + (notes[id].b || "")).toLowerCase(); return words.every(function (w) { return t.indexOf(w) >= 0; }); });
      var full = words.length;
      return Promise.resolve(ok("", ids.length ? ids.length + " note" + (ids.length === 1 ? "" : "s") + (full ? " that match" : ", newest first") + ":\n\n" + ids.slice(0, full ? 6 : 15).map(function (id) { var n = notes[id]; return "## " + (n.t || id) + " (" + new Date(n.u || n.c || 0).toISOString().slice(0, 10) + ")\n" + String(n.b || "").slice(0, full ? 1800 : 300); }).join("\n\n") : "No notes" + (full ? " match." : " yet.")));
    }
    if (what === "bookmarks") {
      var starred = LS("studylab:starred", {}) || {}, hl = LS("studylab:highlights", {}) || {}, sk = Object.keys(starred).sort(function (a, b) { return starred[b] - starred[a]; }), hk = Object.keys(hl).sort(function (a, b) { return (hl[b].c || 0) - (hl[a].c || 0); });
      return Promise.resolve(ok("", "Starred lessons (" + sk.length + "):\n" + (sk.slice(0, 25).map(function (k) { return "- " + titleOf(k); }).join("\n") || "none") + "\n\nHighlights (" + hk.length + ", newest first):\n" + (hk.slice(0, 15).map(function (id) { return "- " + String(hl[id].q || "").slice(0, 160) + " \u2014 " + titleOf(hl[id].k); }).join("\n") || "none")));
    }
    if (what === "labs") {
      var solved = function (k) { var v = LS(k, {}); return v && v.solved ? Object.keys(v.solved) : []; };
      return Promise.all([labIndex("lab/data"), labIndex("labx-lab/data")]).then(function (r) {
        var nm = function (list, slug) { var x = (Array.isArray(list) ? list : []).filter(function (y) { return y.slug === slug; })[0]; return x ? x.title : slug; };
        var d = solved("studylab:lab"), lx = solved("studylab:labx"), sq = solved("studylab:sqllab"), hld = LS("studylab:hldLab", {}) || {};
        var hl = Object.keys(hld).map(function (s) { var rs = hld[s] && hld[s].res; if (!rs) return null; var ks = Object.keys(rs), t = ks.reduce(function (a, k) { return a + (rs[k].score || 0); }, 0); return s + ": " + ks.length + "/5 sections evaluated, average " + Math.round(t / ks.length) + "/100" + (hld[s].mine ? " (yours " + Math.round(ks.reduce(function (a, k) { return a + ((hld[s].mine[k] || {}).score || 0); }, 0) / ks.length) + ")" : ""); }).filter(Boolean);
        var ai = LS("studylab:aiFill", {}) || {};
        return ok("", "DevOps Lab solved (" + d.length + "): " + (d.slice(0, 40).map(function (s) { return nm(r[0], s); }).join("; ") || "none") + "\nLinux Lab by LabX solved (" + lx.length + "): " + (lx.slice(0, 40).map(function (s) { return nm(r[1], s); }).join("; ") || "none") + "\nSQL Lab solved: " + sq.length + "\nHLD Lab: " + (hl.join("; ") || "none evaluated") + "\nProblems where AI Assist helped: SQL " + Object.keys(ai.sql || {}).length + ", DevOps " + Object.keys(ai.lab || {}).length + ", LabX " + Object.keys(ai.labx || {}).length);
      });
    }
    // progress (and routine): the numbers the My progress page shows
    var P = null; try { P = SL.mine && SL.stats ? SL.stats.profile(SL.mine.summary(SL.account && SL.account.mine ? SL.account.mine() : null)) : null; } catch (e) { P = null; }
    var by = {}; (SL.flat || []).forEach(function (f) { var k = (f.path && f.path.title) || f.pathSlug; by[k] = by[k] || { n: 0, d: 0 }; by[k].n++; if (SL.done && SL.done.has(f.key)) by[k].d++; });
    var perPath = Object.keys(by).filter(function (k) { return by[k].d; }).map(function (k) { return k + ": " + by[k].d + " of " + by[k].n; }).join("\n");
    var st = P ? P.stats : {}, rt = LS("studylab:routinePlan", null), days = LS("studylab:routine", {}) || {};
    var rtd = Object.keys(days).map(function (r) { return r + ": " + (days[r] || []).length + " days done" + ((days[r] || []).length ? ", last " + days[r].slice().sort().pop() : ""); }).join("; ");
    return Promise.resolve(ok("", "Lessons done: " + (st.lessons || 0) + " (interview questions among them: " + (st.qa || 0) + ")\nLabs solved: DevOps " + (st.lab || 0) + ", LabX " + (st.labx || 0) + ", SQL " + (st.sql || 0) + "\nNotes: " + (st.notes || 0) + "\nStudy streak: " + (P && P.streak ? P.streak.current : 0) + " days (best " + (st.best || 0) + ")\nStudy time in total: " + (SL.stats ? SL.stats.mins(st.studySecs || 0) : "") + (P && P.week ? ", this week " + SL.stats.mins(P.week.secs || 0) : "") + "\n\nBy learning path (done of all):\n" + (perPath || "nothing finished yet") + "\n\nRoutine: " + (rt ? "plan " + (rt.start || "") + " to " + (rt.end || "") + ", " + (rt.hours || "") + " h a day; " : "no plan set; ") + (rtd || "no days ticked yet")));
  }
  function dAdmin(arg) {
    var what = String(arg).trim().split(/\s+/)[0].toLowerCase(), me = SL.account && SL.account.me && SL.account.me();
    var ok = function (text) { return { scope: "admin", tool: "admin", title: "admin " + what, text: String(text).slice(0, 11500) }; };
    if (!me || !me.isAdmin) return Promise.resolve({ scope: "admin", tool: "admin", title: "not allowed", text: "Only the site's admin can read admin data." });
    var ago = function (t) { return t ? SL.stats.ago(t) : "never"; };
    if (what === "users" || what === "usage") {
      return Promise.all([SLSync.api("admin/users"), SLSync.api("admin/ai")]).then(function (r) {
        var us = (r[0] && r[0].users) || [], ai = r[1] || {}, used = {}; (ai.usage || []).forEach(function (x) { used[x[0]] = used[x[0]] || {}; used[x[0]][x[1]] = x[2]; });
        var today = ai.today, tot = 0, lines = us.map(function (u) {
          var P = null; try { P = SL.stats.profile(u); } catch (e) { P = null; } var t = 0, w = 0, per = used[u.id] || {}; Object.keys(per).forEach(function (d) { w += per[d]; }); t = per[today] || 0; tot += t;
          var seen = u.lastLogin || 0; (u.sessions || []).forEach(function (s) { if (s.lastSeen > seen) seen = s.lastSeen; });
          return u.name + " (@" + u.username + ")" + (u.isAdmin ? " [admin]" : "") + (u.disabled ? " [disabled]" : "") + (u.mustChange ? " [must set password]" : "") + ": last seen " + ago(seen) + (P ? "; " + P.stats.lessons + " lessons, labs " + (P.stats.lab + P.stats.labx + P.stats.sql) + ", streak " + P.streak.current + ", this week " + SL.stats.mins(P.week.secs || 0) : "") + "; AI answers today " + t + ", last 7 days " + w;
        });
        return ok(what === "usage" ? "AI answers today (all users): " + tot + " (default " + (ai.daily || "") + " a day each, model " + (ai.model || "site default") + ", effort " + (ai.effort || "default") + ")\n" + lines.join("\n") : us.length + " accounts:\n" + lines.join("\n"));
      });
    }
    if (what === "security") return SLSync.api("admin/logins").then(function (r) {
      var ls = (r && r.logins) || [], bad = ls.filter(function (x) { return !x.ok; }).length;
      return ok("Alerts: " + JSON.stringify((r && r.alerts) || {}) + "\nThe last " + ls.length + " sign-in attempts (" + bad + " failed):\n" + ls.slice(0, 40).map(function (x) { return new Date((x.t || 0) * 1000).toISOString().slice(0, 16).replace("T", " ") + " " + (x.ok ? "ok" : "FAILED") + " " + (x.username || x.ident || "?") + " from " + (x.ip || "?") + (x.note ? " (" + x.note + ")" : ""); }).join("\n"));
    });
    if (what === "requests") return SLSync.api("admin/requests").then(function (r) {
      var rs = (r && r.requests) || [];
      return ok(rs.length + " feature requests:\n" + rs.slice(0, 30).map(function (x) { return "#" + x.id + " [" + x.status + "] " + (x.area || "") + " \u2014 " + x.title + " (by " + (x.who || "?") + "): " + String(x.body || "").slice(0, 200) + (x.note ? " | admin note: " + x.note : ""); }).join("\n"));
    });
    return Promise.resolve(ok("Unknown admin data. Use users, usage, security or requests."));
  }
  // one data read, as data (never rejects: a failure comes back as its own result, as before)
  function fetchData(tool, arg) {
    var p; try { p = tool === "search" ? dSearch(arg) : tool === "read" ? dRead(arg) : tool === "my" ? dMine(arg) : dAdmin(arg); } catch (e) { p = Promise.reject(e); }
    return p.catch(function (e) { return { scope: tool === "my" ? "mine" : tool === "admin" ? "admin" : "content", tool: tool, title: "error", text: "The site could not read that (" + String(e && e.message || e).slice(0, 120) + "). Say so, and answer from what you know." }; });
  }
  function readTool(tool, arg) {
    A.note = { search: "Searching the courses and labs\u2026", read: "Reading\u2026", my: "Looking at your study data\u2026", admin: "Looking at the admin data\u2026" }[tool]; draw(true);
    fetchData(tool, arg).then(function (d) { return post(modeFor("data"), tool + ": " + arg, { data: d }); }).then(function (k) { answered(k, modeFor("")); }, function () { fail({ _status: 0 }); });
  }
  // one independent read for a parallel batch (agentcore assistLoop runs several of these at once and sends
  // one combined follow-up). Each part keeps the shape its single-tool post would have used, so the server
  // sees the same fields: data for search/read/my/admin, lesson (+passages) for lesson, web for web, recall.
  function readOne(call) {
    var tool = call.tool, arg = call.arg;
    if (tool === "search" || tool === "read" || tool === "my" || tool === "admin")
      return fetchData(tool, arg).then(function (d) { return { kind: "data", data: d }; });
    if (tool === "recall") return Promise.resolve({ kind: "recall", recall: recallText(arg) });
    if (tool === "lesson") return lessonLookup(arg).then(function (r) {
      return r ? { kind: "lesson", lesson: r.lesson, go: r.go, ps: r.ps }
        : { kind: "none", text: "lesson lookup for \u201c" + arg + "\u201d: nothing in the course matches." };
    });
    if (tool === "web") return webLookup(arg).then(function (r) { return { kind: "web", web: r.web, src: r.src }; });
    return Promise.resolve({ kind: "none", text: tool + ": not a read tool." });
  }
  // the assistant's notes about the learner 
  function notes(byHand) {
    if (ro() || persona() !== "assist" || (A.busy && byHand)) return; // the learner notes belong to AI Assist
    save(function (v) { v.n = 0; });
    if (byHand) { A.busy = true; A.note = "Writing notes about how you learn\u2026"; A.bad = false; draw(); }
    post("assist_report", "").then(function (j) {
      if (byHand) A.busy = false;
      if (j._status === 200 && j.text) { var nt = replyText(String(j.text).replace(/```[\s\S]*?```/g, "").replace(/\[\[[\s\S]*?\]\]/g, "")).slice(0, 2000); save(function (v) { v.ai = { t: nt, u: Date.now(), n: ((v.ai && v.ai.n) || 0) + 1 }; }); if (byHand) A.note = "Notes updated."; }
      else if (byHand) { A.note = why(j); A.bad = true; }
      if (byHand || A.open) draw();
    }, function () { if (byHand) { A.busy = false; A.note = ""; draw(); } });
  }
  function loadLeft() { // quota + model choices are per persona (for=neoco / for=assist)
    var who = persona(), scope = window.SLSync && SLSync.capture();
    if (!scope || ro() || !SLSync.current(scope)) return;
    var sequence = A.modelSequence = (A.modelSequence || 0) + 1;
    fetch("/api/tutor?info=1&for=" + who, { credentials: "same-origin", cache: "no-store", headers: { "x-assist-owner": String(scope.id) } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (SLSync.current(scope) && sequence === A.modelSequence && j && j.left != null) {
        A.leftBy[who] = j.left;
        recordServerPack(j, who === "neoco" ? "neoco" : surface() || A.surface);
        if (persona() === who) { A.left = j.left; A.limit = j.limit; A.model = j.model; A.effortDef = j.effort || ""; A.choices = j.choices || { models: [], efforts: [] }; if (Array.isArray(A.choices.models)) A.choices.models = A.choices.models.filter(function (m) { return !isGoneModel(m); }); A.providers = (Array.isArray(j.providers) ? j.providers : []).filter(function (x) { return !isGoneModel(x); }); if (A.open) { drawHead(); draw(); drawPick(); } }
      }
    }, function () {});
  }

  document.addEventListener("visibilitychange", function () { if (!document.hidden && A.open) loadLeft(); });
  window.addEventListener("studylab-progress", function () {
    if (!A.open || A.busy || !activeAccount()) return;
    if (persona() === "assist") {
      A.msgs = msgs(); A.savedAssistMsgs = JSON.parse(JSON.stringify(A.msgs));
      draw();
    }
    drawPick();
  });
  window.addEventListener("studylab-account", function () {
    if (activeAccount()) { A.assistActive = undefined; if (A.open) loadLeft(); return; }
    if (A.ctrl) A.ctrl.abort();
    A.postEpoch = (A.postEpoch || 0) + 1;
    A.modelSequence = (A.modelSequence || 0) + 1;
    A.msgs = []; A.files = []; A.choices = null; A.providers = []; A.assistActive = undefined;
    A.savedAssistMsgs = []; A.live = null; A.agenda = null; A.busy = false;
    if (A.open) draw();
  });

  // ---------------------------------------------------------------- the panel
  function chips() {
    var surf = surface(), p = provider(), k = p ? p.kind : /^#\/hld-lab/.test(location.hash || "") ? "hld-lab" : /^#\/sql-lab/.test(location.hash || "") ? "sql-lab" : "", out = [];
    if (persona() === "neoco") {
      // Neoco chips: deliberately minimal (the owner removed Neoco suggestion chips from the admin
      // page) - four site-help cards in the empty state only, never a chip row under answers.
      if (A.sel) out.push(["Explain this simply", "Explain the selected text simply", 1]);
      out.push(
        ["What should I learn next?", "What should I learn next on this site? Look at my progress and suggest the next lesson or lab.", 1],
        ["Find a lesson", "Find me a lesson on this site. Ask me the topic if I have not said it, then open the best lesson.", 1],
        ["My progress", "How am I doing? Show my progress on this site and what to focus on.", 1],
        ["How does this site work?", "How does this website work? Explain the paths, courses, labs, notes and my account, briefly.", 1]);
      return out;
    }
    if (!surf) return out; // Assist off-surface: the handoff card, no chips
    // [label, question, 1 = it is about the page, so the page goes with it]
    if (A.sel) out.push(["Explain this simply", "Explain the selected text simply", 1]);
    if (surf === "editor") out.push(
      ["Explain my code", "Explain my code step by step: what it does, and where it could go wrong.", 1],
      ["Debug this", "Debug my code: find the bug (or why the last run failed) and show the smallest fix.", 1],
      ["Review my code", "Review my code like a senior engineer: correctness, edge cases, complexity and style.", 1],
      ["Give me a hint", "Give me one hint for this problem. Do not give the full solution yet.", 1]);
    else if (surf === "dsa") out.push(
      ["Give me a hint", "Give me one hint for the problem I am looking at. Do not give the full solution yet.", 1],
      ["Approach", "What approach should I use for this problem, and why? Outline it, no code yet.", 1],
      ["Complexity", "What time and space complexity should I aim for here, and what makes it hard to do better?", 1],
      ["What should I practise next?", "Looking at this sheet, what should I practise next, and why?", 1]);
    else if (k === "hld-lab") out.push(["Review my design", "Review my design so far: what is missing or wrong, step by step?", 1], ["Check my capacity math", "Check my capacity estimates and show the corrected math.", 1], ["Draw the architecture", "Draw the architecture for this design on my board and explain each box.", 1], ["How do I start?", "How do I start this design? Explain the first step.", 1]);
    else if (k === "sql-lab") out.push(["Give me a hint", "Give me one hint for this SQL problem. Do not give the full query yet.", 1], ["Explain my query", "Explain what my query does, row by row, and where it could go wrong.", 1], ["Why is it wrong?", "Why does my query give the wrong result? Show the smallest fix.", 1], ["How do I start?", "How do I start this problem? Explain the first step.", 1]);
    else out.push(["How do I start?", "How do I start this lab? Explain the first step.", 1], ["Explain my terminal", "Explain what my last commands did and what their output means.", 1], ["Why did a check fail?", "Why did my last check fail and what should I run?", 1], ["Show the solution", "Show me the full solution and explain every command.", 1]);
    if (A.msgs.some(function (m) { return m.r === "a" && !m.e; })) out.unshift(["I don\u2019t get it", "I don't get it. Explain it another way, simpler, with an everyday example."]);
    if (A.agenda && !agendaComplete()) out.unshift(["Quiz me", "Quiz me on " + A.agenda.topic], ["Critique my design", "Critique my design for " + A.agenda.topic]);
    if (A.agenda && agendaComplete()) out.unshift(["Quiz me", "Quiz me on " + A.agenda.topic], ["Critique my design", "Critique my design for " + A.agenda.topic]);
    out.push(["Simpler please", "Explain that again in simpler words."], ["Show a diagram", "Show it as a small diagram."], ["Real example", "Give me a real-world example."]);
    return out;
  }
  // the answer while it streams in: the same row the finished answer will use, with a caret,
  // so nothing jumps when it lands. Never saved; clearPartial() drops it on done/fail/Stop.
  // ---- citations: an answer taught from lesson passages cites them as [P1]..[Pk]. In the rendered answer each
  //      citation is a small superscript chip naming its section (title tooltip), and the passages are listed
  //      under the answer. This runs on the markdown renderer's output, which is already escaped, and skips
  //      code blocks and inline code, so a [P1] in code stays code and nothing here can inject markup: the
  //      only text put into the chip is escaped again with E().
  function citeChip(n, ps) {
    var p = ps && ps[n - 1];
    if (!p) return null;
    var label = (p.title || "Lesson") + (p.section ? " \u2014 " + p.section : "");
    return '<sup class="as-cite" title="' + E(label) + '" aria-label="Source P' + n + ": " + E(label) + '">P' + n + "</sup>";
  }
  function citeHTML(html, ps) {
    if (!ps || !ps.length) return String(html || "").split(/(<pre[\s\S]*?<\/pre>|<code>[\s\S]*?<\/code>)/g)
      .map(function (part, i) { return i % 2 ? part : part.replace(/\[P\d{1,2}(?:\s*,\s*P\d{1,2})*\]/g, ""); }).join(""); // no passages: a stray [P1] is not a citation
    return String(html || "").split(/(<pre[\s\S]*?<\/pre>|<code>[\s\S]*?<\/code>)/g).map(function (part, i) {
      if (i % 2) return part; // a code block or inline code: left exactly as it is
      return part.replace(/\[P(\d{1,2})((?:\s*,\s*P\d{1,2})*)\]/g, function (m, first, rest) {
        var nums = [first].concat(rest ? rest.match(/\d{1,2}/g) || [] : []), chips = nums.map(function (n) { return citeChip(+n, ps); });
        return chips.filter(Boolean).join(""); // invented labels (e.g. [P9]) stripped, valid chips kept
      });
    }).join("");
  }
  function sourcesHTML(m) { // the passages this answer was taught from, under it
    if (!m.ps || !m.ps.length) return "";
    var cited = {};
    String(m.t || "").replace(/\[P(\d{1,2})/g, function (x, n) { cited[+n] = 1; return x; });
    return '<div class="as-psrc"><span>From the course</span><ol>' + m.ps.map(function (p, i) {
      return "<li" + (cited[i + 1] ? ' class="is-cited"' : "") + '><sup class="as-cite">P' + (i + 1) + "</sup> " + E(p.title || "Lesson") +
        (p.section ? ' <span class="as-psrc__s">\u2014 ' + E(p.section) + "</span>" : "") + "</li>";
    }).join("") + "</ol></div>";
  }
  function mdFallback(text) { // no markdown lib loaded: paragraphs + visible section headings, never raw ##
    return String(text || "").split(/\n{2,}/).map(function (para) {
      var lines = para.split("\n"), out = [], buf = [];
      function flush() { if (buf.length) { out.push("<p>" + buf.map(E).join("<br>") + "</p>"); buf = []; } }
      lines.forEach(function (line) {
        var h = /^\s*#{1,6}\s+(.+?)\s*$/.exec(line);
        if (h) { flush(); out.push('<h3 class="as-sechead">' + E(h[1]) + "</h3>"); }
        else if (line.trim()) buf.push(line);
      });
      flush(); return out.join("");
    }).join("");
  }
  function partialHTML() {
    var L = lib();
    var pch = A.agenda && A.agendaSentChapter != null && !A.checkAnswer
      ? { n: A.agendaSentChapter + 1, total: A.agenda.items.length, title: chapterTitleAt(A.agenda, A.agendaSentChapter) } : null;
    return '<div class="as-m as-m--a is-streaming" id="asPartial"><div class="as-who">' + SPARK + "<b>" + personaName() + '</b></div><div class="as-b">' + chapterHeadHTML(pch) +
      citeHTML(L ? L.md(hideQuizSecrets(stripMarkers(A.partial)), codeLang()) : mdFallback(hideQuizSecrets(stripMarkers(A.partial))), A.citePs) + "</div></div>";
  }
  function clearPartial() { A.partial = ""; if (A.partialT) { clearTimeout(A.partialT); A.partialT = null; } }
  function showPartial(text) {
    if (!A.busy || A.stopped) return;
    A.partial = SL.agent.partialView(text); // tool tags and the actions block stay hidden
    if (A.partialT) return; // redraw at most every 60ms, however fast the chunks arrive
    var paint = function () {
      A.partialT = null;
      if (!A.busy || !A.el || A.view !== "chat") return;
      var row = A.el.querySelector("#asPartial"), log = A.el.querySelector("#asLog");
      if (!row) { if (A.partial) draw(true); return; } // first words: swap the typing row for the draft
      var near = log.scrollHeight - log.scrollTop - log.clientHeight < 140;
      var L = lib();
      row.querySelector(".as-b").innerHTML = citeHTML(L ? L.md(hideQuizSecrets(stripMarkers(A.partial)), codeLang()) : mdFallback(hideQuizSecrets(stripMarkers(A.partial))), A.citePs);
      if (near) log.scrollTop = log.scrollHeight; // follow only if the learner is already at the end
    };
    paint();
    A.partialT = setTimeout(paint, 60);
  }
  function msgHTML(m, i) {
    var L = lib();
    if (m.h) return "";
    if (m.r === "a" && isWelcomeTemplate(m.t)) return ""; // old saved greeting: not rendered
    if (m.r === "u") return '<div class="as-m as-m--u"><div class="as-b">' + E(String(m.t || '').replace(/\n\n\[(?:That is my answer|Teach only chapter|Quiz on|Adversarial critique|Stay on)[\s\S]*\]$/, '')) + "</div>" + (m.s ? '<div class="as-on">About: \u201c' + E(m.s) + "\u201d</div>" : "") + (m.f && m.f.length ? '<div class="as-on">' + CLIP + " " + E(m.f.join(", ")) + "</div>" : "") + "</div>";
    var cleanT = stripMarkers(m.t); // old saved chats included
    var bodyNorm = normText(cleanT), seenCap = {};
    var capLines = (m.lines || []).map(function (l) { return { t: stripMarkers(l && l.t), k: l && l.k }; })
      .filter(function (l) {
        var n = normText(l.t);
        if (!l.t || seenCap[n]) return false;
        seenCap[n] = 1;
        return !(n.length >= 12 && bodyNorm.indexOf(n) >= 0); // caption already in the answer text
      });
    var quiz = parseQuiz(cleanT);
    var body = citeHTML(L ? L.md(quiz ? quiz.rest : cleanT, codeLang()) : mdFallback(quiz ? quiz.rest : cleanT), m.ps) + (quiz ? quizHTML(quiz) : "");
    return '<div class="as-m as-m--a' + (m.e ? " is-err" : "") + '" data-i="' + i + '"><div class="as-who">' + SPARK + "<b>" + personaName() + '</b></div><div class="as-b">' + chapterHeadHTML(m.ch) + body +
      (capLines.length ? liveHTML(capLines, false) : "") + (m.acts && m.acts.length ? (!capLines.length && m.acts.some(function (a) { return a && a.why; }) ? '<details class="as-steps"><summary>What I did and why (' + m.acts.filter(function (a) { return a && a.why; }).length + " steps)</summary><ol>" + m.acts.filter(function (a) { return a && a.why; }).map(function (a) { return "<li><b>" + E(a.say || label(a)) + "</b>" + (L ? L.md(stripMarkers(String(a.why)), codeLang()) : E(stripMarkers(String(a.why)))) + "</li>"; }).join("") + "</ol></details>" : "") +
        '<div class="as-go"><button type="button" class="as-btn" data-as="replay" data-i="' + i + '">' + ico("play") + "Show me on the page again</button></div>" : "") +
      (m.op ? '<div class="as-go"><button type="button" class="as-btn" data-as="goto" data-i="' + i + '">' + ico("arrow-right") + "Open: " + E(m.op.t) + "</button></div>" : "") +
      (m.go ? '<div class="as-go"><button type="button" class="as-btn as-btn--go" data-as="open" data-i="' + i + '">' + ico("book") + "Open the lesson" + (m.go.t ? ": " + E(m.go.t) : "") + "</button></div>" : "") +
      sourcesHTML(m) +
      (m.src && m.src.length ? '<p class="as-src">Sources: ' + m.src.map(function (s) { return '<a href="' + E(s.url) + '" target="_blank" rel="noopener noreferrer">' + E((L ? L.hostOf(s.url) : s.url)) + "</a>"; }).join(", ") + "</p>" : "") + "</div>" +
      (m.e ? (promisesRetry(cleanT) ? '<div class="as-mbar"><button type="button" class="as-act" data-as="retry">' + ico("reset") + "Retry</button></div>" : "")
           : '<div class="as-mbar"><button type="button" class="as-mb" data-as="copyall" data-i="' + i + '" title="Copy the answer" aria-label="Copy the answer">' + ico("clipboard") + '</button><button type="button" class="as-mb" data-as="retry" title="Ask again" aria-label="Ask again">' + ico("reset") + "</button></div>") + "</div>";
  }
  function codeActs(box) { // Copy, Run in terminal, Use in editor under each code block of the answers
    var p = provider();
    [].forEach.call(box.querySelectorAll(".as-m--a[data-i]"), function (el) { // saved answers only, not the streaming draft
      var m = A.msgs[+el.getAttribute("data-i")]; if (!m) return;
      var bl = SL.assistLib ? SL.assistLib.blocks(m.t, "") : [];
      [].forEach.call(el.querySelectorAll("pre.al-code"), function (pre, k) {
        var b = bl[k]; if (!b || !b.code.trim()) return;
        if (b.tag === "plan") { // the AI's plan: a checklist, ticked where the line starts with - [x]
          var ul = document.createElement("ul"); ul.className = "as-plan"; ul.setAttribute("aria-label", "Plan");
          ul.innerHTML = b.code.split("\n").filter(function (x) { return x.trim(); }).map(function (x) {
            var dn = /^\s*[-*]\s*\[[xX]\]/.test(x), t = x.replace(/^\s*[-*]\s*\[[ xX]?\]\s*/, "").replace(/^\s*[-*]\s+/, "");
            return '<li' + (dn ? ' class="is-done"' : "") + '><span class="as-plan__b" aria-hidden="true">' + (dn ? ico("check") : "") + '</span><span>' + (dn ? '<span class="as-sr">Done: </span>' : "") + E(t) + "</span></li>";
          }).join("");
          pre.parentNode.replaceChild(ul, pre); return;
        }
        var shell = /^(bash|sh|shell|console|zsh|terminal|)$/.test(b.tag || "");
        var wrap = document.createElement("div"); wrap.className = "as-code"; pre.parentNode.insertBefore(wrap, pre); wrap.appendChild(pre);
        var bar = document.createElement("div"); bar.className = "as-acts as-code__h";
        bar.innerHTML = '<span class="as-code__l">' + E(b.tag || (shell ? "shell" : "code")) + "</span>" + '<button type="button" class="as-act" data-as="copy">' + ico("clipboard") + "<span>Copy</span></button>" +
"" +
          (persona() === "assist" && p && p.put && !shell && b.tag !== "text" ? '<button type="button" class="as-act" data-as="put">' + ico("code") + "Use in editor</button>" : "");
        bar.setAttribute("data-code", "");
        bar._code = b.code;
        wrap.insertBefore(bar, pre);
      });
    });
  }
  // a full chat window (the default) or a panel at the side of the page; in the code editor the default is the side panel, so the
  // code stays in view while you ask (an explicit choice with the size button is kept everywhere)
  function full() { var w = st().w || "side"; return w !== "side" && !A.dock; } // the side panel by default (Dec 2026); the size button keeps your choice
  function listHTML() {
    var s = sessions().filter(function (x) { return x.c && x.c.length; }).sort(function (a, b) { return b.u - a.u; }), cur = activeId(st()), day = 86400000, t0 = new Date().setHours(0, 0, 0, 0), g = "";
    var grp = function (u) { return u >= t0 ? "Today" : u >= t0 - day ? "Yesterday" : u >= t0 - 6 * day ? "Last 7 days" : "Older"; }, last = "";
    var dis = A.busy ? ' disabled title="Wait for this answer, or press Stop"' : "";
    var h = '<div class="as-sess"><div class="as-sess__top"><b>' + (persona() === "neoco" ? "Neoco AI chats" : "Chats") + '</b>' +
      '<button type="button" class="as-ib as-pane__close" data-as="paneclose" aria-label="Close chats">' + ico("x") + "</button></div>" +
      '<button type="button" class="as-btn as-btn--go as-pane__new" data-as="new"' + dis + ">+ New chat</button>";
    if (!s.length) return h + '<p class="as-sess__none">No ' + personaName() + ' chats yet. Ask something and it is saved here.</p></div>';
    s.forEach(function (x) {
      var gg = grp(x.u); if (gg !== last) { h += '<p class="as-sess__g">' + gg + "</p>"; last = gg; }
      var n = x.c.filter(function (m) { return !m.h; }).length;
      if (A.renaming === x.id) {
        h += '<div class="as-sess__i' + (x.id === cur ? " is-on" : "") + '"><input class="as-ren" data-as-ren="' + E(x.id) +
             '" maxlength="60" value="' + E(x.t) + '" aria-label="Chat name"></div>';
        return;
      }
      h += '<div class="as-sess__i' + (x.id === cur ? " is-on" : "") + '"><button type="button" class="as-sess__b" data-as="opens" data-id="' + E(x.id) + '"' +
        (x.id === cur ? ' aria-current="true"' : "") + dis + "><b>" + E(x.t) + "</b><small>" + ago(x.u) + " \u00b7 " + n + " message" + (n === 1 ? "" : "s") + '</small></button>' +
        '<button type="button" class="as-sess__x" data-as="rens" data-id="' + E(x.id) + '" aria-label="Rename this chat" title="Rename this chat"' + dis + ">" + ico("pencil") + "</button>" +
        '<button type="button" class="as-sess__x" data-as="dels" data-id="' + E(x.id) + '" aria-label="Delete this chat" title="Delete this chat">' + ico("x") + "</button></div>";
    });
    return h + "</div>";
  }
  function paneStatic() { return full() && innerWidth >= 1100; } // left pane is a column, not a drawer
  function optsStatic() { return full() && innerWidth >= 1280; } // right options pane likewise (narrower screens: drawer, chat keeps the width)
  function placeAssistOptions() {
    if(!A.el||persona()!=="assist"||!A.opts)return;
    var main=A.el.querySelector(".as-main"), form=A.el.querySelector("#asForm"), trigger=A.el.querySelector(".as-composer-mode"), opts=A.el.querySelector("#asOpts");
    if(!main||!form||!trigger||!opts||!main.getBoundingClientRect||!form.getBoundingClientRect)return;
    var mr=main.getBoundingClientRect(), fr=form.getBoundingClientRect(), tr=trigger.getBoundingClientRect();
    var width=Math.min(320,Math.max(0,mr.width-16)), composerVisible=!form.hidden&&fr.height>0;
    var bottom=composerVisible?Math.max(8,mr.bottom-fr.top+8):8;
    opts.style.setProperty("--kc-opts-width",width+"px");
    opts.style.setProperty("--kc-opts-left",Math.max(8,Math.min(tr.left-mr.left,mr.width-width-8))+"px");
    opts.style.setProperty("--kc-opts-bottom",bottom+"px");
    opts.style.setProperty("--kc-opts-height",Math.max(80,mr.height-bottom-12)+"px");
  }
  function syncPanes() { // classes/aria/inert only; drawPane also rewrites the chat list
    if (!A.el) return;
    A.el.classList.toggle("is-pane", !!A.pane && !A.handoff);
    A.el.classList.toggle("is-opts", !!A.opts && !A.handoff);
    A.el.classList.toggle("is-drawer", !A.handoff &&
      ((!!A.pane && !paneStatic()) || (persona()!=="assist" && !!A.opts && !optsStatic()))); // scrim only over a drawer
    A.el.querySelectorAll('[data-as="chats"]').forEach(function (tog) {
      tog.setAttribute("aria-expanded", String(!!A.pane && !A.handoff));
      tog.classList.toggle("is-on", !!A.pane && !A.handoff);
    });
    A.el.querySelectorAll('[data-as="opts"]').forEach(function (tog) {
      tog.setAttribute("aria-expanded", String(!!A.opts && !A.handoff));
      tog.classList.toggle("is-on", !!A.opts && !A.handoff);
    });
    var pane = A.el.querySelector(".as-pane"), opts = A.el.querySelector(".as-opts");
    if (pane) { pane.setAttribute("aria-hidden", String(!A.pane || !!A.handoff)); pane.inert = !A.pane || !!A.handoff; }
    if (opts) {
      var host=persona()==="assist"?A.el.querySelector(".as-main"):A.el;
      if(host&&opts.parentNode!==host)host.appendChild(opts);
      opts.setAttribute("aria-hidden",String(!A.opts||!!A.handoff)); opts.inert=!A.opts||!!A.handoff;
      if(persona()==="assist") {opts.hidden=!A.opts||!!A.handoff; opts.setAttribute("role","dialog"); placeAssistOptions();}
      else {opts.hidden=false;opts.removeAttribute("role");}
    }
    var cm=A.el.querySelector(".as-composer-mode"); if(cm&&persona()==="assist")cm.setAttribute("aria-expanded",String(!!A.opts&&!A.handoff));
  }
  function drawPane() {
    if (!A.el) return;
    syncPanes();
    var list = A.el.querySelector(".as-pane__list");
    if (!list) return;
    var ren = list.querySelector("[data-as-ren]");
    if (A.renaming && ren && document.activeElement === ren) return; // keep typing
    list.innerHTML = listHTML(); // nav + apps above the list are static (build)
  }
  function drawOpts() { syncPanes(); }
  function focusToggle(action) {
    setTimeout(function () {
      var n = A.el && Array.prototype.find.call(A.el.querySelectorAll('[data-as="' + action + '"]'),
        function (b) { return b.offsetParent !== null; });
      if (n) n.focus();
    }, 60);
  }
  function setPane(open, focus) {
    A.pane = !!open;
    if (A.pane && !paneStatic()) A.opts = false; // one drawer at a time over the chat
    if (paneStatic()) save(function (v) { v.pn = A.pane ? 1 : 0; });
    drawPane();
    if (focus === "pane") setTimeout(function () {
      var n = A.el && A.el.querySelector(".as-pane__new"); if (n) n.focus();
    }, 60);
    else if (focus) focusToggle("chats");
  }
  function setOpts(open, focus) {
    if(open&&persona()==="assist"){setAssistEffortOpen(false,false);if(A.mpop)togglePop(false);closeComposerMenu();}
    A.opts = !!open;
    if (persona()!=="assist" && A.opts && !optsStatic() && !paneStatic()) A.pane = false; // one drawer at a time
    if (persona()!=="assist" && optsStatic()) save(function (v) { v.op = A.opts ? 1 : 0; });
    drawOpts();
    if (focus === "opts") setTimeout(function () {
      var n = A.el && A.el.querySelector(".as-opts__close"); if (n) n.focus();
    }, 60);
    else if (focus) focusToggle("opts");
  }
  function closeDrawers() { // a view change in the centre: drawers close, static panes stay
    if (!paneStatic()) A.pane = false;
    if (persona()==="assist"||!optsStatic()) A.opts = false;
    syncPanes();
  }
  function commitRename(id, value) {
    var t = String(value || "").trim().slice(0, 60);
    save(function (v) {
      sessionsOf(v).forEach(function (x) {
        if (x.id !== id) return;
        if (t) { x.t = t; x.rn = 1; } else { delete x.rn; x.t = titleOf(x.c); }
      });
    });
    A.renaming = null; drawPane();
  }
  function dockW() { // total docked width: saved drag wins, an old <=460 save was the pre-split default
    var saved = st().sw, def = innerWidth >= 1280 ? 720 : innerWidth >= 1024 ? 640 : Math.round(innerWidth * 0.78);
    return Math.max(480, Math.min(Math.min(980, innerWidth - 24), saved > 460 ? saved : def));
  }
  function drawHead() {
    var f = full(), sz = A.el.querySelector("#asSize");
    A.el.classList.toggle("is-full", f); A.el.classList.toggle("is-mini", !!A.mini); document.body.classList.toggle("as-mini", !!A.mini);
    // docked like a browser side panel, but much wider (fix-ui2 B): --as-w is the
    // TOTAL panel width (rail inside it); the page narrows beside it on wide screens
    var side = A.open && !f && innerWidth >= 700, w = dockW();
    A.el.classList.toggle("is-side", side); document.body.classList.toggle("has-assist-side", side);
    A.el.classList.toggle("is-handoff", !!A.handoff);
    document.documentElement.style.setProperty("--as-w", side ? w + "px" : "0px");
    syncPanes();
    if (sz) { sz.innerHTML = ico(f ? "collapse" : "expand"); sz.title = f ? "Show the page next to the chat" : "Full chat window"; sz.setAttribute("aria-label", sz.title); }
    var left = A.el.querySelector(".as-left"); if (left) left.textContent = A.left != null ? personaName() + ": " + A.left + " answers left today" : "";
    // header: current persona's name + one switch link to the other agent (same button as before)
    var title = A.el.querySelector(".as-head__t b"); if (title) title.textContent = personaName();
    A.el.setAttribute("aria-label", personaName());
    A.el.classList.toggle("is-neoco", persona() === "neoco");
    var sw = A.el.querySelector("[data-as=animave]");
    if (sw) {
      var other = persona() === "assist" ? "neoco" : "assist";
      sw.hidden = false;
      sw.title = "Switch to " + personaName(other); sw.setAttribute("aria-label", "Switch to " + personaName(other));
      var swt = sw.querySelector("span"); if (swt) swt.textContent = personaName(other);
    }
    var on = A.el.querySelector(".as-head__on"); if (on) on.textContent = A.left != null ? A.left + " left today" : "";
    var inp = A.el.querySelector("#asIn");
    if (inp) { inp.placeholder = persona() === "neoco" ? "Ask Neoco \u00b7 / for modes" : "Ask anything…"; inp.setAttribute("aria-label", "Ask " + personaName()); }
    var grip = A.el.querySelector(".as-grip"); if (grip) grip.setAttribute("aria-label", "Resize " + personaName());
    drawPack();
  }
  function selectHTML(id, list, cur) { return '<select id="' + id + '">' + list.map(function (o) { return '<option value="' + o[0] + '"' + ((cur || "auto") === o[0] ? " selected" : "") + ">" + E(o[1]) + "</option>"; }).join("") + "</select>"; }
  function memHTML() {
    var mm = memLoad();
    var rows = mm.items.map(function (it, i) {
      return '<li class="as-mem__row"><span><b>' + E(it.t) + "</b> <small>" + E(it.k) + (it.mastered ? " \u00b7 mastered" : "") + "</small><br>" + E(it.txt) + '</span>' +
        '<button type="button" class="as-btn" data-as="memforget" data-i="' + i + '" aria-label="Forget: ' + E(it.txt) + '">Forget</button></li>';
    }).join("");
    return '<div class="as-me__notes as-mem"><b>What I remember</b>' +
      (rows ? '<ul class="as-mem__l">' + rows + "</ul>" : '<p class="as-me__i">Nothing saved yet. When you get stuck on a topic, I can remember what helped.</p>') +
      '<div class="as-mem__acts"><button type="button" class="as-btn" data-as="memoff" aria-pressed="' + mm.off + '">' + (mm.off ? "Memory paused \u2014 resume" : "Pause memory") + "</button>" +
      (mm.items.length ? '<button type="button" class="as-btn" data-as="memclear">Forget everything</button>' : "") + "</div></div>";
  }
  function memChipHTML() { // R2 consent chip / remembered-undo, under the chat
    var pending = memory.pending(), notice = memory.notice();
    if (pending.length) {
      var it = pending[0];
      return '<div class="as-memchip" role="group" aria-label="Remember this?"><span>Remember this for next time? <b>' +
        E(it.t) + "</b> \u2014 " + E(it.txt) + '</span><span class="as-memchip__acts">' +
        '<button type="button" class="as-btn as-btn--go" data-as="memsave">Save</button>' +
        '<button type="button" class="as-btn" data-as="memno">No</button>' +
        '<button type="button" class="as-btn" data-as="memnever">Never ask</button></span></div>';
    }
    if (notice && notice.items && notice.items.length) {
      return '<div class="as-memchip" role="status"><span>Remembered: <b>' + E(notice.items[0].t) + "</b> \u2014 " +
        E(notice.items[0].txt) + '</span><span class="as-memchip__acts">' +
        '<button type="button" class="as-btn" data-as="memundo">Undo</button></span></div>';
    }
    return "";
  }
  function contextHTML() { // included-context breakdown when the server sends it (counts/labels only)
    var c = A.lastContext, info = contextInfo();
    if (!c) return '<details class="as-me__notes as-ctx"><summary>Context</summary><p class="as-me__i">~' + info.pct.toFixed(1) + "% \u00b7 ~" + info.tokens.toLocaleString() + " / " + info.limit.toLocaleString() + " tokens (local estimate incl. system + packs; the server has not sent a breakdown for this chat).</p></details>";
    var rows = (c.parts || []).map(function (p) { return E(p.name) + " " + (+p.tokens || 0) + " tok"; }).join(" \u00b7 ");
    return '<details class="as-me__notes as-ctx"><summary>Context' + (isAdmin() ? " (admin)" : "") + '</summary><p class="as-me__i">' +
      info.pct.toFixed(1) + "% \u00b7 " + info.tokens.toLocaleString() + " / " + info.limit.toLocaleString() + " tokens" +
      (c.packs ? "<br>packs: " + E((c.packs || []).join(", ") || "legacy") : "") +
      (c.slash ? " \u00b7 slash " + E(c.slash) : "") + (c.playbook ? " \u00b7 playbook " + E(c.playbook) : "") +
      (c.model ? "<br>model: " + E(c.model) + (c.fallback ? " \u00b7 fallback " + E(c.fallback) : "") : "") +
      ((c.steeringTokens || c.systemTokens || c.memoryChars) ? "<br>steering " + (+c.steeringTokens || 0) + " tok \u00b7 system " + (+c.systemTokens || 0) + " tok \u00b7 passages " +
        (c.passages ? c.passages.count : 0) + " \u00b7 memory " + (+c.memoryChars || 0) + " chars" : "") +
      (rows ? "<br>" + rows : "") + "</p></details>";
  }
  function meHTML() {
    var L = lib(), me = st(), p = prefs(), ai = me.ai && me.ai.t;
    return '<div class="as-me">' +
      (persona() === "neoco"
        ? '<p class="as-me__i">I am Neoco AI, the helper for the whole website: finding lessons and labs, your progress, your account, and what to learn next. In the code editor, DSA sheet and labs, AI Assist takes over for the work itself.</p>'
        : '<p class="as-me__i">I have no rules of my own. Tell me in the chat what to do, when and how, and I keep it: after every chat I write down what you taught me and use it next time.</p>') +
      '<label>My level' + selectHTML("asLevel", LEVELS, p.level) + "</label>" +
      '<label>How I like to learn' + selectHTML("asStyle", STYLES, p.style) + "</label>" +
      '<label>Answer in' + selectHTML("asLang", LANGS, p.lang) + "</label>" +
      '<label class="as-me__tog"><input type="checkbox" data-as-checkpause' + (checkPauseOn() ? " checked" : "") +
        '> Pause after each chapter for its Check question (answering continues the lesson)</label>' +
      '<label>How fast I work on the page' + selectHTML("asPace", PACES, pace()) + "</label>" +
      '<label>About me, and what is hard for me<textarea id="asAbout" maxlength="1200" placeholder="For example: I am in class 12, new to coding. Long theory confuses me; small examples help.">' + E((me.me && me.me.t) || "") + "</textarea></label>" +
      memHTML() + contextHTML() +
      (persona() === "assist" ? '<div class="as-me__notes"><b>What you taught me</b>' + (ai ? '<div class="as-me__ai">' + (L ? L.md(ai, "") : E(ai)) + "</div>" : '<p class="as-me__i">No notes yet. They are written after a few questions, or press the button.</p>') +
      '<button type="button" class="as-btn" data-as="notes"' + (A.busy ? " disabled" : "") + ">Update my notes now</button></div>" : "") +
      '<p class="as-left"></p><button type="button" class="as-btn as-btn--go" data-as="chat">Back to the chat</button></div>';
  }
  function build() {
    if (A.built) return;
    A.built = true; A.persona = routePersona(); save(function (v) { sessionsOf(v, "assist"); }); A.msgs = msgs(); if (persona() === "assist") A.savedAssistMsgs = JSON.parse(JSON.stringify(A.msgs)); A.chatSum = chatSum(); loadChatExtras(); // an older single chat becomes the first Assist chat
    var fab = document.createElement("button");
    fab.type = "button"; fab.className = "as-fab"; fab.id = "asFab"; fab.setAttribute("aria-label", "Neoco AI: ask about this website"); fab.title = "Neoco AI: ask about this website"; // syncFab names the persona this route opens
    fab.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg><span>AI</span>';
    fab.onclick = function () { openPanel(); };
    var el = document.createElement("aside");
    el.className = "as"; el.id = "asPanel"; el.hidden = true; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "AI Assist");
    /* KiroCrew split layout (fix-ui2 B): LEFT rail+pane (nav, teacher apps,
       chats), CENTER navbar + chat (flex-1) + composer, RIGHT options pane
       (persona, agent/project/context/model, pack, option rows). Static
       columns on laptop full; navbar-toggled drawers on phone/docked.
       Every ID and data-as action below is the pre-split one, moved only. */
    el.innerHTML = '<div class="as-grip" role="separator" aria-orientation="vertical" aria-label="Resize AI Assist" tabindex="0"></div>' +
      '<nav class="as-navrail" aria-label="AI Assist navigation"><span class="as-navrail__mark" aria-hidden="true">' + fab.querySelector("svg").outerHTML + "</span>" +
        '<button type="button" class="as-navrail__b" data-as="chats" title="Chats" aria-label="Chats" aria-expanded="false" aria-controls="asChats">' + ico("message") + "<span>Chats</span></button>" +
        '<button type="button" class="as-navrail__b" data-as="new" title="New chat" aria-label="New chat">' + ico("pen-square") + "<span>New</span></button>" +
        appBtns("as-navrail__b") +
        '<button type="button" class="as-navrail__b" data-as="board" title="Board" aria-label="Board: open the Excalidraw Assist board">' + ico("board") + "<span>Board</span></button>" +
        '<button type="button" class="as-navrail__b" data-as="lessons" title="Lessons" aria-label="Lessons: back to Study Lab lessons">' + ico("book-open") + "<span>Lessons</span></button>" +
        '<button type="button" class="as-navrail__b" data-as="memory" title="Memory" aria-label="Memory: what Assist remembers">' + ico("brain") + "<span>Memory</span></button>" +
        '<button type="button" class="as-navrail__b" data-as="pace" title="Pace" aria-label="Pace: how fast Assist works">' + ico("clock") + "<span>Pace</span></button>" +
        '<span class="as-navrail__sp"></span>' +
        '<button type="button" class="as-navrail__b" data-as="opts" title="Options" aria-label="Options: pack, model and controls" aria-expanded="false" aria-controls="asOpts">' + ico("sliders") + "<span>Options</span></button>" +
        '<button type="button" class="as-navrail__b" data-as="settings" title="Settings" aria-label="Settings: how Assist teaches you">' + ico("settings") + "<span>Settings</span></button></nav>" +
      /* left pane: nav + apps (where the rail hides) above the chat list */
      '<aside class="as-pane" id="asChats" aria-hidden="true" aria-label="Chats and apps">' +
        '<div class="as-pane__nav">' +
        '<button type="button" class="as-navrow" data-as="board" title="Board" aria-label="Board: open the Excalidraw Assist board">' + ico("board") + "<span>Board</span></button>" +
        '<button type="button" class="as-navrow" data-as="lessons" title="Lessons" aria-label="Lessons: back to Study Lab lessons">' + ico("book-open") + "<span>Lessons</span></button></div>" +
        '<nav class="as-apps" aria-label="Teacher apps">' + appBtns("as-apps__b") + "</nav>" +
        '<div class="as-pane__list"></div></aside>' +
      /* centre: navbar (drawer toggles + title + window controls), chat, composer */
      '<div class="as-main"><header class="as-head">' +
      '<button type="button" class="as-ib" data-as="chats" title="Chats" aria-label="Chats" aria-expanded="false" aria-controls="asChats">' + ico("message") + "</button>" +
      '<span class="as-head__t">' + fab.querySelector("svg").outerHTML + '<b>AI Assist</b></span><span class="as-head__on"></span>' +
      '<button type="button" class="as-ib" data-as="new" title="New chat" aria-label="New chat">' + ico("pen-square") + "</button>" +
      '<button type="button" class="as-ib" data-as="size" id="asSize"></button>' +
      '<button type="button" class="as-ib" data-as="opts" title="Options" aria-label="Options: pack, model and controls" aria-expanded="false" aria-controls="asOpts">' + ico("sliders") + "</button>" +
      '<button type="button" class="as-ib" data-as="close" title="Close (Esc)" aria-label="Close">' + ico("x") + "</button></header>" +
      '<div class="as-log" id="asLog" aria-live="polite"></div><div class="as-downw"><button type="button" class="as-down" data-as="down" hidden aria-label="Go to the newest message" title="Newest message">' + "<svg class=\"ico\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 5v14M5 12l7 7 7-7\"/></svg></button></div>" + '<p class="as-note" id="asNote" role="status"></p>' +
      '<div class="as-chips" id="asChips"></div>' +
      // the composer: one card with the selected text, the box and the send button (model/pack live in the right pane)
      '<form class="as-ask" id="asForm"><div class="as-slashpop" id="asSlashPop" hidden role="listbox" aria-label="Slash modes"></div><div class="as-att" id="asAtt" hidden></div><div class="as-files" id="asFiles" hidden></div><div class="as-repobox" id="asRepoBox" hidden></div>' +
      '<div class="as-ask__top"><textarea id="asIn" rows="1" maxlength="2000" placeholder="Ask anything" aria-label="Ask AI Assist"></textarea></div>' +
      '<div class="as-ask__bar"><span class="as-tools">' +
      '<button type="button" class="as-tool" data-as="composer-plus" title="Add context" aria-label="Add context or commands" aria-haspopup="true" aria-expanded="false" aria-controls="asComposerMenu">' + ico("plus") + '</button><input type="file" id="asFileIn" multiple hidden>' +
      '<div class="as-composer-menu" id="asComposerMenu" hidden>' +
      '<button type="button" data-as="attach">' + ico("plus") + "Attach files</button>" +
      '<button type="button" data-as="refine">' + ico("wand") + "Refine prompt</button>" +
      '<button type="button" data-as="slash"><span aria-hidden="true">/</span>Slash commands</button>' +
      '<button type="button" id="asRepoBtn" data-as="repo" title="Link a GitHub repository"></button></div>' +
      '<button type="button" class="as-composer-mode" data-as="settings" title="Teaching settings">Assist' + CHEV + '</button></span>' +
      '<span class="as-ask__r"><button type="button" class="as-tool" data-as="mic" title="Voice" aria-label="Voice input">' + ico("mic") + "</button>" +
      '<button type="submit" class="as-send" disabled aria-label="Send" title="Send (Enter)">' + ico("arrow-up") + "</button></span></div></form>" +
      '<div class="as-shelf">' +
      '<button type="button" class="as-shelf__chip" data-as="settings" title="AI Assist" aria-label="Agent: AI Assist. Open settings">' + ico("bot") + "<span>Assist</span></button>" +
      '<button type="button" class="as-shelf__chip" data-as="repo" title="Project" aria-label="Project: link a GitHub repository">' + ico("folder-open") + '<span class="as-shelf__proj">Project</span></button>' +
      '<span class="as-shelf__sp"></span>' +
      '<span class="as-ctx" id="asCtx" title="Context used (estimate)"><span class="as-ctx__bar"><i></i></span><span class="as-ctx__pct">0%</span></span>' +
      '<div class="as-pick" id="asPick" hidden></div></div>' +
      '<div class="as-mpop" id="asModelPop" hidden role="dialog" aria-label="Model and effort"></div>' +
      "</div>" +
      '<div class="as-pane-scrim" data-as="paneclose" aria-hidden="true"></div>' +
      /* right pane: controls, packs, model and options (collapsible) */
      '<aside class="as-opts" id="asOpts" aria-hidden="true" aria-label="Options">' +
      '<div class="as-opts__top"><b>Options</b>' +
      '<button type="button" class="as-ib as-opts__close" data-as="optsclose" aria-label="Close options" title="Close options">' + ico("x") + "</button></div>" +
      '<div class="as-opts__sec"><p class="as-opts__lbl">Agent &amp; model</p>' +
      '<button type="button" class="as-act as-animave" data-as="animave" title="Open Neoco AI" aria-label="Open Neoco AI" hidden>' + ico("arrow-right") + '<span>Neoco AI</span></button>' +
      "</div>" +
      '<div class="as-opts__sec as-opts__sec--pack"><p class="as-opts__lbl">Pack</p>' +
      '<div class="as-packbar"><span class="as-packbar__lbl" aria-hidden="true">Pack</span>' +
      '<button type="button" class="as-packbtn" id="asPackBtn" data-as="pack" aria-haspopup="listbox" aria-expanded="false" aria-controls="asPackPop"></button>' +
      '<span class="as-packbar__src" id="asPackSrc"></span><button type="button" class="as-slashchip" id="asSlashChip" data-as="slashclear" hidden></button><span class="as-packbar__left" id="asPackLeft"></span></div>' +
      '<div class="as-packpop" id="asPackPop" hidden role="dialog" aria-label="Choose pack"></div></div>' +
      '<div class="as-opts__sec"><p class="as-opts__lbl">Controls</p>' +
      '<button type="button" class="as-navrow" data-as="me" title="How I teach you: level, style, your notes" aria-label="How I teach you">' + ico("sliders") + "<span>How I teach you</span></button>" +
      '<button type="button" class="as-navrow" data-as="memory" title="Memory" aria-label="Memory: what Assist remembers">' + ico("brain") + "<span>Memory</span></button>" +
      '<button type="button" class="as-navrow" data-as="pace" title="Pace" aria-label="Pace: how fast Assist works">' + ico("clock") + "<span>Pace</span></button>" +
      '<button type="button" class="as-navrow" data-as="ws" title="Workspace: the files AI Assist made" aria-label="Workspace" hidden>' + ico("file-text") + "<span>Workspace</span></button>" +
      "</div></aside>";
    var pill = document.createElement("div");
    pill.className = "as-pill"; pill.id = "asPill"; pill.hidden = true;
    pill.innerHTML = '<button type="button" data-as="pexplain">' + fab.querySelector("svg").outerHTML + "Explain</button><button type=\"button\" data-as=\"pask\">Ask AI</button>";
    document.body.appendChild(fab); document.body.appendChild(el); document.body.appendChild(pill);
    // phones: the AI button sits in the site's top bar (icon only) instead of floating (assist.css .as-navbtn)
    var sb = document.getElementById("searchBtn");
    if (sb && !document.querySelector(".as-navbtn")) sb.insertAdjacentHTML("afterend", SL.assist.button("icon-btn as-navbtn"));
    A.el = el; A.fab = fab; A.pill = pill;
    var input = el.querySelector("#asIn");
    input.addEventListener("keydown", function (e) {
      var pop = el.querySelector("#asSlashPop");
      if (pop && !pop.hidden && e.key === "Escape") { e.preventDefault(); pop.hidden = true; return; }
      if (pop && !pop.hidden && e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { var first = pop.querySelector("[data-as=slashpick]"); if (first) { e.preventDefault(); first.click(); return; } }
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (!A.busy) submit(); }
    });
    input.addEventListener("input", function () { grow(); slashPop(); paintCtx(); });
    el.querySelector("#asForm").addEventListener("submit", function (e) { e.preventDefault(); submit(); });
    el.addEventListener("click", click);
    el.addEventListener("pointerdown", function(e) { if (!e.target.closest('#asComposerMenu, [data-as="composer-plus"]')) closeComposerMenu(); if (A.mpop && !e.target.closest('#asModelPop, #asModelBtn')) togglePop(false); if(A.effortpop&&!e.target.closest(".as-effort-chip"))setAssistEffortOpen(false,false); if(persona()==="assist"&&A.opts&&!e.target.closest('#asOpts, [data-as="opts"], .as-composer-mode'))setOpts(false); }, true);
    el.addEventListener("keydown", function(e) { if(assistEffortKey(e))return; if(e.key==="Escape"&&A.effortpop){e.preventDefault();e.stopPropagation();setAssistEffortOpen(false,true);return;} if(e.key==="Escape"&&persona()==="assist"&&A.opts){e.preventDefault();e.stopPropagation();setOpts(false);var t=el.querySelector(".as-composer-mode");if(t)t.focus();return;} if (e.key === "Escape") { var menu = el.querySelector("#asComposerMenu"); if (menu && !menu.hidden) { e.preventDefault(); e.stopPropagation(); closeComposerMenu(); el.querySelector('[data-as="composer-plus"]').focus(); } } });
    el.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && e.target.id === "asKq") { e.preventDefault(); searchKnowledge(e.target.value); return; }
      if (e.key === "Enter" && e.target.id === "asDeepIn") { e.preventDefault(); var db = el.querySelector('[data-as="deepresearch"]'); if (db) db.click(); return; }
      var ren = e.target.closest && e.target.closest("[data-as-ren]");
      if (ren && e.key === "Enter") { e.preventDefault(); commitRename(ren.getAttribute("data-as-ren"), ren.value); }
      else if (ren && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); A.renaming = null; drawPane(); }
    });
    el.addEventListener("focusout", function (e) {
      if(A.effortpop&&e.target.closest&&e.target.closest(".as-effort-chip")&&(e.relatedTarget&&(!e.relatedTarget.closest||!e.relatedTarget.closest(".as-effort-chip"))))setAssistEffortOpen(false,false);
      var ren = e.target.closest && e.target.closest("[data-as-ren]");
      if (ren && A.renaming === ren.getAttribute("data-as-ren")) commitRename(A.renaming, ren.value);
    });
    el.querySelector("#asLog").addEventListener("scroll", downBtn, { passive: true });
    el.querySelector("#asFileIn").addEventListener("change", function (e) { addFiles(e.target.files); e.target.value = ""; });
    el.addEventListener("keydown", function (e) { if (e.target.id === "asRepoIn" && e.key === "Enter") { e.preventDefault(); e.stopPropagation(); var v = e.target.value.trim(); if (v) linkRepo(v); } }, true);
    el.addEventListener("change", function (e) { if (e.target.id === "asBranch") { var v = e.target.value; save(function (o) { o.repo = Object.assign({}, o.repo, { ref: v }); }); drawFiles(); treeOf(st().repo); } });
    el.querySelector("#asForm").addEventListener("dragover", function (e) { e.preventDefault(); });
    el.querySelector("#asForm").addEventListener("drop", function (e) { e.preventDefault(); if (persona() === "assist" && e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });
    el.querySelector("#asIn").addEventListener("paste", function (e) { var fl = e.clipboardData && e.clipboardData.files; if (persona() === "assist" && fl && fl.length) { e.preventDefault(); addFiles(fl); } });
    var grip = el.querySelector(".as-grip");
    grip.addEventListener("pointerdown", function (e) {
      e.preventDefault(); grip.setPointerCapture(e.pointerId); document.body.classList.add("as-resizing");
      var mv = function (ev) { var w = Math.max(480, Math.min(Math.min(980, innerWidth - 24), innerWidth - ev.clientX)); A.sw = w; document.documentElement.style.setProperty("--as-w", w + "px"); };
      var up = function () { grip.removeEventListener("pointermove", mv); grip.removeEventListener("pointerup", up); document.body.classList.remove("as-resizing"); if (A.sw) save(function (v) { v.sw = A.sw; }); };
      grip.addEventListener("pointermove", mv); grip.addEventListener("pointerup", up);
    });
    grip.addEventListener("keydown", function (e) { var d = { ArrowLeft: 24, ArrowRight: -24 }[e.key]; if (!d) return; e.preventDefault(); var w = Math.max(480, Math.min(Math.min(980, innerWidth - 24), dockW() + d)); save(function (v) { v.sw = w; }); drawHead(); });
    window.addEventListener("resize", function () { if (A.open) drawHead(); });
    el.addEventListener("change", function (e) {
      var t = e.target, k = { asLevel: "level", asStyle: "style", asLang: "lang", asPace: "pace" }[t.id];
      if (t.hasAttribute && t.hasAttribute("data-as-checkpause")) { setCheckPause(!!t.checked); return; }
      if (t.hasAttribute && t.hasAttribute("data-as-stopat")) { setStopAt(t.value === "" ? null : +t.value); return; }
      if (t.id === "asShelfEffort") { setPick("effort", t.value); return; }
      if (t.id === "asEff") { var lv = [""].concat(effortsFor((pick() || {}).model || "")); setPick("effort", lv[+t.value] || ""); return; }
      if (k) save(function (v) { v.p = Object.assign({}, v.p, (function () { var o = {}; o[k] = t.value; return o; })()); });
    });
    el.addEventListener("input", function (e) {
      if (e.target.id === "asMq") { A.mq = e.target.value; A.mfocus = true; modelPop(); A.mfocus = false; return; }
      if (e.target.id === "asEff") { var lv = [""].concat(effortsFor((pick() || {}).model || "")), v = lv[+e.target.value] || "", lab = v ? EFFN[v] || v : "Default"; var b = e.target.closest(".as-mp__e"); b.querySelector(".as-mp__eh b").textContent = lab; [].forEach.call(b.querySelectorAll(".as-mp__ticks span"), function (x, k) { x.classList.toggle("is-on", k === +e.target.value); }); return; }
      if (e.target.id === "asAbout") { clearTimeout(A.ab); var t = e.target.value; A.ab = setTimeout(function () { save(function (v) { v.me = { t: t.slice(0, 1200), u: Date.now() }; }); }, 400); }
    });
    pill.addEventListener("mousedown", function (e) { e.preventDefault(); }); // keep the selection
    pill.addEventListener("click", function (e) {
      var b = e.target.closest("[data-as]"); if (!b) return;
      var text = A.pillText; hidePill();
      A.sel = text; openPanel();
      if (b.getAttribute("data-as") === "pexplain") ask("Explain this.", "Explain this", true);
      else input.focus();
    });
    syncFab();
  }
  function slashPop() { // typing "/" at the start opens the mode menu above the composer
    var pop = A.el && A.el.querySelector("#asSlashPop"), inp = A.el && A.el.querySelector("#asIn");
    if (!pop || !inp) return;
    var m = /^\/(\w*)$/.exec(inp.value.trim());
    var rows = m ? SLASH_MODES.filter(function (x) { return x.id.indexOf(m[1].toLowerCase()) === 0; }) : [];
    pop.hidden = !rows.length;
    pop.innerHTML = rows.map(function (x) {
      return '<button type="button" role="option" class="as-slashopt" data-as="slashpick" data-id="' + x.id + '"><b>' + x.label + "</b><small>" + E(x.sub) + "</small></button>";
    }).join("");
    var typed = parseSlash(inp.value);
    if (typed.slash && typed.slash !== A.slash) { A.slash = typed.slash; A.depth = typed.slash === "deep" ? "deep" : "quick"; A.packSig = ""; drawPack(); }
  }
  function closeComposerMenu() {
    var m = A.el && A.el.querySelector("#asComposerMenu"), b = A.el && A.el.querySelector('[data-as="composer-plus"]');
    if (m) m.hidden = true;
    if (b) b.setAttribute("aria-expanded", "false");
  }
  function grow() { var t = A.el.querySelector("#asIn"), f = A.el.querySelector("#asForm");
    if (!t || !f) return;
    t.style.height = "44px";
    f.classList.toggle("is-expanded", false);
    f.classList.toggle("is-expanded", t.value.indexOf("\n") >= 0 || (persona() === "assist" ? t.value.length > 24 : t.scrollHeight > 46) || !!(A.files && A.files.length) || !!A.sel || !!(A.el.querySelector("#asRepoBox") && !A.el.querySelector("#asRepoBox").hidden));
    t.style.height = Math.min(Math.max(t.scrollHeight || 44, 44), persona() === "assist" ? 180 : 200) + "px";
    var sd = f.querySelector(".as-send"); if (sd) sd.disabled = !A.busy && !t.value.trim(); placeAssistOptions();
  }
  function submit() { if (A.busy) { stop(); return; } var t = A.el.querySelector("#asIn"), q = t.value.trim(); if (!q) return; t.value = ""; grow(); ask(q); }
  // Stop: cancel now - the answer being written, a pending auto-resume and the
  // page showing all end. The outline stays; Resume lesson restarts the chapter.
  // (Pause is the gentle one: finish/hold, then Resume continues.)
  function stop() {
    A.postEpoch = (A.postEpoch || 0) + 1;
    cancelAgendaTimers(); A.agendaAuto = false; A.agendaRetryN = 0; RC.stop = true; RC.skip = true;
    A.agendaSentChapter = null; A.agendaLanded = null; restoreCheckWait(); // the stopped chapter is not done; a held Check question is not lost
    if (!A.busy) { draw(); return; }
    stepEnd(true); A.stopped = true;
    if (A.ctrl) try { A.ctrl.abort(); } catch (e) { /* done already */ }
    clearPartial(); A.busy = false; A.bad = false;
    A.note = A.agenda && A.agenda.checkWait
      ? "Stopped \u2014 no problem. Your Check question is in the outline; answer it for feedback, or tap Continue when you are ready."
      : A.agenda && !agendaComplete()
      ? "Stopped \u2014 no problem. Your progress is saved at chapter " + Math.min(A.agenda.chapter + 1, A.agenda.items.length) +
        "; Resume lesson restarts it whenever you are ready."
      : "Stopped \u2014 no problem.";
    draw(true);
  }
  // ask the last question again (its old answer is replaced)
  function retry() {
    if (A.busy) return;
    var list = A.msgs.slice(), k = -1;
    for (var x = list.length - 1; x >= 0; x--) if (list[x].r === "u" && !list[x].h) { k = x; break; }
    if (k < 0) return;
    var m0 = list[k]; setMsgs(list.slice(0, k)); ask(m0.q || m0.t, m0.q ? m0.t : null, !!m0.lk);
  }
  function click(e) {
    var b = e.target.closest("[data-as]"); if (!b) return;
    var a = b.getAttribute("data-as");
    if (a === "close") closePanel();
    else if (a === "animave") switchPersona(persona() === "assist" ? "neoco" : "assist"); // header switch: the other agent, in this panel (never the admin page)
    else if (a === "toneoco") switchPersona("neoco"); // handoff card: become Neoco here
    else if (a === "new") { if (A.busy) return; if (persona() === "assist" && (st().n || 0) > 0 && A.msgs.length) notes(false); newChat(); A.view = "chat"; A.files = []; A.live = null; A.sel = ""; A.note = ""; closeDrawers(); draw(); var ti = A.el.querySelector("#asIn"); if (ti && innerWidth >= 700) ti.focus(); }
    else if (a === "chats") { setPane(!A.pane, A.pane ? "toggle" : "pane"); }
    else if (a === "opts") { setOpts(!A.opts, A.opts ? "toggle" : "opts"); }
    else if (a === "optsclose") { setOpts(false, "toggle"); if(persona()==="assist"){var cm=A.el.querySelector(".as-composer-mode");if(cm)cm.focus();} }
    else if (a === "paneclose") { // scrim / pane X: close the open drawer (static panes keep their toggles)
      if (A.opts && !optsStatic()) setOpts(false, "toggle");
      else if (A.pane && !paneStatic()) setPane(false, "toggle");
      else if (A.pane) setPane(false, "toggle"); }
    else if (a === "rens") { if (A.busy) return; A.renaming = b.getAttribute("data-id"); drawPane(); var ri = A.el.querySelector("[data-as-ren]"); if (ri) { ri.focus(); ri.select(); } }
    else if (a === "ws") { closeDrawers(); A.view = A.view === "ws" ? "chat" : "ws"; A.wsOpen = null; if (A.view === "ws") wsLoad(); else draw(); }
    else if (a === "wsreload") wsLoad();
    else if (a === "wsopen") wsOpenFile(b.getAttribute("data-p"));
    else if (a === "wsback") { A.wsOpen = null; if (!A.wsList) wsLoad(); else draw(); }
    else if (a === "wscopy") { if (A.wsFile && A.wsFile.text != null && navigator.clipboard) navigator.clipboard.writeText(A.wsFile.text).then(function () { if (window.SLToast) SLToast("Copied"); }); }
    else if (a === "wsdel") { var fp = A.wsFile && A.wsFile.path; if (fp && confirm("Delete " + fp + " from your workspace? This cannot be undone.")) wsApi({ op: "delete", path: fp }).then(function (r) { if (r._status === 200) { if (fp === "rules.md") rulesAt = 0; A.wsOpen = null; wsLoad(); if (window.SLToast) SLToast("Deleted " + fp); } else if (window.SLToast) SLToast(r.error || "Could not delete it", "err"); }); }
    else if (a === "opens") { if (A.busy) return; if (persona() === "assist" && (st().n || 0) > 0 && A.msgs.length && activeId(st()) !== b.getAttribute("data-id")) notes(false); openSession(b.getAttribute("data-id")); A.view = "chat"; A.files = []; A.live = null; A.sel = ""; A.note = ""; closeDrawers(); draw(true); }
    else if (a === "dels") { if (confirm("Delete this chat?")) { if (A.busy && activeId(st()) === b.getAttribute("data-id")) return; deleteSession(b.getAttribute("data-id")); draw(); } }
    else if (a === "me") { closeDrawers(); A.view = A.view === "me" ? "chat" : "me"; draw(); if (A.view === "me") loadLeft(); }
    else if (a === "board") { closePanel(); location.hash = "#/board"; }
    else if (a === "lessons") { closePanel(); location.hash = "#/mode/sde"; }
    else if (a === "memory" || a === "pace" || a === "settings") {
      closeDrawers(); A.view = "me"; draw(); loadLeft();
      var tgt = A.el.querySelector(a === "memory" ? ".as-mem" : a === "pace" ? "#asPace" : ".as-me");
      if (tgt) setTimeout(function () { tgt.scrollIntoView({ block: a === "settings" ? "start" : "nearest", behavior: "smooth" }); }, 60);
    }
    else if (a === "chat") { A.view = "chat"; draw(); }
    else if (a === "app") { closeDrawers(); openApp(b.getAttribute("data-app")); }
    else if (a === "ksearch") { var kq = A.el.querySelector("#asKq"); searchKnowledge(kq ? kq.value : ""); }
    else if (a === "kask") { var kq2 = A.el.querySelector("#asKq"); var q2 = kq2 ? kq2.value.trim() : (A.kq || "");
      if (!q2) { A.appNote = "Type a question first, then Ask with citations."; draw(); }
      else askKnowledge(q2); }
    else if (a === "kopen") { var kr = (A.kres || [])[+b.getAttribute("data-i")], L2 = lib();
      if (kr && L2 && L2.openLesson) { L2.openLesson({ k: kr.key, h: "", i: 0, t: kr.title }); if (innerWidth < 700) closePanel(); } }
    else if (a === "apppack") { setPackOverride(packKey(), b.getAttribute("data-id") || null); draw(); }
    else if (a === "critfocus") { A.critFocus = b.getAttribute("data-id"); draw(); }
    else if (a === "critrefresh") { critSnap(); A.appNote = "Re-read this page."; draw(); }
    else if (a === "critrun") runCritique();
    else if (a === "deepresearch" || a === "deeplesson" || a === "deepquiz") {
      var di = A.el.querySelector("#asDeepIn"), topic = di ? di.value.trim() : (A.deepTopic || "");
      A.deepTopic = topic;
      if (!topic) { A.appNote = "Type a topic first."; draw(); }
      else if (a === "deepresearch") askKnowledge(topic, { deep: true, shown: "Deep research: " + topic });
      else { A.view = "chat"; ask((a === "deepquiz" ? "/quiz " : "/deep ") + topic); }
    }
    else if (a === "appstop") stop();
    else if (a === "checkcontinue") checkContinue(false);
    else if (a === "checkskip") checkContinue(true);
    else if (a === "checkresume") { if (!A.busy && A.agenda && A.agenda.checkWait) { // stopped at N + Check held: resume beyond, Check cleared
      delete A.agenda.checkWait; delete A.agenda.lastCheck; delete A.agenda.stopAt;
      A.resumeAfterAnswer = false; A.checkAnswer = null; A.agenda.phase = "teach"; A.stopped = false;
      saveAgenda(); A.agendaAuto = true; continueAgenda(); } }
    else if (a === "agendafold") { var foldedNow = A.agendaFold != null ? !!A.agendaFold : innerWidth < 700; A.agendaFold = !foldedNow; draw(); }
    else if (a === "agendapause" || a === "agendastop") pauseAgenda(); // agendastop: the old label's action, kept as an alias
    else if (a === "agendastopnow") stop();
    else if (a === "agendaresume") { if (!A.busy && A.agenda) { cancelAgendaTimers(); A.agendaRetryN = 0; agendaCanon(A.agenda); A.agenda.phase = "teach"; A.stopped = false;
      delete A.agenda.checkWait; delete A.agenda.lastCheck; A.resumeAfterAnswer = false; A.checkAnswer = null; A.pendingCheckQ = null;
      if (A.agenda.stopAt != null && agendaDoneCount() >= A.agenda.stopAt) delete A.agenda.stopAt; // Resume clears a reached stop
      saveAgenda(); A.agendaAuto = true; continueAgenda(); } }
    else if (a === "agendaclear") { cancelAgendaTimers(); A.agenda = null; A.agendaAuto = false; A.agendaRetryN = 0; A.agendaLanded = null; A.resumeAfterAnswer = false; A.checkAnswer = null; A.pendingCheckQ = null; saveAgenda(); draw(); }
    else if (a === "agendaquiz") ask("Quiz me on " + (A.agenda ? A.agenda.topic : "this topic"));
    else if (a === "agendacritique") ask("Critique my design for " + (A.agenda ? A.agenda.topic : "this topic"));
    else if (a === "quizopt") {
      var qh = b.getAttribute("data-h"); A.quizState = A.quizState || {};
      var picks = (A.quizState[qh] || []).slice(); picks[+b.getAttribute("data-q")] = +b.getAttribute("data-o");
      A.quizState[qh] = picks; saveQuizState(); draw();
    }
    else if (a === "quizretry") { if (A.quizState) delete A.quizState[b.getAttribute("data-h")]; saveQuizState(); draw(); }
    else if (a === "notes") notes(true);
    else if (a === "slashclear") { A.slash = null; A.depth = "quick"; A.packSig = ""; drawPack(); }
    else if (a === "slashpick") { var si = A.el.querySelector("#asIn"); if (si) { si.value = "/" + b.getAttribute("data-id") + " "; si.focus(); } slashPop(); grow(); }
    else if (a === "memforget") { memory.forget(+b.getAttribute("data-i")); draw(); }
    else if (a === "memclear") { if (confirm("Forget everything I remember? Your About me, settings and chats stay.")) { memory.clear(); draw(); } }
    else if (a === "memoff") { memory.setOff(!memory.off()); draw(); }
    else if (a === "memsave") { memory.decide("save"); draw(); }
    else if (a === "memno") { memory.decide("no"); draw(); }
    else if (a === "memnever") { memory.decide("never"); draw(); }
    else if (a === "memundo") { memory.decide("undo"); draw(); }
    else if (a === "copyall") { var mc = A.msgs[+b.getAttribute("data-i")]; if (mc && navigator.clipboard) navigator.clipboard.writeText(stripMarkers(mc.t)).then(function () { b.classList.add("is-done"); setTimeout(function () { b.classList.remove("is-done"); }, 1400); }); }
    else if (a === "retry") retry();
    else if (a === "down") { var lg = A.el.querySelector("#asLog"); lg.scrollTo({ top: lg.scrollHeight, behavior: "smooth" }); }
    else if (a === "lpause") { RC.paused = !RC.paused; b.textContent = RC.paused ? "Resume showing" : "Pause showing"; b.setAttribute("aria-pressed", String(RC.paused)); }
    else if (a === "lskip") RC.skip = true;
    else if (a === "lstop") { RC.stop = true; RC.skip = true; }
    else if (a === "lnext") RC.next = true;
    else if (a === "pack") togglePackPop();
    else if (a === "pickpack") { setPackOverride(packKey(), b.getAttribute("data-id") || null); var pb = A.el.querySelector("#asPackBtn"); if (pb) pb.focus(); }
    else if (a === "effort-open"&&persona()==="assist") { if(!b.disabled){setOpts(false);closeComposerMenu();setAssistEffortOpen(!A.effortpop,true);} }
    else if (a === "effort-pick"&&persona()==="assist") { var choice=effortChoices(modelOf((pick()||{}).model),(pick()||{}).effort,(A.choices&&A.choices.efforts)||[]), val=b.getAttribute("data-id"); if(!A.busy&&choice.values.indexOf(val)>=0){setAssistEffortOpen(false,false);setPick("effort",val);}else setAssistEffortOpen(false,false);var trigger=A.el.querySelector("#asEffortBtn");if(trigger)trigger.focus(); }
    else if (a === "composer-mode"&&persona()==="assist") { setAssistEffortOpen(false,false); if(A.mpop)togglePop(false);closeComposerMenu();setOpts(!A.opts,A.opts?"toggle":"opts"); }
    else if (a === "model") {if(persona()==="assist"){setOpts(false);closeComposerMenu();}togglePop();}
    else if (a === "pickmodel") setPick("model", b.getAttribute("data-id"));
    else if (a === "pickprovider") setPick("provider", b.getAttribute("data-id"));
    else if (a === "composer-plus") { if(persona()==="assist"){setOpts(false);setAssistEffortOpen(false,false);if(A.mpop)togglePop(false);} var menu = A.el.querySelector("#asComposerMenu"); if (menu) { var opening = menu.hidden; menu.hidden = !opening; b.setAttribute("aria-expanded", String(opening)); if (opening) { var first = Array.from(menu.querySelectorAll("button")).find(function(x){return !x.hidden;}); if(first) first.focus(); } } }
    else if (a === "attach") { closeComposerMenu(); A.el.querySelector("#asFileIn").click(); }
    else if (a === "slash") { closeComposerMenu(); var si2 = A.el.querySelector("#asIn"); if (si2) { if (!/^\//.test(si2.value)) si2.value = "/" + si2.value; si2.focus(); slashPop(); grow(); } }
    else if (a === "refine") {
      closeComposerMenu(); var ri3 = A.el.querySelector("#asIn"); if (!ri3) return;
      var v3 = ri3.value.trim();
      if (!v3) { A.note = "Type a topic first, then Refine makes it a clear ask."; draw(); ri3.focus(); return; }
      if (!/^teach me/i.test(v3)) ri3.value = "Teach me step by step in simple words, with one example: " + v3;
      ri3.focus(); paintCtx(); grow();
    }
    else if (a === "mic") {
      var SR2 = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR2) { A.note = "Voice input is not supported in this browser."; draw(); return; }
      var rec2 = new SR2(); rec2.lang = "en-IN"; rec2.interimResults = false;
      b.classList.add("is-live"); A.note = "Listening\u2026 speak now."; draw();
      rec2.onresult = function (ev) { var inp5 = A.el.querySelector("#asIn"); if (inp5) { inp5.value = (inp5.value ? inp5.value + " " : "") + ev.results[0][0].transcript; inp5.focus(); paintCtx(); grow(); } };
      rec2.onend = function () { b.classList.remove("is-live"); };
      rec2.onerror = function () { b.classList.remove("is-live"); A.note = "Voice input stopped. Check mic permission."; draw(); };
      try { rec2.start(); } catch (err) { b.classList.remove("is-live"); }
    }
    else if (a === "unfile") { A.files.splice(+b.getAttribute("data-i"), 1); drawFiles(); grow(); }
    else if (a === "repo") { closeComposerMenu(); var rbOpen = A.el.querySelector("#asRepoBox").hidden; closeDrawers(); repoBox(rbOpen); grow(); } // the repo box lives in the composer: drawer closes so it is visible
    else if (a === "linkrepo") { var ri = A.el.querySelector("#asRepoIn"), rv = ri && ri.value.trim(); if (rv) linkRepo(rv); else if (ri) ri.focus(); }
    else if (a === "unrepo") { save(function (v) { delete v.repo; }); repoBox(false); drawFiles(); paintCtx(); grow(); }
    else if (a === "size") { var f0 = full(); A.dock = false; save(function (v) { v.w = f0 ? "side" : "full"; }); if (ro()) A.el.classList.toggle("is-full"); A.pane = paneStatic() && st().pn !== 0; A.opts = optsStatic() && st().op === 1; drawHead(); drawPane(); }
    else if (a === "chip") ask(b.getAttribute("data-q"), (b.querySelector("b") || b).textContent, b.getAttribute("data-p") === "1"); // card: label only, not label+question // only the buttons about the page send the page
    else if (a === "unsel") { A.sel = ""; draw(); }
    else if (a === "replay") { var mr = A.msgs[+b.getAttribute("data-i")]; if (mr && mr.acts) { controls(); A.round = 9; runActs(mr.acts.filter(function (x) { return x && x.do !== "next"; }), null, +b.getAttribute("data-i")); } }
    else if (a === "goto") { var mo = A.msgs[+b.getAttribute("data-i")]; if (mo && mo.op) goTo(mo.op); }
    else if (a === "open") { var m = A.msgs[+b.getAttribute("data-i")], L = lib(); if (m && m.go && L) { L.openLesson(m.go); if (innerWidth < 700) closePanel(); } }
    else if (a === "copy" || a === "run" || a === "put") {
      var code = b.parentNode._code || "", p = provider();
      if (a === "copy") { (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(function () { b.lastChild.textContent = "Copied"; b.classList.add("is-done"); setTimeout(function () { b.lastChild.textContent = "Copy"; b.classList.remove("is-done"); }, 1500); }, function () {}); }
      else if (a === "run" && p && p.run) { p.run(code.split("\n").filter(function (l) { return l.trim() && !/^\s*#/.test(l); }).map(function (l) { return l.replace(/^\s*\$\s+/, ""); }).join("\n")); if (innerWidth < 900) closePanel(); }
      else if (a === "put" && p && p.put) { p.put(code); if (innerWidth < 900) closePanel(); }
    }
  }
  function handoffHTML() {
    return '<div class="as-welcome as-handoff">' + SPARK + "<h2>AI Assist lives in the editor, DSA sheet and labs</h2>" +
      "<p>For help with the rest of the website \u2014 lessons, your progress, finding things \u2014 ask <b>Neoco AI</b>, the whole-website helper. Your AI Assist chats are kept.</p>" +
      '<div class="as-go"><button type="button" class="as-btn as-btn--go" data-as="toneoco">Open Neoco AI</button></div>' +
      '<p class="as-handoff__s">Open the <a href="#/code">code editor</a>, the <a href="#/sheet">DSA sheet</a> or a lab and AI Assist will be there.</p></div>';
  }
  function draw(scroll) {
    if (!A.el) return;
    if (A.handoff) {
      drawPane(); drawOpts(); // handoff hides both panes
      A.el.querySelector("#asLog").innerHTML = handoffHTML();
      A.el.querySelector("#asChips").innerHTML = "";
      A.el.querySelector("#asForm").hidden = true; var sh0 = A.el.querySelector(".as-shelf"); if (sh0) sh0.hidden = true;
      var hn = A.el.querySelector("#asNote"); hn.hidden = true;
      drawHead(); return;
    }
    if (A.busy && A.note) stepNote(A.note);
    if (!A.busy && A.steps && A.steps.some(function (x) { return x.s === "run"; })) stepEnd(false);
    A.el.querySelectorAll('[data-as="app"]').forEach(function (btn) {
      var on = A.view === "app" && btn.getAttribute("data-app") === A.app;
      btn.classList.toggle("is-on", on); btn.setAttribute("aria-pressed", String(on));
    });
    var wsv = A.view === "ws" && isAdmin() && persona() === "assist", log = A.el.querySelector("#asLog"), lst = wsv, me = A.view === "me" || lst || A.view === "app";
    A.el.classList.toggle("is-me", A.view === "me"); A.el.classList.toggle("is-list", !!A.pane);
    A.el.classList.toggle("is-busy", !!A.busy);
    A.el.classList.toggle("is-checkwait", !!(A.agenda && A.agenda.checkWait && !A.busy));
    drawPane(); drawOpts();
    var wsb = A.el.querySelector('[data-as="ws"]'); if (wsb) { wsb.hidden = !(isAdmin() && persona() === "assist"); wsb.classList.toggle("is-on", wsv); }
    if (wsv) log.innerHTML = wsHTML();
    else if (A.view === "app") log.innerHTML = appHTML();
    else if (me) log.innerHTML = meHTML();
    else {
      var vis = A.msgs.filter(function (m) { return !m.h; }).length;
      // where the summarised part ends: a small divider after the last summarised message (or at the top when
      // those messages have already left the chat), so it is clear what the AI sees in full and what as a summary
      var sum = A.chatSum || chatSum(), sumAt = -1;
      if (sum && sum.k) A.msgs.forEach(function (m, i) { if (sumKey(m) === sum.k) sumAt = i; });
      var sumHTML = sum ? '<p class="as-sum" role="note"><span>Earlier conversation summarised</span><small>The AI sees a short summary of the earlier messages, and the newest ones in full.</small></p>' : "";
      // no welcome-back / greeting template: an empty chat is just the starter cards
      log.innerHTML = (vis ? "" : '<div class="as-start" aria-label="Starter questions"><div class="as-cards">' +
        chips().filter(function (c) { return !/^(Simpler please|Show a diagram|Real example)$/.test(c[0]); }).slice(0, 4).map(function (c) { return '<button type="button" class="as-card" data-as="chip" data-p="' + (c[2] ? 1 : 0) + '" data-q="' + E(c[1]) + '"><b>' + E(c[0]) + "</b><span>" + E(c[1]) + "</span></button>"; }).join("") + "</div></div>") +
        agendaHTML() + (sum && sumAt < 0 ? sumHTML : "") +
        A.msgs.map(function (m, i) { return msgHTML(m, i) + (i === sumAt ? sumHTML : ""); }).join("") + memChipHTML() + (A.live ? liveHTML(A.live.lines, true) : "") + (A.busy && A.partial ? partialHTML() : A.busy ? '<div class="as-m as-m--a"><div class="as-who">' + SPARK + "<b>" + personaName() + '</b></div><div class="as-b as-typing" aria-label="' + personaName() + ' is answering"><span>' + E(A.note || "Thinking") + "</span><i></i><i></i><i></i></div></div>" : "");
      codeActs(log);
    }
    var note = A.el.querySelector("#asNote");
    if (isDebugText(A.note)) A.note = "";
    note.innerHTML = E(stripMarkers(A.note)) + ((A.bad || promisesRetry(A.note)) && !A.busy && A.msgs.some(function (m) { return m.r === "u" && !m.h; }) ? ' <button type="button" class="as-act" data-as="retry">' + ico("reset") + "Retry</button>" : "");
    note.classList.toggle("is-bad", !!A.bad); note.hidden = !A.note;
    A.el.querySelector("#asChips").innerHTML = me || A.busy || persona() === "neoco" || !A.msgs.filter(function (m) { return !m.h; }).length ? "" : chips().map(function (c) { return '<button type="button" class="as-chip" data-as="chip" data-p="' + (c[2] ? 1 : 0) + '" data-q="' + E(c[1]) + '"' + (A.busy ? " disabled" : "") + ">" + E(c[0]) + "</button>"; }).join("");
    var att = A.el.querySelector("#asAtt"); att.hidden = !A.sel || me;
    att.innerHTML = A.sel ? '<span>About: \u201c' + E(A.sel.length > 140 ? A.sel.slice(0, 140) + "\u2026" : A.sel) + '\u201d</span><button type="button" class="as-ib" data-as="unsel" aria-label="Remove the selected text" title="Remove">' + ico("x") + "</button>" : "";
    A.el.querySelector("#asForm").hidden = me; if (me) closeComposerMenu(); var sh1 = A.el.querySelector(".as-shelf"); if (sh1) sh1.hidden = me;
    A.el.querySelectorAll('[data-as="attach"], [data-as="repo"]').forEach(function (t) { t.hidden = persona() !== "assist"; });
    if (persona() !== "assist") { var rb2 = A.el.querySelector("#asRepoBox"); if (rb2) rb2.hidden = true; var fl2 = A.el.querySelector("#asFiles"); if (fl2) fl2.hidden = true; }
    drawFiles(); if (persona() !== "assist") { var fl3 = A.el.querySelector("#asFiles"); if (fl3) fl3.hidden = true; }
    if (me) { A.mpop = false; var pk = A.el.querySelector("#asPick"); pk.innerHTML = ""; pk.hidden = true; } else drawPick();
    modelPop();
    grow(); var modeBtn = A.el.querySelector(".as-composer-mode"); if (modeBtn) {modeBtn.innerHTML = persona() === "assist" ? composerIcon("shield") + "Assist" + composerIcon("down") : "Neoco" + CHEV;modeBtn.setAttribute("data-as",persona()==="assist"?"composer-mode":"settings");if(persona()==="assist"){modeBtn.setAttribute("aria-controls","asOpts");modeBtn.setAttribute("aria-expanded",String(!!A.opts));}else{modeBtn.removeAttribute("aria-controls");modeBtn.removeAttribute("aria-expanded");}} var sd = A.el.querySelector(".as-send"); sd.classList.toggle("is-stop", !!A.busy);
    sd.innerHTML = persona() === "assist" ? composerIcon(A.busy ? "stop" : "up") : A.busy ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/></svg>' : ico("arrow-up");
    var plus = A.el.querySelector('[data-as="composer-plus"]'), mic = A.el.querySelector('.as-ask [data-as="mic"]');
    if (plus) plus.innerHTML = persona() === "assist" ? composerIcon("plus") : ico("plus");
    if (mic) mic.innerHTML = persona() === "assist" ? composerIcon("mic") : ico("mic");
    var agent = A.el.querySelector('.as-shelf [data-as="settings"]'), proj = A.el.querySelector('.as-shelf [data-as="repo"]');
    if (agent) agent.innerHTML = (persona() === "assist" ? composerIcon("monitor") : ico("bot")) + "<span>Assist</span>";
    if (proj) { var label = proj.querySelector(".as-shelf__proj"), name = label ? label.textContent : "Project"; proj.innerHTML = (persona() === "assist" ? composerIcon("folder") : ico("folder-open")) + '<span class="as-shelf__proj">' + E(name) + "</span>"; }
    sd.setAttribute("aria-label", A.busy ? "Stop now" : "Send");
    sd.title = A.busy ? "Stop now (cancels this answer; a lesson can resume)" : "Send (Enter)";
    if (A.busy && A.note) note.hidden = true; // the note shows inside the "thinking" row
    drawHead();
    if (scroll && !me) log.scrollTop = log.scrollHeight;
    downBtn();
  }
  function downBtn() { var lg = A.el.querySelector("#asLog"), d = A.el.querySelector(".as-down"); if (lg && d) d.hidden = lg.scrollHeight - lg.scrollTop - lg.clientHeight < 80; }
  // switch the open panel to the other persona in place: its own thread, quota and chips; the
  // current thread is already saved. Assist off-surface lands on the handoff card, not a chat.
  function switchPersona(p, note) {
    if (A.busy) { A.note = "Wait for this answer, or press Stop, then switch."; A.bad = false; draw(); return; }
    build();
    setAssistEffortOpen(false,false); A.persona = p === "assist" ? "assist" : "neoco";
    A.handoff = A.persona === "assist" && !surface();
    if (!A.handoff && A.persona === "assist") A.surface = surface();
    A.view = "chat"; A.msgs = msgs(); if (persona() === "assist") A.savedAssistMsgs = JSON.parse(JSON.stringify(A.msgs)); A.chatSum = chatSum(); loadChatExtras(); A.citePs = null; A.live = null; A.mpop = false; A.packpop = false; A.packSig = ""; A.renaming = null;
    A.left = A.leftBy[A.persona] != null ? A.leftBy[A.persona] : null;
    A.note = note || ""; A.bad = false;
    if (A.open) draw(true);
    if (A.left == null) loadLeft();
    var inp = A.el && A.el.querySelector("#asIn"); if (inp && innerWidth >= 700 && !A.handoff) inp.focus();
  }
  function openPanel(want) {
    if (SL.animave && SL.animave.hide) SL.animave.hide(); // one side panel at a time (the admin page keeps its own panel)
    build(); if (!enabled()) return;
    // the stars open the persona for this route (Neoco off-surface, Assist on it); an explicit
    // want wins; re-opening an already-open panel keeps a manual switch
    var p = want === "neoco" || want === "assist" ? want : A.open ? persona() : routePersona();
    var changed = p !== persona();
    if (changed && A.busy) { A.note = "Wait for this answer, or press Stop, then switch."; A.bad = false; p = persona(); changed = false; }
    A.persona = p;
    A.handoff = p === "assist" && !surface(); // Assist asked for off-surface: handoff card, do not chat
    if (!A.handoff && p === "assist") A.surface = surface();
    A.open = true; A.el.hidden = false; A.fab.hidden = true; document.body.classList.add("has-assist");
    A.view = A.view === "me" || A.view === "list" || A.view === "ws" || A.view === "app" ? "chat" : A.view;
    A.pane = paneStatic() && st().pn !== 0; // static pane remembers; drawer starts closed
    A.opts = persona()!=="assist" && optsStatic() && st().op === 1; // right pane: static pref only, drawer starts closed (chat keeps the width)
    if (changed) { A.citePs = null; A.live = null; A.note = ""; A.bad = false; A.left = A.leftBy[p] != null ? A.leftBy[p] : null; }
    A.msgs = msgs(); if (persona() === "assist") A.savedAssistMsgs = JSON.parse(JSON.stringify(A.msgs)); A.chatSum = chatSum(); if (changed) loadChatExtras(); draw(true);
    if (A.left == null) loadLeft();
    setTimeout(function () { var t = A.el.querySelector("#asIn"); if (t && innerWidth >= 700 && !A.handoff) t.focus(); }, 30);
  }
  function closePanel() { if (!A.el) return; setAssistEffortOpen(false,false); A.handoff = false; A.mpop = false; A.packpop = false; A.opts = false; if (A.live) RC.stop = true; A.mini = false; document.body.classList.remove("has-assist-side"); document.documentElement.style.setProperty("--as-w", "0px"); if (A.open && !A.busy && persona() === "assist" && (st().n || 0) > 0 && A.msgs.length) notes(false); A.open = false; A.dock = false; A.el.hidden = true; document.body.classList.remove("has-assist"); syncFab(); }
  function syncFab() {
    // ONE stars entry site-wide: it opens Neoco AI everywhere except the editor / DSA sheet / labs,
    // where it opens AI Assist. The labs/editor toolbar stars and the phone top-bar stars are the
    // same entry. The only place with no entry is the admin's own Neoco page (#/animave).
    var on = !!surface(), adminPage = /^#\/animave(\/|$)/.test(location.hash || ""), boardPage = /^#\/board(\/|$)/.test(location.hash || ""); // board has its own Assist sheet + stars FAB: never a second bottom star
    var who = on ? "AI Assist: ask anything about this " + (surface() === "editor" ? "code" : surface() === "dsa" ? "sheet" : "lab") : "Neoco AI: ask about this website";
    var inBar = [].some.call(document.querySelectorAll("[data-assist]"), function (b) {
      b.hidden = !enabled() || adminPage || boardPage;
      b.title = who; b.setAttribute("aria-label", on ? "AI Assist" : "Neoco AI");
      return !b.hidden && (b.offsetParent !== null || b.getClientRects().length);
    });
    if (A.fab) { A.fab.hidden = A.open || !enabled() || adminPage || boardPage || inBar; A.fab.title = who; A.fab.setAttribute("aria-label", who); }
    if (A.open && persona() === "assist" && !on && !A.busy && !A.handoff) { A.handoff = true; draw(); } // navigated away mid-chat: hand off, keep the chat saved
    if (A.open && persona() === "assist" && on && A.handoff) { A.handoff = false; A.surface = surface(); draw(true); } // back on a surface: the Assist chat returns
  }

  // ---------------------------------------------------------------- "Explain" next to selected text
  function hidePill() { if (A.pill) A.pill.hidden = true; }
  function checkSel() { // selection Explain/Ask works site-wide: Neoco off-surface, Assist on it
    if (!A.pill || !enabled() || /^#\/animave(\/|$)/.test(location.hash || "")) { hidePill(); return; }
    var s = window.getSelection ? getSelection() : null, text = s && s.rangeCount ? String(s).trim() : "";
    if (!text || text.length < 3 || text.length > 3000) { hidePill(); return; }
    var node = s.anchorNode && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement);
    if (!node || node.closest(".as, .as-pill, input, textarea, select")) { hidePill(); return; }
    var r = s.getRangeAt(0).getBoundingClientRect(); if (!r.width && !r.height) { hidePill(); return; }
    A.pillText = text; A.pill.hidden = false;
    var w = A.pill.offsetWidth || 170, x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)), y = r.bottom + 10;
    if (y + 44 > innerHeight) y = Math.max(8, r.top - 50);
    A.pill.style.left = x + "px"; A.pill.style.top = y + "px";
  }
  var selT = 0;
  document.addEventListener("selectionchange", function () { clearTimeout(selT); selT = setTimeout(checkSel, 350); });
  document.addEventListener("scroll", hidePill, true);
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-assist]")) { hidePill(); openPanel(); } });
  // click, not pointerdown: the pops are static rows in the right pane now, so closing
  // one on pointerdown would shift the pane and the tap would land on the wrong row
  document.addEventListener("click", function (e) { if (A.mpop && A.el && !e.target.closest("#asModelPop, #asModelBtn")) togglePop(false); if (A.packpop && A.el && !e.target.closest("#asPackPop, #asPackBtn")) togglePackPop(false); }, true);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && A.packpop) { e.stopPropagation(); togglePackPop(false); var pb2 = A.el.querySelector("#asPackBtn"); if (pb2) pb2.focus(); return; } if (e.key === "Escape" && A.mpop) { e.stopPropagation(); togglePop(false); var mb = A.el.querySelector("#asModelBtn"); if (mb) mb.focus(); return; } if (e.key === "Escape" && A.open && A.opts && !optsStatic()) { e.stopPropagation(); setOpts(false, "toggle"); return; } if (e.key === "Escape" && A.open && A.pane && !paneStatic()) { e.stopPropagation(); setPane(false, "toggle"); return; } if (e.key === "Escape" && A.open) { closePanel(); if (A.fab && !A.fab.hidden) A.fab.focus(); } });
  window.addEventListener("hashchange", function () { hidePill(); A.sel = ""; syncFab(); setTimeout(syncFab, 900); setTimeout(function () { syncFab(); if (A.open) { drawHead(); draw(); } }, 60); });

  SL.assist = {
    // a page tells AI Assist what is on it: { el, kind, title, text(), run?(command), put?(code) }
    page: function (p) { if (p && p.el && typeof p.text === "function") { providers.push(p); setTimeout(syncFab, 0); if (A.open) setTimeout(function () { drawHead(); draw(); }, 0); } },
    open: function (q, want) { openPanel(want); if (q) ask(q); }, // want: "neoco" | "assist" (default: this route's persona)
    openNeoco: function (q) { openPanel("neoco"); if (q) ask(q); },
    persona: persona, switchPersona: switchPersona,
    pick: pick, prefs: prefs, memory: memory,
    // board composer model selector shares this pick (persisted st().m,
    // sent as pick + modelChoice in every /api/tutor payload)
    setModel: function (id) { setPick("model", isGoneModel(id) ? "" : id || ""); },
    setProvider: function (id) { setPick("provider", id || ""); },
    setEffort: function (level) { if (!level || effortsFor((pick() || {}).model || "").includes(level)) setPick("effort", level || ""); },
    setSharedModelInfo: function (info) {
      if (!info || !info.choices || !Array.isArray(info.choices.models)) return;
      A.choices = info.choices; A.providers = info.providers || []; A.model = info.model || A.model;
    },
    modelInfo: function () { return { model: A.model || "", choices: A.choices || { models: [], efforts: [] }, providers: A.providers || [] }; },
    slash: { parse: parseSlash, modes: SLASH_MODES.slice() },
    // teacher apps shared with the board sheet: course search + RAG lookup
    knowledge: {
      search: function (q) {
        return (SL.searchIndex ? SL.searchIndex() : Promise.resolve()).then(function () {
          var L = lib(), top = L && L.findLessons ? L.findLessons(q, "", 6) : [];
          return top.map(function (f) { return { key: f.key, title: f.lesson.title,
            course: f.course.title, path: (f.path && f.path.title) || f.pathSlug || "" }; });
        });
      },
      lookup: lessonLookup,
      open: function (r) { var L = lib(); if (r && L && L.openLesson) L.openLesson({ k: r.key, h: "", i: 0, t: r.title }); }
    },
    apps: APPS.map(function (x) { return { id: x.id, label: x.label, title: x.title }; }),
    agentTools: {
      parseActs: parseActs, check: pageCheck, search: dSearch, read: dRead, my: dMine, admin: dAdmin, findOpen: findOpen, goTo: goTo,
      repo: function () { return st().repo; },
      lesson: function (q) {
        return (SL.searchIndex ? SL.searchIndex() : Promise.resolve()).then(function () {
          var found = lib() && lib().findLessons(q, "", 1)[0];
          return found ? dRead(found.key + " | " + q) : gone(q);
        });
      }
    },
    // the stars button for a toolbar / the phone top bar, in the page's own icon-button class
    // (lab.js, sqllab-page.js, hld-lab.js, the top bar). Stars only, no label; syncFab names it
    // for the route (Neoco AI off-surface, AI Assist on editor/DSA/lab).
    button: function (cls) { var on = !!surface(); return '<button type="button" class="' + (cls || "") + ' as-tbtn" data-assist title="' + (on ? "AI Assist: ask anything about this lab" : "Neoco AI: ask about this website") + '" aria-label="' + (on ? "AI Assist" : "Neoco AI") + '"' + (enabled() ? "" : " hidden") + ">" + SPARK + "</button>"; },
    close: closePanel,
    _page: pageNow, _controls: controls, _run: function (acts) { controls(); return runActs(acts); }, _parse: parseActs, _acts: function (acts) { return runActs(acts); }, _site: function () { siteMap = null; return site(); },
    surface: surface,
    // packs (Phase 2 task 2.2), shared with the board page (boardpage.js): same catalog,
    // same per-surface override in studylab:aiAssist pk, same server-pack recording.
    packs: {
      list: function () { return PACKS.map(function (x) { return { id: x.id, label: x.label, sub: x.sub, on: x.on.slice() }; }); },
      forSurface: packsFor, byId: packById, valid: packValid, mirror: packMirror,
      override: packOverride, setOverride: setPackOverride, active: activePack,
      record: recordServerPack, recordHeader: recordPackHeader, clearServer: clearServerPack
    },
    _test: { pick: pick, pickHTML: pickHTML, parseSlash: parseSlash, memLinesFrom: memLinesFrom, memNorm: memNorm, surfaceOf: surfaceOf, packMirror: packMirror, packsFor: packsFor, packOverride: packOverride, setPackOverride: setPackOverride, activePack: activePack, recordServerPack: recordServerPack, routePersona: routePersona, persona: persona, modeFor: modeFor, capText: capText, capExtra: capExtra, chips: chips, TOOL_CAPS: TOOL_CAPS, ragRank: ragRank, ragPick: ragPick, ragTerms: ragTerms, citeHTML: citeHTML, sourcesHTML: sourcesHTML, memChipHTML: memChipHTML, contextHTML: contextHTML, appHTML: appHTML, openApp: openApp, toolsHere: toolsHere, summariseTurns: summariseTurns, agendaNorm: agendaNorm, agendaFromQuestion: agendaFromQuestion, agendaHTML: agendaHTML, agendaComplete: agendaComplete, wireAgenda: wireAgenda, parseQuiz: parseQuiz, quizHTML: quizHTML, hideQuizSecrets: hideQuizSecrets, contextInfo: contextInfo, isDebugText: isDebugText, isCommandTopic: isCommandTopic, memFix: memFix, augmentAsk: augmentAsk, maybeAutoContinue: maybeAutoContinue, continueAgenda: continueAgenda, scheduleAgendaRetry: scheduleAgendaRetry, pauseAgenda: pauseAgenda, stop: stop, normText: normText, cleanMsg: cleanMsg, addReply: addReply, pieces: pieces, planHistory: planHistory, historyPlan: historyPlan, msgHTML: msgHTML, stripMarkers: stripMarkers, promisesRetry: promisesRetry, extractCheckQuestion: extractCheckQuestion, checkPauseOn: checkPauseOn, setCheckPause: setCheckPause, setStopAt: setStopAt, checkContinue: checkContinue, proceedAgenda: proceedAgenda, setAgenda: setAgenda, saveAgenda: saveAgenda, agendaDoneCount: agendaDoneCount, agendaCurrent: agendaCurrent, agendaCanon: agendaCanon, agendaSameLesson: agendaSameLesson, fail: fail, isWelcomeTemplate: isWelcomeTemplate, chapterHeadHTML: chapterHeadHTML, stopAfterIn: stopAfterIn, stripStopClause: stripStopClause, isStopOnlyAsk: isStopOnlyAsk, cleanAgendaTitle: cleanAgendaTitle, sectionHead: sectionHead, mdFallback: mdFallback, stoppedNote: stoppedNote, scopeMatches: scopeMatches, ask: ask, state: A }
  };
  SL.neoco = { // learner Neoco AI (site-wide website help); the admin's Neoco stays SL.animave / #/animave
    open: function (q) { openPanel("neoco"); if (q) ask(q); },
    close: closePanel, persona: persona
  };
  // the button appears once the app has drawn its first page
  function start() { build(); setTimeout(syncFab, 300); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.addEventListener("load", function () { setTimeout(syncFab, 500); });
})();
