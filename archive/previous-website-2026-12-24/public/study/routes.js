/* Study Lab: old lesson routes -> new ones, after the content repo renumbered courses or lessons (route-map.js, made by
   scripts/import/build-route-map.mjs: one step per renumbering). Loaded right after route-map.js and before core.js, so
   every other script reads progress that already uses the new routes.
   Each saved copy of progress gets every step exactly once: "studylab:routeStep" holds the id of the last step applied to
   that copy (no marker: a copy from before markers existed, which gets every step; this is safe because the first step's
   old routes were never routes of the second import). A step is one simultaneous lookup, so a route freed by one lesson
   and taken by another inside one step is still right.
   - On load it rewrites this browser's saved progress (localStorage), the sync base, and the admin "view as" copy.
   - sync.js runs SLRoutes.data() on the server copy before merging (with that copy's own marker), so an account's saved
     progress is rewritten too.
   - Links and stored refs with no marker (bookmarks, lesson assignments, mock interview questions) use SLRoutes.fix():
     a route that names a lesson today is kept, any other one goes through every step. */
(function () {
  "use strict";
  var STEPS = window.SL_ROUTES || [], LAST = STEPS.length ? STEPS[STEPS.length - 1].id : null, MARK = "studylab:routeStep";
  // stored values that hold routes: "path/course/lesson", optionally followed by "#..." or "|...", or "path/course"
  var KEYS = ["done", "conf", "last", "starred", "highlights", "notes", "code", "solve", "ideTeach", "cards", "saved", "telemetry",
    "lessonTimer", "lessonTimerRun", "routinePicks", "routineQuiz", "routineUltra", "collapsed"];
  // fields that are the learner's own text or copied lesson markup: never rewritten
  var TEXT = { q: 1, p: 1, n: 1, t: 1, b: 1, html: 1, title: 1, code: 1, custom: 1 };
  function fromOf(mark) { // index of the first step a copy still needs
    if (mark == null) return 0;
    for (var i = 0; i < STEPS.length; i++) if (STEPS[i].id === mark) return i + 1;
    return STEPS.length; // a marker this page doesn't know (newer code saved it): leave the copy alone
  }
  function courseList(from) {
    var out = [];
    for (var i = from; i < STEPS.length; i++) Object.keys(STEPS[i].c).concat(Object.keys(STEPS[i].l)).forEach(function (c) { out.push(c); });
    return out;
  }
  function mayHold(raw, list) { // quick test before parsing a stored value: does it mention a course that moved?
    if (typeof raw !== "string") return false;
    for (var i = 0; i < list.length; i++) if (raw.indexOf(list[i]) >= 0) return true;
    return false;
  }
  function str(s, from) {
    if (typeof s !== "string" || s.indexOf("/") < 0) return s;
    var i = s.search(/[#|]/), head = i < 0 ? s : s.slice(0, i), tail = i < 0 ? "" : s.slice(i), p = head.split("/");
    if (p.length !== 2 && p.length !== 3) return s;
    var path = p[0], c = p[0] + "/" + p[1], slug = p[2];
    for (var k = from || 0; k < STEPS.length; k++) {
      var st = STEPS[k], v = slug != null && st.l[c] && st.l[c][slug];
      if (v && v.indexOf("/") > 0) { var q = v.split("/"); c = path + "/" + q[0]; slug = q[1]; continue; } // lesson went to another course
      if (v) slug = v;
      if (st.c[c]) c = st.c[c];
    }
    var out = (slug != null ? c + "/" + slug : c) + tail;
    return out === s ? s : out;
  }
  function walk(v, field, from) {
    if (typeof v === "string") return TEXT[field] ? v : str(v, from);
    if (Array.isArray(v)) {
      var seen = {}, out = [];
      v.forEach(function (x) { var y = walk(x, field, from); if (typeof y === "string") { if (seen[y]) return; seen[y] = 1; } out.push(y); });
      return out;
    }
    if (v && typeof v === "object") {
      var o = {};
      Object.keys(v).forEach(function (k) { var nk = TEXT[k] ? k : str(k, from), nv = walk(v[k], k, from); if (!(nk in o) || nk === k) o[nk] = nv; });
      return o;
    }
    return v;
  }
  var noteId = function (k) { return "sh-" + k.replace(/[^a-z0-9]+/gi, "-"); }; // same as editor.js and sheet.js
  function notes(v, from) {
    var o = {};
    Object.keys(v || {}).forEach(function (id) {
      var x = v[id], nx = x;
      if (x && typeof x.k === "string") {
        var nk = str(x.k, from);
        if (nk !== x.k) { nx = {}; Object.keys(x).forEach(function (f) { nx[f] = x[f]; }); nx.k = nk; if (id === noteId(x.k)) id = noteId(nk); }
      }
      if (!(id in o) || ((nx && nx.u) || 0) > ((o[id] && o[id].u) || 0)) o[id] = nx;
    });
    return o;
  }
  function value(name, raw, from, list) { // one stored JSON string -> the same with new routes (unchanged string when nothing moved)
    if (from >= STEPS.length || !mayHold(raw, list)) return raw;
    var v;
    try { v = JSON.parse(raw); } catch (e) { return raw; }
    var out = JSON.stringify(name === "notes" ? notes(v, from) : walk(v, "", from));
    return out === JSON.stringify(v) ? raw : out;
  }
  function markOf(raw) { try { return raw == null ? null : JSON.parse(raw); } catch (e) { return null; } }
  function data(map) { // {"studylab:<name>": "<json>"} (server copy, sync base, admin view) -> rewritten and marked copy
    if (!map || typeof map !== "object" || !LAST) return map;
    var from = fromOf(markOf(map[MARK])), list = courseList(from), out = {};
    Object.keys(map).forEach(function (k) { var m = /^studylab:([A-Za-z]+)$/.exec(k); out[k] = m && KEYS.indexOf(m[1]) >= 0 ? value(m[1], map[k], from, list) : map[k]; });
    if (from < STEPS.length) out[MARK] = JSON.stringify(LAST);
    return out;
  }
  // a link or a stored ref without a marker: keep it when it names a lesson (or course) today, else apply every step
  function fix(s, isCurrent) { return typeof s === "string" && !(isCurrent && isCurrent(s)) ? str(s, 0) : s; }
  // this browser's own progress, once per page load
  if (LAST) {
    try {
      var from = fromOf(markOf(localStorage.getItem(MARK)));
      if (from < STEPS.length) {
        var list = courseList(from);
        KEYS.forEach(function (n) {
          var k = "studylab:" + n, raw = localStorage.getItem(k);
          if (raw == null) return;
          var nr = value(n, raw, from, list);
          if (nr !== raw) localStorage.setItem(k, nr);
        });
        localStorage.setItem(MARK, JSON.stringify(LAST));
      }
      var b = localStorage.getItem("studylab:syncBase");
      if (b) { var bo = JSON.parse(b); if (fromOf(markOf(bo[MARK])) < STEPS.length) localStorage.setItem("studylab:syncBase", JSON.stringify(data(bo))); }
    } catch (e) {}
    try {
      var va = sessionStorage.getItem("studylab-viewas");
      if (va) { var vo = JSON.parse(va); if (vo && vo.data && fromOf(markOf(vo.data[MARK])) < STEPS.length) { vo.data = data(vo.data); sessionStorage.setItem("studylab-viewas", JSON.stringify(vo)); } }
    } catch (e) {}
  }
  window.SLRoutes = { str: str, data: data, fix: fix };
})();
