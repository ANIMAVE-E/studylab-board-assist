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
    var uid = scope.id, cache = new Map(), outbox = new Map(), ownAcknowledged = new Map(), pending = Promise.resolve(), preferences = {}, legacyRows = [], quarantineExists = false;
    var valid = function () { return SLSync.current(scope); };
    var busy=null,timer=0,state="Loading saved boards",retryDelay=5000,retryAt=0,cloudUnavailable=false;
    var CLOUD_KEY="studylab:board-cloud-backup-v1:"+String(uid);
    function cloudEnabled(){try{return localStorage.getItem(CLOUD_KEY)==="yes";}catch(e){return false;}}
    function ownerToken(){
      try{var key="studylab:board-owner-v1",v=localStorage.getItem(key);
        if(!/^(?:[a-f0-9]{64}|[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/i.test(v||"")){
          v=Array.from(crypto.getRandomValues(new Uint8Array(32)),function(n){return n.toString(16).padStart(2,"0");}).join("");
          localStorage.setItem(key,v);
        }return v;
      }catch(e){return null;}
    }
    function schedule(delay){clearTimeout(timer);if(!valid())return;timer=setTimeout(function(){refresh();},Math.max(delay||350,retryAt-Date.now(),0));}
    function enableCloud(value){
      if(!valid())return false;
      try{localStorage.setItem(CLOUD_KEY,value?"yes":"no");}catch(e){status("Could not save cloud-backup choice");return false;}
      cloudUnavailable=false;retryAt=0;retryDelay=5000;status(value?"Cloud backup enabled; syncing this device":"Cloud backup paused; local boards stay here");schedule(0);return true;
    }
    function remoteRev(row){return row&&Number.isInteger(row.remoteRevision)?row.remoteRevision:0;}
    function dirty(row){return row&&row.dirty!==false;}
    function deadRow(row){return row&&!row.board&&(row.tombstone===true||(row.tombstone===undefined&&row.revision>0));}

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
    function api(query,body){
      if(!valid()||!cloudEnabled())return Promise.reject(new Error("Cloud backup disabled"));
      var owner=ownerToken();if(!owner)return Promise.reject(new Error("Device backup token unavailable"));
      return fetch("/api/assist-boards"+query,{method:body?"PUT":"GET",cache:"no-store",credentials:"same-origin",
        headers:{"x-board-owner":owner,"content-type":"application/json"},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)});
    }
    function localBoards(){
      var boards=new Map(),dead=new Set();
      cache.forEach(function(row,id){if(row.board)boards.set(id,row.board);else if(deadRow(row))dead.add(id);});
      outbox.forEach(function(row){if(!row.board)dead.add(row.id);});
      outbox.forEach(function(row){if(row.board&&!dead.has(row.id))boards.set(row.id,row.board);});
      dead.forEach(function(id){boards.delete(id);});
      return Array.from(boards.values()).sort(function(a,b){return b.u-a.u;});
    }
    function stage(id,board,baseRow,force){
      if(!valid())return;
      var key="pending:"+instance+":"+id, prior=outbox.get(key),cached=cache.get(id),given=baseRow===undefined?cached:baseRow;
      if(!force&&board&&deadRow(cached))return; // stale autosave never resurrects
      var base=force?given:(baseRow===undefined?cached:(given||cached)); // displayed base for other writers
      // While the canvas is busy it does not hydrate after each save. Only
      // advance a stale displayed baseline over this writer's own acknowledged
      // snapshot, never over an independently changed remote/tab document.
      var own=ownAcknowledged.get(id);
      if(!force&&own&&own.board&&(!base||(own.revision||0)>(base.revision||0)))base=own;
      if(!force&&same((prior||base)?.board??null,board))return;
      // The queued snapshot and comparison baseline must not alias mutable
      // live scene objects while IndexedDB commits asynchronously.
      function detach(v){return v==null?null:(typeof structuredClone==="function"?structuredClone(v):JSON.parse(JSON.stringify(v)));}
      var row={key:key,id:id,board:detach(board),base:prior?prior.base:remoteRev(base),before:detach(prior?prior.before:
        (force&&dirty(base)?base.remoteBefore||null:base?.board||null)),op:crypto.randomUUID()};
      outbox.set(key,row);
      pending=pending.catch(function(){}).then(function(){return put(row);});
      pending.catch(function(){status("Local board save failed. Keep this tab open or export your work.");});
      schedule(350);
    }
    async function cacheBoard(id,data) {
      var database=await db();if(!valid())throw new Error("Account changed");
      var row=await new Promise(function(resolve,reject){
        var tx=database.transaction("records","readwrite"),st=tx.objectStore("records"),req=st.get([uid,"board:"+id]),out;
        req.onsuccess=function(){
          var known=req.result;
          if(known&&remoteRev(known)>data.revision){out=known;return;}
          if(deadRow(known)&&dirty(known)&&data.board!==null){out=Object.assign({},known,{revision:known.revision+1,remoteRevision:data.revision,remoteBefore:data.board});st.put(out);return;}
          out={uid:uid,key:"board:"+id,id:id,board:data.board,revision:(known?.revision||0)+1,
            remoteRevision:data.revision,dirty:false,tombstone:data.board===null&&data.revision>0};
          st.put(out);
        };
        tx.oncomplete=function(){resolve(out);};tx.onabort=function(){reject(tx.error||new Error("Board cache write failed"));};
      });
      if(valid()&&row)cache.set(id,row);
      // Return the actual fetched remote, not a dirty local tombstone retained
      // in the cache; a conflicting local delete must still reach the server.
      return {board:data.board,remoteRevision:data.revision,tombstone:data.board===null&&data.revision>0,revision:row?.revision||0};
    }
    // IndexedDB transaction commits local value/tombstone and removes that
    // exact outbox op together. A reload/tab race cannot revert to old cache.
    async function settleLocal(row){
      var database=await db();if(!valid())throw new Error("Account changed");
      var result=await new Promise(function(resolve,reject){
        var tx=database.transaction("records","readwrite"),st=tx.objectStore("records"),check=st.get([uid,row.key]),out=null;
        check.onsuccess=function(){
          if(check.result?.op!==row.op||!valid())return;
          var q=st.get([uid,"board:"+row.id]);
          q.onsuccess=function(){
            if(!valid())return;var known=q.result;
            if(row.board&&deadRow(known)){st.delete([uid,row.key]);out=known;return;}
            var doc=row.board;
            if(doc&&known?.board&&!same(row.before,known.board)){
              var m=mergeBoard(row.before,doc,known.board);
              if(m.conflict){
                var copy=Object.assign({},doc,{id:"b-"+crypto.randomUUID(),t:(doc.t||"Board").slice(0,43)+" (conflict copy)",rn:1,u:Date.now()});
                st.put({uid:uid,key:"board:"+copy.id,id:copy.id,board:copy,revision:1,remoteRevision:0,dirty:true,tombstone:false});
                doc=known.board;
              } else doc=m.board;
            }
            out={uid:uid,key:"board:"+row.id,id:row.id,board:doc,revision:(known?.revision||0)+1,
              remoteRevision:remoteRev(known),remoteBefore:dirty(known)?known?.remoteBefore||null:known?.board||null,dirty:true,tombstone:doc===null};
            st.put(out);st.delete([uid,row.key]);
          };
        };
        tx.oncomplete=function(){resolve(out);};tx.onabort=function(){reject(tx.error||new Error("Local board save failed"));};
      });
      if(result&&valid()){
        cache.set(row.id,result);
        if(same(result.board,row.board))ownAcknowledged.set(row.id,result);
        var newer=outbox.get(row.key);
        if(newer===row)outbox.delete(row.key);
        else if(newer&&same(result.board,row.board)&&same(newer.before,row.before)){
          await pending;
          if(outbox.get(row.key)===newer)
            await settle(newer,Object.assign({},newer,{before:row.board,base:remoteRev(result),op:crypto.randomUUID()}));
        }
      }
    }
    async function push(row) {
      var query = "?id=" + encodeURIComponent(row.id);
      var r = await api(query, { base: row.base, op: row.op, board: row.board });
      if (!valid()) return;
      if (r.headers && r.headers.get && r.headers.get("x-assist-boards-mode") === "local-only") {
        cloudUnavailable=true;
        if(outbox.get(row.key)===row)await settleLocal(row);
        status("Cloud backup unavailable; saved locally on this device");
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
        if(!newer.board){
          if(!remote.board){await settle(newer,null);return;}
          // User requested delete; stale remote content must not resurrect it.
          await settle(newer,Object.assign({},newer,{board:null,before:remote.board,base:remoteRev(remote),op:crypto.randomUUID()}));return;
        }
        if(!remote.board&&remote.tombstone){
          // Preserve a genuine conflicting edit in a separate document, never
          // re-create the tombstoned original id.
          if(!same(newer.board,newer.before)){
            var recovery=Object.assign({},newer.board,{id:"b-"+crypto.randomUUID(),t:(newer.board.t||"Board").slice(0,40)+" (recovered edit)",rn:1,u:Date.now()});
            stage(recovery.id,recovery,null,true);await pending;
          }
          await settle(newer,null);state="Deleted board stayed deleted";return;
        }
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
            base: remoteRev(remote), op: crypto.randomUUID() });
          await settle(newer, replacement);
          return;
        }
        await settle(newer, null);
        return;
      }
      if(r.status===413){
        // Permanent per-chat failure: keep pending durable but never spin.
        var current=outbox.get(row.key);
        if(current===row)await settle(row,Object.assign({},row,{blocked:true}));
        throw new Error("Board backup quota reached; pending work stays on this device. Export or edit to retry.");
      }
      if(r.status===429)throw new Error("Cloud backup rate limited; retrying later.");
      if (!r.ok) throw new Error("Board sync failed. Your pending work stays on this device.");
      var acknowledged = await r.json();
      await cacheBoard(row.id, { board: row.board, revision: acknowledged.revision });
      var ack=cache.get(row.id);
      if(ack&&same(ack.board,row.board)&&remoteRev(ack)===acknowledged.revision)ownAcknowledged.set(row.id,ack);
      newer = outbox.get(row.key);
      if (newer === row) await settle(row, null);
      else if (newer && newer.base === row.base) {
        var rebased = Object.assign({}, newer, { base: acknowledged.revision, before: row.board, op:crypto.randomUUID() });
        await settle(newer, rebased);
      }
    }
    function refresh(){
      if(busy||!valid())return busy;
      busy=(async function(){
        await pending;
        var rows=await transaction("readonly",function(store){return store.index("owner").getAll(uid);},valid),persisted=new Set();
        rows.forEach(function(row){
          if(row.key.startsWith("pending:")){persisted.add(row.key);if(!row.key.startsWith("pending:"+instance+":"))outbox.set(row.key,row);}
          else if(row.key.startsWith("board:")&&(cache.get(row.id)?.revision||0)<row.revision)cache.set(row.id,row);
        });
        outbox.forEach(function(row,key){if(!persisted.has(key)&&!key.startsWith("pending:"+instance+":"))outbox.delete(key);});
        if(!cloudEnabled()||cloudUnavailable){
          for(var row of Array.from(outbox.values()))if(outbox.get(row.key)===row&&valid())await settleLocal(row);
          status(cloudUnavailable?"Cloud backup unavailable; saved locally on this device":"Saved locally on this device");return;
        }
        if(Date.now()<retryAt){schedule(retryAt-Date.now());return;}
        // Migration only after opt-in. Local revisions never stand in for
        // server revisions; include local tombstones in migration.
        var ids=new Set(Array.from(outbox.values()).map(function(r){return r.id;}));
        cache.forEach(function(row,id){if(dirty(row)&&!ids.has(id))stage(id,row.board,row,true);});
        await pending;
        var hadError=false,pendingError="";
        for(var row of Array.from(outbox.values())){
          if(row.blocked||outbox.get(row.key)!==row||!valid())continue;
          try{if(cloudUnavailable||!cloudEnabled())await settleLocal(row);else await push(row);}
          catch(err){hadError=true;pendingError=err.message;}
        }
        if(cloudUnavailable||!cloudEnabled()){status("Saved locally on this device");return;}
        if(hadError){retryAt=Date.now()+retryDelay;retryDelay=Math.min(120000,retryDelay*2);status(pendingError);return;}
        var next=null,visited=new Set();
        do{
          var r=await api(next?"?after="+encodeURIComponent(next):"");
          if(r.status===404||(r.headers&&r.headers.get&&r.headers.get("x-assist-boards-mode")==="local-only")){
            cloudUnavailable=true;status("Cloud backup unavailable; saved locally on this device");return;
          }
          if(!r.ok)throw new Error("Could not refresh server boards");
          var page=await r.json();
          for(var meta of page.boards||[]){
            if(remoteRev(cache.get(meta.id))>=meta.revision)continue;
            var data={revision:meta.revision,board:null};
            if(!meta.deleted){var document=await api("?id="+encodeURIComponent(meta.id));if(!document.ok)throw new Error("Could not refresh board");data=await document.json();}
            await cacheBoard(meta.id,data);
          }
          next=page.next;if(next&&visited.has(next))throw new Error("Invalid backup cursor");if(next)visited.add(next);
        }while(next&&valid());
        retryDelay=5000;retryAt=0;
        status(outbox.size?"Cloud backup changes pending":/conflict copy|deleted board/i.test(state)?state:"Chats backed up on server");
      })().catch(function(err){retryAt=Date.now()+retryDelay;retryDelay=Math.min(120000,retryDelay*2);status(navigator.onLine?err.message:"Offline. Board changes stay on this device.");})
      .finally(function(){busy=null;if(valid()&&Array.from(outbox.values()).some(function(r){return !r.blocked;}))schedule(cloudEnabled()?Math.max(1000,retryAt-Date.now()):350);});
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
      preferences: function () { return preferences; }, setPreferences: setPreferences, cloudEnabled:cloudEnabled, enableCloud:enableCloud, baseline: function (id) { return cache.get(id) || null; },
      isOwnAcknowledged:function(id){var own=ownAcknowledged.get(id),current=cache.get(id);return !!own&&!!current&&same(own.board,current.board)&&own.revision===current.revision;},
      hasPending:function(id){return Array.from(outbox.values()).some(function(r){return r.id===id;});},
      flush: function () { return pending; }, status: function () { return state; } };
  }
  window.SLBoardStore = { open: open, _test: { mergeBoard: mergeBoard, legacyOwner: legacyOwner } };
})();
