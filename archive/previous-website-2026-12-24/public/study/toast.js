// Pop-up messages that slide in from the left: SLToast("text", "ok" | "err"). Used by the login page and the app.
(function () {
  "use strict";
  function box() {
    var b = document.getElementById("toasts");
    if (!b) { b = document.createElement("div"); b.id = "toasts"; b.className = "toasts"; document.body.appendChild(b); }
    return b;
  }
  window.SLToast = function (msg, kind) {
    var el = document.createElement("div"), err = kind === "err";
    el.className = "toast " + (err ? "toast--err" : "toast--ok");
    el.setAttribute("role", err ? "alert" : "status");
    el.innerHTML = '<span class="toast__ico" aria-hidden="true">' + (err ? "!" : "\u2713") + '</span><span class="toast__msg"></span><button type="button" class="toast__x" aria-label="Close">\u00d7</button>';
    el.querySelector(".toast__msg").textContent = msg;
    box().appendChild(el);
    var gone = false, hide = function () { if (gone) return; gone = true; el.classList.remove("is-in"); setTimeout(function () { el.remove(); }, 350); };
    el.querySelector(".toast__x").onclick = hide;
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add("is-in"); }); });
    setTimeout(hide, err ? 6000 : 4000);
  };
})();
