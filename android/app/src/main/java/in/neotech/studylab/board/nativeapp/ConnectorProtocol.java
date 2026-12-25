package in.neotech.studylab.board.nativeapp;
import org.json.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.*;
import java.util.regex.*;
/**
 * Live connector bridge protocol (Phase B), pure logic — no Android types,
 * unit-tested on the JVM. Contract: ~/workspace/studylab-connector/
 * API-CONTRACT.md v1 (relay on the existing Cloudflare Worker).
 *
 * Pairing: the app generates pairingId + secret on toggle-on, registers
 * via POST /api/connector/pair (server stores only SHA-256(secret)), and
 * shows the pairing code once for Muse's secure connection flow. The
 * secret itself lives in the Android Keystore (SecureKeys) and travels
 * only as the Bearer header of relay requests — never in links or logs.
 *
 * Commands arrive as envelopes {v,nonce,ts,kind,dsl,sha256}. The app
 * re-verifies version, timestamp freshness, hash, and nonce single-use,
 * and refuses destructive DSL whole-command (defense in depth; the relay
 * refuses it too). Allowed: draw, add text, highlight, point, zoom,
 * select, switch tools, insert library items. Refused: clear/reset,
 * delete/erase elements or chats, load scene, insert image by URL, web
 * embed, export/share/save, open file, add library by URL, generate
 * dialogs, undo/redo, chat switching.
 */
public final class ConnectorProtocol {
  private ConnectorProtocol(){}

  public static final String BASE =
      "https://studylab-board-assist1.rdsubham27.workers.dev";
  public static final String PAIR_URL = BASE + "/api/connector/pair";
  public static final String UNPAIR_URL = BASE + "/api/connector/unpair";
  public static final String NEXT_URL = BASE + "/api/connector/next";
  public static final String STATE_URL = BASE + "/api/connector/state";
  public static final int ENVELOPE_VERSION = 1;
  public static final long MAX_TS_SKEW_SEC = 300;
  public static final int MAX_DSL_CHARS = 32768;
  public static final int MAX_STATE_CHARS = 60000;

  // ---- pairing ------------------------------------------------------------
  private static final SecureRandom RNG = new SecureRandom();

  public static String newPairingId() {
    byte[] b = new byte[16]; RNG.nextBytes(b); return hex(b); // 32 chars
  }
  public static String newSecret() {
    byte[] b = new byte[32]; RNG.nextBytes(b); return hex(b); // 64 chars
  }
  public static boolean validPairingId(String s) {
    return s != null && s.matches("[A-Za-z0-9_-]{16,64}");
  }
  public static boolean validSecret(String s) {
    return s != null && s.matches("[A-Za-z0-9_-]{32,128}");
  }
  /** Code shown once in the app for entry into the secure connection flow. */
  public static String pairingCode(String pairingId, String secret) {
    return "SLB1:" + pairingId + ":" + secret;
  }
  /** Parse a pairing code back into {pairingId, secret}; null if malformed. */
  public static String[] parsePairingCode(String code) {
    if (code == null) return null;
    String[] p = code.trim().split(":");
    if (p.length != 3 || !"SLB1".equals(p[0])) return null;
    if (!validPairingId(p[1]) || !validSecret(p[2])) return null;
    return new String[]{p[1], p[2]};
  }
  public static String pairBody(String pairingId, String secret) {
    try {
      return new JSONObject().put("pairingId", pairingId)
          .put("secret", secret).toString();
    } catch (Exception e) { return "{}"; }
  }

  // ---- envelope -----------------------------------------------------------
  public static final class Envelope {
    public String id = "", nonce = "", kind = "", dsl = "", sha256 = "";
    public int v = 0; public long ts = 0;
  }
  public static final class Verdict {
    public final Envelope env; public final String error; // error null = ok
    Verdict(Envelope e, String err) { env = e; error = err; }
    public boolean ok() { return error == null; }
  }

  /**
   * Parse a GET /next response body. Returns the envelope, or null when
   * the queue is empty ({command:null}). Throws on malformed JSON.
   * Tolerates a bare envelope object as well as the contract shape.
   */
  public static Envelope parseNext(String body) throws Exception {
    if (body == null || body.trim().isEmpty()) return null;
    JSONObject o = new JSONObject(body);
    JSONObject c = o.has("command") ? o.optJSONObject("command") : o;
    if (c == null) return null; // {command:null} — queue empty
    Envelope e = new Envelope();
    e.id = c.optString("id", "");
    e.v = c.optInt("v", 0);
    e.nonce = c.optString("nonce", "");
    e.ts = c.optLong("ts", 0);
    e.kind = c.optString("kind", "");
    // Contract field is "dsl"; accept "body" too (task wording).
    e.dsl = c.has("dsl") ? c.optString("dsl", "") : c.optString("body", "");
    e.sha256 = c.optString("sha256", "");
    return e;
  }

