// Server chat storage test: real worker.js against a mock KV.
// No network, no credits. Run: node scripts/test/board-server.mjs
import worker from "../../worker.js";

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++;
  console.log((ok ? "PASS" : "FAIL") + " " + name); };

function mockKv() {
  const map = new Map();
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k).value : null; },
    async put(k, value, opts) {
      map.set(k, { value, metadata: (opts && opts.metadata) || null });
    },
    async list({ prefix, limit, cursor }) {
      const keys = [...map.keys()].filter((k) => k.startsWith(prefix)).sort();
      const start = cursor ? keys.indexOf(cursor) + 1 : 0;
      const page = keys.slice(start, start + (limit || 1000));
      return { keys: page.map((name) => ({ name, metadata: map.get(name).metadata })),
        list_complete: start + page.length >= keys.length,
        cursor: page[page.length - 1] };
    },
  };
}
const OWNER = "device-token-1234567890";
const call = (env, method, path, body, owner = OWNER) =>
  worker.fetch(new Request("https://board.test" + path, {
    method,
    headers: { "x-board-owner": owner, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env);

// No KV bound -> 501 local-only (client falls back to device storage)
{
  const r = await call({}, "GET", "/api/assist-boards");
  check("no KV -> 501 local-only",
    r.status === 501 && r.headers.get("x-assist-boards-mode") === "local-only");
}

const kv = mockKv();
const env = { CHATS: kv };
const chat = { id: "b-chat1", t: "DNS", u: 1, msgs: [{ r: "u", t: "explain DNS" }] };

// Create, list, get
let r = await call(env, "PUT", "/api/assist-boards?id=b-chat1",
  { base: 0, op: "op1", board: chat });
check("create -> revision 1", r.status === 200 && (await r.json()).revision === 1);
r = await call(env, "GET", "/api/assist-boards");
let j = await r.json();
check("list shows chat", j.boards.length === 1 && j.boards[0].id === "b-chat1" &&
  j.boards[0].revision === 1 && j.boards[0].deleted === false);
r = await call(env, "GET", "/api/assist-boards?id=b-chat1");
j = await r.json();
check("get returns board", j.board.t === "DNS" && j.revision === 1);

// Idempotent retry + stale base conflict
r = await call(env, "PUT", "/api/assist-boards?id=b-chat1",
  { base: 0, op: "op1", board: chat });
check("same op retry deduped", r.status === 200 && (await r.json()).revision === 1);
r = await call(env, "PUT", "/api/assist-boards?id=b-chat1",
  { base: 0, op: "op2", board: { ...chat, t: "stale" } });
check("stale base -> 409", r.status === 409 && (await r.json()).revision === 1);

// Update then delete: tombstone sticks
r = await call(env, "PUT", "/api/assist-boards?id=b-chat1",
  { base: 1, op: "op3", board: { ...chat, t: "DNS v2" } });
check("update -> revision 2", (await r.json()).revision === 2);
r = await call(env, "PUT", "/api/assist-boards?id=b-chat1",
  { base: 2, op: "op4", board: null });
check("delete -> revision 3", (await r.json()).revision === 3);
r = await call(env, "GET", "/api/assist-boards");
j = await r.json();
check("list shows tombstone", j.boards.length === 1 &&
  j.boards[0].deleted === true && j.boards[0].revision === 3);
r = await call(env, "GET", "/api/assist-boards?id=b-chat1");
j = await r.json();
check("get deleted -> board null", j.board === null && j.deleted === true);
// A stale device re-uploading the old copy must conflict, not resurrect
r = await call(env, "PUT", "/api/assist-boards?id=b-chat1",
  { base: 2, op: "op5", board: chat });
check("stale re-upload after delete -> 409", r.status === 409);

// Owner isolation + validation
r = await call(env, "GET", "/api/assist-boards", undefined, "other-device-123456789");
check("other owner sees no chats", (await r.json()).boards.length === 0);
r = await call(env, "GET", "/api/assist-boards", undefined, "local");
check("short owner rejected", r.status === 400);
r = await call(env, "PUT", "/api/assist-boards?id=b-chat2",
  { base: 0, op: "op6", board: { id: "b-other" } });
check("board.id mismatch rejected", r.status === 400);
r = await call(env, "GET", "/api/assist-boards?id=missing1");
j = await r.json();
check("missing chat -> deleted revision 0",
  j.board === null && j.revision === 0 && j.deleted === true);

// LOGS binding fallback (same namespace, chat: prefix)
{
  const env2 = { LOGS: mockKv() };
  const r2 = await call(env2, "PUT", "/api/assist-boards?id=b-x1",
    { base: 0, op: "op7", board: { id: "b-x1", t: "x", u: 1, msgs: [] } });
  check("LOGS fallback stores chats", r2.status === 200 &&
    [...env2.LOGS.map.keys()][0].startsWith("chat:"));
}

console.log(`\n${pass} pass / ${fail} fail`);
process.exit(fail ? 1 : 0);
