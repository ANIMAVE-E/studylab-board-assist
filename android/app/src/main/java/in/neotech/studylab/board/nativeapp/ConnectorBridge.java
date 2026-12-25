package in.neotech.studylab.board.nativeapp;
import android.content.*;
import android.os.Handler;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
/**
 * Live connector bridge (Phase B): polls the relay queue only while the
 * "Connect Kaju" toggle is on AND the app is in the foreground, verifies
 * each envelope (ConnectorProtocol), and hands the DSL to the host
 * (MainActivity) which executes it through the existing Assist harness
 * (parseReply + executeActions, one Undo step, origin=ai).
 *
 * The pairing secret is generated on toggle-on, stored only via
 * SecureKeys (Android Keystore), registered with the relay
 * (POST /api/connector/pair; server keeps only its SHA-256), and sent
 * only as the Bearer header of relay requests. Toggle-off / Stop revokes
 * locally at once and best-effort unpairs on the relay. Deep links never
 * carry commands or secrets.
 */
public class ConnectorBridge {
  public interface Host {
    /** Verified, fresh-nonce command. Called on the main thread. */
    void onConnectorCommand(ConnectorProtocol.Envelope env);
    /** Envelope refused locally (bad hash/stale/replay/destructive). */
    void onConnectorRefused(ConnectorProtocol.Envelope env, String error);
    /** Connection state for the visible banner. Main thread. */
    void onConnectorStatus(boolean connected, String detail);
  }

  static final String SECRET_KEY = "connector_secret";
  private final Context ctx;
  private final SecureKeys keys;
  private final Handler main;
  private final Host host;
  private final SharedPreferences prefs;
  private final ConnectorProtocol.NonceCache nonces =
      new ConnectorProtocol.NonceCache(512);

  private volatile boolean enabled = false;
  private volatile boolean foreground = false;
  private volatile boolean connected = false;
  private volatile boolean pairedThisSession = false;
  private volatile boolean running = true;
  private Thread thread;
  private final Object wake = new Object();

  public ConnectorBridge(Context c, SecureKeys keys, Handler main, Host host) {
    this.ctx = c.getApplicationContext();
    this.keys = keys; this.main = main; this.host = host;
    prefs = ctx.getSharedPreferences("connector", Context.MODE_PRIVATE);
    nonces.restore(prefs.getString("nonces", "[]"));
    enabled = prefs.getBoolean("enabled", false)
        && pairingId() != null && keys.has(SECRET_KEY);
    if (enabled) ensureThread();
  }

  public boolean isEnabled() { return enabled; }
  public boolean isConnected() { return connected; }
  public String pairingId() { return prefs.getString("pairingId", null); }
  /** Full pairing code for the settings screen; null when off. */
  public String pairingCode() {
    String id = pairingId(), secret = keys.get(SECRET_KEY);
    if (id == null || secret == null) return null;
    return ConnectorProtocol.pairingCode(id, secret);
  }

  /** Toggle on: generate (or reuse) credentials, register, start polling.
   *  Toggle off / Stop: revoke locally at once, unpair best-effort. */
  public synchronized void setEnabled(boolean on) {
    if (on == enabled && (!on || pairingCode() != null)) {
      if (on) { ensureThread(); poke(); }
      return;
    }
    if (on) {
      if (pairingId() == null || !keys.has(SECRET_KEY)) {
        String id = ConnectorProtocol.newPairingId();
        String secret = ConnectorProtocol.newSecret();
        if (!keys.put(SECRET_KEY, secret)) {
          status(false, "error: could not store pairing secret");
          return;
        }
        prefs.edit().putString("pairingId", id).apply();
      }
      enabled = true;
      prefs.edit().putBoolean("enabled", true).apply();
      pairedThisSession = false;
      ensureThread(); poke();
      status(false, "connecting");
    } else {
      String id = pairingId(), secret = keys.get(SECRET_KEY);
      enabled = false; connected = false; pairedThisSession = false;
      prefs.edit().putBoolean("enabled", false)
          .remove("pairingId").remove("nonces").apply();
      keys.remove(SECRET_KEY);
      nonces.restore("[]");
      poke();
      status(false, "off");
      if (id != null && secret != null) unpairAsync(id, secret);
    }
  }

  public void setForeground(boolean fg) {
    foreground = fg;
    if (fg && enabled) { ensureThread(); }
    poke();
  }

  public void shutdown() {
    running = false; poke();
    if (thread != null) thread.interrupt();
  }

  /** Fire-and-forget awareness post (host builds the body on main). */
  public void postState(final String body) {
    if (!enabled || body == null) return;
    final String id = pairingId(), secret = keys.get(SECRET_KEY);
    if (id == null || secret == null) return;
    new Thread(() -> {
      try { http("POST", ConnectorProtocol.STATE_URL, id, secret, body); }
      catch (Exception ignored) { /* next state post overwrites */ }
    }, "connector-state").start();
  }

