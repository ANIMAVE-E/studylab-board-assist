package in.neotech.studylab.board.nativeapp;
import android.content.Context; import android.net.Uri;
import java.io.*; import java.nio.charset.StandardCharsets; import java.security.MessageDigest;
import java.util.*;
import org.json.*;

/**
 * Offline storage: board library + multi-chat / multi-board persistence.
 * No WebView, no network, no dependencies beyond org.json (in android.jar).
 *
 * <p><b>Library</b> ({@code filesDir/library.json}): built-in shapes / icons /
 * diagram templates plus user items. Every item is a list of {@link Model.El}
 * in template coordinates (origin at the item's top-left); {@link #insert}
 * returns fresh copies with new ids, centred on a board point, ready for
 * {@code BoardView.addEls}. Real {@code .excalidrawlib} files import/export
 * (v2 {@code libraryItems} and legacy v1 {@code library} arrays, plus a scene
 * file as a single item and this app's own native library format). Imports
 * de-duplicate by id and by content, and respect delete tombstones so a
 * removed item does not resurrect from a re-import or a later sync. Every
 * add/remove/import is recorded in a persisted change log
 * ({@link #drainChanges}) so the model can be informed of library changes
 * automatically on its next online turn (offline checklist E8).
 * {@link #tiles} supplies sidebar tile data: name/category/size plus preview
 * elements pre-scaled into a tile box (and an SVG preview on request).
 *
 * <p><b>Chats &amp; boards</b> ({@link BoardStore}, {@code filesDir/chats.json}):
 * each chat owns its messages, its own board drawing and its settings; each
 * standalone board owns its drawing. Deleting one chat/board deletes only
 * that one and leaves a tombstone, so it stays deleted after kill/relaunch,
 * after importing an older export, and after a sync merge (checklist G4/K10).
 * Export/import merges by {@code updatedAt} with tombstones winning ties —
 * existing chats are never wiped or duplicated by an import (F5).
 *
 * <p>Both files are written atomically (temp + fsync + rename) with a
 * {@code .bak} copy of the previous good file; a corrupt main file falls back
 * to the backup instead of starting empty.
 */
public class LibraryStore {
  public static final String CAT_SHAPES = "Shapes";
  public static final String CAT_ICONS = "Icons";
  public static final String CAT_TEMPLATES = "Diagram templates";
  public static final String CAT_MINE = "My Library";
  private static final String FILE = "library.json";
  private static final int MAX_CHANGES = 200;
  private static final int MAX_IMPORT_BYTES = 32 * 1024 * 1024;

  public static class Item {
    public final String id, name, category;
    public final boolean builtin;
    public final long createdAt;
    public long updatedAt;
    /** Where it came from: "builtin", "user", "import", "duplicate". */
    public String source = "user";
    /** Template elements, origin at top-left. Treat as read-only; use insert(). */
    public final List<Model.El> elements;
    Item(String id, String name, String category, boolean builtin, long createdAt,
        List<Model.El> els) {
      this.id = id; this.name = name; this.category = category;
      this.builtin = builtin; this.createdAt = createdAt; this.updatedAt = createdAt;
      this.elements = els;
      if (builtin) source = "builtin";
    }
    public float width() { float[] b = bounds(elements); return b[2] - b[0]; }
    public float height() { float[] b = bounds(elements); return b[3] - b[1]; }
    public int elementCount() { return elements.size(); }
  }

  /** Sidebar tile data for one item: identity + preview scaled into a box. */
  public static class Tile {
    public final Item item;
    public final String id, name, category;
    public final boolean builtin, deletable;
    public final float width, height, aspect;   // template units
    public final int elementCount;
    /** Preview copies fitted into the tile box (origin top-left). */
    public final List<Model.El> previewEls;
    public final float box;
    Tile(Item item, float box) {
      this.item = item; this.id = item.id; this.name = item.name;
      this.category = item.category; this.builtin = item.builtin;
      this.deletable = !item.builtin;
      this.width = Math.max(1, item.width()); this.height = Math.max(1, item.height());
      this.aspect = width / height; this.elementCount = item.elementCount();
      this.box = box;
      this.previewEls = fitPreview(item.elements, box);
    }
    /** SVG preview of the tile (transparent background), for export/debug. */
    public String svg() {
      return Exporter.svgForElements(previewEls,
          new Exporter.Options().padding(0).transparent(true));
    }
  }

  /** Outcome of a library import: what landed and what was skipped, and why. */
  public static class ImportResult {
    public int added, skippedDuplicates, skippedTombstoned, skippedEmpty;
    public final List<Item> items = new ArrayList<>();
    public int total() {
      return added + skippedDuplicates + skippedTombstoned + skippedEmpty;
    }
  }

  private final File file;
  private final List<Item> user = new ArrayList<>();
  private final Map<String, Long> tombstones = new LinkedHashMap<>(); // id -> deletedAt
  private final JSONArray changes = new JSONArray();                  // pending model notice

  public LibraryStore(Context c) {
    this(c.getApplicationContext().getFilesDir());
  }
  public LibraryStore(File dir) {
    file = new File(dir, FILE);
    reload();
  }

  // ---- listing --------------------------------------------------------------
  /** Built-ins first (Shapes, Icons, Templates), then user items, newest last. */
  public synchronized List<Item> list() {
    List<Item> out = builtins(); out.addAll(user); return out;
  }
  /** Alias for {@link #list()}. */
  public synchronized List<Item> all() { return list(); }
  public synchronized List<Item> list(String category) {
    List<Item> out = new ArrayList<>();
    for (Item i : list()) if (i.category.equals(category)) out.add(i);
    return out;
  }
  public synchronized List<Item> userItems() { return new ArrayList<>(user); }
  public synchronized List<String> categories() {
    LinkedHashSet<String> out = new LinkedHashSet<>(
        Arrays.asList(CAT_SHAPES, CAT_ICONS, CAT_TEMPLATES, CAT_MINE));
    for (Item i : user) out.add(i.category); // imported categories stay visible
    return new ArrayList<>(out);
  }
  public synchronized Map<String, Integer> countsByCategory() {
    Map<String, Integer> out = new LinkedHashMap<>();
    for (String cat : categories()) out.put(cat, 0);
    for (Item i : list()) out.put(i.category, out.getOrDefault(i.category, 0) + 1);
    return out;
  }
  public synchronized Item byId(String id) {
    if (id == null) return null;
    for (Item i : list()) if (i.id.equals(id)) return i;
    return null;
  }
  /** Case-insensitive search over name + category. Blank query = everything. */
  public synchronized List<Item> search(String query) {
    if (query == null || query.trim().isEmpty()) return list();
    String q = query.trim().toLowerCase(Locale.ROOT);
    List<Item> out = new ArrayList<>();
    for (Item i : list())
      if (i.name.toLowerCase(Locale.ROOT).contains(q)
          || i.category.toLowerCase(Locale.ROOT).contains(q)) out.add(i);
    return out;
  }

