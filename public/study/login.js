// Login page: email, username or mobile number + password. "Remember me" keeps the session for 30 days and
// remembers what you typed in the first field (studylab:loginId); the browser's password manager saves the password.
(function () {
  "use strict";
  var form = document.getElementById("loginForm"), id = document.getElementById("loginId"), pw = document.getElementById("loginPw");
  var eye = document.getElementById("eyeBtn"), rem = document.getElementById("remember"), btn = document.getElementById("loginBtn");
  var next = (/[?&]next=(#\/[^&]*)/.exec(location.search) || [])[1];
  function go() { location.replace("./" + (next ? decodeURIComponent(next) : "")); }

  try { var saved = JSON.parse(localStorage.getItem("studylab:loginId")); if (saved) { id.value = saved; rem.checked = true; } } catch (e) {}
  (saved ? pw : id).focus();
  SLSync.api("me").then(function (r) {
    if (r.user && r.gate) go();
    else if (r.access) SLToast(r.access, "err"); // outside the access dates the admin set
    else if (/[?&]ended=1/.test(location.search)) SLToast("Your access has ended. Ask your admin to extend it.", "err");
  });


  [id, pw].forEach(function (el) { el.addEventListener("input", function () { el.removeAttribute("aria-invalid"); }); });

  // Show/hide password
  eye.addEventListener("click", function () {
    var shown = pw.type === "text";
    pw.type = shown ? "password" : "text";
    eye.setAttribute("aria-label", shown ? "Show password" : "Hide password");
    eye.setAttribute("aria-pressed", shown ? "false" : "true");
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var v = id.value.trim();
    if (!v) { id.setAttribute("aria-invalid", "true"); id.focus(); SLToast("Enter your email, username or mobile number.", "err"); return; }
    if (!pw.value) { pw.setAttribute("aria-invalid", "true"); pw.focus(); SLToast("Enter your password.", "err"); return; }
    btn.disabled = true; btn.textContent = "Logging in\u2026";
    SLSync.api("login", "POST", { id: v, password: pw.value, remember: rem.checked }).then(function (r) {
      if (r.status !== 200 || !r.user) {
        btn.disabled = false; btn.textContent = "Log in";
        if (r.status === 401) { id.setAttribute("aria-invalid", "true"); pw.setAttribute("aria-invalid", "true"); pw.focus(); pw.select(); }
        SLToast(r.error || "Login failed. Try again.", "err");
        return;
      }
      if (rem.checked) localStorage.setItem("studylab:loginId", JSON.stringify(v)); else localStorage.removeItem("studylab:loginId");
      SLToast("Welcome, " + r.user.name + "! You are logged in.", "ok");
      btn.textContent = "Loading your progress\u2026";
      SLSync.adopt(r.user).then(function () { setTimeout(go, 900); }, function () { setTimeout(go, 900); });
    });
  });
})();
