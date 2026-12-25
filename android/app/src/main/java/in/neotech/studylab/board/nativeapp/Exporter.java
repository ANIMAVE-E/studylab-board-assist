package in.neotech.studylab.board.nativeapp;
import android.app.Activity; import android.content.*; import android.graphics.Bitmap;
import android.net.Uri; import android.util.Base64;
import java.io.*; import java.nio.charset.StandardCharsets; import java.text.SimpleDateFormat;
import java.util.*;
import org.json.*;

/**
 * Board export / import / share, programmatic Android only (no WebView, no deps).
 * Everything here is offline: files, SAF documents and the Android share sheet.
 *
 * <p><b>Scene JSON</b> is real Excalidraw format
 * ({@code {type:"excalidraw",version:2,elements:[...],appState:{...},files:{...}}})
 * so exports open on excalidraw.com / in the web app, and real {@code .excalidraw}
 * files import here. Types Excalidraw has no equivalent for (sticky, triangle)
 * export as their visual equivalent (rectangle / closed line) plus a
 * {@code customData.studylab} block carrying the exact native type and ARGB
 * colours, so a file that round-trips through this app restores exactly, while
 * other Excalidraw clients simply ignore the extra block. Bound label text is
 * exported as a proper container-bound text element and merged back on import.
 * Images are embedded in {@code files} as PNG data URLs and decoded back into
 * {@code BoardView.images} on import. The legacy native element format
 * ({@link Model#boardToJson}) still imports.
 *
 * <p><b>SVG</b> is generated here (not {@code BoardView.toSvg}) from the real
 * element bounds: every type, dashed strokes, alpha, multi-line text, shape
 * labels, arrowheads, embedded images, optional/transparent background.
 *
 * <p><b>PNG</b> renders a shifted copy of the elements so negative board
 * coordinates are not clipped, honours padding / background / transparency.
 * Known limits until BoardView grows a render-options API: {@code scale > 1}
 * upscales the 1x render (BoardView fixes zoom=1 in renderBitmap), and
 * transparency is keyed from the exact background colour, so interior pixels
 * of exactly that colour also become transparent.
 *
 * <p>Exports land in filesDir/exports/ (atomic write). Sharing stages the file
 * in cacheDir/share/ and sends ACTION_SEND with a content:// Uri from
 * {@link ShareProvider}, a ClipData grant and FLAG_GRANT_READ_URI_PERMISSION.
 */
public class Exporter {
  public static final String MIME_PNG = "image/png";
  public static final String MIME_SVG = "image/svg+xml";
  public static final String MIME_JSON = "application/json";
  public static final String MIME_EXCALIDRAW = "application/json";
  public static final String MIME_LIBRARY = "application/json";
  public static final String EXT_SCENE = "excalidraw";
  public static final String EXT_LIBRARY = "excalidrawlib";

  /** Export options shared by PNG / SVG. Defaults match the reference export. */
  public static class Options {
    public float padding = 20f;          // board units around the drawing
    public float scale = 1f;             // PNG only: 1 / 2 / 3
    public boolean transparent = false;  // no background
    public Integer background = null;    // ARGB; null = board theme background
    public boolean embedImages = true;   // SVG / scene JSON image embedding
    public Options padding(float p) { padding = p; return this; }
    public Options scale(float s) { scale = s; return this; }
    public Options transparent(boolean t) { transparent = t; return this; }
    public Options background(Integer bg) { background = bg; return this; }
  }

  /** A parsed scene: elements plus the Excalidraw {@code files} map / background. */
  public static class Scene {
    public final List<Model.El> elements = new ArrayList<>();
    public JSONObject files = new JSONObject();   // fileId -> {mimeType,dataURL,...}
    public Integer background = null;             // appState.viewBackgroundColor
    public String source = "";
  }

  public enum Kind { SCENE, LIBRARY, CHATS, NATIVE_LIBRARY, UNKNOWN }

  public static File exportDir(Context c) {
    File d = new File(c.getApplicationContext().getFilesDir(), "exports");
    if (!d.exists()) d.mkdirs();
    return d;
  }