  // ---- harness lookup / inventory (insert-library, observe) ------------------
  /** 1-based item in list() order (the numbering shown to the model). */
  public synchronized Item itemAt(int oneBased) {
    List<Item> all = list();
    return oneBased >= 1 && oneBased <= all.size() ? all.get(oneBased - 1) : null;
  }
  /** Resolve an insert-library argument: number, exact id, exact name, then
   *  first case-insensitive name/category match. Null when nothing matches. */
  public synchronized Item findItem(String arg) {
    if (arg == null || arg.trim().isEmpty()) return null;
    String q = arg.trim();
    try { Item byNum = itemAt(Integer.parseInt(q)); if (byNum != null) return byNum; }
    catch (NumberFormatException ignored) {}
    Item byId = byId(q); if (byId != null) return byId;
    for (Item i : list()) if (i.name.equalsIgnoreCase(q)) return i;
    List<Item> hits = search(q);
    return hits.isEmpty() ? null : hits.get(0);
  }
  /** One-line composition summary: kinds, colours, texts (model awareness). */
  public static String summaryOf(Item item) {
    Map<String, Integer> kinds = new LinkedHashMap<>();
    LinkedHashSet<String> colours = new LinkedHashSet<>();
    List<String> texts = new ArrayList<>();
    for (Model.El e : item.elements) {
      kinds.merge(e.type.name().toLowerCase(Locale.ROOT), 1, Integer::sum);
      colours.add(String.format("#%06X", e.stroke & 0xFFFFFF));
      if (e.fill != 0) colours.add(String.format("#%06X", e.fill & 0xFFFFFF));
      if (e.text != null && !e.text.trim().isEmpty() && texts.size() < 4)
        texts.add("\"" + e.text.trim().replace("\n", " ") + "\"");
    }
    return kinds + " " + Math.round(item.width()) + "x" + Math.round(item.height())
        + " colours=" + colours + (texts.isEmpty() ? "" : " texts=" + texts);
  }
  /** Paged library inventory for the model: "N. name [category] summary".
   *  Page is 1-based; pageSize 60 matches the web awareness paging. */
  public synchronized String inventoryText(int page, int pageSize) {
    List<Item> all = list();
    int size = pageSize <= 0 ? 60 : pageSize;
    int from = Math.max(0, (Math.max(1, page) - 1) * size);
    if (from >= all.size())
      return "Library page " + page + ": empty (" + all.size() + " items total).";
    StringBuilder sb = new StringBuilder("Library items " + (from + 1) + "-"
        + Math.min(all.size(), from + size) + " of " + all.size() + ":\n");
    for (int i = from; i < Math.min(all.size(), from + size); i++) {
      Item it = all.get(i);
      sb.append(i + 1).append(". ").append(it.name).append(" [")
        .append(it.category).append("] id=").append(it.id).append(" ")
        .append(summaryOf(it)).append("\n");
    }
    if (from + size < all.size())
      sb.append("More: [[observe: library ").append(page + 1).append("]]\n");
    return sb.toString();
  }

  // ---- tiles ------------------------------------------------------------------
  public synchronized List<Tile> tiles() { return tiles(null, 96f); }
  public synchronized List<Tile> tiles(String category) { return tiles(category, 96f); }
  /** Tiles for a category (null = all), previews fitted into a {@code box}px square. */
  public synchronized List<Tile> tiles(String category, float box) {
    List<Tile> out = new ArrayList<>();
    for (Item i : category == null ? list() : list(category)) out.add(new Tile(i, box));
    return out;
  }
  public synchronized List<Tile> searchTiles(String query, float box) {
    List<Tile> out = new ArrayList<>();
    for (Item i : search(query)) out.add(new Tile(i, box));
    return out;
  }
  /** Copies of els scaled/translated to fit a box x box square with padding. */
  static List<Model.El> fitPreview(List<Model.El> els, float box) {
    float pad = Math.max(2, box * 0.06f);
    float[] b = bounds(els);
    float w = Math.max(1, b[2] - b[0]), h = Math.max(1, b[3] - b[1]);
    float s = Math.min((box - 2 * pad) / w, (box - 2 * pad) / h);
    float dx = (box - w * s) / 2f - b[0] * s, dy = (box - h * s) / 2f - b[1] * s;
    List<Model.El> out = new ArrayList<>();
    for (Model.El e : els) {
      Model.El c = e.copy();
      c.x = c.x * s + dx; c.y = c.y * s + dy; c.w *= s; c.h *= s;
      c.fontSize = Math.max(4, c.fontSize * s);
      c.strokeWidth = Math.max(0.6f, c.strokeWidth * Math.min(1, s + 0.35f));
      for (float[] q : c.points) { q[0] = q[0] * s + dx; q[1] = q[1] * s + dy; }
      out.add(c);
    }
    return out;
  }

  // ---- insert -------------------------------------------------------------------
  /** Fresh copies of the item's elements, centred on board point (cx, cy), new ids. */
  public List<Model.El> insert(Item item, float cx, float cy) {
    if (item == null) return new ArrayList<>();
    float[] b = bounds(item.elements);
    float dx = cx - (b[0] + b[2]) / 2f, dy = cy - (b[1] + b[3]) / 2f;
    List<Model.El> out = new ArrayList<>();
    for (Model.El e : item.elements) {
      Model.El c = e.copy(); c.id = UUID.randomUUID().toString(); c.move(dx, dy); out.add(c);
    }
    return out;
  }
  /** Insert at the centre of the board's current viewport (one undo step). */
  public List<Model.El> insertInto(BoardView board, Item item) {
    float cx = (board.getWidth() / 2f - board.camX) / board.zoom;
    float cy = (board.getHeight() / 2f - board.camY) / board.zoom;
    List<Model.El> els = insert(item, cx, cy);
    if (!els.isEmpty()) board.addEls(els);
    return els;
  }
  /** Fresh copies with the item's top-left at board point (x, y), new ids. */
  public List<Model.El> instantiate(Item item, float x, float y) {
    if (item == null) return new ArrayList<>();
    float[] b = bounds(item.elements);
    List<Model.El> out = new ArrayList<>();
    for (Model.El e : item.elements) {
      Model.El c = e.copy(); c.id = UUID.randomUUID().toString();
      c.move(x - b[0], y - b[1]); out.add(c);
    }
    return out;
  }

  // ---- user items: save / rename / duplicate / delete ---------------------------
  /** Save a single element (e.g. the current selection) under an auto name. */
  public Item save(Model.El el) {
    if (el == null) return null;
    String name = el.text != null && !el.text.trim().isEmpty()
        ? el.text.trim().split("\n")[0] : el.type.name().toLowerCase(Locale.ROOT);
    return save(name, CAT_MINE, Collections.singletonList(el));
  }
  public Item save(String name, List<Model.El> els) { return save(name, CAT_MINE, els); }

  /** Save a copy of els (normalised to origin) as a user item. Null if empty. */
  public synchronized Item save(String name, String category, List<Model.El> els) {
    if (els == null || els.isEmpty()) return null;
    Item item = new Item(UUID.randomUUID().toString(),
        cleanName(name, "Untitled"), cleanName(category, CAT_MINE),
        false, System.currentTimeMillis(), normalisedCopy(els));
    user.add(item);
    recordChange("add", item);
    persist();
    return item;
  }

  /** Rename a user item. Built-ins keep their names. */
  public synchronized boolean rename(String id, String name) {
    for (int i = 0; i < user.size(); i++) {
      Item old = user.get(i);
      if (!old.id.equals(id)) continue;
      Item renamed = new Item(old.id, cleanName(name, old.name), old.category,
          false, old.createdAt, old.elements);
      renamed.updatedAt = System.currentTimeMillis(); renamed.source = old.source;
      user.set(i, renamed);
      recordChange("rename", renamed);
      persist();
      return true;
    }
    return false;
  }

  /** Duplicate any item (built-in or user) into My Library. Null if not found. */
  public synchronized Item duplicate(String id) {
    Item src = byId(id);
    if (src == null) return null;
    Item copy = new Item(UUID.randomUUID().toString(), src.name + " copy", CAT_MINE,
        false, System.currentTimeMillis(), normalisedCopy(src.elements));
    copy.source = "duplicate";
    user.add(copy);
    recordChange("add", copy);
    persist();
    return copy;
  }

  /**
   * Delete a user item by id, leaving a tombstone so re-import/sync cannot
   * resurrect it. Built-ins cannot be deleted; boards that already inserted a
   * copy are untouched (they own their elements).
   */
  public synchronized boolean delete(String id) {
    for (int i = 0; i < user.size(); i++)
      if (user.get(i).id.equals(id)) {
        Item gone = user.remove(i);
        tombstones.put(id, System.currentTimeMillis());
        recordChange("remove", gone);
        persist();
        return true;
      }
    return false;
  }
  /** Alias for {@link #delete(String)}. */
  public boolean remove(String id) { return delete(id); }

  public synchronized boolean isTombstoned(String id) { return tombstones.containsKey(id); }
  public synchronized Map<String, Long> tombstones() { return new LinkedHashMap<>(tombstones); }
  /** Forget a tombstone (explicit user action; item may then re-import). */
  public synchronized boolean clearTombstone(String id) {
    if (tombstones.remove(id) == null) return false;
    persist();
    return true;
  }

