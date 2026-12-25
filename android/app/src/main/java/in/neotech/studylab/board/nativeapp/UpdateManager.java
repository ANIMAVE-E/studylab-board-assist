package in.neotech.studylab.board.nativeapp;
import org.json.*;
import java.io.*; import java.net.*; import java.nio.charset.StandardCharsets;
/**
 * In-app update: check GitHub Releases of the project repo for a newer
 * Study Lab Board APK, download it, hand it to the system installer.
 * Offline-safe: every failure returns null / throws to the caller, which
 * stays silent for automatic checks. Pure logic (version compare, release
 * parsing) is Android-free and unit-tested.
 * Release convention: tag "v1.2.0" (or "1.2.0") with a .apk asset attached.
 */
public class UpdateManager {
  /** Stable public update channel: version manifest + base64 APK in the
   *  public Project One repo (raw.githubusercontent.com). Future updates
   *  are pushed by replacing app-update/version.json + studylab-board.apk.b64. */
  public static final String RELEASES_URL =
      "https://studylab-board-assist1.rdsubham27.workers.dev/app-update/version.json";
  public static final String CURRENT_VERSION = "1.19.0";

  public static class Info {
    public final String version, apkUrl, notes, sha256;
    Info(String v,String u,String n){this(v,u,n,"");}
    Info(String v,String u,String n,String sha){version=v;apkUrl=u;notes=n==null?"":n;sha256=sha==null?"":sha;}
  }

  /** "v1.2.0" / "1.2" -> {1,2,0}; non-numeric parts stop parsing. */
  public static int[] parseVersion(String s){
    if(s==null)return new int[]{0};
    s=s.trim(); if(s.startsWith("v")||s.startsWith("V"))s=s.substring(1);
    int dash=s.indexOf('-'); if(dash>=0)s=s.substring(0,dash);
    String[] parts=s.split("\\."); int[] out=new int[Math.max(1,parts.length)];
    for(int i=0;i<parts.length;i++){
      try{out[i]=Integer.parseInt(parts[i].replaceAll("[^0-9].*$",""));}
      catch(Exception e){out[i]=0;}
    }
    return out;
  }
  public static int compareVersions(String a,String b){
    int[] x=parseVersion(a),y=parseVersion(b);
    for(int i=0;i<Math.max(x.length,y.length);i++){
      int xi=i<x.length?x[i]:0, yi=i<y.length?y[i]:0;
      if(xi!=yi)return xi<yi?-1:1;
    }
    return 0;
  }
  public static boolean isNewer(String candidate,String current){
    return compareVersions(candidate,current)>0;
  }

  /** Parse the update manifest {version, apkUrl, notes, sha256};
   *  also accepts a GitHub latest-release body as fallback. */
  public static Info parseRelease(String json){
    try{
      JSONObject o=new JSONObject(json);
      String version=o.optString("version","");
      String url=o.optString("apkUrl","");
      if(!version.isEmpty()&&url.startsWith("https://"))
        return new Info(version,url,o.optString("notes",""),o.optString("sha256",""));
      String tag=o.optString("tag_name","");
      if(tag.isEmpty())return null;
      version=tag.startsWith("v")||tag.startsWith("V")?tag.substring(1):tag;
      JSONArray assets=o.optJSONArray("assets");
      if(assets==null)return null;
      for(int i=0;i<assets.length();i++){
        JSONObject a=assets.optJSONObject(i); if(a==null)continue;
        String name=a.optString("name","");
        String u=a.optString("browser_download_url","");
        if(name.toLowerCase().endsWith(".apk")&&u.startsWith("https://"))
          return new Info(version,u,o.optString("body",""));
      }
      return null;
    }catch(Exception e){return null;}
  }

  /** Network check; null when offline / no release / no APK. Never throws. */
  public static Info checkLatest(){
    HttpURLConnection c=null;
    try{
      c=(HttpURLConnection)new URL(RELEASES_URL).openConnection();
      c.setConnectTimeout(8000); c.setReadTimeout(8000);
      c.setRequestProperty("Accept","application/vnd.github+json");
      c.setRequestProperty("User-Agent","StudyLabBoard-Android");
      if(c.getResponseCode()!=200)return null;
      return parseRelease(readAll(c.getInputStream()));
    }catch(Exception e){return null;}
    finally{if(c!=null)c.disconnect();}
  }

  public static void download(Info info,File dest)throws IOException{
    download(info.apkUrl,dest);
    if(!info.sha256.isEmpty()){
      String actual=sha256Hex(dest);
      if(!actual.equalsIgnoreCase(info.sha256))
        throw new IOException("update checksum mismatch");
    }
  }
  public static String sha256Hex(File f)throws IOException{
    try{
      java.security.MessageDigest md=java.security.MessageDigest.getInstance("SHA-256");
      try(InputStream in=new FileInputStream(f)){
        byte[] buf=new byte[16384]; int n;
        while((n=in.read(buf))>0)md.update(buf,0,n);
      }
      StringBuilder sb=new StringBuilder();
      for(byte b:md.digest())sb.append(String.format("%02x",b));
      return sb.toString();
    }catch(java.security.NoSuchAlgorithmException e){throw new IOException(e);}
  }
  /** Download APK to a file; ".b64" URLs are base64 text (repo channel). */
  public static void download(String url,File dest)throws IOException{
    HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
    c.setConnectTimeout(15000); c.setReadTimeout(60000);
    c.setRequestProperty("User-Agent","StudyLabBoard-Android");
    c.setInstanceFollowRedirects(true);
    try{
      if(c.getResponseCode()!=200)throw new IOException("HTTP "+c.getResponseCode());
      try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(dest)){
        if(url.endsWith(".b64")){
          out.write(decodeBase64(readAll(in)));
        }else{
          byte[] buf=new byte[16384]; int n;
          while((n=in.read(buf))>0)out.write(buf,0,n);
        }
      }
    }finally{c.disconnect();}
    if(dest.length()<10000)throw new IOException("download too small");
  }

  /** Pure base64 decode (whitespace-tolerant; no API-level dependency). */
  public static byte[] decodeBase64(String text){
    String t=text.replaceAll("\\s","");
    ByteArrayOutputStream out=new ByteArrayOutputStream(t.length()*3/4);
    int acc=0,bits=0;
    for(int i=0;i<t.length();i++){
      char ch=t.charAt(i); if(ch=='=')break;
      int v=ch>='A'&&ch<='Z'?ch-'A':ch>='a'&&ch<='z'?ch-'a'+26
          :ch>='0'&&ch<='9'?ch-'0'+52:ch=='+'?62:ch=='/'?63:-1;
      if(v<0)continue;
      acc=(acc<<6)|v; bits+=6;
      if(bits>=8){bits-=8;out.write((acc>>bits)&0xFF);}
    }
    return out.toByteArray();
  }
  private static String readAll(InputStream in)throws IOException{
    ByteArrayOutputStream out=new ByteArrayOutputStream();
    byte[] buf=new byte[8192]; int n;
    while((n=in.read(buf))>0)out.write(buf,0,n);
    return new String(out.toByteArray(),StandardCharsets.UTF_8);
  }
}
