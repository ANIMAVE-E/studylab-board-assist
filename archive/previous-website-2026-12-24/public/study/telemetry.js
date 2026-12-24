// Learning telemetry (Phase 0 of Ultra plan v2): what the Ultra dashboard and the admin panel need and the site did not record.
// - Lessons: first and last opened, active seconds on the lesson page, when it was marked done, how often opened.
// - Events: block timer start / pause / stop / time's up, block ticks (from routine.js via SL.telemetry.ev).
// - Study time per hour of the day is sent to the server with the daily minutes (account.js, table activity_hours).
// Saved in studylab:telemetry = { v: 1, l: { lessonKey: {o, s, a, d, n} }, e: [[time, type, ref], ...] } (times in seconds),
// part of the user's synced progress (lessons merge per entry, events are an append-only list). Newest 500 lessons, 300 events.
// Nothing is recorded while the admin views another user (read-only).
(function () {
  "use strict";
  var KEY = "studylab:telemetry", MAXL = 500, MAXE = 300, TICK = 15;
  window.SL = window.SL || {};
  if (SL.viewAs || !SL.core) { SL.telemetry = { ev: function () {}, lesson: function () { return null; } }; return; }
  var LS = SL.core.LS, rawSet = LS.set;
  var now = function () { return Math.floor(Date.now() / 1000); };
  function load() {
    var v = LS.get(KEY, {}); if (!v || typeof v !== "object" || Array.isArray(v)) v = {};
    v.v = 1; if (!v.l || typeof v.l !== "object" || Array.isArray(v.l)) v.l = {}; if (!Array.isArray(v.e)) v.e = [];
    return v;
  }
  function last(r) { return Math.max(r.s || 0, r.d || 0, r.o || 0); }
  function save(v) {
    var ks = Object.keys(v.l);
    if (ks.length > MAXL) ks.sort(function (a, b) { return last(v.l[a]) - last(v.l[b]); }).slice(0, ks.length - MAXL).forEach(function (k) { delete v.l[k]; });
    if (v.e.length > MAXE) v.e = v.e.slice(v.e.length - MAXE);
    rawSet.call(LS, KEY, v);
  }
  function rec(k) { var v = load(), r = v.l[k] || (v.l[k] = { o: now(), a: 0, n: 0 }); return { v: v, r: r }; }

  // lessons marked done or undone: every writer of studylab:done goes through LS.set, so compare old and new there
  LS.set = function (k, val) {
    if (k !== "studylab:done" || !Array.isArray(val)) return rawSet.call(LS, k, val);
    var before = {}; (LS.get(k, []) || []).forEach(function (x) { before[x] = 1; });
    rawSet.call(LS, k, val);
    var v = load(), t = now(), changed = false, after = {};
    val.forEach(function (x) { after[x] = 1; if (!before[x]) { var r = v.l[x] || (v.l[x] = { o: t, a: 0, n: 0 }); r.d = t; changed = true; } });
    Object.keys(before).forEach(function (x) { if (!after[x] && v.l[x] && v.l[x].d) { delete v.l[x].d; changed = true; } });
    if (changed) save(v);
  };

  // the lesson on screen (from the URL, #/path/course/lesson)
  function lessonNow() {
    var p = (location.hash || "").replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
    if (p.length < 3 || !SL.byKey) return null;
    var k = p.slice(0, 3).join("/"); return SL.byKey[k] ? k : null;
  }
  var cur = null;
  function opened() {
    var k = lessonNow(); if (k === cur) return; cur = k; if (!k) return;
    var x = rec(k), t = now(); x.r.s = t; x.r.n = (x.r.n || 0) + 1; save(x.v);
  }
  window.addEventListener("hashchange", opened);
  setTimeout(opened, 0); // the first route (app.js runs it after this file loads)

  // active time on the lesson: visible tab and some input in the last 5 minutes
  var lastUse = Date.now();
  ["pointerdown", "keydown", "wheel", "touchstart", "scroll"].forEach(function (t) { window.addEventListener(t, function () { lastUse = Date.now(); }, { passive: true, capture: true }); });
  setInterval(function () {
    if (document.hidden || Date.now() - lastUse > 5 * 60000) return;
    var k = lessonNow(); if (!k) return;
    if (k !== cur) opened();
    var x = rec(k); x.r.a = (x.r.a || 0) + TICK; save(x.v);
  }, TICK * 1000);

  // events from the Routine: ev("tstart", "devops-engineer|i3|0") ...
  function ev(type, ref) { var v = load(); v.e.push([now(), String(type).slice(0, 12), String(ref || "").slice(0, 80)]); save(v); }

  SL.telemetry = { ev: ev, lesson: function (k) { return load().l[k] || null; }, data: load };
})();