  // ---- change log (model awareness, checklist E8) -------------------------------
  private void recordChange(String action, Item item) {
    try {
      changes.put(new JSONObject().put("ts", System.currentTimeMillis())
          .put("action", action).put("id", item.id).put("name", item.name)
          .put("category", item.category).put("elements", item.elementCount()));
      while (changes.length() > MAX_CHANGES) changes.remove(0);
    } catch (Exception ignored) {}
  }
  /** Pending library changes not yet handed to the model (oldest first). */
  public synchronized List<JSONObject> pendingChanges() {
    List<JSONObject> out = new ArrayList<>();
    for (int i = 0; i < changes.length(); i++) {
      JSONObject o = changes.optJSONObject(i);
      if (o != null) out.add(o);
    }
    return out;
  }
  /** Take pending changes and clear them (call once the model has been told). */
  public synchronized List<JSONObject> drainChanges() {
    List<JSONObject> out = pendingChanges();
    if (!out.isEmpty()) {
      while (changes.length() > 0) changes.remove(0);
      persist();
    }
    return out;
  }

  // ---- .excalidrawlib import / export -------------------------------------------
  /** User library as a real .excalidrawlib v2 document. */
  public synchronized String exportLibraryJson() { return exportLibraryJson(userItems()); }
  /** Selected items (built-ins included if passed) as .excalidrawlib v2. */
  public String exportLibraryJson(List<Item> items) {
    try {
      JSONArray libraryItems = new JSONArray();
      for (Item item : items) {
        JSONObject o = new JSONObject()
            .put("id", item.id).put("status", "published")
            .put("created", item.createdAt == 0 ? System.currentTimeMillis() : item.createdAt)
            .put("name", item.name)
            .put("studylabCategory", item.category)
            .put("elements", Exporter.elsToExcalidraw(item.elements, null, null, false));
        libraryItems.put(o);
      }
      return new JSONObject().put("type", "excalidrawlib").put("version", 2)
          .put("source", "studylab-native").put("libraryItems", libraryItems).toString(2);
    } catch (Exception e) { return "{\"type\":\"excalidrawlib\",\"version\":2,\"libraryItems\":[]}"; }
  }

  public ImportResult importLibrary(InputStream in) throws IOException {
    return importLibrary(new String(readAll(in, MAX_IMPORT_BYTES), StandardCharsets.UTF_8),
        null, false);
  }
  public ImportResult importLibrary(Context c, Uri uri) throws IOException {
    try (InputStream in = c.getContentResolver().openInputStream(uri)) {
      if (in == null) throw new IOException("cannot open " + uri);
      return importLibrary(in);
    }
  }
  public ImportResult importLibrary(String json) { return importLibrary(json, null, false); }
  /**
   * Import a .excalidrawlib (v2 or v1), a scene file (one item), or this app's
   * native library format. {@code category} null keeps each item's own
   * category / My Library. Duplicates (same id or same content) and
   * tombstoned ids are skipped unless {@code force} — force re-adds a
   * tombstoned item under its original id and clears the tombstone.
   * Works fully offline; a malformed document imports nothing.
   */
  public synchronized ImportResult importLibrary(String json, String category, boolean force) {
    ImportResult result = new ImportResult();
    List<ParsedItem> parsed = parseLibrary(json);
    Set<String> knownIds = new HashSet<>();
    Set<String> knownHashes = new HashSet<>();
    for (Item i : user) { knownIds.add(i.id); knownHashes.add(contentHash(i.elements)); }
    for (ParsedItem p : parsed) {
      if (p.elements.isEmpty()) { result.skippedEmpty++; continue; }
      String hash = contentHash(p.elements);
      if (!force && p.id != null && tombstones.containsKey(p.id)) {
        result.skippedTombstoned++; continue;
      }
      if (knownHashes.contains(hash) || (p.id != null && knownIds.contains(p.id)
          && sameContent(byId(p.id), hash))) {
        result.skippedDuplicates++; continue;
      }
      String id = p.id;
      if (id == null || id.isEmpty() || knownIds.contains(id))
        id = UUID.randomUUID().toString();
      Item item = new Item(id, cleanName(p.name, "Library item"),
          cleanName(category != null ? category : p.category, CAT_MINE),
          false, p.createdAt > 0 ? p.createdAt : System.currentTimeMillis(),
          normalisedCopy(p.elements));
      item.source = "import";
      item.updatedAt = System.currentTimeMillis();
      user.add(item);
      knownIds.add(id); knownHashes.add(hash);
      tombstones.remove(id);
      recordChange("import", item);
      result.added++; result.items.add(item);
    }
    if (result.added > 0) persist();
    return result;
  }
  private boolean sameContent(Item item, String hash) {
    return item != null && contentHash(item.elements).equals(hash);
  }

  private static class ParsedItem {
    String id, name, category; long createdAt;
    List<Model.El> elements = new ArrayList<>();
  }
  private static List<ParsedItem> parseLibrary(String json) {
    List<ParsedItem> out = new ArrayList<>();
    if (json == null) return out;
    try {
      String t = json.trim();
      if (t.startsWith("[")) {
        JSONArray a = new JSONArray(t);
        if (a.length() > 0 && a.optJSONArray(0) != null) { // v1: [[els],[els]]
          for (int i = 0; i < a.length(); i++) out.add(parsed(null, null, null, 0,
              Exporter.elsFromJsonArray(a.optJSONArray(i))));
        } else { // bare element array = one item
          out.add(parsed(null, null, null, 0, Exporter.elsFromJsonArray(a)));
        }
        return out;
      }
      JSONObject root = new JSONObject(t);
      JSONArray items = root.optJSONArray("libraryItems");
      if (items != null) {
        for (int i = 0; i < items.length(); i++) {
          JSONObject o = items.optJSONObject(i);
          if (o == null) continue;
          out.add(parsed(o.optString("id", null), o.optString("name", null),
              o.optString("studylabCategory", null), o.optLong("created", 0),
              Exporter.elsFromJsonArray(o.optJSONArray("elements"))));
        }
        return out;
      }
      JSONArray legacy = root.optJSONArray("library");
      if (legacy != null) {
        for (int i = 0; i < legacy.length(); i++) {
          JSONArray els = legacy.optJSONArray(i);
          if (els != null) out.add(parsed(null, null, null, 0,
              Exporter.elsFromJsonArray(els)));
          else {
            JSONObject o = legacy.optJSONObject(i);
            if (o != null) out.add(parsed(o.optString("id", null),
                o.optString("name", null), null, o.optLong("created", 0),
                Exporter.elsFromJsonArray(o.optJSONArray("elements"))));
          }
        }
        return out;
      }
      JSONArray nativeItems = root.optJSONArray("items");
      if (nativeItems != null) {
        for (int i = 0; i < nativeItems.length(); i++) {
          JSONObject o = nativeItems.optJSONObject(i);
          if (o == null) continue;
          out.add(parsed(o.optString("id", null), o.optString("name", null),
              o.optString("category", null), o.optLong("createdAt", 0),
              Exporter.elsFromJsonArray(o.optJSONArray("elements"))));
        }
        return out;
      }
      if (root.has("elements")) // a scene file becomes one library item
        out.add(parsed(null, "Imported board", null, 0,
            Exporter.elsFromJsonArray(root.optJSONArray("elements"))));
    } catch (Exception ignored) { /* malformed: import nothing */ }
    // Name fallback: first label/text in the item.
    for (ParsedItem p : out)
      if (p.name == null || p.name.trim().isEmpty())
        for (Model.El e : p.elements)
          if (e.text != null && !e.text.trim().isEmpty()) {
            p.name = e.text.trim().split("\n")[0];
            break;
          }
    return out;
  }
  private static ParsedItem parsed(String id, String name, String category,
      long createdAt, List<Model.El> els) {
    ParsedItem p = new ParsedItem();
    p.id = id; p.name = name; p.category = category; p.createdAt = createdAt;
    if (els != null) p.elements = els;
    return p;
  }
  /** Content identity ignoring element ids: type/geometry/text/points/style. */
  static String contentHash(List<Model.El> els) {
    try {
      StringBuilder sb = new StringBuilder();
      float[] b = bounds(els);
      for (Model.El e : els) {
        sb.append(e.type).append('|')
          .append(Math.round((e.x - b[0]) * 10)).append(',')
          .append(Math.round((e.y - b[1]) * 10)).append(',')
          .append(Math.round(e.w * 10)).append(',').append(Math.round(e.h * 10)).append('|')
          .append(e.text == null ? "" : e.text).append('|')
          .append(e.stroke).append(',').append(e.fill).append(',')
          .append(Math.round(e.strokeWidth * 10)).append(',').append(e.dashed).append('|');
        for (float[] q : e.points)
          sb.append(Math.round((q[0] - b[0]) * 10)).append(':')
            .append(Math.round((q[1] - b[1]) * 10)).append(';');
        sb.append('\n');
      }
      byte[] digest = MessageDigest.getInstance("SHA-256")
          .digest(sb.toString().getBytes(StandardCharsets.UTF_8));
      StringBuilder hex = new StringBuilder();
      for (byte v : digest) hex.append(String.format(Locale.US, "%02x", v));
      return hex.toString();
    } catch (Exception e) { return String.valueOf(els.size()); }
  }

