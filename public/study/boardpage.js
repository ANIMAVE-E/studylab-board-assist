/* Excalidraw Assist (prototype): #/board — AI Assist teaches on an Excalidraw
   blackboard. Reachable ONLY from the profile/account menu (account.js).
   The heavy Excalidraw island (board/board.js + board/board.css, built
   separately) is lazy-loaded the first time this route opens and nowhere
   else. Contract assumed from that bundle (window.SLBoard):
     mount(el, opts) -> handle|void, appendStep(skeletons), scrollTo(ids),
     setViewMode(bool), getSceneJSON(), exportPNG(), exportSVG(), destroy(),
     and handle.api (the raw Excalidraw API: updateScene/scrollToContent).
   Phase 3 host glue (this file, because the bundle is minified and its
   appendStep crashes on frame skeletons): frames are injected as real
   scene elements via api.updateScene, laser/highlight are scene-native
   locked pulse elements (correct under any camera/pan, replacing the
   misregistered DOM overlay), clear is an undoable scene clear keeping
   library/appState, and the camera fits revealed-union-new with chrome
   insets (player card/FAB/toolbar) and a readability zoom clamp.
   opts: { theme, viewMode, zenMode:false, UIOptions (nothing hidden: the
   FULL Excalidraw toolbar/UI stays, collapsible on phones by the bundle),
   initialData, onChange(scene) }. A handle returned by mount is preferred
   over the singleton so remounts (back-step, new lesson) stay clean.
   Chat posts to the existing tutor backend: mode "assist", surface "board",
   route "#/board", streaming via SL.agent.json when present. The reply's
   [[draw]] DSL blocks compile via boarddsl.js into step skeletons.
   Stream contract (Dec 2026 fix): the sheet STAYS OPEN while the model
   thinks/streams (closing it on send hid Thinking/errors behind an empty
   board); it closes only when a lesson actually starts drawing. The saved
   model pick (SL.assist.pick, same as the chat) and a qid ride along, so a
   picked Gemini model is honoured here too and the one DSL repair round
   (mode "assist_data", data tool "draw", same qid) does not count again.
   A stream that errors after a usable [[draw]] still draws it (partial
   salvage); empty/quota/credit errors are mapped to plain words with a
   Retry button, never raw codes, never a silent empty board.
   Pack chip (Phase 2 task 2.2): sheet header #bdPackBar shows active pack +
   manual override menu, shared with assist.js (SL.assist.packs); manual
   override sent as pack: "<id>", Auto sends no pack field; server pack wins.
   Phases 3-6: leading /quiz|/eli5|/deep|/exam parsed client-side, stripped,
   sent as slash + depth ("quick"|"deep") + memory (string[], <=4 lines from
   studylab:aiAssist mm via SL.assist.memory) + prefs; DSL parse errors get
   ONE assist_data repair round (same qid) then narration fallback; invented
   [Pn] citations beyond the passages sent are stripped; a deep lesson with
   no Check gets a check prompt appended in the sheet.
   Phase 4 (R4): no restored-board notice (restore + Replay unchanged; the
   status mechanism stays for thinking/errors). Board chats live in the
   left pane of the sheet (KiroCrew layout only, tokens.css colours):
   Board chats are persisted as authenticated documents. The store
   quarantines legacy snapshots without verified ownership.
   Reset fix (owner report 2026-12-22): the native hamburger "Reset
   canvas" empties the scene through onChange but left lesson/dsl alive,
   so the Replay player + pane Replay card survived and replayed the
   lesson on an empty board. A live-elements >0 -> 0 transition outside
   internal clears/remounts now clears lesson state too (msgs, chats and
   library survive). Browse libraries (owner request same day): the
   ORIGINAL Excalidraw browse link is restored (only that external link;
   sign-up/Plus stay guarded) and the addLibrary return is imported
   here, because the embedded component does not handle it.
   Fix-all C (2026-12-22 live-test defects D/E/G): internal tool markers
   ([[web:]], [[lesson:]], [[draw]] blocks, ...) are stripped at render
   time, so streamed, salvaged and OLD saved chats never show them, and
   any message promising Retry carries a working Retry button. Replay
   rebuilds the diagram step by step (step 1 shows only step 1, never
   the finished diagram), and the chat keeps the full step-by-step
   explanation, not only the Check question. Student edits (added,
   moved, restyled, deleted elements) survive back/jump/replay, and
   standalone edge/index labels follow drags.
   Long-topic fix (2026-12-22 WhatsApp test): a long ask (explicit list
   of >=5 areas, or complete/system-design covering many areas; WhatsApp
   always gets its 16 chapters) becomes a deterministic client agenda.
   body.agenda={topic,items:[{id,label,status}],chapter:{index,id,label},
   phase} rides every chapter/follow-up ask; j.agenda/j.context echoes
   merge back. Chapters auto-continue one ask at a time (after playback),
   with Stop and Resume/Continue on the visible outline card -- never a
   Step 1/1 dead end. Agenda persists as an additive key inside the same
   studylab:board:v1 value (active + each chats[] entry); quiz answers
   persist as additive msg keys. Structured quiz replies render as
   interactive options with hidden answers + score; critique follow-ups
   send agenda + board summary as an adversarial textOnly ask.
   Fix-long2 B (live faults): chapter auto-continue never stalls on a
   transient error/empty/incomplete chapter -- deterministic auto-retry
   (3 tries, 1.5s/4s/9s backoff, visibility-aware) before any manual
   Resume; Pause holds auto-continue/playback resumably, Stop = stop
   this turn only and cancels retries. Raw DSL/marker leaks scrubbed at
   render/history/stream (boarddsl scrubLeaks). Chat no longer repeats
   board captions verbatim. Step camera enforces a readable 50% zoom
   floor by focusing the current step (overview only on demand/recap,
   never auto at lesson end); fit insets cover caption/player/FAB/sheet.
   Fix-long3 B: after a chapter Check, auto-continue PAUSES for the
   student's answer by default (toggle Wait for my answer / Auto-continue,
   persisted additive checkWait in studylab:board:v1; answer in chat,
   Continue or Skip check resumes; agenda.awaitingCheck/checkQ persist so
   reload never loses it). Stop-after-chapter-N in the outline
   (agenda.stopAfter/stoppedAt persisted; Resume beyond clears it, Clear
   removes it). Board title = chat chapter heading = outline current
   chapter label (client retitles the DSL, agenda.chapter/boardChapter
   persist and survive save/reload; old mismatches repaired on restore).
   Welcome-back template stripped at render/history; markdown/LaTeX
   scrubbed plain via boarddsl scrubPlain. Player minimises, outline
   collapses, sheet minimises; camera insets measure the actual
   player/sheet rects and refit on minimise/expand.
   Fix-long4 B (Instagram long-topic faults): a Check answer containing
   a colon/list is never re-parsed as a new outline (the gate consumes
   it, incl. while stopped-at-N; a colon/list follow-up never replaces
   an active agenda). Agenda labels dedupe/normalise on parse, persist
   and restore (corrupt duplicates/statuses/gates sanitised, chapter/
   awaiting/stopAfter/boardChapter indices remapped after dedupe).
   Progress is exact: done count, current = first not-done, resume =
   first not-done; a completed chapter is never re-sent (exactly-once
   guard in askChapter/ask/chapterSuccess/scheduleContinue, echo can
   never mark the in-flight or a future chapter done). stopAfter is
   only cleared by Clear / Resume beyond. A stream interruption
   auto-retries the SAME chapter; a partial drawing is never marked
   done. checkFeedback/lastAsk persist additive so a stopped Check
   answer and a Retry survive reload exactly.
   Fix-long5 B (Uber long-topic faults): a prompt's "stop/pause after
   chapter N" (digits or words) sets agenda.stopAfter before teaching
   and instruction clauses are stripped from chapter labels on
   parse/persist/restore; every Check answer gets its own feedback
   turn at once (incl. while stopped-at-N and the final chapter),
   the Check shown is tied to its chapter (checkChapter; a stale
   check is replaced, never shown for the wrong chapter); outline
   progress paints + persists in the same tick a chapter finishes;
   [[page...]]-style tags are stripped at render/history/stream;
   stopped copy is one friendly paused banner (done/next/Resume
   beyond); auto-retry and draw repair are silent (no retry toasts);
   N4 native scene transactions: boarddsl observeScene/createNativeBoard
   own actual-scene observation (ids/text/bounds/bindings/owner/viewport/
   revision, no stale skeleton fallback) and typed ops with actionId +
   expectedRevision idempotency and mandatory post-inspection. Ordinary
   follow-up/chapter/check-grade drawing patches the persistent scene
   (no mergeDSL layout recompute, no remount); legacy loadLesson/player
   remains for first lesson, demos and explicit replay only. Erase is
   exact teacher-owned ids; clear preserves student/library work unless
   explicitly confirmed. Chapters split into concept turns: concept 1 Simple first, later
   concepts Deep, one drawing + one open Check, then wait.
   N5 native whiteboard teacher: normal turns run the real agent loop
   (observe -> choose -> validate -> execute native -> inspect ->
   feedback/correct -> explanation+question ON canvas -> wait) for the
   first lesson too -- no loadLesson/remount, no Step/Next/Prev/Replay
   player, no timer playback, no auto-close of the user's panel. The
   player exists only in explicit replay/demo mode (pane Replay button
   or a demo chip), with an Exit replay control. A compact answer bar
   (text + voice) shows while waiting with the panel closed; new
   concepts land in a framed region below prior work and the camera
   pans there unless the student navigated manually during the turn;
   reduced motion makes camera moves instant.
   N8 async/persistence/replay safety: every async completion (mount,
   bundle, library, chat apply, ask, export, knowledge, theme remount)
   is guarded by captured state identity + chat generation + mount
   generation; a stale mount handle is destroyed, never assigned.
   The canonical scene and image files are saved with the board revision.
   Camera and library preferences stay on the device. Temporary pulses
   and partial native drawing never reach the durable scene. Replay is isolated:
   entering snapshots the canonical scene/camera/lesson metadata,
   replay changes never overwrite canonical storage, and exiting
   restores the snapshot (student work added during replay carries
   over). Reset clears pending check/agenda gates/lastAsk/replay so
   no ghost question survives. Delayed callbacks (160ms stagger,
   camera RAF, pulse/laser, continue/retry/playback) are tracked and
   cancelled on Stop/chat-switch/reset/teardown; a manual pan/zoom
   during a teacher camera animation interrupts it at once. */
(function () {
  "use strict";
  // The store quarantines legacy records without verified ownership.
  var boardLoad = null;
  function boardOwnerCurrent() {
    return !!(S && S.owner && window.SLSync && SLSync.current(S.owner));
  }
  var SPARK = '<svg class="ico bd-spark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>';
  var E = function (s) { return window.SL && SL.esc ? SL.esc(String(s == null ? "" : s)) : String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var ico = function (n) { return window.SL && SL.ico ? SL.ico(n) : '<svg class="ico" aria-hidden="true"><use href="#i-' + n + '"></use></svg>'; };

  // ---- N8 canonical scene / camera / generation guards -----------------
  // Ephemeral Assist marks (pulse/laser/lasso outlines) are locked scene
  // elements for correct camera tracking, but they are NOT student work:
  // they must never persist, export, or resurrect after reload.
  function isEphemeralEl(e) {
    return !!(e && e.customData && e.customData.slPulse);
  }
  function cleanCamera(cam) {
    if (!cam || typeof cam !== "object") return null;
    var x = cam.scrollX, y = cam.scrollY;
    var z = cam.zoom && typeof cam.zoom === "object" ? cam.zoom.value : cam.zoom;
    if (typeof x !== "number" || !isFinite(x) || typeof y !== "number" || !isFinite(y))
      return null;
    if (typeof z !== "number" || !isFinite(z) || z <= 0) z = 1;
    return { scrollX: x, scrollY: y, zoom: Math.max(0.05, Math.min(5, z)) };
  }
  function cameraFromAppState(st) {
    return st ? cleanCamera({ scrollX: st.scrollX, scrollY: st.scrollY, zoom: st.zoom }) : null;
  }
  // Canonical persisted scene: live elements only (no ephemeral pulses,
  // no unbounded deleted tombstones), files referenced by live image
  // elements only, and the actual camera. Additive inside the v1 value:
  // scene.appState carries ONLY scrollX/scrollY/zoom. Bound-element refs
  // to dropped ids are stripped so a restored scene has no dangling ids.
  function canonicalScene(scene, camera) {
    if (!scene || typeof scene !== "object" || !Array.isArray(scene.elements)) return null;
    var live = scene.elements.filter(function (e) {
      return e && typeof e.id === "string" && !e.isDeleted && !isEphemeralEl(e);
    });
    var liveIds = {};
    live.forEach(function (e) { liveIds[e.id] = true; });
    var elements = live.map(function (e) {
      if (Array.isArray(e.boundElements) &&
          e.boundElements.some(function (b) { return !b || !liveIds[b.id]; }))
        return Object.assign({}, e, { boundElements:
          e.boundElements.filter(function (b) { return b && liveIds[b.id]; }) });
      return e;
    });
    var files = scene.files && typeof scene.files === "object" ? scene.files : {};
    var cam = cleanCamera(camera) || cleanCamera(scene.appState) ||
      cleanCamera(scene.camera);
    var out = { elements: elements, files: files };
    if (cam) out.appState = { scrollX: cam.scrollX, scrollY: cam.scrollY,
                              zoom: { value: cam.zoom } };
    return out;
  }
  function sceneCamera(scene) {
    return scene ? cleanCamera(scene.appState) || cleanCamera(scene.camera) : null;
  }
  function cloneJSON(v) {
    try { return v == null ? v : JSON.parse(JSON.stringify(v)); }
    catch (e) { return v; }
  }
  // Generation capture: an async completion may act only for the exact
  // state object + chat generation (+ chat id) that started it. Chat
  // switches bump chatGen even when returning to the same chat id, so
  // A->B->A can never revive a stale callback.
  function captureGen() {
    return { state: S, chatId: S ? S.chatId : null,
             chatGen: S ? S.chatGen : 0, turnGen: S ? S.turnGen : 0,
             mountGen: S ? S.mountGen : 0 };
  }
  function genCurrent(g) {
    return !!(g && boardOwnerCurrent() && S === g.state && S.chatGen === g.chatGen &&
              S.chatId === g.chatId);
  }
  function destroyHandle(h) {
    try { if (h && h.destroy) h.destroy(); } catch (e) { /* already gone */ }
  }
  // Tracked delayed callback: cleared en masse by invalidateTurnWork
  // (Stop/chat-switch/reset/teardown/replay-exit), and generation-checked
  // at fire time as a second line of defence.
  function delayed(fn, ms) {
    var mine = S, gen = captureGen();
    var t = setTimeout(function () {
      if (mine) mine.delayedTimers = mine.delayedTimers.filter(function (x) { return x !== t; });
      if (!genCurrent(gen)) return;
      fn();
    }, ms);
    if (S) S.delayedTimers.push(t);
    return t;
  }
  function clearDelayed() {
    if (!S) return;
    S.delayedTimers.forEach(clearTimeout); S.delayedTimers = [];
  }

  var DEMOS = [
    { id: "lb", label: "Load balancer", dsl: [
      "title: Load Balancer",
      "step: :: Thousands of users arrive at once. One server cannot take them all.",
      "user((Users|client)) -> lb[Load Balancer|service]",
      "step: :: The load balancer spreads requests across healthy servers, round-robin or least-connections.",
      "lb -> s1[Server 1|service]; lb -> s2[Server 2|service]; lb -> s3[Server 3|service]",
      "step: :: Health checks spot a dead server and stop sending it traffic. The rest absorb the load.",
      "s1 -> db[Database|db]; s2 -> db; s3 -> db; db -.->|health| lb",
      "note: If one server dies, traffic goes to the rest"
    ].join("\n") },
    { id: "url", label: "URL shortener", dsl: [
      "title: URL Shortener",
      "layout: lr",
      "step: :: A long URL comes in. We mint a short code and store the mapping.",
      "user((User|client)) -> api[API Service|service]",
      "api -> gen[Code Generator|service]",
      "step: :: The mapping is saved once, then read millions of times. Reads dominate.",
      "gen -> db[URL Store|db]",
      "step: :: A click checks the cache first. Hit: redirect instantly. Miss: read the store, then fill the cache.",
      "api -> hit{Cache hit?}",
      "hit ->|yes| cache[Redis Cache|cache]",
      "hit ->|no| db",
      "cache -> redir(Redirect 302|service); db -> redir"
    ].join("\n") },
    { id: "ll", label: "Linked list", dsl: [
      "title: Linked List — insert at head",
      "layout: lr",
      "step: :: Each node holds a value and a pointer to the next node. Head points at the first.",
      "head[Head|client] -> a[10|service]; a -> b[20|service]; b -> c[30|service]; c -> nul((null))",
      "step: :: To insert 5 at the front, make the new node first. Order matters: point it at the old head before moving head.",
      "new[5|cache] -> a",
      "step: :: Now move head to the new node. Nothing was copied or shifted: insertion is O(1).",
      "head -> new",
      "note: Reverse the two steps and you lose the whole list"
    ].join("\n") }
  ];

  // Kiro IDE-like dashboard: modes + packs (Phase 2 placeholders, labelled
  // as such) + lesson controls + the full Excalidraw tool list. The tools
  // themselves live in the canvas toolbar and are never hidden; this panel
  // only names them so a student can explore what the board can do.
  var MODES = [{ id: "chat", label: "Chat", desc: "Simple AI chat" }]; // Lesson/Deep/Quiz/Check archived
  var PACKS = [
    { id: "core-teach", desc: "Teach any topic on the board", on: true },
    { id: "board-draw", desc: "Richer diagrams, flows, tables" },
    { id: "lab-guide", desc: "Guide inside labs + code editor" },
    { id: "dsa-coach", desc: "Arrays, trees, pointers, dry runs" },
    { id: "devops-lab", desc: "Pipelines, clusters, incidents" }
  ];
  var TOOLS = ["Selection", "Hand (pan)", "Rectangle", "Diamond", "Ellipse",
    "Arrow", "Line", "Freedraw", "Text", "Image", "Eraser", "Frame",
    "Magic frame (AI)", "Embeddable", "Laser pointer"];

  var S = null; // live page state; rebuilt on every render, torn down off-route
  function blank() {
    return { el: null, api: null, bundle: null, msgs: [], lesson: null, step: -1,
             playing: false, timer: 0, busy: false, ctrl: null, summary: "", dsl: "",
             scene: null, skeletons: [], unlocked: true, library: null, saveT: 0, observer: null,
             deep: false, pace: 2600, queue: [], lastZoom: null,
             panel: false, controls: false, mode: "teach", packpop: false, left: null, pickModel: "", slash: "", slashpop: false,
             pendingFrames: [], pulseTimers: [], revealSeq: 0,
             chatsOpen: false, chatId: null, chatMeta: { t: "New chat", u: 0 },
             app: null, appNote: "", kq: "", kres: null, kbusy: false,
             critFocus: "all", critSnap: null, deepTopic: "", steps: [],
             chats: [], panePref: true, renaming: null, liveEls: 0, mountGen: 0, chatGen: 0,
             replaySnapshot: null, delayedTimers: [],
             expectInternalEmpty: false, importingLib: false,
             lastAsk: null, askSeq: 0, stopAsk: false, agenda: null, agendaRun: null, ctxInfo: null,
             retry: null, contTimer: 0, contToken: 0, overview: false, userPausedPlay: false,
             checkWait: true, boardChapter: null, playerMin: false, turnState: null, stopSeq: 0,
             teacherSession: null, turnGen: 0, pendingCommit: null, lastGradeAnswerId: null,
             replayMode: false, manualNavAt: 0, turnStartedAt: 0, nativeFocusIds: [], loopEvents: [],
             outlineOpen: true, sheetMini: false, checkFeedback: null,
             studentEls: {}, editedEls: {}, deletedIds: {}, seenIds: {}, labelBase: {}, rebuilding: false,
             appending: false, liveIdsPrev: {} };
  }
  function theme() {
    var t = document.documentElement.getAttribute("data-theme");
    return t === "dark" ? "dark" : "light"; // AMOLED is dark + true-black page (tokens.css)
  }
  // ---- board chats (R4): top-level fields = active chat, chats[] = inactive
  function newChatId() { return "b-" + crypto.randomUUID(); }
  // Internal tool markers must NEVER reach the student (live defect D:
  // [[web:...]] leaked verbatim, old chats showed [[lesson:...]]). Strip
  // at every render/save/stream boundary, not only on the happy path:
  // known tool tags, whole [[draw]]/[[lesson]] blocks, a marker still
  // streaming in (unterminated), and any alone-on-a-line [[...]] tag.
  var MARKER_NAMES = "web|lesson|board|look|recall|search|read|my|admin|open|mark|remember|file|helper|check|fetch|run|ask|shot|draw|page|pages|source|sources|cite|citation|ref|context|agenda|chapter|ws\\.[\\w]+";
  function stripPageTags(text) { // [[page: 3]] / [page 3] never reach the student
    return String(text == null ? "" : text)
      .replace(/\[\[\s*pages?\b[^\]]*(?:\](?!\])[^\]]*)*\]\]/gi, " ")
      .replace(/\[\s*pages?\s*[:#]?\s*\d+[^\]]*\]/gi, " ");
  }
  function stripMarkers(text) {
    var t = String(text == null ? "" : text);
    // Welcome-back template (fix-long3 B): a greeting template must
    // never render in board UI/history, incl. old saved chats. Only
    // assistant text passes here; the student's own words are untouched.
    t = t.replace(/^[^\S\n]*welcome back\b[^\n]*$/gim, "")
      .replace(/^\s*welcome back\b[^.!?\n]*[.!?]\s*/i, "");
    t = t.replace(/\[\[\s*(?:draw|lesson)\s*\]\][\s\S]*?\[\[\s*\/(?:draw|lesson)\s*\]\]/gi, "\n");
    // XML drift (<lesson>...</lesson>) leaked verbatim while streaming:
    // whole block, still-streaming unterminated block, and stray tags
    t = t.replace(/<\s*(?:draw|lesson)\s*>[\s\S]*?<\s*\/\s*(?:draw|lesson)\s*>/gi, "\n");
    t = t.replace(/<\s*(?:draw|lesson)\s*>[\s\S]*$/i, "");
    t = t.replace(/<\s*\/?\s*(?:draw|lesson)\s*>/gi, "");
    t = t.replace(new RegExp("\\[\\[\\s*(?:" + MARKER_NAMES + ")\\b[^\\]]*(?:\\](?!\\])[^\\]]*)*\\]\\]", "gi"), "");
    t = t.replace(new RegExp("\\[\\[\\s*(?:" + MARKER_NAMES + ")\\b[^\\]]*$", "i"), ""); // still streaming
    t = stripPageTags(t);
    // any remaining inline [[...]] is an internal tag, not teaching text
    t = t.replace(/\[\[[^\]\n]{0,200}\]\]/g, " ")
      .replace(/\[\[[^\]\n]*$/, ""); // tag still streaming in
    t = t.replace(/^[^\S\n]*\[\[[^\]\n]*\]\][^\S\n]*$/gm, ""); // alone-on-a-line tag
    // raw DSL fragments (Step [Recap]{...} objectives ]], id[Label|kind],
    // bare step:/title:/arrow lines, stray ]]) -- boarddsl owns the rules;
    // this runs at render, history-save and streaming boundaries alike
    if (window.SLBoardDSL && SLBoardDSL.scrubLeaks) t = SLBoardDSL.scrubLeaks(t);
    else t = t.replace(/\]\]+|\[\[+/g, " ");
    return t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ")
      .replace(/ +([.,;:!?])/g, "$1").trim();
  }
  // Player card is the single source of "Step x / y": narration text
  // never repeats (or contradicts) its own numbering.
  function cleanNarration(text) {
    return stripMarkers(text)
      .replace(/^step\s*\d+\s*(?:\/|of)\s*\d+\s*[:.\-\u2013\u2014]?\s*/i, "")
      .replace(/^step\s*\d+\s*[:.\-\u2013\u2014]\s*/i, "");
  }
  function promisesRetry(text) { // the words promise a button: render one
    return /\b(?:tap|press|hit) Retry\b|\bRetry (?:for|to|in|when|and|again)\b|\bRetry[.!\u2014-]|no drawing arrived|did not finish|answer was interrupted/i
      .test(String(text || ""));
  }

  // ---- long-topic agenda + structured quiz (pure helpers) ---------------
  var WHATSAPP_AGENDA = ["Requirements & scale", "Estimation with working",
    "API design", "High-level architecture", "Data model",
    "Message flow: send to receive", "Real-time delivery & WebSockets",
    "Presence, typing & receipts", "Media upload & download",
    "End-to-end encryption", "Storage & sharding", "Caching",
    "Groups & fan-out", "Notifications & offline queue",
    "Reliability, retries & ordering",
    "Security, abuse, monitoring & trade-offs"];
  var GENERIC_AGENDA = ["Requirements & scale", "Estimation with working",
    "API design", "High-level architecture", "Data model", "Core request flow",
    "Storage & sharding", "Caching", "Queues & async work",
    "Real-time / push delivery", "Reliability, retries & ordering",
    "Consistency & failure cases", "Security, abuse & rate limiting",
    "Monitoring & bottlenecks", "Trade-offs & alternatives",
    "Recap & interview answer"];
  function slugId(label, i) {
    return (String(label || "chapter").toLowerCase().replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "").slice(0, 40) || "chapter") + "-" + (i + 1);
  }
  var NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
    seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
    eighteen: 18, nineteen: 19, twenty: 20, "twenty-one": 21,
    "twenty-two": 22, "twenty-three": 23, "twenty-four": 24 };
  var NUM_RE = "(\\d{1,2}|twenty[- ](?:one|two|three|four)|" +
    Object.keys(NUM_WORDS).slice(0, 20).join("|") + ")";
  function numValue(v) {
    v = String(v || "").toLowerCase().replace(/\s+/g, "-");
    return /^\d+$/.test(v) ? +v : (NUM_WORDS[v] || null);
  }
  function parseStopAfter(q) { // "stop after chapter 4" / "pause after four chapters"
    var t = String(q || "");
    var m = new RegExp("\\b(?:stop|pause|halt|break)\\s+(?:after|at)\\s+" +
      "(?:chapter\\s+)?" + NUM_RE + "(?:st|nd|rd|th)?\\b", "i").exec(t) ||
      new RegExp("\\b(?:stop|pause|halt)\\s+(?:when\\s+(?:you\\s+)?" +
        "(?:finish|complete|reach)\\s+)?chapter\\s+" + NUM_RE + "\\b", "i").exec(t) ||
      new RegExp("\\bonly\\s+(?:teach|do|cover)\\s+(?:the\\s+)?first\\s+" +
        NUM_RE + "\\s+chapters?\\b", "i").exec(t);
    var n = m ? numValue(m[1]) : null;
    return n && n >= 1 && n <= 24 ? n : null;
  }
  function stripStopClause(text) { // the instruction is a setting, never a label
    return String(text == null ? "" : text)
      .replace(new RegExp("[,;]?\\s*(?:and\\s+|then\\s+)?\\b(?:stop|pause|halt|break)\\s+" +
        "(?:after|at)\\s+(?:chapter\\s+)?" + NUM_RE +
        "(?:st|nd|rd|th)?(?:\\s+chapters?)?\\b", "gi"), " ")
      .replace(new RegExp("[,;]?\\s*(?:and\\s+|then\\s+)?\\bonly\\s+" +
        "(?:teach|do|cover)\\s+(?:the\\s+)?first\\s+" + NUM_RE +
        "\\s+chapters?\\b", "gi"), " ");
  }
  function stripInstructionClause(text) { // teaching instructions absorbed into a label
    var t = stripStopClause(text)
      .replace(/\b(?:and\s+|then\s+)?(?:stop|pause|halt)\s+(?:after|at)\b.*$/i, "");
    if (/^(?:simple first|then deep|in simple words|step by step|eli5|wait for my answer|auto[- ]?continue|one chapter at a time)(?:\s+then\s+deep)?[.!]?$/i.test(t.trim()))
      return ""; // the whole segment was an instruction, not a chapter
    // cut an instruction clause absorbed after a real label; a label
    // that merely starts with such words ("Step by step flow") is kept
    t = t.replace(/[,;\u2014-]?\s+\b(?:simple first|then deep|go deep|in simple words|step by step|eli5|explain (?:it )?(?:simply|like i'?m five)|wait for my answer|auto[- ]?continue|ask (?:me )?(?:a )?check(?: question)?(?: after each chapter)?|check after each chapter|one chapter at a time)\b.*$/i, "");
    return t.replace(/\s+(?:please|thanks|thank you)\s*$/i, "")
      .replace(/[\s,;:()\u2014-]+$/, "").trim();
  }
  function normAgendaLabel(label) { // "1. Feed" / "Chapter 3: Feed" -> "Feed"
    var lab = stripInstructionClause(
      stripMarkers(label == null ? "" : label).replace(/\s+/g, " ").trim());
    for (var k = 0; k < 3; k++) {
      var before = lab;
      lab = lab.replace(/^[-*\u2022]\s*/, "")
        .replace(/^(?:chapter|part|step)\s+\d+\s*(?:[.):\-–—]\s*|\s+)/i, "")
        .replace(/^\d+\s*[.)]\s*/, "")
        .replace(/^\d+\s*[:\-–—]\s*/, "").trim();
      if (lab === before) break;
    }
    return stripInstructionClause(lab).replace(/[.;]+$/, "").trim().slice(0, 90);
  }
  function agendaKey(label) { // duplicate identity: case/punct/& insensitive
    return normAgendaLabel(label).toLowerCase().replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }
  function agendaItems(labels) { // deduped + normalised, first = current
    var seen = {}, out = [];
    (labels || []).forEach(function (label) {
      var lab = normAgendaLabel(label), key = agendaKey(lab);
      if (!lab || !key || seen[key]) return;
      seen[key] = true;
      out.push({ id: slugId(lab, out.length), label: lab,
                 status: out.length === 0 ? "current" : "todo" });
    });
    return out;
  }
  function agendaNextIndex(items) { // first not-done, else -1 (all done)
    for (var i = 0; i < (items || []).length; i++)
      if (items[i].status !== "done") return i;
    return -1;
  }
  function cleanAgenda(a, remapOut) { // additive persisted key; corrupt = sanitised
    if (!a || !Array.isArray(a.items) || a.items.length < 2) return null;
    var raw = a.items.slice(0, 24), items = [], byKey = {}, byId = {};
    var indexMap = [], lastKept = -1;
    raw.forEach(function (it, i) {
      var lab = it && typeof it.label === "string" ? normAgendaLabel(it.label) : "";
      var key = lab ? agendaKey(lab) : "";
      if (!lab || !key) { indexMap[i] = lastKept; return; }
      var status = ["done", "current", "todo"].indexOf(it.status) >= 0 ? it.status : "todo";
      var id = typeof it.id === "string" && it.id.trim() ? it.id.trim().slice(0, 60) : "";
      var kept = byKey[key] != null ? items[byKey[key]]
        : id && byId[id] != null ? items[byId[id]] : null;
      if (kept) { // duplicate chapter: merge, done wins, never two rows
        if (status === "done") kept.status = "done";
        else if (status === "current" && kept.status !== "done") kept.status = "current";
        indexMap[i] = items.indexOf(kept); lastKept = indexMap[i]; return;
      }
      if (!id || byId[id] != null) id = slugId(lab, items.length);
      if (byId[id] != null) id = id + "-" + (items.length + 1);
      byKey[key] = items.length; byId[id] = items.length;
      items.push({ id: id, label: lab, status: status });
      indexMap[i] = items.length - 1; lastKept = indexMap[i];
    });
    if (items.length < 2) return null;
    if (remapOut) remapOut.indexMap = indexMap;
    var doneCount = items.filter(function (it) { return it.status === "done"; }).length;
    var allDone = doneCount === items.length;
    var nextIdx = agendaNextIndex(items);
    // Exactly one current: the first not-done chapter. Done rows stay
    // done wherever they are (taught is taught); progress/resume use
    // doneCount/nextIdx, so a corrupt gap can neither skip nor repeat.
    items.forEach(function (it, i) {
      if (it.status !== "done") it.status = i === nextIdx ? "current" : "todo";
    });
    var remapIdx = function (v) {
      if (typeof v !== "number" || !isFinite(v)) return null;
      var old = Math.floor(v);
      return old >= 0 && old < indexMap.length && indexMap[old] >= 0
        ? indexMap[old] : null;
    };
    // chapter = the chapter on the board / in chat (title sync), which
    // may be the just-taught done chapter while items[nextIdx] is next.
    // Preserve a valid saved chapter (remapped past removed duplicates);
    // a label that names another kept chapter wins over a stale index.
    var chIdx = nextIdx >= 0 ? nextIdx : items.length - 1;
    if (a.chapter && typeof a.chapter === "object") {
      var byLabel = a.chapter.label ? byKey[agendaKey(a.chapter.label)] : null;
      var mapped = remapIdx(a.chapter.index);
      if (byLabel != null) chIdx = byLabel;
      else if (mapped != null && items[mapped] &&
               (!a.chapter.id || a.chapter.id === items[mapped].id))
        chIdx = mapped;
    }
    // stopAfter is a 1-based chapter count in the OLD list: remap it to
    // the same chapter in the deduped list, never drop or shift it.
    var stopAfter = null;
    if (typeof a.stopAfter === "number" && isFinite(a.stopAfter) &&
        a.stopAfter >= 1 && a.stopAfter <= raw.length) {
      var stopIdx = indexMap[Math.floor(a.stopAfter) - 1];
      if (typeof stopIdx === "number" && stopIdx >= 0) stopAfter = stopIdx + 1;
    }
    // A Check gate is only real on a done chapter whose next chapter is
    // still untaught; anything else would skip or repeat a chapter.
    var awaiting = remapIdx(a.awaitingCheck);
    if (awaiting == null || awaiting >= items.length - 1 ||
        items[awaiting].status !== "done" ||
        items[awaiting + 1].status === "done") awaiting = null;
    // stoppedAt is derived, not trusted: halted iff the stop chapter is
    // already done and chapters remain. stopAfter itself is retained
    // until Clear / Resume beyond, across reload and Check answers.
    var stoppedAt = !!(stopAfter && !allDone && doneCount >= stopAfter);
    // The Check belongs to ONE chapter (checkChapter, additive). A
    // saved checkQ naming another chapter is stale: drop the words,
    // keep the gate, and the UI re-asks for the awaiting chapter.
    var conceptWait = remapIdx(a.conceptWait);
    if (conceptWait == null || conceptWait >= items.length ||
        items[conceptWait].status === "done") conceptWait = null;
    var conceptIndex = typeof a.conceptIndex === "number" && isFinite(a.conceptIndex)
      ? Math.max(0, Math.min(12, Math.floor(a.conceptIndex))) : 0;
    var checkChapter = remapIdx(a.checkChapter);
    if (checkChapter == null && awaiting != null) checkChapter = awaiting;
    if (checkChapter == null && conceptWait != null) checkChapter = conceptWait;
    if (checkChapter != null &&
        (checkChapter >= items.length ||
         (items[checkChapter].status !== "done" && checkChapter !== conceptWait)))
      checkChapter = null;
    var checkQ = checkChapter != null && typeof a.checkQ === "string" &&
        (awaiting == null || checkChapter === awaiting)
      ? stripMarkers(a.checkQ).slice(0, 300) : "";
    if (awaiting != null && checkChapter !== awaiting) {
      checkChapter = awaiting; checkQ = ""; // replaced, never mismatched
    }
    if (conceptWait != null && checkChapter !== conceptWait) {
      checkChapter = conceptWait; checkQ = "";
    }
    var phase = allDone ? "done"
      : awaiting != null || conceptWait != null || stoppedAt ? "paused"
      : ["teaching", "paused", "followup"].indexOf(a.phase) >= 0 ? a.phase : "paused";
    return { topic: typeof a.topic === "string" && stripMarkers(a.topic)
               ? stripInstructionClause(stripMarkers(a.topic).replace(/\s+/g, " ").trim()).slice(0, 90) || "Long topic" : "Long topic",
             items: items,
             chapter: { index: chIdx, id: items[chIdx].id, label: items[chIdx].label },
             phase: phase,
             stopAfter: stopAfter, stoppedAt: stoppedAt,
             awaitingCheck: awaiting, conceptWait: conceptWait,
             conceptIndex: conceptIndex,
             checkChapter: checkChapter, checkQ: checkQ };
  }
  function cleanCheckFeedback(f, agenda) { // additive; stale/corrupt dropped
    if (!f || !agenda || typeof f.a !== "string" || !f.a.trim()) return null;
    var ch = typeof f.ch === "number" ? Math.floor(f.ch) : null;
    var forCh = typeof f.forChapter === "number" ? Math.floor(f.forChapter) : null;
    if (ch == null || forCh == null || !agenda.items[ch] ||
        !agenda.items[forCh] ||
        (agenda.items[forCh].status === "done" && !f.final))
      return null;
    return { q: typeof f.q === "string" ? stripMarkers(f.q).slice(0, 300) : "",
             a: f.a.slice(0, 2000), ch: ch, forChapter: forCh,
             stopped: !!f.stopped, final: !!f.final };
  }
  function cleanLastAsk(l, agenda) { // additive; Retry after reload is exact
    if (!l || typeof l.q !== "string" || !l.q.trim()) return null;
    var o = l.opts && typeof l.opts === "object" ? l.opts : {};
    var chapter = typeof o.chapter === "number" && agenda &&
      agenda.items[Math.floor(o.chapter)] ? Math.floor(o.chapter) : undefined;
    return { q: l.q.slice(0, 32000),
             displayQ: typeof l.displayQ === "string" ? l.displayQ.slice(0, 12000) : l.q.slice(0, 12000),
             instruction: typeof l.instruction === "string" ? l.instruction.slice(0, 32000) : "",
             opts: { chapter: chapter, quiz: !!o.quiz, critique: !!o.critique,
                     critiqueReady: !!o.critiqueReady, textOnly: !!o.textOnly,
                     annotate: !!o.annotate, noUser: true,
                     agendaChapter: typeof o.agendaChapter === "number" && agenda &&
                       agenda.items[Math.floor(o.agendaChapter)]
                       ? Math.floor(o.agendaChapter) : undefined,
                     displayQ: typeof l.displayQ === "string" ? l.displayQ.slice(0, 12000) : undefined,
                     checkGrade: o.checkGrade && typeof o.checkGrade === "object" &&
                       typeof o.checkGrade.checkId === "string" && typeof o.checkGrade.answerId === "string" &&
                       (!agenda || agenda.items[Math.floor(o.checkGrade.ch)])
                       ? { ch: agenda ? Math.floor(o.checkGrade.ch) : undefined,
                           answerId: o.checkGrade.answerId.slice(0, 64),
                           checkId: o.checkGrade.checkId.slice(0, 64),
                           question: String(o.checkGrade.question || "").slice(0, 500),
                           concept: !!o.checkGrade.concept, wasAwaiting: !!o.checkGrade.wasAwaiting,
                           next: agenda && typeof o.checkGrade.next === "number" &&
                             agenda.items[Math.floor(o.checkGrade.next)]
                             ? Math.floor(o.checkGrade.next) : null,
                           stopped: !!o.checkGrade.stopped,
                           final: !!o.checkGrade.final } : undefined,
                     depth: o.depth === "deep" ? "deep" : "quick",
                     retryAttempt: typeof o.retryAttempt === "number"
                       ? Math.max(0, Math.min(9, Math.floor(o.retryAttempt))) : 0 } };
  }
  function agendaIndexOf(items) { // first not-done, else last (display only)
    var i = agendaNextIndex(items);
    return i >= 0 ? i : items.length - 1;
  }
  function agendaBody(a, idx, phase) { // the exact contract shape
    if (!a) return null;
    idx = Math.max(0, Math.min(a.items.length - 1,
      typeof idx === "number" && isFinite(idx) ? Math.floor(idx)
        : agendaIndexOf(a.items)));
    return { topic: a.topic,
             items: a.items.map(function (it) {
               return { id: it.id, label: it.label,
                        status: it.status === "done" ? "done" : "pending" }; }),
             chapter: { index: idx, id: a.items[idx].id, label: a.items[idx].label },
             conceptIndex: a.conceptIndex || 0,
             phase: (a.conceptIndex || 0) === 0 ? "simple" : "deep" };
  }
  function isQuizCommand(q) {
    return /^\s*(?:\/quiz\b|quiz me\b|quiz\b|test me\b|ask me (?:quiz )?questions\b)/i.test(String(q || ""));
  }
  function isCritiqueCommand(q) {
    return /\b(?:critique|criticise|criticize|review my design|find (?:the )?flaws|what(?:'s| is) wrong with (?:this|my) design)\b/i
      .test(String(q || ""));
  }
  function explicitAreas(q) {
    var text = stripStopClause(String(q || ""));
    var lines = text.split(/\n+/).map(function (l) {
      return l.replace(/^\s*(?:[-*\u2022]|\d+[.)])\s*/, "").trim();
    }).filter(function (l) { return l.length >= 2 && l.length <= 70; });
    var seg = "";
    var m = /\b(?:cover|covering|include|including|areas?|topics?|chapters?|parts?|aspects?)\b[^:;\n]*[:\-]\s*([\s\S]+)$/i.exec(text);
    if (m) seg = m[1];
    else if (text.indexOf(":") >= 0) seg = text.slice(text.indexOf(":") + 1);
    else if ((text.match(/,/g) || []).length >= 4) seg = text;
    var raw = seg ? seg.split(/[,;\n]|\s+and\s+/i) : lines;
    var seen = {}, out = [];
    raw.forEach(function (part) {
      var t = String(part || "").replace(/\([^)]*\)/g, " ")
        .replace(/^\s*(?:and|then|also|cover|include|teach|explain)\s+/i, "")
        .replace(/\b(?:in simple words|simple first|then deep|step by step|in depth|please)\b.*$/i, "")
        .replace(/[.?!]+$/, "").replace(/\s+/g, " ").trim();
      if (t.length < 2 || t.length > 70) return;
      if (/^(?:teach|explain|complete|full|system design|simple|deep|eli5)\b/i.test(t)) return;
      if (/\b(?:simple first|then deep|step by step)\b/i.test(t)) return;
      t = normAgendaLabel(t);
      if (t.length < 2 || t.length > 70) return;
      var k = agendaKey(t);
      if (!k || seen[k]) return; seen[k] = true; out.push(t);
    });
    return out.length >= 5 ? out.slice(0, 24) : [];
  }
  function parseAgenda(q) { // long topic -> agenda, else null
    q = String(q || "").trim();
    if (!q || isQuizCommand(q) || isCritiqueCommand(q)) return null;
    var stopAfter = parseStopAfter(q); // set before teaching, never a label
    q = stripStopClause(q).replace(/\s+/g, " ").trim();
    var areas = explicitAreas(q);
    var whatsapp = /\bwhats\s?app\b/i.test(q);
    var complete = /\b(?:complete|full|end[-\s]to[-\s]end|entire|whole)\b/i.test(q);
    var sysDesign = /\bsystem design\b/i.test(q);
    var many = /\b(?:many|all|every|each)\s+(?:areas?|topics?|aspects?|parts?)\b|\b(?:areas?|topics?|aspects?)\b/i.test(q);
    var countM = /(\d+)\s*(?:areas?|topics?|chapters?|parts?)\b/i.exec(q);
    var count = countM ? Math.min(24, Math.max(0, +countM[1])) : 0;
    var labels = null;
    if (whatsapp && (complete || sysDesign || count >= 5 || areas.length >= 5))
      labels = WHATSAPP_AGENDA.slice(); // WhatsApp always teaches all 16
    else if (areas.length >= 5) labels = areas;
    else if ((complete || sysDesign) && (count >= 5 || many || complete)) {
      labels = GENERIC_AGENDA.slice(0, count >= 5 ? Math.min(count, 16) : 12);
      while (labels.length < count) labels.push("Deep dive " + (labels.length - 15) + ": failure cases");
    }
    if (!labels) return null;
    var topic;
    if (whatsapp) topic = "WhatsApp system design" + (/\b2\s?b(?:illion)?\b/i.test(q) ? " (2B users)" : "");
    else {
      topic = q.split(/[:\n]|\bcover(?:ing)?\b|\binclude\b/i)[0]
        .replace(/^\s*(?:please\s+)?(?:teach me|teach|explain|show me|walk me through)\s+/i, "")
        .replace(/^(?:the|a|an)\s+/i, "").replace(/\b(?:complete|full|entire|whole)\s+/i, "")
        .replace(/\s+/g, " ").trim().slice(0, 90);
      if (!topic || topic.length < 3) topic = sysDesign ? "System design" : "Long topic";
      topic = topic.charAt(0).toUpperCase() + topic.slice(1);
    }
    var items = agendaItems(labels);
    if (items.length < 2) return null;
    return { topic: stripInstructionClause(stripMarkers(topic)) || "Long topic",
             items: items,
             chapter: { index: 0, id: items[0].id, label: items[0].label },
             phase: "teaching",
             stopAfter: stopAfter && stopAfter < items.length ? stopAfter : null,
             stoppedAt: false,
             awaitingCheck: null, checkChapter: null, checkQ: "" };
  }
  function isAnswerLike(q) { // "A: because..." / a bare list = an answer
    var text = String(q || "").trim();
    if (/^(?:answer|ans|option)\s*[:.)\-]/i.test(text)) return true;
    if (/^[a-d]\s*[:.)\-]\s/i.test(text)) return true;
    var lines = text.split(/\n+/).filter(function (l) { return l.trim(); });
    var listed = lines.filter(function (l) {
      return /^\s*(?:[-*\u2022]|\d+\s*[.)])\s+/.test(l); }).length;
    return listed >= 3 || (lines.length >= 5 && listed >= 2);
  }
  function isExplicitLongTopic(q) { // a deliberate new long-topic ask
    var text = String(q || "");
    if (isAnswerLike(text)) return false;
    if (/\bwhats\s?app\b/i.test(text) &&
        /\b(?:complete|full|entire|whole|system design)\b/i.test(text)) return true;
    if (/\b(?:complete|full|entire|whole|end[-\s]to[-\s]end)\b/i.test(text) &&
        /\b(?:system design|design|topic|lesson|course|areas?|chapters?)\b/i.test(text))
      return true;
    return /^\s*(?:please\s+)?(?:teach|explain|show me|walk me through|cover)\b/i.test(text) &&
      (/\bsystem design\b/i.test(text) ||
       /\b\d+\s*(?:areas?|topics?|chapters?|parts?)\b/i.test(text) ||
       /\b(?:all|every|each|many)\s+(?:areas?|topics?|aspects?|parts?)\b/i.test(text));
  }
  function cleanQuiz(z) {
    if (!z || !Array.isArray(z.questions)) return null;
    var qs = z.questions.slice(0, 10).map(function (x) {
      if (!x || typeof x.q !== "string" || !Array.isArray(x.options) || x.options.length !== 4)
        return null;
      if (typeof x.answer !== "number" || x.answer < 0 || x.answer > 3) return null;
      return { q: stripMarkers(x.q).slice(0, 500),
               options: x.options.map(function (o) { return stripMarkers(o).slice(0, 300); }),
               answer: x.answer,
               explanation: typeof x.explanation === "string" ? stripMarkers(x.explanation).slice(0, 600) : "" };
    }).filter(Boolean);
    return qs.length ? { intro: typeof z.intro === "string" ? stripMarkers(z.intro).slice(0, 400) : "",
                         questions: qs } : null;
  }
  function parseQuiz(text) { // structured Q / A-D / Answer: X, else null
    var t = String(text || "");
    var head = /(?:^|\n)\s*(?:Q\s*)?(\d+)[.):]\s*|(?:^|\n)\s*Question\s+(\d+)\s*[:.)]\s*/gi;
    var marks = [], m;
    while ((m = head.exec(t))) marks.push({ at: m.index, bodyAt: head.lastIndex });
    if (!marks.length) return null;
    var questions = [];
    marks.forEach(function (mk, i) {
      var block = t.slice(mk.bodyAt, i + 1 < marks.length ? marks[i + 1].at : t.length);
      var opts = {}, om, optRe = /(?:^|\n)\s*([A-D])[.)]\s*([^\n]+)/g, firstOpt = -1;
      while ((om = optRe.exec(block))) {
        if (firstOpt < 0) firstOpt = om.index;
        opts[om[1]] = om[2].trim();
      }
      var ans = /\bAnswer\s*:\s*([A-D])\b/i.exec(block);
      var expl = /\bExplanation\s*:\s*([^\n]+)/i.exec(block);
      var qtext = (firstOpt >= 0 ? block.slice(0, firstOpt) : block)
        .replace(/\bAnswer\s*:[\s\S]*$/i, "").replace(/\s+/g, " ").trim();
      if (!qtext || !opts.A || !opts.B || !opts.C || !opts.D || !ans) return;
      questions.push({ q: qtext, options: [opts.A, opts.B, opts.C, opts.D],
                       answer: "ABCD".indexOf(ans[1].toUpperCase()),
                       explanation: expl ? expl[1].trim() : "" });
    });
    if (!questions.length) return null;
    return cleanQuiz({ intro: t.slice(0, marks[0].at).trim(), questions: questions });
  }
  function stripQuizAnswers(text) { // streaming quiz must not leak answers
    return String(text || "").replace(/^[ \t]*(?:Answer|Explanation)\s*:.*$/gim, "").trim();
  }
  function cleanMsgs(list) {
    return (Array.isArray(list) ? list : []).filter(function (m) { return m && typeof m.t === "string"; })
      .map(function (m) {
        var r = m.r === "u" ? "u" : "a";
        var out = { r: r, t: r === "a" ? stripMarkers(m.t) : m.t, demo: m.demo,
          mid: m.mid, turnId: m.turnId, err: !!m.err || !!m.busy, retry: !!m.retry || !!m.busy };
        if (m.busy) out.t = "This turn was interrupted. Retry when you are ready.";
        var quiz = r === "a" ? cleanQuiz(m.quiz) : null; // additive keys only
        if (quiz) { out.quiz = quiz;
          if (Array.isArray(m.quizAns))
            out.quizAns = m.quizAns.slice(0, quiz.questions.length).map(function (v) {
              return typeof v === "number" && v >= 0 && v <= 3 ? v : null; });
        }
        return out;
      }).filter(function (m) { return m.t || m.r === "u"; });
  }
  function lessonTitle(dsl, summary) {
    var m = /^\s*title:\s*(.+)$/m.exec(String(dsl || ""));
    return stripMarkers(m ? m[1].trim() : "") || stripMarkers(summary || "");
  }
  function chatTitleOf(msgs, dsl, summary, scene, skeletons) {
    var f = (msgs || []).filter(function (m) { return m.r === "u" && m.t; })[0];
    if (f) { var t = f.t.replace(/\s+/g, " ").trim(); return t.length > 52 ? t.slice(0, 50) + "\u2026" : t; }
    var lt = lessonTitle(dsl, summary); if (lt) return lt.length > 52 ? lt.slice(0, 50) + "\u2026" : lt;
    if ((scene && Array.isArray(scene.elements) && scene.elements.some(function (e) { return e && !e.isDeleted; })) ||
        (Array.isArray(skeletons) && skeletons.length)) return "Board drawing";
    return "New chat";
  }
  function chatHasContent(c) {
    return !!(c.queued || c.draft || (c.msgs && c.msgs.length) || c.agenda || c.dsl || (c.skeletons && c.skeletons.length) ||
      (c.scene && Array.isArray(c.scene.elements) && c.scene.elements.some(function (e) { return e && !e.isDeleted; })));
  }
  function remapBoardChapter(v, agenda, remap) {
    if (typeof v !== "number" || !isFinite(v) || !agenda) return null;
    var old = Math.floor(v);
    var mapped = remap && remap.indexMap && old >= 0 &&
      old < remap.indexMap.length ? remap.indexMap[old] : old;
    return typeof mapped === "number" && agenda.items[mapped] ? mapped : null;
  }
  function cleanTurnState(t) { // resumable waiting turn (additive, reload-safe)
    if (!t || typeof t !== "object") return null;
    var goal = typeof t.goal === "string" ? stripMarkers(t.goal).slice(0, 200) : "";
    var pending = typeof t.pendingQuestion === "string"
      ? stripMarkers(t.pendingQuestion).slice(0, 500) : "";
    if (!goal && !pending) return null;
    return { goal: goal, pendingQuestion: pending,
      conceptIndex: typeof t.conceptIndex === "number" && isFinite(t.conceptIndex)
        ? Math.max(0, Math.min(12, Math.floor(t.conceptIndex))) : 0,
      chapter: typeof t.chapter === "number" && isFinite(t.chapter)
        ? Math.max(0, Math.floor(t.chapter)) : null,
      boardIds: (Array.isArray(t.boardIds) ? t.boardIds : [])
        .filter(function (x) { return typeof x === "string" && /^[A-Za-z][\w-]{0,63}$/.test(x); })
        .slice(0, 40) };
  }
  function setTurnState(goal, pendingQuestion, chapter) {
    var ids = [];
    try { ids = (S.lesson ? S.lesson.all : S.skeletons || [])
      .map(function (e) { return e.id; })
      .filter(function (x) { return /^[A-Za-z][\w-]{0,63}$/.test(x); }).slice(0, 40); }
    catch (e) { ids = []; }
    S.turnState = cleanTurnState({ goal: goal || (S.agenda ? S.agenda.topic : ""),
      pendingQuestion: pendingQuestion || "",
      conceptIndex: S.agenda ? (S.agenda.conceptIndex || 0) : 0,
      chapter: typeof chapter === "number" ? chapter : null, boardIds: ids });
  }
  // ---- N3 durable teacher session (additive beside agenda/turnState) ----
  // agentcore owns the shared schema/transitions; this host layer mirrors
  // agenda/topic/camera into it and commits the pending Check ONLY after
  // the actual canvas is verified (drawLessons), never on a model reply.
  function agentCore() { return window.SL && SL.agent ? SL.agent : null; }
  function cleanTeacherSession(raw) {
    var A = agentCore();
    return A && A.cleanTeacherSession ? A.cleanTeacherSession(raw) : null;
  }
  function migrateTeacherSession(legacy) {
    var A = agentCore();
    if (A && A.migrateTeacherSession) return A.migrateTeacherSession(legacy || {});
    return cleanTeacherSession(legacy && legacy.teacherSession);
  }
  function sessionCamera() {
    // Replay camera is isolated: never let it overwrite the saved live
    // camera (snapshot camera wins while replaying).
    if (S.replayMode && S.replaySnapshot)
      return S.replaySnapshot.camera || sceneCamera(S.replaySnapshot.scene) ||
        (S.teacherSession ? S.teacherSession.camera : null);
    try {
      var st = S.api && S.api.getAppState ? S.api.getAppState() : null;
      var cam = cameraFromAppState(st);
      if (cam) return cam;
    } catch (e) { /* camera is best-effort resume state */ }
    return sceneCamera(S.scene) ||
      (S.teacherSession ? cleanCamera(S.teacherSession.camera) : null);
  }
  // Refresh S.scene from the ACTUAL live scene, canonicalised. Skipped
  // during replay (isolated), stagger append and rebuild (partial scene
  // must never overwrite the canonical one).
  function syncCanonicalFromLive() {
    if (!S || S.replayMode || S.appending || S.rebuilding || !S.api) return S && S.scene;
    var els = sceneElementsAll();
    if (!els) return S.scene;
    var cam = sessionCamera();
    S.scene = canonicalScene({ elements: sceneForPersistence(els),
      files: Object.assign({}, (S.scene && S.scene.files) || {}, rawApi()?.getFiles?.() || {}) }, cam);
    if (cam && S.teacherSession)
      S.teacherSession = cleanTeacherSession(Object.assign({}, S.teacherSession,
        { camera: cam }));
    return S.scene;
  }
  function syncTeacherSession(patch) {
    patch = patch || {};
    var prev = cleanTeacherSession(S.teacherSession) || {};
    var a = S.agenda;
    var topic = patch.topic || (a && a.topic) ||
      (prev.topic && prev.topic !== "This Topic" ? prev.topic : null) ||
      (S.turnState && S.turnState.goal ? String(S.turnState.goal).split("/")[0].trim() : null) ||
      prev.topic || "This Topic";
    var chapterIndex = patch.chapterIndex != null ? patch.chapterIndex
      : a ? (a.conceptWait != null ? a.conceptWait
             : a.awaitingCheck != null ? a.awaitingCheck
             : a.checkChapter != null ? a.checkChapter
             : a.chapter ? a.chapter.index : prev.chapterIndex)
      : prev.chapterIndex;
    var next = Object.assign({}, prev, patch, {
      sessionId: prev.sessionId || ("s-" + String(S.chatId || "board").slice(0, 60)),
      topic: topic,
      conceptIndex: patch.conceptIndex != null ? patch.conceptIndex
        : a ? (a.conceptIndex || 0) : (prev.conceptIndex || 0),
      chapterIndex: chapterIndex,
      goal: patch.goal || (S.turnState && S.turnState.goal) || prev.goal || topic,
      plan: a ? a.items.map(function (it) {
              return { id: it.id, label: it.label,
                       status: it.status === "done" ? "done" : "pending" }; })
            : prev.plan,
      conceptId: patch.conceptId || (a && chapterIndex != null && a.items[chapterIndex]
        ? a.items[chapterIndex].id : prev.conceptId),
      region: patch.region || (a && chapterIndex != null && a.items[chapterIndex]
        ? a.items[chapterIndex].label : prev.region),
      camera: patch.camera || sessionCamera() || prev.camera,
      generation: S.turnGen || prev.generation || 0,
      updatedAt: Date.now() });
    if (patch.pendingCheck === undefined) next.pendingCheck = prev.pendingCheck || null;
    if (patch.phase === undefined)
      next.phase = prev.phase || (next.pendingCheck ? "waiting_answer" : "idle");
    S.teacherSession = cleanTeacherSession(next);
    return S.teacherSession;
  }
  function commitSessionPending(question, chapter, verified, opts) {
    // Host-verified commit: verified = {ids:[live canvas ids], visibleId}
    if (!question || !verified || !verified.visibleId || !verified.observation) return null;
    syncTeacherSession({ phase: "running" });
    var prev = S.teacherSession && S.teacherSession.pendingCheck;
    var pending = { id: prev && prev.question === question && prev.visibleElementId === verified.visibleId ? prev.id
        : "check-" + ((typeof chapter === "number" ? chapter : 0) + 1) + "-" +
          (S.agenda ? (S.agenda.conceptIndex || 0) : 0) + "-" + (S.turnGen || 0),
      conceptId: S.agenda && typeof chapter === "number" && S.agenda.items[chapter]
        ? S.agenda.items[chapter].id : null,
      question: question, visibleElementId: verified.visibleId || null,
      attempts: opts && typeof opts.attempts === "number" ? opts.attempts
        : prev && prev.question === question ? prev.attempts : 0 };
    var A = agentCore();
    if (A && A.commitPendingCheck) {
      var r = A.commitPendingCheck(S.teacherSession, pending,
        { ok: true, verifiedIds: verified.ids, visibleElementId: verified.visibleId,
          observation: verified.observation || null,
          revision: verified.revision || null,
          generation: S.teacherSession.generation, turnId: S.teacherSession.turnId,
          actionId: "commit-" + pending.id, op: "annotate" });
      if (!r.ok) return null;
      S.teacherSession = r.session;
    } else {
      S.teacherSession = cleanTeacherSession(Object.assign({}, S.teacherSession,
        { pendingCheck: pending, phase: "waiting_answer" }));
    }
    S.pendingCommit = null;
    return S.teacherSession;
  }
  function verifyLessonOnCanvas(lessons, question, expectedId) {
    // Actual scene evidence: live elements from this lesson, and the
    // question element when the drawing carries it as native text.
    var live = {};
    sceneElements().forEach(function (e) { live[e.id] = e; });
    var ids = [], visibleId = null;
    (lessons || []).forEach(function (l) {
      ((l.compiled && l.compiled.allIds) || []).forEach(function (id) {
        if (live[id] && ids.indexOf(id) < 0) ids.push(id);
      });
    });
    if (question) {
      var normQ = function (s) { return String(s || "").normalize("NFC")
        .replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
        .replace(/^Check:\s*/i, "").replace(/\s+/g, " ").trim().toLowerCase(); };
      var q = normQ(question);
      sceneElements().forEach(function (e) {
        if (visibleId || e.type !== "text" || e.isDeleted ||
            e.opacity === 0 || !(e.width > 0) || !(e.height > 0) || !q) return;
        var t = normQ(e.text);
        // Exact, wrapped/contained, or the expected element carrying a
        // Check line: all prove the question landed. Exact-only matching
        // intermittently rejected good drawings (wrapping/punctuation).
        if (t === q || t.indexOf(q) >= 0 || q.indexOf(t) >= 0 && t.length > 12 ||
            (expectedId && e.id === expectedId && /^check:/i.test(String(e.text || "").trim())))
          visibleId = e.id;
      });
    }
    var obs = boardObservation();
    if (visibleId && obs && live[visibleId]) {
      var actual = live[visibleId];
      obs = Object.assign({}, obs, { elements: (obs.elements || []).filter(function (e) { return e.id !== visibleId; }).concat([{ id: visibleId, text: String(actual.text || (actual.label && actual.label.text) || ""), isDeleted: !!actual.isDeleted }]) });
      if (ids.indexOf(visibleId) < 0) ids.push(visibleId);
    }
    var liveCount = Object.keys(live).length;
    return { ok: ids.length > 0 && (!question || !!visibleId), ids: ids, visibleId: visibleId,
      emptyCanvas: liveCount === 0, liveCount: liveCount,
      code: liveCount === 0 ? "canvas_empty" : null,
      observation: obs, revision: obs ? obs.revision : null };
  }
  // A native turn owns only its own acknowledged mutations. A later
  // learner edit is never rolled back, even if it touched a teacher shape.
  function nativeSnapshot() {
    return cloneJSON((sceneElementsAll() || []).filter(function (e) {
      return e && e.id && !isEphemeralEl(e);
    }));
  }
  function nativeIndex(els) {
    var by = Object.create(null);
    (els || []).forEach(function (e) { if (e && e.id) by[e.id] = e; });
    return by;
  }
  function nativeEqual(a, b) { return JSON.stringify(a || null) === JSON.stringify(b || null); }
  function nativeDelta(action, before, after, reported, delayed) {
    var old=nativeIndex(before),next=nativeIndex(after),p=action.payload||{};
    var allowed=new Set([p.id].concat(reported||[]).filter(Boolean)),
      members=new Set(action.op==="group"?p.members||[]:[]),changed=[],unrelated=[];
    var metadata=new Set(["version","versionNonce","updated"]);
    function same(a,b){return JSON.stringify(a)===JSON.stringify(b);}
    function ownedAddition(el){var cd=el&&el.customData||{};return el&&(cd.slActionId===action.actionId ||
      allowed.has(el.id)||allowed.has(el.containerId)||allowed.has(cd.slLabelFor)||allowed.has(cd.slIndexFor)||allowed.has(cd.slSketchLabel));}
    Object.keys(Object.assign({},old,next)).forEach(function(id){
      var prior=old[id],now=next[id];if(nativeEqual(prior,now))return;
      if(!prior && ownedAddition(now)){
        // Delayed append is captured only after the native renderer lands.
        // If a learner has already versioned that new object, preserve it.
        if(delayed && (now.version||1)>1){unrelated.push(id);return;}
        changed.push({id:id,before:null,after:now});return;
      }
      if(!prior||!now){unrelated.push(id);return;}
      var permitted=new Set();
      if(action.op==="update" && id===p.id){
        ["x","y","width","height","angle","opacity","strokeColor","backgroundColor","strokeWidth","points"].forEach(function(k){if(p[k]!=null)permitted.add(k);});
        if(p.text!=null||p.label!=null)["text","originalText","label","name","width","height"].forEach(k=>permitted.add(k));
        if(p.kind!=null)permitted.add("customData");
      }
      if(action.op==="update" && now.containerId===p.id){
        if(p.x!=null||p.y!=null||p.width!=null||p.height!=null)["x","y","width","height"].forEach(k=>permitted.add(k));
        if(p.text!=null||p.label!=null)["text","originalText","width","height"].forEach(k=>permitted.add(k));
      }
      if(action.op==="connect" && (id===p.from||id===p.to))permitted.add("boundElements");
      if(action.op==="group" && members.has(id))["frameId","groupIds"].forEach(k=>permitted.add(k));
      if(action.op==="erase"){
        if(allowed.has(id)||allowed.has(prior.containerId)||allowed.has(prior.customData?.slLabelFor))permitted.add("isDeleted");
        ["boundElements","startBinding","endBinding","start","end","frameId","customData"].forEach(k=>permitted.add(k));
      }
      var inverse=Object.assign({},now),has=false,foreign=false;
      new Set(Object.keys(prior).concat(Object.keys(now))).forEach(function(k){
        if(metadata.has(k)||same(prior[k],now[k]))return;
        if(!permitted.has(k)){foreign=true;return;}
        // Exact requested property mismatch is a learner edit or native
        // conversion error, not attributable to the intended write.
        if(action.op==="update" && id===p.id && p[k]!=null && !same(p[k],now[k]) &&
            !(typeof p[k]==="number"&&typeof now[k]==="number"&&Math.abs(p[k]-now[k])<=2)){
          foreign=true;return;
        }
        if(Object.prototype.hasOwnProperty.call(prior,k))inverse[k]=cloneJSON(prior[k]);else delete inverse[k];
        has=true;
      });
      if(has)changed.push({id:id,before:inverse,after:now});
      if(foreign)unrelated.push(id);
    });
    return {changed:changed,unrelated:unrelated};
  }
  function rollbackNativeChanges(entries, live) {
    var next = (live || []).slice(), changed = false, retained = [];
    for (var i = entries.length - 1; i >= 0; i--) {
      var e = entries[i], index = next.findIndex(function (el) { return el.id === e.id; });
      var now = index >= 0 ? next[index] : null;
      if (!now || !e.before || !e.after) {
        if (!nativeEqual(now, e.after)) { retained.push(e.id); continue; }
        if (!now && !e.before) continue;
      }
      var restored;
      if (now && e.before && e.after) {
        restored = Object.assign({}, now);
        var edited = false;
        new Set(Object.keys(e.before).concat(Object.keys(e.after))).forEach(function (key) {
          if (["version", "versionNonce", "updated"].includes(key) ||
              JSON.stringify(e.before[key]) === JSON.stringify(e.after[key])) return;
          if (JSON.stringify(now[key]) !== JSON.stringify(e.after[key])) { retained.push(e.id); return; }
          if (Object.prototype.hasOwnProperty.call(e.before, key)) restored[key] = cloneJSON(e.before[key]);
          else delete restored[key];
          edited = true;
        });
        if (!edited) continue;
      } else restored = e.before ? cloneJSON(e.before) : Object.assign({}, now, { isDeleted: true });
      restored.version = Math.max(restored.version || 0, now && now.version || 0) + 1;
      restored.versionNonce = Math.floor(Math.random() * 2147483647);
      if (index >= 0) next[index] = restored; else next.push(restored);
      // A restored version is our own write, so the earlier transaction
      // can be compared to this now-restored state by its original fields.
      for (var j = i - 1; j >= 0; j--) if (entries[j].id === e.id &&
          nativeEqual(entries[j].after, e.before)) {
        entries[j] = Object.assign({}, entries[j], { after: restored }); break;
      }
      changed = true;
    }
    return { elements: next, changed: changed, retained: retained };
  }
  // A pending Excalidraw append can land after Stop. Only untouched,
  // exact tagged additions from that cancelled action are discarded;
  // an ambiguous or learner-modified object is kept, never guessed at.
  function discardCancelledNative(elements) {
    if (!S || !S.cancelledNative || S.cleaningCancelled) return false;
    var kill = {};
    elements.forEach(function (e) {
      var cd = e && e.customData || {};
      if (!e.isDeleted && cd.slActionId && S.cancelledNative[cd.slActionId] && (e.version || 1) <= 1)
        kill[e.id] = true;
    });
    if (!Object.keys(kill).length) return false;
    elements.forEach(function (e) { if (e.containerId && kill[e.containerId] && (e.version || 1) <= 1) kill[e.id] = true; });
    var next = elements.map(function (e) {
      var patch = kill[e.id] ? { isDeleted: true } : null;
      if (!patch && (e.boundElements || []).some(function (b) { return kill[b.id]; }))
        patch = { boundElements: e.boundElements.filter(function (b) { return !kill[b.id]; }) };
      return patch ? Object.assign({}, e, patch, { version: (e.version || 1) + 1,
        versionNonce: Math.floor(Math.random() * 2147483647) }) : e;
    });
    if (!rawApi()) return false;
    S.cleaningCancelled = true; S.expectInternalEmpty = true;
    try { rawApi().updateScene({ elements: next, captureUpdate: "NEVER" }); }
    finally { S.cleaningCancelled = false; S.expectInternalEmpty = false; }
    return true;
  }
  function sceneForPersistence(elements) {
    var tx = S && S.nativeTxn;
    if (!tx) return elements;
    var changes = tx.changes.slice();
    if (tx.inflight && tx.inflight.after)
      changes = changes.concat(nativeDelta(tx.inflight.action, tx.inflight.before, tx.inflight.after, []).changed);
    var rolled = rollbackNativeChanges(changes, cloneJSON(elements)).elements;
    var pending = tx.inflight && tx.inflight.action.actionId, removed = {};
    if (pending) rolled.forEach(function (e) {
      if (!e.isDeleted && e.customData && e.customData.slActionId === pending && (e.version || 1) <= 1) removed[e.id] = true;
    });
    return rolled.filter(function (e) { return !removed[e.id] && !removed[e.containerId]; });
  }
  // One non-interactive visual cursor per native teacher transaction.
  // Drafts are ephemeral screen projections of the exact native action,
  // never canvas content or fabricated execution evidence.
  function clearNativeDrafts(tx) {
    var visual = tx && tx.visual;
    if (!visual) return;
    (visual.drafts || []).forEach(function (el) { if (el && el.remove) el.remove(); });
    visual.drafts = [];
  }
  function clearNativeVisual(tx) {
    if (!tx || !tx.visual) return;
    clearNativeDrafts(tx);
    if (tx.visual.pointer && tx.visual.pointer.remove) tx.visual.pointer.remove();
    tx.visual = null;
  }
  function finishNativeTxn(tx, commit) {
    // A teardown may invalidate the generation before this runs; still
    // remove only that old transaction's pointer and drafts.
    clearNativeVisual(tx);
    if (!tx || !genCurrent(tx.gen) || S.nativeTxn !== tx) return;
    S.nativeTxn = null;
    if (commit) return;
    var changes = tx.changes.slice();
    if (tx.inflight) {
      var flight = tx.inflight;
      if (flight.after) changes = changes.concat(nativeDelta(flight.action, flight.before, flight.after, []).changed);
      if (tx.unsettled) {
        S.cancelledNative = S.cancelledNative || {};
        S.cancelledNative[flight.action.actionId] = true;
        var cancelled = Object.keys(S.cancelledNative);
        if (cancelled.length > 80) delete S.cancelledNative[cancelled[0]];
      }
    }
    var rolled = rollbackNativeChanges(changes, nativeSnapshot());
    if (rolled.changed && rawApi()) {
      S.expectInternalEmpty = true;
      rawApi().updateScene({ elements: rolled.elements, captureUpdate: "NEVER" });
      S.expectInternalEmpty = false;
      syncCanonicalFromLive();
    }
    // Do not replay rolled-back actionIds on Retry. Retain earlier
    // committed teacher events and leave any learner-modified item intact.
    if (S.teacherSession && Array.isArray(S.teacherSession.journal))
      S.teacherSession = cleanTeacherSession(Object.assign({}, S.teacherSession,
        { journal: S.teacherSession.journal.filter(function (j) { return !tx.actionIds[j.actionId]; }),
          boardRevision: boardObservation() && boardObservation().revision }));
    S.nativePartial = rolled.retained.length > 0 || !!tx.unsettled;
  }
  function invalidateTurnWork(reason, opts) {
    // Stop/reset/chat-switch: generation bump makes every captured
    // callback stale (reveal stagger, camera RAF, pulse/laser, continue,
    // retry, playback); timers cleared, appending released, call aborted.
    opts = opts || {};
    if (!S) return;
    if (S.nativeTxn) finishNativeTxn(S.nativeTxn, false);
    if (S.composerQueued) holdComposerQueue();
    S.turnGen = (S.turnGen || 0) + 1;
    S.askSeq++; // a late model reply can never append to the next chat
    S.revealSeq++; S._camSeq = (S._camSeq || 0) + 1; S.contToken++;
    S._camAnim = null; S._camExpected = null;
    clearDelayed();
    clearTimeout(S.timer); clearTimeout(S.contTimer); S.contTimer = 0;
    S._contFire = null;
    if (S.retry) { clearTimeout(S.retry.timer); S.retry = null; }
    S.pulseTimers.forEach(clearTimeout); S.pulseTimers = [];
    S.playing = false; S.appending = false; S.rebuilding = false;
    S.pendingCommit = null;
    if (opts.abort !== false && S.ctrl) {
      try { S.ctrl.abort(); } catch (e) { /* already done */ }
    }
    clearPulses();
    void reason;
  }
  function applySessionCamera() {
    var cam = cleanCamera(S.teacherSession && S.teacherSession.camera) ||
      sceneCamera(S.scene);
    var api = rawApi();
    if (!cam || !api || !api.updateScene) return;
    S._camExpected = { x: cam.scrollX, y: cam.scrollY, z: cam.zoom };
    S._camSeen = S._camExpected; S._camUntil = Date.now() + 300;
    try { api.updateScene({ appState: { scrollX: cam.scrollX,
      scrollY: cam.scrollY, zoom: { value: cam.zoom } } }); }
    catch (e) { /* stale camera never blocks the board */ }
  }
  function cleanChat(c) { // corrupt entries are dropped/sanitised, never fatal
    if (!c || typeof c.id !== "string" || !c.id || !Array.isArray(c.msgs)) return null;
    var remap = {}, agenda = cleanAgenda(c.agenda, remap);
    return { id: c.id, t: typeof c.t === "string" && c.t ? c.t.slice(0, 60) : chatTitleOf(c.msgs, c.dsl, c.summary, c.scene, c.skeletons),
             u: typeof c.u === "number" && isFinite(c.u) ? c.u : 0, rn: c.rn ? 1 : undefined,
             msgs: cleanMsgs(c.msgs), dsl: typeof c.dsl === "string" ? c.dsl : "",
             summary: typeof c.summary === "string" ? c.summary : "",
             skeletons: Array.isArray(c.skeletons) ? c.skeletons : [],
             agenda: agenda,
             boardChapter: remapBoardChapter(c.boardChapter, agenda, remap),
             checkFeedback: cleanCheckFeedback(c.checkFeedback, agenda), turnState: cleanTurnState(c.turnState),
             teacherSession: migrateTeacherSession({ teacherSession: c.teacherSession,
               agenda: agenda, turnState: cleanTurnState(c.turnState),
               chatId: c.id, scene: c.scene }),
             lastAsk: cleanLastAsk(c.lastAsk, agenda),
             queued: cleanQueue(c.queued, c.id), draft: typeof c.draft === "string" ? c.draft : "",
             ownership: cleanOwnership(c.ownership), questionsDeferred: c.questionsDeferred === true,
             scene: canonicalScene(c.scene) };
  }
  function snapshotActive() { // persist the SANITISED agenda, never raw dupes
    syncCanonicalFromLive();
    var remap = {}, agenda = cleanAgenda(S.agenda, remap);
    // Mid-replay, the snapshot is the CANONICAL live lesson, not the
    // replay step currently on screen.
    var snap = S.replayMode && S.replaySnapshot ? S.replaySnapshot : null;
    return { id: S.chatId, t: S.chatMeta.t, u: S.chatMeta.u, rn: S.chatMeta.rn || undefined,
             msgs: cleanMsgs(S.msgs),
             dsl: snap ? snap.dsl : S.dsl, summary: snap ? snap.summary : S.summary,
             skeletons: snap ? snap.skeletons : S.skeletons, agenda: agenda,
             boardChapter: remapBoardChapter(snap ? snap.boardChapter : S.boardChapter, agenda, remap),
             checkFeedback: cleanCheckFeedback(S.checkFeedback, agenda), turnState: cleanTurnState(S.turnState),
             teacherSession: cleanTeacherSession(S.teacherSession),
             lastAsk: cleanLastAsk(S.lastAsk, agenda),
             queued: cleanQueue(S.composerQueued, S.chatId),
             draft: S.el.querySelector("#bdIn")?.value || "",
             ownership: cleanOwnership(S.ownership), questionsDeferred: S.questionsDeferred === true,
             scene: canonicalScene(snap ? snap.scene : S.scene,
               snap ? snap.camera : sessionCamera()) };
  }
  function agoB(ms) { var d = (Date.now() - ms) / 1000;
    return d < 60 ? "just now" : d < 3600 ? Math.floor(d / 60) + "m ago" :
           d < 86400 ? Math.floor(d / 3600) + "h ago" : Math.floor(d / 86400) + "d ago"; }
  function cleanQueue(q, id) {
    return q && q.chatId === id && typeof q.text === "string" && q.text.trim()
      ? { id: q.id || "queued-" + id, text: q.text, chatId: id, auto: false } : null;
  }
  function cleanOwnership(value) {
    var copy = Object.create(null);
    Object.keys(value || {}).forEach(function (id) {
      if (/^[\w-]{1,80}$/.test(id) && typeof value[id] === "string") copy[id] = value[id];
    });
    return copy;
  }
  function exportChatsJSON(chats, name) {
    var body = JSON.stringify({ v: 1, exportedAt: new Date().toISOString(),
      chats: chats.map(cleanChat).filter(Boolean) }, null, 2);
    download(name, new Blob([body], { type: "application/json" }));
  }
  function exportAllChats() {
    exportChatsJSON([snapshotActive()].concat(S.chats), "study-board-chats.json");
    setStatus("Exported all board chats as JSON.");
  }
  function importChats(file) {
    var scope = captureGen();
    if (file.size > 64 * 1024 * 1024) { setStatus("Choose an export under 64 MB."); return; }
    file.text().then(function (raw) {
      if (!genCurrent(scope)) return;
      var parsed = JSON.parse(raw);
      if (parsed.v !== 1 || !Array.isArray(parsed.chats)) throw new Error("Invalid board export");
      var chats = parsed.chats.map(cleanChat);
      if (chats.some(function (c) { return !c; })) throw new Error("Invalid board in export");
      chats.forEach(function (chat) {
        chat.id = newChatId();
        chat.ownership = {};
        chat.teacherSession = null;
        chat.turnState = null;
        chat.queued = null;
        S.store.stage(chat.id, durableChat(chat));
        S.chats.push(chat);
      });
      paintChats();
    }).catch(function () { if (genCurrent(scope)) setStatus("Could not import this board export."); });
  }
  function durableChat(chat) {
    var out = Object.assign({}, chat);
    if (out.scene) out.scene = { elements: out.scene.elements, files: out.scene.files };
    if (out.teacherSession) out.teacherSession = Object.assign({}, out.teacherSession, { camera: null, updatedAt: 0 });
    return out;
  }
  function saveNow() {
    if (!boardOwnerCurrent() || !S.store || S.nativeTxn?.inflight && !S.nativeTxn.inflight.after || S.committingTeacher) return;
    clearTimeout(S.saveT); S.saveT = 0;
    if (!S.chatMeta.rn) S.chatMeta.t = chatTitleOf(S.msgs, S.dsl, S.summary, S.scene, S.skeletons);
    S.msgs.forEach(function (m) { if (!m.mid) m.mid = crypto.randomUUID(); });
    var chat = snapshotActive();
    S.store.setPreferences({ active: S.chatId, library: S.library, checkWait: S.checkWait,
      playerMin: S.playerMin, outlineOpen: S.outlineOpen, sheetMini: S.sheetMini,
      pace: S.pace, pane: S.panePref, camera: sessionCamera() });
    var record = durableChat(chat);
    var signature = JSON.stringify(Object.assign({}, record, { u: 0 }));
    if (signature === S.savedSignature) return;
    if (chatHasContent(chat) || S.savedSignature) {
      record.u = S.chatMeta.u = Date.now();
      S.store.stage(chat.id, record, S.displayedBase);
      S.savedSignature = signature;
    }
  }
  function save() {
    if (!boardOwnerCurrent()) return;
    clearTimeout(S.saveT);
    var saveGen = captureGen();
    S.saveT = setTimeout(function () { if (genCurrent(saveGen)) saveNow(); }, 150);
  }
  function flushSave() { if (S && S.saveT) saveNow(); }
  function restore() {
    var chats = S.initialBoards || [], device = S.store.preferences();
    var active = chats.find(function (chat) { return chat.id === device.active; });
    // Active chat was reset/deleted (or is a fresh empty chat): reopen
    // EMPTY under that id, other chats stay in the pane -- never fall
    // back to another chat's drawing/messages (per-chat isolation).
    if (!active && device.active)
      return Object.assign({}, device, { activeChat: device.active, msgs: [],
        dsl: "", summary: "", skeletons: [], agenda: null, turnState: null,
        teacherSession: null, scene: { elements: [], files: {} },
        chatMeta: { t: "New chat", u: Date.now() }, chats: chats });
    if (!active) active = chats[0];
    if (!active) return null;
    return Object.assign({}, active, device, { activeChat: active.id,
      scene: canonicalScene(active.scene, device.active === active.id ? device.camera : null),
      chatMeta: { t: active.t, u: active.u, rn: active.rn }, chats: chats.filter(function (chat) { return chat.id !== active.id; }) });
  }
  function boardStoreUpdated(scope, store) {
    if (!SLSync.current(scope) || !S || S.store !== store) return;
    var node = S.el.querySelector("[data-bd-sync]");
    if (node) node.textContent = store.status();
    var boards = store.boards();
    var active = boards.find(function (board) { return board.id === S.chatId; });
    var ids = new Set(boards.map(function (board) { return board.id; }));
    if (!S.renaming) {
      S.chats = boards.filter(function (board) { return board.id !== S.chatId; }).map(cleanChat);
      paintChats();
    }
    if (S.busy || S.replayMode || S.appending || S.rebuilding || !S.api || S.saveT ||
        Date.now() - (S.lastCanvasInput || 0) < 1000 ||
        S.api.getAppState?.()?.editingTextElement || S.el.querySelector("#bdIn")?.value) return;
    if (active) {
      var signature = JSON.stringify(Object.assign({}, active, { u: 0 }));
      if (S.savedSignature === signature) S.displayedBase = store.baseline(active.id);
      else {
        var next = cleanChat(active);
        if (!next) return;
        var camera = sessionCamera();
        if (camera && next.scene) next.scene = canonicalScene(next.scene, camera);
        applyChat(next, true);
        S.savedSignature = signature;
      }
    } else if (S.savedSignature && !ids.has(S.chatId)) {
      applyChat({ id: newChatId(), t: "New chat", msgs: [] });
    } else if (S.openFirstRemote && !S.savedSignature && boards.length) {
      S.openFirstRemote = false;
      applyChat(cleanChat(boards[0]));
    }
  }
  function agendaRunFor(a) { // run state derived from persisted agenda gate
    if (!a || a.phase === "done") return null;
    var awaiting = a.awaitingCheck != null, stopped = !!a.stoppedAt;
    var nxt = agendaNextIndex(a.items);
    return { active: false, paused: true, error: false,
             pendingNext: awaiting ? a.awaitingCheck + 1
               : stopped && nxt >= 0 ? nxt : null,
             waiting: false, awaitingCheck: awaiting, stoppedAt: stopped };
  }
  function paintChats() {
    if (!S || !S.el) return;
    var pane = S.el.querySelector(".bd-pane"), list = S.el.querySelector("#bdChatList");
    var chat = S.el.querySelector(".bd-chat");
    if (chat) chat.classList.toggle("is-pane", !!S.chatsOpen);
    S.el.querySelectorAll('[data-bd="chats"]').forEach(function (tog) {
      tog.setAttribute("aria-expanded", String(!!S.chatsOpen));
      tog.classList.toggle("is-on", !!S.chatsOpen);
    });
    if (pane) { pane.setAttribute("aria-hidden", String(!S.chatsOpen)); pane.inert = !S.chatsOpen; }
    if (!list) return;
    if (S.renaming && list.querySelector("[data-bd-rename-input]") &&
        document.activeElement === list.querySelector("[data-bd-rename-input]")) return; // keep typing
    var active = { id: S.chatId, t: S.chatMeta.t, u: S.chatMeta.u, msgs: S.msgs, dsl: S.dsl, summary: S.summary, on: true };
    var seenRow = {}, rows = [active].concat(S.chats).filter(function (c) {
      if (!c || seenRow[c.id]) return false; seenRow[c.id] = 1; return true;
    }).sort(function (a, b) { return b.u - a.u; });
    var day = 86400000, t0 = new Date().setHours(0, 0, 0, 0), last = "", h = "";
    var grp = function (u) { return u >= t0 ? "Today" : u >= t0 - day ? "Yesterday" : u >= t0 - 6 * day ? "Last 7 days" : "Older"; };
    rows.forEach(function (c) {
      var g = grp(c.u || 0);
      if (g !== last) { h += '<p class="bd-pane__g">' + g + "</p>"; last = g; }
      var n = (c.msgs || []).length, lt = lessonTitle(c.dsl, c.summary);
      var meta = agoB(c.u || Date.now()) + " \u00b7 " + n + " message" + (n === 1 ? "" : "s") + (lt && lt !== c.t ? " \u00b7 " + lt : "");
      var dis = S.busy ? ' disabled title="Wait for this answer, or Stop this turn"' : "";
      if (S.renaming === c.id) {
        h += '<div class="bd-pane__i' + (c.on ? " is-on" : "") + '"><input class="bd-pane__ren" data-bd-rename-input="' + E(c.id) +
             '" maxlength="60" value="' + E(c.t) + '" aria-label="Chat name"></div>';
        return;
      }
      h += '<div class="bd-pane__i' + (c.on ? " is-on" : "") + '">' +
        '<button type="button" class="bd-pane__b" data-bd="openchat" data-id="' + E(c.id) + '"' +
        (c.on ? ' aria-current="true"' : "") + dis + "><b>" + E(c.t || "New chat") + "</b><small>" + E(meta) + "</small></button>" +
        '<button type="button" class="bd-pane__x" data-bd="renamechat" data-id="' + E(c.id) + '" aria-label="Rename chat" title="Rename chat"' + dis + ">" + ico("pencil") + "</button>" +
        '<button type="button" class="bd-pane__x" data-bd="delchat" data-id="' + E(c.id) + '" aria-label="Delete chat" title="Delete chat"' + dis + ">" + ico("x") + "</button></div>";
    });
    if (!S.chats.length && !chatHasContent(active))
      h += '<p class="bd-pane__none">No board chats yet. Ask for a topic and it is saved here.</p>';
    h += '<div class="bd-pane__storage"><p data-bd-sync role="status">' + E(S.store ? S.store.status() : "") + '</p>' +
      '<div class="bd-pane__storage-acts"><button type="button" class="bd-chip" data-bd="export-chats">Export chats</button>' +
      '<button type="button" class="bd-chip" data-bd="import-chats">Import chats</button>' +
      '<input id="bdImport" type="file" accept="application/json,.json" hidden>' +
      (S.store?.legacyRecovery?.() ? '<button type="button" class="bd-chip" data-bd="export-legacy">Export verified older chats</button>' : '') +
      '</div>' + (S.store?.quarantineExists?.() ? '<p>Older local boards without verified ownership are retained on this device. Import an export you can verify belongs to you.</p>' : '') + '</div>';
    list.innerHTML = h;
    paintMetaSettings(); paintLog();
    var rep = S.el.querySelector(".bd-pane__replay");
    if (rep) rep.hidden = !S.replayMode;
    var nb = S.el.querySelector('.bd-pane__new');
    if (nb) nb.disabled = !!S.busy;
  }
  function setPane(open, focus) {
    if (!S) return;
    S.chatsOpen = !!open;
    if (innerWidth >= 1200) { S.panePref = S.chatsOpen; save(); }
    paintChats();
    var paneMine = S;
    if (focus) setTimeout(function () { // after the tap's own focus settles
      var n = S && S === paneMine && (focus === "pane" ? S.el.querySelector(".bd-pane__new")
        : Array.prototype.find.call(S.el.querySelectorAll('[data-bd="chats"]'), function (b) { return b.offsetParent !== null; }));
      if (n) n.focus();
    }, 60);
  }
  function applyChat(c, incoming) {
    S.chatGen = (S.chatGen || 0) + (incoming ? 0 : 1); // every prior async completion is stale
    S.controls=false; S.modelpop=false; setBoardEffortOpen(false,false);
    S.mountGen = (S.mountGen || 0) + (incoming ? 0 : 1); // incl. a mount still in flight
    invalidateTurnWork("chat-switch"); // no ghost timers/reveal from the old chat
    S.busy = false; S.stopAsk = false; S.replaySnapshot = null;
    S.chatId = c.id; S.chatMeta = { t: c.t || "New chat", u: c.u || Date.now(), rn: c.rn || undefined };
    S.displayedBase = S.store.baseline(c.id);
    S.savedSignature = chatHasContent(c) ? JSON.stringify(Object.assign({}, durableChat(c), { u: 0 })) : null;
    S.composerQueued = cleanQueue(c.queued, c.id);
    S.ownership = cleanOwnership(c.ownership);
    S.questionsDeferred = c.questionsDeferred === true;
    var input = S.el.querySelector("#bdIn"); if (input) input.value = c.draft || "";
    S.msgs = (c.msgs || []).slice(); S.visibleMessages = 80; S.dsl = c.dsl || ""; S.summary = c.summary || "";
    var remapC = {};
    S.agenda = cleanAgenda(c.agenda, remapC); S.ctxInfo = null;
    S.boardChapter = remapBoardChapter(c.boardChapter, S.agenda, remapC);
    S.checkFeedback = cleanCheckFeedback(c.checkFeedback, S.agenda); S.turnState = cleanTurnState(c.turnState);
    S.teacherSession = migrateTeacherSession({ teacherSession: c.teacherSession,
      agenda: S.agenda, turnState: S.turnState, chatId: c.id, scene: c.scene });
    if (S.teacherSession?.phase === "running")
      S.teacherSession = cleanTeacherSession(Object.assign({}, S.teacherSession, {
        phase: S.teacherSession.pendingCheck ? "waiting_answer" : "paused" }));
    S.turnGen = S.teacherSession ? (S.teacherSession.generation || 0) : S.turnGen;
    S.lastGradeAnswerId = S.teacherSession && S.teacherSession.lastGrade
      ? S.teacherSession.lastGrade.answerId || null : null;
    S.lastAsk = cleanLastAsk(c.lastAsk, S.agenda);
    S.agendaRun = agendaRunFor(S.agenda);
    if (S.agenda && S.agenda.phase === "teaching") S.agenda.phase = "paused";
    S.skeletons = c.skeletons || []; S.scene = canonicalScene(c.scene);
    S.lesson = null; S.step = -1; S.playing = false; S.replayMode = false; S.nativeFocusIds = [];
    S.pendingFrames = []; S.renaming = null;
    S.studentEls = {}; S.editedEls = {}; S.deletedIds = {}; S.seenIds = {}; S.labelBase = {};
    S.appending = false; S.liveIdsPrev = {};
    syncRestoredTitle();
    if (S.dsl && window.SLBoardDSL) {
      try { S.lesson = window.SLBoardDSL.compile(S.dsl); S.step = S.lesson.steps.length - 1;
            if (S.boardChapter != null) S.summary = S.lesson.summary; }
      catch (e) { S.lesson = null; }
    }
    enrichChatFromLesson();
    S.rebuilding = true;
    try { paintMsgs(); paintPlayer(); paintPack(); paintChats(); paintAgenda(); setStatus(""); }
    finally { S.rebuilding = false; }
    if (incoming && rawApi()) {
      var api = rawApi(), prior = sceneElementsAll(), ids = new Set((S.scene?.elements || []).map(function (el) { return el.id; }));
      var removed = prior.filter(function (el) { return !ids.has(el.id) && !el.isDeleted && !isEphemeralEl(el); })
        .map(function (el) { return Object.assign({}, el, { isDeleted: true, version: (el.version || 0) + 1,
          versionNonce: Math.floor(Math.random() * 2147483647) }); });
      S.rebuilding = true; S.expectInternalEmpty = true;
      try {
        api.addFiles?.(Object.values(S.scene?.files || {}));
        api.updateScene({ elements: (S.scene?.elements || []).concat(removed), captureUpdate: "NEVER" });
      } finally { S.rebuilding = false; S.expectInternalEmpty = false; }
      return;
    }
    var applied = captureGen();
    remount(S.scene).then(function () {
      if (!genCurrent(applied) || !S.api) return; // stale switch never appends
      if (!S.scene && S.skeletons.length) appendSkeletons(S.skeletons);
      if (S.api && S.api.setViewMode) S.api.setViewMode(false);
      reconcilePendingCheck();
      applySessionCamera(); // reload/switch restores waiting state + camera, no replay
      paintChats();
    });
  }
  function stashActive() { // push active snapshot to inactive list if it has content
    if (!chatHasContent(snapshotActive())) return;
    S.chats = S.chats.filter(function (c) { return c.id !== S.chatId; });
    S.chats.push(snapshotActive());
  }
  function busyGuard() {
    if (!S.busy) return false;
    setStatus("Wait for this answer, or Stop this turn, then switch chats.");
    return true;
  }
  function newBoardChat() {
    if (busyGuard()) return;
    S.openFirstRemote = false;
    stopPlay(); flushSave(); stashActive();
    applyChat({ id: newChatId(), t: "New chat", u: Date.now(), msgs: [], dsl: "", summary: "", skeletons: [], scene: null });
    saveNow();
    if (innerWidth < 1200) setPane(false);
    if (innerWidth >= 700) { var inp = S.el.querySelector("#bdIn"); if (inp) inp.focus(); }
  }
  function openBoardChat(id) {
    if (id === S.chatId) { if (innerWidth < 1200) setPane(false); return; }
    if (busyGuard()) return;
    var target = S.chats.filter(function (c) { return c.id === id; })[0];
    if (!target) return;
    stopPlay(); flushSave();
    S.chats = S.chats.filter(function (c) { return c.id !== id; });
    stashActive();
    applyChat(target); saveNow();
    if (innerWidth < 1200) setPane(false);
  }
  function deleteBoardChat(id) {
    if (busyGuard()) return;
    if (!confirm("Delete this chat?")) return;
    stopPlay(); flushSave();
    blog("state", "chat deleted: " + id);
    S.store.stage(id, null); // tombstone: server + local, no resurrect
    if (id !== S.chatId) {
      S.chats = S.chats.filter(function (c) { return c.id !== id; });
      saveNow(); paintChats(); return;
    }
    var rest = S.chats.slice().sort(function (a, b) { return b.u - a.u; });
    if (rest.length) {
      S.chats = S.chats.filter(function (c) { return c.id !== rest[0].id; });
      applyChat(rest[0]);
    } else {
      applyChat({ id: newChatId(), t: "New chat", u: Date.now(), msgs: [], dsl: "", summary: "", skeletons: [], scene: null });
    }
    saveNow();
  }
  function commitRename(id, value) {
    var t = String(value || "").trim().slice(0, 60);
    if (id === S.chatId) {
      if (t) { S.chatMeta.t = t; S.chatMeta.rn = 1; }
      else { S.chatMeta.rn = undefined; S.chatMeta.t = chatTitleOf(S.msgs, S.dsl, S.summary, S.scene, S.skeletons); }
    } else {
      S.chats.forEach(function (c) {
        if (c.id !== id) return;
        if (t) { c.t = t; c.rn = 1; }
        else { c.rn = undefined; c.t = chatTitleOf(c.msgs, c.dsl, c.summary, c.scene, c.skeletons); }
        c.u = Date.now(); S.store.stage(c.id, durableChat(c));
      });
    }
    S.renaming = null; saveNow(); paintChats();
  }

  // ---- lazy bundle: board/board.css + board/board.js, only on this route ----
  var BUNDLE_V = "6917251c"; // cache-bust: stale chunk hashes must never hang the board
  function loadBundle() {
    if (window.SLBoard) return Promise.resolve(window.SLBoard);
    if (!S) return Promise.reject(new Error("board route left"));
    if (S.bundle) return S.bundle;
    var mine = S;
    mine.bundle = new Promise(function (resolve, reject) {
      var settled = false;
      var clearMine = function () { if (mine.bundle) mine.bundle = null; };
      var timer = setTimeout(function () {
        if (settled) return; settled = true; clearMine();
        reject(new Error("board bundle timed out after 20s (slow network or stale cache)"));
      }, 20000);
      var done = function (fn, v) { if (settled) return; settled = true; clearTimeout(timer); fn(v); };
      if (!document.querySelector('link[data-sl-board]')) {
        var link = document.createElement("link");
        link.rel = "stylesheet"; link.href = "board/board.css?v=" + BUNDLE_V; link.setAttribute("data-sl-board", "1");
        document.head.appendChild(link);
      }
      var sc = document.createElement("script");
      sc.type = "module"; // the bundle is ESM; it sets window.SLBoard
      sc.src = "board/board.js?v=" + BUNDLE_V;
      sc.onload = function () { window.SLBoard ? done(resolve, window.SLBoard) : (clearMine(), done(reject, new Error("board bundle loaded without window.SLBoard"))); };
      sc.onerror = function () { clearMine(); done(reject, new Error("board/board.js could not load")); };
      document.head.appendChild(sc);
    });
    return mine.bundle;
  }
  function withTimeout(promise, ms, label) {
    var timer = 0;
    var timed = new Promise(function (_r, reject) {
      timer = setTimeout(function () {
        reject(new Error(label + " timed out after " + Math.round(ms / 1000) + "s"));
      }, ms);
    });
    return Promise.race([promise, timed]).then(function (v) {
      clearTimeout(timer); return v;
    }, function (e) { clearTimeout(timer); throw e; });
  }
  function liveCount(els) { // pulses are transient Assist marks, not content
    return (Array.isArray(els) ? els : []).filter(function (e) {
      return e && !e.isDeleted && !(e.customData && e.customData.slPulse);
    }).length;
  }
  // BOARD TOOL KNOWLEDGE (owner rule 2026-12-24): ANY API model added
  // here -- ChatGPT, Claude, Gemini, Nvidia, Meta, any other -- must
  // receive this map so it knows which board tool is where and what it
  // is for. It is tool knowledge only, NOT teacher/lesson rules. Keep
  // in sync with brain/BOARD-TOOLS.md; new provider paths must send it.
  var BOARD_TOOL_KNOWLEDGE =
    "Board tool map -- this board is part of you when Board is On. The user sees Excalidraw on phone; you use the same tools via ONE [[draw]]...[[/draw]] DSL block (one statement per line, no coordinates, no raw JSON). Plain questions: prose only. " +
    "SCREEN LAYOUT: top-left hamburger menu; top-right sidebar toggle (opens Find/Library panel); bottom toolbar left-to-right: hand, selection, pencil/freedraw, eraser, rectangle, arrow, text (A), more (three dots); undo/redo buttons sit above bottom toolbar right; orange AI stars button right side opens AI Assist chat. " +
    "BOTTOM TOOLBAR: hand (pan/move canvas by dragging; DSL: zoom: a|all moves camera) | selection arrow (tap/drag to select, move, resize elements; DSL: lasso: a, b selects elements) | pencil/freedraw (hand-drawn strokes; DSL: sketch id[Curve]) | eraser (tap element to delete it; DSL: erase: a, clear: deletes all elements, chat stays) | rectangle (box/step/service; DSL: id[Label|kind]; also diamond id{Question?} decision, ellipse id((Label)) start/end/state, rounded id(Label) soft box -- shape variants of same family) | arrow (connect/flow; DSL: a -> b, a ->|label| b labelled, a ~> b curved, a -.-> b dashed/optional, a ==> b thick/main, a <-> b two-way; line a -- b plain connector/divider) | text A (free label/title; DSL: text id[Caption]) | more three-dots (opens More tools menu below). " +
    "MORE MENU (bottom-right three dots): Insert image (action: insert-image <url> places a real picture, tool: image opens picker; DSL: image id[Label] placeholder) | Sticky note (note pinned on board; DSL: sticky id[Text] or note: text) | Frame tool (section/group boundary around elements; DSL: frame id[Name] {a, b}) | Web Embed (embed a web page/link on canvas; action: web-embed <url> places it, tool: web embed selects the tool) | Draw to shape (rough hand stroke auto-cleaned into shape; DSL: sketch or the clean shape directly) | Laser pointer (temporary pointer trail to point at things; DSL: laser: a pulses on element, highlight: a rings it) | Bucket fill (fill closed shape with colour; DSL: kind on rectangle e.g. id[Label|service] gives coloured fill) | Generate > Text to diagram AI (Excalidraw built-in text-to-diagram; you do this natively via [[draw]]) | Generate > Mermaid to Excalidraw (paste Mermaid code, becomes diagram; you can output equivalent [[draw]] instead). " +
    "SIDEBAR (top-right toggle): Find tab (magnifier; 'Find text on canvas...' search box jumps to matching text) | Library tab (book icon; saved shape library, 'No items added yet...' when empty, 'Browse libraries' button opens original Excalidraw libraries to download shapes, three-dots for library options; you CAN open it (action: open-library), browse (action: browse-libraries), add a library (action: add-library <url>) and insert any item (action: insert-library <number from library list in board state>)). " +
    "HAMBURGER MENU (top-left): Open (open a saved .excalidraw file; action: open-file picker, action: load-scene <url> loads directly) | Save to... (save board file; action: save downloads .excalidraw) | Export image... (action: export png|svg|json downloads, action: export-image opens the dialog) | Command palette (action: command-palette) | Find on canvas (action: open-find, action: find <text>) | Help (action: help) | Reset the canvas (deletes THIS chat and its drawing completely, fresh empty chat; other chats untouched; action: reset-canvas does exactly this; clear: in DSL only removes elements, chat stays) | Light mode (toggle light/dark theme) | Canvas background (colour swatch for board background) | Preferences (opens Preferences submenu below). " +
    "PREFERENCES SUBMENU (hamburger > Preferences): Select on Wrap/Overlap (Wrap = selection box must fully contain element; Overlap = touching is enough) | Input Trackpad/Mouse (gesture style for pan/zoom) | Tool lock (keep tool active after each use instead of returning to selection) | Snap to objects (elements snap-align to each other while moving) | Toggle grid (show/hide background grid) | Zen mode (hide UI chrome, canvas only) | View mode (read-only viewing, no editing) | Canvas & Shape properties (panel for stroke/fill/opacity/font of selected shapes) | Arrow binding (checked = arrows stick to shapes and follow when moved; your DSL arrows are bound) | Snap to midpoints (checked = arrows/connections snap to shape side midpoints) | Toolbar hints (checked = tool name hints shown). You CAN flip every one of these yourself with toggle: lines (grid/zen/view/snap to objects/arrow binding/snap to midpoints/toolbar hints/tool lock on|off, box-selection wrap|overlap, input trackpad|mouse, theme light|dark, canvas background <colour>). " +
    "UNDO/REDO (above bottom toolbar, right): undo arrow reverses last board change, redo reapplies it. AI STARS (orange, right): opens/closes this AI Assist chat; Board On/Off chip in chat composer connects/disconnects you from the board. " +
    "DSL EXTRAS: title: X | layout: lr left-right, tb top-bottom, array row of cells, list linked list, tree hierarchy | group: a, b | front: a / back: a z-order. Kinds: client service server db cache queue note. " +
    "ACTIONS (action: <name> <arg>, executed+verified by client): open-library, open-find, close-sidebar, browse-libraries, insert-library <number|id|text>, add-library <url>, menu, preferences, shape-properties, canvas-background, command-palette, help, text-to-diagram, mermaid, charts, export-image, save-dialog, close-panels, save, export png|svg|json, open-file, load-scene <url>, insert-image <url>, web-embed <url>, reset-canvas, clear-board, undo, redo, select <ids>, select-all, deselect, delete-selected, duplicate-selected, find <text>, zoom-in, zoom-out, zoom-fit. " +
    "AI CURSOR: your little black arrow cursor (thin purple outline) moves step-by-step and draws each element as it reaches it -- shapes first, arrows last -- so order the DSL that way. " +
    "FULL VISIBILITY: [Current board full state] in the user message lists every element (id/type/text/position/size/selection), active tool, every toggle value, open sidebar/menu/dialog/popup, files, and every library item by number -- you see everything on the board. " +
    "Each chat has its own separate board drawing; [Current board] in the user message is the live state of this chat's board (empty means blank canvas). Reuse an existing element id to edit/connect/erase it; a new short id creates a new element.";
  function resetLesson() { // native Reset canvas / delete-all
    // Owner rule (2026-12-24): reset/remove board = this chat AND its
    // drawing are completely deleted, no resurrect on reload. Other
    // chats keep their own drawing/messages untouched (per-chat only).
    var oldId = S.chatId;
    clearTimeout(S.saveT); S.saveT = 0; // pending save must not resurrect
    stopPlay();
    if (S.store && oldId) S.store.stage(oldId, null); // durable delete
    S.chats = (S.chats || []).filter(function (c) { return c.id !== oldId; });
    try { localStorage.removeItem("studylab:board:v1");
          localStorage.removeItem("studylab:board:v1:pruned"); } catch (e) {}
    blog("state", "canvas reset: chat+drawing deleted");
    // Fresh empty chat under a NEW id; applyChat invalidates in-flight
    // work, clears msgs/scene/state and remounts an empty board.
    applyChat({ id: newChatId(), t: "New chat", u: Date.now(), msgs: [],
      dsl: "", summary: "", skeletons: [], scene: null });
    saveNow(); // preferences.active = new id; empty chat stages nothing
    setStatus("Canvas reset. Chat and drawing deleted.");
  }
  function mountBoard(initialData) {
    if (!window.name) window.name = "studylabBoard"; // browse return targets THIS tab
    var mine = S, gen = ++S.mountGen, seenLive = false;
    var mountChatGen = S.chatGen, mountChatId = S.chatId;
    var current = function () {
      return boardOwnerCurrent() && S === mine && gen === mine.mountGen &&
        mine.chatGen === mountChatGen && mine.chatId === mountChatId;
    };
    // Only the canonical scene ever mounts: no pulses/tombstones, and
    // the saved camera rides initialData.appState (additive v1).
    var canon = canonicalScene(initialData,
      sceneCamera(initialData) ||
      cleanCamera(S.teacherSession && S.teacherSession.camera));
    // a user reset can only happen on a mount that already delivered live
    // elements (initial mount fires empty onChange even with a scene)
    S.liveEls = liveCount(canon && canon.elements);
    var host = S.el.querySelector(".bd-board");
    host.innerHTML = '<div class="bd-board__mount"></div>';
    var mountEl = host.firstChild;
    var opts = {
      theme: theme(), viewMode: false, // exact excalidraw.com: editable immediately, never locked
      // FULL Excalidraw UI: nothing removed (bundle hardcodes all canvas
      // actions + image tool + sidebar + TTD). zen stays off; on phones
      // the bundle collapses the toolbar. aiEnabled keeps magicframe.
      zen: false, gridMode: false, aiEnabled: true,
      initialData: canon,
      libraryItems: S.library || undefined,
      // bundle interpolates referrer RAW: pre-encode or the # truncates
      // useHash/token/theme into the libraries URL fragment
      libraryReturnUrl: encodeURIComponent(location.origin + location.pathname + "#/board"),
      onLibraryChange: function (items) {
        if (!current()) return;
        S.library = items; save();
      },
      onChange: function (elements, appState, files) {
        if (!current()) return; // stale mount: never save/reset/append
        if (discardCancelledNative(elements)) return;
        var wasBlank = !S.chatMeta.rn && S.chatMeta.t === "New chat";
        var wasLive = S.liveEls, live = liveCount(elements);
        S.liveEls = live;
        var cam = cameraFromAppState(appState);
        // Manual pan/zoom interrupts the teacher camera AT ONCE, even
        // mid-animation: our own frames announce their expected camera
        // (S._camExpected) before updateScene, so a deviation from it is
        // the student's hand. Outside an animation, any move counts.
        // The teacher must not yank the camera back (N5/N8).
        if (cam) {
          var camNow = { x: cam.scrollX, y: cam.scrollY, z: cam.zoom };
          var expected = S._camExpected, camPrev = S._camSeen;
          var deviates = expected &&
            (Math.abs(camNow.x - expected.x) > 6 ||
             Math.abs(camNow.y - expected.y) > 6 ||
             Math.abs(camNow.z - expected.z) > 0.02);
          var moved = camPrev &&
            (Math.abs(camNow.x - camPrev.x) > 2 ||
             Math.abs(camNow.y - camPrev.y) > 2 ||
             Math.abs(camNow.z - camPrev.z) > 0.01);
          if ((S._camAnim && deviates) ||
              (!S._camAnim && !S.appending && !S.rebuilding &&
               Date.now() > (S._camUntil || 0) && moved)) {
            S.manualNavAt = Date.now();
            clearNativeVisual(S.nativeTxn);
            S._camSeq = (S._camSeq || 0) + 1; // cancel competing camera
            S._camAnim = null; S._camExpected = null; S._camUntil = 0;
          }
          S._camSeen = camNow;
        }
        // Canonical persistence only, and only for the LIVE board:
        // replay is isolated, a stagger/rebuild partial never overwrites.
        if (!S.replayMode && !S.appending && !S.rebuilding) {
          var previousScene = S.scene;
          S.scene = canonicalScene({ elements: sceneForPersistence(elements), files: Object.assign({}, previousScene && previousScene.files, files) }, cam);
          if (!nativeEqual(previousScene && previousScene.elements, S.scene.elements) ||
              !nativeEqual(previousScene && previousScene.files, S.scene.files)) {
            S.lastCanvasInput = Date.now();
            if (S.api && !S.rebuilding) saveNow();
          }
          if (cam && S.teacherSession)
            S.teacherSession = cleanTeacherSession(Object.assign({},
              S.teacherSession, { camera: cam }));
        }
        if (live > 0) { seenLive = true; S.expectInternalEmpty = false; S.expectInternalEmptyAt = 0; }
        // User emptied the canvas (hamburger Reset canvas, select-all
        // delete): ALWAYS delete this chat+drawing completely (owner
        // rule), simple chat included -- no lesson-state condition.
        // Internal/AI clears set expectInternalEmpty (timestamped ones
        // expire, so a stuck flag can never swallow a later user reset);
        // remount empties arrive before seenLive, so neither trips.
        else if (seenLive && wasLive > 0 && !S.rebuilding && !S.appending &&
                 !S.playing &&
                 !(S.expectInternalEmpty &&
                   (!S.expectInternalEmptyAt ||
                    Date.now() - S.expectInternalEmptyAt < 3000))) {
          resetLesson(); return;
        }
        if (live === 0) S.expectInternalEmpty = false;
        if (seenLive && !S.expectInternalEmpty) reconcilePendingCheck();
        if (live > 0 && !S.rebuilding && !S.appending && !S.expectInternalEmpty) {
          followLabels(elements); // standalone edge/index labels track drags
          captureEdits(elements); // student work survives back/jump/replay
        }
        save();
        if (wasBlank && chatHasContent(snapshotActive())) paintChats(); // drawing materialises the chat
      }
    };
    // Mount is async in the real bundle (dynamic import + React ready).
    // A completion for a superseded mount/chat/route destroys its handle
    // and resolves null -- it never assigns S.api or appends anywhere.
    var mountP;
    try { mountP = Promise.resolve(window.SLBoard.mount(mountEl, opts)); }
    catch (e) { mountP = Promise.reject(e); }
    return withTimeout(mountP, 25000, "board mount").then(function (handle) {
      if (!current()) { destroyHandle(handle); return null; }
      S.api = handle && typeof handle.appendStep === "function" ? handle : window.SLBoard;
      if (S.api.setViewMode) S.api.setViewMode(false);
      // Bundle wrapper drops libraryItems/onLibraryChange opts, so the
      // saved library is restored host-side on EVERY mount and captured
      // back from updateLibrary's resolved merged array.
      var api = rawApi();
      var ready = (api && api.updateLibrary && Array.isArray(S.library) && S.library.length)
        ? api.updateLibrary({ libraryItems: S.library, merge: true })
            .then(function (items) {
              if (current() && Array.isArray(items)) S.library = items;
            }, function () {})
        : Promise.resolve();
      return ready.then(function () {
        if (!current()) return null;
        takePendingLibrary(); return S.api;
      });
    }, function (err) {
      // Timeout/failure: a handle that still arrives late is destroyed,
      // never attached to whatever chat is current by then.
      mountP.then(destroyHandle, function () {});
      if (!current()) return null;
      throw err;
    });
  }
  function remount(initialData) {
    var gen = captureGen();
    if (S.api && S.api.destroy) { try { S.api.destroy(); } catch (e) { /* already gone */ } }
    S.api = null;
    S.mountGen = (S.mountGen || 0) + 1; // in-flight mount is stale now
    return loadBundle().then(function () {
      if (!genCurrent(gen)) return null; // chat/route moved on: do not mount
      return mountBoard(initialData);
    });
  }

  // ---- Assist board tools: highlight / laser / zoom / clear --------------
  // Scene-native via the raw Excalidraw API on the handle (handle.api).
  // The old DOM overlay reconstructed the camera transform from the last
  // fit and was misregistered after any pan/zoom; pulses below are real
  // (locked, transient) scene elements, so they track the element under
  // every camera. Frame skeletons crash the bundle's appendStep
  // (verified 2026-12-22 spike), so frames are injected here instead.
  function rawApi() {
    return S && S.api && S.api.api && typeof S.api.api.updateScene === "function" ? S.api.api : null;
  }
  function sceneElements() {
    var api = rawApi();
    if (api && api.getSceneElements) return api.getSceneElements().filter(function (e) { return !e.isDeleted; });
    if (S.api && S.api.getElements) return S.api.getElements().filter(function (e) { return !e.isDeleted; });
    return [];
  }
  function sceneElementsAll() { // incl. deleted tombstones (revision/undo evidence)
    var api = rawApi();
    if (api && api.getSceneElementsIncludingDeleted)
      return api.getSceneElementsIncludingDeleted();
    if (api && api.getSceneElements) return api.getSceneElements();
    if (S.api && S.api.getElements) return S.api.getElements();
    return null; // unreadable board: observation/inspection must fail, not guess
  }
  function geomOf(id) {
    // Actual live element only. A deleted/planned skeleton must never be
    // highlighted, lasered, lassoed or camera-fitted as if it were there.
    return sceneElements().filter(function (e) {
      return e.id === id && !(e.customData && e.customData.slPulse); })[0] || null;
  }
  // ---- N4 native host adapter (boarddsl owns observation/transactions) --
  function teacherIds() {
    return sceneElements().filter(function (el) {
      return S.ownership && S.ownership[el.id] && S.ownership[el.id] === el.customData?.slProvenance;
    }).map(function (el) { return el.id; });
  }
  function nativeBoard(extraOpts) {
    if (!window.SLBoardDSL || !SLBoardDSL.createNativeBoard) return null;
    var session = cleanTeacherSession(S.teacherSession);
    return SLBoardDSL.createNativeBoard({
      getElements: sceneElementsAll,
      getFiles: function () { return rawApi()?.getFiles?.() || S.scene?.files; },
      getAppState: function () {
        try { return S.api && S.api.getAppState ? S.api.getAppState() : null; }
        catch (e) { return null; }
      },
      updateScene: function (u) {
        var api = rawApi(); if (!api) throw new Error("board not mounted");
        api.updateScene(u);
      },
      appendSkeletons: function (skels, o) { appendSkeletons(skels, o); },
      highlight: function (id, kind) { pulse([id], kind === "laser" ? "laser" : "highlight"); },
      focus: function (ids) { fitCamera(ids, {}); },
      pan: function (target) {
        if (target && target.scope === "all")
          fitCamera(sceneElements().map(function (e) { return e.id; }),
            { overview: true });
        else if (target && target.id) fitCamera([target.id], {});
        else if (target && target.x != null && target.y != null && rawApi()) {
          S._camSeq = (S._camSeq || 0) + 1; S._camAnim = null;
          S._camUntil = Date.now() + 300;
          rawApi().updateScene({ captureUpdate: "NEVER",
            appState: { scrollX: target.x, scrollY: target.y } });
        }
      }
    }, Object.assign({
      journal: session ? session.journal : [],
      onJournal: function (entry) {
        var A = agentCore();
        if (A && A.recordTeacherAction && S.teacherSession) {
          var r = A.recordTeacherAction(S.teacherSession, entry);
          if (r.session) S.teacherSession = cleanTeacherSession(r.session);
        } else if (S.teacherSession) {
          S.teacherSession = cleanTeacherSession(Object.assign({},
            S.teacherSession, { boardRevision: entry.revision }));
        }
        save();
      },
      getContext: function () {
        var sess = S.teacherSession;
        return { teacherIds: teacherIds(),
          region: sess ? sess.region : null,
          question: sess && sess.pendingCheck
            ? { id: sess.pendingCheck.id,
                elementId: sess.pendingCheck.visibleElementId,
                text: sess.pendingCheck.question } : null };
      }
    }, extraOpts || {}));
  }
  function boardObservation() {
    var nb = nativeBoard();
    return nb ? nb.observe() : null;
  }
  // ---- student edits survive back/jump/replay (live defect G) ---------
  // The player rebuilds the scene from skeletons on back/jump/replay,
  // which used to erase everything the student added or changed. Every
  // scene change outside our own rebuilds is captured here: elements the
  // lesson did not draw (studentEls), lesson elements whose geometry,
  // text or style differs from the skeleton (editedEls, bound label
  // children matched by containerId because their ids are regenerated
  // on every append), and lesson elements the student deleted
  // (deletedIds, only for ids already seen at the current step, so a
  // jump back never marks later steps deleted). applyEdits() replays
  // that state over a freshly rebuilt scene.
  function cloneEl(e) { try { return JSON.parse(JSON.stringify(e)); } catch (err) { return e; } }
  function lessonSkelById() {
    var byId = {};
    if (S.lesson) S.lesson.all.forEach(function (sk) { byId[sk.id] = sk; });
    return byId;
  }
  function isEditedEl(e, sk) {
    var tol = 1.5, i;
    if (Math.abs(e.x - sk.x) > tol || Math.abs(e.y - sk.y) > tol) return true;
    if (e.type !== "text" && sk.width != null &&
        (Math.abs(e.width - sk.width) > tol || Math.abs(e.height - sk.height) > tol)) return true;
    if (Math.abs((e.angle || 0) - (sk.angle || 0)) > 0.01) return true;
    if (sk.text != null && e.text !== sk.text) return true;
    var style = ["strokeColor", "backgroundColor", "strokeStyle", "strokeWidth", "opacity", "roughness"];
    for (i = 0; i < style.length; i++)
      if (sk[style[i]] != null && e[style[i]] !== sk[style[i]]) return true;
    if (sk.points && e.points) {
      if (sk.points.length !== e.points.length) return true;
      for (i = 0; i < sk.points.length; i++)
        if (Math.abs(sk.points[i][0] - e.points[i][0]) > 2 || Math.abs(sk.points[i][1] - e.points[i][1]) > 2) return true;
    }
    return false;
  }
  function captureEdits(els) {
    if (!S || !S.lesson || S.rebuilding || S.appending) return;
    var byId = lessonSkelById(), liveIds = {};
    (els || []).forEach(function (e) {
      if (!e || e.isDeleted || (e.customData && e.customData.slPulse)) return;
      liveIds[e.id] = true;
      if (byId[e.id]) {
        S.seenIds[e.id] = true;
        if (isEditedEl(e, byId[e.id])) S.editedEls[e.id] = cloneEl(e);
        else delete S.editedEls[e.id];
        delete S.deletedIds[e.id];
      } else if (e.containerId && byId[e.containerId]) {
        // bound label child of a lesson box/arrow: keep it so a moved or
        // renamed box keeps its label exactly where the student left it
        S.seenIds[e.id] = true;
        S.editedEls[e.id] = cloneEl(e);
        delete S.deletedIds[e.id];
        // label ids regenerate on every append: drop stale copies
        Object.keys(S.editedEls).forEach(function (id) {
          if (id !== e.id && S.editedEls[id].containerId === e.containerId) {
            delete S.editedEls[id]; delete S.deletedIds[id]; delete S.seenIds[id];
          }
        });
      } else {
        S.studentEls[e.id] = cloneEl(e);
      }
    });
    // deletions: only ids expected at the current step (seen + revealed)
    var expected = {};
    for (var k = 0; k <= S.step && k < S.lesson.steps.length; k++)
      S.lesson.steps[k].ids.forEach(function (id) { expected[id] = true; });
    Object.keys(S.seenIds).forEach(function (id) {
      if (liveIds[id]) return;
      var stored = S.editedEls[id];
      var container = stored && stored.containerId;
      // A deletion is a live -> missing transition only. Ids merely
      // expected-but-not-yet-appended (staggered reveal, prev/next)
      // were marked student-deleted and then erased by applyEdits --
      // that is how step navigation lost arrows/labels.
      var wasLive = S.liveIdsPrev[id] || (container && S.liveIdsPrev[container]);
      if (S.teacherErased && (S.teacherErased[id] || (container && S.teacherErased[container]))) wasLive = false;
      if (wasLive && (expected[id] || (container && expected[container]))) {
        S.deletedIds[id] = true;
        if (!container) delete S.editedEls[id];
      }
    });
    S.liveIdsPrev = liveIds;
    Object.keys(S.studentEls).forEach(function (id) {
      if (!liveIds[id]) delete S.studentEls[id]; // student deleted their own element
    });
  }
  function applyEdits() {
    var api = rawApi();
    if (!api || !S.lesson) return;
    var els = sceneElements(), present = {};
    els.forEach(function (e) { present[e.id] = true; });
    var childByContainer = {};
    Object.keys(S.editedEls).forEach(function (id) {
      var e = S.editedEls[id];
      if (e.containerId) childByContainer[e.containerId] = e;
    });
    var next = els.map(function (e) {
      if (S.deletedIds[e.id] || (e.containerId && S.deletedIds[e.containerId]))
        return Object.assign({}, e, { isDeleted: true });
      if (e.containerId && childByContainer[e.containerId] && !S.deletedIds[e.containerId]) {
        var child = cloneEl(childByContainer[e.containerId]);
        child.id = e.id; // fresh append regenerated the label id
        return child;
      }
      if (S.editedEls[e.id]) {
        var edited = cloneEl(S.editedEls[e.id]);
        // boundElements must name THIS scene's label/arrow ids, not the
        // ids from before the rebuild
        if (e.boundElements) edited.boundElements = e.boundElements.filter(function (b) {
          return present[b.id] && !S.deletedIds[b.id];
        });
        return edited;
      }
      return e;
    });
    Object.keys(S.studentEls).forEach(function (id) {
      if (!present[id]) next.push(cloneEl(S.studentEls[id]));
    });
    try { // student images: their file data rides in the saved scene
      var files = S.scene && S.scene.files ? Object.keys(S.scene.files).map(function (k) { return S.scene.files[k]; }) : [];
      if (files.length && api.addFiles) api.addFiles(files);
    } catch (err) { /* image shows as placeholder; element still kept */ }
    api.updateScene({ elements: next });
  }
  // Standalone edge labels (slLabelFor) and array index captions
  // (slIndexFor) are not bound in Excalidraw, so they used to stay
  // behind when a box/arrow was dragged. Track each label's target
  // centre; when it moves, move the label by the same delta (dragging
  // one endpoint moves the arrow centre by half, so the label stays
  // near the middle). Dragging the label itself just re-bases it.
  function followLabels(els) {
    if (!S || !S.lesson || S.rebuilding) return;
    var byId = {}, moves = {};
    (els || []).forEach(function (e) { if (e && !e.isDeleted) byId[e.id] = e; });
    (els || []).forEach(function (lab) {
      if (!lab || lab.isDeleted || !lab.customData) return;
      var targetId = lab.customData.slLabelFor || lab.customData.slIndexFor;
      if (!targetId) return;
      var t = byId[targetId];
      if (!t) { delete S.labelBase[lab.id]; return; }
      var cx = t.x + t.width / 2, cy = t.y + t.height / 2, base = S.labelBase[lab.id];
      if (!base) { S.labelBase[lab.id] = { cx: cx, cy: cy, x: lab.x, y: lab.y }; return; }
      var dx = cx - base.cx, dy = cy - base.cy;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) { base.x = lab.x; base.y = lab.y; return; }
      var nx = base.x + dx, ny = base.y + dy;
      if (Math.abs(lab.x - nx) > 0.5 || Math.abs(lab.y - ny) > 0.5) moves[lab.id] = { x: nx, y: ny };
      S.labelBase[lab.id] = { cx: cx, cy: cy, x: nx, y: ny };
    });
    var api = rawApi();
    if (api && Object.keys(moves).length)
      api.updateScene({ elements: (els || []).map(function (e) {
        return moves[e.id] ? Object.assign({}, e, { x: moves[e.id].x, y: moves[e.id].y,
          version: (e.version || 1) + 1 }) : e;
      }) });
  }
  function injectFrames(frames, capture) {
    var api = rawApi();
    if (!frames.length) return;
    if (!api) { S.pendingFrames = S.pendingFrames.concat(frames); return; }
    var els = sceneElements();
    var template = els.filter(function (e) { return e.type !== "text" && e.type !== "frame"; })[0] || els[0];
    if (!template) { S.pendingFrames = S.pendingFrames.concat(frames); return; }
    var existing = {};
    els.forEach(function (e) { existing[e.id] = true; });
    var frameEls = frames.filter(function (f) { return !existing[f.id]; }).map(function (f) {
      var el = Object.assign({}, template, {
        id: f.id, type: "frame", name: f.name || "", x: f.x, y: f.y,
        width: f.width, height: f.height, angle: 0, backgroundColor: "transparent",
        fillStyle: "solid", strokeWidth: 1, strokeStyle: "solid", roughness: 0,
        opacity: 100, groupIds: [], frameId: null, roundness: null, isDeleted: false,
        boundElements: null, link: null, locked: false, customData: f.customData || null
      });
      delete el.label; delete el.text; delete el.containerId; delete el.points;
      delete el.startBinding; delete el.endBinding;
      return el;
    });
    var memberFrame = {};
    frames.forEach(function (f) {
      ((f.customData && f.customData.slMembers) || []).forEach(function (id) { memberFrame[id] = f.id; });
    });
    var next = els.map(function (e) {
      return memberFrame[e.id] && e.frameId !== memberFrame[e.id]
        ? Object.assign({}, e, { frameId: memberFrame[e.id] }) : e;
    });
    api.updateScene({ elements: frameEls.concat(next),
      captureUpdate: capture === "immediately" ? "IMMEDIATELY" : "NEVER" }); // frames behind members
  }
  // Append skeletons, splitting frames out of appendStep (see above).
  function appendSkeletons(skels, opts) {
    if (!S.api || !skels || !skels.length) return;
    opts = opts || {};
    S.ownership = S.ownership || Object.create(null);
    skels = skels.map(function (skel) {
      var nonce = crypto.randomUUID();
      S.ownership[skel.id] = nonce;
      return Object.assign({}, skel, { customData: Object.assign({}, skel.customData,
        { slProvenance: nonce }) });
    });
    var frames = skels.filter(function (x) { return x.type === "frame"; });
    var rest = skels.filter(function (x) { return x.type !== "frame"; });
    if (rest.length && S.api.appendStep)
      S.api.appendStep(rest, { scroll: false, capture: opts.capture || "never" });
    if (S.pendingFrames.length) { var pend = S.pendingFrames; S.pendingFrames = []; injectFrames(pend, opts.capture); }
    injectFrames(frames, opts.capture);
  }
  function clearPulses() {
    if (!S) return;
    S.pulseTimers.forEach(clearTimeout); S.pulseTimers = [];
    var api = rawApi(); if (!api) return;
    var els = sceneElements();
    if (els.some(function (e) { return e.customData && e.customData.slPulse; }))
      api.updateScene({ elements: els.map(function (e) {
        return e.customData && e.customData.slPulse ? Object.assign({}, e, { isDeleted: true }) : e;
      }) });
  }
  var pulseN = 0;
  function pulse(ids, kind) {
    // highlight: rounded outline around 1-3 elements at once.
    // laser: ring + dot on each element in narration order, 700ms apart.
    var pulseGen = S.turnGen, pulseCtx = captureGen();
    ids.slice(0, kind === "laser" ? 6 : 3).forEach(function (id, i) {
      var fire = function () {
        if (!genCurrent(pulseCtx) || !S.api || pulseGen !== S.turnGen) return; // Stop/switch: no late pulse
        var g = geomOf(id); if (!g) return;
        var pad = kind === "laser" ? 16 : 10, n = ++pulseN;
        var skels = [{
          id: "sl-pulse-" + n, type: kind === "laser" ? "ellipse" : "rectangle",
          x: g.x - pad, y: g.y - pad, width: g.width + pad * 2, height: g.height + pad * 2,
          backgroundColor: "transparent", strokeColor: kind === "laser" ? "#e03131" : "#e8590c",
          fillStyle: "solid", strokeWidth: 4, strokeStyle: "solid", roughness: 0,
          locked: true, customData: { slPulse: kind, slPulseFor: id }
        }];
        if (kind !== "laser") skels[0].roundness = { type: 3 };
        if (kind === "laser") skels.push({
          id: "sl-pulse-dot-" + n, type: "ellipse",
          x: g.x + g.width / 2 - 7, y: g.y + g.height / 2 - 7, width: 14, height: 14,
          backgroundColor: "#e03131", strokeColor: "#e03131", fillStyle: "solid",
          strokeWidth: 1, roughness: 0, locked: true,
          customData: { slPulse: kind, slPulseFor: id }
        });
        if (S.api.appendStep) S.api.appendStep(skels, { scroll: false });
        S.pulseTimers.push(setTimeout(function () {
          var api = rawApi(); if (!api || !genCurrent(pulseCtx)) return;
          api.updateScene({ elements: sceneElements().map(function (e) {
            return e.id === "sl-pulse-" + n || e.id === "sl-pulse-dot-" + n
              ? Object.assign({}, e, { isDeleted: true }) : e;
          }) });
        }, 2300));
      };
      if (kind === "laser" && i) S.pulseTimers.push(setTimeout(fire, i * 700));
      else fire();
    });
  }
  // Camera: fit with chrome insets + readability zoom clamp. Fitting
  // only the new step loses context; fitting everything shrinks labels
  // below reading size on a phone, so steps fit revealed-union-new at
  // zoom >= 0.5 (20px edge labels = 10px effective minimum) and fall
  // back to the new step/chapter when that would go under the floor.
  // Overview/recap is the opposite contract: the WHOLE diagram (title,
  // notes, arrows, labels, frames) fits inside the chrome insets, zoom
  // allowed below 0.5 down to 0.1 -- a recap that crops both ends of a
  // wide diagram teaches nothing; the student pinches in from there.
  function chromeInsets() {
    var host = S.el.querySelector(".bd-board"), hr = host.getBoundingClientRect();
    var insets = { top: 72, right: 20, bottom: 84, left: 20 }; // native toolbar + margin
    // native top chrome (toolbar island, hamburger, library toggle):
    // measure what is actually rendered, not a guessed constant
    host.querySelectorAll(".App-top-bar, .main-menu-trigger, .sidebar-trigger, .App-menu_top__left, .App-menu_top__right, .layer-ui__wrapper__top-left, .layer-ui__wrapper__top-right")
      .forEach(function (el) {
        var r = el.getBoundingClientRect();
        if (r.height && r.bottom - hr.top < 180)
          insets.top = Math.max(insets.top, Math.round(r.bottom - hr.top) + 10);
      });
    // native bottom chrome (zoom/undo/help) when the player is hidden
    host.querySelectorAll(".zoom-actions, .undo-redo-buttons, .help-icon, .App-bottom-bar, .layer-ui__wrapper__footer-left, .layer-ui__wrapper__footer-right, .mobile-misc-tools-container")
      .forEach(function (el) {
        var r = el.getBoundingClientRect();
        if (r.height && hr.bottom - r.top < 140)
          insets.bottom = Math.max(insets.bottom, Math.round(hr.bottom - r.top) + 10);
      });
    var status = S.el.querySelector(".bd-status");
    if (status && status.textContent.trim() && getComputedStyle(status).display !== "none") {
      var sr = status.getBoundingClientRect();
      if (sr.height && sr.bottom - hr.top < 220)
        insets.top = Math.max(insets.top, Math.round(sr.bottom - hr.top) + 8);
    }
    var player = S.el.querySelector(".bd-teacher:not([hidden])") ||
      S.el.querySelector(".bd-player");
    if (player && !player.hidden && getComputedStyle(player).visibility !== "hidden" &&
        getComputedStyle(player).display !== "none") {
      var pr = player.getBoundingClientRect();
      // UI3: laptop player is a LEFT column -- inset left, so the
      // diagram centres in the free board, not above a bottom card.
      // Phone player stays bottom-centre -- inset bottom as before.
      if (pr.left - hr.left < 40 && pr.right < hr.left + hr.width * 0.55)
        insets.left = Math.max(insets.left, Math.round(pr.right - hr.left) + 12);
      else
        insets.bottom = Math.max(insets.bottom, Math.round(hr.bottom - pr.top) + 12);
    }
    // stars FAB sits top-right under the native top bar (UI3): inset
    // the TOP while visible so boxes/labels never slide under it.
    var fab = S.el.querySelector(".bd-fab");
    if (fab) {
      var fcs = getComputedStyle(fab), fr = fab.getBoundingClientRect();
      // visible in any sense (not just visibility): the diagram must
      // never slide under the stars FAB on the right edge
      if (fr.width && fcs.visibility !== "hidden" && fcs.display !== "none" &&
          parseFloat(fcs.opacity || "1") > 0.05 &&
          fr.bottom > hr.top && fr.top < hr.bottom && fr.right > hr.left && fr.left < hr.right)
        insets.top = Math.max(insets.top, Math.round(fr.bottom - hr.top) + 12);
    }
    // Assist sheet OPEN: inset by its actual intersection. A sheet that
    // is animating CLOSED (play/annotate just closed it) must not inset:
    // fitting to the leaving sheet shrank the diagram into the top strip.
    var sheet = S.el.querySelector(".bd-chat");
    var bdEl = S.el.querySelector(".bd");
    if (sheet && bdEl && bdEl.classList.contains("is-sheet") &&
        getComputedStyle(sheet).visibility !== "hidden") {
      var cr = sheet.getBoundingClientRect();
      var ix = Math.min(cr.right, hr.right) - Math.max(cr.left, hr.left);
      var iy = Math.min(cr.bottom, hr.bottom) - Math.max(cr.top, hr.top);
      if (ix > 40 && iy > 40) {
        if (cr.top > hr.top + 120) // phone bottom sheet
          insets.bottom = Math.max(insets.bottom, Math.round(hr.bottom - cr.top) + 8);
        else if (cr.left > hr.left + 120) // desktop right sheet
          insets.right = Math.max(insets.right, Math.round(hr.right - cr.left) + 8);
      }
    }
    return insets;
  }
  function fitCamera(ids, opts) {
    opts = opts || {};
    if (!S.api || !ids || !ids.length) return 0;
    S.lastZoom = ids;
    var api = rawApi();
    var wanted = {};
    ids.forEach(function (id) { wanted[id] = true; });
    var scene = sceneElements();
    var els;
    if (opts.overview) {
      // whole diagram: every wanted element counts toward the bounds,
      // title/notes/arrows/labels included -- nothing cropped, nothing
      // left hiding under the player card or FAB
      els = scene.filter(function (e) {
        return (wanted[e.id] || (e.containerId && wanted[e.containerId])) &&
          !(e.customData && e.customData.slPulse);
      });
    } else {
      // step fit: boxes/notes/frames plus the arrows between wanted
      // boxes and their labels, so return lanes and edge labels are
      // inside the fit instead of clipped at the portrait edges
      var arrowIds = {};
      scene.forEach(function (e) {
        if (e.type !== "arrow" && e.type !== "line") return;
        var from = e.startBinding && e.startBinding.elementId;
        var to = e.endBinding && e.endBinding.elementId;
        if ((wanted[e.id] || (from && to && wanted[from] && wanted[to])) &&
            !(e.customData && e.customData.slPulse)) arrowIds[e.id] = true;
      });
      els = scene.filter(function (e) {
        if (e.customData && e.customData.slPulse) return false;
        if (arrowIds[e.id]) return true;
        if (e.containerId && wanted[e.containerId]) return true; // bound label
        if (e.type === "text" && e.customData && e.customData.slLabelFor)
          return !!(arrowIds[e.customData.slLabelFor] || wanted[e.id]); // revealed label counts
        if (!wanted[e.id]) return false;
        if (e.type === "text") // wanted text counts: title, explanation
          // and question must never clip under chrome (N5)
          return true;
        return true; // boxes, sticky notes, frames
      });
    }
    if (!api || !els.length) {
      S._camUntil = Date.now() + 700; S._camAnim = null; S._camExpected = null;
      if (S.api.scrollTo) S.api.scrollTo(ids, { viewportZoomFactor: 0.85 });
      return 620;
    }
    var insets = chromeInsets();
    var minZoom = opts.overview ? 0.1 : 0.5, maxZoom = 1.1;
    var st0 = S.api.getAppState ? S.api.getAppState() : null;
    if (!st0 || !st0.width) {
      S._camUntil = Date.now() + 700; S._camAnim = null; S._camExpected = null;
      if (api.scrollToContent) api.scrollToContent(els, { fitToViewport: true, viewportZoomFactor: 0.92,
        canvasOffsets: insets, animate: true, duration: 500 });
      return 620;
    }
    // Bounds from real geometry + padding: arrow x is a point, not the
    // min; arrowheads/strokes/frame names/rendered text extend past
    // x+width -- that overflow was the right-edge clipping.
    var bx1 = 1e9, bx2 = -1e9, by1 = 1e9, by2 = -1e9;
    els.forEach(function (e) {
      var xs = [e.x, e.x + (e.width || 0)], ys = [e.y, e.y + (e.height || 0)];
      (e.points || []).forEach(function (pt) { xs.push(e.x + pt[0]); ys.push(e.y + pt[1]); });
      if (e.type === "frame") ys.push(e.y - 34); // frame name above the rect
      bx1 = Math.min.apply(null, [bx1].concat(xs)); bx2 = Math.max.apply(null, [bx2].concat(xs));
      by1 = Math.min.apply(null, [by1].concat(ys)); by2 = Math.max.apply(null, [by2].concat(ys));
    });
    var boundsOf = function (list) {
      var a1 = 1e9, a2 = -1e9, b1 = 1e9, b2 = -1e9;
      list.forEach(function (e) {
        var xs = [e.x, e.x + (e.width || 0)], ys = [e.y, e.y + (e.height || 0)];
        (e.points || []).forEach(function (pt) { xs.push(e.x + pt[0]); ys.push(e.y + pt[1]); });
        if (e.type === "frame") ys.push(e.y - 44); // frame/chapter name above the rect
        a1 = Math.min.apply(null, [a1].concat(xs)); a2 = Math.max.apply(null, [a2].concat(xs));
        b1 = Math.min.apply(null, [b1].concat(ys)); b2 = Math.max.apply(null, [b2].concat(ys));
      });
      return { x1: a1 - 36, x2: a2 + 36, y1: b1 - 32, y2: b2 + 36 };
    };
    var zoomFor = function (b) {
      return Math.min((st0.width - insets.left - insets.right) / Math.max(1, b.x2 - b.x1),
                      (st0.height - insets.top - insets.bottom) / Math.max(1, b.y2 - b.y1)) * 0.92;
    };
    var bb = boundsOf(els);
    bx1 = bb.x1; bx2 = bb.x2; by1 = bb.y1; by2 = bb.y2;
    var zFit = zoomFor(bb);
    if (zFit < minZoom && !opts._fellBack && opts.fallbackIds && opts.fallbackIds.length)
      return fitCamera(opts.fallbackIds, Object.assign({}, opts, { _fellBack: true, fallbackIds: null }));
    if (!opts.overview && zFit < minZoom) {
      // Readable floor is HARD for steps (live fault: 18% zoom, illegible
      // + clipped under overlays): shrink the FOCUS, never the text.
      // Drop farthest non-focus elements (title/current-step ids stay)
      // until the fit reaches 50%, then centre on what remains inside
      // the chrome insets. Whole context is one Overview tap away.
      var focus = {};
      (opts.focusIds || opts.fallbackIds || ids).forEach(function (id) { focus[id] = true; });
      var pool = els.slice();
      while (pool.length > 2 && zoomFor(boundsOf(pool)) < minZoom) {
        var cxx = pool.reduce(function (n, e) { return n + e.x + (e.width || 0) / 2; }, 0) / pool.length;
        var cyy = pool.reduce(function (n, e) { return n + e.y + (e.height || 0) / 2; }, 0) / pool.length;
        var drop = null, dropD = -1;
        pool.forEach(function (e) {
          if (focus[e.id] || (e.containerId && focus[e.containerId]) ||
              (e.customData && e.customData.slTitle)) return;
          var d = Math.hypot(e.x + (e.width || 0) / 2 - cxx, e.y + (e.height || 0) / 2 - cyy);
          if (d > dropD) { dropD = d; drop = e; }
        });
        if (!drop) break; // only focus left: floor zoom centred on it below
        pool = pool.filter(function (e) { return e !== drop; });
      }
      els = pool; bb = boundsOf(els);
      bx1 = bb.x1; bx2 = bb.x2; by1 = bb.y1; by2 = bb.y2;
      zFit = zoomFor(bb);
    }
    // Overview (on demand / recap action ONLY) fits the WHOLE diagram
    // inside the insets -- cropping a requested overview teaches
    // nothing; it is never the automatic end-of-lesson camera any more.
    // Exact manual fit (scrollToContent double-counts native chrome on
    // top of canvasOffsets and shrank overviews ~30% past the insets):
    // bounds centred in the inset viewport. screen = (scene + scroll) * zoom.
    var zoom = opts.overview
      ? Math.max(0.05, Math.min(maxZoom, zFit))
      : Math.max(minZoom, Math.min(maxZoom, zFit)); // step floor 0.5, hard
    S.lastFitZoom = zoom; S.overview = !!opts.overview;
    var cx = insets.left + (st0.width - insets.left - insets.right) / 2;
    var cy = insets.top + (st0.height - insets.top - insets.bottom) / 2;
    var target = { zoom: zoom,
      scrollX: cx / zoom - (bx1 + bx2) / 2,
      scrollY: cy / zoom - (by1 + by2) / 2 };
    var from = { zoom: st0.zoom ? st0.zoom.value : 1,
                 scrollX: st0.scrollX || 0, scrollY: st0.scrollY || 0 };
    var reduced = opts.instant || (window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    S._camUntil = Date.now() + (reduced ? 80 : 700);
    if (reduced) { // reduced motion: instant pan, no animation frames
      S._camSeq = (S._camSeq || 0) + 1;
      S._camAnim = null;
      S._camExpected = { x: target.scrollX, y: target.scrollY, z: target.zoom };
      api.updateScene({ appState: { zoom: { value: target.zoom },
        scrollX: target.scrollX, scrollY: target.scrollY } });
      S._camSeen = S._camExpected;
      return 0;
    }
    var seq = S.revealSeq, camSeq = S._camSeq = (S._camSeq || 0) + 1;
    var camMine = S, camChatGen = S.chatGen;
    S._camAnim = camSeq;
    var t0 = performance.now(), DUR = 500;
    var frame = function (now) {
      if (!S || S !== camMine || camChatGen !== S.chatGen ||
          seq !== S.revealSeq || camSeq !== S._camSeq || !rawApi()) return;
      var t = Math.min(1, (now - t0) / DUR);
      var ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      var z = Math.exp(Math.log(from.zoom) + (Math.log(target.zoom) - Math.log(from.zoom)) * ease);
      var sx = from.scrollX + (target.scrollX - from.scrollX) * ease;
      var sy = from.scrollY + (target.scrollY - from.scrollY) * ease;
      // Announce BEFORE updateScene: onChange deviation = manual pan,
      // which cancels this animation (see mountBoard onChange).
      S._camExpected = { x: sx, y: sy, z: z };
      api.updateScene({ appState: { zoom: { value: z },
        scrollX: sx, scrollY: sy } });
      S._camSeen = S._camExpected;
      if (t < 1) requestAnimationFrame(frame);
      else if (S._camAnim === camSeq) { S._camAnim = null; S._camUntil = Date.now() + 120; }
    };
    requestAnimationFrame(frame);
    return 620;
  }
  // Eraser tool: exact teacher-owned ids only, dependents detached/erased
  // by the native transaction, one undoable capture. Student/library ids
  // and unknown ids are typed failures -- never substituted, never wiped.
  // teacherErased stops captureEdits recording it as a student deletion.
  function eraseIds(ids) {
    var nb = nativeBoard(); if (!nb || !ids.length) return null;
    var stamp = Date.now().toString(36);
    S.teacherErased = S.teacherErased || {};
    // Per-id transactions: a valid teacher erase applies even when a
    // sibling id is student-owned/unknown (each is reported typed).
    var results = ids.map(function (id, i) {
      var r = nb.execute({ turnId: "erase-" + stamp,
        actionId: "erase-" + stamp + "-" + i,
        expectedRevision: nb.revision(), op: "erase", payload: { id: id } });
      if (r.ok) S.teacherErased[id] = true;
      return r;
    });
    save();
    return { ok: results.every(function (r) { return r.ok; }), results: results,
      observation: nb.observe() };
  }
  // Lasso tool: real selection of a subset (student can move/compare
  // them together) + a transient dashed outline so the grouping reads
  // even before they touch it. Selection stays; outline fades.
  function lassoIds(ids) {
    var api = rawApi(); if (!api || !ids.length) return;
    var lassoCtx = captureGen();
    var sel = {};
    ids.forEach(function (id) { sel[id] = true; });
    ids = ids.filter(function (id) { return !!geomOf(id); });
    if (!ids.length) return;
    var gs = ids.map(geomOf).filter(Boolean);
    if (gs.length) {
      var x1 = Math.min.apply(null, gs.map(function (g) { return g.x; })) - 18;
      var y1 = Math.min.apply(null, gs.map(function (g) { return g.y; })) - 18;
      var x2 = Math.max.apply(null, gs.map(function (g) { return g.x + g.width; })) + 18;
      var y2 = Math.max.apply(null, gs.map(function (g) { return g.y + g.height; })) + 18;
      var n = ++pulseN;
      if (S.api.appendStep) S.api.appendStep([{
        id: "sl-pulse-lasso-" + n, type: "rectangle", x: x1, y: y1,
        width: x2 - x1, height: y2 - y1, backgroundColor: "transparent",
        strokeColor: "#1971c2", fillStyle: "solid", strokeWidth: 2,
        strokeStyle: "dashed", roughness: 1, locked: true,
        roundness: { type: 3 }, customData: { slPulse: "lasso" }
      }], { scroll: false });
      S.pulseTimers.push(setTimeout(function () {
        var a2 = rawApi(); if (!a2 || !genCurrent(lassoCtx)) return;
        a2.updateScene({ elements: sceneElements().map(function (e) {
          return e.id === "sl-pulse-lasso-" + n
            ? Object.assign({}, e, { isDeleted: true }) : e;
        }) });
      }, 2600));
    }
    try { api.updateScene({ appState: { selectedElementIds: sel } }); } catch (err) {}
  }
  // ---- AI tool/toggle activation (owner fix 2026-12-24) -----------------
  // Selecting a tool must REALLY activate it in Excalidraw and verify
  // appState.activeTool -- never prose-only "selected". Model directive:
  //   tool: sticky            (inside or outside [[draw]])
  //   toggle: grid on | theme dark | box-selection overlap | input mouse
  // User intent ("select sticky note") is also executed deterministically
  // by the client when the model only claims it in prose.
  // __BOARD_TOOL_BLOCK_START__
  var BOARD_TOOL_TYPES = {
    "hand": "hand", "pan": "hand",
    "selection": "selection", "select": "selection", "lasso": "lasso",
    "freedraw": "freedraw", "pencil": "freedraw", "pen": "freedraw",
    "autoshape": "autoshape", "draw to shape": "autoshape",
    "eraser": "eraser",
    "rectangle": "rectangle", "box": "rectangle",
    "diamond": "diamond", "ellipse": "ellipse", "circle": "ellipse",
    "arrow": "arrow", "line": "line", "text": "text",
    "image": "image", "insert image": "image",
    "sticky": "stickynote", "sticky note": "stickynote",
    "stickynote": "stickynote", "note": "stickynote",
    "frame": "frame", "embeddable": "embeddable", "web embed": "embeddable",
    "laser": "laser", "laser pointer": "laser",
    "bucketfill": "bucketfill", "bucket fill": "bucketfill",
    "magicframe": "magicframe", "text to diagram": "magicframe"
  };
  var BOARD_TOOL_LABELS = {
    hand: "Hand", selection: "Selection", lasso: "Lasso",
    freedraw: "Pencil (freedraw)", autoshape: "Draw to shape",
    eraser: "Eraser", rectangle: "Rectangle", diamond: "Diamond",
    ellipse: "Ellipse", arrow: "Arrow", line: "Line", text: "Text",
    image: "Insert image", stickynote: "Sticky note", frame: "Frame",
    embeddable: "Web Embed", laser: "Laser pointer",
    bucketfill: "Bucket fill", magicframe: "Text to diagram (AI frame)"
  };
  function boardAppState() {
    try { return S.api && S.api.getAppState ? S.api.getAppState() : null; }
    catch (e) { return null; }
  }
  // React state updates are ASYNC: reading appState in the same tick
  // after setActiveTool/updateScene returns the OLD state, so sync
  // verification false-failed live (tool actually selected, sheet stayed
  // covering the board, user could not see/use it). Async paths poll.
  var _pendingVerify = null;
  function boardWait(ms) {
    return new Promise(function (res) { setTimeout(res, ms); });
  }
  function pollVerify(check, timeoutMs) {
    var deadline = Date.now() + (timeoutMs || 900);
    var step = function () {
      var ok = false;
      try { ok = !!check(boardAppState()); } catch (e) {}
      if (ok) return Promise.resolve(true);
      if (Date.now() >= deadline) return Promise.resolve(false);
      return boardWait(60).then(step);
    };
    return step();
  }
  function clickToolbarTool(type) {
    // Real DOM fallback: click Excalidraw's own toolbar button
    // (data-testid="toolbar-<type>"), opening the extra-tools menu first
    // for tools that live there (laser/sticky/frame/embed/bucket/...).
    if (typeof document === "undefined" || !S.el || !S.el.querySelector)
      return Promise.resolve(false);
    var find = function () {
      return S.el.querySelector('[data-testid="toolbar-' + type + '"]');
    };
    var btn = find();
    if (btn) { btn.click(); return Promise.resolve(true); }
    var trig = S.el.querySelector(".App-toolbar__extra-tools-trigger") ||
      S.el.querySelector('[aria-label="More tools"]') ||
      S.el.querySelector('[title="More tools"]');
    if (!trig) return Promise.resolve(false);
    trig.click();
    return boardWait(220).then(function () {
      var b2 = find();
      if (b2) { b2.click(); return true; }
      return false;
    });
  }
  function activateBoardTool(name) {
    var key = String(name || "").toLowerCase().trim().replace(/\s+tool$/, "");
    var type = BOARD_TOOL_TYPES[key];
    if (!type) { blog("error", "board-tool unknown: " + key);
      return { ok: false, name: key, error: "unknown tool \"" + key + "\"" }; }
    var api = rawApi();
    if (!api) { blog("error", "board-tool " + type + " failed: board not mounted");
      return { ok: false, type: type, error: "board not mounted" }; }
    try {
      if (typeof api.setActiveTool === "function") api.setActiveTool({ type: type });
      else api.updateScene({ appState: { activeTool: { type: type } } });
    } catch (e) {
      blog("error", "board-tool " + type + " failed: " + (e && e.message || e));
      return { ok: false, type: type, error: String(e && e.message || e) };
    }
    _pendingVerify = function (st2) {
      return !!(st2 && st2.activeTool && st2.activeTool.type === type); };
    var st = boardAppState();
    var active = st && st.activeTool && st.activeTool.type;
    var ok = active === type;
    blog("board-tool",
      "tool " + (ok ? "selected" : "pending verify") + ": " + type +
      " (activeTool=" + (active || "unknown") + ")");
    return { ok: ok, type: type, label: BOARD_TOOL_LABELS[type] || type,
      active: active || null,
      error: ok ? "" : "activeTool is " + (active || "unknown") + ", not " + type };
  }
  var BOARD_TOGGLES = {
    "grid": ["gridModeEnabled", "bool"], "zen": ["zenModeEnabled", "bool"],
    "zen mode": ["zenModeEnabled", "bool"],
    "view": ["viewModeEnabled", "bool"], "view mode": ["viewModeEnabled", "bool"],
    "snap to objects": ["objectsSnapModeEnabled", "bool"],
    "snap objects": ["objectsSnapModeEnabled", "bool"],
    "arrow binding": ["isBindingEnabled", "bool"],
    "snap to midpoints": ["isMidpointSnappingEnabled", "bool"],
    "snap midpoints": ["isMidpointSnappingEnabled", "bool"],
    "toolbar hints": ["showHints", "bool"], "hints": ["showHints", "bool"],
    "box-selection": ["boxSelectionMode", ["contain", "overlap"]],
    "box selection": ["boxSelectionMode", ["contain", "overlap"]],
    "select on": ["boxSelectionMode", ["contain", "overlap"]],
    "input": ["inputDevice", ["trackpad", "mouse"]],
    "theme": ["theme", ["light", "dark"]],
    "canvas background": ["viewBackgroundColor", "color"],
    "background": ["viewBackgroundColor", "color"]
  };
  function setBoardToggle(name, value) {
    var key = String(name || "").toLowerCase().trim();
    var raw = String(value == null ? "" : value).toLowerCase().trim();
    var api = rawApi();
    if (!api) return { ok: false, name: key, error: "board not mounted" };
    if (key === "tool lock" || key === "lock tool") {
      var on = !/^(off|false|no|unlock)$/.test(raw);
      var cur = boardAppState();
      var curType = cur && cur.activeTool && cur.activeTool.type || "selection";
      try { api.updateScene({ appState: { activeTool:
        Object.assign({}, cur && cur.activeTool, { type: curType, locked: on }) } }); }
      catch (e) { return { ok: false, name: key, error: String(e && e.message || e) }; }
      _pendingVerify = function (st2) {
        return !!(st2 && st2.activeTool && !!st2.activeTool.locked === on); };
      var st1 = boardAppState();
      var ok1 = !!(st1 && st1.activeTool && !!st1.activeTool.locked === on);
      blog(ok1 ? "board-tool" : "error", "toggle tool-lock=" + on +
        " verified=" + ok1);
      return { ok: ok1, name: key, value: on ? "on" : "off",
        error: ok1 ? "" : "tool lock did not change" };
    }
    var spec = BOARD_TOGGLES[key];
    if (!spec) { blog("error", "board-toggle unknown: " + key);
      return { ok: false, name: key, error: "unknown toggle \"" + key + "\"" }; }
    var val;
    if (spec[1] === "bool") {
      if (/^(on|true|yes|show|enable|enabled)$/.test(raw)) val = true;
      else if (/^(off|false|no|hide|disable|disabled)$/.test(raw)) val = false;
      else return { ok: false, name: key, error: "toggle needs on/off" };
    } else if (spec[1] === "color") {
      val = raw; if (!/^(#[0-9a-f]{3,8}|[a-z]+)$/.test(val))
        return { ok: false, name: key, error: "bad colour \"" + raw + "\"" };
    } else {
      val = raw === "wrap" ? "contain" : raw;
      if (spec[1].indexOf(val) < 0)
        return { ok: false, name: key, error: "value must be " + spec[1].join("/") };
    }
    _pendingVerify = function (st2) { return !!st2 && st2[spec[0]] === val; };
    var patch = {}; patch[spec[0]] = val;
    try { api.updateScene({ appState: patch }); }
    catch (e) { blog("error", "board-toggle " + key + " failed: " + (e && e.message || e));
      return { ok: false, name: key, error: String(e && e.message || e) }; }
    var st = boardAppState();
    var ok = !!st && st[spec[0]] === val;
    blog("board-tool", "toggle " + key + "=" + val +
      " (" + spec[0] + "=" + (st ? st[spec[0]] : "unknown") + ") verified=" + ok);
    return { ok: ok, name: key, value: String(val),
      error: ok ? "" : spec[0] + " is " + (st ? st[spec[0]] : "unknown") };
  }
  function parseToolDirectives(text) {
    var tools = [], toggles = [], actions = [];
    var clean = String(text || "").split("\n").filter(function (line) {
      var m = line.match(/^\s*(?:[-*>]\s*)?\*{0,2}`{0,3}(tool|toggle|action)\s*:\s*(.+?)`{0,3}\*{0,2}\.?\s*$/i) ||
        line.match(/\[\[\s*(tool|toggle|action)\s*:\s*([^\]]+?)\s*\]\]/i);
      if (!m) return true;
      if (/^tool$/i.test(m[1])) tools.push(m[2]);
      else if (/^action$/i.test(m[1])) {
        var ap = m[2].match(/^(\S+)(?:\s+(.+))?$/);
        actions.push({ name: ap[1], arg: ap[2] || "" });
      }
      else {
        var parts = m[2].match(/^(.+?)\s+(\S+)$/);
        if (parts) toggles.push({ name: parts[1], value: parts[2] });
        else toggles.push({ name: m[2], value: "on" });
      }
      return false;
    }).join("\n");
    return { text: clean, tools: tools, toggles: toggles, actions: actions };
  }
  function toolIntentFromQuestion(q) {
    var s = " " + String(q || "").toLowerCase().replace(/[^a-z ]+/g, " ") + " ";
    if (!/\b(select|choose|activate|switch|pick|use|open|turn on|enable|give me|i want|need|start|grab|take)\b/.test(s) &&
        !/^\s*(laser pointer|sticky note|bucket fill|draw to shape|web embed|hand|selection|lasso|pencil|eraser|rectangle|diamond|ellipse|arrow|line|text|image|frame|laser)\s*(tool)?\s*$/.test(s))
      return null;
    var names = Object.keys(BOARD_TOOL_TYPES).sort(function (a, b) {
      return b.length - a.length; });
    for (var i = 0; i < names.length; i++)
      if (s.indexOf(" " + names[i] + " ") >= 0) return names[i];
    return null;
  }
  function toggleIntentFromQuestion(q) {
    var s = String(q || "").toLowerCase();
    var m = s.match(/\b(turn|switch|set)\s+(on|off)\s+(?:the\s+)?(grid|zen mode|view mode|snap to objects|arrow binding|snap to midpoints|toolbar hints|tool lock)\b/) ||
      s.match(/\b(grid|zen mode|view mode|snap to objects|arrow binding|snap to midpoints|toolbar hints|tool lock)\s+(on|off)\b/);
    if (m) return m[3] ? { name: m[3], value: m[2] }
      : { name: m[1], value: m[2] };
    var bx = s.match(/\bbox selection\b[^.]*\b(wrap|contain|overlap)\b/);
    if (bx) return { name: "box-selection", value: bx[1] };
    var inp = s.match(/\binput\b[^.]*\b(mouse|trackpad)\b/) ||
      s.match(/\b(mouse|trackpad)\s+input\b/);
    if (inp && /\b(use|switch|set|select|change)\b/.test(s))
      return { name: "input", value: inp[1] };
    var bg = s.match(/\bcanvas background\b[^.]*?(#[0-9a-f]{3,8})\b/);
    if (bg) return { name: "canvas background", value: bg[1] };
    var t = s.match(/\b(light|dark)\s+mode\b/);
    if (t && (/\b(switch|turn|set|use|select|change)\b/.test(s) ||
        /^\s*(light|dark)\s+mode\s*$/.test(s)))
      return { name: "theme", value: t[1] };
    return null;
  }
  function executeToolDirectives(dirs) {
    var lines = [], failures = [];
    (dirs.tools || []).forEach(function (t) {
      var r = activateBoardTool(t);
      if (r.ok) lines.push(r.label + " tool selected on the board" +
        (r.type === "stickynote" ? " — tap the board to place the sticky note." :
         r.type === "text" ? " — tap the board to add text." :
         " — it is the active tool now."));
      else failures.push("Could not select " + t + " tool: " + r.error);
    });
    (dirs.actions || []).forEach(function (a) {
      var r = boardAction(a.name, a.arg);
      if (r.ok) lines.push(r.line);
      else failures.push("Could not " + a.name + ": " + r.error);
    });
    (dirs.toggles || []).forEach(function (t) {
      var r = setBoardToggle(t.name, t.value);
      if (r.ok) lines.push("Toggle set: " + r.name + " = " + r.value + " (verified).");
      else failures.push("Could not set " + t.name + ": " + r.error);
    });
    return { ok: !failures.length && lines.length > 0, lines: lines,
      failures: failures };
  }
  function activateBoardToolAsync(name) {
    var r = activateBoardTool(name);
    if (r.ok || !r.type) return Promise.resolve(r);
    var check = _pendingVerify;
    return pollVerify(check, 700).then(function (ok) {
      if (ok) { blog("board-tool", "tool selected: " + r.type +
          " (verified after async state update)");
        return { ok: true, type: r.type, label: r.label, active: r.type, error: "" }; }
      return clickToolbarTool(r.type).then(function (clicked) {
        if (!clicked) return r;
        return pollVerify(check, 900).then(function (ok2) {
          blog(ok2 ? "board-tool" : "error", "tool " + r.type +
            " via toolbar button click, verified=" + ok2);
          return ok2 ? { ok: true, type: r.type, label: r.label,
              active: r.type, error: "" } : r;
        });
      });
    });
  }
  function boardActionAsync(name, arg) {
    _pendingVerify = null;
    var r = boardAction(name, arg);
    if (r.ok || !_pendingVerify) return Promise.resolve(r);
    var check = _pendingVerify, label = r.error;
    return pollVerify(check, 900).then(function (ok) {
      if (!ok) { blog("error", "board-action failed: " + r.error); return r; }
      var line = String(label || name).replace(/: state did not change.*$/, "") +
        " (verified after async state update)";
      blog("board-action", line);
      return { ok: true, line: line };
    });
  }
  function setBoardToggleAsync(name, value) {
    _pendingVerify = null;
    var r = setBoardToggle(name, value);
    if (r.ok || !_pendingVerify) return Promise.resolve(r);
    return pollVerify(_pendingVerify, 900).then(function (ok) {
      if (!ok) return r;
      blog("board-tool", "toggle " + r.name + "=" + r.value +
        " (verified after async state update)");
      return { ok: true, name: r.name, value: r.value, error: "" };
    });
  }
  function executeToolDirectivesAsync(dirs) {
    var lines = [], failures = [], chain = Promise.resolve();
    (dirs.tools || []).forEach(function (t) {
      chain = chain.then(function () {
        var started=performance.now();blog("tool-call","surface=board op=select-tool name="+t);
        return activateBoardToolAsync(t).then(function(r){
          blog("tool-result","surface=board op=select-tool name="+t+" elapsedMs="+Math.round(performance.now()-started)+" ok="+r.ok+" result="+(r.error||r.label||""));
          if (r.ok) lines.push(r.label + " tool selected on the board" +
            (r.type === "stickynote" ? " \u2014 tap the board to place the sticky note." :
             r.type === "text" ? " \u2014 tap the board to add text." :
             r.type === "laser" ? " \u2014 drag on the board, the red trail follows." :
             " \u2014 it is the active tool now."));
          else failures.push("Could not select " + t + " tool: " + r.error);
        });
      });
    });
    (dirs.actions || []).forEach(function (a) {
      chain = chain.then(function () {
        var started=performance.now(),prev=typeof boardTraceSnapshot==="function"?boardTraceSnapshot():null;blog("tool-call","surface=board op="+a.name+" argument="+String(a.arg||""));
        return boardActionAsync(a.name,a.arg).then(function(r){
          blog("tool-result","surface=board op="+a.name+" elapsedMs="+Math.round(performance.now()-started)+" ok="+r.ok+" result="+(r.error||r.line||""));if(prev)boardTraceDiff(prev,boardTraceSnapshot(),String(S.askSeq||0));
          if (r.ok) lines.push(r.line);
          else failures.push("Could not " + a.name + ": " + r.error);
        });
      });
    });
    (dirs.toggles || []).forEach(function (t) {
      chain = chain.then(function () {
        var started=performance.now();blog("tool-call","surface=board op=toggle name="+t.name+" value="+t.value);
        return setBoardToggleAsync(t.name,t.value).then(function(r){
          blog("tool-result","surface=board op=toggle name="+t.name+" elapsedMs="+Math.round(performance.now()-started)+" ok="+r.ok+" result="+(r.error||r.value||""));
          if (r.ok) lines.push("Toggle set: " + r.name + " = " + r.value + " (verified).");
          else failures.push("Could not set " + t.name + ": " + r.error);
        });
      });
    });
    return chain.then(function () {
      return { ok: !failures.length && lines.length > 0, lines: lines,
        failures: failures };
    });
  }
  // Visible laser trail: real synthetic pointer drag on the canvas
  // (Excalidraw laserTrails) PLUS a guaranteed-visible overlay trail, so
  // selecting laser is never invisible. Fades out; tool stays active.
  function laserTrailDemo() {
    if (typeof document === "undefined" || !S.el || !S.el.querySelector)
      return Promise.resolve(false);
    var host = S.el.querySelector(".bd-board");
    if (!host || !host.clientWidth) return Promise.resolve(false);
    var W = host.clientWidth, H = host.clientHeight;
    var pts = [[0.18,0.62],[0.34,0.38],[0.5,0.58],[0.66,0.34],[0.82,0.55]]
      .map(function (f) { return { x: W * f[0], y: H * f[1] }; });
    var svg = document.createElementNS ?
      document.createElementNS("http://www.w3.org/2000/svg", "svg") : null;
    if (svg) {
      svg.setAttribute("class", "bd-laser-trail");
      svg.setAttribute("width", W); svg.setAttribute("height", H);
      svg.style.cssText = "position:absolute;inset:0;pointer-events:none;" +
        "z-index:60;overflow:visible";
      var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", "M" + pts.map(function (pt) {
        return Math.round(pt.x) + " " + Math.round(pt.y); }).join(" L"));
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", "#e03131");
      path.setAttribute("stroke-width", "4");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      path.style.filter = "drop-shadow(0 0 6px rgba(224,49,49,.85))";
      var dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      var last = pts[pts.length - 1];
      dot.setAttribute("cx", last.x); dot.setAttribute("cy", last.y);
      dot.setAttribute("r", "7"); dot.setAttribute("fill", "#e03131");
      dot.style.filter = "drop-shadow(0 0 8px rgba(224,49,49,.95))";
      svg.appendChild(path); svg.appendChild(dot);
      if (getComputedStyle(host).position === "static")
        host.style.position = "relative";
      host.appendChild(svg);
      try {
        var len = path.getTotalLength ? path.getTotalLength() : 600;
        path.style.strokeDasharray = len;
        path.style.strokeDashoffset = len;
        path.getBoundingClientRect();
        path.style.transition = "stroke-dashoffset .9s ease-out, opacity .7s ease 1.6s";
        path.style.strokeDashoffset = "0"; path.style.opacity = "0";
        dot.style.transition = "opacity .7s ease 1.6s"; dot.style.opacity = "0";
      } catch (e) {}
      setTimeout(function () { if (svg.parentNode) svg.parentNode.removeChild(svg); }, 2600);
    }
    // Synthetic drag so Excalidraw's own laser trail fires too.
    try {
      var canvas = host.querySelector("canvas");
      var rect = host.getBoundingClientRect();
      if (canvas && typeof PointerEvent !== "undefined") {
        var fire = function (type, pt, buttons) {
          canvas.dispatchEvent(new PointerEvent(type, { bubbles: true,
            cancelable: true, pointerId: 9871, pointerType: "mouse",
            isPrimary: true, button: 0, buttons: buttons,
            clientX: rect.left + pt.x, clientY: rect.top + pt.y }));
        };
        fire("pointerdown", pts[0], 1);
        pts.slice(1).forEach(function (pt, i) {
          setTimeout(function () { fire("pointermove", pt, 1); }, 140 * (i + 1));
        });
        setTimeout(function () { fire("pointerup", pts[pts.length - 1], 0); }, 140 * pts.length);
      }
    } catch (e) {}
    blog("board-tool", "laser trail shown (visible demo drag)");
    return boardWait(950).then(function () { return true; });
  }
  // ---- AI board ACTIONS + FULL VISIBILITY (owner rule 2026-12-24) -----
  // NO user-only restrictions. The AI can do everything on this board:
  // open Library/Find/menus/dialogs, browse + insert library items,
  // Open/Save/Export, Command palette, Help, insert image, web embed,
  // reset canvas, undo/redo, select/delete/duplicate, zoom, find text.
  // Model directive (one per line, inside or outside [[draw]]):
  //   action: open-library | open-find | browse-libraries
  //   action: insert-library 1        (index, id, or text match)
  //   action: add-library <url>       action: load-scene <url>
  //   action: open-file | save | export png|svg|json | export-image
  //   action: command-palette | help | menu | preferences | shape-properties
  //   action: text-to-diagram | mermaid | charts | close-panels
  //   action: insert-image <url>      action: web-embed <url>
  //   action: reset-canvas | clear-board | undo | redo
  //   action: select a,b | select-all | deselect | delete-selected
  //   action: duplicate-selected | find <text> | zoom-in|zoom-out|zoom-fit
  // Every action executes for real, verifies, and logs (board-action).
  function elText(e) {
    return String((e && (e.text || e.originalText || e.name ||
      (e.customData && e.customData.label))) || "").replace(/\s+/g, " ").trim();
  }
  function boardFullStateText() {
    // Everything the AI can see: appState (tool/toggles/menus/dialogs/
    // selection/camera), every element, files, and the whole library.
    try {
      var st = boardAppState() || {};
      var els = sceneElements();
      var all = (typeof sceneElementsAll === "function" && sceneElementsAll()) || els;
      var sel = Object.keys(st.selectedElementIds || {})
        .filter(function (id) { return st.selectedElementIds[id]; });
      var counts = {};
      els.forEach(function (e) { counts[e.type] = (counts[e.type] || 0) + 1; });
      var lines = [];
      lines.push("chat=" + (S.chatId || "?") + " elements=" + els.length +
        " deleted=" + Math.max(0, all.length - els.length) +
        " byType=" + (Object.keys(counts).map(function (k) {
          return k + ":" + counts[k]; }).join(",") || "none"));
      lines.push("activeTool=" + ((st.activeTool && st.activeTool.type) || "?") +
        (st.activeTool && st.activeTool.locked ? "(locked)" : "") +
        " theme=" + (st.theme || "?") + " grid=" + !!st.gridModeEnabled +
        " zen=" + !!st.zenModeEnabled + " view=" + !!st.viewModeEnabled +
        " snapObjects=" + !!st.objectsSnapModeEnabled +
        " arrowBinding=" + !!st.isBindingEnabled +
        " snapMidpoints=" + !!st.isMidpointSnappingEnabled +
        " hints=" + !!st.showHints +
        " boxSelection=" + (st.boxSelectionMode || "?") +
        " input=" + (st.inputDevice || "?") +
        " background=" + (st.viewBackgroundColor || "?") +
        " zoom=" + (st.zoom && st.zoom.value != null ? +(+st.zoom.value).toFixed(2) : "?") +
        " scroll=" + Math.round(st.scrollX || 0) + "," + Math.round(st.scrollY || 0));
      lines.push("openSidebar=" + (st.openSidebar ?
          st.openSidebar.name + "/" + (st.openSidebar.tab || "") : "none") +
        " openMenu=" + (st.openMenu || "none") +
        " openDialog=" + ((st.openDialog && st.openDialog.name) || "none") +
        " openPopup=" + (st.openPopup || "none") +
        " selected=[" + sel.join(",") + "]" +
        (st.editingTextElement ? " editingText=" + st.editingTextElement.id : ""));
      var cap = 120;
      els.slice(0, cap).forEach(function (e) {
        lines.push(e.id + ":" + e.type +
          (elText(e) ? " \"" + elText(e).slice(0, 80) + "\"" : "") +
          " @" + Math.round(e.x || 0) + "," + Math.round(e.y || 0) +
          " " + Math.round(e.width || 0) + "x" + Math.round(e.height || 0) +
          (e.angle ? " angle=" + (+e.angle).toFixed(2) : "") +
          (e.locked ? " locked" : "") +
          (e.groupIds && e.groupIds.length ? " group=" + e.groupIds.join("+") : "") +
          (e.frameId ? " frame=" + e.frameId : "") +
          (e.containerId ? " container=" + e.containerId : "") +
          (e.fileId ? " file=" + e.fileId : "") +
          (e.link ? " link=" + String(e.link).slice(0, 120) : "") +
          (sel.indexOf(e.id) >= 0 ? " SELECTED" : ""));
      });
      if (els.length > cap) lines.push("... +" + (els.length - cap) + " more elements");
      var files = {};
      try { files = (rawApi() && rawApi().getFiles && rawApi().getFiles()) ||
        (S.scene && S.scene.files) || {}; } catch (e) {}
      lines.push("files=" + Object.keys(files).length +
        (Object.keys(files).length ? " [" + Object.keys(files).slice(0, 20).join(",") + "]" : ""));
      var lib = Array.isArray(S.library) ? S.library : [];
      lines.push("libraryItems=" + lib.length);
      lib.slice(0, 60).forEach(function (it, i) {
        var texts = (it.elements || []).map(elText).filter(Boolean).slice(0, 3);
        lines.push("library[" + (i + 1) + "] id=" + (it.id || "?") +
          " elements=" + ((it.elements || []).length) +
          (texts.length ? " \"" + texts.join(" / ").slice(0, 100) + "\"" : ""));
      });
      if (lib.length > 60) lines.push("... +" + (lib.length - 60) + " more library items");
      return lines.join("\n").slice(0, 7000);
    } catch (e) { return "board state unreadable: " + (e && e.message || e); }
  }
  function actOk(line) { blog("board-action", line); return { ok: true, line: line }; }
  function actFail(what, err) {
    blog("error", "board-action " + what + " failed: " + err);
    return { ok: false, error: what + ": " + err };
  }
  function appPatch(patch, label, verify) {
    var api = rawApi();
    if (!api) return actFail(label, "board not mounted");
    _pendingVerify = verify || null;
    try { api.updateScene({ appState: patch }); }
    catch (e) { return actFail(label, String(e && e.message || e)); }
    var st = boardAppState();
    var ok = verify ? verify(st) : true;
    return ok ? actOk(label + " (verified)")
      : { ok: false, error: label + ": state did not change (" + JSON.stringify(
          st && { openSidebar: st.openSidebar, openMenu: st.openMenu,
            openDialog: st.openDialog, openPopup: st.openPopup }) + ")" };
  }
  function newElId(p) {
    return p + "-" + Date.now().toString(36) + "-" +
      Math.floor(Math.random() * 1e9).toString(36);
  }
  function baseElement(type, extra) {
    var st = boardAppState() || {};
    return Object.assign({ id: newElId(type), type: type,
      x: -(st.scrollX || 0) + 160, y: -(st.scrollY || 0) + 160,
      width: 320, height: 200, angle: 0, strokeColor: "#1e1e1e",
      backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 2,
      strokeStyle: "solid", roughness: 1, opacity: 100, groupIds: [],
      frameId: null, roundness: null, seed: Math.floor(Math.random() * 1e9),
      version: 1, versionNonce: Math.floor(Math.random() * 1e9),
      isDeleted: false, boundElements: null, updated: Date.now(),
      link: null, locked: false, customData: null }, extra || {});
  }
  function addElements(newEls, label) {
    var api = rawApi();
    if (!api) return actFail(label, "board not mounted");
    var before = sceneElements().length;
    var sel = {};
    newEls.forEach(function (e) { sel[e.id] = true; });
    try {
      api.updateScene({ elements: sceneElements().concat(newEls),
        appState: { selectedElementIds: sel } });
    } catch (e) { return actFail(label, String(e && e.message || e)); }
    var after = sceneElements();
    var placed = newEls.filter(function (n) {
      return after.some(function (e) { return e.id === n.id; }); }).length;
    return placed === newEls.length && after.length >= before + placed
      ? actOk(label + ": placed " + placed + " element(s) [" +
          newEls.map(function (e) { return e.id; }).join(",") + "], selected (verified)")
      : actFail(label, "elements did not appear on board");
  }
  function insertLibraryItem(arg) {
    var lib = Array.isArray(S.library) ? S.library : [];
    if (!lib.length) return actFail("insert-library",
      "library is empty (action: browse-libraries to get items first)");
    var q = String(arg || "1").trim().toLowerCase();
    var item = null, idx = -1;
    if (/^\d+$/.test(q)) { idx = +q - 1; item = lib[idx]; }
    if (!item) lib.forEach(function (it, i) {
      if (!item && (String(it.id || "").toLowerCase() === q ||
          (it.elements || []).some(function (e) {
            return elText(e).toLowerCase().indexOf(q) >= 0; })))
        { item = it; idx = i; } });
    if (!item) return actFail("insert-library", "no library item matches \"" + arg + "\"");
    var idMap = {}, groupMap = {};
    var clones = JSON.parse(JSON.stringify(item.elements || []))
      .filter(function (e) { return e && !e.isDeleted; });
    clones.forEach(function (e) { idMap[e.id] = newElId("lib"); });
    var st = boardAppState() || {};
    var minX = Math.min.apply(null, clones.map(function (e) { return e.x || 0; }));
    var minY = Math.min.apply(null, clones.map(function (e) { return e.y || 0; }));
    clones.forEach(function (e) {
      e.id = idMap[e.id];
      e.x = (e.x || 0) - minX + (-(st.scrollX || 0) + 160);
      e.y = (e.y || 0) - minY + (-(st.scrollY || 0) + 160);
      if (e.containerId && idMap[e.containerId]) e.containerId = idMap[e.containerId];
      if (e.frameId && idMap[e.frameId]) e.frameId = idMap[e.frameId];
      if (Array.isArray(e.boundElements)) e.boundElements = e.boundElements
        .filter(function (b) { return idMap[b.id]; })
        .map(function (b) { return Object.assign({}, b, { id: idMap[b.id] }); });
      if (Array.isArray(e.groupIds)) e.groupIds = e.groupIds.map(function (g) {
        return groupMap[g] || (groupMap[g] = newElId("group")); });
      e.version = (e.version || 1) + 1; e.updated = Date.now();
    });
    return addElements(clones, "insert-library " + (idx + 1));
  }
  function loadSceneData(data, label) {
    var api = rawApi();
    if (!api) return actFail(label, "board not mounted");
    var els = (data && data.elements) || [];
    if (!Array.isArray(els)) return actFail(label, "no elements in scene data");
    try {
      if (data.files && api.addFiles) api.addFiles(Object.values(data.files));
      S.expectInternalEmpty = true; S.expectInternalEmptyAt = Date.now();
      api.updateScene({ elements: els,
        appState: Object.assign({}, data.appState || {},
          { openDialog: null, openMenu: null }) });
    } catch (e) { return actFail(label, String(e && e.message || e)); }
    var live = sceneElements().length;
    return actOk(label + ": loaded scene, " + live + " live element(s) (verified)");
  }
  function boardAction(rawName, rawArg) {
    var name = String(rawName || "").toLowerCase().trim()
      .replace(/[\s_]+/g, "-");
    var arg = String(rawArg || "").trim();
    var api = rawApi();
    switch (name) {
      case "open-library": case "library":
        return appPatch({ openSidebar: { name: "default", tab: "library" },
          openDialog: null }, "Library panel opened",
          function (st) { return st && st.openSidebar && st.openSidebar.tab === "library"; });
      case "open-find": case "find-panel": case "search-panel": case "open-search":
        return appPatch({ openSidebar: { name: "default", tab: "search" },
          openDialog: null }, "Find panel opened",
          function (st) { return st && st.openSidebar && st.openSidebar.tab === "search"; });
      case "close-sidebar":
        return appPatch({ openSidebar: null }, "Sidebar closed",
          function (st) { return st && !st.openSidebar; });
      case "browse-libraries": case "browse-library": {
        var opened = boardAction("open-library", "");
        var anchor = S.el && S.el.querySelector &&
          S.el.querySelector('a[href*="libraries.excalidraw.com"]');
        if (anchor && anchor.click) { anchor.click();
          return actOk("Browse libraries opened (original Excalidraw libraries)"); }
        if (typeof window !== "undefined" && window.open) {
          var ref = "";
          try { ref = encodeURIComponent(location.origin + location.pathname + "#/board"); } catch (e) {}
          window.open("https://libraries.excalidraw.com/?referrer=" + ref +
            "&useHash=true&token=" + encodeURIComponent((api && api.id) || ""), "_blank");
          return actOk("Browse libraries opened in a new tab (Library panel: " +
            (opened.ok ? "open" : "could not open") + ")");
        }
        return actFail("browse-libraries", "no browse link or window available");
      }
      case "insert-library": case "library-insert": case "place-library":
        return insertLibraryItem(arg);
      case "add-library": case "import-library":
        if (!arg) return actFail("add-library", "needs a library URL");
        if (typeof importLibrary === "function") {
          Promise.resolve(importLibrary(arg)).then(function (ok) {
            blog(ok ? "board-action" : "error",
              "add-library " + arg + (ok ? " added (verified)" : " not added")); });
          return actOk("Adding library from " + arg);
        }
        return actFail("add-library", "importer unavailable");
      case "menu": case "open-menu": case "hamburger":
        return appPatch({ openMenu: "canvas" }, "Hamburger menu opened",
          function (st) { return st && st.openMenu === "canvas"; });
      case "preferences":
        return appPatch({ openMenu: "canvas" },
          "Hamburger menu opened (Preferences is in this menu)",
          function (st) { return st && st.openMenu === "canvas"; });
      case "shape-properties": case "properties":
        return appPatch({ openMenu: "shape" }, "Shape properties opened",
          function (st) { return st && st.openMenu === "shape"; });
      case "canvas-background": case "background-picker":
        return appPatch({ openPopup: "canvasBackground" },
          "Canvas background picker opened",
          function (st) { return st && st.openPopup === "canvasBackground"; });
      case "command-palette":
        return appPatch({ openDialog: { name: "commandPalette" }, openMenu: null },
          "Command palette opened",
          function (st) { return st && st.openDialog && st.openDialog.name === "commandPalette"; });
      case "help":
        return appPatch({ openDialog: { name: "help" }, openMenu: null },
          "Help opened",
          function (st) { return st && st.openDialog && st.openDialog.name === "help"; });
      case "text-to-diagram":
        return appPatch({ openDialog: { name: "ttd", tab: "text-to-diagram" } },
          "Text to diagram opened",
          function (st) { return st && st.openDialog && st.openDialog.name === "ttd"; });
      case "mermaid":
        return appPatch({ openDialog: { name: "ttd", tab: "mermaid" } },
          "Mermaid to Excalidraw opened",
          function (st) { return st && st.openDialog && st.openDialog.name === "ttd"; });
      case "charts":
        return appPatch({ openDialog: { name: "charts" } }, "Charts opened",
          function (st) { return st && st.openDialog && st.openDialog.name === "charts"; });
      case "export-image": case "export-dialog":
        return appPatch({ openDialog: { name: "imageExport" }, openMenu: null },
          "Export image dialog opened",
          function (st) { return st && st.openDialog && st.openDialog.name === "imageExport"; });
      case "save-dialog":
        return appPatch({ openDialog: { name: "jsonExport" }, openMenu: null },
          "Save dialog opened",
          function (st) { return st && st.openDialog && st.openDialog.name === "jsonExport"; });
      case "close-panels": case "close-all": case "close-dialog":
        return appPatch({ openSidebar: null, openMenu: null,
          openDialog: null, openPopup: null }, "All panels/menus/dialogs closed",
          function (st) { return st && !st.openSidebar && !st.openMenu &&
            !st.openDialog && !st.openPopup; });
      case "save": case "save-file": case "save-to":
        if (typeof exportAs !== "function") return actFail("save", "exporter unavailable");
        return exportAs("json") === false ? actFail("save", "export failed")
          : actOk("Board saved as .excalidraw file (download started)");
      case "export": {
        var kind = (arg || "png").toLowerCase();
        if (["png", "svg", "json"].indexOf(kind) < 0)
          return actFail("export", "kind must be png/svg/json");
        if (typeof exportAs !== "function") return actFail("export", "exporter unavailable");
        return exportAs(kind) === false ? actFail("export " + kind, "export failed")
          : actOk("Exported board as " + kind.toUpperCase() + " (download started)");
      }
      case "open-file": case "open": {
        if (typeof document === "undefined" || !document.createElement)
          return actFail("open-file", "file picker unavailable here");
        var input = document.createElement("input");
        input.type = "file"; input.accept = ".excalidraw,.json,application/json";
        input.onchange = function () {
          var f = input.files && input.files[0]; if (!f) return;
          Promise.resolve(f.text()).then(function (t) {
            var r = loadSceneData(JSON.parse(t), "open-file " + (f.name || ""));
            if (typeof setPanel === "function") setPanel(false);
            blog(r.ok ? "board-action" : "error", r.line || r.error);
          }).catch(function (e) {
            blog("error", "board-action open-file failed: " + (e && e.message || e)); });
        };
        if (document.body && document.body.appendChild) document.body.appendChild(input);
        input.click();
        return actOk("Open file picker opened — choose a .excalidraw file and it loads on the board");
      }
      case "load-scene": case "open-url":
        if (!arg) return actFail("load-scene", "needs a scene URL");
        if (typeof fetch !== "function") return actFail("load-scene", "fetch unavailable");
        fetch(arg).then(function (r) { return r.json(); }).then(function (j) {
          var r = loadSceneData(j, "load-scene " + arg);
          blog(r.ok ? "board-action" : "error", r.line || r.error);
        }).catch(function (e) {
          blog("error", "board-action load-scene failed: " + (e && e.message || e)); });
        return actOk("Loading scene from " + arg);
      case "insert-image": case "add-image": {
        if (!arg) { var t = activateBoardTool("image");
          return t.ok ? actOk("Insert image tool selected — tap the board to pick a picture")
            : actFail("insert-image", t.error); }
        var fileId = newElId("file");
        if (api && api.addFiles) { try { api.addFiles([{ id: fileId,
          mimeType: "image/png", dataURL: arg, created: Date.now() }]); } catch (e) {} }
        return addElements([baseElement("image",
          { fileId: fileId, status: "saved", scale: [1, 1] })],
          "insert-image " + arg.slice(0, 80));
      }
      case "web-embed": case "embed": case "embed-url":
        if (!arg) { var t2 = activateBoardTool("web embed");
          return t2.ok ? actOk("Web Embed tool selected — tap the board and enter the link")
            : actFail("web-embed", t2.error); }
        return addElements([baseElement("embeddable", { link: arg })],
          "web-embed " + arg.slice(0, 80));
      case "reset-canvas": case "reset": {
        var beforeId = S.chatId;
        if (typeof resetLesson !== "function") return actFail("reset-canvas", "reset unavailable");
        resetLesson();
        return S.chatId !== beforeId
          ? actOk("Canvas reset: this chat and its drawing deleted, fresh empty chat (verified)")
          : actFail("reset-canvas", "chat did not change");
      }
      case "clear-board": case "clear-all": {
        if (!api) return actFail("clear-board", "board not mounted");
        S.expectInternalEmpty = true; S.expectInternalEmptyAt = Date.now();
        try { api.updateScene({ elements: sceneElements().map(function (e) {
          return Object.assign({}, e, { isDeleted: true }); }),
          appState: { selectedElementIds: {} } }); }
        catch (e) { return actFail("clear-board", String(e && e.message || e)); }
        return sceneElements().length === 0
          ? actOk("Board cleared: all elements removed, chat stays (verified)")
          : actFail("clear-board", "elements still on board");
      }
      case "undo": case "redo": {
        var btns = S.el && S.el.querySelectorAll ?
          Array.prototype.slice.call(S.el.querySelectorAll(".undo-redo-buttons button")) : [];
        var btn = btns.filter(function (b) {
          return new RegExp(name, "i").test(
            (b.getAttribute && b.getAttribute("aria-label")) || b.title || ""); })[0] ||
          btns[name === "undo" ? 0 : 1];
        if (!btn) return actFail(name, "undo/redo button not found on board");
        if (btn.disabled) return actFail(name, "nothing to " + name);
        var n0 = sceneElements().length; btn.click();
        return actOk(name + " clicked (elements " + n0 + " -> " +
          sceneElements().length + ")");
      }
      case "select": case "select-all": case "deselect": {
        var ids = name === "select-all"
          ? sceneElements().map(function (e) { return e.id; })
          : name === "deselect" ? []
          : arg.split(/[,\s]+/).filter(Boolean);
        var sel2 = {}; ids.forEach(function (id) { sel2[id] = true; });
        return appPatch({ selectedElementIds: sel2 },
          ids.length ? "Selected " + ids.join(",") : "Selection cleared",
          function (st) { var got = Object.keys(st.selectedElementIds || {})
            .filter(function (id) { return st.selectedElementIds[id]; });
            return got.length === ids.length; });
      }
      case "delete-selected": {
        var st3 = boardAppState() || {};
        var del = Object.keys(st3.selectedElementIds || {})
          .filter(function (id) { return st3.selectedElementIds[id]; });
        if (!del.length) return actFail("delete-selected", "nothing is selected");
        if (!api) return actFail("delete-selected", "board not mounted");
        try { api.updateScene({ elements: sceneElements().map(function (e) {
          return del.indexOf(e.id) >= 0
            ? Object.assign({}, e, { isDeleted: true }) : e; }),
          appState: { selectedElementIds: {} } }); }
        catch (e) { return actFail("delete-selected", String(e && e.message || e)); }
        return actOk("Deleted selected element(s): " + del.join(",") + " (verified)");
      }
      case "duplicate-selected": {
        var st4 = boardAppState() || {};
        var src = sceneElements().filter(function (e) {
          return st4.selectedElementIds && st4.selectedElementIds[e.id]; });
        if (!src.length) return actFail("duplicate-selected", "nothing is selected");
        var map2 = {};
        var copies = JSON.parse(JSON.stringify(src));
        copies.forEach(function (e) { map2[e.id] = newElId(e.type); });
        copies.forEach(function (e) { e.id = map2[e.id];
          e.x = (e.x || 0) + 24; e.y = (e.y || 0) + 24;
          if (e.containerId && map2[e.containerId]) e.containerId = map2[e.containerId];
          e.version = (e.version || 1) + 1; e.updated = Date.now(); });
        return addElements(copies, "duplicate-selected");
      }
      case "find": case "find-text": case "search": {
        if (!arg) return boardAction("open-find", "");
        var q2 = arg.toLowerCase();
        var hits = sceneElements().filter(function (e) {
          return elText(e).toLowerCase().indexOf(q2) >= 0; });
        boardAction("open-find", "");
        if (!hits.length) return actFail("find", "no element text matches \"" + arg + "\"");
        var sel3 = {}; hits.forEach(function (e) { sel3[e.id] = true; });
        if (api) { try { api.updateScene({ appState: { selectedElementIds: sel3 } });
          if (api.scrollToContent) api.scrollToContent(hits, { fitToContent: true }); }
          catch (e) {} }
        return actOk("Find \"" + arg + "\": " + hits.length + " match(es) selected [" +
          hits.map(function (e) { return e.id; }).join(",") + "] (verified)");
      }
      case "zoom-in": case "zoom-out": case "zoom-fit": case "zoom-all": {
        var st5 = boardAppState() || {};
        if (name === "zoom-fit" || name === "zoom-all") {
          if (api && api.scrollToContent) {
            try { api.scrollToContent(sceneElements(), { fitToContent: true }); }
            catch (e) { return actFail(name, String(e && e.message || e)); }
            return actOk("Zoomed to fit the whole board (verified)");
          }
          return actFail(name, "scrollToContent unavailable");
        }
        var v = (st5.zoom && st5.zoom.value) || 1;
        var nv = name === "zoom-in" ? v * 1.25 : v / 1.25;
        return appPatch({ zoom: { value: nv } },
          "Zoom " + (name === "zoom-in" ? "in" : "out") + " to " + nv.toFixed(2),
          function (st) { return st && st.zoom &&
            Math.abs(st.zoom.value - nv) < 0.001; });
      }
      default:
        return actFail(name || "(empty)", "unknown action");
    }
  }
  function actionIntentFromQuestion(q) {
    var s = " " + String(q || "").toLowerCase() + " ";
    var rules = [
      [/\breset\b[^.]*\b(canvas|board|chat)\b/, "reset-canvas", ""],
      [/\bclear\b[^.]*\b(board|canvas|all|everything)\b/, "clear-board", ""],
      [/\b(close|hide)\b[^.]*\b(panels|menus|dialogs|sidebar|library|find)\b/, "close-panels", ""],
      [/\b(open|show)\b[^.]*\bcharts?\b/, "charts", ""],
      [/\b(open|show)\b[^.]*\b(shape properties|properties)\b/, "shape-properties", ""],
      [/\b(open|show|change)\b[^.]*\bcanvas background\b/, "canvas-background", ""],
      [/\bdeselect\b/, "deselect", ""],
      [/\bbrowse\b[^.]*\blibrar/, "browse-libraries", ""],
      [/\b(open|show)\b[^.]*\blibrary\b/, "open-library", ""],
      [/\binsert\b[^.]*\blibrary\b[^.]*\b(\d+)\b/, "insert-library", "$1"],
      [/\b(open|show)\b[^.]*\b(find|search)\b/, "open-find", ""],
      [/\bcommand palette\b/, "command-palette", ""],
      [/\b(open|show)\b[^.]*\bhelp\b/, "help", ""],
      [/\b(open|show)\b[^.]*\b(menu|hamburger|preferences)\b/, "menu", ""],
      [/\bexport\b[^.]*\b(png|svg|json)\b/, "export", "$1"],
      [/\bexport\b[^.]*\b(image|board|canvas)\b/, "export", "png"],
      [/\bsave\b[^.]*\b(board|canvas|file)\b/, "save", ""],
      [/\bopen\b[^.]*\bfile\b/, "open-file", ""],
      [/\bundo\b/, "undo", ""], [/\bredo\b/, "redo", ""],
      [/\bselect all\b/, "select-all", ""],
      [/\bdelete\b[^.]*\bselected\b/, "delete-selected", ""],
      [/\bduplicate\b[^.]*\bselected\b/, "duplicate-selected", ""],
      [/\bzoom\b[^.]*\b(fit|all|out to)\b/, "zoom-fit", ""],
      [/\bzoom in\b/, "zoom-in", ""], [/\bzoom out\b/, "zoom-out", ""],
      [/\btext to diagram\b/, "text-to-diagram", ""],
      [/\bmermaid\b/, "mermaid", ""]
    ];
    for (var i = 0; i < rules.length; i++) {
      var m = s.match(rules[i][0]);
      if (m) return { name: rules[i][1],
        arg: rules[i][2] === "$1" ? (m[1] || "") : rules[i][2] };
    }
    var findM = s.match(/\bfind\b\s+(?:text\s+)?["']?([a-z0-9][a-z0-9 _-]{0,40}?)["']?\s*$/);
    if (findM && !/\b(find|search)\s+(panel|tab)\b/.test(s))
      return { name: "find", arg: findM[1].trim() };
    var url = String(q || "").match(/https?:\/\/\S+/);
    if (url && /\b(add|import)\b[^.]*\blibrary\b/.test(s))
      return { name: "add-library", arg: url[0] };
    if (url && /\b(load|open)\b[^.]*\b(scene|board)\b/.test(s))
      return { name: "load-scene", arg: url[0] };
    if (url && /\b(embed|web embed)\b/.test(s))
      return { name: "web-embed", arg: url[0] };
    if (url && /\b(insert|add)\b[^.]*\bimage\b/.test(s))
      return { name: "insert-image", arg: url[0] };
    return null;
  }
  // Pure board command = short imperative that needs NO model: execute
  // deterministically at once. This is the anti-hallucination path --
  // the model never gets to claim "selected" in prose. Teaching /
  // question / draw requests are NOT pure commands and go to the model.
  function pureCommandIntent(q) {
    var s = String(q || "").trim();
    if (!s || s.length > 90) return null;
    if (/\b(teach|explain|draw|diagram|what|why|how|when|where|which|who|meaning|example|difference|compare|quiz|check my|walk me|tell me about|describe)\b/i.test(s))
      return null;
    var ai = actionIntentFromQuestion(s);
    if (ai) return { tools: [], toggles: [], actions: [ai] };
    var ti = toolIntentFromQuestion(s);
    if (ti) return { tools: [ti], toggles: [], actions: [] };
    var gi = toggleIntentFromQuestion(s);
    if (gi) return { tools: [], toggles: [gi], actions: [] };
    return null;
  }
  function userIntentDirs(q) {
    var ai = actionIntentFromQuestion(q);
    if (ai) return { tools: [], toggles: [], actions: [ai] };
    var ti = toolIntentFromQuestion(q);
    if (ti) return { tools: [ti], toggles: [], actions: [] };
    var gi = toggleIntentFromQuestion(q);
    if (gi) return { tools: [], toggles: [gi], actions: [] };
    return null;
  }
  // ---- AI CURSOR (owner, 2026-12-24): little cute black arrow, thin
  // purple outline, small/precise/sharp, matches UI. It moves
  // step-by-step like a teacher at the board (Zach style) and each
  // element appears as the cursor reaches it -- diagrams are DRAWN
  // step by step, never printed all at once.
  function cursorRevealOrder(ids, els) {
    var byId = {};
    (els || []).forEach(function (e) { byId[e.id] = e; });
    var rank = function (e) {
      if (!e) return 2;
      if (e.type === "frame") return 0;
      if (e.type === "arrow" || e.type === "line") return 3;
      if (e.type === "text" && e.containerId) return 1; // label with shape
      return 1;
    };
    return (ids || []).filter(function (id) { return byId[id]; })
      .map(function (id, i) { return { id: id, i: i, r: rank(byId[id]) }; })
      .sort(function (a, b) { return a.r - b.r || a.i - b.i; })
      .map(function (x) { return x.id; });
  }
  function cursorScreenPoint(el, st) {
    var z = (st && st.zoom && st.zoom.value) || 1;
    return { x: ((el.x || 0) + (el.width || 0) / 2 + ((st && st.scrollX) || 0)) * z,
             y: ((el.y || 0) + (el.height || 0) / 2 + ((st && st.scrollY) || 0)) * z };
  }
  function aiCursorEl() {
    if (typeof document === "undefined" || !S.el || !S.el.querySelector) return null;
    var host = S.el.querySelector(".bd-board");
    if (!host) return null;
    var cur = host.querySelector(".bd-ai-cursor");
    if (!cur) {
      cur = document.createElement("div");
      cur.className = "bd-ai-cursor";
      cur.setAttribute("aria-hidden", "true");
      cur.innerHTML =
        '<svg width="16" height="20" viewBox="0 0 16 20" aria-hidden="true">' +
        '<path d="M2 1.5 L13.5 10.2 L8.6 11.4 L11.2 17.6 L8.4 18.8 L5.9 12.7 L2.6 15.8 Z" ' +
        'fill="#111111" stroke="#8b5cf6" stroke-width="1.2" stroke-linejoin="round"/></svg>' +
        '<span class="bd-ai-cursor__tag">AI</span>' +
        '<span class="bd-ai-cursor__ring"></span>';
      host.appendChild(cur);
    }
    return cur;
  }
  function aiCursorMove(x, y, ms) {
    var cur = aiCursorEl(); if (!cur) return;
    cur.style.transitionDuration = (ms || 420) + "ms";
    cur.style.transform = "translate(" + Math.round(x) + "px," +
      Math.round(y) + "px)";
    cur.classList.add("is-on");
  }
  function aiCursorClick() {
    var cur = aiCursorEl(); if (!cur) return;
    cur.classList.remove("is-click");
    void cur.offsetWidth; // restart ring animation
    cur.classList.add("is-click");
  }
  function aiCursorHide() {
    var cur = S.el && S.el.querySelector &&
      S.el.querySelector(".bd-ai-cursor");
    if (cur) cur.classList.remove("is-on", "is-click");
  }
  function cursorWait(ms) {
    return new Promise(function (res) { setTimeout(res, ms); });
  }
  // Hide just-applied elements same-tick (before paint/panel close),
  // then reveal step by step as the cursor visits each one.
  function aiCursorDraw(ids) {
    var api = rawApi();
    var els = sceneElements();
    var order = cursorRevealOrder(ids, els);
    if (!api || !order.length) return Promise.resolve(0);
    var reduced = typeof window !== "undefined" && window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) { blog("board-cursor", "reduced motion: instant reveal");
      return Promise.resolve(order.length); }
    var orig = {};
    els.forEach(function (e) { if (order.indexOf(e.id) >= 0)
      orig[e.id] = e.opacity == null ? 100 : e.opacity; });
    var setOpacity = function (idSet, value) {
      try { api.updateScene({ elements: sceneElements().map(function (e) {
        return idSet[e.id] ? Object.assign({}, e,
          { opacity: value === null ? orig[e.id] : value }) : e; }) }); }
      catch (e) {}
    };
    var all = {}; order.forEach(function (id) { all[id] = true; });
    setOpacity(all, 0); // nothing printed yet
    var gen = S.chatGen, mountGen = S.mountGen;
    var stepMs = Math.max(160, Math.min(520, Math.floor(5200 / order.length)));
    blog("board-cursor", "drawing step-by-step: " + order.length +
      " element(s), " + stepMs + "ms/step");
    var chain = Promise.resolve();
    order.forEach(function (id, i) {
      chain = chain.then(function () {
        if (S.chatGen !== gen || S.mountGen !== mountGen) {
          setOpacity(all, null); aiCursorHide(); return null; }
        var el = sceneElements().filter(function (e) { return e.id === id; })[0];
        if (!el) return null;
        var pt = cursorScreenPoint(el, boardAppState());
        aiCursorMove(pt.x, pt.y, stepMs);
        if (typeof setStatus === "function")
          setStatus("Drawing step " + (i + 1) + "/" + order.length +
            (elText(el) ? ": " + elText(el).slice(0, 40) : ""));
        return cursorWait(stepMs).then(function () {
          var one = {}; one[id] = true;
          // bound label reveals together with its shape
          sceneElements().forEach(function (e) {
            if (e.containerId === id && all[e.id]) one[e.id] = true; });
          setOpacity(one, null);
          aiCursorClick();
          return cursorWait(Math.min(200, stepMs));
        });
      });
    });
    return chain.then(function () {
      setOpacity(all, null); // safety: everything visible at the end
      return cursorWait(350).then(function () {
        aiCursorHide();
        blog("board-cursor", "done: " + order.length + " step(s)");
        return order.length;
      });
    });
  }
  // Cursor visits the UI spot for a tool/action (toolbar/menu/library).
  function aiCursorVisit(dirs) {
    if (typeof window === "undefined" || !S.el || !S.el.querySelector)
      return Promise.resolve();
    var host = S.el.querySelector(".bd-board");
    if (!host || !host.clientWidth) return Promise.resolve();
    var W = host.clientWidth, H = host.clientHeight;
    var spot = { x: W / 2, y: H - 44 }; // bottom toolbar
    var toolIdx = { hand: 0, selection: 1, freedraw: 2, pencil: 2, eraser: 3,
      rectangle: 4, diamond: 4, ellipse: 4, arrow: 5, line: 5, text: 6 };
    var first = (dirs.actions || [])[0], tool = (dirs.tools || [])[0];
    if (first) {
      if (/library|find|search/.test(first.name)) spot = { x: W - 28, y: 28 };
      else if (/menu|preferences|reset|save|export|open-file|help|command/.test(first.name))
        spot = { x: 28, y: 28 };
      else if (/undo|redo/.test(first.name)) spot = { x: W - 70, y: H - 96 };
    } else if (tool) {
      var key = String(tool).toLowerCase().trim();
      var idx = toolIdx[key] != null ? toolIdx[key] : 7; // more menu
      spot = { x: W / 2 + (idx - 3.5) * 44, y: H - 44 };
    }
    aiCursorMove(Math.max(8, Math.min(W - 24, spot.x)),
      Math.max(8, Math.min(H - 32, spot.y)), 460);
    return cursorWait(480).then(function () {
      aiCursorClick();
      return cursorWait(420).then(aiCursorHide);
    });
  }
  // __BOARD_TOOL_BLOCK_END__
  function runActions(step) {
    var laserIds = {};
    (step.actions || []).forEach(function (a) {
      if (a.type === "laser") a.ids.forEach(function (id) { laserIds[id] = true; });
    });
    (step.actions || []).forEach(function (a) {
      // never highlight + laser the same element: double ring is clutter
      if (a.type === "highlight") a = Object.assign({}, a, {
        ids: a.ids.filter(function (id) { return !laserIds[id]; }) });
      var ids = a.ids.indexOf("all") >= 0 && S.lesson ? S.lesson.allIds : a.ids;
      if (a.type === "zoom") fitCamera(ids, { overview: a.ids.indexOf("all") >= 0 });
      else if (a.type === "highlight") pulse(ids, "highlight");
      else if (a.type === "laser") pulse(ids, "laser");
      else if (a.type === "erase") eraseIds(ids);
      else if (a.type === "lasso") lassoIds(ids);
    });
  }
  function clearBoard(opts) {
    // Default: erase exact teacher-owned elements only (undoable);
    // student/library work, files and appState survive. Clear-all needs
    // explicit confirmed permission ({confirmed:true} from a user action).
    opts = opts || {};
    clearPulses();
    var nb = nativeBoard(opts.confirmed ? { allowClearAll: true } : null);
    if (!nb || !rawApi()) {
      if (S.api && S.api.setElements && opts.confirmed) {
        S.expectInternalEmpty = true;
        S.api.setElements([]); S.skeletons = [];
        S.scene = { elements: [], files: {} }; save();
        return Promise.resolve();
      }
      return Promise.resolve();
    }
    var obs = nb.observe();
    if (!obs) return Promise.resolve();
    var stamp = Date.now().toString(36);
    var actions = opts.confirmed
      ? [{ turnId: "clear-" + stamp, actionId: "clear-" + stamp,
           expectedRevision: obs.revision, op: "erase", payload: { scope: "board" } }]
      : obs.elements.concat(obs.relations)
          .filter(function (e) { return e.owner === "teacher"; })
          .map(function (e, i) {
            return { turnId: "clear-" + stamp,
              actionId: "clear-" + stamp + "-" + i,
              expectedRevision: obs.revision, op: "erase", payload: { id: e.id } };
          });
    if (actions.length) {
      var out = nb.executeDecision({ kind: "tool",
        turnId: "clear-" + stamp, actions: actions });
      S.teacherErased = S.teacherErased || {};
      out.results.forEach(function (r, i) {
        if (r.ok && actions[i].payload.id) S.teacherErased[actions[i].payload.id] = true; });
    }
    S.skeletons = []; S.pendingFrames = [];
    syncCanonicalFromLive();
    if (!sceneElements().length) S.expectInternalEmpty = true;
    save();
    return Promise.resolve();
  }

  // ---- Browse libraries: original link out, addLibrary return in -------
  // The embedded component renders the original browse anchor
  // (libraries.excalidraw.com, referrer = libraryReturnUrl, useHash) but
  // does not handle the return: libraries site sends the user back to
  // referrer with #addLibrary=<library file URL>&token=... . Import it
  // here, merge into the saved library, open the library panel, and
  // clean the hash back to #/board so reload never re-imports.
  var pendingLibUrl = null, pendingLibToken = null;
  function parseAddLibrary(href) {
    var m = /[#?&]addLibrary=([^&#]+)/.exec(String(href || ""));
    if (!m) return null;
    var t = /[#?&]token=([^&#]+)/.exec(String(href || ""));
    pendingLibToken = t ? decodeURIComponent(t[1]) : null;
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
  }
  function validLibraryUrl(u) {
    try {
      var url = new URL(u);
      return url.protocol === "https:" && /\.excalidrawlib$/.test(url.pathname);
    } catch (e) { return false; }
  }
  function normaliseLibraryItems(j) {
    var items = (j && (j.libraryItems || j.library)) || (Array.isArray(j) ? j : []);
    if (!Array.isArray(items)) return [];
    return items.map(function (it, i) { // v1 files: bare element arrays
      if (Array.isArray(it)) return { id: "lib-" + Date.now().toString(36) + "-" + i,
        status: "published", elements: it, created: Date.now() };
      return it;
    }).filter(function (it) { return it && Array.isArray(it.elements) && it.elements.length; });
  }
  function importLibrary(url) {
    if (!S || S.importingLib) return Promise.resolve(false);
    var libMine = S;
    if (!validLibraryUrl(url)) { setStatus("That library link is not an https .excalidrawlib file, so it wasn't added."); return Promise.resolve(false); }
    var api = rawApi();
    if (!api || !api.updateLibrary) { pendingLibUrl = url; return Promise.resolve(false); }
    S.importingLib = true; setStatus("Adding library\u2026");
    var token = pendingLibToken; pendingLibToken = null;
    return api.updateLibrary({
      libraryItems: fetch(url, { credentials: "omit" }).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.blob(); // bundle parses/validates the .excalidrawlib itself
      }),
      merge: true, openLibraryMenu: true, defaultStatus: "published",
      // same-tab return carries the component id as token: no prompt,
      // exactly like excalidraw.com; a pasted link prompts (anti-CSRF)
      prompt: !(token && api.id && token === api.id)
    }).then(function (items) {
      libMine.importingLib = false;
      if (S !== libMine) return true; // route left: never paint/save stale
      if (Array.isArray(items)) { S.library = items; saveNow(); }
      setStatus("Library added \u2014 tap an item in the library panel to place it.");
      paintChats();
      return true;
    }).catch(function (err) {
      libMine.importingLib = false;
      if (S !== libMine) return false;
      setStatus(err && err.name === "AbortError" ? "Library add cancelled."
        : "Could not add that library (" + err.message + "). Try Browse libraries again.");
      return false;
    });
  }
  function syncLibrary() { // capture manual add/remove/load (onLibraryChange is dropped by wrapper)
    var api = rawApi(), mine = S;
    if (!api || !api.updateLibrary || S.importingLib) return;
    api.updateLibrary({ libraryItems: function (curr) { return curr; } })
      .then(function (items) {
        if (S === mine && Array.isArray(items)) { S.library = items; save(); }
      }, function () {});
  }
  function takePendingLibrary() {
    var url = pendingLibUrl || parseAddLibrary(location.href);
    if (!url) return;
    pendingLibUrl = null;
    try { history.replaceState(null, "", location.pathname + location.search + "#/board"); } catch (e) { /* noop */ }
    importLibrary(url);
  }
  // Fresh return from libraries.excalidraw.com may land with the
  // addLibrary hash instead of #/board: stash it and route to the board.
  (function () {
    var u = parseAddLibrary(location.href);
    if (!u) return;
    pendingLibUrl = u;
    try { history.replaceState(null, "", location.pathname + location.search + "#/board"); } catch (e) { /* noop */ }
  })();

  // ---- step player -------------------------------------------------------
  function setStatus(t) {
    if (!S) return;
    t = stripMarkers(t || "");
    var n = S.el.querySelector(".bd-status"); if (n) n.textContent = t || "";
    var note = S.el.querySelector(".bd-sheet__note");
    if (note) { note.textContent = t || ""; note.hidden = !t; }
    if (t) blog("status", t);
  }

  // ---- dashboard panel (left rail on desktop, bottom sheet on phones) ---
  function setPanel(open) {
    if (!S) return;
    if (open) { // Phone fix: library/find sidebar (z93) covered the Assist
      // sheet (z92), so after "open the library" the composer was
      // unclickable and Assist looked dead. Opening Assist closes it.
      try { var _api = rawApi(); if (_api) _api.updateScene({ appState:
        { openSidebar: null, openMenu: null, openDialog: null } }); } catch (e) {}
    }
    if(!open){setPacePop(false,false);S.packpop=false;}S.panel = !!open; if(!open) { S.controls=false; S.modelpop=false; setBoardEffortOpen(false,false); paintPanel(); }
    if (S.panel && innerWidth < 1200) { S.chatsOpen = false; if (S.controls) { S.controls = false; paintPanel(); } } // phone drawers start closed, chat full-screen
    if (S.panel) paintChats();
    S.el.querySelector(".bd").classList.toggle("is-sheet", S.panel);
    var t = S.el.querySelector('[data-bd="panel"]');
    if (t) t.setAttribute("aria-expanded", String(S.panel));
    var panel = S.el.querySelector(".bd-chat");
    if (panel) {
      panel.setAttribute("aria-hidden", String(!S.panel));
      panel.classList.toggle("is-mini", !!S.sheetMini);
    }
    paintPlayer(); // teacher/answer bar yields to the open panel
    var miniBtn = S.el.querySelector('[data-bd="sheet-mini"]');
    if (miniBtn) {
      miniBtn.setAttribute("aria-expanded", String(!S.sheetMini));
      miniBtn.title = S.sheetMini ? "Expand Assist panel" : "Minimise Assist panel (board stays visible)";
      miniBtn.setAttribute("aria-label", miniBtn.title);
    }
  }
  function compactIcon(id) {
    var p={pace:'M4 17a8 8 0 1 1 16 0M7 17h10M12 15l4-5',sidebar:'M3 4h18v16H3zM9 4v16',teach:'M3 4h18v13H3zM8 21h8M12 17v4M7 9h10M7 12h6',deep:'m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5',quiz:'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18M9 9a3 3 0 1 1 4 3l-1 1v1M12 17h.01',check:'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18m-4-9 3 3 5-6',board:'M3 4h18v16H3zM7 8h4v4H7zM13 10h4M7 16h10',tech:'m8 6-5 6 5 6m8-12 5 6-5 6M14 4l-4 16',hld:'M9 3h6v5H9zM2 16h6v5H2zM16 16h6v5h-6zM12 8v4M5 16v-4h14v4',lab:'M9 3h6m-5 0v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M8 15h8',auto:'m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z'};
    return '<svg class="kiro-composer-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+(p[id]||p.auto)+'"/></svg>';
  }
  function packGlyph(id){ return compactIcon(/board/.test(id)?"board":/quiz/.test(id)?"quiz":/hld|design/.test(id)?"hld":/lab|devops/.test(id)?"lab":/core|tech|dsa|code/.test(id)?"tech":"auto");}
  function paceName(p){return p===4400?"Slow":p===1500?"Fast":"Normal";}
  function setPacePop(open,focus){if(!S||!S.el)return;var m=S.el.querySelector("#bdPaceMenu"),b=S.el.querySelector("#bdPaceBtn");if(!m||!b)return;S.pacepop=!!open;m.hidden=!open;b.setAttribute("aria-expanded",String(!!open));if(focus){var t=open?m.querySelector('[aria-pressed="true"]')||m.querySelector("button"):b;if(t)t.focus();}}
  function paceKey(e){var t=e.target,w=t&&t.closest&&t.closest(".bd-pace-chip");if(!w)return false;if(e.key==="Escape"&&S.pacepop){e.preventDefault();e.stopPropagation();setPacePop(false,true);return true;}if(t.id==="bdPaceBtn"&&["ArrowDown","ArrowUp"].includes(e.key)){e.preventDefault();setPacePop(true,true);return true;}var m=w.querySelector("#bdPaceMenu");if(!m||m.hidden)return false;var o=Array.from(m.querySelectorAll("button")),i=effortKeyIndex(e.key,o.indexOf(t),o.length);if(i>=0){e.preventDefault();o[i].focus();return true;}return false;}
  function paintPanel() {
    if (!S) return;
    var chat = S.el.querySelector(".bd-chat");
    if (chat) chat.classList.toggle("is-controls", !!S.controls);
    var opts = S.el.querySelector(".bd-opts");
    if (opts) { opts.classList.toggle("memory-only",!!S.memoryOnly);opts.setAttribute("aria-hidden", String(!S.controls)); opts.inert = !S.controls; opts.hidden = !S.controls; }
    S.el.querySelectorAll('[data-bd="controls"]').forEach(function (ct) {
      ct.setAttribute("aria-expanded", String(!!S.controls));
      ct.classList.toggle("is-on", !!S.controls);
    });
    paintSlash(); paintApp(); paintComposer();
    S.el.querySelectorAll("[data-bd-mode]").forEach(function (b) {
      var on = b.getAttribute("data-bd-mode") === S.mode;
      b.classList.toggle("is-on", on); b.setAttribute("aria-pressed", String(on));
    });
    S.el.querySelectorAll('[data-bd="deepmode"]').forEach(function (b) {
      b.setAttribute("aria-pressed", String(S.deep));
    });
    var pb=S.el.querySelector("#bdPaceBtn");if(pb){pb.title="Pace: "+paceName(S.pace);pb.setAttribute("aria-label",pb.title);}
    S.el.querySelectorAll("[data-bd-pace]").forEach(function (b) {
      var on = +b.getAttribute("data-bd-pace") === S.pace;
      b.classList.toggle("is-on", on); b.setAttribute("aria-pressed", String(on));
    });
  }
  function setMode(id) {
    if (id === "quiz") {
      S.mode = "quiz"; S.deep = false; S.slash = "quiz";
      var P = packs(); if (P) P.setOverride("board", "quiz-check");
      paintPanel(); paintPack();
      setStatus("Quiz pack on: ask \u201cQuiz me on this\u201d \u2014 tap an option, answers stay hidden until you pick.");
      return;
    }
    if (id === "check") { checkBoard(); return; }
    S.mode = id; S.deep = id === "deep"; S.slash = id === "deep" ? "deep" : "";
    var P3 = packs(); if (P3 && P3.override("board") === "quiz-check") P3.setOverride("board", null);
    paintPanel(); paintPack();
    setStatus(S.deep ? "Deep mode: smaller steps, diagrams one by one."
                     : "Teach mode: draw and explain, step by step.");
  }
  function sheetExtrasHTML() { return ""; }

  // ---- teacher apps (worker K): Knowledge / Critique / Deep / Agent ----
  // Same four apps as the Assist panel, board-native: Knowledge reuses
  // SL.assist.knowledge (course RAG passages ride the board ask as
  // body.lesson, citations guarded to the passages sent), Critique reads
  // the real scene summary and annotates with highlight pulses (never
  // replaces the student's drawing), Deep is the existing deep mode +
  // research plan, Agent shows plan/tools/live steps. Existing tutor
  // contracts only; no backend change. No task-runner, no terminal app.
  var APPS = []; // Know/Critique/Deep archived
  function appBtns(cls) {
    return APPS.map(function (a) {
      return '<button type="button" class="' + cls + '" data-bd-app="' + a.id + '" title="' + E(a.title) +
        '" aria-label="' + E(a.title) + '" aria-pressed="false">' + ico(a.icon) + "<span>" + a.label + "</span></button>";
    }).join("");
  }
  function stepStart(plan) { S.steps = [{ t: plan, s: "run" }, { t: "Draw + explain", s: "todo" }]; }
  function stepNote(t) {
    if (!t || !S.steps || !S.steps.length) return;
    if (S.steps.some(function (x) { return x.t === t; })) return;
    S.steps.forEach(function (x) { if (x.s === "run") x.s = "done"; });
    S.steps.splice(Math.max(0, S.steps.length - 1), 0, { t: t, s: "run" });
    if (S.steps.length > 9) S.steps.splice(1, S.steps.length - 9);
  }
  function stepEnd(bad) {
    if (bad) holdComposerQueue();
    (S.steps || []).forEach(function (x) { if (x.s === "run" || x.s === "todo") x.s = bad ? "err" : "done"; });
  }
  function setApp(id) {
    if (!S) return;
    S.app = S.app === id ? null : id;
    S.appNote = ""; S.controls = false;
    if (S.app && innerWidth < 1200) S.chatsOpen = false;
    if (S.app === "critique") refreshCritSnap();
    if (S.app === "deep" && !S.deepTopic)
      S.deepTopic = lastBoardQ().replace(/^\/(quiz|eli5|deep|exam)\b[ \t:,-]?[ \t]*/i, "");
    paintPanel(); paintChats(); paintApp();
    var inp = S.el.querySelector(S.app === "knowledge" ? "#bdKq" : S.app === "deep" ? "#bdDeepIn" : null);
    if (inp && innerWidth >= 700) inp.focus();
  }
  function boardStateText() { // compact ACTUAL scene summary, synchronous
    try {
      var els = sceneElementsAll();
      if (!els) return ""; // unreadable/empty board: never a stale skeleton
      var sess = S.teacherSession;
      return (window.SLBoardDSL.summarizeScene({ elements: els }, {
        teacherIds: teacherIds(),
        appState: S.api && S.api.getAppState ? S.api.getAppState() : null,
        region: sess ? sess.region : null,
        question: sess && sess.pendingCheck
          ? { id: sess.pendingCheck.id,
              elementId: sess.pendingCheck.visibleElementId,
              text: sess.pendingCheck.question } : null }) || "").slice(0, 1400);
    } catch (e) { return ""; }
  }
  function sceneSummary() {
    // Actual live scene only: an empty board summarizes empty even when a
    // stale lesson skeleton is still in memory.
    return Promise.resolve(boardStateText());
  }
  function refreshCritSnap() {
    S.critSnap = null; paintApp();
    var critGen = captureGen();
    sceneSummary().then(function (sum) {
      if (!genCurrent(critGen)) return;
      S.critSnap = sum;
      if (S.app === "critique") paintApp();
    });
  }
  function labelledBoxes() { // student's own boxes, for annotation pulses
    return sceneElements().filter(function (e) {
      return (e.type === "rectangle" || e.type === "diamond" || e.type === "ellipse") &&
        !(e.customData && (e.customData.slPulse || e.customData.slSticky));
    }).slice(0, 3);
  }
  function annotateBoard() {
    var boxes = labelledBoxes();
    if (!boxes.length) { S.appNote = "Draw a few boxes first, then I can point at them."; paintApp(); return; }
    // N5: never auto-close the user's chosen panel to show a highlight.
    pulse(boxes.map(function (e) { return e.id; }), "highlight");
    fitCamera(boxes.map(function (e) { return e.id; }), {});
    setStatus("Highlighting the main parts of your diagram.");
  }
  var CRIT_FOCUS = [["all", "Everything"], ["correct", "Correctness"], ["missing", "Missing parts"],
    ["simple", "Simpler"], ["trade", "Trade-offs"]];
  function critiqueBoard() {
    var critGen = captureGen();
    sceneSummary().then(function (sum) {
      if (!genCurrent(critGen) || S.busy) return;
      if (!sum && !S.agenda && !S.summary) {
        S.appNote = "Your board is empty. Draw your design first, then critique it."; paintApp(); return;
      }
      var focus = { all: "correctness, missing parts, and simplicity",
        correct: "correctness: every wrong arrow or label, with a counterexample",
        missing: "missing boxes, arrows, edge and failure cases",
        simple: "simplicity: what can merge or go without losing the idea",
        trade: "trade-offs: what each part gains, costs, and when it breaks" }[S.critFocus || "all"];
      S.app = null; paintApp();
      // textOnly + adversarial: critique must never replace the drawing
      // or merely restate/endorse it (WhatsApp test fault 5).
      ask(critiquePrompt("Critique my design on this board, focus: " + focus + ".", sum),
        "design-critique, adversarial. Reply in text only, no [[draw]] block; " +
        "the site will highlight the parts on the student's own board.",
        { textOnly: true, annotate: true, critique: true, critiqueReady: true,
          displayQ: "Critique my design on this board" });
    });
  }
  function searchKnowledgeBoard(q) {
    q = String(q || "").trim(); S.kq = q;
    if (!q) { S.appNote = "Type a topic first, then Search."; paintApp(); return; }
    var K = window.SL && SL.assist && SL.assist.knowledge;
    if (!K) { S.appNote = "Course search is not loaded here yet."; paintApp(); return; }
    S.kbusy = true; S.appNote = ""; paintApp();
    var kGen = captureGen();
    K.search(q).then(function (rows) {
      if (!genCurrent(kGen)) return;
      S.kres = rows; S.kbusy = false;
      if (!rows.length) S.appNote = "Nothing in the course matches \u201c" + q + "\u201d.";
      if (S.app === "knowledge") paintApp();
    }).catch(function () { if (genCurrent(kGen)) { S.kbusy = false; S.appNote = "Course search did not load. Try again."; paintApp(); } });
  }
  function askKnowledgeBoard(q, deep) {
    q = String(q || "").trim();
    if (!q || S.busy) return;
    var K = window.SL && SL.assist && SL.assist.knowledge;
    if (!K || !K.lookup) { S.appNote = "Course lookup is not loaded here yet."; paintApp(); return; }
    S.app = null; paintApp(); setPanel(true);
    setStatus("Reading the course\u2026");
    stepStart(deep ? "Plan: research the course, then teach deep" : "Plan: course passages, then draw with citations");
    var kGen = captureGen();
    K.lookup(q).then(function (r) {
      if (!genCurrent(kGen) || S.busy) return;
      if (deep) { S.deep = true; S.mode = "deep"; S.slash = "deep"; paintPanel(); }
      if (!r) { // nothing in the course: teach anyway, web lookup is the model's tool
        ask(q, "knowledge: nothing matched in the course; use [[web: " + q + "]] if you need facts, then draw it step by step.", { notCheckAnswer: true });
        return;
      }
      ask(q, "knowledge: teach from the course passages sent with this turn and cite them as [P1], [P2] in your words. Draw it step by step on the board.", { notCheckAnswer: true, lesson: r.lesson, citePs: r.ps });
    }).catch(function () { if (genCurrent(kGen)) setStatus("Course lookup failed \u2014 ask in the chat instead."); });
  }
  function appHead(a) {
    return '<div class="bd-app__head">' + ico(a.icon) + "<b>" + E(a.title.split(":")[0]) + "</b>" +
      '<button type="button" class="bd-app__back" data-bd-appact="close" aria-label="Back to the chat" title="Back to the chat">' +
      ico("x") + "</button></div>" +
      (S.appNote ? '<p class="bd-app__note" role="status">' + E(S.appNote) + "</p>" : "");
  }
  function knowledgeHTML(a) {
    var P = packs(), act = P ? P.active("board", lastBoardQ()) : null, ov = P ? P.override("board") : null;
    var rows = (S.kres || []).map(function (r, i) {
      return '<li class="bd-app__row"><span><b>' + E(r.title) + "</b><small>" +
        E([r.course, r.path].filter(Boolean).join(" \u00b7 ")) + '</small></span>' +
        '<button type="button" class="bd-chip" data-bd-appact="kopen" data-i="' + i + '">Open</button></li>';
    }).join("");
    var packRows = P ? P.forSurface("board").map(function (pk) {
      var on = ov === pk.id;
      return '<li class="bd-app__row"><span><b>' + E(pk.label) +
        (pk.id === "hld" ? ' <small class="bd-app__tag">knowledge</small>' : "") +
        "</b><small>" + E(pk.sub) + '</small></span>' +
        '<button type="button" class="bd-chip' + (on ? " is-on" : "") + '" data-bd-appact="apppack" data-id="' + E(pk.id) +
        '" aria-pressed="' + on + '">' + (on ? "On" : "Use") + "</button></li>";
    }).join("") : "";
    return appHead(a) +
      '<p class="bd-app__sub">Search your course, open a lesson, or ask and I draw it from lesson passages, cited [P1]\u2026</p>' +
      '<div class="bd-app__form"><label class="sr-only" for="bdKq">Search the course</label>' +
      '<input id="bdKq" type="search" placeholder="e.g. load balancer" value="' + E(S.kq || "") + '" autocomplete="off">' +
      '<button type="button" class="bd-chip" data-bd-appact="ksearch"' + (S.kbusy ? " disabled" : "") + ">" +
      (S.kbusy ? "Searching\u2026" : "Search") + "</button></div>" +
      (rows ? '<ul class="bd-app__list">' + rows + "</ul>"
            : '<p class="bd-app__empty">' + (S.kres ? "No lessons found for that search." : "Lessons you find will show here.") + "</p>") +
      '<button type="button" class="bd-chip bd-app__go" data-bd-appact="kask"' + (S.busy ? " disabled" : "") +
      ">Ask + draw with citations</button>" +
      '<p class="bd-app__lbl">Packs for the board' + (act ? " \u00b7 now " + E((P.byId(act.id) || {}).label || act.id) + (ov ? " (manual)" : " (auto)") : "") + "</p>" +
      (packRows ? '<ul class="bd-app__list">' + packRows + "</ul>" : "") +
      (ov ? '<button type="button" class="bd-chip" data-bd-appact="apppack" data-id="">Back to Auto pack</button>' : "");
  }
  function critiqueHTML(a) {
    var sum = S.critSnap;
    return appHead(a) +
      '<p class="bd-app__sub">I read your actual diagram and review it: strengths, issues, one next fix. Your drawing stays untouched; I highlight the parts I mean.</p>' +
      '<div class="bd-app__snap"><b>On your board now</b><p>' +
      E(sum == null ? "Reading the board\u2026" : sum || "Nothing yet. Draw your design first, then critique it.") + "</p></div>" +
      '<p class="bd-app__lbl">Focus</p><div class="bd-app__chips" role="group" aria-label="Critique focus">' +
      CRIT_FOCUS.map(function (x) {
        var on = (S.critFocus || "all") === x[0];
        return '<button type="button" class="bd-chip' + (on ? " is-on" : "") + '" data-bd-appact="critfocus" data-id="' + x[0] +
          '" aria-pressed="' + on + '">' + x[1] + "</button>";
      }).join("") + "</div>" +
      '<div class="bd-app__acts"><button type="button" class="bd-chip" data-bd-appact="critrefresh">Re-read board</button>' +
      '<button type="button" class="bd-chip" data-bd-appact="annotate">Highlight parts</button>' +
      '<button type="button" class="bd-chip bd-app__go" data-bd-appact="critrun"' +
      (S.busy || !sum ? " disabled" : "") + ">Critique it</button></div>";
  }
  function deepHTML(a) {
    var plan = ["Objectives + the common misconception", "Course research first, cited [P1]\u2026",
      "Small diagrams one by one, narration each step", "Recap frame, then one Check question"];
    return appHead(a) +
      '<p class="bd-app__sub">Deep research mode: plan first, research the course, then draw it in small steps.</p>' +
      '<div class="bd-app__form"><label class="sr-only" for="bdDeepIn">Topic</label>' +
      '<input id="bdDeepIn" type="text" placeholder="Topic to go deep on" value="' + E(S.deepTopic || "") + '" autocomplete="off"></div>' +
      '<ol class="bd-app__plan">' + plan.map(function (t, i) {
        return "<li><span>" + (i + 1) + "</span>" + E(t) + "</li>";
      }).join("") + "</ol>" +
      '<div class="bd-app__acts"><button type="button" class="bd-chip bd-app__go" data-bd-appact="deepresearch"' +
      (S.busy ? " disabled" : "") + ">Research + teach deep</button>" +
      '<button type="button" class="bd-chip" data-bd-appact="deeplesson"' + (S.busy ? " disabled" : "") + ">Deep lesson</button>" +
      '<button type="button" class="bd-chip" data-bd-appact="deepquiz"' + (S.busy ? " disabled" : "") + ">Quiz me after</button></div>";
  }
  function agentHTML(a) {
    var P = packs(), act = P ? P.active("board", lastBoardQ()) : null;
    var pick = boardPick(), M = memApi(), mem = memoryLines(lastBoardQ());
    var tools = ["Draw diagram", "Highlight / laser", "Zoom to part", "Board summary",
      "Course lesson lookup", "Web lookup", "Quiz check"];
    var steps = (S.steps && S.steps.length ? S.steps
      : [{ t: "No turn yet \u2014 ask something and the plan shows here.", s: "todo" }]).map(function (x) {
        return '<li class="is-' + x.s + '"><span aria-hidden="true"></span>' + E(x.t) +
          "<small>" + (x.s === "run" ? "working" : x.s === "done" ? "done" : x.s === "err" ? "stopped" : "waiting") + "</small></li>";
      }).join("");
    return appHead(a) +
      '<p class="bd-app__sub">AI Assist on the board \u00b7 ' + (S.busy ? "working now" : "idle") +
      (S.left != null ? " \u00b7 " + S.left + " answers left today" : "") + "</p>" +
      '<dl class="bd-app__facts">' +
      "<div><dt>Pack</dt><dd>" + E(act ? ((P.byId(act.id) || {}).label || act.id) + " (" + act.src + ")" : "Auto") + "</dd></div>" +
      "<div><dt>Mode</dt><dd>" + E(S.mode) + (S.slash ? " \u00b7 /" + E(S.slash) : "") + " \u00b7 " + (S.deep ? "deep" : "quick") + "</dd></div>" +
      "<div><dt>Model</dt><dd>" + E(pick && pick.model ? pick.model : "Auto") + "</dd></div>" +
      "<div><dt>Memory</dt><dd>" + (M && M.off() ? "paused" : mem.length + " note" + (mem.length === 1 ? "" : "s") + " for this topic") + "</dd></div></dl>" +
      '<p class="bd-app__lbl">Tools I can call here</p><div class="bd-app__chips">' +
      tools.map(function (t) { return '<span class="bd-app__tool">' + E(t) + "</span>"; }).join("") + "</div>" +
      '<p class="bd-app__lbl">Plan + status</p><ol class="bd-app__steps">' + steps + "</ol>" +
      (S.busy ? '<button type="button" class="bd-chip" data-bd-appact="appstop">Stop this turn</button>' : "");
  }
  function paintApp() { return; // archived

    if (!S || !S.el) return;
    var box = S.el.querySelector(".bd-app");
    S.el.querySelectorAll("[data-bd-app]").forEach(function (btn) {
      var on = btn.getAttribute("data-bd-app") === S.app;
      btn.classList.toggle("is-on", on); btn.setAttribute("aria-pressed", String(on));
    });
    if (!box) return;
    var chat = S.el.querySelector(".bd-chat");
    if(chat){chat.classList.toggle("is-app",!!S.app&&S.app!=="agent");chat.classList.toggle("is-agent-pop",S.app==="agent");}
    box.hidden = !S.app;
    if (!S.app) { box.innerHTML = ""; return; }
    var a = APPS.filter(function (x) { return x.id === S.app; })[0] || APPS[0];
    box.innerHTML = a.id === "knowledge" ? knowledgeHTML(a) : a.id === "critique" ? critiqueHTML(a)
      : a.id === "deep" ? deepHTML(a) : agentHTML(a);
    if (box.dataset.app !== a.id) { box.dataset.app = a.id; box.scrollTop = 0; }
  }

  // ---- agenda runtime: outline card + deterministic chapter loop -------
  function agendaDoneCount(a) {
    return a ? a.items.filter(function (it) { return it.status === "done"; }).length : 0;
  }
  function agendaContextText(idx) {
    if (!S.agenda) return "";
    var a = S.agenda;
    return "Long-topic agenda for " + a.topic + ": " + a.items.map(function (it, i) {
      return (i + 1) + ". " + it.label + " [" + it.status + "]";
    }).join("; ") + ". This stays inside that lesson and scale" +
      (typeof idx === "number" && a.items[idx]
        ? "; it connects to chapter " + (idx + 1) + " (" + a.items[idx].label + ")" : "") +
      ". Do not restart the whole topic and do not forget earlier chapters.";
  }
  function agendaMatchIndex(q) { // "sharding simpler" -> the sharding chapter
    if (!S.agenda) return null;
    var words = String(q || "").toLowerCase().split(/[^a-z0-9]+/)
      .filter(function (w) { return w.length > 3; });
    var best = null, bestScore = 0;
    S.agenda.items.forEach(function (it, i) {
      var label = it.label.toLowerCase(), score = 0;
      words.forEach(function (w) {
        if (label.indexOf(w) >= 0 || label.indexOf(w.replace(/ing$/, "")) >= 0) score++;
      });
      if (score > bestScore) { bestScore = score; best = i; }
    });
    return bestScore ? best : null;
  }
  // ---- auto-retry + auto-continue scheduler (fix-long2 B) -------------
  // Pause = hold auto-continue/playback, resumable. Stop = stop THIS
  // turn (abort ask / cancel retry / stop playback), chapters stay
  // resumable via Resume. Neither is a dead end; only the single bounded
  // retry (max ONE repair/retry, no credit-burning loop) or a
  // non-transient error needs Resume.
  var RETRY_MAX = 1;
  function retryDelays() {
    var t = window.__BD_RETRY_MS; // test hook, like __BD_TIMEOUTS
    return Array.isArray(t) && t.length ? t : [1500];
  }
  function transientFailure(j, kind) {
    if (kind === "incomplete" || kind === "empty") return true;
    if (!j) return true;
    var e = String(j.error || "");
    if (e === "aborted" || /credits|limit|not-configured/i.test(e)) return false;
    if (j._status === 401 || j._status === 403 || j._status === 413 ||
        j._status === 429) return false; // auth/quota/size: retry cannot help
    if (e === "timeout" || e === "empty" || e === "network") return true;
    if (j._status === 0 || j._status === 408 || j._status === 425 ||
        j._status >= 500) return true;
    return kind === "salvage";
  }
  function cancelRetry() {
    if (S && S.retry) { clearTimeout(S.retry.timer); S.retry = null; }
  }
  function cancelContinue() {
    if (!S) return;
    clearTimeout(S.contTimer); S.contTimer = 0; S.contToken++; S._contFire = null;
  }
  // Schedule the next chapter exactly once; visibility-aware: a timer
  // that comes due while hidden fires on return, never stalls for Resume.
  function scheduleContinue(next, delay) {
    if (!S || !S.agenda || typeof next !== "number") return;
    cancelContinue(); // exactly once: any older continue timer dies here
    var mine = S, token = S.contToken, rechecks = 0;
    var fire = function () {
      if (S !== mine || token !== S.contToken || !S.agenda) return;
      if (document.hidden) { S.contTimer = setTimeout(fire, 600); return; }
      var run = S.agendaRun;
      if (S.agenda.awaitingCheck != null || S.agenda.conceptWait != null ||
          S.agenda.stoppedAt) return; // waiting: no internal continue
      if (S.teacherSession &&
          ["waiting_answer", "paused", "stopped"].indexOf(S.teacherSession.phase) >= 0 &&
          S.teacherSession.pendingCheck) return;
      if (!run || !run.active || run.paused || run.pendingNext !== next) return;
      if (S.busy) { // a follow-up slipped in: wait, never lose the chapter
        if (++rechecks <= 50) S.contTimer = setTimeout(fire, 1200);
        return;
      }
      // A completed chapter is never re-sent: advance to first not-done.
      var target = S.agenda.items[next] &&
        S.agenda.items[next].status !== "done" ? next
        : agendaNextIndex(S.agenda.items);
      if (target < 0) { chapterSuccess({ chapter: S.agenda.items.length - 1,
        _chapterDone: false }, false); return; }
      run.pendingNext = target;
      askChapter(target);
    };
    S._contFire = fire;
    S.contTimer = setTimeout(fire, delay == null ? 900 : delay);
  }
  function scheduleChapterRetry(ctx, j, kind) {
    if (!S.agenda || !ctx || typeof ctx.chapter !== "number" || S.stopAsk) return false;
    if (ctx.repaired || ctx._repairUsed) return false; // repair already spent: no second loop
    if (!S.agenda.items[ctx.chapter] ||
        S.agenda.items[ctx.chapter].status === "done") return false; // never repeat
    if (S.agenda.stoppedAt && S.agenda.stopAfter &&
        ctx.chapter >= S.agenda.stopAfter) return false; // stop gate wins
    if (S.retry && S.retry.chapter === ctx.chapter) return true; // exactly once
    if (S.agendaRun && S.agendaRun.paused) return false; // Pause holds retries too
    var attempt = (ctx.retryAttempt || 0) + 1;
    if (attempt > RETRY_MAX || !transientFailure(j, kind)) return false;
    var delays = retryDelays();
    var delay = delays[Math.min(attempt - 1, delays.length - 1)];
    var mine = S, chapter = ctx.chapter;
    cancelContinue();
    S.busy = true; // turn still live: composer/chat-switch guards hold
    S.agenda.phase = "teaching";
    S.agendaRun = { active: true, paused: false, error: false, pendingNext: null,
                    waiting: true, retryAttempt: attempt };
    // Silent recovery: the student sees one steady "still working"
    // line, never a stream of retry toasts/counts. Pause/Stop in the
    // outline still cancel it; only exhausted retries ask for Resume.
    ctx.live.busy = true; ctx.live.err = false; ctx.live.retry = false;
    ctx.live.t = "Still working on chapter " + (chapter + 1) + "\u2026";
    if (attempt === 1)
      setStatus("Chapter " + (chapter + 1) + " is taking a little longer \u2014 still working\u2026");
    var fire = function () {
      if (S !== mine || !S.retry || S.retry.chapter !== chapter) return;
      if (document.hidden) { S.retry.timer = setTimeout(fire, 600); return; }
      S.retry = null; S.busy = false;
      if (!askChapter(chapter, { retryAttempt: attempt })) {
        // busy race (another turn slipped in): one short re-check, bounded
        S.busy = true;
        S.retry = { chapter: chapter, attempt: attempt, fire: fire,
                    due: Date.now() + 800,
                    timer: setTimeout(fire, 800), rechecks: (ctx._rechecks || 0) + 1 };
        if (S.retry.rechecks > 5) { cancelRetry(); S.busy = false; chapterPause(ctx); }
      }
    };
    S.retry = { chapter: chapter, attempt: attempt, fire: fire,
                due: Date.now() + delay, timer: setTimeout(fire, delay) };
    paintMsgs(); paintAgenda(); paintPlayer(); save();
    return true;
  }
  // ---- check-pause + stop-at-N + title sync (fix-long3 B) -------------
  function displayChapterIdx() { // chapter on board/in chat/outline head
    var a = S.agenda; if (!a) return null;
    if (typeof S.boardChapter === "number" && a.items[S.boardChapter])
      return S.boardChapter;
    if (a.chapter && a.items[a.chapter.index]) return a.chapter.index;
    return agendaIndexOf(a.items);
  }
  function chapterLabel(i) {
    return S.agenda && S.agenda.items[i] ? S.agenda.items[i].label : "";
  }
  function retitleDSL(dsl, label) { // board title == agenda label, exactly
    var t = String(dsl || ""), lab = stripMarkers(label).replace(/\s+/g, " ").trim();
    if (!lab) return t;
    return /^\s*title\s*:.*$/m.test(t)
      ? t.replace(/^\s*title\s*:.*$/m, "title: " + lab)
      : "title: " + lab + "\n" + t;
  }
  function syncRestoredTitle() { // old save: board/chat/outline mismatch
    if (!S || !S.agenda || typeof S.boardChapter !== "number" || !S.dsl) return;
    var lab = chapterLabel(S.boardChapter); if (!lab) return;
    if (lessonTitle(S.dsl, "") !== lab) S.dsl = retitleDSL(S.dsl, lab);
    S.agenda.chapter = { index: S.boardChapter,
      id: S.agenda.items[S.boardChapter].id, label: lab };
  }
  function extractCheck(text) { // the LAST Check: is this chapter's own
    var t = stripMarkers(text || ""), m = null, re = /\bCheck\s*:\s*([^\n]+)/gi, hit;
    while ((hit = re.exec(t))) m = hit;
    return m ? m[1].trim().slice(0, 300) : "";
  }
  function genericCheckQ(i) { // tied to the chapter, never a stale question
    var lab = S.agenda && S.agenda.items[i] ? S.agenda.items[i].label : "";
    return lab ? "Can you explain " + lab + " back in one line?"
               : "Can you explain the main idea back in your own words?";
  }
  function checkQFor(i) { // stored question only if it belongs to chapter i
    var a = S.agenda;
    return a && a.checkChapter === i && a.checkQ ? a.checkQ : genericCheckQ(i);
  }
  function chapterCheckQ(prose, lessons, i) { // this reply's own Check
    var q = extractCheck(prose || "");
    if (!q) (lessons || []).forEach(function (l) {
      (l.compiled.steps || []).forEach(function (st) {
        var c = extractCheck(st.narration || ""); if (c) q = c;
      });
    });
    return q || genericCheckQ(i);
  }
  function stoppedCopy(a) { // one friendly paused message, everywhere
    var done = agendaDoneCount(a), n = a.items.length;
    var next = agendaNextIndex(a.items);
    return "Paused here after chapter " + a.stopAfter + " \u2014 " + done +
      " of " + n + " done, nothing lost." +
      (next >= 0 ? " Chapter " + (next + 1) + " (" + a.items[next].label +
        ") is next when you tap Resume beyond chapter " + a.stopAfter + "." : "");
  }
  function clearCheckGate(a) { a.awaitingCheck = null; a.checkChapter = null; a.checkQ = ""; }
  function clearConceptGate(a) { a.conceptWait = null; }
  function gateRun(next) {
    var a = S.agenda;
    S.agendaRun = { active: false, paused: true, error: false,
      pendingNext: next, waiting: false,
      awaitingCheck: a.awaitingCheck != null, stoppedAt: !!a.stoppedAt,
      retryAttempt: 0 };
  }
  function setCheckWait(on) {
    S.checkWait = !!on; save();
    var a = S.agenda;
    if (a && !on && a.awaitingCheck != null && !a.stoppedAt) {
      var next = a.awaitingCheck + 1;
      if (!a.items[next] || a.items[next].status === "done")
        next = agendaNextIndex(a.items);
      clearCheckGate(a);
      if (next < 0) { a.phase = "done"; gateRun(null); paintAgenda(); paintPlayer(); save(); return; }
      if (S.playing || S.busy) { // finishLesson continues after playback
        a.phase = "teaching";
        S.agendaRun = { active: true, paused: false, error: false,
          pendingNext: next, waiting: true, retryAttempt: 0 };
        setStatus("Auto-continue on: chapter " + (next + 1) +
          " follows this one. Switch back any time in the outline.");
      } else { paintAgenda(); paintPlayer(); askChapter(next); return; }
    } else if (a && on && a.awaitingCheck == null && !a.stoppedAt &&
               S.agendaRun && S.agendaRun.active && !S.agendaRun.paused &&
               S.agendaRun.pendingNext != null && !S.busy &&
               a.items[S.agendaRun.pendingNext - 1] &&
               a.items[S.agendaRun.pendingNext - 1].status === "done" &&
               a.items[S.agendaRun.pendingNext] &&
               a.items[S.agendaRun.pendingNext].status !== "done") {
      cancelContinue(); // hold the pending auto-continue at the Check
      a.awaitingCheck = S.agendaRun.pendingNext - 1;
      if (a.checkChapter !== a.awaitingCheck) { // never a stale question
        a.checkChapter = a.awaitingCheck; a.checkQ = "";
      }
      a.checkQ = checkQFor(a.awaitingCheck); a.phase = "paused";
      gateRun(S.agendaRun.pendingNext);
      setStatus("Paused at the Check. Answer in chat, Continue, or Skip check.");
    } else {
      setStatus(on ? "Wait for my answer on: chapters pause at each Check."
                   : "Auto-continue on: chapters follow without waiting.");
    }
    paintAgenda(); paintPlayer();
  }
  function continueCheck(skip) {
    var a = S.agenda; if (!a || S.busy) return;
    // Explicit Continue/Skip is the ONLY non-correct way past a Check:
    // record the typed 'skipped' grade, then advance exactly once.
    var CA = agentCore();
    if (S.teacherSession && S.teacherSession.pendingCheck && CA && CA.applyCheckGrade) {
      var appliedSkip = CA.applyCheckGrade(S.teacherSession, null,
        { explicitSkip: true, continuing: true });
      if (appliedSkip.session) S.teacherSession = appliedSkip.session;
    }
    if (a.conceptWait != null && a.awaitingCheck == null && !a.stoppedAt) {
      var ch = a.conceptWait;
      a.conceptIndex = S.teacherSession
        ? S.teacherSession.conceptIndex : (a.conceptIndex || 0) + 1;
      clearConceptGate(a); clearCheckGate(a); cancelContinue();
      syncTeacherSession({ phase: "running", pendingCheck: null,
        conceptIndex: a.conceptIndex });
      askChapter(ch);
      return;
    }
    var next = a.awaitingCheck != null ? a.awaitingCheck + 1
      : agendaNextIndex(a.items);
    if (!a.items[next] || a.items[next].status === "done")
      next = agendaNextIndex(a.items);
    if (next < 0) { clearCheckGate(a); a.phase = "done";
      a.stoppedAt = false; cancelContinue(); gateRun(null);
      syncTeacherSession({ phase: "done", pendingCheck: null });
      paintAgenda(); paintPlayer(); save(); return; }
    if (a.stoppedAt) { // Continue/Skip never override stop-at-N
      if (skip) clearCheckGate(a);
      cancelContinue(); gateRun(next);
      syncTeacherSession({ phase: "paused",
        pendingCheck: skip ? null : undefined });
      paintAgenda(); paintPlayer(); save();
      setStatus((skip ? "Check skipped. " : "") + stoppedCopy(a));
      return;
    }
    clearCheckGate(a); cancelContinue();
    syncTeacherSession({ phase: "running", pendingCheck: null });
    if (skip) setStatus("Check skipped \u2014 chapter " + (next + 1) + " next.");
    askChapter(next);
  }
  function resumeBeyond() { // explicit: the ONLY resume that clears stopAfter
    var a = S.agenda; if (!a || S.busy) return;
    var next = agendaNextIndex(a.items);
    if (next < 0) { a.phase = "done"; a.stoppedAt = false;
      clearCheckGate(a); cancelContinue();
      paintAgenda(); paintPlayer(); save(); return; }
    a.stopAfter = null; a.stoppedAt = false;
    clearCheckGate(a); cancelContinue();
    askChapter(next); // checkFeedback for this chapter rides along
  }
  function setStopAfter(n) {
    var a = S.agenda; if (!a) return;
    a.stopAfter = typeof n === "number" && isFinite(n) && n >= 1 &&
      n <= a.items.length ? Math.floor(n) : null;
    var done = agendaDoneCount(a), next = agendaNextIndex(a.items);
    if (!a.stopAfter) { // explicit Clear
      if (a.stoppedAt) {
        a.stoppedAt = false; a.phase = "paused";
        gateRun(a.awaitingCheck != null ? a.awaitingCheck + 1 : next);
        setStatus(next >= 0 ? "Stop cleared. Continue chapter " + (next + 1) +
          " when ready." : "Stop cleared. All chapters are done.");
      } else setStatus("No stop set: chapters run to the end (Check pauses still apply).");
    } else if (done >= a.stopAfter && next >= 0) {
      // Already at/past the stop chapter: halt now, even mid-turn (the
      // in-flight chapter finishes or pauses; nothing auto-continues).
      cancelContinue(); a.stoppedAt = true;
      if (!S.busy) { a.phase = "paused"; gateRun(next); }
      setStatus(stoppedCopy(a));
    } else {
      var wasStopped = a.stoppedAt;
      a.stoppedAt = false;
      setStatus(wasStopped
        ? "Stop moved to chapter " + a.stopAfter + " (" +
          a.items[a.stopAfter - 1].label + "). Tap Continue chapter " +
          (next + 1) + " when ready."
        : "Will pause after chapter " + a.stopAfter + " (" +
          a.items[a.stopAfter - 1].label + ") \u2014 Resume beyond continues from there.");
    }
    paintAgenda(); paintPlayer(); saveNow();
  }
  function paintAgenda() { return; // archived

    if (!S || !S.el) return;
    var box = S.el.querySelector(".bd-agenda"); if (!box) return;
    var a = S.agenda;
    box.hidden = !a;
    if (!a) { box.innerHTML = ""; return; }
    var done = agendaDoneCount(a), n = a.items.length;
    var cur = agendaNextIndex(a.items), allDone = done === n;
    var disp = displayChapterIdx();
    var run = S.agendaRun || {};
    var pct = Math.round(done / n * 100);
    var awaiting = a.awaitingCheck != null, stopped = !!a.stoppedAt;
    box.classList.toggle("is-collapsed", S.outlineOpen === false);
    var acts = "";
    if (!allDone && (S.busy || run.active || S.playing) && !run.paused)
      acts += '<button type="button" class="bd-chip" data-bd-agenda="pause" ' +
        'title="Pause auto-continue and playback. Resume any time; nothing is lost.">Pause chapters</button>' +
        '<button type="button" class="bd-chip bd-chip--stop" data-bd-agenda="stop" ' +
        'title="Stop this turn only: cancel the current answer/retry/playback. Chapters stay resumable.">Stop this turn</button>';
    if (!allDone && cur >= 0 && !S.busy && !awaiting && !stopped &&
        (run.paused || !run.active || run.pendingNext != null))
      acts += '<button type="button" class="bd-chip bd-agenda__go" data-bd-agenda="resume" ' +
        'title="Resume teaching from chapter ' + (cur + 1) + '">' +
        (run.error ? "Resume chapter " : done ? "Continue chapter " : "Start chapter ") +
        (cur + 1) + "</button>";
    // auto-retry is silent: no retry span/toast in the outline
    acts += '<button type="button" class="bd-chip" data-bd-agenda="quiz"' +
      (S.busy ? " disabled" : "") + ">Quiz me</button>" +
      '<button type="button" class="bd-chip" data-bd-agenda="critique"' +
      (S.busy ? " disabled" : "") + ">Critique</button>";
    // ONE gate banner: stopped + Check merge instead of stacking two
    // banners with duplicate buttons and near-duplicate copy.
    var banner = "";
    var pendingCheck = !allDone && (awaiting ||
      (stopped && a.checkChapter != null && a.checkChapter === a.stopAfter - 1));
    if ((awaiting || stopped) && !allDone) {
      banner = '<div class="bd-agenda__gate' + (stopped ? " bd-agenda__gate--stop" : "") +
        '" role="status">';
      if (stopped)
        banner += "<p><b>Paused here after chapter " + a.stopAfter + "</b> (" +
          E(a.items[a.stopAfter - 1].label) + ") \u2014 " + done + " of " + n +
          " done, nothing lost." +
          (cur >= 0 ? " Chapter " + (cur + 1) + " (" + E(a.items[cur].label) +
            ") is next." : "") + "</p>";
      if (pendingCheck) {
        var gateIdx = awaiting ? a.awaitingCheck : a.checkChapter;
        banner += "<p><b>Check (chapter " + (gateIdx + 1) + "):</b> " +
          E(checkQFor(gateIdx)) + "</p>" +
          '<p class="bd-agenda__gate-note">' + (stopped
            ? "Answer in chat and you get feedback right away \u2014 we stay paused here until you Resume beyond."
            : "Answer in chat below and you get feedback right away, then chapter " +
              (gateIdx + 2) + " starts. Or:") + "</p>";
      }
      banner += '<div class="bd-agenda__acts">';
      if (pendingCheck)
        banner += '<button type="button" class="bd-chip" data-bd-agenda="check-answer">Answer in chat</button>';
      if (awaiting && !stopped)
        banner += '<button type="button" class="bd-chip bd-agenda__go" data-bd-agenda="check-continue">Continue chapter ' +
          (a.awaitingCheck + 2) + "</button>";
      if (pendingCheck)
        banner += '<button type="button" class="bd-chip" data-bd-agenda="check-skip">Skip check</button>';
      if (stopped)
        banner += '<button type="button" class="bd-chip bd-agenda__go" data-bd-agenda="resume-beyond">Resume beyond chapter ' +
          a.stopAfter + "</button>" +
          '<button type="button" class="bd-chip" data-bd-agenda="stop-clear">Clear stop</button>';
      banner += "</div></div>";
    }
    var controls = allDone ? "" :
      '<div class="bd-agenda__controls">' +
      '<div class="bd-agenda__seg" role="group" aria-label="After each Check question">' +
      '<button type="button" data-bd-agenda="wait-on" aria-pressed="' +
        (S.checkWait !== false) + '"' + (S.checkWait !== false ? ' class="is-on"' : "") +
        ' title="Pause after each chapter Check until you answer, Continue or Skip">Wait for my answer</button>' +
      '<button type="button" data-bd-agenda="wait-off" aria-pressed="' +
        (S.checkWait === false) + '"' + (S.checkWait === false ? ' class="is-on"' : "") +
        ' title="Chapters continue automatically after each Check">Auto-continue</button></div>' +
      '<label class="bd-agenda__stop"><span>Stop after chapter</span>' +
      '<select id="bdStopAfter" aria-label="Stop after chapter">' +
      '<option value="">No stop</option>' +
      a.items.map(function (it, i) {
        return '<option value="' + (i + 1) + '"' +
          (a.stopAfter === i + 1 ? " selected" : "") + ">" + (i + 1) +
          ". " + E(it.label) + "</option>";
      }).join("") + "</select></label>" +
      (a.stopAfter && !stopped ? '<button type="button" class="bd-chip" data-bd-agenda="stop-clear">Clear</button>' : "") +
      "</div>";
    box.innerHTML =
      '<div class="bd-agenda__head"><b>' + E(a.topic) + "</b>" +
      '<button type="button" class="bd-agenda__toggle" data-bd-agenda="outline-toggle" ' +
        'aria-expanded="' + (S.outlineOpen !== false) + '" title="' +
        (S.outlineOpen === false ? "Show outline" : "Collapse outline") +
        '" aria-label="' + (S.outlineOpen === false ? "Show outline" : "Collapse outline") +
        '">' + (S.outlineOpen === false ? "Show" : "Hide") + "</button></div>" +
      '<p class="bd-agenda__now">' + (allDone
        ? "All " + n + " chapters done"
        : stopped
          ? done + " of " + n + " done \u00b7 paused after chapter " + a.stopAfter +
            (cur >= 0 ? " \u00b7 next: chapter " + (cur + 1) + " \u00b7 " +
              E(a.items[cur].label) : "")
          : (S.busy || run.active) && cur >= 0 && cur !== disp
            ? "Teaching chapter " + (cur + 1) + " / " + n + " \u00b7 " +
              E(a.items[cur].label) + " \u00b7 " + done + " of " + n + " done"
            : "Chapter " + (disp + 1) + " / " + n + " \u00b7 " + E(a.items[disp].label) +
              " \u00b7 " + done + " of " + n + " done") + "</p>" +
      '<div class="bd-agenda__bar" role="progressbar" aria-valuenow="' + pct +
      '" aria-valuemin="0" aria-valuemax="100" aria-label="Chapters done"><i style="width:' +
      pct + '%"></i></div>' +
      banner + controls +
      '<ol class="bd-agenda__list">' + a.items.map(function (it, i) {
        var tag = i === a.awaitingCheck ? "check"
          : stopped && i === a.stopAfter - 1 ? "paused here"
          : awaiting && i === a.awaitingCheck + 1 ? "next" : it.status;
        return '<li class="is-' + it.status + (i === disp ? " is-now" : "") +
          '"><span aria-hidden="true">' +
          (it.status === "done" ? "\u2713" : it.status === "current" ? "\u25cf" : "\u25cb") +
          "</span>" + (i + 1) + ". " + E(it.label) +
          "<small>" + tag + "</small></li>";
      }).join("") + "</ol>" +
      '<div class="bd-agenda__acts">' + acts + "</div>";
    if (banner) box.scrollTop = 0;
    var list = box.querySelector(".bd-agenda__list");
    var curEl = list && list.children[disp];
    if (list && curEl) list.scrollTop = Math.max(0, curEl.offsetTop - list.offsetTop - 28);
  }
  function askChapter(i, opts) {
    opts = opts || {};
    if (!S.agenda || S.busy || typeof i !== "number" || !isFinite(i)) return false;
    var a = S.agenda;
    i = Math.floor(i);
    if (i < 0) return false;
    // Exactly-once: a completed (or past-the-end) chapter is never
    // re-sent; advance to the first not-done chapter, or finish.
    if (i >= a.items.length || a.items[i].status === "done") {
      var nxt = agendaNextIndex(a.items);
      if (nxt < 0) {
        a.phase = "done"; clearCheckGate(a);
        a.stoppedAt = false; cancelContinue(); cancelRetry();
        S.agendaRun = { active: false, paused: false, error: false,
                        pendingNext: null, waiting: false, retryAttempt: 0 };
        paintAgenda(); paintPlayer(); save();
        setStatus("All " + a.items.length + " chapters done. Quiz me or critique it from the outline.");
        return false;
      }
      i = nxt;
    }
    if (a.stoppedAt && a.stopAfter && i >= a.stopAfter) {
      // Only Clear / Resume beyond may pass the stop chapter.
      cancelContinue(); gateRun(i); paintAgenda(); paintPlayer(); save();
      setStatus(stoppedCopy(a));
      return false;
    }
    a.items.forEach(function (it, k) {
      if (k === i) it.status = "current";
      else if (it.status === "current") it.status = "todo";
    });
    a.phase = "teaching";
    // Teaching a chapter clears any earlier Check gate: a stale check
    // from a previous chapter must never be shown for this one.
    // stopAfter (the setting) is never cleared here, only the halt
    // state lifts while a chapter at/below the boundary is taught.
    clearCheckGate(a);
    a.stoppedAt = false;
    // a.chapter/boardChapter move only when the lesson draws, so the
    // outline head never disagrees with the board title mid-ask.
    S.agendaRun = { active: true, paused: false, error: false,
                    pendingNext: null, waiting: false,
                    retryAttempt: opts.retryAttempt || 0 };
    paintAgenda(); save();
    var label = a.items[i].label;
    var ci = a.conceptIndex || 0;
    var estimate = /estimat|scale|capacity/i.test(label)
      ? " Show only this concept estimation working with [[calc: ...]]; label assumptions."
      : " If you use numbers, show the quick working behind them.";
    var fb = opts.checkAnswer
      ? { q: opts.checkQ || "", a: opts.checkAnswer, ch: opts.checkChapter }
      : (S.checkFeedback && S.checkFeedback.forChapter === i ? S.checkFeedback : null);
    if (fb) S.checkFeedback = { q: fb.q, a: fb.a, ch: fb.ch, forChapter: i };
    return ask("Teach chapter " + (i + 1) + " of " + a.items.length + ": " + label +
        " -- part of " + a.topic + ", concept " + (ci + 1) + ".",
      agendaContextText(i) + " ONE CONCEPT TURN: teach only concept " + (ci + 1) +
      " of this chapter (simple idea first, then mechanism, example, failure, trade-off, recap across turns). " +
      "One drawing action/step building on the existing board, one explanation, one open Check, then STOP and wait. " +
      "Do not teach the whole chapter or later chapters." + estimate +
      (fb ? " The student answered the Check for chapter " + ((fb.ch || 0) + 1) +
        " (\"" + fb.q + "\") with: \"" + fb.a + "\". Begin with brief feedback, then this one concept. " : "") +
      " Title the draw exactly \"" + label + "\". End with exactly one open Check about this concept, " +
      "on its own line starting \"Check:\", then wait for the student.",
      { chapter: i, agendaChapter: i, agendaPhase: "teaching", conceptIndex: ci,
        continuation: ci > 0, depth: "deep", retryAttempt: opts.retryAttempt || 0,
        displayQ: opts.displayQ || null, noUser: !opts.displayQ });
  }
  function startAgenda(agenda, originalQ) {
    cancelRetry(); cancelContinue(); S.userPausedPlay = false;
    S.boardChapter = null; S.checkFeedback = null;
    S.agenda = cleanAgenda(agenda) || agenda; agenda = S.agenda;
    S.teacherSession = null; // new canonical topic/plan replaces the old session
    syncTeacherSession({ topic: agenda.topic, phase: "running",
      pendingCheck: null, conceptIndex: 0, chapterIndex: 0 });
    S.agendaRun = { active: true, paused: false, error: false, pendingNext: null, waiting: false };
    setPanel(true); paintAgenda(); saveNow();
    setStatus("Plan ready: " + agenda.items.length + " chapters" +
      (agenda.stopAfter ? ", pausing after chapter " + agenda.stopAfter +
        " (" + agenda.items[agenda.stopAfter - 1].label + ")" : "") +
      ". Starting chapter 1: " + agenda.items[0].label + ".");
    return askChapter(0, { displayQ: originalQ });
  }
  function resumeAgenda() { // manual Resume: fresh retry budget, exact chapter
    if (S.busy) return;
    var RA = agentCore();
    if (S.teacherSession && RA && RA.resumeTeacherSession)
      S.teacherSession = RA.resumeTeacherSession(S.teacherSession);
    S.stopAsk = false;
    if (!S.agenda) {
      syncTeacherSession({ phase: S.teacherSession && S.teacherSession.pendingCheck
        ? "waiting_answer" : "idle" });
      save(); setStatus(S.teacherSession && S.teacherSession.pendingCheck
        ? "Resumed \u2014 answer the Check when ready." : "Resumed.");
      return;
    }
    var next = agendaNextIndex(S.agenda.items);
    if (next < 0) { save(); return; }
    if (S.agenda.stoppedAt) { stopPlay(); resumeBeyond(); return; }
    if (S.agenda.conceptWait != null) { // waiting resumes as waiting, no replay/advance
      syncTeacherSession({ phase: "waiting_answer" });
      paintAgenda(); paintPlayer(); save();
      setStatus("Resumed \u2014 answer the Check, or say continue for the next concept.");
      return;
    }
    if (S.agenda.awaitingCheck != null) { stopPlay(); continueCheck(false); return; }
    cancelRetry(); cancelContinue(); stopPlay();
    askChapter(next, { retryAttempt: 0 });
  }
  function pauseAgenda() { // Pause: hold auto-continue/playback, resumable
    var retrying = !!S.retry;
    cancelRetry(); cancelContinue();
    S.pulseTimers.forEach(clearTimeout); S.pulseTimers = [];
    S._camSeq = (S._camSeq || 0) + 1; // camera holds where it is
    clearPulses();
    if (S.playing) stopPlay();
    var PA = agentCore();
    if (S.teacherSession && PA && PA.pauseTeacherSession)
      S.teacherSession = PA.pauseTeacherSession(S.teacherSession);
    else syncTeacherSession({ phase: "paused" });
    if (!S.agenda) { save(); setStatus("Paused. Resume when ready."); return; }
    // An in-flight ask is NOT aborted by Pause: it may finish and draw,
    // chapterSuccess then sees paused and does not auto-continue. A
    // pending auto-retry is held: Resume re-teaches with a fresh budget.
    S.agenda.phase = "paused";
    S.agendaRun = { active: false, paused: true, error: retrying,
                    pendingNext: S.agendaRun ? S.agendaRun.pendingNext : null,
                    waiting: false, retryAttempt: 0 };
    if (retrying) {
      S.busy = false;
      for (var i = S.msgs.length - 1; i >= 0; i--)
        if (S.msgs[i].busy) { S.msgs[i].busy = false;
          S.msgs[i].t = "Chapters paused. Tap Resume chapter " +
            (agendaNextIndex(S.agenda.items) + 1) + " when ready."; break; }
      paintMsgs();
    }
    paintAgenda(); paintPlayer(); save();
    var pauseNext = agendaNextIndex(S.agenda.items);
    setStatus(S.agenda.awaitingCheck != null
      ? "Paused at the Check \u2014 answer in chat, Continue, or Skip check. Nothing is lost."
      : S.agenda.stoppedAt
        ? stoppedCopy(S.agenda)
        : pauseNext < 0 ? "All chapters done."
        : "Chapters paused \u2014 Resume chapter " +
          (pauseNext + 1) + " when you are ready. Nothing is lost.");
  }
  function stopTurn() { // Stop: immediate, cancels loop/retries, no further draw
    var wasBusy = S.busy, retrying = !!S.retry;
    cancelRetry(); cancelContinue(); // Stop cancels a pending retry at once
    S.stopSeq = S.askSeq; S.stopAsk = true; S.busy = false;
    // Generation invalidation: reveal stagger (160ms), camera RAF,
    // pulse/laser, continue/retry/playback timers all die or no-op late;
    // the model/fallback/repair call is aborted; appending is released.
    invalidateTurnWork("stop");
    var SA = agentCore();
    if (S.teacherSession && SA && SA.stopTeacherSession)
      S.teacherSession = SA.stopTeacherSession(
        Object.assign({}, S.teacherSession, { generation: S.turnGen - 1 }));
    else syncTeacherSession({ phase: "stopped" });
    if (S.teacherSession) S.turnGen = S.teacherSession.generation;
    if (S.agenda) {
      S.agenda.phase = S.agenda.phase === "done" ? "done" : "paused";
      S.agendaRun = { active: false, paused: S.agenda.phase !== "done",
                      error: false, pendingNext: null, waiting: false, retryAttempt: 0 };
    }
    if (wasBusy && !retrying) {
      for (var j = S.msgs.length - 1; j >= 0; j--)
        if (S.msgs[j].busy) { S.msgs[j].busy = false;
          if (!S.msgs[j].t || S.msgs[j].t === "Drawing and checking the canvas…") S.msgs[j].t = "Stopped this turn."; break; }
      paintMsgs();
    } else if (retrying) {
      S.busy = false;
      for (var i = S.msgs.length - 1; i >= 0; i--)
        if (S.msgs[i].busy) { S.msgs[i].busy = false;
          S.msgs[i].t = "Stopped this turn. Tap Resume chapter " +
            (S.agenda ? agendaNextIndex(S.agenda.items) + 1 : "") + " when ready."; break; }
      paintMsgs();
    }
    // Any stuck busy status (drawing/checking/still working) clears now,
    // even if the turn flags were already reset by an earlier path.
    var clearedStuck = false;
    S.msgs.forEach(function (m) {
      if (m.busy && /Drawing and checking|Still working|Preparing the answer|thinking/i.test(m.t || "")) {
        m.busy = false; m.t = "Stopped this turn."; clearedStuck = true;
      }
    });
    if (clearedStuck) paintMsgs();
    paintAgenda(); paintPlayer(); save();
    setStatus(S.agenda && S.agenda.phase !== "done"
      ? "Stopped this turn. Chapters are paused \u2014 Resume when ready."
      : "Stopped this turn.");
  }
  function stopAgenda() { pauseAgenda(); } // legacy name = Pause semantics
  function chapterPause(ctx) { // retries exhausted/non-transient: manual Resume
    if (!S.agenda || !ctx || typeof ctx.chapter !== "number") return;
    cancelRetry(); cancelContinue();
    var a = S.agenda;
    // A partial/interrupted chapter is NOT done: it stays current and
    // Resume re-teaches exactly it. Gates survive the pause.
    if (a.items[ctx.chapter] && a.items[ctx.chapter].status !== "done")
      a.items.forEach(function (it, k) {
        if (it.status !== "done") it.status = k === ctx.chapter ? "current" : "todo";
      });
    a.phase = "paused";
    syncTeacherSession({ phase: "paused" });
    if (a.awaitingCheck != null || a.stoppedAt) {
      gateRun(a.awaitingCheck != null ? a.awaitingCheck + 1
        : agendaNextIndex(a.items));
      S.agendaRun.error = true;
    } else {
      S.agendaRun = { active: false, paused: true, error: true,
                      pendingNext: agendaNextIndex(a.items),
                      waiting: false, retryAttempt: 0 };
    }
    paintAgenda(); paintPlayer(); save();
  }
  function chapterSuccess(ctx, hasLesson) {
    if (!S.agenda || !ctx || typeof ctx.chapter !== "number") return;
    if (ctx._chapterDone) return; // exactly once per taught chapter
    var a = S.agenda, i = Math.floor(ctx.chapter);
    if (!a.items[i]) return;
    if (!ctx.chapterComplete) {
      // One concept taught: pause in concept-wait, chapter NOT done,
      // no auto-advance. Student answer/continue drives the next concept.
      ctx._chapterDone = true;
      a.chapter = { index: i, id: a.items[i].id, label: a.items[i].label };
      S.boardChapter = i;
      a.conceptWait = i; a.awaitingCheck = null;
      a.checkChapter = i;
      a.checkQ = ctx.checkQ || a.checkQ || genericCheckQ(i);
      a.phase = "paused";
      cancelRetry(); cancelContinue();
      S.agendaRun = { active: false, paused: true, error: false,
                      pendingNext: i, waiting: false, retryAttempt: 0 };
      setTurnState(a.topic + " / " + a.items[i].label, a.checkQ, i);
      paintAgenda(); paintPlayer(); saveNow();
      setStatus(a.items[i].label +
        " \u2014 answer the Check, or say continue for the next concept.");
      return;
    }
    ctx._chapterDone = true;
    a.conceptWait = null; a.conceptIndex = 0;
    a.items[i].status = "done";
    var next = agendaNextIndex(a.items); // exact next, gap-safe
    a.items.forEach(function (it, k) {
      if (it.status !== "done") it.status = k === next ? "current" : "todo";
    });
    // Title sync: board title, chat heading and outline head all name
    // THIS chapter until the next chapter actually draws.
    a.chapter = { index: i, id: a.items[i].id, label: a.items[i].label };
    S.boardChapter = i;
    if (!S.checkFeedback || S.checkFeedback.forChapter <= i)
      S.checkFeedback = null; // feedback for this chapter was delivered
    var paused = S.agendaRun && S.agendaRun.paused;
    cancelRetry(); cancelContinue();
    // This chapter's own Check, from this reply -- never the previous
    // chapter's question scanned out of chat history.
    var checkQ = ctx.checkQ ||
      (a.checkChapter === i && a.checkQ ? a.checkQ : genericCheckQ(i));
    a.checkChapter = i; a.checkQ = checkQ;
    if (next < 0) {
      // Final chapter: its Check stays answerable (feedback turn),
      // it just does not gate a next chapter.
      a.phase = "done"; a.awaitingCheck = null; a.stoppedAt = false;
      S.agendaRun = { active: false, paused: false, error: false,
                      pendingNext: null, waiting: false, retryAttempt: 0 };
      paintAgenda(); paintPlayer(); saveNow();
      setStatus("All chapters done. Answer the final Check for feedback, or quiz me from the outline.");
      return;
    }
    var done = agendaDoneCount(a);
    // Gate order: stop-at-N halt > Check pause (default) > auto-continue.
    // A user Pause during teaching lands in the same gate, never loses it.
    // The Check gate only arms when the next chapter is i+1; with an
    // earlier gap, Resume teaches the gap first (never skip/repeat).
    if (a.stopAfter && done >= a.stopAfter) {
      a.stoppedAt = true;
      a.awaitingCheck = S.checkWait !== false && next === i + 1 ? i : null;
      a.phase = "paused"; gateRun(next);
      paintAgenda(); paintPlayer(); saveNow();
      setStatus(stoppedCopy(a));
      return;
    }
    a.stoppedAt = false;
    if (S.checkWait !== false && next === i + 1) {
      a.awaitingCheck = i;
      a.phase = "paused"; gateRun(next);
      paintAgenda(); paintPlayer(); saveNow();
      setStatus(hasLesson
        ? a.items[i].label + " done \u2014 answer the Check. " +
          a.items[next].label + " waits for you."
        : "Paused at the Check \u2014 answer, Continue, or Skip check.");
      return;
    }
    a.awaitingCheck = null; // checkChapter/checkQ stay: re-armable, tied to i
    a.phase = paused ? "paused" : "teaching";
    S.agendaRun = { active: !paused, paused: !!paused, error: false,
                    pendingNext: next, waiting: !!hasLesson, retryAttempt: 0 };
    paintAgenda(); paintPlayer(); saveNow();
    if (paused) { setStatus(a.items[i].label + " done. Chapters paused \u2014 Resume when ready."); return; }
    // Check-wait explicitly off: continue promptly. There is no player
    // or timer playback in normal teaching to wait for (N5).
    setStatus(a.items[i].label + " done. Continuing with " +
      a.items[next].label + "\u2026");
    scheduleContinue(next, 900);
  }
  function captureEcho(j, ctx) { // backend echoes j.agenda / j.context
    if (!j || typeof j !== "object") return;
    if (ctx && j.agenda && typeof j.agenda === "object") {
      if (j.agenda.chapterComplete) ctx.chapterComplete = true;
      if (j.agenda.concept && typeof j.agenda.concept.total === "number")
        ctx.conceptTotal = j.agenda.concept.total;
    }
    if (j.context && typeof j.context === "object") S.ctxInfo = j.context;
    var echo = cleanAgenda(j.agenda);
    if (echo && S.agenda) {
      // Merge by id/label ONLY (never by position: a shifted or foreign
      // outline must not mark local chapters done), and only confirm
      // chapters BEFORE the in-flight one. The echo can never mark the
      // current/future chapter done, rename chapters, or touch the
      // local gate (stopAfter/awaitingCheck/chapter are client-owned).
      var limit = ctx && typeof ctx.chapter === "number"
        ? Math.floor(ctx.chapter) : agendaNextIndex(S.agenda.items);
      if (limit < 0) limit = S.agenda.items.length;
      var matched = 0, confirm = [];
      echo.items.forEach(function (it) {
        var local = null, localIdx = -1;
        S.agenda.items.forEach(function (x, xi) {
          if (!local && (x.id === it.id || agendaKey(x.label) === agendaKey(it.label))) {
            local = x; localIdx = xi;
          }
        });
        if (!local) return;
        matched++;
        if (it.status === "done" && localIdx < limit) confirm.push(local);
      });
      var sameTopic = agendaKey(echo.topic) === agendaKey(S.agenda.topic);
      if (sameTopic || matched >= Math.min(2, S.agenda.items.length)) {
        confirm.forEach(function (local) { local.status = "done"; });
        var nxt = agendaNextIndex(S.agenda.items);
        S.agenda.items.forEach(function (it, k) {
          if (it.status !== "done") it.status = k === nxt ? "current" : "todo";
        });
        paintAgenda();
      }
    } else if (echo && !S.agenda &&
               ctx && (ctx.agendaBody || typeof ctx.chapter === "number")) {
      // Only adopt an echo for an agenda WE sent; a stray echo (e.g. on
      // a Check answer) must never create an outline from nowhere.
      S.agenda = echo;
      S.agendaRun = agendaRunFor(echo);
      paintAgenda();
    }
    paintCtx();
  }
  function critiquePrompt(userQ, sum) {
    var a = S.agenda;
    return "Adversarially critique this design. Do not restate it, do not endorse it, " +
      "and do not assume it works. " +
      (a ? "Topic: " + a.topic + ". " + agendaContextText(agendaIndexOf(a.items)) + " " : "") +
      "The learner asked: " + userQ + " " +
      "Board summary: " + (sum || S.summary || "nothing drawn yet") + ". " +
      "Headings exactly: Verdict / What breaks first / Hidden assumptions / Missing pieces / " +
      "Fix first / Check. In What breaks first, give a concrete failure scenario with numbers " +
      "(hot shard or hot partition, single point of failure, consistency/ordering, cost, abuse " +
      "and rate limits -- whichever truly apply) and name the exact box labels. If a part is " +
      "sound, say why in one line, then keep attacking the rest. End with ONE fix to do first " +
      "and one Check question. Text only, no [[draw]] block; the student's board stays untouched.";
  }
  function pendingQuestionText() {
    var sess = S.teacherSession;
    if (sess && sess.pendingCheck && sess.pendingCheck.question)
      return sess.pendingCheck.question;
    var a = S.agenda;
    if (a && a.checkQ && (a.conceptWait != null || a.awaitingCheck != null ||
        a.stoppedAt)) return a.checkQ;
    if (S.turnState && S.turnState.pendingQuestion)
      return S.turnState.pendingQuestion;
    return "";
  }
  function reconcilePendingCheck() {
    var pending = S.teacherSession && S.teacherSession.pendingCheck;
    if (!pending || S.nativeTxn || !S.api || S.replayMode || S.appending || S.rebuilding) return;
    if (verifyLessonOnCanvas([], pending.question, pending.visibleElementId).ok) return;
    if (S.agenda) { clearCheckGate(S.agenda); clearConceptGate(S.agenda); S.agenda.phase = "paused"; }
    S.turnState = null;
    syncTeacherSession({ pendingCheck: null, phase: "paused" });
    setStatus("The Check was removed or changed. Ask for a new Check to continue assessment.");
    paintPlayer();
  }
  function waitingForAnswer() {
    if (!S || S.busy || S.replayMode) return false;
    var sess = S.teacherSession;
    if (sess && sess.phase === "waiting_answer" && sess.pendingCheck) return true;
    var a = S.agenda;
    return !!(a && (a.conceptWait != null || a.awaitingCheck != null) && a.checkQ);
  }
  // N5: the player (Step x/y, Next/Previous, Play/Replay, dots, timer)
  // exists ONLY in explicit replay/demo mode. Normal teaching paints
  // the teacher bar instead: agenda gate actions + a compact answer
  // affordance while waiting with the panel closed. Nothing here is
  // CSS-hidden over a running replay engine: play()/showStep() refuse
  // to run outside replayMode, and normal turns never start them.
  // Literal glyphs from the owner-approved standalone KiroCrew composer.
  // These are isolated from the site's sprite and icon CSS: no duplicate paths.
  var COMPOSER_PATHS = {"plus":"<path d=\"M12 5v14M5 12h14\"/>","up":"<path d=\"M12 19V5m-6 6 6-6 6 6\"/>","mic":"<rect x=\"9\" y=\"2\" width=\"6\" height=\"13\" rx=\"3\"/><path d=\"M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6\"/>","shield":"<path d=\"M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z\"/><path d=\"m9 12 2 2 4-4\"/>","down":"<path d=\"m6 9 6 6 6-6\"/>","monitor":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"13\" rx=\"2\"/><path d=\"M12 16v5m-4 0h8\"/>","folder":"<path d=\"M3 7a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9H3Z\"/>","spark":"<path d=\"m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z\"/>","stop":"<rect x=\"6\" y=\"6\" width=\"12\" height=\"12\" rx=\"2\" fill=\"currentColor\" stroke=\"none\"/>","clip":"<path d=\"m8 13 7-7a3 3 0 0 1 4 4l-9 9a5 5 0 0 1-7-7l9-9\"/>","slash":"<path d=\"m5 21 14-18\"/>"};
  function composerIcon(name) {
    return '<svg class="kiro-composer-icon'+(name === "down" ? ' kiro-composer-chevron' : '')+'" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+(COMPOSER_PATHS[name] || "")+'</svg>';
  }
  function paintComposer() {
    if (!S || !S.el) return;
    var input = S.el.querySelector("#bdIn"), card = S.el.querySelector(".bd-card");
    if (!input || !card) return;
    input.style.height = "44px";
    card.classList.toggle("is-expanded", false);
    var multiline = input.value.indexOf("\n") >= 0 || input.value.length > 24;
    card.classList.toggle("is-expanded", multiline);
    input.style.height = Math.max(44, Math.min(input.scrollHeight || 44, 180)) + "px";
    if(input.nodeType===1&&!input.value.trim()&&!S.busy&&!S.hintTimer&&!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches)){var hm=S;S.hintTimer=setInterval(function(){if(S!==hm){clearInterval(hm.hintTimer);return;}if(!input.value&&!S.busy&&document.activeElement!==input){S.hintIndex=((S.hintIndex||0)+1)%1;input.placeholder=["Ask anything"][S.hintIndex];}else input.placeholder="Ask anything";},4200);}if(input.value||S.busy)input.placeholder="Ask anything";input.classList.toggle("bd-hint-cycle",!input.value&&!S.busy);
    var send = card.querySelector(".bd-send"), stop = card.querySelector(".bd-composer-stop");
    if (send) { send.disabled = S.busy || !input.value.trim(); send.hidden = !!S.busy; }
    if (stop) stop.hidden = !S.busy;
    var queue = card.querySelector('[data-bd="composer-queue"]'), held = S.el.querySelector("#bdQueued");
    if (queue) queue.hidden = !S.busy || !input.value.trim() || !!S.composerQueued;
    if (held) {
      held.hidden = !S.composerQueued;
      if (S.composerQueued) { held.querySelector("span").textContent = (S.composerQueued.auto ? "Queued: " : "Held: ") + S.composerQueued.text; }
    }
    var bai = S.el.querySelector('[data-bd="board-ai"]');
    if (bai) { var on = S.boardAI !== false; bai.setAttribute("aria-pressed", String(on));
      bai.classList.toggle("is-on", on);
      var bs = bai.querySelector("span"); if (bs) bs.textContent = on ? "Board On" : "Board Off"; }
    var mode = card.querySelector(".bd-composer-mode span");
    if(mode)mode.innerHTML=compactIcon(S.mode||"teach"); var mb=card.querySelector(".bd-composer-mode");if(mb){mb.title="Mode: "+(MODES.find(function(m){return m.id===S.mode;})||MODES[0]).label;mb.setAttribute("aria-label",mb.title);}
  }
  function holdComposerQueue() {
    if (S && S.composerQueued) { S.composerQueued.auto = false; }
  }
  function releaseComposerQueue() {
    var q = S && S.composerQueued;
    if (!q || !q.auto) return;
    if (S.busy || q.chatId !== S.chatId || q.seq !== S.askSeq || waitingForAnswer() ||
        (S.teacherSession && S.teacherSession.pendingCheck) || (S.agendaRun && S.agendaRun.active)) {
      holdComposerQueue(); paintComposer(); return;
    }
    S.composerQueued = null; paintComposer();
    if (!ask(q.text, "", { notCheckAnswer: true })) { q.auto = false; S.composerQueued = q; paintComposer(); }
    saveNow();
  }
  function closeComposerMenu() {
    var m = S && S.el && S.el.querySelector("#bdComposerMenu"), b = S && S.el && S.el.querySelector('[data-bd="composer-plus"]');
    if (m) m.hidden = true;
    if (b) b.setAttribute("aria-expanded", "false");
  }
  function paintPlayer() {
    if (!S || !S.el) return;
    paintComposer();
    var bar = S.el.querySelector(".bd-player"), L = S.lesson;
    var bd = S.el.querySelector(".bd");
    if (bd) bd.classList.toggle("is-playing", !!(S.playing && S.replayMode));
    if (bar) {
      bar.hidden = !(L && S.replayMode);
      bar.classList.toggle("is-min", !!S.playerMin);
    }
    var minBtn = S.el.querySelector('[data-bd="player-min"]');
    if (minBtn) {
      minBtn.textContent = S.playerMin ? "Expand" : "Minimise";
      minBtn.setAttribute("aria-expanded", String(!S.playerMin));
      minBtn.title = S.playerMin
        ? "Expand the caption panel" : "Minimise the caption panel (board gets the space)";
    }
    var chTitle = S.el.querySelector(".bd-chapter-title");
    if (chTitle) {
      var dispT = S.agenda && typeof S.boardChapter === "number"
        ? chapterLabel(S.boardChapter)
        : (L && L.title ? stripMarkers(L.title) : "");
      chTitle.textContent = dispT;
      chTitle.hidden = !dispT;
    }
    // Teacher bar: gate actions (labels, no counters) + answer form.
    var teacher = S.el.querySelector(".bd-teacher");
    var gate = S.el.querySelector(".bd-checkbar");
    var gateHTML = "";
    if (gate) {
      var ga = S.agenda;
      if (ga && agendaDoneCount(ga) < ga.items.length &&
          (ga.stoppedAt || ga.awaitingCheck != null)) {
        var pend = ga.awaitingCheck != null ? ga.awaitingCheck
          : (ga.checkChapter != null && ga.checkChapter === ga.stopAfter - 1
             ? ga.checkChapter : null);
        var nxtP = agendaNextIndex(ga.items);
        gateHTML = "<p>" + (ga.stoppedAt
          ? "<b>Paused here</b> — " +
            (nxtP >= 0 ? "next is " + E(ga.items[nxtP].label) + ". " : "")
          : "") +
          (pend != null ? "<b>Check:</b> " + E(checkQFor(pend)) : "") + "</p>" +
          '<div class="bd-checkbar__acts">' +
          (pend != null
            ? '<button type="button" class="bd-btn" data-bd-agenda="check-answer">' + ico("pen-square") + '<span>Answer</span></button>' +
              '<button type="button" class="bd-btn" data-bd-agenda="check-skip">' + ico("step-over") + '<span>Skip check</span></button>' : "") +
          (ga.awaitingCheck != null && !ga.stoppedAt
            ? '<button type="button" class="bd-btn bd-btn--main" data-bd-agenda="check-continue">' + ico("arrow-right") + '<span>Continue</span></button>' : "") +
          (ga.stoppedAt
            ? '<button type="button" class="bd-btn bd-btn--main" data-bd-agenda="resume-beyond">' + ico("play") + '<span>Resume</span></button>' +
              '<button type="button" class="bd-btn" data-bd-agenda="stop-clear">' + ico("x") + '<span>Clear stop</span></button>' : "") +
          "</div>";
      }
      gate.innerHTML = gateHTML;
      gate.hidden = !gateHTML;
    }
    var nextBtn = S.el.querySelector('[data-bd="agenda-next"]');
    var showNext = false;
    if (nextBtn) {
      var gateOn = !!(S.agenda && (S.agenda.awaitingCheck != null || S.agenda.stoppedAt));
      showNext = !!(S.agenda && agendaDoneCount(S.agenda) < S.agenda.items.length &&
        !S.busy && S.agendaRun && S.agendaRun.paused && !gateOn);
      nextBtn.hidden = !showNext;
      if (showNext) {
        nextBtn.innerHTML = ico("arrow-right") + "<span>" +
          E((S.agendaRun.error ? "Resume: " : "Continue: ") +
          S.agenda.items[agendaIndexOf(S.agenda.items)].label) + "</span>";
        nextBtn.title = "Resume teaching (auto-continue is paused)";
      }
    }
    var answerForm = S.el.querySelector(".bd-answer-form");
    var showAnswer = waitingForAnswer() && !S.panel;
    var jump = S.el.querySelector('[data-bd="jump-check"]');
    if (jump) jump.hidden = !showAnswer || !(S.teacherSession && S.teacherSession.pendingCheck &&
      S.teacherSession.pendingCheck.visibleElementId);
    var nativeStop = S.el.querySelector('.bd-teacher-stop');
    if (nativeStop) nativeStop.hidden = !S.busy || !!S.panel;
    var question = S.el.querySelector('.bd-active-question');
    if (question) { question.hidden = !showAnswer; question.textContent = pendingQuestionText(); }
    if (answerForm) {
      answerForm.hidden = !showAnswer;
      var ansIn = answerForm.querySelector("#bdAnswerIn");
      if (ansIn) ansIn.setAttribute("aria-label",
        "Your answer" + (pendingQuestionText()
          ? " to: " + pendingQuestionText() : ""));
    }
    if (teacher)
      teacher.hidden = !!S.panel || !(gateHTML || showNext || showAnswer || S.busy);
    if (!L || !S.replayMode) { paintChats(); return; }
    // Explicit replay only below: step counter/dots/timer live here.
    S.el.querySelector(".bd-step-count").textContent =
      "Step " + Math.min(L.steps.length, Math.max(1, S.step + 1)) + " / " + L.steps.length;
    var narr = S.step >= 0 ? cleanNarration(L.steps[S.step].narration || "")
      : "Press play and watch it draw.";
    if (S.step === 0 && S.agenda && typeof S.boardChapter === "number" &&
        narr && !/^simple\b/i.test(narr)) narr = "Simple first: " + narr;
    S.el.querySelector(".bd-narration").textContent = narr;
    var PAUSE_ICO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="M9 5v14M15 5v14"/></svg>';
    S.el.querySelectorAll('[data-bd="play"]').forEach(function (b) {
      b.innerHTML = (S.playing ? PAUSE_ICO : ico("play")) +
        "<span>" + (S.playing ? "Pause" : S.step >= L.steps.length - 1 ? "Replay" : "Play") + "</span>";
      b.title = S.playing ? "Pause playback (resumable; chapters hold too)"
        : S.step >= L.steps.length - 1 ? "Replay this diagram step by step"
        : "Play: draw step by step";
      b.setAttribute("aria-label", b.title);
    });
    var ovBtn = S.el.querySelector('[data-bd="overview"]');
    if (ovBtn) {
      ovBtn.textContent = S.overview ? "Focus step" : "Overview";
      ovBtn.title = S.overview
        ? "Back to the current step at readable zoom"
        : "See the whole diagram (may be small; Focus step returns)";
      ovBtn.setAttribute("aria-pressed", String(!!S.overview));
    }
    S.el.querySelector('[data-bd="back"]').disabled = S.step <= 0;
    S.el.querySelector('[data-bd="next"]').disabled = S.step >= L.steps.length - 1;
    paintChats();
    var dots = S.el.querySelector(".bd-dots");
    dots.setAttribute("role", "group");
    dots.setAttribute("aria-label", "Step progress: step " +
      Math.max(1, S.step + 1) + " of " + L.steps.length);
    dots.innerHTML = L.steps.map(function (_s, i) {
      return '<button type="button" class="bd-dot' + (i <= S.step ? " is-on" : "") +
        (i === S.step ? " is-current" : "") +
        '" data-bd-step="' + i + '" aria-label="Go to step ' + (i + 1) +
        " of " + L.steps.length + '"' +
        (i === S.step ? ' aria-current="step"' : "") + "></button>";
    }).join("");
  }
  function refitCurrent() { // panel height changed: insets re-measure
    if (!S || !S.api) return;
    if (!S.replayMode) { // normal teacher: refit the current region
      if (S.nativeFocusIds && S.nativeFocusIds.length)
        fitCamera(S.nativeFocusIds, { focusIds: S.nativeFocusIds });
      return;
    }
    if (!S.lesson || S.step < 0) return;
    fitCamera(revealedIds(S.step), { fallbackIds: recentNodeIds(S.step),
                                     focusIds: S.lesson.steps[S.step].ids });
  }
  function revealedIds(upto) {
    var ids = [];
    for (var k = 0; k <= upto; k++) ids = ids.concat(S.lesson.steps[k].ids);
    return ids;
  }
  function recentNodeIds(upto) { // camera fallback: this step's boxes
    // plus the boxes its arrows touch (local context, readable zoom)
    var byId = {};
    S.lesson.all.forEach(function (e) { byId[e.id] = e; });
    var isBox = function (id) {
      var e = byId[id];
      return e && (e.type === "rectangle" || e.type === "diamond" || e.type === "ellipse");
      // sticky notes count: a step that adds the note must show the note,
      // not leave it under the player card
    };
    var ids = S.lesson.steps[upto].ids.filter(isBox);
    S.lesson.steps[upto].ids.forEach(function (id) { // title/definition ride the fit
      var e = byId[id];
      if (e && e.customData && (e.customData.slTitle || e.customData.slAnnotation) &&
          ids.indexOf(id) < 0) ids.push(id);
    });
    var neighbours = [];
    S.lesson.steps[upto].skeletons.forEach(function (e) {
      if ((e.type === "arrow" || e.type === "line") && e.start && e.end) {
        if (isBox(e.start.id)) neighbours.push(e.start.id);
        if (isBox(e.end.id)) neighbours.push(e.end.id);
      }
    });
    var bboxOf = function (list) {
      var els = list.map(function (id) { return byId[id]; }).filter(Boolean);
      if (!els.length) return { w: 0, h: 0 };
      return {
        w: Math.max.apply(null, els.map(function (e) { return e.x + e.width; })) -
           Math.min.apply(null, els.map(function (e) { return e.x; })),
        h: Math.max.apply(null, els.map(function (e) { return e.y + e.height; })) -
           Math.min.apply(null, els.map(function (e) { return e.y; }))
      };
    };
    // neighbours add context only while the fit stays readable inside the
    // portrait chrome insets at zoom 0.5 (443px: ~359px usable width,
    // ~550px usable height above the player -> scene bbox ~640 x ~980).
    // Greedy: new boxes first, then neighbours that still fit, then the
    // sticky note only if it fits too -- a detached note below-left must
    // not drag the fallback wide and crop the step's actual boxes (the
    // note is in the overview/recap fit regardless).
    // budget from the real viewport minus chrome (FAB right, player
    // bottom), with headroom for arrows/labels extending past the boxes
    var ins = chromeInsets(); // real chrome: top toolbar/status, caption card, FAB, sheet
    var wBudget = Math.min(1200, Math.max(420, (innerWidth - ins.left - ins.right) / 0.5 * 0.92));
    var hBudget = Math.min(1200, Math.max(560, (innerHeight - ins.top - ins.bottom) / 0.5 * 0.92));
    var fits = function (list) { var b = bboxOf(list); return b.w <= wBudget && b.h <= hBudget; };
    var isSticky = function (id) { return !!(byId[id].customData && byId[id].customData.slSticky); };
    var stickyIds = ids.filter(isSticky);
    ids = ids.filter(function (id) { return !isSticky(id); });
    neighbours.filter(function (id, i) { return neighbours.indexOf(id) === i && ids.indexOf(id) < 0; })
      .forEach(function (id) { if (!ids.length || fits(ids.concat([id]))) ids.push(id); });
    stickyIds.forEach(function (id) { if (!ids.length || fits(ids.concat([id]))) ids.push(id); });
    if (!ids.length) ids = revealedIds(upto).filter(isBox).slice(-3);
    var keepIds = ids.filter(function (id) {
      return byId[id].customData && (byId[id].customData.slTitle || byId[id].customData.slAnnotation);
    });
    while (ids.length > 2 + keepIds.length && !fits(ids)) { // trim farthest from centre
      var cx = ids.reduce(function (sum, id) { return sum + byId[id].x + byId[id].width / 2; }, 0) / ids.length;
      var cy = ids.reduce(function (sum, id) { return sum + byId[id].y + byId[id].height / 2; }, 0) / ids.length;
      var far = ids.slice().sort(function (a, b) {
        var da = Math.hypot(byId[a].x + byId[a].width / 2 - cx, byId[a].y + byId[a].height / 2 - cy);
        var db = Math.hypot(byId[b].x + byId[b].width / 2 - cx, byId[b].y + byId[b].height / 2 - cy);
        return db - da;
      })[0];
      if (keepIds.indexOf(far) >= 0) break;
      ids = ids.filter(function (id) { return id !== far; });
    }
    return ids;
  }
  // ---- N8 isolated replay ---------------------------------------------
  // Entering replay/demo snapshots the canonical live scene, camera and
  // lesson metadata. Replay rebuilds on screen but NEVER overwrites
  // canonical storage (onChange/saveNow/snapshotActive all read the
  // snapshot), and exiting restores the snapshot on a fresh mount.
  // Student work added during replay carries over; edits to the
  // snapshot lesson's own elements carry over; demo-only edits do not.
  function enterReplay() {
    if (!S || (S.replayMode && S.replaySnapshot)) { if (S) S.replayMode = true; return; }
    syncCanonicalFromLive();
    captureEdits(sceneElements());
    S.replaySnapshot = {
      scene: cloneJSON(canonicalScene(S.scene, sessionCamera())),
      camera: sessionCamera(),
      lesson: S.lesson, dsl: S.dsl, summary: S.summary,
      skeletons: cloneJSON(S.skeletons || []), step: S.step,
      boardChapter: S.boardChapter,
      nativeFocusIds: (S.nativeFocusIds || []).slice(),
      studentEls: cloneJSON(S.studentEls || {}),
      editedEls: cloneJSON(S.editedEls || {}),
      deletedIds: cloneJSON(S.deletedIds || {}),
      seenIds: cloneJSON(S.seenIds || {})
    };
    S.replayMode = true;
  }
  function exitReplay() {
    if (!S) return Promise.resolve();
    stopPlay();
    clearDelayed(); clearPulses();
    S.revealSeq++; S._camSeq = (S._camSeq || 0) + 1; S._camAnim = null;
    S.appending = false; S.rebuilding = false;
    var snap = S.replaySnapshot;
    S.replayMode = false; S.replaySnapshot = null;
    if (!snap) { paintPlayer(); refitCurrent(); setStatus("Back on the live board."); return Promise.resolve(); }
    // Carry over student work from the replay session. Capture against
    // the replay scene first so deletions during replay are honoured.
    captureEdits(sceneElements());
    var sameLesson = S.lesson && snap.lesson && S.lesson === snap.lesson;
    var carryStudent, carryEdited, carryDeleted;
    if (sameLesson) {
      // captureEdits maintained these maps live during replay
      carryStudent = cloneJSON(S.studentEls || {});
      carryEdited = cloneJSON(S.editedEls || {});
      carryDeleted = cloneJSON(S.deletedIds || {});
    } else {
      // Demo/other lesson: pre-replay student work was never on the
      // replay scene (so it cannot have been deleted there); work added
      // during the demo carries over on top.
      carryStudent = Object.assign({}, snap.studentEls, S.studentEls || {});
      carryEdited = cloneJSON(snap.editedEls || {});
      carryDeleted = cloneJSON(snap.deletedIds || {});
    }
    var carrySeen = cloneJSON(snap.seenIds || {});
    S.lesson = snap.lesson; S.dsl = snap.dsl; S.summary = snap.summary;
    S.skeletons = snap.skeletons; S.step = snap.step;
    S.boardChapter = snap.boardChapter;
    S.nativeFocusIds = snap.nativeFocusIds;
    S.scene = cloneJSON(snap.scene);
    S.studentEls = carryStudent; S.editedEls = carryEdited;
    S.deletedIds = carryDeleted; S.seenIds = carrySeen; S.labelBase = {};
    if (snap.camera && S.teacherSession)
      S.teacherSession = cleanTeacherSession(Object.assign({},
        S.teacherSession, { camera: snap.camera }));
    paintPlayer(); paintChats(); paintAgenda();
    var exitGen = captureGen();
    return remount(S.scene).then(function () {
      if (!genCurrent(exitGen) || !S.api) return;
      if (S.api.setViewMode) S.api.setViewMode(false);
      applyEdits(); // student work from before + during replay
      syncCanonicalFromLive();
      applySessionCamera(); // saved live camera, not the replay camera
      paintPlayer(); paintChats();
      saveNow();
      setStatus("Back on the live board.");
    });
  }
  function showStep(i, animate) {
    var L = S.lesson;
    if (!L || !S.api || !S.replayMode) return Promise.resolve(); // N5: no player in normal teaching
    i = Math.max(0, Math.min(i, L.steps.length - 1)); // never a blank "step 0"
    if (i === S.step && animate !== "force") { paintPlayer(); return Promise.resolve(); }
    var forwardOne = i === S.step + 1 && animate !== "rebuild";
    // capture student edits against the step still on screen, BEFORE
    // S.step moves: capturing after would mark every not-yet-revealed
    // element of the target step as student-deleted
    if (!forwardOne) captureEdits(sceneElements());
    S.step = i; paintPlayer();
    clearPulses();
    var seq = ++S.revealSeq, stepGen = captureGen(), stepAt = Date.now();
    var hasClear = i >= 0 && (L.steps[i].actions || []).some(function (a) { return a.type === "clear"; });
    if (forwardOne) {
      var draw = function () {
        if (!genCurrent(stepGen) || seq !== S.revealSeq || !S.replayMode) return;
        // stagger: boxes first, then arrows/labels, so it reads as drawing
        var skels = L.steps[i].skeletons;
        var first = skels.filter(function (x) { return x.type !== "arrow" && x.type !== "line" &&
          !(x.customData && (x.customData.slLabelFor || x.customData.slIndexFor)); });
        var second = skels.filter(function (x) { return first.indexOf(x) < 0; });
        S.rebuilding = false;
        S.appending = true; // stagger gap must not read as student deletions
        appendSkeletons(first);
        applyEdits(); // student work + edits to this step come back with it
        var camDelay = fitCamera(revealedIds(i), { fallbackIds: recentNodeIds(i), focusIds: L.steps[i].ids });
        var finishAppend = function () {
          if (!genCurrent(stepGen)) return;
          if (seq !== S.revealSeq || !S.replayMode) { S.appending = false; return; }
          if (second.length) { appendSkeletons(second); applyEdits(); }
          S.appending = false;
          S.liveIdsPrev = {};
          sceneElements().forEach(function (e) { S.liveIdsPrev[e.id] = true; });
          // camera again once arrows/labels exist: first fit could not
          // see their right-hand extents, so labels clipped/under FAB --
          // unless the student panned manually during the stagger.
          if (!(S.manualNavAt > stepAt))
            fitCamera(revealedIds(i), { fallbackIds: recentNodeIds(i), focusIds: L.steps[i].ids });
        };
        // 160ms stagger is a tracked delayed callback: Stop/chat-switch/
        // reset/replay-exit cancels it, it never appends late (N8).
        if (second.length) delayed(finishAppend, 160);
        else finishAppend();
        // laser/highlight after the camera settles, in narration order
        delayed(function () {
          if (seq === S.revealSeq && S.replayMode &&
              !(S.manualNavAt > stepAt)) runActions(L.steps[i]);
        }, Math.max(camDelay, 200));
        S.skeletons = L.steps.slice(0, i + 1).reduce(function (a, s) { return a.concat(s.skeletons); }, []);
        save();
      };
      if (hasClear) return clearBoard().then(draw);
      draw(); return Promise.resolve();
    }
    // Back / jump / replay: the contract has no un-append, so rebuild the
    // scene up to step i on a fresh mount (instant, no animation) — step 1
    // of a replay shows ONLY step 1, never the finished diagram (defect
    // E). Student edits are captured first and re-applied over the
    // rebuilt scene, so back/jump/replay never erase student work (G).
    var upto = i;
    S.rebuilding = true; S.labelBase = {}; S.teacherErased = {};
    return remount(null).then(function () {
      if (!genCurrent(stepGen) || seq !== S.revealSeq || !S.replayMode) {
        if (S && genCurrent(stepGen)) { S.rebuilding = false; S.appending = false; }
        return;
      }
      var from = 0;
      for (var k = 0; k <= upto; k++)
        if ((L.steps[k].actions || []).some(function (a) { return a.type === "clear"; })) from = k;
      for (var k2 = from; k2 <= upto; k2++) appendSkeletons(L.steps[k2].skeletons);
      applyEdits();
      S.rebuilding = false; S.appending = false;
      S.liveIdsPrev = {};
      sceneElements().forEach(function (e) { S.liveIdsPrev[e.id] = true; });
      if (upto >= 0) {
        var camDelay = fitCamera(revealedIds(upto), { fallbackIds: recentNodeIds(upto), focusIds: L.steps[upto].ids });
        delayed(function () {
          if (seq === S.revealSeq && S.replayMode) runActions(L.steps[upto]);
        }, Math.max(camDelay, 200));
      }
      S.skeletons = L.steps.slice(from, upto + 1).reduce(function (a, s) { return a.concat(s.skeletons); }, []);
      if (S.api.setViewMode) S.api.setViewMode(false);
      save();
    });
  }
  function stopPlay() { S.playing = false; clearTimeout(S.timer); paintPlayer(); }
  function play(restart) {
    if (!S.replayMode) { // explicit replay/demo entry points set this first
      setStatus("Replay is in the chats menu \u2014 the board itself is the lesson.");
      return;
    }
    if (!S.lesson) { setStatus("Ask for a topic or play a demo first \u2014 then Play draws it step by step."); return; }
    if (S.playing && !restart) { S.userPausedPlay = true; stopPlay();
      setStatus("Playback paused \u2014 Play resumes. Chapters hold while paused."); return; }
    S.userPausedPlay = false;
    setPanel(false); // teaching: canvas gets the full space
    captureEdits(sceneElements()); // restored scene: edits captured before any rebuild
    var lessonLive = sceneElements().some(function (e) {
      return S.lesson.allIds.indexOf(e.id) >= 0;
    });
    var rebuild = !!restart || S.step >= S.lesson.steps.length - 1 ||
      (S.step < 0 && lessonLive);
    if (rebuild) S.step = -1; // replay from the top, rebuilding step by step
    S.playing = true; paintPlayer();
    var playGen = captureGen(), firstTick = true;
    var tick = function () {
      if (!genCurrent(playGen) || !S.playing || !S.replayMode || !S.lesson) return;
      if (S.step >= S.lesson.steps.length - 1) { finishLesson(); return; }
      var mode = firstTick && rebuild ? "rebuild" : undefined;
      firstTick = false;
      showStep(S.step + 1, mode).then(function () {
        if (!genCurrent(playGen) || !S.playing || !S.replayMode) return;
        if (S.step >= S.lesson.steps.length - 1) { S.timer = setTimeout(finishLesson, 1600); }
        else { // pace from narration length, bounded by the pace setting
          var chars = (S.lesson.steps[S.step].narration || "").length;
          var want = Math.max(S.pace, Math.min(1400 + chars * 45, S.pace * 1.9));
          if (S.deep) want = Math.max(want, 3400);
          S.timer = setTimeout(tick, Math.max(1500, Math.min(6000, want)));
        }
      });
    };
    tick();
  }
  function finishLesson() {
    S.userPausedPlay = false;
    stopPlay();
    if (S.queue.length) { // deep mode: diagrams one by one, animated in turn
      var nxt = S.queue.shift();
      setStatus("Next diagram…");
      loadLesson(nxt.compiled, nxt.dsl, true);
      return;
    }
    unlock(true);
    paintAgenda(); paintPlayer(); // check/stop bar paints BEFORE refit
    // End of lesson: stay focused/readable on the last step, inside the
    // ACTUAL bottom-panel height (player + caption + check bar).
    // Overview is on demand only -- never automatic (18% zoom fault).
    if (S.lesson && S.step >= 0)
      fitCamera(revealedIds(S.step), { fallbackIds: recentNodeIds(S.step),
                                       focusIds: S.lesson.steps[S.step].ids });
    if (S.agenda && S.agenda.stoppedAt) {
      setStatus(stoppedCopy(S.agenda));
      return;
    }
    if (S.agenda && S.agenda.awaitingCheck != null) {
      setStatus("Paused at the Check \u2014 answer in chat, Continue, or Skip check.");
      return;
    }
    var run = S.agendaRun;
    if (run && run.active && !run.paused && run.pendingNext != null && !S.busy &&
        S.agenda && S.agenda.items[run.pendingNext]) {
      var nxtCh = S.agenda.items[run.pendingNext].status !== "done"
        ? run.pendingNext : agendaNextIndex(S.agenda.items);
      if (nxtCh < 0) { paintAgenda(); paintPlayer(); return; }
      run.pendingNext = nxtCh;
      run.waiting = false;
      setStatus("Chapter done. Continuing with chapter " + (nxtCh + 1) + ": " +
        S.agenda.items[nxtCh].label + "\u2026");
      scheduleContinue(nxtCh, 1400); // visibility-aware, exactly once
      paintAgenda(); paintPlayer();
      return;
    }
    setStatus(S.agenda && S.agenda.phase !== "done"
      ? "Your board now. Continue the chapters from the outline, or ask a follow-up."
      : "Your board now — every Excalidraw tool is live. Ask a follow-up or draw on it.");
  }
  function unlock(on) {
    S.unlocked = true; // board is always editable, exactly like excalidraw.com
    if (S.api && S.api.setViewMode) S.api.setViewMode(false);
    void on;
  }
  function loadLesson(compiled, dsl, autoplay, opts) {
    // Explicit replay/demo ONLY (N5): normal teacher turns draw through
    // the native agent loop in drawLessons and never remount/play.
    enterReplay(); // N8: snapshot canonical live board before isolation
    opts = opts || {};
    if (opts.preserve) captureEdits(sceneElements());
    // No client-side deep slicing: the compiler owns reveal units
    // (one idea/step, edges after endpoints); slicing skeletons into
    // chunks of 4 split nodes from their arrows and dropped narration.
    S.lesson = compiled; S.dsl = dsl || ""; S.summary = compiled.summary; S.step = -1; S.playing = false;
    S.unlocked = true; S.skeletons = []; S.pendingFrames = [];
    if (!opts.preserve) {
      S.studentEls = {}; S.editedEls = {}; S.deletedIds = {}; S.seenIds = {}; S.labelBase = {};
    }
    paintPlayer(); unlock(false);
    S.rebuilding = true;
    var loadGen = captureGen();
    return remount(null).then(function () {
      if (!genCurrent(loadGen) || !S.replayMode) {
        if (S && genCurrent(loadGen)) S.rebuilding = false;
        return;
      }
      S.rebuilding = false;
      if (compiled.errors.length) setStatus("Drew it step by step\u2026"); // parse detail is never learner-facing
      if (opts.preserve) showStep(compiled.steps.length - 1);
      else if (autoplay) play(); else showStep(0);
    });
  }

  // ---- chat --------------------------------------------------------------
  function quizHTML(m, mi) {
    var z = cleanQuiz(m.quiz); if (!z) return "";
    var ans = Array.isArray(m.quizAns) ? m.quizAns : [];
    var answered = ans.filter(function (v) { return typeof v === "number"; }).length;
    var score = z.questions.filter(function (x, qi) { return ans[qi] === x.answer; }).length;
    return '<div class="bd-quiz">' +
      '<p class="bd-quiz__score" role="status">' +
        (answered ? "Score " + score + " / " + answered + " answered" +
          (answered === z.questions.length ? " \u00b7 quiz complete" : "")
                  : z.questions.length + " questions \u00b7 tap an option") + "</p>" +
      z.questions.map(function (x, qi) {
        var picked = typeof ans[qi] === "number" ? ans[qi] : null;
        return '<div class="bd-quiz__q"><p class="bd-quiz__qt">Q' + (qi + 1) + ". " + E(x.q) + "</p>" +
          '<div class="bd-quiz__opts" role="group" aria-label="Options for question ' + (qi + 1) + '">' +
          x.options.map(function (o, oi) {
            var cls = picked == null ? "" : oi === x.answer ? " is-right"
              : oi === picked ? " is-wrong" : " is-dim";
            return '<button type="button" class="bd-quiz__opt' + cls + '" data-bd-quiz="' +
              mi + ":" + qi + ":" + oi + '"' + (picked != null ? " disabled" : "") +
              ' aria-pressed="' + (picked === oi) + '"><b>' + "ABCD"[oi] + "</b><span>" +
              E(o) + "</span></button>";
          }).join("") + "</div>" +
          (picked != null
            ? '<p class="bd-quiz__fb ' + (picked === x.answer ? "is-right" : "is-wrong") + '">' +
              (picked === x.answer ? "Correct. " : "Not quite -- answer " + "ABCD"[x.answer] + ". ") +
              E(x.explanation || "") + "</p>"
            : "") + "</div>";
      }).join("") + "</div>";
  }
  function paintMsgs() {
    paintCtx(); paintModel(); paintAgenda();
    var box = S.el.querySelector(".bd-msgs");
    var Mchip = memApi(), pend = Mchip && Mchip.pending ? Mchip.pending() : [], notice = Mchip && Mchip.notice ? Mchip.notice() : null;
    // A quiz/critique COMMAND is not confusion (WhatsApp fault 7):
    // never surface "You found Quiz me hard" style proposals.
    var badMem = function (it) {
      return it && /\b(quiz|critique|test me)\b/i.test(String(it.t || "") + " " + String(it.txt || "")) &&
        /confus|hard|struggl|difficult/i.test(String(it.txt || "") + " " + String(it.k || ""));
    };
    if (pend.length && badMem(pend[0])) {
      if (Mchip.decide && !S._badMemDropped) { S._badMemDropped = true; try { Mchip.decide("no"); } catch (e) { /* noop */ } }
      pend = pend.filter(function (it) { return !badMem(it); });
    }
    if (notice && notice.items) notice = { items: notice.items.filter(function (it) { return !badMem(it); }) };
    var chip = pend.length
      ? '<div class="bd-memchip" role="group" aria-label="Remember this?"><span>Remember this for next time? <b>' + E(pend[0].t) + "</b> \u2014 " + E(pend[0].txt) + '</span>' +
        '<span class="bd-memchip__acts"><button type="button" class="bd-chip" data-bd-memdecide="save">Save</button>' +
        '<button type="button" class="bd-chip" data-bd-memdecide="no">No</button>' +
        '<button type="button" class="bd-chip" data-bd-memdecide="never">Never ask</button></span></div>'
      : notice && notice.items && notice.items.length
        ? '<div class="bd-memchip" role="status"><span>Remembered: <b>' + E(notice.items[0].t) + "</b> \u2014 " + E(notice.items[0].txt) + '</span>' +
          '<span class="bd-memchip__acts"><button type="button" class="bd-chip" data-bd-memdecide="undo">Undo</button></span></div>'
        : "";
    var lastA = -1;
    S.msgs.forEach(function (m, i) { if (m.r === "a" && !m.busy) lastA = i; });
    if(lastA>=0) {
      var rendered=S.msgs[lastA],actual=stripMarkers(rendered.t||"");
      if(tracedChatOutputs.get(rendered)!==actual){
        tracedChatOutputs.set(rendered,actual);
        if(actual)blogDetail("chat-output",{surface:"chat",role:"assistant",text:actual});
      }
    }
    var firstMessage = Math.max(0, S.msgs.length - (S.visibleMessages || 80));
    var older = firstMessage ? '<button type="button" class="bd-chip" data-bd="older-messages">Load older messages</button>' : "";
    box.innerHTML = older + S.msgs.slice(firstMessage).map(function (m, i) {
      i += firstMessage;
      // old history included; student words render plain too (stored
      // text untouched, only markdown/LaTeX markers are not shown raw)
      var clean = m.r === "a" ? stripMarkers(m.t)
        : (window.SLBoardDSL && SLBoardDSL.scrubPlain ? SLBoardDSL.scrubPlain(m.t) : m.t);
      if (m.quizPending && !m.quiz) clean = stripQuizAnswers(clean);
      var acts = "";
      if (m.busy) acts = '<div class="bd-msg__acts"><button type="button" class="bd-chip bd-chip--stop" data-bd-stop="1" ' +
        'title="Stop this turn only: cancel the current answer/retry. Chapters stay resumable.">Stop this turn</button></div>';
      // a message that promises Retry always carries the button (defect
      // D: "tap Retry" with no button, incl. after reload from history)
      else if (m.retry || (i === lastA && promisesRetry(clean)))
        acts = '<div class="bd-msg__acts"><button type="button" class="bd-chip bd-chip--retry" data-bd-retry="1">Retry</button></div>';
      return '<div class="bd-msg bd-msg--' + m.r + (m.err ? " bd-msg--err" : "") + '">' +
        (m.r === "a" ? '<span class="bd-msg__who">' + SPARK + "</span>" : "") +
        '<div class="bd-msg__body">' + E(clean).replace(/\n/g, "<br>")
          .replace(/(^|<br>)(Simple first|Deep|Check|Check feedback \(chapter \d+\)):/g,
            '$1<b class="bd-sec">$2:</b>')
          .replace(/(^|<br>)(Chapter \d+ \u00b7 [^<]+?)(<br>|$)/g,
            '$1<b class="bd-sec">$2</b>$3') +
        (m.demo ? ' <span class="bd-badge">Demo</span>' : "") +
        quizHTML(m, i) + acts + "</div></div>";
    }).join("") + chip || '<p class="bd-empty">Ask anything. ' +
      'Simple AI chat.</p>';
    box.scrollTop = box.scrollHeight;
    paintChats();
  }
  function pushMsg(r, t, extra) {
    blog(r === "u" ? "user" : "ai", t);
    S.msgs.push(Object.assign({ r: r, t: r === "a" ? stripMarkers(t) : t }, extra || {}));
    paintMsgs(); save();
  }
  // ---- pack chip (shared with assist.js; hidden if that module is absent) ----
  function packs() { return null; }
  var SLASH = [];
  function parseSlash(q) {
    if (window.SL && SL.assist && SL.assist.slash) return SL.assist.slash.parse(q);
    var m = /^\s*\/(quiz|eli5|deep|exam)\b[ \t:,-]?[ \t]*([\s\S]*)$/i.exec(String(q || ""));
    return m ? { slash: m[1].toLowerCase(), rest: m[2].trim() } : { slash: null, rest: String(q || "") };
  }
  function memApi() { return null; } // Memory archived
  function memoryLines(topic) { var M = memApi(); try { return M ? M.lines(topic).slice(0, 4) : []; } catch (e) { return []; } }
  function boardPrefs(depth) {
    var base = {};
    try { if (window.SL && SL.assist && SL.assist.prefs) base = SL.assist.prefs() || {}; } catch (e) { base = {}; }
    return Object.assign({}, base, { depth: depth });
  }
  function guardCitations(text, j) { // strip invented [Pn] beyond the passages actually sent
    var ps = j && (j.passages || j.ps || j.citations);
    var n = Array.isArray(ps) ? ps.length : (typeof ps === "number" ? ps : 0); // board sends no passages: every [Pn] is invented (server strips too)
    return String(text || "").replace(/\[P(\d+)\]/g, function (m, k) { return +k >= 1 && +k <= n ? m : ""; })
      .replace(/[ \t]{2,}/g, " ").replace(/ +([.,;:])/g, "$1");
  }
  function ensureCheck(prose, lessons, ctx) { // deep + chapter stop-check
    var deep = S.deep || (ctx && ctx.slash === "deep") ||
      (ctx && typeof ctx.chapter === "number");
    if (!deep) return prose;
    if (extractCheck(prose || "")) return prose; // this reply's own Check
    // a Check only inside a caption still belongs to this chapter:
    // surface it in chat instead of reusing an older chapter's
    var q = chapterCheckQ("", lessons,
      ctx && typeof ctx.chapter === "number" ? ctx.chapter : null);
    return (prose ? prose + "\n" : "") + "Check: " + q;
  }
  function paintSlash() { return; // archived

    if (!S || !S.el) return;
    var bar = S.el.querySelector("#bdSlashBar"); if (!bar) {paintMemory();return;}
    bar.innerHTML = SLASH.map(function (x) {
      return '<button type="button" class="bd-chip bd-slashchip' + (S.slash === x.id ? " is-on" : "") +
        '" data-bd-slash="' + x.id + '" aria-pressed="' + (S.slash === x.id) + '" title="' + E(x.sub) + '">' + x.label + "</button>";
    }).join("") + (S.slash ? '<button type="button" class="bd-chip bd-modechip" data-bd-slashclear="1" title="Clear mode">/' + E(S.slash) + " \u00d7</button>" : "");
    paintMemory();
  }
  function paintMemory() { return; // archived

    if (!S || !S.el) return;
    var box = S.el.querySelector("#bdMemBar"); if (!box) return;
    var M = memApi(), items = M ? M.list() : [];
    box.innerHTML = '<span class="bd-mem__lbl">What I remember' + (M && M.off() ? " (paused)" : "") + "</span>" +
      (items.length ? items.slice(0, 2).map(function (it, i) {
        return '<span class="bd-mem__row"><span><b>' + E(it.t) + "</b> " + E(it.txt) + '</span>' +
          '<button type="button" class="bd-chip" data-bd-memforget="' + i + '">Forget</button></span>';
      }).join("") + (items.length > 2 ? '<span class="bd-mem__none">+' + (items.length - 2) + ' more in AI Assist \u00b7 How I teach you</span>' : "") +
        '<button type="button" class="bd-chip" data-bd-memclear="1">Forget everything</button>'
        : '<span class="bd-mem__none">Nothing saved yet.</span>');
  }
  function paintSlashPop() {
    var pop = S && S.el && S.el.querySelector("#bdSlashPop"), inp = S && S.el && S.el.querySelector("#bdIn");
    if (!pop || !inp) return;
    var m = /^\/(\w*)$/.exec(inp.value.trim());
    var rows = m ? SLASH.filter(function (x) { return x.id.indexOf(m[1].toLowerCase()) === 0; }) : [];
    S.slashpop = !!rows.length; pop.hidden = !rows.length;
    pop.innerHTML = rows.map(function (x) {
      return '<button type="button" role="option" class="bd-slashopt" data-bd-slashpick="' + x.id + '"><b>' + x.label + "</b><small>" + E(x.sub) + "</small></button>";
    }).join("");
  }
  function lastBoardQ() {
    for (var i = S.msgs.length - 1; i >= 0; i--) if (S.msgs[i].r === "u" && S.msgs[i].t) return S.msgs[i].t;
    return "";
  }
  function paintPack() { return; // archived

    var bar = S.el && S.el.querySelector("#bdPackBar"); if (!bar) return;
    var P = packs();
    if (!P) { bar.hidden = true; bar.innerHTML = ""; return; }
    var act = P.active("board", lastBoardQ()), pack = act && P.byId(act.id);
    if (!pack) { bar.hidden = true; return; }
    bar.hidden = false;
    var src = act.src === "manual" ? "Manual" : act.src === "server" ? "Active" : ""; // Auto is the model chip below; no duplicate label
    var ov = P.override("board");
    var menu = "";
    if (S.packpop) {
      var rows = [{ id: "", label: "Auto", sub: "Router picks for each question" + (!ov ? " \u00b7 now " + pack.label : "") }].concat(P.forSurface("board"));
      menu = '<div class="bd-packpop" role="dialog" aria-label="Choose pack"><p class="bd-packpop__h">Pack for board</p>' +
        '<ul class="bd-packpop__l" role="listbox" aria-label="Pack">' + rows.map(function (r) {
          var on = (ov || "") === r.id;
          return '<li><button type="button" role="option" aria-selected="' + on + '" class="bd-packopt' + (on ? " is-on" : "") + '" data-bd-pack="' + E(r.id) + '">' + packGlyph(r.id) + '<b>' + E(r.label) + "</b><small>" + E(r.sub) + "</small>" +
            (on ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg>' : "") + "</button></li>";
        }).join("") + "</ul>" +
        '<p class="bd-packpop__f">A manual pack stays for the board until you pick Auto.</p></div>';
    }
    bar.innerHTML = '<button type="button" class="bd-packbtn" id="bdPackBtn" data-bd="pack" aria-haspopup="listbox" aria-expanded="'+!!S.packpop+'" title="Pack: '+E(pack.label)+'" aria-label="Pack: '+E(pack.label)+'">'+packGlyph(pack.id)+'</button>' + menu;
  }
  // ---- asking Assist: streaming, salvage, one repair round, retry -------
  // Timeouts: a slow Gemini think can sit silent for a while, and the backend
  // fallback chain can take longer still, so these are generous; the elapsed
  // ticker + Stop keep it from ever looking dead. __BD_TIMEOUTS is a test hook.
  function askTimeouts() {
    var t = window.__BD_TIMEOUTS || {};
    return { idle: t.idle || 90000, overall: t.overall || 270000 };
  }
  function boardPick() { // the chat's saved model/effort pick; no pick = site default
    try { return window.SL && SL.assist && SL.assist.pick ? SL.assist.pick() : null; }
    catch (e) { return null; }
  }
  /* Context meter: real numbers from j.context when the backend echoes
     them (pct / used+limit tokens / used+limit chars, any spelling);
     otherwise a local estimate from history + agenda + summary + draft
     at ~4 chars/token against a 128k window. Never a stuck ~0% once
     there is history (WhatsApp fault 7). */
  function paintCtx() {
    var el = S && S.el && S.el.querySelector("#bdCtx"); if (!el) return;
    var c = S.ctxInfo || {};
    var num = function () {
      for (var i = 0; i < arguments.length; i++)
        if (typeof arguments[i] === "number" && isFinite(arguments[i])) return arguments[i];
      return null;
    };
    var pct = num(c.pct, c.percent, c.usedPercent, c.usagePercent);
    var used = num(c.usedTokens, c.tokens, c.used, c.promptTokens, c.inputTokens);
    var limit = num(c.limitTokens, c.window, c.maxTokens, c.limit, c.contextWindow);
    var usedChars = num(c.usedChars, c.chars);
    var limitChars = num(c.limitChars, c.maxChars);
    var source = "server";
    if (pct == null && used != null && limit) pct = used / limit * 100;
    if (pct == null && usedChars != null && limitChars) pct = usedChars / limitChars * 100;
    if (pct == null) {
      source = "estimate";
      var chars = (S.summary || "").length +
        (S.agenda ? JSON.stringify(S.agenda).length : 0) +
        S.msgs.reduce(function (n, m) {
          return n + (m.t || "").length + (m.quiz ? JSON.stringify(m.quiz).length : 0);
        }, 0);
      var inp = S.el.querySelector("#bdIn"); if (inp) chars += inp.value.length;
      used = Math.round(chars / 4); limit = 128000;
      pct = chars ? Math.max(0.1, used / limit * 100) : 0;
    }
    pct = Math.max(0, Math.min(100, pct));
    var shown = pct > 0 && pct < 10 ? pct.toFixed(1).replace(/\.0$/, "") : String(Math.round(pct));
    el.querySelector(".bd-ctx__pct").textContent = (source === "estimate" ? "~" : "") + shown + "%";
    el.querySelector(".bd-ctx__bar i").style.width =
      Math.max(pct, pct > 0 ? 2 : 0) + "%";
    el.title = "Context " + shown + "% (" + source +
      (used != null && limit ? ", " + used + " / " + limit + " tokens" : "") + ")";
  }
  // Meta models run server-side only: Assist POSTs to /api/meta on the
  // Cloudflare Worker, which holds the META_API_KEY secret. No API key
  // is entered or stored in this browser. Only the chosen model, effort
  // and model settings persist locally (studylab:meta-server-v1).
  var META_MODELS = ["muse-wonder-1.0", "muse-ember-1.1", "muse-spark-1.3"];
  var META_SEL_KEY = "studylab:meta-server-v1";
  var META_OLD_KEY = "studylab:meta-local-v1"; // pre-Cloudflare local-key record
  function metaSel() {
    try {
      var v = JSON.parse(localStorage.getItem(META_SEL_KEY) || "null");
      if (!v || META_MODELS.indexOf(v.model) < 0) {
        // Migrate the old local-key record: keep model/effort/settings,
        // drop the key itself, then delete the old record below.
        var old = JSON.parse(localStorage.getItem(META_OLD_KEY) || "null");
        if (old) {
          if (old.model === "muse-ember-1.0") old.model = "muse-ember-1.1";
          v = { model: META_MODELS.indexOf(old.model) >= 0 ? old.model : "muse-spark-1.3",
                effort: old.effort || "low", settings: old.settings || {} };
        } else v = { model: "muse-spark-1.3", effort: "low", settings: {} };
        try { localStorage.setItem(META_SEL_KEY, JSON.stringify(v)); } catch (e) {}
      }
      try { localStorage.removeItem(META_OLD_KEY); } catch (e) {}
      if (["low", "medium", "high", "max"].indexOf(v.effort) < 0) v.effort = "low";
      if (!v.settings || typeof v.settings !== "object") v.settings = {};
      return v;
    } catch (e) { return { model: "muse-spark-1.3", effort: "low", settings: {} }; }
  }
  function saveMetaSel(patch) {
    var v = Object.assign({}, metaSel(), patch);
    try { localStorage.setItem(META_SEL_KEY, JSON.stringify(v)); } catch (e) {}
    return v;
  }
  // Model settings mirror the dev.meta.ai playground: Temperature,
  // Max tokens, Top P, Reasoning effort, Streaming, Web search, and
  // Advanced (example messages, Response format, Tools). All wired to
  // the Meta Responses API: web search = tools:[{type:"web_search"}]
  // search grounding, response format = text.format, tools = flat
  // function tools. A user-defined function has no local code attached,
  // so if the model calls one the call is shown honestly, not executed.
  function metaSettings(lm) {
    var d = { temperature: 0.4, top_p: 0.95, max_output_tokens: 2500, stream: true,
      web_search: false, response_format: "text", response_schema: "",
      examples: [], tools: [] };
    var s = lm && lm.settings && lm.settings[lm.model] || {};
    var examples = (Array.isArray(s.examples) ? s.examples : []).slice(0, 8)
      .map(function (e) { return { role: ["system", "developer", "user", "assistant"]
          .indexOf(e && e.role) >= 0 ? e.role : "user",
        content: String(e && e.content || "").slice(0, 2000) }; });
    var tools = (Array.isArray(s.tools) ? s.tools : []).slice(0, 8)
      .map(function (t) { return { name: String(t && t.name || "").slice(0, 64),
        description: String(t && t.description || "").slice(0, 500),
        parameters: String(t && t.parameters || "").slice(0, 4000) }; });
    return { temperature: typeof s.temperature === "number" ? s.temperature : d.temperature,
      top_p: typeof s.top_p === "number" ? s.top_p : d.top_p,
      max_output_tokens: typeof s.max_output_tokens === "number" ? s.max_output_tokens : d.max_output_tokens,
      stream: typeof s.stream === "boolean" ? s.stream : d.stream,
      web_search: s.web_search === true,
      response_format: ["text", "json_object", "json_schema"].indexOf(s.response_format) >= 0
        ? s.response_format : "text",
      response_schema: String(s.response_schema || "").slice(0, 8000),
      examples: examples, tools: tools };
  }
  function saveMetaSettings(patch) {
    var lm = metaSel();
    lm.settings = lm.settings || {};
    lm.settings[lm.model] = Object.assign({}, metaSettings(lm), patch);
    saveMetaSel({ settings: lm.settings });
  }
  function paintMetaSettings(force) {
    var box = S && S.el && S.el.querySelector("#bdMetaSettings");
    if (!box) return;
    if (!force && box.contains(document.activeElement)) return; // keep typing
    var lm = metaSel();
    var set = metaSettings(lm);
    var effort = ["low", "medium", "high", "max"].indexOf(lm.effort) >= 0 ? lm.effort : "low";
    var adv = !!(S && S.metaAdvanced);
    var exHtml = set.examples.map(function (e, i) {
      return '<div class="bd-meta-adv__item">' +
        '<label>Example message ' + (i + 1) + ' role<select data-meta-example-role="' + i + '">' +
        ["user", "assistant", "system", "developer"].map(function (r) {
          return '<option value="' + r + '"' + (e.role === r ? " selected" : "") + ">" + r + "</option>";
        }).join("") + "</select></label>" +
        '<label>Message<textarea data-meta-example-text="' + i + '" rows="2" maxlength="2000" ' +
        'placeholder="Example message sent before the chat history">' + E(e.content) + "</textarea></label>" +
        '<button type="button" class="bd-chip" data-bd="meta-example-remove" data-i="' + i + '">Remove message</button></div>';
    }).join("");
    var toolHtml = set.tools.map(function (t, i) {
      return '<div class="bd-meta-adv__item">' +
        '<label>Tool name<input data-meta-tool-name="' + i + '" type="text" maxlength="64" value="' + E(t.name) + '" placeholder="get_weather"></label>' +
        '<label>Description<input data-meta-tool-desc="' + i + '" type="text" maxlength="500" value="' + E(t.description) + '" placeholder="What this tool does"></label>' +
        '<label>Parameters (JSON Schema)<textarea data-meta-tool-params="' + i + '" rows="3" maxlength="4000" ' +
        'placeholder="{\"type\":\"object\",\"properties\":{}}">' + E(t.parameters) + "</textarea></label>" +
        '<button type="button" class="bd-chip" data-bd="meta-tool-remove" data-i="' + i + '">Remove tool</button></div>';
    }).join("");
    box.innerHTML = '<p class="bd-pane__sec">Model settings</p>' +
      '<div class="bd-pane__storage bd-meta-settings">' +
      '<p><b>' + E(lm.model) + '</b></p>' +
      '<label>Temperature<input data-meta-set="temperature" type="number" min="0" max="2" step="0.1" value="' + set.temperature + '"></label>' +
      '<label>Max tokens<input data-meta-set="max_output_tokens" type="number" min="64" max="32000" step="64" value="' + set.max_output_tokens + '"></label>' +
      '<label>Top P<input data-meta-set="top_p" type="number" min="0" max="1" step="0.05" value="' + set.top_p + '"></label>' +
      '<label>Reasoning effort<select data-meta-effort>' +
      ["low", "medium", "high", "max"].map(function (v) {
        return '<option value="' + v + '"' + (effort === v ? " selected" : "") + ">" +
          v.charAt(0).toUpperCase() + v.slice(1) + "</option>";
      }).join("") + "</select></label>" +
      '<label class="bd-meta-settings__row"><input data-meta-set="stream" type="checkbox"' +
        (set.stream ? " checked" : "") + '>Streaming</label>' +
      '<label class="bd-meta-settings__row"><input data-meta-set="web_search" type="checkbox"' +
        (set.web_search ? " checked" : "") + '>Web search</label>' +
      (set.web_search ? '<p>Web search on: Meta search grounding; the model decides when to search and sources are listed under the answer.</p>' : "") +
      '<button type="button" class="bd-chip bd-meta-adv__toggle" data-bd="meta-advanced" aria-expanded="' + adv + '">Advanced ' + (adv ? "\u2212" : "+") + "</button>" +
      (adv ?
        '<div class="bd-meta-adv">' +
        "<p><b>Add message / example</b></p>" + exHtml +
        '<button type="button" class="bd-chip" data-bd="meta-example-add">Add message</button>' +
        '<label>Response format<select data-meta-set="response_format">' +
        [["text", "Text"], ["json_object", "JSON object"], ["json_schema", "JSON schema"]].map(function (o) {
          return '<option value="' + o[0] + '"' + (set.response_format === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
        }).join("") + "</select></label>" +
        (set.response_format === "json_schema"
          ? '<label>JSON schema<textarea data-meta-set="response_schema" rows="4" maxlength="8000" placeholder="{\"type\":\"object\",\"properties\":{}}">' + E(set.response_schema) + "</textarea></label>"
          : "") +
        "<p><b>Tools</b></p>" + toolHtml +
        '<button type="button" class="bd-chip" data-bd="meta-tool-add">Add tool</button>' +
        "<p>Function tools are sent to the Meta API. No local code is attached to them here, so if the model calls one, the call is shown in the chat and logged \u2014 not executed.</p>" +
        "</div>" : "") +
      "</div>";
  }
  function diag(stage, error) {
    if (!S) return;
    var lm = metaSel();
    S.lastDiag = { stage: stage, error: error ? String(error).slice(0, 300) : "",
      model: lm ? lm.model : (boardPick() && boardPick().model) || "auto",
      effort: (boardPick() && boardPick().effort) || (lm && lm.effort) || "low",
      verifier: S.lastGeoIssues && S.lastGeoIssues.length
        ? S.lastGeoIssues.map(function (g) { return g.message; }).join("; ") : "",
      at: new Date().toLocaleTimeString() };
    blog("state", stage + (error ? " | error: " + error : "") +
      " | model=" + S.lastDiag.model + " effort=" + S.lastDiag.effort +
      (S.lastDiag.verifier ? " | verifier: " + S.lastDiag.verifier : ""));
  }
  // ---- live log: every tap/action/tab/chat/AI reply/error/state ----
  // Stored only in this browser (localStorage), exportable as a file.
  // API keys are never logged: key fields log name only, values redacted.
  var BOARD_LOG_KEY = "studylab:board-log-v1";
  // Backend sync: batches go to POST /api/log on the Cloudflare Worker
  // (KV binding LOGS). Local log/export are unchanged; if the Worker has
  // no KV bound (501) or this host has no backend (GitHub Pages), sync
  // reports that in the Live log panel and stays local-only. No API key
  // is ever sent: entries are the same redacted rows shown locally.
  var BOARD_LOG_SESSION_KEY = "studylab:board-log-session-v1";
  var BOARD_LOG_SYNCED_KEY = "studylab:board-log-synced-v1";
  var blogSync = { status: "Backend sync: not tried yet.", timer: 0, busy: false, seq: 0 };
  function blogSessionId() {
    try {
      var v = localStorage.getItem(BOARD_LOG_SESSION_KEY);
      if (!v || !/^[A-Za-z0-9_-]{1,64}$/.test(v)) {
        v = "s-" + Date.now().toString(36) + "-" +
          Math.random().toString(36).slice(2, 10);
        localStorage.setItem(BOARD_LOG_SESSION_KEY, v);
      }
      return v;
    } catch (e) { return "s-ephemeral"; }
  }
  function blogSetSync(text) {
    if (blogSync.status === text) return;
    blogSync.status = text; paintLog();
  }
  function blogScheduleSync() {
    if (blogSync.timer) return;
    blogSync.timer = setTimeout(function () { blogSync.timer = 0; blogFlushSync(); }, 4000);
  }
  function blogFlushSync() {
    if (blogSync.busy || typeof fetch !== "function") return;
    var rows = blogRead(), syncedId = "";
    try { syncedId = localStorage.getItem(BOARD_LOG_SYNCED_KEY) || ""; } catch (e) {}
    var start = 0;
    if (syncedId) {
      var idx = -1;
      for (var i = rows.length - 1; i >= 0; i--) if (rows[i].id === syncedId) { idx = i; break; }
      start = idx >= 0 ? idx + 1 : 0; // unknown marker: resend, server dedupes
    }
    var batch=[], bytes=0;
    for(var i=start;i<rows.length&&batch.length<100;i++){
      var n=new TextEncoder().encode(JSON.stringify(rows[i])).length+2;
      if(batch.length&&bytes+n>44000)break;
      batch.push(rows[i]);bytes+=n;
    }
    if (!batch.length) return;
    blogSync.busy = true;
    fetch("/api/log", { method: "POST", keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: blogSessionId(), entries: batch }) })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          blogSync.busy = false;
          if (r.ok && d.stored) {
            try { localStorage.setItem(BOARD_LOG_SYNCED_KEY, batch[batch.length - 1].id); } catch (e) {}
            blogSetSync("Backend sync: on — last synced " +
              new Date().toLocaleTimeString() + " (" + d.total + " entries on server).");
            if (blogRead().length > start + batch.length) blogScheduleSync();
          } else if (r.status === 501) {
            blogSetSync("Backend sync: not configured on server yet (LOGS KV) — local only.");
          } else if (r.status === 404) {
            blogSetSync("Backend sync: unavailable on this host — open the Cloudflare link. Local only here.");
          } else {
            blogSetSync("Backend sync: failed (" + r.status + ") — local log kept, will retry.");
          }
        });
      })
      .catch(function () {
        blogSync.busy = false;
        blogSetSync("Backend sync: unreachable — local log kept, will retry.");
      });
  }
  function blogRedact(t,limit) {
    t=String(t==null?"":t);
    t=t.replace(/Bearer\s+[^\s"']+/gi,"Bearer [REDACTED]")
      .replace(/\b(?:sk|api[_-]?key)[-_][A-Za-z0-9._-]{8,}/gi,"[REDACTED-KEY]")
      .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,"[REDACTED-KEY]")
      .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{16,}|github_pat_[A-Za-z0-9_]{16,}|AIza[A-Za-z0-9_-]{20,})\b/g,"[REDACTED-KEY]")
      .replace(/((?:\\?["'])?(?:api[_ -]?key|authorization|password|secret|client[_ -]?secret|private[_ -]?key|credential|token|access[_ -]?token|refresh[_ -]?token)(?:\\?["'])?\s*[:=]\s*)(?:\\"[^\n]*?\\"|"[^"]*"|'[^']*'|[^\s,;}]+)/gi,"$1[REDACTED]");
    return limit===0?t:t.slice(0,limit||4000);
  }
  function traceEntries(kind,value) {
    var text=blogRedact(typeof value==="string"?value:JSON.stringify(value,function(k,v){return /^(?:api[_ -]?key|authorization|password|secret|client[_ -]?secret|private[_ -]?key|credential|token|access[_ -]?token|refresh[_ -]?token)$/i.test(k)?"[REDACTED]":typeof v==="string"?blogRedact(v,0):v;}),0);
    if(!text.trim())return [];
    var cap=3300,n=Math.ceil(text.length/cap),entries=[];
    for(var i=0;i<n;i++)entries.push({kind:kind,text:(n>1?"part "+(i+1)+"/"+n+" ":"")+text.slice(i*cap,(i+1)*cap)});
    return entries;
  }
  function blogDetail(kind,value) { blogBatch(traceEntries(kind,value)); }
  function boardTraceSnapshot() {
    var rows=Object.create(null);
    sceneElements().forEach(function(e){
      if(e.customData&&e.customData.slPulse)return;
      rows[e.id]={id:e.id,type:e.type,text:e.text||(e.label&&e.label.text)||e.name||"",
        x:e.x,y:e.y,width:e.width,height:e.height,angle:e.angle||0,
        from:e.startBinding&&e.startBinding.elementId||e.start&&e.start.id||null,
        to:e.endBinding&&e.endBinding.elementId||e.end&&e.end.id||null,
        container:e.containerId||null,frame:e.frameId||null,
        labelFor:e.customData&&e.customData.slLabelFor||null,stroke:e.strokeColor,fill:e.backgroundColor};
    });
    return rows;
  }
  function boardTraceDiff(before,after,turn) {
    var added=[],updated=[],removed=[];
    Object.keys(after).forEach(function(id){
      var a=after[id],b=before[id];if(!b)added.push(a);else if(JSON.stringify(a)!==JSON.stringify(b))updated.push({before:b,after:a});
    });Object.keys(before).forEach(function(id){if(!after[id])removed.push(before[id]);});
    var events=traceEntries("board-output",{surface:"board",turn:turn,added:added.length,updated:updated.length,removed:removed.length});
    added.forEach(function(e){events=events.concat(traceEntries("board-write",{surface:"board",turn:turn,change:"added",element:e}));});
    updated.forEach(function(e){events=events.concat(traceEntries("board-write",{surface:"board",turn:turn,change:"updated",element:e}));});
    removed.forEach(function(e){events=events.concat(traceEntries("board-write",{surface:"board",turn:turn,change:"removed",element:e}));});
    blogBatch(events);
  }
  var tracedChatOutputs=new WeakMap();
  function safeExistingLog(kind,text) {
    text=String(text==null?"":text);
    // Legacy PR logs included the entire function arguments and arbitrary
    // input values. Their shape is not reliable enough to redact field-by-field.
    text=text.replace(/tool call requested:\s*([A-Za-z0-9_.-]{1,64})\([\s\S]*$/i,
      "Tool call requested: $1 (legacy argument values omitted)");
    if(kind==="change" && / = /.test(text))text=text.split(" = ")[0]+" (legacy input value omitted)";
    return blogRedact(text,0);
  }
  function summarizeFunctionArguments(raw) {
    // User-defined tool argument values (and arbitrary key names) may hold
    // secrets even when they don't look like known token types. Only shape
    // and size are recorded; do not retain raw argument JSON in fnCalls.
    var val=raw, chars=typeof raw==="string"?raw.length:0;
    try{if(typeof raw==="string")val=JSON.parse(raw);}catch(e){return {format:"unparsed",chars:chars,valuesLogged:false};}
    var type=val===null?"null":Array.isArray(val)?"array":typeof val;
    var summary={format:type,chars:chars,valuesLogged:false};
    if(type==="object"&&val){summary.fields=Object.keys(val).length;summary.types={};
      Object.values(val).forEach(function(v){var t=v===null?"null":Array.isArray(v)?"array":typeof v;summary.types[t]=(summary.types[t]||0)+1;});}
    if(type==="array")summary.items=val.length;
    return summary;
  }
  function safeToolName(name) {
    name=String(name||"tool");
    return /^[A-Za-z0-9_.-]{1,64}$/.test(name)&&blogRedact(name,0)===name?name:"tool";
  }
  function safeChangeSummary(t) {
    var name=t.getAttribute("data-meta-set")||t.id||t.tagName;
    var key=String(t.getAttribute("data-meta-set")||"");
    // Allow only numeric/boolean built-in settings; free-form examples,
    // tool schemas, passwords and learner inputs are never logged by the
    // generic change handler. The actual submitted task is logged separately.
    if(["temperature","top_p","max_output_tokens"].indexOf(key)>=0&&Number.isFinite(Number(t.value)))
      return key+" (numeric setting "+Number(t.value)+")";
    if(["stream","web_search"].indexOf(key)>=0&&t.type==="checkbox")return key+" (enabled "+!!t.checked+")";
    return String(name).slice(0,80)+" (input value omitted; type "+String(t.type||t.tagName).slice(0,24)+")";
  }
  function safeLogHref(href) {
    try{var u=new URL(href,location.href);return u.origin+" (path/query omitted)";}
    catch(e){return "[link omitted]";}
  }
  function blogRead() {
    try { var v = JSON.parse(localStorage.getItem(BOARD_LOG_KEY) || "[]");
      if(!Array.isArray(v))return [];
      var changed=false;var safe=v.map(function(r){if(r.safeVersion===2)return r;changed=true;return Object.assign({},r,{t:safeExistingLog(r.k,r.t),safeVersion:2});});
      if(changed)try{localStorage.setItem(BOARD_LOG_KEY,JSON.stringify(safe));}catch(e){}return safe; } catch (e) { return []; }
  }
  function blogBatch(entries) {
    if(!entries.length)return;
    try {
      var rows=blogRead(), appended=false;
      entries.forEach(function(entry){
        var kind=entry.kind,text=blogRedact(safeExistingLog(kind,entry.text));if(!text.trim())return;
        var last=rows[rows.length-1];if(last&&last.k===kind&&last.t===text)return;
        rows.push({id:Date.now().toString(36)+"-"+(++blogSync.seq)+"-"+Math.random().toString(36).slice(2,8),
          at:new Date().toISOString(),k:kind,t:text,safeVersion:2,
          chat:S&&S.chatId?String(S.chatId).slice(0,40):"",
          turn:S?String(S.askSeq||0):"",
          phase:S&&S.teacherSession?S.teacherSession.phase||"":"",
          pendingCheck:!!(S&&S.teacherSession&&S.teacherSession.pendingCheck),
          awaiting:S&&S.agenda?(S.agenda.awaitingCheck!=null?S.agenda.awaitingCheck:S.agenda.conceptWait!=null?S.agenda.conceptWait:null):null,
          busy:!!(S&&S.busy)});
        appended=true;
      });
      if(!appended)return;
      if(rows.length>800)rows=rows.slice(-800);
      try{localStorage.setItem(BOARD_LOG_KEY,JSON.stringify(rows));}
      catch(e){ // localStorage quota: keep the newest evidence and expose retention.
        rows=rows.slice(-Math.min(rows.length,400));
        localStorage.setItem(BOARD_LOG_KEY,JSON.stringify(rows));
        blogSync.status="Local log quota reached; older entries trimmed. Export the recent trace.";
      }
      paintLog();blogScheduleSync();
    }catch(e){}
  }
  function blog(kind,text) { blogBatch([{kind:kind,text:text}]); }
  function blogText() {
    return blogRead().map(function (r) {
      return r.at + " [" + r.k + "]" +
        (r.chat ? " chat="+r.chat : "") + (r.turn ? " turn="+r.turn : "") +
        (r.phase ? " phase=" + r.phase : "") +
        (r.pendingCheck ? " pendingCheck=1" : "") +
        (r.awaiting != null ? " awaiting=" + r.awaiting : "") +
        (r.busy ? " busy=1" : "") + " " + r.t;
    }).join("\n");
  }
  function paintLog() {
    var box = S && S.el && S.el.querySelector("#bdLogBox");
    if (!box) return;
    if (blogSync.status.indexOf("not tried") >= 0) blogScheduleSync();
    var rows = blogRead();
    box.innerHTML = '<p class="bd-pane__sec">Live log</p>' +
      '<div class="bd-pane__storage bd-log"><p>Detailed trace: chat output, actual board writes, tool targets/results, timing and errors. Free-form setting values and custom function argument values are omitted. Known credential patterns are redacted.</p>' +
      '<pre class="bd-log__pre" aria-label="Live log">' +
      E(rows.slice(-40).map(function (r) {
        return r.at.slice(11, 19) + " [" + r.k + "] " + r.t.slice(0, 300);
      }).join("\n") || "Nothing logged yet.") + '</pre>' +
      '<div class="bd-pane__storage-acts">' +
      '<button type="button" class="bd-chip" data-bd="log-export">Export log file</button>' +
      '<button type="button" class="bd-chip" data-bd="log-copy">Copy log</button>' +
      '<button type="button" class="bd-chip" data-bd="log-clear">Clear log</button>' +
      '</div><p>' + rows.length + ' entries saved.</p>' +
      '<p data-bd-log-sync role="status">' + E(blogSync.status) + '</p></div>';
    var pre = box.querySelector(".bd-log__pre");
    if (pre) pre.scrollTop = pre.scrollHeight;
  }
  // Meta mark: Simple Icons meta.svg, blob d9a1631d1a704ffa2d0c7dd79eb5270e4a8f2dca (CC0; trademark remains Meta's).
  function metaModelMark() { return '<svg class="kc-meta-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z"/></svg>'; }
  function actualMetaModel(model, provider) {
    return !!((model && model.metaReasoning === true) || (provider && provider.id === "meta"));
  }
  function effortChoices(model, selected, allowed) {
    var levels = model && Array.isArray(model.efforts) ? Array.from(new Set(model.efforts.filter(function(v){return typeof v === "string" && !!v;}))) : [];
    if (model && model.metaReasoning === true) levels = ["low","medium","high","max"].filter(function(v){return levels.indexOf(v)>=0;}); else if(Array.isArray(allowed)) levels=levels.filter(function(v){return allowed.indexOf(v)>=0;});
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
  function setBoardEffortOpen(open, focus, last) {
    if (!S || !S.el) return;
    var menu = S.el.querySelector("#bdEffortMenu"), trigger = S.el.querySelector("#bdEffortBtn");
    if (!menu || !trigger) return;
    open = !!open && !trigger.disabled;
    S.effortpop = open;
    if (open) { S.modelpop = false; var mp=S.el.querySelector("#bdModelPop"), mb=S.el.querySelector(".bd-modelbtn"); if(mp)mp.hidden=true; if(mb)mb.setAttribute("aria-expanded","false"); }
    menu.hidden = !open; trigger.setAttribute("aria-expanded", String(open));
    if (focus) {
      var target = open ? (last ? menu.querySelector("[role=option]:last-of-type") : menu.querySelector('[aria-selected="true"]') || menu.querySelector("[role=option]")) : trigger;
      if(target) target.focus();
    }
  }
  function boardEffortKey(e) {
    var t = e.target, chip = t && t.closest && t.closest(".bd-effort-chip");
    if (!chip || !S) return false;
    if (e.key === "Escape" && S.effortpop) { e.preventDefault(); e.stopPropagation(); setBoardEffortOpen(false,true); return true; }
    if (t.id === "bdEffortBtn" && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); setBoardEffortOpen(true,true,e.key==="ArrowUp"); return true; }
    var menu = chip.querySelector("#bdEffortMenu");
    if (!menu || menu.hidden) return false;
    var opts = Array.from(menu.querySelectorAll("[role=option]")), next = effortKeyIndex(e.key, opts.indexOf(t),opts.length);
    if (next>=0) {e.preventDefault(); opts[next].focus(); return true;}
    if ((e.key==="Enter"||e.key===" ") && opts.indexOf(t)>=0) {e.preventDefault(); t.click(); return true;}
    return false;
  }
  function paintModel() {
    var btn = S && S.el && S.el.querySelector(".bd-modelbtn"); if (!btn) return;
    var pick = boardPick(), info = S.modelInfo || (window.SL && SL.assist && SL.assist.modelInfo ? SL.assist.modelInfo() : null);
    if (!S.modelFetch && (!S.modelFetchedAt || Date.now() - S.modelFetchedAt >= 5000)) {
      var modelMine = S, owner = SLSync.capture();
      if (SLSync.current(owner)) {
        S.modelFetch = true;
        S.modelFetchedAt = Date.now();
        fetch("/api/tutor?info=1&for=assist", { credentials: "same-origin", cache: "no-store", headers: { "x-assist-owner": String(owner.id) } })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (j) {
            if (!j || S !== modelMine || !SLSync.current(owner)) return;
            S.modelInfo = { model: j.model || "", choices: j.choices || { models: [], efforts: [] }, providers: j.providers || [] };
            if (SL.assist && SL.assist.setSharedModelInfo) SL.assist.setSharedModelInfo(S.modelInfo);
            paintModel();
          }).catch(function () {}).finally(function () { modelMine.modelFetch = false; });
      }
    }
    var name = pick && (pick.model || pick.provider) ? "Model unavailable" : "Auto";
    if (name === "Auto" && !(info && info.choices && (info.choices.models || []).length)) name = metaSel().model;
    if (pick && pick.provider && info) { var pv = (info.providers || []).filter(function (x) { return x.id === pick.provider; })[0]; name = pv && pv.available ? (pv.label || pv.id) : "Model unavailable"; }
    else if (pick && pick.model && info) { var m = (info.choices.models || []).filter(function (x) { return x.id === pick.model; })[0]; name = m ? (m.name || m.id) : "Model unavailable"; }
    btn.querySelector(".bd-model-name").textContent = name;
    btn.title = "Model: " + name + (name === "Auto" ? " (site default picks)" : ""); btn.setAttribute("aria-label", btn.title);
    btn.setAttribute("aria-expanded", String(!!S.modelpop));
    var pop = S.el.querySelector("#bdModelPop"); if (!pop) return;
    var models = info && info.choices ? info.choices.models || [] : [];
    var selected = pick && models.find(function (m) { return m.id === pick.model; });
    var provider = pick && pick.provider && info && (info.providers || []).find(function(p){return p.id===pick.provider;});
    var meta = actualMetaModel(selected,provider), brand = btn.querySelector(".bd-model-brand");
    btn.classList.toggle("is-meta-model", meta); if(brand)brand.hidden=!meta;
    var choice = effortChoices(selected,pick && pick.effort,info && info.choices && info.choices.efforts || []);
    // Meta via /api/meta (no backend model list): still show the full
    // Low/Medium/High/Max picker, default Low, saved with the selection.
    if (!choice.values.length) {
      var lv = ["low","medium","high","max"];
      var curEffort = (pick && pick.effort) || metaSel().effort || "low";
      choice = { values: lv, value: lv.indexOf(curEffort) >= 0 ? curEffort : "low" };
      meta = true; btn.classList.add("is-meta-model"); if (brand) brand.hidden = false;
    }
    var effortChip = S.el.querySelector(".bd-effort-chip"), effortBtn = S.el.querySelector("#bdEffortBtn"), effortMenu = S.el.querySelector("#bdEffortMenu");
    if (effortChip && effortBtn && effortMenu) {
      effortChip.hidden = !choice.values.length; effortBtn.disabled = !!S.busy;
      effortBtn.querySelector(".kc-effort-label").textContent = effortName(choice.value);
      effortBtn.setAttribute("aria-label","Reasoning effort: "+effortName(choice.value));
      var html = '<div class="kc-menu-heading">Reasoning effort</div><div class="kc-menu-caption">Faster to deeper reasoning</div>' +
        choice.values.map(function(v){var on=v===choice.value;return '<button type="button" role="option" tabindex="-1" aria-selected="'+on+'" class="kc-effort-option'+(on?' is-on':'')+'" data-bd-effort-value="'+E(v)+'"><span>'+E(effortName(v))+'</span>'+(on?'<span class="kc-check" aria-hidden="true">✓</span>':'')+'</button>';}).join("");
      if(effortMenu._kcHTML!==html){effortMenu.innerHTML=html;effortMenu._kcHTML=html;}
      S.effortChoices=choice.values;
      if(!choice.values.length||S.busy||S.modelpop) setBoardEffortOpen(false,false);
    }
    if (!S.modelpop) { pop.hidden = true; pop.innerHTML = ""; return; }
    var provs = (info && info.providers ? info.providers : []).filter(function (x) { return x.id !== "auto"; })
      .map(function (x) { return { prov: x.id, name: x.label || x.id, sub: x.available ? (x.model || "Ready") : "Not set up on the server", dis: !x.available }; });
    pop.hidden = false;
    pop.innerHTML = (models.length || provs.length ? [{ id: "", name: "Auto", sub: "Site default" }] : []).concat(provs).concat(models.map(function (m) { return { id: m.id, name: m.name || m.id, sub: m.id }; }))
      .map(function (r) { var on = r.prov ? !!(pick && pick.provider === r.prov) : !(pick && pick.provider) && ((pick && pick.model) || "") === r.id;
        return '<button type="button" role="option" aria-selected="' + on + '"' + (r.dis ? " disabled" : "") + ' class="bd-modelopt' + (on ? " is-on" : "") + '" ' + (r.prov ? 'data-bd-provider="' + E(r.prov) + '"' : 'data-bd-model="' + E(r.id) + '"') + '><b>' + E(r.name) + "</b><small>" + E(r.sub) + "</small></button>"; }).join("") +
      META_MODELS.map(function (m) { var on = metaSel().model === m;
        return '<button type="button" role="option" aria-selected="' + on + '"' + (S.busy ? " disabled" : "") +
          ' class="bd-modelopt' + (on ? " is-on" : "") + '" data-bd-meta-model="' + E(m) + '"><b>' + E(m) +
          '</b><small>Meta via Cloudflare /api/meta</small></button>'; }).join("");
  }
  function errorText(j) { // plain words for every failure shape; never a raw code
    if (!j) return "AI Assist could not answer just now. Check your connection, then Retry.";
    var e = String(j.error || j.detail || "");
    if (e === "aborted") return "Stopped. Tap Retry when you are ready.";
    if (e === "timeout") return "The model took too long and stopped answering. Tap Retry \u2014 a shorter topic is faster.";
    if (e === "empty") return "The model finished without saying anything (empty answer). Tap Retry.";
    if (e === "canvas_empty" || e === "canvas-erased" || e === "empty-canvas")
      return "The canvas is empty \u2014 the drawing was erased or did not land, so there was nothing to verify. Tap Retry to draw it again.";
    if (e === "length" || e === "truncated" || e === "incomplete-provider-response")
      return "The model used its output limit while reasoning and returned no complete answer (finish_reason=length). Lower the effort or tap Retry.";
    var reason = String(j.reason || j.detail || "");
    if (reason && /\s/.test(reason)) {
      var cleanR = stripMarkers(reason);
      return cleanR + (/retry|try again/i.test(cleanR) ? "" : " Tap Retry.");
    }
    if (e === "incomplete-drawing")
      return "The drawing reply was incomplete and could not be verified on the canvas. Tap Retry.";
    if (e === "missing-teacher-decision" || e === "teacher-loop-incomplete" ||
        e === "teacher-loop-failed" || e === "model_failed")
      return "The model did not return a usable teaching step for the board. Tap Retry.";
    if (e === "inspect_failed" || e === "geometry_postflight")
      return "The drawing could not be verified on the actual canvas. Tap Retry to repair it once.";
    if (e === "credits" || /credits are exhausted/i.test(e))
      return "AI is temporarily unavailable \u2014 the model credits are exhausted and the admin has been notified. Try again later, or play a demo below.";
    if (j._status === 429 || e === "limit")
      return "You have used today\u2019s " + (j.limit || "") + " AI answers. They come back tomorrow (the admin can raise the limit). The demos below still work offline.";
    if (j._status === 401) return "Your login has ended. Reload the page and log in again.";
    if (j._status === 403) return "The admin turned AI off for your account.";
    if (e === "not-configured" || /GEMINI_API_KEY|api[_ ]?key (is )?(missing|invalid|not)/i.test(e))
      return "AI is not connected yet \u2014 the Gemini key is not set up on the server. Site owner: add GEMINI_API_KEY as a Cloudflare Pages secret, then redeploy. The demos below still work offline.";
    if (j._status === 413) return "That was too long to send. Ask about a smaller part.";
    if (e && /\s/.test(e) && !/^[a-z_]+$/.test(e)) {
      var cleanE = stripMarkers(e);
      return cleanE + (/retry|try again/i.test(cleanE) ? "" : " Tap Retry.");
    }
    return "AI Assist could not answer just now. Tap Retry in a moment \u2014 the demos below still work offline.";
  }
  function compileBlocks(text, ctx) {
    var ex = window.SLBoardDSL.extract(stripPageTags(text));
    var continuation = !!(ctx && (ctx.continuation || ctx.checkGrade ||
      (typeof ctx.chapter === "number" && S.boardChapter === ctx.chapter))) && !!S.dsl;
    // N4: compile ONLY the new block, validated against exact live board
    // ids. Merging the full old DSL and recomputing its layout (the old
    // mergeDSL path) moved previous concepts and forced a remount; the
    // native transaction patches the persistent scene instead.
    var obs = boardObservation();
    var knownIds = obs ? obs.elements.map(function (e) { return e.id; })
      .concat(obs.relations.map(function (r) { return r.id; })) : [];
    // Compile each block ONCE and reuse the result (errors included),
    // even when it produced no elements.
    var compiledAll = ex.blocks.map(function (b) {
      return { compiled: window.SLBoardDSL.compile(b, { knownIds: knownIds }),
               dsl: b, rawDsl: b, continuation: continuation };
    });
    var lessons = compiledAll.filter(function (l) {
      return l.compiled.all.length; });
    var errs = [];
    compiledAll.forEach(function (l) { errs = errs.concat(l.compiled.errors); });
    return { ex: ex, lessons: lessons, errors: errs };
  }
  // Chat vs board captions (fix-long2 B duplicate fault): the player
  // caption is the step-by-step teaching; chat must NOT repeat those
  // captions verbatim. Chat keeps the model's prose intro (with any
  // caption-duplicating lines removed), a one-line board index (title +
  // step count + main boxes), and the Check question. Replay re-reads
  // captions on the board, where they belong.
  function normText(t) {
    return String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }
  function composeLessonText(prose, lessons, chapter) {
    var clean = stripMarkers(prose || ""), check = "";
    clean = clean.split("\n").filter(function (line) {
      return !/^\s*On the board\s*:/i.test(line) &&
        !/^\s*Chapter\s+\d+\s*[\u00b7\u2014:-]/i.test(line);
    }).join("\n").trim();
    // the LAST Check: is this chapter's; earlier Check lines are stale
    var cq = extractCheck(clean);
    if (cq) check = "Check: " + cq;
    clean = clean.split("\n").filter(function (line) {
      return !/^\s*Check\s*:/i.test(line);
    }).join("\n").trim()
      .replace(/\s+Check\s*:[^\n]*$/i, "").trim();
    // Simple-then-Deep sections on their own lines, headings normalised
    clean = clean.replace(/^\s*Simple\s*:/gim, "Simple first:")
      .replace(/([^\n])\s+(Simple first|Deep)\s*:/gi, "$1\n$2:");
    var captions = [];
    (lessons || []).forEach(function (l) {
      l.compiled.steps.forEach(function (st) {
        var n = normText(cleanNarration(st.narration || ""));
        if (n.length >= 24) captions.push(n);
      });
    });
    // drop prose lines/sentences that repeat a caption (verbatim or
    // near-verbatim containment either way)
    var kept = clean.split(/\n+/).map(function (line) {
      return (line.match(/[^.!?]+[.!?]+\s*|[^.!?]+$/g) || [line]).map(function (sent) {
        var n = normText(sent);
        if (n.length < 24) return sent;
        var dup = captions.some(function (c) {
          return n === c || n.indexOf(c) >= 0 || c.indexOf(n) >= 0;
        });
        if (!dup) return sent;
        var head = /^\s*(Simple first|Deep)\s*:/i.exec(sent);
        return head ? head[1] + ":" : ""; // keep the section heading visible
      }).filter(Boolean).join(" ");
    }).filter(function (line) { return line.trim(); }).join("\n").trim();
    var index = (lessons || []).map(function (l) {
      var boxes = [];
      (l.compiled.all || []).forEach(function (e) {
        var lab = e.label && e.label.text ? String(e.label.text).replace(/\n/g, " ") : "";
        if (lab && ["rectangle", "diamond", "ellipse"].indexOf(e.type) >= 0 &&
            boxes.indexOf(lab) < 0 && boxes.length < 6) boxes.push(lab);
      });
      return "On the board: " + (chapter && chapter.label
        ? chapter.label : stripMarkers(l.compiled.title || "diagram")) +
        (boxes.length ? " (" + boxes.join(" \u2192 ") + ")" : "") +
        ". The explanation and question are written on the board.";
    }).join("\n");
    var parts = [];
    if (chapter && chapter.label)
      parts.push(chapter.label);
    if (kept) parts.push(kept);
    if (index) parts.push(index);
    if (check) parts.push(check);
    return parts.join("\n\n") || "Here it is on the board:";
  }
  function enrichChatFromLesson() { // old saved chat: strip duplicated captions
    if (!S || !S.dsl || !window.SLBoardDSL) return;
    var compiled;
    try { compiled = window.SLBoardDSL.compile(S.dsl); } catch (e) { return; }
    var hasCaption = compiled.steps.some(function (st) {
      return normText(st.narration || "").length >= 24;
    });
    var chapter = S.agenda && typeof S.boardChapter === "number"
      ? { index: S.boardChapter, label: chapterLabel(S.boardChapter) } : null;
    if (!hasCaption && !chapter) return;
    for (var i = S.msgs.length - 1; i >= 0; i--) {
      if (S.msgs[i].r !== "a" || S.msgs[i].quiz) continue;
      var clean = stripMarkers(S.msgs[i].t);
      if (promisesRetry(clean) || /could not|did not finish|interrupted/i.test(clean)) continue;
      // Only a lesson message is recomposed: one carrying a board
      // index, a duplicated caption, or a mismatched chapter heading.
      // Critique/quiz/plain replies after a lesson stay untouched.
      var norm = normText(clean);
      var dupCaption = compiled.steps.some(function (st) {
        var cn = normText(cleanNarration(st.narration || ""));
        return cn.length >= 24 && norm.indexOf(cn) >= 0;
      });
      var headingBad = chapter &&
        clean.indexOf("Chapter " + (chapter.index + 1) + " \u00b7 " + chapter.label) < 0 &&
        (/On the board\s*:/i.test(clean) || /^Chapter\s+\d+/im.test(clean));
      if (!dupCaption && !headingBad && !/On the board\s*:/i.test(clean)) {
        S.msgs[i].t = clean; return;
      }
      // recompose: chapter heading + prose + board index + Check,
      // captions and any old mismatched title removed
      S.msgs[i].t = composeLessonText(clean, [{ compiled: compiled }], chapter);
      return;
    }
  }
  function first0Title(lessons) {
    return lessons && lessons[0] && lessons[0].compiled
      ? (lessons[0].compiled.title || "") : "";
  }
  function explanationText(prose, lessons) {
    var lines = stripMarkers(prose || "").split(/\n+/)
      .map(function (l) {
        return l.trim().replace(/^(right|not quite|partly right)[.!]?\s+/i, "");
      })
      .filter(function (l) {
        return l && !/^check\s*:/i.test(l) && !/^on the board\s*:/i.test(l) &&
          l.length > 12;
      });
    var text = lines.join(" ");
    if (text.length < 24) {
      text = (lessons || []).map(function (l) {
        return (l.compiled.steps || []).map(function (st) {
          return cleanNarration(st.narration || "");
        }).join(" ");
      }).join(" ").replace(/\s+/g, " ").trim();
    }
    if (text.length > 300) text = text.slice(0, 297).replace(/\s+\S*$/, "") + "\u2026";
    return text;
  }
  function textSkeleton(id, text, x, y, kind) {
    var wrapped = window.SLBoardDSL.wrapLabel(text, 32, Math.max(9, Math.ceil(String(text).length / 16) + 2)).text;
    var lines = wrapped.split("\n");
    var w = Math.min(560, Math.max(260,
      Math.max.apply(null, lines.map(function (l) {
        return Math.max(window.SLBoardDSL.measure(l, 20), l.length * 16);
      })) + 24));
    var cd = { slAnnotation: true, slOwner: "teacher" };
    if (kind === "explain") cd.slExplain = true;
    if (kind === "question") cd.slQuestion = true;
    return { id: id, type: "text", x: x, y: y, width: w,
      height: lines.length * 26 + 8, text: wrapped, fontSize: 20,
      fontFamily: 1, textAlign: "left", verticalAlign: "top",
      containerId: null, originalText: wrapped, lineHeight: 1.25,
      strokeColor: "#1e1e1e", backgroundColor: "transparent",
      fillStyle: "solid", strokeWidth: 2, strokeStyle: "solid",
      roughness: 1, opacity: 100, angle: 0, groupIds: [], frameId: null,
      customData: cd };
  }
  function boundsOfIds(obs, ids) {
    var b = null;
    (obs ? obs.elements : []).forEach(function (e) {
      if (ids.indexOf(e.id) < 0 || !e.bounds) return;
      var x = e.bounds[0], y = e.bounds[1];
      var x2 = x + e.bounds[2], y2 = y + e.bounds[3];
      if (!b) b = { x: x, y: y, x2: x2, y2: y2 };
      else {
        b.x = Math.min(b.x, x); b.y = Math.min(b.y, y);
        b.x2 = Math.max(b.x2, x2); b.y2 = Math.max(b.y2, y2);
      }
    });
    return b;
  }
  function findTextElement(obs, text) {
    var want = normText(text);
    if (!want || !obs) return null;
    var hit = null;
    obs.elements.forEach(function (e) {
      if (hit || !e.text) return;
      var have = normText(e.text);
      if (have === want || have.indexOf(want) >= 0) hit = e;
    });
    return hit;
  }
  // N5 normal teacher: EVERY lesson (first on an empty board included)
  // runs the real agent loop against the actual scene:
  // observe -> choose (plan exact native actions) -> validate ->
  // execute native -> inspect actual scene -> typed feedback ->
  // bounded correction (one provider repair) -> explanation + question
  // written ON the editable canvas -> wait. No loadLesson, no remount,
  // no player, no timer; prior regions and student work stay put.
  async function performNativeTools(nb, decision, tx, current, turnStartedAt) {
      var queue = decision.actions.slice(), results = [], revision = decision.expectedRevision;
      var host = S.el.querySelector(".bd-board");
      var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      function delay(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
      function ready(a) {
        var p = a.payload || {}, ids = [];
        if (a.op === "group") ids = p.members || [];
        else if (a.op === "connect") ids = [p.from, p.to];
        else if (a.op === "focus" || a.op === "highlight") ids = [p.id];
        else if (p.skeleton && p.skeleton.customData && p.skeleton.customData.slLabelFor)
          ids = [p.skeleton.customData.slLabelFor];
        return ids.every(function (id) { return !!geomOf(id); });
      }
      function visualCurrent() {
        return current() && !reduced && !(window.matchMedia &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches) &&
          !(S.manualNavAt > turnStartedAt);
      }
      function safeViewport(sk) {
        if (!visualCurrent() || !host || !rawApi() || !S.api.getAppState) return null;
        var st = S.api.getAppState(), inset = chromeInsets();
        if (!st || !st.zoom || !st.width || !st.height) return null;
        var z = st.zoom.value, x0 = Number(sk.x), y0 = Number(sk.y);
        if (![x0, y0, z].every(Number.isFinite) || z <= 0) return null;
        var xs = [x0], ys = [y0];
        if (sk.points && sk.points.length) sk.points.forEach(function (p) {
          xs.push(x0 + p[0]); ys.push(y0 + p[1]);
        }); else { xs.push(x0 + (Number(sk.width) || 20)); ys.push(y0 + (Number(sk.height) || 20)); }
        var bx = Math.min.apply(null, xs), bx2 = Math.max.apply(null, xs),
          by = Math.min.apply(null, ys), by2 = Math.max.apply(null, ys);
        var left = inset.left, top = inset.top,
          right = st.width - inset.right, bottom = st.height - inset.bottom;
        if (right - left < 70 || bottom - top < 70) return null;
        var scrollX = Number(st.scrollX) || 0, scrollY = Number(st.scrollY) || 0;
        // Pan once to the action's full bounds before tracing. A per-frame
        // pan would move the rubber-band geometry beneath the pointer.
        var margin = 28, width = Math.max(1,bx2-bx), height = Math.max(1,by2-by);
        if ((bx+scrollX)*z < left+margin || (by+scrollY)*z < top+margin ||
            (bx2+scrollX)*z > right-margin || (by2+scrollY)*z > bottom-margin) {
          z = Math.max(0.1, Math.min(z, (right-left-margin*2)/width, (bottom-top-margin*2)/height));
          scrollX = (left+right)/(2*z) - (bx+bx2)/2;
          scrollY = (top+bottom)/(2*z) - (by+by2)/2;
          S._camUntil = Date.now() + 500;
          S._camExpected = { x: scrollX, y: scrollY, z: z };
          rawApi().updateScene({ captureUpdate: "NEVER", appState: {
            scrollX: scrollX, scrollY: scrollY, zoom: { value: z } } });
        }
        return { left:left,top:top,right:right,bottom:bottom,z:z,
          point:function(x,y){return { x:(x+scrollX)*z, y:(y+scrollY)*z };} };
      }
      function visualFor(view) {
        if (!visualCurrent()) return null;
        if (tx.visual && tx.visual.host !== host) clearNativeVisual(tx);
        if (!tx.visual) {
          var pointer = document.createElement("span");
          pointer.className = "bd-teacher-pointer";
          pointer.setAttribute("aria-hidden", "true");
          var start = {x: (view.left+view.right)/2, y:(view.top+view.bottom)/2};
          pointer.style.transform = "translate(" + start.x + "px," + start.y + "px)";
          host.appendChild(pointer);
          tx.visual = { host:host,pointer:pointer,point:start,drafts:[] };
        }
        return tx.visual;
      }
      function pointerAt(pt) {
        if (!tx.visual || !visualCurrent() || !pt) return;
        tx.visual.point = { x:pt.x, y:pt.y };
        tx.visual.pointer.style.transform = "translate(" + pt.x + "px," + pt.y + "px)";
      }
      async function glide(to, duration) {
        if (!tx.visual || !visualCurrent()) return;
        var from = tx.visual.point, dist = Math.hypot(to.x-from.x,to.y-from.y);
        var ms = duration == null ? Math.max(240,Math.min(620,dist*1.35)) : duration;
        var frames = Math.max(4,Math.min(22,Math.ceil(ms/25)));
        for (var i=1;i<=frames && visualCurrent();i++) {
          var t=i/frames, e=t*t*(3-2*t);
          pointerAt({x:from.x+(to.x-from.x)*e,y:from.y+(to.y-from.y)*e});
          await delay(ms/frames);
        }
      }
      function draftElement(tag, className, svg) {
        if (!tx.visual || !visualCurrent()) return null;
        var el = svg && document.createElementNS
          ? document.createElementNS("http://www.w3.org/2000/svg",tag) : document.createElement(tag);
        if (svg && document.createElementNS) el.setAttribute("class",className);
        else el.className=className;
        el.setAttribute("aria-hidden","true"); host.appendChild(el); tx.visual.drafts.push(el);
        return el;
      }
      async function typeText(text, origin, view, opts) {
        opts=opts||{}; if (!visualCurrent() || !text) return;
        var fs = (opts.fontSize || 20)*view.z, lh=(opts.lineHeight||1.25)*fs;
        var writer=draftElement("span","bd-teacher-typing"), value=document.createElement("span"),
          caret=document.createElement("span");
        if (!writer) return;
        caret.className="bd-teacher-caret"; writer.appendChild(value); writer.appendChild(caret);
        writer.style.left=origin.x+"px"; writer.style.top=origin.y+"px";
        writer.style.fontSize=fs+"px"; writer.style.lineHeight=lh+"px";
        if (opts.width) writer.style.width=opts.width*view.z+"px";
        if (opts.color) writer.style.color=opts.color;
        if (opts.center) writer.style.textAlign="center";
        var clusters=window.SLBoardDSL.graphemes(String(text)), prefix="";
        var interval=Math.max(4,Math.min(65,4200/Math.max(1,clusters.length)));
        var start=Date.now(), boardRect=host.getBoundingClientRect();
        await glide(origin,280);
        // Every grapheme is appended individually; long annotations are
        // bounded so a model cannot hold the UI in animation indefinitely.
        for(var i=0;i<clusters.length && visualCurrent();i++) {
          if (Date.now()-start>5000) { prefix=clusters.join(""); value.textContent=prefix; break; }
          prefix+=clusters[i]; value.textContent=prefix;
          var r=caret.getBoundingClientRect && caret.getBoundingClientRect();
          if (r && r.width < Math.max(16,fs) && r.height > 0)
            pointerAt({x:r.left-boardRect.left,y:r.top-boardRect.top+fs/2});
          else {
            var lines=prefix.split("\n"), last=lines[lines.length-1];
            var w=window.SLBoardDSL.measure(last,opts.fontSize||20)*view.z;
            pointerAt({x:origin.x+w,y:origin.y+(lines.length-0.5)*lh});
          }
          await delay(interval);
        }
        caret.style.opacity="0";
      }
      async function trace(action) {
        var p=action.payload||{}, sk=p.skeleton||(nb.previewAction&&nb.previewAction(action))||geomOf(p.id);
        if (!sk || !visualCurrent()) return;
        var view=safeViewport(sk); if (!view || !visualFor(view)) return;
        var origin=view.point(sk.x,sk.y);
        await glide(origin);
        if (!visualCurrent()) return;
        // The pointer and rubber-band preview track actual planned
        // scene coordinates. Native execution and verification still
        // happen exactly once afterwards; this is not physical mouse input.
        if (sk.type==="rectangle" || sk.type==="ellipse" || sk.type==="diamond") {
          var draft=draftElement("span","bd-teacher-draft");
          if (!draft) return;
          draft.style.left=origin.x+"px"; draft.style.top=origin.y+"px";
          if(sk.type==="ellipse") draft.style.borderRadius="50%";
          if(sk.type==="diamond") { draft.style.clipPath="polygon(50% 0,100% 50%,50% 100%,0 50%)"; draft.style.background=sk.strokeColor||"var(--accent-fill)"; draft.style.opacity="0.3"; }
          if(sk.strokeColor) draft.style.borderColor=sk.strokeColor;
          if(sk.backgroundColor && sk.backgroundColor!=="transparent") draft.style.backgroundColor=sk.backgroundColor;
          var end=view.point(sk.x+sk.width,sk.y+sk.height);
          for(var i=1;i<=18 && visualCurrent();i++) {
            var t=i/18, tip={x:origin.x+(end.x-origin.x)*t,y:origin.y+(end.y-origin.y)*t};
            pointerAt(tip);
            draft.style.width=Math.abs(tip.x-origin.x)+"px"; draft.style.height=Math.abs(tip.y-origin.y)+"px";
            await delay(52);
          }
          if(visualCurrent() && sk.label && sk.label.text) {
            var lf=sk.label.fontSize||20, lines=String(sk.label.text).split("\n").length;
            var labelY=sk.y+Math.max(6,(sk.height-lines*lf*1.25)/2);
            await typeText(sk.label.text,view.point(sk.x,labelY),view,
              {fontSize:lf,lineHeight:1.25,width:sk.width,center:true,color:sk.strokeColor});
          }
        } else if(sk.points && sk.points.length>1) {
          var path=null, coords=sk.points.map(function(pt){return view.point(sk.x+pt[0],sk.y+pt[1]);});
          if(document.createElementNS) {
            var svg=draftElement("svg","bd-teacher-arrow-draft",true);
            if(svg){path=document.createElementNS("http://www.w3.org/2000/svg","polyline");
              if(sk.strokeColor) path.style.stroke=sk.strokeColor; svg.appendChild(path);}
          }
          var length=0, lengths=[0];
          coords.slice(1).forEach(function(pt,i){length+=Math.hypot(pt.x-coords[i].x,pt.y-coords[i].y);lengths.push(length);});
          var frames=Math.max(16,Math.min(34,Math.ceil(length/18)));
          for(var f=1;f<=frames && visualCurrent();f++){
            var at=length*f/frames, segment=1;
            while(segment<lengths.length-1 && lengths[segment]<at)segment++;
            var a=coords[segment-1],b=coords[segment],r=(at-lengths[segment-1])/(lengths[segment]-lengths[segment-1]||1);
            var tip={x:a.x+(b.x-a.x)*r,y:a.y+(b.y-a.y)*r};
            pointerAt(tip);
            if(path)path.setAttribute("points",coords.slice(0,segment).concat([tip]).map(function(pt){return pt.x+","+pt.y;}).join(" "));
            await delay(44);
          }
          if(visualCurrent() && path && sk.type==="arrow" && sk.endArrowhead!==null && coords.length>1){
            var head=coords[coords.length-1], prev=coords[coords.length-2], theta=Math.atan2(head.y-prev.y,head.x-prev.x), size=12;
            var wing1={x:head.x-size*Math.cos(theta-0.5),y:head.y-size*Math.sin(theta-0.5)},
              wing2={x:head.x-size*Math.cos(theta+0.5),y:head.y-size*Math.sin(theta+0.5)};
            var marker=document.createElementNS("http://www.w3.org/2000/svg","polyline");
            marker.setAttribute("points",[wing1,head,wing2].map(function(pt){return pt.x+","+pt.y;}).join(" "));
            if(sk.strokeColor)marker.style.stroke=sk.strokeColor;
            path.parentNode.appendChild(marker);
            await delay(90);
          }
        } else if(sk.type==="text") {
          await typeText(String(sk.text||""),origin,view,{fontSize:sk.fontSize||20,lineHeight:sk.lineHeight||1.25,width:sk.width,color:sk.strokeColor});
        } else await delay(160);
        if(!visualCurrent()) clearNativeVisual(tx);
      }
      try {
        while (queue.length && current()) {
          var index = queue.findIndex(ready);
          if (index < 0) throw { code: "missing_dependency", message: "Live endpoint missing" };
          var action = queue.splice(index, 1)[0];
          // Journal identity is scoped to the logical turn; a weak model
          // may legitimately reuse "draw-1" on another learner turn.
          action = Object.assign({}, action, { actionId: String(action.turnId || decision.turnId || "") + "-" + action.actionId });
          if (visualCurrent()) await trace(action);
          else clearNativeVisual(tx);
          if (!current()) break;
          if (revision !== nb.revision()) {
            // Own delayed appends/camera move the revision during the
            // trace animation; that is not a learner edit. Refresh and
            // continue unless the learner actually touched the board.
            if (S.manualNavAt > turnStartedAt || S.learnerEditAt > turnStartedAt)
              throw { code: "stale_revision", message: "Learner changed board; re-observe before drawing" };
            revision = nb.revision();
          }
          var before = nativeSnapshot();
          tx.unsettled = true; tx.actionIds[action.actionId] = true;
          tx.inflight = { action: action, before: before, after: null };
          var r = nb.execute(Object.assign({}, action, { expectedRevision: revision }));
          tx.inflight.after = nativeSnapshot();
          // Wait for the native acknowledgment of the SAME actionId, bounded.
          // Do not re-submit a delayed append or commit after learner Stop.
          for (var ack = 0; r && !r.ok && r.error && r.error.code === "inspect_failed" &&
              nb.confirmAction && ack < 10 && current(); ack++) {
            await delay(100);
            if (!current()) break;
            var confirmed = nb.confirmAction(action.actionId);
            if (!confirmed) break;
            r = confirmed;
          }
          clearNativeDrafts(tx);
          if (!current()) break;
          var actual = nativeSnapshot();
          var written = tx.inflight.after.slice();
          var delta = nativeDelta(action, before, written, r && r.appliedIds);
          var later = nativeDelta(action, written, actual, r && r.appliedIds, true);
          delta.unrelated = delta.unrelated.concat(later.unrelated);
          tx.changes = tx.changes.concat(delta.changed,later.changed);
          tx.inflight = null;
          tx.unsettled = !r || !r.ok;
          // Own delayed appends (title/labels/shapes from this decision)
          // are not learner edits.
          var ownIds = {};
          decision.actions.forEach(function (a2) {
            var p2 = a2.payload || {};
            [p2.id, p2.skeleton && p2.skeleton.id, p2.from, p2.to]
              .concat(p2.members || []).forEach(function (id) { if (id) ownIds[id] = true; });
          });
          delta.unrelated = delta.unrelated.filter(function (id) {
            return !ownIds[id] && !/^(sl-|explain-|question-|region-)/.test(id);
          });
          if (delta.unrelated.length) {
            r = { ok: false, appliedIds: [], error: { code: "stale_revision",
              message: "Learner modified board during native action: " + delta.unrelated.join(", ") } };
          }
          results.push(r);
          if (!r || !r.ok) break;
          revision = r.revision || nb.revision();
          await delay(reduced ? 0 : 90);
        }
        return { ok: current() && !queue.length && results.every(function (r) { return r.ok; }),
          results: results, appliedIds: results.reduce(function (ids, r) {
            return ids.concat(r.appliedIds || []); }, []), observation: current() ? nb.observe() : null };
      } finally {
        clearNativeDrafts(tx);
        if (!visualCurrent()) clearNativeVisual(tx);
      }
    }
  function drawLessons(lessons, live, prose, note, mine, ctx) {
    var chapter = null;
    if (ctx && typeof ctx.chapter === "number" && S.agenda &&
        S.agenda.items[ctx.chapter]) {
      chapter = { index: ctx.chapter, label: chapterLabel(ctx.chapter) };
      var fixed = lessons[0].continuation ? lessons[0].dsl : retitleDSL(lessons[0].dsl, chapter.label);
      if (fixed !== lessons[0].dsl) {
        var obs0 = boardObservation();
        lessons[0] = Object.assign({}, lessons[0], {
          compiled: window.SLBoardDSL.compile(fixed, { knownIds: obs0
            ? obs0.elements.map(function (e) { return e.id; }) : [] }),
          dsl: fixed });
      }
      S.boardChapter = ctx.chapter;
      S.agenda.chapter = { index: ctx.chapter,
        id: S.agenda.items[ctx.chapter].id, label: chapter.label };
    } else if (!ctx || typeof ctx.chapter !== "number") {
      S.boardChapter = null;
    }
    if (ctx && typeof ctx.chapter === "number" && !ctx.checkQ)
      ctx.checkQ = chapterCheckQ(prose, lessons, ctx.chapter);
    var candidateText = ensureCheck(composeLessonText(prose, lessons, chapter), lessons, ctx);
    if (note) candidateText += "\n" + stripMarkers(note);
    S.busy = true;
    live.busy = true;
    live.t = "Drawing and checking the canvas…";
    // The phone composer covers the whole board. Reveal native actions
    // and let the compact answer bar take the next turn.
    if (S.panel && window.innerWidth < 900) setPanel(false);
    var candidateQ = ctx && ctx.noPendingCommit ? "" : (extractCheck(candidateText) || "");
    if (!candidateQ && !(ctx && (ctx.noPendingCommit || ctx.full))) {
      // A teaching turn always ends with a question on the canvas.
      candidateQ = "Can you explain " +
        stripMarkers(first0Title(lessons) || "this") +
        " back in your own words?";
      candidateText += "\n\nCheck: " + candidateQ;
    }
    var candidateChapter = chapter ? chapter.index
      : ctx && ctx.checkGrade ? ctx.checkGrade.ch : null;
    S.pendingCommit = candidateQ
      ? { question: candidateQ, chapter: candidateChapter, generation: S.turnGen } : null;
    paintMsgs(); save();
    var gen = S.turnGen, drawGen = captureGen();
    var turnId = (ctx && ctx.qid) || ("turn-" + gen);
    var tx = { gen: drawGen, changes: [], actionIds: {}, unsettled: false };
    S.nativeTxn = tx; S.nativePartial = false; paintPlayer();
    var turnStartedAt = (ctx && ctx.turnStartedAt) || S.turnStartedAt || Date.now();
    var correctionTurn = /^\s*(not quite|partly right)\b/i.test(prose || "");
    var explain = explanationText(prose, lessons);
    var appliedAll = [], focusIds = [], verifiedVisibleId = null;
    var repairUsed = false;
    S.replayMode = false; stopPlay(); S.queue = [];
    if (!S.teacherSession)
      syncTeacherSession({ phase: "running",
        topic: first0Title(lessons) || undefined });
    function observeState() {
      var obs = boardObservation();
      if (!obs) return null;
      return { observation: obs, revision: obs.revision,
        ids: obs.elements.map(function (e) { return e.id; })
          .concat(obs.relations.map(function (r) { return r.id; })) };
    }
    function buildDecision(state, lesson, prefix) {
      var nb = nativeBoard();
      if (!nb) throw { code: "inspect_failed",
        message: "native board unavailable" };
      var plan = nb.planCompiled(lesson.compiled, {
        turnId: turnId, actionIdPrefix: prefix, clearTeacherOnly: true });
      if (!plan.ok)
        throw (plan.error || { code: "inspect_failed",
          message: "could not plan native actions" });
      return { kind: "tool", turnId: turnId,
        expectedRevision: state ? state.revision : plan.revision,
        actions: plan.actions };
    }
    function buildExplainDecision(state, lessonIds, appliedIds) {
      var obs = state.observation;
      var actions = [];
      var explainEl = explain ? findTextElement(obs, explain) : null;
      var questionText = candidateQ ? "Check: " + candidateQ : "";
      var newIds = (appliedIds || []).filter(function (id) {
        return lessonIds.indexOf(id) >= 0 &&
          obs.elements.some(function (e) { return e.id === id; });
      });
      var anchorIds = (newIds.length ? newIds : lessonIds).filter(function (id) {
        return obs.elements.some(function (e) { return e.id === id; });
      });
      var anchor = boundsOfIds(obs, anchorIds) ||
        boundsOfIds(obs, obs.elements.map(function (e) { return e.id; })) ||
        { x: 0, y: 0, x2: 540, y2: 0 };
      var x = anchor.x, y = anchor.y2 + 36;
      var explainId = explainEl ? explainEl.id : "explain-" + gen;
      var questionId = "question-" + gen;
      while (sceneElements().some(function (e) { return e.id === questionId; })) questionId += "-new";
      var explainSkel = null, questionSkel = null;
      if (explain && !explainEl) explainSkel = textSkeleton(explainId, explain, x, y, "explain");
      if (candidateQ)
        questionSkel = textSkeleton(questionId, questionText, x,
          y + (explainSkel ? explainSkel.height + 24 : 0), "question");
      // Shift the new text block below anything it would overlap
      // (prior regions, student work): never cover existing content.
      var blockH = (explainSkel ? explainSkel.height + 24 : 0) +
        (questionSkel ? questionSkel.height : 0);
      if (blockH) {
        for (var guard = 0; guard < 40; guard++) {
          var hit = null;
          obs.elements.forEach(function (e) {
            if (hit || !e.bounds || e.type === "frame" || e.pulse) return;
            if (anchorIds.indexOf(e.id) >= 0) return;
            var bx2 = e.bounds[0] + e.bounds[2];
            var by2 = e.bounds[1] + e.bounds[3];
            if (x < bx2 && x + 540 > e.bounds[0] &&
                y < by2 && y + blockH > e.bounds[1]) hit = e;
          });
          if (!hit) break;
          y = hit.bounds[1] + hit.bounds[3] + 28;
        }
        if (explainSkel) explainSkel.y = y;
        if (questionSkel)
          questionSkel.y = y + (explainSkel ? explainSkel.height + 24 : 0);
      }
      [explainSkel, questionSkel].forEach(function (sk, i) {
        if (!sk) return;
        var existing = obs.elements.filter(function (e) {
          return e.id === sk.id;
        })[0];
        if (existing && existing.owner === "teacher")
          actions.push({ actionId: "n5-explain-" + gen + "-" + i,
            op: "update", payload: { id: sk.id, text: sk.text } });
        else if (!existing)
          actions.push({ actionId: "n5-explain-" + gen + "-" + i,
            op: "add", payload: { id: sk.id, skeleton: sk } });
      });
      // New concept: frame the region (diagram + explanation + question)
      // so prior regions stay intact and the camera has a home. A
      // correction stays inside the current region -- no new frame.
      var regionId = null;
      var hasFrame = obs.elements.some(function (e) {
        return e.type === "frame" && anchorIds.indexOf(e.id) >= 0;
      });
      var mixed = (obs.relations || []).some(function (r) {
        return lessonIds.indexOf(r.id) >= 0 &&
          (anchorIds.indexOf(r.from) < 0 || anchorIds.indexOf(r.to) < 0);
      });
      if (!correctionTurn && !mixed && !hasFrame && anchorIds.length) {
        regionId = "region-" + gen;
        var members = anchorIds.filter(function (id) {
          return obs.elements.some(function (e) { return e.id === id && e.owner === "teacher"; });
        }).concat(explainSkel ? [explainId] : [], questionSkel ? [questionId] : [])
          .filter(function (id, i, arr) { return arr.indexOf(id) === i; });
        var top = Math.min(anchor.y, explainSkel ? explainSkel.y : anchor.y);
        var bottom = Math.max(anchor.y2,
          questionSkel ? questionSkel.y + questionSkel.height : anchor.y2,
          explainSkel ? explainSkel.y + explainSkel.height : anchor.y2);
        var left = Math.min(anchor.x, x), right = Math.max(anchor.x2, x + 540);
        var label = stripMarkers((chapter && chapter.label) ||
          first0Title(lessons) || "Concept");
        // The compiled title already names the region on canvas; a
        // frame name with the same text would print twice, overlapping.
        var titleEl = obs.elements.filter(function (e) {
          return e.id === "sl-title" && normText(e.text) === normText(label);
        })[0];
        if (titleEl && !chapter) label = "";
        actions.push({ actionId: "n5-region-" + gen, op: "group",
          payload: { id: regionId, label: label, members: members,
            skeleton: { id: regionId, type: "frame",
              x: left - 36, y: top - 52, width: right - left + 72,
              height: bottom - top + 88, name: label,
              customData: { slRegion: label, slMembers: members,
                slOwner: "teacher" } } } });
      }
      focusIds = anchorIds.concat(explainSkel || explainEl ? [explainId] : [], questionSkel ? [questionId] : [])
        .concat(regionId ? [regionId] : []);
      // Keep both endpoints and the new relation in camera focus, without
      // reparenting a prior concept or a student node into the new frame.
      (obs.relations || []).forEach(function (r) {
        if (lessonIds.indexOf(r.id) < 0) return;
        [r.id, r.from, r.to].forEach(function (id) {
          if (focusIds.indexOf(id) < 0) focusIds.push(id);
        });
      });
      verifiedVisibleId = questionSkel ? questionId : null;
      actions.forEach(function (a) {
        a.turnId = turnId; a.expectedRevision = state.revision;
      });
      if (!actions.length) return null; // already explained+asked on canvas
      return { kind: "tool", turnId: turnId,
        expectedRevision: state.revision, actions: actions };
    }
    function lessonIdsOf(lesson) {
      var ids = [];
      (lesson.compiled.all || []).forEach(function (e) {
        // Bound label/index/title text is part of its container, not a
        // standalone scene element to inspect for.
        if (e.type === "text" && e.customData &&
            (e.customData.slLabelFor || e.customData.slIndexFor ||
             e.customData.slTitle)) return;
        if (e.id && ids.indexOf(e.id) < 0) ids.push(e.id);
      });
      (lesson.compiled.highlights || []).forEach(function (id) {
        if (ids.indexOf(id) < 0) ids.push(id);
      });
      return ids;
    }
    // Re-read live dependencies after each native tool. Never rebase over a
    // student edit, or issue the next tool until the previous one landed.
    async function performTools(nb, decision) {
      var out = await performNativeTools(nb, decision, tx, function () {
        return !!S && gen === S.turnGen && !S.stopAsk && genCurrent(drawGen) && (!mine || S === mine);
      }, turnStartedAt);
      appliedAll = appliedAll.concat(out.appliedIds || []);
      return out;
    }
    function runLesson(lesson, li, isLast) {
      var lessonIds = lessonIdsOf(lesson);
      var agent = window.SL && SL.agent;
      if (!agent || !agent.teachLoop)
        return Promise.resolve({ ok: false, waiting: false,
          code: "inspect_missing", feedback: { code: "inspect_missing",
            errors: ["agent loop unavailable"] } });
      return agent.teachLoop({
        maxCorrections: (ctx && ctx.qid && ctx.seq && ctx.live &&
          !ctx.repaired) ? 1 : 0,
        isCurrent: function () {
          return !!S && gen === S.turnGen && !S.stopAsk && genCurrent(drawGen) && (!mine || S === mine);
        },
        observe: observeState,
        choose: function (state) {
          return buildDecision(state, lesson,
            "n5-" + turnId + "-" + li);
        },
        validate: function (decision, state) {
          if (!agent.validateBoardDecision) return { ok: true };
          return agent.validateBoardDecision(decision, {
            knownIds: state.ids, revision: state.revision,
            turnId: turnId, trustedSkeleton: true });
        },
        execute: function (decision) {
          var nb = nativeBoard({ deferAck: true, trustedSkeleton: true });
          if (!nb) throw { code: "inspect_failed",
            message: "native board unavailable" };
          return performTools(nb, decision);
        },
        inspect: function (result, state, decision) {
          // Excalidraw converts appended skeletons asynchronously
          // (arrows/labels land a beat later): poll the ACTUAL scene
          // briefly, bounded, instead of trusting execute's return.
          var wantIds = lessonIds.slice(), erasedIds = [];
          ((decision && decision.actions) || []).forEach(function (a) {
            if (a.op === "erase" && a.payload && a.payload.id) { erasedIds.push(a.payload.id); return; }
            if (a.op === "group") return; // frame/region: observation may not list it; not lesson content
            var sk = a.payload && a.payload.skeleton;
            if (sk && sk.type === "text" && sk.customData &&
                (sk.customData.slLabelFor || sk.customData.slIndexFor ||
                 sk.customData.slTitle)) return;
            var id = a.payload && (a.payload.id || (sk && sk.id));
            if (id && wantIds.indexOf(id) < 0) wantIds.push(id);
          });
          wantIds = wantIds.filter(function (id) { return erasedIds.indexOf(id) < 0; });
          var tries = 0;
          function attempt() {
            if (!S || gen !== S.turnGen || S.stopAsk || !genCurrent(drawGen))
              return { ok: false, code: "stopped", error: { code: "stopped", message: "turn stopped" } };
            var obs = boardObservation();
            if (!obs)
              return { ok: false, code: "inspect_failed",
                error: { code: "inspect_failed",
                  message: "board unreadable after execute" } };
            if (!obs.elements.length && !(obs.relations || []).length && wantIds.length)
              return { ok: false, code: "canvas_empty", emptyCanvas: true,
                observation: obs, revision: obs.revision, ids: [],
                error: { code: "canvas_empty", recoverable: false,
                  message: "canvas is empty (erased or drawing did not land); nothing to verify" } };
            var liveIds = {};
            obs.elements.forEach(function (e) { liveIds[e.id] = true; });
            // Observation filters some element kinds; the actual scene
            // is the evidence for "did it land".
            (sceneElementsAll() || []).forEach(function (e) {
              if (e && e.id && !e.isDeleted) liveIds[e.id] = true;
            });
            (obs.relations || []).forEach(function (r) {
              liveIds[r.id] = true;
              if (r.labelId) liveIds[r.labelId] = true;
            });
            var missing = wantIds.filter(function (id) {
              return !liveIds[id];
            });
            var badTargets = (lesson.compiled.highlights || [])
              .filter(function (id) { return !liveIds[id]; });
            // N6 postflight on the ACTUAL scene (not compiled geometry):
            // overlap/label-fit involving this turn's elements, after
            // the native executor's deterministic correction.
            var geoIssues = [];
            if (window.SLBoardDSL.verifySceneGeometry) {
              try {
                geoIssues = window.SLBoardDSL.verifySceneGeometry(
                  sceneElementsAll() || [], { focusIds: wantIds }).issues;
              } catch (e) { geoIssues = []; }
            }
            // Geometry (minor overlap/label-fit) is advisory once every
            // element actually landed: rejecting the whole lesson for it
            // caused intermittent "drawing incomplete" + repair loops.
            // Missing elements / bad targets remain hard failures.
            var ok = !!(result && result.ok) && !missing.length &&
              !badTargets.length;
            if (ok && geoIssues.length) S.lastGeoIssues = geoIssues.slice(0, 6);
            if (!ok && result && result.ok && ++tries <= 10 &&
                gen === S.turnGen && !S.stopAsk && genCurrent(drawGen))
              return new Promise(function (res) {
                setTimeout(function () { res(attempt()); }, 120);
              });
            return { ok: ok, observation: obs, revision: obs.revision,
              ids: wantIds.filter(function (id) { return liveIds[id]; }),
              error: ok ? null : { code: geoIssues.length && !missing.length
                  ? "geometry_postflight" : "inspect_failed",
                message: (geoIssues.length
                  ? "actual-scene geometry: " + geoIssues.map(function (g) {
                      return g.message + " (" + g.fix + ")"; }).join("; ") + " "
                  : "") +
                  "lesson elements missing after execute: " +
                  missing.concat(badTargets).join(", ") +
                  "; execute results: " + JSON.stringify(
                    (result && result.results || []).filter(function (r) {
                      return !r.ok; }).map(function (r) {
                      return r.error; })).slice(0, 400) } };
          }
          return attempt();
        },
        correct: function (feedback, state) {
          if (feedback.code === "canvas_empty" || feedback.code === "observe_failed" ||
              feedback.code === "inspect_missing" || repairUsed ||
              !(ctx && ctx.qid && ctx.seq && ctx.live) || ctx.repaired)
            throw { code: feedback.code || "inspect_failed",
              message: "no bounded correction available" };
          repairUsed = true; if (ctx) ctx._repairUsed = true;
          var body = buildRepairBody(ctx, {
            errors: (feedback.errors || []).slice(0, 6),
            observation: state ? state.observation : boardObservation(),
            toolResult: feedback,
            partialDsl: lessons.map(function (l) { return l.dsl; }).join("\n")
          });
          return sendAsk(body, ctx.live, ctx.seq, mine).then(function (j) {
            if (gen !== S.turnGen || S.stopAsk || !genCurrent(drawGen))
              throw { code: "stopped", message: "turn stopped" };
            var text = j && (j.text || j.partial) || "";
            var got = text ? compileBlocks(text) : null;
            if (!j || j.error || !got || !got.lessons.length)
              throw { code: "inspect_failed",
                message: "repair reply had no usable diagram" };
            lessons = got.lessons;
            if (ctx.checkGrade && (!j.grade || j.grade.turnId !== ctx.qid ||
                j.grade.generation !== gen || j.grade.answerId !== ctx.checkGrade.answerId ||
                j.grade.checkId !== ctx.checkGrade.checkId))
              throw { code: "stale_grade", message: "Repair does not match the current Check" };
            ctx.serverGrade = j.grade;
            prose = stripMarkers(got.ex.prose) || prose;
            explain = explanationText(prose, lessons);
            lesson = lessons[0]; lessonIds = lessonIdsOf(lesson);
            if (ctx.checkGrade) ctx.checkQ = chapterCheckQ(prose, lessons, ctx.checkGrade.ch);
            candidateText = ensureCheck(composeLessonText(prose, lessons, chapter),
              lessons, ctx);
            candidateQ = ctx.noPendingCommit ? "" :
              (extractCheck(candidateText) || candidateQ);
            if (candidateQ && candidateText.indexOf("Check:") < 0)
              candidateText += "\n\nCheck: " + candidateQ;
            paintMsgs(); save();
            return buildDecision(state, lesson, "n5-repair-" + turnId);
          });
        },
        explain: isLast ? function (state) {
          var dec = buildExplainDecision(state, lessonIds, appliedAll);
          (lesson.compiled.highlights || []).forEach(function (id) {
            if (focusIds.indexOf(id) < 0) focusIds.push(id);
          });
          return dec;
        } : null,
        emit: function (ev) {
          S.loopEvents = (S.loopEvents || []).concat([ev]).slice(-40);
        }
      });
    }
    var chain = Promise.resolve({ ok: true, waiting: true });
    lessons.forEach(function (lesson, li) {
      chain = chain.then(function (prev) {
        if (!prev.ok) return prev;
        return runLesson(lesson, li, li === lessons.length - 1);
      });
    });
    chain.then(function (loop) {
      if (!S || (mine && S !== mine)) return;
      if (gen !== S.turnGen || !genCurrent(drawGen)) {
        // Stale/stopped turn: never leave its status stuck on drawing.
        if (live.busy) { live.busy = false;
          if (/Drawing and checking/i.test(live.t || "")) live.t = "Stopped this turn.";
          paintMsgs(); }
        return;
      }
      if (loop && loop.stopped) { // explicit Stop: no late commit/draw
        S.pendingCommit = null; S.busy = false; live.busy = false;
        if (/Drawing and checking/i.test(live.t || "")) live.t = "Stopped this turn.";
        syncTeacherSession({ phase: "paused" });
        paintMsgs(); paintPlayer(); saveNow();
        return;
      }
      S.busy = false; live.busy = false;
      S.lastLoopFeedback = loop && loop.feedback ? loop.feedback : null;
      var verified = verifyLessonOnCanvas(lessons, candidateQ, verifiedVisibleId);
      // Commit only the visible id identified from the actual observed question text.
      if (!loop || !loop.ok || !verified.ok) {
        finishNativeTxn(tx, false);
        S.pendingCommit = null;
        syncTeacherSession({ phase: "error" });
        if (ctx && ctx.onHostFailed) ctx.onHostFailed(verified);
        diag("drawing verify failed", (loop && loop.feedback && (loop.feedback.code || "")) || "question/drawing not verified on canvas");
        live.t = verified.emptyCanvas || (loop && loop.feedback && loop.feedback.code === "canvas_empty")
          ? "The canvas is empty \u2014 the drawing was erased or did not land, so there was nothing to verify. The previous Check has not advanced. Tap Retry to draw it again."
          : "I could not verify the complete drawing and question. The previous Check has not advanced; any learner-edited or unconfirmed marks are retained. Tap Retry to repair.";
        live.retry = true; paintMsgs(); saveNow(); paintPlayer();
        setStatus(verified.emptyCanvas ? "Canvas empty — tap Retry to draw again."
          : "Drawing incomplete — tap Retry to repair.");
        return;
      }
      finishNativeTxn(tx, true);
      diag("drawing verified on canvas", "");
      // Verified on the actual canvas: publish only now.
      live.t = candidateText; paintMsgs();
      // Verified on the actual canvas: metadata + camera + wait.
      var rawAll = lessons.map(function (l) { return l.dsl; }).join("\n");
      S.dsl = S.dsl ? S.dsl.trimEnd() + "\n" + rawAll : rawAll;
      try {
        S.lesson = window.SLBoardDSL.compile(S.dsl);
        S.step = S.lesson.steps.length - 1;
        S.skeletons = S.lesson.all;
      } catch (e) { /* metadata only; scene already verified */ }
      S.summary = (lessons[0].compiled.summary) || S.summary;
      syncCanonicalFromLive();
      S.nativeFocusIds = focusIds.filter(function (id) {
        return !!geomOf(id);
      });
      paintPlayer();
      // Pan to the new region unless the student navigated manually
      // during this turn -- then leave their view exactly where it is.
      if (S.nativeFocusIds.length &&
          !(S.manualNavAt > turnStartedAt))
        fitCamera(candidateQ && verified.visibleId ? [verified.visibleId] : S.nativeFocusIds,
          { focusIds: candidateQ && verified.visibleId ? [verified.visibleId] : S.nativeFocusIds });
      var commitCandidate = function (commitOpts) {
        if (!candidateQ) return null;
        setTurnState(chapter ? chapter.label : (first0Title(lessons)),
          candidateQ, candidateChapter);
        if (!chapter && first0Title(lessons) &&
            !(ctx && ctx.checkGrade))
          syncTeacherSession({ topic: first0Title(lessons) });
        return commitSessionPending(candidateQ, candidateChapter, verified, commitOpts);
      };
      if (ctx && ctx.proposeMemory) ctx.proposeMemory(); // canvas-verified
      var handled = false;
      if (ctx && ctx.onHostVerified)
        handled = ctx.onHostVerified(verified, commitCandidate);
      if (!handled) commitCandidate();
      if (S.agenda && (S.agenda.conceptWait != null || S.agenda.awaitingCheck != null))
        syncTeacherSession({ phase: "waiting_answer" });
      else if (S.agenda && S.agenda.stoppedAt)
        syncTeacherSession({ phase: "paused" });
      else if (S.agenda && S.agenda.phase === "done" &&
               !(S.teacherSession && S.teacherSession.pendingCheck))
        syncTeacherSession({ phase: "done" });
      else if (S.agendaRun && S.agendaRun.active && !S.agendaRun.paused)
        syncTeacherSession({ phase: "running", pendingCheck: null });
      else if (candidateQ)
        syncTeacherSession({ phase: "waiting_answer" });
      saveNow(); paintPlayer();
      if (note) setStatus(note);
      else if (S.agenda && S.agenda.stoppedAt) setStatus(stoppedCopy(S.agenda));
      else if (S.agenda && S.agenda.awaitingCheck != null)
        setStatus("Answer the Check when ready — the next part waits for you.");
      else if (S.agenda && S.agenda.conceptWait != null)
        setStatus("Answer the Check, or say continue for the next concept.");
      else setStatus(candidateQ
        ? "On the board — answer the Check when ready."
        : "Added to the board.");
      releaseComposerQueue();
    }).catch(function (err) {
      if (!S || (mine && S !== mine)) return;
      if (gen !== S.turnGen || !genCurrent(drawGen)) {
        if (live.busy) { live.busy = false;
          if (/Drawing and checking/i.test(live.t || "")) live.t = "Stopped this turn.";
          paintMsgs(); }
        return;
      }
      finishNativeTxn(tx, false);
      S.busy = false; live.busy = false;
      S.pendingCommit = null;
      syncTeacherSession({ phase: "error" });
      if (ctx && ctx.onHostFailed) ctx.onHostFailed({ ok: false, error: err });
      live.t = "I could not verify the complete drawing and question. Your board may contain partial changes; tap Retry to repair.";
      live.retry = true; paintMsgs(); saveNow(); paintPlayer();
      setStatus("Drawing incomplete — tap Retry to repair.");
    });
  }
  function failAsk(live, j, prose, ctx, kind) {
    // Transient chapter failure: auto-retry with backoff first; manual
    // Resume only after retries are exhausted / non-transient error.
    if (ctx && scheduleChapterRetry(ctx, j, kind || "error")) return;
    S.busy = false; stepEnd(true);
    live.busy = false; live.err = true; live.retry = true; live.quizPending = false;
    live.t = (stripMarkers(prose || "") ? stripMarkers(prose) + "\n" : "") + errorText(j);
    if (ctx && typeof ctx.chapter === "number") {
      // Resume chapter is THE action here; a second Retry button beside
      // it was Pause/Stop-style confusion all over again.
      live.retry = false;
      live.t = live.t.replace(/\s*Tap Retry[^.]*\./g, "").replace(/\s*Retry for[^.]*\./g, "");
    }
    if (ctx && typeof ctx.chapter === "number" && S.agenda)
      live.t += "\nChapters paused at chapter " + (ctx.chapter + 1) + " of " +
        S.agenda.items.length +
        ((ctx.retryAttempt || 0) >= RETRY_MAX
          ? " after one retry" : "") +
        " -- tap Resume chapter " + (ctx.chapter + 1) + " in the outline to continue.";
    chapterPause(ctx);
    setPanel(true); // the error must be seen, not hidden behind the board
    setStatus(ctx && typeof ctx.chapter === "number"
      ? "Chapter paused \u2014 tap Resume chapter " + (ctx.chapter + 1) + " in the outline."
      : "AI Assist could not finish \u2014 tap Retry in the sheet.");
    paintMsgs(); save(); paintPack(); paintAgenda(); paintPlayer();
    var inp = S.el.querySelector("#bdIn");
    if (inp && !inp.value && S.lastAsk && !(ctx && typeof ctx.chapter === "number"))
      inp.value = S.lastAsk.displayQ || S.lastAsk.q; // edit + resend, or just Retry
  }
  // One POST (entry or repair). Resolves to the agentcore result shape in all
  // cases; partial text rides along on error/timeout/abort for salvage.
  function sendAsk(body, live, seq, mine) {
    var partial = "", gotText = false, started = Date.now(), T = askTimeouts();
    var ctrl = window.AbortController ? new AbortController() : null;
    S.ctrl = ctrl; S.stopAsk = false;
    var timedOut = false, idleT = 0, tickT = 0;
    function armIdle() {
      clearTimeout(idleT);
      idleT = setTimeout(function () { timedOut = true; if (ctrl) ctrl.abort(); }, T.idle);
    }
    armIdle();
    var overallT = setTimeout(function () { timedOut = true; if (ctrl) ctrl.abort(); }, T.overall);
    tickT = setInterval(function () {
      if (!S || S !== mine || seq !== S.askSeq || !S.busy || gotText) return;
      var sec = Math.round((Date.now() - started) / 1000);
      if (sec >= 4) setStatus("AI Assist is thinking\u2026 " + sec + "s" +
        (sec >= 20 ? " (slow models can take a minute)" : ""));
    }, 1000);
    function cleanup() { clearTimeout(idleT); clearTimeout(overallT); clearInterval(tickT); }
    var onText = function (text) {
      if (!boardOwnerCurrent() || S !== mine || seq !== S.askSeq) return;
      if (!live._firstTextAt && String(text || "").trim()) {
        live._firstTextAt = Date.now();
        blog("timing", "thinking/first-response " +
          ((live._firstTextAt - started) / 1000).toFixed(1) + "s");
      }
      partial = text; gotText = true; armIdle();
      var ex = window.SLBoardDSL.extract(text);
      // Transport success is provisional until the host inspects the board.
      live.t = text;
      stepNote("Answer streaming");
      setStatus("AI Assist is answering\u2026");
      paintMsgs();
    };
    var onHeaders = function (headers) {
      if (!S || S !== mine) return; // reply landing after teardown must not paint the new page
      var left = headers && headers.get ? headers.get("x-tutor-left") : null;
      if (left != null && left !== "") { S.left = +left; paintPack(); }
      var P = packs(); if (P && P.recordHeader) { P.recordHeader(headers, "board"); paintPack(); paintPanel(); }
    };
    var onProgress = function (progress) {
      if (!boardOwnerCurrent() || S !== mine || seq !== S.askSeq) return;
      armIdle(); // reasoning heartbeat: thinking is activity, not a stall
      if (!gotText && progress && progress.stage === "thinking") {
        live.t = "AI Assist is thinking\u2026";
        setStatus("AI Assist is thinking\u2026");
        paintMsgs();
      }
    };
    live._sentAt = started; live._firstTextAt = 0;
    blog("ai-input", "model=" + metaSel().model +
      " effort=" + ((body.pick && body.pick.effort) || metaSel().effort || "low") +
      " history=" + ((body.history || []).length) +
      " input: " + String(body.question || "").slice(0, 1500));
    var req, lm = metaSel();
    if (lm) {
      var effort = body.smallChat ? "low" : (body.pick && body.pick.effort) || lm.effort || "low";
      if (["low","medium","high","max"].indexOf(effort) < 0) effort = "low";
      var set = metaSettings(lm);
      var sys = "You are a helpful AI assistant.";
      if (body.boardMode) sys += " You are connected to the user's Excalidraw board with all its tools. " +
        "When drawing helps or the user asks to draw/show/diagram, reply with short prose plus ONE [[draw]]...[[/draw]] block using this DSL (one statement per line): " +
        "title: X | layout: lr|tb|array|list|tree | id[Label|service] rectangle | id(Label) rounded | id((Label)) ellipse | id{Label?} diamond | " +
        "note: text sticky | sticky id[Text] | text id[Caption] | sketch id[Curve] freedraw | image id[Label] | frame id[Name] {a, b} | " +
        "a -> b arrow | a ->|label| b | a ~> b curved | a -.-> b dashed | a ==> b thick | a <-> b | a -- b line | group: a, b | front: a | back: a | " +
        "highlight: a | laser: a | zoom: a|all | erase: a | lasso: a, b | clear: . Kinds: client service server db cache queue note. " +
        "You can do EVERYTHING on this board -- there are NO user-only options. Never say an option is user-only or that you cannot do it. To DO anything (open Library/Find/menu/Help/Command palette, browse/insert/add library items, Open/Save/Export files, insert image, web embed, reset canvas, undo/redo, select/delete/duplicate, find text, zoom) emit a line \"action: open-library\" (action name + argument if any; full list in the tool map actions). " +
        "To SELECT/ACTIVATE a board tool (sticky note, rectangle, eraser, laser, any tool) you MUST emit a line \"tool: sticky\" (tool name) -- prose alone does not select anything, never claim a tool is selected without that line. To flip a toggle emit \"toggle: grid on\" / \"toggle: theme dark\" / \"toggle: box-selection overlap\" / \"toggle: input mouse\". The client executes and verifies these and reports the real result. " +
        "Reuse existing element ids from the board state to edit/connect/erase them; new ids are short words. No coordinates, no raw JSON. " +
        BOARD_TOOL_KNOWLEDGE + " " +
        "Plain questions can be answered in prose only, no draw block needed.";
      var boardState = body.boardMode ? boardFullStateText() : "";
      if (body.boardMode) blog("board-state", "toolMap=" + BOARD_TOOL_KNOWLEDGE.length + " chars | fullState=" + boardState.length + " chars | " + boardState.split("\n").slice(0, 4).join(" | ").slice(0, 600));
      // Super-fast board index: id->label/type/bounds/connections,
      // spatial grid (256px cells), diff only since last turn sent.
      var boardCtx = "";
      if (false) {
        var obsB = boardObservation(), idx = {}, grid = {};
        (obsB ? obsB.elements || [] : []).forEach(function (e) {
          var b = e.bounds ? e.bounds.map(function (n) { return Math.round(n); }) : null;
          idx[e.id] = e.id + ":" + (e.type || "") +
            (e.text ? ' "' + String(e.text).slice(0, 60) + '"' : "") +
            (b ? " @" + b.join(",") : "");
          if (b) { var cell = Math.floor(b[0] / 256) + "," + Math.floor(b[1] / 256);
            (grid[cell] = grid[cell] || []).push(e.id); }
        });
        (obsB ? obsB.relations || [] : []).forEach(function (r) {
          idx[r.id] = r.id + ":" + r.from + "->" + r.to +
            (r.text ? ' "' + String(r.text).slice(0, 40) + '"' : "");
        });
        var prev = S.boardIndexSent || {}, diff = [], removed = [];
        Object.keys(idx).forEach(function (id) { if (prev[id] !== idx[id]) diff.push(idx[id]); });
        Object.keys(prev).forEach(function (id) { if (!idx[id]) removed.push(id); });
        var first = !Object.keys(prev).length;
        S.boardIndexSent = idx;
        var gridStr = Object.keys(grid).slice(0, 24).map(function (c) {
          return c + ":[" + grid[c].slice(0, 12).join(" ") + "]";
        }).join(" ");
        boardCtx = "\n[Board " + (first ? "map" : "diff") + ": " +
          ((first ? Object.keys(idx).map(function (id) { return idx[id]; }) : diff).slice(0, 40).join("; ") || "empty/no change") +
          (removed.length ? " | removed: " + removed.slice(0, 20).join(" ") : "") +
          (gridStr ? " | grid256: " + gridStr : "") +
          (S.summary ? " | lesson: " + String(S.summary).slice(0, 120) : "") +
          (typeof S.step === "number" && S.step >= 0 ? " | step " + (S.step + 1) : "") + "]";
      }
      var msgs = [{ role: "system", content: sys }]
        .concat(set.examples.filter(function (e) { return e.content.trim(); })
          .map(function (e) { return { role: e.role, content: e.content }; }))
        .concat((body.history || []).slice(-12).map(function (h) { return { role: h.role === "assistant" ? "assistant" : "user", content: String(h.text || "").slice(0, 1500) }; }))
        .concat([{ role: "user", content: (String(body.question || "") + (boardState ? "\n[Current board full state:\n" + boardState + "]" : "") + boardCtx +
          (body.data && body.data.text ? "\n" + String(body.data.text).slice(0, 1400) : "")).slice(0, 14000) }]);
      diag("calling " + lm.model, "");
      blogDetail("model-request",{surface:"provider",turn:body.qid,model:lm.model,effort:effort,purpose:body.question,boardMode:!!body.boardMode,sceneChars:boardState.length,historyMessages:(body.history||[]).length,maxOutputTokens:set.max_output_tokens,stream:set.stream});
      var payload = { model: lm.model, input: msgs, reasoning: { effort: effort },
        temperature: set.temperature, top_p: set.top_p,
        max_output_tokens: set.max_output_tokens,
        stream: set.stream };
      // Playground Advanced, wired to the Meta Responses API.
      var apiTools = [];
      if (set.web_search) apiTools.push({ type: "web_search" });
      set.tools.forEach(function (t) {
        if (!/^[A-Za-z0-9_.-]{1,64}$/.test(t.name) || (t.name.match(/\./g) || []).length > 1) {
          if (t.name) blog("error", "tool skipped, invalid name: " + t.name.slice(0, 64));
          return;
        }
        var params = { type: "object", properties: {} };
        if (t.parameters.trim()) {
          try { params = JSON.parse(t.parameters); }
          catch (e) { blog("error", "tool " + t.name + " skipped: parameters is not valid JSON");
            return; }
        }
        apiTools.push({ type: "function", name: t.name,
          description: t.description || undefined, parameters: params });
      });
      if (apiTools.length) payload.tools = apiTools;
      if (set.response_format === "json_object")
        payload.text = { format: { type: "json_object" } };
      else if (set.response_format === "json_schema") {
        try { payload.text = { format: { type: "json_schema", name: "response",
          schema: JSON.parse(set.response_schema || "{}"), strict: true } }; }
        catch (e) { blog("error", "response schema is not valid JSON; sending Text format");
          payload.text = { format: { type: "text" } }; }
      } else payload.text = { format: { type: "text" } };
      blog("state", "model settings: temp=" + set.temperature + " top_p=" + set.top_p +
        " max_tokens=" + set.max_output_tokens + " stream=" + set.stream +
        " web_search=" + set.web_search + " format=" + set.response_format +
        " examples=" + set.examples.length + " tools=" + apiTools.length);
      req = fetch("/api/meta", { method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload), signal: ctrl ? ctrl.signal : undefined })
        .then(async function (r) {
          var t = "", citations = [], fnCalls = [], searches = 0, seenOutput=new Set();
          var noteOutput = function (output) {
            (output || []).forEach(function (o) {
              if (!o) return;
              var outputId=o.call_id||o.id||"";
              if(outputId&&seenOutput.has(outputId))return;
              if(outputId)seenOutput.add(outputId);
              if(o.type==="web_search_call")searches++;
              if(o.type==="function_call")
                fnCalls.push({name:safeToolName(o.name),argumentSummary:summarizeFunctionArguments(o.arguments||"")});
              (o.content || []).forEach(function (c) {
                (c.annotations || []).forEach(function (a) {
                  if (a && a.type === "url_citation" && a.url &&
                      !citations.some(function (x) { return x.url === a.url; }))
                    citations.push({ url: a.url, title: a.title || a.url });
                });
              });
            });
          };
          if (set.stream && r.ok && r.body && r.body.getReader) {
            var reader = r.body.getReader(), dec = new TextDecoder(), buf = "";
            for (;;) {
              var chunk = await reader.read(); if (chunk.done) break;
              buf += dec.decode(chunk.value, { stream: true });
              var lines = buf.split("\n"); buf = lines.pop();
              lines.forEach(function (line) {
                line = line.trim(); if (line.indexOf("data:") !== 0) return;
                var data = line.slice(5).trim(); if (!data || data === "[DONE]") return;
                try { var ev = JSON.parse(data);
                  if (ev.type === "response.output_text.delta" && ev.delta) { t += ev.delta; onText(t); }
                  else if (ev.type === "response.output_text.annotation.added" && ev.annotation &&
                      ev.annotation.type === "url_citation" && ev.annotation.url &&
                      !citations.some(function (x) { return x.url === ev.annotation.url; }))
                    citations.push({ url: ev.annotation.url, title: ev.annotation.title || ev.annotation.url });
                  else if (ev.type === "response.output_item.done" && ev.item)
                    noteOutput([ev.item]);
                  else if (ev.type === "response.completed" && ev.response) {
                    if (ev.response.output_text) t = ev.response.output_text;
                    if(Array.isArray(ev.response.output)&&ev.response.output.length){fnCalls=[];searches=0;seenOutput.clear();noteOutput(ev.response.output);}
                  }
                  else if (ev.error) { blog("error", "stream error: " + JSON.stringify(ev.error).slice(0, 300)); }
                } catch (e) {}
              });
            }
          } else {
            var j = await r.json().catch(function () { return {}; });
            noteOutput(j.output);
            t = j.output_text || (j.output || []).map(function (o) {
              return (o.content || []).map(function (c) { return c.text || ""; }).join("");
            }).join("") || (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "";
            if (!r.ok) {
              var reason;
              if (j.error === "meta_key_not_configured" || r.status === 501)
                reason = "Meta API key is not set on Cloudflare yet. Add the META_API_KEY secret in Worker Settings > Variables and Secrets, then Retry.";
              else if (r.status === 404 || r.status === 405 || /text\/html/i.test(r.headers.get("content-type") || ""))
                reason = "/api/meta is not available on this host (GitHub Pages has no backend). Open the Cloudflare workers.dev link instead (your key is sent through its Worker), then Retry.";
              else reason = (j.error && (j.error.message || j.error)) ? String(j.error.message || j.error).slice(0, 250)
                : "Meta API request failed (HTTP " + r.status + ") via /api/meta. Check the Cloudflare META_API_KEY secret and model.";
              diag("model call failed", reason);
              return { _status: r.status || 502, error: "model_failed", reason: reason };
            }
          }
          if (r.ok && (searches || citations.length))
            blog("state", "web search: " + searches + " search call(s), " +
              citations.length + " cited source(s)");
          if (r.ok && fnCalls.length) {
            fnCalls.forEach(function(c) {
              blogDetail("tool-call",{surface:"provider",name:c.name,argumentShape:c.argumentSummary,status:"requested",providerElapsedMs:Date.now()-started});
              blogDetail("tool-result",{surface:"provider",name:c.name,status:"not_executed",ok:false,reason:"No local function attached",executionMs:null});
            });
            var callText=fnCalls.map(function(c){
              return "Tool call requested: "+c.name+" (argument values omitted). No local function is attached, so it was not executed.";
            }).join("\n\n");
            t=t?String(t)+"\n\n"+callText:callText;
          }
          if (r.ok && t && citations.length) {
            var fresh = citations.filter(function (c) { return String(t).indexOf(c.url) < 0; });
            if (fresh.length) t = String(t) + "\n\nSources:\n" + fresh.map(function (c, i) {
              return (i + 1) + ". [" + c.title + "](" + c.url + ")"; }).join("\n");
          }
          if (r.ok && t) {
            t = String(t);
            if (body.textOnly && !body.boardMode) t = t.replace(/\[\[\s*draw\s*\]\][\s\S]*?(?:\[\[\s*\/draw\s*\]\]|$)/gi, "").trim();
            if (body.smallChat) t = t.replace(/^\s*Check:.*$/gim, "").trim() ||
              "Hi! What would you like to learn today?";
            diag("reply received", ""); onText(t);
            return { _status: 200, text: t };
          }
          var emptyReason = "Meta API returned no text (HTTP " + r.status + ", model " + lm.model + ", effort " + effort + ").";
          diag("empty reply", emptyReason);
          return { _status: r.status || 502, error: "model_failed", reason: emptyReason };
        });
    } else if (window.SL && SL.agent && SL.agent.json) {
      req = SL.agent.json(body, ctrl ? ctrl.signal : undefined, onHeaders, onText, onProgress);
    } else {
      req = fetch("/api/tutor", { method: "POST", credentials: "same-origin",
        headers: { "content-type": "application/json" }, body: JSON.stringify(body),
        signal: ctrl ? ctrl.signal : undefined })
        .then(function (r) {
          onHeaders(r.headers);
          return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; });
        });
    }
    return req.then(function (j) { cleanup(); return j || { _status: 0, partial: partial }; },
      function (err) {
        cleanup();
        var aborted = (S === mine && S.stopAsk) || (err && err.name === "AbortError" && !timedOut);
        return { _status: 0, error: timedOut ? "timeout" : aborted ? "aborted" : "network",
                 partial: partial };
      });
  }
  // Every Check answer gets feedback AT ONCE, in its own turn -- incl.
  // while stopped-at-N (grade now, teach nothing past the stop) and
  // the final chapter. The answer persists as checkFeedback until the
  // feedback lands, so a failure/reload still opens the next chapter
  // with feedback instead of swallowing the answer.
  function gradeAnswerId(gateCh, gateQ, answer) {
    var raw = gateCh + "|" + gateQ + "|" + String(answer || "").trim().toLowerCase();
    var h = 0;
    for (var i = 0; i < raw.length; i++) h = ((h << 5) - h + raw.charCodeAt(i)) | 0;
    return "ans-" + Math.abs(h).toString(36);
  }
  function gradeCheckAnswer(gateCh, gateQ, answer) {
    var a = S.agenda; if (!a || S.busy) return false; // duplicate reply: one grade turn
    var stopped = !!a.stoppedAt;
    var next = agendaNextIndex(a.items), final = next < 0;
    var concept = a.conceptWait === gateCh;
    var wasAwaiting = a.awaitingCheck === gateCh;
    var answerId = gradeAnswerId(S.teacherSession && S.teacherSession.pendingCheck ? S.teacherSession.pendingCheck.id : gateCh, gateQ, answer);
    // Same answer already graded correct/skipped: never advance twice.
    if (answerId === S.lastGradeAnswerId && S.teacherSession &&
        S.teacherSession.lastGrade &&
        ["correct", "skipped"].indexOf(S.teacherSession.lastGrade.outcome) >= 0) {
      setStatus("Already graded — say continue when you are ready.");
      return true;
    }
    S.checkFeedback = { q: gateQ, a: answer, ch: gateCh,
                        forChapter: concept ? gateCh : final ? gateCh : gateCh + 1,
                        stopped: stopped, final: final };
    clearCheckGate(a); clearConceptGate(a); cancelContinue(); stopPlay();
    gateRun(concept ? gateCh : final ? null : next);
    // Session pending Check stays committed while grading; it is replaced
    // only by a host-verified recheck/next Check, or cleared on a
    // supported correct/skip outcome in finishCheckGrade.
    syncTeacherSession({ phase: "running" });
    pushMsg("u", answer);
    paintAgenda(); paintPlayer(); saveNow();
    return ask("Grade the student's Check answer for chapter " + (gateCh + 1) +
        " (" + a.items[gateCh].label + ") of " + a.topic + ". Check: \"" +
        gateQ + "\" Student answered: \"" + answer + "\"",
      "Give accurate feedback and use the existing board as useful. Choose corrections, explanations and next concepts according to the learner's instructions" +
      (stopped || final ? " of this same chapter only (do not teach past the stop/final chapter)" : "") +
      ". Ask a follow-up only if helpful and consistent with the learner's requested pacing.",
      { notCheckAnswer: true, noUser: true, continuation: true,
        agendaChapter: gateCh, displayQ: answer, depth: "deep",
        checkGrade: { ch: gateCh, next: final ? null : next, concept: concept,
                      stopped: stopped, final: final, question: gateQ,
                      answerId: answerId, checkId: S.teacherSession && S.teacherSession.pendingCheck && S.teacherSession.pendingCheck.id, wasAwaiting: wasAwaiting } });
  }
  function finishCheckGrade(ctx, feedback, failed, verified, commitCandidate) {
    var g = ctx.checkGrade, a = S.agenda;
    S.busy = false; stepEnd(!!failed);
    ctx.live.busy = false; ctx.live.quizPending = false;
    ctx.live.err = false; ctx.live.retry = false;
    var body = stripMarkers(feedback || "").trim();
    var GA = agentCore();
    var gradeInput = ctx.serverGrade;
    failed = failed || !verified || !verified.ok || !gradeInput ||
      gradeInput.turnId !== ctx.qid || gradeInput.generation !== S.turnGen ||
      gradeInput.answerId !== g.answerId || gradeInput.checkId !== g.checkId;
    var applied = null;
    if (S.teacherSession && GA && GA.applyCheckGrade)
      applied = GA.applyCheckGrade(S.teacherSession, gradeInput,
        { failed: !!failed || !body, answerId: g.answerId, checkId: g.checkId, continuing: true });
    var outcome = applied && applied.grade ? applied.grade.outcome : null;
    var uncertain = !failed && !!body && outcome === "uncertain" && applied?.ok;
    var gradeFailed = !!failed || !body || !outcome || !applied || !applied.ok;
    if (gradeFailed) {
      // Explicit grade failure: retryable, pending Check + answer intact,
      // concept index untouched, gate restored exactly as it was.
      body = uncertain ? body + "\n\nMastery is unverified. You can clarify your answer or skip the Check." :
        "Your answer is saved. Tap Retry to try grading again.";
      ctx.live.retry = !uncertain;
      if (applied && applied.session) S.teacherSession = applied.session;
      if (a) {
        if (g.concept) { a.conceptWait = g.ch; a.checkChapter = g.ch; a.checkQ = g.question; }
        else if (g.wasAwaiting && !g.final) {
          a.awaitingCheck = g.ch; a.checkChapter = g.ch; a.checkQ = g.question;
        } else { a.checkChapter = g.ch; a.checkQ = g.question; }
        a.phase = g.final ? "done" : "paused";
        gateRun(g.concept ? g.ch : g.final ? null : g.next);
      }
      syncTeacherSession({ phase: "waiting_answer" });
      ctx.live.t = "Check feedback: " + body;
      setPanel(true); paintMsgs(); paintAgenda(); paintPlayer(); if (!S.nativeTxn && !S.committingTeacher) saveNow();
      setStatus(uncertain ? "Mastery unverified. The Check remains open." : "Grading did not finish. Your answer is saved.");
      return true;
    }
    if (uncertain) body += "\n\nMastery is unverified; no mastery progress was awarded.";
    S.checkFeedback = null;
    S.lastGradeAnswerId = g.answerId || null;
    if (applied && applied.session) S.teacherSession = applied.session;
    ctx.live.t = "Check feedback: " + body;
    var advance = !!(applied && applied.advance);
    var recheckQ = ctx.checkQ || extractCheck(body) || "";
    if (ctx.adaptiveTerminal && !commitCandidate && ctx.adaptiveTerminal !== "wait") {
      // Feedback finished without a new check. Keep the actual grade and
      // mastery result, but never manufacture or re-arm a question.
      if (a) { clearCheckGate(a); clearConceptGate(a); a.checkQ = ""; a.phase = "paused"; }
      syncTeacherSession({ phase: "idle", pendingCheck: null });
      setTurnState(S.teacherSession && S.teacherSession.topic || "", "", null);
    } else if (!a && commitCandidate) {
      commitCandidate({ attempts: advance ? 0 : S.teacherSession.pendingCheck.attempts });
    } else if (a && g.concept && !g.final && !g.stopped) {
      // Wrong/partly/uncertain: SAME concept, targeted correction already
      // drawn, new visible recheck; conceptIndex does not move.
      a.conceptIndex = S.teacherSession
        ? S.teacherSession.conceptIndex : (a.conceptIndex || 0);
      a.conceptWait = g.ch; a.checkChapter = g.ch;
      a.checkQ = advance ? (recheckQ || genericCheckQ(g.ch))
        : (verified && recheckQ ? recheckQ : g.question);
      a.phase = "paused"; gateRun(g.ch);
      if (commitCandidate)
        commitCandidate({ attempts: advance ? 0
          : (S.teacherSession && S.teacherSession.pendingCheck
              ? S.teacherSession.pendingCheck.attempts : 1) });
      else if (!advance)
        syncTeacherSession({ phase: "waiting_answer" });
      else syncTeacherSession({ phase: "waiting_answer", pendingCheck: null });
      setTurnState(a.topic + " / " + a.items[g.ch].label, a.checkQ, g.ch);
    } else if (a) {
      if (!advance && !g.final && !g.stopped && g.wasAwaiting) {
        // Chapter Check not passed: stay on this chapter's Check.
        a.awaitingCheck = g.ch; a.checkChapter = g.ch;
        a.checkQ = verified && recheckQ ? recheckQ : g.question;
        a.phase = "paused"; gateRun(g.next);
        if (commitCandidate)
          commitCandidate({ attempts: S.teacherSession &&
            S.teacherSession.pendingCheck
            ? S.teacherSession.pendingCheck.attempts : 1 });
        else syncTeacherSession({ phase: "waiting_answer" });
      } else {
        a.phase = g.final ? "done" : "paused";
        a.checkChapter = g.ch;
        a.checkQ = advance ? (recheckQ || a.checkQ || g.question) : g.question;
        gateRun(g.final ? null : g.next);
        if (g.final) a.conceptWait = null;
        if (commitCandidate && advance) commitCandidate({ attempts: 0 });
        else syncTeacherSession({ phase: g.final && advance ? "done"
          : advance ? "idle" : "waiting_answer",
          pendingCheck: advance && !commitCandidate ? null : undefined });
      }
    }
    // N5: preserve the user's chosen panel state on success; the
    // answer bar returns if the panel is closed.
    paintMsgs(); paintAgenda(); paintPlayer(); if (!S.nativeTxn && !S.committingTeacher) saveNow();
    setStatus(ctx.adaptiveTerminal && !commitCandidate && ctx.adaptiveTerminal !== "wait"
      ? "Feedback complete." : g.stopped ? stoppedCopy(a)
      : g.final ? "All chapters done — feedback above."
      : advance ? "Feedback above — answer the Check, or say continue when ready."
      : "Not quite yet — same concept, smaller step. Answer the Check again, or say skip.");
    return true; // commitCandidate handled (or deliberately not needed)
  }
  // Provider-neutral, observation-driven teacher. Each turn exposes one
  // bounded model decision at a time; no precompiled lesson or replay.
  function runTeacherDecision(initial, ctx) {
    var A = agentCore(), gen = S.turnGen, started = ctx.turnStartedAt || Date.now();
    var drawGen = captureGen(), tx = { gen: drawGen, changes: [], actionIds: {}, unsettled: false };
    var first = initial, terminal = null, evidence = null, textSeq = 0;
    var turnText = [], focus = [], verifiedChanges = 0;
    S.nativeTxn = tx; S.nativePartial = false; S.busy = true; ctx.live.busy = true;
    S.replayMode = false; stopPlay(); S.queue = [];
    if (S.panel && innerWidth < 900) setPanel(false);
    ctx.live.t = "Drawing and checking the canvas…"; paintMsgs(); paintPlayer();
    function current() {
      return !!S && genCurrent(drawGen) && S === ctx.mine && S.askSeq === ctx.seq &&
        gen === S.turnGen && !S.stopAsk;
    }
    function observe() {
      var obs = boardObservation();
      return obs && { observation: obs, revision: obs.revision,
        ids: obs.elements.concat(obs.relations).map(function (e) { return e.id; }) };
    }
    function accepted(j) {
      var pr = j && j.providerResult;
      return j && j._status === 200 && !j.error && (!j.toolResult || j.toolResult.ok) &&
        !(pr && (pr.complete === false || pr.truncated || pr.blocked)) && j.boardDecision;
    }
    function terminalGradeValid(j) {
      if (!ctx.checkGrade) return true;
      var g = j && j.grade, attempt = ctx.checkGrade;
      return !!(g && ["correct", "incorrect", "partly_correct", "uncertain"].indexOf(g.outcome) >= 0 &&
        g.turnId === ctx.qid && g.generation === gen && g.answerId === attempt.answerId &&
        g.checkId === attempt.checkId);
    }
    async function execute(decision, hostSkeletons) {
      if (decision.tool && !(decision.actions || []).length) {
        if (decision.tool === "observe" || decision.tool === "board") {
          var view = boardObservation(); return { ok: !!view, appliedIds: [], observation: view };
        }
        return { ok: false, error: { code: "unsupported_lookup", recoverable: true,
          message: "Only native board observation is available in this host" }, appliedIds: [] };
      }
      var out = await performNativeTools(nativeBoard({ deferAck: true, trustedSkeleton: hostSkeletons === true }), decision, tx, current, started);
      if (out.ok) { focus = focus.concat(out.appliedIds || []); verifiedChanges = tx.changes.length; }
      return out;
    }
    function fail(code, message) { return { ok: false, error: { code: code, message: message, recoverable: true } }; }
    async function commitTerminal(decision, state) {
      if (!current()) return fail("stopped", "Turn stopped");
      var kind = decision.kind, q = kind === "ask" ? String(decision.question || "").trim() : "";
      if (q && S.questionsDeferred) return fail("questions_deferred", "The learner requested no questions yet");
      if (kind !== "explain" && !terminalGradeValid(terminal)) return fail("invalid_grade", "Grade is absent or stale");
      // A validated grade does not require another question. The model can
      // provide feedback, continue teaching, finish, or explicitly ask/wait.
      var actions = [], view = state.observation, count = ++textSeq, ids = [];
      var anchor = boundsOfIds(view, focus) || boundsOfIds(view, view.elements.map(function (e) { return e.id; }));
      var x = anchor ? anchor.x : 56, y = anchor ? anchor.y2 + 40 : 120;
      var explanation = String(decision.text || "").trim();
      function appendText(text, role, id) {
        var sk = textSkeleton(id, text, x, y, role);
        // Do not place over unrelated or previous content. Actual native
        // post-inspect verifies the resulting text before advancing.
        for (var attempt = 0; attempt < 40; attempt++) {
          var hit = view.elements.find(function (e) {
            if (!e.bounds || e.type === "frame") return false;
            var b = e.bounds;
            return x < b[0] + b[2] && x + sk.width > b[0] &&
              sk.y < b[1] + b[3] && sk.y + sk.height > b[1];
          });
          if (!hit) break;
          sk.y = hit.bounds[1] + hit.bounds[3] + 28;
        }
        y = sk.y + sk.height + 24; ids.push(id);
        actions.push({ actionId: "host-" + gen + "-" + count + "-" + role, turnId: ctx.qid,
          expectedRevision: state.revision, op: "annotate",
          payload: { id: id, text: sk.text, skeleton: sk } });
      }
      if (explanation && (kind === "explain" || kind === "ask"))
        appendText(explanation, "explain", "explain-" + gen + "-" + count);
      var qid = q ? "question-" + gen + "-" + count : null;
      if (q) appendText("Check: " + q, "question", qid);
      if (actions.length) {
        var out = await execute({ kind: "tool", turnId: ctx.qid,
          expectedRevision: state.revision, actions: actions }, true);
        if (!out.ok) return fail("inspect_failed", "Explanation or Check did not land");
      }
      if (!current()) return fail("stopped", "Turn stopped");
      var obs = boardObservation(), verified = q && verifyLessonOnCanvas([], q, qid);
      if (!obs || (q && !verified.ok)) return fail("question_not_verified", "Current Check was not verified");
      if (kind === "wait" && !q) {
        var pc = S.teacherSession && S.teacherSession.pendingCheck;
        if (!pc || !verifyLessonOnCanvas([], pc.question, pc.visibleElementId).ok)
          return fail("question_not_verified", "No live active Check to wait for");
        // The active Check is already committed, not a new question.
        obs.question = { id: pc.id, elementId: pc.visibleElementId, text: pc.question };
      }
      if (q) {
        obs.question = { id: "check-" + gen + "-" + count, elementId: qid, text: q };
        obs.evidence = nativeBoard().observe({evidenceIds:[qid]})?.evidence || null;
        focus.push(qid);
      }
      if (ids.length) obs.evidence = nativeBoard().observe({evidenceIds:ids})?.evidence || null;
      if (explanation) turnText.push(explanation);
      evidence = { ok: true, question: q, verified: verified, decision: decision, ids: ids,
        observation: obs, appliedIds: ids };
      return evidence;
    }
    A.runBoardTeacher({
      turnId: ctx.qid, isCurrent: current, observe: observe, maxRounds: 16, maxCorrections: 2, reserveTerminal: true, deadline: started + 170000,
      decide: async function (state, feedback) {
        var j = first; first = null;
        if (!j) {
          if (!current()) throw { code: "stopped" };
          var body = Object.assign({}, ctx.entryBody || repairBody(ctx, { tool: "board", scope: "board",
            title: "verified board action", text: "Continue the same turn." }, "Continue from the current board."),
            { mode: "assist_data", teacherLoop: true, boardResult: feedback && feedback.revision !== state.revision ?
                Object.assign({}, feedback, { ok: false, code: "stale_revision", revision: state.revision, appliedIds: [] }) : feedback,
              data: { tool: "board", scope: "board", title: "Verified board result",
                text: JSON.stringify(feedback || {}).slice(0, 1400) },
              boardState: state.observation, boardRevision: state.revision, turnId: ctx.qid });
          // Same original qid/check answer and selected provider; no new entry charge.
          j = await sendAsk(body, ctx.live, ctx.seq, ctx.mine);
        }
        if (!current()) throw { code: "stopped" };
        if (!accepted(j)) throw { code: "model_failed", message: "No verified typed teacher decision" };
        terminal = j;
        var decision = j.boardDecision;
        // Normalized decisions may omit the redundant top-level revision.
        if (decision.kind === "tool") decision = Object.assign({}, decision, { expectedRevision: state.revision });
        return decision;
      },
      execute: execute,
      inspect: function (result, state, decision) {
        var obs = boardObservation();
        var acts = (decision && decision.actions) || [];
        var evidence = { elements: [], relations: [], absentIds: [] };
        (result && result.results || []).forEach(function (rr) {
          var ev = rr && rr.observation && rr.observation.evidence;
          if (!rr?.ok || !ev) return;
          ["elements","relations","absentIds"].forEach(function(key) {
            (ev[key] || []).forEach(function(rec) {
              var at=evidence[key].findIndex(function(old){return key==="absentIds"?old===rec:old.id===rec.id;});
              if(at>=0)evidence[key][at]=rec;else evidence[key].push(rec);
            });
          });
        });
        if (obs && (evidence.elements.length || evidence.relations.length || evidence.absentIds.length)) {
          var exact=nativeBoard().observe({ evidenceIds:evidence.elements.concat(evidence.relations).map(function(e){return e.id;}),
            absentIds:evidence.absentIds });
          if(exact)obs.evidence=exact.evidence;
        }
        if(acts.length===1 && acts[0].op==="observe" && result?.results?.[0]?.observation) obs=result.results[0].observation;
        var wantsDraw = acts.some(function (a) { return ["add","connect","annotate","group","update"].indexOf(a.op) >= 0; });
        if (obs && wantsDraw && !obs.elements.length && !(obs.relations || []).length)
          return { ok: false, observation: obs, emptyCanvas: true,
            error: { code: "canvas_empty", recoverable: false,
              message: "canvas is empty (erased or drawing did not land); nothing to verify" } };
        return { ok: !!(result && result.ok && obs), observation: obs,
          error: result && result.results && result.results.find(function (r) { return r && !r.ok; })?.error || result && result.error };
      },
      commitTerminal: commitTerminal,
      emit: function (event, detail) {
        if (current()) S.loopEvents = (S.loopEvents || []).concat([{ event: event, detail: detail }]).slice(-40);
      }
    }).then(function (loop) {
      if (!current()) {
        if (ctx.live.busy) { ctx.live.busy = false;
          if (/Drawing and checking/i.test(ctx.live.t || "")) ctx.live.t = "Stopped this turn.";
          paintMsgs(); }
        return;
      }
      if (!loop.ok || !evidence) {
        if (loop.code === "round_limit" && verifiedChanges && !ctx.checkGrade && !tx.unsettled) {
          var partial = rollbackNativeChanges(tx.changes.slice(verifiedChanges), nativeSnapshot());
          if (partial.changed && rawApi()) rawApi().updateScene({ elements: partial.elements, captureUpdate: "NEVER" });
          finishNativeTxn(tx, true);
          S.busy = ctx.live.busy = false;
          ctx.live.t = (turnText.length ? turnText.join("\n\n") + "\n\n" : "") +
            "Verified work is on the board. Say Continue to pick up here.";
          syncTeacherSession({ phase: "paused" });
          holdComposerQueue(); stepEnd(false); paintMsgs(); paintPlayer(); saveNow();
          return;
        }
        finishNativeTxn(tx, false);
        if (ctx.checkGrade) finishCheckGrade(ctx, "", true);
        else failAsk(ctx.live, { error: loop.code || "teacher-loop-incomplete",
          reason: loop.feedback && loop.feedback.errors && loop.feedback.errors[0] &&
            (loop.feedback.errors[0].message || loop.feedback.errors[0].fix) }, "", ctx);
        return;
      }
      var q = evidence.question, bodyText = turnText.join("\n\n") || String(evidence.decision.text || "");
      if (q) bodyText += "\n\nCheck: " + q;
      var verified = evidence.verified || { ok: true, ids: evidence.ids, observation: evidence.observation,
        revision: evidence.observation.revision };
      function commit(opts) {
        if (!q) return null;
        var ch = ctx.checkGrade ? ctx.checkGrade.ch : ctx.chapter;
        setTurnState(S.teacherSession && S.teacherSession.topic || ctx.q, q, ch);
        return commitSessionPending(q, ch, verified, opts);
      }
      S.busy = false; ctx.live.busy = false; ctx.live.retry = false; ctx.live.t = bodyText; blog("ai-teacher", bodyText);
      ctx.serverGrade = terminal && terminal.grade; ctx.checkQ = q || ctx.checkQ;
      // Bound grade is applied only after the native terminal question. A
      // non-grade terminal does not alter an earlier active Check silently.
      var savedTeacher = cloneJSON(S.teacherSession), savedTurn = cloneJSON(S.turnState), savedAgenda = cloneJSON(S.agenda), savedFeedback = cloneJSON(S.checkFeedback);
      S.committingTeacher = true;
      if (ctx.checkGrade) {
        ctx.adaptiveTerminal = evidence.decision.kind;
        finishCheckGrade(ctx, bodyText, false, verified, q ? commit : null);
      }
      else if (q) commit();
      else if (evidence.decision.kind !== "wait")
        syncTeacherSession({ phase: "idle" });
      if (q && S.teacherSession?.pendingCheck?.visibleElementId !== verified.visibleId) {
        S.teacherSession=savedTeacher; S.turnState=savedTurn; S.agenda=savedAgenda; S.checkFeedback=savedFeedback;
        S.committingTeacher=false; throw {code:"question_not_verified"};
      }
      finishNativeTxn(tx, true); S.committingTeacher = false; stepEnd(false); syncCanonicalFromLive();
      S.nativeFocusIds = focus.filter(function (id) { return !!geomOf(id); });
      if (!(S.manualNavAt > started) && S.nativeFocusIds.length)
        fitCamera(q ? [verified.visibleId] : S.nativeFocusIds, { focusIds: q ? [verified.visibleId] : S.nativeFocusIds });
      paintMsgs(); paintPlayer(); saveNow();
      setStatus(q ? "On the board — answer the Check when ready." : "Teacher turn complete.");
      if (ctx.checkGrade || q) { holdComposerQueue(); paintComposer(); } else releaseComposerQueue();
    }).catch(function (err) {
      if (current()) S.committingTeacher = false;
      if (!current()) {
        if (ctx.live.busy) { ctx.live.busy = false;
          if (/Drawing and checking/i.test(ctx.live.t || "")) ctx.live.t = "Stopped this turn.";
          paintMsgs(); }
        return;
      }
      finishNativeTxn(tx, false);
      if (ctx.checkGrade) finishCheckGrade(ctx, "", true);
      else failAsk(ctx.live, { error: err && err.code || "teacher-loop-failed",
        reason: err && err.message }, "", ctx);
    });
  }
  function finishAsk(j, ctx) {
    if (!boardOwnerCurrent() || S !== ctx.mine || ctx.seq !== S.askSeq) return;
    if (ctx.chatGen != null && (ctx.chatGen !== S.chatGen || ctx.chatId !== S.chatId))
      return; // reply for a previous chat never appends to this one
    if (ctx.seq <= (S.stopSeq || 0)) return; // Stop handled immediately: no further draw
    ctx.serverGrade = j && j.grade; // Never reuse a previous repair round.
    var text = (j && (j.text || j.partial)) || "";
    var pr = j && j.providerResult;
    var incomplete = pr && (pr.complete === false || pr.truncated || pr.blocked ||
      /^(length|blocked|empty|error|unknown|aborted|interrupted)$/i.test(String(pr.finishReason || "")));
    var failed = !j || j._status !== 200 || !!j.error || !!(j.toolResult && !j.toolResult.ok) || incomplete;
    blog("timing", "response total " +
      (((Date.now() - (ctx.live._sentAt || ctx.turnStartedAt || Date.now())) / 1000).toFixed(1)) + "s" +
      (ctx.live._firstTextAt && ctx.live._sentAt
        ? ", thinking " + ((ctx.live._firstTextAt - ctx.live._sentAt) / 1000).toFixed(1) + "s" : ", no streamed text"));
    blogDetail("model-output",{surface:"provider-visible-response",turn:ctx.qid,status:j&&j._status||0,elapsedMs:Date.now()-(ctx.live._sentAt||ctx.turnStartedAt||Date.now()),visibleText:text});
    blog(failed ? "ai-error" : "ai-reply",
      (ctx.checkGrade ? "[grading] " : "") +
      (j && j.grade ? "grade=" + (j.grade.outcome || "?") + " " : "") +
      (j && j.error ? "error=" + j.error + " " : "") +
      (stripMarkers(text) || "(no text)"));
    if (!failed) captureEcho(j, ctx);
    if (failed) {
      if (ctx.checkGrade && !(j && j.error === "aborted")) {
        finishCheckGrade(ctx, "", true); // Partial prose is never an accepted grade.
        return;
      }
      // Rejected output is never an executable diagram. A retry can teach
      // the concept again from the last verified scene without partial commits.
      if (!(j && j.error === "aborted") && scheduleChapterRetry(ctx, j, "incomplete")) return;
      failAsk(ctx.live, j || { _status: 502, error: "incomplete-provider-response" }, "", ctx);
      return;
    }
    if (!ctx.textOnly && !ctx.smallChat && j.boardDecision && agentCore() && agentCore().runBoardTeacher) {
      runTeacherDecision(j, ctx); return;
    }
    if (ctx.entryBody && ctx.entryBody.teacherLoop && !String(text).trim()) {
      if (ctx.checkGrade) finishCheckGrade(ctx, "", true);
      else failAsk(ctx.live, { _status: 502, error: "missing-teacher-decision" }, "", ctx);
      return;
    }
    if (!String(text).trim()) {
      if (ctx.checkGrade) { finishCheckGrade(ctx, "", true); return; }
      failAsk(ctx.live, { _status: 502, error: "empty" }, "", ctx, "empty"); return;
    }
    var memM = memApi(); // R2 memory write path: proposal -> consent chip / auto-save with undo
    // Quiz/critique/chapter commands are instructions, not confusion:
    // never propose "confused" for them (WhatsApp fault 7).
    var commandTurn = !!(ctx.quiz || ctx.critique || ctx.checkGrade || ctx.slash === "quiz" ||
      typeof ctx.chapter === "number" || isQuizCommand(ctx.displayQ || ctx.q) ||
      isCritiqueCommand(ctx.displayQ || ctx.q));
    var sigTopic = j.signals && j.signals.topic ? String(j.signals.topic) : "";
    var sigProp = (!commandTurn && j.signals && (j.signals.confused || j.signals.failedCheck) &&
        sigTopic && !/\b(quiz|critique|test me)\b/i.test(sigTopic))
      ? [{ t: sigTopic.slice(0, 60), k: "confused",
          txt: "Still confused about " + sigTopic.slice(0, 80) + " \u2014 reteach smaller, analogy first." }] : [];
    var memItems = commandTurn ? [] : (Array.isArray(j.memory) ? j.memory : []);
    // N6: memory only from an accepted, verified interaction. Hold the
    // proposal on ctx; it is offered for consent only after the canvas
    // verifies (drawLessons) or a text turn is accepted -- never from a
    // reply that still has to survive compile/geometry/repair, and a
    // repaired reply replaces (never inherits) the rejected proposal.
    ctx.memProposal = memItems.concat(sigProp).slice(0, 1);
    ctx.proposeMemory = function () {
      if (memM && memM.propose && ctx.memProposal && ctx.memProposal.length)
        memM.propose(ctx.memProposal);
      ctx.memProposal = [];
    };
    text = String(text).replace(/\[\[\s*remember\s*:[^\]]+\]\]/gi, "").trim(); // older server fallback
    // [[board]]: the model wants the current board summary (backend contract)
    if (!ctx.repaired && /\[\[\s*board\s*\]\]/i.test(text) && !/\[\[\s*draw\s*\]\]/i.test(text)) {
      var scene = S.api && S.api.getSceneJSON ? S.api.getSceneJSON() : S.scene;
      Promise.resolve(scene).then(function (s) {
        if (!boardOwnerCurrent() || S !== ctx.mine || ctx.seq !== S.askSeq) return;
        var sum = boardStateText(); // actual scene; empty board = empty, no skeleton
        repairAsk(ctx, "board summary", { tool: "board", scope: "board", title: "board summary",
          text: sum || "nothing yet" }, "Here is the current board. Answer and draw as needed.");
      });
      return;
    }
    var toolDirs = ctx.boardMode ? parseToolDirectives(text)
      : { tools: [], toggles: [], actions: [] };
    if (ctx.boardMode) text = toolDirs.text;
    var compileAt=performance.now(),got=compileBlocks(text,ctx);
    if(ctx.boardMode)blogDetail("board-compile",{turn:ctx.qid,elapsedMs:Math.round(performance.now()-compileAt),blocks:got.ex.blocks||[],errors:got.errors||[]});
    var prose = guardCitations(stripMarkers(got.ex.prose), ctx.citePs ? { passages: ctx.citePs } : j);
    if (ctx.smallChat) prose = prose.replace(/^\s*Check:.*$/gim, "").trim() ||
      "Hi! What would you like to learn today?";
    if (ctx.boardMode && !got.lessons.length && /\[\[\s*draw\s*\]\]/i.test(text)) {
      var parseErr = (got.errors || []).map(function (e) { return (e && (e.message || e.code)) || String(e); }).join("; ") || "draw block produced no elements";
      blog("error", "board-draw parse failed: " + parseErr.slice(0, 500));
      S.busy = false; stepEnd(true);
      ctx.live.busy = false; ctx.live.quizPending = false; ctx.live.retry = true;
      ctx.live.t = prose || "I could not draw that: " + parseErr;
      setStatus("Drawing failed \u2014 tap Retry.");
      paintMsgs(); save(); paintPack(); paintAgenda(); releaseComposerQueue();
      return;
    }
    if (ctx.boardMode && got.lessons.length) { // Board On: draw directly, no lesson/check/player
      // AI erase/clear-all is NOT a user reset: never delete the chat.
      S.expectInternalEmpty = true; S.expectInternalEmptyAt = Date.now();
      var nb = nativeBoard({ trustedSkeleton: true }), drawn = 0, drawErr = "", appliedIds = [];
      got.lessons.forEach(function (l) {
        try {
          var before=boardTraceSnapshot(), appliedAt=performance.now();
          blogDetail("tool-call",{surface:"board",turn:ctx.qid,op:"applyCompiled",source:"model DSL",task:ctx.displayQ||ctx.q,visiblePurpose:prose});
          var r=nb&&nb.applyCompiled(l.compiled,{turnId:ctx.qid});
          blogDetail("tool-result",{surface:"board",turn:ctx.qid,op:"applyCompiled",ok:!!(r&&r.ok),elapsedMs:Math.round(performance.now()-appliedAt),actions:(r&&r.actions||[]).map(function(a){var p=a.payload||{};return {id:a.actionId,op:a.op,target:p.id||p.ids||p.scope||null,from:p.from||null,to:p.to||null};}),results:(r&&r.results||[]).map(function(x){return {id:x.actionId,ok:!!x.ok,appliedIds:x.appliedIds||[],error:x.error||null};})});
          boardTraceDiff(before,boardTraceSnapshot(),ctx.qid);
          if (r && r.ok) { drawn++; appliedIds = appliedIds.concat(r.appliedIds || []); } else drawErr = (r && r.error && (r.error.message || r.error.code)) || "board apply failed";
        } catch (e) { drawErr = String(e && e.message || e); }
      });
      blog(drawn ? "board-draw" : "error", drawn ? "applied " + drawn + " block(s), elements: " + appliedIds.slice(0, 30).join(",") + ((got.errors || []).length ? " | compile warnings: " + got.errors.map(function (e) { return (e && (e.message || e.code)) || String(e); }).join("; ").slice(0, 300) : "") : "board-draw failed: " + drawErr);
      // User intent ALWAYS executes too, even when the model drew --
      // prose claiming "laser selected" beside a diagram is not doing.
      var intentDirsD = userIntentDirs(ctx.q || ctx.displayQ);
      if (intentDirsD) {
        intentDirsD.tools.forEach(function (t) {
          if (toolDirs.tools.indexOf(t) < 0) toolDirs.tools.push(t); });
        intentDirsD.actions.forEach(function (a) {
          if (!toolDirs.actions.some(function (x) { return x.name === a.name; }))
            toolDirs.actions.push(a); });
        intentDirsD.toggles.forEach(function (t) {
          if (!toolDirs.toggles.some(function (x) { return x.name === t.name; }))
            toolDirs.toggles.push(t); });
      }
      executeToolDirectivesAsync(toolDirs).then(function (toolRes) {
      S.busy = false; stepEnd(!drawn);
      ctx.live.busy = false; ctx.live.quizPending = false;
      ctx.live.t = (prose || (drawn ? "Drawn on the board." : "I could not draw that: " + drawErr)) +
        (toolRes.lines.length ? "\n" + toolRes.lines.join("\n") : "") +
        (toolRes.failures.length ? "\n" + toolRes.failures.join("\n") : "");
      if (!drawn) ctx.live.retry = true;
      setStatus(drawn ? "Drawing on the board\u2026" : "Drawing failed — tap Retry.");
      paintMsgs(); save(); paintPack(); paintAgenda();
      if (drawn && appliedIds.length) {
        // Step-by-step: hide same-tick, close sheet, cursor draws each
        // element as it reaches it. Queue releases when drawing ends.
        var drawP = aiCursorDraw(appliedIds);
        if (innerWidth < 900) setPanel(false); // show the board
        drawP.then(function () {
          setStatus("Drawn on the board."); save();
          releaseComposerQueue();
        });
      } else {
        if (drawn && innerWidth < 900) setPanel(false);
        releaseComposerQueue();
      }
      });
      return;
    }
    if (ctx.boardMode && !got.lessons.length) {
      // Tool/toggle request: execute for real (model directive, or the
      // user's own words when the model only claimed it in prose).
      var dirs = toolDirs;
      if (!dirs.tools.length && !dirs.toggles.length &&
          !(dirs.actions || []).length) {
        var ai = actionIntentFromQuestion(ctx.q || ctx.displayQ);
        var ti = ai ? null : toolIntentFromQuestion(ctx.q || ctx.displayQ);
        var gi = (ai || ti) ? null : toggleIntentFromQuestion(ctx.q || ctx.displayQ);
        if (ai) dirs = { tools: [], toggles: [], actions: [ai] };
        else if (ti) dirs = { tools: [ti], toggles: [], actions: [] };
        else if (gi) dirs = { tools: [], toggles: [gi], actions: [] };
      }
      if (dirs.tools.length || dirs.toggles.length ||
          (dirs.actions || []).length) {
        executeToolDirectivesAsync(dirs).then(function (res) {
          S.busy = false; stepEnd(!res.ok);
          ctx.live.busy = false; ctx.live.quizPending = false;
          ctx.live.t = res.lines.concat(res.failures).join("\n") ||
            "I could not do that on the board.";
          if (!res.ok) ctx.live.retry = true;
          setStatus(res.ok ? res.lines[0] : "Tool selection failed — tap Retry.");
          setPanel(false); // never cover the board/library (phone + laptop)
          var isLaser2 = (dirs.tools || []).some(function (t) {
            return /laser/.test(String(t).toLowerCase()); });
          if (res.ok && isLaser2) laserTrailDemo();
          else if (res.ok) aiCursorVisit(dirs);
          paintMsgs(); save(); paintPack(); paintAgenda(); releaseComposerQueue();
        });
        return;
      }
    }
    if (ctx.textOnly || ctx.smallChat) { // greeting/critique/quiz: words only, board untouched, no verifier
      if (ctx.checkGrade) { finishCheckGrade(ctx, prose || stripMarkers(text), false); return; }
      /* memory archived */
      S.busy = false; stepEnd(false);
      ctx.live.busy = false; ctx.live.quizPending = false;
      var quiz = ctx.quiz ? parseQuiz(prose || stripMarkers(text)) : null;
      if (quiz) { // answers live only in the structured data, hidden in UI
        ctx.live.quiz = quiz; ctx.live.quizAns = quiz.questions.map(function () { return null; });
        ctx.live.t = quiz.intro || ("Quiz on " +
          (S.agenda ? S.agenda.topic : "this topic") + " -- tap an option for each question.");
      } else ctx.live.t = ctx.quiz ? stripQuizAnswers(prose || stripMarkers(text))
                                   : (prose || stripMarkers(text));
      if (ctx.citePs && ctx.citePs.length)
        ctx.live.t += "\nSources: " + ctx.citePs.map(function (p, i) { return "[P" + (i + 1) + "] " + p.title + (p.section ? " \u2014 " + p.section : ""); }).join("; ");
      setStatus("Answered.");
      setPanel(true); paintMsgs(); save(); paintPack(); paintAgenda();
      if (ctx.annotate) { annotateBoard(); holdComposerQueue(); paintComposer(); } else if (ctx.quiz) { holdComposerQueue(); paintComposer(); } else releaseComposerQueue();
      return;
    }
    // DSL parse error: ONE repair round (same qid) even when part drew;
    // after it, whatever arrived is drawn with its narration (fallback).
    var geomIssues = [];
    if (got.lessons.length && window.SLBoardDSL.verifyGeometry) {
      try { geomIssues = window.SLBoardDSL.verifyGeometry(got.lessons[0].compiled).issues || []; }
      catch (e) { geomIssues = []; }
    }
    if ((got.errors.length || geomIssues.length) && got.ex.blocks.length &&
        !ctx.repaired && S.mode !== "quiz") {
      ctx.live.t = "Drawing and checking the canvas…";
      paintMsgs(); setStatus("Drawing on the board\u2026");
      var inspectErrors = got.errors.map(function (e) {
        return { code: /unknown id/i.test(e) ? "unknown_id" : "draw_parse", fix: e };
      }).concat(geomIssues.map(function (e) {
        return { code: "geometry", fix: e };
      }));
      // Compile/geometry failure happened BEFORE any native execute:
      // report it honestly as typed feedback for one provider repair.
      // (Native execute/inspect failures correct inside drawLessons'
      // real teachLoop; nothing here pretends to have drawn.)
      var obsF = boardObservation();
      var feedback = { ok: false,
        code: inspectErrors[0] && inspectErrors[0].code,
        errors: inspectErrors,
        known_ids: obsF ? obsF.elements.map(function (e) { return e.id; }) : [],
        revision: obsF ? obsF.revision : null,
        fix: "correct once with exact ids, one drawing action, explanation and question on canvas, then wait" };
      repairAsk(ctx, "draw repair", { tool: "draw", scope: "board", title: "draw repair",
        text: ("TOOL_RESULT " + JSON.stringify(feedback) + "\n" +
          got.ex.blocks.join("\n")).slice(0, 1400) },
        "draw repair: fix only the TOOL_RESULT errors; resend ONE corrected [[draw]] step + open Check, exact ids only, then stop.");
      return;
    }
    if (got.lessons.length && typeof ctx.chapter === "number" &&
        got.errors.length && ctx.repaired) {
      // Stream cut / unparsed lines survived the repair round: this is
      // a PARTIAL chapter. Auto-retry the same chapter; if retries are
      // exhausted draw what arrived but do NOT mark it done.
      if (scheduleChapterRetry(ctx, { _status: 502, error: "empty" }, "incomplete"))
        return;
      failAsk(ctx.live, { _status: 502, error: "incomplete-drawing" }, "", ctx);
      return;
    }
    if (ctx.checkGrade && (!got.lessons.length || !ctx.serverGrade || !["correct", "incorrect", "partly_correct"].includes(ctx.serverGrade.outcome) ||
        ctx.serverGrade.turnId !== ctx.qid || ctx.serverGrade.generation !== S.turnGen ||
        ctx.serverGrade.answerId !== ctx.checkGrade.answerId || ctx.serverGrade.checkId !== ctx.checkGrade.checkId)) {
      finishCheckGrade(ctx, "", true);
      return;
    }
    if (got.lessons.length) {
      S.busy = false; stepEnd(false);
      if (ctx.checkGrade) {
        ctx.checkQ = chapterCheckQ(prose, got.lessons, ctx.checkGrade.ch);
        ctx.onHostVerified = function (verified, commitCandidate) {
          return finishCheckGrade(ctx, prose, false, verified, commitCandidate);
        };
        ctx.onHostFailed = function () { finishCheckGrade(ctx, "", true); };
        drawLessons(got.lessons, ctx.live, prose, "", ctx.mine, ctx);
        return;
      }
      if (typeof ctx.chapter === "number") {
        ctx.checkQ = chapterCheckQ(prose, got.lessons, ctx.chapter);
        ctx.lessonSteps = got.lessons[0].compiled.steps.length;
        if (new RegExp("Chapter\\s+" + (ctx.chapter + 1) + "\\s*/\\s*" +
            (S.agenda ? S.agenda.items.length : 0) + "\\s*:[^\\n]*\\bdone\\b", "i").test(text))
          ctx.chapterComplete = true;
        // Progress/gate commit only after the host verifies the canvas
        // (drawLessons callback), never on the model response alone.
        ctx.onHostVerified = function () { chapterSuccess(ctx, true); return false; };
        ctx.onHostFailed = function () { chapterPause(ctx); };
      }
      if (ctx.citePs && ctx.citePs.length)
        prose += "\nSources: " + ctx.citePs.map(function (p, i) { return "[P" + (i + 1) + "] " + p.title + (p.section ? " \u2014 " + p.section : ""); }).join("; ");
      drawLessons(got.lessons, ctx.live, prose, "", ctx.mine, ctx);
      return;
    }
    // No usable drawing. One repair round (same qid, assist_data) when a
    // drawing was expected: teach/deep mode, a [[draw]] that did not parse,
    // or a teach/draw question. Quiz/small follow-ups may answer in text.
    var wantDraw = !ctx.smallChat && !ctx.textOnly &&
      (typeof ctx.chapter === "number" || ctx.continuation || ctx.checkGrade ||
      (S.mode !== "quiz" &&
      (got.ex.blocks.length > 0 || S.deep || S.mode === "teach" ||
       /\b(teach|draw|diagram|explain|show me|walk me through)\b/i.test(ctx.q))));
    if (wantDraw && !ctx.repaired) {
      var why = got.ex.blocks.length
        ? "draw parse error: " + (got.errors.join("; ") || "no elements parsed") +
          "\n" + got.ex.blocks.join("\n").slice(0, 900)
        : "no [[draw]] block in the reply. The learner asked to be taught on the board; " +
          "resend with one [[draw]] block (steps + narration) and a Check question.";
      ctx.live.t = "Drawing and checking the canvas…"; // repair is silent
      paintMsgs(); setStatus("Drawing on the board\u2026");
      repairAsk(ctx, "draw repair", { tool: "draw", scope: "board",
        title: "draw parse error", text: why.slice(0, 1400) },
        "draw repair: resend the whole corrected [[draw]] block + Check only.");
      return;
    }
    if (typeof ctx.chapter === "number" && (ctx.repaired || wantDraw) &&
        scheduleChapterRetry(ctx, { _status: 502, error: "empty" }, "incomplete"))
      return; // incomplete chapter re-teaches itself; Resume only if exhausted
    // Text-only answer: show it in the open sheet, say plainly there is no
    // drawing, and offer Retry \u2014 never a silent empty board.
    S.busy = false; stepEnd(false);
    ctx.live.busy = false;
    if (!ctx.quiz && ctx.proposeMemory) ctx.proposeMemory();
    // never fall back to the raw reply: that is how [[web:...]] leaked
    // when stripping left the prose empty (live test 7)
    var quiz2 = ctx.quiz ? parseQuiz(prose || stripMarkers(text)) : null;
    if (quiz2) {
      ctx.live.quiz = quiz2; ctx.live.quizAns = quiz2.questions.map(function () { return null; });
      ctx.live.t = quiz2.intro || "Quiz -- tap an option for each question.";
    } else {
      ctx.live.t = ensureCheck(ctx.quiz ? stripQuizAnswers(prose || "I could not write that quiz this time.")
                                         : (prose || "I could not draw that this time."), [], ctx);
      if (ctx.repaired || wantDraw) ctx.live.t += "\n(No drawing arrived \u2014 tap Retry and I will draw it.)";
    }
    ctx.live.quizPending = false;
    ctx.live.retry = !!(ctx.repaired || wantDraw || promisesRetry(ctx.live.t));
    setPanel(true);
    if (typeof ctx.chapter === "number" && !ctx.repaired && !wantDraw) {
      ctx.checkQ = extractCheck(ctx.live.t) || genericCheckQ(ctx.chapter);
      chapterSuccess(ctx, false); // progress paints before the message
    }
    setStatus(S.agenda && S.agenda.stoppedAt ? stoppedCopy(S.agenda)
      : S.agenda && S.agenda.awaitingCheck != null
        ? "Paused at the Check \u2014 answer in chat, Continue, or Skip check."
        : wantDraw || ctx.repaired
          ? "Answered in text \u2014 no drawing this time. Retry to draw it."
          : "Answered in the sheet.");
    paintMsgs(); save(); paintPack();
    if (typeof ctx.chapter === "number" && (ctx.repaired || wantDraw))
      chapterPause(ctx); // no drawing: Resume, not done
    if (ctx.live.retry || ctx.quiz) { holdComposerQueue(); paintComposer(); } else releaseComposerQueue();
  }
  function buildRepairBody(ctx, repair) {
    // Shared by compile-error repair and the native loop's bounded
    // correction: same qid, typed observation + TOOL_RESULT feedback.
    var data = repair && repair.tool ? repair : {
      tool: "draw", scope: "board", title: "draw repair",
      text: ("TOOL_RESULT " + JSON.stringify(repair.toolResult || {}) +
        "\n" + (repair.partialDsl || "")).slice(0, 1400) };
    return repairBody(ctx, data,
      "draw repair: fix only the TOOL_RESULT errors; resend ONE corrected [[draw]] step + open Check, exact ids only, then stop.");
  }
  function attachGrade(body, grade, answer) {
    if (!grade || !body.teacherSession) return;
    body.checkGrade = { checkId: grade.checkId, answerId: grade.answerId,
      answer: answer, turnId: body.turnId, generation: body.teacherSession.generation };
  }
  function repairBody(ctx, data, question) {
    var depth = ctx.depth || (S.deep ? "deep" : "quick");
    var obsR = boardObservation();
    var body = { mode: "assist_data", surface: "board", route: "#/board", stream: true,
      qid: ctx.qid, pick: boardPick(), modelChoice: (boardPick() && (boardPick().provider || boardPick().model)) || "auto", question: question, data: data,
      depth: depth, memory: memoryLines(ctx.q), prefs: boardPrefs(depth),
      history: ctx.history,
      teacherSession: cleanTeacherSession(S.teacherSession),
      turnId: ctx.qid,
      boardState: obsR || boardStateText(),
      boardRevision: obsR ? obsR.revision : undefined,
      page: { kind: "board", title: (S.lesson && S.lesson.title) || "Excalidraw Assist board",
              route: "#/board", text: (opts.boardMode ? boardFullStateText() : boardStateText()) || S.summary || "" } };
    attachGrade(body, ctx.checkGrade, ctx.displayQ);
    var pkOv = packs() ? packs().override("board") : null;
    if (pkOv) body.pack = pkOv;
    if (ctx.slash) body.slash = ctx.slash;
    if (ctx.agendaBody) body.agenda = ctx.agendaBody;
    else if (S.agenda && typeof ctx.chapter === "number")
      body.agenda = agendaBody(S.agenda, ctx.chapter, "teaching");
    return body;
  }
  function repairAsk(ctx, label, data, question) {
    if (ctx._repairUsed || ctx.repaired) { // max ONE repair per turn
      failAsk(ctx.live, { _status: 502, error: "incomplete-drawing" }, "", ctx);
      return;
    }
    ctx._repairUsed = true;
    sendAsk(repairBody(ctx, data, question), ctx.live, ctx.seq, ctx.mine)
      .then(function (j) {
        finishAsk(j, Object.assign({}, ctx, { repaired: true }));
      });
    void label;
  }
  // Bare greetings/small chat are chat only: never a drawing, Check,
  // grade, repair or verifier turn, whatever mode/model is selected.
  function isSmallChat(q) {
    return /^(?:hi+|hello+|hey+|hola|namaste|good\s+(?:morning|afternoon|evening|night)|how\s+are\s+you|what'?s\s+up|thanks?|thank\s+you|ok(?:ay)?\s+thanks?|bye+|goodbye|see\s+you)[\s!.?]*$/i
      .test(String(q || "").trim());
  }
  function ask(q, instruction, opts) {
    opts = opts || {};
    if (!boardOwnerCurrent() || !String(q || "").trim()) return false;
    if (String(q).length > 10000) { setStatus("Keep your question and attachments under 10,000 characters."); return false; }
    q = String(q).trim();
    blog(opts.noUser ? "ask-internal" : "ask", q +
      (opts.checkGrade ? " [checkGrade]" : "") +
      (opts.fromAnswer ? " [fromAnswerBar]" : "") +
      (typeof opts.chapter === "number" ? " [chapter " + (opts.chapter + 1) + "]" : ""));
    // SIMPLE CHAT (2026-12-24): no lesson/memory/mode/check/quiz/deep,
    // no backend guard purpose. Plain model chat only; log stays.
    instruction = ""; opts = { noUser: !!opts.noUser, simpleChat: true, textOnly: true, notCheckAnswer: true, boardMode: S.boardAI !== false };
    S.agenda = null; S.deep = false; S.mode = "chat"; S.slash = ""; S.app = null;
    if (S.teacherSession) S.teacherSession = Object.assign({}, S.teacherSession, { phase: "idle", pendingCheck: null });
    var entryKind = "message"; if (false) agentCore() && agentCore().classifyLearnerTurn ? agentCore().classifyLearnerTurn(q, S.teacherSession) : "message";
    if (!opts.noUser && entryKind === "stop") { pushMsg("u", q); stopTurn(); return true; }
    if (!opts.noUser && entryKind === "pause") { pushMsg("u", q); if (S.busy) stopTurn(); else pauseAgenda(); return true; }
    if (!opts.noUser && /^(?:why|what happened|diagnos|status\b)/i.test(q) &&
        /\b(stuck|not working|fail|error|wrong|happened|diagnos|status)\b/i.test(q)) {
      pushMsg("u", q);
      var d = S.lastDiag, lmD = metaSel();
      pushMsg("a", d
        ? "Real last state (" + d.at + "): stage = " + d.stage +
          "; model = " + d.model + "; effort = " + d.effort +
          (d.error ? "; error = " + d.error : "; no error recorded") +
          (d.verifier ? "; verifier = " + d.verifier : "") +
          (S.busy ? "; a turn is still running now." : "; nothing is running now.")
        : "No error recorded yet this session. Model = " +
          lmD.model + " via /api/meta, effort = " +
          ((boardPick() && boardPick().effort) || lmD.effort || "low") +
          (S.busy ? ". A turn is running now." : ". Nothing is running now."));
      setPanel(true); paintMsgs(); save();
      return true;
    }
    if (S.busy) return false;
    // DETERMINISTIC BOARD COMMAND (owner fix 2026-12-24): a pure tool/
    // action/toggle command executes NOW, locally -- no model call, so
    // no prose hallucination, no waiting, no credits. Verified async
    // (React state), sheet closes on phone so the board/tool is visible.
    if (!opts.noUser && S.boardAI !== false) {
      var pureDirs = pureCommandIntent(q);
      if (pureDirs) {
        pushMsg("u", q);
        var pureMine = S;
        blog("board-command", "deterministic (no model): " + q);
        executeToolDirectivesAsync(pureDirs).then(function (res) {
          if (S !== pureMine) return;
          var line = res.lines.concat(res.failures).join("\n") ||
            "I could not do that on the board.";
          pushMsg("a", line);
          setStatus(res.ok ? res.lines[0] : "Could not do that \u2014 " +
            (res.failures[0] || "unknown error"));
          setPanel(false); // never cover the board/library (phone + laptop)
          paintMsgs(); save();
          var isLaser = (pureDirs.tools || []).some(function (t) {
            return /laser/.test(String(t).toLowerCase()); });
          if (res.ok && isLaser) laserTrailDemo();
          else if (res.ok) aiCursorVisit(pureDirs);
        });
        return true;
      }
    }
    if (!opts.noUser && !opts.checkGrade && typeof opts.chapter !== "number" &&
        !opts.quiz && !opts.critique && isSmallChat(q)) {
      opts = Object.assign({}, opts, { smallChat: true, textOnly: true, notCheckAnswer: true });
      instruction = "Greeting/small chat only. Reply briefly in prose. No drawing, no diagram, no Check question, no lesson.";
    }
    if (!opts.noUser && entryKind === "resume" && S.teacherSession && ["paused", "stopped"].indexOf(S.teacherSession.phase) >= 0) { pushMsg("u", q); resumeAgenda(); return true; }
    if (!opts.noUser && S.teacherSession && S.teacherSession.phase === "stopped" && ["resume", "new-topic"].indexOf(entryKind) < 0) {
      S.teacherSession = Object.assign({}, S.teacherSession, { phase: "idle" });
    }
    // Exactly-once at the door: a direct/retry ask for a completed
    // chapter (or past a stop gate) never re-sends it.
    if (typeof opts.chapter === "number" && S.agenda) {
      var chIdx = Math.floor(opts.chapter);
      if (!S.agenda.items[chIdx] || S.agenda.items[chIdx].status === "done") {
        var nxtCh2 = agendaNextIndex(S.agenda.items);
        if (nxtCh2 < 0) { setStatus("All chapters done \u2014 nothing to repeat."); return true; }
        return askChapter(nxtCh2, { retryAttempt: opts.retryAttempt || 0 });
      }
      if (S.agenda.stoppedAt && S.agenda.stopAfter && chIdx >= S.agenda.stopAfter) {
        setStatus(stoppedCopy(S.agenda));
        paintAgenda(); paintPlayer();
        return true;
      }
    }
    // A bare stop instruction mid-lesson sets the gate, even while a
    // Check is awaiting: "stop after chapter 6" is a setting, never a
    // Check answer and never an outline label.
    if (S.agenda && typeof opts.chapter !== "number" && !opts.noUser &&
        !opts.notCheckAnswer && !opts.checkGrade && q.length < 90 &&
        /^(?:please\s+)?(?:stop|pause|halt|break|only teach)\b/i.test(q)) {
      var stopReq = parseStopAfter(q);
      if (stopReq && !parseAgenda(q)) {
        pushMsg("u", q);
        setStopAfter(Math.min(stopReq, S.agenda.items.length));
        pushMsg("a", S.agenda.stoppedAt ? stoppedCopy(S.agenda)
          : "Okay \u2014 I will pause after chapter " + S.agenda.stopAfter +
            " (" + S.agenda.items[S.agenda.stopAfter - 1].label +
            "). Resume beyond continues from there.");
        return true;
      }
    }
    reconcilePendingCheck();
    var pending = S.teacherSession && S.teacherSession.pendingCheck;
    var preference = agentCore()?.questionPreference(q), pacingDirective = preference === "defer";
    if (!opts.noUser && !opts.checkGrade && preference) {
      S.questionsDeferred = preference === "defer";
      opts.notCheckAnswer = true;
    }
    if (S.questionsDeferred && !opts.fromAnswer) opts.notCheckAnswer = true;
    if (entryKind === "clarification" && /\b(?:text[ -]only|only text|no diagrams?|just (?:write|use) text)\b|सिर्फ टेक्स्ट/iu.test(q)) opts.textOnly = true;
    if (pending && !opts.noUser && !opts.notCheckAnswer && !opts.textOnly &&
        !opts.quiz && !opts.critique && !isQuizCommand(q) && !isCritiqueCommand(q)) {
      if (entryKind === "answer" && !/^(?:text[ -]only|can you|could you|please explain|\/)/i.test(q)) {
        if (!S.agenda) {
          return ask(q, "Respond to the pending answer accurately. Choose whether to explain, correct, continue teaching or ask a follow-up according to the student's preferences. A follow-up question is optional.",
            { notCheckAnswer: true, continuation: true, checkGrade: {
              question: pending.question, checkId: pending.id,
              answerId: gradeAnswerId(pending.id, pending.question, q) } });
        }
      } else if (entryKind !== "continue" && entryKind !== "skip") opts.notCheckAnswer = true;
    }
    // Concept-wait: student reply drives feedback + one drawing
    // (correction or next concept); continue/next/ok advances one concept.
    if (S.agenda && S.agenda.conceptWait != null &&
        typeof opts.chapter !== "number" && !opts.noUser &&
        !opts.notCheckAnswer && !opts.quiz && !opts.critique &&
        !isQuizCommand(q) && !isCritiqueCommand(q) &&
        parseSlash(q).slash !== "quiz") {
      if (/^(skip|continue|next|go on|move on|ok|okay|yes|got it)\b/i.test(q) && q.length < 40) {
        pushMsg("u", q); stopPlay(); continueCheck(true); return true;
      }
      var cQuestion = /^(explain|why|how|what|when|where|which|who|can you|could you|show me|teach|draw|simpler|deeper|again|repeat|i don'?t understand|not clear|confused)\b/i.test(q) &&
        !/\bbecause\b/i.test(q);
      if (!cQuestion || isAnswerLike(q)) {
        stopPlay();
        return gradeCheckAnswer(S.agenda.conceptWait,
          S.agenda.checkQ || genericCheckQ(S.agenda.conceptWait), q);
      }
    }
    // Check-pause (fix-long3 B) + fix-long4: while a Check is awaiting,
    // the student's message IS the answer -- including "A: because..."
    // and bare lists, which parseAgenda would otherwise misread as a
    // new outline and replace the agenda (Instagram fault). It is
    // consumed even while stopped-at-N: the answer is recorded as
    // feedback for the next chapter, stopAfter/stoppedAt untouched.
    // Only explicit quiz/critique commands and question-like follow-ups
    // that cannot parse as an outline escape the gate (gate stays).
    if (S.agenda && S.agenda.awaitingCheck != null &&
        typeof opts.chapter !== "number" && !opts.noUser &&
        !opts.notCheckAnswer && !opts.quiz && !opts.critique &&
        !isQuizCommand(q) && !isCritiqueCommand(q) &&
        parseSlash(q).slash !== "quiz") {
      var gateCh = S.agenda.awaitingCheck, gateQ = checkQFor(gateCh);
      var questionLike = (/^(explain|why|how|what|when|where|which|who|can you|could you|show me|teach|draw|give me|example|simpler|deeper|again|repeat|i don'?t understand|not clear|confused)\b/i.test(q) ||
        (/\?\s*$/.test(q) && /\b(why|how|what|when|where|which|who|explain|simpler|example)\b/i.test(q))) &&
        !/\bbecause\b/i.test(q); // "why? because..." is an answer
      var looksLikeOutline = !!parseAgenda(parseSlash(q).rest || q);
      if (!questionLike || looksLikeOutline || isAnswerLike(q)) {
        if (/^(skip|continue|next|go on|move on)\b/i.test(q) && q.length < 40) {
          pushMsg("u", q); stopPlay(); continueCheck(true); return true;
        }
        stopPlay();
        // Feedback now, in its own turn -- incl. while stopped-at-N
        // (grade, teach nothing past the stop, stopAfter untouched).
        return gradeCheckAnswer(gateCh, gateQ, q);
      }
    }
    // A Check can be pending without gating: stopped-at-N with
    // Auto-continue on, or the final chapter. Answering it still gets
    // feedback at once; it never teaches past the stop.
    if (S.agenda && S.agenda.awaitingCheck == null &&
        typeof opts.chapter !== "number" && !opts.noUser &&
        !opts.notCheckAnswer && !opts.quiz && !opts.critique &&
        !opts.checkGrade && !isQuizCommand(q) && !isCritiqueCommand(q) &&
        parseSlash(q).slash !== "quiz") {
      var pendFinal = agendaNextIndex(S.agenda.items) < 0;
      var pendCh = S.agenda.stoppedAt && S.agenda.checkChapter != null &&
          S.agenda.checkChapter === S.agenda.stopAfter - 1
        ? S.agenda.checkChapter
        : pendFinal ? S.agenda.checkChapter : null;
      if (pendCh != null && S.agenda.items[pendCh] &&
          S.agenda.items[pendCh].status === "done" &&
          !(pendFinal && isExplicitLongTopic(q))) {
        var pendQuestion = (/^(explain|why|how|what|when|where|which|who|can you|could you|show me|teach|draw|give me|example|simpler|deeper|again|repeat|i don'?t understand|not clear|confused)\b/i.test(q) ||
          (/\?\s*$/.test(q) && /\b(why|how|what|when|where|which|who|explain|simpler|example)\b/i.test(q))) &&
          !/\bbecause\b/i.test(q);
        if (/^(skip|continue|next|go on|move on)\b/i.test(q) && q.length < 40) {
          pushMsg("u", q); clearCheckGate(S.agenda);
          paintAgenda(); paintPlayer(); saveNow();
          setStatus(S.agenda.stoppedAt ? stoppedCopy(S.agenda)
            : "Check skipped. All chapters done.");
          return true;
        }
        if (!pendQuestion || isAnswerLike(q))
          return gradeCheckAnswer(pendCh, checkQFor(pendCh), q);
      }
    }
    // Long topic -> deterministic agenda + chapter loop (WhatsApp fault 1).
    // Fix-long4: an ACTIVE agenda is never replaced by a colon/list
    // message, an answer-like message, or anything while a Check/stop
    // gate is up -- only a deliberate explicit long-topic ask replaces
    // it (and never while gated: Continue/Skip/Clear first).
    if (typeof opts.chapter !== "number" && !opts.critiqueReady &&
        !opts.checkGrade) {
      var pre = parseSlash(q);
      // The old agenda is opt-in only; a normal request for a complete
      // topic is not permission to force chapters, checkpoints or pauses.
      var explicitAgenda = /\b(?:chapter by chapter|one chapter at a time|stop after chapter|pause after chapter|make (?:me )?(?:an? )?outline|follow (?:this|the) outline)\b/i.test(pre.rest || q);
      var fresh = pre.slash === "quiz" || !explicitAgenda ? null : parseAgenda(pre.rest || q);
      if (fresh && S.agenda && S.agenda.phase !== "done" &&
          (S.agenda.awaitingCheck != null || S.agenda.stoppedAt ||
           !isExplicitLongTopic(pre.rest || q)))
        fresh = null; // follow-up / Check answer inside the current outline
      if (fresh) return startAgenda(fresh, q);
    }
    // Critique follow-up: agenda + real board summary, adversarial,
    // textOnly -- fetched first, shown question stays the learner's words.
    if (typeof opts.chapter !== "number" && !opts.critiqueReady &&
        (opts.critique || isCritiqueCommand(q))) {
      var critQ = q, critMine = S, critGen = S.turnGen, critChat = captureGen();
      setPanel(true);
      setStatus("Reading your board for the critique\u2026");
      sceneSummary().then(function (sum) {
        if (!S || S !== critMine || !genCurrent(critChat) || S.busy || critGen !== S.turnGen || S.stopAsk) return;
        ask(critiquePrompt(critQ, sum),
          "design-critique, adversarial. Reply in text only, no [[draw]] block.",
          { textOnly: true, annotate: true, critique: true, critiqueReady: true,
            displayQ: critQ });
      });
      return true;
    }
    var shownQ = opts.displayQ || q, parsed = parseSlash(q), slash = parsed.slash || "";
    // Quiz follow-up: structured, interactive, agenda-scoped, textOnly.
    // Retained /quiz slash must not hijack critique/chapter/teach
    // follow-ups (quiz -> critique sequence): only an explicit quiz
    // command, or a bare topic while in quiz mode, is a quiz turn.
    var visualQuiz = !opts.textOnly && /\bquiz\b/i.test(q) && /\b(diagram|draw|visual|board)\b/i.test(q);
    var quizTurn = !S.questionsDeferred && !visualQuiz && !pacingDirective && !!(opts.quiz || parsed.slash === "quiz" || isQuizCommand(q) ||
      (S.mode === "quiz" && typeof opts.chapter !== "number" && !opts.textOnly &&
       !opts.critique && !/^\s*(?:teach|explain|show me|draw|critique|review)\b/i.test(q)));
    if (!quizTurn && slash === "quiz" && typeof opts.chapter !== "number" && !opts.critiqueReady) {
      slash = ""; S.slash = ""; if (S.mode === "quiz") S.mode = "teach";
    }
    if (typeof opts.chapter === "number" || opts.critique) { slash = ""; S.slash = ""; }
    if (quizTurn && typeof opts.chapter !== "number") {
      opts = Object.assign({}, opts, { quiz: true, textOnly: true });
      if (slash !== "quiz") { S.mode = "quiz"; S.deep = false; S.slash = "quiz"; slash = "quiz";
        var PQz = packs(); if (PQz) PQz.setOverride("board", "quiz-check"); }
      var doneLabels = S.agenda
        ? S.agenda.items.filter(function (it) { return it.status === "done"; })
            .map(function (it) { return it.label; }) : [];
      instruction = (instruction ? instruction + " " : "") +
        "quiz: write exactly 5 questions" +
        (S.agenda ? " on " + S.agenda.topic +
          (doneLabels.length ? ", only from chapters already taught (" + doneLabels.join(", ") + ")"
                             : ", from the agenda chapters") : " on the current topic") +
        ", mixing recall with one scenario/trade-off question. Use EXACTLY this format and " +
        "nothing else: Q1: <question>\nA) <option>\nB) <option>\nC) <option>\nD) <option>\n" +
        "Answer: <A-D>\nExplanation: <one line> -- repeated as Q2..Q5. No [[draw]] block, " +
        "no hints before the options, plausible wrong options.";
    }
    if (slash) {
      q = parsed.rest || "the current topic";
      S.slash = slash;
      if (slash === "deep") { S.deep = true; S.mode = "deep"; }
      if (slash === "quiz") { S.mode = "quiz"; S.deep = false; var PQ = packs(); if (PQ) PQ.setOverride("board", "quiz-check"); }
      if (slash === "eli5" || slash === "exam") { S.mode = "teach"; }
    } else if (!opts.keepSlash) { slash = S.deep && typeof opts.chapter !== "number" ? "deep" : quizTurn ? "quiz" : ""; S.slash = slash; }
    var depth = opts.depth || (S.deep || slash === "deep" ? "deep" : "quick");
    // Follow-ups inherit agenda/topic (fault 2): sharding simpler, quiz,
    // critique, examples... A brand-new teach topic does not.
    var agendaIdx = typeof opts.agendaChapter === "number" ? opts.agendaChapter
      : typeof opts.chapter === "number" ? opts.chapter : null;
    var attachAgenda = !!opts.checkGrade;
    if (S.agenda && typeof opts.chapter !== "number" && !opts.checkGrade) {
      var matched = agendaMatchIndex(shownQ + " " + q);
      var referential = !!(opts.quiz || opts.critique || matched != null ||
        /\b(simpler|simple|eli5|example|why|how|what about|this|it|continue|deeper|again|shard|quiz|critique)\b/i.test(shownQ) ||
        shownQ.length < 90);
      var newTopic = /^\s*(?:teach|explain|show me|draw|walk me through)\b/i.test(shownQ) &&
        matched == null && !opts.quiz && !opts.critique;
      attachAgenda = referential && !newTopic && !pacingDirective;
      if (attachAgenda) {
        agendaIdx = matched != null ? matched : agendaIndexOf(S.agenda.items);
        instruction = (instruction ? instruction + " " : "") + agendaContextText(agendaIdx) +
          " Answer this follow-up inside that topic: if you use an analogy, map every part " +
          "back to " + S.agenda.topic + " with a concrete example; for sharding name the " +
          "shard key, the hot-shard risk and rebalancing. Keep the same scale and examples.";
      } else if (newTopic && S.agenda.phase !== "done") {
        S.agenda.phase = "paused";
        S.agendaRun = { active: false, paused: true, error: false, pendingNext: null, waiting: false };
      }
    }
    var mine = S; // a reply landing after teardown/re-entry must not paint the new page
    var P0 = packs(); if (P0) P0.clearServer("board");
    S.packpop = false;
    S.busy = true; S.stopAsk = false;
    S.lastAsk = { q: q, displayQ: shownQ, instruction: instruction || "",
      opts: { chapter: typeof opts.chapter === "number" ? opts.chapter : undefined,
              quiz: !!opts.quiz, critique: !!opts.critique,
              critiqueReady: !!opts.critiqueReady, textOnly: !!opts.textOnly,
              annotate: !!opts.annotate, displayQ: shownQ, noUser: true,
              agendaChapter: agendaIdx, depth: depth, citePs: opts.citePs || null,
              checkGrade: opts.checkGrade || undefined,
              retryAttempt: opts.retryAttempt || 0,
              lesson: opts.lesson || null, turnStartedAt: S.turnStartedAt || Date.now() } };
    var seq = ++S.askSeq;
    var qid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
    S.turnGen = (S.turnGen || 0) + 1; // new turn owns the board; old callbacks stale
    var turnKind = agentCore() && agentCore().classifyLearnerTurn
      ? agentCore().classifyLearnerTurn(shownQ, S.teacherSession) : "message";
    if (turnKind === "new-topic" && typeof opts.chapter !== "number" &&
        !opts.notCheckAnswer && !opts.checkGrade && !opts.quiz && !opts.critique && !attachAgenda)
      syncTeacherSession({ topic: shownQ.replace(/^(?:please\s+)?(?:teach me|teach|explain|show me|walk me through|draw|new topic|switch to)\s+/i, "").slice(0, 90),
        phase: "running", pendingCheck: null, conceptIndex: 0, turnId: qid });
    else
      syncTeacherSession({ phase: "running", turnId: qid });
    if (!opts.noUser) pushMsg("u", shownQ);
    // N5: the panel state is the user's choice. Composer asks already
    // have it open; compact answer-bar asks keep it closed and the
    // status pill + answer bar carry the turn. Never auto-open/close.
    S.turnStartedAt = Date.now();
    paintPlayer();
    var live = { r: "a", t: opts.quiz ? "Writing your quiz\u2026"
      : opts.checkGrade ? "Checking your answer\u2026" : "Thinking\u2026", busy: true,
      quizPending: !!opts.quiz, turnId: qid };
    S.msgs.push(live); paintMsgs(); paintPack();
    setStatus(opts.checkGrade ? "Checking your answer\u2026"
                              : "AI Assist is thinking\u2026");
    var pick = boardPick();
    S.pickModel = pick && pick.model ? pick.model : "";
    var obsA = boardObservation();
    var history = S.msgs.filter(function (m) { return m !== live && !m.err && !m.busy && m.t; });
    if (history.length && history[history.length - 1].r === "u") history.pop();
    history = history.slice(-12).map(function (m) { return { role: m.r === "u" ? "user" : "assistant",
        text: (m.r === "u" ? String(m.t) : stripMarkers(m.t)).slice(0, 2000) }; });
    // Retry responses can follow the answer in saved history. The learner
    // attempt must still be the last user turn, including after a reload.
    if (opts.checkGrade) {
      while (history.length && history[history.length - 1].role !== "user") history.pop();
    }
    var body = { mode: "assist", surface: "board", route: "#/board", stream: true,
      qid: qid, pick: pick, textOnly: true, simpleChat: true, boardMode: !!opts.boardMode, smallChat: false, modelChoice: (pick && (pick.provider || pick.model)) || "auto",
      question: q + (instruction ? "\n[" + instruction + "]" : "") +
        (false
          ? "\n[Short request: infer the goal from the board state, pending question" +
            (S.turnState && S.turnState.goal ? " (" + S.turnState.goal + ")" : "") +
            " and history; select the teaching approach and actions that serve the learner.]" : "") +
        (S.deep && !opts.smallChat && typeof opts.chapter !== "number" ? "\n[Deep mode: explain thoroughly at the learner's preferred pace; questions are optional.]" : ""),
      history: history, depth: "quick", memory: [], prefs: {},
      teacherSession: cleanTeacherSession(S.teacherSession), turnId: qid, boardId: S.chatId, questionsDeferred: S.questionsDeferred === true,
      boardState: opts.boardMode ? boardFullStateText() : "",
      // Any provider/model path must pass this to the model (tool
      // knowledge only, no teacher rules). See brain/BOARD-TOOLS.md.
      boardTools: opts.boardMode ? BOARD_TOOL_KNOWLEDGE : "",
      boardRevision: obsA ? obsA.revision : undefined,
      page: { kind: "board", title: (S.lesson && S.lesson.title) || "Excalidraw Assist board",
              route: "#/board", text: boardStateText() || S.summary || "" } };
    attachGrade(body, opts.checkGrade, shownQ);
    body.teacherLoop = false;
    var pkOv = P0 ? P0.override("board") : null;
    if (pkOv) body.pack = pkOv; // manual override only; Auto sends no pack field
    if (slash) body.slash = slash;
    if (opts.lesson) body.lesson = opts.lesson; // Knowledge app: RAG passages, cited [P1]..
    var sentAgenda = null;
    if (S.agenda && (typeof opts.chapter === "number" || attachAgenda || opts.quiz || opts.critique)) {
      sentAgenda = agendaBody(S.agenda, agendaIdx,
        opts.agendaPhase || (typeof opts.chapter === "number" ? "teaching" : "followup"));
      if (opts.checkGrade) sentAgenda.phase = "followup"; // not a chapter teach
      body.agenda = sentAgenda;
    }
    paintAgenda();
    if (!S.steps.length || S.steps.every(function (x) { return x.s === "done" || x.s === "err"; }))
      stepStart(typeof opts.chapter === "number" && S.agenda
        ? "Plan: " + S.agenda.items[opts.chapter].label
        : "Plan: " + (slash ? "/" + slash + " mode" : S.mode + " mode") +
          (opts.quiz ? ", quiz in text, answers hidden"
           : opts.textOnly ? ", critique in text, board untouched" : ", draw on the board"));
    paintSlash();
    var askChatGen = S.chatGen, askChatId = S.chatId;
    saveNow();
    sendAsk(body, live, seq, mine).then(function (j) {
      finishAsk(j, { seq: seq, mine: mine, chatGen: askChatGen, chatId: askChatId,
        qid: qid, q: q, displayQ: shownQ, live: live, entryBody: body,
        history: history, repaired: false, slash: slash, depth: depth,
        textOnly: true, simpleChat: true, boardMode: !!opts.boardMode, smallChat: false, annotate: !!opts.annotate, citePs: opts.citePs || null,
        chapter: typeof opts.chapter === "number" ? opts.chapter : undefined,
        retryAttempt: opts.retryAttempt || 0,
        quiz: !!opts.quiz, critique: !!opts.critique, agendaBody: sentAgenda,
        continuation: !!(opts.continuation || opts.checkGrade ||
          /^(ok|okay|continue|next|yes|got it|and then)\b/i.test(q)),
        checkGrade: opts.checkGrade || null,
        turnStartedAt: S.turnStartedAt });
    });
    return true;
  }
  function runDemo(d) {
    if (S.busy) { setStatus("Wait for this answer, or Stop this turn, then play a demo."); setPanel(true); return; }
    enterReplay(); // snapshot live board/chapter before demo isolation
    S.boardChapter = null;
    var compiled = window.SLBoardDSL.compile(d.dsl);
    pushMsg("a", composeLessonText("Demo: " + d.label + " — drawn locally from a saved script, no AI call.",
      [{ compiled: compiled }]), { demo: true });
    loadLesson(compiled, d.dsl, true);
  }

  function checkBoard() {
    var checkGen = captureGen(), checkTurn = S.turnGen;
    Promise.resolve(boardStateText()).then(function (sum) {
      if (!genCurrent(checkGen) || checkTurn !== S.turnGen || S.stopAsk) return;
      ask("Check my board: is it right? What is missing or wrong?",
        "check-board. The board currently contains: " + (sum || "nothing yet") +
        (S.lesson ? ". The lesson being taught: " + S.summary : "") +
        ". Reply with what is correct, what is missing/wrong, and redraw a corrected " +
        "[[draw]] diagram only if something is wrong; use highlight: on the parts you discuss.",
        { notCheckAnswer: true });
    });
  }
  function signal(kind) {
    var stepCtx = S.lesson && S.step >= 0
      ? "We are teaching '" + stripMarkers(S.lesson.title || "the diagram") +
        "': " + cleanNarration(S.lesson.steps[S.step].narration || "")
      : "Nothing is on the board yet.";
    if (kind === "fast") {
      S.pace = 4400; // slow the player down at once, then ask for smaller steps
      ask("That was too fast. Slow down and redo it in smaller steps.",
        "signal: too-fast. " + stepCtx + " Redraw from here with half as much per step, " +
        "narration on every step, highlight: the part each step is about.",
        { notCheckAnswer: true });
    } else if (kind === "deep") {
      ask("Go deeper on this.",
        "signal: go-deeper. " + stepCtx + " Draw the next level of detail as a new small " +
        "diagram (internals, failure cases, numbers), one idea per step.",
        { notCheckAnswer: true });
    } else if (kind === "example") {
      ask("Show me a concrete example.",
        "signal: example. " + stepCtx + " Draw one concrete worked example with real " +
        "values/names, step by step, laser: pointing at the value that changes each step.",
        { notCheckAnswer: true });
    }
  }

  // ---- export ------------------------------------------------------------
  function download(name, blob) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
  }
  function asBlob(v, type) {
    if (v instanceof Blob) return Promise.resolve(v);
    if (typeof v === "string" && v.indexOf("data:") === 0)
      return fetch(v).then(function (r) { return r.blob(); });
    return Promise.resolve(new Blob([typeof v === "string" ? v : JSON.stringify(v, null, 2)], { type: type }));
  }
  function exportAs(kind) {
    if (!S.api) { setStatus("Board is still loading."); return false; }
    var expGen = captureGen();
    var name = ((S.lesson && S.lesson.title) || "study-board").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    try {
      if (kind === "json") {
        // Export the canonical scene: no pulses, no tombstones.
        syncCanonicalFromLive();
        var scene = S.replayMode && S.replaySnapshot
          ? S.replaySnapshot.scene : S.scene;
        var canon = canonicalScene(scene, sessionCamera()) || scene;
        download(name + ".excalidraw", new Blob(
          [JSON.stringify(Object.assign({ type: "excalidraw", version: 2,
            source: "studylab" }, canon), null, 2)],
          { type: "application/json" }));
        blog("board-action", "export json downloaded: " + name + ".excalidraw");
      } else {
        var fn = kind === "png" ? S.api.exportPNG : S.api.exportSVG;
        if (!fn) { setStatus("This board bundle has no " + kind.toUpperCase() + " export."); return false; }
        Promise.resolve(fn.call(S.api)).then(function (v) {
          return asBlob(v, kind === "png" ? "image/png" : "image/svg+xml");
        }).then(function (b) {
          if (genCurrent(expGen)) { download(name + "." + kind, b);
            blog("board-action", "export " + kind + " downloaded: " + name + "." + kind); }
        }).catch(function (e) {
          blog("error", "board-action export " + kind + " failed: " + (e && e.message || e)); });
      }
    } catch (e) { setStatus("Export failed: " + e.message); return false; }
    return true;
  }

  // ---- page --------------------------------------------------------------
  function teardown() { if(S&&S.hintTimer)clearInterval(S.hintTimer);
    if (!S) return;
    clearInterval(S.refreshTimer);
    if (boardOwnerCurrent()) {
      if (S.nativeTxn) finishNativeTxn(S.nativeTxn, false);
      holdComposerQueue();
      saveNow();
    }
    if (S.ctrl) S.ctrl.abort();
    invalidateTurnWork("teardown");
    S.chatGen++; S.mountGen++;
    clearTimeout(S.saveT); S.busy = false;
    if (S.observer) S.observer.disconnect();
    if (S.api && S.api.destroy) { try { S.api.destroy(); } catch (e) { /* noop */ } }
    document.body.classList.remove("is-board");
    S = null;
  }
  function render(parts, elInner, elFoot) {
    if (SL.viewAs) {
      teardown();
      elInner.textContent = "Private boards are unavailable in view-as mode.";
      return;
    }
    if (S && S.el === elInner && boardOwnerCurrent()) return;
    var scope = SLSync.capture();
    if (!SLSync.current(scope)) {
      elInner.textContent = "Waiting for your account before opening the board…";
      return;
    }
    if (boardLoad && boardLoad.epoch === scope.epoch) return;
    teardown();
    elInner.textContent = "Loading your saved boards…";
    boardLoad = scope;
    var store = SLBoardStore.open(scope, function () { boardStoreUpdated(scope, store); });
    store.load().then(function (boards) {
      if (!SLSync.current(scope) || !/^#\/board(?:\/|$)/.test(location.hash)) return;
      renderReady(parts, elInner, elFoot, scope, store, boards);
      store.refresh();
    }).catch(function () {
      if (SLSync.current(scope)) elInner.textContent = "Board storage could not open. Reload to retry.";
    }).finally(function () { if (boardLoad === scope) boardLoad = null; });
  }
  function renderReady(parts, elInner, elFoot, scope, store, boards) {
    // Already live on this route (duplicate route()/hashchange): keep the
    // mounted board instead of tearing down into another loading screen.
    if (S && S.api && S.el === elInner && elInner.querySelector(".bd-board__mount .excalidraw")) { document.body.classList.add("is-board"); return; }
    teardown();
    S = blank(); S.el = elInner; S.owner = scope; S.store = store; S.initialBoards = boards; S.openFirstRemote = !boards.length;
    S.refreshTimer = setInterval(function () { if (!document.hidden && boardOwnerCurrent()) { store.refresh(); paintModel(); } }, 5000);
    document.body.classList.add("is-board");
    document.title = "Excalidraw Assist · Study Lab";
    elFoot.innerHTML = "";
    elInner.innerHTML =
      '<section class="bd" aria-label="Excalidraw Assist board">' +
        '<div class="bd-board"><p class="bd-loading" role="status">Loading the board\u2026</p></div>' +
        '<button type="button" class="bd-fab" data-bd="panel" aria-expanded="false" aria-haspopup="true" ' +
          'aria-label="Open AI Assist" title="AI Assist: teach me on this board">' + SPARK + "</button>" +
        /* Normal teacher bar (N5): gate actions + compact answer
           affordance. No step counter, Next/Previous or Replay here. */
        '<p class="bd-status" aria-live="polite"></p>' +
        '<div class="bd-scrim" data-bd="panel-close" aria-hidden="true"></div>' +
        '<div class="bd-chat" role="dialog" aria-label="AI Assist" aria-hidden="true">' +
          /* Laptop nav rail (KiroCrew shell layout, >=1200px in boardpage.css):
             same actions as the sheet header, which hides its duplicates there.
             Hidden on phones, where the header + drawer carry navigation. */
          '<nav class="bd-navrail" aria-label="AI Assist navigation"><span class="bd-navrail__mark" aria-hidden="true">' + SPARK + "</span>" +
            '<button type="button" class="bd-navrail__b" data-bd="chats" aria-expanded="false" aria-controls="bdChats" aria-label="Chats" title="Chats">' + ico("message") + "<span>Chats</span></button>" +
            '<button type="button" class="bd-navrail__b" data-bd="newchat" aria-label="New chat" title="New chat">' + ico("pen-square") + "<span>New</span></button>" +
            '<button type="button" class="bd-navrail__b" data-bd="panel-close" aria-label="Board: close Assist, back to the canvas" title="Board">' + ico("board") + "<span>Board</span></button>" +
            appBtns("bd-navrail__b") +
            '<span class="bd-navrail__sp"></span>' +
            "</nav>" +
          '<aside class="bd-pane" id="bdChats" aria-hidden="true"><nav aria-label="Board chats">' +
            '<div class="bd-pane__head"><b>Chats</b>' +
            '<button type="button" class="bd-iconbtn bd-pane__close" data-bd="pane-close" aria-label="Close chats">' + ico("x") + "</button></div>" +
            '<button type="button" class="bd-pane__new" data-bd="newchat">' + ico("pen-square") + "<span>New chat</span></button>" +
            '<p class="bd-pane__sec">Chats</p>' +
            '<div class="bd-pane__list" id="bdChatList"></div>' +
            '<div id="bdMetaSettings"></div>' + '<div id="bdLogBox"></div>' +
            '<div class="bd-pane__foot">' +
              '<button type="button" class="bd-pane__nav" data-bd="panel-close">' + ico("board") + "<span>Board</span></button>" +
            "</div>" +
          "</nav></aside>" +
          '<div class="bd-pane-scrim" data-bd="pane-close" aria-hidden="true"></div>' +
          '<div class="bd-main">' +
          '<div class="bd-sheet__head">' +
            '<button type="button" class="bd-iconbtn" data-bd="chats" aria-expanded="false" aria-controls="bdChats" aria-label="Chats, apps and navigation" title="Chats">' + compactIcon("sidebar") + "</button>" +
            '<span class="bd-header-spacer"></span>' +
            '<button type="button" class="bd-iconbtn" data-bd="newchat" aria-label="New chat" title="New chat">' + ico("pen-square") + "</button>" +
            '<button type="button" class="bd-iconbtn" data-bd="sheet-mini" aria-expanded="true" aria-label="Minimise Assist panel (board stays visible)" title="Minimise Assist panel (board stays visible)">' + ico("chevron-down") + "</button>" +
            '<button type="button" class="bd-iconbtn" data-bd="panel-close" aria-label="Close AI Assist">' + ico("x") + "</button></div>" +
          '<p class="bd-sheet__note" aria-live="polite" hidden></p>' +
          '<div class="bd-msgs" aria-live="polite"></div>' +
          '<div class="bd-slashpop" id="bdSlashPop" hidden role="listbox" aria-label="Slash modes"></div>' +
          /* Composer card only: writing area + bare-icon bottom row
             (attach/refine/slash left, mic+send right). Pack, model,
             context and controls live in the right options pane. */
          '<form class="bd-form"><label class="sr-only" for="bdIn">Ask AI Assist to teach on the board</label>' +
            '<div class="bd-card"><textarea id="bdIn" class="bd-input" rows="1" autocomplete="off" placeholder="Ask anything"></textarea>' +
            '<div class="bd-form__bar"><span class="bd-form__l">' +
              '<button type="button" class="bd-tool" data-bd="composer-plus" aria-haspopup="true" aria-expanded="false" aria-controls="bdComposerMenu" aria-label="Add context or commands" title="Add context">' + composerIcon("plus") + "</button>" +
              '<input type="file" id="bdFileIn" accept=".txt,.md,.json,.csv,.js,.py,.html,.css" hidden>' +
              '<div id="bdComposerMenu" class="bd-composer-menu" hidden>' +
                '<button type="button" data-bd="attach">' + composerIcon("clip") + 'Attach a text file</button>' +
                '<button type="button" data-bd="refine">' + ico("wand") + 'Refine prompt</button>' +
                '<button type="button" data-bd="slash">' + composerIcon("slash") + 'Slash commands</button></div>' +
            '</span><span class="bd-form__r">' +
            '<button type="button" class="bd-queue-btn" data-bd="composer-queue" hidden title="Send after this verified turn">Queue</button>' +
              '<button type="button" class="bd-tool" data-bd="mic" aria-label="Voice input" title="Voice">' + composerIcon("mic") + "</button>" +
              '<button type="submit" class="bd-send" disabled aria-label="Send" title="Send (Enter)">' + composerIcon("up") + "</button>" +
            '<button type="button" class="bd-tool bd-composer-stop" data-bd-stop="1" hidden aria-label="Stop now" title="Stop now">' + composerIcon("stop") + '</button>' +
            "</span></div></div>" +
            '<div id="bdQueued" class="bd-queued" hidden role="status"><span></span><button type="button" data-bd="composer-edit-queue">Edit</button><button type="button" data-bd="composer-cancel-queue" aria-label="Remove queued message">×</button></div>' +
              '<div class="bd-shelf">' +
                '<span class="bd-shelf__separator" aria-hidden="true"></span><button type="button" class="bd-shelf__chip" data-bd="panel-close" title="Back to board">' + composerIcon("folder") + "<span>Board</span></button>" +
                '<span class="bd-shelf__sp"></span>' +
                '<button type="button" class="bd-shelf__chip bd-boardai" data-bd="board-ai" aria-pressed="true" title="Board: AI can draw on the Excalidraw board with all tools">' + composerIcon("folder") + '<span>Board On</span></button>' +
                '<button type="button" class="bd-shelf__chip bd-modelbtn" data-bd="model" aria-haspopup="listbox" aria-expanded="false" aria-label="Model" title="Model"><span class="bd-model-name">Auto</span><span class="bd-model-brand" hidden>' + metaModelMark() + '</span>' + composerIcon("down") + "</button>" +
                '<div class="bd-packbar" id="bdPackBar" hidden></div>' +
              "</div>" +
              '<div class="bd-extra-shelf"><span class="bd-ctx" id="bdCtx" title="Context used (estimate)"><span class="bd-ctx__bar"><i></i></span><span class="bd-ctx__pct">0%</span></span><span class="bd-shelf__sp"></span>' +
                '<div class="bd-effort-chip" hidden><button type="button" class="kc-effort-trigger" id="bdEffortBtn" data-bd="effort-open" aria-haspopup="listbox" aria-expanded="false" aria-controls="bdEffortMenu" aria-label="Reasoning effort">' + composerIcon("spark") + '<span class="kc-effort-label">Low</span>' + composerIcon("down") + '</button><div class="kc-effort-menu" id="bdEffortMenu" role="listbox" aria-label="Reasoning effort" hidden></div></div>' +
              "</div>" +
              '<div class="bd-modelpop" id="bdModelPop" hidden role="listbox" aria-label="Model"></div>' +
            "</form>" +
          "</div>" +

        "</div>" +
      "</section>";
    var saved = restore();
    if (saved) { if([4400,2600,1500].includes(saved.pace))S.pace=saved.pace; S.msgs = cleanMsgs(saved.msgs); S.dsl = saved.dsl || ""; S.summary = saved.summary || "";
                 S.skeletons = Array.isArray(saved.skeletons) ? saved.skeletons : [];
                 S.scene = canonicalScene(saved.scene); S.library = saved.library || null;
                 S.displayedBase = store.baseline(saved.activeChat);
                 var savedBoard = boards.find(function (chat) { return chat.id === saved.activeChat; });
                 S.savedSignature = savedBoard ? JSON.stringify(Object.assign({}, savedBoard, { u: 0 })) : null;
                 S.ownership = cleanOwnership(saved.ownership);
                 S.questionsDeferred = saved.questionsDeferred === true;
                 S.composerQueued = cleanQueue(saved.queued, saved.activeChat);
                 elInner.querySelector("#bdIn").value = saved.draft || "";
                 S.chats = saved.chats || [];
                 var remapS = {};
                 S.agenda = cleanAgenda(saved.agenda, remapS);
                 S.checkWait = saved.checkWait !== false;
                 S.playerMin = !!saved.playerMin;
                 S.outlineOpen = saved.outlineOpen !== false;
                 S.sheetMini = !!saved.sheetMini;
                 S.boardChapter = remapBoardChapter(saved.boardChapter, S.agenda, remapS);
                 S.checkFeedback = cleanCheckFeedback(saved.checkFeedback, S.agenda); S.turnState = cleanTurnState(saved.turnState);
                 S.teacherSession = migrateTeacherSession({ teacherSession: saved.teacherSession,
                   agenda: S.agenda, turnState: S.turnState,
                   chatId: saved.activeChat, scene: saved.scene });
                 if (S.teacherSession?.phase === "running")
                   S.teacherSession = cleanTeacherSession(Object.assign({}, S.teacherSession, {
                     phase: S.teacherSession.pendingCheck ? "waiting_answer" : "paused" }));
                 S.turnGen = S.teacherSession ? (S.teacherSession.generation || 0) : 0;
                 S.lastGradeAnswerId = S.teacherSession && S.teacherSession.lastGrade
                   ? S.teacherSession.lastGrade.answerId || null : null;
                 S.lastAsk = cleanLastAsk(saved.lastAsk, S.agenda);
                 S.agendaRun = agendaRunFor(S.agenda);
                 if (S.agenda && S.agenda.phase === "teaching") S.agenda.phase = "paused";
                 syncRestoredTitle(); enrichChatFromLesson();
                 S.chatId = typeof saved.activeChat === "string" && saved.activeChat ? saved.activeChat : newChatId();
                 var cm = saved.chatMeta && typeof saved.chatMeta === "object" ? saved.chatMeta : {};
                 S.chatMeta = { t: typeof cm.t === "string" && cm.t ? cm.t : chatTitleOf(S.msgs, S.dsl, S.summary, S.scene, S.skeletons),
                                u: typeof cm.u === "number" ? cm.u : (saved.at || Date.now()), rn: cm.rn ? 1 : undefined };
                 S.panePref = saved.pane !== false;
    } else { S.chatId = newChatId(); S.chatMeta = { t: "New chat", u: Date.now() }; }
    try { S.boardAI = localStorage.getItem("studylab:board-ai-v1") !== "0"; } catch (e) { S.boardAI = true; }
    S.chatsOpen = innerWidth >= 1200 && S.panePref;
    paintMsgs(); paintPanel(); paintPack(); paintChats(); paintApp(); paintAgenda();
    setPanel(false); // exact Excalidraw first: Assist sheet closed by default, phone + desktop
    // External-link guard: nothing in the board UI may send the user to
    // excalidraw.com / libraries / Plus / docs. Sign-in/up goes to OUR
    // login; other Excalidraw links are stopped with a status note.
    // (User-added element links to other sites are untouched.)
    if (window.visualViewport && !window.__bdVvh) { window.__bdVvh = 1;
      var setVvh = function () { document.documentElement.style.setProperty("--bd-vvh", window.visualViewport.height + "px"); };
      window.visualViewport.addEventListener("resize", setVvh); setVvh(); }
    if (!elInner.dataset.bdBound) { elInner.dataset.bdBound = "1";
    elInner.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("button,a,[role=tab],[role=button],input,select,textarea,label");
      if (!t) { blog("tap", "board/canvas at " + Math.round(e.clientX) + "," + Math.round(e.clientY)); return; }
      var label = (t.getAttribute("aria-label") || t.getAttribute("title") ||
        (t.textContent || "").trim().replace(/\s+/g, " ").slice(0, 80) || t.tagName);
      var act = t.getAttribute("data-bd") || t.getAttribute("data-bd-agenda") ||
        t.getAttribute("data-bd-app") || t.getAttribute("data-bd-mode") ||
        t.getAttribute("data-bd-model") || t.getAttribute("data-bd-effort-value") || "";
      blog(t.getAttribute("role") === "tab" ? "tab" : "tap",
        label + (act ? " [" + act + "]" : "") +
        (t.getAttribute("href") ? " -> " + safeLogHref(t.getAttribute("href")) : ""));
    }, true);
    elInner.addEventListener("change", function (e) {
      var t = e.target; if (!t || !t.tagName) return;
      blog("change",safeChangeSummary(t));
    }, true);
    if (!window.__bdLogBound) { window.__bdLogBound = 1;
      window.addEventListener("hashchange", function () { blog("tab", "route " + location.hash); });
      document.addEventListener("visibilitychange", function () {
        blog("tab", document.hidden ? "tab hidden" : "tab visible"); });
      window.addEventListener("error", function (e) {
        blog("error", (e.message || "window error") + " @ " + (e.filename || "") + ":" + (e.lineno || "")); });
      window.addEventListener("unhandledrejection", function (e) {
        blog("error", "unhandled: " + String(e.reason && e.reason.message || e.reason || "")); });
    }
    blog("tab", "board opened " + location.hash);
    elInner.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[href]");
      if (!a) return;
      var href = a.getAttribute("href") || "";
      // ONLY the original Browse libraries link may leave the site
      // (owner request): it returns via addLibrary, imported above.
      if (a.classList && a.classList.contains("library-menu-browse-button") &&
          /^https:\/\/libraries\.excalidraw\.com[/?]/.test(href)) return;
      var inChrome = a.closest && a.closest(".dropdown-menu, .sidebar, [class*=Dialog], [class*=dialog], .help-dialog");
      if (!/excalidraw\.(com|org)/i.test(href) && !(/^https?:/i.test(href) && inChrome)) return;
      e.preventDefault(); e.stopPropagation();
      if (/sign|login/i.test(a.textContent || "") || /plus\.excalidraw/i.test(href)) {
        location.href = "login.html?next=" + encodeURIComponent("#/board");
      } else {
        setStatus("That link is disabled here \u2014 everything you need is on Study Lab.");
      }
    }, true);
    elInner.addEventListener("input", function (e) {
      if (S && e.target && e.target.id === "bdIn") { paintSlashPop(); paintCtx(); paintComposer(); saveNow(); }
    });
    elInner.addEventListener("keydown", function (e) {
      if (paceKey(e)||boardEffortKey(e)) return; if(S&&S.pacepop&&e.key==="Escape"){e.preventDefault();setPacePop(false,true);return;}
      var ren = e.target.closest && e.target.closest("[data-bd-rename-input]");
      if (ren && e.key === "Enter") { e.preventDefault(); commitRename(ren.getAttribute("data-bd-rename-input"), ren.value); return; }
      if (ren && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); S.renaming = null; paintChats(); return; }
      if (S && S.slashpop && e.target && e.target.id === "bdIn" && e.key === "Escape") { e.preventDefault(); S.slashpop = false; var sp = elInner.querySelector("#bdSlashPop"); if (sp) sp.hidden = true; return; }
      if (S && S.slashpop && e.target && e.target.id === "bdIn" && e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { var first = elInner.querySelector("[data-bd-slashpick]"); if (first) { e.preventDefault(); first.click(); return; } }
      if (e.target && e.target.id === "bdIn" && e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault(); if (S && !S.busy && ask(e.target.value)) { e.target.value = ""; saveNow(); } paintComposer(); paintCtx(); return;
      }
      if (e.key === "Escape" && S) {
        var cm = elInner.querySelector("#bdComposerMenu");
        if (cm && !cm.hidden) { e.preventDefault(); closeComposerMenu(); var cb = elInner.querySelector('[data-bd="composer-plus"]'); if (cb) cb.focus(); return; }
        if (S.effortpop) { e.preventDefault(); setBoardEffortOpen(false,true); return; }
        if (S.controls) { e.preventDefault(); S.controls = false; paintPanel(); var teach = elInner.querySelector(".bd-composer-mode"); if(teach)teach.focus(); return; }
        if (S.modelpop) { S.modelpop = false; paintModel(); var mb=elInner.querySelector(".bd-modelbtn"); if(mb)mb.focus(); return; }
      }
      if (e.key === "Enter" && e.target && e.target.id === "bdKq") { e.preventDefault(); searchKnowledgeBoard(e.target.value); return; }
      if (e.key === "Enter" && e.target && e.target.id === "bdDeepIn") { e.preventDefault(); askKnowledgeBoard(e.target.value, true); return; }
      if (e.key === "Escape" && S && S.packpop) { e.stopPropagation(); S.packpop = false; paintPack(); var pbtn = elInner.querySelector("#bdPackBtn"); if (pbtn) pbtn.focus(); return; }
      if (e.key === "Escape" && S && S.panel && S.controls && innerWidth < 1200) { e.stopPropagation(); S.controls = false; paintPanel(); return; }
      if (e.key === "Escape" && S && S.panel && S.chatsOpen && innerWidth < 1200) { e.stopPropagation(); setPane(false, "toggle"); return; }
      if (e.key === "Escape" && S && S.panel) setPanel(false);
    });
    elInner.addEventListener("focusout", function (e) {
      if(S&&S.effortpop&&e.target.closest&&e.target.closest(".bd-effort-chip")&&(e.relatedTarget&&(!e.relatedTarget.closest||!e.relatedTarget.closest(".bd-effort-chip"))))setBoardEffortOpen(false,false);
      var ren = e.target.closest && e.target.closest("[data-bd-rename-input]");
      if (ren && S && S.renaming === ren.getAttribute("data-bd-rename-input"))
        commitRename(S.renaming, ren.value);
    });
    elInner.addEventListener("pointerdown", function (e) {
      // Phone fix: with library/find sidebar open the stars FAB sits
      // left-middle; pointerdown closes the sidebar and the FAB jumps
      // back right before click fires, so the click landed on canvas
      // and Assist looked dead. Act on pointerdown, suppress the click.
      if (S && e.target.closest && e.target.closest(".bd-fab")) {
        S._fabPointerAt = Date.now(); setPanel(true); return; }
      if (S && !e.target.closest('#bdComposerMenu, [data-bd="composer-plus"]')) closeComposerMenu();
      if(S&&S.pacepop&&!e.target.closest('.bd-pace-chip, [data-bd="pace"]'))setPacePop(false,false);
      if (S && S.effortpop && !e.target.closest(".bd-effort-chip")) setBoardEffortOpen(false,false);
      if (S && S.controls && !e.target.closest('#bdOpts, [data-bd="controls"], [data-bd="memory"], [data-bd="pace"]')) { S.controls=false; paintPanel(); }
      if (S && S.modelpop && !e.target.closest("#bdModelPop, .bd-modelbtn")) { S.modelpop = false; paintModel(); }
      if (S && S.packpop && !e.target.closest("#bdPackBar")) { S.packpop = false; paintPack(); }
    }, true);
    // Delegated submit on the container, not the form element: render()
    // replaces elInner.innerHTML on re-entry while bdBound keeps these
    // container listeners, so a form-bound handler died and the next
    // submit reloaded the page (latent on ?#/board reload/re-entry).
    elInner.addEventListener("change", function (e) {
      if (e.target && e.target.matches && e.target.matches("[data-meta-set]")) {
        var k = e.target.getAttribute("data-meta-set"), patch = {};
        if (k === "stream" || k === "web_search") patch[k] = !!e.target.checked;
        else if (k === "response_format" || k === "response_schema") patch[k] = e.target.value;
        else { var v = parseFloat(e.target.value); if (!isFinite(v)) return;
          patch[k] = k === "max_output_tokens" ? Math.round(Math.max(64, Math.min(32000, v)))
            : Math.max(0, Math.min(k === "temperature" ? 2 : 1, v)); }
        saveMetaSettings(patch);
        blog("state", "model setting " + k + " = " +
          (k === "response_schema" ? "(" + String(patch[k]).length + " chars)" : patch[k]));
        setStatus("Model settings saved for " + metaSel().model + ".");
        if (k === "web_search" || k === "response_format") paintMetaSettings(true);
        return;
      }
      if (e.target && e.target.matches && e.target.matches("[data-meta-effort]")) {
        var ev2 = e.target.value;
        if (["low", "medium", "high", "max"].indexOf(ev2) >= 0) {
          saveMetaSel({ effort: ev2 });
          if (window.SL && SL.assist && SL.assist.setEffort) SL.assist.setEffort(ev2);
          blog("state", "reasoning effort = " + ev2);
          setStatus("Reasoning effort: " + ev2 + ".");
          paintModel();
        }
        return;
      }
      var exRole = e.target && e.target.getAttribute && e.target.getAttribute("data-meta-example-role");
      var exText = e.target && e.target.getAttribute && e.target.getAttribute("data-meta-example-text");
      if (exRole != null || exText != null) {
        var cur = metaSettings(metaSel()), idx = +(exRole != null ? exRole : exText);
        if (cur.examples[idx]) {
          if (exRole != null) cur.examples[idx].role = e.target.value;
          else cur.examples[idx].content = e.target.value;
          saveMetaSettings({ examples: cur.examples });
          setStatus("Example messages saved for " + metaSel().model + ".");
        }
        return;
      }
      var toolField = null, toolIdx = null;
      [["data-meta-tool-name", "name"], ["data-meta-tool-desc", "description"],
       ["data-meta-tool-params", "parameters"]].forEach(function (pair) {
        var v2 = e.target && e.target.getAttribute && e.target.getAttribute(pair[0]);
        if (v2 != null) { toolField = pair[1]; toolIdx = +v2; }
      });
      if (toolField) {
        var curT = metaSettings(metaSel());
        if (curT.tools[toolIdx]) {
          curT.tools[toolIdx][toolField] = e.target.value;
          saveMetaSettings({ tools: curT.tools });
          setStatus("Tools saved for " + metaSel().model + ".");
        }
        return;
      }
      if (e.target && e.target.matches && e.target.matches("[data-bd-effort]")) {
        if (window.SL && SL.assist && SL.assist.setEffort) SL.assist.setEffort(e.target.value);
        paintModel(); return;
      }
      if (e.target && e.target.id === "bdStopAfter") {
        setStopAfter(e.target.value ? +e.target.value : null); return;
      }
      if (S && e.target?.id === "bdImport" && e.target.files?.[0]) {
        importChats(e.target.files[0]); e.target.value = ""; return;
      }
      if (!e.target || e.target.id !== "bdFileIn" || !e.target.files || !e.target.files[0]) return;
      var f = e.target.files[0]; e.target.value = "";
      if (f.size > 8000) { setStatus("Board attachments are text files up to 8 KB. Select a shorter excerpt."); return; }
      var fileGen = captureGen();
      f.text().then(function (t) {
        if (!genCurrent(fileGen)) return; // never attach into another chat
        var inp = elInner.querySelector("#bdIn"); if (!inp) return;
        var attachment = "[Attached " + f.name + ": " + t + "]";
        if (inp.value.length + attachment.length > 10000) { setStatus("The composer holds up to 10,000 characters including attachments."); return; }
        inp.value = (inp.value ? inp.value + "\n" : "") + attachment;
        inp.focus(); paintCtx(); paintComposer(); saveNow(); setStatus("Attached " + f.name + ". Edit or remove it in the composer before sending.");
      }, function () { if (genCurrent(fileGen)) setStatus("Could not read that file."); });
    });
    elInner.addEventListener("submit", function (e) {
      if (!e.target.closest) return;
      if (e.target.closest(".bd-answer-form")) {
        e.preventDefault();
        var ans = elInner.querySelector("#bdAnswerIn");
        if (!ans) return;
        // Answer from the compact bar: panel state is the user's choice,
        // ask() must not auto-open/auto-close it (N5).
        if (ask(ans.value, "", { fromAnswer: true })) ans.value = "";
        return;
      }
      if (!e.target.closest(".bd-form")) return;
      e.preventDefault();
      var inp = elInner.querySelector("#bdIn");
      if (!inp) return;
      if (S && !S.busy && ask(inp.value)) { inp.value = ""; saveNow(); }
      paintComposer(); paintCtx();
    });
    elInner.addEventListener("click", function (e) {
      var slashPick = e.target.closest("[data-bd-slashpick]");
      if (slashPick) { var inp2 = elInner.querySelector("#bdIn"); if (inp2) { inp2.value = "/" + slashPick.getAttribute("data-bd-slashpick") + " "; inp2.focus(); } S.slashpop = false; paintSlashPop(); paintComposer(); return; }
      var slashChip = e.target.closest("[data-bd-slash]");
      if (slashChip) { var inp3 = elInner.querySelector("#bdIn"); if (inp3) { inp3.value = "/" + slashChip.getAttribute("data-bd-slash") + " " + inp3.value.replace(/^\s*\/(quiz|eli5|deep|exam)\b[ \t:,-]?[ \t]*/i, ""); inp3.focus(); paintComposer(); } return; }
      if (e.target.closest("[data-bd-slashclear]")) { S.slash = ""; if (S.mode === "deep") { S.deep = false; S.mode = "teach"; } paintPanel(); paintPack(); return; }
      var memForget = e.target.closest("[data-bd-memforget]");
      if (memForget) { var M1 = memApi(); if (M1) M1.forget(+memForget.getAttribute("data-bd-memforget")); paintMemory(); return; }
      if (e.target.closest("[data-bd-memclear]")) { if (confirm("Forget everything I remember?")) { var M2 = memApi(); if (M2) M2.clear(); paintMemory(); } return; }
      var memDecide = e.target.closest("[data-bd-memdecide]");
      if (memDecide) { var M3 = memApi(); if (M3 && M3.decide) M3.decide(memDecide.getAttribute("data-bd-memdecide")); paintMsgs(); paintMemory(); return; }
      var quizBtn = e.target.closest("[data-bd-quiz]");
      if (quizBtn && !quizBtn.disabled) {
        var qp = quizBtn.getAttribute("data-bd-quiz").split(":").map(Number);
        var qm = S.msgs[qp[0]];
        if (qm && qm.quiz) {
          if (!Array.isArray(qm.quizAns)) qm.quizAns = qm.quiz.questions.map(function () { return null; });
          if (typeof qm.quizAns[qp[1]] !== "number") {
            qm.quizAns[qp[1]] = qp[2]; paintMsgs(); save();
          }
        }
        return;
      }
      var agendaBtn = e.target.closest("[data-bd-agenda]");
      if (agendaBtn && !agendaBtn.disabled) {
        var aa2 = agendaBtn.getAttribute("data-bd-agenda");
        if (aa2 === "pause") pauseAgenda();
        else if (aa2 === "stop") stopTurn();
        else if (aa2 === "resume") resumeAgenda();
        else if (aa2 === "check-continue") { stopPlay(); continueCheck(false); }
        else if (aa2 === "check-skip") { stopPlay(); continueCheck(true); }
        else if (aa2 === "check-answer") {
          // Compact answer bar first; never force the panel open (N5).
          paintPlayer();
          var inpA = elInner.querySelector(S.panel ? "#bdIn" : "#bdAnswerIn");
          if (inpA) { inpA.placeholder = "Answer the Check\u2026"; inpA.focus(); }
          setStatus("Answer the Check \u2014 you get feedback right away.");
        }
        else if (aa2 === "resume-beyond") { stopPlay(); resumeBeyond(); }
        else if (aa2 === "stop-clear") setStopAfter(null);
        else if (aa2 === "wait-on") setCheckWait(true);
        else if (aa2 === "wait-off") setCheckWait(false);
        else if (aa2 === "outline-toggle") {
          S.outlineOpen = S.outlineOpen === false; paintAgenda(); save();
        }
        else if (aa2 === "quiz") ask("Quiz me on " + (S.agenda ? S.agenda.topic : "this"));
        else if (aa2 === "critique") ask("Critique this design");
        return;
      }
      var retryBtn = e.target.closest("[data-bd-retry]");
      if (retryBtn) {
        if (!S.busy) {
          // Exact retry (lastAsk persists): never re-derive the question
          // from chat history, which could re-parse as a new outline or
          // repeat a completed chapter. With an active agenda and no
          // saved ask, Resume the exact next chapter instead.
          if (S.lastAsk && S.lastAsk.q)
            ask(S.lastAsk.q, S.lastAsk.instruction,
              Object.assign({ noUser: true }, S.lastAsk.opts || {}));
          else if (S.agenda && agendaNextIndex(S.agenda.items) >= 0)
            resumeAgenda();
          else if (lastBoardQ())
            ask(lastBoardQ(), "", { noUser: true, notCheckAnswer: true });
          else setStatus("Ask the question again and I will retry it.");
        }
        return;
      }
      var stopBtn = e.target.closest("[data-bd-stop]");
      if (stopBtn) { stopTurn(); return; }
      var demo = e.target.closest("[data-bd-demo]");
      if (demo) { runDemo(DEMOS.filter(function (d) { return d.id === demo.getAttribute("data-bd-demo"); })[0]); return; }
      var dot = e.target.closest("[data-bd-step]");
      if (dot) { S.userPausedPlay = true; stopPlay(); showStep(+dot.getAttribute("data-bd-step")); return; }
      var sig = e.target.closest("[data-bd-signal]");
      if (sig) { signal(sig.getAttribute("data-bd-signal")); return; }
      var mode = e.target.closest("[data-bd-mode]");
      if (mode) { setMode(mode.getAttribute("data-bd-mode")); return; }
      var pk = e.target.closest("[data-bd-pack]");
      if (pk) { var P1 = packs(); if (P1) P1.setOverride("board", pk.getAttribute("data-bd-pack") || null); S.packpop = false; paintPack(); paintPanel(); var pbtn = elInner.querySelector("#bdPackBtn"); if (pbtn) pbtn.focus(); return; }
      var pace = e.target.closest("[data-bd-pace]");
      if (pace) { var v=+pace.getAttribute("data-bd-pace");if([4400,2600,1500].includes(v)){S.pace=v;save();}paintPanel();setPacePop(false,true);return; }
      if (e.target.closest(".sidebar")) { var libGen = captureGen();
        setTimeout(function () { if (genCurrent(libGen)) syncLibrary(); }, 700); } // manual library edits persist
      var metaAdv = e.target.closest('[data-bd="meta-advanced"]');
      if (metaAdv) { S.metaAdvanced = !S.metaAdvanced; paintMetaSettings(true); return; }
      var metaExAdd = e.target.closest('[data-bd="meta-example-add"]');
      if (metaExAdd) { var curA = metaSettings(metaSel());
        if (curA.examples.length < 8) { curA.examples.push({ role: "user", content: "" });
          saveMetaSettings({ examples: curA.examples }); }
        paintMetaSettings(true); return; }
      var metaExRem = e.target.closest('[data-bd="meta-example-remove"]');
      if (metaExRem) { var curR = metaSettings(metaSel());
        curR.examples.splice(+metaExRem.getAttribute("data-i"), 1);
        saveMetaSettings({ examples: curR.examples }); paintMetaSettings(true); return; }
      var metaToolAdd = e.target.closest('[data-bd="meta-tool-add"]');
      if (metaToolAdd) { var curTA = metaSettings(metaSel());
        if (curTA.tools.length < 8) { curTA.tools.push({ name: "", description: "", parameters: "" });
          saveMetaSettings({ tools: curTA.tools }); }
        paintMetaSettings(true); return; }
      var metaToolRem = e.target.closest('[data-bd="meta-tool-remove"]');
      if (metaToolRem) { var curTR = metaSettings(metaSel());
        curTR.tools.splice(+metaToolRem.getAttribute("data-i"), 1);
        saveMetaSettings({ tools: curTR.tools }); paintMetaSettings(true); return; }
      var metaModel = e.target.closest("[data-bd-meta-model]");
      if (metaModel && !metaModel.disabled) {
        saveMetaSel({ model: metaModel.getAttribute("data-bd-meta-model") });
        S.modelpop = false; paintModel(); paintMetaSettings();
        setStatus("Assist will use " + metaSel().model + " via Cloudflare /api/meta.");
        return;
      }
      var eo = e.target.closest("[data-bd-effort-value]");
      if (eo) { var value=eo.getAttribute("data-bd-effort-value");
        if(!S.busy&&S.effortChoices&&S.effortChoices.indexOf(value)>=0){
          if(window.SL&&SL.assist&&SL.assist.setEffort)SL.assist.setEffort(value);
          if(["low","medium","high","max"].indexOf(value)>=0) saveMetaSel({effort:value});
        }
        setBoardEffortOpen(false,true); paintModel(); return; }
      var mo = e.target.closest("[data-bd-model]");
      if (mo) { if (window.SL && SL.assist && SL.assist.setModel) SL.assist.setModel(mo.getAttribute("data-bd-model")); S.modelpop = false; paintModel(); return; }
      var mp = e.target.closest("[data-bd-provider]");
      if (mp && !mp.disabled) { if (window.SL && SL.assist && SL.assist.setProvider) SL.assist.setProvider(mp.getAttribute("data-bd-provider")); S.modelpop = false; paintModel(); return; }
      var appBtn = e.target.closest("[data-bd-app]");
      if (appBtn) { setApp(appBtn.getAttribute("data-bd-app")); return; }
      var appAct = e.target.closest("[data-bd-appact]");
      if (appAct) {
        var aa = appAct.getAttribute("data-bd-appact");
        if (aa === "close") setApp(S.app);
        else if (aa === "ksearch") { var kq = elInner.querySelector("#bdKq"); searchKnowledgeBoard(kq ? kq.value : ""); }
        else if (aa === "kask") { var kq2 = elInner.querySelector("#bdKq"); var q2 = kq2 ? kq2.value.trim() : S.kq;
          if (!q2) { S.appNote = "Type a question first, then Ask + draw."; paintApp(); } else askKnowledgeBoard(q2, false); }
        else if (aa === "kopen") { var kr = (S.kres || [])[+appAct.getAttribute("data-i")];
          var K2 = window.SL && SL.assist && SL.assist.knowledge;
          if (kr && K2 && K2.open) K2.open(kr); }
        else if (aa === "apppack") { var P2 = packs(); if (P2) P2.setOverride("board", appAct.getAttribute("data-id") || null);
          paintPack(); paintApp(); }
        else if (aa === "critfocus") { S.critFocus = appAct.getAttribute("data-id"); paintApp(); }
        else if (aa === "critrefresh") refreshCritSnap();
        else if (aa === "annotate") annotateBoard();
        else if (aa === "critrun") critiqueBoard();
        else if (aa === "deepresearch" || aa === "deeplesson" || aa === "deepquiz") {
          var di = elInner.querySelector("#bdDeepIn"), topic = di ? di.value.trim() : S.deepTopic;
          S.deepTopic = topic;
          if (!topic) { S.appNote = "Type a topic first."; paintApp(); }
          else if (aa === "deepresearch") askKnowledgeBoard(topic, true);
          else { S.app = null; paintApp(); ask((aa === "deepquiz" ? "/quiz " : "/deep ") + topic); }
        }
        else if (aa === "appstop") stopTurn();
        return;
      }
      var b = e.target.closest("[data-bd]"); if (!b) return;
      var act = b.getAttribute("data-bd");
      if (act === "log-export") {
        download("studylab-board-log-" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + ".log",
          new Blob([blogText() + "\n"], { type: "text/plain" }));
        setStatus("Log file exported."); return;
      }
      else if (act === "log-copy") {
        if (navigator.clipboard) navigator.clipboard.writeText(blogText());
        setStatus("Log copied."); return;
      }
      else if (act === "log-clear") {
        try { localStorage.removeItem(BOARD_LOG_KEY); } catch (err) {}
        paintLog(); blog("action", "log cleared by user"); setStatus("Log cleared."); return;
      }
      else if (act === "jump-check") {
        var pc = S.teacherSession && S.teacherSession.pendingCheck;
        if (pc && geomOf(pc.visibleElementId)) fitCamera([pc.visibleElementId], { focusIds: [pc.visibleElementId], instant: true });
        else setStatus("This Check is no longer on the board. Ask to restore it before answering.");
        return;
      }
      if (act === "panel") { if (Date.now() - (S._fabPointerAt || 0) > 700) setPanel(!S.panel); }
      else if (act === "chats") { if (!S.chatsOpen && innerWidth < 1200 && S.controls) { S.controls = false; paintPanel(); } setPane(!S.chatsOpen, S.chatsOpen ? "toggle" : "pane"); }
      else if (act === "opts-close") { S.controls = false; paintPanel(); var teach=elInner.querySelector(".bd-composer-mode"); if(teach)teach.focus(); }
      else if (act === "pane-close") setPane(false, "toggle");
      else if (act === "newchat") newBoardChat();
      else if (act === "openchat") openBoardChat(b.getAttribute("data-id"));
      else if (act === "delchat") deleteBoardChat(b.getAttribute("data-id"));
      else if (act === "renamechat") {
        if (!busyGuard()) { S.renaming = b.getAttribute("data-id"); paintChats();
          var ri = elInner.querySelector("[data-bd-rename-input]"); if (ri) { ri.focus(); ri.select(); } }
      }
      else if (act === "replay") {
        if (busyGuard()) return;
        enterReplay(); paintPlayer(); play(true);
      }
      else if (act === "replay-exit") { if (!busyGuard()) exitReplay(); }



      else if (act === "older-messages") {
        var history = S.el.querySelector(".bd-msgs"), oldHeight = history.scrollHeight;
        S.visibleMessages = (S.visibleMessages || 80) + 80; paintMsgs();
        history.scrollTop = history.scrollHeight - oldHeight;
      }
      else if (act === "export-legacy") { var legacy=S.store?.exportLegacy?.(); if (legacy) download("study-board-legacy.json", new Blob([JSON.stringify(legacy,null,2)],{type:"application/json"})); }
      else if (act === "export-chats") exportAllChats();
      else if (act === "import-chats") elInner.querySelector("#bdImport").click();
      else if (act === "agenda-next") resumeAgenda();
      else if (act === "player-min") {
        S.playerMin = !S.playerMin; paintPlayer(); save(); refitCurrent();
      }
      else if (act === "sheet-mini") {
        S.sheetMini = !S.sheetMini;
        if (S.sheetMini) { S.chatsOpen = false; S.controls = false; } // mini = clean centre, drawers on demand
        else if (innerWidth >= 1200) S.chatsOpen = S.panePref;
        paintChats(); paintPanel(); setPanel(true); save(); refitCurrent();
      }
      else if (act === "overview") {
        if (!S.lesson) return;
        if (S.overview) { // back to readable focus on the current step
          var stp = Math.max(0, S.step);
          fitCamera(revealedIds(stp), { fallbackIds: recentNodeIds(stp),
                                         focusIds: S.lesson.steps[stp].ids });
        } else fitCamera(S.lesson.allIds, { overview: true }); // on demand only
        paintPlayer();
      }
      else if (act === "pack") {setPacePop(false,false);S.controls=false;S.modelpop=false;setBoardEffortOpen(false,false);closeComposerMenu();paintPanel();paintModel();S.packpop=!S.packpop;paintPack();if(S.packpop){var p=elInner.querySelector(".bd-packopt.is-on");if(p)p.focus();}}
      else if (act === "board-ai") { S.boardAI = S.boardAI === false;
        try { localStorage.setItem("studylab:board-ai-v1", S.boardAI ? "1" : "0"); } catch (e) {}
        blog("board-ai", S.boardAI ? "on" : "off"); paintComposer();
        setStatus(S.boardAI ? "Board On — AI can draw with all board tools." : "Board Off — plain chat only."); }
      else if (act === "panel-close") setPanel(false);
      else if (act === "controls") { S.packpop=false;paintPack();S.memoryOnly=false;setPacePop(false,false); S.controls = !S.controls; setBoardEffortOpen(false,false); S.modelpop=false; paintModel(); closeComposerMenu(); if (S.controls && innerWidth < 1200 && S.chatsOpen) setPane(false); paintPanel(); if(S.controls) { var first=elInner.querySelector("#bdOpts button:not([disabled])"); if(first)first.focus(); } }
      else if (act === "composer-queue") {
        var qi = elInner.querySelector("#bdIn");
        if (S.busy && qi && qi.value.trim() && !S.composerQueued) {
          S.composerQueued = { id: crypto.randomUUID(), text: qi.value, chatId: S.chatId, seq: S.askSeq, auto: true };
          qi.value = ""; paintComposer(); paintCtx(); saveNow();
        }
      }
      else if (act === "composer-edit-queue") {
        var ei = elInner.querySelector("#bdIn");
        if (ei && S.composerQueued) { ei.value = S.composerQueued.text + (ei.value ? "\n" + ei.value : ""); S.composerQueued = null; ei.focus(); paintComposer(); paintCtx(); saveNow(); }
      }
      else if (act === "composer-cancel-queue") { S.composerQueued = null; paintComposer(); saveNow(); }
      else if (act === "composer-plus") { S.packpop=false;paintPack();setPacePop(false,false);S.controls=false; paintPanel(); setBoardEffortOpen(false,false); S.modelpop=false; paintModel(); var menu = elInner.querySelector("#bdComposerMenu"); if (menu) { var opening = menu.hidden; menu.hidden = !opening; b.setAttribute("aria-expanded", String(opening)); if (opening) { var first = menu.querySelector("button"); if (first) first.focus(); } } }
      else if (act === "attach") { closeComposerMenu(); var fi = elInner.querySelector("#bdFileIn"); if (fi) fi.click(); }
      else if (act === "slash") { closeComposerMenu(); var si = elInner.querySelector("#bdIn"); if (si) { if (!/^\//.test(si.value)) si.value = "/" + si.value; si.focus(); paintSlashPop(); paintComposer(); } }
      else if (act === "refine") {
        closeComposerMenu(); var ri2 = elInner.querySelector("#bdIn"); if (!ri2) return;
        var v = ri2.value.trim();
        if (!v) { setStatus("Type a topic first, then Refine makes it a clear ask."); ri2.focus(); return; }
        if (!/^teach me/i.test(v)) ri2.value = "Teach me step by step in simple words, with one example: " + v;
        ri2.focus(); paintCtx(); paintComposer();
      }
      else if (act === "mic" || act === "answer-mic") {
        var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) { setStatus("Voice input is not supported in this browser."); return; }
        var rec = new SR(); rec.lang = "en-IN"; rec.interimResults = false;
        b.classList.add("is-live"); setStatus("Listening\u2026 speak now.");
        var micTarget = act === "answer-mic" ? "#bdAnswerIn" : "#bdIn";
        var micGen = captureGen();
        rec.onresult = function (ev) { if (!genCurrent(micGen)) return; var inp4 = elInner.querySelector(micTarget); if (inp4) { inp4.value = (inp4.value ? inp4.value + " " : "") + ev.results[0][0].transcript; inp4.focus(); paintCtx(); paintComposer(); } };
        rec.onend = function () { b.classList.remove("is-live"); };
        rec.onerror = function () { b.classList.remove("is-live"); if (genCurrent(micGen)) setStatus("Voice input stopped. Check mic permission."); };
        try { rec.start(); } catch (err) { b.classList.remove("is-live"); }
      }
      else if (act === "effort-open") { S.packpop=false;paintPack();setPacePop(false,false);if(!b.disabled) { S.controls=false; paintPanel(); closeComposerMenu(); setBoardEffortOpen(!S.effortpop,true); } }
      else if (act === "model") { S.packpop=false;paintPack();setPacePop(false,false);setBoardEffortOpen(false,false); S.controls=false; paintPanel(); closeComposerMenu(); S.modelpop = !S.modelpop; if (S.modelpop) S.modelFetchedAt = 0; paintModel(); }
      else if(act==="pace"){S.controls=false;S.modelpop=false;S.packpop=false;setBoardEffortOpen(false,false);closeComposerMenu();paintPanel();paintModel();paintPack();setPacePop(!S.pacepop,true);}
      else if (act === "memory") { S.memoryOnly=true;
        S.controls = true; if (innerWidth < 1200 && S.chatsOpen) setPane(false); paintPanel(); paintMemory();
        var tgt = S.el.querySelector(act === "memory" ? "#bdMemBar" : '[data-bd-pace="2600"]');
        var scrollMine = S;
        if (tgt) setTimeout(function () { if (S === scrollMine) tgt.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, 60);
      }
      else if (act === "retry-load") { S.bundle = null; var foot = S.el.parentNode ? document.getElementById("readerFoot") : null; render(["board"], S.el, foot || { innerHTML: "" }); }
      else if (act === "play") play();
      else if (act === "next") { S.userPausedPlay = true; stopPlay(); if (S.step >= S.lesson.steps.length - 1) finishLesson(); else showStep(S.step + 1); }
      else if (act === "back") { S.userPausedPlay = true; stopPlay(); showStep(S.step - 1); }
      else if (act === "edit") unlock(!S.unlocked);
      else if (act === "check") checkBoard();
      else if (act === "deepmode") {
        S.deep = !S.deep; S.mode = S.deep ? "deep" : "teach"; S.slash = S.deep ? "deep" : ""; paintPanel();
        setStatus(S.deep ? "Deep mode on: smaller steps, diagrams one by one." : "Deep mode off.");
      }
      else if (act === "png" || act === "svg" || act === "json") exportAs(act);
      else if (act === "clear") { // delete active chat+drawing; other chats + library survive
        if (busyGuard()) return;
        if (!confirm("Delete this chat and its drawing? Other chats and your library stay.")) return;
        resetLesson();
      }
    });
    } // end bind-once
    // theme flips (light/dark/AMOLED): remount in the new theme, keep scene
    var lastTheme = theme(), themeMine = S;
    S.observer = new MutationObserver(function () {
      if (!S || S !== themeMine || !S.api) return;
      if (theme() === lastTheme) return; // class churn must never remount
      lastTheme = theme();
      if (S.api.setTheme) { S.api.setTheme(theme()); return; }
      syncCanonicalFromLive(); // canonical scene + camera, no pulses
      var themeGen = captureGen(), scene = S.replayMode && S.replaySnapshot
        ? S.replaySnapshot.scene : S.scene;
      remount(scene).then(function () {
        if (genCurrent(themeGen) && S.api && S.api.setViewMode) S.api.setViewMode(false);
      });
    });
    S.observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    var renderGen = captureGen();
    loadBundle().catch(function () {
      // one automatic retry past any stale cache/chunk mismatch
      if (!genCurrent(renderGen)) return null;
      BUNDLE_V = BUNDLE_V + "r" + Date.now().toString(36);
      S.bundle = null;
      return loadBundle();
    }).then(function () {
      if (!genCurrent(renderGen)) return null;
      return mountBoard(S.scene).catch(function () {
        if (!genCurrent(renderGen)) return null;
        if (S.api && S.api.destroy) { try { S.api.destroy(); } catch (e) { /* noop */ } }
        S.api = null;
        return mountBoard(S.scene);
      });
    }).then(function () {
      if (!genCurrent(renderGen) || !S.api) return;
      if (!S.scene && S.skeletons.length) appendSkeletons(S.skeletons);
      reconcilePendingCheck();
      applySessionCamera(); // reload: waiting state + camera back, no replay
      takePendingLibrary(); // addLibrary return from Browse libraries
      if (S.dsl) { // restored lesson: player ready, board already shows it
        syncRestoredTitle();
        S.lesson = window.SLBoardDSL.compile(S.dsl);
        if (S.boardChapter != null) S.summary = S.lesson.summary;
        S.step = S.lesson.steps.length - 1; enrichChatFromLesson(); paintMsgs();
        paintPlayer(); unlock(true);
        setStatus(""); // R4: no restored-board notice; player shows Replay
      } else setStatus("");
    }, function (err) {
      if (!genCurrent(renderGen)) return;
      var host = S && S.el.querySelector(".bd-board");
      if (host) host.innerHTML = '<div class="bd-loaderr" role="alert"><p>The board could not load. ' +
        "Check your connection, then retry \u2014 your saved board is safe. (" + E(err.message) + ")</p>" +
        '<button type="button" class="bd-btn bd-btn--main" data-bd="retry-load">Retry loading board</button></div>';
    });
    void parts;
  }
  window.addEventListener("hashchange", function () {
    if (parseAddLibrary(location.href)) {
      pendingLibUrl = parseAddLibrary(location.href);
      if (S && S.api) { takePendingLibrary(); return; }
      if (SL.route) SL.route(); // board render imports after mount
      return;
    }
    if (S && !/^#\/board(\/|$)/.test(location.hash || "")) teardown();
  });
  window.addEventListener("pagehide", function () {
    if (boardOwnerCurrent()) { holdComposerQueue(); saveNow(); }
  });
  window.addEventListener("online", function () { if (boardOwnerCurrent()) S.store.refresh(); });
  window.addEventListener("studylab-account", function () {
    if (S && !boardOwnerCurrent()) { var el = S.el; teardown(); el.textContent = ""; }
    if (/^#\/board(?:\/|$)/.test(location.hash) && SLSync.current(SLSync.capture()) && SL.route) SL.route();
  });
  window.addEventListener("studylab-before-logout", function () {
    if (!boardOwnerCurrent()) return;
    if (S.busy) stopTurn();
    holdComposerQueue(); saveNow();
  });
  // Auto-resume on return: hidden-tab timers throttle/stall, so a due
  // auto-retry or pending chapter continue fires on visibility return
  // instead of waiting for a manual Resume (unless Pause/Stop held it:
  // those cancel the timers, so nothing fires here).
  if (!window.__bdVis) { window.__bdVis = 1;
    document.addEventListener("visibilitychange", function () {
      if (!boardOwnerCurrent()) return;
      if (document.hidden) { saveNow(); blogFlushSync(); return; }
      S.store.refresh(); paintModel();
      if (S.retry && S.retry.fire && Date.now() >= (S.retry.due || 0)) S.retry.fire();
      else if (S._contFire && S.agendaRun && S.agendaRun.active &&
               !(S.agenda && (S.agenda.awaitingCheck != null || S.agenda.stoppedAt)) &&
               !S.agendaRun.paused && !S.busy && !S.playing && !S.userPausedPlay)
        S._contFire();
    });
  }

  window.SL = window.SL || {};
  SL.boardPage = { render: render, teardown: teardown, DEMOS: DEMOS,
                   flushStorage: function () { if (boardOwnerCurrent()) { saveNow(); return S.store.flush(); } },
                   loadDSL: function (dsl, autoplay) { // demos/tests: compile + play a DSL lesson
                     return loadLesson(window.SLBoardDSL.compile(dsl), dsl, autoplay !== false);
                   },
                   _test: { state: function () { return S; }, parseSlash: parseSlash, guardCitations: guardCitations,
                            ensureCheck: ensureCheck, fitCamera: fitCamera, pulse: pulse,
                            appendSkeletons: appendSkeletons, clearBoard: clearBoard, showStep: showStep,
                            saveNow: saveNow, paintChats: paintChats, newBoardChat: newBoardChat,
                            openBoardChat: openBoardChat, deleteBoardChat: deleteBoardChat,
                            commitRename: commitRename, cleanChat: cleanChat, chatTitleOf: chatTitleOf,
                            resetLesson: resetLesson, parseAddLibrary: parseAddLibrary,
                            canonicalScene: canonicalScene, cleanCamera: cleanCamera,
                            sceneCamera: sceneCamera, enterReplay: enterReplay,
                            exitReplay: exitReplay, mountBoard: mountBoard,
                            remount: remount, applyChat: applyChat,
                            captureGen: captureGen, genCurrent: genCurrent,
                            syncCanonicalFromLive: syncCanonicalFromLive,
                            snapshotActive: snapshotActive,
                            validLibraryUrl: validLibraryUrl, normaliseLibraryItems: normaliseLibraryItems,
                            importLibrary: importLibrary, stripMarkers: stripMarkers,
                            promisesRetry: promisesRetry, composeLessonText: composeLessonText,
                            captureEdits: captureEdits, applyEdits: applyEdits, chromeInsets: chromeInsets,
                            cleanNarration: cleanNarration, paintPlayer: paintPlayer,
                            holdComposerQueue: holdComposerQueue, releaseComposerQueue: releaseComposerQueue, composerIcon: composerIcon, effortChoices: effortChoices, effortKeyIndex: effortKeyIndex, actualMetaModel: actualMetaModel,
                            followLabels: followLabels, play: play, setApp: setApp,
                            parseAgenda: parseAgenda, explicitAreas: explicitAreas,
                            parseStopAfter: parseStopAfter,
                            gradeCheckAnswer: gradeCheckAnswer,
                            chapterCheckQ: chapterCheckQ, checkQFor: checkQFor,
                            isAnswerLike: isAnswerLike, isExplicitLongTopic: isExplicitLongTopic,
                            agendaNextIndex: agendaNextIndex, agendaDoneCount: agendaDoneCount,
                            cleanCheckFeedback: cleanCheckFeedback, cleanLastAsk: cleanLastAsk,
                            cleanTeacherSession: cleanTeacherSession,
                            migrateTeacherSession: migrateTeacherSession,
                            syncTeacherSession: syncTeacherSession,
                            commitSessionPending: commitSessionPending,
                            verifyLessonOnCanvas: verifyLessonOnCanvas,
                            boardObservation: boardObservation,
                            nativeBoard: nativeBoard,
                            boardStateText: boardStateText,
                            compileBlocks: compileBlocks,
                            drawLessons: drawLessons, eraseIds: eraseIds,
                            invalidateTurnWork: invalidateTurnWork,
                            cleanAgenda: cleanAgenda, agendaBody: agendaBody,
                            parseQuiz: parseQuiz, stripQuizAnswers: stripQuizAnswers,
                            paintAgenda: paintAgenda, askChapter: askChapter,
                            resumeAgenda: resumeAgenda, stopAgenda: stopAgenda,
                            pauseAgenda: pauseAgenda, stopTurn: stopTurn,
                            scheduleChapterRetry: scheduleChapterRetry,
                            transientFailure: transientFailure, RETRY_MAX: RETRY_MAX, errorText: errorText,
                            chapterSuccess: chapterSuccess, captureEcho: captureEcho,
                            paintCtx: paintCtx, ask: ask, critiquePrompt: critiquePrompt,
                            setCheckWait: setCheckWait, setStopAfter: setStopAfter,
                            continueCheck: continueCheck, resumeBeyond: resumeBeyond,
                            retitleDSL: retitleDSL, extractCheck: extractCheck,
                            displayChapterIdx: displayChapterIdx, refitCurrent: refitCurrent,
                            paintApp: paintApp, critiqueBoard: critiqueBoard,
                            drawLessons: drawLessons, paintPlayer: paintPlayer,
                            waitingForAnswer: waitingForAnswer, nativeDelta: nativeDelta, rollbackNativeChanges: rollbackNativeChanges, performNativeTools: performNativeTools, clearNativeVisual: clearNativeVisual, finishNativeTxn: finishNativeTxn } };
  // Direct load/reload on #/board with an older cached index.html: app.js
  // may have routed before this script existed and left "Loading…" behind.
  // Re-route once so the board mounts instead of spinning forever.
  if (/^#\/board(\/|$)/.test(location.hash || "") && SL.route &&
      !document.querySelector(".bd-board")) {
    setTimeout(function () {
      if (/^#\/board(\/|$)/.test(location.hash || "") && !document.querySelector(".bd-board")) SL.route();
    }, 0);
  }
})();
