// Accounts and progress sync (login page and app). Each user's progress is their studylab:* keys, saved to
// /api/auth/progress. Several devices of one user can be open at once: saves are merged, never overwritten.
//   studylab:owner    = {id, ver}  whose progress this browser holds, and the server version it last matched
//   studylab:syncBase = {key: value} this browser's progress as it was at its last save (to tell its own additions and
//                       removals from another device's). Merging: lists (lessons done, days done ...) combine both devices'
//                       additions and removals; maps (confidence, lab solved, code edits ...) merge per entry; plain values
//                       keep the newest change. The server only accepts a save made on top of its current version.
(function () {
  "use strict";
  // DEVICE: settings of this device, kept when the user changes. NOSYNC: cleared when the user changes, never uploaded
  // (one user's lab screens and files, and the sync base). Everything else is the user's progress and plan.
  var DEVICE = { theme: 1, amoled: 1, motion: 1, layout: 1, labLayout: 1, labxLayout: 1, owner: 1, loginId: 1, routineTimer: 1, lessonTimerRun: 1, ideLayout: 1, ideTimer: 1 };
  var NOSYNC = { labSession: 1, labxSession: 1, syncBase: 1 };
  function keys(all) {
    var out = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i), m = /^studylab:([A-Za-z]+)$/.exec(k || "");
      if (m && !DEVICE[m[1]] && (all || !NOSYNC[m[1]])) out.push(k);
    }
    return out;
  }
  function collect() { var o = {}; keys().forEach(function (k) { o[k] = localStorage.getItem(k); }); return o; }
  function clear() { keys(true).forEach(function (k) { localStorage.removeItem(k); }); }
  function write(data) { // make the browser's progress exactly `data`
    var cur = collect();
    Object.keys(cur).forEach(function (k) { if (!(k in data)) localStorage.removeItem(k); });
    Object.keys(data).forEach(function (k) { if (/^studylab:[A-Za-z]+$/.test(k) && !DEVICE[k.slice(9)] && !NOSYNC[k.slice(9)] && typeof data[k] === "string" && cur[k] !== data[k]) localStorage.setItem(k, data[k]); });
  }
  function getJ(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function owner() { return getJ("studylab:owner", null); }
  function setOwner(o) { if (o) localStorage.setItem("studylab:owner", JSON.stringify(o)); else localStorage.removeItem("studylab:owner"); }
  function base() { return getJ("studylab:syncBase", {}); }
  function setBase(b) { localStorage.setItem("studylab:syncBase", JSON.stringify(b)); }

  // ---- three-way merge: b = this browser at its last save, l = this browser now, s = the server now ----
  var S = JSON.stringify;
  function isObj(x) { return x && typeof x === "object" && !Array.isArray(x); }
  function m3(b, l, s) {
    if (S(l) === S(b)) return s;   // only the other side changed
    if (S(s) === S(b) || S(l) === S(s)) return l;
    if (Array.isArray(l) && Array.isArray(s)) {
      var bk = {}, lk = {}, have = {};
      (Array.isArray(b) ? b : []).forEach(function (x) { bk[S(x)] = 1; });
      l.forEach(function (x) { lk[S(x)] = 1; });
      var out = s.filter(function (x) { var k = S(x); return !(bk[k] && !lk[k]); }); // drop what this browser removed
      out.forEach(function (x) { have[S(x)] = 1; });
      l.forEach(function (x) { var k = S(x); if (!bk[k] && !have[k]) { out.push(x); have[k] = 1; } }); // add what it added
      return out;
    }
    if (isObj(l) && isObj(s)) return mObj(isObj(b) ? b : {}, l, s);
    return l;
  }
  function mObj(b, l, s) {
    var out = Object.create(null), all = Object.create(null);
    [b, l, s].forEach(function (o) { Object.keys(o).forEach(function (k) { all[k] = 1; }); });
    Object.keys(all).forEach(function (k) {
      var inB = k in b, inL = k in l, inS = k in s;
      if (inB && !inL) { if (inS && S(s[k]) !== S(b[k])) out[k] = s[k]; return; } // removed here (kept if changed there)
      if (inB && !inS) { if (inL && S(l[k]) !== S(b[k])) out[k] = l[k]; return; } // removed there
      out[k] = inL && inS ? m3(b[k], l[k], s[k]) : inL ? l[k] : s[k];
    });
    return out;
  }
  function parse(map) { var o = {}; Object.keys(map || {}).forEach(function (k) { try { o[k] = JSON.parse(map[k]); } catch (e) { o[k] = { __raw: map[k] }; } }); return o; }
  function identityMap(list, keyOf, combine) {
    var seen = Object.create(null), out = Object.create(null);
    (Array.isArray(list) ? list : []).forEach(function (item) {
      if (!item || typeof item !== "object") return;
      var key = keyOf(item), n = seen[key] || 0;
      seen[key] = n + 1;
      if (combine && out[key]) out[key] = combine(out[key], item);
      else out[combine || item.mid ? key : key + ":" + n] = item;
    });
    return out;
  }
  function mergeAssistMessages(b, l, s) {
    var byMessage = function (m) { return m.mid || S([m.r, m.t]); };
    var old = identityMap(b, byMessage), local = identityMap(l, byMessage), remote = identityMap(s, byMessage);
    var all = mObj(old, local, remote);
    var keys = Array.from(new Set(Object.keys(local).concat(Object.keys(remote))));
    return keys.filter(function (key) { return Object.hasOwn(all, key); }).map(function (key) { return all[key]; });
  }
  function mergeAssistChats(b, l, s) {
    var byId = function (c) { return c.id; };
    function dedupe(a, b) {
      var latest = (b.u || 0) >= (a.u || 0) ? b : a;
      return Object.assign({}, latest, { c: mergeAssistMessages([], a.c, b.c) });
    }
    var old = identityMap(b, byId, dedupe), local = identityMap(l, byId, dedupe),
      remote = identityMap(s, byId, dedupe);
    return Array.from(new Set(Object.keys(remote).concat(Object.keys(local)))).map(function (id) {
      // Deletion wins over concurrent edits to an existing chat. A stale
      // client will receive that deletion before it can save another revision.
      if (old[id] && (!local[id] || !remote[id])) return null;
      if (!local[id] || !remote[id]) return local[id] || remote[id];
      var prior = old[id] || {}, left = local[id], right = remote[id];
      var chat = mObj(prior, left, right);
      chat.c = mergeAssistMessages(prior.c, left.c, right.c);
      if (chat.c.every(function (m) { return Number.isFinite(m.at); }))
        chat.c.sort(function (a, b) { return a.at - b.at || String(a.mid).localeCompare(String(b.mid)); });
      chat.u = Math.max(left.u || 0, right.u || 0);
      if (left.rn && !right.rn) { chat.t = left.t; chat.rn = left.rn; }
      if (right.rn && !left.rn) { chat.t = right.t; chat.rn = right.rn; }
      return chat;
    }).filter(Boolean);
  }
  function merge(b, l, s) { // maps of key -> stored string (JSON); unchanged values keep their exact stored text
    var before = parse(b), local = parse(l), remote = parse(s);
    var o = mObj(before, local, remote), out = {}, k = "studylab:aiAssist";
    if (o[k] && [before[k], local[k], remote[k]].some(function (v) { return v && Array.isArray(v.s); })) {
      var deleted = Object.assign(Object.create(null), before[k]?.deletedChats,
        local[k]?.deletedChats, remote[k]?.deletedChats);
      if (Object.keys(deleted).length) o[k].deletedChats = deleted;
      o[k].s = mergeAssistChats(before[k]?.s, local[k]?.s, remote[k]?.s).filter(function (c) { return !deleted[c.id]; });
    }
    // Model/provider/effort is one choice. Never splice preference fields
    // from two concurrently changed devices into a model neither selected.
    if (o[k] && local[k]?.m && remote[k]?.m) {
      var lm = local[k].m, rm = remote[k].m, bm = before[k]?.m;
      var sameSelection = function (a, b) { return S(a) === S(b); };
      var chosen = sameSelection(lm, bm) ? rm : sameSelection(rm, bm) ? lm :
        (Number(lm.selectionAt || 0) > Number(rm.selectionAt || 0) ||
         (Number(lm.selectionAt || 0) === Number(rm.selectionAt || 0) && S(lm) > S(rm))) ? lm : rm;
      o[k].m = Object.assign({}, chosen);
      if (chosen.model && chosen.modelEfforts && chosen.modelEfforts[chosen.model] != null)
        o[k].m.effort = chosen.modelEfforts[chosen.model];
    }
    Object.keys(o).forEach(function (k) {
      var v = o[k] && o[k].__raw !== undefined && Object.keys(o[k]).length === 1 ? o[k].__raw : S(o[k]);
      out[k] = k in l && sameJ(v, l[k]) ? l[k] : k in s && sameJ(v, s[k]) ? s[k] : v;
    });
    return out;
  }
  function sameJ(a, b) { if (a === b) return true; try { return S(JSON.parse(a)) === S(JSON.parse(b)); } catch (e) { return false; } }

  function api(path, method, body, keepalive) {
    return fetch("/api/auth/" + path, {
      method: method || "GET", credentials: "same-origin", keepalive: !!keepalive,
      headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.status = r.status; return j; }); },
      function () { return { status: 0, error: "Can't reach the server. Check your connection." }; });
  }

  var uid = null, epoch = 0, server = null, busy = null;
  var status = { ok: false, state: "idle", changed: false };
  function setUser(id) {
    if (uid === id) return;
    uid = id; epoch++; server = null; busy = null;
    window.dispatchEvent(new Event("studylab-account"));
  }
  function capture() { return { id: uid, epoch: epoch }; }
  function current(scope) {
    var o = owner();
    return !!(scope && scope.id != null && scope.id === uid && scope.epoch === epoch && o && o.id === uid && !window.SL?.viewAs);
  }
  function result(ok, state, changed) {
    status = { ok: ok, state: state, changed: !!changed };
    window.dispatchEvent(new Event("studylab-sync-status"));
    return status;
  }
  function sync(pull, keepalive, assistOnly) {
    var scope = capture();
    if (!current(scope)) return Promise.resolve({ ok: false, state: "account", changed: false });
    if (busy) return busy.then(function () {
      return current(scope) ? sync(pull, keepalive, assistOnly) : { ok: false, state: "account", changed: false };
    });
    var task = run(scope, pull, keepalive, assistOnly, 0).catch(function () {
      return current(scope) ? result(false, "error") : { ok: false, state: "account", changed: false };
    });
    busy = task;
    return task.finally(function () { if (busy === task) busy = null; });
  }
  async function run(scope, pull, keepalive, assistOnly, tries) {
    var r = server && !pull ? { status: 200, data: server.data, ver: server.ver } :
      await api("progress?expected=" + encodeURIComponent(scope.id));
    if (!current(scope)) return { ok: false, state: "account", changed: false };
    if (r.status === 403 && r.other) { setUser(null); location.reload(); return result(false, "account"); }
    if (r.status !== 200) return result(false, r.status === 0 ? "offline" : "error");
    var local = collect(), b = base(), s0 = r.data || {}, ver = r.ver || 0;
    var s = window.SLRoutes ? SLRoutes.data(s0) : s0;
    var merged = merge(b, local, s);
    if (S(merged) !== S(s0)) {
      var p = await api("progress", "PUT", { uid: scope.id, base: ver, data: merged }, keepalive && S(merged).length < 60000);
      if (!current(scope)) return { ok: false, state: "account", changed: false };
      if (p.status === 409 && p.stale && tries < 3) return run(scope, true, keepalive, assistOnly, tries + 1);
      if (p.status === 403 && p.other) { setUser(null); location.reload(); return result(false, "account"); }
      if (p.status !== 200) return result(false, p.status === 0 ? "offline" : p.status === 409 ? "conflict" : "error");
      ver = p.ver;
    }
    server = { data: merged, ver: ver };
    setOwner({ id: scope.id, ver: ver });
    var latest = collect(), reconciled = merge(local, latest, merged), nextBase = Object.assign({}, local);
    var changed = false;
    if (pull && !assistOnly) {
      changed = S(reconciled) !== S(latest);
      write(reconciled);
      nextBase = merged;
    } else if (pull) {
      var k = "studylab:aiAssist";
      if (reconciled[k] !== latest[k]) {
        if (k in reconciled) localStorage.setItem(k, reconciled[k]); else localStorage.removeItem(k);
        window.dispatchEvent(new Event("studylab-progress"));
      }
      if (k in merged) nextBase[k] = merged[k]; else delete nextBase[k];
    }
    setBase(nextBase);
    return result(true, S(local) !== S(latest) ? "dirty" : "synced", changed);
  }
  function push(keepalive) { return sync(false, keepalive); }

  function adopt(user) {
    var o = owner(), mine = o && o.id === user.id;
    if (!mine) {
      setUser(null);
      if (o && S(collect()) !== S(base()))
        localStorage.setItem("studylab:recovery:" + o.id, S({ ownerId: o.id, data: collect(), base: base() }));
      var recovery = getJ("studylab:recovery:" + user.id, null);
      if (recovery && recovery.ownerId != null && String(recovery.ownerId) !== String(user.id)) recovery = null;
      clear(); setBase(recovery ? recovery.base : {});
      if (recovery) write(recovery.data);
    }
    setOwner({ id: user.id, ver: mine ? o.ver : 0 });
    setUser(user.id); server = null;
    var scope = capture();
    return sync(true).then(function (r) {
      if (r.ok && r.state === "synced" && current(scope))
        localStorage.removeItem("studylab:recovery:" + user.id);
      return r;
    });
  }
  // ---- logging out, in every tab at once
  // The pages and lessons stay in a tab's memory after a logout, so a tab must be told: the tab that logs out tells the
  // others (BroadcastChannel, and the studylab:owner storage event as a fallback), and any API that answers 401 makes a
  // tab ask the server once whether the session ended. A tab whose session ended goes to the login page.
  var onLogin = /\/login(?:\.html)?$/.test(location.pathname), leaving = false;
  var chan = typeof BroadcastChannel === "function" ? new BroadcastChannel("studylab-auth") : null;
  function signedOut(ended) {
    if (onLogin || leaving) return;
    leaving = true; setUser(null);
    location.replace("login.html" + (ended ? "?ended=1" : ""));
  }
  var checking = null;
  function checkSession() { // after a 401: one /api/auth/me at a time, and only a clear "no user" logs the tab out
    if (onLogin || leaving || checking) return checking;
    checking = api("me").then(function (r) { checking = null; if (r.status === 200 && !r.user) signedOut(!!r.access);
      else if (r.user && uid != null && r.user.id !== uid) { setUser(null); location.reload(); }
      return r; });
    return checking;
  }
  async function logout() {
    if (window.SL?.viewAs) {
      var logoutResult = await api("logout", "POST", {});
      if (logoutResult.status !== 200) throw new Error(logoutResult.error || "Could not log out.");
      if (chan) chan.postMessage("logout");
      return;
    }
    window.dispatchEvent(new Event("studylab-before-logout"));
    var scope = capture();
    if (window.SL?.boardPage?.flushStorage) await SL.boardPage.flushStorage();
    var saved = await push();
    if (!saved.ok || saved.state === "dirty" || !current(scope))
      throw new Error("Your changes are still waiting to sync. Retry logging out when they are saved.");
    var acknowledged = collect();
    var r = await api("logout", "POST", {});
    if (r.status !== 200) throw new Error(r.error || "Could not log out. Check your connection and try again.");
    if (current(scope)) {
      var latest = collect(), kept = true;
      if (S(acknowledged) !== S(latest)) {
        try { localStorage.setItem("studylab:recovery:" + scope.id, S({ ownerId: scope.id, data: latest, base: base() })); }
        catch (err) { kept = false; }
      }
      if (kept) { clear(); setOwner(null); }
    }
    setUser(null); leaving = true;
    if (chan) chan.postMessage("logout");
  }
  if (chan) chan.onmessage = function (e) { if (e.data === "logout") signedOut(false); };
  // another tab logged out or logged in as someone else: this tab's memory holds the old user's progress, so leave
  // (and never save it) instead of mixing it into the new user's profile
  window.addEventListener("storage", function (e) {
    if (e.key !== "studylab:owner" && e.key !== null) return;
    var o = owner();
    if (!o && e.key === "studylab:owner") { signedOut(false); return; } // logged out in another tab
    if (uid != null && (!o || o.id !== uid)) { setUser(null); location.reload(); }
  });
  // every same-site API call: a 401 (not from the login API itself, or the public trial) means the session may have ended
  if (!onLogin && window.fetch) {
    var realFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      return realFetch(input, init).then(function (r) {
        if (r.status === 401) {
          var u = ""; try { u = new URL(typeof input === "string" ? input : input.url, location.href); } catch (e) { u = null; }
          if (u && u.origin === location.origin && !/^\/api\/(?:auth\/(?:login|me|logout|password)|try)$/.test(u.pathname)) checkSession();
        }
        return r;
      });
    };
  }
  // a tab that comes back (shown again, focused, restored from the back/forward cache) checks at once
  window.addEventListener("pageshow", function (e) { if (e.persisted) checkSession(); });
  var lastFocus = 0; // at most one check every 30 s: each one is a request and a database read on the free plan
  window.addEventListener("focus", function () { if (uid != null && Date.now() - lastFocus > 30000) { lastFocus = Date.now(); checkSession(); } });
  window.SLSync = { api: api, push: push, sync: sync, adopt: adopt, logout: logout, owner: owner, collect: collect, setUser: setUser, merge: merge, checkSession: checkSession, capture: capture, current: current, status: function () { return status; }, mergeAssistMessages: mergeAssistMessages };
})();