  // ---- persistence ---------------------------------------------------------------
  public final synchronized void reload() {
    user.clear(); tombstones.clear();
    while (changes.length() > 0) changes.remove(0);
    JSONObject root = readJsonWithBackup(file);
    if (root == null) return;
    JSONArray items = root.optJSONArray("items");
    if (items != null) for (int i = 0; i < items.length(); i++) {
      JSONObject o = items.optJSONObject(i);
      if (o == null) continue;
      List<Model.El> els = Exporter.elsFromJsonArray(o.optJSONArray("elements"));
      if (els.isEmpty()) continue;
      Item item = new Item(o.optString("id", UUID.randomUUID().toString()),
          o.optString("name", "Untitled"), o.optString("category", CAT_MINE),
          false, o.optLong("createdAt", 0), els);
      item.updatedAt = o.optLong("updatedAt", item.createdAt);
      item.source = o.optString("source", "user");
      user.add(item);
    }
    JSONObject tombs = root.optJSONObject("tombstones");
    if (tombs != null) {
      Iterator<String> keys = tombs.keys();
      while (keys.hasNext()) {
        String id = keys.next();
        tombstones.put(id, tombs.optLong(id, 0));
      }
    }
    JSONArray savedChanges = root.optJSONArray("changes");
    if (savedChanges != null)
      for (int i = 0; i < savedChanges.length(); i++) {
        JSONObject o = savedChanges.optJSONObject(i);
        if (o != null) changes.put(o);
      }
  }

  private void persist() {
    try {
      JSONArray items = new JSONArray();
      for (Item i : user) {
        JSONArray a = new JSONArray();
        for (Model.El e : i.elements) a.put(e.toJson());
        items.put(new JSONObject().put("id", i.id).put("name", i.name)
            .put("category", i.category).put("createdAt", i.createdAt)
            .put("updatedAt", i.updatedAt).put("source", i.source).put("elements", a));
      }
      JSONObject tombs = new JSONObject();
      for (Map.Entry<String, Long> e : tombstones.entrySet())
        tombs.put(e.getKey(), e.getValue());
      JSONObject root = new JSONObject().put("version", 2).put("items", items)
          .put("tombstones", tombs).put("changes", changes);
      writeWithBackup(file, root.toString(2).getBytes(StandardCharsets.UTF_8));
    } catch (Exception ignored) {}
  }

  /** Atomic write keeping the previous good file as {@code name.bak}. */
  static void writeWithBackup(File f, byte[] bytes) throws IOException {
    if (f.isFile()) {
      try (InputStream in = new FileInputStream(f)) {
        Exporter.writeAtomic(new File(f.getParentFile(), f.getName() + ".bak"),
            readAll(in));
      } catch (Exception ignored) {}
    }
    Exporter.writeAtomic(f, bytes);
  }
  /** Read a JSON file, falling back to its .bak when missing/corrupt. */
  static JSONObject readJsonWithBackup(File f) {
    for (String suffix : new String[]{"", ".bak"}) {
      File candidate = suffix.isEmpty() ? f
          : new File(f.getParentFile(), f.getName() + suffix);
      if (!candidate.isFile()) continue;
      try (InputStream in = new FileInputStream(candidate)) {
        return new JSONObject(new String(readAll(in), StandardCharsets.UTF_8));
      } catch (Exception ignored) { /* try the backup */ }
    }
    return null;
  }

  static byte[] readAll(InputStream in) throws IOException {
    return readAll(in, Integer.MAX_VALUE);
  }
  static byte[] readAll(InputStream in, int maxBytes) throws IOException {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    byte[] buf = new byte[8192]; int n;
    while ((n = in.read(buf)) > 0) {
      out.write(buf, 0, n);
      if (out.size() > maxBytes) throw new IOException("file too large");
    }
    return out.toByteArray();
  }

  static List<Model.El> normalisedCopy(List<Model.El> els) {
    float[] b = bounds(els);
    List<Model.El> copy = new ArrayList<>();
    for (Model.El e : els) { Model.El c = e.copy(); c.move(-b[0], -b[1]); copy.add(c); }
    return copy;
  }
  static String cleanName(String name, String fallback) {
    return name == null || name.trim().isEmpty() ? fallback : name.trim();
  }

  /** {minX, minY, maxX, maxY} over element boxes and polyline points. */
  public static float[] bounds(List<Model.El> els) {
    float l = 1e9f, t = 1e9f, r = -1e9f, b = -1e9f;
    for (Model.El e : els) {
      l = Math.min(l, Math.min(e.x, e.x + e.w)); r = Math.max(r, Math.max(e.x, e.x + e.w));
      t = Math.min(t, Math.min(e.y, e.y + e.h)); b = Math.max(b, Math.max(e.y, e.y + e.h));
      for (float[] q : e.points) {
        l = Math.min(l, q[0]); r = Math.max(r, q[0]);
        t = Math.min(t, q[1]); b = Math.max(b, q[1]);
      }
    }
    return els.isEmpty() ? new float[]{0, 0, 0, 0} : new float[]{l, t, r, b};
  }

  // ==========================================================================
  // Multi-chat / multi-board persistence with delete tombstones
  // ==========================================================================
  /**
   * Chats and standalone boards, persisted in {@code filesDir/chats.json}.
   * A chat owns its messages + its board drawing + settings (route/model/
   * effort/board-on, kept as an opaque JSON object so Assist can evolve it).
   * Deleting a chat/board removes only that one and records a tombstone:
   * it cannot resurrect on relaunch, on importing an older export, or on a
   * sync merge. Import merges (newer {@code updatedAt} wins, tombstone wins
   * ties) and never wipes or duplicates existing chats. All offline.
   */
  public static class BoardStore {
    private static final String FILE = "chats.json";

    public static class Chat {
      public String id = UUID.randomUUID().toString();
      public String title = "New chat";
      public long createdAt = System.currentTimeMillis();
      public long updatedAt = createdAt;
      /** Opaque message objects {id, role, text, ts, ...}, oldest first. */
      public final List<JSONObject> messages = new ArrayList<>();
      /** This chat's own drawing. */
      public List<Model.El> boardEls = new ArrayList<>();
      /** Opaque per-chat settings (route/model/effort/boardOn/...). */
      public JSONObject settings = new JSONObject();
      public String lastMessageText() {
        for (int i = messages.size() - 1; i >= 0; i--) {
          String text = messages.get(i).optString("text", "");
          if (!text.isEmpty()) return text;
        }
        return "";
      }
    }

    public static class Board {
      public String id = UUID.randomUUID().toString();
      public String title = "Untitled board";
      public long createdAt = System.currentTimeMillis();
      public long updatedAt = createdAt;
      public List<Model.El> els = new ArrayList<>();
      public JSONObject settings = new JSONObject();
    }

    /** Outcome of an import/merge. */
    public static class MergeResult {
      public int chatsAdded, chatsUpdated, chatsDeleted;
      public int boardsAdded, boardsUpdated, boardsDeleted;
      public int skipped; // tombstoned or older copies refused
    }

    private final File file;
    private final Map<String, Chat> chats = new LinkedHashMap<>();
    private final Map<String, Board> boards = new LinkedHashMap<>();
    private final Map<String, Long> chatTombstones = new LinkedHashMap<>();
    private final Map<String, Long> boardTombstones = new LinkedHashMap<>();
    private String activeChatId, activeBoardId;

    public BoardStore(Context c) { this(c.getApplicationContext().getFilesDir()); }
    public BoardStore(File dir) {
      file = new File(dir, FILE);
      reload();
    }

    // ---- chats ---------------------------------------------------------------
    /** Chats, most recently updated first. */
    public synchronized List<Chat> listChats() {
      List<Chat> out = new ArrayList<>(chats.values());
      out.sort((a, b) -> Long.compare(b.updatedAt, a.updatedAt));
      return out;
    }
    public synchronized Chat chat(String id) { return id == null ? null : chats.get(id); }
    public synchronized int chatCount() { return chats.size(); }