  /**
   * Verify an envelope before executing: version, kind, nonce shape,
   * timestamp freshness (±300 s; ms timestamps normalised), DSL size,
   * SHA-256 of the DSL, and destructive-directive refusal. Nonce replay
   * is checked separately via {@link NonceCache} so the caller can mark
   * the nonce used only once it commits to executing.
   */
  public static Verdict verify(Envelope e, long nowSec) {
    if (e == null) return new Verdict(null, "empty envelope");
    if (e.v != ENVELOPE_VERSION) return new Verdict(e, "unsupported version " + e.v);
    if (!"teach".equals(e.kind) && !"observe".equals(e.kind))
      return new Verdict(e, "unsupported kind '" + e.kind + "'");
    if (!e.nonce.matches("[A-Za-z0-9_-]{16,64}"))
      return new Verdict(e, "bad nonce");
    long ts = e.ts > 100000000000L ? e.ts / 1000 : e.ts; // ms -> s
    if (ts <= 0 || Math.abs(nowSec - ts) > MAX_TS_SKEW_SEC)
      return new Verdict(e, "stale timestamp");
    if (e.dsl.length() > MAX_DSL_CHARS) return new Verdict(e, "dsl too large");
    if (!sha256Hex(e.dsl).equalsIgnoreCase(e.sha256.trim()))
      return new Verdict(e, "hash mismatch");
    String refusal = destructiveRefusal(e.dsl);
    if (refusal != null) return new Verdict(e, "destructive refused: " + refusal);
    return new Verdict(e, null);
  }

  // ---- destructive refusal (whole command) --------------------------------
  /** Action names a connector command may never invoke. */
  static final Set<String> BANNED_ACTIONS = new HashSet<>(Arrays.asList(
      "clear-board", "reset-canvas", "delete-selected", "delete-chat",
      "delete-all-chats", "new-chat", "open-chat", "load-scene",
      "insert-image", "web-embed", "export", "export-image", "share",
      "save", "save-dialog", "open-file", "add-library", "undo", "redo",
      "text-to-diagram", "mermaid", "charts"));
  /** Bare directive kinds a connector command may never invoke. */
  static final Set<String> BANNED_DIRECTIVES = new HashSet<>(Arrays.asList(
      "clear", "delete", "erase", "reset", "load-scene", "delete-chat",
      "delete-all-chats", "web-embed", "insert-image", "export", "share",
      "undo", "redo"));
  /** Tools that open pickers/dialogs or spend credits — not for connector. */
  static final Set<String> BANNED_TOOLS = new HashSet<>(Arrays.asList(
      "image", "embeddable", "web-embed", "magicframe", "text-to-diagram"));

  private static final Pattern DIRECTIVE =
      Pattern.compile("^([a-z][a-z0-9-]*)\\s*:\\s*(.*)$");

  /**
   * Scan DSL lines for destructive directives. Returns the offending
   * directive name, or null when the DSL is allowed. Mirrors (and extends)
   * the relay's server-side refusal. Text content lines inside the draw
   * block (labels, notes) are not directives unless they use a banned
   * directive word followed by ':' at line start — the same rule the
   * harness parser applies, so nothing executable slips past.
   */
  public static String destructiveRefusal(String dsl) {
    if (dsl == null) return null;
    for (String raw : dsl.split("\n")) {
      String line = raw.trim().toLowerCase(Locale.ROOT);
      if (line.isEmpty()) continue;
      Matcher m = DIRECTIVE.matcher(line);
      if (!m.matches()) continue;
      String name = m.group(1), rest = m.group(2).trim();
      if (BANNED_DIRECTIVES.contains(name)) return name;
      if (name.equals("action")) {
        String act = rest.split("\\s+", 2)[0];
        if (BANNED_ACTIONS.contains(act)) return "action:" + act;
        // Aliases the harness canonicalises to banned actions.
        if (act.equals("clear") || act.equals("reset")) return "action:" + act;
        if (act.equals("delete")) return "action:delete";
        if (act.equals("fit")) { /* zoom-fit alias: allowed */ }
      }
      if (name.equals("tool")) {
        String tool = rest.split("\\s+", 2)[0];
        if (BANNED_TOOLS.contains(tool)) return "tool:" + tool;
      }
    }
    return null;
  }

