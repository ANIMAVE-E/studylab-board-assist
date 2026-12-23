/* Study Lab: topic and lesson icons.
   Every course gets a subject icon and every lesson a type icon, chosen by rules from their titles, so new content
   gets icons automatically. To change an icon, edit ICONS (drawings) or the rule lists below; nothing else.
   Icons are simple stroke drawings (24x24, currentColor), added to the page's SVG sprite as #i-t-<name>. */
(function () {
  "use strict";
  var ICONS = {
    book: "M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z",
    terminal: "m4 17 6-5-6-5M12 19h8",
    box: "M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8",
    wheel: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M12 3v6M12 15v6M3 12h6M15 12h6M5.6 5.6l4.3 4.3M14.1 14.1l4.3 4.3M18.4 5.6l-4.3 4.3M9.9 14.1l-4.3 4.3",
    layers: "M12 2 2 7l10 5 10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
    cog: "M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1",
    branch: "M6 3v12M18 9a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM18 9a9 9 0 0 1-9 9",
    code: "m16 18 6-6-6-6M8 6l-6 6 6 6",
    activity: "M22 12h-4l-3 9L9 3l-3 9H2",
    shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
    lock: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4",
    key: "M7.5 11.5a4 4 0 1 0 0 8a4 4 0 1 0 0-8M10.5 12.5 21 2M18 5l3 3M15 8l2 2",
    gauge: "M12 14l4-4M3.3 19a10 10 0 1 1 17.4 0",
    siren: "M12 2v2M4.9 4.9l1.4 1.4M19.1 4.9l-1.4 1.4M6 18a6 6 0 0 1 12 0zM4 21h16",
    cloud: "M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 0 1 0 9z",
    globe: "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20",
    network: "M5 21a2 2 0 1 0 0-4a2 2 0 0 0 0 4zM19 21a2 2 0 1 0 0-4a2 2 0 0 0 0 4zM12 7a2 2 0 1 0 0-4a2 2 0 0 0 0 4zM12 7v4M12 11l-6 6M12 11l6 6",
    database: "M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
    drive: "M22 12H2M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6zM6 16h.01M10 16h.01",
    grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    row: "M2 8h20v8H2zM7 8v8M12 8v8M17 8v8",
    stack: "M6 4h12v4H6zM6 10h12v4H6zM6 16h12v4H6z",
    queue: "M3 8h4v8H3zM10 8h4v8h-4zM17 8h4v8h-4zM21 5l2 3-2 3",
    chain: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
    tree: "M10 2h4v4h-4zM4 14h4v4H4zM16 14h4v4h-4zM12 6v4M6 14v-2h12v2",
    graph: "M18 8a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4",
    sort: "M4 18V10M10 18V6M16 18v-4M20 18V3",
    search: "M11 3a8 8 0 1 0 0 16a8 8 0 1 0 0-16M21 21l-4.3-4.3",
    repeat: "M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3",
    split: "M16 3h5v5M8 3H3v5M21 3l-7 7M3 3l7 7M12 10v11",
    window: "M3 5h18v14H3zM8 5v14M16 5v14M8 5h8",
    sigma: "M18 4H6l6 8-6 8h12",
    hash: "M4 9h16M4 15h16M10 3 8 21M16 3l-2 18",
    bits: "M4 6h3v12H4zM10 6v12M14 6h3v12h-3zM20 6v12",
    boxes: "M3 12h8v8H3zM13 12h8v8h-8zM8 3h8v8H8z",
    fn: "M14 4h-1a3 3 0 0 0-3 3v10a3 3 0 0 1-3 3H6M7 11h7",
    braces: "M8 4c-2 0-3 1-3 3v2c0 1-1 2-2 3 1 1 2 2 2 3v2c0 2 1 3 3 3M16 4c2 0 3 1 3 3v2c0 1 1 2 2 3-1 1-2 2-2 3v2c0 2-1 3-3 3",
    branchif: "M6 3v6M6 9l6 6M6 9l-3 6M12 15v6M3 15v6",
    bug: "M8 6a4 4 0 0 1 8 0M7 8h10v6a5 5 0 0 1-10 0zM12 8v11M3 12h4M17 12h4M4 7l3 2M20 7l-3 2M4 19l3-3M20 19l-3-3",
    file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6",
    io: "M4 17l4-4-4-4M10 19h10M14 5h6M17 2v6",
    cpu: "M6 6h12v12H6zM9 9h6v6H9zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4",
    pointer: "M3 12h13M12 7l5 5-5 5M20 5v14",
    zap: "M13 2 3 14h9l-1 8 10-12h-9z",
    flask: "M9 3h6M10 3v6L4 20a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1L14 9V3M7 15h10",
    quiz: "M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
    survey: "M9 4h6v3H9zM6 5H5v16h14V5h-1M9 12h6M9 16h4",
    bulb: "M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z",
    warn: "M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01",
    compare: "M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4",
    summary: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
    server: "M3 4h18v6H3zM3 14h18v6H3zM7 7h.01M7 17h.01",
    sparkle: "M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z",
    bot: "M5 8h14v11H5zM12 4v4M9 13h.01M15 13h.01M9 16h6",
    chat: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
    help: "M12 22a10 10 0 1 0 0-20a10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 2-3 4M12 17h.01",
    rocket: "M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2M14 4c4-2 6 0 6 0s2 2 0 6l-7 7-6-6zM9 11l4 4M15 9h.01",
    scale: "M12 3v18M5 21h14M6 7h12M6 7 3 13a3 3 0 0 0 6 0zM18 7l-3 6a3 3 0 0 0 6 0z",
    clock: "M12 22a10 10 0 1 0 0-20a10 10 0 0 0 0 20zM12 6v6l4 2",
    calendar: "M3 5h18v16H3zM3 10h18M8 3v4M16 3v4",
    users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8a4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
    text: "M4 7V4h16v3M9 20h6M12 4v16",
    layout: "M3 3h18v18H3zM3 9h18M9 21V9",
    target: "M12 22a10 10 0 1 0 0-20a10 10 0 0 0 0 20zM12 18a6 6 0 1 0 0-12a6 6 0 0 0 0 12zM12 14a2 2 0 1 0 0-4a2 2 0 0 0 0 4z",
    puzzle: "M4 4h6v2a2 2 0 1 0 4 0V4h6v6h-2a2 2 0 1 0 0 4h2v6h-6v-2a2 2 0 1 0-4 0v2H4v-6h2a2 2 0 1 0 0-4H4z",
    play: "M12 22a10 10 0 1 0 0-20a10 10 0 0 0 0 20zM10 8l6 4-6 4z",
    award: "M12 15a6 6 0 1 0 0-12a6 6 0 0 0 0 12zM8.2 13.9 7 22l5-3 5 3-1.2-8.1",
    eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z",
    route: "M6 19a2 2 0 1 0 0-4a2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4a2 2 0 0 0 0 4zM6 15V9a4 4 0 0 1 4-4h6M18 9v6a4 4 0 0 1-4 4H8"
  };

  // subject rules: first match wins; tested against "course title + group + path title" (lower case)
  var TOPIC = [
    [/top questions|interview/, "help"],
    [/devops engineering projects|^beginner$|^intermediate$|^advanced$/, "rocket"],
    [/certificate/, "award"],
    [/claude code|cowork|agent|mcp|model context/, "bot"],
    [/prompt/, "chat"],
    [/claude|\bai\b|llm|ai fluency|model selection|capabilit/, "sparkle"],
    [/governance|responsible|compliance|policy/, "scale"],
    [/evaluat|validat/, "target"],
    [/workflow|integration|solution design/, "route"],
    [/load balanc|load shedding/, "network"],
    [/network|dns|tcp|http|route|ingress|service mesh|proxy|socket|i-o and networking/, "globe"],
    [/system design|hld|architecture|production architecture|scal/, "server"],
    [/secur|devsecops|iam|entra|secret|vault|encrypt|permission|access control|authenticat|authoriz/, "shield"],
    [/monitor|logging|observab|metric|prometheus|grafana|elk|alert/, "activity"],
    [/\bsre\b|incident|reliab|slo|chaos|high availability|disaster|backup/, "siren"],
    [/aws|azure|google cloud|gcp|cloud/, "cloud"],
    [/linux|shell|bash|terminal|command|kernel|systemd|cron|process|package management/, "terminal"],
    [/kubernetes|openshift|\bpods?\b|cluster|helm|scheduling|autoscal|daemonset|statefulset|replicaset|deployment|kubectl|yaml|manifest|virtualization|multi-cluster/, "wheel"],
    [/docker|container|image|compose|source-to-image/, "box"],
    [/terraform|hcl|\bstate\b|backend|provision|workspace|infrastructure/, "layers"],
    [/ansible|playbook|role|automation|configuration management/, "cog"],
    [/ci-cd|ci\/cd|pipeline|jenkins|actions|gitops|build|release|upgrade|serverless/, "branch"],
    [/storage|volume|disk|database|cosmos|bigquery|persist/, "database"],
    [/file/, "file"],
    [/user|group/, "users"],
    [/text processing|string|regex/, "text"],
    [/redirect|piping|input and output|input & output|i\/o/, "io"],
    [/troubleshoot|debug|exception|error/, "bug"],
    [/test|junit|assert|mock/, "flask"],
    [/scripting|python|boto/, "code"],
    [/performance|optimi|tuning/, "gauge"],
    [/memory|garbage|jvm|internals|bytecode/, "cpu"],
    [/thread|concurren|async|parallel/, "zap"],
    [/pointer|reference/, "pointer"],
    [/\boop\b|class|object|inherit|polymorph|encapsulat|friend|special method|design pattern|data structure design/, "boxes"],
    [/binary tree|bst|tree|trie|heap|segment|fenwick|sparse table|treap|b tree/, "tree"],
    [/graph|dfs|bfs|topolog|union find|spanning|shortest path|flow|bipartite|bridges|connected/, "graph"],
    [/linked list|skip list/, "chain"],
    [/stack/, "stack"],
    [/queue|deque|priority/, "queue"],
    [/template|generic|stl|collection|tuple|dictionar|\bsets?\b|\blists\b|modules? and packages|iterators/, "puzzle"],
    [/function|\bmethods?\b|lambda|decorator|functional/, "fn"],
    [/loop|iterat|generator|recursion|backtrack/, "repeat"],
    [/condition|operator|ternary/, "branchif"],
    [/variable|data type|type|literal|constant|keyword|identifier|struct|union|enum/, "braces"],
    [/date|time/, "calendar"],
    [/annotation|reflection/, "eye"],
    [/dynamic programming|\bdp\b|memoiz|tabulation/, "grid"],
    [/divide and conquer|divide|merge/, "split"],
    [/sliding window|two pointers|prefix sum|kadane|interval|line sweep/, "window"],
    [/sort/, "sort"],
    [/binary search|search/, "search"],
    [/hash/, "hash"],
    [/bit/, "bits"],
    [/math|geometry|prime|number|big o|complexity|amortized|recurrence|master theorem/, "sigma"],
    [/array|matrix/, "row"],
    [/greedy|advanced|modern|features|meet in the middle|consistent hashing/, "rocket"],
    [/introduction|fundamental|basic|what is|getting started|overview|warm up|confusion with language|programming fundamentals|first program|comments|structure/, "book"]
  ];
  // lesson type rules: first match wins; tested against the lesson title
  var KIND = [
    [/^try it out|hands-on|\blab\b|project|exercise|practice/, "flask"],
    [/survey/, "survey"],
    [/quiz|assessment|exam|knowledge check/, "quiz"],
    [/certificate/, "award"],
    [/mistake|pitfall|gotcha|anti-pattern|troubleshoot|debug|error/, "warn"],
    [/best practice|tips?\b|when to use|production tips|trick/, "bulb"],
    [/\bvs\.?\b|versus|difference|compar/, "compare"],
    [/summary|takeaway|recap|cheat sheet|wrap up|conclusion|related problems/, "summary"],
    [/video|watch/, "play"],
    [/implement|code|program|syntax|example|writing/, "code"],
    [/introduction|overview|what is|what are|fundamental|basics|getting started|why /, "book"]
  ];
  // named exceptions where a title means something else in its area ("Operators" in OpenShift are Kubernetes operators)
  var EXCEPT = { "OpenShift|Operators": "wheel" };
  function pick(rules, text) { for (var i = 0; i < rules.length; i++) if (rules[i][0].test(text)) return rules[i][1]; return null; }
  function topicText(c, p) { return (c.title + " " + (c.group || "") + " " + (p ? p.title : "")).toLowerCase(); }
  function courseIcon(c, p) { if (c.qa) return "help"; if (EXCEPT[(c.group || "") + "|" + c.title]) return EXCEPT[(c.group || "") + "|" + c.title]; return pick(TOPIC, String(c.title).toLowerCase()) || pick(TOPIC, (c.title + " " + (c.group || "")).toLowerCase()) || pick(TOPIC, topicText(c, p)) || "book"; }
  function lessonIcon(l, c, p) {
    if (c && c.qa) return "help";
    var t = String(l.title || "").toLowerCase();
    return pick(KIND, t) || pick(TOPIC, t) || (c ? courseIcon(c, p) : "file"); // nothing specific: the topic's icon
  }
  function svg(name, cls) { return '<svg class="ti' + (cls ? " " + cls : "") + '" aria-hidden="true" focusable="false"><use href="#i-t-' + (ICONS[name] ? name : "file") + '"></use></svg>'; }
  function areaIcon(group) { return courseIcon({ title: group, group: group }, null); }

  // add the drawings to the page sprite once
  function install() {
    if (document.getElementById("topic-icons")) return;
    var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg");
    s.setAttribute("id", "topic-icons"); s.setAttribute("aria-hidden", "true"); s.setAttribute("width", "0"); s.setAttribute("height", "0"); s.style.position = "absolute";
    var html = "";
    Object.keys(ICONS).forEach(function (k) { html += '<symbol id="i-t-' + k + '" viewBox="0 0 24 24"><path d="' + ICONS[k] + '"/></symbol>'; });
    s.innerHTML = "<defs>" + html + "</defs>";
    (document.body || document.documentElement).appendChild(s);
  }
  if (document.body) install(); else document.addEventListener("DOMContentLoaded", install);

  window.SL = window.SL || {};
  window.SL.icons = { course: courseIcon, lesson: lessonIcon, area: areaIcon, svg: svg, names: Object.keys(ICONS) };
})();