    /** Create (or return) the chat with this exact id — the Assist panel's
     *  chat id is the canonical id, so history + drawing stay one chat.
     *  A tombstoned id is refused (returns null): deleted stays deleted. */
    public synchronized Chat ensureChat(String id, String title) {
      if (id == null || id.isEmpty()) return null;
      Chat existing = chats.get(id);
      if (existing != null) return existing;
      if (chatTombstones.containsKey(id)) return null;
      Chat chat = new Chat();
      chat.id = id;
      chat.title = cleanName(title, "New chat");
      chats.put(chat.id, chat);
      persist();
      return chat;
    }
    /** Replace one chat's settings object (route/model/effort/boardOn). */
    public synchronized boolean setChatSettings(String id, JSONObject settings) {
      Chat chat = chats.get(id);
      if (chat == null) return false;
      chat.settings = settings == null ? new JSONObject() : settings;
      chat.updatedAt = System.currentTimeMillis();
      persist();
      return true;
    }
    /** Chat by exact id, exact title, then first title containing the text. */
    public synchronized Chat chatByTitle(String arg) {
      if (arg == null || arg.trim().isEmpty()) return null;
      String q = arg.trim();
      Chat byId = chats.get(q);
      if (byId != null) return byId;
      for (Chat c : listChats()) if (c.title.equalsIgnoreCase(q)) return c;
      String low = q.toLowerCase(Locale.ROOT);
      for (Chat c : listChats())
        if (c.title.toLowerCase(Locale.ROOT).contains(low)) return c;
      return null;
    }
    /** Delete every chat + drawing, tombstoning each. Returns the count. */
    public synchronized int deleteAllChats() {
      int n = chats.size();
      long now = System.currentTimeMillis();
      for (String id : chats.keySet()) chatTombstones.put(id, now);
      chats.clear();
      activeChatId = null;
      persist();
      return n;
    }

    /** Create a blank chat + blank board, make it active, persist. */
    public synchronized Chat createChat(String title) {
      Chat chat = new Chat();
      chat.title = cleanName(title, "New chat");
      chats.put(chat.id, chat);
      activeChatId = chat.id;
      persist();
      return chat;
    }
    /**
     * Upsert a chat (autosave). Refused (false) when a tombstone at or after
     * the chat's updatedAt says it was deleted — a stale copy cannot revive it.
     */
    public synchronized boolean saveChat(Chat chat) {
      if (chat == null || chat.id == null) return false;
      Long deletedAt = chatTombstones.get(chat.id);
      if (deletedAt != null && deletedAt >= chat.updatedAt) return false;
      chatTombstones.remove(chat.id);
      chat.updatedAt = Math.max(System.currentTimeMillis(), chat.updatedAt);
      chats.put(chat.id, chat);
      persist();
      return true;
    }
    public synchronized boolean renameChat(String id, String title) {
      Chat chat = chats.get(id);
      if (chat == null) return false;
      chat.title = cleanName(title, chat.title);
      chat.updatedAt = System.currentTimeMillis();
      persist();
      return true;
    }
    /** Append a message; auto-titles a still-default chat from the first user text. */
    public synchronized JSONObject addMessage(String chatId, String role, String text,
        JSONObject extra) {
      Chat chat = chats.get(chatId);
      if (chat == null) return null;
      JSONObject message = extra == null ? new JSONObject() : extra;
      try {
        if (!message.has("id")) message.put("id", UUID.randomUUID().toString());
        message.put("role", role).put("text", text == null ? "" : text)
            .put("ts", System.currentTimeMillis());
      } catch (Exception ignored) {}
      chat.messages.add(message);
      if (("user".equals(role) || "You".equals(role))
          && (chat.title == null || chat.title.equals("New chat"))
          && text != null && !text.trim().isEmpty()) {
        String first = text.trim().split("\n")[0];
        chat.title = first.length() > 48 ? first.substring(0, 48) + "…" : first;
      }
      chat.updatedAt = System.currentTimeMillis();
      persist();
      return message;
    }
    public synchronized JSONObject addMessage(String chatId, String role, String text) {
      return addMessage(chatId, role, text, null);
    }
    /** Replace one chat's drawing (autosave on board change). Others untouched. */
    public synchronized boolean setChatBoard(String chatId, List<Model.El> els) {
      Chat chat = chats.get(chatId);
      if (chat == null) return false;
      chat.boardEls = copyEls(els);
      chat.updatedAt = System.currentTimeMillis();
      persist();
      return true;
    }
    /** Clear/reset one chat's drawing only; its messages and other chats stay. */
    public synchronized boolean clearChatBoard(String chatId) {
      return setChatBoard(chatId, Collections.emptyList());
    }
    /**
     * Delete exactly one chat + its drawing, leaving a tombstone. Returns
     * false when the chat does not exist (already deleted / never existed).
     */
    public synchronized boolean deleteChat(String id) {
      if (id == null || chats.remove(id) == null) {
        if (id != null && !chatTombstones.containsKey(id)) {
          chatTombstones.put(id, System.currentTimeMillis());
          persist();
        }
        return false;
      }
      chatTombstones.put(id, System.currentTimeMillis());
      if (id.equals(activeChatId)) activeChatId = null;
      persist();
      return true;
    }
    public synchronized boolean isChatDeleted(String id) {
      return chatTombstones.containsKey(id);
    }
    public synchronized Map<String, Long> chatTombstones() {
      return new LinkedHashMap<>(chatTombstones);
    }
    public synchronized Chat activeChat() {
      Chat chat = activeChatId == null ? null : chats.get(activeChatId);
      if (chat != null) return chat;
      List<Chat> all = listChats();
      return all.isEmpty() ? null : all.get(0);
    }
    public synchronized boolean setActiveChat(String id) {
      if (id != null && !chats.containsKey(id)) return false;
      activeChatId = id;
      persist();
      return true;
    }
    public synchronized String activeChatId() {
      Chat chat = activeChat();
      return chat == null ? null : chat.id;
    }

    // ---- standalone boards -----------------------------------------------------
    public synchronized List<Board> listBoards() {
      List<Board> out = new ArrayList<>(boards.values());
      out.sort((a, b) -> Long.compare(b.updatedAt, a.updatedAt));
      return out;
    }
    public synchronized Board board(String id) { return id == null ? null : boards.get(id); }
    public synchronized Board createBoard(String title) {
      Board board = new Board();
      board.title = cleanName(title, "Untitled board");
      boards.put(board.id, board);
      activeBoardId = board.id;
      persist();
      return board;
    }
    public synchronized boolean saveBoard(Board board) {
      if (board == null || board.id == null) return false;
      Long deletedAt = boardTombstones.get(board.id);
      if (deletedAt != null && deletedAt >= board.updatedAt) return false;
      boardTombstones.remove(board.id);
      board.updatedAt = Math.max(System.currentTimeMillis(), board.updatedAt);
      boards.put(board.id, board);
      persist();
      return true;
    }
    public synchronized boolean setBoardEls(String boardId, List<Model.El> els) {
      Board board = boards.get(boardId);
      if (board == null) return false;
      board.els = copyEls(els);
      board.updatedAt = System.currentTimeMillis();
      persist();
      return true;
    }
    public synchronized boolean renameBoard(String id, String title) {
      Board board = boards.get(id);
      if (board == null) return false;
      board.title = cleanName(title, board.title);
      board.updatedAt = System.currentTimeMillis();
      persist();
      return true;
    }
    public synchronized boolean deleteBoard(String id) {
      if (id == null || boards.remove(id) == null) {
        if (id != null && !boardTombstones.containsKey(id)) {
          boardTombstones.put(id, System.currentTimeMillis());
          persist();
        }
        return false;
      }
      boardTombstones.put(id, System.currentTimeMillis());
      if (id.equals(activeBoardId)) activeBoardId = null;
      persist();
      return true;
    }
    public synchronized boolean isBoardDeleted(String id) {
      return boardTombstones.containsKey(id);
    }
    public synchronized Map<String, Long> boardTombstones() {
      return new LinkedHashMap<>(boardTombstones);
    }
    public synchronized Board activeBoard() {
      Board board = activeBoardId == null ? null : boards.get(activeBoardId);
      if (board != null) return board;
      List<Board> all = listBoards();
      return all.isEmpty() ? null : all.get(0);
    }
    public synchronized boolean setActiveBoard(String id) {
      if (id != null && !boards.containsKey(id)) return false;
      activeBoardId = id;
      persist();
      return true;
    }

