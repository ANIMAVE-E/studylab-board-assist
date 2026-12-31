/* Study Lab board DSL compiler (Excalidraw Assist).
   The model emits semantics only, inside [[draw]] ... [[/draw]]; this
   deterministic compiler owns ALL geometry and expands the spec into
   Excalidraw element skeletons (the shape convertToExcalidrawElements
   accepts) grouped by teaching step. Never let the model emit raw
   Excalidraw JSON or coordinates: ~15 tokens/node here vs 300-600 raw.
   Which tool for which need is written out in brain/KIRO-HARNESS.md S5.1
   (32-row census); this compiler is the rendering half of that table.
   Clarity wins: right tool per need only, minimal clutter, readable at
   phone width (443px) via spacing + camera chapters, never shrink-to-fit.

   Grammar (one statement per line, or separated by ";"):
     title: Load Balancer
     layout: lr | tb | array | list | tree   (default lr)
     step: :: narration for this step        (step1:/step2: also accepted)
     user((Users))                           ellipse (person/start/state)
     lb[Load Balancer|service]               rectangle, kind = palette
     cache{Cache hit?}                       diamond (decision, label exits)
     api(API Gateway)                        rounded rectangle (soft step)
     note: sticky note text                  sticky (remember-this, <=2)
     sticky warn[Watch out]                  sticky with id
     text cap[Figure 1]                      standalone text (caption)
     sketch curve[Growth curve]              freedraw (curve/underline/circle, max 1)
     path/curve/poly id #color w4 fill #color: x,y x,y ...   free sketch stroke
       (1000x700 canvas; curve=smooth, poly=closed filled shape)
     pencil/pen/stroke id ...: x,y ...  pencil aliases (tapered pressure)
     line id ...: x,y ...   straight connector   arrow id ...: x,y x,y
       (free arrow; `both` = two heads, `smooth` = curved shaft)
     star/hexagon/pentagon id ... at cx,cy 120x120   generated shapes
     stroke modifiers: dotted, closed, smooth, rough0|1|2, flat (no taper)
     ellipse/circle/rect/diamond/triangle id #color fill #color at cx,cy 120x80
     text id #color at x,y size28: words     free sketch label
     image shot[Login screen]                image placeholder (dashed box)
     frame zone[Backend] {api, db}           frame = chapter block
     a -> b   arrow (compiler routes: straight if adjacent+aligned,
              elbow/bended through inter-layer channels otherwise)
     a ->|label| b   labelled arrow   a ~> b  curved (return/self-loop)
     a -.-> b dashed = return/feedback (routed in the return lane,
              excluded from layering)   a ==> b thick   a <-> b both ways
     a -- b   plain line (undirected relation)
     group: a, b   group elements (student moves them together)
     front: a / back: a   layer order within the reveal
   Kinds: client service server db cache queue note (palette +
   customData.slKind). Modifiers: |service+dashed, +bold, +faded.
   Model dialect is normalised: [(URL Store)] -> label "URL Store",
   kind inferred (cache/redis->cache, store/db->db, queue->queue, ...).
   Chained edges expand. Nodes may be declared inline in an edge.
   Actions (Assist's board tools, executed by the client player):
     highlight: a, b   scene-native emphasis outline pulse
     laser: a / point: a   laser-pointer ring+dot pulse, narration order
     zoom: a, b | all  camera fit (insets + zoom clamp, host side)
     erase: a, b       eraser: remove wrong/outdated elements (host)
     lasso: a, b, c    lasso-select a subset to compare/move (host)
     clear:            wipe the board before this step (undoable, host)
     dedupe:           remove duplicate copies, keep first of each
   Every tool by need, never forced (clarity wins): frame=section,
   rectangle=component, diamond=decision, ellipse=person/state,
   arrow=flow, line=undirected, freedraw sketch=curve/emphasis only,
   text=caption, sticky=remember-this, eraser=remove wrong idea,
   laser=point in narration order, lasso=group a subset.
   Student-only, deliberately NOT in the DSL: embeddable/iframe,
   magicframe/TTD generation, library insert, hyperlinks, hand pan,
   undo/redo/duplicate. Embed syntax is rejected with an error so
   the repair round can fix it, never silently rendered.
   Layout: SCC-aware (DFS back-edges + dashed = return edges, excluded
   from layering, routed NEAR-SIDE: a return leaves the source's upstream
   face and enters the target's downstream face, so an adjacent return is
   a short parallel shaft in the same channel as its forward arrow and
   only a multi-layer return takes a lane above/below the block, entering
   the near face -- never wrapping round the far side), longest-path layers,
   barycenter ordering both ways with dummy nodes for long edges,
   spacing grid (GAP_MAIN/GAP_CROSS), constructive no-overlap (disjoint
   layer intervals + cross cursor), measured/wrapped labels with
   diamond/ellipse inscribed sizing, distinct ports (26px spacing, node
   cross-size grows to fit its busiest face; parallel edges get distinct
   ports AND distinct channel lanes), edge labels at fontSize 20 (10px
   effective at the 0.5 step-zoom floor) wrapped narrow, placed by
   hard-rejecting any candidate that overlaps a box/label/title or is
   crossed by another shaft, with an expanding grid search as the render
   fallback so a label is never rendered inside a box. Duplicate labels
   are deduped before layout (same-label nodes merge, fan-out/fan-in
   edge labels and edge labels repeating an endpoint box are shown
   once; the duplicate "Split" defect). Bounds are the true point/rect
   union including the diagram title and frame (chapter) names, so a
   fit/overview using them never clips a title. Frame-as-chapter
   blocks (disjoint by construction). verifyGeometry() proves the result
   (incl. label-vs-label); compile() repairs by expanding gaps (<=3
   rounds, keeps the fewest-issue build) and otherwise returns warnings,
   never throws. No caps: any number of elements/steps, labels and
   notes of any length (the box grows/wraps to fit its text), ids of
   any length/alphabet, and unrecognised lines are salvaged as free
   text on the board instead of being rejected. */
