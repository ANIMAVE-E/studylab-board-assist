import in.neotech.studylab.board.nativeapp.UpdateManager;
/** Plain-main tests for in-app update logic. Run via tests/run-tests.sh. */
public final class UpdateManagerTest {
  private static int checks=0;
  static void ok(boolean c,String m){checks++;if(!c)throw new AssertionError(m);}
  public static void main(String[] a)throws Exception{
    ok(UpdateManager.compareVersions("1.1.0","1.0.0")>0,"minor newer");
    ok(UpdateManager.compareVersions("v2.0","1.9.9")>0,"v prefix major");
    ok(UpdateManager.compareVersions("1.1.0","1.1.0")==0,"equal");
    ok(UpdateManager.compareVersions("1.0.9","1.1.0")<0,"older");
    ok(UpdateManager.compareVersions("1.2","1.2.0")==0,"missing patch");
    String[] cv=UpdateManager.CURRENT_VERSION.split("\\.");
    ok(UpdateManager.isNewer(cv[0]+"."+cv[1]+"."+(Integer.parseInt(cv[2])+1),UpdateManager.CURRENT_VERSION),"patch update");
    ok(!UpdateManager.isNewer(UpdateManager.CURRENT_VERSION,UpdateManager.CURRENT_VERSION),"self not newer");
    String json="{\"tag_name\":\"v9.9.9\",\"body\":\"notes\",\"assets\":["
      +"{\"name\":\"notes.txt\",\"browser_download_url\":\"https://x/notes.txt\"},"
      +"{\"name\":\"app-debug.apk\",\"browser_download_url\":\"https://github.com/x/app.apk\"}]}";
    UpdateManager.Info i=UpdateManager.parseRelease(json);
    ok(i!=null&&i.version.equals("9.9.9"),"parse version");
    ok(i!=null&&i.apkUrl.endsWith(".apk"),"parse apk url");
    ok(UpdateManager.parseRelease("{\"tag_name\":\"v1.0\",\"assets\":[]}")==null,"no apk null");
    ok(UpdateManager.parseRelease("not json")==null,"bad json null");
    ok(UpdateManager.parseRelease("{\"assets\":[{\"name\":\"a.apk\",\"browser_download_url\":\"http://x/a.apk\"}]}")==null,"no tag/http rejected");
    UpdateManager.Info m=UpdateManager.parseRelease(
      "{\"version\":\"1.2.0\",\"apkUrl\":\"https://raw.githubusercontent.com/x/app.apk.b64\",\"notes\":\"n\",\"sha256\":\"abc\"}");
    ok(m!=null&&m.version.equals("1.2.0")&&m.sha256.equals("abc"),"manifest parse");
    ok(new String(UpdateManager.decodeBase64("aGVs\nbG8="),"UTF-8").equals("hello"),"b64 decode");
    System.out.println("UpdateManagerTest: "+checks+" checks passed");
  }
}