    /**
     * Explicitly forget tombstones older than {@code beforeTs}. Only call
     * when every copy that could resurrect them is known gone (e.g. after a
     * confirmed sync); never done automatically.
     */
    public synchronized int pruneTombstones(long beforeTs) {
      int n = 0;
      n += prune(chatTombstones, beforeTs);
      n += prune(boardTombstones, beforeTs);
      if (n > 0) persist();
      return n;
    }
    private static int prune(Map<String, Long> map, long beforeTs) {
      int n = 0;
      Iterator<Map.Entry<String, Long>> it = map.entrySet().iterator();
      while (it.hasNext()) if (it.next().getValue() < beforeTs) { it.remove(); n++; }
      return n;
    }

    // ---- export / import (merge, tombstone-aware) -------------------------------
    /** Everything (chats + boards + tombstones) as one JSON document. */
    public synchronized String exportJson() {
      try { return toJson().toString(2); }
      catch (Exception e) { return "{\"type\":\"studylab-chats\",\"version\":2,\"chats\":[]}"; }
    }
    private JSONObject toJson() throws Exception {
      JSONArray chatArray = new JSONArray();
      for (Chat chat : chats.values()) chatArray.put(chatToJson(chat));
      JSONArray boardArray = new JSONArray();
      for (Board board : boards.values()) boardArray.put(boardToJson(board));
      JSONObject tombs = new JSONObject()
          .put("chats", tombstoneJson(chatTombstones))
          .put("boards", tombstoneJson(boardTombstones));
      JSONObject root = new JSONObject().put("type", "studylab-chats").put("version", 2)
          .put("source", "studylab-native")
          .put("exportedAt", System.currentTimeMillis())
          .put("chats", chatArray).put("boards", boardArray).put("tombstones", tombs);
      if (activeChatId != null) root.put("activeChatId", activeChatId);
      if (activeBoardId != null) root.put("activeBoardId", activeBoardId);
      return root;
    }
    private static JSONObject tombstoneJson(Map<String, Long> map) throws Exception {
      JSONObject o = new JSONObject();
      for (Map.Entry<String, Long> e : map.entrySet()) o.put(e.getKey(), e.getValue());
      return o;
    }

    public MergeResult importJson(InputStream in) throws IOException {
      return importJson(new String(readAll(in, MAX_IMPORT_BYTES), StandardCharsets.UTF_8));
    }
    public MergeResult importJson(Context c, Uri uri) throws IOException {
      try (InputStream in = c.getContentResolver().openInputStream(uri)) {
        if (in == null) throw new IOException("cannot open " + uri);
        return importJson(in);
      }
    }
    /**
     * Merge an exported document into this store. Newer copy wins per chat/
     * board; a tombstone at or after a copy's updatedAt deletes/refuses it;
     * imported tombstones delete local copies they postdate. Existing items
     * absent from the document are kept. Malformed input merges nothing.
     */
    public synchronized MergeResult importJson(String json) {
      MergeResult result = new MergeResult();
      if (json == null) return result;
      try {
        String t = json.trim();
        JSONObject root;
        if (t.startsWith("[")) root = new JSONObject().put("chats", new JSONArray(t));
        else root = new JSONObject(t);
        // 1) Incoming tombstones first, so they can refuse stale copies below.
        JSONObject tombs = root.optJSONObject("tombstones");
        if (tombs != null) {
          mergeTombstones(tombs.optJSONObject("chats"), chatTombstones, chats,
              result, true);
          mergeTombstones(tombs.optJSONObject("boards"), boardTombstones, boards,
              result, false);
        }
        // 2) Chats.
        JSONArray chatArray = root.optJSONArray("chats");
        if (chatArray != null) for (int i = 0; i < chatArray.length(); i++) {
          JSONObject o = chatArray.optJSONObject(i);
          if (o == null) continue;
          Chat incoming = chatFromJson(o);
          Long deletedAt = chatTombstones.get(incoming.id);
          if (deletedAt != null && deletedAt >= incoming.updatedAt) {
            result.skipped++; continue;
          }
          Chat existing = chats.get(incoming.id);
          if (existing == null) { chats.put(incoming.id, incoming); result.chatsAdded++; }
          else if (incoming.updatedAt > existing.updatedAt) {
            chats.put(incoming.id, incoming); result.chatsUpdated++;
          } else result.skipped++;
          chatTombstones.remove(incoming.id);
        }
        // 3) Boards.
        JSONArray boardArray = root.optJSONArray("boards");
        if (boardArray != null) for (int i = 0; i < boardArray.length(); i++) {
          JSONObject o = boardArray.optJSONObject(i);
          if (o == null) continue;
          Board incoming = boardFromJson(o);
          Long deletedAt = boardTombstones.get(incoming.id);
          if (deletedAt != null && deletedAt >= incoming.updatedAt) {
            result.skipped++; continue;
          }
          Board existing = boards.get(incoming.id);
          if (existing == null) { boards.put(incoming.id, incoming); result.boardsAdded++; }
          else if (incoming.updatedAt > existing.updatedAt) {
            boards.put(incoming.id, incoming); result.boardsUpdated++;
          } else result.skipped++;
          boardTombstones.remove(incoming.id);
        }
        if (activeChatId != null && !chats.containsKey(activeChatId)) activeChatId = null;
        if (activeBoardId != null && !boards.containsKey(activeBoardId)) activeBoardId = null;
        persist();
      } catch (Exception ignored) { /* malformed: merge nothing */ }
      return result;
    }
    private <T> void mergeTombstones(JSONObject incoming, Map<String, Long> local,
        Map<String, T> items, MergeResult result, boolean isChat) {
      if (incoming == null) return;
      Iterator<String> keys = incoming.keys();
      while (keys.hasNext()) {
        String id = keys.next();
        long deletedAt = incoming.optLong(id, 0);
        T item = items.get(id);
        long itemUpdated = item == null ? -1
            : isChat ? ((Chat) item).updatedAt : ((Board) item).updatedAt;
        if (item != null && deletedAt >= itemUpdated) {
          items.remove(id);
          if (isChat) result.chatsDeleted++; else result.boardsDeleted++;
          local.put(id, Math.max(deletedAt, local.getOrDefault(id, 0L)));
        } else if (item == null) {
          local.put(id, Math.max(deletedAt, local.getOrDefault(id, 0L)));
        }
        // A local copy newer than the tombstone survives (edited after delete
        // elsewhere) and the tombstone is not adopted.
      }
    }

    // ---- (de)serialisation ---------------------------------------------------------
    private static JSONArray elsToJson(List<Model.El> els) throws Exception {
      JSONArray a = new JSONArray();
      for (Model.El e : els) a.put(e.toJson());
      return a;
    }
    private static JSONObject chatToJson(Chat chat) throws Exception {
      JSONArray messages = new JSONArray();
      for (JSONObject m : chat.messages) messages.put(m);
      return new JSONObject().put("id", chat.id).put("title", chat.title)
          .put("createdAt", chat.createdAt).put("updatedAt", chat.updatedAt)
          .put("messages", messages).put("board", elsToJson(chat.boardEls))
          .put("settings", chat.settings == null ? new JSONObject() : chat.settings);
    }
    private static Chat chatFromJson(JSONObject o) {
      Chat chat = new Chat();
      chat.id = o.optString("id", chat.id);
      chat.title = o.optString("title", "New chat");
      chat.createdAt = o.optLong("createdAt", chat.createdAt);
      chat.updatedAt = o.optLong("updatedAt", chat.createdAt);
      JSONArray messages = o.optJSONArray("messages");
      if (messages != null) for (int i = 0; i < messages.length(); i++) {
        JSONObject m = messages.optJSONObject(i);
        if (m != null) chat.messages.add(m);
        else { // legacy plain-string message
          String text = messages.optString(i, "");
          if (!text.isEmpty()) try {
            chat.messages.add(new JSONObject().put("role", "user").put("text", text));
          } catch (Exception ignored) {}
        }
      }
      JSONArray board = o.optJSONArray("board");
      if (board == null) board = o.optJSONArray("elements");
      chat.boardEls = Exporter.elsFromJsonArray(board);
      JSONObject settings = o.optJSONObject("settings");
      if (settings != null) chat.settings = settings;
      return chat;
    }
    private static JSONObject boardToJson(Board board) throws Exception {
      return new JSONObject().put("id", board.id).put("title", board.title)
          .put("createdAt", board.createdAt).put("updatedAt", board.updatedAt)
          .put("elements", elsToJson(board.els))
          .put("settings", board.settings == null ? new JSONObject() : board.settings);
    }
    private static Board boardFromJson(JSONObject o) {
      Board board = new Board();
      board.id = o.optString("id", board.id);
      board.title = o.optString("title", "Untitled board");
      board.createdAt = o.optLong("createdAt", board.createdAt);
      board.updatedAt = o.optLong("updatedAt", board.createdAt);
      JSONArray els = o.optJSONArray("elements");
      if (els == null) els = o.optJSONArray("board");
      board.els = Exporter.elsFromJsonArray(els);
      JSONObject settings = o.optJSONObject("settings");
      if (settings != null) board.settings = settings;
      return board;
    }
    private static List<Model.El> copyEls(List<Model.El> els) {
      List<Model.El> out = new ArrayList<>();
      if (els != null) for (Model.El e : els) out.add(e.copy());
      return out;
    }

