/* Lesson helpers shared by AI Assist (assist.js) and the lesson page (app.js): a small safe markdown for answers, the course
   search (findLessons, bestSection), and "open this lesson with the part to read highlighted" (openLesson, focus).
   They used to live in tutor.js (the code editor's Teaching mode, removed Dec 2026).
   Saved data: none. One sessionStorage key, studylab-tufocus = { k: lesson key, h: heading, i: H2 number, mark: sentence,
   back: where to return, bl: back label, t: time } (this tab only, not synced, valid for 30 minutes).
   Colours: tokens.css. */
(function () {
  "use strict";
  var SL = window.SL = window.SL || {};
  var FOCUS = "studylab-tufocus";
  var E = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

  // ---------------------------------------------------------------- a small, safe markdown
  var LANG = { py: "python", python: "python", cpp: "cpp", "c++": "cpp", c: "cpp", java: "java", js: "javascript", javascript: "javascript", ts: "typescript", go: "go", cs: "csharp", csharp: "csharp", sql: "sql" };
  function inline(s) { return E(s).replace(/`([^`\n]+)`/g, "<code>$1</code>").replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>"); }
  // the fenced blocks of an answer: [{ edit: bool, lang, code, tag }]
  function fence(p, lang) {
    var m = /^([\w+#:-]*)[ \t]*([\w+#-]*)\n?([\s\S]*)$/.exec(p), tag = (m[1] || "").toLowerCase(), edit = /^edit\b/.test(tag);
    var l = edit ? LANG[(tag.split(":")[1] || m[2] || "").toLowerCase()] || lang : LANG[tag] || lang;
    return { edit: edit, lang: l, code: m[3].replace(/\n$/, ""), tag: tag };
  }
  function blocks(text, lang) { return String(text || "").split(/```/).filter(function (p, i) { return i % 2; }).map(function (p) { return fence(p, lang); }); }
  function md(text, lang) {
    var out = [], parts = String(text || "").split(/```/);
    parts.forEach(function (p, i) {
      if (i % 2) {
        var f = fence(p, lang);
        out.push('<pre class="al-code"><code>' + (SL.editor && SL.editor.colour ? SL.editor.colour(f.code, f.lang) : E(f.code)) + "</code></pre>");
        return;
      }
      p.split(/\n{2,}/).forEach(function (blk) {
        var ls = blk.split("\n").filter(function (x) { return x.trim(); }); if (!ls.length) return;
        if (ls.every(function (x) { return /^\s*([-*]|\d+[.)])\s+/.test(x); })) {
          var ord = /^\s*\d/.test(ls[0]);
          out.push((ord ? "<ol>" : "<ul>") + ls.map(function (x) { return "<li>" + inline(x.replace(/^\s*([-*]|\d+[.)])\s+/, "")) + "</li>"; }).join("") + (ord ? "</ol>" : "</ul>"));
        } else out.push("<p>" + ls.map(function (x) { return inline(x.replace(/^#{1,4}\s+/, "")); }).join("<br>") + "</p>");
      });
    });
    return out.join("");
  }
  // [[lesson: ...]], [[web: ...]], [[mark: ...]] lines of an answer: taken out of the text
  function markers(text) {
    var got = {};
    var t = String(text || "").replace(/\[\[\s*(lesson|web|mark)\s*:?\s*([^\]\n]{0,240})\]\]/gi, function (m, k, v) { k = k.toLowerCase(); if (got[k] == null) got[k] = v.trim(); return ""; });
    return { text: t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(), lesson: got.lesson || "", web: got.web || "", mark: got.mark || "" };
  }
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return "web"; } }

  // ---------------------------------------------------------------- course lookups
  var STOP = {}; "a an the of to in on for and or is are be how what why when which with about my me i do does it this that use using learn lesson course basics basic python java cpp c++ javascript js code coding program programming problem".split(" ").forEach(function (w) { STOP[w] = 1; });
  var LANGWORD = { python: "python", cpp: "cpp", java: "java", javascript: "javascript", csharp: "csharp", go: "go" };
  function words(q) { return String(q || "").toLowerCase().replace(/[^a-z0-9+#\s-]/g, " ").split(/[\s-]+/).filter(function (w) { return w.length > 1 && !STOP[w]; }).slice(0, 8); }
  function pathOff(slug) { return SL.account && SL.account.pathOff ? SL.account.pathOff(slug) : false; }
  // the best lessons for some words: title and course title count most, the lesson text (or its index entry) less
  function findLessons(q, lang, n) {
    var ws = words(q); if (!ws.length) return [];
    var lw = LANGWORD[lang] || "", out = [];
    (SL.flat || []).forEach(function (f) {
      if (!f.lesson || pathOff(f.pathSlug)) return;
      var title = String(f.lesson.title || "").toLowerCase(), ct = String(f.course.title || "").toLowerCase() + " " + String(f.course.group || "").toLowerCase(), text = SL.searchText ? SL.searchText(f) || "" : "";
      var s = 0, hit = 0;
      ws.forEach(function (w) { var h = 0; if (title.indexOf(w) >= 0) { s += 6; h = 1; } if (ct.indexOf(w) >= 0) { s += 3; h = 1; } if (text.indexOf(w) >= 0) { s += 1; h = 1; } hit += h; });
      if (!s || hit < Math.min(2, ws.length)) return;
      if (f.pathSlug === "languages") { // only the learner's own language
        var own = /^([a-z]+)-/.exec(f.courseSlug || ""); if (own && lw && own[1] !== lw && LANGWORD[own[1]]) return;
        s += 4;
      } else if (f.pathSlug === "dsa") s += 3; // the concept lessons
      else if (f.pathSlug === "dsa-practice") s -= 6; // problems, not lessons
      else s -= 4; // DevOps, system design, AI: only when nothing closer matches
      s *= hit / ws.length; // lessons that cover every word first
      out.push({ f: f, s: s });
    });
    out.sort(function (a, b) { return b.s - a.s; });
    return out.slice(0, n || 3).map(function (x) { return x.f; });
  }
  function plainOf(nodes) {
    var d = document.createElement("div"); nodes.forEach(function (n) { d.appendChild(n.cloneNode(true)); });
    [].forEach.call(d.querySelectorAll("button, .code-tabs__bar, script, style"), function (x) { x.remove(); });
    [].forEach.call(d.querySelectorAll("p, li, h1, h2, h3, h4, h5, tr, pre, blockquote, figcaption, div"), function (x) { x.appendChild(document.createTextNode("\n")); }); // a detached node has no layout, so mark the block ends
    [].forEach.call(d.querySelectorAll("li"), function (x) { x.insertBefore(document.createTextNode("- "), x.firstChild); });
    return (d.textContent || "").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  // the section of a lesson that matches best: { i: its H2 number (1 = the first H2, 0 = before it), h: heading, text }
  function bestSection(html, q) {
    var d = document.createElement("div"); d.innerHTML = html;
    var secs = [{ i: 0, h: "", nodes: [] }];
    [].forEach.call(d.children, function (el) { if (el.tagName === "H2") secs.push({ i: secs.length, h: el.textContent.trim(), nodes: [el] }); else secs[secs.length - 1].nodes.push(el); });
    var ws = words(q), best = null;
    secs.forEach(function (s) {
      s.text = plainOf(s.nodes); if (!s.text) return;
      var lc = s.text.toLowerCase(), hl = s.h.toLowerCase(), sc = 0;
      ws.forEach(function (w) { if (hl.indexOf(w) >= 0) sc += 5; var n = lc.split(w).length - 1; sc += Math.min(n, 6); });
      if (!best || sc > best.sc) best = { i: s.i, h: s.h, text: s.text, sc: sc };
    });
    if (!best) return { i: 0, h: "", text: plainOf([].slice.call(d.children)) };
    if (best.text.length < 600 && secs[best.i + 1]) best.text += "\n\n" + secs[best.i + 1].text; // a short section: take the next one too
    return best;
  }
  // open a lesson at the part the tutor taught from, highlighted (focus() below does it when the lesson renders; app.js calls it)
  function openLesson(go) {
    if (!go || !go.k) return;
    try { sessionStorage.setItem(FOCUS, JSON.stringify({ k: go.k, h: go.h || "", i: go.i || 0, mark: go.mark || "", back: location.hash, bl: go.bl || "", t: Date.now() })); } catch (e) { /* private mode: the lesson still opens */ }
    location.hash = "#/" + go.k;
  }
  function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  function focus(f, inner, reader) {
    var bar0 = document.getElementById("alFocusBar"); if (bar0) bar0.remove();
    var F = null; try { F = JSON.parse(sessionStorage.getItem(FOCUS) || "null"); } catch (e) { F = null; }
    if (!F || F.k !== f.key || Date.now() - F.t > 30 * 60000) return;
    var prose = inner.querySelector(".prose"); if (!prose) return;
    var hs = [].slice.call(prose.querySelectorAll(":scope > h2")), head = null;
    if (F.h) head = hs.filter(function (h) { return norm(h.textContent) === norm(F.h); })[0] || null;
    if (!head && F.i > 0) head = hs[F.i - 1] || null;
    var part = [];
    if (head) { part.push(head); for (var n = head.nextElementSibling; n && n.tagName !== "H2"; n = n.nextElementSibling) part.push(n); }
    else for (var n2 = prose.firstElementChild; n2 && n2.tagName !== "H2"; n2 = n2.nextElementSibling) part.push(n2);
    part.forEach(function (el, k) { el.classList.add("al-focus"); if (!k) el.classList.add("al-focus--first"); if (k === part.length - 1) el.classList.add("al-focus--last"); });
    var markEl = null;
    if (F.mark) {
      var want = norm(F.mark).slice(0, 80);
      part.forEach(function (el) { if (markEl) return; [].forEach.call([el].concat([].slice.call(el.querySelectorAll("p, li, td, blockquote"))), function (x) { if (!markEl && want && norm(x.textContent).indexOf(want) >= 0 && x.textContent.length < 1200) markEl = x; }); });
      if (markEl) markEl.classList.add("al-mark");
    }
    var bar = document.createElement("div"); bar.className = "al-focusbar"; bar.id = "alFocusBar"; bar.setAttribute("role", "status");
    bar.innerHTML = "<span>" + (SL.ico ? SL.ico("message") : "") + "AI Assist" + " highlighted the part to read" + (markEl ? " and marked the key sentence" : "") + ".</span>" +
      (F.back ? '<a class="al-act al-act--go" href="' + E(F.back) + '">' + E(F.bl || "Back") + "</a>" : "") + '<button type="button" class="al-act" data-x="1">Remove highlight</button>';
    // the highlight stays while the learner reads; a click on the highlighted part (or Remove highlight) fades it out slowly
    var fading = false;
    var fade = function () {
      if (fading) return; fading = true;
      try { sessionStorage.removeItem(FOCUS); } catch (e) { /* nothing to remove */ }
      part.forEach(function (el) { el.classList.add("is-fading"); el.removeEventListener("click", fade); });
      if (markEl) markEl.classList.add("is-fading");
      bar.classList.add("is-fading");
      var slow = !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) && !document.documentElement.classList.contains("reduce-motion");
      setTimeout(function () {
        part.forEach(function (el) { el.classList.remove("al-focus", "al-focus--first", "al-focus--last", "is-fading"); });
        if (markEl) markEl.classList.remove("al-mark", "is-fading");
        bar.remove();
      }, slow ? 1800 : 0);
    };
    part.forEach(function (el) { el.addEventListener("click", fade); });
    bar.querySelector("[data-x]").onclick = fade;
    document.body.appendChild(bar);
    var go = function () { var t = markEl || part[0]; if (!t) return; var top = t.getBoundingClientRect().top - reader.getBoundingClientRect().top + reader.scrollTop - 90; reader.scrollTo({ top: Math.max(0, top), behavior: "auto" }); };
    go(); setTimeout(go, 400); // pictures above may load and push it down
    var off = function () { if (location.hash.indexOf("#/" + F.k) !== 0) { bar.remove(); window.removeEventListener("hashchange", off); } };
    window.addEventListener("hashchange", off);
  }


  SL.assistLib = { md: md, blocks: blocks, markers: markers, findLessons: findLessons, bestSection: bestSection, plainOf: plainOf, hostOf: hostOf, openLesson: openLesson, focus: focus };
})();
