// Account in the app (the admin panel is admin.js, My progress is mine.js):
// - header account button: your name, streak, My progress, Change password, Admin (with a security alert badge), Log out
// - progress sync to your account (sync.js) every 20 s and when the tab is hidden; study time (active tab minutes)
// - announcements from the admin, access set by the admin (workspaces, learning paths, tools, dates), assignments marked done
// - "view as user" banner when the admin is looking at another user's progress (read-only, core.js)
(function () {
  "use strict";
  var me = null, mine = null, E = function (s) { return SL.esc(String(s == null ? "" : s)); };
  var VIEW = SL.viewAs || null;

  var wrap = document.createElement("div");
  wrap.className = "acct";
  var settings = document.querySelector(".topbar .settings");
  if (settings) settings.parentNode.insertBefore(wrap, settings.nextSibling);
  function loginHref() { return "login.html" + (location.hash && !/^#\/(admin|me)/.test(location.hash) ? "?next=" + encodeURIComponent(location.hash) : ""); }
  function alertCount() { var a = me && me.alerts; return a ? a.failed + a.newIps + a.locked : 0; }
  // On phones the role workspace pill lives in this menu, right next to the
  // account name, instead of crowding the topbar island. The single
  // .role-pick element is moved (never duplicated), so #roleSelect, its
  // options and its change handler (app.js) are untouched; on desktop it
  // goes back to its original topbar slot before the paths nav.
  var roleMq = window.matchMedia("(max-width: 899.98px)");
  function placeRole() {
    var pick = document.querySelector(".role-pick");
    if (!pick) return;
    var slot = wrap.querySelector(".acct__role-slot");
    if (roleMq.matches && slot) { if (pick.parentNode !== slot) slot.appendChild(pick); return; }
    var paths = document.getElementById("paths");
    if (paths && pick.parentNode !== paths.parentNode) paths.parentNode.insertBefore(pick, paths);
  }
  if (roleMq.addEventListener) roleMq.addEventListener("change", placeRole);
  else if (roleMq.addListener) roleMq.addListener(placeRole);
  function paintBtn() {
    // rescue the role pill before innerHTML replaces the menu it may live in
    var pick = document.querySelector(".role-pick"), paths = document.getElementById("paths");
    if (pick && paths && wrap.contains(pick)) paths.parentNode.insertBefore(pick, paths);
    if (!me) { wrap.innerHTML = '<a class="icon-btn acct__login" href="' + loginHref() + '">' + SL.ico("user") + '<span class="txt">Log in</span></a>'; placeRole(); return; }
    var n = alertCount(), st = mine ? SL.stats.streaks(mine.activity).current : 0;
    wrap.innerHTML = '<button type="button" class="icon-btn acct__btn" aria-haspopup="true" aria-expanded="false" title="' + E(me.name) + '"><span class="acct__av" aria-hidden="true">' + E(me.name.charAt(0).toUpperCase()) + "</span>" +
      (n ? '<span class="acct__alert" aria-label="' + n + ' security alerts">' + n + "</span>" : "") + '<span class="txt">' + E(me.name.split(" ")[0]) + "</span></button>" +
      '<div class="acct__menu" hidden><div class="acct__who"><div class="acct__who-main"><b>' + E(me.name) + "</b><span>" + E(me.email) + "</span>" + (st ? '<span class="acct__streak">' + st + "-day study streak</span>" : "") + '</div><span class="acct__role-slot"></span></div>' +
      '<a class="acct__item" href="#/me">My progress and badges</a><a class="acct__item" href="#/code">Code editor</a><a class="acct__item acct__item--board" href="#/board">Excalidraw Assist <span class="acct__proto">Prototype</span></a><a class="acct__item" href="#/me/request">Request a feature</a><a class="acct__item" href="#/me/password">Change password</a>' +
      (me.isAdmin ? '<a class="acct__item" href="#/animave">Neoco AI</a><a class="acct__item" href="#/admin">Admin panel' + (n ? ' <span class="acct__alert">' + n + "</span>" : "") + "</a>" : "") +
      '<button type="button" class="acct__item" data-logout>Log out</button></div>';
    placeRole();
  }
  wrap.addEventListener("click", function (e) {
    if (e.target.closest(".role-pick")) return; // role select: let the native dropdown work, keep the menu open
    var b = e.target.closest(".acct__btn"), menu = wrap.querySelector(".acct__menu");
    if (b && menu) { var open = menu.hidden; menu.hidden = !open; b.setAttribute("aria-expanded", String(open)); return; }
    if (e.target.closest("[data-logout]")) {
      e.target.textContent = "Saving and logging out\u2026";
      if (VIEW) { sessionStorage.removeItem("studylab-viewas"); }
      var lb = e.target.closest("[data-logout]");
      SLSync.logout().then(function () { location.href = "login.html"; }, function (err) { // not logged out on the server: say so, stay
        lb.textContent = "Log out";
        if (window.SLToast) SLToast(err.message || "Could not log out. Check your connection and try again.", "err"); else alert(err.message);
      });
      return;
    }
    if (e.target.closest(".acct__item") && menu) menu.hidden = true;
  });
  document.addEventListener("pointerdown", function (e) { var m = wrap.querySelector(".acct__menu"); if (m && !m.hidden && !wrap.contains(e.target)) { m.hidden = true; wrap.querySelector(".acct__btn").setAttribute("aria-expanded", "false"); } });
  document.addEventListener("keydown", function (e) { if (e.key !== "Escape") return; var m = wrap.querySelector(".acct__menu"), b = wrap.querySelector(".acct__btn"); if (m && !m.hidden) { m.hidden = true; if (b) { b.setAttribute("aria-expanded", "false"); b.focus(); } } });
  // picking a role navigates (app.js onchange); close the menu behind it
  document.addEventListener("change", function (e) {
    if (e.target.id !== "roleSelect") return;
    var m = wrap.querySelector(".acct__menu"), b = wrap.querySelector(".acct__btn");
    if (m && !m.hidden) { m.hidden = true; if (b) b.setAttribute("aria-expanded", "false"); }
  });

  // ---- view as user (admin, read-only) ----
  if (VIEW) {
    var bn = document.createElement("div");
    bn.className = "viewas";
    bn.innerHTML = "<span>Viewing as <b>" + E(VIEW.name) + "</b> (@" + E(VIEW.username) + "), read-only. Nothing you do here is saved.</span><button type=\"button\" class=\"viewas__x\">Exit view</button>";
    document.body.appendChild(bn); document.body.classList.add("is-viewas");
    bn.querySelector("button").onclick = function () { sessionStorage.removeItem("studylab-viewas"); location.hash = "#/admin/users"; location.reload(); };
  }

  // ---- access from the admin (admin panel > Access, lib/access.js): workspaces, learning paths, tools, dates ----
  // The server blocks lesson text, tool data and the lab, code runner and AI tutor APIs; here the app hides the links and
  // sends a blocked page back to the first allowed workspace.
  var TOOL_ROUTES = { devopsLab: ["lab"], linuxLab: ["labx-lab"], sqlLab: ["sql-lab"], hldLab: ["hld-lab"], backend: ["backend", "repo"], code: ["code"], notes: ["notes"] };
  function allowed() { return (me && !me.isAdmin && me.flags) || null; }
  function toolOff(t) { var f = allowed(); return !!(f && (f.offTools || []).indexOf(t) >= 0); }
  function pathOff(slug) { var f = allowed(); return !!(f && (f.offPaths || []).indexOf(slug) >= 0); }
  function linkCss(route) { return 'a[href="#/' + route + '"], a[href^="#/' + route + '/"]'; }
  function applyFlags() {
    var f = allowed(); if (!f) return;
    var sel = document.getElementById("roleSelect");
    if (sel) Array.prototype.slice.call(sel.options).forEach(function (o) { if (f.roles.indexOf(o.value) < 0) o.remove(); });
    var off = f.offTools || [];
    document.body.classList.toggle("no-labs", off.indexOf("devopsLab") >= 0 && off.indexOf("linuxLab") >= 0);
    document.body.classList.toggle("no-notes", off.indexOf("notes") >= 0);
    document.body.classList.toggle("no-code", off.indexOf("code") >= 0);
    var hide = [];
    Object.keys(TOOL_ROUTES).forEach(function (t) { if (off.indexOf(t) >= 0) TOOL_ROUTES[t].forEach(function (r) { hide.push(linkCss(r)); }); });
    (f.offPaths || []).forEach(function (p) { if (/^[a-z0-9-]+$/.test(p)) hide.push(linkCss(p)); });
    (SL.roles ? SL.roles.ROLES : []).forEach(function (r) { if (f.roles.indexOf(r.id) < 0) hide.push(linkCss("mode/" + r.id)); });
    if (off.indexOf("routine") >= 0) f.roles.forEach(function (r) { hide.push(linkCss("mode/" + r + "/routine")); });
    var css = document.getElementById("slAccessCss");
    if (!css) { css = document.createElement("style"); css.id = "slAccessCss"; document.head.appendChild(css); }
    css.textContent = hide.length ? hide.join(",\n") + " { display: none !important; }" : "";
    guard();
  }
  function guard() {
    var f = allowed(); if (!f) return;
    var h = (location.hash || "").replace(/^#\/?/, "").split("/"), bad = false;
    if (h[0] === "mode" && h[1] && f.roles.indexOf(h[1]) < 0) bad = true;
    if (h[0] === "mode" && h[2] === "routine" && toolOff("routine")) bad = true;
    Object.keys(TOOL_ROUTES).forEach(function (t) { if (TOOL_ROUTES[t].indexOf(h[0]) >= 0 && toolOff(t)) bad = true; });
    if (h[0] && h[0] !== "mode" && pathOff(h[0])) bad = true;
    if (h[0] && h[0] !== "mode" && SL.roles && SL.byKey && h.length >= 3 && SL.byKey[h.slice(0, 3).join("/")] && f.roles.indexOf(SL.roles.roleOf(h[0]).id) < 0) bad = true;
    if (bad) { if (window.SLToast) SLToast("That part of Study Lab is turned off for your account.", "err"); location.replace("#/mode/" + f.roles[0]); }
  }
  window.addEventListener("hashchange", guard);

  // ---- study time: minutes while the tab is visible and you used it in the last 5 minutes ----
  var lastUse = Date.now(), acc = 0, accH = {}; // accH: seconds by "day|hour" (local time), sent with the daily total
  ["pointerdown", "keydown", "wheel", "touchstart", "scroll"].forEach(function (t) { window.addEventListener(t, function () { lastUse = Date.now(); }, { passive: true, capture: true }); });
  function sendTime(keepalive) {
    if (!acc || VIEW || !me) return;
    var byDay = {}; Object.keys(accH).forEach(function (k) { var p = k.split("|"); (byDay[p[0]] = byDay[p[0]] || {})[p[1]] = accH[k]; });
    accH = {}; acc = 0;
    Object.keys(byDay).forEach(function (day) {
      var h = byDay[day], s = 0; Object.keys(h).forEach(function (x) { s += h[x]; });
      SLSync.api("activity", "POST", { day: day, secs: s, hours: h }, keepalive).then(function (r) {
        if (r.status === 200) return;
        acc += s; Object.keys(h).forEach(function (x) { var k = day + "|" + x; accH[k] = (accH[k] || 0) + h[x]; }); // try again next time
      });
    });
  }

  // ---- assignments: marked done when the lesson or lab is finished ----
  function checkAssignments() {
    if (!mine || VIEW) return;
    mine.assignments.forEach(function (a) {
      if (a.doneAt || !SL.stats.assignDone(a, SL.LS.get)) return;
      a.doneAt = Math.floor(Date.now() / 1000);
      SLSync.api("assign/done", "POST", { id: a.id });
      if (window.SLToast) SLToast("Assignment done: " + a.title, "ok");
    });
  }
  // shown at the top of the Routine Today card (routine.js)
  function todayExtras() {
    if (!mine) return "";
    var g = mine.goal, open = mine.assignments.filter(function (a) { return !a.doneAt; }), html = "";
    if (g && (g.text || g.minutes)) {
      var today = SL.stats.week(mine.activity).today + acc, pct = g.minutes ? Math.min(100, Math.round(today / 60 / g.minutes * 100)) : 0;
      html += '<div class="rt-goal"><p><b>Today\u2019s goal from your admin:</b> ' + E(g.text || "") + "</p>" + (g.minutes ? '<div class="adm-bar"><div class="adm-bar__top"><span>Study time today</span><b>' + Math.round(today / 60) + " / " + g.minutes + ' min</b></div><div class="adm-bar__track"><span style="width:' + pct + '%"></span></div></div>' : "") + "</div>";
    }
    if (open.length) html += '<div class="rt-assign"><p><b>Assigned to you</b></p><ul>' + open.slice(0, 6).map(function (a) { return '<li><a href="' + SL.stats.assignHref(a) + '">' + E(a.title) + "</a>" + (a.note ? " <span>" + E(a.note) + "</span>" : "") + "</li>"; }).join("") + "</ul></div>";
    return html;
  }

  // ---- announcement from the admin: shown once per user ----
  function announce(a) {
    var box = document.createElement("div");
    box.className = "ann"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Announcement");
    box.innerHTML = '<div class="ann__card"><p class="ann__h">' + SL.ico("message") + " Announcement</p><p class=\"ann__t\"></p><p class=\"ann__d\">" + E(new Date(a.created * 1000).toLocaleString()) + '</p><button type="button" class="adm-btn">Got it</button></div>';
    box.querySelector(".ann__t").textContent = a.text;
    document.body.appendChild(box);
    var btn = box.querySelector("button"); btn.focus();
    btn.onclick = function () { box.remove(); SLSync.api("ann/seen", "POST", { id: a.id }); };
  }

  function loadMine() { return SLSync.api("mine").then(function (r) { if (r.status === 200) { var first = !mine; mine = r; paintBtn(); checkAssignments(); if (first && document.querySelector(".rt--ultra") && SL.routine && SL.routine.refresh) SL.routine.refresh(); } return mine; }); } // the command center needs this data

  SLSync.api("me").then(function (r) {
    me = r.user || null;
    if (me) { me.alerts = r.alerts; me.weakAdminPassword = !!r.weakAdminPassword; me.ownPassword = !!r.ownPassword; } // admins: is the password the Cloudflare secret or set on the site
    if (!me && r.status === 200) { location.replace(loginHref() + (r.access ? (loginHref().indexOf("?") >= 0 ? "&" : "?") + "ended=1" : "")); return; } // the whole site needs a login
    // the admin set (or reset) this password: a reminder to choose your own, in your profile
    if (me && me.mustChange && !VIEW && !/^#\/me\/password/.test(location.hash)) {
      var rb = document.createElement("div"); rb.className = "pwnote";
      rb.innerHTML = "<span>Your admin set your password. Please choose your own.</span><a href=\"#/me/password\">Change password</a><button type=\"button\" aria-label=\"Later\">Later</button>";
      document.body.appendChild(rb);
      rb.querySelector("a").onclick = function () { rb.remove(); }; rb.querySelector("button").onclick = function () { rb.remove(); };
    }
    paintBtn();
    if (/^#\/(admin|me)/.test(location.hash) && SL.route) SL.route();
    if (!me) return;
    applyFlags();
    if (me.isAdmin && me.weakAdminPassword && /^#\/admin/.test(location.hash)) SLToast("Your ADMIN_PASSWORD is weak. In Cloudflare, set it to 12+ characters with upper and lower case, a number and a special character.", "err");
    if (VIEW) return; // view as user: nothing is saved, no study time, no announcements
    if (r.announcement) announce(r.announcement);
    loadMine();
    var o = SLSync.owner();
    if (!o || o.id !== me.id) { // this browser holds someone else's (or no account's) progress: load this user's
      SLSync.adopt(me).then(function (ok) { var o2 = SLSync.owner(); if (ok.ok && o2 && o2.id === me.id) location.reload(); });
      return;
    }
    SLSync.setUser(me.id); // saves go only to this account
    // on opening: merge in what this user did on another device since (reload once if anything came in)
    SLSync.sync(true).then(function (changed) { if (changed.changed) window.dispatchEvent(new Event("studylab-progress")); });
    function refreshProgress() {
      if (document.hidden) return;
      SLSync.sync(true, false, true);
    }
    setInterval(refreshProgress, 5000);
    setInterval(checkAssignments, 20000);
    window.addEventListener("focus", refreshProgress);
    window.addEventListener("online", refreshProgress);
    setInterval(function () {
      if (document.hidden || Date.now() - lastUse >= 5 * 60000) return;
      var d = new Date(), k = SL.stats.day(d) + "|" + d.getHours(); acc += 30; accH[k] = (accH[k] || 0) + 30;
    }, 30000);
    setInterval(function () { sendTime(); }, 5 * 60000);
    // keep the site cookie fresh (it lasts 1 hour); a signed-out or expired session goes back to the login page
    var renew = function () { SLSync.api("me").then(function (r2) { if (r2.status === 200 && !r2.user) { SLSync.setUser(null); location.replace(loginHref() + (r2.access ? (loginHref().indexOf("?") >= 0 ? "&" : "?") + "ended=1" : "")); } else if (r2.user && r2.user.id !== me.id) { SLSync.setUser(null); location.reload(); } else if (r2.user) { me = r2.user; me.alerts = r2.alerts; paintBtn(); applyFlags(); } }); };
    setInterval(renew, 10 * 60000);
    document.addEventListener("visibilitychange", function () { if (document.hidden) { SLSync.push(true); sendTime(true); } else { renew(); refreshProgress(); } });
    me.alerts = r.alerts;
  });

  window.SL = window.SL || {};
  SL.account = { me: function () { return me; }, mine: function () { return mine; }, reloadMine: loadMine, paint: paintBtn, todayExtras: todayExtras, toolOff: toolOff, pathOff: pathOff,
    pending: function () { return acc; }, setAlerts: function (a) { if (me) { me.alerts = a; paintBtn(); } } };
})();