  // ---- polling loop ---------------------------------------------------------
  private void ensureThread() {
    if (thread != null && thread.isAlive()) return;
    thread = new Thread(this::loop, "connector-poll");
    thread.setDaemon(true);
    thread.start();
  }
  private void poke() { synchronized (wake) { wake.notifyAll(); } }
  private void status(boolean conn, String detail) {
    connected = conn;
    main.post(() -> host.onConnectorStatus(conn, detail));
  }

  private void loop() {
    int errors = 0;
    while (running) {
      if (!ConnectorProtocol.shouldPoll(enabled, foreground)) {
        synchronized (wake) {
          try { wake.wait(5000); } catch (InterruptedException e) { return; }
        }
        continue;
      }
      try {
        String id = pairingId(), secret = keys.get(SECRET_KEY);
        if (id == null || secret == null) { // revoked under us
          enabled = false; status(false, "off"); continue;
        }
        if (!pairedThisSession) {
          int code = http("POST", ConnectorProtocol.PAIR_URL, null, null,
              ConnectorProtocol.pairBody(id, secret)).code;
          if (code == 200) {
            pairedThisSession = true;
            if (!connected) status(true, "connected");
          } else if (code == 409) {
            // pairingId bound to a different secret: mint fresh credentials.
            regenerate();
            status(false, "error: pairing code changed — re-enter it");
            errors++;
          } else {
            status(false, "error: pairing failed (" + code + ")");
            errors++;
          }
        } else {
          Resp r = http("GET", ConnectorProtocol.NEXT_URL, id, secret, null);
          if (r.code == 200) {
            errors = 0;
            if (!connected) status(true, "connected");
            ConnectorProtocol.Envelope env =
                ConnectorProtocol.parseNext(r.body);
            if (env != null) deliver(env);
          } else if (r.code == 401) {
            pairedThisSession = false; // pairing expired/revoked: re-register
            status(false, "connecting");
          } else if (r.code == 429) {
            errors++; // rate limited: back off
          } else {
            status(false, "error: relay " + r.code);
            errors++;
          }
        }
      } catch (Exception e) {
        errors++;
        if (connected) status(false, "error: offline — retrying");
      }
      synchronized (wake) {
        try { wake.wait(ConnectorProtocol.pollDelayMs(errors)); }
        catch (InterruptedException e) { return; }
      }
    }
  }

  private void deliver(ConnectorProtocol.Envelope env) {
    long nowSec = System.currentTimeMillis() / 1000;
    ConnectorProtocol.Verdict v = ConnectorProtocol.verify(env, nowSec);
    if (!v.ok()) {
      main.post(() -> host.onConnectorRefused(env, v.error));
      return;
    }
    if (!nonces.markIfFresh(env.nonce)) {
      main.post(() -> host.onConnectorRefused(env, "nonce replay"));
      return;
    }
    prefs.edit().putString("nonces", nonces.serialize()).apply();
    main.post(() -> {
      if (enabled && foreground) host.onConnectorCommand(env);
      else host.onConnectorRefused(env, "app not in foreground");
    });
  }

  private synchronized void regenerate() {
    String id = ConnectorProtocol.newPairingId();
    String secret = ConnectorProtocol.newSecret();
    if (keys.put(SECRET_KEY, secret)) {
      prefs.edit().putString("pairingId", id).apply();
      pairedThisSession = false;
    }
  }

  private void unpairAsync(String id, String secret) {
    new Thread(() -> {
      try { http("POST", ConnectorProtocol.UNPAIR_URL, id, secret, "{}"); }
      catch (Exception ignored) { /* local revoke already done */ }
    }, "connector-unpair").start();
  }

  // ---- HTTP -------------------------------------------------------------------
  private static final class Resp {
    final int code; final String body;
    Resp(int c, String b) { code = c; body = b; }
  }
  private Resp http(String method, String url, String pairingId,
      String secret, String body) throws Exception {
    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
    try {
      c.setRequestMethod(method);
      c.setConnectTimeout(6000);
      c.setReadTimeout(10000);
      c.setRequestProperty("Accept", "application/json");
      if (pairingId != null) c.setRequestProperty("X-Pairing-Id", pairingId);
      if (secret != null)
        c.setRequestProperty("Authorization", "Bearer " + secret);
      if (body != null) {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        c.setDoOutput(true);
        c.setRequestProperty("Content-Type", "application/json");
        c.setFixedLengthStreamingMode(bytes.length);
        try (OutputStream os = c.getOutputStream()) { os.write(bytes); }
      }
      int code = c.getResponseCode();
      InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
      String text = "";
      if (in != null) {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] chunk = new byte[4096]; int n;
        while ((n = in.read(chunk)) > 0) {
          buf.write(chunk, 0, n);
          if (buf.size() > 131072) break; // cap: envelopes are ≤64 KiB
        }
        text = new String(buf.toByteArray(), StandardCharsets.UTF_8);
        in.close();
      }
      return new Resp(code, text);
    } finally { c.disconnect(); }
  }
}
