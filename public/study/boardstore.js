// Account-scoped board documents. Each tab has its own durable outbox so
// independent offline writes cannot overwrite each other in IndexedDB.
(function () {
  "use strict";
  var database, instance = crypto.randomUUID();
  var same = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };
  function db() {
    if (!database) database = new Promise(function (resolve, reject) {
      var req = indexedDB.open("studylab-assist-boards", 1);
      req.onupgradeneeded = function () {
        var store = req.result.createObjectStore("records", { keyPath: ["uid", "key"] });
        store.createIndex("owner", "uid");
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    }).catch(function (err) { database = null; throw err; });
    return database;
  }
  async function transaction(mode, action, valid) {
    var database = await db();
    if (!valid()) throw new Error("Account changed");
    return new Promise(function (resolve, reject) {
      var tx = database.transaction("records", mode), req = action(tx.objectStore("records"));
      tx.oncomplete = function () { resolve(req.result); };
      tx.onabort = function () { reject(tx.error || new Error("Board storage transaction aborted")); };
    });
  }
  function mergeBoard(base, local, remote) {
    var conflict = false;
    function merge(a, b, c, key, atomic) {
      if (same(a, b)) return c;
      if (same(a, c) || same(b, c)) return b;
      if (b == null || c == null || atomic) { conflict = true; return b; }
      if (["u", "updatedAt"].includes(key)) return Math.max(b, c);
      if (["version", "versionNonce", "updated"].includes(key)) return Math.max(b || 0, c || 0);
      if ((key === "elements" || key === "msgs") && Array.isArray(b) && Array.isArray(c)) {
        var collection = function (items) {
          return new Map((items || []).map(function (item, i) {
            return [key === "elements" ? item.id : item.mid || "legacy-" + i, item];
          }));
        };
        var old = collection(a), mine = collection(b), theirs = collection(c);
        var items = Array.from(new Set(Array.from(theirs.keys()).concat(Array.from(mine.keys()))))
          .map(function (id) { return merge(old.get(id), mine.get(id), theirs.get(id), undefined, key === "elements"); }).filter(Boolean);
        if (key === "elements" && items.every(function (el) { return typeof el.index === "string"; }))
          items.sort(function (x, y) { return x.index < y.index ? -1 : x.index > y.index ? 1 : 0; });
        return items;
      }
      if (typeof b === "object" && typeof c === "object" && !Array.isArray(b) && !Array.isArray(c)) {
        // Teaching state references a specific scene and Check. Keep each
        // conflicting teaching transaction together in its own document.
        if (["teacherSession", "agenda", "turnState", "checkFeedback"].includes(key)) {
          conflict = true; return b;
        }
        var out = Object.create(null);
        new Set(Object.keys(a || {}).concat(Object.keys(b), Object.keys(c))).forEach(function (field) {
          var value = merge(a?.[field], b[field], c[field], field);
          if (value !== undefined) out[field] = value;
        });
        return out;
      }
      conflict = true;
      return b;
    }
    var board = merge(base, local, remote);
    // A check, its question element and a rendered teacher action form one
    // transaction. An apparently disjoint scene edit may invalidate it.
    var check = board?.teacherSession?.pendingCheck, elements = board?.scene?.elements;
    if (check?.visibleElementId && (!Array.isArray(elements) ||
        !elements.some(function (e) { return e && e.id === check.visibleElementId && !e.isDeleted; }))) conflict = true;
    // Existing live bindings must resolve to live targets after merging.
    if (Array.isArray(elements)) {
      var ids = new Set(elements.filter(function (e) { return e && !e.isDeleted; }).map(function (e) { return e.id; }));
      for (var e of elements) {
        if (!e || e.isDeleted) continue;
        if ([e.startBinding?.elementId, e.endBinding?.elementId, e.containerId].some(function (id) { return id && !ids.has(id); })) conflict = true;
      }
    }
    return { board: board, conflict: conflict };
  }

  function legacyOwner(raw, uid) {
    var parsed;
    try { parsed = JSON.parse(raw); } catch (err) { parsed = null; }
    return parsed?.accountOwnerId != null && String(parsed.accountOwnerId) === String(uid) ? uid : "legacy-unowned";
  }
  function open(scope, onChange) {
    var uid = scope.id, cache = new Map(), outbox = new Map(), pending = Promise.resolve(), preferences = {}, legacyRows = [], quarantineExists = false;
    var valid = function () { return SLSync.current(scope); };
    var busy = null, timer = 0, state = "Loading saved boards";
    function status(text) { state = text; if (valid()) onChange(); }
    function put(row) {
      return transaction("readwrite", function (store) { return store.put(Object.assign({ uid: uid }, row)); }, valid);
    }
    async function replacePending(expected, replacement) {
      var database = await db();
      if (!valid()) throw new Error("Account changed");
      return new Promise(function (resolve, reject) {
        var tx = database.transaction("records", "readwrite"), store = tx.objectStore("records");
        var request = store.get([uid, expected.key]), replaced = false;
        request.onsuccess = function () {
          if (request.result?.op !== expected.op || !valid()) return;
          replaced = true;
          if (replacement) store.put(Object.assign({ uid: uid }, replacement));
          else store.delete([uid, expected.key]);
        };
        tx.oncomplete = function () { resolve(replaced); };
        tx.onabort = function () { reject(tx.error); };
      });
    }
    async function settle(expected, replacement) {
      if (outbox.get(expected.key) !== expected) return;
      if (await replacePending(expected, replacement) && outbox.get(expected.key) === expected) {
        if (replacement) outbox.set(expected.key, replacement);
        else outbox.delete(expected.key);
      }
    }
    function api(query, body) {
      if (!valid()) return Promise.reject(new Error("Account changed"));
      return fetch("/api/assist-boards" + query, {
        method: body ? "PUT" : "GET", cache: "no-store", credentials: "same-origin",
        headers: { "x-board-owner": String(uid), "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(12000)
      });
    }
    function localBoards() {
      var boards = new Map();
      cache.forEach(function (row, id) { if (row.board) boards.set(id, row.board); });
      outbox.forEach(function (row) { if (row.board) boards.set(row.id, row.board); else boards.delete(row.id); });
      return Array.from(boards.values()).sort(function (a, b) { return b.u - a.u; });
    }
    function stage(id, board, baseRow) {
      if (!valid()) return;
      var key = "pending:" + instance + ":" + id;
      var prior = outbox.get(key), base = baseRow === undefined ? cache.get(id) : baseRow;
      if (same((prior || base)?.board ?? null, board)) return;
      var row = { key: key, id: id, board: board, base: prior ? prior.base : base?.revision || 0,
        before: prior ? prior.before : base?.board || null, op: crypto.randomUUID() };
      outbox.set(key, row);
      pending = pending.catch(function () {}).then(function () { return put(row); });
      pending.catch(function () { status("Local board save failed. Keep this tab open or export your work."); });
      clearTimeout(timer);
      timer = setTimeout(function () { refresh(); }, 350);
    }
    async function cacheBoard(id, data) {
      var known = cache.get(id);
      if (known && known.revision > data.revision) return known;
      var row = { key: "board:" + id, id: id, board: data.board, revision: data.revision };
      await put(row);
      cache.set(id, row);
      return row;
    }
    async function push(row) {
      var query = "?id=" + encodeURIComponent(row.id);
      var r = await api(query, { base: row.base, op: row.op, board: row.board });
      if (!valid()) return;
      if (r.headers && r.headers.get && r.headers.get("x-assist-boards-mode") === "local-only") {
        localOnly = true;
        var cur = outbox.get(row.key);
        if (cur === row) await settle(row, null);
        status("Saved locally on this device");
        return;
      }
      var newer = outbox.get(row.key);
      if (!newer) return;
      if (r.status === 409) {
        var get = await api(query);
        if (!get.ok) throw new Error("Board conflict could not be loaded");
        var remote = await cacheBoard(row.id, await get.json());
        newer = outbox.get(row.key);
        if (!newer || !valid()) return;
        var merged = mergeBoard(newer.before, newer.board, remote.board);
        if (merged.conflict) {
          if (!newer.board) {
            await settle(newer, null);
            state = "This board changed elsewhere. Review the latest version before deleting.";
            return;
          }
          var copy = Object.assign({}, newer.board, { id: "b-" + crypto.randomUUID(),
            t: (newer.board.t || "Board").slice(0, 43) + " (conflict copy)", rn: 1, u: Date.now() });
          stage(copy.id, copy);
          await pending;
          state = "Concurrent changes saved as a conflict copy in Chats";
        }
        if (!merged.conflict && !same(remote.board, merged.board)) {
          var replacement = Object.assign({}, newer, { board: merged.board, before: remote.board,
            base: remote.revision, op: crypto.randomUUID() });
          await settle(newer, replacement);
          return;
        }
        await settle(newer, null);
        return;
      }
      if (r.status === 413) throw new Error("Board quota reached. Your pending work is saved on this device.");
      if (!r.ok) throw new Error("Board sync failed. Your pending work stays on this device.");
      var acknowledged = await r.json();
      await cacheBoard(row.id, { board: row.board, revision: acknowledged.revision });
      newer = outbox.get(row.key);
      if (newer === row) await settle(row, null);
      else if (newer && newer.base === row.base) {
        var rebased = Object.assign({}, newer, { base: acknowledged.revision, before: row.board });
        await settle(newer, rebased);
      }
    }
    var localOnly = false;
    function refresh() {
      if (busy || !valid() || localOnly) return busy;
      busy = (async function () {
        await pending;
        var rows = await transaction("readonly", function (store) { return store.index("owner").getAll(uid); }, valid);
        var persisted = new Set();
        rows.forEach(function (row) {
          if (row.key.startsWith("pending:")) {
            persisted.add(row.key);
            if (!row.key.startsWith("pending:" + instance + ":")) outbox.set(row.key, row);
          } else if (row.key.startsWith("board:") && (cache.get(row.id)?.revision || 0) < row.revision) cache.set(row.id, row);
        });
        outbox.forEach(function (row, key) {
          if (!persisted.has(key) && !key.startsWith("pending:" + instance + ":")) outbox.delete(key);
        });
        var pendingError = "";
        if (outbox.size) {
          status("Syncing boards");
          for (var row of Array.from(outbox.values())) {
            if (localOnly || outbox.get(row.key) !== row || !valid()) continue;
            try { await push(row); }
            catch (err) { pendingError = err.message; }
          }
        }
        if (localOnly) { status("Saved locally on this device"); return; }
        var next = null;
        do {
          var r = await api(next ? "?after=" + encodeURIComponent(next) : "");
          if (r.headers && r.headers.get && r.headers.get("x-assist-boards-mode") === "local-only") {
            localOnly = true;
            status("Saved locally on this device");
            return;
          }
          if (!r.ok) throw new Error("Could not refresh account boards");
          var page = await r.json();
          for (var meta of page.boards) {
            if ((cache.get(meta.id)?.revision || 0) >= meta.revision) continue;
            var data = { revision: meta.revision, board: null };
            if (!meta.deleted) {
              var document = await api("?id=" + encodeURIComponent(meta.id));
              if (!document.ok) throw new Error("Could not refresh a board");
              data = await document.json();
            }
            await cacheBoard(meta.id, data);
          }
          next = page.next;
        } while (next && valid());
        status(pendingError || (outbox.size ? "Board changes pending" : /conflict copy|changed elsewhere/.test(state) ? state : "Boards synced"));
      })().catch(function (err) {
        status(navigator.onLine ? err.message : "Offline. Board changes stay on this device.");
      }).finally(function () { busy = null; });
      return busy;
    }
    async function load() {
      for (var legacy of ["studylab:board:v1", "studylab:board:v1:pruned"]) {
        var raw = localStorage.getItem(legacy);
        if (raw == null) continue;
        // Prior board snapshots were unscoped. The current browser owner is
        // not proof of their original ownership. Never guess using login state.
        var verifiedOwner = legacyOwner(raw, uid);
        await transaction("readwrite", function (store) {
          return store.add({ uid: verifiedOwner, key: "legacy:" + legacy + ":" + crypto.randomUUID(), body: raw });
        }, valid);
        if (verifiedOwner === "legacy-unowned") quarantineExists = true;
        if (valid() && localStorage.getItem(legacy) === raw) localStorage.removeItem(legacy);
      }
      quarantineExists = (await transaction("readonly", function (store) { return store.index("owner").count("legacy-unowned"); }, valid)) > 0;
      var rows = await transaction("readonly", function (store) { return store.index("owner").getAll(uid); }, valid);
      rows.forEach(function (row) {
        if (row.key.startsWith("pending:")) outbox.set(row.key, row);
        else if (row.key === "device") preferences = row.preferences;
        else if (row.key.startsWith("legacy:")) legacyRows.push(row);
        else if (row.key.startsWith("board:")) cache.set(row.id, row);
      });
      return localBoards();
    }
    function setPreferences(value) {
      if (!valid() || same(preferences, value)) return;
      preferences = value;
      pending = pending.then(function () { return put({ key: "device", preferences: value }); });
      pending.catch(function () { status("Could not save board preferences on this device."); });
    }
    function exportLegacy() {
      if (!valid()) return null;
      var chats = [];
      for (var row of legacyRows) {
        try {
          var value = JSON.parse(row.body);
          if (String(value.accountOwnerId) !== String(uid)) continue;
          var list = Array.isArray(value.chats) ? value.chats.slice() : [];
          if (typeof value.activeChat === "string" && Array.isArray(value.msgs))
            list.unshift(Object.assign({}, value, { id: value.activeChat, t: value.chatMeta?.t || "Recovered board", u: value.chatMeta?.u || 0, chats: undefined }));
          chats.push(...list.filter(function (c) { return c && typeof c.id === "string" && typeof c.t === "string" && Array.isArray(c.msgs); }));
        } catch (err) { /* preserve original in quarantine for explicit recovery */ }
      }
      return chats.length ? { v: 1, chats: chats } : null;
    }
    function legacyRecovery() { var data = exportLegacy(); return data ? { count: data.chats.length } : null; }
    return { load: load, boards: localBoards, stage: stage, refresh: refresh, legacyRecovery: legacyRecovery, exportLegacy: exportLegacy, quarantineExists: function () { return valid() && quarantineExists; },
      preferences: function () { return preferences; }, setPreferences: setPreferences, baseline: function (id) { return cache.get(id) || null; },
      flush: function () { return pending; }, status: function () { return state; } };
  }
  window.SLBoardStore = { open: open, _test: { mergeBoard: mergeBoard, legacyOwner: legacyOwner } };
})();
