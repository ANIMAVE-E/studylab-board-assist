/* Study Lab: shared helpers. Loaded before every other app script; everything else reads them from SL.core.
   Change a helper here and every screen uses the new version. */
(function () {
  "use strict";
  window.SL = window.SL || {};
  // saved settings: every key is "studylab:<name>" and stored as JSON; a broken or missing value returns the default
  var LS = {
    get: function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  // Admin "view as user" (admin panel): this tab shows another user's progress read-only. Their progress lives in this
  // tab's sessionStorage ("studylab-viewas"); reads come from it, writes stay in memory and are never saved or synced.
  // Device settings (theme, layout ...) still use this browser's own values.
  var VIEW = null, DEVICE = { "studylab:theme": 1, "studylab:amoled": 1, "studylab:motion": 1, "studylab:layout": 1, "studylab:labLayout": 1, "studylab:labxLayout": 1, "studylab:routineTimer": 1, "studylab:ideLayout": 1, "studylab:ideTimer": 1 };
  try { VIEW = JSON.parse(sessionStorage.getItem("studylab-viewas")); } catch (e) {}
  if (VIEW && VIEW.data) {
    var real = LS;
    LS = {
      get: function (k, d) { if (DEVICE[k]) return real.get(k, d); try { var v = k in VIEW.data ? JSON.parse(VIEW.data[k]) : null; return v == null ? d : v; } catch (e) { return d; } },
      set: function (k, v) { if (DEVICE[k]) real.set(k, v); else VIEW.data[k] = JSON.stringify(v); }
    };
    SL.viewAs = { id: VIEW.id, name: VIEW.name, username: VIEW.username };
  }
  // escape any text before it goes into HTML
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  // icon from the sprite in index.html (follows currentColor)
  function ico(name) { return '<svg class="ico" aria-hidden="true" focusable="false"><use href="#i-' + name + '"></use></svg>'; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  // progress bar markup; width is set inline so it works without any script after render
  function bar(d, t, label) {
    var pct = t ? Math.round(d / t * 100) : 0;
    return '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + t + '" aria-valuenow="' + d + '"' + (label ? ' aria-label="' + esc(label) + '"' : "") + '><span style="width:' + pct + '%"></span></div>';
  }
  function slugify(s) { return String(s).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }
  SL.core = { LS: LS, esc: esc, ico: ico, el: el, bar: bar, slugify: slugify };
})();
