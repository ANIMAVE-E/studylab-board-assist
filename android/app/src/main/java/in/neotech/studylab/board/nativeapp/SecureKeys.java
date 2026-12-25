package in.neotech.studylab.board.nativeapp;
import android.content.*; import android.security.keystore.*; import android.util.Base64;
import java.security.KeyStore; import javax.crypto.*; import javax.crypto.spec.GCMParameterSpec;
/**
 * API keys: AES-256-GCM, wrapping key in AndroidKeyStore, ciphertext only
 * in private prefs. Keys are never logged, never shown except masked
 * (last4), and never leave the device except as the auth header of the
 * exact route the user picked.
 */
public class SecureKeys {
  public static final String[] PROVIDERS={"meta","gemini","claude","openai"};
  private final SharedPreferences prefs;
  public SecureKeys(Context c){prefs=c.getSharedPreferences("secure_keys",Context.MODE_PRIVATE);}
  private SecretKey key()throws Exception{ KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
    if(!ks.containsAlias("sl_keys")){KeyGenerator g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
      g.init(new KeyGenParameterSpec.Builder("sl_keys",KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());g.generateKey();}
    return (SecretKey)ks.getKey("sl_keys",null); }
  /** Saves (trimmed) or, for null/blank, clears a key. Returns success. */
  public boolean put(String provider,String value){ try{
    if(provider==null)return false;
    if(value==null||value.trim().isEmpty()){prefs.edit().remove(provider).apply();return true;}
    Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());
    String stored=Base64.encodeToString(c.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(c.doFinal(value.trim().getBytes("UTF-8")),Base64.NO_WRAP);
    prefs.edit().putString(provider,stored).apply(); return true; }catch(Exception e){return false;} }
  public boolean remove(String provider){return put(provider,null);}
  public String get(String provider){ try{if(provider==null)return null;
    String s=prefs.getString(provider,null);if(s==null)return null;
    String[] p=s.split(":");if(p.length!=2)return null;Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(p[0],Base64.NO_WRAP)));
    return new String(c.doFinal(Base64.decode(p[1],Base64.NO_WRAP)),"UTF-8");}catch(Exception e){return null;} }
  public boolean has(String p){String v=get(p);return v!=null&&!v.isEmpty();}
  public String masked(String p){String v=get(p);return v==null||v.length()<4?"":"\u2022\u2022\u2022\u2022"+v.substring(v.length()-4);}
  /** Key for an explicit route, or null when that route sends no user
   *  key (Meta via Cloudflare) or none is saved. Never substitutes
   *  another provider's key. */
  public String keyForRoute(Route route){
    if(route==null||route.keyProvider()==null)return null;
    return get(route.keyProvider()); }
  public boolean hasKeyForRoute(Route route){
    return route!=null&&route.keyProvider()!=null&&has(route.keyProvider()); }
}
