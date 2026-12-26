// Shared tutor transport and tool loop. Callers supply their own tool handlers and presentation.
(function (SL) {
  "use strict";
  function request(body, signal) {
    var owner = window.SLSync && SLSync.capture();
    var headers = { "content-type": "application/json" };
    if (owner?.id != null) headers["x-assist-owner"] = String(owner.id);
    return fetch("/api/tutor", {
      method: "POST", credentials: "same-origin", headers: headers,
      body: JSON.stringify(body), signal: signal
    });
  }

  // <lesson>...</lesson> leak guard (mirrors tutor.mjs): angle-lesson blocks are
  // hidden spec, never user text. Whole-text strip for JSON/done text, and a
  // stateful stripper for streamed chunks that holds back a partial tag split
  // across chunks so no fragment of it can reach onText/partial rendering.
  function stripLessonTags(text) {
    var src = String(text == null ? "" : text);
    if (!/<\s*\/?\s*lesson\b/i.test(src)) return src;
    var fences = [];
    var out = src.replace(/```[^\n]*\n[\s\S]*?(?:```|$)/g, function (m) {
      fences.push(m); return "\u0002" + (fences.length - 1) + "\u0002";
    });
    out = out.replace(/<\s*lesson\b[^>]*\/\s*>/gi, "");
    out = out.replace(/<\s*lesson\b[^>]*>[\s\S]*?<\s*\/\s*lesson\s*>/gi, "");
    out = out.replace(/<\s*lesson\b[^>]*>[\s\S]*$/i, "");
    out = out.replace(/<\s*\/?\s*lesson\b[^>]*>?/gi, "");
    out = out.replace(/\u0002(\d+)\u0002/g, function (m, n) {
      return fences[Number(n)] != null ? fences[Number(n)] : "";
    });
    return out.replace(/\n{3,}/g, "\n\n");
  }
  function lessonStripper() {
    var buf = "", inside = false;
    function partialTail(t) {
      var low = t.toLowerCase();
      for (var n = Math.min(t.length, 512); n > 0; n--) {
        var tail = low.slice(-n);
        if (/^<\s*\/?\s*(l(e(s(s(o(n(\s[^>]*)?)?)?)?)?)?)?$/.test(tail) && tail.indexOf(">") < 0) return n;
        if (/^<\s*lesson\b[^>]*$/.test(tail) || /^<\s*\/\s*lesson\s*$/.test(tail)) return n;
      }
      return 0;
    }
    function drain(final) {
      var out = "";
      for (;;) {
        if (inside) {
          var end = /<\s*\/\s*lesson\s*>/i.exec(buf);
          if (end) { buf = buf.slice(end.index + end[0].length); inside = false; continue; }
          if (final) { buf = ""; return out; }
          var holdIn = partialTail(buf);
          buf = holdIn ? buf.slice(-holdIn) : "";
          return out;
        }
        var open = /<\s*lesson\b[^>]*>/i.exec(buf);
        var stray = /<\s*\/\s*lesson\s*>/i.exec(buf);
        if (stray && (!open || stray.index < open.index)) {
          out += buf.slice(0, stray.index); buf = buf.slice(stray.index + stray[0].length); continue;
        }
        if (open) {
          out += buf.slice(0, open.index);
          var selfClose = /\/\s*>$/.test(open[0]);
          buf = buf.slice(open.index + open[0].length);
          if (!selfClose) inside = true;
          continue;
        }
        if (final) { out += buf.replace(/<\s*\/?\s*lesson\b[^>]*>?$/i, ""); buf = ""; return out; }
        var hold = partialTail(buf);
        out += hold ? buf.slice(0, -hold) : buf;
        buf = hold ? buf.slice(-hold) : "";
        return out;
      }
    }
    return {
      feed: function (chunk) { buf += String(chunk == null ? "" : chunk); return drain(false); },
      flush: function () { return drain(true); }
    };
  }

  // Raw lesson-spec leaks (live fault: `Step [Recap]{...} objectives ]]`): a model
  // sometimes echoes the hidden chapter spec - a bracketed label plus a JSON object,
  // an [[agenda: {...}]] tag, a bare {"objectives":[...]} object, or the orphan tail
  // `objectives ]]`. None of it is teaching text. scrubLeaks removes those shapes
  // (whole, incl. an unclosed one still streaming) from render/history/stream text;
  // fenced code and `inline code` keep theirs (examples). Duplicate consecutive
  // lines/paragraphs (the same caption printed twice) are trimmed here too.
  var LEAK_HINT = /\[(?:recap|objectives?|agenda|plan|lesson)\][ \t]*\{|\[\[\s*(?:agenda|lesson|board|quiz|page)\b|<\s*\/?\s*(?:page|page_controls)\b|objectives?[ \t]*\]\]|^\s*\{\s*"(?:objectives|agenda|chapters?|topic|items|chapter|phase)"\s*:|^\s*(?:step\s+(?:\d+\s*(?:\/|of)\s*\d+\s*)?[:.\-]?\s*)?\[(?:recap|objectives?|agenda)\]\s*$|^\s*[\[(]?\s*(?:retrying|retry\s+attempt|stream\s+interrupted|connection\s+interrupted|interrupted\b|let me\s+(?:retry|try again)\b)/im;
  function normText(t) { return String(t == null ? "" : t).toLowerCase().replace(/[*_`#>]/g, " ").replace(/[^a-z0-9]+/g, " ").trim(); }
  function scanBalanced(src, at, open, close) { // index just past the matching close, strings respected; -1 = still streaming
    var depth = 0, inStr = false, esc = false;
    for (var i = at; i < src.length; i++) {
      var c = src[i];
      if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === open) depth++;
      else if (c === close) { depth--; if (!depth) return i + 1; }
    }
    return -1;
  }
  // Page-tag + retry-noise scrub (fix-long5, mirrors tutor.mjs): [[page: ...]],
  // <page>...</page> context echoes and raw retry/interrupted chatter never
  // reach the learner; teaching about idempotent retries survives.
  function scrubNoiseSeg(seg) {
    return String(seg)
      .replace(/<+\s*(?:page|page_controls|selection|site_map|learner_profile|earlier_chat|course_lesson)\b[^>]*>+[\s\S]*?<+\s*\/\s*(?:page|page_controls|selection|site_map|learner_profile|earlier_chat|course_lesson)\s*>+/gi, "")
      .replace(/\[\[\s*\/?\s*(?:page|agenda|quiz)\b[^\]\n]*(?:\]\]|\](?!\]))/gi, "")
      .replace(/<+\s*\/?\s*(?:page|page_controls|selection|site_map|learner_profile|learner_prefs|earlier_chat|course_lesson)\b[^>]*>+/gi, "")
      .split("\n").map(function (line) {
        if (/^\s*(?:[-*+]\s*)?[\[(]?\s*(?:retrying|re-?trying|retry\s+attempt|attempt\s+\d+(?:\s*(?:of|\/)\s*\d+)?|stream\s+(?:was\s+)?interrupted|connection\s+(?:was\s+)?interrupted|interrupted|resuming|reconnecting|continuing\s+after\s+(?:an?\s+)?interruption)\b[^\n]*$/i.test(line)) return "";
        return line
          .replace(/\s*[\[(]\s*(?:retrying|stream\s+interrupted|connection\s+interrupted|interrupted|attempt\s+\d+(?:\s*(?:of|\/)\s*\d+)?)[^\])\n]*[\])]/gi, "")
          .replace(/(^|[.!?]\s+)(?:sorry[, ]+)?(?:that|the\s+(?:reply|stream|connection))\s+was\s+interrupted[^.!?\n]*[.!?]?\s*/gi, "$1")
          .replace(/(^|[.!?]\s+)let me\s+(?:retry|try again)\b[^.!?\n]*[.!?]?\s*/gi, "$1")
          .replace(/(^|[.!?]\s+)retrying\b[^.!?\n]*[.!?]?\s*/gi, "$1");
      }).join("\n");
  }
  function scrubSegment(seg) { // one non-code segment
    seg = scrubNoiseSeg(seg);
    var out = "", i = 0;
    while (i < seg.length) {
      var rest = seg.slice(i), lineStart = i === 0 || seg[i - 1] === "\n";
      var m = (lineStart && /^[ \t]*(?:\*\*)?step[ \t]+(?:\d+[ \t]*(?:\/|of)[ \t]*\d+[ \t]*)?[:.\-]?[ \t]*\[(?:recap|objectives?|agenda|plan|lesson|chapter[^\]\n]{0,80})\][ \t]*\{/i.exec(rest))
        || /^\[(?:recap|objectives?|agenda|plan|lesson)\][ \t]*\{/i.exec(rest)
        || /^\[\[\s*(?:agenda|lesson|board|quiz)\s*:\s*\{/i.exec(rest);
      if (!m && lineStart) { // a bare spec object alone on its line(s)
        var bare = /^[ \t]*\{/.exec(rest);
        if (bare) {
          var endB = scanBalanced(rest, bare[0].length - 1, "{", "}");
          var bodyB = endB > 0 ? rest.slice(0, endB) : rest;
          var specKeys = (bodyB.match(/"(?:objectives|agenda|chapters?|phase|topic|items|chapter)"\s*:/g) || []).length;
          if (specKeys >= 2 || /"(?:objectives|agenda|chapters?)"\s*:/.test(bodyB)) m = bare;
        }
      }
      if (m) {
        var braceAt = m[0].length - 1, end = scanBalanced(rest, braceAt, "{", "}");
        if (end < 0) return out; // unclosed leak still streaming: hold it all back
        var tail = /^[ \t]*(?:objectives?[ \t]*)?\]\]/.exec(rest.slice(end));
        i += end + (tail ? tail[0].length : 0);
        continue;
      }
      out += seg[i]; i++;
    }
    out = out.replace(/^[ \t]*(?:\}[ \t]*)?(?:objectives?[ \t]*)?\]\][ \t]*$/gim, ""); // orphan tail alone
    out = out.replace(/[ \t]+objectives?[ \t]*\]\][ \t]*$/gim, ""); // orphan tail after real words
    out = out.replace(/^[ \t]*(?:\*\*)?step[ \t]+(?:\d+[ \t]*(?:\/|of)[ \t]*\d+[ \t]*)?[:.\-]?[ \t]*\[(recap|objectives?|agenda)\][ \t]*$/gim, "$1"); // label alone = a heading
    out = out.replace(/^[ \t]*\[(recap|objectives?|agenda)\][ \t]*$/gim, "$1");
    // a leak label still being typed at the very end of a stream: hold it back
    out = out.replace(/(?:^|\n)[ \t]*(?:\*\*)?step[ \t]+(?:\d+[ \t]*(?:\/|of)[ \t]*\d+[ \t]*)?[:.\-]?[ \t]*\[[a-z]*$/i, "");
    return out;
  }

  // Markdown/LaTeX scrub (fix-long3 C, mirrors board): teaching text must
  // never show raw **, $$, \frac etc. - in chat, saved history or a stream.
  // Code fences and `inline code` keep theirs (examples). LaTeX becomes
  // readable plain text: \frac{a}{b} -> a/b, \times -> x-sign, x^{2} -> x².
  var LATEX_SYM = { times: "\u00d7", cdot: "\u00b7", div: "\u00f7", approx: "\u2248",
    le: "\u2264", leq: "\u2264", ge: "\u2265", geq: "\u2265", neq: "\u2260", ne: "\u2260",
    pm: "\u00b1", infty: "\u221e", rightarrow: "\u2192", leftarrow: "\u2190",
    Rightarrow: "\u21d2", Leftrightarrow: "\u21d4", to: "\u2192", sum: "\u03a3",
    prod: "\u03a0", int: "\u222b", pi: "\u03c0", theta: "\u03b8", alpha: "\u03b1",
    beta: "\u03b2", gamma: "\u03b3", delta: "\u03b4", Delta: "\u0394", lambda: "\u03bb",
    mu: "\u03bc", sigma: "\u03c3", omega: "\u03c9", Omega: "\u03a9", phi: "\u03c6",
    epsilon: "\u03b5", rho: "\u03c1", tau: "\u03c4", sqrt: "\u221a", log: "log",
    ln: "ln", sin: "sin", cos: "cos", tan: "tan", min: "min", max: "max",
    in: "\u2208", subset: "\u2282", cup: "\u222a", cap: "\u2229", emptyset: "\u2205",
    forall: "\u2200", exists: "\u2203", ldots: "\u2026", cdots: "\u2026", dots: "\u2026",
    degree: "\u00b0", circ: "\u2218", perp: "\u27c2", parallel: "\u2225", angle: "\u2220" };
  var SUPER = { "0": "\u2070", "1": "\u00b9", "2": "\u00b2", "3": "\u00b3", "4": "\u2074",
    "5": "\u2075", "6": "\u2076", "7": "\u2077", "8": "\u2078", "9": "\u2079",
    "+": "\u207a", "-": "\u207b", "=": "\u207c", "(": "\u207d", ")": "\u207e", n: "\u207f", i: "\u2071" };
  var SUB = { "0": "\u2080", "1": "\u2081", "2": "\u2082", "3": "\u2083", "4": "\u2084",
    "5": "\u2085", "6": "\u2086", "7": "\u2087", "8": "\u2088", "9": "\u2089",
    "+": "\u208a", "-": "\u208b", "=": "\u208c", "(": "\u208d", ")": "\u208e",
    a: "\u2090", e: "\u2091", o: "\u2092", x: "\u2093", n: "\u2099", i: "\u1d62" };
  function scriptOf(body, map) {
    var out = "";
    for (var i = 0; i < body.length; i++) { if (!map[body[i]]) return null; out += map[body[i]]; }
    return out;
  }
  function cleanMathSeg(seg) { // one non-code segment: LaTeX + markdown -> plain
    var t = String(seg), hadTex = /\\|\$\$/.test(t);
    t = t.replace(/\\begin\{[a-z*]+\}/gi, "\n").replace(/\\end\{[a-z*]+\}/gi, "\n")
      .replace(/\\\\[ \t]*(?=\n|$)/g, "\n");
    t = t.replace(/\$\$([\s\S]*?)\$\$/g, "$1").replace(/\\\[([\s\S]*?)\\\]/g, "$1")
      .replace(/\\\(([\s\S]*?)\\\)/g, "$1")
      .replace(/(^|[^\\$])\$([^$\n]+?)\$(?!\$)/g, function (m, pre, body) {
        return /[\\^_=<>]/.test(body) || !/\s/.test(body.trim()) ? pre + body : m; // $5 and $10 is money, not math
      })
      .replace(/\$\$/g, "").replace(/\$$/, ""); // unclosed $$ / trailing $ still streaming
    t = t.replace(/\\(?:d?frac|sqrt)\s*(?:\{[^{}]*\})?\s*$/, ""); // half-typed, still streaming
    for (var pass = 0; pass < 4; pass++) { // nested \frac / \sqrt, innermost first
      var before = t;
      t = t.replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, function (m, a, b) {
        a = a.trim(); b = b.trim();
        return (/[\s+\-*/=<>]/.test(a) ? "(" + a + ")" : a) + "/" +
               (/[\s+\-*/=<>]/.test(b) ? "(" + b + ")" : b);
      }).replace(/\\sqrt\s*(?:\[([^\]]*)\])?\s*\{([^{}]*)\}/g, function (m, n, a) {
        return "\u221a(" + a.trim() + ")" + (n ? " [root " + n.trim() + "]" : "");
      }).replace(/\\(?:text|mathrm|mathbf|mathit|operatorname|textbf|textit|boxed|overline|underline)\s*\{([^{}]*)\}/g, "$1");
      if (t === before) break;
    }
    t = t.replace(/\\(?:left|right|big|Big|bigg|Bigg|displaystyle|limits)\b/g, "")
      .replace(/\\[,;:!]/g, " ").replace(/\\(?:quad|qquad|hspace\{[^{}]*\}|vspace\{[^{}]*\})/g, " ")
      .replace(/\\([%$_#&{}])/g, "$1")
      .replace(/\\([A-Za-z]+)/g, function (m, name) {
        return LATEX_SYM[name] != null ? LATEX_SYM[name] : name; // \unknown -> unknown, no backslash
      })
      .replace(/\^\{([^{}]{1,12})\}/g, function (m, b) { var v = scriptOf(b.trim(), SUPER); return v == null ? "^(" + b.trim() + ")" : v; })
      .replace(/_\{([^{}]{1,12})\}/g, function (m, b) { var v = scriptOf(b.trim(), SUB); return v == null ? "_(" + b.trim() + ")" : v; })
      .replace(/\^([0-9n+\-])/g, function (m, b) { return SUPER[b] || m; })
      .replace(/_([0-9])/g, function (m, b) { return SUB[b] || m; })
      .replace(hadTex ? /[{}]/g : /(?!)/g, ""); // leftover TeX grouping braces (only where TeX was)
    // markdown -> plain (the renderer, when present, still gets clean lines)
    t = t.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]+)\]\((?:https?:|#|\/)[^)\s]*\)/g, "$1")
      .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, "")
      .replace(/^[ \t]*>[ \t]?/gm, "")
      .replace(/^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$/gm, "")
      .replace(/^[ \t]*\|?[ \t:|-]*-{3,}[ \t:|-]*\|?[ \t]*$/gm, "") // table rule row
      .replace(/\*\*([^*]+)\*\*/g, "$1").replace(/__([^_]+)__/g, "$1")
      .replace(/~~([^~]+)~~/g, "$1")
      .replace(/(^|[\s(])\*([^*\n]+?)\*(?=[\s).,;:!?]|$)/g, "$1$2")
      .replace(/(^|[\s(])_([^_\n]+?)_(?=[\s).,;:!?]|$)/g, "$1$2")
      .replace(/\*\*/g, ""); // unbalanced ** still streaming / in old chats
    return t;
  }
  function cleanText(text) { // fence + inline-code aware, like scrubLeaks
    var src = String(text == null ? "" : text);
    if (!/[*$\\#~]|\]\(/.test(src)) return src;
    return src.split(/(```[^\n]*\n[\s\S]*?(?:```|$)|~~~[^\n]*\n[\s\S]*?(?:~~~|$))/g)
      .map(function (part, k) {
        if (k % 2) return part;
        return part.split(/(`[^`\n]*`)/g).map(function (seg, j) {
          return j % 2 ? seg : cleanMathSeg(seg);
        }).join("");
      }).join("");
  }

  function scrubLeaks(text) {
    var src = String(text == null ? "" : text);
    if (!LEAK_HINT.test(src) && !/\]\][ \t]*$/m.test(src)) return dedupeText(cleanText(src));
    var parts = src.split(/(```[^\n]*\n[\s\S]*?(?:```|$)|~~~[^\n]*\n[\s\S]*?(?:~~~|$))/g);
    var out = parts.map(function (part, k) {
      if (k % 2) return part; // a code fence: examples keep theirs
      return part.split(/(`[^`\n]*`)/g).map(function (seg, j) { return j % 2 ? seg : scrubSegment(seg
        .replace(/\[\[\s*lesson\s*\]\][\s\S]*?(?:\[\[\s*\/\s*lesson\s*\]\]|$)/gi, "") // hidden lesson spec block, whole
        .replace(/\[\[\s*(?:agenda|board|quiz)\s*\]\]/gi, "")); }).join("");
    }).join("");
    return dedupeText(cleanText(out)).replace(/\n{3,}/g, "\n\n").replace(/^\n+/, "").replace(/\n+$/, "");
  }
  function dedupeText(src) { // the same caption/line/paragraph printed twice in a row: keep the first
    var seenStep = {}, prevLine = "", lines = String(src).split("\n").filter(function (line) {
      if (/^\s*```/.test(line)) { prevLine = ""; return true; }
      var sm = /^\s*(?:\*\*)?step\s+(\d+)\s*(?:\/|of)\s*(\d+)(?:\*\*)?\s*[:.\-]?\s*$/i.exec(line);
      if (sm) { var key = sm[1] + "/" + sm[2]; if (seenStep[key]) return false; seenStep[key] = 1; }
      var n = normText(line);
      if (n.length >= 16 && n === prevLine) return false;
      if (n) prevLine = n;
      return true;
    });
    var prevPara = "";
    return lines.join("\n").split(/\n{2,}/).filter(function (para) {
      if (/^\s*```/.test(para)) { prevPara = ""; return true; }
      var n = normText(para);
      if (n.length >= 24 && n === prevPara) return false;
      if (n) prevPara = n;
      return true;
    }).join("\n\n");
  }
  // Deterministic auto-retry for a stalled chapter (no jitter: same delays every
  // time, so behaviour is predictable and testable). Only transient faults retry:
  // a dropped/incomplete stream, a busy or timed-out model, no connection. Quota,
  // login, scope, credits and not-configured never retry - they need a human.
  var RETRY_DELAYS = [2000, 5000, 12000, 30000];
  function isRetryable(j) {
    if (!j) return true;
    if (j.error === "credits" || j.error === "not-configured" || j.error === "assist_scope") return false;
    if (/credits?|quota|rate limit|log ?in|sign ?in|unauthori[sz]ed|not configured/i.test(String(j.error || "")) && !j.incomplete) return false;
    if (/GEMINI_API_KEY|api[_ ]?key (is )?(missing|invalid|not)/i.test(String(j.error || j.detail || ""))) return false;
    return !!j.incomplete || j.detail === "TimeoutError" || j.error === "unavailable" ||
      [0, 502, 503, 504].indexOf(j._status) >= 0;
  }

  // One POST to /api/tutor. The reply is JSON as before, unless the server streams it
  // (content-type text/event-stream: event: text / done / error, each data: a JSON value);
  // then onText(partial) is called as the answer grows and the promise still resolves to
  // { _status, text } with the full text, so callers and the tool loop do not change.
  // A stream that errors or stops early resolves to a 502, which the caller's fail() shows.
  // The partial text always rides along ({ partial }) so a caller with something
  // usable in it (the board's [[draw]]) can salvage it instead of discarding a
  // valid answer that merely lost its ending. Reader/network failures mid-stream
  // resolve the same way; only a caller abort still rejects (AbortError).
  var FIRST_MS = 180000, STREAM_IDLE_MS = 90000; // a silent stream is a stall, not a wait: fail it so the caller can auto-resume
  function json(body, signal, headers, onText, onProgress) {
    var ctl = window.AbortController ? new AbortController() : null, timedOut = false, timer = null;
    function arm(ms) { if (!ctl || typeof setTimeout !== "function") return; disarm(); timer = setTimeout(function () { timedOut = true; try { ctl.abort(); } catch (e) { /* done */ } }, ms); }
    function disarm() { if (timer != null && typeof clearTimeout === "function") clearTimeout(timer); timer = null; }
    if (signal && ctl) {
      if (signal.aborted) { try { ctl.abort(); } catch (e) { /* done */ } }
      else if (signal.addEventListener) signal.addEventListener("abort", function () { try { ctl.abort(); } catch (e) { /* done */ } }, { once: true });
    }
    arm(FIRST_MS);
    return request(body, ctl ? ctl.signal : signal).then(function (r) {
      if (headers) headers(r.headers);
      var type = r.headers && r.headers.get ? String(r.headers.get("content-type") || "") : "";
      if (type.indexOf("text/event-stream") < 0) {
        arm(STREAM_IDLE_MS);
        return r.json().catch(function () { return {}; }).then(function (j) {
          disarm();
          if (timedOut && !(signal && signal.aborted)) return { _status: 502, incomplete: true, error: "The answer stopped before the end. Try again.", partial: "" };
          if (j && typeof j.text === "string") j.text = scrubLeaks(stripLessonTags(j.text));
          j._status = r.status; return j;
        });
      }
      arm(STREAM_IDLE_MS);
      return stream(r, ctl ? ctl.signal : signal, onText, function (progress) {
          arm(STREAM_IDLE_MS);
          if (progress && onProgress) onProgress(progress);
        },
        function () { return timedOut && !(signal && signal.aborted); }, body && body.teacherLoop === true)
        .then(function (j) { disarm(); return j; }, function (e) { disarm(); throw e; });
    }, function (err) {
      disarm();
      if (timedOut && !(signal && signal.aborted))
        return { _status: 502, incomplete: true, error: "The answer stopped before the end. Try again.", partial: "" };
      throw err;
    });
  }

  function stream(r, signal, onText, onActivity, isTimeout, teacherLoop) {
    var text = "", done = false, failure = null, buf = "", extras = {}, lessonGuard = lessonStripper(), pendingTag = "";
    function errText(v) {
      if (typeof v === "string" && v) return v;
      var e = v && (v.error || v.detail || v.message);
      if (e && typeof e === "object") e = e.message || e.code || "";
      return e ? String(e) : "The answer stopped before the end. Try again.";
    }
    function handle(event, data) {
      if (String(data).trim() === "[DONE]") { done = true; return; }
      var v = data;
      try { v = JSON.parse(data); } catch (e) { /* a plain-text data line: use it as it is */ }
      if (event === "error") { failure = errText(v); return; }
      if (event === "progress") { // safe stage only (model/thinking/validating/repair): never raw text
        if (v && typeof v === "object") extras.progress = v;
        if (onActivity) onActivity(v && typeof v === "object" ? v : { stage: "progress" });
        return;
      }
      if (event === "done") {
        done = true;
        // R2 done-replacement contract: the server may send the enforced full text plus
        // memory/hooks/context extras; the corrected text replaces the streamed partial.
        if (v && typeof v === "object") {
          if (typeof v.text === "string") text = scrubLeaks(stripLessonTags(v.text));
          ["grade", "toolResult", "memory", "hooks", "context", "agenda", "pack", "packs", "slash", "playbook", "modelRouting", "signals", "telemetry", "logicalTurnId", "providerResult", "boardDecision", "teacherSession"].forEach(function (k) {
            if (v[k] != null) extras[k] = v[k];
          });
        } else if (typeof v === "string" && v && v !== "null") text = text || stripLessonTags(v);
        return;
      }
      // "text" is the contract; a bare/message event carrying text (some
      // providers/proxies drop the event name) is still answer text.
      if (event === "text" || event === "message" || !event) {
        var chunk = typeof v === "string" ? v
          : v && typeof v.text === "string" ? v.text
          : v && v.delta && typeof v.delta.text === "string" ? v.delta.text : "";
        chunk = chunk ? lessonGuard.feed(chunk) : "";
        // Hold back a partial internal tag split across chunks ([[pa + ge: x]])
        // so no fragment of it can stream; it is scrubbed once complete.
        chunk = pendingTag + chunk; pendingTag = "";
        var tailTag = /(\[\[[^\]\n]*|<+\s*\/?\s*[A-Za-z_]*)$/.exec(chunk);
        if (tailTag && chunk.indexOf("]]", tailTag.index) < 0) {
          pendingTag = tailTag[1]; chunk = chunk.slice(0, tailTag.index);
        }
        if (chunk) { text += chunk; if (LEAK_HINT.test(text)) text = scrubLeaks(text); if (onText) onText(text); }
      }
      // other events (tool, sources, keep-alive names) are not answer text
    }
    function feed(chunk) { // SSE frames may split anywhere, including inside a line
      buf += chunk;
      var at;
      while ((at = buf.search(/\r?\n\r?\n|\r\r/)) >= 0) {
        var frame = buf.slice(0, at), sep = /^(\r?\n\r?\n|\r\r)/.exec(buf.slice(at))[0];
        buf = buf.slice(at + sep.length);
        var event = "message", data = [];
        frame.split(/\r\n|\r|\n/).forEach(function (line) {
          if (line.indexOf("event:") === 0) event = line.slice(6).trim();
          else if (line.indexOf("data:") === 0) data.push(line.slice(5).replace(/^ /, ""));
          // ":" comment / heartbeat lines and id:/retry: fields are ignored
        });
        if (data.length) handle(event, data.join("\n"));
      }
    }
    function finish() {
      if (buf.trim()) { feed("\n\n"); } // a last frame with no blank line after it
      var tail = lessonGuard.flush(); // held-back non-lesson tail; a partial lesson tag is dropped
      if (tail && done && !failure) text += tail;
      pendingTag = ""; // an incomplete internal tag at EOF is dropped, never shown
      text = scrubLeaks(text); // the partial that rides along is scrubbed: no raw spec leak
      if (failure) return { _status: 502, error: failure, partial: text,
        incomplete: failure === "The answer stopped before the end. Try again." };
      if (!done) return { _status: 502, incomplete: true,
        error: "The answer stopped before the end. Try again.", partial: text };
      var typed = teacherLoop && extras.boardDecision && typeof extras.boardDecision.kind === "string" &&
        extras.boardDecision.turnId && (!extras.toolResult || extras.toolResult.ok !== false) &&
        !(extras.providerResult && (extras.providerResult.complete === false ||
          extras.providerResult.truncated || extras.providerResult.blocked));
      if (!text.trim() && !typed) return { _status: 502, incomplete: true,
        error: "The answer stopped before the end. Try again.", partial: "" }; // done with no words = interrupted, retryable
      return Object.assign({ _status: r.status, text: text }, extras);
    }
    if (!r.body || !r.body.getReader) { // no streaming reader: read it whole, still parse the events
      return r.text().then(function (t) { feed(t); return finish(); },
        function () { failure = failure || "The answer stopped before the end. Try again."; return finish(); });
    }
    var reader = r.body.getReader(), decoder = new TextDecoder();
    function read() {
      return reader.read().then(function (part) {
        if (onActivity) onActivity(); // any chunk (even a heartbeat) proves the stream is alive
        if (signal && signal.aborted && !(isTimeout && isTimeout())) { try { reader.cancel(); } catch (e) { /* already closed */ } var err = new Error("aborted"); err.name = "AbortError"; throw err; }
        if (isTimeout && isTimeout()) { try { reader.cancel(); } catch (e) { /* already closed */ } failure = failure || "The answer stopped before the end. Try again."; return finish(); }
        if (part.done) { feed(decoder.decode()); return finish(); }
        feed(decoder.decode(part.value, { stream: true }));
        if (failure) { try { reader.cancel(); } catch (e) { /* already closed */ } return finish(); }
        return read();
      }, function (err) {
        // The connection dropped mid-stream: keep what arrived. A caller
        // abort is the one rejection callers already handle as Stop.
        if (isTimeout && isTimeout()) { failure = failure || "The answer stopped before the end. Try again."; return finish(); }
        if ((signal && signal.aborted) || (err && err.name === "AbortError")) throw err;
        failure = failure || "The answer stopped before the end. Try again.";
        return finish();
      });
    }
    return read();
  }

  // What of a half-written answer may be shown: tool tags and the actions block are for the
  // site, not the learner, so standalone [[tool ...]] lines (also a half-typed one at the
  // end) and a ```actions fence (closed or not) are left out. Code fences are left alone.
  function partialView(text) {
    var src = scrubLeaks(stripLessonTags(String(text || "")));
    src = src.replace(/\[\[\s*lesson\s*\]\][\s\S]*?(?:\[\[\s*\/\s*lesson\s*\]\]|$)/gi, "");
    src = src.replace(/\[\[\s*\/?\s*l(e(s(s(o(n)?)?)?)?)?\s*$/, ""); // partial [[lesson tag being typed
    src = src.replace(/\[\[\s*\/?\s*p(a(g(e)?)?)?\s*(?::[^\]\n]*)?$/, ""); // partial [[page tag being typed
    src = src.replace(/<+\s*\/?\s*p(a(g(e)?)?)?\s*$/, ""); // partial <page tag being typed
    src = src.replace(/<\s*\/?\s*l(e(s(s(o(n(\s[^>]*)?)?)?)?)?)?$/, ""); // partial <lesson tag being typed
    src = src.replace(/```[ \t]*quiz[^\n]*\n[\s\S]*?(?:```|$)/gi, ""); // structured quiz: answers never stream
    src = src.replace(/^\s*(?:\*\*)?(?:Answer|Correct(?: answer)?|Why|Explanation)\s*:.*$/gim, "");
    var lines = src.split("\n"), out = [], fence = null, fenceMark = "`", fenceLen = 3;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i], open = /^\s*(`{3,}|~{3,})([^\s`~]*)/.exec(line);
      if (fence) {
        if (fence !== "actions") out.push(line);
        if (open && open[1][0] === fenceMark && open[1].length >= fenceLen && !open[2]) fence = null;
        continue;
      }
      if (open) {
        var label = (open[2] || "").toLowerCase();
        fence = label === "actions" ? "actions" : "code"; fenceMark = open[1][0]; fenceLen = open[1].length;
        if (fence !== "actions") out.push(line);
        continue;
      }
      if (/^\s*(?:(?:[-*+]|\d+[.)])\s+)?`?\[\[\s*[A-Za-z][^\]]*\]\]`?\s*$/.test(line)) continue; // a tool tag on its own line
      out.push(line.split(/(`[^`\n]*`)/g).map(function (part, k) { // an inline internal tag mid-sentence, too
        return k % 2 ? part : part.replace(/\[\[\s*(?:web|lesson|board|agenda|quiz|page|look|recall|search|read|my|admin|open|mark|remember|file|helper|check|fetch|run|ask|shot|draw|ws\.[\w]+)\b[^\]]*\]\]/gi, "");
      }).join(""));
    }
    var t = out.join("\n");
    t = t.replace(/(^|\n)[^\S\n]*```(?:a|ac|act|acti|actio|action)$/, "$1"); // an actions fence still being typed
    t = t.replace(/\s*\[\[\s*[\w.-]+\s*(?::[^\]\n]*)?\]\]\s*$/, ""); // a tool tag at the end of a sentence
    t = t.replace(/\s*\[\[\s*[\w.-]*\s*(?::[^\]\n]*)?$/, ""); // a tool tag still being typed at the end
    t = t.replace(/\n[^\S\n]*`{1,2}$/, ""); // the first backticks of a fence still being typed
    return t.replace(/\s+$/, "");
  }

  // Tool-result cap with an actionable marker (mirrors assist.js capText; agentcore is loaded first,
  // so the batch path below cannot call into assist.js).
  function capText(text, cap, what) {
    text = String(text == null ? "" : text);
    if (!cap || text.length <= cap) return text;
    var mark = "\n\u2026 [truncated: " + (what || "result") + " was " + text.length + " characters, capped at " + cap + ". Ask for a narrower part if you need the rest.]";
    return text.slice(0, Math.max(0, cap - mark.length)) + mark;
  }
  var READ_CAPS = { search: 4000, read: 8000, my: 6000, admin: 8000, recall: 6000, web: 6000, lesson: 9000 };
  // Identical read calls in one round run once; the duplicate is noted, not re-fetched.
  function dedupeReads(calls) {
    var seen = {}, out = [], dupes = [];
    (calls || []).forEach(function (c) {
      var key = c.tool + ":" + String(c.arg || "").replace(/\s+/g, " ").trim().toLowerCase();
      if (seen[key]) dupes.push(c); else { seen[key] = 1; out.push(c); }
    });
    return { calls: out, dupes: dupes };
  }

  function run(options) {
    var count = 0;
    function step(result) {
      if (options.signal && options.signal.aborted) return;
      return options.ask(result).then(function (text) {
        if (options.signal && options.signal.aborted) return;
        var turn = options.parse(text);
        if (turn.text) options.emit("text", turn.text);
        if (!turn.tool) { options.emit("done"); return; }
        if (count >= options.limit) { options.emit("limit", result); return; }
        count++;
        options.emit("tool-start", turn.tool);
        return Promise.resolve().then(function () { return options.execute(turn.tool); }).then(function (output) {
          if (options.signal && options.signal.aborted) return;
          options.emit("tool-done", output);
          return step(output);
        });
      });
    }
    return step(options.result).catch(function (error) {
      if (!options.signal || !options.signal.aborted) options.emit("error", error);
    });
  }

  // N2 typed board decision/action/result contract (mirror of tutor.mjs;
  // the server remains authoritative). One envelope per turn: a lookup/
  // observe read returns before any dependent write, exact ids only, and
  // unknown/stale references are actionable typed errors, never substituted.
  var BOARD_KINDS = ["tool", "explain", "ask", "reply", "wait", "complete"];
  var BOARD_OPS = ["observe", "add", "connect", "annotate", "update", "erase",
    "highlight", "focus", "pan", "group", "newRegion"];
  function boardError(code, message, fix, id) {
    var e = { code: code, message: message, recoverable: true, fix: fix || message };
    if (id != null) e.id = String(id);
    return e;
  }
  function validateBoardDecision(decision, opts) {
    opts = opts || {};
    var errors = [];
    if (!decision || typeof decision !== "object" || Array.isArray(decision))
      return { ok: false, decision: null, errors: [boardError("malformed_decision",
        "decision must be an object with kind and turnId")] };
    if (BOARD_KINDS.indexOf(decision.kind) < 0)
      errors.push(boardError("malformed_decision", "unknown decision kind " + decision.kind,
        "kind is one of " + BOARD_KINDS.join("/")));
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(decision.turnId || ""))
      errors.push(boardError("malformed_decision", "turnId must be a short exact id"));
    else if (opts.turnId != null && String(opts.turnId) !== decision.turnId)
      errors.push(boardError("stale_turn", "decision is for turn " + decision.turnId +
        ", not " + opts.turnId, "observe the current board, then resend for the current turn"));
    var actions = Array.isArray(decision.actions) ? decision.actions : [];
    if (decision.actions != null && !Array.isArray(decision.actions))
      errors.push(boardError("malformed_decision", "actions must be an array"));
    if (decision.kind !== "tool" && decision.tool != null)
      errors.push(boardError("mixed_envelope", "Only a tool decision can carry a lookup."));
    if (decision.question != null && (typeof decision.question !== "string" || decision.question.length > 500))
      errors.push(boardError("malformed_decision", "question must be text of at most 500 characters"));
    if (decision.kind !== "tool" && actions.length)
      errors.push(boardError("mixed_envelope", decision.kind + " cannot also carry board actions",
        "send actions as one tool decision, or text alone"));
    if (decision.tool && actions.length)
      errors.push(boardError("mixed_read_write", "lookup and board actions share one envelope",
        "send the lookup alone first; draw after its result returns"));
    var known = Object.create(null), declared = Object.create(null), seen = Object.create(null);
    (opts.knownIds || []).forEach(function (id) { known[id] = 1; });
    // Duplicate declaration ids auto-rename (never merge into the
    // existing element); skeleton + all internal references follow.
    // Erase/update keep targeting the existing id exactly.
    actions.forEach(function (a) {
      var declId = a && a.payload &&
        (a.payload.id || (a.payload.skeleton && a.payload.skeleton.id));
      if (a && ["add", "annotate", "group", "newRegion", "connect"].indexOf(a.op) >= 0 &&
          declId) {
        if (declared[declId] || known[declId]) {
          var base=declId,n=2; while(declared[base+"-"+n]||known[base+"-"+n])n++;
          var fresh=base+"-"+n;
          if (known[base]) (opts._renames=opts._renames||{})[base]=fresh;
          a.payload.id=fresh; if(a.payload.skeleton)a.payload.skeleton.id=fresh; declId=fresh;
        }
        declared[declId] = 1;
      }
    });
    if(opts._renames) actions.forEach(function(a){var p=a.payload||{},ren=opts._renames;
      ["from","to","targetId"].forEach(function(k){if(ren[p[k]])p[k]=ren[p[k]];});
      if(p.members)p.members=p.members.map(function(id){return ren[id]||id;});
      if(p.ids)p.ids=p.ids.map(function(id){return ren[id]||id;});
      if(["focus","highlight","pan"].indexOf(a.op)>=0&&ren[p.id])p.id=ren[p.id];
      var sk=p.skeleton;
      if(sk){ if(sk.start&&ren[sk.start.id])sk.start.id=ren[sk.start.id];
        if(sk.end&&ren[sk.end.id])sk.end.id=ren[sk.end.id];
        if(sk.frameId&&ren[sk.frameId])sk.frameId=ren[sk.frameId];
        var cd=sk.customData;
        if(cd){ ["slLabelFor","slIndexFor","slSketchLabel"].forEach(function(k){if(cd[k]&&ren[cd[k]])cd[k]=ren[cd[k]];});
          ["slMembers","slExplicitMembers"].forEach(function(k){if(Array.isArray(cd[k]))cd[k]=cd[k].map(function(id){return ren[id]||id;});}); } }
    });
    function ref(id, where) {
      if (!id || (!known[id] && !declared[id]))
        errors.push(boardError("unknown_id", where + " references unknown id " + id +
          "; no object was substituted",
          "use an exact id from the latest board observation or declare it first; " +
          "if unsure, observe the board first", id));
    }
    var hasRead = !!decision.tool, hasWrite = false;
    actions.forEach(function (a) {
      if (!a || typeof a !== "object") {
        errors.push(boardError("malformed_action", "each action must be an object")); return; }
      if (!a.actionId || seen[a.actionId])
        errors.push(boardError("duplicate_action", "actionId missing or reused: " + a.actionId,
          "each action runs at most once; give the retry a new actionId", a.actionId));
      seen[a.actionId] = 1;
      if (a.turnId != null && String(a.turnId) !== String(decision.turnId))
        errors.push(boardError("stale_turn", "action belongs to another turn",
          "resend for the current turn after observing"));
      if (BOARD_OPS.indexOf(a.op) < 0) {
        errors.push(boardError("unknown_op", "unknown board op " + a.op,
          "op is one of " + BOARD_OPS.join("/"))); return; }
      if (a.op === "observe") hasRead = true; else hasWrite = true;
      // Concurrent edit: proceed against current board, no stale rejection.
      var p = a.payload || {};
      var schema = window.SLBoardDSL && SLBoardDSL.validateNativePayload;
      var invalid = schema && schema(a.op, p, opts.trustedSkeleton === true);
      if (invalid) { errors.push(boardError("malformed_action", invalid)); return; }
      Object.keys(p).forEach(function (k) {
        if (/^(html|js|script|src|url)$/i.test(k) ||
            (typeof p[k] === "string" && /<\s*script\b|javascript\s*:/i.test(p[k])))
          errors.push(boardError("malformed_action",
            "payload is typed board data only (no embedded JS/URLs)"));
      });
      if (a.op === "connect") { ref(p.from, "connect from"); ref(p.to, "connect to"); }
      if (["update", "highlight", "focus"].indexOf(a.op) >= 0) ref(p.id, a.op);
      if (a.op === "erase" && p.scope !== "board") ref(p.id, "erase");
      if (a.op === "annotate" && p.targetId != null) ref(p.targetId, "annotate target");
      if (a.op === "pan" && p.id != null) ref(p.id, "pan");
      if (a.op === "group") (p.members || []).forEach(function (m) { ref(m, "group member"); });
    });
    if (hasRead && hasWrite)
      errors.push(boardError("mixed_read_write", "read and board mutation share one envelope",
        "send the read alone; its result returns before any dependent write"));
    return { ok: !errors.length, decision: decision, errors: errors };
  }
  function validateBoardResult(result, opts) {
    opts = opts || {};
    var errors = [];
    if (!result || typeof result !== "object" || Array.isArray(result))
      return { ok: false, result: null, errors: [boardError("malformed_result",
        "result must be a typed object")] };
    if (!result.turnId || (opts.turnId != null && String(opts.turnId) !== String(result.turnId)))
      errors.push(boardError("stale_turn", "result turn does not match the current turn",
        "ignore the stale result and observe the current board"));
    if (!result.actionId || typeof result.ok !== "boolean" ||
        !Array.isArray(result.appliedIds))
      errors.push(boardError("malformed_result",
        "result needs actionId, boolean ok and appliedIds[]"));
    if (result.ok === false && !(result.error && result.error.code &&
        typeof result.error.recoverable === "boolean"))
      errors.push(boardError("malformed_result",
        "a failed result needs error {code,message,recoverable}"));
    if (result.ok === true && result.error != null)
      errors.push(boardError("malformed_result", "a successful result carries error: null"));
    return { ok: !errors.length, result: errors.length ? null : result, errors: errors };
  }
  // Count the envelopes in one reply: >1 draw block, draw+lookup, or >1
  // lookup is a typed error, never both shipped. [[lesson]] spec (no
  // colon) and [[remember:]]/[[calc:]] inline tags are not reads.
  function parseBoardEnvelope(text) {
    var src = String(text == null ? "" : text);
    var draws = (src.match(/\[\[draw\]\][\s\S]*?\[\[\/draw\]\]/gi) || []).length;
    var outside = src.replace(/\[\[draw\]\][\s\S]*?\[\[\/draw\]\]/gi, "\n")
      .replace(/\[\[lesson\]\][\s\S]*?\[\[\/lesson\]\]/gi, "\n")
      .replace(/```[^`\n]*\n[\s\S]*?```/g, "\n").replace(/`[^`\n]*`/g, "");
    var lookups = [];
    outside.replace(/\[\[\s*(web|lesson|search|read|recall|open|file|fetch|look|board|my|helper|check)\s*(?::[^\]]*)?\]\]/gi,
      function (m, tag) {
        if (tag.toLowerCase() !== "lesson" || /:/.test(m)) lookups.push(tag.toLowerCase());
        return m; });
    var errors = [];
    if (draws > 1) errors.push(boardError("multiple_draw_blocks",
      draws + " draw blocks in one turn", "send ONE [[draw]] block, then wait"));
    if (draws && lookups.length) errors.push(boardError("mixed_read_write",
      "lookup and draw share one envelope",
      "send the lookup alone first; draw after its result returns"));
    if (lookups.length > 1) errors.push(boardError("multiple_tool_calls",
      lookups.length + " lookup tags in one turn", "send one lookup tag alone"));
    return { ok: !errors.length, drawBlocks: draws, lookups: lookups, errors: errors };
  }


  // N3 durable teacher session (mirror of tutor.mjs; server authoritative).
  // Canonical topic/concept, phase, pending Check committed only after host
  // verification, typed grade (correct/partly_correct/incorrect/uncertain/
  // skipped; wrong never advances), generation/journal/region/camera.
  // Private rubric is stripped from every client copy.
  var TEACHER_PHASES = ["idle", "running", "waiting_answer", "paused", "stopped", "done", "error"];
  var CHECK_GRADE_OUTCOMES = ["correct", "partly_correct", "incorrect", "uncertain", "skipped"];
  function sessionText(v, cap) {
    return String(v == null ? "" : v).replace(/\[\[[\s\S]*?\]\]/g, " ")
      .replace(/<\/?[a-z][^>]*>/gi, " ").replace(/\s+/g, " ").trim().slice(0, cap);
  }
  function sessionInt(v, lo, hi, dflt) {
    var n = Math.floor(Number(v));
    return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : dflt;
  }
  function isSessionId(v) { return typeof v === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(v); }
  var CONFUSION_TURN_RE = /(don'?t understand|do not understand|can'?t understand|cannot understand|i'?m (?:confused|lost|stuck)|still (?:don'?t|do not|confused|lost|stuck|not)|confused|confusing|lost me|not getting it|doesn'?t make sense|too fast|too hard|samajh nahi|samajh mein nahi|nahi samjha|समझ नहीं|समझ में नहीं|no entiendo|estoy confundido|je ne comprends pas)/i;
  var CONTINUE_TURN_RE = /^(?:please\s+)?(?:continue|next(?:\s+(?:concept|chapter|one|please))?|go on|move on|aage(?:\s+badho)?|आगे(?:\s+बढ़ो)?|siguiente|continua|continuar|ok(?:ay)?|yes|got it|haan|theek hai|thik hai|ठीक है|and then|then what)[.!?\s]*$/i;
  var SKIP_TURN_RE = /^(?:please\s+)?(?:skip(?:\s+(?:this|the|check|question|it))?|skip karo|chhod do|छोड़ दो|saltar|omitir)[.!?\s]*$/i;
  var SMALL_CHAT_TURN_RE = /^(?:hi+|hlo+|helo+|hello+|hey+|yo+|sup|hola|namaste|good\s+(?:morning|afternoon|evening|night)|how\s+are\s+you|what'?s\s+up|thanks?|thank\s+you|ok(?:ay)?\s+thanks?|bye+|goodbye|see\s+you|धन्यवाद|शुक्रिया)[.!?\s।]*$/i;
  var FILLER_LEAD_RE = /^(?:(?:mmm+|hm+|uh+|um+|oh+|well|so|ok(?:ay)?|hey+|hi+|hlo+|helo+|hello+|actually|please|just|first|now|also|wait)\s*[,.!]?\s*)+/iu;
  var META_Q_TURN_RE = /(?:\b(?:grading again meaning|what do(?:es)? (?:it|that|this|grading) mean|what happened|why (?:did|are) you (?:stop\w*|stuck)|where did you sav\w*|i already (?:gave|give|sent|answered)|meaning\??$)\b)/i;
  function questionPreference(text) {
    var t = String(text || "").split("\n[")[0];
    if (/\b(?:ask(?: me)? (?:later|after|when)|(?:don['’]?t|do not|stop|no) (?:ask(?:ing)? )?(?:any )?(?:questions?|quizz(?:es|ing)|checks?)|(?:defer|postpone|delay|save|leave) (?:the )?(?:questions?|quiz|checks?)|(?:questions?|quiz|checks?) (?:later|after|at the end)|(?:teach|explain|cover|tell(?: me)?|give(?: me)?|show(?: me)?|walk(?: me)? through|describe) .{0,100}\b(?:first|full|whole|entire|complete)\b.{0,70}\b(?:quiz|questions?|ask|checks?)|(?:first|before)\b.{0,80}\b(?:teach|explain|cover|tell(?: me)?|give(?: me)?|show(?: me)?|concept|topic|lesson)\b.{0,70}\b(?:then|after|later)\b.{0,40}\b(?:ask|questions?|quiz|checks?)|quiz me later)\b|(?:sawaal|sawal|questions?) (?:mat|baad mein)|सवाल मत|प्रश्न मत|सवाल बाद में/iu.test(t)) return "defer";
    if (/^(?:please )?(?:i(?: am|'m) ready(?: for (?:the )?(?:quiz|questions|check))?|(?:ask|quiz) me(?: now| a question)?(?:[.!?]|$)|(?:sawal|sawaal) pucho|अब सवाल पूछो)/iu.test(t)) return "allow";
    return null;
  }
function classifyLearnerTurn(text, session) {
    const t = String(text == null ? '' : text).trim(), low = t.toLowerCase();
    if (!t) return 'empty';
    const trimmedCmd = low.replace(FILLER_LEAD_RE, '').trim();
    if (/\b(?:clean|clear|reset|wipe|erase)\b.{0,30}\b(?:board|bord|canvas)\b.{0,20}\b(?:and\s+)?(?:teach|explain|show|draw)\b/i.test(low) && !questionPreference(t)) return 'new-topic';
    if (questionPreference(t) || /^(?:(?:actually|please|just|first)\s+)*(?:remove|delete|erase|move|highlight|focus|pan|label|write|annotate|change|replace|clean|clear|reset|wipe|text[ -]only|can you|could you)\b|\b(?:no diagrams?|only text)\b|(?:हटा दो|सिर्फ टेक्स्ट|diagram mat)/iu.test(t)) return 'clarification';
    if (/^(?:please\s+)?(?:stop|halt|ruk jao|bas karo|रुको|बस करो|para|detente)(?=$|[\s.!?,;।])(?!\s+(?:after|at)\s+chapter\b)/i.test(low) ||
        /\b(?:stop|halt) (?:now|please|the lesson|teaching|drawing)\b/i.test(low)) return 'stop';
    if (/^(?:pause|wait|hold on|ruko|pausa|espera)(?=$|[\s.!?,;।])(?!\s+(?:after|at)\s+chapter\b)/i.test(low)) return 'pause';
    if (/^(?:resume|restart teaching|continue teaching|phir se shuru|फिर से शुरू)(?=$|[\s.!?,;।])/i.test(low)) return 'resume';
    if (SKIP_TURN_RE.test(low)) return 'skip';
    if (CONFUSION_TURN_RE.test(low)) return 'confusion';
    if (CONTINUE_TURN_RE.test(low)) return 'continue';
    if (SMALL_CHAT_TURN_RE.test(low)) return 'message';
    if (META_Q_TURN_RE.test(low)) return 'clarification';
    if (/\b(?:no|skip|without|hold|save|leave|delay|postpone|defer)\s+(?:the\s+)?(?:questions?|checks?|quizzes?|q\s*[&/-]\s*a)\b|\b(?:questions?|checks?|quiz|q\s*[&/-]\s*a)\s+(?:later|after|at the end)\b|\b(?:first|before)\b.{0,120}\b(?:explain|teach|cover|tell|give|topic|lesson|concept)\b|\b(?:explain|teach|cover|tell)\b.{0,120}\b(?:whole|entire|complete|full|first|then|later)\b|(?:पहले|बाद में|पूरे? टॉपिक|सवाल मत|प्रश्न मत)/iu.test(t)) return 'clarification';
    if ((/^(?:please\s+)?(?:teach me|teach|explain|show me|walk me through|draw|new topic|switch to|ab|अब)(?=$|[\s.!?,;।])/i.test(trimmedCmd) ||
         /\b(?:clean|clear|reset|wipe|erase)\b.{0,30}\b(?:board|bord|canvas)\b.{0,20}\b(?:and\s+)?(?:teach|explain|show|draw)\b/i.test(low)) &&
        t.split(/\s+/).length >= 2 && !/^(?:explain|show me|draw)\s+(?:it|this|that|again|simpler|the same|more)(?=$|[\s.!?,;।])/i.test(trimmedCmd)) return 'new-topic';
    if (/^(?:why|how|what|when|where|which|who|explain|simpler|example|again|repeat|deeper|kyun|kaise|kya|क्यों|कैसे|क्या|por que|por qué|como|cómo)(?=$|[\s.!?,;।])/i.test(trimmedCmd) &&
        !/\bbecause\b/i.test(low)) return 'clarification';
    if (session && session.pendingCheck) return 'answer';
    return 'message';
  }
  function cleanPendingCheck(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    var question = sessionText(raw.question != null ? raw.question : raw.text, 500);
    if (!question) return null;
    return { id: isSessionId(raw.id) ? raw.id : "check-1",
      conceptId: isSessionId(raw.conceptId) ? raw.conceptId : null,
      question: question,
      visibleElementId: isSessionId(raw.visibleElementId) ? raw.visibleElementId : null,
      attempts: sessionInt(raw.attempts, 0, 99, 0) };
  }
  function cleanLastGrade(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    var outcome = CHECK_GRADE_OUTCOMES.indexOf(raw.outcome) >= 0 ? raw.outcome : null;
    var error = typeof raw.error === "string" && raw.error ? sessionText(raw.error, 120) : null;
    if (!outcome && !error) return null;
    var out = { outcome: outcome, evidence: sessionText(raw.evidence, 500) };
    if (isSessionId(raw.answerId)) out.answerId = raw.answerId;
    if (isSessionId(raw.checkId)) out.checkId = raw.checkId;
    if (error) { out.error = error; out.retryable = raw.retryable !== false; }
    return out;
  }
  function cleanTeacherSession(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    var topic = sessionText(raw.topic, 120);
    var pendingCheck = cleanPendingCheck(raw.pendingCheck);
    var sessionId = isSessionId(raw.sessionId) ? raw.sessionId
      : isSessionId(raw.id) ? raw.id : null;
    if (!topic && !pendingCheck && !sessionId) return null;
    var planIn = Array.isArray(raw.plan) ? raw.plan
      : Array.isArray(raw.curriculum) ? raw.curriculum : [];
    var seenPlan = {}, plan = [];
    planIn.slice(0, 24).forEach(function (item) {
      var label = sessionText(item && (item.label != null ? item.label : item), 90);
      if (!label) return;
      var id = isSessionId(item && item.id) ? item.id
        : label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "concept";
      if (seenPlan[id]) id = id + "-" + (plan.length + 1);
      seenPlan[id] = 1;
      plan.push({ id: id, label: label,
        status: ["done", "current", "todo", "pending"].indexOf(item && item.status) >= 0
          ? item.status : "pending" });
    });
    var journal = [], seenActions = {};
    (Array.isArray(raw.journal) ? raw.journal : []).slice(-40).forEach(function (entry) {
      if (!entry || typeof entry !== "object" || !isSessionId(entry.actionId) ||
          seenActions[entry.actionId] || BOARD_OPS.indexOf(entry.op) < 0) return;
      seenActions[entry.actionId] = 1;
      journal.push({ actionId: entry.actionId, op: entry.op, ok: entry.ok === true,
        revision: entry.revision != null ? entry.revision : null,
        appliedIds: (Array.isArray(entry.appliedIds) ? entry.appliedIds : [])
          .filter(isSessionId).slice(0, 40) });
    });
    var phase = TEACHER_PHASES.indexOf(raw.phase) >= 0 ? raw.phase
      : pendingCheck ? "waiting_answer" : "idle";
    if (phase === "waiting_answer" && !pendingCheck) phase = "idle";
    var cam = raw.camera && typeof raw.camera === "object" ? raw.camera : {};
    var num = function (v, lo, hi) {
      var n = Number(v); return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : null;
    };
    var camera = { scrollX: num(cam.scrollX, -1e7, 1e7), scrollY: num(cam.scrollY, -1e7, 1e7),
      zoom: num(cam.zoom != null && typeof cam.zoom === "object" ? cam.zoom.value : cam.zoom, 0.05, 10) };
    var out = { v: 1, sessionId: sessionId || "session-1",
      mode: ["interactive", "quiz", "text-only", "critique", "full", "navigation", "stop"]
        .indexOf(raw.mode) >= 0 ? raw.mode : "interactive",
      topic: topic || "This Topic",
      conceptId: isSessionId(raw.conceptId) ? raw.conceptId
        : pendingCheck && pendingCheck.conceptId ? pendingCheck.conceptId : null,
      conceptIndex: sessionInt(raw.conceptIndex, 0, 999, 0),
      chapterIndex: raw.chapterIndex == null ? null : sessionInt(raw.chapterIndex, 0, 99, null),
      goal: sessionText(raw.goal, 240), plan: plan, phase: phase,
      pendingCheck: pendingCheck, lastGrade: cleanLastGrade(raw.lastGrade),
      boardRevision: raw.boardRevision != null ? raw.boardRevision : null,
      turnId: typeof raw.turnId === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(raw.turnId)
        ? raw.turnId : null,
      generation: sessionInt(raw.generation, 0, 1e9, 0), journal: journal,
      region: sessionText(raw.region, 90) || null,
      camera: camera.scrollX == null && camera.scrollY == null && camera.zoom == null
        ? null : camera,
      updatedAt: sessionInt(raw.updatedAt, 0, Number.MAX_SAFE_INTEGER, 0) || null };
    if (TEACHER_PHASES.indexOf(raw.resumePhase) >= 0 && raw.resumePhase !== "paused")
      out.resumePhase = raw.resumePhase;
    return out;
  }
  function migrateTeacherSession(legacy) {
    legacy = legacy && typeof legacy === "object" ? legacy : {};
    var existing = cleanTeacherSession(legacy.teacherSession);
    if (existing) return existing;
    var agenda = legacy.agenda && typeof legacy.agenda === "object" ? legacy.agenda : null;
    var turn = legacy.turnState && typeof legacy.turnState === "object" ? legacy.turnState : null;
    var items = agenda && Array.isArray(agenda.items) ? agenda.items : [];
    var chapterIndex = agenda && agenda.conceptWait != null ? agenda.conceptWait
      : agenda && agenda.awaitingCheck != null ? agenda.awaitingCheck
      : agenda && agenda.checkChapter != null ? agenda.checkChapter
      : turn && typeof turn.chapter === "number" ? turn.chapter : null;
    var question = sessionText((agenda && agenda.checkQ) ||
      (turn && turn.pendingQuestion), 500);
    var allDone = items.length && items.every(function (it) { return it && it.status === "done"; });
    var waiting = !!(question && agenda &&
      (agenda.conceptWait != null || agenda.awaitingCheck != null ||
       (agenda.stoppedAt && agenda.checkChapter != null) ||
       (allDone && agenda.checkChapter != null)));
    var topic = sessionText((agenda && agenda.topic) ||
      (turn && String(turn.goal || "").split("/")[0]), 120);
    if (!topic && !question && !items.length) return null;
    var chapter = chapterIndex != null && items[chapterIndex] ? items[chapterIndex] : null;
    return cleanTeacherSession({
      sessionId: isSessionId(legacy.chatId) ? "s-" + legacy.chatId.slice(0, 60) : "session-1",
      topic: topic || "This Topic",
      conceptId: chapter && isSessionId(chapter.id) ? chapter.id : null,
      conceptIndex: agenda ? agenda.conceptIndex : turn ? turn.conceptIndex : 0,
      chapterIndex: chapterIndex, goal: turn ? turn.goal : topic,
      plan: items.map(function (it) { return { id: it && it.id, label: it && it.label,
        status: it && it.status === "done" ? "done" : "pending" }; }),
      phase: allDone && !waiting ? "done" : waiting ? "waiting_answer" : "paused",
      pendingCheck: waiting ? { id: "check-" + ((chapterIndex || 0) + 1) + "-" +
          ((agenda && agenda.conceptIndex) || 0),
        conceptId: chapter && isSessionId(chapter.id) ? chapter.id : null,
        question: question, attempts: 0 } : null,
      region: chapter ? chapter.label : null,
      camera: legacy.camera || (legacy.scene && legacy.scene.appState) || null,
      generation: legacy.generation || 0 });
  }
  function contradictsCorrectGrade(text) { return /\b(?:your (?:answer|response)|that|it|you)(?:['’]s|['’]re|\s+(?:is|are|was|were))\s+(?:(?:actually|still|fundamentally)\s+)?(?:incorrect|wrong|not\s+(?:right|correct))\b|\b(?:but|however)\s*[,;:]?\s*(?:not (?:right|correct)|incorrect|wrong)\b/i.test(String(text || "")); }
  function parseCheckGrade(input, opts) {
    opts = opts || {};
    if (opts.failed || opts.error)
      return { outcome: null, evidence: "",
        error: sessionText(opts.error || "grade_failed", 120), retryable: true };
    if (input && typeof input === "object" && !Array.isArray(input)) {
      var alias = { partly: "partly_correct", partial: "partly_correct",
        partly_correct: "partly_correct", correct: "correct", right: "correct",
        incorrect: "incorrect", wrong: "incorrect", uncertain: "uncertain",
        skipped: "skipped", skip: "skipped" };
      var outcome = alias[String(input.outcome || input.grade || "").trim().toLowerCase()] || null;
      if (outcome === "correct" && contradictsCorrectGrade(input.evidence || input.feedback || input.text)) outcome = "uncertain";
      if (outcome === "skipped" && !opts.explicitSkip)
        return { outcome: "uncertain", evidence: sessionText(input.evidence, 500), retryable: false };
      if (outcome) {
        var structured = { outcome: outcome,
          evidence: sessionText(input.evidence || input.feedback, 500) };
        if (isSessionId(input.answerId)) structured.answerId = input.answerId;
        return structured;
      }
      if (input.error) return { outcome: null, evidence: "",
        error: sessionText(input.error, 120), retryable: true };
      input = input.text || input.feedback || "";
    }
    var text = String(input == null ? "" : input)
      .replace(/\[\[draw\]\][\s\S]*?\[\[\/draw\]\]/gi, " ").trim();
    if (opts.explicitSkip) return { outcome: "skipped", evidence: "Learner explicitly skipped." };
    if (!text) return { outcome: null, evidence: "", error: "grade_empty", retryable: true };
    var head = text.slice(0, 240);
    var evidence = sessionText(text.split(/(?<=[.!?])\s+/)[0] || text, 500);
    var result = "uncertain";
    if (/^\s*(?:check feedback[^:]*:\s*)?(?:partly right|partially correct|partly correct|half right|close,? but)\b/i.test(head))
      result = "partly_correct";
    else if (/^\s*(?:check feedback[^:]*:\s*)?(?:not quite|incorrect|wrong|(?:that(?:['’]s| is)|you(?:['’]re| are)|your answer is)\s+not\s+(?:right|correct)|not right|not correct)\b/i.test(head))
      result = "incorrect";
    else if (/^\s*(?:check feedback[^:]*:\s*)?(?:right|correct|exactly right|exactly|(?:yes,?\s+)?(?:that(?:['’]s| is)|you(?:['’]re| are)|your answer is)\s+(?:right|correct)|well done)(?=\s*[:.!?,;—–-]|\s*$)/i.test(head))
      result = "correct";
    if (result === "correct" && contradictsCorrectGrade(text)) result = "uncertain";
    return { outcome: result, evidence: evidence };
  }
  function applyCheckGrade(sessionRaw, gradeInput, opts) {
    opts = opts || {};
    var session = cleanTeacherSession(sessionRaw);
    if (!session) return { ok: false, advance: false, retryable: true, session: null,
      error: boardError("no_session", "no teacher session to grade against") };
    var grade = parseCheckGrade(gradeInput, opts);
    var answerId = isSessionId(opts.answerId) ? opts.answerId
      : isSessionId(grade.answerId) ? grade.answerId : null;
    const requestedCheckId = opts.checkId || (gradeInput && typeof gradeInput === 'object' && gradeInput.checkId);
    if ((requestedCheckId && (!session.pendingCheck || requestedCheckId !== session.pendingCheck.id)) ||
        (opts.generation != null && Number(opts.generation) !== session.generation) ||
        (opts.turnId != null && opts.turnId !== session.turnId))
      return { ok: false, advance: false, retryable: false, error: { code: 'stale_grade', message: 'Grade does not belong to the current Check.', recoverable: false }, session };
    if (answerId && session.lastGrade && session.lastGrade.answerId === answerId && session.lastGrade.outcome && session.lastGrade.outcome !== 'uncertain' && !session.lastGrade.error)
      return { ok: true, duplicate: true, advance: false, retryable: false,
        grade: session.lastGrade, session: session };
    var pending = session.pendingCheck;
    if (!pending)
      return { ok: false, advance: false, retryable: true, grade: grade, session: session,
        error: boardError("no_pending_check",
          "no pending Check is committed; nothing was advanced",
          "commit the visible Check after host verification, then grade") };
    var lastGrade = { outcome: grade.outcome, evidence: grade.evidence || "" };
    if (answerId) lastGrade.answerId = answerId;
    if (pending) lastGrade.checkId = pending.id;
    if (grade.error) { lastGrade.error = grade.error; lastGrade.retryable = true; }
    if (!grade.outcome)
      return { ok: false, advance: false, retryable: true, grade: lastGrade,
        session: Object.assign({}, session, { lastGrade: lastGrade,
          phase: pending ? "waiting_answer" : "error" }) };
    if (grade.outcome === "correct" || grade.outcome === "skipped")
      return { ok: true, advance: true, retryable: false, grade: lastGrade,
        session: Object.assign({}, session, { lastGrade: lastGrade, pendingCheck: null,
          conceptIndex: session.conceptIndex + 1,
          phase: opts.continuing ? "running" : "idle" }) };
    var recheck = Object.assign({}, pending, { attempts: pending.attempts + 1 });
    if (opts.recheckQuestion && opts.hostVerified) {
      recheck.question = sessionText(opts.recheckQuestion, 500) || pending.question;
      if (isSessionId(opts.recheckId)) recheck.id = opts.recheckId;
      if (isSessionId(opts.visibleElementId)) recheck.visibleElementId = opts.visibleElementId;
    }
    return { ok: true, advance: false, retryable: false, grade: lastGrade,
      action: "correct-and-recheck",
      session: Object.assign({}, session, { lastGrade: lastGrade,
        pendingCheck: recheck, phase: "waiting_answer" }) };
  }
  function recordTeacherAction(sessionRaw, entry) {
    var session = cleanTeacherSession(sessionRaw);
    if (!session || !entry || typeof entry !== "object" || !isSessionId(entry.actionId) ||
        BOARD_OPS.indexOf(entry.op) < 0)
      return { ok: false, duplicate: false, session: session };
    if (session.journal.some(function (j) { return j.actionId === entry.actionId; }))
      return { ok: true, duplicate: true, session: session };
    var journal = session.journal.concat([{ actionId: entry.actionId, op: entry.op,
      ok: entry.ok === true, revision: entry.revision != null ? entry.revision : null,
      appliedIds: (Array.isArray(entry.appliedIds) ? entry.appliedIds : [])
        .filter(isSessionId).slice(0, 40) }]).slice(-40);
    return { ok: true, duplicate: false,
      session: Object.assign({}, session, { journal: journal,
        boardRevision: entry.revision != null ? entry.revision : session.boardRevision }) };
  }
  function commitPendingCheck(sessionRaw, pendingRaw, host) {
    host = host || {};
    var session = cleanTeacherSession(sessionRaw) ||
      cleanTeacherSession({ topic: "This Topic" });
    var pending = cleanPendingCheck(pendingRaw);
    function fail(code, message, fix) {
      return { ok: false, advance: false, session: session,
        error: boardError(code, message, fix) };
    }
    if (!pending) return fail("malformed_check", "pending Check needs a question",
      "send {id, conceptId, question} for the visible Check");
    if (host.generation != null && Number(host.generation) !== session.generation)
      return fail("stale_generation",
        "host result is from another generation; nothing was committed",
        "ignore the stale result; the current turn owns the board");
    if (host.turnId != null && session.turnId != null &&
        String(host.turnId) !== session.turnId)
      return fail("stale_turn", "host result is for another turn; nothing was committed",
        "ignore the stale result and observe the current board");
    if (host.ok !== true)
      return fail("host_not_verified",
        "the host did not verify the canvas; the Check is not committed",
        "execute on the actual canvas, inspect it, then commit");
    var obs = host.observation && typeof host.observation === "object" ? host.observation : {};
    var elements = Array.isArray(obs.elements) ? obs.elements : [];
    var verified = {};
    [].concat(host.appliedIds || [], host.verifiedIds || [],
      elements.map(function (e) { return e && e.id; })).forEach(function (id) {
      if (isSessionId(id)) verified[id] = 1;
    });
    const normQ = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
    const requestedId = pending.visibleElementId || (isSessionId(host.visibleElementId) ? host.visibleElementId : null) ||
      (obs.question && isSessionId(obs.question.elementId) ? obs.question.elementId : null);
    const expected = normQ(pending.question);
    const questionEl = elements.find(e => e && isSessionId(e.id) && !e.isDeleted && (!requestedId || e.id === requestedId) &&
      expected && normQ(String(e.text || e.label || '').replace(/^Check:\s*/i, '')) === expected);
    if (!questionEl) return fail('host_not_verified', 'No exact live question element matches this Check.',
      'Draw the question and observe its exact element id and full text before committing.');
    const visibleElementId = questionEl.id;
    var committed = Object.assign({}, pending, { visibleElementId: visibleElementId || null });
    var next = Object.assign({}, session, { pendingCheck: committed,
      phase: "waiting_answer",
      conceptId: committed.conceptId || session.conceptId,
      boardRevision: host.revision != null ? host.revision
        : obs.revision != null ? obs.revision : session.boardRevision,
      region: sessionText(host.region, 90) || session.region });
    if (isSessionId(host.actionId))
      next = recordTeacherAction(next, { actionId: host.actionId,
        op: BOARD_OPS.indexOf(host.op) >= 0 ? host.op : "annotate", ok: true,
        revision: next.boardRevision,
        appliedIds: Object.keys(verified).slice(0, 40) }).session;
    return { ok: true, advance: false, waiting: true, session: next };
  }
  function beginTeacherTurn(sessionRaw, learnerText, opts) {
    opts = opts || {};
    var session = cleanTeacherSession(sessionRaw);
    if (!session) return { ok: true, blocked: false, kind: "message", session: null };
    var kind = opts.kind || classifyLearnerTurn(learnerText, session);
    if (!opts.internal && ['paused', 'stopped'].includes(session.phase) &&
        !['resume', 'new-topic', 'stop', 'pause'].includes(kind))
      return { ok: false, blocked: true, kind, session };
    if (opts.internal &&
        ["waiting_answer", "paused", "stopped"].indexOf(session.phase) >= 0)
      return { ok: false, blocked: true, kind: kind, session: session,
        error: boardError("waiting_for_student",
          "session is " + session.phase + "; no internal step runs until the learner acts",
          "wait for the learner answer/continue/skip/stop") };
    return { ok: true, blocked: false, kind: kind,
      session: Object.assign({}, session, { phase: "running",
        generation: session.generation + 1,
        turnId: typeof opts.turnId === "string" &&
          /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(opts.turnId)
          ? opts.turnId : session.turnId }) };
  }
  function pauseTeacherSession(sessionRaw) {
    var session = cleanTeacherSession(sessionRaw);
    if (!session || session.phase === "paused" || session.phase === "done") return session;
    return Object.assign({}, session, { phase: "paused",
      resumePhase: session.pendingCheck ? "waiting_answer"
        : session.phase === "running" ? "idle" : session.phase });
  }
  function resumeTeacherSession(sessionRaw) {
    var session = cleanTeacherSession(sessionRaw);
    if (!session || ["paused", "stopped"].indexOf(session.phase) < 0) return session;
    var next = Object.assign({}, session, {
      phase: session.resumePhase || (session.pendingCheck ? "waiting_answer" : "idle") });
    delete next.resumePhase;
    return next;
  }
  function stopTeacherSession(sessionRaw) {
    var session = cleanTeacherSession(sessionRaw);
    if (!session) return null;
    return Object.assign({}, session, {
      phase: session.phase === "done" ? "done" : "stopped",
      generation: session.generation + 1,
      resumePhase: session.pendingCheck ? "waiting_answer" : "idle" });
  }
  function resetTeacherSession(sessionRaw, opts) {
    opts = opts || {};
    var session = cleanTeacherSession(sessionRaw);
    if (!session) return null;
    var next = Object.assign({}, session, { phase: "idle", pendingCheck: null,
      lastGrade: null, conceptIndex: 0, journal: [],
      generation: session.generation + 1,
      topic: opts.clearTopic ? "This Topic" : session.topic });
    delete next.resumePhase;
    return next;
  }
  // Generation/timer gate: Stop (invalidate) clears every scheduled
  // callback, aborts the in-flight call and releases the appending flag;
  // a callback captured under an old generation no-ops even if a timer
  // fires it late. Pause clears only future-step timers; the current
  // step's completion timers may finish, nothing auto-continues after.
  // Clock/abort are injectable so tests drive it with a fake clock.
  function createTurnGate(opts) {
    opts = opts || {};
    var setT = opts.setTimeout || setTimeout;
    var clearT = opts.clearTimeout || clearTimeout;
    var AbortCtor = opts.AbortController ||
      (typeof AbortController !== "undefined" ? AbortController : null);
    var generation = 0, timers = {}, nextId = 1, ctrl = null;
    var gate = { appending: false, stopped: false, paused: false };
    function newController() {
      ctrl = AbortCtor ? new AbortCtor() : null;
      return ctrl;
    }
    newController();
    gate.generation = function () { return generation; };
    gate.signal = function () { return ctrl ? ctrl.signal : undefined; };
    gate.controller = function () { return ctrl; };
    gate.isCurrent = function (gen) { return gen === generation && !gate.stopped; };
    gate.schedule = function (fn, ms, scheduleOpts) {
      var gen = generation, id = nextId++;
      var timer = setT(function () {
        var live = timers[id];
        delete timers[id];
        if (!live || gen !== generation || gate.stopped) return; // stale: no-op
        fn();
      }, ms);
      timers[id] = { timer: timer, future: !!(scheduleOpts && scheduleOpts.future) };
      return id;
    };
    gate.clear = function (id) {
      if (timers[id]) { clearT(timers[id].timer); delete timers[id]; }
    };
    gate.pending = function () { return Object.keys(timers).length; };
    gate.pause = function () {
      gate.paused = true;
      Object.keys(timers).forEach(function (id) {
        if (timers[id].future) { clearT(timers[id].timer); delete timers[id]; }
      });
    };
    gate.invalidate = function (reason) {
      generation++;
      Object.keys(timers).forEach(function (id) { clearT(timers[id].timer); });
      timers = {};
      gate.appending = false;
      if (ctrl) { try { ctrl.abort(); } catch (e) { /* already done */ } }
      newController();
      if (opts.onInvalidate) opts.onInvalidate(reason || "stop", generation);
      return generation;
    };
    gate.stop = function () {
      gate.stopped = true; gate.paused = false;
      return gate.invalidate("stop");
    };
    gate.resume = function () {
      gate.stopped = false; gate.paused = false;
      generation++;
      newController();
      return generation;
    };
    gate.begin = function () {
      gate.stopped = false; gate.paused = false;
      generation++;
      newController();
      return generation;
    };
    return gate;
  }


  // N5 real agent loop: observe actual scene -> choose one useful
  // decision/batch -> validate -> execute on the native host -> inspect
  // the rendered result -> typed feedback -> correct (bounded, after a
  // fresh observation) -> explain/question on canvas -> actual wait.
  // The caller supplies board-specific observe/choose/execute/inspect
  // (and optionally validate/explain/correct); this loop owns ordering,
  // the correction bound, abort/generation checks and the rule that a
  // missing/failed inspection is never ok/waiting. Progress events are
  // safe summaries only (round/ok/code), never raw model markers/text.
  function teachLoop(options) {
    options = options || {};
    var maxCorrections = options.maxCorrections == null ? 1
      : Math.max(0, Math.min(2, options.maxCorrections)); // max ONE repair
    var events = [];
    function emit(name, data) {
      var safe = { round: data && data.round || 0,
        ok: data && typeof data.ok === "boolean" ? data.ok : null,
        code: data && data.code ? String(data.code).slice(0, 60) : null,
        corrections: data && data.corrections || 0 };
      events.push(name);
      if (options.emit) options.emit(name, safe);
    }
    function stopped() {
      return !!((options.signal && options.signal.aborted) ||
        (options.isCurrent && !options.isCurrent()));
    }
    function knownIdsOf(state) {
      if (!state) return [];
      if (Array.isArray(state.ids)) return state.ids.slice(0, 80);
      var obs = state.observation || state;
      var ids = [];
      (obs.elements || []).forEach(function (e) { if (e && e.id) ids.push(e.id); });
      (obs.relations || []).forEach(function (r) { if (r && r.id) ids.push(r.id); });
      return ids.slice(0, 80);
    }
    function feedbackOf(source, state, fallbackCode) {
      var errors = (source && source.errors) ||
        (source && source.error ? [source.error] : []) ||
        (source && source.results
          ? source.results.filter(function (r) { return r && !r.ok && r.error; })
              .map(function (r) { return r.error; }) : []);
      return { ok: false,
        code: (source && source.code) || (errors[0] && errors[0].code) ||
          fallbackCode || "inspect_failed",
        errors: errors.slice(0, 6),
        known_ids: knownIdsOf(state),
        revision: state && (state.revision ||
          (state.observation && state.observation.revision)) || null,
        fix: (source && source.fix) ||
          errors.map(function (e) { return e.fix || e.message || e.code; })
            .filter(Boolean).join("; ") ||
          "observe the actual board, repair only what failed, then wait" };
    }
    function finish(out) {
      out.events = events.slice();
      emit(out.waiting ? "wait" : "failed",
        { round: out.rounds || 0, ok: !!out.ok, code: out.code || null,
          corrections: out.corrections || 0 });
      out.events = events.slice();
      return out;
    }
    function stopOut(state, action, result, corrections, rounds) {
      return finish({ ok: false, stopped: true, code: "stopped",
        state: state || null, action: action || null, result: result || null,
        inspection: null, corrections: corrections || 0, rounds: rounds || 0,
        feedback: feedbackOf({ code: "stopped",
          fix: "stopped by the learner; do not draw further" }, state, "stopped"),
        waiting: false });
    }
    // One observe/choose/validate/execute/inspect round. `pick` is the
    // choose/correct/explain callback for this round; feedback is the
    // typed result of the previous round (null first time).
    function round(pick, feedback, corrections, rounds, phase) {
      if (stopped()) return Promise.resolve(stopOut(null, null, null, corrections, rounds));
      if (!options.observe || !pick || !options.execute)
        return Promise.resolve(finish({ ok: false, code: "loop_unavailable",
          state: null, action: null, result: null, inspection: null,
          corrections: corrections, rounds: rounds,
          feedback: feedbackOf({ code: "loop_unavailable",
            fix: "observe/choose/execute host adapters are required" }, null),
          waiting: false }));
      return Promise.resolve().then(function () { return options.observe(); })
        .then(function (state) {
          emit("observe", { round: rounds + 1, ok: !!state, corrections: corrections });
          if (stopped()) return stopOut(state, null, null, corrections, rounds + 1);
          if (!state) throw { code: "observe_failed",
            fix: "the board scene is not readable; wait for it to mount, then observe again" };
          return Promise.resolve(pick(state, feedback)).then(function (action) {
            emit(phase === "explain" ? "explain" : feedback ? "correct" : "choose",
              { round: rounds + 1, ok: !!action, corrections: corrections });
            if (stopped()) return stopOut(state, action, null, corrections, rounds + 1);
            if (!action) { // explain phase may decline: nothing left to put on canvas
              if (phase === "explain")
                return finish({ ok: true, state: state, action: null, result: null,
                  inspection: { ok: true }, corrections: corrections,
                  rounds: rounds + 1, feedback: null, waiting: true });
              throw { code: "no_decision",
                fix: "choose one useful board action, or a wait/reply decision" };
            }
            var terminal = action.kind && action.kind !== "tool" &&
              !(action.actions && action.actions.length);
            // Validate BEFORE any mutation: caller's validator wins,
            // otherwise the typed board contract when the decision is typed.
            var validation = null;
            if (options.validate) validation = options.validate(action, state);
            else if (!terminal && (action.kind || action.actions))
              validation = validateBoardDecision(action,
                { knownIds: knownIdsOf(state),
                  revision: state.revision ||
                    (state.observation && state.observation.revision),
                  turnId: options.turnId });
            return Promise.resolve(validation).then(function (v) {
              var valid = !v || v.ok !== false;
              emit("validate", { round: rounds + 1, ok: valid,
                code: valid ? null : feedbackOf(v, state, "malformed_decision").code,
                corrections: corrections });
              if (stopped()) return stopOut(state, action, null, corrections, rounds + 1);
              if (!valid) return failRound(state, action, null, null,
                feedbackOf(v, state, "malformed_decision"), corrections, rounds + 1, phase);
              if (terminal) {
                // No mutation to inspect; the fresh observation above is
                // the evidence. Waiting is a real terminal, not a timer.
                return finish({ ok: true, state: state, action: action, result: null,
                  inspection: { ok: true, observation: state.observation || state },
                  corrections: corrections, rounds: rounds + 1,
                  feedback: null, waiting: true });
              }
              if (!options.inspect) {
                // Never execute a mutation nobody will inspect, and
                // never report it ok/waiting (N0 N5 fixture, promoted).
                return finish({ ok: false, code: "inspect_missing",
                  state: state, action: action, result: null, inspection: null,
                  corrections: corrections, rounds: rounds + 1,
                  feedback: feedbackOf({ code: "inspect_missing",
                    fix: "inspect the actual rendered scene after executing; " +
                      "missing inspection is not success" }, state, "inspect_missing"),
                  waiting: false });
              }
              return Promise.resolve().then(function () {
                return options.execute(action, state);
              }).then(function (result) {
                emit("execute", { round: rounds + 1,
                  ok: !(result && result.ok === false),
                  code: result && result.ok === false
                    ? feedbackOf(result, state, "action_failed").code : null,
                  corrections: corrections });
                if (stopped()) return stopOut(state, action, result, corrections, rounds + 1);
                return inspectRound(state, action, result, corrections, rounds + 1, phase);
              }, function (err) {
                emit("execute", { round: rounds + 1, ok: false,
                  code: (err && err.code) || "action_failed", corrections: corrections });
                if (stopped()) return stopOut(state, action, null, corrections, rounds + 1);
                // Still inspect: what actually landed decides the repair.
                return inspectRound(state, action, null, corrections, rounds + 1, phase,
                  feedbackOf(err, state, "action_failed"));
              });
            });
          });
        })
        .catch(function (err) {
          if (err && err.waiting !== undefined && err.events) return err;
          if (stopped()) return stopOut(null, null, null, corrections, rounds + 1);
          var fb = feedbackOf(err, null, "observe_failed");
          // A correction that itself fails must not mask the original
          // typed feedback with an empty error.
          if (feedback && !fb.errors.length) fb = feedback;
          return failRound(null, null, null, null, fb, corrections, rounds + 1, phase);
        });
    }
    function inspectRound(state, action, result, corrections, rounds, phase, execFeedback) {
      return Promise.resolve().then(function () {
        return options.inspect(result, state, action);
      }).then(function (inspection) {
        var ok = !!(inspection && inspection.ok) && !execFeedback &&
          !(result && result.ok === false);
        emit("inspect", { round: rounds, ok: ok,
          code: ok ? null : (execFeedback ||
            feedbackOf(inspection || result, state)).code,
          corrections: corrections });
        if (stopped()) return stopOut(state, action, result, corrections, rounds);
        if (!ok) return failRound(state, action, result, inspection,
          execFeedback || feedbackOf(inspection || result, state),
          corrections, rounds, phase);
        if (phase !== "explain" && options.explain) {
          // Explanation + question go ON the canvas through the same
          // observe/validate/execute/inspect cycle before waiting.
          return round(function (st2) {
            return options.explain(st2, result, action);
          }, null, corrections, rounds, "explain").then(function (out) {
            if (out && out.ok && out.waiting) {
              out.action = action; out.result = result;
              out.inspection = inspection;
            }
            return out;
          });
        }
        return finish({ ok: true, state: state, action: action, result: result,
          inspection: inspection, corrections: corrections, rounds: rounds,
          feedback: null, waiting: true });
      }, function (err) {
        emit("inspect", { round: rounds, ok: false,
          code: (err && err.code) || "inspect_failed", corrections: corrections });
        if (stopped()) return stopOut(state, action, result, corrections, rounds);
        return failRound(state, action, result, null,
          execFeedback || feedbackOf(err, state, "inspect_failed"),
          corrections, rounds, phase);
      });
    }
    function failRound(state, action, result, inspection, feedback, corrections, rounds, phase) {
      emit("feedback", { round: rounds, ok: false, code: feedback.code,
        corrections: corrections });
      if (stopped()) return stopOut(state, action, result, corrections, rounds);
      if (corrections >= maxCorrections)
        return finish({ ok: false, code: feedback.code, state: state,
          action: action, result: result, inspection: inspection,
          corrections: corrections, rounds: rounds, feedback: feedback,
          waiting: false });
      var pick = options.correct
        ? function (st2) { return options.correct(feedback, st2, result); }
        : function (st2) { return options.choose(st2, feedback); };
      // Correction re-observes first: repair against the actual scene,
      // never rerun a committed actionId blind.
      return round(pick, feedback, corrections + 1, rounds, phase);
    }
    return round(function (state, feedback) {
      return options.choose(state, feedback);
    }, null, 0, 0, "teach");
  }

  // F4: the model decides again after actual host evidence, not after a
  // pre-computed lesson/player step. All adapters are scoped to one turn.
  async function runBoardTeacher(options) {
    options = options || {};
    var maxRounds = Math.max(1, Math.min(18, options.maxRounds || 6));
    var maxCorrections = options.maxCorrections == null ? 1 :
      Math.max(0, Math.min(2, options.maxCorrections)); // max ONE repair
    var corrections = 0, feedback = null, seen = Object.create(null),
      actionIds = Object.create(null), events = [], rounds = 0;
    function current() {
      return !(options.signal && options.signal.aborted) &&
        (!options.isCurrent || options.isCurrent());
    }
    function emit(event, ok, code) {
      events.push(event);
      if (options.emit) options.emit(event, { round: rounds, ok: !!ok,
        code: code || null, corrections: corrections });
    }
    function finish(ok, code, terminal, evidence) {
      emit(ok ? (terminal === "ask" || terminal === "wait" ? "wait" : "done") : "failed", ok, code);
      return { ok: ok, code: code || null, stopped: code === "stopped",
        waiting: ok && (terminal === "ask" || terminal === "wait"),
        terminal: terminal || null, rounds: rounds, corrections: corrections,
        evidence: evidence || null, feedback: feedback, events: events.slice() };
    }
    function unwrap(state) { return state && (state.observation || state); }
    function ids(state) {
      var obs = unwrap(state) || {};
      return Array.isArray(state.ids) ? state.ids :
        (obs.elements || []).concat(obs.relations || []).map(function (e) { return e && e.id; }).filter(Boolean);
    }
    function rev(state) {
      var obs = unwrap(state);
      return obs && obs.revision != null ? obs.revision : state && state.revision;
    }
    function failed(error, state, fallback) {
      var errs = error && Array.isArray(error.errors) ? error.errors :
        [error && error.error || error || {}];
      var e = errs[0] || {};
      feedback = { ok: false, code: String(e.code || fallback || "action_failed").slice(0, 80),
        errors: errs.slice(0, 6).map(function (x) {
          return { code: String(x.code || fallback || "action_failed").slice(0, 80),
            message: String(x.message || x.fix || "Action could not be verified").slice(0, 300),
            recoverable: x.recoverable !== false };
        }), revision: rev(state), known_ids: state ? ids(state).slice(0, 100) : [],
        fix: "Use the current observation and repair only the failed action. Never replay successful mutations." };
      emit("feedback", false, feedback.code);
      if (e.recoverable === false || corrections >= maxCorrections) return false;
      corrections++;
      return true;
    }
    if (!options.turnId || !options.observe || !options.decide ||
        !options.execute || !options.inspect || !options.commitTerminal)
      return finish(false, "loop_unavailable");
    while (rounds++ < maxRounds && (!options.deadline || Date.now() < options.deadline)) {
      if (!current()) return finish(false, "stopped");
      var state, decision, stage = "observe_failed";
      try {
        state = await options.observe();
        if (!current()) return finish(false, "stopped");
        if (!state || rev(state) == null) throw { code: "observe_failed" };
        emit("observe", true);
        stage = "model_failed";
        decision = await options.decide(state, feedback);
        if (!current()) return finish(false, "stopped");
        emit("choose", !!decision);
        stage = "malformed_decision";
        var valid = validateBoardDecision(decision,
          { turnId: options.turnId, knownIds: ids(state), revision: rev(state) });
        if (!valid.ok) {
          if (!failed(valid, state, stage)) return finish(false, feedback.code);
          feedback.decisionId = decision?.decisionId || null;
          feedback.actionIds = (decision?.actions || []).map(function (a) { return a.actionId; });
          continue;
        }
        if (options.validate) {
          var extra = await options.validate(decision, state);
          if (!current()) return finish(false, "stopped");
          if (!extra || extra.ok !== true) {
            if (!failed(extra, state, stage)) return finish(false, feedback.code);
            continue;
          }
        }
        emit("validate", true);
        var actions = decision.actions || [];
        if (actions.some(function (a) { return actionIds[a.actionId]; })) {
          if (!failed({ code: "duplicate_action" }, state, stage)) return finish(false, feedback.code);
          continue;
        }
        if (options.reserveTerminal && rounds === maxRounds && (decision.kind === "tool" || decision.kind === "explain"))
          return finish(false, "round_limit");
        if (decision.kind === "tool") {
          if (!actions.length && !decision.tool) {
            if (!failed({ code: "empty_tool" }, state, stage)) return finish(false, feedback.code);
            continue;
          }
          // Record the attempts (not merely successes) so an ambiguous native
          // acknowledgment cannot cause a repeated mutation with the same id.
          actions.forEach(function (a) { actionIds[a.actionId] = true; });
          stage = "action_failed";
          var result = await options.execute(decision, state);
          if (!current()) return finish(false, "stopped");
          emit("execute", !!(result && result.ok === true));
          stage = "inspect_failed";
          var inspected = await options.inspect(result, state, decision);
          if (!current()) return finish(false, "stopped");
          var actual = inspected && inspected.observation;
          if (!result || result.ok !== true || !inspected || inspected.ok !== true ||
              !actual || actual.revision == null) {
            var repair = failed(inspected && inspected.ok === false ? inspected : result,
              actual ? { observation: actual } : state, stage);
            feedback.decisionId = decision.decisionId || null;
            feedback.actionIds = actions.map(function (a) { return a.actionId; });
            if (!repair)
              return finish(false, feedback.code);
            continue;
          }
          emit("inspect", true);
          // A repeated observation/result at same revision is no progress,
          // but a camera move or changed native revision can make it useful.
          var signature = JSON.stringify([decision.tool || null, actions.map(function (a) {
            return [a.op, a.payload];
          }), actual.revision, actual.viewport || null, result.appliedIds || []]);
          seen[signature] = (seen[signature] || 0) + 1;
          if (seen[signature] >= 3) {
            if (!failed({ code: "no_progress" }, { observation: actual }, stage))
              return finish(false, feedback.code);
            feedback.decisionId = decision.decisionId || null;
            feedback.actionIds = actions.map(function (a) { return a.actionId; });
            continue;
          }
          feedback = { ok: true, code: "verified", revision: actual.revision,
            appliedIds: (result.appliedIds || []).slice(0, 100),
            observation: actual, evidence: actual.evidence || null, tool: decision.tool || null,
            decisionId: decision.decisionId || null, actionIds: actions.map(function (a) { return a.actionId; }) };
          // Lookup adapter may return bounded data; never model-generated
          // proposed scene or secrets in lieu of host observation.
          if (typeof result.text === "string") feedback.text = result.text.slice(0, 3500);
          continue;
        }
        // Explanation may land on canvas then continue. Only a host-verified
        // ask/wait/reply/complete terminates the turn.
        stage = "terminal_unverified";
        var terminal = await options.commitTerminal(decision, state);
        if (!current()) return finish(false, "stopped");
        if (!terminal || terminal.ok !== true || !terminal.observation ||
            terminal.observation.revision == null) {
          if (!failed(terminal, state, stage)) return finish(false, feedback.code);
          if (decision.kind !== "explain") return finish(false, feedback.code);
          feedback.decisionId = decision.decisionId || null;
          feedback.actionIds = [];
          continue;
        }
        emit("terminal", true);
        if (decision.kind === "ask" || decision.kind === "wait") {
          var q = terminal.observation.question;
          if (!q || !q.id || !q.elementId || !ids({ observation: terminal.observation }).includes(q.elementId) ||
              (decision.kind === "ask" && String(q.text || "").trim() !== String(decision.question || "").trim())) {
            if (!failed({ code: "question_not_verified" }, state, stage)) return finish(false, feedback.code);
            continue;
          }
        }
        if (decision.kind !== "explain") return finish(true, null, decision.kind, terminal);
        feedback = { ok: true, code: "verified", revision: terminal.observation.revision,
          observation: terminal.observation, evidence: terminal.observation.evidence || null, appliedIds: terminal.appliedIds || [],
          decisionId: decision.decisionId || null, actionIds: [] };
      } catch (err) {
        if (!current()) return finish(false, "stopped");
        if (!failed(err, state, stage)) return finish(false, feedback.code);
      }
    }
    rounds = maxRounds;
    return finish(false, "round_limit");
  }

  // A reply the site cannot act on: an unknown or malformed [[tool]] tag, or an actions
  // block that is not valid JSON. Returns { error, clean } (clean: the reply with the bad
  // part taken out) or null. Tags inside code fences or `inline code` are examples, not
  // calls, and a bracketed phrase in prose ([[Page Name]]) is not a tool call either.
  var ASSIST_TOOLS = ["look", "open", "recall", "search", "read", "my", "admin", "run", "file", "helper", "check", "fetch", "lesson", "web", "mark", "remember", "agenda", "quiz",
    "ws.list", "ws.read", "ws.write", "ws.edit", "ws.append", "ws.delete", "ws.find", "ws.grep", "ws.outline"];
  // Learner Neoco (website help): look/lesson/web/open/recall + search/read/my reads + page actions
  // without draw/run. No admin/run/file/helper/check/fetch/ws tools - those are Assist (admin) only.
  var NEOCO_TOOLS = ["look", "open", "recall", "search", "read", "my", "lesson", "web", "mark", "remember", "agenda", "quiz"];
  // Weak-model tolerant actions JSON (mirrors tutor.mjs repairActionsJson): trailing
  // commas, single quotes, unquoted keys, truncated tail. The server normally repairs
  // first; this keeps an old-bundle/direct reply from costing a whole repair round.
  function repairActsJson(raw) {
    var t = String(raw == null ? "" : raw).trim(), list = null;
    for (var attempt = 0; attempt < 4 && list == null; attempt++) {
      try { var v = JSON.parse(t);
        list = Array.isArray(v) ? v : v && Array.isArray(v.actions) ? v.actions
          : v && Array.isArray(v.steps) ? v.steps : v && typeof v === "object" ? [v] : null;
      } catch (e) { /* repair below */ }
      if (list != null) break;
      var before = t;
      t = t.replace(/,\s*([}\]])/g, "$1")
        .replace(/'([^'\n]{0,200})'/g, function (m, x) { return '"' + x.replace(/"/g, '\\"') + '"'; })
        .replace(/([{,]\s*)([A-Za-z_][\w-]*)\s*:/g, '$1"$2":')
        .replace(/\bTrue\b/g, "true").replace(/\bFalse\b/g, "false").replace(/\bNone\b/g, "null");
      if (t === before) { var cut = t.lastIndexOf("},"); t = cut > 0 ? t.slice(0, cut + 1) + "]" : t + "}]"; }
    }
    if (!Array.isArray(list)) return null;
    var alias = { tap: "click", type: "fill", goto: "open", highlight: "point", select: "choose" };
    var out = list.filter(function (a) { return a && typeof a === "object"; }).map(function (a) {
      if (alias[a.do]) a.do = alias[a.do];
      if (!a.do) a.do = a.cmd ? "run" : a.boxes ? "draw" : a.text != null ? "fill" : a.to ? "open" : "point";
      return a;
    }).slice(0, 12);
    return out.length ? out : null;
  }
  var TOOL_ARG = { open: 240, recall: 200, search: 200, read: 200, my: 200, admin: 200, file: 300, helper: 400, fetch: 600 }; // longest argument the handler takes
  var TOOL_NEEDS = ["open", "recall", "search", "read", "my", "admin", "run", "file", "helper", "fetch",
    "ws.read", "ws.write", "ws.edit", "ws.append", "ws.delete", "ws.find", "ws.grep", "ws.outline"];
  function toolIssue(text, persona) {
    var tools = persona === "neoco" ? NEOCO_TOOLS : ASSIST_TOOLS;
    var src = String(text || ""), lines = src.split("\n"), fence = null, fenceMark = "`", fenceLen = 3, acts = null;
    function bad(what, clean) { return { error: what, clean: clean.replace(/\n{3,}/g, "\n\n").trim() }; }
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i], open = /^\s*(`{3,}|~{3,})([^\s`~]*)/.exec(line);
      if (fence) {
        if (open && open[1][0] === fenceMark && open[1].length >= fenceLen && !open[2]) {
          if (acts) { // the actions block just closed: it must be a JSON array of steps
            var list = repairActsJson(acts.join("\n").trim());
            if (!Array.isArray(list) || list.some(function (a) { return !a || typeof a !== "object" || typeof a.do !== "string"; })) {
              return bad("The ```actions block was not a JSON array of steps (each step an object with a \"do\"), so no step ran.",
                src.replace(/```[ \t]*actions[^\n]*\n[\s\S]*?```/i, ""));
            }
            if (persona === "neoco" && list.some(function (a) { return a.do === "draw" || a.do === "run"; })) {
              return bad("Neoco AI page actions cannot draw on a board or run terminal commands (that is AI Assist in the labs). Send the reply again without draw/run steps.",
                src.replace(/```[ \t]*actions[^\n]*\n[\s\S]*?```/i, ""));
            }
            acts = null;
          }
          fence = null;
        } else if (acts) acts.push(line);
        continue;
      }
      if (open) {
        fence = "code"; fenceMark = open[1][0]; fenceLen = open[1].length;
        if ((open[2] || "").toLowerCase() === "actions") acts = [];
        continue;
      }
      var bare = line.replace(/`[^`\n]*`/g, ""); // `inline code` may show a tag as an example
      var alone = /^\s*(?:(?:[-*+]|\d+[.)])\s+)?\[\[[^\]]*\]\]\s*$/.test(bare);
      var re = /\[\[([^\]\n]{1,2000})\]\]/g, m;
      while ((m = re.exec(bare))) {
        var inner = m[1].trim(), tm = /^([\w.-]+)\s*(?::([\s\S]*))?$/.exec(inner);
        var clean = src.replace(m[0], "");
        if (!tm) { if (alone) return bad("The tag [[" + inner.slice(0, 80) + "]] is not a tool call the site knows.", clean); continue; }
        var name = tm[1].toLowerCase(), arg = (tm[2] || "").trim(), colon = tm[2] != null;
        if (tools.indexOf(name) < 0) {
          if (alone || colon) return bad(persona === "neoco" && ASSIST_TOOLS.indexOf(name) >= 0
            ? "The [[" + name + "]] tool is not available to Neoco AI here (website help only), so it did nothing."
            : "There is no tool called \"" + name + "\" here, so [[" + inner.slice(0, 80) + "]] did nothing.", clean);
          continue;
        }
        if (name === "look" && colon && arg) return bad("[[look]] takes no argument; write it alone on its own line.", clean);
        if (TOOL_NEEDS.indexOf(name) >= 0 && (!colon || !arg) && (alone || colon)) return bad("The [[" + name + "]] tool needs an argument after a colon, like [[" + name + ": ...]].", clean);
        if (name === "ws.list" && !colon && alone) return bad("Write [[ws.list: folder]] with a colon (the folder may be empty).", clean);
        if (name === "helper" && arg && arg.length < 3) return bad("The [[helper: ...]] task is too short to run.", clean);
        if (TOOL_ARG[name] && arg.length > TOOL_ARG[name]) return bad("The argument of [[" + name + ": ...]] is too long (over " + TOOL_ARG[name] + " characters), so the site ignored it.", clean);
        if (name === "fetch" && arg && !/^https?:\/\/\S+$/.test(arg)) return bad("[[fetch: ...]] needs a whole http(s) address.", clean);
        if (name === "run" && arg && !/^[a-z+#]{1,20}$/i.test(arg)) return bad("[[run: ...]] takes only a language name, with the program in the fenced block after it.", clean);
      }
    }
    if (acts && !repairActsJson(acts.join("\n").trim()))
      return bad("The ```actions block was never closed, so no step ran.", src.replace(/```[ \t]*actions[^\n]*\n[\s\S]*$/i, ""));
    // an unclosed-but-parseable actions fence is salvaged, not a repair round
    return null;
  }
  var TOOL_FORMAT = "Valid tool tags, each alone on its own line: [[look]], [[open: page]], [[search: words]], [[read: key]], [[my: what]], " +
    "[[admin: what]], [[recall: words]], [[lesson: words]], [[web: words]], [[mark: exact sentence]], [[file: path]]. " +
    "Admin tools: [[run: language]] with the program in the fenced block after it, [[ws.list: folder]], [[ws.read: path]], [[ws.write: path]] " +
    "with one fenced block, [[fetch: https://...]], [[check]], [[helper: task]]. " +
    "Independent read tags ([[search:]], [[read:]], [[my:]], [[admin:]], [[recall:]], [[lesson:]], [[web:]]) may be combined in one reply, " +
    "up to 4, each on its own line: they run at once and their results come back together. " +
    "To act on the page, end with ONE ```actions fenced block holding a JSON array of steps, " +
    "for example [{\"do\":\"point\",\"ref\":3,\"say\":\"...\"},{\"do\":\"click\",\"ref\":7}].";
  var NEOCO_TOOL_FORMAT = "Valid tool tags, each alone on its own line: [[look]], [[open: page]], [[search: words]], [[read: key]], [[my: what]], " +
    "[[recall: words]], [[lesson: words]], [[web: words]], [[mark: exact sentence]]. " +
    "Independent read tags ([[search:]], [[read:]], [[my:]], [[recall:]], [[lesson:]], [[web:]]) may be combined in one reply, " +
    "up to 4, each on its own line: they run at once and their results come back together. " +
    "To act on the page, end with ONE ```actions fenced block holding a JSON array of steps (point/fill/click/check/choose/scroll/open/next; " +
    "never draw or run), for example [{\"do\":\"point\",\"ref\":3,\"say\":\"...\"},{\"do\":\"click\",\"ref\":7}].";

  // Preserve the tool precedence and request modes through the page adapter. The same loop serves
  // both personas: hooks.persona() is "neoco" (website help, modes neoco*) or "assist" (editor/DSA/
  // lab, modes assist*); hooks.mode(base) builds the mode for this persona ("" = the entry mode).
  function assistLoop(A, hooks) {
    function persona() { return hooks.persona && hooks.persona() === "neoco" ? "neoco" : "assist"; }
    function M(base) { return hooks.mode ? hooks.mode(base) : "assist" + (base ? "_" + base : ""); }
    function answered(j, mode, extra) {
      if (A.stopped) { A.stopped = false; return; } // the user pressed Stop
      if (j._status !== 200 || !j.text) { hooks.fail(j); return; }
      // Memory proposals (R2): server extracts [[remember:...]] into j.memory; strip any tag
      // that still arrives (older server) and parse it the same way. Proposals accumulate
      // across tool rounds and are offered for consent only on the final reply.
      // N6: only THIS reply's proposal counts; a proposal from an earlier
      // tool/repair round was provisional and is dropped, not accumulated.
      A.memProposals = (Array.isArray(j.memory) && j.memory.length) ? j.memory.slice(0, 1) : [];
      // P1 mastery/confusion: backend signals -> consent proposal (never auto-saved here)
      if (j.signals && (j.signals.confused || j.signals.failedCheck) && j.signals.topic &&
          !/^(quiz( me)?|test me|critique.*|review my.*|continue.*|simpler.*|deep|exam|eli5)\.?$/i.test(String(j.signals.topic).trim()))
        if (!A.memProposals.length) A.memProposals = [{ t: String(j.signals.topic).slice(0, 60), k: "confused",
          txt: "Still confused about " + String(j.signals.topic).trim().slice(0, 80) + " \u2014 reteach smaller, analogy first." }];
      j.text = String(j.text).replace(/\[\[\s*(?:agenda)\s*:[^\]]*\]\]/gi, "");
      j.text = String(j.text).replace(/\[\[\s*remember\s*:\s*([^\]]+)\]\]/gi, function (m, arg) {
        var parts = String(arg).split("|").map(function (x) { return x.trim(); });
        if (parts.length >= 3 && ["misconception", "preference", "mastered"].indexOf(parts[1].toLowerCase()) >= 0)
          if (!A.memProposals.length) A.memProposals = [{ t: parts[0].slice(0, 60), k: parts[1].toLowerCase(), txt: parts.slice(2).join("|").slice(0, 220) }];
        return "";
      }).trim();
      var issue = toolIssue(j.text, persona()); // a tool call the site cannot run: tell the model once and let it redo the reply
      if (issue) {
        if (!A.repaired) {
          A.repaired = true; A.note = "Fixing that step\u2026"; hooks.draw(true);
          var fix = { scope: "content", tool: "repair", title: "tool call repair",
            text: "Your last reply was NOT shown to the user and nothing in it ran, because it had a tool call the site cannot use: " + issue.error +
              "\n" + (persona() === "neoco" ? NEOCO_TOOL_FORMAT : TOOL_FORMAT) +
              "\nSend the whole reply again, corrected (the user has not seen any of it, so do not say \"as I said\"). If no tool is needed, just answer in words." +
              "\nYour reply was:\n" + j.text.slice(0, 3000) };
          hooks.post(M("data"), "repair: " + issue.error, { data: fix }).then(function (k) { answered(k, M(""), extra); }, function () { hooks.fail({ _status: 0 }); });
          return;
        }
        j.text = issue.clean || "I could not finish that step. Ask me again another way."; // already repaired once: show the words, drop the bad tag
      }
      var LOOK_RE = /\[\[\s*look\s*\]\]/i, wantLook = LOOK_RE.test(j.text); if (wantLook) j.text = j.text.replace(LOOK_RE, "").trim();
      // Resolve open before any other tool can save the text and start another round.
      var om = hooks.openPattern.exec(j.text);
      if (!om) { continueReply(j, mode, extra, wantLook); return; }
      var q = om[1].trim();
      j.text = hooks.replyText(j.text.replace(hooks.openPattern, ""));
      A.note = "Opening the page\u2026"; hooks.draw(true);
      return hooks.findOpen(q).then(function (o) {
        if (A.stopped) return;
        if (!o) {
          var lab = /^(?:devops[ -]?lab|devops|linux[ -]?lab|labx|lab)\s*:\s*/i;
          j.text = "I could not find a " + (lab.test(q) ? "lab" : "page") + " for \u201c" + q.replace(lab, "") + "\u201d. Tell me its name another way.";
          continueReply(j, mode, extra, false);
          return;
        }
        hooks.goTo(o, wantLook);
        continueReply(j, mode, extra, wantLook, o);
      }, function () { hooks.fail({ _status: 0 }); });
    }
    // ---- parallel read-only tools: several independent read tags in one reply (search / read / my / admin /
    //      recall / lesson / web) run at once and their results come back in ONE follow-up post, in the order
    //      the model asked for them. One round for the whole batch, at most 4 reads. Anything that acts -
    //      open, look, run, file, helper, check, fetch, mark, ws.*, an actions block - keeps the old sequential
    //      precedence below, and a single read tag behaves exactly as before.
    var READ_RE = /\[\[\s*(search|read|my|admin|recall|lesson|web)\s*:\s*([^\]\n]{1,240})\]\]/gi;
    var BLOCK_RE = /\[\[\s*(look|open|run|file|helper|check|fetch|mark|ws\.[\w]+)\b[^\]]*\]\]|```[ \t]*actions/i;
    function scanReads(text) { // read tags outside code fences and `inline code` (those are examples, not calls)
      var lines = String(text || "").split("\n"), fence = null, fenceMark = "`", fenceLen = 3, calls = [], blocked = false;
      lines.forEach(function (line) {
        var open = /^\s*(`{3,}|~{3,})([^\s`~]*)/.exec(line);
        if (fence) {
          if (open && open[1][0] === fenceMark && open[1].length >= fenceLen && !open[2]) fence = null;
          return;
        }
        if (open) { fence = "code"; fenceMark = open[1][0]; fenceLen = open[1].length; if ((open[2] || "").toLowerCase() === "actions") blocked = true; return; }
        var bare = line.replace(/`[^`\n]*`/g, "");
        if (BLOCK_RE.test(bare)) blocked = true;
        var m; READ_RE.lastIndex = 0;
        while ((m = READ_RE.exec(bare))) calls.push({ tool: m[1].toLowerCase(), arg: m[2].trim(), raw: m[0] });
      });
      return { calls: calls, blocked: blocked };
    }
    function stripReads(text) { // the reply with its read tags taken out (code examples keep theirs)
      var lines = String(text || "").split("\n"), fence = null, fenceMark = "`", fenceLen = 3;
      var out = lines.map(function (line) {
        var open = /^\s*(`{3,}|~{3,})([^\s`~]*)/.exec(line);
        if (fence) {
          if (open && open[1][0] === fenceMark && open[1].length >= fenceLen && !open[2]) fence = null;
          return line;
        }
        if (open) { fence = "code"; fenceMark = open[1][0]; fenceLen = open[1].length; return line; }
        return line.split(/(`[^`\n]*`)/g).map(function (part, i) { return i % 2 ? part : part.replace(READ_RE, ""); }).join("");
      });
      return out.join("\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    }
    // Run one batch. Returns true when the batch took the reply (or stripped it at the round limit, with
    // suppress set so the lesson/web markers do not start another round); false to fall through as before.
    function readBatch(j, mode, state) {
      if (!hooks.readOne) return false;
      var scan = scanReads(j.text);
      if (scan.blocked || scan.calls.length < 2) return false;
      var eligible = scan.calls.filter(function (c) { return c.tool !== "lesson" || mode === M(""); }); // a lesson lookup only from a plain answer, as before
      if (persona() === "neoco") eligible = eligible.filter(function (c) { return c.tool !== "admin"; }); // [[admin:]] is Assist-only
      if (eligible.length < 2) return false;
      if ((A.tools || 0) >= hooks.rounds()) { j.text = stripReads(j.text); state.suppress = true; return false; }
      var dd = dedupeReads(eligible), calls = [], extras = [], webs = 0;
      dd.calls.forEach(function (c) {
        if (calls.length >= 4) { extras.push(c); return; }
        if (c.tool === "web" && (A.webs || 0) + webs >= 3) { extras.push(c); return; } // at most 3 web searches a question, as before
        if (c.tool === "web") webs++;
        calls.push(c);
      });
      if (calls.length < 2) return false;
      A.tools = (A.tools || 0) + 1; // one round for the whole batch
      A.webs = (A.webs || 0) + webs;
      j.text = stripReads(j.text);
      hooks.addReply({ r: "a", t: j.text });
      A.note = "Reading " + calls.map(function (c) { return c.tool; }).join(", ") + "\u2026"; hooks.draw(true);
      Promise.all(calls.map(function (c) {
        return Promise.resolve().then(function () { return hooks.readOne(c); }).catch(function (e) {
          return { kind: "none", text: c.tool + " lookup for \u201c" + c.arg + "\u201d failed (" + String(e && e.message || e).slice(0, 120) + ")." };
        });
      })).then(function (parts) {
        if (A.stopped) return;
        var extra = {}, answerExtra = {}, dataParts = [], notes = [], scopeRank = { content: 1, mine: 2, admin: 3 }, scope = "content";
        if (extras.length) notes.push("Only the first reads ran; not run: " + extras.map(function (c) { return "[[" + c.tool + ": " + c.arg + "]]"; }).join(", ") + ". Ask again if you still need them.");
        if (dd.dupes.length) notes.push("Duplicate reads ran once: " + dd.dupes.map(function (c) { return "[[" + c.tool + ": " + c.arg + "]]"; }).join(", ") + ".");
        parts.forEach(function (p, i) {
          if (!p) return;
          if (p.kind === "data" && p.data) {
            if ((scopeRank[p.data.scope] || 1) > scopeRank[scope]) scope = p.data.scope;
            dataParts.push("## " + calls[i].tool + ": " + calls[i].arg + "\n" + capText(p.data.text, READ_CAPS[calls[i].tool] || 8000, calls[i].tool));
          } else if (p.kind === "lesson" && p.lesson) {
            if (!extra.lesson) { extra.lesson = p.lesson; answerExtra.go = p.go; answerExtra.ps = p.ps || []; }
            else { // two lesson lookups: one passage list, best score first, so [P1].. labels match the server's order
              var zipped = (extra.lesson.passages || []).map(function (x, k) { return { p: x, ps: (answerExtra.ps || [])[k] }; })
                .concat((p.lesson.passages || []).map(function (x, k) { return { p: x, ps: (p.ps || [])[k] }; }))
                .sort(function (a, b) { return (b.p.score || 0) - (a.p.score || 0); }).slice(0, 5);
              extra.lesson.passages = zipped.map(function (z) { return z.p; });
              answerExtra.ps = zipped.map(function (z) { return z.ps || { title: z.p.title, section: z.p.section }; });
              extra.lesson.text = extra.lesson.passages.length ? extra.lesson.passages[0].text : extra.lesson.text;
              extra.lesson.section = extra.lesson.passages.length ? extra.lesson.passages[0].section : extra.lesson.section;
            }
          } else if (p.kind === "web" && p.web) {
            if (!extra.web) extra.web = p.web;
            else {
              extra.web = { title: (extra.web.title + "; " + p.web.title).slice(0, 280), url: extra.web.url || p.web.url,
                text: capText(extra.web.text + "\n\n" + p.web.text, READ_CAPS.web, "web"), source: extra.web.source };
            }
            answerExtra.src = (answerExtra.src || []).concat(p.src || []).filter(function (s, k, all) {
              return all.findIndex(function (x) { return x.url === s.url; }) === k;
            }).slice(0, 6);
          } else if (p.kind === "recall") {
            extra.recall = capText((extra.recall ? extra.recall + "\n\n" : "") + String(p.recall || ""), READ_CAPS.recall, "recall");
          } else if (p.text) notes.push(p.text);
        });
        if (dataParts.length || notes.length) {
          var text = dataParts.join("\n\n");
          if (notes.length) text = (text ? text + "\n\n" : "") + notes.join("\n");
          extra.data = { scope: scope, tool: calls.map(function (c) { return c.tool; }).join("+").slice(0, 60),
            title: calls.map(function (c) { return c.tool + ": " + c.arg; }).join("; ").slice(0, 200), text: capText(text, 24000, "combined reads") };
        }
        if (answerExtra.ps && answerExtra.ps.length) A.citePs = answerExtra.ps;
        var label = calls.map(function (c) { return c.tool + ": " + c.arg; }).join("; ").slice(0, 300);
        var postMode = extra.data || extra.recall ? M("data") : extra.lesson ? M("lesson") : M("web");
        hooks.post(postMode, label, extra).then(function (k) { answered(k, M(""), answerExtra); }, function () { hooks.fail({ _status: 0 }); });
      });
      return true;
    }
    function continueReply(j, mode, extra, wantLook, opened) {
      var state = { suppress: false };
      if (wantLook && (A.round || 0) < hooks.rounds()) {
        A.round = (A.round || 0) + 1; A.look = true;
        hooks.addReply({ r: "a", t: j.text });
        if (opened) hooks.wait(1800).then(function () { if (!A.stopped) hooks.follow("You opened " + opened.t + ". Here is that page.", true); });
        else hooks.follow("Here is the page.", true);
        return;
      }
      if (!wantLook && readBatch(j, mode, state)) return; // several independent reads: together, one round
      var REC_RE = /\[\[\s*recall\s*:\s*([^\]\n]{1,200})\]\]/i, rcm = REC_RE.exec(j.text);
      if (rcm && (A.round || 0) < hooks.rounds()) { // it wants an earlier chat: look it up quietly and answer
        A.round = (A.round || 0) + 1; A.note = "";
        hooks.post(M("recall"), rcm[1].trim(), { recall: hooks.recallText(rcm[1]) }).then(function (k) { answered(k, M("")); }, function () { hooks.fail({ _status: 0 }); });
        return;
      }
      if (rcm) j.text = j.text.replace(REC_RE, "").trim();
      var dm = hooks.dataPattern.exec(j.text); // a read tool: search / read / my / admin (the admin decides what may be read; the server checks)
      if (dm && persona() === "neoco" && dm[1].toLowerCase() === "admin") { j.text = j.text.replace(hooks.dataPattern, "").trim(); dm = null; }
      if (dm && (A.tools || 0) < hooks.rounds()) {
        A.tools = (A.tools || 0) + 1; j.text = j.text.replace(hooks.dataPattern, "").trim();
        hooks.addReply({ r: "a", t: j.text });
        hooks.readTool(dm[1].toLowerCase(), dm[2].trim()); return;
      }
      if (dm) j.text = j.text.replace(hooks.dataPattern, "").trim();
      var rcc = persona() === "assist" ? hooks.runCall(j.text) : null; // run code (admin Assist only): the program stays visible in the chat, only the [[run: ...]] line goes
      if (rcc && (A.tools || 0) < hooks.rounds()) {
        A.tools = (A.tools || 0) + 1; j.text = j.text.replace(rcc.tag, "").trim();
        hooks.addReply({ r: "a", t: j.text });
        hooks.runCode(rcc); return;
      }
      var wsc = persona() === "assist" ? hooks.wsCalls(j.text) : { calls: [], text: j.text }; // workspace tools (admin Assist only)
      if (wsc.calls.length && (A.tools || 0) < hooks.rounds()) {
        A.tools = (A.tools || 0) + 1; j.text = wsc.text;
        hooks.addReply({ r: "a", t: j.text, ws: wsc.calls.map(function (c) { return c.op + " " + c.path; }) });
        hooks.runWs(wsc.calls); return;
      }
      var FILE_RE = /\[\[\s*file\s*:\s*([^\]\n]{1,300})\]\]/gi, fps = [], fm;
      while ((fm = FILE_RE.exec(j.text)) && fps.length < 5) { var fp0 = fm[1].trim(); if (fps.indexOf(fp0) < 0) fps.push(fp0); } // identical file reads run once
      if (fps.length) j.text = j.text.replace(FILE_RE, "").trim();
      if (fps.length && persona() === "assist" && hooks.st().repo && (A.round || 0) < hooks.rounds()) { // it asked for repository files: fetch them and ask again
        A.round = (A.round || 0) + 1;
        hooks.addReply({ r: "a", t: j.text });
        var rp1 = hooks.st().repo; A.note = "Reading " + fps.join(", ") + "\u2026"; hooks.draw(true);
        Promise.all(fps.map(function (pth) { return hooks.ghGet("gh=file&repo=" + encodeURIComponent(rp1.name) + "&ref=" + encodeURIComponent(rp1.ref || "") + "&path=" + encodeURIComponent(pth)).then(function (r) { return { path: pth, text: r._status === 200 ? (r.binary ? "(a binary file, " + r.size + " bytes)" : capText(r.text, 8000, "file " + pth) + (r.cut ? "\n\u2026 (cut by the server)" : "")) : "(" + (r.error || "could not read it") + ")" }; }); }))
          .then(function (rf) { hooks.post("assist_file", fps.join(", "), { repoFiles: rf }).then(function (k) { answered(k, "assist"); }, function () { hooks.fail({ _status: 0 }); }); });
        return;
      }
      var hlm = persona() === "assist" && mode !== "assist_helper" && /\[\[\s*helper\s*:\s*([^\]\n]{3,400})\]\]/i.exec(j.text); // a sub-task for a separate call (admin Assist only)
      if (hlm && hooks.isAdmin() && (A.tools || 0) < hooks.rounds()) {
        A.tools = (A.tools || 0) + 1;
        var hrest = j.text.slice(hlm.index + hlm[0].length), hblk = /^[^\S\n]*\n?```[^\n]*\n([\s\S]*?)\n?```/.exec(hrest), htask = hlm[1].trim();
        j.text = j.text.replace(hlm[0] + (hblk ? hblk[0] : ""), "").trim();
        hooks.addReply({ r: "a", t: j.text });
        A.note = "A helper is working on: " + htask.slice(0, 60) + "\u2026"; hooks.draw(true);
        hooks.post("assist_helper", htask, { history: [], files: [], selection: "", recall: "", repo: undefined, data: hblk ? { scope: "helper", tool: "helper", title: "the text for the helper", text: hblk[1] } : undefined })
          .then(function (k) {
            var hd = { scope: "helper", tool: "helper", title: "helper: " + htask.slice(0, 150), text: k._status === 200 && k.text ? "The helper's result for \u201c" + htask + "\u201d:\n" + capText(k.text, 8000, "helper") : "helper: no result (" + (k.error || k._status) + ")" };
            return hooks.post("assist_data", hd.title, { data: hd }).then(function (k2) { answered(k2, "assist"); });
          }).catch(function () { hooks.fail({ _status: 0 }); });
        return;
      }
      var ckm = persona() === "assist" && /\[\[\s*check(?:\s*:\s*[^\]\n]{0,200})?\s*\]\]/i.exec(j.text); // measure the page's layout (admin Assist only)
      if (ckm && hooks.isAdmin() && (A.tools || 0) < hooks.rounds()) {
        A.tools = (A.tools || 0) + 1; j.text = j.text.replace(ckm[0], "").trim();
        hooks.addReply({ r: "a", t: j.text });
        A.note = "Checking the layout of the page\u2026"; hooks.draw(true);
        var ckd = { scope: "check", tool: "check", title: "check " + (hooks.route()), text: capText(hooks.pageCheck(), 4000, "check") };
        hooks.post("assist_data", "check", { data: ckd }).then(function (k) { answered(k, "assist"); }, function () { hooks.fail({ _status: 0 }); });
        return;
      }
      var ftm = persona() === "assist" && /\[\[\s*fetch\s*:\s*(https?:\/\/[^\]\s]{4,600})\s*\]\]/i.exec(j.text); // read a whole web page (admin Assist only)
      if (ftm && hooks.isAdmin() && (A.tools || 0) < hooks.rounds()) {
        A.tools = (A.tools || 0) + 1; j.text = j.text.replace(ftm[0], "").trim();
        hooks.addReply({ r: "a", t: j.text });
        hooks.fetchUrl(ftm[1]); return;
      }
      var pa = hooks.parseActs(j.text), acts = pa ? pa.acts : null; if (pa) j.text = pa.text || "Done.";
      var L = hooks.lib(), mk = L ? L.markers(j.text) : { text: j.text };
      var m = { r: "a", t: hooks.replyText(mk.text) || (opened ? "Opening it for you." : "") };
      if (opened) m.op = opened;
      if (acts && acts.length) m.acts = acts;
      if (extra && extra.go) { m.go = extra.go; if (mk.mark) m.go.mark = mk.mark; }
      if (extra && extra.src) m.src = extra.src;
      if (extra && extra.ps && extra.ps.length) A.citePs = extra.ps;
      var willLookup = !state.suppress && ((mode === M("") && !!mk.lesson) || (!!mk.web && (A.webs || 0) < 3));
      if (A.citePs && A.citePs.length && !willLookup) m.ps = A.citePs; // the passages behind its [P1] citations, kept with the answer
      hooks.addReply(m);
      if (!willLookup && A.memProposals && A.memProposals.length && hooks.memoryPropose) {
        hooks.memoryPropose(A.memProposals.slice(0, 1)); A.memProposals = [];
      }
      if (!state.suppress && mode === M("") && mk.lesson) { hooks.lookLesson(mk.lesson); return; }
      if (!state.suppress && mk.web && (A.webs || 0) < 3) { A.webs = (A.webs || 0) + 1; hooks.lookWeb(mk.web); return; } // it may search again
      if (mode === M("") && !m.t) { hooks.fail({ _status: 0 }); return; }
      if (A.mini && !(acts && acts.length)) { A.mini = false; hooks.drawHead(); } // the task is done: the chat comes back to full size
      A.busy = false; A.note = ""; hooks.draw(true);
      if (acts && acts.length) hooks.runActs(acts, hooks.follow, A.msgs.length - 1);
      hooks.finish();
    }
    return answered;
  }

  // Recognize standalone calls and skip examples inside Markdown fences.
  var workspaceTools = ["ws.list", "ws.read", "ws.find", "ws.grep", "ws.outline", "ws.write", "ws.append", "ws.edit", "ws.delete", "ws.symbols", "ws.refs", "ws.rename"];
  var siteTools = ["sh", "check", "run", "fetch", "search", "read", "lesson", "my", "admin", "open", "look", "mark", "recall", "helper", "web", "file", "ask", "shot", "gh.branch", "gh.read", "gh.write", "gh.edit", "gh.pr", "gh.list", "gh.checks", "learn", "learn.list", "learn.forget", "helpers", "research", "review", "vm"];
  function parse(text) {
    var lines = String(text).split("\n"), fence = null, call, start, end;
    function block(at, label) {
      var open = /^\s*(`{3,}|~{3,})([^\s`~]*)\s*$/.exec(lines[at] || "");
      if (!open || (label && open[2].toLowerCase() !== label)) return null;
      for (var i = at + 1; i < lines.length; i++) {
        var close = lines[i].trim();
        if (close.length >= open[1].length && close.split("").every(function (c) { return c === open[1][0]; })) {
          return { text: lines.slice(at + 1, i).join("\n"), end: i + 1 };
        }
      }
      return null;
    }
    for (var i = 0; i < lines.length; i++) {
      var opening = /^\s*(`{3,}|~{3,})(.*)$/.exec(lines[i]);
      if (fence) {
        if (opening && opening[1][0] === fence[0] && opening[1].length >= fence.length && !opening[2].trim()) fence = null;
        continue;
      }
      if (opening) { fence = opening[1]; continue; }
      var match = /^\s*(?:(?:[-*+]|\d+[.)])\s+)?`?\[\[\s*([\w.-]+)\s*(?::\s*([^\]]*))?\]\]`?\s*$/.exec(lines[i]);
      if (!match) continue;
      var name = match[1].toLowerCase(), arg = (match[2] || "").trim();
      call = { op: name.slice(3), arg: arg }; start = i; end = i + 1;
      if (workspaceTools.indexOf(name) < 0 && !siteTools.includes(name)) call.error = "Unknown tool " + name + ". Available tools: " + workspaceTools.concat(siteTools).join(", ") + ".";
      if (siteTools.includes(name)) { call.op = name; call.site = true; }
      if (name === "ws.write" || name === "ws.append" || name === "ws.edit" || name === "run" || /^gh\.(?:write|edit|pr)$/.test(name)) {
        var first = block(end, /\.edit$/.test(name) ? "old" : "");
        var second = /\.edit$/.test(name) && first ? block(first.end, "new") : null;
        if (!first || (/\.edit$/.test(name) && !second)) call.error = "The required block for " + name + " is missing.";
        else if (second) { call.old = first.text; call.text = second.text; end = second.end; }
        else {
          call.text = first.text; end = first.end;
          var input = name === "run" && block(end, "input");
          if (input) { call.stdin = input.text; end = input.end; }
        }
      }
      if (name === "helper" || name === "helpers") {
        var context = block(end, "");
        if (context) { call.text = context.text; end = context.end; }
      }
      break;
    }
    if (!call && SL.assist && SL.assist.agentTools) {
      var actions = SL.assist.agentTools.parseActs(text);
      if (actions) return { text: actions.text, tool: { site: true, op: "actions", arg: "perform page actions", acts: actions.acts, text: JSON.stringify(actions.acts, null, 2) } };
      var code = SL.assistLib.blocks(text).find(function (b) { return b.edit; });
      if (code) return { text: text, tool: { site: true, op: "putCode", arg: "update the editor", text: code.code } };
    }
    return { text: call ? lines.slice(0, start).concat(lines.slice(end)).join("\n").trim() : text, tool: call };
  }

  // Keep the table bounded for large workspace files.
  function lineDiff(before, after) {
    var left = before ? before.split("\n") : [], right = after ? after.split("\n") : [], columns = right.length + 1; // an empty file has no lines (a new file shows only added lines)
    if (left.length * right.length > 400000) return null;
    var table = new Uint16Array((left.length + 1) * columns), i, j, out = [];
    for (i = left.length - 1; i >= 0; i--) {
      for (j = right.length - 1; j >= 0; j--) {
        var at = i * columns + j;
        table[at] = left[i] === right[j] ? 1 + table[at + columns + 1] : Math.max(table[at + columns], table[at + 1]);
      }
    }
    i = 0; j = 0;
    while (i < left.length || j < right.length) {
      if (i < left.length && j < right.length && left[i] === right[j]) { out.push(["same", left[i++]]); j++; }
      else if (i < left.length && (j === right.length || table[(i + 1) * columns + j] >= table[i * columns + j + 1])) out.push(["before", left[i++]]);
      else out.push(["after", right[j++]]);
    }
    return out;
  }

  SL.agent = { request: request, json: json, run: run, teachLoop: teachLoop, runBoardTeacher: runBoardTeacher, validateBoardDecision: validateBoardDecision, validateBoardResult: validateBoardResult, parseBoardEnvelope: parseBoardEnvelope, cleanTeacherSession: cleanTeacherSession, migrateTeacherSession: migrateTeacherSession, classifyLearnerTurn: classifyLearnerTurn, questionPreference: questionPreference, parseCheckGrade: parseCheckGrade, applyCheckGrade: applyCheckGrade, commitPendingCheck: commitPendingCheck, recordTeacherAction: recordTeacherAction, beginTeacherTurn: beginTeacherTurn, pauseTeacherSession: pauseTeacherSession, resumeTeacherSession: resumeTeacherSession, stopTeacherSession: stopTeacherSession, resetTeacherSession: resetTeacherSession, createTurnGate: createTurnGate, TEACHER_PHASES: TEACHER_PHASES, CHECK_GRADE_OUTCOMES: CHECK_GRADE_OUTCOMES, parse: parse, assistLoop: assistLoop, lineDiff: lineDiff, partialView: partialView, stripLessonTags: stripLessonTags, lessonStripper: lessonStripper, scrubLeaks: scrubLeaks, cleanText: cleanText, normText: normText, isRetryable: isRetryable, RETRY_DELAYS: RETRY_DELAYS, toolIssue: toolIssue, repairActsJson: repairActsJson, capText: capText, dedupeReads: dedupeReads, READ_CAPS: READ_CAPS, NEOCO_TOOLS: NEOCO_TOOLS };
})(window.SL = window.SL || {});