    // ---- persistence ---------------------------------------------------------------
    public final synchronized void reload() {
      chats.clear(); boards.clear();
      chatTombstones.clear(); boardTombstones.clear();
      activeChatId = null; activeBoardId = null;
      JSONObject root = readJsonWithBackup(file);
      if (root == null) return;
      JSONArray chatArray = root.optJSONArray("chats");
      if (chatArray != null) for (int i = 0; i < chatArray.length(); i++) {
        JSONObject o = chatArray.optJSONObject(i);
        if (o != null) { Chat chat = chatFromJson(o); chats.put(chat.id, chat); }
      }
      JSONArray boardArray = root.optJSONArray("boards");
      if (boardArray != null) for (int i = 0; i < boardArray.length(); i++) {
        JSONObject o = boardArray.optJSONObject(i);
        if (o != null) { Board board = boardFromJson(o); boards.put(board.id, board); }
      }
      JSONObject tombs = root.optJSONObject("tombstones");
      if (tombs != null) {
        readTombstones(tombs.optJSONObject("chats"), chatTombstones);
        readTombstones(tombs.optJSONObject("boards"), boardTombstones);
      }
      // A tombstoned item must never load, even from a hand-edited file.
      chats.keySet().removeIf(id -> {
        Long d = chatTombstones.get(id);
        return d != null && d >= chats.get(id).updatedAt;
      });
      boards.keySet().removeIf(id -> {
        Long d = boardTombstones.get(id);
        return d != null && d >= boards.get(id).updatedAt;
      });
      activeChatId = root.optString("activeChatId", null);
      if (activeChatId != null && !chats.containsKey(activeChatId)) activeChatId = null;
      activeBoardId = root.optString("activeBoardId", null);
      if (activeBoardId != null && !boards.containsKey(activeBoardId)) activeBoardId = null;
    }
    private static void readTombstones(JSONObject o, Map<String, Long> into) {
      if (o == null) return;
      Iterator<String> keys = o.keys();
      while (keys.hasNext()) {
        String id = keys.next();
        into.put(id, o.optLong(id, 0));
      }
    }
    private void persist() {
      try {
        writeWithBackup(file, toJson().toString(2).getBytes(StandardCharsets.UTF_8));
      } catch (Exception ignored) {}
    }
  }
  // ---- built-ins ------------------------------------------------------------
  private static final int INK = 0xFF1E1E1E;
  private static Model.El el(Model.Type t, float x, float y, float w, float h, String text, int fill) {
    Model.El e = new Model.El(t, x, y, w, h); e.text = text; e.stroke = INK; e.fill = fill; return e;
  }
  private static Model.El arrow(float x1, float y1, float x2, float y2) {
    Model.El e = el(Model.Type.ARROW, x1, y1, x2 - x1, y2 - y1, "", 0);
    e.points.add(new float[]{x1, y1}); e.points.add(new float[]{x2, y2}); return e;
  }
  private static Model.El line(float x1, float y1, float x2, float y2) {
    Model.El e = el(Model.Type.LINE, x1, y1, x2 - x1, y2 - y1, "", 0);
    e.points.add(new float[]{x1, y1}); e.points.add(new float[]{x2, y2}); return e;
  }
  private static Model.El path(float... xy) {
    Model.El e = el(Model.Type.FREEDRAW, xy[0], xy[1], 0, 0, "", 0);
    for (int i = 0; i + 1 < xy.length; i += 2) e.points.add(new float[]{xy[i], xy[i + 1]});
    float[] b = bounds(Collections.singletonList(e)); e.w = b[2] - b[0]; e.h = b[3] - b[1];
    return e;
  }
  private static Item item(String name, String cat, Model.El... els) {
    return new Item("builtin:" + cat + ":" + name, name, cat, true, 0, Arrays.asList(els));
  }