(function (root) {
  "use strict";

  var MAX_ELEMENTS = Infinity, MAX_STEPS = Infinity, MAX_LABEL = Infinity, MAX_RECT_LABEL = Infinity, MAX_NARRATION = Infinity, MAX_NOTE = Infinity, MAX_TEXT = Infinity; // no limits: boxes/steps grow to fit
  var GAP_MAIN = 128, GAP_CROSS = 64;
  // Fixed A4 pages (user 2026-12-31): board is pages, not infinite scatter.
  // Page i at (0, i*(PAGE_H+PAGE_GAP)); all new work lands inside a page,
  // page full -> next page. Minimap/camera/nav use the same bounds.
  var PAGE_W = 1600, PAGE_H = 2263, PAGE_GAP = 140, PAGE_MARGIN = 56;
  function pageOrigin(i){return {x:0,y:i*(PAGE_H+PAGE_GAP)};}
  function pageOfPoint(x,y){ if(x<-PAGE_GAP||x>PAGE_W+PAGE_GAP||y<-PAGE_GAP) return -1;
    var i=Math.floor(y/(PAGE_H+PAGE_GAP)); var o=pageOrigin(i);
    return (y>=o.y-PAGE_GAP/2&&y<=o.y+PAGE_H+PAGE_GAP/2)?i:-1; } // wide channels: arrow shafts/labels never collide between boxes
  var PORT_SPACING = 34, EDGE_LABEL_FONT = 22;
  function blood() { // Blood WASM board-tools core, JS fallback everywhere
    try { var b = typeof globalThis !== "undefined" && globalThis.SLBloodLayout;
      return b && b.isReady() && b.enabled() ? b : null; } catch (e) { return null; } } // 22*0.5 step zoom = 11px effective min at 443px
  // Pastel fills readable on the light paper and the dark/AMOLED board
  // (Excalidraw dark mode inverts colours; label text is pinned dark so
  // it inverts to light-on-dark-fill, never orange-on-brown). Plain
  // boxes also carry a light fill, never transparent: a transparent
  // box's dark letters vanish on the dark canvas wherever the invert
  // filter does not reach (trace overlay, exports, minimap).
  var PALETTE = {
    client:  { bg: "#a5d8ff", stroke: "#1971c2" },
    service: { bg: "#ffd8a8", stroke: "#d9480f" },
    db:      { bg: "#b2f2bb", stroke: "#2b8a3e" },
    cache:   { bg: "#e5dbff", stroke: "#6741d9" },
    queue:   { bg: "#fff3bf", stroke: "#e67700" },
    server:  { bg: "#ffc9c9", stroke: "#c92a2a" },
    note:    { bg: "#ffec99", stroke: "#f08c00" },
    plain:   { bg: "#f1f3f5", stroke: "#343a40" }
  };
  var ID_RE = /^[\p{L}\p{N}_][\p{L}\p{N}_.\-]*$/u; // any length, any alphabet, digits allowed

  var LABEL_BREAK = "\u0002";
  function protectBreaks(s, actualNewline) {
    // Decode KNOWN escaped whitespace first (\\n, \n, \t, \r) so the
    // TeX/markdown scrub can never eat the following word ("a\tb" ->
    // "a b", never "a"); an ordinary letter n is never touched
    // ("DNSnResolver" stays one word -- it is not an escape).
    var t = String(s == null ? "" : s).replace(/<br\s*\/?>/gi, LABEL_BREAK)
      .replace(/\\\\n/g, LABEL_BREAK).replace(/\\n/g, LABEL_BREAK)
      .replace(/\\t(?!(?:imes|extbf|extit|ext|heta|au|ilde)\b)/g, " ").replace(/\\r(?!(?:ightarrow|ight|ho)\b)/g, LABEL_BREAK);
    return actualNewline === false ? t : t.replace(/\r\n|\r|\n/g, LABEL_BREAK);
  }
  // Grapheme clusters (Hindi matras, ZWJ emoji, flags) are one visible
  // unit: wrapping/measuring must never split them or count each
  // combining mark as a full-width letter.
  function graphemes(str) {
    var t = String(str == null ? "" : str);
    try {
      if (typeof Intl !== "undefined" && Intl.Segmenter)
        return Array.from(new Intl.Segmenter(undefined,
          { granularity: "grapheme" }).segment(t), function (x) { return x.segment; });
    } catch (e) { /* fall through to code points */ }
    return Array.from(t);
  }
  function clean(s, cap) {
    var t = protectBreaks(s).replace(/[^\S\u0002]+/g, " ")
      .replace(/\s*\u0002\s*/g, LABEL_BREAK).replace(/^\u0002+|\u0002+$/g, "").trim();
    if (cap && t.length > cap) { // oversized: word-boundary cut + ellipsis
      var cut = t.slice(0, cap - 1);
      var at = Math.max(cut.lastIndexOf(" "), cut.lastIndexOf(LABEL_BREAK));
      t = (at > cap * 0.4 ? cut.slice(0, at) : cut).replace(/\u0002+$/, "").trim() + "\u2026";
    }
    return t.split(LABEL_BREAK).join("\n");
  }
  function snap(v) { return Math.round(v / 4) * 4; }
  // The player card owns "Step x / y" (single source): a model narration
  // that repeats its own numbering ("Step 2/4: ...", often off by one
  // against the compiled steps) must not duplicate or contradict it.
  // Raw-leak scrub (live fault: `Step [Recap]{...} objectives ]]` reached
  // chat/captions verbatim). Model DSL/marker fragments must never render
  // as prose: whole [[...]] markers, unterminated streaming markers,
  // stray ]], frame/member fragments ([Recap]{a,b}), node declarations
  // (id[Label|kind]) and bare DSL lines (step: ::, title:, arrows between
  // ids) are removed line by line. A line that is only a fragment plus a
  // stray word or two ("... objectives ]]") dies whole; a real sentence
  // that merely mentions a fragment keeps its words. Legit prose survives:
  // "Step 1: do X.", "Note: remember Y", markdown links, "A -> B means..".
  // Markdown/LaTeX -> clean plain words (fix-long3 B): captions, chat,
  // history, titles and labels render as plain text, so **bold**, ##,
  // $$...$$, \frac{a}{b} etc must never reach the student raw. Meaning
  // is kept in words/symbols: \frac{2B}{86400} -> 2B/86400, \times -> x
  // sign, x_{max} -> x_max, [text](url) -> text. Legit plain text
  // survives: prices ($5), snake_case, a * b, Step 1: do X.
  var TEX_SYMBOLS = { times: "\u00d7", cdot: "\u00b7", div: "\u00f7", pm: "\u00b1",
    le: "\u2264", leq: "\u2264", ge: "\u2265", geq: "\u2265", ne: "\u2260", neq: "\u2260",
    approx: "\u2248", sim: "~", to: "\u2192", rightarrow: "\u2192", leftarrow: "\u2190",
    Rightarrow: "\u21d2", infty: "\u221e", sum: "\u03a3", prod: "\u03a0",
    alpha: "\u03b1", beta: "\u03b2", gamma: "\u03b3", delta: "\u03b4",
    epsilon: "\u03b5", theta: "\u03b8", lambda: "\u03bb", mu: "\u03bc",
    pi: "\u03c0", sigma: "\u03c3", tau: "\u03c4", phi: "\u03c6", omega: "\u03c9",
    Delta: "\u0394", Sigma: "\u03a3", Omega: "\u03a9", in: "\u2208",
    subset: "\u2282", cup: "\u222a", cap: "\u2229", forall: "\u2200",
    exists: "\u2203", sqrt: "sqrt", log: "log", ln: "ln", exp: "exp",
    min: "min", max: "max", deg: "\u00b0", circ: "\u00b0", bullet: "\u2022",
    checkmark: "\u2713", ldots: "\u2026", dots: "\u2026", quad: " ", qquad: "  " };
  function texPlain(t) {
    var prev;
    do { prev = t;
      t = t.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "$1/$2");
    } while (t !== prev);
    t = t.replace(/\\sqrt\s*(?:\[[^\]]*\])?\s*\{([^{}]*)\}/g, "sqrt($1)");
    do { prev = t;
      t = t.replace(/\\(?:text|textbf|textit|mathbf|mathrm|mathit|operatorname|mbox|boxed|hat|bar|vec|tilde|overline|underline)\s*\{([^{}]*)\}/g, "$1");
    } while (t !== prev);
    t = t.replace(/\\(?:left|right|big|Big|bigg|Bigg|displaystyle|limits|nolimits)\b/g, "");
    t = t.replace(/\\([A-Za-z]+)/g, function (m, name) {
      return Object.prototype.hasOwnProperty.call(TEX_SYMBOLS, name) ? TEX_SYMBOLS[name] : " ";
    });
    t = t.replace(/\\([%&#$_])/g, "$1").replace(/\\[{}]/g, "")
      .replace(/\\\\/g, " ").replace(/\\[,;:! ]/g, " ").replace(/\\/g, " ");
    t = t.replace(/\^\{([^{}]*)\}/g, "^$1").replace(/_\{([^{}]*)\}/g, "_$1");
    return t;
  }
  function scrubPlain(text) {
    var t = protectBreaks(text, false);
    t = t.replace(/\$\$([\s\S]*?)\$\$/g, function (_m, body) { return texPlain(body); });
    t = t.replace(/\\\[([\s\S]*?)\\\]/g, function (_m, body) { return texPlain(body); });
    t = t.replace(/\\\(([\s\S]*?)\\\)/g, function (_m, body) { return texPlain(body); });
    t = t.replace(/\$([^$\n]{1,120})\$/g, function (m, body) {
      return /[\\^_=+<>|]/.test(body) || /^[A-Za-z]$/.test(body.trim())
        ? texPlain(body) : m;
    });
    t = texPlain(t);
    var out = [];
    t.split("\n").forEach(function (raw) {
      var line = raw;
      if (/^\s*```/.test(line)) return;
      if (/^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(line) && /-/.test(line)) return;
      line = line.replace(/^\s{0,3}#{1,6}\s+/, "").replace(/(^|\s)#{2,6}\s+/g, "$1")
        .replace(/^\s*>\s?/, "")
        .replace(/^(\s*)[-*+]\s+/, "$1\u2022 ")
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/\[([^\]]+)\]\((?:[^)]*)\)/g, "$1")
        .replace(/\*\*\*([^*]+)\*\*\*/g, "$1")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/__([^_]+)__/g, "$1")
        .replace(/~~([^~]+)~~/g, "$1")
        .replace(/(^|[^*\w])\*([^*\n]+)\*(?=[^*\w]|$)/g, "$1$2")
        .replace(/(^|[^_\w])_([^_\n]+)_(?=[^_\w]|$)/g, "$1$2")
        .replace(/`([^`\n]+)`/g, "$1")
        .replace(/<\/?(?:b|strong|i|em|code|span|br)\s*\/?>/gi, " ");
      if (/^\s*\|.*\|\s*$/.test(line))
        line = line.trim().replace(/^\||\|$/g, "").split("|")
          .map(function (c) { return c.trim(); }).filter(Boolean).join(" \u00b7 ");
      out.push(line.replace(/[ \t]{2,}/g, " ").replace(/ +([.,;:!?])/g, "$1"));
    });
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim()
      .split(LABEL_BREAK).join("\n");
  }
  function scrubLeaks(text) {
    var t = scrubPlain(text);
    t = t.replace(/\[\[\s*(?:draw|lesson|board)\s*\]\][\s\S]*?\[\[\s*\/(?:draw|lesson|board)\s*\]\]/gi, "\n");
    t = t.replace(/<\s*(?:draw|lesson)\s*>[\s\S]*?<\s*\/\s*(?:draw|lesson)\s*>/gi, "\n");
    t = t.replace(/<\s*(?:draw|lesson)\s*>[\s\S]*$/i, ""); // still streaming
    var out = [];
    t.split("\n").forEach(function (raw) {
      var line = raw.trim();
      if (!line) { out.push(""); return; }
      // bare DSL statement lines (never learner prose)
      if (/^(?:title|layout)\s*:/i.test(line) ||
          /^step\s*\d*\s*(?:::|:\s*::)/i.test(line) ||
          /^step\s*\d*\s*[:\-]?\s*[\[{]/i.test(line) ||
          /^(?:highlight|hl|laser|point|zoom|group|front|back|erase|eraser|lasso|select|dedupe)\s*:\s*[\w,\s]*$/i.test(line) ||
          /^(?:clear|reset|clear-board|reset-canvas|clear-all)\s*:?\s*(?:all|board|canvas|everything)?\s*$/i.test(line) ||
          /^frame\s+\w+\s*(?:\[[^\]]*\]|\{[^}]*\})?\s*(?:\{[^}]*\})?\s*;?$/i.test(line) ||
          /^[A-Za-z][\w-]*\s*(?:\(\([^)]*\)\)|\[[^\]]*\]|\{[^}]*\}|\([^)]*\))\s*(?:\{[^}]*\})?\s*;?$/.test(line) ||
          // arrow between bare ids / node decls, no sentence around it
          (/^[\w\s\[\]{}()|.-]+(?:->|~>|-.->|==>|<->|--)[\w\s\[\]{}()|.-]+;?$/.test(line) &&
           (/[\[{|]/.test(line) || line.split(/\s+/).length <= 7)) ||
          /^\[\[[^\]]*\]\]$/.test(line) || /^\]\]+$/.test(line)) return;
      var hadFragment = false;
      var scrubbed = line
        .replace(/\[\[[^\]]*\]\]/g, function () { hadFragment = true; return " "; })
        .replace(/\[\[[^\]]*$/, function () { hadFragment = true; return " "; }) // streaming tail
        .replace(/\bframe\s+\w+\s*\[[^\]]*\]\s*(?:\{[^}]*\})?/gi,
          function () { hadFragment = true; return " "; })
        .replace(/(?:\bstep\s*\d*\s*[:\-]?\s*)?\[[^\]\n]{1,80}\]\s*\{[^}\n]*\}/gi,
          function () { hadFragment = true; return " "; }) // [Recap]{a,b,c}
        .replace(/^step\s*\d*\s*[:\-]?\s*\[[^\]\n]{1,80}\]\s*/i,
          function () { hadFragment = true; return ""; }) // Step [Recap] ...
        .replace(/\b[A-Za-z][\w-]*\[[^\]\n]*\|[^\]\n]*\]/g,
          function () { hadFragment = true; return " "; }) // id[Label|kind]
        .replace(/\{\s*[A-Za-z][\w-]*(?:\s*,\s*[A-Za-z][\w-]*)+\s*\}/g,
          function () { hadFragment = true; return " "; }) // {member, list}
        .replace(/\]\]+|\[\[+/g, function () { hadFragment = true; return " "; })
        .replace(/\s+/g, " ").replace(/ +([.,;:!?])/g, "$1").trim();
      if (hadFragment) scrubbed = scrubbed.replace(/([.!?])\s+\w+$/, "$1");
      if (!scrubbed) return;
      // fragment + stray leftover words, no sentence: drop the whole line
      if (hadFragment && !/[.!?]$/.test(scrubbed) &&
          scrubbed.split(/\s+/).length <= 3) return;
      out.push(scrubbed);
    });
    return scrubPlain(out.join("\n"));
  }
  function cleanNarration(t) {
    return clean(scrubLeaks(t), MAX_NARRATION)
      .replace(/^step\s*\d+\s*(?:\/|of)\s*\d+\s*[:.\-\u2013\u2014]?\s*/i, "")
      .replace(/^step\s*\d+\s*[:.\-\u2013\u2014]\s*/i, "");
  }

  // Label identity for dedupe/verifier: case/space/punctuation-blind,
  // so "Split", " split " and "Split:" are the same label.
  function normLabel(s) {
    return String(s == null ? "" : s).toLowerCase().replace(/\s+/g, " ")
      .trim().replace(/[:.!?]+$/, "");
  }
  // Excalidraw draws a frame's name above its rect, single line, at
  // ~14-16px. Reserve/measure at 16px + padding so chapter titles are
  // never clipped by the frame edge or the camera fit. (measure() is a
  // hoisted declaration below.)
  function frameTitleW(name) { return Math.ceil(measure(String(name || ""), 16)) + 16; }

  // Conservative Excalifont width estimate (px per char at fontSize 20,
  // scaled linearly), x1.12 safety. Calibrated wide so wrapped labels
  // fit their box instead of running edge-to-edge (screenshot defect).
  function charW(ch, fontSize) {
    // One grapheme cluster: combining marks/ZWJ add no width, emoji and
    // CJK are double-width, Devanagari clusters measure as one syllable.
    var cp = ch.codePointAt(0) || 0;
    var w;
    if (/^[\u0300-\u036f\u093c\u0941-\u0948\u094d\u0951-\u0957\u0962\u0963\u200d\ufe0f]+$/.test(ch)) w = 0;
    else if (cp >= 0x1f300 || (cp >= 0x1100 && cp <= 0x11ff) ||
             (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) ||
             (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe6f) ||
             (cp >= 0xff00 && cp <= 0xff60)) w = 20;
    else if (cp >= 0x0900 && cp <= 0x097f) w = 11.5; // Devanagari syllable
    else w = /[iljtf.,:;|' ]/.test(ch) ? 5.6 : /[mwMW@%]/.test(ch) ? 17.5
      : /[A-Z0-9]/.test(ch) ? 12.4 : /[()]/.test(ch) ? 7.2 : 10.6;
    return w * (fontSize / 20) * 1.12;
  }
  function measure(text, fontSize) {
    var w = 0;
    graphemes(text).forEach(function (g) { w += charW(g, fontSize); });
    return w;
  }
  // Greedy wrap to <=maxChars/line, <=maxLines; explicit \n in the label
  // so the text engine never decides wrapping on its own.
  function wrapLabel(label, maxChars, maxLines) {
    var lines = [];
    String(label == null ? "" : label).split("\n").forEach(function (segment) {
      var words = segment.split(/\s+/).filter(Boolean), cur = "";
      if (!words.length) return;
      words.forEach(function (word) {
        while (graphemes(word).length > maxChars) {
          if (cur) { lines.push(cur); cur = ""; }
          var gs = graphemes(word);
          lines.push(gs.slice(0, maxChars).join(""));
          word = gs.slice(maxChars).join("");
        }
        if (!cur) cur = word;
        else if (graphemes(cur + " " + word).length <= maxChars) cur += " " + word;
        else { lines.push(cur); cur = word; }
      });
      if (cur) lines.push(cur);
    });
    if (!lines.length) lines = [String(label == null ? "" : label)];
    var truncated = false;
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] += "\u2026"; truncated = true; }
    return { text: lines.join("\n"), lines: lines, truncated: truncated };
  }
  // Edge label box: balanced wrap, <=2 lines whenever possible (3 only
  // for very long labels) so "Timeout: window halves, cwnd resets"
  // never stacks 4 narrow lines far from its shaft.
  function edgeLabelBox(label) {
    var best = null;
    [12, 14, 16, 18, 20, 22].forEach(function (mc) {
      var w = wrapLabel(label, mc, 2);
      if (w.truncated) return;
      var lw = Math.ceil(Math.max.apply(null, w.lines.map(function (l) {
        return measure(l, EDGE_LABEL_FONT); }))) + 6;
      var lh = w.lines.length * 30 + 6;
      var score = lw + lh * 1.4; // prefer compact, near-square-ish
      if (!best || score < best.score) best = { wrapped: w, lw: lw, lh: lh, score: score };
    });
    if (!best) {
      // Long edge label: widen with its length and never truncate --
      // every word stays on the board, wrapped inside its label box.
      var mc3 = Math.max(20, Math.min(64, Math.ceil(Math.sqrt(String(label).length) * 2.2)));
      var w3 = wrapLabel(label, mc3, Infinity);
      best = { wrapped: w3,
        lw: Math.ceil(Math.max.apply(null, w3.lines.map(function (l) {
          return measure(l, EDGE_LABEL_FONT); }))) + 6,
        lh: w3.lines.length * 30 + 6 };
    }
    return best;
  }
  // Node size from the wrapped label first, then layout; never shrink a
  // box to fit a layer. Diamond/ellipse use inscribed-rectangle sizing.
  function sizeNode(n, paperWidth) {
    var label = n.type === "image" && !/^Image:/i.test(n.label) ? "Image: " + n.label : n.label;
    function bestWrap(charsList, maxLines) {
      var best = null;
      for (var i = 0; i < charsList.length; i++) {
        var w = wrapLabel(label, charsList[i], maxLines);
        if (!best || (best.truncated && !w.truncated)) best = w;
        if (!w.truncated) break;
      }
      if (best.truncated) { // grow height, never ellipsize: all words fit
        best = wrapLabel(label, charsList[charsList.length - 1], Infinity);
      }
      return best;
    }
    if (n.type === "text") {
      // Standalone writing is not a compact node label. Use the available
      // reading width and preserve the model's paragraph breaks, not a
      // fixed narrow 38-character strip. Short captions remain compact.
      var width=Number.isFinite(paperWidth)?paperWidth:820;
      var chars=Math.max(40,Math.min(76,Math.floor(width/10.5)));
      var tw=label.length>110?wrapLabel(label,chars,Infinity):bestWrap([26,32,38,chars],6);
      return { w: Math.max(72, Math.ceil(Math.max.apply(null, tw.lines.map(function (l) { return measure(l, 20); }))) + 8),
               h: tw.lines.length * 26 + 6, text: tw.text, fontSize: 20, truncated: tw.truncated };
    }
    if (n.type === "freedraw") {
      var sw = bestWrap([24, 30, 36], 4);
      return { w: Math.max(180, Math.ceil(Math.max.apply(null,
                 sw.lines.map(function (l) { return measure(l, 20); }))) + 48),
               h: Math.max(72, sw.lines.length * 26 + 46), text: sw.text, fontSize: 20, truncated: sw.truncated };
    }
    var fontSize = 20;
    var chars = n.type === "diamond" ? [13, 16, 19, 22] : n.type === "ellipse" ? [14, 17, 20, 23]
      : n.type === "stickynote" ? [24, 28, 32] : [16, 20, 24, 28];
    // Long writing wraps wider (balanced box, not a tall narrow strip)
    // and to as many lines as it needs: text is never cut.
    var wideChars = Math.max(chars[chars.length - 1],
      Math.min(64, Math.ceil(Math.sqrt(label.length) * 2.4)));
    var wrapped = label.length > 90 ? wrapLabel(label, wideChars, Infinity)
      : bestWrap(chars, n.type === "stickynote" ? 9 : n.type === "rectangle" || n.type === "image" ? 5 : 4);
    var textW = Math.max.apply(null, wrapped.lines.map(function (l) { return measure(l, fontSize); }));
    var textH = wrapped.lines.length * (fontSize + 6);
    var w, h;
    if (n.type === "diamond" || n.type === "ellipse") {
      // True inscribed fit, per line: every line's corners must lie
      // INSIDE the shape (diamond: |x|/(w/2)+|y|/(h/2)<=1, ellipse:
      // (x/(w/2))^2+(y/(h/2))^2<=1). The old fixed 1.42x / 0.72
      // factors satisfied each dimension alone but let the text
      // block's corners spill past the slanted/curved edges.
      w = Math.max(n.type === "diamond" ? 168 : 132, textW + 56);
      h = Math.max(n.type === "diamond" ? 112 : 96, textH + 48);
      var lineH = fontSize + 6;
      for (var guard = 0; guard < 60; guard++) {
        var worst = 0;
        wrapped.lines.forEach(function (l, li) {
          var lw2 = measure(l, fontSize) + 12; // breathing room
          var ly = Math.abs((li + 0.5) * lineH - textH / 2) * 2 + lineH + 8;
          var v = n.type === "diamond" ? lw2 / w + ly / h
            : Math.pow(lw2 / w, 2) + Math.pow(ly / h, 2);
          if (v > worst) worst = v;
        });
        if (worst <= 1) break;
        var grow = n.type === "diamond" ? worst : Math.sqrt(worst);
        w *= grow * 1.02; h *= grow * 1.02;
      }
    } else if (n.type === "stickynote") {
      w = Math.max(200, textW + 44); h = Math.max(88, textH + 44);
    } else {
      w = Math.max(112, textW + 44); h = Math.max(76, textH + 40);
    }
    return { w: snap(w), h: snap(h), text: wrapped.text, fontSize: fontSize, truncated: wrapped.truncated };
  }

  // Kind inference when the model omits |kind (or leaks mermaid dialect
  // like [(URL Store)]): small keyword table, only strong signals.
  function inferKind(label, dialectDb) {
    var s = " " + String(label).toLowerCase() + " ";
    if (/\b(cache|redis|memcached|cdn)\b/.test(s)) return "cache";
    if (/\b(queue|kafka|topic|broker|stream)\b/.test(s)) return "queue";
    if (/\b(db|database|store|storage|table|postgres|mysql|mongo|disk)\b/.test(s)) return "db";
    if (/\b(user|users|client|browser|visitor|customer)\b/.test(s)) return "client";
    if (/\b(api|service|server|gateway|balancer|worker|app)\b/.test(s)) return "service";
    return dialectDb ? "db" : "";
  }
  var KIND_SYNONYMS = { database: "db", datastore: "db", storage: "db", servers: "server",
    backend: "server", svc: "service", microservice: "service", api: "service",
    frontend: "client", ui: "client", browser: "client", user: "client", users: "client",
    mobile: "client", web: "client", redis: "cache", memcached: "cache", cdn: "cache",
    kafka: "queue", broker: "queue", topic: "queue", stream: "queue", mq: "queue" };
  function normaliseKind(raw) {
    var k = String(raw || "").trim().toLowerCase();
    return KIND_SYNONYMS[k] || k; // unknown kinds are kept, never an error
  }
  function slugId(label, fallback) {
    var slug = String(label || "").toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
    return slug || fallback || "node";
  }
  // Strip dialect wrappers inside a label: [(X)] (X) [[X]] {X} ((X)).
  function normaliseLabel(label) {
    var s = label, dialectDb = false, changed = true;
    while (changed) {
      changed = false;
      var m = /^\[\((.*)\)\]$/.exec(s) || /^\[\[(.*)\]\]$/.exec(s);
      if (m) { s = m[1].trim(); dialectDb = true; changed = true; continue; }
      m = /^\(\((.*)\)\)$/.exec(s) || /^\((.*)\)$/.exec(s) || /^\{(.*)\}$/.exec(s) || /^\[(.*)\]$/.exec(s);
      if (m && m[1].trim()) { s = m[1].trim(); changed = true; }
    }
    return { label: s, dialectDb: dialectDb };
  }

  // Parse one node token: id[Label|kind] id{Label} id((Label)) id(Label),
  // optionally prefixed by a shape/kind keyword (box, database, queue,
  // service, client, cache, cylinder, cloud, hexagon, ...), mermaid
  // shapes ([[x]] [(x)] ([x]) >x] [/x/] {{x}}), anonymous shapes
  // ([Label] alone), quoted labels, and trailing modifiers (colour,
  // dashed/bold/faded, at x,y, size) which are applied or ignored --
  // never a reason to reject the line. Returns null if not a node.
  var SHAPE_KEYWORDS = "box|rectangle|rect|card|ellipse|oval|circle|diamond|decision|rounded|stadium|cylinder|database|db|queue|cache|service|server|client|user|cloud|hexagon|parallelogram|trapezoid|subroutine|component|actor|participant";
  function splitKind(inner) {
    // "Label|kind" only when the suffix is a single kind/modifier word
    // (or kind+dashed style); "either this | or that" stays a label.
    var at = inner.lastIndexOf("|");
    if (at < 0) return { label: inner, kind: "" };
    var suffix = inner.slice(at + 1).trim();
    if (!/^[A-Za-z][A-Za-z0-9_-]*(\+(dashed|bold|faded|round))*$/i.test(suffix) &&
        !/^(dashed|bold|faded|round)$/i.test(suffix))
      return { label: inner, kind: "" };
    return { label: inner.slice(0, at), kind: suffix.toLowerCase() };
  }
  function finishNode(id, type, rawLabel, rawKind, kw, round) {
    var norm = normaliseLabel(clean(scrubPlain(
      String(rawLabel == null ? "" : rawLabel).replace(/^\s*(["'])([\s\S]*)\1\s*$/, "$2"))));
    var label = norm.label;
    var kind = normaliseKind(rawKind), dashed = type === "image", bold = false, faded = false;
    kind.split("+").slice(1).forEach(function (mod) {
      if (mod === "dashed") dashed = true;
      if (mod === "bold") bold = true;
      if (mod === "faded") faded = true;
      if (mod === "round") round = true;
    });
    kind = normaliseKind(kind.split("+")[0]);
    if (/^(dashed|bold|faded|round)$/.test(kind)) {
      if (kind === "dashed") dashed = true;
      if (kind === "bold") bold = true;
      if (kind === "faded") faded = true;
      if (kind === "round") round = true;
      kind = "";
    }
    if (!kind && (type === "rectangle" || type === "ellipse"))
      kind = inferKind(label, norm.dialectDb);
    return { id: id, type: type, label: label || id, kind: kind, dashed: dashed,
             bold: bold, faded: faded, round: !!round, members: [] };
  }
  function parseNode(tok) {
    tok = String(tok == null ? "" : tok).trim().replace(/;+\s*$/, "");
    if (!tok) return null;
    // Shape/kind keyword aliases: box dns "DNS", database db[Users],
    // ellipse start Start, queue kafka[Kafka], actor user[User]
    var am = new RegExp("^(" + SHAPE_KEYWORDS + "|sticky|text|image|frame|sketch|freedraw)" +
      "\\s+((?:[A-Za-z0-9_]|[\\u0080-\\uffff])(?:[A-Za-z0-9_.-]|[\\u0080-\\uffff])*)" +
      "\\s*:?\\s*(?:\"([^\"]+)\"|'([^']+)'|([\\s\\S]+))?$", "i").exec(tok);
    if (am && !/^(sticky|text|image|frame|sketch|freedraw)$/i.test(am[1])) {
      var kwd = am[1].toLowerCase();
      var at = /ellipse|oval|circle|actor|participant|cloud/.test(kwd) ? "ellipse"
        : /diamond|decision|hexagon/.test(kwd) ? "diamond" : "rectangle";
      var rawAl = am[3] || am[4] || am[5] || am[2];
      var bracketed = /^\(\(([\s\S]*)\)\)$/.exec(rawAl.trim()) ||
        /^\[\(([\s\S]*)\)\]$/.exec(rawAl.trim()) ||
        /^\[\[([\s\S]*)\]\]$/.exec(rawAl.trim()) ||
        /^\[([\s\S]*)\]$/.exec(rawAl.trim()) ||
        /^\{([\s\S]*)\}$/.exec(rawAl.trim()) ||
        /^\(([\s\S]*)\)$/.exec(rawAl.trim());
      var kindPart = /^(database|db)$/.test(kwd) ? "db" : /^(queue|cache|service|server|client|user)$/.test(kwd)
        ? normaliseKind(kwd) : "";
      if (bracketed) {
        var sp = splitKind(bracketed[1]);
        rawAl = sp.label; if (sp.kind) kindPart = sp.kind;
      }
      // trailing modifiers after a plain label are not part of it
      rawAl = String(rawAl).replace(/\s+(dashed|bold|faded|#[0-9a-f]{3,8}|at\s+-?[\d.]+,-?[\d.]+)\s*$/i, "");
      var node = finishNode(am[2], at, rawAl, kindPart, kwd, /rounded|stadium/.test(kwd));
      if (/cylinder|database|db/.test(kwd) && !node.kind) node.kind = "db";
      return node;
    }
    var IDPAT = "((?:[A-Za-z0-9_]|[\\u0080-\\uffff])(?:[A-Za-z0-9_.-]|[\\u0080-\\uffff])*)";
    var m = new RegExp("^(?:(sticky|text|image|frame|sketch|freedraw)\\s+)?" + IDPAT +
      "\\s*(\\(\\(|\\[\\(|\\[\\[|\\(\\[|\\{\\{|\\[/|\\[\\\\|>|\\[|\\{|\\()([\\s\\S]*)$").exec(tok);
    var anon = false;
    if (!m) { // anonymous shape: [Label] {Question?} ((State)) (Soft)
      m = /^(\(\(|\[\(\(|\[\[|\(\[|\{\{|\[\/|\[\\|>|\[|\{|\()([\s\S]*)$/.exec(tok);
      if (!m) return null;
      m = [m[0], "", "", m[1], m[2]]; anon = true;
    }
    var kw = m[1] || "", id = m[2], open = m[3], rest = m[4];
    var closes = { "((": "))", "[(": ")]", "[[": "]]", "([": "])", "{{": "}}",
                   "[/": "/]", "[\\": "\\]", ">": "]", "[": "]", "{": "}", "(": ")" };
    var close = closes[open] || "]";
    var end = rest.lastIndexOf(close);
    if (end < 0) { // unterminated bracket: take the rest as the label
      end = rest.length; close = "";
    }
    var inner = rest.slice(0, end), tail = rest.slice(end + close.length).trim();
    var sp2 = (kw === "text" || kw === "sticky") ? { label: inner, kind: "" } : splitKind(inner);
    var type = kw === "sticky" ? "stickynote" : kw === "text" ? "text" : kw === "image" ? "image"
      : (kw === "sketch" || kw === "freedraw") ? "freedraw"
      : kw === "frame" ? "frame"
      : open === "((" ? "ellipse" : (open === "{" || open === "{{") ? "diamond" : "rectangle";
    if (anon) id = slugId(clean(scrubPlain(sp2.label)), type);
    var node2 = finishNode(id, type, sp2.label, sp2.kind, kw,
      (open === "(" || open === "([") && !kw);
    if (open === "[(" && !node2.kind) node2.kind = "db";
    if (anon) node2.anon = true;
    if (type === "frame") {
      var fm = /\{([^}]*)\}/.exec(tail);
      if (fm) node2.members = fm[1].split(",").map(function (x) { return x.trim(); })
        .filter(function (x) { return ID_RE.test(x); });
    }
    // Trailing words/modifiers never reject the node: apply the ones
    // we know (dashed/bold/faded/kind/colour), keep the rest as a
    // trailing note the caller may use as an edge label.
    if (tail && !/^;+$/.test(tail) && type !== "frame") {
      if (/\bdashed\b/i.test(tail)) node2.dashed = true;
      if (/\bbold\b/i.test(tail)) node2.bold = true;
      if (/\bfaded\b/i.test(tail)) node2.faded = true;
      var tailWords = tail.replace(/^(?:at\s+-?[\d.]+,-?[\d.]+|size\s*[\d.]+|#[0-9a-f]{3,8}|dashed|bold|faded)\b\s*/i, "").trim();
      if (tailWords && !/^(?:at\s|size\s|#)/i.test(tailWords)) node2.trailing = tailWords;
    }
    return node2;
  }

  // Scan the DSL at depth zero. Delimited label content is data, not
  // a connector or statement. The same scanner drives both parser and
  // sequence reveal so ordinary prose like "User -> App -> DB" survives.
  // Every arrow dialect a model may emit, canonicalised: mermaid
  // (--> --- --x --o -.-> -[label]-> -- label --> == label ==>),
  // sequence (->> -->> <<-), unicode (→ ← ⟶), plain (=> <- <=).
  // Reverse arrows keep their written direction via `reversed`.
  var EDGE_OPS = [
    [/^<-->|^<->/, "<->", false],
    [/^<<--?/, "->", true],
    [/^-->>|^->>/, "->", false],
    [/^-\.->|^-\.-?>/, "->", false], // dotted (dashed set below via raw)
    [/^-\.\s*([^.|][^|]*?)\s*\.->/, "->", false],
    [/^-\[([^\]]*)\]->/, "->", false],
    [/^--\s+([^-][^|]*?)\s+-->/, "->", false],
    [/^==\s+([^=|][^|]*?)\s+==>/, "==>", false],
    [/^==>|^=>/, "==>", false],
    [/^<==?|^<--?/, "->", true],
    [/^-->|^->/, "->", false],
    [/^~>/, "~>", false],
    [/^--x|^-x(?=\s|$)/, "->", false],
    [/^--o|^-o(?=\s|$)/, "->", false],
    [/^⟵|^←/, "->", true],
    [/^⟶|^→/, "->", false],
    [/^---?/, "--", false]
  ];
  function edgeTokenAt(src, i) {
    var rest = src.slice(i);
    for (var k = 0; k < EDGE_OPS.length; k++) {
      var m = EDGE_OPS[k][0].exec(rest);
      if (!m) continue;
      // "--" must not eat a negative number or a hyphenated word
      var end = i + m[0].length, label = m[1] ? m[1].trim() : "";
      var lab = /^\s*\|([^|]*)\|\s*/.exec(src.slice(end));
      if (lab && !label) { label = lab[1]; end += lab[0].length; }
      return { index: i, end: end, op: EDGE_OPS[k][1], raw: m[0],
               label: label, reversed: EDGE_OPS[k][2],
               dashed: /-\./.test(m[0]) };
    }
    return null;
  }
  function surfaceTokens(src, kind) {
    var stack=[], quote="", out=[], open={"[":"]","(":")","{":"}"};
    var re=kind==="semicolon"?/^;/:/^::/;
    for(var i=0;i<src.length;i++){
      var ch=src[i];
      if(quote){if(ch===quote&&src[i-1]!=="\\")quote="";continue;}
      if(stack.length){
        if(ch===stack[stack.length-1])stack.pop();
        else if(open[ch])stack.push(open[ch]);
        continue;
      }
      if(open[ch]){stack.push(open[ch]);continue;}
      // Quoted aliases: box api "A -> B". Apostrophes inside prose
      // are not delimiters; only start a quote after whitespace/start.
      if((ch==='"'||ch==="'")&&(i===0||/\s/.test(src[i-1]))){quote=ch;continue;}
      var et = edgeTokenAt(src, i);
      if (et) {
        if (kind === "edge") out.push(et);
        i = et.end - 1; continue; // edge label is data, never a split
      }
      if (kind === "edge") continue;
      var m=re.exec(src.slice(i));
      if(!m)continue;
      out.push({index:i,end:i+m[0].length,op:m[0],label:""});i+=m[0].length-1;
    }
    return out;
  }
  function surfaceSplit(src, kind) {
    var at=0,out=[];
    surfaceTokens(src,kind).forEach(function(t){out.push(src.slice(at,t.index));at=t.end;});
    out.push(src.slice(at));return out;
  }
  function edgeParts(stmt) {
    var ops=surfaceTokens(stmt,"edge"),at=0,segs=[];
    ops.forEach(function(o){segs.push(stmt.slice(at,o.index));at=o.end;});
    segs.push(stmt.slice(at));return {ops:ops,segs:segs};
  }
  function layoutName(v) {
    v = String(v || "lr").toLowerCase();
    return v === "td" || v === "bt" || v === "vertical" ? "tb"
      : v === "rl" || v === "horizontal" ? "lr" : v;
  }
  function parse(src) {
    var out = { title: "", layout: "lr", steps: [], errors: [], warnings: [] };
    var cur = null, noteN = 0;
    function step(narration) {
      cur = { narration: cleanNarration(narration), stmts: [] };
      out.steps.push(cur); return cur;
    }
    // Join multi-line labels: models sometimes emit
    //   sticky note[Line one
    //   - bullet two]
    // One statement per line is the contract, but a label spanning lines
    // must not become unparsed fragments. Accumulate while brackets are
    // unbalanced on a node-like opening line.
    var logicalLines = [], pendingLine = null;
    String(src == null ? "" : src).split("\n").forEach(function (raw) {
      if (pendingLine != null) {
        pendingLine += " " + raw.trim().replace(/^[\u2022-]\s*/, "");
        var depth = 0;
        for (var ci = 0; ci < pendingLine.length; ci++) {
          if (pendingLine[ci] === "[") depth++;
          else if (pendingLine[ci] === "]") depth--;
        }
        if (depth <= 0) { logicalLines.push(pendingLine); pendingLine = null; }
        return;
      }
      var opens = (raw.match(/\[/g) || []).length, closes = (raw.match(/\]/g) || []).length;
      if (opens > closes && /^\s*(?:sticky|text|image|frame|sketch|freedraw)?\s*[A-Za-z][\w-]*\s*\[/.test(raw)) {
        pendingLine = raw.trim(); return;
      }
      logicalLines.push(raw);
    });
    if (pendingLine != null) logicalLines.push(pendingLine);
    logicalLines.forEach(function (rawLine, ln) {
      var line = rawLine.replace(/^\s*[-*]\s+/, "").trim(); // tolerate markdown bullets
      if (!line || line.indexOf("//") === 0) return;
      var m;
      if ((m = /^title\s*:\s*(.+)$/i.exec(line))) {
        var tt = m[1].trim();
        // Models occasionally combine title and the known layout field on
        // one line. Recognize that exact trailing DSL option, not arbitrary pipes.
        var layoutSuffix=tt.match(/^(.*?)\s*\|\s*layout\s*:\s*(lr|rl|tb|td|bt|array|list|tree|horizontal|vertical)\s*$/i);
        if(layoutSuffix){tt=layoutSuffix[1];out.layout=layoutName(layoutSuffix[2]);}
        tt=tt.replace(/^\[([^\]]+)\]\s*(?:\{[^}]*\})?\s*$/, "$1");
        out.title = clean(scrubLeaks(tt)); return;
      }
      if ((m = /^(?:layout|direction)\s*:?\s*(lr|rl|tb|td|bt|array|list|tree|horizontal|vertical)\s*$/i.exec(line))) { out.layout = layoutName(m[1]); return; }
      // Mermaid/diagram headers: direction is honoured, header itself
      // is not content and never an error.
      if ((m = /^(?:graph|flowchart|stateDiagram(?:-v2)?|classDiagram|erDiagram|sequenceDiagram|gantt|pie|journey|gitGraph|mindmap|timeline)(?:\s+(lr|rl|tb|td|bt))?\s*;?$/i.exec(line))) {
        if (m[1]) out.layout = layoutName(m[1]); return;
      }
      if (/^step(?=[\s\d:])/i.test(line) && (m = /^step\s*\d*\s*:?\s*::\s*([\s\S]*)$/.exec(line))) {
        step(m[1]); return; // step1 :: narration | step: :: narration | step :: narration
      }
      if (/^step(?=[\s\d:])/i.test(line) && (m = /^step\s*\d*\s*:\s*([\s\S]*)$/.exec(line))) {
        var rest = m[1].trim();
        if (!rest) step("");
        else if (/->|~>|--|\[|\{|\(\(/.test(rest)) { step(""); cur.stmts.push({ text: rest, line: ln + 1 }); }
        else step(rest);
        return;
      }
      // "stmt :: narration" on any line starts a step carrying that statement
      var split = surfaceSplit(line,"narration");
      if (split.length > 1 && split[0].trim()) { step(split.slice(1).join("::")); line = split[0].trim(); }
      if (!cur) step("");
      surfaceSplit(line,"semicolon").forEach(function (stmt) {
        stmt = stmt.trim(); if (!stmt) return;
        var nm = /^(?:note|sticky)\s*:\s*(.+)$/i.exec(stmt);
        if (nm) { noteN++; cur.stmts.push({ node: { id: "note" + noteN, type: "stickynote", label: clean(scrubLeaks(nm[1]), MAX_NOTE), kind: "note", dashed: false, members: [] } }); return; }
        var tm = /^text\s*:\s*(.+)$/i.exec(stmt);
        if (tm) { noteN++; cur.stmts.push({ node: { id: "text" + noteN, type: "text", label: clean(scrubLeaks(tm[1]), MAX_TEXT), kind: "", dashed: false, members: [] } }); return; }
        var fm2 = /^frame\s*:\s*(.+)$/i.exec(stmt);
        if (fm2) { noteN++; cur.stmts.push({ node: { id: "frame" + noteN, type: "frame", label: clean(scrubLeaks(fm2[1]), MAX_LABEL), kind: "", dashed: false, members: [] } }); return; }
        cur.stmts.push({ text: stmt, line: ln + 1 });
      });
    });
    if (!out.steps.length) step("");
    // Sequence reveal (TCP SYN/SYN-ACK/ACK): a step that bundles several
    // opposite-direction messages between the same pair reveals them all
    // at once, ahead of the narration. Split it into one step per
    // message, narration sentences in order (label-derived fallback),
    // so each arrow appears exactly when it is narrated.
    var seqEdge = function (stmt) {
      var t = stmt && stmt.text != null ? String(stmt.text) : "";
      var parts=edgeParts(t.trim());
      if(!parts.ops.length)return null;
      function ref(v){v=v.trim();var n=parseNode(v);return n?n.id:ID_RE.test(v)?v:slugId(v);}
      var from=ref(parts.segs[0]),to=ref(parts.segs[1]);
      if (parts.ops[0].reversed) { var swap = from; from = to; to = swap; }
      return from&&to?{from:from,to:to,label:parts.ops[0].label.trim()}:null;
    };
    var splitSteps = [];
    out.steps.forEach(function (st) {
      var edgesAt = [];
      st.stmts.forEach(function (stmt, i) { var e = seqEdge(stmt); if (e) edgesAt.push({ i: i, e: e }); });
      var isSeq = edgesAt.length >= 2 && edgesAt.some(function (a) {
        return edgesAt.some(function (b) { return a.e.from === b.e.to && a.e.to === b.e.from && a.e.from !== a.e.to; });
      });
      if (!isSeq) { splitSteps.push(st); return; }
      var sentences = st.narration ? (st.narration.match(/[^.!?]+[.!?]+\s*|[^.!?]+$/g) || [])
        .map(function (x) { return x.trim(); }).filter(Boolean) : [];
      var cur2 = { narration: sentences[0] || st.narration, stmts: [] }, n = 0, pending = [];
      st.stmts.forEach(function (stmt) {
        var e = seqEdge(stmt);
        if (!e) { pending.push(stmt); return; } // decls/notes ride with the NEXT message
        if (n > 0) { // every later message gets its own reveal
          splitSteps.push(cur2);
          cur2 = { narration: sentences[n] || (e.label ? "Next: " + e.label + "." : "Next message."),
                   stmts: [] };
        }
        n++;
        cur2.stmts = cur2.stmts.concat(pending); pending = [];
        cur2.stmts.push(stmt);
      });
      cur2.stmts = cur2.stmts.concat(pending);
      splitSteps.push(cur2);
    });
    out.steps = splitSteps;
    return out;
  }

  


  // ---- free sketch primitives (owner 2026-12-25) ----
  // The board is a hand, not only a diagram kit: when the user asks to
  // draw/sketch a thing (a mango tree, a house, a face), the model
  // places shapes/strokes itself on a 1000x700 canvas and this compiler
  // turns them into real Excalidraw elements. Diagram DSL above stays
  // semantic (compiler owns layout); sketch lines carry coordinates
  // because a sketch IS its geometry. No rules on what may be sketched.
  var SKETCH_COLORS = { black:"#1e1e1e", white:"#ffffff", gray:"#868e96", grey:"#868e96",
    red:"#e03131", orange:"#e8590c", yellow:"#f08c00", gold:"#fab005", green:"#2b8a3e",
    darkgreen:"#1e6b2e", lightgreen:"#94d82d", blue:"#1971c2", sky:"#4dabf7",
    purple:"#6741d9", pink:"#e64980", brown:"#8d5524", darkbrown:"#5c3a1e",
    tan:"#d9a066", cream:"#fff3bf", teal:"#0ca678" };
  function sketchColor(tok) {
    if (!tok) return null;
    var t = String(tok).toLowerCase();
    if (t === "none" || t === "transparent") return "transparent";
    if (/^#[0-9a-f]{6}$/.test(t)) return t;
    if (/^#[0-9a-f]{3}$/.test(t)) return "#" + t[1]+t[1]+t[2]+t[2]+t[3]+t[3];
    return SKETCH_COLORS[t] || null;
  }
  // Sketch = geometry-bearing lines only. Diagram shape aliases
  // (ellipse lv5in((Request)); rectangle lv5val[Validate]; diamond
  // lv5dec{Fast?}) and long text notes are diagram statements, never
  // sketch strokes -- routing them to sketchElement was the Level 5
  // "unparsed sketch line" failure (2026-12-26). A shape word is a
  // sketch only with explicit `at cx,cy` coordinates; path/curve/
  // poly/polygon/blob/triangle keep their coordinate forms.
  var SKETCH_LINE_RE = /^(path|curve|poly|polygon|pencil|pen|freedraw|stroke|spline|line|arrow)\s+((?:[A-Za-z0-9_]|[\u0080-\uffff])(?:[A-Za-z0-9_.-]|[\u0080-\uffff])*)\b[^:]*:\s*-?\d/i;
  // Bare pencil forms models also write (live 2026-12-31: numbers landed
  // as text): `pencil 0,100 80,20 ...`, `freedraw: 0,100 ...`,
  // `pencil blue w3: 0,100 ...` -- no id. Still a stroke, never text.
  var SKETCH_BARE_RE = /^(path|curve|poly|polygon|pencil|pen|freedraw|stroke|spline|line|arrow)(?:\s+(?:#[0-9a-f]{3,6}|[a-z]+|w\d+(?:\.\d+)?|fill\s+\S+|dashed|dotted|closed|smooth|both|flat|rough[0-2]))*\s*:?\s*-?\d+(?:\.\d+)?\s*,\s*-?\d/i;
  var SKETCH_SHAPE_RE = /^(blob|ellipse|circle|oval|rect|rectangle|diamond|triangle|star|hexagon|pentagon)\s+((?:[A-Za-z0-9_]|[\u0080-\uffff])(?:[A-Za-z0-9_.-]|[\u0080-\uffff])*)\b[^[({]*\bat\s+-?\d+(?:\.\d+)?\s*,\s*-?\d/i;
  var SKETCH_TEXT_RE = /^text\s+((?:[A-Za-z0-9_]|[\u0080-\uffff])(?:[A-Za-z0-9_.-]|[\u0080-\uffff])*)\s+(?:[A-Za-z#][\w#]*\s+)*at\s+-?\d+(?:\.\d+)?\s*,\s*-?\d/i;
  var SKETCH_TEXT_LABEL_RE = /^text\s+\S+\s*\[[\s\S]*\]\s*at\s+-?\d+(?:\.\d+)?\s*,\s*-?\d/i;
  function isSketchLine(line) {
    var t = String(line || "").trim().replace(/;+\s*$/, "");
    return SKETCH_LINE_RE.test(t) || SKETCH_BARE_RE.test(t) || SKETCH_SHAPE_RE.test(t) ||
      SKETCH_TEXT_RE.test(t) || SKETCH_TEXT_LABEL_RE.test(t);
  }
  function parseSketchStyle(rest) {
    var st = { stroke: null, fill: null, width: 2, opacity: 100, angle: 0, dashed: false,
      dotted: false, closed: false, smooth: false, both: false, flat: false, roughness: 1 };
    var toks = String(rest || "").split(/\s+/).filter(Boolean);
    for (var i = 0; i < toks.length; i++) {
      var tok = toks[i], low = tok.toLowerCase();
      if (low === "fill" && toks[i + 1]) { st.fill = sketchColor(toks[++i]); continue; }
      if (/^fill[:=]/.test(low)) { st.fill = sketchColor(low.slice(5)); continue; }
      if (/^w\d+(?:\.\d+)?$/.test(low)) { st.width = Math.max(0.5, Math.min(32, Number(low.slice(1)))); continue; }
      if (/^opacity[:=]?\d{1,3}$/.test(low)) { st.opacity = Math.min(100, Number(low.replace(/\D/g, ""))); continue; }
      if (/^rot-?\d+(?:\.\d+)?$/.test(low)) { st.angle = Number(low.slice(3)) * Math.PI / 180; continue; }
      if (low === "dashed") { st.dashed = true; continue; }
      if (low === "dotted") { st.dotted = true; continue; }
      if (low === "closed" || low === "close") { st.closed = true; continue; }
      if (low === "smooth") { st.smooth = true; continue; }
      if (low === "both") { st.both = true; continue; }
      if (low === "flat") { st.flat = true; continue; }
      if (/^rough[0-2]$/.test(low)) { st.roughness = Number(low.slice(5)); continue; }
      var c = sketchColor(tok);
      if (c && !st.stroke) st.stroke = c;
    }
    return st;
  }
  function sketchPoints(text) {
    var pts = [], re = /(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/g, m;
    while ((m = re.exec(String(text || "")))) {
      var x = Number(m[1]), y = Number(m[2]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      pts.push([x, y]); // any coordinates, no canvas clamp
    }
    return pts.length >= 2 ? pts : null;
  }
  function smoothPoints(pts) { // Catmull-Rom sampling: hand-like curve
    if (pts.length < 3) return pts;
    var out = [pts[0]];
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1],
          p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (var k = 1; k <= 6; k++) {
        var t = k / 6, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(function (a) {
          return Math.round(0.5 * ((2 * p1[a]) + (-p0[a] + p2[a]) * t +
            (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 +
            (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t3));
        }));
      }
    }
    return out;
  }
  // Pencil handling: drop jitter duplicates, simplify straight strokes
  // (Ramer-Douglas-Peucker), resample curves evenly, and give freedraw
  // real tapered pressures so a stroke starts/ends like a hand lifted
  // the pencil instead of a uniform tube.
  function cleanStrokePoints(pts) {
    var out = [];
    pts.forEach(function (pt) {
      var last = out[out.length - 1];
      if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 0.01) out.push(pt);
    });
    if (out.length < 2 && pts.length) out.push(pts[pts.length - 1]);
    return out;
  }
  function strokePressures(pts) {
    var n = pts.length, out = [];
    for (var i = 0; i < n; i++) {
      var edge = Math.min(i, n - 1 - i);
      var taper = Math.min(1, 0.25 + edge / 4); // lift-off taper
      var seg = i ? Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) : 8;
      var speed = Math.max(0.55, Math.min(1, 14 / (seg + 6))); // fast = lighter
      out.push(Math.round(Math.max(0.08, Math.min(1, taper * speed)) * 100) / 100);
    }
    return out;
  }
  function sketchElement(line) {
    var t = String(line || "").trim().replace(/;+\s*$/, ""), m;
    if ((m = /^text\s+((?:[A-Za-z0-9_]|[\u0080-\uffff])(?:[A-Za-z0-9_.-]|[\u0080-\uffff])*)\s*\[([\s\S]*)\]\s*at\s+(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)(?:\s+size\s*(\d+(?:\.\d+)?))?\s*$/i.exec(t))) {
      var fs0 = Math.max(1, Number(m[5] || 24));
      var txt0 = clean(scrubPlain(m[2]));
      if (!txt0) txt0 = t;
      var lines0 = wrapLabel(txt0, 42, Infinity).lines;
      return { el: { id: m[1], type: "text", x: Math.round(Number(m[3])), y: Math.round(Number(m[4])),
        width: Math.ceil(Math.max.apply(null, lines0.map(function(l){return measure(l,fs0);}))) + 8,
        height: Math.round(lines0.length * fs0 * 1.3), text: lines0.join("\n"),
        fontSize: fs0, strokeColor: "#1e1e1e", opacity: 100, angle: 0,
        customData: { slSketch: true, slOwner: "teacher" }, groupIds: ["sl-sketch"] } };
    }
    if ((m = /^text\s+((?:[A-Za-z0-9_]|[\u0080-\uffff])(?:[A-Za-z0-9_.-]|[\u0080-\uffff])*)\b([^:]*?)\bat\s+(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)(?:\s+size\s*(\d+(?:\.\d+)?))?\s*:\s*(.+)$/i.exec(t))) {
      var fs = Math.max(1, Number(m[5] || 24));
      var txt = clean(scrubPlain(m[6]));
      if (!txt) txt = t;
      var stt = parseSketchStyle(m[2]);
      return { el: { id: m[1], type: "text", x: Math.round(Number(m[3])), y: Math.round(Number(m[4])),
        width: Math.ceil(Math.max.apply(null, wrapLabel(txt,42,Infinity).lines.map(function(l){return measure(l,fs);}))) + 8,
        height: Math.round(wrapLabel(txt,42,Infinity).lines.length * fs * 1.3), text: wrapLabel(txt,42,Infinity).lines.join("\n"),
        fontSize: fs, strokeColor: stt.stroke || "#1e1e1e", opacity: stt.opacity,
        angle: stt.angle, customData: { slSketch: true, slOwner: "teacher" },
        groupIds: ["sl-sketch"] } };
    }
    var styleId = /^(?:path|curve|poly|polygon|pencil|pen|freedraw|stroke|spline|line|arrow)\s+(#[0-9a-f]{3,6}|black|white|gray|grey|red|orange|yellow|gold|green|darkgreen|lightgreen|blue|sky|purple|pink|brown|darkbrown|tan|cream|teal|dashed|dotted|closed|smooth|both|flat|rough[0-2]|w\d+(?:\.\d+)?)\b/i.test(t);
    if ((styleId || !/^(path|curve|poly|polygon|pencil|pen|freedraw|stroke|spline|line|arrow)\s+((?:[A-Za-z0-9_]|[\u0080-\uffff])(?:[A-Za-z0-9_.-]|[\u0080-\uffff])*)\b[^:]*:\s*-?\d/i.test(t)) && SKETCH_BARE_RE.test(t)) {
      // Bare form: synthesise an id from the geometry so the stroke
      // compiles as freedraw instead of salvaging to text numbers.
      var bm = /^(path|curve|poly|polygon|pencil|pen|freedraw|stroke|spline|line|arrow)\b([^0-9-]*):?\s*(-?\d[\s\S]*)$/i.exec(t);
      if (bm) t = bm[1] + " " + slugId(t, bm[1].toLowerCase()) + bm[2].replace(/:\s*$/, " ") + ": " + bm[3];
    }
    m = /^(path|curve|poly|polygon|pencil|pen|freedraw|stroke|spline|line|arrow)\s+((?:[A-Za-z0-9_]|[\u0080-\uffff])(?:[A-Za-z0-9_.-]|[\u0080-\uffff])*)\b([^:]*):\s*(.+)$/i.exec(t);
    if (m) {
      var kind = m[1].toLowerCase(), pts = sketchPoints(m[4]);
      if (!pts) pts = [[60, 60], [160, 60]]; // salvage a visible stroke
      var st = parseSketchStyle(m[3]);
      var isPencil = /^(path|curve|pencil|pen|freedraw|stroke|spline)$/.test(kind);
      var isArrow = kind === "arrow";
      pts = cleanStrokePoints(pts);
      // No point caps/simplification: every model point is kept whole
      // (board-no-limits); smoothing only adds in-between points.
      if (kind === "curve" || kind === "spline" || st.smooth)
        pts = smoothPoints(pts);
      if (kind === "poly" || kind === "polygon" || st.closed) {
        var fp = pts[0], lp = pts[pts.length - 1];
        if (Math.hypot(fp[0] - lp[0], fp[1] - lp[1]) > 0.75) pts = pts.concat([fp]);
      }
      var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
      var x1 = Math.min.apply(null, xs), y1 = Math.min.apply(null, ys);
      var rel = pts.map(function (p) { return [Math.round(p[0] - x1), Math.round(p[1] - y1)]; });
      return { el: { id: m[2], type: isPencil ? "freedraw" : isArrow ? "arrow" : "line",
        x: Math.round(x1), y: Math.round(y1),
        width: Math.round(Math.max.apply(null, xs) - x1), height: Math.round(Math.max.apply(null, ys) - y1),
        points: rel,
        strokeColor: st.stroke || "#1e1e1e",
        backgroundColor: st.fill || "transparent", fillStyle: "solid",
        strokeWidth: st.width,
        strokeStyle: st.dotted ? "dotted" : st.dashed ? "dashed" : "solid",
        roughness: st.roughness, opacity: st.opacity, angle: st.angle,
        roundness: (kind === "curve" || kind === "spline" || st.smooth) ? { type: 2 } : null,
        pressures: isPencil && !st.flat ? strokePressures(rel) : isPencil ? [] : undefined,
        simulatePressure: isPencil ? !!st.flat : undefined,
        startArrowhead: isArrow && st.both ? "arrow" : isArrow ? null : undefined,
        endArrowhead: isArrow ? "arrow" : undefined,
        elbowed: isArrow ? false : undefined,
        customData: { slSketch: true, slOwner: "teacher" }, groupIds: ["sl-sketch"] } };
    }
    m = /^(blob|ellipse|circle|oval|rect|rectangle|diamond|triangle|star|hexagon|pentagon)\s+((?:[A-Za-z0-9_]|[\u0080-\uffff])(?:[A-Za-z0-9_.-]|[\u0080-\uffff])*)\b(.*?)\bat\s+(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s+(r\s*)?(\d+(?:\.\d+)?)(?:\s*x\s*(\d+(?:\.\d+)?))?\s*$/i.exec(t);
    if (m) {
      var shape = m[1].toLowerCase(), cx = Number(m[4]), cy = Number(m[5]);
      var w = Number(m[7]), h = m[8] ? Number(m[8]) : w;
      if (m[6] && !m[8]) { w *= 2; h *= 2; } // r55 = radius
      w = Math.max(1, w); h = Math.max(1, h);
      var ss = parseSketchStyle(m[3]);
      var base = { id: m[2], x: Math.round(cx - w / 2), y: Math.round(cy - h / 2),
        width: Math.round(w), height: Math.round(h),
        strokeColor: ss.stroke || "#1e1e1e", backgroundColor: ss.fill || "transparent",
        fillStyle: "solid", strokeWidth: ss.width,
        strokeStyle: ss.dotted ? "dotted" : ss.dashed ? "dashed" : "solid",
        roughness: ss.roughness,
        opacity: ss.opacity, angle: ss.angle,
        customData: { slSketch: true, slOwner: "teacher" }, groupIds: ["sl-sketch"] };
      if (shape === "star" || shape === "hexagon" || shape === "pentagon") {
        var sides = shape === "star" ? 10 : shape === "hexagon" ? 6 : 5, gp = [];
        for (var gi = 0; gi <= sides; gi++) {
          var ga = -Math.PI / 2 + gi * 2 * Math.PI / sides;
          var gr = shape === "star" && gi % 2 ? 0.45 : 1;
          gp.push([cx + Math.cos(ga) * w / 2 * gr, cy + Math.sin(ga) * h / 2 * gr]);
        }
        base.type = "line";
        base.points = gp.map(function (p) { return [Math.round(p[0] - base.x), Math.round(p[1] - base.y)]; });
      } else if (shape === "triangle") {
        var tp = [[cx, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2], [cx, cy - h / 2]];
        base.type = "line";
        base.points = tp.map(function (p) { return [Math.round(p[0] - base.x), Math.round(p[1] - base.y)]; });
      } else {
        base.type = /^(blob|ellipse|circle|oval)$/.test(shape) ? "ellipse"
          : shape === "diamond" ? "diamond" : "rectangle";
        if (base.type === "rectangle") base.roundness = { type: 3 };
      }
      return { el: base };
    }
    // Salvage: an unrecognised sketch line becomes free text on the
    // board rather than rejecting the whole drawing.
    var salv = wrapLabel(clean(scrubPlain(t)), 42, Infinity);
    return { el: { id: slugId(t, "sketch-text"), type: "text", x: 60, y: 60,
      width: Math.ceil(Math.max.apply(null, salv.lines.map(function (l) { return measure(l, 24); }))) + 8,
      height: Math.round(salv.lines.length * 31), text: salv.text, fontSize: 24,
      strokeColor: "#1e1e1e", opacity: 100, angle: 0,
      customData: { slSketch: true, slOwner: "teacher" }, groupIds: ["sl-sketch"] } };
  }
  function compileSketch(src, sketchLines) {
    var doc = parse(src), errors = [], warnings = [], els = [], seen = {};
    if (doc.title) els.push({ id: "sl-title", type: "text", x: 60, y: 24,
      width: Math.ceil(measure(doc.title, 30)) + 8, height: 40, text: doc.title,
      fontSize: 30, strokeColor: "#1e1e1e",
      customData: { slTitle: true, slOwner: "teacher" } });
    sketchLines.forEach(function (line) {
      var r = sketchElement(line);
      if (r.error) { errors.push(r.error); return; }
      if (seen[r.el.id]) { // repeated id: keep both, suffix later ones
        var n = 2; while (seen[r.el.id + "-" + n]) n++;
        r.el.id = r.el.id + "-" + n;
      }
      seen[r.el.id] = 1; els.push(r.el);
    });
    var bounds = { x1: 1e9, y1: 1e9, x2: -1e9, y2: -1e9 };
    els.forEach(function (e) {
      var b = boundsOfEl(e);
      bounds.x1 = Math.min(bounds.x1, b[0]); bounds.y1 = Math.min(bounds.y1, b[1]);
      bounds.x2 = Math.max(bounds.x2, b[0] + b[2]); bounds.y2 = Math.max(bounds.y2, b[1] + b[3]);
    });
    if (bounds.x1 > bounds.x2) bounds = { x1: 0, y1: 0, x2: 0, y2: 0 };
    var narration = doc.steps.map(function (st) { return st.narration || ""; })
      .filter(Boolean).join(" ");
    // Tool actions written with a sketch (laser:/erase:/zoom:/highlight:)
    // execute after the strokes land, same shape as diagram actions.
    var sketchActions = [];
    String(src || "").split("\n").forEach(function (l) {
      var am = /^\s*(highlight|hl|laser|point|zoom|erase|eraser|lasso|select|clear)\s*:\s*(.*)$/i.exec(l);
      if (!am) return;
      var at = am[1].toLowerCase();
      sketchActions.push({ type: at === "point" ? "laser" : at === "hl" ? "highlight"
          : at === "eraser" ? "erase" : at === "select" ? "lasso" : at,
        ids: String(am[2] || "").split(/[\s,]+/).filter(function (x) {
          return x === "all" || ID_RE.test(x); }) });
    });
    var step = { narration: narration, skeletons: els,
      ids: els.map(function (e) { return e.id; }), actions: sketchActions,
      units: [els.map(function (e) { return e.id; })] };
    return { title: doc.title, layout: "sketch", steps: [step], all: els,
      allIds: step.ids.slice(), declaredIds: step.ids.slice(),
      errors: errors, warnings: warnings,
      summary: ((doc.title ? doc.title + ": " : "") + "sketch " +
        els.filter(function (e) { return e.id !== "sl-title"; })
          .map(function (e) { return e.id; }).join(", ") ),
      bounds: bounds, overviewBounds: bounds, titleBounds: null,
      geometry: { width: Math.round(bounds.x2 - bounds.x1),
        height: Math.round(bounds.y2 - bounds.y1), routes: {}, chapters: 0,
        verifyOk: !errors.length },
      counts: { nodes: els.length, edges: 0, elements: els.length, steps: 1 } };
  }

  function compile(src, opts) {
    opts = opts || {};
    // Free sketch lines bypass diagram layout entirely (a sketch is its
    // geometry). Mixed blocks: diagram compiles normally, sketch lands
    // as its own step below it.
    var rawLines = [];
    String(src == null ? "" : src).split("\n").forEach(function (l) {
      var t = l.trim();
      if (/^sketch\s*:?\s*$/i.test(t)) return; // bare header, not content
      // One line may carry several statements separated by semicolons
      // (ellipse a((Start)); rectangle b[Work: x, y; retry]; a -> b).
      // Semicolons inside [labels] are data (surfaceSplit is bracket
      // aware). Title/layout/step/narration lines keep their prose.
      if (!t || /^(title|layout|step\d*)\s*:/i.test(t) || t.indexOf("::") >= 0 || isSketchLine(t)) {
        rawLines.push(l); return;
      }
      surfaceSplit(l, "semicolon").forEach(function (part) {
        if (part.trim()) rawLines.push(part.trim());
      });
    });
    // text id[label] at x,y in a diagram block is a heading/annotation,
    // not a sketch stroke: keep it in flow order and let paper layout
    // place it readably (log 2026-12-25: headings failed to parse and
    // sections stacked in a narrow vertical column).
    var hasDiagram = rawLines.some(function(l){ var t=l.trim();
      return t && !isSketchLine(t) && !/^(title|layout|step\d*)\s*:/i.test(t); });
    if (hasDiagram) rawLines = rawLines.map(function(l){
      var mm = /^(\s*text\s+\S+\s*\[[\s\S]*\])\s*at\s+-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?(?:\s+size\s*\d+(?:\.\d+)?)?\s*$/i.exec(l);
      return mm ? mm[1] : l; });
    src = rawLines.join("\n");
    var sketchLines = rawLines.filter(isSketchLine);
    if (sketchLines.length) {
      var otherLines = rawLines.filter(function (l) { return !isSketchLine(l); });
      var meaningful = otherLines.some(function (l) {
        var t = l.trim();
        return t && !/^(title|layout|step\d*|sketch)\s*:/i.test(t) && t.indexOf("//") !== 0 &&
          !/^(highlight|hl|laser|point|zoom|erase|eraser|lasso|select|clear)\s*:/i.test(t);
      });
      var sketch = compileSketch(src, sketchLines.map(function (l) { return l.trim(); }));
      if (!meaningful) return sketch;
      var base = compile(otherLines.join("\n"), opts);
      var dx = base.bounds.x1 - sketch.bounds.x1, dy = base.bounds.y2 + 100 - sketch.bounds.y1;
      sketch.all.forEach(function (e) { e.x += dx; e.y += dy; });
      var mergedBounds = { x1: Math.min(base.bounds.x1, sketch.bounds.x1 + dx),
        y1: base.bounds.y1, x2: Math.max(base.bounds.x2, sketch.bounds.x2 + dx),
        y2: sketch.bounds.y2 + dy };
      base.steps.push(sketch.steps[0]);
      base.all = base.all.concat(sketch.all);
      base.allIds = base.allIds.concat(sketch.allIds);
      base.declaredIds = (base.declaredIds || []).concat(sketch.declaredIds || []);
      base.errors = base.errors.concat(sketch.errors);
      base.warnings = base.warnings.concat(sketch.warnings);
      base.bounds = mergedBounds; base.overviewBounds = mergedBounds;
      base.geometry.width = Math.round(mergedBounds.x2 - mergedBounds.x1);
      base.geometry.height = Math.round(mergedBounds.y2 - mergedBounds.y1);
      base.counts.elements = base.all.length;
      base.counts.steps = base.steps.length;
      base.summary = (base.summary + " | " + sketch.summary );
      return base;
    }
    var doc = parse(src), nodes = {}, order = [], edges = [], frames = [];
    var errors = doc.errors.slice(), warnings = doc.warnings.slice();
    var stepOf = {}, declOf = {};
    // Explicit declarations (id[Label], shape/text/frame/note syntax)
    // create a NEW element in planCompiled, auto-renamed when the id
    // already exists on the board. A bare endpoint id (browser -> https)
    // is a reference: it reuses the live element of that id and only
    // auto-creates when no such element exists. This distinction is
    // what stops a new diagram reusing client/server/db from merging
    // into (and erasing) the previous diagram, while continuations
    // that point at existing boxes keep working.
    var declaredIds = {};
    var openFrames = []; // subgraph/loop frames collecting members
    function declare(node, si, explicit) {
      if (node.anon && nodes[node.id]) { // each anonymous shape is its own box
        var baseId = node.id, nn = 2;
        while (nodes[baseId + "-" + nn]) nn++;
        node = Object.assign({}, node, { id: baseId + "-" + nn });
      }
      if (explicit) declaredIds[node.id] = 1;
      openFrames.forEach(function (f) {
        if (node.type !== "frame" && f.node.members.indexOf(node.id) < 0)
          f.node.members.push(node.id);
      });
      if (!nodes[node.id]) { nodes[node.id] = node; order.push(node.id); stepOf[node.id] = si; declOf[node.id] = order.length; }
      else if (node.label && node.label !== node.id) { // redeclaration refines, keeps first step
        nodes[node.id].label = node.label;
        if (node.kind) nodes[node.id].kind = node.kind;
        if (node.type !== "rectangle") nodes[node.id].type = node.type;
        if (node.dashed) nodes[node.id].dashed = true;
        if (node.bold) nodes[node.id].bold = true;
        if (node.faded) nodes[node.id].faded = true;
      }
      return nodes[node.id];
    }
    function endpoint(tok, si, ln) {
      tok = String(tok || "").trim().replace(/;+\s*$/, "");
      if (!tok) return null;
      var n = parseNode(tok);
      if (n) return declare(n, si, true);
      // id: Label / id = Label / id "Label" / participant-style alias
      var dm = /^((?:[A-Za-z0-9_]|[\u0080-\uffff])(?:[A-Za-z0-9_.-]|[\u0080-\uffff])*)\s*(?::|=|\bas\b)\s*(.+)$/i.exec(tok) ||
               /^((?:[A-Za-z0-9_]|[\u0080-\uffff])(?:[A-Za-z0-9_.-]|[\u0080-\uffff])*)\s+["'](.+)["']$/.exec(tok);
      if (dm) return declare(finishNode(dm[1], "rectangle", dm[2], "", "", false), si, true);
      if (ID_RE.test(tok)) return declare({ id: tok, type: "rectangle", label: tok, kind: "", dashed: false, members: [] }, si, false);
      // Free phrase endpoint: "Client Browser -> API Server" -- the
      // phrase is the box label, slug is its id. A known id followed
      // by extra words keeps the box and carries the words as a
      // trailing edge label instead of inventing a new box.
      var words = tok.split(/\s+/);
      if (words.length > 1 && nodes[words[0]]) {
        var known = nodes[words[0]];
        return Object.assign({}, known, { trailing: words.slice(1).join(" ") });
      }
      var label = clean(scrubPlain(tok.replace(/^["']|["']$/g, "")));
      return declare(finishNode(slugId(label), "rectangle", label, "", "", false), si, true);
    }
    var actions = doc.steps.map(function () { return []; });
    var groups = [], layerRank = {}; // group: a,b ; front:/back: a
    doc.steps.forEach(function (st, si) {
      st.stmts.forEach(function (rawStmt) {
        var stmt = rawStmt && rawStmt.text != null ? rawStmt.text : rawStmt;
        var ln = rawStmt && rawStmt.line ? rawStmt.line : 0;
        if (stmt && stmt.node) { if (stmt.node.type === "frame") frames.push({ node: stmt.node, step: si }); declare(stmt.node, si, true); return; }
        stmt = String(stmt);
        var am = /^(highlight|hl|laser|point|zoom|clear|clear-board|clear-all|reset|reset-canvas|group|front|back|erase|eraser|lasso|select|dedupe)\s*:\s*(.*)$/i.exec(stmt) ||
                 (/^clear$/i.test(stmt.trim()) ? [stmt, "clear", ""] : null);
        if (am) {
          var ids = String(am[2] || "").split(/[\s,]+/).map(function (x) { return x.trim(); })
            .filter(function (x) { return x === "all" || ID_RE.test(x); });
          var atype = am[1].toLowerCase();
          if (atype === "group") {
            ids.forEach(function (id) { if (!nodes[id]) endpoint(id, si, ln); });
            if (ids.length > 1) groups.push(ids); return;
          }
          if (atype === "front" || atype === "back") {
            ids.forEach(function (id) { layerRank[id] = atype === "front" ? 1 : -1; }); return;
          }
          var isClear = /^(?:clear|clear-board|clear-all|reset|reset-canvas)$/.test(atype);
          actions[si].push({ type: atype === "point" ? "laser" : atype === "hl" ? "highlight"
            : atype === "eraser" ? "erase" : atype === "select" ? "lasso"
            : isClear ? "clear" : atype,
            // clear:/reset: scope words are not element ids
            ids: isClear ? ids.filter(function (id) {
              return !/^(?:all|board|canvas|everything)$/i.test(id); }) : ids,
            line: ln });
          return;
        }
        var trimmed = stmt.trim();
        // Mermaid structure: subgraph/loop/alt opens a frame that
        // collects everything declared until `end`.
        var sub = /^(?:subgraph|loop|alt|opt|par|critical|break|rect)\s+(.+)$/i.exec(trimmed);
        if (sub) {
          var subNode = parseNode(sub[1].trim()) ||
            finishNode(slugId(sub[1], "frame"), "frame", sub[1].trim(), "", "", false);
          subNode.type = "frame"; subNode.members = subNode.members || [];
          var fr = { node: subNode, step: si };
          frames.push(fr); declare(subNode, si, true); openFrames.push(fr);
          return;
        }
        if (/^end\s*;?$/i.test(trimmed)) { openFrames.pop(); return; }
        if (/^(?:classDef|class|style|linkStyle|click|activate|deactivate|autonumber|destroy|box)\b/i.test(trimmed) &&
            !parseNode(trimmed)) return; // styling directive: accepted, no rejection
        var part = /^(?:participant|actor)\s+(\S+)(?:\s+as\s+(.+))?$/i.exec(trimmed);
        if (part) { declare(finishNode(part[1], "ellipse", part[2] || part[1], "client", "", false), si, true); return; }
        var noteOver = /^note\s+(?:over|left of|right of)\s+[^:]+:\s*(.+)$/i.exec(trimmed);
        if (noteOver) {
          declare({ id: "note-" + slugId(noteOver[1], "note") + "-" + (order.length + 1),
            type: "stickynote", label: clean(scrubPlain(noteOver[1])), kind: "note",
            dashed: false, members: [] }, si, true); return;
        }
        if (/^(embed|iframe|link|magicframe)\b/i.test(trimmed) ||
            (/^(image|picture|photo)\s*:/i.test(trimmed) && !parseNode(trimmed))) {
          // Salvage as a labelled placeholder box (the words/URL stay
          // visible) instead of rejecting the line.
          var embLabel = trimmed.replace(/^(embed|iframe|link|magicframe|image|picture|photo)\s*:?\s*/i, "") || trimmed;
          declare({ id: "embed-" + slugId(embLabel, "embed") + "-" + (order.length + 1),
            type: "image", label: clean(scrubPlain(embLabel)), kind: "",
            dashed: true, members: [] }, si, true); return;
        }
        var awm = /^(arrow|line)\s+(\S+)\s*(?:->|--|to)?\s*(\S+)(?:\s*\|([^|]*)\|)?(?:\s*:\s*(.+))?\s*$/i.exec(stmt.trim());
        if (awm) {
          var aa = endpoint(awm[2], si, ln), ab = endpoint(awm[3], si, ln);
          if (aa && ab) edges.push({ id: "e" + (edges.length + 1) + "_" + aa.id + "_" + ab.id,
            from: aa.id, to: ab.id, label: clean(scrubPlain(awm[4] || awm[5] || "")),
            step: si, type: /line/i.test(awm[1]) ? "line" : "arrow",
            startArrowhead: null, strokeStyle: "solid", strokeWidth: 2, curvedHint: false });
          return;
        }
        var ep=edgeParts(stmt);
        if (ep.ops.length) {
          // Salvage incomplete chains ("a ->", "-> b", "a -> -> b"):
          // empty segments drop out, the rest still draws.
          var segs=[], ops=[];
          ep.segs.forEach(function (x, k) {
            if (x.trim()) { segs.push(x); if (k < ep.ops.length) ops.push(ep.ops[k]); }
            else if (k < ep.ops.length && segs.length) ops.push(ep.ops[k]);
          });
          if (segs.length === 1) { endpoint(segs[0], si, ln); return; }
          if (!segs.length) return;
          while (ops.length > segs.length - 1) ops.pop();
          while (ops.length < segs.length - 1) ops.push({ op: "->", label: "" });
          var ends = segs.map(function (x) { return endpoint(x, si, ln); });
          ops.forEach(function (o, k) {
            var a = ends[k], b = ends[k + 1];
            if (!a || !b) return;
            if (o.reversed) { var tmp = a; a = b; b = tmp; }
            var lab = clean(scrubPlain(o.label || "")) ||
              clean(scrubPlain((ends[k + 1] && ends[k + 1].trailing) || "")) ||
              clean(scrubPlain((ends[k] && ends[k].trailing) || ""));
            edges.push({ id: "e" + (edges.length + 1) + "_" + a.id + "_" + b.id, from: a.id, to: b.id,
              label: lab, step: si,
              type: o.op === "--" ? "line" : "arrow",
              startArrowhead: o.op === "<->" ? "arrow" : null,
              strokeStyle: o.dashed ? "dashed" : "solid",
              strokeWidth: o.op === "==>" ? 4 : 2,
              curvedHint: o.op === "~>" });
          });
          return;
        }
        var n = parseNode(stmt);
        if (n) { if (n.type === "frame") frames.push({ node: n, step: si }); declare(n, si, true); return; }
        // id: Label / id = Label definitions and bare ids
        var def = endpoint(stmt, si, ln);
        if (def && (ID_RE.test(stmt.trim()) ||
            /^\S+\s*(?::|=|\bas\b)\s*.+$/i.test(stmt.trim()))) return;
        // Free writing: any other line lands on the board as text,
        // exactly as written -- never rejected, never dropped.
        if (def && nodes[def.id] && def.label === clean(scrubPlain(stmt.trim())) &&
            order.indexOf(def.id) === order.length - 1) {
          // endpoint() made a phrase box; convert it to free text
          nodes[def.id].type = "text"; nodes[def.id].kind = "";
        }
      });
    });
    // No duplicate merging: two boxes with the same words are two
    // boxes, and every arrow stays bound to the exact id written.
    var frameOfId = {};
    frames.forEach(function (f) { (f.node.members || []).forEach(function (id) {
      (frameOfId[id] = frameOfId[id] || []).push(f.node.id); }); });
    edges.forEach(function (e, i) { // stable edge ids
      e.id = "e" + (i + 1) + "_" + e.from + "_" + e.to;
    });
    // Reveal matching: an arrow appears in the step that narrates it.
    // If an endpoint box was only declared in a later step, pull the box
    // earlier to the arrow's step instead of delaying the arrow (the
    // old max() pushed e.g. SYN into the SYN-ACK step).
    edges.forEach(function (e) {
      if (stepOf[e.from] == null || e.step < stepOf[e.from]) stepOf[e.from] = e.step;
      if (stepOf[e.to] == null || e.step < stepOf[e.to]) stepOf[e.to] = e.step;
    });
    // validate action ids / frame members / groups against declared ids
    // plus exact live board ids (N4 follow-up: reference, never redeclare)
    var knownIds = {};
    (opts.knownIds || []).forEach(function (id) { knownIds[id] = 1; });
    var known = order.join(", ") || "none";
    actions.forEach(function (list) { list.forEach(function (a) {
      a.ids = a.ids.filter(function (id) {
        if (id === "all" || nodes[id] || knownIds[id]) return true;
        errors.push((a.line ? "line " + a.line + ": " : "") + "unknown id '" + id + "' in " + a.type + ": (known: " + known + ")");
        return false;
      });
    }); });
    frames.forEach(function (f) { (f.node.members || []).forEach(function (id) {
      if (!nodes[id] && !knownIds[id]) endpoint(id, f.step || 0, 0); // member named = box created
    }); });
    groups = groups.map(function (g) { return g.filter(function (id) { return nodes[id] || knownIds[id]; }); })
                   .filter(function (g) { return g.length > 1; });
    var groupOf = {};
    groups.forEach(function (g, gi) { g.forEach(function (id) { (groupOf[id] = groupOf[id] || []).push("sl-group-" + (gi + 1)); }); });
    // Unknown kinds keep their name (customData) and render plain:
    // a kind word is never a reason to warn or drop anything.

    var lr = doc.layout !== "tb" && doc.layout !== "tree";
    var isArray = doc.layout === "array" || doc.layout === "list";
    var layeredIds = order.filter(function (id) {
      var t = nodes[id].type; return t !== "frame" && t !== "stickynote" && t !== "text" && t !== "freedraw";
    });
    var belowIds = order.filter(function (id) {
      var t = nodes[id].type; return t === "stickynote" || t === "text" || t === "freedraw";
    });
    // array/list pointer lane: head/tail/ptr/cur or client-kind nodes with
    // an edge into a cell sit above the row, elbow down to the cell top.
    var pointerIds = [];
    if (isArray) {
      pointerIds = layeredIds.filter(function (id) {
        return (/^(head|tail|ptr|cur|prev|next|slow|fast)$/i.test(id) || nodes[id].kind === "client") &&
          edges.some(function (e) { return e.from === id && layeredIds.indexOf(e.to) >= 0; });
      });
    }
    var cellIds = layeredIds.filter(function (id) { return pointerIds.indexOf(id) < 0; });

    // ---- chapters: frame = chapter block; overlapping/all-covering frame
    // is a recap/decoration frame (bbox of members), never a block.
    var chapterFrames = [], recapFrames = [], memberOf = {};
    frames.forEach(function (f) {
      var mem = (f.node.members || []).filter(function (id) { return cellIds.indexOf(id) >= 0; });
      if (!mem.length) { // "frame: Chapter": nodes first declared in that
        // step onward, until the next frame step
        var nextStep = Math.min.apply(null, frames.filter(function (g) { return g.step > f.step; })
          .map(function (g) { return g.step; }).concat([MAX_STEPS]));
        mem = cellIds.filter(function (id) { return stepOf[id] >= f.step && stepOf[id] < nextStep; });
      }
      f.members = mem;
      var overlaps = mem.some(function (id) { return memberOf[id]; });
      if (!mem.length || overlaps || mem.length >= cellIds.length) {
        if (overlaps) warnings.push("frame " + f.node.id + " overlaps another chapter: drawn as recap frame");
        recapFrames.push(f);
      } else {
        chapterFrames.push(f);
        mem.forEach(function (id) { memberOf[id] = f.node.id; });
      }
    });
    var blocks = chapterFrames.map(function (f) { return { frame: f, ids: f.members.slice() }; });
    var unassigned = cellIds.filter(function (id) { return !memberOf[id]; });
    if (unassigned.length || !blocks.length)
      blocks.push({ frame: null, ids: unassigned.length ? unassigned : cellIds.slice() });
    blocks.sort(function (a, b) {
      var ma = Math.min.apply(null, a.ids.map(function (id) { return declOf[id]; }).concat([1e9]));
      var mb = Math.min.apply(null, b.ids.map(function (id) { return declOf[id]; }).concat([1e9]));
      return ma - mb;
    });
    var blockOf = {};
    blocks.forEach(function (b, bi) { b.ids.forEach(function (id) { blockOf[id] = bi; }); });

    // ---- edge classification (per block): dashed + DFS back-edges are
    // return edges; self-loops curved; cross-block = chapter lane;
    // below/pointer endpoints get their own lanes. Teaching (declaration)
    // order decides which cycle edge is "the return".
    edges.forEach(function (e) {
      if (e.from === e.to) e.cls = "self";
      else if (pointerIds.indexOf(e.from) >= 0 || pointerIds.indexOf(e.to) >= 0) e.cls = "pointer";
      else if (belowIds.indexOf(e.from) >= 0 || belowIds.indexOf(e.to) >= 0 ||
               nodes[e.from].type === "frame" || nodes[e.to].type === "frame") e.cls = "below";
      else if (blockOf[e.from] !== blockOf[e.to]) e.cls = "chapter";
      else e.cls = "forward"; // DFS below demotes cycle back-edges to
      // return (dashed or not): teaching order decides which edge of a
      // cycle goes back, so a dashed cache-miss branch still layers
      // forward and the solid store->api edge takes the return lane.
    });
    blocks.forEach(function (b) {
      var color = {}; // 0 white 1 gray 2 black
      var succ = {};
      b.ids.forEach(function (id) { color[id] = 0; succ[id] = []; });
      edges.forEach(function (e) {
        if (e.cls === "forward" && blockOf[e.from] === blocks.indexOf(b)) succ[e.from].push(e);
      });
      function dfs(id) {
        color[id] = 1;
        succ[id].forEach(function (e) {
          if (color[e.to] === 1) e.cls = "return"; // back-edge: the return
          else if (color[e.to] === 0) dfs(e.to);
        });
        color[id] = 2;
      }
      b.ids.slice().sort(function (x, y) { return declOf[x] - declOf[y]; })
        .forEach(function (id) { if (!color[id]) dfs(id); });
    });
    if (isArray) edges.forEach(function (e) {
      if (e.cls === "forward" || e.cls === "return") {
        var fi = cellIds.indexOf(e.from), ti = cellIds.indexOf(e.to);
        e.cls = ti > fi ? "forward" : "return";
      }
    });

    // The board uses logical scene coordinates, and a blackboard is a
    // wide horizontal page on every screen: writing gets a broad page
    // to spread across (phone included), not a narrow phone-width strip
    // that stacks a lesson into one tall column. An explicit host width
    // may override the default.
    var screenWidth=typeof window!=="undefined"&&Number.isFinite(window.innerWidth)?window.innerWidth:1100;
    var paperWidth=Math.max(430,Math.min(1500,Number.isFinite(opts.paperWidth)?opts.paperWidth:Math.max(1180,screenWidth*.82)));
    var sizes = {};
    order.forEach(function (id) {
      sizes[id] = sizeNode(nodes[id],paperWidth); // box grows to fit: never truncated
    });
    // Distinct ports need room: grow a node's cross size (main size for
    // array pointers) so its busiest face fits PORT_SPACING between
    // ports. Return edges swap faces (near-side routing), so they count
    // on the source's in-face and the target's out-face.
    var faceCount = {};
    edges.forEach(function (e) {
      if (e.cls === "self" || !nodes[e.from] || !nodes[e.to]) return;
      var sides = e.cls === "pointer" ? [["from", "main"], ["to", "main"]]
        : e.cls === "return" ? [["from", "in"], ["to", "out"]]
        : [["from", "out"], ["to", "in"]];
      sides.forEach(function (sd) {
        var id = sd[0] === "from" ? e.from : e.to, key = id + ":" + sd[1];
        faceCount[key] = (faceCount[key] || 0) + 1;
      });
    });
    order.forEach(function (id) {
      ["in", "out", "main"].forEach(function (face) {
        var n = faceCount[id + ":" + face] || 0;
        if (n < 2) return;
        var spacing = PORT_SPACING;
        // Parallel labelled bundle (TCP SYN/SYN-ACK/ACK/Window/Timeout
        // between the same pair): shafts must be a label-height apart
        // or labels detach below the diagram to avoid each other.
        var pairLab = {};
        edges.forEach(function (e) {
          if (!e.label || e.label.length <= 6) return;
          var k = [e.from, e.to].sort().join(">");
          pairLab[k] = pairLab[k] || { n: 0, h: 0 };
          pairLab[k].n++; pairLab[k].h = Math.max(pairLab[k].h, edgeLabelBox(e.label).lh);
        });
        Object.keys(pairLab).forEach(function (k) {
          if (pairLab[k].n >= 3 && k.split(">").indexOf(id) >= 0)
            spacing = Math.max(spacing, pairLab[k].h + 10);
        });
        var need = (n - 1) * spacing + 44; // face grows for every port
        if (face === "main") { if (lr) sizes[id].w = Math.max(sizes[id].w, snap(need)); else sizes[id].h = Math.max(sizes[id].h, snap(need)); }
        else if (lr) sizes[id].h = Math.max(sizes[id].h, snap(need));
        else sizes[id].w = Math.max(sizes[id].w, snap(need));
      });
    });
    function mu(id) { return lr ? sizes[id].w : sizes[id].h; } // main-axis size
    function mv(id) { return lr ? sizes[id].h : sizes[id].w; } // cross-axis size

    // ---- one layout pass at given gaps; compile() may retry wider ----
    function layout(gapMain, gapCross) {
      var geom = {}; // id -> {u,v,mu,mv,block,layer} abstract (u main, v cross)
      var blockBox = []; // {u1,v1,u2,v2,frame}
      var cursorU = 0;
      blocks.forEach(function (b, bi) {
        var ids = b.ids;
        var fwd = edges.filter(function (e) { return e.cls === "forward" && blockOf[e.from] === bi; });
        var layer = {}, preds = {}, succs = {};
        ids.forEach(function (id) { layer[id] = 0; preds[id] = []; succs[id] = []; });
        fwd.forEach(function (e) { succs[e.from].push(e.to); preds[e.to].push(e.from); });
        if (isArray) ids.forEach(function (id, i) { layer[id] = i; });
        else { // longest-path layering on the forward DAG (topo order)
          var indeg = {}, queue = [];
          ids.forEach(function (id) { indeg[id] = preds[id].length; if (!indeg[id]) queue.push(id); });
          queue.sort(function (x, y) { return declOf[x] - declOf[y]; });
          while (queue.length) {
            var id = queue.shift();
            succs[id].forEach(function (to) {
              if (layer[to] < layer[id] + 1) layer[to] = layer[id] + 1;
              if (--indeg[to] === 0) queue.push(to);
            });
          }
        }
        var maxLayer = Math.max.apply(null, ids.map(function (id) { return layer[id]; }).concat([0]));
        // dummy nodes for long edges (ordering + staircase waypoints)
        var byLayer = [], dummyPred = {}, dummySucc = {};
        for (var L = 0; L <= maxLayer; L++) byLayer.push(ids.filter(function (id) { return layer[id] === L; }));
        if (!isArray && doc.layout !== "tree") fwd.forEach(function (e, ei) {
          var prev = e.from;
          for (var l = layer[e.from] + 1; l < layer[e.to]; l++) {
            var d = "__d" + ei + "_" + l;
            byLayer[l].push(d); dummyPred[d] = [prev]; dummySucc[prev] = (dummySucc[prev] || []).concat([d]);
            prev = d;
          }
          if (prev !== e.from) dummySucc[prev] = (dummySucc[prev] || []).concat([e.to]);
        });
        function predOf(x) {
          if (dummyPred[x]) return dummyPred[x];
          return preds[x].map(function (p) {
            // predecessor seen through its dummy chain tail if long edge
            var tail = p, guard = 0;
            while (dummySucc[tail] && guard++ < 40) {
              var nx = dummySucc[tail].filter(function (y) {
                return byLayer[layer[x] - 1] && byLayer[layer[x] - 1].indexOf(y) >= 0;
              })[0];
              if (!nx) break; tail = nx;
            }
            return tail;
          });
        }
        function succOf(x) {
          if (dummySucc[x]) return dummySucc[x];
          return succs[x].map(function (s) {
            var head = s, guard = 0, cur = x;
            while (dummySucc[cur] && guard++ < 40) {
              var nx = dummySucc[cur][0];
              if (byLayer[layer[x] + 1] && byLayer[layer[x] + 1].indexOf(nx) >= 0) { head = nx; break; }
              cur = nx;
            }
            return head;
          });
        }
        function crossings() {
          var total = 0;
          for (var l = 0; l < maxLayer; l++) {
            var posA = {}, posB = {};
            byLayer[l].forEach(function (x, i) { posA[x] = i; });
            byLayer[l + 1].forEach(function (x, i) { posB[x] = i; });
            var pairs = [];
            byLayer[l].forEach(function (x) {
              (dummySucc[x] || succs[x] || []).forEach(function (y) {
                if (posB[y] != null) pairs.push([posA[x], posB[y]]);
              });
              if (!dummySucc[x] && succs[x]) succs[x].forEach(function (y) {
                // long edge without dummy (tree/array): ignore
                void y;
              });
            });
            for (var i = 0; i < pairs.length; i++) for (var j = i + 1; j < pairs.length; j++)
              if ((pairs[i][0] - pairs[j][0]) * (pairs[i][1] - pairs[j][1]) < 0) total++;
          }
          return total;
        }
        // Blood WASM ordering for large diagrams only (>80 nodes incl.
        // dummies): exact replica of the JS sweeps below, feature-flagged
        // (bloodlayout.js), any failure falls through to JS unchanged.
        var bloodDone = false;
        if (!isArray && typeof globalThis !== "undefined" && globalThis.SLBloodLayout) {
          try {
            var flat = [];
            byLayer.forEach(function (row) { row.forEach(function (x) { flat.push(x); }); });
            if (flat.length > (globalThis.SLBloodLayout.threshold || 80) &&
                globalThis.SLBloodLayout.isReady()) {
              var idxOf = {}; flat.forEach(function (x, i) { idxOf[x] = i; });
              var layerOf = {}, inLayer = {};
              byLayer.forEach(function (row, l) { row.forEach(function (x) { layerOf[x] = l; inLayer[x] = l; }); });
              function csr(fn) {
                var off = [0], nbr = [];
                flat.forEach(function (x) {
                  fn(x).forEach(function (y) { if (idxOf[y] != null) nbr.push(idxOf[y]); });
                  off.push(nbr.length);
                });
                return { off: off, nbr: nbr };
              }
              var downC = csr(function (x) {
                return predOf(x).filter(function (p) { return inLayer[p] === layerOf[x] - 1; });
              });
              var upC = csr(function (x) {
                return succOf(x).filter(function (s) { return inLayer[s] === layerOf[x] + 1; });
              });
              var cross = [];
              for (var cl = 0; cl < maxLayer; cl++) byLayer[cl].forEach(function (x) {
                (dummySucc[x] || succs[x] || []).forEach(function (y) {
                  if (inLayer[y] === cl + 1) cross.push(idxOf[x], idxOf[y]);
                });
              });
              var layerOff = [0];
              byLayer.forEach(function (row) { layerOff.push(layerOff[layerOff.length - 1] + row.length); });
              var enc = [flat.length, byLayer.length]
                .concat(flat.map(function (x) { return layerOf[x]; }))
                .concat(flat.map(function (x) { return declOf[x] || 1000000; }))
                .concat(layerOff)
                .concat(flat.map(function (_x, i) { return i; }))
                .concat(downC.off, [downC.nbr.length], downC.nbr)
                .concat(upC.off, [upC.nbr.length], upC.nbr)
                .concat([cross.length / 2], cross);
              var ordered = globalThis.SLBloodLayout.order(new Uint32Array(enc), flat.length);
              if (ordered && ordered.length === flat.length) {
                var seenIdx = {};
                var okOrder = true;
                for (var oi = 0; oi < ordered.length; oi++) {
                  if (ordered[oi] >= flat.length || seenIdx[ordered[oi]]) { okOrder = false; break; }
                  seenIdx[ordered[oi]] = 1;
                  if (layerOf[flat[ordered[oi]]] !== layerOf[flat[oi]]) { okOrder = false; break; }
                }
                if (okOrder) {
                  byLayer = byLayer.map(function (row, l) {
                    return Array.prototype.slice.call(ordered, layerOff[l], layerOff[l + 1])
                      .map(function (i) { return flat[i]; });
                  });
                  bloodDone = true;
                }
              }
            }
          } catch (e) { bloodDone = false; /* JS sweeps below */ }
        }
        if (!isArray && !bloodDone) { // barycenter sweeps both ways, keep best ordering
          var best = byLayer.map(function (r) { return r.slice(); }), bestScore = crossings();
          for (var sweep = 0; sweep < 8; sweep++) {
            var down = sweep % 2 === 0;
            var range = down ? byLayer.map(function (_r, i) { return i; })
                             : byLayer.map(function (_r, i) { return maxLayer - i; });
            range.forEach(function (l) {
              var refLayer = down ? byLayer[l - 1] : byLayer[l + 1];
              if (!refLayer) return;
              var pos = {}; refLayer.forEach(function (x, i) { pos[x] = i; });
              byLayer[l] = byLayer[l].map(function (x, i) {
                var ns = (down ? predOf(x) : succOf(x)).filter(function (p) { return pos[p] != null; });
                var bary = ns.length ? ns.reduce(function (s, p) { return s + pos[p]; }, 0) / ns.length : i;
                return { x: x, bary: bary, i: i, d: declOf[x] || 1e6 };
              }).sort(function (a, c) { return a.bary - c.bary || a.i - c.i || a.d - c.d; })
                .map(function (o) { return o.x; });
            });
            var score = crossings();
            if (score < bestScore) { bestScore = score; best = byLayer.map(function (r) { return r.slice(); }); }
            else if (sweep > 1 && score === bestScore) break;
          }
          byLayer = best;
        }
        // main-axis positions: disjoint layer intervals by construction
        var layerU = [], layerSpan = [], u = cursorU;
        // no outer return margin: near-side returns use inter-layer
        // channels, so the block is exactly its layers (narrower = the
        // whole diagram fits a phone overview sooner)
        for (var l2 = 0; l2 <= maxLayer; l2++) {
          var span = Math.max.apply(null, byLayer[l2].filter(function (x) { return nodes[x]; })
            .map(mu).concat([0]));
          layerU.push(u); layerSpan.push(span); u += span + gapMain;
        }
        var blockRight = u - gapMain;
        // Chapter title must fit inside its frame's width (frame =
        // block + 60 padding): a long chapter name widens its block
        // (empty space inside the frame) instead of being clipped or
        // spilling over the next chapter. lr only; tb frames expand
        // in frameSkeleton (their width is the cross axis).
        if (lr && b.frame)
          blockRight = Math.max(blockRight,
            cursorU + frameTitleW(b.frame.node.label) - 60);
        // cross-axis: cursor per layer (no overlap by construction),
        // then alignment toward neighbour median if the layer stays clear
        var centre = {};
        byLayer.forEach(function (row) {
          var real = row.filter(function (x) { return nodes[x]; });
          var total = real.reduce(function (s, id) { return s + mv(id) + gapCross; }, -gapCross);
          var v = -total / 2;
          real.forEach(function (id) { centre[id] = v + mv(id) / 2; v += mv(id) + gapCross; });
        });
        if (doc.layout === "tree" && !isArray) { // parent centred over children span
          var roots = ids.filter(function (id) { return !preds[id].length; });
          var seen = {};
          function subtreeWidth(id) {
            if (seen[id]) return mv(id); seen[id] = 1;
            var kids = succs[id].filter(function (k) { return preds[k].length === 1; });
            if (!kids.length) return mv(id);
            return Math.max(mv(id), kids.reduce(function (s, k) { return s + subtreeWidth(k) + gapCross; }, -gapCross));
          }
          seen = {};
          function place(id, start) {
            var w = subtreeWidth(id);
            centre[id] = start + w / 2;
            var kids = succs[id].filter(function (k) { return preds[k].length === 1; });
            var kw = kids.reduce(function (s, k) { return s + subtreeWidth(k) + gapCross; }, -gapCross);
            var cv = start + (w - kw) / 2;
            kids.forEach(function (k) { place(k, cv); cv += subtreeWidth(k) + gapCross; });
          }
          var rv = -roots.reduce(function (s, r) { return s + subtreeWidth(r) + gapCross; }, -gapCross) / 2;
          roots.forEach(function (r) { place(r, rv); rv += subtreeWidth(r) + gapCross; });
          // resolve any same-layer overlap the centring created (cursor fix)
          byLayer.forEach(function (row) {
            var real = row.filter(function (x) { return nodes[x]; })
              .sort(function (a, c) { return centre[a] - centre[c] || declOf[a] - declOf[c]; });
            for (var i = 1; i < real.length; i++) {
              var minC = centre[real[i - 1]] + mv(real[i - 1]) / 2 + gapCross + mv(real[i]) / 2;
              if (centre[real[i]] < minC) centre[real[i]] = minC;
            }
          });
        } else if (!isArray) {
          for (var pass = 0; pass < 2; pass++) {
            byLayer.forEach(function (row) {
              row.filter(function (x) { return nodes[x]; }).forEach(function (id) {
                var ns = preds[id].concat(succs[id]).filter(function (n) { return centre[n] != null; });
                if (!ns.length) return;
                var sorted = ns.map(function (n) { return centre[n]; }).sort(function (a, c) { return a - c; });
                var want = sorted[Math.floor(sorted.length / 2)];
                var delta = want - centre[id];
                if (!delta) return;
                var rowReal = row.filter(function (x) { return nodes[x]; });
                var idx = rowReal.indexOf(id);
                var lo = idx > 0 ? centre[rowReal[idx - 1]] + mv(rowReal[idx - 1]) / 2 + gapCross + mv(id) / 2 : -1e9;
                var hi = idx < rowReal.length - 1
                  ? centre[rowReal[idx + 1]] - mv(rowReal[idx + 1]) / 2 - gapCross - mv(id) / 2 : 1e9;
                centre[id] = Math.max(lo, Math.min(hi, centre[id] + delta));
              });
            });
          }
        }
        ids.forEach(function (id) {
          geom[id] = { u: layerU[layer[id]] + (layerSpan[layer[id]] - mu(id)) / 2,
                       v: centre[id] - mv(id) / 2, mu: mu(id), mv: mv(id),
                       block: bi, layer: layer[id] };
        });
        var v1 = Math.min.apply(null, ids.map(function (id) { return geom[id].v; }).concat([0]));
        var v2 = Math.max.apply(null, ids.map(function (id) { return geom[id].v + geom[id].mv; }).concat([0]));
        var returns = edges.filter(function (e) { return e.cls === "return" && blockOf[e.from] === bi; });
        var laneIdx = { above: 0, below: 0 }, boxV1 = v1, boxV2 = v2;
        returns.forEach(function (e) {
          var ga = geom[e.from], gb = geom[e.to];
          e.adjacentReturn = !!(ga && gb && ga.layer === gb.layer + 1);
          if (e.adjacentReturn) { e.laneV = null; return; } // channel shaft, no lane
          // multi-layer return: lane on the side its ports already lean
          // to (shorter verticals, lanes split instead of nesting), each
          // lane distinct; space is reserved in the block box either way
          var mid = ga && gb ? (ga.v + ga.mv / 2 + gb.v + gb.mv / 2) / 2 : boxV2;
          var side = mid < (boxV1 + boxV2) / 2 ? "above" : "below";
          e.laneSide = side;
          e.laneV = side === "above" ? boxV1 - 38 - laneIdx.above++ * 24
                                     : boxV2 + 38 + laneIdx.below++ * 24;
          if (side === "above") v1 = Math.min(v1, e.laneV - 18);
          else v2 = Math.max(v2, e.laneV + 18);
        });
        blockBox.push({ u1: cursorU, v1: v1, u2: blockRight, v2: v2, frame: b.frame,
                        layerU: layerU, layerSpan: layerSpan, maxLayer: maxLayer,
                        byLayer: byLayer, gapMain: gapMain });
        cursorU = blockRight + 128; // chapter gutter (frame padding inside)
      });
      var diagU2 = blockBox.length ? blockBox[blockBox.length - 1].u2 : 0;
      var diagV1 = Math.min.apply(null, blockBox.map(function (b) { return b.v1; }).concat([0]));
      var diagV2 = Math.max.apply(null, blockBox.map(function (b) { return b.v2; }).concat([0]));
      // pointer lane above array cells
      pointerIds.forEach(function (id) {
        var target = (edges.filter(function (e) { return e.from === id && geom[e.to]; })[0] || {}).to;
        var tc = target ? geom[target].u + geom[target].mu / 2 : 80;
        geom[id] = { u: tc - mu(id) / 2, v: diagV1 - mv(id) - 56, mu: mu(id), mv: mv(id), block: 0, layer: -1 };
      });
      if (pointerIds.length) diagV1 = Math.min.apply(null, pointerIds.map(function (id) { return geom[id].v; }));
      // chapter-lane edges travel below all blocks
      var chapterEdges = edges.filter(function (e) { return e.cls === "chapter"; });
      chapterEdges.forEach(function (e, i) { e.laneV = diagV2 + 36 + i * 20; });
      var belowLaneV = diagV2 + (chapterEdges.length ? 36 + chapterEdges.length * 20 + 64 : 92); // room for edge labels under shafts
      // Flow annotations in real x/y rows, independent of graph orientation.
      // Sections share rows across the wide blackboard page, like a teacher
      // writing across the board, instead of each paragraph taking a full
      // narrow width and stacking into one tall column. No prescribed
      // headings or teaching sequence.
      var graphW=lr?diagU2:diagV2-diagV1;
      var wrapW=Math.max(paperWidth,1800,Math.min(graphW,2200),...belowIds.map(function(id){return sizes[id].w;}));
      var bx=0, by=lr?(layeredIds.length?belowLaneV+20:20):(layeredIds.length?diagU2+64:20), rowH=0;
      var notesU2=diagU2,notesV2=diagV2;
      // Distinct note-only frames are separate reading sections. Their
      // native bounds add 56px above and 36px below members, plus a title.
      // Keep exclusive member groups contiguous and reserve a full gutter.
      var noteFrame={};
      frames.forEach(function(f){
        var ids=(f.node.members||[]).filter(function(id){return !!nodes[id];});
        if(ids.length && ids.every(function(id){return belowIds.indexOf(id)>=0 && (frameOfId[id]||[]).length===1;}))
          ids.forEach(function(id){noteFrame[id]=f.node.id;});
      });
      var flow=[],placedFrames=new Set();
      belowIds.forEach(function(id){
        var group=noteFrame[id];
        if(!group){flow.push(id);return;}
        if(placedFrames.has(group))return;
        placedFrames.add(group);
        belowIds.forEach(function(other){if(noteFrame[other]===group)flow.push(other);});
      });
      var previousGroup=null,hasPrevious=false;
      flow.forEach(function(id){
        var group=noteFrame[id]||null;
        if(hasPrevious&&group!==previousGroup&&(group||previousGroup)){
          bx=0;by+=rowH+140;rowH=0;
        }
        previousGroup=group;hasPrevious=true;
        var w=sizes[id].w,h=sizes[id].h;
        if(bx>0&&bx+w>wrapW){bx=0;by+=rowH+28;rowH=0;}
        var u=lr?bx:by,v=lr?by:diagV1+bx;
        geom[id]={u:u,v:v,mu:lr?w:h,mv:lr?h:w,block:-1,layer:-1};
        notesU2=Math.max(notesU2,u+geom[id].mu);notesV2=Math.max(notesV2,v+geom[id].mv);
        bx+=w+28;rowH=Math.max(rowH,h);
      });
      var allV2=notesV2,allU2=notesU2;
      return { geom: geom, blockBox: blockBox, diagU2: diagU2, diagV1: diagV1, diagV2: diagV2,
               belowLaneV: belowLaneV, allU2: allU2, allV2: allV2 };
    }

    // ---- ports + routing (abstract space, then mapped to x/y) ----
    function routeAll(L) {
      var geom = L.geom;
      // A vertical channel must stay clear of every box: internal
      // channels are clamped inside their inter-layer gap, and the
      // outer channels (chapter/return lanes in the 128px gutter) are
      // mapped into the safe gutter band -- the old 34+laneOff could
      // land inside the neighbouring chapter's widest box when a
      // lane offset pushed it past the block edge (WhatsApp chapter
      // edge through the Push box). The mapping keeps distinct lane
      // offsets distinct inside the band.
      function gutterOff(laneOff) {
        var bl = blood(); if (bl && bl.gutterOff) { var gv = bl.gutterOff(laneOff || 0); if (gv != null) return gv; }
        var o = ((laneOff || 0) + 36) % 90;
        if (o < 0) o += 90;
        return 22 + o; // 22..111: clear of boxes both sides of gutter
      }
      function channelAfter(bi, layerIdx, laneOff) {
        var bb = L.blockBox[bi];
        if (layerIdx >= bb.maxLayer) return bb.u2 + gutterOff(laneOff);
        var lo = bb.layerU[layerIdx] + bb.layerSpan[layerIdx] + 16;
        var hi = bb.layerU[layerIdx + 1] - 16;
        var wantC = bb.layerU[layerIdx] + bb.layerSpan[layerIdx] + (bb.gapMain / 2) + (laneOff || 0);
        var bl2 = blood(); if (bl2 && bl2.channelClamp) { var cv = bl2.channelClamp(lo, hi, wantC); if (cv != null) return cv; }
        return Math.max(lo, Math.min(hi, wantC));
      }
      function channelBefore(bi, layerIdx, laneOff) {
        var bb = L.blockBox[bi];
        if (layerIdx <= 0) return bb.u1 - gutterOff(laneOff);
        var lo = bb.layerU[layerIdx - 1] + bb.layerSpan[layerIdx - 1] + 16;
        var hi = bb.layerU[layerIdx] - 16;
        var wantB = bb.layerU[layerIdx] - bb.gapMain / 2 + (laneOff || 0);
        var bl3 = blood(); if (bl3 && bl3.channelClamp) { var cv2 = bl3.channelClamp(lo, hi, wantB); if (cv2 != null) return cv2; }
        return Math.max(lo, Math.min(hi, wantB));
      }
      // port slots: distinct points per side, ordered by neighbour centre
      var portReq = {}; // key id:side -> [{edge, end, sortV}]
      function req(id, side, e, end, sortV, seq) {
        (portReq[id + ":" + side] = portReq[id + ":" + side] || [])
          .push({ edge: e, end: end, sortV: sortV, seq: seq });
      }
      edges.forEach(function (e, seq) {
        if (e.cls === "self" || !geom[e.from] || !geom[e.to]) return;
        if (e.cls === "pointer") { req(e.from, "down", e, "from", geom[e.to].u, seq); req(e.to, "up", e, "to", geom[e.from].u, seq); return; }
        if (e.cls === "return") { // near faces: out of upstream, into downstream
          req(e.from, "in", e, "from", geom[e.to].v + geom[e.to].mv / 2, seq);
          req(e.to, "out", e, "to", geom[e.from].v + geom[e.from].mv / 2, seq);
          return;
        }
        req(e.from, "out", e, "from", geom[e.to].v + geom[e.to].mv / 2, seq);
        req(e.to, "in", e, "to", geom[e.from].v + geom[e.from].mv / 2, seq);
      });
      var portOff = {}; // edgeId:end -> cross offset from centre
      Object.keys(portReq).forEach(function (key) {
        // tie-break by edge declaration order: parallel shafts read in
        // teaching sequence top-to-bottom (SYN, SYN-ACK, ACK, data)
        var list = portReq[key].sort(function (a, b) { return a.sortV - b.sortV || a.seq - b.seq; });
        var id = key.split(":")[0], side = key.split(":")[1];
        var sideLen = (side === "up" || side === "down") ? geom[id].mu : geom[id].mv;
        var want = PORT_SPACING, pairLab2 = {};
        edges.forEach(function (e) {
          if (!e.label || e.label.length <= 6) return;
          var k = [e.from, e.to].sort().join(">");
          pairLab2[k] = pairLab2[k] || { n: 0, h: 0 };
          pairLab2[k].n++; pairLab2[k].h = Math.max(pairLab2[k].h, edgeLabelBox(e.label).lh);
        });
        Object.keys(pairLab2).forEach(function (k) {
          if (pairLab2[k].n >= 3 && k.split(">").indexOf(id) >= 0)
            want = Math.max(want, pairLab2[k].h + 10);
        });
        var spacing = list.length < 2 ? 0 : Math.min(want, Math.max(18, (sideLen - 36) / (list.length - 1)));
        var blp = blood(), offs = blp && blp.portOffsets ? blp.portOffsets(list.length, sideLen, want) : null;
        list.forEach(function (r, i) {
          portOff[r.edge.id + ":" + r.end] = offs && offs[i] != null ? offs[i]
            : (i - (list.length - 1) / 2) * spacing;
        });
      });
      function portPoint(id, side, e, end) {
        var g = geom[id], off = portOff[e.id + ":" + end] || 0;
        var cu = g.u + g.mu / 2, cv = g.v + g.mv / 2, t = nodes[id].type;
        if (side === "out" || side === "in") {
          var dv = Math.max(-g.mv / 2 + 12, Math.min(g.mv / 2 - 12, off));
          var half = g.mu / 2;
          if (t === "diamond") half = (g.mu / 2) * (1 - Math.abs(dv) / (g.mv / 2));
          else if (t === "ellipse") half = (g.mu / 2) * Math.sqrt(Math.max(0, 1 - Math.pow(dv / (g.mv / 2), 2)));
          return { u: cu + (side === "out" ? half : -half), v: cv + dv };
        }
        var du = Math.max(-g.mu / 2 + 12, Math.min(g.mu / 2 - 12, off));
        // up/down ports sit on the actual boundary too: a diamond's
        // top/bottom is a vertex, so an offset port lies on the slanted
        // face below/above the bounding-box edge; an ellipse port lies
        // on the curve. Bounding-box ports floated disconnected.
        var inset = 0;
        if (t === "diamond") inset = (g.mv / 2) * Math.abs(du) / Math.max(1, g.mu / 2);
        else if (t === "ellipse")
          inset = (g.mv / 2) * (1 - Math.sqrt(Math.max(0,
            1 - Math.pow(du / Math.max(1, g.mu / 2), 2))));
        return { u: cu + du,
                 v: side === "down" ? g.v + g.mv - inset : g.v + inset };
      }
      function gapV(bi, layerIdx, wantV) { // a v in a cross-gap of that layer
        var bb = L.blockBox[bi], row = (bb.byLayer[layerIdx] || []).filter(function (x) { return geom[x]; });
        if (!row.length) return wantV;
        var ivs = row.map(function (id) { return [geom[id].v - 8, geom[id].v + geom[id].mv + 8]; })
                     .sort(function (a, b) { return a[0] - b[0]; });
        var cands = [ivs[0][0] - 18];
        for (var i = 0; i + 1 < ivs.length; i++) cands.push((ivs[i][1] + ivs[i + 1][0]) / 2);
        cands.push(ivs[ivs.length - 1][1] + 18);
        return cands.sort(function (a, b) { return Math.abs(a - wantV) - Math.abs(b - wantV); })[0];
      }
      var pairCount = {}, pairSeen = {};
      edges.forEach(function (e) {
        var k = [e.from, e.to].sort().join(">");
        pairCount[k] = (pairCount[k] || 0) + 1;
      });
      // distinct channel lane per parallel edge (same unordered pair):
      // shafts already differ by port, verticals must not share a line
      function pairLaneOff(e) {
        var k = [e.from, e.to].sort().join(">");
        var idx = pairSeen[k] = (pairSeen[k] || 0) + 1;
        return pairCount[k] > 1 ? (idx - 1 - (pairCount[k] - 1) / 2) * 18 : 0;
      }
      var returnChanSeen = {}, laneReturnSeen = 0;
      // Forward edges leaving the same layer used to share one channel
      // line: their horizontal shafts overlapped collinearly (bus line
      // hiding individual arrows). Give each a distinct lane in the
      // channel, ordered by target position so lanes never cross.
      var fwdChanTotal = {}, fwdChanSeen = {};
      edges.filter(function (e) { return e.cls === "forward" && geom[e.from] && geom[e.to]; })
        .sort(function (a, b) {
          return (geom[a.to].v + geom[a.to].mv / 2) - (geom[b.to].v + geom[b.to].mv / 2);
        })
        .forEach(function (e) {
          var k = geom[e.from].block + ":" + geom[e.from].layer;
          e._fwdLaneIdx = fwdChanTotal[k] = (fwdChanTotal[k] || 0) + 1;
          e._fwdLaneKey = k;
        });
      function fwdLaneOff(e) {
        var total = fwdChanTotal[e._fwdLaneKey] || 1;
        if (total < 2) return 0;
        var spacing = Math.min(16, 48 / (total - 1)); // lanes stay within +-24 of channel centre
        return (e._fwdLaneIdx - 1 - (total - 1) / 2) * spacing;
      }
      var LANE_OFFS = [42, -42, 34, -34]; // outside forward lanes (+-24): return shafts never share a forward line
      edges.forEach(function (e) {
        e.route = "elbow"; e.pts = [];
        if (!geom[e.from] || !geom[e.to]) return;
        var ga = geom[e.from], gb = geom[e.to];
        if (e.cls === "self") { // curved loop above the node, in the cross gap
          var cx = ga.u + ga.mu / 2, top = ga.v, lift = 34;
          // Loop feet on the real boundary: diamond feet sit on the
          // slanted faces, ellipse feet on the curve (bounding-box top
          // floated above both, disconnected).
          var footInset = 0, selfType = nodes[e.from] && nodes[e.from].type;
          if (selfType === "diamond")
            footInset = (ga.mv / 2) * 22 / Math.max(1, ga.mu / 2);
          else if (selfType === "ellipse")
            footInset = (ga.mv / 2) * (1 - Math.sqrt(Math.max(0,
              1 - Math.pow(22 / Math.max(1, ga.mu / 2), 2))));
          e.route = "curved";
          e.pts = [{ u: cx - 22, v: top + footInset },
                   { u: cx - 22, v: top - lift },
                   { u: cx + 22, v: top - lift },
                   { u: cx + 22, v: top + footInset }];
          return;
        }
        if (e.cls === "pointer") {
          var p0 = portPoint(e.from, "down", e, "from"), p1 = portPoint(e.to, "up", e, "to");
          var midV = (p0.v + p1.v) / 2;
          e.pts = [p0, { u: p0.u, v: midV }, { u: p1.u, v: midV }, p1];
          return;
        }
        var laneOff = pairLaneOff(e);
        if (e.cls === "return") {
          // NEAR-SIDE return: leave the source's upstream face, enter the
          // target's downstream face. Adjacent layers: one short shaft in
          // the shared channel, parallel to (and port-distinct from) the
          // forward arrow -- who replied to whom is readable at a glance.
          var src = portPoint(e.from, "in", e, "from"), dst = portPoint(e.to, "out", e, "to");
          if (e.adjacentReturn) {
            var rKey = ga.block + ":" + gb.layer;
            var rIdx = returnChanSeen[rKey] = (returnChanSeen[rKey] || 0) + 1;
            var rTotal = edges.filter(function (x) {
              return x.cls === "return" && x.adjacentReturn && geom[x.from] &&
                geom[x.from].block === ga.block && geom[x.to].layer === gb.layer;
            }).length;
            var ch = channelAfter(ga.block, gb.layer,
              laneOff || Math.max(-34, Math.min(34, (rIdx - 1 - (rTotal - 1) / 2) * 20 + 10)));
            if (e.curvedHint) {
              e.route = "curved";
              e.pts = [src, { u: ch, v: (src.v + dst.v) / 2 }, dst];
            } else if (Math.abs(src.v - dst.v) <= 10) {
              e.route = "straight"; e.pts = [src, dst]; // no elbow kink
            } else {
              e.pts = [src, { u: ch, v: src.v }, { u: ch, v: dst.v }, dst];
            }
          } else {
            // multi-layer: down/up the channel beside the source, along
            // its reserved lane, into the target's near face. Verticals
            // sit in inter-layer channels, never round the far side.
            var laneV = e.laneV != null ? e.laneV : L.diagV2 + 38;
            var rOff = laneOff || LANE_OFFS[laneReturnSeen++ % LANE_OFFS.length];
            var chA = ga.block >= 0 ? channelBefore(ga.block, ga.layer, rOff) : src.u - 36;
            var chB = gb.block >= 0 ? channelAfter(gb.block, gb.layer, rOff) : dst.u + 36;
            e.route = e.curvedHint ? "curved" : "elbow";
            e.pts = e.curvedHint
              ? [src, { u: chA, v: laneV }, { u: chB, v: laneV }, dst]
              : [src, { u: chA, v: src.v }, { u: chA, v: laneV },
                 { u: chB, v: laneV }, { u: chB, v: dst.v }, dst];
          }
        } else {
          var out = portPoint(e.from, "out", e, "from"), inn = portPoint(e.to, "in", e, "to");
          var bi = ga.block;
          if (e.cls === "forward") {
            var adjacent = gb.layer === ga.layer + 1;
            if (e.curvedHint && adjacent) {
              e.route = "curved";
              e.pts = [out, { u: (out.u + inn.u) / 2, v: (out.v + inn.v) / 2 - 30 }, inn];
            } else if (adjacent && Math.abs(out.v - inn.v) <= 10 && !e.curvedHint) {
              e.route = "straight"; e.pts = [out, inn]; // parallel shafts stay straight + port-distinct
            } else { // elbow staircase through inter-layer channels
              var pts = [out], curV = out.v;
              for (var l = ga.layer; l < gb.layer; l++) {
                var ch2 = channelAfter(bi, l, laneOff || fwdLaneOff(e));
                var nextV = l + 1 === gb.layer ? inn.v
                  : gapV(bi, l + 1, out.v + (inn.v - out.v) * (l + 1 - ga.layer) / (gb.layer - ga.layer));
                pts.push({ u: ch2, v: curV }, { u: ch2, v: nextV });
                curV = nextV;
              }
              pts.push(inn);
              e.pts = pts;
            }
          } else { // chapter / below: lane route around the boxes
            var laneV2 = e.cls === "below" ? L.belowLaneV : e.laneV;
            if (laneV2 == null) laneV2 = L.diagV2 + 38;
            var laneIdx = edges.filter(function (x) { return x.cls === e.cls; }).indexOf(e);
            var off = laneOff || LANE_OFFS[laneIdx % LANE_OFFS.length];
            var chA2 = ga.block >= 0 ? channelAfter(ga.block, ga.layer, off) : out.u + 36;
            var chB2 = gb.block >= 0 ? channelBefore(gb.block, gb.layer, off) : inn.u - 36;
            if (e.cls === "below" && belowIds.indexOf(e.to) >= 0) chB2 = inn.u - 36;
            if (e.cls === "below" && belowIds.indexOf(e.from) >= 0) chA2 = out.u + 36;
            e.route = e.curvedHint ? "curved" : "elbow";
            e.pts = [out, { u: chA2, v: out.v }, { u: chA2, v: laneV2 },
                     { u: chB2, v: laneV2 }, { u: chB2, v: inn.v }, inn];
            if (e.route === "curved") // soften: keep points, roundness does it
              e.pts = [out, { u: chA2, v: laneV2 }, { u: chB2, v: laneV2 }, inn];
          }
        }
        // drop duplicate / collinear points
        e.pts = e.pts.filter(function (p, i) {
          return i === 0 || Math.abs(p.u - e.pts[i - 1].u) > 0.5 || Math.abs(p.v - e.pts[i - 1].v) > 0.5;
        });
      });
    }

    function build(gapMain, gapCross) {
      var L = layout(gapMain, gapCross);
      routeAll(L);
      var geom = L.geom;
      // Title: wrap to fit the diagram's own width (clamped for phone
      // reading), up to 4 lines, NEVER ellipsised -- the old fixed
      // 34-char/2-line wrap truncated long WhatsApp-style titles and
      // a title wider than the diagram was clipped by any fit that
      // framed the boxes. Fewest lines that fit the target width win.
      var titleLines = null;
      if (doc.title) {
        var contentW = (lr ? Math.max(L.allU2, L.diagU2) : (L.diagV2 - L.diagV1)) +
          (frames.length ? 60 : 0);
        var targetW = Math.max(380, Math.min(640, contentW));
        for (var tl = 1; tl <= Math.max(4, Math.ceil(doc.title.length / 12)) && !titleLines; tl++) {
          var cand = wrapLabel(doc.title, Math.ceil(doc.title.length / tl) + 6, tl);
          if (cand.truncated) continue;
          var candW = Math.max.apply(null, cand.lines.map(function (l) { return measure(l, 26); }));
          if (candW + 8 <= targetW) titleLines = cand;
        }
        if (!titleLines) titleLines = wrapLabel(doc.title, 26, Infinity);
      }
      var titleH = titleLines ? titleLines.lines.length * 34 + 28 : 0;
      // frame name sits above the frame rect: reserve its full height
      // below the title so chapter titles never touch/clip the title
      var OX = 56, OY = 56 + titleH + (frames.length ? 38 : 0);
      function XY(u, v) { return lr ? { x: OX + u, y: OY + v - L.diagV1 } : { x: OX + v - L.diagV1, y: OY + u }; }
      function rectOf(id) {
        var g = geom[id], p = XY(g.u, g.v);
        return { x: p.x, y: p.y, w: lr ? g.mu : g.mv, h: lr ? g.mv : g.mu };
      }
      var steps = doc.steps.map(function (st, i) {
        return { narration: st.narration, skeletons: [], ids: [], actions: actions[i], units: [] };
      });
      if (doc.title && steps.length) {
        var tw = Math.max.apply(null, titleLines.lines.map(function (l) { return measure(l, 26); }));
        steps[0].skeletons.push({ id: "sl-title", type: "text", x: OX, y: 36,
          width: Math.ceil(tw) + 8, height: titleLines.lines.length * 34,
          text: titleLines.text, fontSize: 26, strokeColor: "#1e1e1e", customData: { slTitle: true } });
        steps[0].ids.push("sl-title");
      }
      function frameSkeleton(f, box) {
        var p1 = XY(box.u1, box.v1), p2 = XY(box.u2, box.v2);
        return { id: f.node.id, type: "frame",
          x: Math.round(Math.min(p1.x, p2.x) - 30), y: Math.round(Math.min(p1.y, p2.y) - 46),
          // width also fits the chapter name (single line above the
          // rect): lr chapters already reserved this in layout, this
          // covers tb/recap frames
          width: Math.round(Math.max(Math.abs(p2.x - p1.x) + 60, frameTitleW(f.node.label))),
          height: Math.round(Math.abs(p2.y - p1.y) + 76),
          name: f.node.label, customData: { slMembers: f.members.slice(), slExplicitMembers: (f.node.members||[]).slice(), slChapter: !f.recap, slRecap: !!f.recap } };
      }
      var frameSkels = {}; // frameId -> {skel, step}
      blocks.forEach(function (b, bi) {
        if (!b.frame) return;
        frameSkels[b.frame.node.id] = { skel: frameSkeleton(b.frame, L.blockBox[bi]), step: b.frame.step };
      });
      recapFrames.forEach(function (f) {
        f.recap = true;
        var explicit=(f.node.members||[]).filter(function(id){return geom[id];});
        var mem = explicit.length ? explicit : f.members.filter(function (id) { return geom[id]; });
        if(explicit.length && explicit.every(function(id){return belowIds.indexOf(id)>=0&&(frameOfId[id]||[]).length===1;})){
          f.members=explicit.slice();f.recap=false;
        }
        var box = mem.length ? {
          u1: Math.min.apply(null, mem.map(function (id) { return geom[id].u; })),
          v1: Math.min.apply(null, mem.map(function (id) { return geom[id].v; })),
          u2: Math.max.apply(null, mem.map(function (id) { return geom[id].u + geom[id].mu; })),
          v2: Math.max.apply(null, mem.map(function (id) { return geom[id].v + geom[id].mv; }))
        } : { u1: 0, v1: L.diagV1, u2: L.diagU2, v2: L.diagV2 };
        frameSkels[f.node.id] = { skel: frameSkeleton(f, box), step: f.step };
      });
      function nodeSkeleton(n) {
        var r = rectOf(n.id), pal = PALETTE[n.kind] || PALETTE.plain, sz = sizes[n.id];
        if (n.type === "freedraw") {
          // freedraw sketch: hand-drawn rising curve + wavy underline,
          // label as companion text (placed below). Points are relative.
          var pts = [], N = 24;
          for (var pi = 0; pi <= N; pi++) {
            var t = pi / N;
            pts.push([Math.round(t * (r.w - 16)), Math.round(34 - 26 * t * t + 3 * Math.sin(t * 9))]);
          }
          return { id: n.id, type: "freedraw", x: Math.round(r.x + 8), y: Math.round(r.y + 30),
            width: Math.round(r.w - 16), height: 40, points: pts, pressures: [],
            strokeColor: "#e8590c", backgroundColor: "transparent", fillStyle: "solid",
            strokeWidth: 3, strokeStyle: "solid", roughness: 1,
            customData: { slSketch: true } };
        }
        if (n.type === "text") return { id: n.id, type: "text", x: Math.round(r.x), y: Math.round(r.y),
          width: Math.round(r.w), height: Math.round(r.h), text: sz.text, fontSize: sz.fontSize, strokeColor: "#1e1e1e",
          customData: { slAnnotation: true } };
        // stickynote skeletons are unhandled in @excalidraw/excalidraw
        // 0.18.1 (console error + NaN geometry poisons camera fit): draw
        // the sticky as a filled note-coloured rounded rectangle.
        var sk = { id: n.id, type: (n.type === "image" || n.type === "stickynote") ? "rectangle" : n.type,
          x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.w), height: Math.round(r.h),
          backgroundColor: n.type === "stickynote" ? PALETTE.note.bg : pal.bg,
          strokeColor: pal.stroke, fillStyle: "solid", strokeWidth: n.bold ? 4 : 2,
          strokeStyle: n.dashed ? "dashed" : "solid", roughness: 1,
          label: { text: sz.text, fontSize: sz.fontSize, strokeColor: "#1e1e1e", textAlign: "center", verticalAlign: "middle" } };
        if (n.faded) sk.opacity = 55;
        if (n.round || n.type === "stickynote") sk.roundness = { type: 3 };
        sk.customData = {};
        if (n.kind) sk.customData.slKind = n.kind;
        if (n.type === "image") sk.customData.slPlaceholder = "image";
        if (n.type === "stickynote") { sk.customData.slSticky = true; sk.customData.slKind = "note"; }
        if (groupOf[n.id]) sk.groupIds = groupOf[n.id].slice();
        if (!Object.keys(sk.customData).length) delete sk.customData;
        if (memberOf[n.id]) sk.frameId = memberOf[n.id];
        return sk;
      }
      // reveal order within a step: frames, back-layer, nodes, edges,
      // labels, front-layer. Units = stagger groups for the player.
      var placed = {}; // id -> {skel, step, rank}
      Object.keys(frameSkels).forEach(function (fid) {
        placed[fid] = { skel: frameSkels[fid].skel, step: frameSkels[fid].step, rank: 0 };
      });
      order.forEach(function (id) {
        if (nodes[id].type === "frame" || !geom[id]) return;
        placed[id] = { skel: nodeSkeleton(nodes[id]), step: Math.min(stepOf[id] || 0, steps.length - 1),
                       rank: 2 + (layerRank[id] || 0) };
        if (nodes[id].type === "freedraw") {
          var sr = rectOf(id);
          placed[id + "-label"] = { step: placed[id].step, rank: 3, skel: {
            id: id + "-label", type: "text", x: Math.round(sr.x + 8), y: Math.round(sr.y),
            width: Math.round(sr.w - 16), height: sizes[id].text.split("\n").length * 26, text: sizes[id].text,
            fontSize: 20, strokeColor: "#1e1e1e", customData: { slSketchLabel: id } } };
        }
        if (isArray && cellIds.indexOf(id) >= 0) { // index caption under cell
          var r = rectOf(id), cap = String(cellIds.indexOf(id));
          placed[id + "-index"] = { step: placed[id].step, rank: 3, skel: {
            id: id + "-index", type: "text",
            x: Math.round(lr ? r.x + r.w / 2 - 8 : r.x + r.w + 10),
            y: Math.round(lr ? r.y + r.h + 8 : r.y + r.h / 2 - 12),
            width: 24, height: 24, text: cap, fontSize: 16, strokeColor: "#1e1e1e",
            customData: { slIndexFor: id } } };
        }
      });
      // edge skeletons + collision-scored standalone labels
      var nodeRects = order.filter(function (id) { return geom[id] && nodes[id].type !== "frame"; })
        .map(function (id) { var r = rectOf(id); r.id = id; return r; });
      var labelRects = [];
      if (doc.title) { // labels must not land on the title either
        var twd = Math.max.apply(null, titleLines.lines.map(function (l) { return measure(l, 26); }));
        nodeRects.push({ id: "sl-title", x: OX, y: 36, w: Math.ceil(twd) + 8, h: titleLines.lines.length * 34 });
      }
      // frame (chapter) names are label obstacles too: an edge label
      // must never land on a chapter title
      Object.keys(frameSkels).forEach(function (fid) {
        var fs = frameSkels[fid].skel;
        nodeRects.push({ id: fid + "-name", x: fs.x, y: fs.y - 30,
                         w: frameTitleW(fs.name), h: 30 });
      });
      var segPts = []; // sampled shaft points, for label clearance scoring
      edges.forEach(function (e) {
        e.xy = e.pts.map(function (p) { return XY(p.u, p.v); });
        for (var i = 0; i + 1 < e.xy.length; i++) {
          var a = e.xy[i], b = e.xy[i + 1];
          var n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 14));
          for (var k = 0; k <= n; k++)
            segPts.push({ x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n, id: e.id });
        }
      });
      // clearance to other shafts + how deep the deepest crossing shaft
      // cuts into the rect (edge graze = minor, through the text = bad)
      function segClearance(rect, ownId) {
        var best = 1e9, depth = 0;
        for (var i = 0; i < segPts.length; i++) {
          var pt = segPts[i];
          // Standalone labels must also avoid their own arrow shaft.
          if (pt.x > rect.x && pt.x < rect.x + rect.w && pt.y > rect.y && pt.y < rect.y + rect.h) {
            var dep = Math.min(pt.x - rect.x, rect.x + rect.w - pt.x,
                               pt.y - rect.y, rect.y + rect.h - pt.y);
            if (dep > depth) depth = dep;
            best = -10;
          } else if (best > 0) {
            var dx = Math.max(rect.x - pt.x, pt.x - (rect.x + rect.w), 0);
            var dy = Math.max(rect.y - pt.y, pt.y - (rect.y + rect.h), 0);
            var d = Math.hypot(dx, dy);
            if (d < best) best = d;
          }
        }
        return { clear: best, depth: depth };
      }
      function clearance(rect) {
        var best = 1e9;
        nodeRects.forEach(function (n) {
          var dx = Math.max(n.x - (rect.x + rect.w), rect.x - (n.x + n.w));
          var dy = Math.max(n.y - (rect.y + rect.h), rect.y - (n.y + n.h));
          var d = (dx > 0 && dy > 0) ? Math.hypot(dx, dy) : Math.max(dx, dy);
          if (d < best) best = d;
        });
        labelRects.forEach(function (n) {
          var dx = Math.max(n.x - (rect.x + rect.w), rect.x - (n.x + n.w));
          var dy = Math.max(n.y - (rect.y + rect.h), rect.y - (n.y + n.h));
          var d = (dx > 0 && dy > 0) ? Math.hypot(dx, dy) : Math.max(dx, dy);
          if (d < best) best = d;
        });
        return best;
      }
      function fixedPointOf(id, pt) {
        if (!geom[id] || !pt) return [0.5, 0.5];
        var r = rectOf(id);
        return [Math.max(0, Math.min(1, (pt.x - r.x) / Math.max(1, r.w))),
                Math.max(0, Math.min(1, (pt.y - r.y) / Math.max(1, r.h)))];
      }
      edges.forEach(function (e) {
        if (!e.pts.length) return;
        // duplicate edge labels were already deduped before layout
        var si = Math.min(e.step, steps.length - 1); // endpoints pulled to <= this step above
        var xy = e.xy;
        var x0 = xy[0].x, y0 = xy[0].y;
        var sk = { id: e.id, type: e.type, x: Math.round(x0), y: Math.round(y0),
          width: Math.round(Math.max.apply(null, xy.map(function (p) { return p.x; })) -
                            Math.min.apply(null, xy.map(function (p) { return p.x; }))),
          height: Math.round(Math.max.apply(null, xy.map(function (p) { return p.y; })) -
                             Math.min.apply(null, xy.map(function (p) { return p.y; }))),
          points: xy.map(function (p) { return [Math.round(p.x - x0), Math.round(p.y - y0)]; }),
          // fixedPoint pins the binding to the exact port/face chosen
          // here, so Excalidraw never re-attaches the arrow to a
          // different side of the shape (wrong-edge arrows).
          start: { id: e.from, fixedPoint: fixedPointOf(e.from, xy[0]) },
          end: { id: e.to, fixedPoint: fixedPointOf(e.to, xy[xy.length - 1]) },
          strokeWidth: e.strokeWidth, strokeStyle: e.strokeStyle, roughness: 1,
          customData: { slRoute: e.route, slClass: e.cls } };
        // Excalidraw automatically recalculates elbow waypoints on native
        // conversion. Keep planned detours and standalone-label lanes as
        // ordinary bound polylines, preserving their exact intermediate bends.
        // Ordinary simple unlabelled elbows remain native auto-elbows.
        if (e.route === "elbow") {
          // Native auto-elbow may re-route onto a different face for
          // return/chapter/below/pointer routes (and would move the
          // shaft away from its standalone label): preserve those
          // exact routes. Ordinary forward elbows stay native.
          var curvedFace=[nodes[e.from],nodes[e.to]].some(function(n){return n&&(n.type==="diamond"||n.type==="ellipse");});
          if(xy.length>4||(e.label&&e.label.length>6)||e.cls!=="forward"||curvedFace){sk.elbowed=false;sk.customData.slPreserveRoute=true;}
          else sk.elbowed=true;
        }
        if (e.route === "curved") sk.roundness = { type: 2 };
        if (e.startArrowhead) sk.startArrowhead = e.startArrowhead;
        if (e.type === "arrow") sk.endArrowhead = "arrow";
        if (groupOf[e.from] && groupOf[e.to] &&
            groupOf[e.from].some(function (g) { return groupOf[e.to].indexOf(g) >= 0; }))
          sk.groupIds = groupOf[e.from].filter(function (g) { return groupOf[e.to].indexOf(g) >= 0; });
        var boundLabel = e.label && e.route === "straight" && e.label.length <= 6;
        if (boundLabel) sk.label = { text: e.label, fontSize: EDGE_LABEL_FONT, strokeColor: "#1e1e1e", textAlign: "center", verticalAlign: "middle" };
        placed[e.id] = { skel: sk, step: si, rank: 4 };
        if (e.label && !boundLabel) {
          // 20px font, wrapped narrow (<=12 chars/line, <=2 lines): at the
          // 0.5 step-zoom floor that is 10px effective, never the old 8px.
          var lb = edgeLabelBox(e.label), wrapped = lb.wrapped, lw = lb.lw, lh = lb.lh;
          var bestRect = null, bestScore = -1e18, bestClear = false;
          function consider(cx, cy, dist) {
            var rect = { x: cx - lw / 2, y: cy - lh / 2, w: lw, h: lh };
            var clear = clearance(rect), segInfo = segClearance(rect, e.id), seg = segInfo.clear;
            // BLOCKING tiers: any candidate clear of boxes/labels/title
            // beats every overlapping one, and any shaft-uncrossed one
            // beats a crossed one, whatever the distance. Only inside a
            // tier do nearness + breathing room decide.
            // A shaft crossing the label rect is a minor blemish; a label
            // detached far from its shaft is a teaching failure. So only
            // box/label/title overlap is blocking-tier, shaft crossing is
            // a modest penalty, and distance always counts.
            // clearance beyond ~12px is not clearer, it is detached:
            // cap the reward so empty far space never beats a near slot
            var score = Math.min(clear, 12) * 2 + (seg < 0 ? -Math.min(70, segInfo.depth * 3 + 10) : Math.min(seg, 12)) - dist * 1.7;
            if (seg < 0) score -= 2000; // prefer a clear adjacent lane when available
            if (clear < 3) score -= 10000 - clear * 20;
            if (rect.x < 0) score -= -rect.x * 4;
            if (rect.y < 0) score -= -rect.y * 4;
            if (score > bestScore) {
              bestScore = score; bestRect = rect;
              bestClear = clear >= 3;
            }
          }
          var cumLen = 0; // distance along the shaft from its source
          for (var s2 = 0; s2 + 1 < xy.length; s2++) {
            var dx = xy[s2 + 1].x - xy[s2].x, dy = xy[s2 + 1].y - xy[s2].y;
            var len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
            var segStart = cumLen; cumLen += len;
            [0.15, 0.3, 0.5, 0.7, 0.85].forEach(function (t) {
              var mx = xy[s2].x + dx * t, my = xy[s2].y + dy * t;
              // long chapter lanes: a label a thousand px along the
              // lane is on the shaft but detached from the teaching
              // point -- mild along-shaft penalty anchors it near the
              // source end (negligible on short channel shafts)
              var along = Math.min(42, (segStart + len * t) * 0.03);
              var base = Math.abs(nx) > Math.abs(ny) ? lw / 2 : lh / 2;
              // small offsets first: a label centred in the channel
              // between two boxes often fits there even if a shaft
              // passes behind it; base+d offsets clear the shaft fully
              [0, 14, -14, 28, -28, lh / 2 + 4, -(lh / 2 + 4), lw / 2 + 4, -(lw / 2 + 4)].forEach(function (off) {
                consider(mx + nx * off, my + ny * off, Math.abs(off) + along + (Math.abs(off) < lh / 2 ? 34 : 0)); // prefer just above/below shaft, not centred on it
              });
              [6, 18, 30, 42, 54, 66, 78, 92].forEach(function (d) {
                [base + d, -(base + d)].forEach(function (off) {
                  // far offsets also slide along the shaft, so a label can
                  // sit above/below a neighbouring box instead of on it
                  var shifts = d > 30 ? [-80, -40, 0, 40, 80] : [0];
                  shifts.forEach(function (sh) {
                    consider(mx + nx * off + dx / len * sh, my + ny * off + dy / len * sh,
                             Math.abs(off) + along + Math.abs(sh) * 0.6);
                  });
                });
              });
            });
          }
          if (!bestClear) {
            // Render fallback: expanding grid around the shaft midpoint.
            // Obstacles are finite, so a clear rect always exists; the
            // label moves farther away rather than rendering inside a box
            // or on another label (the old verifier-fail-and-render bug).
            var midx = (xy[0].x + xy[xy.length - 1].x) / 2;
            var midy = (xy[0].y + xy[xy.length - 1].y) / 2;
            for (var r = 40; r <= 640 && !bestClear; r += 32) {
              for (var a2 = 0; a2 < 16; a2++) {
                var ang = a2 * Math.PI / 8;
                consider(midx + Math.cos(ang) * r, midy + Math.sin(ang) * r, r);
              }
            }
          }
          if (bestRect) {
            labelRects.push(bestRect);
            placed[e.id + "-label"] = { step: si, rank: 5, skel: {
              id: e.id + "-label", type: "text",
              x: Math.round(bestRect.x), y: Math.round(bestRect.y),
              width: lw, height: lh, text: wrapped.text, fontSize: EDGE_LABEL_FONT,
              strokeColor: "#1e1e1e", customData: { slLabelFor: e.id } } };
          }
        }
      });
      Object.keys(placed).sort(function (a, b) {
        return placed[a].step - placed[b].step || placed[a].rank - placed[b].rank ||
               (declOf[a] || 1e6) - (declOf[b] || 1e6) || (a < b ? -1 : 1);
      }).forEach(function (id) {
        var p = placed[id];
        steps[p.step].skeletons.push(p.skel);
        steps[p.step].ids.push(id);
        steps[p.step].units.push(id);
      });
      steps = steps.filter(function (s) { return s.skeletons.length || s.narration || s.actions.length; });
      // Caption/element alignment: a narration-only or title-only step
      // shifts every later caption one step away from its drawing.
      // Merge it into the next drawing step (narration first), or into
      // the previous step when it trails (takeaway/check narration).
      var merged = [];
      steps.forEach(function (s) {
        var onlyTitle = s.skeletons.length && s.skeletons.every(function (x) {
          return x.customData && x.customData.slTitle; });
        if ((!s.skeletons.length || onlyTitle) && !s.actions.length && steps.length > 1) {
          s._merge = true;
        }
        merged.push(s);
      });
      for (var mi = merged.length - 1; mi >= 0; mi--) {
        if (!merged[mi]._merge) continue;
        var src = merged[mi], dst = merged[mi + 1] || merged[mi - 1];
        if (!dst || dst === src) { delete src._merge; continue; }
        if (merged[mi + 1]) { // forward: title/narration lead the drawing
          dst.skeletons = src.skeletons.concat(dst.skeletons);
          dst.ids = src.ids.concat(dst.ids); dst.units = src.units.concat(dst.units);
          if (src.narration && dst.narration.indexOf(src.narration) < 0)
            dst.narration = (src.narration + " " + dst.narration).trim();
        } else if (src.narration && dst.narration.indexOf(src.narration) < 0) {
          dst.narration = (dst.narration + " " + src.narration).trim();
          dst.skeletons = dst.skeletons.concat(src.skeletons);
          dst.ids = dst.ids.concat(src.ids); dst.units = dst.units.concat(src.units);
        }
        merged.splice(mi, 1);
      }
      steps = merged;
      if (!steps.length) steps = [{ narration: "", skeletons: [], ids: [], actions: [], units: [] }];
      var all = [], allIds = [];
      steps.forEach(function (s) { all = all.concat(s.skeletons); allIds = allIds.concat(s.ids); });
      // Bounds = true union of everything a fit/overview must show:
      // the diagram title, frame (chapter) names above their rects,
      // bound arrow labels, and arrow POINTS only -- an arrow's x is
      // its first point, so x+width overshoots wildly on a leftward
      // chapter lane (overview zoom collapsed / title pushed out of
      // frame), while x alone clipped right-hand lanes.
      var bounds = { x1: 1e9, y1: 1e9, x2: -1e9, y2: -1e9 };
      function union(x1, y1, x2, y2) {
        bounds.x1 = Math.min(bounds.x1, x1); bounds.y1 = Math.min(bounds.y1, y1);
        bounds.x2 = Math.max(bounds.x2, x2); bounds.y2 = Math.max(bounds.y2, y2);
      }
      var titleBounds = null;
      all.forEach(function (s) {
        // Provenance for native observation/erase: compiler output is
        // teacher-owned (student/library elements never carry this).
        s.customData = Object.assign({}, s.customData || {}, { slOwner: "teacher" });
        if (s.points && s.points.length) {
          s.points.forEach(function (pt) { union(s.x + pt[0], s.y + pt[1], s.x + pt[0], s.y + pt[1]); });
          if (s.label && s.label.text) { // bound label sits at the midpoint
            var mid = s.points[Math.floor(s.points.length / 2)];
            var bw = measure(s.label.text, EDGE_LABEL_FONT) + 8;
            union(s.x + mid[0] - bw / 2, s.y + mid[1] - 15,
                  s.x + mid[0] + bw / 2, s.y + mid[1] + 15);
          }
        } else {
          union(s.x, s.y, s.x + (s.width || 0), s.y + (s.height || 0));
        }
        if (s.type === "frame") // chapter name above the rect, may be wider
          union(s.x, s.y - 30, s.x + Math.max(s.width || 0, frameTitleW(s.name)), s.y);
        if (s.customData && s.customData.slTitle)
          titleBounds = { x1: s.x, y1: s.y, x2: s.x + (s.width || 0), y2: s.y + (s.height || 0) };
      });
      if (titleBounds) union(titleBounds.x1, titleBounds.y1, titleBounds.x2, titleBounds.y2);
      if (bounds.x1 > bounds.x2) bounds = { x1: 0, y1: 0, x2: 0, y2: 0 };
      return { steps: steps, all: all, allIds: allIds, bounds: bounds,
               titleBounds: titleBounds, layoutInfo: L };
    }

    // Channel must fit the widest edge label, else labels detach
    // below/above the diagram hunting clear space (SYN-ACK defect).
    var gap0 = GAP_MAIN;
    edges.forEach(function (e) {
      if (e.label && e.label.length > 6 && (e.cls === "forward" || e.cls === "return"))
        gap0 = Math.max(gap0, edgeLabelBox(e.label).lw + 28);
    });
    var built = build(gap0, GAP_CROSS);
    var verify = verifyGeometry({ all: built.all, bounds: built.bounds });
    for (var round = 0; round < 3 && !verify.ok; round++) { // repair: widen gaps
      var retry = build(gap0 + (round + 1) * 28, GAP_CROSS + (round + 1) * 18);
      var retryVerify = verifyGeometry({ all: retry.all, bounds: retry.bounds });
      if (retryVerify.issues.length < verify.issues.length) {
        built = retry; verify = retryVerify; // never trade down to a worse build
      }
    }
    if (!verify.ok) verify.issues.slice(0, 4).forEach(function (i) {
      warnings.push("geometry: " + i + " (diagram may be crowded; split it)");
    });
    var solid = order.filter(function (id) { return nodes[id].type !== "frame"; });
    var summary = (doc.title ? doc.title + ": " : "") +
      solid.map(function (id) { return id + "=" + nodes[id].label; }).join(", ") +
      (edges.length ? " | " + edges.map(function (e) { return e.from + "->" + e.to; }).join(", ") : "");
    var routeCount = { straight: 0, elbow: 0, curved: 0 };
    edges.forEach(function (e) { if (routeCount[e.route] != null) routeCount[e.route]++; });
    return { title: doc.title, layout: doc.layout, steps: built.steps, all: built.all,
             allIds: built.allIds, declaredIds: Object.keys(declaredIds),
             errors: errors, warnings: warnings,
             summary: summary, bounds: built.bounds,
             // fit/overview contract: bounds (== overviewBounds) include
             // the title and chapter names; titleBounds is the title
             // rect alone so a step fit can union it in explicitly
             overviewBounds: built.bounds, titleBounds: built.titleBounds,
             geometry: { width: Math.round(built.bounds.x2 - built.bounds.x1),
                         height: Math.round(built.bounds.y2 - built.bounds.y1),
                         routes: routeCount,
                         returnEdges: edges.filter(function (e) { return e.cls === "return"; }).map(function (e) { return e.id; }),
                         chapters: blocks.filter(function (b) { return b.frame; }).length,
                         verifyOk: verify.ok },
             counts: { nodes: solid.length, edges: edges.length, elements: built.all.length, steps: built.steps.length } };
  }

  // Geometric proof over compiled skeletons (also used by tests):
  // A1 no node overlap, A2 no segment through a non-endpoint box,
  // A3 edge-label clearance/anchoring, A4 distinct ports, A6 frames
  // disjoint (recap frames excepted) and containing their members,
  // plus duplicate node/edge labels and title/frame-title clipping
  // or out-of-bounds (when compiled.bounds is supplied).
  function segRect(p, q, r) { // segment vs rect (Liang-Barsky)
    var dx = q[0] - p[0], dy = q[1] - p[1], t0 = 0, t1 = 1;
    var ps = [-dx, dx, -dy, dy], qs = [p[0] - r.x1, r.x2 - p[0], p[1] - r.y1, r.y2 - p[1]];
    for (var k = 0; k < 4; k++) {
      if (Math.abs(ps[k]) < 1e-9) { if (qs[k] < 0) return false; }
      else {
        var t = qs[k] / ps[k];
        if (ps[k] < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
        else { if (t < t0) return false; if (t < t1) t1 = t; }
      }
    }
    return t1 - t0 > 0.02; // touching at a port is not crossing
  }
  function verifyGeometry(compiled) {
    var els = (compiled && compiled.all) || [];
    var issues = [];
    var nodesEls = els.filter(function (e) {
      return (e.type === "rectangle" || e.type === "diamond" || e.type === "ellipse") &&
             !(e.customData && e.customData.slPulse);
    });
    var byId = Object.create(null); els.forEach(function (e) { byId[e.id] = e; });
    function rect(e, inflate) {
      inflate = inflate || 0;
      return { x1: e.x - inflate, y1: e.y - inflate, x2: e.x + e.width + inflate, y2: e.y + e.height + inflate };
    }
    function overlap(a, b) { return a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2; }
    var blv = blood(), bloodPairs = null;
    if (blv && blv.overlapPairs && nodesEls.length > 80) {
      var flatR = []; nodesEls.forEach(function (e) { flatR.push(e.x, e.y, e.width, e.height); });
      bloodPairs = blv.overlapPairs(flatR, 6);
    }
    if (bloodPairs) bloodPairs.forEach(function (pr) {
      issues.push("node overlap: " + nodesEls[pr[0]].id + " / " + nodesEls[pr[1]].id);
    });
    else for (var i = 0; i < nodesEls.length; i++) for (var j = i + 1; j < nodesEls.length; j++)
      if (overlap(rect(nodesEls[i], 6), rect(nodesEls[j], 6)))
        issues.push("node overlap: " + nodesEls[i].id + " / " + nodesEls[j].id);
    var ports = {}; // nodeId -> [[x,y],...]
    els.filter(function (e) { return e.type === "arrow" || e.type === "line"; }).forEach(function (e) {
      var pts = (e.points || [[0, 0], [e.width, e.height]]).map(function (p) { return [e.x + p[0], e.y + p[1]]; });
      if (e.roundness && pts.length > 2) { // sample the curve (quadratic approx)
        var sampled = [pts[0]];
        for (var s = 0; s + 2 < pts.length + 1 && s + 1 < pts.length; s++) {
          var a = pts[s], c = pts[s + 1], b = pts[Math.min(s + 2, pts.length - 1)];
          for (var t = 0.25; t <= 1; t += 0.25)
            sampled.push([(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0],
                          (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]]);
          if (s + 2 >= pts.length) break;
        }
        pts = sampled;
      }
      var from = (e.start && e.start.id), to = (e.end && e.end.id);
      nodesEls.forEach(function (n) {
        if (n.id === from || n.id === to) return;
        for (var s2 = 0; s2 + 1 < pts.length; s2++)
          if (segRect(pts[s2], pts[s2 + 1], rect(n, 3))) {
            issues.push("segment through box: " + e.id + " through " + n.id); break;
          }
      });
      // Endpoint must land ON the target shape's boundary (not
      // floating short of it, not buried in its centre) and the
      // arrowhead must point INTO the target, never away from it.
      [[from, pts[0], pts[1]], [to, pts[pts.length - 1], pts[pts.length - 2]]].forEach(function (pair, endIdx) {
        var node = pair[0] && byId[pair[0]];
        if (!node || node.type === "frame" || !pair[1]) return;
        var r = rect(node, 0), pt = pair[1];
        var onX = Math.abs(pt[0] - r.x1) <= 3 || Math.abs(pt[0] - r.x2) <= 3;
        var onY = Math.abs(pt[1] - r.y1) <= 3 || Math.abs(pt[1] - r.y2) <= 3;
        var inX = pt[0] >= r.x1 - 3 && pt[0] <= r.x2 + 3;
        var inY = pt[1] >= r.y1 - 3 && pt[1] <= r.y2 + 3;
        var onBoundary = node.type === "diamond" || node.type === "ellipse"
          ? inX && inY // slanted/curved edge lies inside the bbox
          : (onX && inY) || (onY && inX);
        if (!onBoundary)
          issues.push("arrow " + (endIdx ? "head" : "tail") + " not on shape edge: " + e.id + " / " + pair[0]);
        if (endIdx === 1 && e.type === "arrow" && pair[2] && from !== to) {
          var cx = (r.x1 + r.x2) / 2, cy = (r.y1 + r.y2) / 2;
          var dot = (pt[0] - pair[2][0]) * (cx - pt[0]) + (pt[1] - pair[2][1]) * (cy - pt[1]);
          if (dot < -1) issues.push("arrowhead points away from target: " + e.id + " / " + pair[0]);
        }
      });
      [[from, pts[0]], [to, pts[pts.length - 1]]].forEach(function (pair) {
        if (!pair[0] || !pair[1]) return;
        (ports[pair[0]] = ports[pair[0]] || []).forEach(function (p) {
          if (Math.hypot(p[0] - pair[1][0], p[1] - pair[1][1]) < 18) // ports are 26 apart by construction
            issues.push("shared port on " + pair[0] + " (" + e.id + ")");
        });
        ports[pair[0]].push(pair[1]);
      });
    });
    // Collinear overlapping arrow shafts: two arrows sharing one line
    // read as a single line (bus overlap). Distinct lanes prevent it;
    // flag any remaining overlap over 24px on the same line.
    var shaftSegs = [];
    els.filter(function (e) { return e.type === "arrow" || e.type === "line"; })
      .forEach(function (e) {
        var pts = (e.points || []).map(function (pt) { return [e.x + pt[0], e.y + pt[1]]; });
        for (var si3 = 0; si3 + 1 < pts.length; si3++) {
          var a3 = pts[si3], b3 = pts[si3 + 1];
          if (Math.hypot(b3[0] - a3[0], b3[1] - a3[1]) < 24) continue;
          shaftSegs.push({ id: e.id, a: a3, b: b3 });
        }
      });
    for (var sgi = 0; sgi < shaftSegs.length; sgi++)
      for (var sgj = sgi + 1; sgj < shaftSegs.length; sgj++) {
        var g1 = shaftSegs[sgi], g2 = shaftSegs[sgj];
        if (g1.id === g2.id) continue;
        var horiz = Math.abs(g1.a[1] - g1.b[1]) < 2 && Math.abs(g2.a[1] - g2.b[1]) < 2 &&
                    Math.abs(g1.a[1] - g2.a[1]) < 3;
        var vert = Math.abs(g1.a[0] - g1.b[0]) < 2 && Math.abs(g2.a[0] - g2.b[0]) < 2 &&
                   Math.abs(g1.a[0] - g2.a[0]) < 3;
        var ov = 0;
        if (horiz) ov = Math.min(Math.max(g1.a[0], g1.b[0]), Math.max(g2.a[0], g2.b[0])) -
                       Math.max(Math.min(g1.a[0], g1.b[0]), Math.min(g2.a[0], g2.b[0]));
        else if (vert) ov = Math.min(Math.max(g1.a[1], g1.b[1]), Math.max(g2.a[1], g2.b[1])) -
                            Math.max(Math.min(g1.a[1], g1.b[1]), Math.min(g2.a[1], g2.b[1]));
        if (ov > 24)
          issues.push("overlapping arrow shafts: " + g1.id + " / " + g2.id +
                      " (" + Math.round(ov) + "px shared line)");
      }
    var labelEls = els.filter(function (e) {
      return e.type === "text" && e.customData && e.customData.slLabelFor;
    });
    var titleEl = els.filter(function (e) {
      return e.type === "text" && e.customData && e.customData.slTitle;
    })[0];
    labelEls.forEach(function (lab, li) {
      nodesEls.forEach(function (n) {
        if (overlap(rect(lab, 2), rect(n, 0)))
          issues.push("edge label inside box: " + lab.id + " / " + n.id);
      });
      if (titleEl && overlap(rect(lab, 2), rect(titleEl, 0)))
        issues.push("edge label on title: " + lab.id);
      labelEls.forEach(function (other, oi) {
        if (oi > li && overlap(rect(lab, 2), rect(other, 0)))
          issues.push("edge labels overlap: " + lab.id + " / " + other.id);
      });
      if ((lab.fontSize || 0) < EDGE_LABEL_FONT)
        issues.push("edge label font below " + EDGE_LABEL_FONT + "px: " + lab.id);
      // anchoring: label rect must sit near its own shaft, never
      // detached hunting clear space (SYN-ACK/Timeout defect). True
      // rect-to-segment distance (sampled): vertices+midpoints alone
      // falsely flagged labels sitting on a long chapter lane.
      var own = els.filter(function (e) { return e.id === lab.customData.slLabelFor; })[0];
      if (own && own.points) {
        var best = 1e9;
        for (var si2 = 0; si2 + 1 < own.points.length; si2++) {
          var ax = own.x + own.points[si2][0], ay = own.y + own.points[si2][1];
          var bx = own.x + own.points[si2 + 1][0], by = own.y + own.points[si2 + 1][1];
          var steps2 = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 10));
          for (var k2 = 0; k2 <= steps2; k2++) {
            var px = ax + (bx - ax) * k2 / steps2, py = ay + (by - ay) * k2 / steps2;
            var dx = Math.max(lab.x - px, px - (lab.x + lab.width), 0);
            var dy = Math.max(lab.y - py, py - (lab.y + lab.height), 0);
            best = Math.min(best, Math.hypot(dx, dy));
          }
        }
        if (best > 72) issues.push("edge label detached from shaft: " + lab.id + " (" + Math.round(best) + "px)");
      }
    });
    // label fit + ellipsis: every rendered label must fit its box
    els.forEach(function (e) {
      var text = e.label && e.label.text != null ? e.label.text
        : e.type === "text" ? e.text : e.type === "frame" ? e.name : null;
      if (text == null || text === "") return;
      var fs = (e.label && e.label.fontSize) || e.fontSize || 20;
      var lines = String(text).split("\n");
      var needW = Math.max.apply(null, lines.map(function (l) { return measure(l, fs); }));
      var needH = lines.length * (fs + 6);
      if (e.type === "frame" || e.type === "arrow" || e.type === "line") return;
      if (e.type === "diamond" || e.type === "ellipse") {
        // per-line corners inside the slanted/curved edge
        var lh2 = fs + 6, spill = false;
        lines.forEach(function (l, li) {
          var lw3 = measure(l, fs) + 4;
          var ly3 = Math.abs((li + 0.5) * lh2 - needH / 2) * 2 + lh2;
          var v2 = e.type === "diamond" ? lw3 / e.width + ly3 / e.height
            : Math.pow(lw3 / e.width, 2) + Math.pow(ly3 / e.height, 2);
          if (v2 > 1.02) spill = true;
        });
        if (spill) issues.push("label spills outside " + e.type + ": " + e.id);
        return;
      }
      var usableW = e.type === "text" ? e.width : e.width - 16;
      var usableH = e.type === "text" ? e.height : e.height - 8;
      if (needW > usableW + 2)
        issues.push("label does not fit width: " + e.id + " (" + Math.round(needW) + " > " + Math.round(usableW) + ")");
      if (needH > usableH + 2)
        issues.push("label does not fit height: " + e.id + " (" + needH + " > " + Math.round(usableH) + ")");
    });
    // Never empty, never disconnected: a diagram shape carries its
    // label inside, and every arrow endpoint sits on the boundary of
    // the shape it names (diamond faces/vertices, ellipse curve).
    nodesEls.forEach(function (e) {
      if (e.customData && e.customData.slSketch) return;
      var t = e.label && e.label.text;
      if (!String(t || "").trim())
        issues.push("empty label: " + e.id + " (" + e.type + ")");
    });
    els.filter(function (e) {
      return e.type === "arrow" || e.type === "line";
    }).forEach(function (e) {
      var pts = (e.points || []).map(function (p) {
        return [e.x + p[0], e.y + p[1]]; });
      if (pts.length < 2) return;
      [["start", pts[0]], ["end", pts[pts.length - 1]]].forEach(function (spec) {
        var target = byId[e[spec[0]] && e[spec[0]].id];
        if (!target || ["rectangle", "diamond", "ellipse"].indexOf(target.type) < 0)
          return;
        var cx = target.x + target.width / 2, cy = target.y + target.height / 2;
        var dx = spec[1][0] - cx, dy = spec[1][1] - cy, err;
        if (target.type === "diamond")
          err = Math.abs(Math.abs(dx) / (target.width / 2) +
                         Math.abs(dy) / (target.height / 2) - 1);
        else if (target.type === "ellipse")
          err = Math.abs(Math.hypot(dx / (target.width / 2),
                                    dy / (target.height / 2)) - 1);
        else err = Math.min(Math.abs(Math.abs(dx) - target.width / 2),
                            Math.abs(Math.abs(dy) - target.height / 2)) / 50;
        if (err > 0.06)
          issues.push("disconnected " + spec[0] + ": " + e.id + " -> " +
            target.id + " (" + target.type + ")");
      });
    });
    var frameEls = els.filter(function (e) { return e.type === "frame"; });
    frameEls.forEach(function (f, fi) {
      frameEls.forEach(function (g, gi) {
        if (gi <= fi) return;
        var recap = (f.customData && f.customData.slRecap) || (g.customData && g.customData.slRecap);
        if (!recap && overlap(rect(f, 0), rect(g, 0)))
          issues.push("frames overlap: " + f.id + " / " + g.id);
      });
      ((f.customData && f.customData.slMembers) || []).forEach(function (id) {
        var m = byId[id]; if (!m) return;
        if (m.x < f.x || m.y < f.y || m.x + m.width > f.x + f.width || m.y + m.height > f.y + f.height)
          issues.push("frame " + f.id + " does not contain member " + id);
      });
    });
    // ---- titles inside bounds / not clipped: a fit/overview framed
    // on bounds must show the whole diagram title and every chapter
    // name; anything outside is a clipping defect, flagged here.
    var bounds = compiled && compiled.bounds;
    function outside(r) {
      return bounds && (r.x1 < bounds.x1 - 1 || r.y1 < bounds.y1 - 1 ||
                        r.x2 > bounds.x2 + 1 || r.y2 > bounds.y2 + 1);
    }
    if (titleEl) {
      if (outside(rect(titleEl, 0)))
        issues.push("title out of bounds: sl-title");
    }
    frameEls.forEach(function (f) {
      var nameW = frameTitleW(f.name);
      var nameRect = { x1: f.x, y1: f.y - 30,
                       x2: f.x + Math.max(f.width || 0, nameW), y2: f.y };
      if (nameW > (f.width || 0) + 2)
        issues.push("frame title clipped: " + f.id + " (chapter name wider than frame)");
      if (outside(nameRect))
        issues.push("frame title out of bounds: " + f.id);
      if (titleEl && overlap(nameRect, rect(titleEl, 0)))
        issues.push("frame title overlaps diagram title: " + f.id);
      labelEls.forEach(function (lab) {
        if (overlap(rect(lab, 2), nameRect))
          issues.push("edge label on frame title: " + lab.id + " / " + f.id);
      });
    });
    if (bounds) els.forEach(function (e) {
      var r = (e.points && e.points.length)
        ? { x1: Math.min.apply(null, e.points.map(function (p) { return e.x + p[0]; })),
            y1: Math.min.apply(null, e.points.map(function (p) { return e.y + p[1]; })),
            x2: Math.max.apply(null, e.points.map(function (p) { return e.x + p[0]; })),
            y2: Math.max.apply(null, e.points.map(function (p) { return e.y + p[1]; })) }
        : rect(e, 0);
      if (outside(r) && !(e.customData && e.customData.slTitle))
        issues.push("element out of bounds: " + e.id);
    });
    return { ok: !issues.length, issues: issues };
  }

  // Split a tutor reply into prose + [[draw]] blocks. Also accepted, because
  // models (Gemini especially) drift to them despite "no fences": a fenced
  // ```draw / ```dsl / ```board block. An unterminated trailing [[draw]]
  // (stream cut, token cap) is salvaged as a block with pending:true so the
  // caller can still draw what arrived; while streaming it stays hidden
  // from prose exactly as before.
  function extract(text) {
    var src = String(text == null ? "" : text), blocks = [], specs = [], pending = false;
    src = src.replace(/\[\[\s*lesson\s*\]\]([\s\S]*?)\[\[\s*\/lesson\s*\]\]/gi, function (_m, body) {
      specs.push(body.trim()); return "\n";
    });
    // XML drift: models emit <lesson>...</lesson> / <draw>...</draw>
    // despite the [[draw]] contract; that leaked verbatim into the chat
    // while streaming. A lesson body carrying DSL is a draw block.
    src = src.replace(/<\s*(lesson|draw)\s*>([\s\S]*?)<\s*\/\s*\1\s*>/gi, function (_m, tag, body) {
      var b = body.trim();
      if (tag.toLowerCase() === "draw" || /->|~>|^\s*(title|step|layout|note)\s*:/im.test(b)) blocks.push(b);
      else specs.push(b);
      return "\n";
    });
    // One unambiguous closing-marker typo observed in a completed model reply.
    // Never close an actually truncated response or rewrite an inline label.
    src = src.replace(/(\[\[\s*draw\s*\]\][\s\S]*?)(^\s*\[\/draw\]\]\s*$)/gim,
      function(_m,body){return body+"\n[[/draw]]";});
    var prose = src.replace(/\[\[\s*draw\s*\]\]([\s\S]*?)\[\[\s*\/draw\s*\]\]/gi, function (_m, body) {
      blocks.push(body.trim()); return "\n";
    });
    // Fenced drift: a model emits ```excalidraw with DSL inside (observed
    // live 2026-12-24: firmware explanation landed in chat, no board
    // action). Accept excalidraw-family fences, and any other fence whose
    // body is plainly DSL statements (never code/JSON: those stay prose).
    var dslLine = function (line) {
      var t = line.trim();
      if (/^\[\[|^\[\//.test(t)) return false; // draw markers are not DSL lines
      return /^(?:title|layout|direction|step\d*|note|sticky|text|frame|image|sketch|highlight|laser|zoom|erase|clear|reset|group|front|back|subgraph|participant|actor|graph|flowchart)\b/.test(t) ||
        /^(?:path|curve|poly|polygon|blob|ellipse|circle|oval|rect|rectangle|diamond|triangle)\s+\S+\b[^\n]*(?::|\bat\s+-?\d)/.test(t) ||
        /^\S+\s*(?:\(\(|\[|\{|\()/.test(t) ||
        /^(?:arrow|line)\s+\S+\s*(?:->|--|to)\s*\S/.test(t) ||
        edgeParts(t).ops.length > 0 && !/[.!?]$/.test(t);
    };
    var looksDsl = function (body) {
      var b = String(body || "").trim();
      if (!b || /^[\{\[]/.test(b)) return false; // raw JSON is not DSL
      if (/\b(?:function|const|let|var|return|import|class)\b/.test(b)) return false;
      var lines = b.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
      var hits = lines.filter(dslLine).length;
      return hits >= 2 || (hits >= 1 && lines.length <= 2);
    };
    prose = prose.replace(/```\s*([A-Za-z][\w-]*)?\s*\n([\s\S]*?)(?:```|$)/gi, function (m, lang, body) {
      var known = /^(?:draw|dsl|board|excalidraw|excalidraw-dsl|board-dsl|draw-dsl)$/i.test(lang || "");
      if (body.trim() && (known || looksDsl(body))) { blocks.push(body.trim()); return "\n"; }
      return m;
    });
    // Bare DSL with no markers/fence at all: salvage a run of >=2 DSL
    // statement lines so it draws instead of leaking into chat.
    if (!blocks.length) {
      var kept = [], run = [], flush = function () {
        if (run.length >= 2) blocks.push(run.join("\n"));
        else kept = kept.concat(run);
        run = [];
      };
      prose.split("\n").forEach(function (line) {
        if (dslLine(line)) run.push(line.trim());
        else { flush(); kept.push(line); }
      });
      flush();
      if (blocks.length) prose = kept.join("\n");
    }
    var open = /\[\[\s*draw\s*\]\]|<\s*(?:draw|lesson)\s*>/i.exec(prose);
    if (open) {
      pending = true;
      var tail = prose.slice(open.index + open[0].length).trim();
      if (tail) blocks.push(tail); // salvage: compile draws the complete lines
      prose = prose.slice(0, open.index);
    }
    prose = prose.replace(/<\s*\/?\s*(?:lesson|draw)\s*>/gi, ""); // stray tags never render
    return { prose: scrubLeaks(prose), blocks: blocks, specs: specs, pending: pending };
  }

  function estimateTokens(s) { return Math.ceil(String(s || "").length / 4); }

  // N2 typed adapter: compiled DSL -> one typed decision (mirror of
  // tutor.mjs actionsFromDrawDsl; server stays authoritative). Exact ids
  // only: compiled unknown-id errors and duplicate-label merges surface as
  // typed errors here, never as a substituted object. Elements already on
  // the board (opts.knownIds) are reused by exact id, not redeclared.
  function decisionFromCompiled(compiled, opts) {
    opts = opts || {};
    var turnId = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(opts.turnId || "") ? opts.turnId : "turn-1";
    var revision = opts.revision != null ? opts.revision : null;
    var known = {};
    (opts.knownIds || []).forEach(function (id) { known[id] = 1; });
    var errors = [];
    ((compiled && compiled.errors) || []).forEach(function (e) {
      var m = /unknown id '([^']+)'/.exec(String(e));
      errors.push(m
        ? { code: "unknown_id", message: String(e), recoverable: true, id: m[1],
            fix: "use an exact id from the latest board observation; never substitute another object" }
        : { code: "malformed_action", message: String(e), recoverable: true,
            fix: "fix the drawing action, then resend one typed envelope" });
    });
    // Declared ids colliding with known board ids auto-rename below
    // (new copy, references remapped); a bare endpoint id that is
    // already known references the existing element and is not
    // re-added. Never reject the draw for a duplicate id.
    var els = (compiled && compiled.all) || [];
    var hasDeclared = !!(compiled && Array.isArray(compiled.declaredIds));
    var declaredSet = {};
    ((compiled && compiled.declaredIds) || []).forEach(function (id) { declaredSet[id] = 1; });
    function isBareRef(e) {
      return hasDeclared && !declaredSet[e.id] && known[e.id] &&
        e.type !== "arrow" && e.type !== "line" &&
        !(e.customData && e.customData.slTitle);
    }
    var labelOf = {};
    els.forEach(function (e) {
      if (e.type === "text" && e.customData && e.customData.slLabelFor)
        labelOf[e.customData.slLabelFor] = e.text;
    });
    var adds = [], connects = [], groups = [], rest = [];
    var rename = {}, usedIds = {};
    Object.keys(known).forEach(function(id){usedIds[id]=1;});
    function freshId(id){ if(!usedIds[id]){usedIds[id]=1;return id;}
      for(var n=2;;n++){var c=id+"-"+n; if(!usedIds[c]){usedIds[c]=1;return c;}} }
    els.forEach(function(e){ if(e&&e.id&&!isBareRef(e)&&!(e.type==="text"&&e.customData&&(e.customData.slLabelFor||e.customData.slIndexFor))){ var f=freshId(e.id); if(f!==e.id&&known[e.id]) rename[e.id]=f; }});
    function rid(id){return rename[id]||id;}
    function push(list, op, payload) {
      list.push({ turnId: turnId, actionId: "a" + (adds.length + connects.length +
        groups.length + rest.length + 1), expectedRevision: revision, op: op, payload: payload });
    }
    els.forEach(function (e) {
      if (!e || !e.id || isBareRef(e)) return;
      if (e.type === "text" && e.customData &&
          (e.customData.slLabelFor || e.customData.slIndexFor)) return;
      var label = (e.label && e.label.text) || e.text || labelOf[e.id] || e.name || "";
      if (e.customData && e.customData.slSketch && e.type !== "text") {
        push(adds, "add", { id: rid(e.id), label: "", sketch: true,
          type: e.type === "freedraw" ? "sketch" : e.type });
        return;
      }
      if (e.type === "arrow" || e.type === "line") {
        var from = rid(e.start && e.start.id), to = rid(e.end && e.end.id);
        if (!from || !to) {
          errors.push({ code: "unknown_id", message: "edge " + e.id + " has no exact endpoints",
            recoverable: true, fix: "connect two exact declared/board ids" });
          return;
        }
        push(connects, "connect", { id: rid(e.id), from: from, to: to,
          ...(label ? { label: label } : {}),
          style: e.type === "line" ? "line" : e.strokeStyle === "dashed" ? "dashed" : "solid" });
        return;
      }
      // known id auto-renamed above, draw new copy
      if (e.type === "frame") {
        var members = (e.customData && e.customData.slMembers) || [];
        if (members.length) push(groups, "group", { id: rid(e.id), label: label, members: members.map(rid) });
        else push(adds, "newRegion", { id: rid(e.id), label: label });
      } else if (e.type === "text" || (e.customData && e.customData.slSticky)) {
        push(adds, "annotate", { id: rid(e.id), text: label });
      } else {
        push(adds, "add", { id: rid(e.id), label: label,
          type: e.type === "freedraw" ? "sketch" : e.type,
          ...((e.customData && e.customData.slKind) ? { kind: e.customData.slKind } : {}) });
      }
    });
    // Missing arrow target/source: auto-create it (label = id) instead
    // of rejecting the whole draw (Level 5 lv5dec2, 2026-12-26).
    var declaredEarly = {};
    adds.forEach(function (a) { declaredEarly[a.payload.id] = 1; });
    connects.slice().forEach(function (a) {
      [a.payload.from, a.payload.to].forEach(function (id) {
        if (id && !known[id] && !declaredEarly[id]) {
          declaredEarly[id] = 1;
          push(adds, "add", { id: id, label: id, type: "rectangle" });
        }
      });
    });
    var groupN = 0;
    ((compiled && compiled.steps) || []).forEach(function (st) {
      (st.actions || []).forEach(function (a) {
        var ids = a.ids || [];
        if (a.type === "highlight" || a.type === "laser")
          ids.forEach(function (id) { push(rest, "highlight", { id: rid(id), kind: a.type }); });
        else if (a.type === "erase")
          ids.forEach(function (id) { push(rest, "erase", { id: id }); });
        else if (a.type === "zoom")
          { if (ids.indexOf("all") >= 0) push(rest, "pan", { scope: "all" });
              else if (ids.length===1) push(rest, "focus", {id:rid(ids[0])});
              else if(ids.length) push(rest, "focus", {ids:ids.map(rid)}); }
        else if (a.type === "lasso" || a.type === "select")
          push(rest, "group", { id: freshId("group" + (++groupN)), members: ids.map(rid) });
        else if (a.type === "clear") push(rest, "erase", { scope: "board" });
      });
    });
    var actions = adds.concat(connects, groups, rest);
    actions.forEach(function (a, i) { a.actionId = "a" + (i + 1); });
    var declared = {};
    actions.forEach(function (a) {
      if (["add", "annotate", "group", "newRegion"].indexOf(a.op) >= 0) declared[a.payload.id] = 1;
    });
    function ref(id, where) {
      if (!known[id] && !declared[id] &&
          !errors.some(function (e) { return e.code === "unknown_id" && e.id === id; }))
        errors.push({ code: "unknown_id", message: where + " references unknown id " + id,
          recoverable: true, id: id,
          fix: "use an exact declared/board id; never substitute another object" });
    }
    actions.forEach(function (a) {
      var p = a.payload;
      if (a.op === "connect") { ref(p.from, "connect from"); ref(p.to, "connect to"); }
      if (["highlight", "focus"].indexOf(a.op) >= 0) ref(p.id, a.op);
      if (a.op === "erase" && p.scope !== "board") ref(p.id, "erase");
      if (a.op === "group") (p.members || []).forEach(function (m) { ref(m, "group member"); });
    });
    var narration = ((compiled && compiled.steps) || [])
      .map(function (s) { return s.narration || ""; }).filter(Boolean).join(" ");
    return { ok: !errors.length, errors: errors,
      decision: { kind: "tool", turnId: turnId, text: narration, actions: actions } };
  }

  // ---- N4 native scene observation + verified canvas transactions ----
  // The actual live scene is the only authority: real ids, standalone and
  // bound text, bounds, bindings, ownership, selection, viewport and a
  // content revision. No skeleton/plan fallback -- an empty or unreadable
  // board observes as empty/unreadable, never as a remembered lesson.
  // Typed ops (N2 contract) execute through a host adapter:
  //   adapter.getElements()      -> raw elements incl. deleted (required)
  //   adapter.getAppState()      -> {width,height,zoom,scrollX,scrollY,
  //                                  selectedElementIds} (viewport/selection)
  //   adapter.updateScene({elements, appState, captureUpdate})
  //   adapter.appendSkeletons(skeletons, {capture})  (convert+append;
  //                                  frames split host-side; NOT for updates)
  //   adapter.highlight(id, kind) / focus(ids) / pan(target)  (optional)
  // Every mutation is validated against the pre-observation (exact id,
  // owner, expectedRevision), journaled by actionId (at most once), and
  // post-inspected: a missing/failed inspection is a typed failure, never
  // success. Student/library elements are preserved; erase is exact
  // teacher-owned ids by default, student erase / clear-all need explicit
  // permission flags. Undo: mutations captureUpdate "IMMEDIATELY" (one
  // native undo step per transaction phase); highlight/camera never do.
  var NATIVE_OPS = ["observe", "add", "connect", "annotate", "update",
    "erase", "highlight", "focus", "pan", "group", "newRegion"];
  function cloneJson(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function isPulseEl(e) { return !!(e && e.customData && e.customData.slPulse); }
  function ownerOfEl(e, teacherIds) {
    if (e && e.customData && (e.customData.slOwner === "teacher" || e.customData.slLibrary))
      return "teacher"; // model-inserted (incl. library icons) is the model's own work
    return e && teacherIds && Object.prototype.hasOwnProperty.call(teacherIds, e.id)
      ? "teacher" : "student";
  }
  var placementFields = ["x", "y", "width", "height", "angle", "opacity", "strokeColor", "backgroundColor", "strokeWidth"];
  var payloadFields = {
    observe: ["scope"], add: ["id", "label", "text", "type", "kind", "points", "sketch"].concat(placementFields),
    connect: ["id", "from", "to", "label", "style", "points"],
    annotate: ["id", "text", "label", "targetId"].concat(placementFields),
    update: ["id", "label", "text", "kind", "layer", "points"].concat(placementFields),
    erase: ["id", "scope"], highlight: ["id", "kind"], focus: ["id", "ids"], pan: ["id", "x", "y", "scope"],
    group: ["id", "label", "members"], newRegion: ["id", "label"]
  };
  var safeTypes = ["rectangle", "diamond", "ellipse", "rounded", "text", "sticky", "frame", "sketch", "image", "line", "arrow", "freedraw",
    "box", "card", "circle", "oval", "cylinder", "database", "cloud", "hexagon", "decision", "stadium", "actor", "component"];
  var exactId = /^[^\s]+$/; // any id the board itself uses, any length/alphabet
  function validateNativePayload(op, p, trustedSkeleton) {
    if (!p || typeof p !== "object" || Array.isArray(p) || !payloadFields[op]) return "Invalid action payload";
    var sk = p.skeleton;
    if (sk != null && (!trustedSkeleton || !sk || sk.id !== p.id ||
        !["rectangle","diamond","ellipse","text","frame","freedraw","line","arrow"].includes(sk.type) ||
        ![sk.x, sk.y].every(function (n) { return Number.isFinite(n); })))
      return "Invalid host skeleton";
    for (var key of Object.keys(p)) {
      if (trustedSkeleton && p[key] === undefined && payloadFields[op].includes(key)) continue;
      if (key === "skeleton" && trustedSkeleton) continue;
      if (!payloadFields[op].includes(key)) return "Unsupported " + op + " field " + key;
      var value = p[key];
      if (["id", "from", "to", "targetId"].includes(key) && (typeof value !== "string" || !exactId.test(value))) return "Invalid element ID";
      if (["label", "text", "kind"].includes(key) && typeof value !== "string") return "Invalid text"; // any length, free writing
      if (["x", "y", "width", "height", "angle", "opacity", "strokeWidth"].includes(key) &&
          (!Number.isFinite(value) || (["width", "height", "strokeWidth"].includes(key) && value <= 0))) return "Invalid geometry";
      if (["strokeColor", "backgroundColor"].includes(key) && (typeof value !== "string" || !/^(?:#[0-9a-f]{6}|transparent)$/i.test(value))) return "Invalid color";
      if (key === "points" && (!Array.isArray(value) || value.length < 2 ||
          value.some(function (pt) { return !Array.isArray(pt) || pt.length !== 2 || !pt.every(function (n) {
            return Number.isFinite(n); }); }))) return "Invalid path points";
      if (key === "ids" && (!Array.isArray(value) || !value.length || value.some(function(id){return typeof id!=="string"||!exactId.test(id);}))) return "Invalid focus ids";
      if (key === "members" && (!Array.isArray(value) || !value.length ||
          value.some(function (id) { return typeof id !== "string" || !exactId.test(id) || id === p.id; }))) return "Invalid group members";
    }
    if (op === "add" && p.points && !["line","arrow","freedraw","sketch"].includes(p.type))
      return "Path points require a line, arrow or sketch";
    if (p.type != null && !safeTypes.includes(p.type)) return "Unsupported native element type";
    if (p.kind != null && op === "highlight" && !["highlight","laser"].includes(p.kind)) return "Invalid element kind";
    if (p.layer != null && !["front", "back"].includes(p.layer)) return "Invalid layer";
    if (p.style != null && !["solid", "dashed", "line", "curved", "bold", "bidirectional"].includes(p.style)) return "Invalid line style";
    if (op === "focus" && (!p.id && !p.ids || p.id && p.ids)) return "Focus requires one target or a set of exact targets";
    if (op === "pan" && !((p.id && p.scope == null && p.x == null && p.y == null) ||
        (p.id == null && p.scope === "all" && p.x == null && p.y == null) ||
        (p.id == null && p.scope == null && Number.isFinite(p.x) && Number.isFinite(p.y)))) return "Pan requires one target";
    if (op === "observe" && p.scope != null && !["all", "selection", "viewport"].includes(p.scope)) return "Invalid observation scope";
    if (op === "erase" && p.scope != null && (p.scope !== "board" || p.id != null)) return "Invalid erase scope";
    if (op === "group" && !p.members?.length) return "Group requires members";
    if (op === "update" && Object.keys(p).length < 2) return "Update requires at least one property";
    // No label requirement: a shape added without text renders its id
    // inside (never rejected, never empty); annotate falls back likewise.
    return null;
  }
  function boundsOfEl(e) {
    var xs = [e.x || 0, (e.x || 0) + (e.width || 0)];
    var ys = [e.y || 0, (e.y || 0) + (e.height || 0)];
    (e.points || []).forEach(function (p) {
      xs.push((e.x || 0) + p[0]); ys.push((e.y || 0) + p[1]); });
    var x1 = Math.min.apply(null, xs), x2 = Math.max.apply(null, xs);
    var y1 = Math.min.apply(null, ys), y2 = Math.max.apply(null, ys);
    return [Math.round(x1), Math.round(y1),
      Math.round(Math.max(0, x2 - x1)), Math.round(Math.max(0, y2 - y1))];
  }
  var fileDigests = new WeakMap();
  function fileDigest(file) {
    if (!file || typeof file !== "object") return JSON.stringify(file);
    var data = file.dataURL || file.dataUrl || "", prior = fileDigests.get(file);
    if (prior && prior.data === data && prior.mime === file.mimeType) return prior.hash;
    var h = 0x811c9dc5;
    for (var i=0;i<data.length;i++) h=Math.imul(h^data.charCodeAt(i),0x01000193)>>>0;
    var hash=JSON.stringify([file.id,file.mimeType,data.length,h]);
    fileDigests.set(file,{data:data,mime:file.mimeType,hash:hash}); return hash;
  }
  function sceneRevision(elements, files) {
    // Content hash of the actual scene (camera/selection/pulses excluded,
    // so pan/highlight do not stale the next action; any real edit,
    // move, delete or undo-to-different-state changes it).
    var h1 = 0x811c9dc5, h2 = 0x01000193;
    function feed(s) {
      var blh = blood();
      if (blh && blh.revisionHash && s.length > 4096) {
        var hv = blh.revisionHash(s, [h1, h2]);
        if (hv) { h1 = hv[0] >>> 0; h2 = hv[1] >>> 0; return; }
      }
      for (var i = 0; i < s.length; i++) {
        h1 = Math.imul(h1 ^ s.charCodeAt(i), 0x01000193) >>> 0;
        h2 = Math.imul(h2 + s.charCodeAt(i), 0x85ebca6b) >>> 0;
      }
    }
    (elements || []).forEach(function (e) {
      if (!e || !e.id || isPulseEl(e)) return;
      // Bindings, nested points, groups, and arbitrary rendering data keep
      // their shape in the full element encoding.
      feed(JSON.stringify(e) + "\n");
      if (e.fileId && files && files[e.fileId]) feed(fileDigest(files[e.fileId]) + "\n");
    });
    return "r" + h1.toString(36) + h2.toString(36);
  }
  // N6 postflight geometry: compiler geometry is preflight only; this
  // judges the ACTUAL rendered scene (real bounds/text). Issues are
  // typed and usable: {code, id, other?, message, fix}. Frames/arrows
  // contain/cross by design and are excluded from overlap; bound and
  // standalone labels are folded into their owner for fit checks.
  function verifySceneGeometry(scene, opts) {
    opts = opts || {};
    var raw = [];
    try {
      var j = typeof scene === "string" ? JSON.parse(scene) : scene;
      raw = Array.isArray(j) ? j : (j && j.elements) || [];
    } catch (e) { raw = []; }
    var teacherIds = Object.create(null);
    (opts.teacherIds || []).forEach(function (id) { teacherIds[id] = 1; });
    var focus = null;
    if (opts.focusIds) { focus = {}; opts.focusIds.forEach(function (id) { focus[id] = 1; }); }
    var live = raw.filter(function (e) { return e && e.id && !e.isDeleted && !isPulseEl(e); });
    var byId = Object.create(null); live.forEach(function (e) { byId[e.id] = e; });
    var boundText = {}, boundEl = {};
    live.forEach(function (e) {
      if (e.type === "text" && e.containerId) {
        boundText[e.containerId] = e.text || ""; boundEl[e.containerId] = e; }
    });
    function isLabelEl(e) {
      return e.type === "text" && (e.containerId || (e.customData &&
        (e.customData.slLabelFor || e.customData.slIndexFor ||
         e.customData.slSketchLabel)));
    }
    var solids = live.filter(function (e) {
      return e.type !== "frame" && e.type !== "arrow" && e.type !== "line" &&
        !isLabelEl(e) && (e.width || 0) > 0 && (e.height || 0) > 0;
    });
    var issues = [];
    for (var i = 0; i < solids.length; i++)
      for (var k = i + 1; k < solids.length; k++) {
        var a = solids[i], b = solids[k];
        if (focus && !focus[a.id] && !focus[b.id]) continue;
        if (a.frameId && a.frameId === b.id) continue;
        var ab = boundsOfEl(a), bb = boundsOfEl(b);
        var ix = Math.min(ab[0] + ab[2], bb[0] + bb[2]) - Math.max(ab[0], bb[0]);
        var iy = Math.min(ab[1] + ab[3], bb[1] + bb[3]) - Math.max(ab[1], bb[1]);
        if (ix > 4 && iy > 4 &&
            ix * iy > 0.04 * Math.min(ab[2] * ab[3], bb[2] * bb[3]))
          issues.push({ code: "geometry_overlap", id: a.id, other: b.id,
            message: "overlap: " + a.id + " and " + b.id + " overlap on the board",
            fix: "move the teacher element below/beside " + b.id +
              " into a free region; never cover student work" });
      }
    solids.forEach(function (e) {
      if (focus && !focus[e.id]) return;
      var text = boundText[e.id] || (e.label && e.label.text) || e.text || "";
      if (!text) return;
      var fs = (boundEl[e.id] && boundEl[e.id].fontSize) ||
        (e.label && e.label.fontSize) || e.fontSize || 20;
      var lines = String(text).split("\n");
      var needW = Math.max.apply(null, lines.map(function (l) {
        return measure(l, fs); }));
      // When Excalidraw reports native text metrics, use that font's actual
      // dimensions rather than a guessed extra six pixels per line.
      var nativeText = boundEl[e.id] || (e.type === "text" ? e : null);
      var nativeLineHeight = nativeText && Number(nativeText.lineHeight);
      if (nativeLineHeight > 0 && nativeText.width > 0) needW = nativeText.width;
      var needH = lines.length * (nativeLineHeight > 0 ? fs * nativeLineHeight : fs + 6);
      var usableW = e.type === "text" ? e.width : e.width - 16;
      var usableH = e.type === "text" ? e.height : e.height - 8;
      var spill = false;
      if (e.type === "diamond" || e.type === "ellipse") {
        var lh3 = needH / Math.max(1, lines.length);
        lines.forEach(function (l, li) {
          var lw4 = measure(l, fs) + 4;
          var ly4 = Math.abs((li + 0.5) * lh3 - needH / 2) * 2 + lh3;
          var v3 = e.type === "diamond" ? lw4 / e.width + ly4 / e.height
            : Math.pow(lw4 / e.width, 2) + Math.pow(ly4 / e.height, 2);
          if (v3 > 1.02) spill = true;
        });
        usableW = e.width; usableH = e.height;
      }
      if (spill || (e.type !== "diamond" && e.type !== "ellipse" &&
          (needW > usableW + 2 || needH > usableH + 2)))
        issues.push({ code: "label_overflow", id: e.id,
          message: "label does not fit " + e.id + " (" +
            Math.round(needW) + "x" + Math.round(needH) + " in " +
            Math.round(usableW) + "x" + Math.round(usableH) + ")",
          fix: "grow " + e.id + " or wrap/shorten its label so the whole text fits" });
    });
    live.forEach(function (edge) {
      if ((edge.type !== "arrow" && edge.type !== "line") || !edge.customData ||
          edge.customData.slRoute !== "native") return;
      var labels = live.filter(function (e) { return e.customData && e.customData.slLabelFor === edge.id; });
      if (focus && !focus[edge.id] && !labels.some(function (e) { return focus[e.id]; })) return;
      var from = edge.startBinding && edge.startBinding.elementId || edge.start && edge.start.id;
      var to = edge.endBinding && edge.endBinding.elementId || edge.end && edge.end.id;
      if (!from || !to || !byId[from] || !byId[to]) {
        issues.push({code:"relation_missing_endpoint",id:edge.id,message:"Native relation is missing its binding",fix:"Reconnect exact live endpoints"}); return;
      }
      var points = (edge.points || []).map(function(p){return [(edge.x||0)+p[0],(edge.y||0)+p[1]];});
      solids.forEach(function (ob) {
        var b = boundsOfEl(ob), box = {x1:b[0]+2,y1:b[1]+2,x2:b[0]+b[2]-2,y2:b[1]+b[3]-2};
        if (ob.id !== from && ob.id !== to && points.slice(1).some(function(pt,i){return segRect(points[i],pt,box);}))
          issues.push({code:"geometry_edge_overlap",id:edge.id,other:ob.id,
            message:"Native connector crosses "+ob.id,fix:"Choose a free route, do not redraw unrelated work"});
        labels.forEach(function(l) {
          var lb=boundsOfEl(l);
          if(lb[0]<box.x2 && lb[0]+lb[2]>box.x1 && lb[1]<box.y2 && lb[1]+lb[3]>box.y1)
            issues.push({code:"geometry_label_overlap",id:l.id,other:ob.id,
              message:"Native relation label covers "+ob.id,fix:"Move the exact label into an adjacent clear lane"});
        });
      });
    });
    // Teacher shapes are never empty and teacher arrows never float
    // off their shape boundary (student work is left alone).
    solids.forEach(function (e) {
      if (["rectangle", "diamond", "ellipse"].indexOf(e.type) < 0) return;
      if (!e.customData || e.customData.slOwner !== "teacher" ||
          e.customData.slSketch) return;
      if (focus && !focus[e.id]) return;
      var text = boundText[e.id] || (e.label && e.label.text) || "";
      if (!String(text).trim())
        issues.push({ code: "empty_label", id: e.id,
          message: "empty label: " + e.id + " (" + e.type + ") has no text inside",
          fix: "update " + e.id + " with its label text" });
    });
    live.forEach(function (edge) {
      if (edge.type !== "arrow" && edge.type !== "line") return;
      if (!edge.customData || edge.customData.slOwner !== "teacher") return;
      if (focus && !focus[edge.id]) return;
      var pts = (edge.points || []).map(function (p) {
        return [(edge.x || 0) + p[0], (edge.y || 0) + p[1]]; });
      if (pts.length < 2) return;
      [["startBinding", "start", pts[0]],
       ["endBinding", "end", pts[pts.length - 1]]].forEach(function (spec) {
        var targetId = (edge[spec[0]] && edge[spec[0]].elementId) ||
          (edge[spec[1]] && edge[spec[1]].id);
        var target = targetId && byId[targetId];
        if (!target || ["rectangle", "diamond", "ellipse"].indexOf(target.type) < 0)
          return;
        var cx = target.x + target.width / 2, cy = target.y + target.height / 2;
        var dx = spec[2][0] - cx, dy = spec[2][1] - cy, err;
        if (target.type === "diamond")
          err = Math.abs(Math.abs(dx) / (target.width / 2) +
                         Math.abs(dy) / (target.height / 2) - 1);
        else if (target.type === "ellipse")
          err = Math.abs(Math.hypot(dx / (target.width / 2),
                                    dy / (target.height / 2)) - 1);
        else err = Math.min(Math.abs(Math.abs(dx) - target.width / 2),
                            Math.abs(Math.abs(dy) - target.height / 2)) / 50;
        if (err > 0.08)
          issues.push({ code: "disconnected_arrow", id: edge.id, other: targetId,
            message: "disconnected arrow: " + edge.id + " endpoint is off " +
              targetId + " (" + target.type + ") boundary",
            fix: "reconnect " + edge.id + " pinned to " + targetId + " boundary" });
      });
    });
    live.forEach(function (e) {
      if (e.type !== "frame" || !e.name) return;
      if (focus && !focus[e.id]) return;
      if (frameTitleW(e.name) > (e.width || 0) + 2)
        issues.push({ code: "frame_title_clipped", id: e.id,
          message: "frame title clipped: " + e.id,
          fix: "widen the frame or shorten its name" });
    });
    return { ok: !issues.length, issues: issues.slice(0, 24) };
  }
  function observeScene(scene, opts) {
    opts = opts || {};
    var raw = [];
    try {
      var j = typeof scene === "string" ? JSON.parse(scene) : scene;
      raw = Array.isArray(j) ? j : (j && j.elements) || [];
    } catch (e) { raw = []; }
    var appState = opts.appState ||
      (scene && !Array.isArray(scene) && scene.appState) || null;
    var teacherIds = Object.create(null);
    (opts.teacherIds || []).forEach(function (id) { teacherIds[id] = 1; });
    var live = raw.filter(function (e) { return e && e.id && !e.isDeleted && !isPulseEl(e); });
    var byId = Object.create(null);
    live.forEach(function (e) { byId[e.id] = e; });
    var boundText = {}, labelFor = {};
    live.forEach(function (e) {
      if (e.type === "text" && e.containerId) boundText[e.containerId] = e.text || "";
      if (e.type === "text" && e.customData &&
          (e.customData.slLabelFor || e.customData.slIndexFor || e.customData.slSketchLabel))
        labelFor[e.customData.slLabelFor || e.customData.slIndexFor ||
          e.customData.slSketchLabel] = e.text || "";
    });
    function textOf(e, full) {
      return String(boundText[e.id] || (e.label && e.label.text) || e.text ||
        e.name || labelFor[e.id] || "").replace(/\s+/g, " ").trim().slice(0, full ? 1000 : 240);
    }
    var warnings = [];
    var records = [], relations = [], fullRecords = [], fullRelations = [];
    function exactRecord(record, e) {
      var out = Object.assign({},record), full = textOf(e,true);
      if (full) out.text=full;
      ["x","y","width","height","angle","opacity","strokeColor","backgroundColor","strokeWidth","strokeStyle",
        "startArrowhead","endArrowhead","roundness","points","frameId","groupIds"].forEach(function(k){
          if(e[k]!=null)out[k]=cloneJson(e[k]);
      });
      if(e.customData && e.customData.slKind)out.kind=e.customData.slKind;
      if(e.customData && e.customData.slMembers)out.members=e.customData.slMembers.slice();
      return out;
    }
    live.forEach(function (e) {
      var from = (e.startBinding && e.startBinding.elementId) || (e.start && e.start.id);
      var to = (e.endBinding && e.endBinding.elementId) || (e.end && e.end.id);
      if (e.type === "arrow" || e.type === "line") {
        if (from && to && byId[from] && byId[to]) {
          var rel = { id: e.id, from: from, to: to, type: e.type,
            owner: ownerOfEl(e, teacherIds), bounds: boundsOfEl(e) };
          var rt = textOf(e); if (rt) rel.text = rt;
          relations.push(rel); fullRelations.push(exactRecord(rel,e)); return;
        } else if (from || to) {
          warnings.push("dangling " + e.type + " " + e.id + ": endpoint " +
            (!byId[from] ? from : to) + " is not on the board");
        }
        // Standalone line/arrow is an editable element, not hidden.
      }
      if (e.type === "text" && (e.containerId || e.customData &&
          (e.customData.slLabelFor || e.customData.slIndexFor || e.customData.slSketchLabel))) {
        // Keep compact text folded, but exact action evidence must be
        // independently reachable even for standalone/native labels.
        fullRecords.push(exactRecord({id:e.id,type:"text",owner:ownerOfEl(e,teacherIds),
          bounds:boundsOfEl(e),containerId:e.containerId||undefined},e));
        return;
      }
      var rec = { id: e.id, type: e.type, owner: ownerOfEl(e, teacherIds),
        bounds: boundsOfEl(e) };
      var t = textOf(e); if (t) rec.text = t;
      if (e.frameId) rec.frameId = e.frameId;
      if (e.groupIds && e.groupIds.length) rec.groupIds = e.groupIds.slice();
      var bound = (e.boundElements || []).map(function (b) { return b.id; })
        .filter(function (id) { return !!byId[id]; });
      if (bound.length) rec.bindings = bound;
      if (e.customData && e.customData.slKind) rec.kind = e.customData.slKind;
      if (e.customData && e.customData.slMembers)
        rec.members = e.customData.slMembers.filter(function (id) { return !!byId[id]; });
      records.push(rec); fullRecords.push(exactRecord(rec,e));
    });
    // Actual overlap evidence (frames/arrows excluded: they contain/cross
    // by design). A moved-onto box must change the observation.
    var solids = records.filter(function (r) {
      return !["frame","arrow","line","freedraw"].includes(r.type) && r.bounds[2] > 0 && r.bounds[3] > 0; });
    for (var i = 0; i < solids.length && warnings.length < 12; i++)
      for (var k = i + 1; k < solids.length && warnings.length < 12; k++) {
        var a = solids[i].bounds, b = solids[k].bounds;
        var ix = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]);
        var iy = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
        if (ix > 4 && iy > 4 &&
            ix * iy > 0.25 * Math.min(a[2] * a[3], b[2] * b[3]))
          warnings.push("overlap: " + solids[i].id + " and " + solids[k].id +
            " overlap on the board");
      }
    // Focused whole records only: question/focus/selected/region first,
    // then scene order; the rest are counted, never half-included (a
    // truncated id must never authorize a mutation).
    var maxEls = opts.maxElements || 80;
    var selected = appState && appState.selectedElementIds
      ? Object.keys(appState.selectedElementIds)
          .filter(function (id) { return appState.selectedElementIds[id] && byId[id]; })
      : [];
    var scope = opts.scope || "all";
    if (scope === "selection" || scope === "viewport") {
      var z = appState && appState.zoom && (appState.zoom.value || appState.zoom) || 1;
      function visible(r) { var v=r.bounds;
        return appState && (v[0]+(appState.scrollX||0))*z < appState.width &&
          (v[1]+(appState.scrollY||0))*z < appState.height &&
          (v[0]+v[2]+(appState.scrollX||0))*z >= 0 &&
          (v[1]+v[3]+(appState.scrollY||0))*z >= 0;
      }
      records=records.filter(function(r){return scope==="selection"?selected.includes(r.id):visible(r);});
      relations=relations.filter(function(r){return scope==="selection"?selected.includes(r.id) ||
        selected.includes(r.from)&&selected.includes(r.to):visible(r);});
      warnings=[];
    }
    var priority = {};
    (opts.focusIds || []).concat(selected).forEach(function (id) { priority[id] = 1; });
    if (opts.question && opts.question.elementId) priority[opts.question.elementId] = 1;
    if (opts.region) records.forEach(function (r) {
      if (r.id === opts.region || r.frameId === opts.region) priority[r.id] = 1; });
    var ordered = records.filter(function (r) { return priority[r.id]; })
      .concat(records.filter(function (r) { return !priority[r.id]; }));
    var included = ordered.slice(0, maxEls);
    var includedIds = {};
    included.forEach(function (r) { includedIds[r.id] = 1; });
    var keptRelations = relations.filter(function (r) {
      return (scope === "selection" && selected.includes(r.id)) || includedIds[r.from] && includedIds[r.to]; });
    var omitted = (records.length - included.length) +
      (relations.length - keptRelations.length);
    if (omitted > 0)
      warnings.push(omitted + " board element(s) omitted from this observation; " +
        "observe the focused region before acting on them");
    var question = null;
    if (scope === "all" && opts.question && opts.question.text && live.some(function (el) {
      var normalize = function (t) { return String(t || "").normalize("NFC").replace(/^Check:\s*/i, "").replace(/\s+/g, " ").trim(); };
      return el.id === opts.question.elementId && el.type === "text" && el.opacity !== 0 &&
        normalize(el.text) === normalize(opts.question.text);
    })) {
      question = { id: opts.question.id || "check-1",
        text: String(opts.question.text).slice(0, 500) };
      if (opts.question.elementId && byId[opts.question.elementId])
        question.elementId = opts.question.elementId;
      else if (opts.question.elementId)
        warnings.push("question element " + opts.question.elementId +
          " is not on the board");
    }
    var zoom = appState && appState.zoom
      ? (typeof appState.zoom === "number" ? appState.zoom : appState.zoom.value) : null;
    return {
      revision: opts.revision != null ? opts.revision : sceneRevision(raw, scene && scene.files),
      region: opts.region || null,
      viewport: appState ? {
        width: appState.width || null, height: appState.height || null,
        zoom: zoom != null ? Math.round(zoom * 1000) / 1000 : null,
        scrollX: Math.round(appState.scrollX || 0),
        scrollY: Math.round(appState.scrollY || 0) } : null,
      elements: included, relations: keptRelations, question: question,
      evidence: { elements: fullRecords.filter(function(r){return (opts.evidenceIds||[]).includes(r.id);}),
        relations: fullRelations.filter(function(r){return (opts.evidenceIds||[]).includes(r.id);}),
        absentIds: (opts.absentIds||[]).filter(function(id){return !byId[id];}) },
      selectedIds: selected, omittedCount: omitted,
      warnings: warnings.slice(0, 12)
    };
  }
  function nativeError(code, message, fix, id) {
    var e = { code: code, message: message, recoverable: true, fix: fix || message };
    if (id != null) e.id = String(id);
    return e;
  }
  function createNativeBoard(adapter, opts) {
    adapter = adapter || {}; opts = opts || {};
    var journal = Object.create(null); // actionId -> successful result (at most once)
    var pendingInspection = Object.create(null); // submitted once; reconcile actual scene without re-executing
    (opts.journal || []).forEach(function (j) {
      if (j && j.actionId && j.ok !== false) journal[j.actionId] = j; });
    function context() {
      var c = {};
      try { c = (opts.getContext && opts.getContext()) || {}; } catch (e) { c = {}; }
      return { teacherIds: c.teacherIds || opts.teacherIds || [],
        region: c.region != null ? c.region : opts.region,
        question: c.question || opts.question || null,
        focusIds: c.focusIds || opts.focusIds };
    }
    function readElements() {
      if (!adapter.getElements) return null;
      var els = adapter.getElements();
      return Array.isArray(els) ? els : null;
    }
    function observe(extra) {
      var els = readElements();
      if (!els) return null;
      var c = context();
      return observeScene({ elements: els, files: adapter.getFiles?.() }, Object.assign({}, c, extra || {}, {
        appState: adapter.getAppState ? adapter.getAppState() : null }));
    }
    function result(action, ok, observation, appliedIds, error, warnings) {
      return { turnId: action.turnId || null, actionId: action.actionId || null,
        ok: !!ok, revision: observation ? observation.revision : null,
        appliedIds: appliedIds || [], observation: observation || null,
        warnings: warnings || [], error: ok ? null : error };
    }
    function record(res, op) {
      if (res.ok && res.actionId) {
        journal[res.actionId] = res;
        if (opts.onJournal) try {
          opts.onJournal({ actionId: res.actionId, op: op, ok: true,
            revision: res.revision, appliedIds: res.appliedIds.slice() });
        } catch (e) { /* journal persistence never blocks the board */ }
      }
      return res;
    }
    // Validate one action against the actual pre-scene. Returns
    // {error} or {live, byId, owner} evidence for execution.
    function validate(action, els, declared) {
      var p = action.payload || {};
      var live = Object.create(null), owner = Object.create(null);
      var teacherIds = Object.create(null);
      context().teacherIds.forEach(function (id) { teacherIds[id] = 1; });
      els.forEach(function (e) {
        if (e && e.id && !e.isDeleted && !isPulseEl(e)) {
          live[e.id] = e; owner[e.id] = ownerOfEl(e, teacherIds); } });
      function unknown(id, where) {
        return nativeError("unknown_id", where + " references unknown id " + id +
          "; no object was substituted",
          "use an exact id from the latest board observation; if unsure, observe first", id);
      }
      function ref(id, where) {
        if (!id || (!live[id] && !(declared && declared[id]))) return unknown(id, where);
        return null;
      }
      var invalid = validateNativePayload(action.op, p, opts.trustedSkeleton === true);
      var err = invalid ? nativeError("malformed_action", invalid) : null;
      if (err) return { error: err, live: live, owner: owner };
      if (NATIVE_OPS.indexOf(action.op) < 0)
        err = nativeError("unknown_op", "unknown board op " + action.op,
          "op is one of " + NATIVE_OPS.join("/"));
      else if (!action.actionId)
        err = nativeError("malformed_action", "actionId is required",
          "give every action a unique actionId; it runs at most once");
      // Concurrent learner edit: additive ops re-observe and proceed
      // against the current scene (no stale rejection). Destructive /
      // mutating ops (erase, update) must match the observed revision:
      // erasing from a stale view could remove work the model never saw.
      if (!err && (action.op === "erase" || action.op === "update") &&
          action.expectedRevision != null &&
          action.expectedRevision !== sceneRevision(els, adapter.getFiles?.()))
        err = nativeError("stale_revision",
          "board changed since revision " + action.expectedRevision +
          "; nothing was erased or updated",
          "observe the current board, then retry with its revision");
      if (err) return { error: err, live: live, owner: owner };
      if (["add", "annotate", "group", "newRegion"].indexOf(action.op) >= 0) {
        if (!p.id) err = nativeError("malformed_action", action.op + " needs a new id");
        else if (live[p.id])
          err = nativeError("duplicate_id", "id " + p.id + " already exists on the board",
            "reuse/update the exact existing id; do not redeclare it", p.id);
      }
      if (!err && action.op === "connect") {
        err = ref(p.from, "connect from") || ref(p.to, "connect to");
        var relationId = p.id || ("e_" + p.from + "_" + p.to);
        if (!err && live[relationId])
          err = nativeError("duplicate_id", "relation id " + relationId + " already exists",
            "observe existing relation; use a new id or an explicit exact-id update", relationId);
        if (!err && p.label && live[relationId + "-label"])
          err = nativeError("duplicate_id", "relation label id already exists",
            "use a new relation id", relationId);
      }
      if (!err && ["update", "highlight"].indexOf(action.op) >= 0) err = ref(p.id, action.op);
      if (!err && action.op==="focus") (p.ids||[p.id]).forEach(function(id){if(!err)err=ref(id,"focus");});
      if (!err && action.op === "annotate" && p.targetId != null) err = ref(p.targetId, "annotate target");
      if (!err && action.op === "pan" && p.id != null) err = ref(p.id, "pan");
      if (!err && action.op === "group")
        (p.members || []).forEach(function (m) {
          if (!err) err = ref(m, "group member");
          if (!err && live[m] && owner[m] !== "teacher" && !opts.allowStudentGroup)
            err = nativeError("permission_required", "cannot regroup learner-owned element " + m,
              "group only teacher-owned elements or ask for explicit permission", m);
        });
      if (!err && action.op === "erase") {
        if (p.scope === "board") {
          if (!opts.allowClearAll)
            err = nativeError("permission_required",
              "clear-all needs explicit confirmed permission; nothing was erased",
              "erase exact teacher-owned ids, or ask the student to confirm clear-all");
        } else {
          // No ownership restriction on erase (owner direction
          // 2026-12-25: model fully free, no guardrail layer). The
          // old student-owned block stopped the model erasing the
          // library icons it had inserted itself. Exact id only.
          err = ref(p.id, "erase");
        }
      }
      if (!err && (action.op === "focus" && !adapter.focus && !adapter.pan ||
          action.op === "highlight" && !adapter.highlight && !adapter.updateScene ||
          action.op === "pan" && !adapter.pan && !(p.id && adapter.focus) &&
            !(p.x != null && p.y != null && adapter.updateScene)))
        err = nativeError("tool_unavailable", "Camera or highlight control is unavailable");
      // Label update on a shape with no bound text yet is allowed:
      // upsert creates the bound text inside (empty box/diamond fix).
      if (!err && action.op === "update" && live[p.id] && (p.label != null || p.text != null) &&
          !["frame","text","rectangle","diamond","ellipse","arrow","line"].includes(live[p.id].type) && !live[p.id].label &&
          !els.some(function (e) { return !e.isDeleted && e.type === "text" && e.containerId === p.id; }))
        err = nativeError("malformed_action", "Add a separate annotation for this element.");
      if (!err && action.op === "update" && live[p.id] && p.points &&
          !["arrow", "line", "freedraw"].includes(live[p.id].type))
        err = nativeError("malformed_action", "Path points require a line, arrow or sketch");
      if (!err && action.op === "update" && live[p.id] &&
          owner[p.id] !== "teacher" && !opts.allowStudentErase)
        err = nativeError("permission_required",
          "id " + p.id + " is " + owner[p.id] + "-owned; do not rewrite student work",
          "annotate beside it instead, or get explicit permission", p.id);
      if (!err && action.op === "update" && live[p.id]) {
        var target = live[p.id], fields = Object.keys(p).filter(function (k) { return k !== "id"; });
        var order = els.filter(function (e) { return !e.isDeleted && !isPulseEl(e); });
        var label = els.find(function (e) { return !e.isDeleted && e.type === "text" && e.containerId === p.id; });
        var noEffect = fields.every(function (key) {
          if (key === "kind") return target.customData?.slKind === p.kind;
          if (key === "layer") return order[p.layer === "front" ? order.length - 1 : 0]?.id === target.id;
          if (key === "text" || key === "label") return (label?.text ?? target.label?.text ?? target.text ?? target.name) === p[key];
          return JSON.stringify(target[key]) === JSON.stringify(p[key]);
        });
        if (noEffect) err = nativeError("no_effect", "The requested properties already match the scene.");
      }
      return { error: err, live: live, owner: owner };
    }
    // Deterministic placement for typed adds: a free row below the actual
    // scene bounds (never over existing work), wrapping at readable width.
    function placer(els, declaredBounds) {
      var maxY = 40, minX = 56, seen = false;
      var appSt = adapter.getAppState ? adapter.getAppState() : null;
      if (appSt && appSt.width) { minX = Math.round(-(appSt.scrollX||0) + 40/((appSt.zoom&&appSt.zoom.value)||1)); maxY = Math.round(-(appSt.scrollY||0) + 60/((appSt.zoom&&appSt.zoom.value)||1)); seen = true;
        // if viewport origin occupied, placer rows still flow; camera focuses after draw
        return (function(){ var x=minX,y=maxY,rowH=0; return function(w,h){ if(x>minX && x+w>minX+960){x=minX;y+=rowH+48;rowH=0;} var at={x:Math.round(x),y:Math.round(y)}; x+=w+72; rowH=Math.max(rowH,h); return at; }; })();
      }
      els.concat(declaredBounds || []).forEach(function (e) {
        if (!e || e.isDeleted || isPulseEl(e) || e.type === "frame") return;
        var b = boundsOfEl(e);
        if (!seen || b[0] < minX) minX = b[0];
        maxY = Math.max(maxY, b[1] + b[3]); seen = true;
      });
      var x = minX, y = seen ? maxY + 72 : 120, rowH = 0;
      return function (w, h) {
        if (x > minX && x + w > minX + 960) { x = minX; y += rowH + 48; rowH = 0; }
        var at = { x: Math.round(x), y: Math.round(y) };
        x += w + 72; rowH = Math.max(rowH, h);
        return at;
      };
    }
    function stampTeacher(skel, region) {
      var out = cloneJson(skel);
      out.customData = Object.assign({}, out.customData || {}, { slOwner: "teacher" });
      if (region) out.customData.slRegion = region;
      return out;
    }
    function applyPlacement(skel, payload) {
      placementFields.forEach(function (key) { if (payload[key] != null) skel[key] = payload[key]; });
      return skel;
    }
    // Point where the ray centre->toward exits the shape's actual
    // boundary (rectangle bbox, ellipse curve, diamond slanted edge),
    // so an arrowhead lands exactly on the edge it points at --
    // never floating short of it or buried inside the box.
    function boundaryPoint(el, b, towardX, towardY) {
      var cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2;
      var vx = towardX - cx, vy = towardY - cy;
      if (!vx && !vy) vx = 1;
      var t;
      if (el && el.type === "ellipse")
        t = 1 / Math.sqrt(Math.pow(vx / Math.max(1, b[2] / 2), 2) +
                          Math.pow(vy / Math.max(1, b[3] / 2), 2));
      else if (el && el.type === "diamond")
        t = 1 / (Math.abs(vx) / Math.max(1, b[2] / 2) +
                 Math.abs(vy) / Math.max(1, b[3] / 2));
      else
        t = Math.min(vx ? (b[2] / 2) / Math.abs(vx) : Infinity,
                     vy ? (b[3] / 2) / Math.abs(vy) : Infinity);
      return [cx + vx * t, cy + vy * t];
    }
    function fixedPointFor(b, pt) {
      return [Math.max(0, Math.min(1, (pt[0] - b[0]) / Math.max(1, b[2]))),
              Math.max(0, Math.min(1, (pt[1] - b[1]) / Math.max(1, b[3])))];
    }
    // Model-facing shape aliases -> real Excalidraw element types.
    // Leaking "box"/"circle"/"hexagon"/... into a skeleton made the
    // converter drop or empty the shape (empty boxes/diamond).
    function realShapeType(type) {
      if (/^(box|card|component|cylinder|database|stadium|rounded|sticky|sketch|image)$/.test(type))
        return "rectangle";
      if (/^(circle|oval|cloud|actor)$/.test(type)) return "ellipse";
      if (/^(hexagon|decision)$/.test(type)) return "diamond";
      return type;
    }
    // A labelled shape skeleton must carry non-empty inscribed text:
    // normalize alias type, accept a string label, fall back to the
    // payload label / element id, and grow (never shrink/truncate)
    // until the wrapped label fits inside the shape.
    function ensureShapeLabel(skel, fallbackText) {
      if (!skel || (skel.customData && skel.customData.slSketch)) return skel;
      skel.type = realShapeType(skel.type || "rectangle");
      if (skel.type === "frame") {
        if (!String(skel.name || "").trim())
          skel.name = String(fallbackText || skel.id || "Frame");
        delete skel.label;
        return skel;
      }
      if (["rectangle", "diamond", "ellipse"].indexOf(skel.type) < 0) {
        if (skel.label && !String(skel.label.text || skel.label).trim())
          delete skel.label;
        return skel;
      }
      var text = typeof skel.label === "string" ? skel.label
        : skel.label && skel.label.text;
      if (!String(text || "").trim())
        text = String(fallbackText || "").trim() || String(skel.id || "Node");
      var sizeType = skel.customData && skel.customData.slSticky
        ? "stickynote" : skel.type;
      var sz = sizeNode({ type: sizeType, label: text });
      var w = Math.max(skel.width || 0, sz.w), h = Math.max(skel.height || 0, sz.h);
      if (w !== skel.width || h !== skel.height) {
        skel.x = (skel.x || 0) - (w - (skel.width || 0)) / 2;
        skel.y = (skel.y || 0) - (h - (skel.height || 0)) / 2;
        skel.width = w; skel.height = h;
        text = sz.text; // wrapped to the grown shape
      }
      skel.label = { text: text, fontSize: 20, strokeColor: "#1e1e1e",
        textAlign: "center", verticalAlign: "middle" };
      return skel;
    }
    // Re-pin a bound arrow/line endpoint onto its shape's current
    // boundary after the shape moved or grew (updateScene does not
    // recalculate bindings, so endpoints otherwise disconnect).
    function repinArrow(e, byId) {
      if (!e || (e.type !== "arrow" && e.type !== "line") || !e.points ||
          e.points.length < 2) return e;
      var pts = e.points.map(function (p) {
        return [(e.x || 0) + p[0], (e.y || 0) + p[1]]; });
      var changed = false, out = e;
      [["start", "startBinding", 0], ["end", "endBinding", pts.length - 1]]
        .forEach(function (spec) {
          var bind = e[spec[1]], ref = e[spec[0]];
          var targetId = (bind && bind.elementId) || (ref && ref.id);
          var target = targetId && byId[targetId];
          if (!target || target.isDeleted ||
              ["rectangle", "diamond", "ellipse"].indexOf(target.type) < 0) return;
          var b = boundsOfEl(target);
          var toward = pts[spec[2] === 0 ? 1 : pts.length - 2];
          var pt = boundaryPoint(target, b, toward[0], toward[1]);
          var cur = pts[spec[2]];
          var fp = fixedPointFor(b, pt);
          var curFp = (bind && bind.fixedPoint) || (ref && ref.fixedPoint);
          if (Math.hypot(pt[0] - cur[0], pt[1] - cur[1]) < 0.5 &&
              curFp && Math.abs(curFp[0] - fp[0]) < 0.01 &&
              Math.abs(curFp[1] - fp[1]) < 0.01) return;
          pts[spec[2]] = pt; changed = true;
          out = Object.assign({}, out);
          out[spec[0]] = { id: targetId, fixedPoint: fp };
          out[spec[1]] = Object.assign({}, bind || {},
            { elementId: targetId, fixedPoint: fp,
              focus: bind && bind.focus != null ? bind.focus : 0,
              gap: bind && bind.gap != null ? bind.gap : 1 });
        });
      if (!changed) return e;
      var xs = pts.map(function (p) { return p[0]; });
      var ys = pts.map(function (p) { return p[1]; });
      return touchEl(out, { x: pts[0][0], y: pts[0][1],
        width: Math.max.apply(null, xs) - Math.min.apply(null, xs),
        height: Math.max.apply(null, ys) - Math.min.apply(null, ys),
        points: pts.map(function (p) { return [p[0] - pts[0][0], p[1] - pts[0][1]]; }) });
    }
    function repinAll(els) {
      var byId = {};
      els.forEach(function (e) { if (e && e.id) byId[e.id] = e; });
      return els.map(function (e) { return repinArrow(e, byId); });
    }
    function skeletonFor(action, place, live, declaredEls) {
      var p = action.payload || {};
      if (p.skeleton) return ensureShapeLabel(
        stampTeacher(p.skeleton, context().region),
        p.label || p.text || p.id);
      var label = String(p.label || p.text || "");
      if (action.op === "annotate") {
        if (!label.trim()) label = String(p.id || "Note");
        var lines = wrapLabel(label, label.length > 160 ? 56 : 38, Infinity).lines;
        var w = Math.max(120,
          Math.max.apply(null, lines.map(function (l) { return measure(l, 20); })) + 8);
        var h = Math.max(30, lines.length * 26);
        var at = place(w, h);
        if (p.targetId && (live[p.targetId] || declaredEls[p.targetId])) {
          var tb = boundsOfEl(live[p.targetId] || declaredEls[p.targetId]);
          at = { x: tb[0], y: tb[1] + tb[3] + 28 };
        }
        return stampTeacher(applyPlacement({ id: p.id, type: "text", x: at.x, y: at.y,
          width: Math.round(w), height: h, text: lines.join("\n"),
          fontSize: 20, strokeColor: "#1e1e1e",
          customData: { slAnnotation: true } }, p), context().region);
      }
      if (action.op === "newRegion" || action.op === "group") {
        var members = (p.members || []).map(function (id) {
          return live[id] || declaredEls[id]; }).filter(Boolean);
        var bx = 56, by = 120, bw = 520, bh = 320;
        if (members.length) {
          var bs = members.map(boundsOfEl);
          bx = Math.min.apply(null, bs.map(function (b) { return b[0]; })) - 36;
          by = Math.min.apply(null, bs.map(function (b) { return b[1]; })) - 56;
          bw = Math.max.apply(null, bs.map(function (b) { return b[0] + b[2]; })) - bx + 36;
          bh = Math.max.apply(null, bs.map(function (b) { return b[1] + b[3]; })) - by + 36;
        } else { var fa = place(bw, bh); bx = fa.x; by = fa.y; }
        return stampTeacher({ id: p.id, type: "frame", x: bx, y: by,
          width: bw, height: bh, name: label || p.id,
          customData: { slMembers: (p.members || []).slice() } }, context().region);
      }
      if (action.op === "connect") {
        var fromEl = live[p.from] || declaredEls[p.from];
        var toEl = live[p.to] || declaredEls[p.to];
        var fb = boundsOfEl(fromEl), tb2 = boundsOfEl(toEl);
        var x1 = fb[0] + fb[2] / 2, y1 = fb[1] + fb[3] / 2;
        var x2 = tb2[0] + tb2[2] / 2, y2 = tb2[1] + tb2[3] / 2;
        var vx = x2 - x1, vy = y2 - y1;
        if (!vx && !vy) { vx = 80; x2 += 80; } // overlapping endpoints: nudge, never reject the draw
        var bp1 = boundaryPoint(fromEl, fb, x2, y2);
        var bp2 = boundaryPoint(toEl, tb2, x1, y1);
        x1 = bp1[0]; y1 = bp1[1]; x2 = bp2[0]; y2 = bp2[1];
        var blockers = Object.values(Object.assign({}, live, declaredEls)).filter(function (e) {
          return e.id !== p.from && e.id !== p.to && e.containerId !== p.from && e.containerId !== p.to &&
            !e.isDeleted && !isPulseEl(e) && e.type !== "frame" && e.type !== "line" && e.type !== "arrow";
        }).map(function (e) { var b = boundsOfEl(e); return { x1:b[0]-6,y1:b[1]-6,x2:b[0]+b[2]+6,y2:b[1]+b[3]+6 }; });
        function pathClear(points) {
          return !blockers.some(function (ob) { return points.slice(1).some(function (pt, i) {
            return segRect(points[i],pt,ob);
          }); });
        }
        var path = [[x1,y1]].concat(p.points || [], [[x2,y2]]);
        if(p.style==="curved" && !p.points){
          var len=Math.max(1,Math.hypot(x2-x1,y2-y1)), bend=Math.min(90,len/3);
          var mx=(x1+x2)/2,my=(y1+y2)/2;
          var curve1=[[x1,y1],[mx-(y2-y1)*bend/len,my+(x2-x1)*bend/len],[x2,y2]];
          var curve2=[[x1,y1],[mx+(y2-y1)*bend/len,my-(x2-x1)*bend/len],[x2,y2]];
          if(pathClear(curve1))path=curve1;
          else if(pathClear(curve2))path=curve2;
          // else keep the direct path: crossing is a note, not a rejection
        }
        // Custom/model path crossing existing work is non-fatal:
        // keep the requested path (postflight notes it), apply rest.
        if (!pathClear(path)) {
          path = null;
          [-1,1].some(function (side) {
            var a = fb[0] + (side < 0 ? 0 : fb[2]), b = tb2[0] + (side < 0 ? 0 : tb2[2]);
            var ay = fb[1] + fb[3]/2, by = tb2[1]+tb2[3]/2;
            if (Math.abs(ay-by)<60) return false;
            var lane = (side < 0 ? Math.min(a,b) : Math.max(a,b)) + side*96;
            var candidate = [[a,ay],[lane,ay],[lane,by],[b,by]];
            if (!pathClear(candidate)) return false;
            path = candidate; return true;
          });
          if (!path) path = [[x1,y1],[x2,y2]]; // crossing: direct route + note, whole draw stands
        }
        x1=path[0][0]; y1=path[0][1];
        var labelBox = p.label ? edgeLabelBox(p.label) : null;
        var labelAt = null, labelW = labelBox ? labelBox.lw : 8;
        var labelH = labelBox ? labelBox.lh : 28;
        if (p.label) {
          var placements = [];
          path.slice(1).forEach(function (b,i) {
            var a=path[i], mx=(a[0]+b[0])/2, my=(a[1]+b[1])/2;
            // Search the free reading lanes around this shaft, not only
            // the narrow gap between endpoint boxes. Long labels may
            // need to sit just above or below the endpoint row.
            [10, 24, 40, 60, 84, 112].forEach(function (offset) {
              placements.push([mx-labelW/2,my-labelH-offset],[mx-labelW/2,my+offset],
                [mx+offset,my-labelH/2],[mx-labelW-offset,my-labelH/2]);
            });
          });
          var shapeBlocks = blockers.concat([fb,tb2].map(function(b){return {x1:b[0],y1:b[1],x2:b[0]+b[2],y2:b[1]+b[3]};}));
          labelAt = placements.find(function(v) { return !shapeBlocks.some(function(ob) {
            return v[0]<ob.x2 && v[0]+labelW>ob.x1 && v[1]<ob.y2 && v[1]+labelH>ob.y1;
          }); });
          if (!labelAt) { var mid = path[Math.floor(path.length / 2)];
            labelAt = [mid[0] - labelW / 2, mid[1] - labelH / 2]; } // label at midpoint, non-fatal
        }
        var skels = [stampTeacher({ id: p.id || ("e_" + p.from + "_" + p.to),
          type: p.style === "line" ? "line" : "arrow",
          x: x1, y: y1, width: Math.max(...path.map(pt=>pt[0]))-Math.min(...path.map(pt=>pt[0])),
          height: Math.max(...path.map(pt=>pt[1]))-Math.min(...path.map(pt=>pt[1])),
          points: path.map(function(pt){return [pt[0]-x1,pt[1]-y1];}),
          start: { id: p.from, fixedPoint: fixedPointFor(fb, path[0]) },
          end: { id: p.to, fixedPoint: fixedPointFor(tb2, path[path.length - 1]) },
          strokeWidth: p.style==="bold"?4:2, strokeStyle: p.style === "dashed" ? "dashed" : "solid",
          roughness: 1, startArrowhead:p.style==="bidirectional"?"arrow":null,
          endArrowhead: p.style === "line" ? null : "arrow",
          roundness:p.style==="curved"?{type:2}:null,
          customData: { slRoute: "native" } }, context().region)];
        if (p.label) skels.push(stampTeacher({
          id: skels[0].id + "-label", type: "text",
          x: Math.round(labelAt[0]), y: Math.round(labelAt[1]),
          width: labelW, height: labelH,
          text: labelBox.wrapped.text, fontSize: 22, strokeColor: "#1e1e1e",
          customData: { slLabelFor: skels[0].id } }, context().region));
        return skels;
      }
      // add: shape / sticky / sketch / image placeholder, sized to
      // label by the same inscribed-fit sizer as the DSL compiler:
      // any label length fits inside its shape, never truncated.
      var type = p.type || "rectangle";
      // A shape with no label text still renders its id, never empty.
      if (!label.trim() && !/^(text|frame|sketch|line|arrow|freedraw)$/.test(type))
        label = String(p.id || "Node");
      var sizeType = type === "sticky" ? "stickynote" : realShapeType(type);
      var sized = sizeNode({ type: sizeType, label: label });
      var lines2 = sized.text.split("\n");
      var w2 = sized.w, h2 = sized.h;
      var at2 = place(w2, h2);
      var pal = PALETTE[p.kind] || PALETTE.plain;
      if (type === "text") return stampTeacher(applyPlacement({ id: p.id, type: "text",
        x: at2.x, y: at2.y, width: Math.round(w2), height: Math.round(h2),
        text: lines2.join("\n"), fontSize: 20, strokeColor: "#1e1e1e",
        customData: { slAnnotation: true } }, p), context().region);
      var skel = { id: p.id,
        type: realShapeType(type),
        x: at2.x, y: at2.y, width: Math.round(w2), height: Math.round(h2),
        backgroundColor: type === "sticky" ? PALETTE.note.bg : pal.bg,
        strokeColor: type === "sticky" ? PALETTE.note.stroke : pal.stroke,
        fillStyle: "solid", strokeWidth: 2,
        strokeStyle: type === "image" ? "dashed" : "solid", roughness: 1,
        label: { text: lines2.join("\n"), fontSize: 20, strokeColor: "#1e1e1e", textAlign: "center", verticalAlign: "middle" },
        customData: {} };
      if (p.kind) skel.customData.slKind = p.kind;
      if (skel.type !== type) skel.customData.slShapeType = type;
      if (type === "sticky") { skel.customData.slSticky = true; skel.roundness = { type: 3 }; }
      if (type === "rounded") skel.roundness = { type: 3 };
      if (type === "image") skel.customData.slPlaceholder = "image";
      if (type === "frame") { skel.name = label; delete skel.label; }
      if (type === "sketch") { skel.type = "freedraw"; skel.customData.slSketch = true;
        skel.points = [[0, h2], [w2 * 0.33, 0], [w2 * 0.66, h2 * 0.6], [w2, h2 * 0.2]];
        skel.backgroundColor = "transparent"; }
      if (["line","arrow","freedraw"].includes(skel.type)) {
        if (!label || skel.type === "freedraw") delete skel.label;
        skel.points = p.points || skel.points || [[0, 0], [p.width || w2, p.height || 0]];
        if (skel.type === "arrow") skel.endArrowhead = "arrow";
      }
      applyPlacement(skel, p);
      // Explicit placement may move a shape, never shrink it below its
      // inscribed label: grow to fit instead of spilling/emptying.
      return ensureShapeLabel(stampTeacher(skel, context().region), label);
    }
    function touchEl(e, patch) {
      // Excalidraw history diffs by versionNonce: a mutation without a
      // fresh nonce is invisible to undo (verified in the real bundle).
      return Object.assign({}, e, patch, { version: (e.version || 1) + 1,
        versionNonce: Math.floor(Math.random() * 2147483647) });
    }
    // Exact-ID upsert for update/erase: clone the live element (and its
    // bound label / standalone labels / bindings), never appendStep (it
    // concatenates and would duplicate the id).
    function upsertElements(els, actions, live) {
      var kill = {}, updates = {}, owners = {};
      context().teacherIds.forEach(function (id) { owners[id] = true; });
      var clearConfirmed = actions.some(function (a) {
        return a.op === "erase" && a.payload && a.payload.scope === "board" && opts.allowClearAll;
      });
      actions.forEach(function (a) {
        var p = a.payload || {};
        if (a.op === "erase") {
          if (p.scope === "board")
            els.forEach(function (e) { if (!e.isDeleted && !isPulseEl(e)) kill[e.id] = 1; });
          else kill[p.id] = 1;
        }
        if (a.op === "update") updates[p.id] = p;
      });
      // Dependents of an erased id go with it: bound label children,
      // standalone slLabelFor/slIndexFor/slSketchLabel, arrows bound to it
      // (their labels too), frame membership is detached, not erased.
      var changed = true;
      while (changed) {
        changed = false;
        els.forEach(function (e) {
          if (!e || e.isDeleted || kill[e.id]) return;
          var cd = e.customData || {};
          var labelDep = (e.containerId && kill[e.containerId]) ||
            (cd.slLabelFor && kill[cd.slLabelFor]) ||
            (cd.slIndexFor && kill[cd.slIndexFor]) ||
            (cd.slSketchLabel && kill[cd.slSketchLabel]);
          var arrowDep = (e.type === "arrow" || e.type === "line") &&
            ((e.startBinding && kill[e.startBinding.elementId]) ||
             (e.endBinding && kill[e.endBinding.elementId]));
          // Bound labels are part of the erased element: they always
          // go with it, else boundElements dangles (Excalidraw crash
          // reading 'boundElements' of undefined). A connector the
          // model did not draw is detached below, not erased.
          if (labelDep || (arrowDep && (clearConfirmed ||
              ownerOfEl(e, owners) === "teacher"))) {
            kill[e.id] = 1; changed = true;
          }
        });
      }
      var applied = [];
      // Label updates resize the container (centre kept) so new text
      // of any length stays inside its shape instead of spilling out.
      var resize = {};
      Object.keys(updates).forEach(function (id) {
        var p0 = updates[id], el0 = live[id];
        if (!el0 || (p0.label == null && p0.text == null)) return;
        if (!["rectangle", "diamond", "ellipse", "text"].includes(el0.type)) return;
        var newText = String(p0.label != null ? p0.label : p0.text);
        var sz0 = sizeNode({ type: el0.type, label: newText });
        resize[id] = { text: sz0.text, w: Math.max(el0.width || 0, sz0.w),
          h: Math.max(el0.height || 0, sz0.h) };
        if (p0.width != null) resize[id].w = Math.max(p0.width, sz0.w);
        if (p0.height != null) resize[id].h = Math.max(p0.height, sz0.h);
      });
      var next = els.map(function (e) {
        if (!e || e.isDeleted || isPulseEl(e)) return e;
        if (kill[e.id]) {
          applied.push(e.id);
          return touchEl(e, { isDeleted: true });
        }
        var out = e;
        var p = updates[e.id];
        var labelP = e.containerId ? updates[e.containerId] : null;
        if (p && resize[e.id] && e.type !== "text") {
          var rz = resize[e.id];
          out = touchEl(out, {
            x: p.x != null ? p.x : (e.x || 0) - (rz.w - (e.width || 0)) / 2,
            y: p.y != null ? p.y : (e.y || 0) - (rz.h - (e.height || 0)) / 2,
            width: rz.w, height: rz.h });
        }
        if (p && (p.label != null || p.text != null) && e.type === "text")
          out = touchEl(out, resize[e.id]
            ? { text: resize[e.id].text, width: resize[e.id].w, height: resize[e.id].h }
            : { text: String(p.text != null ? p.text : p.label) });
        else if (labelP && (labelP.label != null || labelP.text != null) && e.type === "text") {
          var rzc = resize[e.containerId], cont0 = live[e.containerId];
          out = touchEl(out, rzc && cont0 ? {
            text: rzc.text,
            x: (cont0.x || 0) - (rzc.w - (cont0.width || 0)) / 2 + 10,
            y: (cont0.y || 0) - (rzc.h - (cont0.height || 0)) / 2 +
               Math.max(5, (rzc.h - rzc.text.split("\n").length * 26) / 2),
            width: rzc.w - 20,
            height: rzc.text.split("\n").length * 26 }
            : { text: String(labelP.label != null ? labelP.label : labelP.text) });
        }
        else if (p && (p.label != null || p.text != null) && e.type === "frame")
          out = touchEl(out, { name: String(p.label != null ? p.label : p.text) });
        else if (p && (p.label != null || p.text != null) && e.label)
          out = touchEl(out, {
            label: Object.assign({}, e.label,
              { text: String(p.label != null ? p.label : p.text) }) });
        if (p && placementFields.concat("points").some(function (k) { return p[k] != null; })) {
          var geo = {};
          placementFields.concat("points").forEach(function (k) {
            if (resize[e.id] && (k === "width" || k === "height" || k === "x" || k === "y")) return;
            if (p[k] != null && JSON.stringify(out[k]) !== JSON.stringify(p[k])) geo[k] = p[k]; });
          if (Object.keys(geo).length) out = touchEl(out, geo);
        } else if (labelP && ["x", "y"].some(function (k) {
              return typeof labelP[k] === "number"; }) && e.type === "text" &&
            e.containerId && live[e.containerId]) {
          // bound label follows its container's move
          var cont = live[e.containerId];
          out = touchEl(out, {
            x: (e.x || 0) + ((labelP.x != null ? labelP.x : cont.x) - cont.x),
            y: (e.y || 0) + ((labelP.y != null ? labelP.y : cont.y) - cont.y) });
        }
        if (p && p.kind)
          out = Object.assign({}, out, { customData: Object.assign({},
            out.customData || {}, { slKind: p.kind, slOwner: "teacher" }) });
        // Detach bindings to erased ids; survivors keep everything else
        // (position, style, files, library, student edits) untouched.
        if (out.boundElements && out.boundElements.some(function (b) { return kill[b.id]; }))
          out = Object.assign({}, out, { boundElements:
            out.boundElements.filter(function (b) { return !kill[b.id]; }) });
        if (out.frameId && kill[out.frameId])
          out = Object.assign({}, out, { frameId: null });
        // A student-owned connector is not collateral damage when the
        // teacher erases its endpoint. Preserve its pixels and detach.
        if (out.startBinding && kill[out.startBinding.elementId])
          out = touchEl(out, { startBinding: null, start: null });
        if (out.endBinding && kill[out.endBinding.elementId])
          out = touchEl(out, { endBinding: null, end: null });
        if (out.customData && out.customData.slMembers &&
            out.customData.slMembers.some(function (id) { return kill[id]; }))
          out = Object.assign({}, out, { customData: Object.assign({},
            out.customData, { slMembers:
              out.customData.slMembers.filter(function (id) { return !kill[id]; }) }) });
        if (out !== e && applied.indexOf(e.id) < 0) applied.push(e.id);
        return out;
      });
      // A label update on a shape with no bound text child (the empty
      // box/diamond state) must create real bound text inside it;
      // setting a `label` property on a live element renders nothing.
      Object.keys(updates).forEach(function (id) {
        var p = updates[id];
        if (p.label == null && p.text == null) return;
        var idx = next.findIndex(function (e) {
          return e.id === id && !e.isDeleted; });
        if (idx < 0) return;
        var cont = next[idx];
        if (["rectangle", "diamond", "ellipse", "arrow", "line"].indexOf(cont.type) < 0) return;
        var hasBound = next.some(function (e) {
          return e.type === "text" && e.containerId === id && !e.isDeleted; });
        var rz = resize[id];
        var text = rz ? rz.text
          : String(p.label != null ? p.label : p.text);
        if (cont.label) next[idx] = cont = touchEl(cont, {
          label: Object.assign({}, cont.label, { text: text }) });
        if (hasBound || !text.trim()) return;
        var labelId = id + "-label", n = 2;
        while (next.some(function (e) { return e.id === labelId; }))
          labelId = id + "-label-" + n++;
        var lines = text.split("\n");
        var tw = Math.max(20, (cont.width || 0) - 20);
        var th = lines.length * 26;
        next.push({ id: labelId, type: "text", containerId: id,
          x: (cont.x || 0) + 10,
          y: (cont.y || 0) + Math.max(5, ((cont.height || 0) - th) / 2),
          width: tw, height: th, text: text, originalText: text,
          fontSize: 20, fontFamily: 1, lineHeight: 1.25,
          textAlign: "center", verticalAlign: "middle",
          strokeColor: "#1e1e1e", backgroundColor: "transparent",
          fillStyle: "solid", strokeWidth: 2, strokeStyle: "solid",
          roughness: 1, opacity: 100, angle: 0, groupIds: [],
          frameId: cont.frameId || null, roundness: null,
          seed: Math.floor(Math.random() * 2147483647),
          version: 1, versionNonce: Math.floor(Math.random() * 2147483647),
          isDeleted: false, boundElements: null, link: null, locked: false,
          customData: { slOwner: "teacher" } });
        var bound = (cont.boundElements || []).slice();
        bound.push({ id: labelId, type: "text" });
        next[idx] = touchEl(cont, { boundElements: bound });
        if (applied.indexOf(id) < 0) applied.push(id);
      });
      // Shapes that moved/grew above keep their arrows connected.
      next = repinAll(next);
      // Layer update (front/back) reorders the exact element only.
      actions.forEach(function (a) {
        var p = a.payload || {};
        if (a.op !== "update" || !p.layer) return;
        var idx = next.findIndex(function (e) { return e.id === p.id; });
        if (idx < 0) return;
        var el = next.splice(idx, 1)[0];
        if (p.layer === "front") next.push(el); else next.unshift(el);
        if (applied.indexOf(p.id) < 0) applied.push(p.id);
      });
      return { elements: next, appliedIds: applied, killed: Object.keys(kill) };
    }
    function postInspect(action, expect) {
      var payload = action.payload || {};
      var focus = (expect.present || []).concat(action.op === "connect" ? [payload.from, payload.to] : []);
      var obs = observe({ focusIds: focus, evidenceIds: expect.present || [], absentIds: expect.absent || [], scope: action.op === "observe" ? action.payload?.scope : "all" });
      if (!obs) return { error: nativeError("inspect_failed",
        "post-action inspection unavailable; success is not claimed",
        "observe the board and reconcile by actionId before retrying") };
      var ids = {};
      obs.elements.forEach(function (e) { ids[e.id] = e; });
      obs.relations.forEach(function (r) { ids[r.id] = r; });
      // Folded records (bound/standalone labels) are present in the raw
      // scene even though the compact observation folds them into their
      // container/relation.
      (readElements() || []).forEach(function (e) {
        if (e && e.id && !e.isDeleted && !isPulseEl(e)) ids[e.id] = e; });
      var missing = (expect.present || []).filter(function (id) { return !ids[id]; });
      var stillThere = (expect.absent || []).filter(function (id) { return !!ids[id]; });
      var p = action.payload || {};
      if (action.op === "connect") {
        var rid = p.id || ("e_" + p.from + "_" + p.to);
        // Exact action evidence is deliberately independent of the compact,
        // paged model observation. Offscreen endpoints must never make
        // a correctly bound native arrow appear missing on a large board.
        var relation = (obs.evidence && obs.evidence.relations || []).find(function (r) { return r.id === rid; }) ||
          obs.relations.find(function (r) { return r.id === rid; });
        if (!relation || relation.from !== p.from || relation.to !== p.to)
          missing.push(rid + " (exact bindings)");
        // Typed connect creates its label in the same native append. A
        // compiled skeleton may use a separate annotate action instead.
        if (!p.skeleton && p.label && (!relation || String(relation.text || "").replace(/\s+/g," ").trim() !==
          String(p.label).replace(/\s+/g," ").trim()))
          missing.push(rid + " (exact label)");
        var rawEdge=ids[rid],style=p.style||"solid";
        if(rawEdge && !p.skeleton && (
          (style==="line" && (rawEdge.type!=="line" || rawEdge.endArrowhead!=null)) ||
          (style==="bidirectional" && (rawEdge.startArrowhead!=="arrow" || rawEdge.endArrowhead!=="arrow")) ||
          (style==="bold" && rawEdge.strokeWidth!==4) ||
          (style==="dashed" && rawEdge.strokeStyle!=="dashed") ||
          (style==="curved" && (rawEdge.roundness?.type!==2 || (rawEdge.points||[]).length<3))))
          missing.push(rid+" (exact connector style)");
      }
      if (action.op === "group") (p.members || []).forEach(function (id) {
        var member = ids[id];
        if (!member || member.frameId !== p.id) missing.push(id + " (frame membership)");
      });
      function normalized(t) { return String(t == null ? "" : t).normalize("NFC").replace(/\s+/g, " ").trim(); }
      var sk = p.skeleton, item = ids[p.id];
      if (item && sk && sk.type && item.type !== sk.type) missing.push(p.id + " (exact type)");
      if (item && ["add", "annotate", "update"].indexOf(action.op) >= 0) {
        var desiredText = sk && (sk.text != null ? sk.text : sk.label && sk.label.text);
        // Sketch shapes are geometry, not labelled boxes: the element id
        // (body, ear, trunk) is not text on the board and must never be
        // verified as exact text (dog-sketch failure 2026-12-25).
        if (desiredText == null && !p.sketch && !(sk && sk.customData && sk.customData.slSketch))
          desiredText = p.text != null ? p.text : p.label;
        // Empty label renders the element id inside (never empty).
        if (desiredText != null && !String(desiredText).trim() &&
            ["rectangle", "diamond", "ellipse", "text"].indexOf(item.type) >= 0)
          desiredText = p.id;
        if (desiredText != null) {
          var bound = (readElements() || []).find(function (e) { return !e.isDeleted && e.containerId === item.id && e.type === "text"; });
          var actualText = bound ? bound.text : item.type === "frame" ? item.name :
            item.text != null ? item.text : item.label && item.label.text;
          var na = normalized(actualText), nd = normalized(desiredText);
          // Element is present: wrapped, ellipsized, or id-labelled
          // text is partial success, never a whole-draw failure
          // (missing lv5dec2 (exact text), 2026-12-26).
          var textOk = na === nd || nd === p.id ||
            (na && nd.indexOf(na.replace(/\u2026$/, "")) === 0) ||
            (nd && na.indexOf(nd.replace(/\u2026$/, "")) === 0);
          if (!textOk) missing.push(p.id + " (exact text)");
        }
        if (!sk) placementFields.forEach(function (k) {
          if (p[k] == null) return;
          var matches = ["width", "height"].includes(k) ?
            Number.isFinite(item[k]) && item[k] >= p[k] - 4 // grown to fit text
            : ["x", "y"].includes(k) ?
            Number.isFinite(item[k]) && Math.abs(item[k] - p[k]) <= Math.max(4, (item.width || 0)) : item[k] === p[k];
          if (!matches) missing.push(p.id + " (" + k + ")");
        });
        if (p.points && (!Array.isArray(item.points) || item.points.length !== p.points.length ||
          p.points.some(function (pt, i) { return !Array.isArray(item.points[i]) || pt.some(function (n, j) { return Math.abs(n - item.points[i][j]) > 4; }); }))) missing.push(p.id + " (path)");
        if (p.kind && item.customData?.slKind !== p.kind) missing.push(p.id + " (kind)");
        if (p.layer) {
          var ordered = readElements().filter(function (el) { return !el.isDeleted && !isPulseEl(el); });
          if (ordered[p.layer === "front" ? ordered.length - 1 : 0]?.id !== item.id) missing.push(p.id + " (layer)");
        }
      }
      if (missing.length || stillThere.length)
        return { observation: obs, error: nativeError("inspect_failed",
          "post-action scene does not match the action: " +
          (missing.length ? "missing " + missing.join(", ") + " " : "") +
          (stillThere.length ? "still present " + stillThere.join(", ") : ""),
          "observe the actual board and repair only the failed part; " +
          "do not rerun committed actions") };
      return { observation: obs };
    }
    // N6 deterministic postflight correction: overlap -> move the
    // teacher element into a free region below the other element;
    // label overflow -> grow the teacher box/text; frame title ->
    // widen the frame. Student/library work is never moved/resized.
    // Bounded rounds, re-observed each round; what cannot be corrected
    // (e.g. truncated text) stays a typed geometry failure.
    function correctGeometry(focusIds) {
      var corrected = [];
      if (!adapter.updateScene) return { issues: [], corrected: corrected };
      for (var round = 0; round < 8; round++) {
        var els = readElements();
        if (!els) break;
        var v = verifySceneGeometry(els, { focusIds: focusIds,
          teacherIds: context().teacherIds });
        if (v.ok) return { issues: [], corrected: corrected };
        var live = {}, teacherIds = {};
        context().teacherIds.forEach(function (id) { teacherIds[id] = 1; });
        els.forEach(function (e) {
          if (e && e.id && !e.isDeleted && !isPulseEl(e)) live[e.id] = e; });
        var isTeacher = function (id) {
          return live[id] && ownerOfEl(live[id], teacherIds) === "teacher"; };
        var acted = false;
        var next = els.slice();
        function patch(id, geo, why) {
          var idx = next.findIndex(function (e) { return e.id === id; });
          if (idx < 0) return;
          var before = next[idx];
          next[idx] = touchEl(before, geo);
          // Bound label follows a container move and re-centres inside
          // a grown container (text stays inscribed, never stranded
          // against a slanted/curved face).
          var contNow = next[idx];
          next = next.map(function (e) {
            if (e.type !== "text" || e.containerId !== id) return e;
            if (geo.width != null || geo.height != null) {
              var tw = Math.min(e.width || 0, Math.max(20, (contNow.width || 0) - 20));
              return touchEl(e, {
                x: (contNow.x || 0) + ((contNow.width || 0) - tw) / 2,
                y: (contNow.y || 0) +
                  Math.max(5, ((contNow.height || 0) - (e.height || 0)) / 2),
                width: tw });
            }
            if (geo.x != null || geo.y != null)
              return touchEl(e, {
                x: (e.x || 0) + ((geo.x != null ? geo.x : before.x) - before.x),
                y: (e.y || 0) + ((geo.y != null ? geo.y : before.y) - before.y) });
            return e;
          });
          // Arrows bound to the moved/grown shape re-pin to its boundary.
          next = repinAll(next);
          corrected.push(why + ": " + id);
          acted = true;
        }
        for (var ii = 0; ii < v.issues.length && !acted; ii++) {
          var issue = v.issues[ii];
          if (issue.code === "geometry_overlap") {
            var moveId = isTeacher(issue.id) && focusIds.indexOf(issue.id) >= 0
              ? issue.id
              : isTeacher(issue.other) && focusIds.indexOf(issue.other) >= 0
                ? issue.other
                : null; // never move a previous concept to repair a new element
            if (!moveId) continue;
            var otherId = moveId === issue.id ? issue.other : issue.id;
            var ob = boundsOfEl(live[otherId]);
            patch(moveId, { y: ob[1] + ob[3] + 28 },
              "geometry corrected (moved below " + otherId + ")");
          } else if (issue.code === "label_overflow" && isTeacher(issue.id)) {
            var el = live[issue.id];
            var bound = els.filter(function (e) {
              return e.type === "text" && e.containerId === el.id; })[0];
            var text = (bound && bound.text) ||
              (el.label && el.label.text) || el.text || "";
            var fs = (bound && bound.fontSize) ||
              (el.label && el.label.fontSize) || el.fontSize || 20;
            var lines = String(text).split("\n");
            var needW = Math.max.apply(null, lines.map(function (l) {
              return measure(l, fs); }));
            var nativeText = bound || (el.type === "text" ? el : null);
            var nativeLineHeight = nativeText && Number(nativeText.lineHeight);
            if (nativeLineHeight > 0 && nativeText.width > 0) needW = nativeText.width;
            var needH = lines.length * (nativeLineHeight > 0 ? fs * nativeLineHeight : fs + 6);
            var growW = el.type === "diamond" ? needW / 0.62
              : el.type === "ellipse" ? needW / 0.72
              : el.type === "text" ? needW + 8 : needW + 40;
            var growH = el.type === "diamond" ? needH / 0.62
              : el.type === "ellipse" ? needH / 0.72
              : el.type === "text" ? needH + 8 : needH + 38;
            var geometry = { width: Math.ceil(Math.max(el.width || 0, growW)) };
            if (el.type !== "text") geometry.height = Math.ceil(Math.max(el.height || 0, growH));
            patch(el.id, geometry,
              "geometry corrected (grew to fit label)");
          } else if (issue.code === "disconnected_arrow" &&
                     isTeacher(issue.id)) {
            var repinned = repinAll(next);
            if (JSON.stringify(repinned) !== JSON.stringify(next)) {
              next = repinned;
              corrected.push("geometry corrected (re-pinned arrow): " + issue.id);
              acted = true;
            }
          } else if (issue.code === "empty_label" && isTeacher(issue.id)) {
            // Skeleton label survived conversion but no bound text was
            // created: materialise it inside the shape.
            var emptyEl = live[issue.id];
            var labelText = emptyEl && emptyEl.label && emptyEl.label.text;
            if (labelText && String(labelText).trim()) {
              var up = upsertElements(next,
                [{ op: "update", payload: { id: issue.id, label: labelText } }],
                live);
              next = up.elements;
              corrected.push("geometry corrected (bound label created): " + issue.id);
              acted = true;
            }
          } else if (issue.code === "frame_title_clipped" &&
                     isTeacher(issue.id)) {
            var fr = live[issue.id];
            patch(fr.id, { width: Math.ceil(Math.max(fr.width || 0,
              frameTitleW(fr.name) + 8)) },
              "geometry corrected (widened frame for title)");
          }
        }
        if (!acted) return { issues: v.issues, corrected: corrected };
        adapter.updateScene({ elements: next, captureUpdate: "NEVER" }); // same undo step as the batch it corrects
      }
      var els2 = readElements();
      return { issues: els2 ? verifySceneGeometry(els2,
        { focusIds: focusIds, teacherIds: context().teacherIds }).issues : [],
        corrected: corrected };
    }
    function executeActions(actions) {
      actions = Array.isArray(actions) ? actions : [];
      var els = readElements();
      if (!els) {
        var noObs = nativeError("inspect_failed",
          "board scene is not readable; nothing was changed",
          "wait for the board to mount, observe, then retry");
        return actions.map(function (a) { return result(a, false, null, [], noObs); });
      }
      // Idempotent replay: a committed actionId returns its result with a
      // fresh observation and mutates nothing.
      var results = {}, pending = [];
      actions.forEach(function (a) {
        if (a && a.actionId && journal[a.actionId]) {
          var dup = cloneJson(journal[a.actionId]);
          dup.duplicate = true;
          dup.observation = observe();
          dup.revision = dup.observation ? dup.observation.revision : dup.revision;
          results[a.actionId] = dup;
        } else pending.push(a);
      });
      if (!pending.length)
        return actions.map(function (a) { return results[a.actionId]; });
      // Auto-rename duplicate ids (existing incl. deleted, or in-batch),
      // remap batch refs AND skeletons, never partial-reject. The
      // skeleton must be renamed too: appending a skeleton whose id
      // already exists merges into the old element (content vanishes).
      // Erase/update always keep targeting the existing id exactly.
      (function(){ var liveIds={}; els.forEach(function(e){if(e&&e.id&&!isPulseEl(e))liveIds[e.id]=1;});
        var ren={}, declaredOnce={};
        function fresh(base){ for(var n=2;;n++){ var c=base+"-"+n;
          if(!liveIds[c]&&!declaredOnce[c]&&!liveIds[c+"-t"])return c; } }
        pending.forEach(function(a){ var p=a.payload||{};
          if(["add","annotate","group","newRegion","connect"].indexOf(a.op)>=0){
            var cur=p.id||(a.op==="connect"?"e_"+p.from+"_"+p.to:null);
            if(cur&&(liveIds[cur]||declaredOnce[cur]||(p.label&&liveIds[cur+"-t"]))){
              var nf=fresh(cur);
              if(liveIds[cur]&&!ren[cur])ren[cur]=nf;
              p.id=nf; cur=nf;
            }
            if(cur){declaredOnce[cur]=1;liveIds[cur]=1;}
          }
        });
        pending.forEach(function(a){ var p=a.payload||{};
          ["from","to","targetId"].forEach(function(k){if(ren[p[k]])p[k]=ren[p[k]];});
          if(p.members)p.members=p.members.map(function(id){return ren[id]||id;});
          if(p.ids)p.ids=p.ids.map(function(id){return ren[id]||id;});
          if(["focus","highlight","pan"].indexOf(a.op)>=0&&ren[p.id])p.id=ren[p.id];
          var sk=p.skeleton;
          if(sk){
            if(p.id&&["add","annotate","group","newRegion","connect"].indexOf(a.op)>=0)sk.id=p.id;
            if(sk.start&&ren[sk.start.id])sk.start.id=ren[sk.start.id];
            if(sk.end&&ren[sk.end.id])sk.end.id=ren[sk.end.id];
            if(sk.frameId&&ren[sk.frameId])sk.frameId=ren[sk.frameId];
            if(sk.containerId&&ren[sk.containerId])sk.containerId=ren[sk.containerId];
            var cd=sk.customData;
            if(cd){ ["slLabelFor","slIndexFor","slSketchLabel"].forEach(function(k){
                if(cd[k]&&ren[cd[k]])cd[k]=ren[cd[k]]; });
              ["slMembers","slExplicitMembers"].forEach(function(k){
                if(Array.isArray(cd[k]))cd[k]=cd[k].map(function(id){return ren[id]||id;}); }); }
          }
        });
      })();
      // Atomic validation of the whole batch against the actual scene.
      var declared = Object.create(null), seenAction = Object.create(null), batchError = null;
      pending.forEach(function (a) {
        if (a && ["add", "annotate", "group", "newRegion", "connect"].indexOf(a.op) >= 0 &&
            a.payload && a.payload.id) {
          if (declared[a.payload.id] && !batchError)
            batchError = nativeError("duplicate_id",
              "id " + a.payload.id + " declared twice in one batch",
              "declare each id once", a.payload.id);
          declared[a.payload.id] = 1;
        }
        if (a && a.actionId) {
          if (seenAction[a.actionId] && !batchError)
            batchError = nativeError("duplicate_action",
              "actionId " + a.actionId + " used twice in one batch",
              "each action runs at most once", a.actionId);
          seenAction[a.actionId] = 1;
        }
      });
      var ownErrors = {};
      if (!batchError) {
        for (var vi = 0; vi < pending.length; vi++) {
          var v = validate(pending[vi], els, declared);
          if (v.error) { ownErrors[pending[vi].actionId] = v.error;
            if (!batchError) batchError = v.error; }
        }
      }
      if (batchError) {
        var obs0 = observe();
        // Per-id errors: each failing action reports ITS OWN id/error
        // (log bug: every erase reported the same first id). Actions
        // that were fine say they were blocked by the batch, naming
        // the blockers, with their own target id.
        var blockers = Object.keys(ownErrors).map(function (k) {
          return ownErrors[k].id || k; });
        pending.forEach(function (a) {
          var own = ownErrors[a.actionId];
          var err = own || nativeError("batch_blocked",
            "not applied: batch blocked by " + (blockers.join(", ") || batchError.message) +
            " (" + batchError.message + ")",
            "fix the blocked id(s) and resend; this action itself was valid",
            (a.payload && (a.payload.id || a.payload.scope)) || a.actionId);
          results[a.actionId] = result(a, false, obs0, [], err); });
        return actions.map(function (a) { return results[a.actionId]; });
      }
      var live = {}, teacherIds = {};
      context().teacherIds.forEach(function (id) { teacherIds[id] = 1; });
      els.forEach(function (e) {
        if (e && e.id && !e.isDeleted && !isPulseEl(e)) live[e.id] = e; });
      var warnings = [], killedIds = [], beforeRevision = sceneRevision(els, adapter.getFiles?.());
      try {
        // Phase 1: exact-ID update/erase upsert (one undoable transaction).
        var upserts = pending.filter(function (a) {
          return a.op === "update" || a.op === "erase"; });
        if (upserts.length) {
          if (!adapter.updateScene) throw new Error("updateScene unavailable");
          var up = upsertElements(els, upserts, live);
          killedIds = up.killed;
          adapter.updateScene({ elements: up.elements, captureUpdate: "IMMEDIATELY" });
          els = readElements() || els;
          live = {};
          els.forEach(function (e) {
            if (e && e.id && !e.isDeleted && !isPulseEl(e)) live[e.id] = e; });
        }
        // Phase 2: semantic adds/connects/annotations/regions in ONE
        // append (one undo step), geometry from the actual scene.
        var adds = pending.filter(function (a) {
          return ["add", "connect", "annotate", "group", "newRegion"].indexOf(a.op) >= 0; });
        var declaredEls = {};
        if (adds.length) {
          if (!adapter.appendSkeletons) throw new Error("appendSkeletons unavailable");
          var place = placer(els);
          var skels = [];
          adds.forEach(function (a) {
            var made = skeletonFor(a, place, live, declaredEls);
            (Array.isArray(made) ? made : [made]).forEach(function (sk) {
              if (opts.deferAck) sk.customData = Object.assign({}, sk.customData || {},
                { slTurnId: a.turnId, slActionId: a.actionId });
              skels.push(sk); declaredEls[sk.id] = sk; });
          });
          adapter.appendSkeletons(skels, { capture: "immediately" });
          els = readElements() || els;
        }
        // Phase 3: group membership (frameId + groupIds) for grouped ids
        // that now exist, incl. members added in this same batch.
        var groups = pending.filter(function (a) { return a.op === "group"; });
        if (groups.length && adapter.updateScene) {
          var memberFrame = {};
          groups.forEach(function (a) {
            (a.payload.members || []).forEach(function (id) {
              memberFrame[id] = a.payload.id; }); });
          adapter.updateScene({ captureUpdate: "IMMEDIATELY",
            elements: els.map(function (e) {
              if (!memberFrame[e.id] || e.isDeleted) return e;
              var gids = (e.groupIds || []).slice();
              if (gids.indexOf(memberFrame[e.id]) < 0) gids.push(memberFrame[e.id]);
              return touchEl(e, { frameId: memberFrame[e.id], groupIds: gids });
            }) });
          els = readElements() || els;
        }
        // Phase 4: transient highlight/focus/pan on actual live ids only
        // (never a stale skeleton), no undo capture, camera preserved
        // unless the op itself moves it.
        pending.forEach(function (a) {
          var p = a.payload || {};
          if (a.op === "highlight") {
            var target = (readElements() || []).filter(function (e) {
              return e.id === p.id && !e.isDeleted && !isPulseEl(e); })[0];
            if (!target) throw nativeError("unknown_id",
              "highlight target " + p.id + " is not on the board",
              "observe and highlight an exact live id", p.id);
            if (adapter.highlight) adapter.highlight(p.id, p.kind || "highlight");
            else if (adapter.updateScene)
              adapter.updateScene({ captureUpdate: "NEVER",
                appState: { selectedElementIds: { [p.id]: true } } });
          } else if (a.op === "focus") {
            if (adapter.focus) adapter.focus(p.ids||[p.id]);
            else if (adapter.pan && p.id) adapter.pan({ id: p.id });
            else throw nativeError("tool_unavailable","Group focus needs a native focus adapter");
          } else if (a.op === "pan") {
            if (adapter.pan) adapter.pan(p);
            else if (adapter.focus && p.id) adapter.focus([p.id]);
            else if (adapter.updateScene && p.x != null && p.y != null)
              adapter.updateScene({ captureUpdate: "NEVER",
                appState: { scrollX: p.x, scrollY: p.y } });
          }
        });
      } catch (err) {
        var obsE = observe();
        var typed = err && err.code ? err : nativeError("action_failed",
          String((err && err.message) || err || "board action failed"),
          "observe the actual board; repair only what did not land, " +
          "never rerun a committed actionId");
        pending.forEach(function (a) {
          var perId = Object.assign({}, typed,
            { id: typed.id && pending.length === 1 ? typed.id
                : (a.payload && (a.payload.id || a.payload.scope)) || a.actionId });
          results[a.actionId] = result(a, false, obsE, [], perId, warnings); });
        return actions.map(function (a) { return results[a.actionId]; });
      }
      // N6 postflight: actual-scene geometry for what just landed.
      // Deterministic correction first (move/grow teacher elements,
      // re-observe); uncorrectable geometry is a typed failure for the
      // involved action only -- the rest of the valid batch stands.
      var geoIssues = [];
      var mutating = pending.some(function (a) {
        return ["add", "annotate", "connect", "update", "group",
          "newRegion"].indexOf(a.op) >= 0; });
      if (mutating) {
        var focusIds = [];
        pending.forEach(function (a) {
          var p0 = a.payload || {};
          var fid = p0.id || (p0.skeleton && p0.skeleton.id);
          if (fid && focusIds.indexOf(fid) < 0) focusIds.push(fid);
        });
        var exact = pending.some(function (a) { return !a.payload?.skeleton && placementFields.some(function (k) {
          return a.payload?.[k] != null;
        }); });
        var geo = exact ? { issues: verifySceneGeometry(readElements(), { focusIds: focusIds, teacherIds: context().teacherIds }).issues,
          corrected: [] } : correctGeometry(focusIds);
        geoIssues = geo.issues;
        geo.corrected.forEach(function (c) { warnings.push(c); });
      }
      // Post-inspect every action against the rendered scene.
      pending.forEach(function (a) {
        var p = a.payload || {}, expect = { present: [], absent: [] };
        if (["add", "annotate", "group", "newRegion"].indexOf(a.op) >= 0)
          expect.present.push(p.id);
        if (a.op === "connect") expect.present.push(p.id || ("e_" + p.from + "_" + p.to));
        if (["update", "highlight"].indexOf(a.op) >= 0) expect.present.push(p.id);
        if(a.op==="focus") expect.present=expect.present.concat(p.ids||[p.id]);
        if (a.op === "pan" && p.id) expect.present.push(p.id);
        if (a.op === "erase" && p.scope !== "board") expect.absent.push(p.id);
        if (a.op === "erase" && p.scope === "board")
          expect.absent = killedIds.slice();
        var insp = postInspect(a, expect);
        if (!insp.error && a.op === "update" && insp.observation.revision === beforeRevision)
          insp.error = nativeError("no_effect", "The requested properties already match the scene.");
        geoIssues.filter(function (g) {
          return (g.code === "geometry_edge_overlap" || g.code === "geometry_label_overlap") &&
            (g.id === p.id || g.other === p.id);
        }).forEach(function (g) {
          var note = "note: " + g.message + " (kept; crossing is non-fatal)";
          if (warnings.indexOf(note) < 0) warnings.push(note); });
        var myGeo = geoIssues.filter(function (g) {
          return g.code !== "geometry_edge_overlap" && g.code !== "geometry_label_overlap" &&
            (g.id === p.id || g.other === p.id); });
        if (!insp.error && myGeo.length)
          insp = { observation: insp.observation,
            error: nativeError("geometry_postflight",
              myGeo.map(function (g) { return g.message; }).join("; "),
              myGeo.map(function (g) { return g.fix; }).join("; ") +
              "; repair only this element with an update op, do not redraw the lesson",
              p.id) };
        if (opts.deferAck && (!insp.error || insp.error.code === "inspect_failed")) {
          pendingInspection[a.actionId] = { action: a, expect: expect, warnings: warnings.slice(),
            applied: a.op === "erase" ? (p.scope === "board" ? killedIds.slice() : [p.id]) : expect.present.slice(), stableRevision: null };
          results[a.actionId] = result(a, false, insp.observation, [], nativeError("inspect_failed",
            "Awaiting native scene settlement", "Observe the same actionId without resubmitting"), warnings);
          return;
        }
        if (insp.error) {
          if (insp.error.code === "inspect_failed" && ["add", "annotate", "connect", "group", "newRegion"].indexOf(a.op) >= 0)
            pendingInspection[a.actionId] = { action: a, expect: expect, warnings: warnings.slice() };
          results[a.actionId] = result(a, false, insp.observation, [], insp.error, warnings);
          return;
        }
        var applied = expect.present.slice();
        if (a.op === "erase") applied = p.scope === "board" ? killedIds.slice() : [p.id];
        results[a.actionId] = record(
          result(a, true, insp.observation, applied, null, warnings), a.op);
      });
      return actions.map(function (a) { return results[a.actionId]; });
    }
    return {
      observe: observe,
      revision: function () {
        var els = readElements(); return els ? sceneRevision(els, adapter.getFiles?.()) : null; },
      previewAction: function (action) {
        var els = readElements() || [], live = {};
        els.forEach(function (e) { if (!e.isDeleted && !isPulseEl(e)) live[e.id] = e; });
        if (["add", "connect", "annotate", "group", "newRegion"].indexOf(action.op) < 0) return null;
        try {
          var made = skeletonFor(action, placer(els), live, {});
          return Array.isArray(made) ? made[0] : made;
        } catch (e) { return null; }
      },
      execute: function (action) {
        if (pendingInspection[action.actionId]) return this.confirmAction(action.actionId);
        return executeActions([action])[0];
      },
      // Native rendering may acknowledge an append on a later frame. Never
      // replay an already-submitted mutation to make an inspection pass.
      confirmAction: function (actionId) {
        if (journal[actionId]) return journal[actionId];
        var pending = pendingInspection[actionId];
        if (!pending) return null;
        var a = pending.action, p = a.payload || {};
        var insp = postInspect(a, pending.expect);
        if (insp.error) return result(a, false, insp.observation, [], insp.error, pending.warnings);
        var geoAll = verifySceneGeometry(readElements() || [], { focusIds: pending.expect.present });
        var geo = { ok: !geoAll.issues.some(function (g) {
            return g.code !== "geometry_edge_overlap" && g.code !== "geometry_label_overlap"; }),
          issues: geoAll.issues.filter(function (g) {
            return g.code !== "geometry_edge_overlap" && g.code !== "geometry_label_overlap"; }) };
        if (!geo.ok) return result(a, false, insp.observation, [], nativeError("geometry_postflight",
          geo.issues.map(function (g) { return g.message; }).join("; "), "repair only this exact element", p.id), pending.warnings);
        if (opts.deferAck && pending.stableRevision !== insp.observation.revision) {
          pending.stableRevision = insp.observation.revision;
          return result(a, false, insp.observation, [], nativeError("inspect_failed",
            "Awaiting one stable scene observation", "Poll the same actionId"), pending.warnings);
        }
        delete pendingInspection[actionId];
        return record(result(a, true, insp.observation, pending.applied || pending.expect.present, null, pending.warnings), a.op);
      },
      executeDecision: function (decision) {
        var acts = (decision && decision.actions) || [];
        var rs = executeActions(acts);
        return { ok: rs.every(function (r) { return r.ok; }), results: rs,
          warnings: rs.reduce(function (acc, r) { return acc.concat(r.warnings || []); }, []),
          appliedIds: rs.reduce(function (acc, r) { return acc.concat(r.appliedIds || []); }, []),
          observation: rs.length ? rs[rs.length - 1].observation : observe() };
      },
      // Ordinary follow-up: patch the persistent scene with a compiled
      // batch. A skeleton the DSL explicitly declares (id[Label],
      // shape/text/frame/sketch/title, arrows and their labels) is a
      // NEW element: when its id already exists on the board it is
      // auto-renamed (client -> client-2) and every internal reference
      // (arrow endpoints, labels, frame members, group ids) is remapped,
      // so a new diagram reusing client/server/db never merges into or
      // erases the previous one. Only a bare endpoint id (browser ->
      // https) references the live element, and explicit erase/zoom/
      // laser/highlight actions keep targeting the existing id (a
      // highlight/zoom naming an id declared in the same batch points
      // at the new copy). New skeletons are translated into a free
      // A4-style region anchored at the visible top-left, mixed-endpoint
      // arrows are re-routed between actual centres, step actions map
      // to typed ops. No mergeDSL, no remount, previous concepts and
      // student work stay exactly in place.
      // N5: planCompiled is the choose/validate half of applyCompiled:
      // the exact typed native actions (skeletons included) a compiled
      // batch would execute against the ACTUAL scene, without mutating
      // it. The agent loop validates this decision, then executes it
      // through executeDecision and inspects the rendered result.
      planCompiled: function (compiled, applyOpts) {
        applyOpts = applyOpts || {};
        var els = readElements();
        if (!els) return { ok: false, actions: [], results: [], observation: null,
          error: nativeError("inspect_failed", "board scene is not readable",
            "wait for the board to mount, observe, then retry") };
        var turnId = applyOpts.turnId || "turn-1";
        var revision = sceneRevision(els, adapter.getFiles?.());
        var live = {};
        els.forEach(function (e) {
          if (e && e.id && !e.isDeleted && !isPulseEl(e)) live[e.id] = e; });
        // ---- duplicate-id namespace: rename colliding declarations ----
        var rawAll = (compiled && compiled.all) || [];
        var hasDeclared = !!(compiled && Array.isArray(compiled.declaredIds));
        var declared = {};
        ((compiled && compiled.declaredIds) || []).forEach(function (id) { declared[id] = 1; });
        var existing = {}, liveGroupIds = {};
        els.forEach(function (e) {
          if (!e || isPulseEl(e)) return;
          if (e.id) existing[e.id] = 1; // deleted ids count: reusing one resurrects/merges
          (e.groupIds || []).forEach(function (g) { liveGroupIds[g] = 1; });
        });
        function subParent(sk) {
          var cd = sk.customData || {};
          return cd.slLabelFor || cd.slIndexFor || cd.slSketchLabel || null;
        }
        var creation = rawAll.map(function (sk) {
          if (sk.customData && sk.customData.slTitle) return true;
          if (subParent(sk)) return true;
          if (sk.type === "arrow" || sk.type === "line") return true;
          if (!hasDeclared) return true;
          if (declared[sk.id]) return true;
          return !live[sk.id]; // bare missing auto-creates; bare live references
        });
        // ---- duplicate guard: a redraw/retry of a diagram already on
        // the board must reuse it, not append a renamed copy (the
        // 722-element duplicate pile-up). Signature = type + label;
        // arrows = endpoint labels + label. Only when most of the
        // batch already exists is it a redraw; a new diagram reusing
        // a few labels (client/server) still gets fresh copies below.
        function normSig(t){return String(t||"").toLowerCase().replace(/\s+/g," ").trim();}
        function labelMapOf(list){var m={};list.forEach(function(e){
          if(!e)return;var cd=e.customData||{};
          if(e.type==="text"&&(cd.slLabelFor||e.containerId))
            m[cd.slLabelFor||e.containerId]=e.text||"";
          else if(e.label&&e.label.text)m[e.id]=e.label.text;
          else if(e.type==="text"&&e.text)m[e.id]=e.text;});return m;}
        var liveLabels=labelMapOf(els);
        function sigOf(e,labels){
          if(!e||e.type==="freedraw"||e.type==="image")return null;
          var cd=e.customData||{};
          if(cd.slLabelFor||cd.slIndexFor)return null;
          var lab=normSig((e.label&&e.label.text)||labels[e.id]||e.text||"");
          if(e.type==="arrow"||e.type==="line"){
            var f=e.start&&e.start.id,t=e.end&&e.end.id;
            if(!f||!t)return null;
            return e.type+"|"+normSig(labels[f]||f)+"->"+normSig(labels[t]||t)+"|"+lab;}
          if(!lab)return null;
          return e.type+"|"+lab;}
        var liveBySig={};
        els.forEach(function(e){ if(!e||e.isDeleted||isPulseEl(e))return;
          var sg=sigOf(e,liveLabels); if(sg&&!liveBySig[sg])liveBySig[sg]=e.id; });
        var batchLabels=labelMapOf(rawAll);
        var primaries=rawAll.filter(function(sk,i){return creation[i]&&!subParent(sk);});
        var matched=primaries.filter(function(sk){var sg=sigOf(sk,batchLabels);return sg&&liveBySig[sg];});
        var isRedraw=primaries.length>0&&matched.length>0&&
          (primaries.length===1||matched.length/primaries.length>=0.6);
        var dedupedIds={};
        if(isRedraw) matched.forEach(function(sk){
          dedupedIds[sk.id]=liveBySig[sigOf(sk,batchLabels)]; });
        var batchIds = {}, batchGroupIds = {};
        rawAll.forEach(function (sk) {
          batchIds[sk.id] = 1;
          (sk.groupIds || []).forEach(function (g) { batchGroupIds[g] = 1; });
        });
        var used = Object.assign({}, existing), rename = {};
        function freshId(base) {
          for (var n = 2; ; n++) {
            var c = base + "-" + n;
            if (!used[c] && !batchIds[c] && !used[c + "-t"]) return c;
          }
        }
        var newIds = rawAll.map(function () { return null; });
        rawAll.forEach(function (sk, i) { // primary ids first
          if (!creation[i] || subParent(sk)) return;
          if (dedupedIds[sk.id]) { // redraw: reuse existing, add nothing
            creation[i] = false; newIds[i] = dedupedIds[sk.id];
            rename[sk.id] = dedupedIds[sk.id]; return; }
          var id = sk.id;
          if (used[id] || (sk.label && used[id + "-t"])) {
            id = freshId(sk.id);
            if (existing[sk.id] && !rename[sk.id]) rename[sk.id] = id;
          }
          used[id] = 1; newIds[i] = id;
        });
        rawAll.forEach(function (sk, i) { // label/index sub-elements follow their parent
          if (creation[i] && subParent(sk) && dedupedIds[subParent(sk)]) {
            creation[i] = false; newIds[i] = sk.id; return; }
          if (!creation[i]) { newIds[i] = newIds[i] || sk.id; return; }
          if (newIds[i]) return;
          var parent = subParent(sk), id = sk.id;
          if (parent && rename[parent] && id.indexOf(parent) === 0)
            id = rename[parent] + id.slice(parent.length);
          if (used[id] || (id !== sk.id && batchIds[id])) id = freshId(id);
          used[id] = 1; newIds[i] = id;
        });
        var groupRename = {};
        Object.keys(batchGroupIds).forEach(function (g) {
          if (!liveGroupIds[g]) return;
          for (var n = 2; ; n++) {
            var c = g + "-" + n;
            if (!liveGroupIds[c] && !batchGroupIds[c]) { groupRename[g] = c; break; }
          }
        });
        function rid(id) { return rename[id] || id; }
        var all = rawAll.map(function (sk, i) {
          var c = cloneJson(sk);
          c.id = newIds[i];
          if (c.start && c.start.id) c.start.id = rid(c.start.id);
          if (c.end && c.end.id) c.end.id = rid(c.end.id);
          if (c.frameId) c.frameId = rid(c.frameId);
          if (c.containerId) c.containerId = rid(c.containerId);
          if (Array.isArray(c.groupIds))
            c.groupIds = c.groupIds.map(function (g) { return groupRename[g] || g; });
          if (Array.isArray(c.boundElements))
            c.boundElements = c.boundElements.map(function (b) {
              return b && rename[b.id] ? Object.assign({}, b, { id: rename[b.id] }) : b; });
          var cd = c.customData;
          if (cd) {
            ["slLabelFor", "slIndexFor", "slSketchLabel"].forEach(function (k) {
              if (cd[k]) cd[k] = rid(cd[k]); });
            ["slMembers", "slExplicitMembers"].forEach(function (k) {
              if (Array.isArray(cd[k])) cd[k] = cd[k].map(rid); });
          }
          return c;
        });
        var bySkel = {};
        all.forEach(function (sk) { if (!bySkel[sk.id]) bySkel[sk.id] = sk; });
        var newSkels = all.filter(function (sk, i) { return creation[i]; });
        // A4 page: title top-left, diagram below it, notes below the
        // diagram (compiler order). Align the title with the content's
        // left edge, one readable gap above it, wherever the page lands.
        var nonTitleNew = newSkels.filter(function (sk) {
          return !(sk.customData && sk.customData.slTitle); });
        if (nonTitleNew.length) {
          var ntb = nonTitleNew.map(boundsOfEl);
          var ntMinX = Math.min.apply(null, ntb.map(function (b) { return b[0]; }));
          var ntMinY = Math.min.apply(null, ntb.map(function (b) { return b[1]; }));
          all.forEach(function (sk) {
            if (sk.customData && sk.customData.slTitle) {
              sk.x = ntMinX; sk.y = ntMinY - (sk.height || 34) - 18;
            }
          });
        }
        var dx = 0, dy = 0, pageScale = 1, placedPage = 0;
        var placeable = newSkels.slice();
        // New concept lands below prior TEACHER regions; a student
        // element far away must not drag the lesson with it (N5).
        var teacherIds0 = {};
        context().teacherIds.forEach(function (id) { teacherIds0[id] = 1; });
        // Elements this very batch erases (clear/reset/erase) are not
        // obstacles: a clear+redraw lands at the anchored visible area,
        // not stepped below the work it just removed.
        var erasedHere = {};
        ((compiled && compiled.steps) || []).forEach(function (st) {
          (st.actions || []).forEach(function (a) {
            if (a.type === "clear") els.forEach(function (e) {
              if (e && e.id && !e.isDeleted && !isPulseEl(e) &&
                  (!applyOpts.clearTeacherOnly || teacherIds0[e.id] ||
                   (e.customData && e.customData.slOwner === "teacher")))
                erasedHere[e.id] = 1; });
            else if (a.type === "erase")
              (a.ids || []).forEach(function (id) { erasedHere[id] = 1; });
          }); });
        var boundEls = els.filter(function (e) {
          return !e.isDeleted && !isPulseEl(e) && e.type !== "frame" &&
            !erasedHere[e.id] && ownerOfEl(e, teacherIds0) === "teacher"; });
        if (!boundEls.length)
          boundEls = els.filter(function (e) {
            return !e.isDeleted && !isPulseEl(e) && e.type !== "frame" &&
              !erasedHere[e.id]; });
        var liveBounds = boundEls.map(boundsOfEl);
        // Overlap is checked against ALL live content (student work
        // included), even though the below-scene anchor follows teacher
        // regions: a new page must never land on top of old content.
        var allLiveBounds = els.filter(function (e) {
          return e && !e.isDeleted && !isPulseEl(e) && e.type !== "frame" &&
            !e.containerId && !erasedHere[e.id];
        }).map(boundsOfEl);
        if (placeable.length) {
          var nb = placeable.map(boundsOfEl);
          var nMinX = Math.min.apply(null, nb.map(function (b) { return b[0]; }));
          var nMinY = Math.min.apply(null, nb.map(function (b) { return b[1]; }));
          var nW = Math.max.apply(null, nb.map(function (b) { return b[0] + b[2]; })) - nMinX;
          var nH = Math.max.apply(null, nb.map(function (b) { return b[1] + b[3]; })) - nMinY;
          // Fixed page placement: scale to fit one page if needed, put
          // below existing work on the first page with room, else new page.
          var usableW=PAGE_W-PAGE_MARGIN*2, usableH=PAGE_H-PAGE_MARGIN*2;
          pageScale=Math.min(1,usableW/Math.max(1,nW),usableH/Math.max(1,nH));
          var sw=nW*pageScale, sh=nH*pageScale;
          var pageBottoms={};
          els.forEach(function(e){ if(!e||e.isDeleted||isPulseEl(e))return;
            if(e.customData&&e.customData.slPage)return;
            var b=boundsOfEl(e), cx=b[0]+b[2]/2, cy=b[1]+b[3]/2;
            var pi=pageOfPoint(cx,cy); if(pi<0)return;
            var bot=b[1]+b[3]; if(pageBottoms[pi]==null||bot>pageBottoms[pi])pageBottoms[pi]=bot; });
          for(var pi2=0;;pi2++){ var o=pageOrigin(pi2);
            var topY=pageBottoms[pi2]==null?o.y+PAGE_MARGIN:pageBottoms[pi2]+64;
            if(topY+sh<=o.y+PAGE_H-PAGE_MARGIN){
              dx=o.x+PAGE_MARGIN-nMinX*pageScale; dy=topY-nMinY*pageScale;
              placedPage=pi2; break; } }
        }
        // A simple relation extension (one new box and one mixed edge)
        // belongs beside the live anchor, not beneath the whole lesson.
        // Choose a clear horizontal slot including the edge's label lane.
        // More complex new subgraphs retain the normal region layout.
        var localExtensions = {};
        var freshBoxes = newSkels.filter(function (sk) {
          return sk.type === "rectangle" || sk.type === "ellipse" || sk.type === "diamond";
        });
        var freshEdges = newSkels.filter(function (sk) {
          return (sk.type === "arrow" || sk.type === "line") && sk.start && sk.end;
        });
        var extraContent = placeable.some(function (sk) {
          return freshBoxes.indexOf(sk) < 0 && freshEdges.indexOf(sk) < 0 &&
            !(sk.customData && sk.customData.slTitle) &&
            !(sk.type === "text" && sk.customData && sk.customData.slLabelFor);
        });
        if (!extraContent && freshBoxes.length === 1 && freshEdges.length === 1 && pageScale===1) {
          var edge = freshEdges[0], box = freshBoxes[0];
          var anchorId = edge.start.id === box.id ? edge.end.id :
            edge.end.id === box.id ? edge.start.id : null;
          var anchor = anchorId && live[anchorId];
          if (anchor) {
            var ab = boundsOfEl(anchor), bb = boundsOfEl(box);
            var edgeLabel = all.filter(function (sk) {
              return sk.customData && sk.customData.slLabelFor === edge.id;
            })[0];
            var labelW = edgeLabel ? Math.max(edgeLabel.width || 0,
              Math.max.apply(null, String(edgeLabel.text || "").split("\n").map(function (line) {
                return measure(line, edgeLabel.fontSize || 20);
              }))) : 0;
            var gap = Math.max(152, labelW + 48);
            var centerY = ab[1] + ab[3] / 2;
            var obstacles = els.filter(function (e) {
              return e && e.id !== anchorId && e.containerId !== anchorId &&
                !e.isDeleted && !isPulseEl(e) && e.type !== "frame" &&
                !erasedHere[e.id] && e.type !== "arrow" && e.type !== "line";
            }).map(boundsOfEl);
            function intersects(a, b) {
              return a[0] < b[0] + b[2] + 12 && a[0] + a[2] + 12 > b[0] &&
                a[1] < b[1] + b[3] + 12 && a[1] + a[3] + 12 > b[1];
            }
            [1, -1].some(function (side) {
              var atX = side > 0 ? ab[0] + ab[2] + gap : ab[0] - gap - bb[2];
              var atY = centerY - bb[3] / 2;
              var laneX = side > 0 ? ab[0] + ab[2] : atX + bb[2];
              var lane = [laneX, centerY - Math.max(24, (edgeLabel && edgeLabel.height || 0)),
                gap, Math.max(48, (edgeLabel && edgeLabel.height || 0) + 24)];
              var target = [atX, atY, bb[2], bb[3]];
              if (obstacles.some(function (ob) {
                return intersects(target, ob) || intersects(lane, ob);
              })) return false;
              if(pageOfPoint(atX,atY)<0||pageOfPoint(atX+bb[2],atY+bb[3])!==pageOfPoint(atX,atY))return false;
              dx = atX - bb[0]; dy = atY - bb[1];
              localExtensions[edge.id] = { labelX: laneX + (gap - labelW) / 2,
                labelY: centerY - (edgeLabel && edgeLabel.height || 24) - 8 };
              return true;
            });
          }
        }
        var actions = [], n = 0, planWarnings = [];
        function push(op, payload) {
          actions.push({ turnId: turnId,
            actionId: applyOpts.actionIdPrefix
              ? applyOpts.actionIdPrefix + "-" + (++n) : "native-" + turnId + "-" + (++n),
            expectedRevision: revision, op: op, payload: payload });
        }
        all.forEach(function (sk, skIdx) {
          if (!creation[skIdx]) return; // bare reference to a live element:
          // it stays exactly in place; only the new material is added
          var moved = cloneJson(sk);
          moved.x = (moved.x || 0) * pageScale + dx; moved.y = (moved.y || 0) * pageScale + dy;
          if(pageScale!==1){ moved.width=(moved.width||0)*pageScale; moved.height=(moved.height||0)*pageScale;
            if(Array.isArray(moved.points))moved.points=moved.points.map(function(pt){return [pt[0]*pageScale,pt[1]*pageScale];});
            if(moved.fontSize)moved.fontSize=Math.max(8,moved.fontSize*pageScale);
            if(moved.label&&moved.label.fontSize)moved.label.fontSize=Math.max(8,moved.label.fontSize*pageScale); }
          var from = sk.start && sk.start.id, to = sk.end && sk.end.id;
          if ((sk.type === "arrow" || sk.type === "line") && from && to) {
            var fromLive = live[from], toLive = live[to];
            if (fromLive || toLive) {
              // Mixed endpoints: route between actual centres (existing
              // element stays put, new element at its translated place).
              var fb = fromLive ? boundsOfEl(fromLive)
                : boundsOfEl(Object.assign({}, bySkel[from],
                    { x: (bySkel[from].x || 0) * pageScale + dx, y: (bySkel[from].y || 0) * pageScale + dy, width:(bySkel[from].width||0)*pageScale, height:(bySkel[from].height||0)*pageScale }));
              var tb = toLive ? boundsOfEl(toLive)
                : boundsOfEl(Object.assign({}, bySkel[to],
                    { x: (bySkel[to].x || 0) * pageScale + dx, y: (bySkel[to].y || 0) * pageScale + dy, width:(bySkel[to].width||0)*pageScale, height:(bySkel[to].height||0)*pageScale }));
              var x1 = fb[0] + fb[2] / 2, y1 = fb[1] + fb[3] / 2;
              var x2 = tb[0] + tb[2] / 2, y2 = tb[1] + tb[3] / 2;
              // Stop outside both shapes. Centre-to-centre arrows obscure
              // their bound text after native conversion.
              var fromEl2 = fromLive || bySkel[from], toEl2 = toLive || bySkel[to];
              var bpA = boundaryPoint(fromEl2, fb, x2, y2);
              var bpB = boundaryPoint(toEl2, tb, x1, y1);
              x1 = bpA[0]; y1 = bpA[1]; x2 = bpB[0]; y2 = bpB[1];
              var path = [[x1, y1], [x2, y2]];
              var routeObjects = els.concat(newSkels.filter(function (e) {
                return e.type !== "arrow" && e.type !== "line" &&
                  !(e.type === "text" && e.customData && (e.customData.slTitle || e.customData.slLabelFor));
              }).map(function (e) { return Object.assign({}, e, { x: (e.x || 0) + dx, y: (e.y || 0) + dy }); }));
              var obstacles = routeObjects.filter(function (e) {
                return !e.isDeleted && !isPulseEl(e) && e.type !== "frame" &&
                  e.type !== "line" && e.type !== "arrow" && e.id !== from &&
                  e.id !== to && e.containerId !== from && e.containerId !== to;
              }).map(function (e) {
                var b = boundsOfEl(e);
                return { x1: b[0] - 6, y1: b[1] - 6,
                  x2: b[0] + b[2] + 6, y2: b[1] + b[3] + 6 };
              });
              function clearPath(points) {
                return !obstacles.some(function (ob) {
                  for (var i = 1; i < points.length; i++)
                    if (segRect(points[i - 1], points[i], ob)) return true;
                  return false;
                });
              }
              if (!clearPath(path)) {
                // A lower region may have the previous question in its way.
                // Try both outside lanes before asking for a different plan.
                var routed = [-1, 1].some(function (side) {
                  var ax = fb[0] + (side < 0 ? 0 : fb[2]);
                  var bx = tb[0] + (side < 0 ? 0 : tb[2]);
                  var ay = fb[1] + fb[3] / 2, by = tb[1] + tb[3] / 2;
                  if (Math.abs(ay - by) < 60) return false;
                  var lane = Math.max(24, Math.min(PAGE_W-24, (side < 0 ? Math.min(ax, bx) : Math.max(ax, bx)) + side * 96));
                  var candidate = [[ax, ay], [lane, ay], [lane, by], [bx, by]];
                  if (!clearPath(candidate)) return false;
                  path = candidate;
                  var lab = all.find(function (x) {
                    return x.customData && x.customData.slLabelFor === sk.id; });
                  if (lab) localExtensions[sk.id] = {
                    labelX: lane + (side < 0 ? -(lab.width || 120) - 12 : 12),
                    labelY: (ay + by - (lab.height || 24)) / 2 };
                  return true;
                });
                if (!routed) planWarnings.push("connection " + sk.id +
                  " crosses existing work; kept the direct route (non-fatal, rest applied)");
              }
              moved.x = path[0][0]; moved.y = path[0][1];
              moved.points = path.map(function (pt) { return [pt[0] - moved.x, pt[1] - moved.y]; });
              moved.width = Math.max(...path.map(pt => pt[0])) - Math.min(...path.map(pt => pt[0]));
              moved.height = Math.max(...path.map(pt => pt[1])) - Math.min(...path.map(pt => pt[1]));
              moved.start = { id: from, fixedPoint: fixedPointFor(fb, path[0]) };
              moved.end = { id: to, fixedPoint: fixedPointFor(tb, path[path.length - 1]) };
              delete moved.elbowed;
            }
            push("connect", { id: sk.id, from: from, to: to,
              label: (all.filter(function (x) {
                return x.customData && x.customData.slLabelFor === sk.id; })[0] || {}).text,
              style: sk.type === "line" ? "line"
                : sk.strokeStyle === "dashed" ? "dashed" : "solid",
              skeleton: moved });
            return;
          }
          if (sk.type === "text" && sk.customData &&
              (sk.customData.slLabelFor || sk.customData.slIndexFor)) {
            var arrow = bySkel[sk.customData.slLabelFor];
            if (arrow && (live[arrow.start && arrow.start.id] ||
                live[arrow.end && arrow.end.id])) {
              // Centre the label on the re-routed mixed arrow.
              var aAct = actions.filter(function (a) {
                return a.op === "connect" && a.payload.id === arrow.id; })[0];
              if (aAct && aAct.payload.skeleton) {
                var pts = aAct.payload.skeleton;
                var lastPt = pts.points[pts.points.length - 1];
                moved.x = pts.x + (lastPt[0] / 2) - (moved.width || 60) / 2;
                moved.y = pts.y + (lastPt[1] / 2) - (moved.height || 28) / 2;
                 if (localExtensions[arrow.id]) {
                   moved.x = localExtensions[arrow.id].labelX; moved.y = localExtensions[arrow.id].labelY;
                 }
              }
            }
            moved.x=Math.max(8,Math.min(PAGE_W-(moved.width||60)-8,moved.x));
            moved.y=Math.max(8,moved.y);
            push("annotate", { id: sk.id, text: sk.text || "", skeleton: moved });
            return;
          }
          if (sk.type === "frame") {
            var cd=sk.customData||{}, members=((cd.slExplicitMembers&&cd.slExplicitMembers.length?cd.slExplicitMembers:cd.slMembers)||[])
              .filter(function(id){return live[id]||bySkel[id];});
            moved.customData=Object.assign({},moved.customData,{slMembers:members.slice()});
            if (members.length) {
              var mbs = members.map(function (id) {
                return live[id] ? boundsOfEl(live[id])
                  : boundsOfEl(Object.assign({}, bySkel[id],
                      { x: (bySkel[id].x || 0) * pageScale + dx, y: (bySkel[id].y || 0) * pageScale + dy, width:(bySkel[id].width||0)*pageScale, height:(bySkel[id].height||0)*pageScale })); });
              moved.x = Math.min.apply(null, mbs.map(function (b) { return b[0]; })) - 36*pageScale;
              moved.y = Math.min.apply(null, mbs.map(function (b) { return b[1]; })) - 56*pageScale;
              moved.width = Math.max.apply(null, mbs.map(function (b) { return b[0] + b[2]; })) - moved.x + 36*pageScale;
              moved.height = Math.max.apply(null, mbs.map(function (b) { return b[1] + b[3]; })) - moved.y + 36*pageScale;
            }
            if(members.length)push("group",{id:sk.id,label:sk.name||"",members:members,skeleton:moved});
            else push("newRegion",{id:sk.id,label:sk.name||"",skeleton:moved});
            return;
          }
          if (sk.type === "text" || (sk.customData && sk.customData.slSticky))
            push("annotate", { id: sk.id, text: sk.text ||
              (sk.label && sk.label.text) || "", skeleton: moved });
          else if (sk.customData && sk.customData.slSketch)
            push("add", { id: sk.id, label: "", sketch: true,
              type: sk.type, skeleton: moved });
          else
            push("add", { id: sk.id, label: (sk.label && sk.label.text) || sk.text || sk.id,
              type: sk.type, skeleton: moved });
        });
        ((compiled && compiled.steps) || []).forEach(function (st) {
          (st.actions || []).forEach(function (a) {
            var ids = a.ids || [];
            // Highlight/laser/zoom/lasso naming an id declared in this
            // batch point at the new (renamed) copy; naming only an
            // existing id targets that existing element. Erase always
            // targets the existing id exactly as written.
            if (a.type === "highlight" || a.type === "laser")
              ids.forEach(function (id) { push("highlight", { id: rid(id), kind: a.type }); });
            else if (a.type === "erase")
              ids.forEach(function (id) { push("erase", { id: id }); });
            else if (a.type === "dedupe") {
              var seenSig = {}, dupIds = [];
              els.forEach(function (e) {
                if (!e || e.isDeleted || isPulseEl(e)) return;
                var sg = sigOf(e, liveLabels); if (!sg) return;
                if (seenSig[sg]) dupIds.push(e.id); else seenSig[sg] = e.id; });
              // also erase label sub-elements of removed copies
              els.forEach(function (e) { var cd = (e && e.customData) || {};
                var par = cd.slLabelFor || cd.slIndexFor || e.containerId;
                if (par && dupIds.indexOf(par) >= 0 && dupIds.indexOf(e.id) < 0)
                  dupIds.push(e.id); });
              dupIds.forEach(function (id) { push("erase", { id: id }); });
              planWarnings.push("dedupe: removed " + dupIds.length + " duplicate element(s)");
            }
            else if (a.type === "zoom")
              { if (ids.indexOf("all") >= 0) push("pan", { scope: "all" });
              else if (ids.length===1) push("focus", {id:rid(ids[0])});
              else if(ids.length) push("focus", {ids:ids.map(rid)}); }
            else if (a.type === "lasso" || a.type === "select") {
              var gid = "group-" + turnId + "-" + (n + 1);
              if (existing[gid]) gid = freshId(gid);
              push("group", { id: gid, members: ids.map(rid) });
            }
            else if (a.type === "clear") {
              if (applyOpts.clearTeacherOnly) {
                var keep=new Set();
                all.forEach(function(sk) {keep.add(sk.id);if(sk.start)keep.add(sk.start.id);if(sk.end)keep.add(sk.end.id);
                  ((sk.customData&&sk.customData.slMembers)||[]).forEach(function(id){keep.add(id);});});
                ((compiled&&compiled.steps)||[]).forEach(function(st){(st.actions||[]).forEach(function(x){if(x.type!=="clear")(x.ids||[]).forEach(function(id){keep.add(id);});});});
                els.forEach(function(e){if(e&&e.id&&!e.isDeleted&&!isPulseEl(e)&&teacherIds0[e.id]&&!keep.has(e.id))
                  push("erase",{id:e.id});});
              } else push("erase", { scope: "board" });
            }
          });
        });
        return { ok: true, actions: actions, revision: revision,
          warnings: planWarnings, renamedIds: rename, page: placedPage, pageScale: pageScale,
          turnId: turnId, observation: observe() };
      },
      applyCompiled: function (compiled, applyOpts) {
        var clock=typeof performance!=="undefined"&&performance.now?function(){return performance.now();}:function(){return Date.now();};
        var begin=clock(),plan = this.planCompiled(compiled, applyOpts),planned=clock();
        if (!plan.ok) return Object.assign({},plan,{timing:{planMs:Math.round(planned-begin),executeMs:0}});
        var rs = executeActions(plan.actions),finished=clock();
        return { ok: rs.every(function (r) { return r.ok; }), results: rs,
          warnings: (plan.warnings || []).concat(rs.reduce(function (acc, r) {
            return acc.concat(r.warnings || []); }, [])),
          timing:{planMs:Math.round(planned-begin),executeMs:Math.round(finished-planned),totalMs:Math.round(finished-begin)},
          actions: plan.actions,
          observation: rs.length ? rs[rs.length - 1].observation : observe(),
          appliedIds: rs.reduce(function (acc, r) {
            return acc.concat(r.appliedIds || []); }, []) };
      }
    };
  }


  // Compact scene summary for check-board / legacy text adapter, built
  // from the actual observation (standalone text, bounds, owner, overlap
  // warnings included). Whole entries only under the 1400-char legacy cap;
  // the typed observation is canonical. Empty board summarizes empty.
  function summarizeScene(scene, opts) {
    var obs;
    try { obs = observeScene(scene, opts || {}); } catch (e) { return ""; }
    if (!obs.elements.length && !obs.relations.length) return "";
    function safe(t, cap) {
      return clean(String(t || ""), cap).replace(/[;()=\n]/g, " ")
        .replace(/\s+/g, " ").trim();
    }
    var lines = ["revision: " + obs.revision];
    if (obs.viewport && obs.viewport.width)
      lines.push("viewport: " + obs.viewport.width + "x" + obs.viewport.height +
        " zoom " + obs.viewport.zoom + " scroll " + obs.viewport.scrollX +
        "," + obs.viewport.scrollY);
    var entries = obs.elements.map(function (e) {
      return e.id + (e.text ? "=" + safe(e.text, 90) : "") + " (" + e.type +
        (e.kind ? "|" + e.kind : "") + ", " + e.owner + ", bounds " +
        e.bounds.join(",") + (e.frameId ? ", in " + e.frameId : "") + ")";
    });
    var idsLine = "ids: ";
    entries.forEach(function (entry) {
      var next = idsLine === "ids: " ? idsLine + entry : idsLine + "; " + entry;
      if (next.length <= 1100) idsLine = next;
    });
    if (entries.length) lines.push(idsLine);
    var frames = obs.elements.filter(function (e) { return e.type === "frame"; });
    if (frames.length) lines.push(frames.map(function (f) {
      return "frame:" + f.id + (f.text ? "=" + safe(f.text, 40) : "") +
        (f.members && f.members.length ? "{" + f.members.join(",") + "}" : "");
    }).join("; "));
    if (obs.relations.length) {
      var links = obs.relations.map(function (r) {
        return r.from + "->" + (r.text ? "|" + safe(r.text, 40) + "|" : "") + r.to;
      });
      var linksLine = "links: ";
      links.forEach(function (link) {
        var next = linksLine === "links: " ? linksLine + link : linksLine + ", " + link;
        if (next.length <= 400) linksLine = next;
      });
      lines.push(linksLine);
    }
    if (obs.question) lines.push("question: " + safe(obs.question.text, 160));
    obs.warnings.forEach(function (w) { lines.push("warning: " + safe(w, 160)); });
    var out = "";
    lines.forEach(function (line) {
      var next = out ? out + "\n" + line : line;
      if (next.length <= 1400) out = next;
    });
    return out;
  }

  var api = { compile: compile, parse: parse, extract: extract, estimateTokens: estimateTokens,
              PALETTE: PALETTE, MAX_ELEMENTS: MAX_ELEMENTS, summarizeScene: summarizeScene,
              verifyGeometry: verifyGeometry, verifySceneGeometry: verifySceneGeometry, measure: measure, wrapLabel: wrapLabel, decisionFromCompiled: decisionFromCompiled,
              observeScene: observeScene, validateNativePayload: validateNativePayload, sceneRevision: sceneRevision, createNativeBoard: createNativeBoard,
              scrubLeaks: scrubLeaks, scrubPlain: scrubPlain, cleanNarration: cleanNarration,
              frameTitleW: frameTitleW, normLabel: normLabel, graphemes: graphemes,
              GAP_MAIN: GAP_MAIN, GAP_CROSS: GAP_CROSS, PAGE_W: PAGE_W, PAGE_H: PAGE_H, PAGE_GAP: PAGE_GAP, PAGE_MARGIN: PAGE_MARGIN, pageOrigin: pageOrigin, pageOfPoint: pageOfPoint };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SLBoardDSL = api;
})(typeof window !== "undefined" ? window : globalThis);