  // ---- nonce replay cache ---------------------------------------------------
  /** Bounded single-use nonce set; serialisable so replay protection
   *  survives an app restart inside the timestamp window. */
  public static final class NonceCache {
    private final LinkedHashSet<String> seen = new LinkedHashSet<>();
    private final int cap;
    public NonceCache(int cap) { this.cap = Math.max(16, cap); }
    /** True if the nonce is fresh (and records it); false on replay. */
    public synchronized boolean markIfFresh(String nonce) {
      if (nonce == null || seen.contains(nonce)) return false;
      seen.add(nonce);
      while (seen.size() > cap) {
        Iterator<String> it = seen.iterator(); it.next(); it.remove();
      }
      return true;
    }
    public synchronized boolean contains(String nonce) {
      return nonce != null && seen.contains(nonce);
    }
    public synchronized String serialize() {
      try { return new JSONArray(new ArrayList<>(seen)).toString(); }
      catch (Exception e) { return "[]"; }
    }
    public synchronized void restore(String json) {
      seen.clear();
      if (json == null || json.isEmpty()) return;
      try {
        JSONArray a = new JSONArray(json);
        for (int i = 0; i < a.length(); i++) {
          String n = a.optString(i, "");
          if (!n.isEmpty()) seen.add(n);
        }
        while (seen.size() > cap) {
          Iterator<String> it = seen.iterator(); it.next(); it.remove();
        }
      } catch (Exception ignored) { seen.clear(); }
    }
  }

  // ---- polling gate ---------------------------------------------------------
  /** Poll only while the toggle is on AND the app is in the foreground. */
  public static boolean shouldPoll(boolean enabled, boolean foreground) {
    return enabled && foreground;
  }
  /** Poll cadence: fast when healthy, backing off on consecutive errors. */
  public static long pollDelayMs(int consecutiveErrors) {
    if (consecutiveErrors <= 0) return 1500;
    return Math.min(15000, 1500L << Math.min(4, consecutiveErrors));
  }

  // ---- awareness state payload ----------------------------------------------
  /**
   * Build the POST /state body: {state:{boardStateText, viewport,
   * ackNonce, status, error, results, failures, observe}}. Truncates the
   * board text so the body stays under the relay's 64 KiB cap.
   */
  public static String stateBody(String boardStateText, JSONObject viewport,
      String ackNonce, String status, String error,
      List<String> results, List<String> failures, String observe) {
    return stateBody(boardStateText, viewport, ackNonce, status, error,
        results, failures, observe, null);
  }
  /** Talk to Kaju: userMessage is the learner's chat/voice message from
   *  the panel, carried in the awareness state for Kaju to read. */
  public static String stateBody(String boardStateText, JSONObject viewport,
      String ackNonce, String status, String error,
      List<String> results, List<String> failures, String observe,
      String userMessage) {
    try {
      JSONObject s = new JSONObject();
      String text = boardStateText == null ? "" : boardStateText;
      if (text.length() > 12000) text = text.substring(0, 12000) + "\n…(truncated)";
      s.put("boardStateText", text);
      if (viewport != null) s.put("viewport", viewport);
      if (ackNonce != null) s.put("ackNonce", ackNonce);
      s.put("status", status == null ? "idle" : status);
      if (userMessage != null && !userMessage.trim().isEmpty()) {
        String um = userMessage.trim();
        if (um.length() > 4000) um = um.substring(0, 4000);
        s.put("userMessage", um);
        s.put("userMessageTs", System.currentTimeMillis() / 1000);
      }
      if (error != null && !error.isEmpty()) s.put("error", error);
      if (results != null && !results.isEmpty())
        s.put("results", new JSONArray(results));
      if (failures != null && !failures.isEmpty())
        s.put("failures", new JSONArray(failures));
      if (observe != null && !observe.isEmpty()) {
        String ob = observe.length() > 8000 ? observe.substring(0, 8000) : observe;
        s.put("observe", ob);
      }
      String body = new JSONObject().put("state", s).toString();
      if (body.length() > MAX_STATE_CHARS) { // last-resort shrink
        s.put("boardStateText", text.substring(0, Math.min(2000, text.length())));
        s.remove("observe");
        body = new JSONObject().put("state", s).toString();
      }
      return body;
    } catch (Exception e) { return "{\"state\":{\"status\":\"error\"}}"; }
  }

  // ---- hashing ---------------------------------------------------------------
  public static String sha256Hex(String s) {
    try {
      MessageDigest md = MessageDigest.getInstance("SHA-256");
      return hex(md.digest((s == null ? "" : s).getBytes(StandardCharsets.UTF_8)));
    } catch (Exception e) { return ""; }
  }
  static String hex(byte[] b) {
    StringBuilder sb = new StringBuilder(b.length * 2);
    for (byte x : b) sb.append(Character.forDigit((x >> 4) & 0xF, 16))
        .append(Character.forDigit(x & 0xF, 16));
    return sb.toString();
  }
}
