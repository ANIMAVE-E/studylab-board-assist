import in.neotech.studylab.board.nativeapp.ConnectorProtocol;
import in.neotech.studylab.board.nativeapp.ConnectorProtocol.Envelope;
import java.util.*;
/** Plain-main tests for the live connector bridge protocol (Phase B):
 *  envelope verify, nonce replay, destructive refusal, foreground-only
 *  polling gate, pairing code, awareness state payload. */
public final class ConnectorProtocolTest {
  private static int checks = 0;
  static void ok(boolean c, String m) {
    checks++; if (!c) throw new AssertionError(m);
  }
  static Envelope env(String dsl, long ts, String nonce) {
    Envelope e = new Envelope();
    e.v = 1; e.kind = "teach"; e.dsl = dsl; e.ts = ts; e.nonce = nonce;
    e.sha256 = ConnectorProtocol.sha256Hex(dsl);
    return e;
  }
  public static void main(String[] a) throws Exception {
    long now = 1735689600L;
    String dsl = "[[draw]]\ntitle: DNS\na[Browser] -> b[Resolver]\n[[/draw]]";

    // envelope verify: happy path + each rejection
    ok(ConnectorProtocol.verify(env(dsl, now, "nonce-1234567890ab"), now).ok(),
        "valid envelope");
    Envelope bad = env(dsl, now, "nonce-1234567890ab"); bad.sha256 = "00";
    ok(!ConnectorProtocol.verify(bad, now).ok(), "hash mismatch refused");
    ok(!ConnectorProtocol.verify(env(dsl, now - 301, "nonce-1234567890ab"), now).ok(),
        "stale ts refused");
    ok(!ConnectorProtocol.verify(env(dsl, now + 301, "nonce-1234567890ab"), now).ok(),
        "future ts refused");
    ok(ConnectorProtocol.verify(env(dsl, now - 299, "nonce-1234567890ab"), now).ok(),
        "ts inside window ok");
    ok(ConnectorProtocol.verify(env(dsl, now * 1000, "nonce-1234567890ab"), now).ok(),
        "ms ts normalised");
    Envelope v2 = env(dsl, now, "nonce-1234567890ab"); v2.v = 2;
    ok(!ConnectorProtocol.verify(v2, now).ok(), "version refused");
    Envelope kind = env(dsl, now, "nonce-1234567890ab"); kind.kind = "shell";
    ok(!ConnectorProtocol.verify(kind, now).ok(), "kind refused");
    ok(!ConnectorProtocol.verify(env(dsl, now, "short"), now).ok(),
        "short nonce refused");
    StringBuilder big = new StringBuilder();
    for (int i = 0; i < 40000; i++) big.append('x');
    ok(!ConnectorProtocol.verify(env(big.toString(), now, "nonce-1234567890ab"), now).ok(),
        "oversize dsl refused");

    // parseNext: contract shape, empty queue, bare envelope, body alias
    String body = "{\"command\":{\"id\":\"u1\",\"v\":1,\"nonce\":\"nonce-1234567890ab\","
        + "\"ts\":" + now + ",\"kind\":\"teach\",\"dsl\":\"a[Hi]\",\"sha256\":\""
        + ConnectorProtocol.sha256Hex("a[Hi]") + "\"}}";
    Envelope parsed = ConnectorProtocol.parseNext(body);
    ok(parsed != null && parsed.dsl.equals("a[Hi]") && parsed.id.equals("u1"),
        "parseNext contract shape");
    ok(ConnectorProtocol.verify(parsed, now).ok(), "parsed envelope verifies");
    ok(ConnectorProtocol.parseNext("{\"command\":null}") == null, "empty queue null");
    ok(ConnectorProtocol.parseNext("") == null, "empty body null");
    Envelope bare = ConnectorProtocol.parseNext(
        "{\"v\":1,\"nonce\":\"nonce-1234567890ab\",\"ts\":" + now
        + ",\"kind\":\"teach\",\"body\":\"a[Hi]\",\"sha256\":\""
        + ConnectorProtocol.sha256Hex("a[Hi]") + "\"}");
    ok(bare != null && bare.dsl.equals("a[Hi]"), "bare envelope + body alias");

    // nonce replay: fresh once, replay refused, survives serialize/restore
    ConnectorProtocol.NonceCache cache = new ConnectorProtocol.NonceCache(512);
    ok(cache.markIfFresh("nonce-1234567890ab"), "nonce fresh first time");
    ok(!cache.markIfFresh("nonce-1234567890ab"), "nonce replay refused");
    ok(cache.markIfFresh("nonce-1234567890ac"), "different nonce fresh");
    ConnectorProtocol.NonceCache restored = new ConnectorProtocol.NonceCache(512);
    restored.restore(cache.serialize());
    ok(!restored.markIfFresh("nonce-1234567890ab"), "replay refused after restore");
    ConnectorProtocol.NonceCache small = new ConnectorProtocol.NonceCache(16);
    for (int i = 0; i < 40; i++) small.markIfFresh("nonce-" + i + "-abcdefghij");
    ok(!small.contains("nonce-0-abcdefghij"), "cache bounded, oldest evicted");
    ok(small.contains("nonce-39-abcdefghij"), "cache keeps newest");

    // destructive refusal: every banned family, whole command
    String[] banned = {
      "clear: all", "delete: a", "erase: a", "reset: canvas",
      "action: clear-board", "action: reset-canvas", "action: delete-selected",
      "action: delete-chat current", "action: delete-all-chats",
      "action: new-chat", "action: open-chat x", "action: load-scene http://x",
      "action: insert-image http://x/y.png", "action: web-embed http://x",
      "action: export png", "action: export-image", "action: share",
      "action: save", "action: save-dialog", "action: open-file",
      "action: add-library http://x", "action: undo", "action: redo",
      "action: text-to-diagram", "action: mermaid", "action: charts",
      "action: clear", "action: delete", "tool: image", "tool: embeddable",
      "tool: magicframe",
      "[[draw]]\na[Hi]\nclear: all\n[[/draw]]", // buried in a draw block
    };
    for (String b : banned)
      ok(ConnectorProtocol.destructiveRefusal(b) != null, "refused: " + b);
    String[] allowed = {
      dsl, "tool: freedraw", "tool: selection", "toggle: grid on",
      "action: zoom-fit", "action: zoom-in", "action: select-all",
      "action: deselect", "action: insert-library Mango tree",
      "action: find DNS", "highlight: a", "laser: a", "point: a",
      "zoom: a,b", "select: a", "move: a 10 20", "set: a text=Hi",
      "note: clear thinking about delete operations", // prose, not directive
      "text a[How to delete a file safely]",
    };
    for (String b : allowed)
      ok(ConnectorProtocol.destructiveRefusal(b) == null, "allowed: " + b);
    ok(!ConnectorProtocol.verify(env("action: clear-board", now,
        "nonce-1234567890ab"), now).ok(), "verify refuses destructive");

    // foreground-only polling gate + backoff
    ok(ConnectorProtocol.shouldPoll(true, true), "poll on+foreground");
    ok(!ConnectorProtocol.shouldPoll(true, false), "no poll in background");
    ok(!ConnectorProtocol.shouldPoll(false, true), "no poll when toggle off");
    ok(!ConnectorProtocol.shouldPoll(false, false), "no poll off+background");
    ok(ConnectorProtocol.pollDelayMs(0) == 1500, "healthy cadence 1.5s");
    ok(ConnectorProtocol.pollDelayMs(1) > 1500, "backoff grows");
    ok(ConnectorProtocol.pollDelayMs(99) <= 15000, "backoff capped");

    // pairing: shapes, code round-trip, malformed codes
    String id = ConnectorProtocol.newPairingId();
    String secret = ConnectorProtocol.newSecret();
    ok(ConnectorProtocol.validPairingId(id), "pairingId shape");
    ok(ConnectorProtocol.validSecret(secret), "secret shape");
    ok(!id.equals(ConnectorProtocol.newPairingId()), "pairingId random");
    String code = ConnectorProtocol.pairingCode(id, secret);
    String[] back = ConnectorProtocol.parsePairingCode(code);
    ok(back != null && back[0].equals(id) && back[1].equals(secret),
        "pairing code round-trip");
    ok(ConnectorProtocol.parsePairingCode("SLB1:short:x") == null,
        "malformed code refused");
    ok(ConnectorProtocol.parsePairingCode(secret) == null, "bare secret not a code");
    String pairBody = ConnectorProtocol.pairBody(id, secret);
    ok(pairBody.contains(id) && pairBody.contains(secret), "pair body fields");

    // awareness state payload: fields + size cap
    String state = ConnectorProtocol.stateBody("Elements: 3 total",
        new org.json.JSONObject().put("zoom", 1.0), "nonce-1234567890ab",
        "idle", null, Arrays.asList("added a"), null, null);
    org.json.JSONObject so = new org.json.JSONObject(state).getJSONObject("state");
    ok(so.getString("ackNonce").equals("nonce-1234567890ab"), "state ackNonce");
    ok(so.getString("status").equals("idle"), "state status");
    ok(so.getString("boardStateText").contains("Elements"), "state board text");
    ok(so.getJSONArray("results").length() == 1, "state results");
    String talk = ConnectorProtocol.stateBody("Elements: 3 total", null, null,
        "idle", null, null, null, null, "Teach me DNS please");
    org.json.JSONObject to = new org.json.JSONObject(talk).getJSONObject("state");
    ok(to.getString("userMessage").equals("Teach me DNS please"),
        "talk to kaju userMessage carried");
    ok(to.has("userMessageTs"), "talk to kaju timestamp");
    ok(!so.has("userMessage"), "no userMessage when not talking");
    String huge = ConnectorProtocol.stateBody(big.toString(), null, "n",
        "error", "boom", null, Arrays.asList("fail"), big.toString());
    ok(huge.length() <= ConnectorProtocol.MAX_STATE_CHARS + 2000,
        "state body capped under relay limit");
    ok(new org.json.JSONObject(huge).getJSONObject("state")
        .getString("error").equals("boom"), "state error kept");

    // endpoints match the contract
    ok(ConnectorProtocol.NEXT_URL.endsWith("/api/connector/next"), "next url");
    ok(ConnectorProtocol.STATE_URL.endsWith("/api/connector/state"), "state url");
    ok(ConnectorProtocol.PAIR_URL.endsWith("/api/connector/pair"), "pair url");
    ok(ConnectorProtocol.UNPAIR_URL.endsWith("/api/connector/unpair"), "unpair url");

    System.out.println("ConnectorProtocolTest: ALL " + checks + " checks passed");
  }
}
