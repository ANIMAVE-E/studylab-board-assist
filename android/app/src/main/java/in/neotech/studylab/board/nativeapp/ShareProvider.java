package in.neotech.studylab.board.nativeapp;
import android.content.*; import android.database.*; import android.net.Uri;
import android.os.ParcelFileDescriptor; import android.provider.OpenableColumns;
import java.io.*; import java.nio.charset.StandardCharsets; import java.util.*;

/**
 * Minimal FileProvider replacement (no androidx): serves read-only files from
 * cacheDir/share/ under authority {@value #AUTHORITY}, for ACTION_SEND shares.
 * Fully offline; nothing here touches the network.
 *
 * <p>Declared in AndroidManifest.xml:
 * <pre>{@code
 * <provider android:name=".ShareProvider"
 *     android:authorities="in.neotech.studylab.board.nativeapp.share"
 *     android:exported="false" android:grantUriPermissions="true"/>
 * }</pre>
 * Only plain file names are accepted — any path separator / traversal is
 * rejected, and the canonical resolved file must stay inside cacheDir/share
 * (so symlinks pointing out are rejected too). Staging copies into that dir
 * atomically and prunes stale staged files so the share cache cannot grow
 * without bound; the file just staged is never pruned.
 */
public class ShareProvider extends ContentProvider {
  public static final String AUTHORITY = "in.neotech.studylab.board.nativeapp.share";
  public static final String DIR = "share";
  /** Staged files older than this are pruned on the next stage. */
  static final long MAX_AGE_MS = 24L * 60 * 60 * 1000;
  /** Keep at most this many staged files (newest first). */
  static final int MAX_FILES = 32;

  public static Uri uriFor(String fileName) {
    return new Uri.Builder().scheme("content").authority(AUTHORITY)
        .appendPath(safeName(fileName)).build();
  }
  public static File shareDir(Context c) {
    File d = new File(c.getApplicationContext().getCacheDir(), DIR);
    if (!d.exists()) d.mkdirs();
    return d;
  }

  /** Basename only, filesystem/URI-safe; never empty, never "." or "..". */
  public static String safeName(String fileName) {
    String n = fileName == null ? "" : fileName.replace('\\', '/');
    int slash = n.lastIndexOf('/');
    if (slash >= 0) n = n.substring(slash + 1);
    n = n.replaceAll("[^A-Za-z0-9._-]+", "-").replaceAll("^\\.+", "")
        .replaceAll("^-+|-+$", "");
    if (n.isEmpty() || n.equals(".") || n.equals("..")) n = "board";
    if (n.length() > 100) { // keep the extension when truncating
      int dot = n.lastIndexOf('.');
      String ext = dot > 0 ? n.substring(dot) : "";
      n = n.substring(0, Math.max(1, 100 - ext.length())) + ext;
    }
    return n;
  }

  /**
   * Copy {@code file} into cacheDir/share (atomic) and return the staged file.
   * If a different file already sits under that name it is replaced — the name
   * is what receiving apps see, so it is kept stable. Prunes stale files.
   */
  public static File stage(Context c, File file) throws IOException {
    File dir = shareDir(c);
    File staged = new File(dir, safeName(file.getName()));
    if (!staged.getCanonicalPath().equals(file.getCanonicalPath())) {
      byte[] bytes;
      try (InputStream in = new FileInputStream(file)) {
        bytes = LibraryStore.readAll(in);
      }
      Exporter.writeAtomic(staged, bytes);
    }
    prune(dir, staged);
    return staged;
  }

  /** Stage text content under {@code fileName} (SVG / JSON / .excalidrawlib…). */
  public static File stageText(Context c, String fileName, String text) throws IOException {
    File dir = shareDir(c);
    File staged = new File(dir, safeName(fileName));
    Exporter.writeAtomic(staged, text.getBytes(StandardCharsets.UTF_8));
    prune(dir, staged);
    return staged;
  }

  /** Delete staged files past the age/count caps, except {@code keep}. */
  static void prune(File dir, File keep) {
    try {
      File[] files = dir.listFiles();
      if (files == null) return;
      List<File> staged = new ArrayList<>();
      for (File f : files) if (f.isFile() && !f.getName().endsWith(".tmp")) staged.add(f);
      staged.sort((a, b) -> Long.compare(b.lastModified(), a.lastModified()));
      long cutoff = System.currentTimeMillis() - MAX_AGE_MS;
      for (int i = 0; i < staged.size(); i++) {
        File f = staged.get(i);
        if (keep != null && f.getAbsolutePath().equals(keep.getAbsolutePath())) continue;
        if (i >= MAX_FILES || f.lastModified() < cutoff) f.delete();
      }
      for (File f : files) // orphaned temp files from a crashed stage
        if (f.isFile() && f.getName().endsWith(".tmp") && f.lastModified() < cutoff)
          f.delete();
    } catch (Exception ignored) { /* pruning must never break a share */ }
  }

  @Override public boolean onCreate() { return true; }

  private File resolve(Uri uri) throws FileNotFoundException {
    Context ctx = getContext();
    if (ctx == null || uri == null) throw new FileNotFoundException("no context");
    if (!AUTHORITY.equals(uri.getAuthority()))
      throw new FileNotFoundException("bad authority");
    String name = uri.getLastPathSegment();
    if (name == null || name.isEmpty() || name.contains("/") || name.contains("\\")
        || name.equals(".") || name.equals("..") || name.contains("\0"))
      throw new FileNotFoundException("bad name");
    File dir = shareDir(ctx);
    File f = new File(dir, name);
    try {
      String dirPath = dir.getCanonicalPath();
      if (!f.getCanonicalPath().startsWith(dirPath + File.separator))
        throw new FileNotFoundException("outside share dir");
    } catch (IOException e) { throw new FileNotFoundException("bad path"); }
    if (!f.isFile()) throw new FileNotFoundException(name);
    return f;
  }

  @Override public ParcelFileDescriptor openFile(Uri uri, String mode)
      throws FileNotFoundException {
    if (mode != null && !mode.equals("r") && !mode.equals("rt"))
      throw new FileNotFoundException("read-only");
    return ParcelFileDescriptor.open(resolve(uri), ParcelFileDescriptor.MODE_READ_ONLY);
  }

  @Override public String getType(Uri uri) {
    return Exporter.mimeFor(uri == null ? null : uri.getLastPathSegment());
  }

  @Override public Cursor query(Uri uri, String[] proj, String sel, String[] args,
      String sort) {
    String[] columns = proj == null || proj.length == 0
        ? new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE} : proj;
    MatrixCursor c = new MatrixCursor(columns);
    try {
      File f = resolve(uri);
      Object[] row = new Object[columns.length];
      for (int i = 0; i < columns.length; i++) {
        if (OpenableColumns.DISPLAY_NAME.equals(columns[i])) row[i] = f.getName();
        else if (OpenableColumns.SIZE.equals(columns[i])) row[i] = f.length();
        else row[i] = null;
      }
      c.addRow(row);
    } catch (FileNotFoundException ignored) { /* empty cursor, as before */ }
    return c;
  }

  @Override public Uri insert(Uri uri, ContentValues values) {
    throw new UnsupportedOperationException("read-only");
  }
  @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
  @Override public int delete(Uri uri, String s, String[] a) { return 0; }
}