  /** Fresh built-in items on every call (safe for the caller to insert/mutate copies). */
  public static List<Item> builtins() {
    List<Item> out = new ArrayList<>();
    // Shapes
    out.add(item("Rectangle", CAT_SHAPES, el(Model.Type.RECT, 0, 0, 160, 100, "", 0xFFE7E2FF)));
    out.add(item("Ellipse", CAT_SHAPES, el(Model.Type.ELLIPSE, 0, 0, 160, 110, "", 0xFFE0F2FE)));
    out.add(item("Circle", CAT_SHAPES, el(Model.Type.ELLIPSE, 0, 0, 120, 120, "", 0xFFDCFCE7)));
    out.add(item("Diamond", CAT_SHAPES, el(Model.Type.DIAMOND, 0, 0, 150, 110, "", 0xFFFFF3C4)));
    out.add(item("Triangle", CAT_SHAPES, el(Model.Type.TRIANGLE, 0, 0, 140, 120, "", 0xFFFFE4E6)));
    out.add(item("Sticky note", CAT_SHAPES, el(Model.Type.STICKY, 0, 0, 150, 150, "Note", 0xFFFFE08A)));
    out.add(item("Frame", CAT_SHAPES, el(Model.Type.FRAME, 0, 0, 320, 220, "", 0)));
    out.add(item("Arrow", CAT_SHAPES, arrow(0, 30, 180, 30)));
    out.add(item("Text", CAT_SHAPES, textEl(0, 0, "Text", 28)));

    // Icons (100x100 box, primitive strokes)
    out.add(item("Check", CAT_ICONS, thick(path(15, 55, 40, 80, 88, 20))));
    out.add(item("Cross", CAT_ICONS, thick(path(20, 20, 80, 80)), thick(path(80, 20, 20, 80))));
    out.add(item("Star", CAT_ICONS, thick(star())));
    out.add(item("Heart", CAT_ICONS, thick(heart())));
    out.add(item("Lightning", CAT_ICONS, thick(path(58, 5, 28, 55, 48, 55, 38, 95, 74, 42, 52, 42, 58, 5))));
    out.add(item("Database", CAT_ICONS,
        el(Model.Type.ELLIPSE, 12, 5, 76, 28, "", 0xFFE0F2FE), line(12, 19, 12, 81), line(88, 19, 88, 81),
        el(Model.Type.ELLIPSE, 12, 67, 76, 28, "", 0)));
    out.add(item("Server", CAT_ICONS,
        el(Model.Type.RECT, 15, 8, 70, 38, "", 0xFFE7E2FF), el(Model.Type.RECT, 15, 54, 70, 38, "", 0xFFE7E2FF),
        el(Model.Type.ELLIPSE, 24, 21, 12, 12, "", 0xFF22C55E), el(Model.Type.ELLIPSE, 24, 67, 12, 12, "", 0xFF22C55E),
        line(48, 27, 76, 27), line(48, 73, 76, 73)));
    out.add(item("User", CAT_ICONS,
        el(Model.Type.ELLIPSE, 32, 8, 36, 36, "", 0xFFFFF3C4),
        el(Model.Type.ELLIPSE, 14, 52, 72, 52, "", 0xFFFFF3C4)));
    out.add(item("Cloud", CAT_ICONS, thick(cloud())));
    out.add(item("Chat", CAT_ICONS,
        el(Model.Type.STICKY, 8, 12, 84, 58, "", 0xFFDCFCE7),
        el(Model.Type.TRIANGLE, 24, 68, 26, 24, "", 0xFFDCFCE7),
        line(26, 34, 74, 34), line(26, 50, 60, 50)));
    out.add(item("Folder", CAT_ICONS,
        el(Model.Type.RECT, 8, 18, 42, 16, "", 0xFFFFE08A),
        el(Model.Type.RECT, 8, 30, 84, 56, "", 0xFFFFF3C4)));
    out.add(item("Lock", CAT_ICONS,
        el(Model.Type.RECT, 18, 44, 64, 48, "", 0xFFE7E2FF), thick(arc(50, 44, 20, 180, 360)),
        el(Model.Type.ELLIPSE, 44, 62, 12, 12, "", INK)));

    // Diagram templates
    out.add(item("Flowchart", CAT_TEMPLATES,
        el(Model.Type.ELLIPSE, 110, 0, 140, 56, "Start", 0xFFDCFCE7), arrow(180, 56, 180, 86),
        el(Model.Type.RECT, 100, 86, 160, 64, "Process", 0xFFE7E2FF), arrow(180, 150, 180, 180),
        el(Model.Type.DIAMOND, 95, 180, 170, 100, "Decision?", 0xFFFFF3C4),
        arrow(265, 230, 340, 230), textEl(282, 202, "Yes", 16),
        el(Model.Type.RECT, 340, 198, 150, 64, "Action", 0xFFE0F2FE),
        arrow(180, 280, 180, 310), textEl(188, 282, "No", 16),
        el(Model.Type.ELLIPSE, 110, 310, 140, 56, "End", 0xFFFFE4E6)));
    out.add(item("Mind map", CAT_TEMPLATES,
        el(Model.Type.ELLIPSE, 190, 130, 160, 80, "Topic", 0xFFE7E2FF),
        el(Model.Type.RECT, 0, 0, 140, 56, "Idea 1", 0xFFE0F2FE), arrow(140, 28, 205, 140),
        el(Model.Type.RECT, 400, 0, 140, 56, "Idea 2", 0xFFDCFCE7), arrow(400, 28, 335, 140),
        el(Model.Type.RECT, 0, 284, 140, 56, "Idea 3", 0xFFFFF3C4), arrow(140, 312, 205, 200),
        el(Model.Type.RECT, 400, 284, 140, 56, "Idea 4", 0xFFFFE4E6), arrow(400, 312, 335, 200)));
    out.add(item("Cycle", CAT_TEMPLATES,
        el(Model.Type.ELLIPSE, 150, 0, 140, 64, "Plan", 0xFFE7E2FF),
        el(Model.Type.ELLIPSE, 320, 130, 140, 64, "Do", 0xFFE0F2FE),
        el(Model.Type.ELLIPSE, 150, 260, 140, 64, "Check", 0xFFDCFCE7),
        el(Model.Type.ELLIPSE, -20, 130, 140, 64, "Act", 0xFFFFF3C4),
        arrow(290, 40, 360, 125), arrow(390, 198, 295, 285),
        arrow(150, 285, 55, 200), arrow(50, 125, 150, 40)));
    out.add(item("Timeline", CAT_TEMPLATES,
        arrow(0, 70, 560, 70),
        el(Model.Type.ELLIPSE, 30, 58, 24, 24, "", 0xFF6965DB), textEl(8, 0, "Step 1", 18),
        el(Model.Type.ELLIPSE, 190, 58, 24, 24, "", 0xFF6965DB), textEl(168, 96, "Step 2", 18),
        el(Model.Type.ELLIPSE, 350, 58, 24, 24, "", 0xFF6965DB), textEl(328, 0, "Step 3", 18),
        el(Model.Type.ELLIPSE, 500, 58, 24, 24, "", 0xFF6965DB), textEl(478, 96, "Step 4", 18)));
    out.add(item("Comparison table", CAT_TEMPLATES,
        el(Model.Type.FRAME, 0, 0, 420, 240, "", 0),
        line(140, 0, 140, 240), line(280, 0, 280, 240),
        line(0, 60, 420, 60), line(0, 120, 420, 120), line(0, 180, 420, 180),
        textEl(16, 16, "Feature", 18), textEl(156, 16, "Option A", 18), textEl(296, 16, "Option B", 18)));
    out.add(item("SWOT", CAT_TEMPLATES,
        el(Model.Type.RECT, 0, 0, 210, 140, "Strengths", 0xFFDCFCE7),
        el(Model.Type.RECT, 220, 0, 210, 140, "Weaknesses", 0xFFFFE4E6),
        el(Model.Type.RECT, 0, 150, 210, 140, "Opportunities", 0xFFE0F2FE),
        el(Model.Type.RECT, 220, 150, 210, 140, "Threats", 0xFFFFF3C4)));
    out.add(item("Kanban", CAT_TEMPLATES,
        el(Model.Type.FRAME, 0, 0, 180, 320, "", 0), textEl(16, 12, "To do", 20),
        el(Model.Type.STICKY, 16, 56, 148, 72, "Task", 0xFFFFE08A),
        el(Model.Type.FRAME, 200, 0, 180, 320, "", 0), textEl(216, 12, "Doing", 20),
        el(Model.Type.STICKY, 216, 56, 148, 72, "Task", 0xFFE0F2FE),
        el(Model.Type.FRAME, 400, 0, 180, 320, "", 0), textEl(416, 12, "Done", 20),
        el(Model.Type.STICKY, 416, 56, 148, 72, "Task", 0xFFDCFCE7)));
    out.add(item("Venn diagram", CAT_TEMPLATES,
        el(Model.Type.ELLIPSE, 0, 30, 260, 260, "A", 0x666965DB),
        el(Model.Type.ELLIPSE, 170, 30, 260, 260, "B", 0x6622C55E),
        textEl(196, 146, "Both", 18)));
    out.add(item("Pyramid", CAT_TEMPLATES,
        el(Model.Type.RECT, 170, 0, 120, 56, "Top", 0xFFFFE4E6),
        el(Model.Type.RECT, 110, 66, 240, 56, "Middle", 0xFFFFF3C4),
        el(Model.Type.RECT, 50, 132, 360, 56, "Base", 0xFFDCFCE7)));
    return out;
  }

  private static Model.El textEl(float x, float y, String text, float size) {
    Model.El e = el(Model.Type.TEXT, x, y, text.length() * size * 0.6f, size + 6, text, 0);
    e.fontSize = size; return e;
  }
  private static Model.El thick(Model.El e) { e.strokeWidth = 4f; return e; }
  private static Model.El star() {
    Model.El e = el(Model.Type.FREEDRAW, 50, 5, 90, 90, "", 0);
    for (int i = 0; i <= 10; i++) {
      double a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 == 0 ? 45 : 19;
      e.points.add(new float[]{50 + (float) (r * Math.cos(a)), 50 + (float) (r * Math.sin(a))});
    }
    return e;
  }
  private static Model.El heart() {
    Model.El e = el(Model.Type.FREEDRAW, 50, 30, 80, 65, "", 0);
    for (int i = 0; i <= 40; i++) {
      double t = i / 40.0 * 2 * Math.PI;
      double x = 16 * Math.pow(Math.sin(t), 3);
      double y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      e.points.add(new float[]{50 + (float) (x * 2.6), 48 - (float) (y * 2.6)});
    }
    return e;
  }
  private static Model.El cloud() {
    Model.El e = el(Model.Type.FREEDRAW, 15, 75, 75, 45, "", 0);
    float[][] bumps = {{32, 62, 18}, {52, 48, 24}, {72, 62, 17}}; // cx, cy, r
    for (float[] b : bumps)
      for (int i = 0; i <= 10; i++) {
        double a = Math.PI + i / 10.0 * Math.PI;
        e.points.add(new float[]{b[0] + (float) (b[2] * Math.cos(a)), b[1] + (float) (b[2] * Math.sin(a))});
      }
    e.points.add(new float[]{88, 78}); e.points.add(new float[]{15, 78}); e.points.add(new float[]{15, 62});
    return e;
  }
  private static Model.El arc(float cx, float cy, float r, float fromDeg, float toDeg) {
    Model.El e = el(Model.Type.FREEDRAW, cx - r, cy - r, 2 * r, r, "", 0);
    for (int i = 0; i <= 20; i++) {
      double a = Math.toRadians(fromDeg + (toDeg - fromDeg) * i / 20.0);
      e.points.add(new float[]{cx + (float) (r * Math.cos(a)), cy + (float) (r * Math.sin(a))});
    }
    return e;
  }
}