  // ==========================================================================
  // Excalidraw element conversion (shared with LibraryStore)
  // ==========================================================================
  static String hex(int argb) {
    if ((argb >>> 24) == 0) return "transparent";
    return String.format(Locale.US, "#%02x%02x%02x",
        (argb >> 16) & 0xFF, (argb >> 8) & 0xFF, argb & 0xFF);
  }
  /** Parse #rgb / #rrggbb / #rrggbbaa / transparent -> ARGB (0 = transparent). */
  static int parseColor(String s, int fallback) {
    if (s == null) return fallback;
    s = s.trim().toLowerCase(Locale.ROOT);
    if (s.isEmpty() || s.equals("transparent")) return 0;
    try {
      if (s.startsWith("#")) {
        String h = s.substring(1);
        if (h.length() == 3) h = "" + h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1)
            + h.charAt(2) + h.charAt(2);
        long v = Long.parseLong(h, 16);
        if (h.length() == 6) return (int) (0xFF000000L | v);
        if (h.length() == 8) return (int) ((v << 24) | (v >>> 8)); // rrggbbaa -> aarrggbb
      }
    } catch (Exception ignored) {}
    return fallback;
  }

  private static String exType(Model.Type t) {
    switch (t) {
      case RECT: case STICKY: return "rectangle";
      case ELLIPSE: return "ellipse";
      case DIAMOND: return "diamond";
      case TEXT: return "text";
      case LINE: case TRIANGLE: return "line";
      case ARROW: return "arrow";
      case FREEDRAW: return "freedraw";
      case FRAME: return "frame";
      case IMAGE: return "image";
      default: return "rectangle";
    }
  }

  /**
   * One native element -> one Excalidraw element. If the element carries a
   * shape label, the bound text element is appended to {@code extra} (may be
   * null to drop labels). {@code images} supplies PNG data for IMAGE elements,
   * collected into {@code files} (either may be null).
   */
  static JSONObject elToExcalidraw(Model.El e, List<JSONObject> extra,
      Map<String, Bitmap> images, JSONObject files, boolean embedImages) throws Exception {
    float l = Math.min(e.x, e.x + e.w), t = Math.min(e.y, e.y + e.h);
    float w = Math.abs(e.w), h = Math.abs(e.h);
    List<float[]> pts = e.points;
    if (e.type == Model.Type.TRIANGLE && pts.size() < 3) {
      pts = Arrays.asList(new float[]{l + w / 2f, t},
          new float[]{l + w, t + h}, new float[]{l, t + h}, new float[]{l + w / 2f, t});
    }
    boolean pointy = e.type == Model.Type.LINE || e.type == Model.Type.ARROW
        || e.type == Model.Type.FREEDRAW || e.type == Model.Type.TRIANGLE;
    if (pointy && pts.size() > 1) { // Excalidraw: x,y = top-left, points relative
      float pl = 1e9f, pt = 1e9f, pr = -1e9f, pb = -1e9f;
      for (float[] q : pts) {
        pl = Math.min(pl, q[0]); pr = Math.max(pr, q[0]);
        pt = Math.min(pt, q[1]); pb = Math.max(pb, q[1]);
      }
      l = pl; t = pt; w = pr - pl; h = pb - pt;
    }
    JSONObject o = new JSONObject();
    o.put("id", e.id); o.put("type", exType(e.type));
    o.put("x", l); o.put("y", t); o.put("width", w); o.put("height", h);
    o.put("angle", 0);
    o.put("strokeColor", hex(e.stroke));
    o.put("backgroundColor", e.fill == 0 ? "transparent" : hex(e.fill));
    o.put("fillStyle", "solid");
    o.put("strokeWidth", Math.max(1, Math.round(e.strokeWidth)));
    o.put("strokeStyle", e.dashed ? "dashed" : "solid");
    o.put("roughness", 1);
    o.put("opacity", Math.max(0, Math.min(100, Math.round((e.stroke >>> 24) * 100f / 255f))));
    o.put("groupIds", new JSONArray());
    o.put("frameId", JSONObject.NULL);
    o.put("roundness", e.type == Model.Type.RECT || e.type == Model.Type.STICKY
        ? new JSONObject().put("type", 3) : JSONObject.NULL);
    o.put("seed", e.id == null ? 1 : e.id.hashCode());
    o.put("version", 1); o.put("versionNonce", e.id == null ? 1 : e.id.hashCode() * 31);
    o.put("isDeleted", false);
    o.put("boundElements", JSONObject.NULL);
    o.put("updated", System.currentTimeMillis());
    o.put("link", JSONObject.NULL); o.put("locked", false);
    // Exact native restore data (ignored by other Excalidraw clients).
    o.put("customData", new JSONObject().put("studylab", new JSONObject()
        .put("type", e.type.name()).put("stroke", e.stroke).put("fill", e.fill)
        .put("sw", e.strokeWidth).put("fs", e.fontSize).put("dashed", e.dashed)));
    switch (e.type) {
      case TEXT:
        o.put("fontSize", e.fontSize); o.put("fontFamily", 1);
        o.put("text", e.text == null ? "" : e.text);
        o.put("originalText", e.text == null ? "" : e.text);
        o.put("textAlign", "left"); o.put("verticalAlign", "top");
        o.put("containerId", JSONObject.NULL); o.put("lineHeight", 1.25);
        break;
      case LINE: case ARROW: case FREEDRAW: case TRIANGLE: {
        JSONArray p = new JSONArray();
        for (float[] q : pts) p.put(new JSONArray().put(q[0] - l).put(q[1] - t));
        o.put("points", p);
        o.put("lastCommittedPoint", JSONObject.NULL);
        if (e.type == Model.Type.ARROW || e.type == Model.Type.LINE) {
          o.put("startBinding", JSONObject.NULL); o.put("endBinding", JSONObject.NULL);
          o.put("startArrowhead", JSONObject.NULL);
          o.put("endArrowhead", e.type == Model.Type.ARROW ? "arrow" : JSONObject.NULL);
        } else { o.put("pressures", new JSONArray()); o.put("simulatePressure", true); }
        break;
      }
      case IMAGE: {
        o.put("fileId", e.id); o.put("status", "saved");
        o.put("scale", new JSONArray().put(1).put(1)); o.put("crop", JSONObject.NULL);
        Bitmap bmp = images == null ? null : images.get(e.id);
        if (embedImages && bmp != null && files != null && !files.has(e.id)) {
          ByteArrayOutputStream bos = new ByteArrayOutputStream();
          if (bmp.compress(Bitmap.CompressFormat.PNG, 100, bos))
            files.put(e.id, new JSONObject().put("mimeType", MIME_PNG).put("id", e.id)
                .put("dataURL", "data:image/png;base64,"
                    + Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP))
                .put("created", System.currentTimeMillis()));
        }
        break;
      }
      case FRAME:
        o.put("name", e.text == null || e.text.isEmpty() ? JSONObject.NULL : e.text);
        break;
      default: break;
    }
    // Shape label -> container-bound text element (real Excalidraw structure).
    boolean labelled = e.text != null && !e.text.isEmpty()
        && e.type != Model.Type.TEXT && e.type != Model.Type.FRAME
        && e.type != Model.Type.IMAGE && !pointy;
    if (labelled && extra != null) {
      String labelId = e.id + "-label";
      o.put("boundElements", new JSONArray()
          .put(new JSONObject().put("id", labelId).put("type", "text")));
      JSONObject lab = new JSONObject(o.toString()); // clone common fields
      lab.put("id", labelId); lab.put("type", "text");
      lab.put("x", l + 8); lab.put("y", t + Math.max(0, h / 2f - 13));
      lab.put("width", Math.max(10, w - 16)); lab.put("height", 26);
      lab.put("backgroundColor", "transparent"); lab.put("roundness", JSONObject.NULL);
      lab.put("boundElements", JSONObject.NULL); lab.remove("customData");
      lab.put("fontSize", 20); lab.put("fontFamily", 1);
      lab.put("text", e.text); lab.put("originalText", e.text);
      lab.put("textAlign", "center"); lab.put("verticalAlign", "middle");
      lab.put("containerId", e.id); lab.put("lineHeight", 1.25);
      extra.add(lab);
    }
    return o;
  }

  static JSONArray elsToExcalidraw(List<Model.El> els, Map<String, Bitmap> images,
      JSONObject files, boolean embedImages) throws Exception {
    JSONArray out = new JSONArray();
    for (Model.El e : els) {
      List<JSONObject> extra = new ArrayList<>();
      out.put(elToExcalidraw(e, extra, images, files, embedImages));
      for (JSONObject x : extra) out.put(x);
    }
    return out;
  }

  /** Excalidraw (or legacy native) element objects -> native elements. */
  static List<Model.El> elsFromJsonArray(JSONArray a) {
    List<Model.El> out = new ArrayList<>();
    if (a == null) return out;
    Map<String, Model.El> byId = new LinkedHashMap<>();
    List<JSONObject> boundTexts = new ArrayList<>();
    for (int i = 0; i < a.length(); i++) {
      JSONObject o = a.optJSONObject(i);
      if (o == null || o.optBoolean("isDeleted", false)) continue;
      try {
        if (!o.has("width") && o.has("w")) { // legacy native element
          Model.El e = Model.El.fromJson(o); out.add(e); byId.put(e.id, e); continue;
        }
        String containerId = o.isNull("containerId") ? null : o.optString("containerId", null);
        if ("text".equals(o.optString("type")) && containerId != null && !containerId.isEmpty()) {
          boundTexts.add(o); continue; // merged into its container below
        }
        Model.El e = elFromExcalidraw(o);
        if (e != null) { out.add(e); byId.put(e.id, e); }
      } catch (Exception ignored) { /* skip one bad element, keep the rest */ }
    }
    for (JSONObject o : boundTexts) {
      Model.El container = byId.get(o.optString("containerId"));
      if (container != null) container.text = o.optString("text", o.optString("originalText", ""));
      else { // orphan label: keep it as plain text rather than losing it
        try { Model.El e = elFromExcalidraw(o); if (e != null) out.add(e); }
        catch (Exception ignored) {}
      }
    }
    return out;
  }

  private static Model.El elFromExcalidraw(JSONObject o) throws Exception {
    String type = o.optString("type", "rectangle");
    JSONObject custom = o.optJSONObject("customData");
    JSONObject mine = custom == null ? null : custom.optJSONObject("studylab");
    Model.Type t = null;
    if (mine != null) {
      try { t = Model.Type.valueOf(mine.optString("type")); }
      catch (Exception ex) { t = null; }
    }
    if (t == null) {
      switch (type) {
        case "rectangle": t = Model.Type.RECT; break;
        case "ellipse": t = Model.Type.ELLIPSE; break;
        case "diamond": t = Model.Type.DIAMOND; break;
        case "text": t = Model.Type.TEXT; break;
        case "line": t = Model.Type.LINE; break;
        case "arrow": t = Model.Type.ARROW; break;
        case "freedraw": t = Model.Type.FREEDRAW; break;
        case "frame": case "magicframe": t = Model.Type.FRAME; break;
        case "image": t = Model.Type.IMAGE; break;
        default: return null; // embeddable / unknown: not a board element here
      }
    }
    float x = (float) o.optDouble("x", 0), y = (float) o.optDouble("y", 0);
    float w = (float) o.optDouble("width", 0), h = (float) o.optDouble("height", 0);
    Model.El e = new Model.El(t, x, y, w, h);
    e.id = o.optString("id", e.id);
    int opacity = o.optInt("opacity", 100);
    e.stroke = parseColor(o.optString("strokeColor", "#1e1e1e"), 0xFF1E1E1E);
    if (e.stroke != 0 && opacity < 100)
      e.stroke = (Math.round(opacity * 255f / 100f) << 24) | (e.stroke & 0xFFFFFF);
    e.fill = parseColor(o.optString("backgroundColor", "transparent"), 0);
    e.strokeWidth = (float) Math.max(0.5, o.optDouble("strokeWidth", 2));
    e.dashed = "dashed".equals(o.optString("strokeStyle"))
        || "dotted".equals(o.optString("strokeStyle"));
    if (mine != null) { // exact ARGB / widths from our own export
      e.stroke = mine.optInt("stroke", e.stroke);
      e.fill = mine.optInt("fill", e.fill);
      e.strokeWidth = (float) mine.optDouble("sw", e.strokeWidth);
      e.fontSize = (float) mine.optDouble("fs", e.fontSize);
      e.dashed = mine.optBoolean("dashed", e.dashed);
    }
    JSONArray p = o.optJSONArray("points");
    if (p != null) for (int i = 0; i < p.length(); i++) {
      JSONArray q = p.optJSONArray(i);
      if (q != null && q.length() >= 2)
        e.points.add(new float[]{x + (float) q.optDouble(0), y + (float) q.optDouble(1)});
    }
    if (t == Model.Type.TEXT) {
      e.text = o.optString("text", o.optString("originalText", ""));
      e.fontSize = (float) o.optDouble("fontSize", e.fontSize);
    } else if (t == Model.Type.FRAME) {
      e.text = o.isNull("name") ? "" : o.optString("name", "");
    } else if (t == Model.Type.IMAGE) {
      String fileId = o.isNull("fileId") ? null : o.optString("fileId", null);
      if (fileId != null && !fileId.isEmpty()) e.id = fileId; // images map key
    }
    return e;
  }

  // ==========================================================================
  // Scene JSON (.excalidraw) export / import
  // ==========================================================================
  public static String sceneToJson(List<Model.El> els, Map<String, Bitmap> images,
      Options opt, boolean dark) {
    if (opt == null) opt = new Options();
    try {
      JSONObject files = new JSONObject();
      JSONArray elements = elsToExcalidraw(els, images, files, opt.embedImages);
      int bg = opt.background != null ? opt.background : (dark ? 0xFF121212 : 0xFFFFFFFF);
      JSONObject appState = new JSONObject()
          .put("gridSize", JSONObject.NULL)
          .put("viewBackgroundColor", opt.transparent ? "transparent" : hex(bg));
      return new JSONObject().put("type", "excalidraw").put("version", 2)
          .put("source", "studylab-native").put("elements", elements)
          .put("appState", appState).put("files", files).toString(2);
    } catch (Exception ex) { return Model.boardToJson(els); }
  }
  public static String sceneToJson(BoardView board, Options opt) {
    return sceneToJson(board.els, board.images, opt, board.dark);
  }

  /** Parse a scene in Excalidraw or legacy native format. Never throws. */
  public static Scene sceneFromJson(String s) {
    Scene scene = new Scene();
    if (s == null) return scene;
    try {
      String trimmed = s.trim();
      if (trimmed.startsWith("[")) {
        scene.elements.addAll(elsFromJsonArray(new JSONArray(trimmed)));
        return scene;
      }
      JSONObject root = new JSONObject(trimmed);
      scene.source = root.optString("source", "");
      scene.elements.addAll(elsFromJsonArray(root.optJSONArray("elements")));
      JSONObject files = root.optJSONObject("files");
      if (files != null) scene.files = files;
      JSONObject appState = root.optJSONObject("appState");
      if (appState != null && appState.has("viewBackgroundColor")) {
        int bg = parseColor(appState.optString("viewBackgroundColor"), 0);
        scene.background = bg == 0 ? null : bg;
      }
    } catch (Exception ignored) { /* garbage in -> empty scene out */ }
    return scene;
  }

  /** Sniff a JSON document: scene / library / chats / native library. */
  public static Kind detectKind(String s) {
    if (s == null) return Kind.UNKNOWN;
    try {
      String t = s.trim();
      if (t.startsWith("[")) return Kind.SCENE;
      JSONObject o = new JSONObject(t);
      String type = o.optString("type", "");
      if (type.equals("excalidrawlib") || o.has("libraryItems") || o.has("library"))
        return Kind.LIBRARY;
      if (type.equals("studylab-chats") || o.has("chats") || o.has("boards"))
        return Kind.CHATS;
      if (o.has("items")) return Kind.NATIVE_LIBRARY;
      if (type.equals("excalidraw") || o.has("elements")) return Kind.SCENE;
    } catch (Exception ignored) {}
    return Kind.UNKNOWN;
  }

  // ==========================================================================
  // SVG (full fidelity, from element bounds)
  // ==========================================================================
  public static String svgFor(BoardView board, Options opt) {
    return svgForElements(board.els, opt, board.images, board.dark);
  }
  public static String svgForElements(List<Model.El> els, Options opt) {
    return svgForElements(els, opt, null, false);
  }
  public static String svgForElements(List<Model.El> els, Options opt,
      Map<String, Bitmap> images, boolean dark) {
    if (opt == null) opt = new Options();
    float[] b = els.isEmpty() ? new float[]{0, 0, 1200, 800} : LibraryStore.bounds(els);
    float pad = Math.max(0, opt.padding);
    float vx = b[0] - pad, vy = b[1] - pad;
    float vw = Math.max(1, (b[2] - b[0]) + 2 * pad), vh = Math.max(1, (b[3] - b[1]) + 2 * pad);
    StringBuilder sb = new StringBuilder();
    sb.append("<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\"")
      .append(String.format(Locale.US,
          " width=\"%.0f\" height=\"%.0f\" viewBox=\"%.1f %.1f %.1f %.1f\">",
          vw, vh, vx, vy, vw, vh));
    if (!opt.transparent) {
      int bg = opt.background != null ? opt.background : (dark ? 0xFF121212 : 0xFFFFFFFF);
      sb.append(String.format(Locale.US,
          "<rect x=\"%.1f\" y=\"%.1f\" width=\"%.1f\" height=\"%.1f\" fill=\"%s\"/>",
          vx, vy, vw, vh, hex(bg)));
    }
    for (Model.El e : els) svgEl(sb, e, images, dark, opt.embedImages);
    return sb.append("</svg>").toString();
  }

  private static String opacityAttr(String name, int argb) {
    int a = argb >>> 24;
    return a >= 255 ? "" : String.format(Locale.US, " %s=\"%.3f\"", name, a / 255f);
  }
  private static String paintAttrs(Model.El e) {
    return String.format(Locale.US,
        " fill=\"%s\"%s stroke=\"%s\"%s stroke-width=\"%.2f\" stroke-linecap=\"round\""
            + " stroke-linejoin=\"round\"%s",
        e.fill == 0 ? "none" : hex(e.fill), opacityAttr("fill-opacity", e.fill),
        hex(e.stroke), opacityAttr("stroke-opacity", e.stroke), e.strokeWidth,
        e.dashed ? " stroke-dasharray=\"8 6\"" : "");
  }
  private static void svgEl(StringBuilder sb, Model.El e, Map<String, Bitmap> images,
      boolean dark, boolean embedImages) {
    float l = Math.min(e.x, e.x + e.w), t = Math.min(e.y, e.y + e.h);
    float w = Math.abs(e.w), h = Math.abs(e.h);
    String pa = paintAttrs(e);
    switch (e.type) {
      case RECT: case STICKY:
        sb.append(String.format(Locale.US,
            "<rect x=\"%.1f\" y=\"%.1f\" width=\"%.1f\" height=\"%.1f\" rx=\"%d\"%s/>",
            l, t, w, h, e.type == Model.Type.STICKY ? 6 : 10, pa));
        break;
      case FRAME:
        sb.append(String.format(Locale.US,
            "<rect x=\"%.1f\" y=\"%.1f\" width=\"%.1f\" height=\"%.1f\"%s/>", l, t, w, h, pa));
        if (e.text != null && !e.text.isEmpty())
          sb.append(String.format(Locale.US,
              "<text x=\"%.1f\" y=\"%.1f\" font-family=\"sans-serif\" font-size=\"14\""
                  + " fill=\"%s\">%s</text>", l, t - 6, hex(e.stroke), esc(e.text)));
        return;
      case ELLIPSE:
        sb.append(String.format(Locale.US,
            "<ellipse cx=\"%.1f\" cy=\"%.1f\" rx=\"%.1f\" ry=\"%.1f\"%s/>",
            l + w / 2, t + h / 2, w / 2, h / 2, pa));
        break;
      case DIAMOND: case TRIANGLE: {
        String pts = e.type == Model.Type.DIAMOND
            ? fmt(l + w / 2, t) + fmt(l + w, t + h / 2) + fmt(l + w / 2, t + h) + fmt(l, t + h / 2)
            : fmt(l + w / 2, t) + fmt(l + w, t + h) + fmt(l, t + h);
        sb.append("<polygon points=\"").append(pts).append('"').append(pa).append("/>");
        break;
      }
      case IMAGE: {
        Bitmap bmp = images == null ? null : images.get(e.id);
        if (embedImages && bmp != null) {
          ByteArrayOutputStream bos = new ByteArrayOutputStream();
          if (bmp.compress(Bitmap.CompressFormat.PNG, 100, bos)) {
            sb.append(String.format(Locale.US,
                "<image x=\"%.1f\" y=\"%.1f\" width=\"%.1f\" height=\"%.1f\""
                    + " href=\"data:image/png;base64,%s\"/>",
                l, t, w, h, Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP)));
            return;
          }
        }
        sb.append(String.format(Locale.US,
            "<rect x=\"%.1f\" y=\"%.1f\" width=\"%.1f\" height=\"%.1f\"%s/>", l, t, w, h, pa));
        break;
      }
      case TEXT: {
        if (e.text == null || e.text.isEmpty()) return;
        String[] lines = e.text.split("\n", -1);
        sb.append(String.format(Locale.US,
            "<text x=\"%.1f\" y=\"%.1f\" font-family=\"sans-serif\" font-size=\"%.1f\""
                + " fill=\"%s\"%s>",
            e.x, e.y + e.fontSize, e.fontSize, hex(e.stroke),
            opacityAttr("fill-opacity", e.stroke)));
        for (int i = 0; i < lines.length; i++)
          sb.append(String.format(Locale.US, "<tspan x=\"%.1f\" dy=\"%s\">%s</tspan>",
              e.x, i == 0 ? "0" : String.format(Locale.US, "%.1f", e.fontSize + 4),
              esc(lines[i])));
        sb.append("</text>");
        return;
      }
      case FREEDRAW: case LINE: case ARROW: {
        if (e.points.size() > 1) {
          sb.append("<path d=\"").append(smoothPathD(e.points)).append('"')
            .append(String.format(Locale.US,
                " fill=\"none\" stroke=\"%s\"%s stroke-width=\"%.2f\" stroke-linecap=\"round\""
                    + " stroke-linejoin=\"round\"%s/>",
                hex(e.stroke), opacityAttr("stroke-opacity", e.stroke), e.strokeWidth,
                e.dashed ? " stroke-dasharray=\"8 6\"" : ""));
          if (e.type == Model.Type.ARROW) {
            float[] a = e.points.get(e.points.size() - 2), z = e.points.get(e.points.size() - 1);
            double ang = Math.atan2(z[1] - a[1], z[0] - a[0]);
            for (int s = -1; s <= 1; s += 2)
              sb.append(String.format(Locale.US,
                  "<path d=\"M%.1f %.1f L%.1f %.1f\" fill=\"none\" stroke=\"%s\""
                      + " stroke-width=\"%.2f\" stroke-linecap=\"round\"/>",
                  z[0], z[1],
                  z[0] - 14 * Math.cos(ang + s * 0.45), z[1] - 14 * Math.sin(ang + s * 0.45),
                  hex(e.stroke), e.strokeWidth));
          }
        }
        return;
      }
      default: break;
    }
    // Centred multi-line shape label (matches BoardView.drawLabel).
    if (e.text != null && !e.text.isEmpty()) {
      int ink = dark && e.fill == 0 ? 0xFFEDEDF2 : 0xFF1E1E1E;
      String[] lines = e.text.split("\n", -1);
      float cy = e.y + e.h / 2f - (lines.length - 1) * 10f + 6f;
      sb.append(String.format(Locale.US,
          "<text x=\"%.1f\" y=\"%.1f\" font-family=\"sans-serif\" font-size=\"17\""
              + " text-anchor=\"middle\" fill=\"%s\">", e.x + e.w / 2f, cy, hex(ink)));
      for (int i = 0; i < lines.length; i++)
        sb.append(String.format(Locale.US, "<tspan x=\"%.1f\" dy=\"%s\">%s</tspan>",
            e.x + e.w / 2f, i == 0 ? "0" : "21", esc(lines[i])));
      sb.append("</text>");
    }
  }
  private static String fmt(float x, float y) {
    return String.format(Locale.US, "%.1f,%.1f ", x, y);
  }
  /** Midpoint-quadratic smoothing, same curve BoardView draws for pencil. */
  private static String smoothPathD(List<float[]> pts) {
    StringBuilder d = new StringBuilder();
    d.append(String.format(Locale.US, "M%.1f %.1f", pts.get(0)[0], pts.get(0)[1]));
    if (pts.size() == 2) {
      d.append(String.format(Locale.US, " L%.1f %.1f", pts.get(1)[0], pts.get(1)[1]));
      return d.toString();
    }
    for (int i = 1; i < pts.size() - 1; i++) {
      float[] q = pts.get(i), nx = pts.get(i + 1);
      d.append(String.format(Locale.US, " Q%.1f %.1f %.1f %.1f",
          q[0], q[1], (q[0] + nx[0]) / 2f, (q[1] + nx[1]) / 2f));
    }
    float[] last = pts.get(pts.size() - 1);
    d.append(String.format(Locale.US, " L%.1f %.1f", last[0], last[1]));
    return d.toString();
  }
  static String esc(String s) {
    return s == null ? "" : s.replace("&", "&amp;").replace("<", "&lt;")
        .replace(">", "&gt;").replace("\"", "&quot;");
  }

  // ==========================================================================
  // PNG
  // ==========================================================================
  /**
   * Render the drawing (not the viewport) to a Bitmap: elements are copied and
   * shifted so the whole drawing fits with padding, whatever its board
   * coordinates. Selection/grid/welcome are suppressed; board state is
   * restored even on failure. Caller recycles.
   */
  public static Bitmap renderPngBitmap(BoardView board, Options opt) {
    if (opt == null) opt = new Options();
    float pad = Math.max(0, opt.padding);
    float[] b = board.els.isEmpty() ? new float[]{0, 0, 1160, 760}
        : LibraryStore.bounds(board.els);
    int w = clamp((int) Math.ceil(b[2] - b[0] + 2 * pad), 64, 8192);
    int h = clamp((int) Math.ceil(b[3] - b[1] + 2 * pad), 64, 8192);
    List<Model.El> savedEls = board.els;
    Model.El savedSel = board.selected;
    boolean savedGrid = board.grid;
    Bitmap bmp;
    try {
      // renderBitmap draws at camX=camY=20, zoom=1: shift copies to match.
      float dx = pad - 20f - b[0], dy = pad - 20f - b[1];
      List<Model.El> shifted = new ArrayList<>();
      for (Model.El e : savedEls) { Model.El c = e.copy(); c.move(dx, dy); shifted.add(c); }
      board.els = shifted; board.selected = null; board.grid = false;
      bmp = board.renderBitmap(w, h);
    } finally {
      board.els = savedEls; board.selected = savedSel; board.grid = savedGrid;
      board.invalidate();
    }
    if (opt.transparent) keyOutBackground(bmp, board.dark ? 0xFF121212 : 0xFFFBFBFC);
    else if (opt.background != null)
      recolorBackground(bmp, board.dark ? 0xFF121212 : 0xFFFBFBFC, opt.background);
    float scale = Math.max(0.25f, Math.min(4f, opt.scale));
    if (scale != 1f) {
      Bitmap scaled = Bitmap.createScaledBitmap(bmp,
          Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)), true);
      if (scaled != bmp) bmp.recycle();
      bmp = scaled;
    }
    return bmp;
  }
  private static void keyOutBackground(Bitmap bmp, int bg) {
    int w = bmp.getWidth(), h = bmp.getHeight();
    int[] px = new int[w * h];
    bmp.getPixels(px, 0, w, 0, 0, w, h);
    for (int i = 0; i < px.length; i++) if (px[i] == bg) px[i] = 0;
    bmp.setPixels(px, 0, w, 0, 0, w, h);
  }
  private static void recolorBackground(Bitmap bmp, int from, int to) {
    int w = bmp.getWidth(), h = bmp.getHeight();
    int[] px = new int[w * h];
    bmp.getPixels(px, 0, w, 0, 0, w, h);
    for (int i = 0; i < px.length; i++) if (px[i] == from) px[i] = to;
    bmp.setPixels(px, 0, w, 0, 0, w, h);
  }
  public static byte[] pngBytes(BoardView board, Options opt) throws IOException {
    Bitmap bmp = renderPngBitmap(board, opt);
    try {
      ByteArrayOutputStream bos = new ByteArrayOutputStream();
      if (!bmp.compress(Bitmap.CompressFormat.PNG, 100, bos))
        throw new IOException("PNG encode failed");
      return bos.toByteArray();
    } finally { bmp.recycle(); }
  }

  // ==========================================================================
  // Export to app files / SAF documents
  // ==========================================================================
  public static File exportPng(Context c, BoardView board, String name, Options opt)
      throws IOException {
    return writeBytes(c, fileName(name, "png"), pngBytes(board, opt));
  }
  public static File exportPng(Context c, BoardView board, String name) throws IOException {
    return exportPng(c, board, name, null);
  }
  public static File exportPng(Context c, BoardView board) throws IOException {
    return exportPng(c, board, null, null);
  }
  public static File exportSvg(Context c, BoardView board, String name, Options opt)
      throws IOException {
    return writeText(c, fileName(name, "svg"), svgFor(board, opt));
  }
  public static File exportSvg(Context c, BoardView board, String name) throws IOException {
    return exportSvg(c, board, name, null);
  }
  public static File exportSvg(Context c, BoardView board) throws IOException {
    return exportSvg(c, board, null, null);
  }
  /** Scene JSON as a real .excalidraw file. */
  public static File exportScene(Context c, BoardView board, String name, Options opt)
      throws IOException {
    return writeText(c, fileName(name, EXT_SCENE), sceneToJson(board, opt));
  }
  public static File exportScene(Context c, BoardView board, String name) throws IOException {
    return exportScene(c, board, name, null);
  }
  /** Back-compat: JSON export, now real Excalidraw scene format. */
  public static File exportJson(Context c, BoardView board, String name) throws IOException {
    return writeText(c, fileName(name, "json"), sceneToJson(board, null));
  }
  public static File exportJson(Context c, BoardView board) throws IOException {
    return exportJson(c, board, null);
  }
  /** User library as a real .excalidrawlib file. */
  public static File exportLibrary(Context c, LibraryStore store, String name)
      throws IOException {
    return writeText(c, fileName(name, EXT_LIBRARY), store.exportLibraryJson());
  }
  /** All chats/boards (+ tombstones) as one JSON file. */
  public static File exportChats(Context c, LibraryStore.BoardStore store, String name)
      throws IOException {
    return writeText(c, fileName(name, "json"), store.exportJson());
  }

  static File writeText(Context c, String name, String text) throws IOException {
    return writeBytes(c, name, text.getBytes(StandardCharsets.UTF_8));
  }
  static File writeBytes(Context c, String name, byte[] bytes) throws IOException {
    File f = new File(exportDir(c), name);
    writeAtomic(f, bytes);
    return f;
  }
  /** Write via temp file + rename so a crash never leaves a half file. */
  static void writeAtomic(File f, byte[] bytes) throws IOException {
    File parent = f.getParentFile();
    if (parent != null && !parent.exists()) parent.mkdirs();
    File tmp = new File(parent, f.getName() + ".tmp");
    try (FileOutputStream out = new FileOutputStream(tmp)) {
      out.write(bytes); out.flush(); out.getFD().sync();
    }
    if (!tmp.renameTo(f)) {
      try (FileOutputStream out = new FileOutputStream(f)) {
        out.write(bytes); out.flush(); out.getFD().sync();
      }
      tmp.delete();
    }
  }

  /** SAF "Save to…" intent; result Uri -> {@link #writeToUri}. */
  public static Intent createDocumentIntent(String mime, String suggestedName) {
    return new Intent(Intent.ACTION_CREATE_DOCUMENT)
        .addCategory(Intent.CATEGORY_OPENABLE)
        .setType(mime == null ? "*/*" : mime)
        .putExtra(Intent.EXTRA_TITLE, suggestedName);
  }
  public static void writeToUri(Context c, Uri uri, byte[] bytes) throws IOException {
    try (OutputStream out = c.getContentResolver().openOutputStream(uri, "wt")) {
      if (out == null) throw new IOException("cannot open " + uri);
      out.write(bytes); out.flush();
    }
  }
  public static void writeToUri(Context c, Uri uri, String text) throws IOException {
    writeToUri(c, uri, text.getBytes(StandardCharsets.UTF_8));
  }

  // ==========================================================================
  // Share via ACTION_SEND
  // ==========================================================================
  /** Share helpers never throw checked exceptions; false = export/share failed. */
  public static boolean sharePng(Context c, BoardView board, Options opt) {
    try { return share(c, exportPng(c, board, null, opt), MIME_PNG); }
    catch (Exception e) { return false; }
  }
  public static boolean sharePng(Context c, BoardView board) {
    return sharePng(c, board, null);
  }
  public static boolean shareSvg(Context c, BoardView board, Options opt) {
    try { return share(c, exportSvg(c, board, null, opt), MIME_SVG); }
    catch (Exception e) { return false; }
  }
  public static boolean shareSvg(Context c, BoardView board) {
    return shareSvg(c, board, null);
  }
  public static boolean shareJson(Context c, BoardView board) {
    try { return share(c, exportJson(c, board), MIME_JSON); }
    catch (Exception e) { return false; }
  }
  public static boolean shareScene(Context c, BoardView board) {
    try { return share(c, exportScene(c, board, null), MIME_EXCALIDRAW); }
    catch (Exception e) { return false; }
  }
  public static boolean shareLibrary(Context c, LibraryStore store) {
    try { return share(c, exportLibrary(c, store, "library"), MIME_LIBRARY); }
    catch (Exception e) { return false; }
  }
  public static boolean shareChats(Context c, LibraryStore.BoardStore store) {
    try { return share(c, exportChats(c, store, "chats"), MIME_JSON); }
    catch (Exception e) { return false; }
  }

  /** Stage file in cacheDir/share and fire a chooser ACTION_SEND with a granted Uri. */
  public static boolean share(Context c, File file, String mime) throws IOException {
    File staged = ShareProvider.stage(c, file);
    Uri uri = ShareProvider.uriFor(staged.getName());
    Intent send = new Intent(Intent.ACTION_SEND)
        .setType(mime != null ? mime : mimeFor(file.getName()))
        .putExtra(Intent.EXTRA_STREAM, uri)
        .putExtra(Intent.EXTRA_SUBJECT, staged.getName())
        .putExtra(Intent.EXTRA_TITLE, staged.getName())
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    send.setClipData(ClipData.newUri(c.getContentResolver(), staged.getName(), uri));
    Intent chooser = Intent.createChooser(send, "Share board");
    chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    if (!(c instanceof Activity)) chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    c.startActivity(chooser);
    return true;
  }

  /** Share several files at once (e.g. PNG + .excalidraw). */
  public static boolean shareFiles(Context c, List<File> files, String mime) {
    try {
      ArrayList<Uri> uris = new ArrayList<>();
      for (File f : files) uris.add(ShareProvider.uriFor(ShareProvider.stage(c, f).getName()));
      if (uris.isEmpty()) return false;
      Intent send = new Intent(Intent.ACTION_SEND_MULTIPLE)
          .setType(mime == null ? "*/*" : mime)
          .putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris)
          .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      ClipData clip = ClipData.newUri(c.getContentResolver(), "board", uris.get(0));
      for (int i = 1; i < uris.size(); i++) clip.addItem(new ClipData.Item(uris.get(i)));
      send.setClipData(clip);
      Intent chooser = Intent.createChooser(send, "Share board");
      chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      if (!(c instanceof Activity)) chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      c.startActivity(chooser);
      return true;
    } catch (Exception e) { return false; }
  }

  /** Stage text (SVG / JSON / .excalidraw / .excalidrawlib) and share it. */
  public static boolean shareText(Context c, String fileName, String mime, String text) {
    try {
      File staged = ShareProvider.stageText(c, fileName, text);
      return share(c, staged, mime);
    } catch (Exception e) { return false; }
  }

  public static String mimeFor(String fileName) {
    if (fileName == null) return "*/*";
    String n = fileName.toLowerCase(Locale.ROOT);
    if (n.endsWith(".png")) return MIME_PNG;
    if (n.endsWith(".svg")) return MIME_SVG;
    if (n.endsWith(".json") || n.endsWith(".excalidraw") || n.endsWith(".excalidrawlib"))
      return MIME_JSON;
    if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
    if (n.endsWith(".log") || n.endsWith(".txt")) return "text/plain";
    return "*/*";
  }

  // ==========================================================================
  // Import / open
  // ==========================================================================
  /** Intent for picking a board / library / chats file (result Uri -> import*). */
  public static Intent importIntent() {
    return new Intent(Intent.ACTION_OPEN_DOCUMENT)
        .addCategory(Intent.CATEGORY_OPENABLE)
        .setType("*/*")
        .putExtra(Intent.EXTRA_MIME_TYPES,
            new String[]{MIME_JSON, "text/plain", "application/octet-stream"});
  }

  public static String readText(InputStream in) throws IOException {
    return new String(LibraryStore.readAll(in), StandardCharsets.UTF_8);
  }
  public static String readText(Context c, Uri uri) throws IOException {
    try (InputStream in = c.getContentResolver().openInputStream(uri)) {
      if (in == null) throw new IOException("cannot open " + uri);
      return readText(in);
    }
  }

  public static List<Model.El> importJson(InputStream in) throws IOException {
    return sceneFromJson(readText(in)).elements;
  }
  public static List<Model.El> importJson(Context c, Uri uri) throws IOException {
    return sceneFromJson(readText(c, uri)).elements;
  }
  public static Scene importScene(InputStream in) throws IOException {
    return sceneFromJson(readText(in));
  }
  public static Scene importScene(Context c, Uri uri) throws IOException {
    return sceneFromJson(readText(c, uri));
  }

  /** Decode embedded scene images into the board's image map. Returns count. */
  public static int loadSceneImages(BoardView board, Scene scene) {
    int n = 0;
    Iterator<String> keys = scene.files.keys();
    while (keys.hasNext()) {
      String id = keys.next();
      JSONObject f = scene.files.optJSONObject(id);
      String data = f == null ? null : f.optString("dataURL", null);
      if (data == null) continue;
      int comma = data.indexOf(',');
      if (comma < 0) continue;
      try {
        byte[] bytes = Base64.decode(data.substring(comma + 1), Base64.DEFAULT);
        Bitmap bmp = android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        if (bmp != null) { board.images.put(id, bmp); n++; }
      } catch (Exception ignored) {}
    }
    return n;
  }

  /** Import and add to the board as one undo step. Returns elements added. */
  public static List<Model.El> importInto(BoardView board, InputStream in) throws IOException {
    Scene scene = importScene(in);
    loadSceneImages(board, scene);
    if (!scene.elements.isEmpty()) board.addEls(scene.elements);
    return scene.elements;
  }
  public static List<Model.El> importInto(Context c, BoardView board, Uri uri)
      throws IOException {
    Scene scene = importScene(c, uri);
    loadSceneImages(board, scene);
    if (!scene.elements.isEmpty()) board.addEls(scene.elements);
    return scene.elements;
  }
  /** Replace the board with an imported scene (Open…), one undo step. */
  public static Scene openInto(BoardView board, String json) {
    Scene scene = sceneFromJson(json);
    loadSceneImages(board, scene);
    board.snapshot();
    board.els = new ArrayList<>(scene.elements);
    board.selected = null;
    board.changed();
    return scene;
  }

  // ---- helpers ----------------------------------------------------------------
  private static int clamp(int v, int lo, int hi) { return Math.max(lo, Math.min(hi, v)); }

  /** Sanitised "name.ext", or timestamped "board-yyyyMMdd-HHmmss.ext" when blank. */
  static String fileName(String name, String ext) {
    String base = name == null ? "" : name.trim()
        .replaceAll("(?i)\\.(png|svg|json|excalidraw|excalidrawlib)$", "")
        .replaceAll("[^A-Za-z0-9._-]+", "-")
        .replaceAll("^-+|-+$", "")
        .replaceAll("^\\.+", "");
    if (base.isEmpty())
      base = "board-" + new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date());
    if (base.length() > 80) base = base.substring(0, 80);
    return base + "." + ext;
  }
}
