package in.neotech.studylab.board.nativeapp;
import java.util.*;
import org.json.*;

/**
 * Board model + pure geometry. Android-free so it is unit-testable on the JVM.
 * All coordinates are world units. An element's stored geometry is unrotated;
 * {@code angle} (degrees, clockwise) rotates it about its bounds centre when
 * drawn/hit-tested. Points of FREEDRAW/LINE/ARROW are absolute world points.
 */
public class Model {
  public enum Type { FREEDRAW, RECT, ELLIPSE, DIAMOND, LINE, ARROW, TEXT, STICKY, FRAME, IMAGE, TRIANGLE }
  public enum Handle { NW, N, NE, E, SE, S, SW, W, ROTATE }
  public enum Align { LEFT, CENTER_H, RIGHT, TOP, CENTER_V, BOTTOM }

  public static class El {
    public String id = UUID.randomUUID().toString();
    public Type type; public float x,y,w,h; public String text="";
    public int stroke=0xFF1E1E1E, fill=0x00000000; public float strokeWidth=2f, fontSize=20f;
    public List<float[]> points=new ArrayList<>(); public boolean dashed=false;
    // Phase 1-2 board core. All default to the pre-existing behaviour, so old
    // saved scenes (without these keys) load unchanged.
    public float angle=0f;                 // degrees clockwise about centre
    public boolean locked=false;           // not selectable/movable/erasable
    public boolean flipX=false, flipY=false;
    public float roughness=1f;             // 0 = exact/smooth stroke, 1 = hand-drawn
    public String groupId="";              // "" = ungrouped
    public String containerId="";          // TEXT label bound inside this container
    public String labelId="";              // container -> its bound TEXT label
    public String startBindingId="", endBindingId=""; // LINE/ARROW endpoints bound to shapes
    // Official Excalidraw element props (defaults = official defaults)
    public String fillStyle="solid", strokeStyle="solid", textAlign="left", link="";
    public String origin=""; // "ai" = drawn by Assist, ""/"user" = learner's own
    public String pencil="graphite"; // freedraw type: graphite|soft|shading|charcoal|ink|marker|crayon
    public float roundness=1f, opacity=100f; public int fontFamily=5; // 1=round edges, Excalifont
    public El(Type t,float x,float y,float w,float h){type=t;this.x=x;this.y=y;this.w=w;this.h=h;}
    public boolean isPointType(){return type==Type.FREEDRAW||type==Type.LINE||type==Type.ARROW;}
    public boolean isBindable(){return !isPointType()&&type!=Type.FRAME;}
    public JSONObject toJson() throws Exception { JSONObject o=new JSONObject();
      o.put("id",id);o.put("type",type.name());o.put("x",x);o.put("y",y);o.put("w",w);o.put("h",h);
      o.put("text",text);o.put("stroke",stroke);o.put("fill",fill);o.put("sw",strokeWidth);o.put("fs",fontSize);o.put("dashed",dashed);
      o.put("angle",angle);o.put("locked",locked);o.put("flipX",flipX);o.put("flipY",flipY);o.put("roughness",roughness);
      o.put("groupId",groupId);o.put("containerId",containerId);o.put("labelId",labelId);
      o.put("startBindingId",startBindingId);o.put("endBindingId",endBindingId);
      o.put("fillStyle",fillStyle);o.put("strokeStyle",dashed?"dashed":strokeStyle);o.put("textAlign",textAlign);o.put("link",link);
      o.put("roundness",roundness);o.put("opacity",opacity);o.put("fontFamily",fontFamily);
      o.put("origin",origin==null?"":origin);o.put("pencil",pencil==null?"graphite":pencil);
      JSONArray p=new JSONArray(); for(float[] q:points){JSONArray a=new JSONArray();a.put(q[0]);a.put(q[1]);p.put(a);} o.put("points",p); return o; }
    public static El fromJson(JSONObject o) throws Exception { El e=new El(Type.valueOf(o.getString("type")),(float)o.getDouble("x"),(float)o.getDouble("y"),(float)o.getDouble("w"),(float)o.getDouble("h"));
      e.id=o.optString("id",e.id);e.text=o.optString("text","");e.stroke=o.optInt("stroke",e.stroke);e.fill=o.optInt("fill",0);
      e.strokeWidth=(float)o.optDouble("sw",2);e.fontSize=(float)o.optDouble("fs",20);e.dashed=o.optBoolean("dashed");
      e.angle=(float)o.optDouble("angle",0);e.locked=o.optBoolean("locked");
      e.flipX=o.optBoolean("flipX");e.flipY=o.optBoolean("flipY");e.roughness=(float)o.optDouble("roughness",1);
      e.groupId=o.optString("groupId","");e.containerId=o.optString("containerId","");e.labelId=o.optString("labelId","");
      e.startBindingId=o.optString("startBindingId","");e.endBindingId=o.optString("endBindingId","");
      e.fillStyle=o.optString("fillStyle","solid");e.strokeStyle=o.optString("strokeStyle",e.dashed?"dashed":"solid");
      e.dashed="dashed".equals(e.strokeStyle);e.textAlign=o.optString("textAlign","left");e.link=o.optString("link","");
      e.roundness=(float)o.optDouble("roundness",1);e.opacity=(float)o.optDouble("opacity",100);e.fontFamily=o.optInt("fontFamily",5);
      e.origin=o.optString("origin","");e.pencil=o.optString("pencil","graphite");
      JSONArray p=o.optJSONArray("points"); if(p!=null)for(int i=0;i<p.length();i++){JSONArray a=p.getJSONArray(i);e.points.add(new float[]{(float)a.getDouble(0),(float)a.getDouble(1)});} return e; }
    public El copy(){ try{return fromJson(toJson());}catch(Exception ex){return this;} }
    /** Unrotated bounds {l,t,r,b}; point types use their points. */
    public float[] bounds(){ float l=Math.min(x,x+w),r=Math.max(x,x+w),t=Math.min(y,y+h),b=Math.max(y,y+h);
      if(isPointType()&&!points.isEmpty()){l=1e9f;t=1e9f;r=-1e9f;b=-1e9f;
        for(float[] q:points){l=Math.min(l,q[0]);t=Math.min(t,q[1]);r=Math.max(r,q[0]);b=Math.max(b,q[1]);}}
      return new float[]{l,t,r,b}; }
    public float[] center(){float[] b=bounds();return new float[]{(b[0]+b[2])/2f,(b[1]+b[3])/2f};}
    /** Axis-aligned bounds after rotation about the centre. */
    public float[] rotatedBounds(){ float[] b=bounds(); if(angle==0)return b;
      float[] c=center(); float[] out={1e9f,1e9f,-1e9f,-1e9f};
      float[][] corners={{b[0],b[1]},{b[2],b[1]},{b[2],b[3]},{b[0],b[3]}};
      for(float[] q:corners){float[] r=rotatePoint(q[0],q[1],c[0],c[1],angle);
        out[0]=Math.min(out[0],r[0]);out[1]=Math.min(out[1],r[1]);out[2]=Math.max(out[2],r[0]);out[3]=Math.max(out[3],r[1]);}
      return out; }
    public boolean contains(float px,float py){
      if(angle!=0){float[] c=center();float[] q=rotatePoint(px,py,c[0],c[1],-angle);px=q[0];py=q[1];}
      float[] b=bounds(); float l=b[0],t=b[1],r=b[2],bb=b[3];
      if(isPointType()){ for(float[] q:points) if(Math.hypot(q[0]-px,q[1]-py)<14) return true;
        return points.isEmpty()&&px>=l-8&&px<=r+8&&py>=t-8&&py<=bb+8; }
      return px>=l-6&&px<=r+6&&py>=t-6&&py<=bb+6; }
    public void move(float dx,float dy){ x+=dx;y+=dy; for(float[] q:points){q[0]+=dx;q[1]+=dy;} }
    /** Restore geometry (not identity/style) from a snapshot copy. */
    public void restoreGeometryFrom(El o){x=o.x;y=o.y;w=o.w;h=o.h;angle=o.angle;fontSize=o.fontSize;
      flipX=o.flipX;flipY=o.flipY;points=new ArrayList<>();
      for(float[] q:o.points)points.add(new float[]{q[0],q[1]});}
    /** Map this element from oldBounds into newBounds (resize scaling). */
    public void scaleFrom(float[] ob,float[] nb){
      float ow=ob[2]-ob[0],oh=ob[3]-ob[1];
      float sx=ow==0?1:(nb[2]-nb[0])/ow, sy=oh==0?1:(nb[3]-nb[1])/oh;
      x=nb[0]+(x-ob[0])*sx; y=nb[1]+(y-ob[1])*sy; w*=sx; h*=sy;
      for(float[] q:points){q[0]=nb[0]+(q[0]-ob[0])*sx;q[1]=nb[1]+(q[1]-ob[1])*sy;}
      if(type==Type.TEXT&&sx!=0&&sy!=0)
        fontSize=Math.max(8f,fontSize*(float)Math.sqrt(Math.abs(sx*sy)));
    }
  }

  public static float[] rotatePoint(float px,float py,float cx,float cy,float deg){
    double a=Math.toRadians(deg),cos=Math.cos(a),sin=Math.sin(a);
    float dx=px-cx,dy=py-cy;
    return new float[]{cx+(float)(dx*cos-dy*sin),cy+(float)(dx*sin+dy*cos)}; }
  public static float normAngle(float deg){deg%=360f;if(deg>180f)deg-=360f;if(deg<=-180f)deg+=360f;return deg;}

  public static El byId(List<El> els,String id){ if(id==null||id.isEmpty())return null;
    for(El e:els)if(id.equals(e.id))return e; return null; }

  /** Union of rotated bounds, or null for an empty selection. */
  public static float[] selectionBounds(List<El> sel){ if(sel==null||sel.isEmpty())return null;
    float[] out={1e9f,1e9f,-1e9f,-1e9f};
    for(El e:sel){float[] b=e.rotatedBounds();
      out[0]=Math.min(out[0],b[0]);out[1]=Math.min(out[1],b[1]);out[2]=Math.max(out[2],b[2]);out[3]=Math.max(out[3],b[3]);}
    return out; }

  /**
   * Expand a selection with group mates and container&lt;-&gt;bound-label pairs,
   * preserving board order. Locked elements are never pulled in.
   */
  public static List<El> expandSelection(List<El> els,Collection<El> sel){
    Set<String> groups=new HashSet<>(),ids=new HashSet<>();
    for(El e:sel){ids.add(e.id);if(!e.groupId.isEmpty())groups.add(e.groupId);
      if(!e.containerId.isEmpty())ids.add(e.containerId);
      if(!e.labelId.isEmpty())ids.add(e.labelId);}
    List<El> out=new ArrayList<>();
    for(El e:els){ if(e.locked&&!sel.contains(e))continue;
      if(ids.contains(e.id)||(!e.groupId.isEmpty()&&groups.contains(e.groupId)))out.add(e); }
    // One more pass: a group mate's label/container joins too.
    Set<String> extra=new HashSet<>();
    for(El e:out){if(!e.containerId.isEmpty())extra.add(e.containerId);if(!e.labelId.isEmpty())extra.add(e.labelId);}
    for(El e:els)if(extra.contains(e.id)&&!out.contains(e)&&!e.locked)out.add(e);
    return out; }

  // ---- resize / rotate ----------------------------------------------------

  /** New bounds when dragging {@code handle} of {@code ob} by (dx,dy). Min size 10. */
  public static float[] resizeBounds(float[] ob,Handle handle,float dx,float dy,boolean keepAspect){
    float l=ob[0],t=ob[1],r=ob[2],b=ob[3];
    switch(handle){
      case NW: l+=dx;t+=dy;break; case N: t+=dy;break; case NE: r+=dx;t+=dy;break;
      case E: r+=dx;break; case SE: r+=dx;b+=dy;break; case S: b+=dy;break;
      case SW: l+=dx;b+=dy;break; case W: l+=dx;break; default: break;
    }
    if(keepAspect&&(ob[2]-ob[0])>0&&(ob[3]-ob[1])>0
        &&(handle==Handle.NW||handle==Handle.NE||handle==Handle.SE||handle==Handle.SW)){
      float ratio=(ob[2]-ob[0])/(ob[3]-ob[1]);
      float nw=Math.max(10,r-l),nh=nw/ratio;
      if(handle==Handle.NW||handle==Handle.SW)l=r-nw; else r=l+nw;
      if(handle==Handle.NW||handle==Handle.NE)t=b-nh; else b=t+nh;
    }
    if(r-l<10){ if(handle==Handle.NW||handle==Handle.W||handle==Handle.SW)l=r-10; else r=l+10; }
    if(b-t<10){ if(handle==Handle.NW||handle==Handle.N||handle==Handle.NE)t=b-10; else b=t+10; }
    return new float[]{l,t,r,b}; }

  /** Rotate every element about (cx,cy): centre orbits, own angle advances. */
  public static void rotateSelection(List<El> sel,float cx,float cy,float deltaDeg){
    for(El e:sel){ if(e.locked)continue;
      float[] c=e.center(); float[] nc=rotatePoint(c[0],c[1],cx,cy,deltaDeg);
      e.move(nc[0]-c[0],nc[1]-c[1]); e.angle=normAngle(e.angle+deltaDeg); } }

  /** Snap an angle delta to a 15-degree step when within {@code within} degrees. */
  public static float snapAngle(float deg,float within){
    float step=Math.round(deg/15f)*15f;
    return Math.abs(deg-step)<=within?step:deg; }

  // ---- group / lock / flip / align ----------------------------------------

  /** Group the (unlocked) selection; returns the group id or null if &lt;2. */
  public static String group(List<El> sel){
    List<El> free=new ArrayList<>(); for(El e:sel)if(!e.locked)free.add(e);
    if(free.size()<2)return null;
    String gid=UUID.randomUUID().toString();
    for(El e:free)e.groupId=gid;
    return gid; }
  public static void ungroup(List<El> sel){for(El e:sel)e.groupId="";}
  public static void setLocked(List<El> sel,boolean locked){for(El e:sel)e.locked=locked;}

  /**
   * Flip the selection about its own centre. Centres and stored points are
   * mirrored; flipX/flipY record the state for shape/image rendering.
   * Bound labels keep readable text (only their position mirrors, then
   * syncLabels recentres them on their container).
   */
  public static void flip(List<El> sel,boolean horizontal){
    float[] b=selectionBounds(sel); if(b==null)return;
    float cx=(b[0]+b[2])/2f,cy=(b[1]+b[3])/2f;
    for(El e:sel){ if(e.locked)continue;
      float[] c=e.center();
      float dx=horizontal?2*(cx-c[0]):0, dy=horizontal?0:2*(cy-c[1]);
      // Mirror stored points about the selection centre, then the box.
      for(float[] q:e.points){ if(horizontal)q[0]=2*cx-q[0]; else q[1]=2*cy-q[1]; }
      e.x+=dx;e.y+=dy;
      if(e.type!=Type.TEXT){ if(horizontal)e.flipX=!e.flipX; else e.flipY=!e.flipY; }
      e.angle=normAngle(-e.angle); } }

  /** Align unlocked elements; bound labels follow their container. */
  public static void align(List<El> els,List<El> sel,Align mode){
    List<El> free=new ArrayList<>();
    for(El e:sel)if(!e.locked&&!(e.type==Type.TEXT&&!e.containerId.isEmpty()&&sel.contains(byId(els,e.containerId))))free.add(e);
    float[] b=selectionBounds(free); if(b==null||free.size()<2)return;
    for(El e:free){ float[] eb=e.rotatedBounds(); float dx=0,dy=0;
      switch(mode){
        case LEFT: dx=b[0]-eb[0];break;
        case CENTER_H: dx=(b[0]+b[2])/2f-(eb[0]+eb[2])/2f;break;
        case RIGHT: dx=b[2]-eb[2];break;
        case TOP: dy=b[1]-eb[1];break;
        case CENTER_V: dy=(b[1]+b[3])/2f-(eb[1]+eb[3])/2f;break;
        case BOTTOM: dy=b[3]-eb[3];break;
      }
      e.move(dx,dy); }
    syncLabels(els); updateBindings(els); }

  /** Equal gaps between elements along an axis; needs at least 3. */
  public static void distribute(List<El> els,List<El> sel,boolean horizontal){
    List<El> free=new ArrayList<>();
    for(El e:sel)if(!e.locked&&!(e.type==Type.TEXT&&!e.containerId.isEmpty()&&sel.contains(byId(els,e.containerId))))free.add(e);
    if(free.size()<3)return;
    free.sort(Comparator.comparingDouble(e->{float[] b=e.rotatedBounds();return horizontal?b[0]:b[1];}));
    float[] first=free.get(0).rotatedBounds(),last=free.get(free.size()-1).rotatedBounds();
    float span=(horizontal?last[2]-first[0]:last[3]-first[1]);
    float sizes=0; for(El e:free){float[] b=e.rotatedBounds();sizes+=horizontal?b[2]-b[0]:b[3]-b[1];}
    float gap=(span-sizes)/(free.size()-1);
    float cursor=horizontal?first[0]:first[1];
    for(El e:free){ float[] b=e.rotatedBounds();
      if(horizontal)e.move(cursor-b[0],0); else e.move(0,cursor-b[1]);
      cursor+=(horizontal?b[2]-b[0]:b[3]-b[1])+gap; }
    syncLabels(els); updateBindings(els); }

  // ---- bound labels ---------------------------------------------------------

  /** Bind a TEXT element as the centred label of a container shape. */
  public static void attachLabel(El container,El label){
    container.labelId=label.id; label.containerId=container.id; label.type=Type.TEXT;
    syncLabel(container,label); }
  public static void detachLabel(List<El> els,El e){
    El other=byId(els,e.containerId.isEmpty()?e.labelId:e.containerId);
    if(other!=null){ if(other.id.equals(e.containerId))other.labelId=""; else other.containerId=""; }
    e.containerId=""; e.labelId=""; }
  public static void syncLabel(El container,El label){
    float[] b=container.bounds(); float cx=(b[0]+b[2])/2f,cy=(b[1]+b[3])/2f;
    int lines=Math.max(1,label.text==null?1:label.text.split("\n").length);
    label.w=Math.max(40f,(b[2]-b[0])-16f);
    label.h=Math.max(26f,lines*(label.fontSize+4f));
    label.x=cx-label.w/2f; label.y=cy-label.h/2f; label.angle=container.angle; }
  /** Recentre every bound label; drop links whose partner is gone. */
  public static void syncLabels(List<El> els){
    for(El e:els){
      if(!e.containerId.isEmpty()){ El c=byId(els,e.containerId);
        if(c==null)e.containerId=""; else {c.labelId=e.id;syncLabel(c,e);} }
      else if(!e.labelId.isEmpty()&&byId(els,e.labelId)==null)e.labelId=""; } }

  // ---- arrow binding --------------------------------------------------------

  /** Topmost bindable shape whose bounds (expanded by tol) contain the point. */
  public static El bindCandidate(List<El> els,El arrow,float px,float py,float tol){
    for(int i=els.size()-1;i>=0;i--){ El e=els.get(i);
      if(e==arrow||!e.isBindable())continue;
      if(e.type==Type.TEXT&&!e.containerId.isEmpty())continue; // label -> bind its container
      float[] b=e.rotatedBounds();
      if(px>=b[0]-tol&&px<=b[2]+tol&&py>=b[1]-tol&&py<=b[3]+tol)return e; }
    return null; }

  /**
   * Bind a line/arrow's endpoints to shapes under them (within tol), or clear
   * a binding whose endpoint no longer touches a shape. Endpoints then snap
   * to the bound shape's perimeter via updateBindings.
   */
  public static void bindArrow(El arrow,List<El> els,float tol){
    if(!(arrow.type==Type.ARROW||arrow.type==Type.LINE)||arrow.points.size()<2)return;
    float[] s=arrow.points.get(0),e=arrow.points.get(arrow.points.size()-1);
    El sc=bindCandidate(els,arrow,s[0],s[1],tol), ec=bindCandidate(els,arrow,e[0],e[1],tol);
    arrow.startBindingId=sc==null?"":sc.id;
    arrow.endBindingId=ec==null?"":ec.id;
    updateBindings(els); }

  /** Point on a shape's perimeter facing (tx,ty), 1 unit outside the edge. */
  public static float[] perimeterPoint(El shape,float tx,float ty){
    float[] b=shape.bounds(); float cx=(b[0]+b[2])/2f,cy=(b[1]+b[3])/2f;
    float dx=tx-cx,dy=ty-cy;
    if(dx==0&&dy==0)return new float[]{b[2]+1,cy};
    float hw=(b[2]-b[0])/2f+1,hh=(b[3]-b[1])/2f+1;
    float scale;
    if(shape.type==Type.ELLIPSE){ scale=1f/(float)Math.sqrt((dx*dx)/(hw*hw)+(dy*dy)/(hh*hh)); }
    else scale=Math.min(dx==0?1e9f:hw/Math.abs(dx),dy==0?1e9f:hh/Math.abs(dy));
    float[] p={cx+dx*scale,cy+dy*scale};
    if(shape.angle!=0)p=rotatePoint(p[0],p[1],cx,cy,shape.angle);
    return p; }

  /** Re-glue every bound endpoint to its shape; clear bindings to gone shapes. */
  public static void updateBindings(List<El> els){
    for(El a:els){ if(!(a.type==Type.ARROW||a.type==Type.LINE)||a.points.size()<2)continue;
      float[] s=a.points.get(0),e=a.points.get(a.points.size()-1);
      if(!a.startBindingId.isEmpty()){ El t=byId(els,a.startBindingId);
        if(t==null)a.startBindingId=""; else {float[] p=perimeterPoint(t,e[0],e[1]);s[0]=p[0];s[1]=p[1];} }
      if(!a.endBindingId.isEmpty()){ El t=byId(els,a.endBindingId);
        if(t==null)a.endBindingId=""; else {float[] p=perimeterPoint(t,s[0],s[1]);e[0]=p[0];e[1]=p[1];} }
      a.x=s[0];a.y=s[1];a.w=e[0]-s[0];a.h=e[1]-s[1]; } }

  // ---- marquee / lasso ------------------------------------------------------

  public static boolean pointInPolygon(List<float[]> poly,float px,float py){
    boolean inside=false;
    for(int i=0,j=poly.size()-1;i<poly.size();j=i++){
      float xi=poly.get(i)[0],yi=poly.get(i)[1],xj=poly.get(j)[0],yj=poly.get(j)[1];
      if((yi>py)!=(yj>py)&&px<(xj-xi)*(py-yi)/(yj-yi)+xi)inside=!inside; }
    return inside; }
  /** Unlocked elements intersecting the rect (any corner order). */
  public static List<El> elsInRect(List<El> els,float x1,float y1,float x2,float y2){
    float l=Math.min(x1,x2),r=Math.max(x1,x2),t=Math.min(y1,y2),b=Math.max(y1,y2);
    List<El> out=new ArrayList<>();
    for(El e:els){ if(e.locked)continue; float[] eb=e.rotatedBounds();
      if(eb[0]<=r&&eb[2]>=l&&eb[1]<=b&&eb[3]>=t)out.add(e); }
    return out; }
  /** Unlocked elements whose centre or any bounds corner lies in the lasso. */
  public static List<El> elsInLasso(List<El> els,List<float[]> poly){
    List<El> out=new ArrayList<>(); if(poly.size()<3)return out;
    for(El e:els){ if(e.locked)continue; float[] b=e.rotatedBounds(); float[] c=e.center();
      if(pointInPolygon(poly,c[0],c[1])
          ||pointInPolygon(poly,b[0],b[1])||pointInPolygon(poly,b[2],b[1])
          ||pointInPolygon(poly,b[2],b[3])||pointInPolygon(poly,b[0],b[3]))out.add(e); }
    return out; }

  // ---- snapping ---------------------------------------------------------------

  /**
   * Adjust a move delta so the moving bounds snap to the grid (gridSize&gt;0)
   * and/or to other elements' edges/centres, within threshold. Returns
   * {dx,dy,guideX,guideY}; guides are NaN when nothing snapped on that axis.
   */
  public static float[] snapDelta(List<El> els,List<El> moving,float[] movingBounds,
                                  float dx,float dy,float gridSize,float threshold,boolean snapObjects){
    float bestX=threshold+1,bestY=threshold+1,adjX=0,adjY=0,guideX=Float.NaN,guideY=Float.NaN;
    float[] mx={movingBounds[0]+dx,(movingBounds[0]+movingBounds[2])/2f+dx,movingBounds[2]+dx};
    float[] my={movingBounds[1]+dy,(movingBounds[1]+movingBounds[3])/2f+dy,movingBounds[3]+dy};
    if(gridSize>0){
      for(float v:mx){float g=Math.round(v/gridSize)*gridSize;float a=g-v;
        if(Math.abs(a)<bestX){bestX=Math.abs(a);adjX=a;guideX=g;}}
      for(float v:my){float g=Math.round(v/gridSize)*gridSize;float a=g-v;
        if(Math.abs(a)<bestY){bestY=Math.abs(a);adjY=a;guideY=g;}} }
    if(snapObjects){
      for(El e:els){ if(moving.contains(e))continue; float[] b=e.rotatedBounds();
        float[] ox={b[0],(b[0]+b[2])/2f,b[2]}, oy={b[1],(b[1]+b[3])/2f,b[3]};
        for(float v:mx)for(float o:ox){float a=o-v;
          if(Math.abs(a)<bestX){bestX=Math.abs(a);adjX=a;guideX=o;}}
        for(float v:my)for(float o:oy){float a=o-v;
          if(Math.abs(a)<bestY){bestY=Math.abs(a);adjY=a;guideY=o;}} } }
    if(bestX>threshold){adjX=0;guideX=Float.NaN;}
    if(bestY>threshold){adjY=0;guideY=Float.NaN;}
    return new float[]{dx+adjX,dy+adjY,guideX,guideY}; }

  // ---- hand-drawn roughness ---------------------------------------------------

  public static long seedOf(El e){return e.id==null?0x5DEECE66DL:e.id.hashCode()*2654435761L;}
  /** Wobble amplitude for an element; roughness 0 gives an exact stroke. */
  public static float roughAmp(El e){
    if(e.roughness<=0)return 0f;
    float m=Math.min(Math.abs(e.w),Math.abs(e.h));
    if((e.type==Type.LINE||e.type==Type.ARROW)&&e.points.size()>1){
      float[] a=e.points.get(0),b=e.points.get(e.points.size()-1);
      m=(float)Math.hypot(b[0]-a[0],b[1]-a[1]); }
    return (Math.max(0.55f,Math.min(1.9f,m*0.02f))+e.strokeWidth*0.12f)*e.roughness; }
  /** Stable pseudo-random in [-1,1] for (seed,index): no frame-to-frame shimmer. */
  public static float jitter(long seed,int i){
    long x=seed+0x9E3779B97F4A7C15L*(i+1L);
    x^=x>>>33;x*=0xFF51AFD7ED558CCDL;x^=x>>>33;x*=0xC4CEB9FE1A85EC53L;x^=x>>>33;
    return ((x>>>40)&0xFFFFFF)/8388607.5f-1f; }
  /**
   * Subdivided, jittered copy of a polyline (one rough.js-style pass).
   * Long segments bow gently; open-path endpoints stay exact so bound
   * arrows still touch their shapes. amp&lt;=0 returns an exact copy.
   */
  public static List<float[]> roughPoints(List<float[]> raw,boolean closed,long seed,float amp){
    List<float[]> pts=new ArrayList<>();
    if(raw.size()<2||amp<=0){for(float[] q:raw)pts.add(new float[]{q[0],q[1]});return pts;}
    int idx=0,segCount=closed?raw.size():raw.size()-1;
    for(int s=0;s<segCount;s++){
      float[] p0=raw.get(s),p1=raw.get((s+1)%raw.size());
      float len=(float)Math.hypot(p1[0]-p0[0],p1[1]-p0[1]);
      int steps=Math.max(1,Math.min(24,(int)Math.ceil(len/34f)));
      for(int i=(s==0?0:1);i<=steps;i++){
        if(!closed&&s==segCount-1&&i==steps){pts.add(new float[]{p1[0],p1[1]});break;}
        if(closed&&s==segCount-1&&i==steps)break;
        float f=(float)i/steps;
        float wob=amp*(0.35f+0.65f*(float)Math.sin(Math.PI*f));
        pts.add(new float[]{
          p0[0]+(p1[0]-p0[0])*f+jitter(seed,idx++)*wob,
          p0[1]+(p1[1]-p0[1])*f+jitter(seed,idx++)*wob}); } }
    return pts; }

  // ---- board JSON -------------------------------------------------------------
  public static String boardToJson(List<El> els){ try{JSONArray a=new JSONArray();for(El e:els)a.put(e.toJson());
    JSONObject o=new JSONObject();o.put("type","excalidraw");o.put("version",2);o.put("source","studylab-native");o.put("elements",a);return o.toString(2);}catch(Exception e){return "{}";} }
  public static List<El> boardFromJson(String s){ List<El> out=new ArrayList<>(); try{
    JSONArray a=s.trim().startsWith("[")?new JSONArray(s):new JSONObject(s).optJSONArray("elements");
    if(a!=null)for(int i=0;i<a.length();i++){try{out.add(El.fromJson(a.getJSONObject(i)));}catch(Exception ignored){}}}catch(Exception ignored){} return out; }
  /** Local text-to-diagram: "A -> B -> C" or lines. Offline. Arrows are bound to their boxes. */
  public static List<El> textToDiagram(String input,float ox,float oy){
    List<El> out=new ArrayList<>(); String[] parts=input.replace("\n","->").split("->");
    float x=ox; El prev=null;
    for(String raw:parts){String t=raw.trim(); if(t.isEmpty())continue;
      El box=new El(Type.RECT,x,oy,150,64); box.text=t; box.fill=0xFFE7E2FF; out.add(box);
      if(prev!=null){El ar=new El(Type.ARROW,prev.x+prev.w,oy+32,60,0);ar.points.add(new float[]{prev.x+prev.w,oy+32});ar.points.add(new float[]{x,oy+32});
        ar.startBindingId=prev.id;ar.endBindingId=box.id;out.add(ar);}
      prev=box; x+=210; }
    if(out.isEmpty()){El box=new El(Type.RECT,ox,oy,180,64);box.text=input.trim();box.fill=0xFFE7E2FF;out.add(box);} return out; }
  /** Local Mermaid subset: A[Label] --> B[Label]. Offline. Arrows are bound to their boxes. */
  public static List<El> mermaid(String input,float ox,float oy){
    Map<String,String> labels=new LinkedHashMap<>(); List<String[]> edges=new ArrayList<>();
    for(String line:input.split("\n")){ line=line.trim();
      java.util.regex.Matcher m=java.util.regex.Pattern.compile("(\\w+)(?:\\[([^\\]]+)\\])?\\s*--?>\\s*(\\w+)(?:\\[([^\\]]+)\\])?").matcher(line);
      if(m.find()){ // An explicit [Label] wins; a bare mention never overwrites it.
        if(m.group(2)!=null)labels.put(m.group(1),m.group(2)); else labels.putIfAbsent(m.group(1),m.group(1));
        if(m.group(4)!=null)labels.put(m.group(3),m.group(4)); else labels.putIfAbsent(m.group(3),m.group(3));
        edges.add(new String[]{m.group(1),m.group(3)});} }
    if(labels.isEmpty())return textToDiagram(input,ox,oy);
    Map<String,El> boxes=new HashMap<>(); List<El> out=new ArrayList<>(); int i=0;
    for(Map.Entry<String,String> e:labels.entrySet()){El b=new El(Type.RECT,ox+(i%3)*210,oy+(i/3)*130,150,64);b.text=e.getValue();b.fill=0xFFE0F2FE;boxes.put(e.getKey(),b);out.add(b);i++;}
    for(String[] ed:edges){El a=boxes.get(ed[0]),b=boxes.get(ed[1]);El ar=new El(Type.ARROW,a.x+a.w/2,a.y+a.h,b.x+b.w/2-(a.x+a.w/2),b.y-(a.y+a.h));
      ar.points.add(new float[]{a.x+a.w/2,a.y+a.h});ar.points.add(new float[]{b.x+b.w/2,b.y});
      ar.startBindingId=a.id;ar.endBindingId=b.id;out.add(ar);} return out; }
  // ==================================================================
  // Board harness (website parity): light pre-context + tool knowledge,
  // full draw DSL compiler, tool:/toggle:/action:/observe directives,
  // awareness/readback text, board ops, verification feedback.
  // Pure Java, no Android. The model is given information about what
  // is connected; there is no guardrail/rule layer here.
  // ==================================================================

  /** One model directive line: tool:/toggle:/action:/observe/chat. */
  public record Directive(String kind, String name, String arg, String raw,
                          boolean requiresApproval) {}

  /** One in-DSL board action (highlight/zoom/erase/clear/move/set/...). */
  public record BoardAction(String name, List<String> args, String raw) {}

  /** Everything parsed out of one assistant reply. */
  /** Pencil types: {id,label,widthMul,alphaMul}. Rendering in BoardView. */
  public static final String[][] PENCILS={
    {"graphite","Graphite pencil","1","1"},
    {"soft","Soft pencil (4B)","1.8","0.75"},
    {"shading","Shading pencil","4.5","0.32"},
    {"charcoal","Charcoal","2.2","0.85"},
    {"ink","Ink pen","0.7","1"},
    {"marker","Marker","3.2","0.55"},
    {"crayon","Crayon","2.6","0.8"}};
  public static boolean isPencil(String id){
    for(String[] p:PENCILS)if(p[0].equals(id))return true;return false; }
  public static float pencilWidthMul(String id){
    for(String[] p:PENCILS)if(p[0].equals(id))return Float.parseFloat(p[2]);return 1f; }
  public static float pencilAlphaMul(String id){
    for(String[] p:PENCILS)if(p[0].equals(id))return Float.parseFloat(p[3]);return 1f; }

  public static final class ParsedReply {
    public final List<El> elements=new ArrayList<>();
    public final List<Directive> directives=new ArrayList<>();
    public final List<BoardAction> actions=new ArrayList<>();
    public final List<String> observeScopes=new ArrayList<>();
    public final List<String> warnings=new ArrayList<>();
    public String cleanText="", title="", layout="lr";
    public boolean hasDrawBlock;
    public boolean isEmpty(){return elements.isEmpty()&&directives.isEmpty()
      &&actions.isEmpty()&&observeScopes.isEmpty();}
  }

  /** Result of applying a ParsedReply to a live element list. */
  public static final class ApplyResult {
    public final List<String> addedIds=new ArrayList<>(), updatedIds=new ArrayList<>(),
      removedIds=new ArrayList<>(), selectionIds=new ArrayList<>(),
      zoomIds=new ArrayList<>(), highlightIds=new ArrayList<>(), warnings=new ArrayList<>();
    public boolean zoomAll, changed;
    public String feedback="";
  }

  /** Library inventory entry for awareness (names, not just counts). */
  public record LibraryEntry(String id,String name,String category,int elementCount,
                             float width,float height,List<String> texts) {
    public LibraryEntry{ texts=texts==null?List.of():List.copyOf(texts); }
  }

  /** Live board/app state for awareness text. Defaults = fresh board. */
  public static final class BoardState {
    public String tool="selection", theme="light", boxSelection="overlap",
      input="mouse", background="", openSidebar="", openMenu="";
    public boolean toolLocked, grid, zen, view, snapObjects=true, snapMidpoints,
      arrowBinding=true, toolbarHints, assistOpen=true, editingText;
    public float zoom=1f, camX=0, camY=0;
    public int screenW, screenH;
    public List<String> selectionIds=new ArrayList<>();
    /** Visible world rect {l,t,r,b}, or null when screen size unknown. */
    public float[] viewportWorld(){ if(screenW<=0||screenH<=0||zoom<=0)return null;
      return new float[]{-camX/zoom,-camY/zoom,(screenW-camX)/zoom,(screenH-camY)/zoom}; }
    public float[] toScreen(float wx,float wy){return new float[]{wx*zoom+camX,wy*zoom+camY};}
  }

  public static final Set<String> BOARD_TOOLS=new LinkedHashSet<>(Arrays.asList(
    "hand","selection","lasso","freedraw","autoshape","eraser","rectangle","diamond",
    "ellipse","arrow","line","text","image","stickynote","frame","embeddable","laser",
    "bucketfill","magicframe"));
  public static final Set<String> BOARD_TOGGLES=new LinkedHashSet<>(Arrays.asList(
    "grid","zen","view","snap-to-objects","arrow-binding","snap-to-midpoints",
    "toolbar-hints","tool-lock","box-selection","input","theme","canvas-background","lasso"));
  public static final Set<String> BOARD_ACTIONS=new LinkedHashSet<>(Arrays.asList(
    "open-library","open-find","close-sidebar","browse-libraries","insert-library",
    "add-library","menu","preferences","shape-properties","canvas-background",
    "command-palette","help","text-to-diagram","mermaid","charts","export-image",
    "save-dialog","close-panels","save","export","open-file","load-scene",
    "insert-image","web-embed","clear-board","reset-canvas","undo","redo","select",
    "select-all","deselect","delete-selected","duplicate-selected","find",
    "zoom-in","zoom-out","zoom-fit","list-chats","delete-chat","delete-all-chats",
    "new-chat","open-chat"));
  private static final Map<String,String> TOOL_ALIASES=new HashMap<>(),
    TOGGLE_ALIASES=new HashMap<>(), ACTION_ALIASES=new HashMap<>();
  static{
    TOOL_ALIASES.put("pan","hand");TOOL_ALIASES.put("select","selection");
    TOOL_ALIASES.put("pencil","freedraw");TOOL_ALIASES.put("pen","freedraw");
    TOOL_ALIASES.put("draw-to-shape","autoshape");TOOL_ALIASES.put("box","rectangle");
    TOOL_ALIASES.put("rect","rectangle");TOOL_ALIASES.put("circle","ellipse");
    TOOL_ALIASES.put("sticky","stickynote");TOOL_ALIASES.put("sticky-note","stickynote");
    TOOL_ALIASES.put("web-embed","embeddable");TOOL_ALIASES.put("embed","embeddable");
    TOOL_ALIASES.put("bucket","bucketfill");TOOL_ALIASES.put("fill","bucketfill");
    TOOL_ALIASES.put("text-to-diagram","magicframe");TOOL_ALIASES.put("magic-frame","magicframe");
    TOGGLE_ALIASES.put("snap","snap-to-objects");TOOL_ALIASES.put("binding","arrow-binding");
    TOGGLE_ALIASES.put("midpoints","snap-to-midpoints");TOOL_ALIASES.put("hints","toolbar-hints");
    TOGGLE_ALIASES.put("lock","tool-lock");TOOL_ALIASES.put("background","canvas-background");
    ACTION_ALIASES.put("library","open-library");ACTION_ALIASES.put("find-text","find");
    ACTION_ALIASES.put("clear","clear-board");ACTION_ALIASES.put("reset","reset-canvas");
    ACTION_ALIASES.put("duplicate","duplicate-selected");ACTION_ALIASES.put("delete","delete-selected");
    ACTION_ALIASES.put("zoomfit","zoom-fit");ACTION_ALIASES.put("fit","zoom-fit");
  }
  private static String canon(String name,Set<String> known,Map<String,String> aliases){
    if(name==null)return null;
    String n=name.trim().toLowerCase(Locale.ROOT).replace('_','-').replace(' ','-');
    if(known.contains(n))return n;
    return aliases.get(n); }
  public static String canonicalTool(String name){return canon(name,BOARD_TOOLS,TOOL_ALIASES);}
  public static String canonicalToggle(String name){return canon(name,BOARD_TOGGLES,TOGGLE_ALIASES);}
  public static String canonicalAction(String name){return canon(name,BOARD_ACTIONS,ACTION_ALIASES);}

  /**
   * Tool knowledge given to the model when Board is On: what is
   * connected and how to address it. Information only — the model
   * decides how to teach/draw; no rules are set here.
   */
  public static final String BOARD_TOOL_KNOWLEDGE=
    "BOARD_TOOL_KNOWLEDGE (what is connected to you right now)\n"
    +"You share a live whiteboard (Excalidraw-style) with the learner. Everything below is available to you; use any of it whenever it helps, in any order, mixed with chat text.\n"
    +"DRAWING: end a reply (or any part of it) with a [[draw]] ... [[/draw]] block of DSL lines; the app compiles geometry, layout and arrows for you. You write meaning, not pixels.\n"
    +"  title: <lesson title>\n"
    +"  layout: lr|tb|array|list|tree   (lr = left-to-right rows on a wide horizontal page; diagram first, explanation below it, then the next diagram reads well)\n"
    +"  step: <step text>\n"
    +"  id[Label]  rounded box;  id[Label|kind] kind=client|service|server|db|cache|queue|note; modifiers +dashed +bold +faded\n"
    +"  id{Question?} diamond;  id((Label)) ellipse;  id(Label) rounded box\n"
    +"  sticky id[Text];  note: <text>;  text id[explanation, up to 980 chars];  image id[Label] placeholder\n"
    +"  sketch id[what to sketch]  pencil-stroke sketch (tree, house, sun, cloud, heart, star, animal, anything) — sketches are freedraw strokes, not boxes\n"
    +"  frame id[Name] {a,b,c}  frame around those ids;  group: a,b,c;  front: ids;  back: ids\n"
    +"  arrows: a -> b ; a ->|label| b ; a ~> b curved; a -.-> b dashed; a ==> b thick; a <-> b both ways; a -- b plain line; chains a -> b -> c work. Arrows bind to shapes and follow them when moved.\n"
    +"  free drawing (1000x700 space): path id #color w4 fill #color: x,y x,y ... ; curve id: ... smooth; poly id fill #color: ... closed filled\n"
    +"  free shapes: ellipse|rect|diamond|triangle id #color fill #color at cx,cy WxH ;  text id #color at x,y size28: words\n"
    +"  legacy absolute lines also work: rect x y w h \"label\", ellipse/diamond/triangle/sticky/frame x y w h \"label\", text x y \"label\", arrow x1 y1 x2 y2, line x1 y1 x2 y2, path x y x y ...\n"
    +"  ids you choose stay as element ids: reuse an id to update that element instead of duplicating it. Each chat has its own board; switching chats switches the drawing.\n"
    +"BOARD ACTIONS inside the draw block: highlight: ids ; laser: id ; point: id ; zoom: ids|all ; erase: ids ; select: ids ; lasso: ids ; move: id dx dy ; set: id text=... color=#hex fill=#hex opacity=0-100 size=px ; clear: (your own drawing) or clear: all (whole board).\n"
    +"DIRECTIVES (own line, inside or outside the draw block):\n"
    +"  tool: <name>  switch the active tool. Tools: hand, selection, lasso, freedraw (pencil), autoshape, eraser, rectangle, diamond, ellipse, arrow, line, text, image, stickynote, frame, embeddable, laser, bucketfill, magicframe.\n"
    +"  toggle: <name> <value>  grid, zen, view, snap-to-objects, arrow-binding, snap-to-midpoints, toolbar-hints, tool-lock on|off; box-selection contain|overlap; input trackpad|mouse; theme light|dark; canvas-background #hex.\n"
    +"  action: <name> <arg>  open-library, open-find, close-sidebar, browse-libraries, insert-library <n|id|name>, add-library <url>, menu, preferences, shape-properties, canvas-background, command-palette, help, text-to-diagram, mermaid, charts, export-image, save-dialog, close-panels, save, export png|svg|json, open-file, load-scene <url>, insert-image <url>, web-embed <url>, clear-board, reset-canvas, undo, redo, select <ids>, select-all, deselect, delete-selected, duplicate-selected, find <text>, zoom-in, zoom-out, zoom-fit.\n"
    +"  action: list-chats ; action: delete-chat current|<id|title> ; action: delete-all-chats  (the app asks the learner to confirm the exact scope before any chat is deleted)\n"
    +"  [[observe: page N]] / [[observe: viewport]] / [[observe: ids a,b]] / [[observe: library N]]  ask for more board/library detail; it arrives with the next turn.\n"
    +"AWARENESS: each Board-On turn includes the current board state — element ids, types, text, positions, selection, active tool, toggles, zoom/viewport, library item names, and notifications about changes since your last turn (library additions, learner edits, tool/toggle changes). New library items reach you automatically; insert one with action: insert-library. After you draw, the next turn carries board feedback: which ids landed and any geometry warnings.\n"
    +"ENVIRONMENT: the board, all its tools/menus/sidebar/preferences, per-chat boards, model settings (effort, temperature, web search, format, tools, examples), the live log, and the screen size are connected. The stars button opens/closes this Assist panel. Undo/redo cover your drawing as one step.\n";

  /** Light pre-context (Board On). Information, not instructions. */
  public static String lightPreContext(){
    return "You are a helpful assistant chatting with a learner. "
      +"A whiteboard is connected and shared with the learner, like a classroom blackboard: "
      +"explanations and diagrams can go on the board, chat text stays in the chat. "
      +"A wide horizontal page (diagram, then explanation below it, then the next diagram) "
      +"reads well on phone and laptop; sketching things with pencil strokes is available too. "
      +"How you teach and what you draw is your decision.\n\n";
  }

  /** Light pre-context (Board Off): plain chat + chat management. */
  public static String boardOffPreContext(){
    return "You are a helpful assistant chatting with a learner. The board is off for this "
      +"chat, so this is plain chat. Chat management is connected: action: list-chats, "
      +"action: delete-chat current|<id|title>, action: delete-all-chats (the app asks the "
      +"learner to confirm before deleting).";
  }

  /**
   * Full system prompt for a turn. Board Off sends no board state,
   * library or tool knowledge. Volatile parts (awareness,
   * notifications, screen) come last for prefix caching.
   */
  public static String systemPrompt(boolean boardOn,String awareness,
      String notificationsSection,String libraryText,String screenText){
    if(!boardOn)return boardOffPreContext();
    StringBuilder sb=new StringBuilder(lightPreContext());
    sb.append(BOARD_TOOL_KNOWLEDGE);
    if(screenText!=null&&!screenText.trim().isEmpty())
      sb.append("\nScreen: ").append(screenText.trim()).append(".\n");
    if(libraryText!=null&&!libraryText.trim().isEmpty())
      sb.append("\n").append(libraryText.trim()).append("\n");
    if(awareness!=null&&!awareness.trim().isEmpty())
      sb.append("\n[Current board full state]\n").append(awareness.trim()).append("\n");
    if(notificationsSection!=null&&!notificationsSection.trim().isEmpty())
      sb.append("\n").append(notificationsSection.trim()).append("\n");
    return sb.toString();
  }

  // ---- readback / feedback kept for the next turn -------------------
  private static List<El> lastAiElements=new ArrayList<>();
  private static String pendingFeedback="";
  /** Record what Assist just drew so the next turn can read it back. */
  public static synchronized void recordAiDrawn(List<El> els){
    lastAiElements=new ArrayList<>();
    if(els!=null)for(El e:els)lastAiElements.add(e.copy());
  }
  public static synchronized List<El> lastAiElements(){
    List<El> out=new ArrayList<>(); for(El e:lastAiElements)out.add(e.copy()); return out; }
  public static synchronized void clearAiReadback(){lastAiElements.clear();pendingFeedback="";}
  public static synchronized void recordBoardFeedback(String feedback){
    pendingFeedback=feedback==null?"":feedback; }
  public static synchronized String pendingBoardFeedback(){return pendingFeedback;}
  public static synchronized String drainBoardFeedback(){
    String f=pendingFeedback; pendingFeedback=""; return f; }
  /** Awareness fallback when the host supplies no live state. */
  public static synchronized String lastAiReadbackText(){
    if(lastAiElements.isEmpty()&&pendingFeedback.isEmpty())return "";
    StringBuilder sb=new StringBuilder();
    if(!lastAiElements.isEmpty()){
      sb.append("Elements you drew most recently (ids are reusable):");
      for(El e:lastAiElements)sb.append("\n- ").append(elementLine(e,null));
    }
    if(!pendingFeedback.isEmpty()){
      if(sb.length()>0)sb.append("\n");
      sb.append(pendingFeedback);
    }
    return sb.toString();
  }

  // ---- reply parsing / DSL compiler ---------------------------------

  private static final java.util.regex.Pattern P_DIRECTIVE=
    java.util.regex.Pattern.compile("(?i)^(tool|toggle|action)\\s*:\\s*(\\S+)(?:\\s+(.*))?$");
  private static final java.util.regex.Pattern P_OBSERVE=
    java.util.regex.Pattern.compile("(?i)^\\[\\[observe\\s*:\\s*([^\\]]+)\\]\\]$");
  private static final java.util.regex.Pattern P_NODE_BRACKET=
    java.util.regex.Pattern.compile("^([A-Za-z][\\w-]*)\\s*\\[(.*)\\]\\s*((?:\\+(?:dashed|bold|faded)\\s*)*)$");
  private static final java.util.regex.Pattern P_NODE_DIAMOND=
    java.util.regex.Pattern.compile("^([A-Za-z][\\w-]*)\\s*\\{(.*)\\}\\s*((?:\\+(?:dashed|bold|faded)\\s*)*)$");
  private static final java.util.regex.Pattern P_NODE_ELLIPSE=
    java.util.regex.Pattern.compile("^([A-Za-z][\\w-]*)\\s*\\(\\((.*)\\)\\)\\s*((?:\\+(?:dashed|bold|faded)\\s*)*)$");
  private static final java.util.regex.Pattern P_NODE_ROUNDED=
    java.util.regex.Pattern.compile("^([A-Za-z][\\w-]*)\\s*\\((.*)\\)\\s*((?:\\+(?:dashed|bold|faded)\\s*)*)$");
  private static final java.util.regex.Pattern P_PREFIXED=
    java.util.regex.Pattern.compile("(?i)^(text|sticky|sketch|image|frame)\\s+([A-Za-z][\\w-]*)\\s*\\[(.*)\\]\\s*(\\{[^}]*\\})?\\s*$");
  private static final java.util.regex.Pattern P_ARROW=
    java.util.regex.Pattern.compile("^([A-Za-z][\\w-]*)(\\[[^\\]]*\\]|\\{[^}]*\\}|\\(\\([^)]*\\)\\))?\\s*(->\\|([^|]*)\\||-->|->|~>|-\\.->|==>|<->|--)\\s*([A-Za-z][\\w-]*)(\\[[^\\]]*\\]|\\{[^}]*\\}|\\(\\([^)]*\\)\\))?(.*)$");
  private static final java.util.regex.Pattern P_ACTION_LINE=
    java.util.regex.Pattern.compile("(?i)^(highlight|laser|point|zoom|erase|delete|lasso|clear|select|group|front|back|move|set|edit|duplicate)\\s*:\\s*(.*)$");
  private static final float PAPER_W=720f, FREE_SCALE=0.72f;

  private static final class Node{El el;float prefW,prefH;Node(El e,float w,float h){el=e;prefW=w;prefH=h;}}
  private static final class Edge{String from,to,label,style;Edge(String f,String t,String l,String s){from=f;to=t;label=l;style=s;}}

  /** Reply text with draw block and directive lines removed. */
  public static String cleanReplyText(String reply){
    if(reply==null)return "";
    String s=reply.replaceAll("(?s)\\[\\[draw\\]\\].*?\\[\\[/draw\\]\\]","");
    StringBuilder sb=new StringBuilder();
    for(String line:s.split("\n")){
      String t=line.trim();
      if(P_DIRECTIVE.matcher(t).matches()||P_OBSERVE.matcher(t).matches())continue;
      sb.append(line).append("\n");
    }
    return sb.toString().replaceAll("\n{3,}","\n\n").trim();
  }

  /**
   * Parse a full assistant reply: chat text, directives, observe
   * requests, board actions and compiled draw elements. Semantic DSL
   * is laid out below the most recent Assist drawing (or at 40,40);
   * legacy absolute lines keep their exact coordinates.
   */
  public static ParsedReply parseReply(String reply){
    float ox=40,oy=40;
    synchronized(Model.class){
      if(!lastAiElements.isEmpty()){
        float[] b=selectionBounds(lastAiElements);
        if(b!=null){ox=Math.max(40,b[0]);oy=b[3]+48;}
      }
    }
    return parseReply(reply,ox,oy);
  }

  public static ParsedReply parseReply(String reply,float originX,float originY){
    ParsedReply pr=new ParsedReply();
    if(reply==null)return pr;
    pr.cleanText=cleanReplyText(reply);
    // Directives anywhere in the reply (in or out of the draw block).
    for(String rawLine:reply.split("\n")){
      String line=rawLine.trim();
      java.util.regex.Matcher dm=P_DIRECTIVE.matcher(line);
      java.util.regex.Matcher om=P_OBSERVE.matcher(line);
      if(om.matches()){pr.observeScopes.add(om.group(1).trim());continue;}
      if(!dm.matches())continue;
      String kind=dm.group(1).toLowerCase(Locale.ROOT);
      String name=dm.group(2), arg=dm.group(3)==null?"":dm.group(3).trim();
      String canon="tool".equals(kind)?canonicalTool(name)
        :"toggle".equals(kind)?canonicalToggle(name):canonicalAction(name);
      if(canon==null){pr.warnings.add("Unknown "+kind+": "+name);continue;}
      boolean approval=canon.equals("delete-chat")||canon.equals("delete-all-chats");
      pr.directives.add(new Directive(kind,canon,arg,line,approval));
    }
    int ds=reply.indexOf("[[draw]]"),de=reply.indexOf("[[/draw]]");
    pr.hasDrawBlock=ds>=0&&de>ds;
    String body=pr.hasDrawBlock?reply.substring(ds+8,de):reply;
    compileDsl(pr,body,originX,originY);
    return pr;
  }

  private static void compileDsl(ParsedReply pr,String body,float ox,float oy){
    Map<String,Node> nodes=new LinkedHashMap<>();
    List<String> flow=new ArrayList<>();
    List<Edge> edges=new ArrayList<>();
    List<String[]> frames=new ArrayList<>(); // id,name,membersCsv
    List<El> ordered=new ArrayList<>();
    int[] autoId={0};
    int step=0;
    for(String rawLine:body.split("\n")){
      String line=rawLine.trim();
      if(line.isEmpty())continue;
      if(P_DIRECTIVE.matcher(line).matches()||P_OBSERVE.matcher(line).matches())continue;
      try{
        String lower=line.toLowerCase(Locale.ROOT);
        if(lower.startsWith("title:")){
          pr.title=line.substring(6).trim();
          El t=new El(Type.TEXT,0,0,Math.max(120,pr.title.length()*17f),40);
          t.id="title";t.text=pr.title;t.fontSize=30;t.origin="ai";
          addNode(nodes,flow,"title",t,t.w,52);
          continue;
        }
        if(lower.startsWith("layout:")){
          String l=line.substring(7).trim().toLowerCase(Locale.ROOT);
          if(Arrays.asList("lr","tb","array","list","tree").contains(l))pr.layout=l;
          else pr.warnings.add("Unknown layout: "+l);
          continue;
        }
        if(lower.startsWith("step:")){
          step++;
          String text="Step "+step+": "+line.substring(5).trim();
          El t=textEl("step"+step,text,20);
          addNode(nodes,flow,t.id,t,Math.min(560,Math.max(220,text.length()*11f)),textHeight(text,20,560));
          continue;
        }
        if(lower.startsWith("note:")){
          String id="note"+(++autoId[0]);
          El e=new El(Type.STICKY,0,0,190,150);e.id=id;e.text=line.substring(5).trim();
          e.fill=0xFFFFE08A;e.origin="ai";
          addNode(nodes,flow,id,e,190,150);
          continue;
        }
        java.util.regex.Matcher am=P_ACTION_LINE.matcher(line);
        if(am.matches()){
          String name=am.group(1).toLowerCase(Locale.ROOT);
          String rest=am.group(2).trim();
          List<String> args=new ArrayList<>();
          if(name.equals("set")||name.equals("edit")){ if(!rest.isEmpty())args.add(rest); }
          else if(!rest.isEmpty())for(String a:rest.split("[,\\s]+"))if(!a.isEmpty())args.add(a);
          pr.actions.add(new BoardAction(name,args,line));
          continue;
        }
        // Prefixed semantic nodes: text/sticky/sketch/image/frame id[..]
        java.util.regex.Matcher pm=P_PREFIXED.matcher(line);
        if(pm.matches()){
          String kind=pm.group(1).toLowerCase(Locale.ROOT),id=pm.group(2),label=pm.group(3).trim();
          if(kind.equals("frame")){
            String members=pm.group(4)==null?"":pm.group(4).replaceAll("[{}]","");
            frames.add(new String[]{id,label,members});
            continue;
          }
          El e;
          if(kind.equals("text")){e=textEl(id,cap(label,980),20);
            addNode(nodes,flow,id,e,Math.min(560,Math.max(200,label.length()*10f)),textHeight(label,20,560));}
          else if(kind.equals("sticky")){e=new El(Type.STICKY,0,0,190,150);e.id=id;e.text=label;
            e.fill=0xFFFFE08A;e.origin="ai";addNode(nodes,flow,id,e,190,150);}
          else if(kind.equals("image")){e=new El(Type.RECT,0,0,240,170);e.id=id;
            e.text="[image] "+label;e.dashed=true;e.strokeStyle="dashed";e.fill=0xFFE7E2FF;e.origin="ai";
            addNode(nodes,flow,id,e,240,170);}
          else{ // sketch: pencil strokes, generated in layout
            e=new El(Type.FREEDRAW,0,0,230,190);e.id=id;e.text=label;e.origin="ai";
            e.roughness=1f;e.strokeWidth=2.5f;
            addNode(nodes,flow,id,e,230,190);}
          continue;
        }
        // Free text: text id #color at x,y size28: words
        if(lower.startsWith("text ")&&line.contains(":")&&lower.contains(" at ")){
          El e=parseFreeText(line);
          if(e!=null){ordered.add(e);continue;}
        }
        // Free path/curve/poly with id and colon points
        if((lower.startsWith("path ")||lower.startsWith("curve ")||lower.startsWith("poly "))
            &&line.contains(":")){
          El e=parseFreePath(line,ox,oy);
          if(e!=null){ordered.add(e);continue;}
        }
        // Free shapes: ellipse id #color fill #color at cx,cy WxH
        if(lower.contains(" at ")&&(lower.startsWith("ellipse ")||lower.startsWith("rect ")
            ||lower.startsWith("diamond ")||lower.startsWith("triangle "))){
          El e=parseFreeShape(line,ox,oy);
          if(e!=null){ordered.add(e);continue;}
        }
        // Arrows / chains
        java.util.regex.Matcher arm=P_ARROW.matcher(line);
        if(arm.matches()){
          String from=arm.group(1),op=arm.group(3),label=arm.group(4),to=arm.group(5),rest=arm.group(7);
          if(label==null&&rest!=null&&rest.trim().startsWith(":"))
            label=rest.trim().substring(1).trim();
          ensureNode(nodes,flow,from,arm.group(2));
          ensureNode(nodes,flow,to,arm.group(6));
          edges.add(new Edge(from,to,label==null?"":label.trim(),op));
          // chain: rest may start with another arrow op
          String tail=rest==null?"":rest.trim();
          while(tail.startsWith("->")||tail.startsWith("~>")||tail.startsWith("-->")){
            java.util.regex.Matcher cm=java.util.regex.Pattern
              .compile("^(->\\|([^|]*)\\||-->|->|~>)\\s*([A-Za-z][\\w-]*)(\\[[^\\]]*\\]|\\{[^}]*\\}|\\(\\([^)]*\\)\\))?(.*)$").matcher(tail);
            if(!cm.matches())break;
            ensureNode(nodes,flow,cm.group(3),cm.group(4));
            edges.add(new Edge(to,cm.group(3),cm.group(2)==null?"":cm.group(2).trim(),cm.group(1)));
            to=cm.group(3);tail=cm.group(5)==null?"":cm.group(5).trim();
          }
          continue;
        }
        // Semantic nodes
        java.util.regex.Matcher nm;
        if((nm=P_NODE_ELLIPSE.matcher(line)).matches()){
          El e=shapeNode(nm.group(1),Type.ELLIPSE,nm.group(2),nm.group(3));
          addNode(nodes,flow,e.id,e,nodeW(e.text),nodeH(e.text));continue;}
        if((nm=P_NODE_DIAMOND.matcher(line)).matches()){
          El e=shapeNode(nm.group(1),Type.DIAMOND,nm.group(2),nm.group(3));
          addNode(nodes,flow,e.id,e,Math.max(170,nodeW(e.text)),Math.max(100,nodeH(e.text)+24));continue;}
        if((nm=P_NODE_BRACKET.matcher(line)).matches()){
          El e=shapeNode(nm.group(1),Type.RECT,nm.group(2),nm.group(3));
          addNode(nodes,flow,e.id,e,nodeW(e.text),nodeH(e.text));continue;}
        if((nm=P_NODE_ROUNDED.matcher(line)).matches()
            &&!isLegacyKind(nm.group(1))){
          El e=shapeNode(nm.group(1),Type.RECT,nm.group(2),nm.group(3));
          e.roundness=2f;
          addNode(nodes,flow,e.id,e,nodeW(e.text),nodeH(e.text));continue;}
        // Legacy absolute lines (exact coordinates, as before)
        El legacy=parseLegacyLine(line);
        if(legacy!=null){ordered.add(legacy);continue;}
        if(pr.hasDrawBlock)pr.warnings.add("Ignored unrecognised draw line: "+cap(line,120));
      }catch(Exception ex){
        if(pr.hasDrawBlock)pr.warnings.add("Could not parse draw line: "+cap(line,120));
      }
    }
    layoutNodes(pr,nodes,flow,edges,ox,oy);
    // Flow nodes in declaration order, then arrows, frames behind.
    List<El> flowEls=new ArrayList<>();
    for(String id:flow){Node n=nodes.get(id);if(n!=null)flowEls.add(n.el);}
    List<El> arrowEls=new ArrayList<>();
    for(Edge e:edges){
      Node a=nodes.get(e.from),b=nodes.get(e.to);
      if(a==null||b==null){pr.warnings.add("Arrow to unknown id: "+e.from+" -> "+e.to);continue;}
      arrowEls.addAll(edgeElements(e,a.el,b.el));
    }
    List<El> frameEls=new ArrayList<>();
    for(String[] f:frames){
      List<El> members=new ArrayList<>();
      for(String mid:f[2].split("[,\\s]+")){
        Node n=nodes.get(mid.trim());if(n!=null)members.add(n.el);}
      float[] bounds=members.isEmpty()?new float[]{ox,oy,ox+320,oy+220}:selectionBounds(members);
      El fr=new El(Type.FRAME,bounds[0]-26,bounds[1]-40,
        (bounds[2]-bounds[0])+52,(bounds[3]-bounds[1])+66);
      fr.id=f[0];fr.text=f[1];fr.dashed=true;fr.strokeStyle="dashed";fr.origin="ai";
      frameEls.add(fr);
    }
    // Group actions assign group ids to parsed members now; existing
    // board members are handled in applyToBoard.
    for(BoardAction act:pr.actions){
      if(!act.name().equals("group")||act.args().size()<2)continue;
      String gid="ai-group-"+act.args().get(0);
      for(String id:act.args()){Node n=nodes.get(id);if(n!=null)n.el.groupId=gid;}
    }
    pr.elements.addAll(frameEls);
    pr.elements.addAll(flowEls);
    pr.elements.addAll(arrowEls);
    pr.elements.addAll(ordered);
    if(pr.elements.size()>500){
      pr.warnings.add("Draw block capped at 500 elements");
      while(pr.elements.size()>500)pr.elements.remove(pr.elements.size()-1);
    }
  }

  private static boolean isLegacyKind(String id){
    return Arrays.asList("rect","rectangle","ellipse","circle","diamond","triangle",
      "sticky","frame","text","arrow","line","path","curve","poly").contains(
      id.toLowerCase(Locale.ROOT)); }
  private static String cap(String s,int n){return s==null?"":s.length()<=n?s:s.substring(0,n);}
  private static void addNode(Map<String,Node> nodes,List<String> flow,String id,El e,float w,float h){
    if(nodes.containsKey(id)){ // id reuse inside one reply: update in place
      Node old=nodes.get(id);old.el.text=e.text;old.el.type=e.type;
      old.el.fill=e.fill;old.prefW=w;old.prefH=h;return;}
    nodes.put(id,new Node(e,w,h));flow.add(id); }
  private static void ensureNode(Map<String,Node> nodes,List<String> flow,String id){
    ensureNode(nodes,flow,id,null); }
  /** Inline definition in an arrow: a[Kaju] / a{Decision} / a((Start)). */
  private static void ensureNode(Map<String,Node> nodes,List<String> flow,
      String id,String def){
    if(def!=null&&!def.trim().isEmpty()){
      String d=def.trim();
      Type type=d.startsWith("{")?Type.DIAMOND
          :d.startsWith("((")?Type.ELLIPSE:Type.RECT;
      String label=(d.startsWith("((")?d.substring(2,d.length()-2)
          :d.substring(1,d.length()-1)).trim();
      El e=shapeNode(id,type,label,null);
      addNode(nodes,flow,id,e,nodeW(e.text),
          type==Type.DIAMOND?Math.max(100,nodeH(e.text)+24):nodeH(e.text));
      return;
    }
    if(nodes.containsKey(id))return;
    El e=new El(Type.RECT,0,0,170,68);e.id=id;e.text=id;e.fill=0xFFE7E2FF;e.origin="ai";
    addNode(nodes,flow,id,e,170,68); }
  private static El textEl(String id,String text,float fontSize){
    El e=new El(Type.TEXT,0,0,Math.min(560,Math.max(80,text.length()*fontSize*0.55f)),
      textHeight(text,fontSize,560));
    e.id=id;e.text=text;e.fontSize=fontSize;e.origin="ai";return e; }
  private static float textHeight(String text,float fontSize,float width){
    int charsPerLine=Math.max(8,(int)(width/(fontSize*0.55f)));
    int lines=0;
    for(String part:(text==null?"":text).split("\n"))
      lines+=Math.max(1,(int)Math.ceil((double)part.length()/charsPerLine));
    return Math.max(fontSize+8,lines*(fontSize+6)); }
  private static float nodeW(String label){
    int longest=0;for(String p:(label==null?"":label).split("\n"))longest=Math.max(longest,p.length());
    return Math.max(150,Math.min(250,longest*10f+36)); }
  private static float nodeH(String label){
    int lines=(label==null?"":label).split("\n").length;
    return Math.max(66,lines*26+30); }
  private static El shapeNode(String id,Type type,String rawLabel,String mods){
    String label=rawLabel==null?"":rawLabel.trim(),kind="";
    int bar=label.lastIndexOf('|');
    if(bar>0){
      String maybe=label.substring(bar+1).trim().toLowerCase(Locale.ROOT);
      if(Arrays.asList("client","service","server","db","cache","queue","note").contains(maybe)){
        kind=maybe;label=label.substring(0,bar).trim();}
    }
    El e=new El(type,0,0,170,68);e.id=id;e.text=cap(label,980);e.origin="ai";
    switch(kind){
      case "client":e.fill=0xFFDCFCE7;break;
      case "service":e.fill=0xFFE0F2FE;break;
      case "server":e.fill=0xFFE7E2FF;break;
      case "db":e.fill=0xFFFFF3C4;break;
      case "cache":e.fill=0xFFFFE4E6;break;
      case "queue":e.fill=0xFFFFEDD5;break;
      case "note":e.fill=0xFFFFE08A;break;
      default:e.fill=0xFFE7E2FF;break;
    }
    if(mods!=null){
      if(mods.contains("+dashed")){e.dashed=true;e.strokeStyle="dashed";}
      if(mods.contains("+bold"))e.strokeWidth=4f;
      if(mods.contains("+faded"))e.opacity=40f;
    }
    return e; }

  private static void layoutNodes(ParsedReply pr,Map<String,Node> nodes,
      List<String> flow,List<Edge> edges,float ox,float oy){
    if(flow.isEmpty())return;
    String layout=pr.layout==null?"lr":pr.layout;
    if(layout.equals("tree")){
      Map<String,Integer> level=new HashMap<>();
      Map<String,List<String>> children=new HashMap<>();
      Set<String> hasParent=new HashSet<>();
      for(Edge e:edges){children.computeIfAbsent(e.from,k->new ArrayList<>()).add(e.to);
        hasParent.add(e.to);}
      java.util.ArrayDeque<String> queue=new java.util.ArrayDeque<>();
      for(String id:flow)if(!hasParent.contains(id)){level.put(id,0);queue.add(id);}
      if(queue.isEmpty()){level.put(flow.get(0),0);queue.add(flow.get(0));}
      while(!queue.isEmpty()){
        String id=queue.poll();
        for(String child:children.getOrDefault(id,List.of()))
          if(!level.containsKey(child)){level.put(child,level.get(id)+1);queue.add(child);}
      }
      Map<Integer,List<String>> byLevel=new TreeMap<>();
      for(String id:flow)byLevel.computeIfAbsent(level.getOrDefault(id,0),
        k->new ArrayList<>()).add(id);
      float y=oy;
      for(List<String> row:byLevel.values()){
        float x=ox,rowH=0;
        for(String id:row){Node n=nodes.get(id);
          place(n,x,y);x+=n.prefW+52;rowH=Math.max(rowH,n.prefH);}
        y+=rowH+84;
      }
      return;
    }
    if(layout.equals("tb")||layout.equals("list")){
      float y=oy;
      for(String id:flow){Node n=nodes.get(id);place(n,ox,y);y+=n.prefH+72;}
      return;
    }
    if(layout.equals("array")){
      int cols=Math.max(1,(int)Math.ceil(Math.sqrt(flow.size())));
      float x=ox,y=oy,rowH=0;int col=0;
      for(String id:flow){Node n=nodes.get(id);
        if(col==cols){col=0;x=ox;y+=rowH+64;rowH=0;}
        place(n,x,y);x+=n.prefW+52;rowH=Math.max(rowH,n.prefH);col++;}
      return;
    }
    // lr: horizontal rows on a wide page, wrap at paper width.
    float x=ox,y=oy,rowH=0;
    for(String id:flow){
      Node n=nodes.get(id);
      if(x>ox&&x+n.prefW>ox+PAPER_W){x=ox;y+=rowH+92;rowH=0;}
      place(n,x,y);x+=n.prefW+58;rowH=Math.max(rowH,n.prefH);
    }
  }
  private static void place(Node n,float x,float y){
    n.el.x=x;n.el.y=y;n.el.w=n.prefW;n.el.h=n.prefH;
    if(n.el.type==Type.FREEDRAW)buildSketch(n.el,x,y,n.prefW,n.prefH);
  }

  private static List<El> edgeElements(Edge e,El a,El b){
    List<El> out=new ArrayList<>();
    float[] ac=a.center(),bc=b.center();
    float[] start=perimeterPoint(a,bc[0],bc[1]);
    float[] end=perimeterPoint(b,ac[0],ac[1]);
    boolean line=e.style.equals("--");
    El ar=new El(line?Type.LINE:Type.ARROW,start[0],start[1],end[0]-start[0],end[1]-start[1]);
    ar.id=e.from+"->"+e.to;ar.origin="ai";
    ar.startBindingId=a.id;ar.endBindingId=b.id;
    if(e.style.equals("~>")){
      float mx=(start[0]+end[0])/2f,my=(start[1]+end[1])/2f;
      float dx=end[0]-start[0],dy=end[1]-start[1];
      float len=Math.max(1,(float)Math.hypot(dx,dy));
      ar.points.add(start);
      ar.points.add(new float[]{mx-dy/len*42,my+dx/len*42});
      ar.points.add(end);
    }else{ar.points.add(start);ar.points.add(end);}
    if(e.style.equals("-.->")){ar.dashed=true;ar.strokeStyle="dashed";}
    if(e.style.equals("==>"))ar.strokeWidth=4f;
    out.add(ar);
    if(e.style.equals("<->")){
      El back=new El(Type.ARROW,end[0],end[1],start[0]-end[0],start[1]-end[1]);
      back.id=e.to+"->"+e.from;back.origin="ai";
      back.startBindingId=b.id;back.endBindingId=a.id;
      back.points.add(end);back.points.add(start);
      out.add(back);
    }
    if(e.label!=null&&!e.label.isEmpty()){
      float mx=(start[0]+end[0])/2f,my=(start[1]+end[1])/2f;
      El label=textEl(e.from+"-"+e.to+"-label",e.label,16);
      label.w=Math.max(40,e.label.length()*9f);label.h=24;
      label.x=mx-label.w/2f;label.y=my-28;
      out.add(label);
    }
    return out;
  }

  // ---- free-form + legacy lines --------------------------------------

  static int parseColor(String token,int fallback){
    if(token==null)return fallback;
    String t=token.trim().toLowerCase(Locale.ROOT);
    if(t.startsWith("#")&&isColorName(t.substring(1)))t=t.substring(1);
    switch(t){
      case "red":return 0xFFE03131;case "blue":return 0xFF1971C2;
      case "green":return 0xFF2F9E44;case "orange":return 0xFFF08C00;
      case "purple":return 0xFF7048E8;case "yellow":return 0xFFFCC419;
      case "pink":return 0xFFE64980;case "teal":return 0xFF0CA678;
      case "grey":case "gray":return 0xFF868E96;case "black":return 0xFF1E1E1E;
      case "white":return 0xFFFFFFFF;case "brown":return 0xFF8D6E63;
      default:break;
    }
    if(t.startsWith("#")){
      try{
        String hex=t.substring(1);
        if(hex.length()==3)hex=""+hex.charAt(0)+hex.charAt(0)+hex.charAt(1)+hex.charAt(1)
          +hex.charAt(2)+hex.charAt(2);
        long v=Long.parseLong(hex,16);
        if(hex.length()==6)v|=0xFF000000L;
        return (int)v;
      }catch(Exception ignored){return fallback;}
    }
    return fallback;
  }
  static String hexColor(int argb){
    return String.format(Locale.ROOT,"#%08X",argb); }
  private static float clampCoord(float v){
    if(Float.isNaN(v)||Float.isInfinite(v))return 0;
    return Math.max(-20000,Math.min(20000,v)); }
  private static float clampSize(float v){
    if(Float.isNaN(v)||Float.isInfinite(v))return 10;
    return Math.max(1,Math.min(4000,Math.abs(v))); }

  private static El parseFreeShape(String line,float ox,float oy){
    java.util.regex.Matcher m=java.util.regex.Pattern.compile(
      "(?i)^(ellipse|rect|diamond|triangle)\\s+([A-Za-z][\\w-]*)\\s+(.*?)\\bat\\s+"
      +"(-?[\\d.]+)\\s*,\\s*(-?[\\d.]+)\\s+([\\d.]+)\\s*x\\s*([\\d.]+)\\s*$").matcher(line);
    if(!m.matches())return null;
    Type type=m.group(1).equalsIgnoreCase("ellipse")?Type.ELLIPSE
      :m.group(1).equalsIgnoreCase("diamond")?Type.DIAMOND
      :m.group(1).equalsIgnoreCase("triangle")?Type.TRIANGLE:Type.RECT;
    float cx=ox+Float.parseFloat(m.group(4))*FREE_SCALE;
    float cy=oy+Float.parseFloat(m.group(5))*FREE_SCALE;
    float w=clampSize(Float.parseFloat(m.group(6))*FREE_SCALE);
    float h=clampSize(Float.parseFloat(m.group(7))*FREE_SCALE);
    El e=new El(type,cx-w/2f,cy-h/2f,w,h);
    e.id=m.group(2);e.origin="ai";
    applyStyleTokens(e,m.group(3));
    return e;
  }

  private static El parseFreeText(String line){
    java.util.regex.Matcher m=java.util.regex.Pattern.compile(
      "(?i)^text\\s+([A-Za-z][\\w-]*)\\s+(.*?)\\bat\\s+(-?[\\d.]+)\\s*,\\s*(-?[\\d.]+)"
      +"(?:\\s+size\\s*([\\d.]+))?\\s*:\\s*(.*)$").matcher(line);
    if(!m.matches())return null;
    float size=m.group(5)==null?28:Math.max(8,Math.min(120,Float.parseFloat(m.group(5))));
    String text=cap(m.group(6).trim(),980);
    El e=textEl(m.group(1),text,size);
    e.x=clampCoord(Float.parseFloat(m.group(3))*FREE_SCALE+40);
    e.y=clampCoord(Float.parseFloat(m.group(4))*FREE_SCALE+40);
    e.w=Math.max(60,text.length()*size*0.55f);
    applyStyleTokens(e,m.group(2));
    return e;
  }

  private static El parseFreePath(String line,float ox,float oy){
    java.util.regex.Matcher m=java.util.regex.Pattern.compile(
      "(?i)^(path|curve|poly)\\s+([A-Za-z][\\w-]*)\\s*(.*?)\\s*:\\s*(.+)$").matcher(line);
    if(!m.matches())return null;
    String kind=m.group(1).toLowerCase(Locale.ROOT);
    El e=new El(Type.FREEDRAW,0,0,0,0);
    e.id=m.group(2);e.origin="ai";e.roughness=kind.equals("curve")?0.4f:1f;
    applyStyleTokens(e,m.group(3));
    List<float[]> raw=new ArrayList<>();
    for(String pair:m.group(4).trim().split("\\s+")){
      String[] xy=pair.split(",");
      if(xy.length!=2)continue;
      try{raw.add(new float[]{ox+Float.parseFloat(xy[0])*FREE_SCALE,
        oy+Float.parseFloat(xy[1])*FREE_SCALE});}catch(Exception ignored){}
      if(raw.size()>=2000)break;
    }
    if(raw.size()<2)return null;
    if(kind.equals("curve"))raw=smoothCurve(raw);
    if(kind.equals("poly")&&raw.size()>2)raw.add(new float[]{raw.get(0)[0],raw.get(0)[1]});
    e.points.addAll(raw);
    float[] b=e.bounds();e.x=b[0];e.y=b[1];e.w=b[2]-b[0];e.h=b[3]-b[1];
    return e;
  }

  /** Catmull-Rom smoothing for curve: strokes. */
  private static List<float[]> smoothCurve(List<float[]> pts){
    if(pts.size()<3)return pts;
    List<float[]> out=new ArrayList<>();
    for(int i=0;i<pts.size()-1;i++){
      float[] p0=pts.get(Math.max(0,i-1)),p1=pts.get(i),p2=pts.get(i+1),
        p3=pts.get(Math.min(pts.size()-1,i+2));
      for(int s=0;s<6;s++){
        float t=s/6f,t2=t*t,t3=t2*t;
        out.add(new float[]{
          0.5f*((2*p1[0])+(-p0[0]+p2[0])*t+(2*p0[0]-5*p1[0]+4*p2[0]-p3[0])*t2
            +(-p0[0]+3*p1[0]-3*p2[0]+p3[0])*t3),
          0.5f*((2*p1[1])+(-p0[1]+p2[1])*t+(2*p0[1]-5*p1[1]+4*p2[1]-p3[1])*t2
            +(-p0[1]+3*p1[1]-3*p2[1]+p3[1])*t3)});
      }
    }
    out.add(pts.get(pts.size()-1));
    return out;
  }

  /** Style tokens shared by free forms: #color, fill #color, w4. */
  private static void applyStyleTokens(El e,String tokens){
    if(tokens==null)return;
    String[] parts=tokens.trim().split("\\s+");
    for(int i=0;i<parts.length;i++){
      String t=parts[i];
      if(t.equalsIgnoreCase("fill")&&i+1<parts.length)e.fill=parseColor(parts[++i],e.fill);
      else if(t.startsWith("#")||isColorName(t))e.stroke=parseColor(t,e.stroke);
      else if(t.matches("(?i)w[\\d.]+")){
        try{e.strokeWidth=Math.max(0.5f,Math.min(24,Float.parseFloat(t.substring(1))));}
        catch(Exception ignored){}}
      else if(t.equalsIgnoreCase("dashed")){e.dashed=true;e.strokeStyle="dashed";}
    }
  }
  private static boolean isColorName(String t){
    return Arrays.asList("red","blue","green","orange","purple","yellow","pink",
      "teal","grey","gray","black","white","brown").contains(t.toLowerCase(Locale.ROOT)); }

  /**
   * Legacy absolute-coordinate line, exact geometry as the original
   * parser: rect/ellipse/diamond/triangle/sticky/frame x y w h
   * "label", text x y "label", arrow/line x1 y1 x2 y2, path points.
   */
  private static El parseLegacyLine(String line){
    String[] tok=line.split("\\s+");
    if(tok.length<2)return null;
    String kind=tok[0].toLowerCase(Locale.ROOT);
    if(!isLegacyKind(kind))return null;
    String label="";int q1=line.indexOf('"'),q2=line.lastIndexOf('"');
    if(q1>=0&&q2>q1)label=line.substring(q1+1,q2);
    try{
      java.util.function.Function<Integer,Float> n=i->Float.parseFloat(tok[i]);
      El el=null;
      switch(kind){
        case "rect":case "rectangle":
          el=new El(Type.RECT,n.apply(1),n.apply(2),n.apply(3),n.apply(4));el.text=label;break;
        case "ellipse":case "circle":
          el=new El(Type.ELLIPSE,n.apply(1),n.apply(2),n.apply(3),n.apply(4));el.text=label;break;
        case "diamond":
          el=new El(Type.DIAMOND,n.apply(1),n.apply(2),n.apply(3),n.apply(4));el.text=label;break;
        case "triangle":
          el=new El(Type.TRIANGLE,n.apply(1),n.apply(2),n.apply(3),n.apply(4));el.text=label;break;
        case "sticky":
          el=new El(Type.STICKY,n.apply(1),n.apply(2),n.apply(3),n.apply(4));
          el.text=label;el.fill=0xFFFFE08A;break;
        case "frame":
          el=new El(Type.FRAME,n.apply(1),n.apply(2),n.apply(3),n.apply(4));
          el.text=label;el.dashed=true;el.strokeStyle="dashed";break;
        case "text":
          el=new El(Type.TEXT,n.apply(1),n.apply(2),label.length()*11,26);el.text=label;break;
        case "arrow":case "line":
          el=new El(kind.equals("arrow")?Type.ARROW:Type.LINE,
            n.apply(1),n.apply(2),n.apply(3)-n.apply(1),n.apply(4)-n.apply(2));
          el.points.add(new float[]{n.apply(1),n.apply(2)});
          el.points.add(new float[]{n.apply(3),n.apply(4)});break;
        case "path":case "curve":case "poly":
          el=new El(Type.FREEDRAW,0,0,0,0);
          for(int i=1;i+1<tok.length;i+=2)el.points.add(new float[]{n.apply(i),n.apply(i+1)});
          if(el.points.isEmpty())return null;
          el.x=el.points.get(0)[0];el.y=el.points.get(0)[1];break;
        default:return null;
      }
      el.origin="ai";
      return el;
    }catch(Exception ex){return null;}
  }

  /**
   * Pencil sketch strokes for sketch id[description]: freedraw points,
   * never diagram shapes. Keyword variants for common subjects, a
   * wobbly multi-stroke outline otherwise. Label kept as element text.
   */
  private static void buildSketch(El e,float x,float y,float w,float h){
    e.points.clear();
    String what=(e.text==null?"":e.text).toLowerCase(Locale.ROOT);
    float cx=x+w/2f,cy=y+h/2f;
    if(what.contains("tree")){
      stroke(e,new float[][]{{cx-8,y+h-14},{cx-4,y+h*0.55f},{cx-26,y+h*0.42f}});
      stroke(e,new float[][]{{cx+8,y+h-14},{cx+4,y+h*0.55f},{cx+28,y+h*0.40f}});
      scribbleCircle(e,cx,y+h*0.34f,w*0.34f,h*0.30f);
      stroke(e,new float[][]{{x+18,y+h-12},{x+w-18,y+h-12}});
    }else if(what.contains("house")||what.contains("home")){
      stroke(e,new float[][]{{x+30,y+h-20},{x+30,y+h*0.48f},{x+w-30,y+h*0.48f},{x+w-30,y+h-20},{x+30,y+h-20}});
      stroke(e,new float[][]{{x+16,y+h*0.48f},{cx,y+16},{x+w-16,y+h*0.48f}});
      stroke(e,new float[][]{{cx-16,y+h-20},{cx-16,y+h*0.68f},{cx+16,y+h*0.68f},{cx+16,y+h-20}});
    }else if(what.contains("sun")){
      scribbleCircle(e,cx,cy,w*0.22f,h*0.24f);
      for(int i=0;i<8;i++){double a=i*Math.PI/4;
        stroke(e,new float[][]{
          {cx+(float)Math.cos(a)*w*0.28f,cy+(float)Math.sin(a)*h*0.30f},
          {cx+(float)Math.cos(a)*w*0.42f,cy+(float)Math.sin(a)*h*0.44f}});}
    }else if(what.contains("cloud")){
      scribbleCircle(e,cx-w*0.16f,cy,w*0.20f,h*0.20f);
      scribbleCircle(e,cx+w*0.14f,cy-h*0.06f,w*0.24f,h*0.24f);
      stroke(e,new float[][]{{x+26,cy+h*0.20f},{x+w-26,cy+h*0.20f}});
    }else if(what.contains("heart")){
      List<float[]> pts=new ArrayList<>();
      for(int i=0;i<=36;i++){double t=i/36.0*2*Math.PI;
        double hx=16*Math.pow(Math.sin(t),3);
        double hy=13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t);
        pts.add(new float[]{cx+(float)hx*w/42f,cy-(float)hy*h/42f});}
      e.points.addAll(pts);
    }else if(what.contains("star")){
      List<float[]> pts=new ArrayList<>();
      for(int i=0;i<=10;i++){double a=-Math.PI/2+i*Math.PI/5;
        double r=i%2==0?0.42:0.18;
        pts.add(new float[]{cx+(float)Math.cos(a)*w*(float)r,
          cy+(float)Math.sin(a)*h*(float)r});}
      e.points.addAll(pts);
    }else if(what.contains("dog")||what.contains("cat")||what.contains("animal")){
      scribbleCircle(e,cx-w*0.05f,cy+h*0.02f,w*0.30f,h*0.20f); // body
      scribbleCircle(e,cx+w*0.34f,cy-h*0.16f,w*0.13f,h*0.14f); // head
      stroke(e,new float[][]{{cx+w*0.28f,cy-h*0.28f},{cx+w*0.24f,cy-h*0.42f},{cx+w*0.38f,cy-h*0.30f}}); // ear
      stroke(e,new float[][]{{cx-w*0.34f,cy-h*0.06f},{cx-w*0.46f,cy-h*0.26f}}); // tail
      for(float lx:new float[]{-0.22f,-0.08f,0.14f,0.26f})
        stroke(e,new float[][]{{cx+lx*w,cy+h*0.18f},{cx+lx*w,cy+h*0.40f}});
    }else if(what.contains("mango")||what.contains("fruit")||what.contains("apple")){
      scribbleCircle(e,cx,cy+h*0.06f,w*0.26f,h*0.30f);
      stroke(e,new float[][]{{cx,cy-h*0.24f},{cx+6,cy-h*0.38f}});
      stroke(e,new float[][]{{cx+6,cy-h*0.38f},{cx+w*0.22f,cy-h*0.44f},{cx+w*0.10f,cy-h*0.26f}});
    }else{
      scribbleCircle(e,cx,cy,w*0.34f,h*0.34f);
      scribbleCircle(e,cx,cy,w*0.22f,h*0.22f);
      stroke(e,new float[][]{{x+24,y+h-16},{x+w-24,y+h-16}});
    }
    float[] b=e.bounds();e.x=b[0];e.y=b[1];e.w=b[2]-b[0];e.h=b[3]-b[1];
  }
  private static void stroke(El e,float[][] pts){
    // Pen lift between strokes: repeat-free polyline with a jump the
    // renderer draws as a connecting segment; keep strokes separate by
    // ordering them adjacently (roughness hides the join).
    for(float[] p:pts)e.points.add(new float[]{p[0],p[1]}); }
  private static void scribbleCircle(El e,float cx,float cy,float rx,float ry){
    long seed=e.id==null?7:e.id.hashCode();
    for(int i=0;i<=28;i++){
      double a=i/28.0*2*Math.PI;
      float wob=1f+jitter(seed,i)*0.05f;
      e.points.add(new float[]{cx+(float)Math.cos(a)*rx*wob,
        cy+(float)Math.sin(a)*ry*wob});
    }
  }

  /**
   * Parse AI [[draw]] reply into elements. Legacy absolute lines keep
   * exact coordinates; semantic DSL compiles with layout; directives
   * and actions are available via {@link #parseReply}. Records the
   * drawing for next-turn readback.
   */
  public static List<El> parseDraw(String reply){
    ParsedReply pr=parseReply(reply);
    if(!pr.elements.isEmpty()){
      recordAiDrawn(pr.elements);
      recordBoardFeedback(verifyFeedback(pr,pr.elements));
    }
    return pr.elements;
  }

  // ---- awareness / readback ------------------------------------------

  /** One element as the model sees it: exact id/type/text/geometry. */
  public static String elementLine(El e,BoardState state){
    float[] b=e.rotatedBounds(),c=e.center();
    StringBuilder sb=new StringBuilder();
    sb.append(e.id).append(" ").append(e.type.name().toLowerCase(Locale.ROOT));
    if(e.text!=null&&!e.text.isEmpty())
      sb.append(" \"").append(cap(e.text.replace("\n"," / "),160)).append("\"");
    sb.append(String.format(Locale.ROOT," bounds=[%.0f,%.0f %.0fx%.0f] centre=(%.0f,%.0f)",
      b[0],b[1],b[2]-b[0],b[3]-b[1],c[0],c[1]));
    if(state!=null&&state.screenW>0){
      float[] s=state.toScreen(c[0],c[1]);
      sb.append(String.format(Locale.ROOT," screen=(%.0f,%.0f)",s[0],s[1]));
    }
    sb.append(" stroke=").append(hexColor(e.stroke));
    if(e.fill!=0)sb.append(" fill=").append(hexColor(e.fill));
    sb.append(" width=").append(String.format(Locale.ROOT,"%.1f",e.strokeWidth));
    if(e.dashed)sb.append(" dashed");
    if(e.opacity!=100f)sb.append(" opacity=").append((int)e.opacity);
    if(e.angle!=0)sb.append(" angle=").append((int)e.angle);
    if(e.locked)sb.append(" locked");
    if(!e.groupId.isEmpty())sb.append(" group=").append(e.groupId);
    if(!e.containerId.isEmpty())sb.append(" labelFor=").append(e.containerId);
    if(!e.labelId.isEmpty())sb.append(" label=").append(e.labelId);
    if(!e.startBindingId.isEmpty())sb.append(" from=").append(e.startBindingId);
    if(!e.endBindingId.isEmpty())sb.append(" to=").append(e.endBindingId);
    if(e.isPointType()&&!e.points.isEmpty()){
      float[] first=e.points.get(0),last=e.points.get(e.points.size()-1);
      sb.append(String.format(Locale.ROOT," points=%d (%.0f,%.0f)->(%.0f,%.0f)",
        e.points.size(),first[0],first[1],last[0],last[1]));
    }
    if(e.type==Type.TEXT)sb.append(" fontSize=").append((int)e.fontSize);
    if("ai".equals(e.origin))sb.append(" origin=ai");
    return sb.toString();
  }

  /**
   * Full board state text for a Board-On turn: counts by type, app
   * state, viewport, selection, one page (60) of elements, one page
   * of library names, notifications. More detail via observe scopes.
   */
  public static String awarenessText(List<El> els,BoardState state,
      List<LibraryEntry> library,String notificationsSection,int page){
    List<El> safe=els==null?List.of():els;
    BoardState st=state==null?new BoardState():state;
    StringBuilder sb=new StringBuilder();
    Map<String,Integer> byType=new TreeMap<>();
    for(El e:safe)byType.merge(e.type.name().toLowerCase(Locale.ROOT),1,Integer::sum);
    sb.append("Board: ").append(safe.size()).append(" elements ").append(byType)
      .append("; Assist ").append(st.assistOpen?"open":"closed")
      .append("; activeTool=").append(st.tool).append(st.toolLocked?" (locked)":"")
      .append("; theme=").append(st.theme)
      .append("; grid=").append(st.grid?"on":"off")
      .append(" zen=").append(st.zen?"on":"off")
      .append(" view=").append(st.view?"on":"off")
      .append(" snapToObjects=").append(st.snapObjects?"on":"off")
      .append(" snapToMidpoints=").append(st.snapMidpoints?"on":"off")
      .append(" arrowBinding=").append(st.arrowBinding?"on":"off")
      .append(" toolbarHints=").append(st.toolbarHints?"on":"off")
      .append(" boxSelection=").append(st.boxSelection)
      .append(" input=").append(st.input);
    if(st.background!=null&&!st.background.isEmpty())
      sb.append(" background=").append(st.background);
    sb.append(String.format(Locale.ROOT,"; zoom=%.2f scroll=(%.0f,%.0f)",
      st.zoom,st.camX,st.camY));
    float[] vp=st.viewportWorld();
    if(vp!=null)sb.append(String.format(Locale.ROOT,
      "; viewport world=[%.0f,%.0f to %.0f,%.0f] screen=%dx%d",
      vp[0],vp[1],vp[2],vp[3],st.screenW,st.screenH));
    if(st.openSidebar!=null&&!st.openSidebar.isEmpty())
      sb.append("; openSidebar=").append(st.openSidebar);
    if(st.openMenu!=null&&!st.openMenu.isEmpty())
      sb.append("; openMenu=").append(st.openMenu);
    if(st.editingText)sb.append("; editingText=true");
    sb.append("\nSelection: ")
      .append(st.selectionIds==null||st.selectionIds.isEmpty()?"none":st.selectionIds);
    int pages=Math.max(1,(safe.size()+59)/60);
    int p=Math.max(0,Math.min(page,pages-1));
    sb.append("\nElements page ").append(p+1).append("/").append(pages).append(":");
    if(safe.isEmpty())sb.append("\n- (empty board)");
    for(int i=p*60;i<Math.min(safe.size(),p*60+60);i++)
      sb.append("\n- ").append(elementLine(safe.get(i),st));
    if(pages>1)sb.append("\nMore elements: [[observe: page N]]");
    sb.append("\n").append(libraryText(library,0));
    List<String> warnings=geometryWarnings(safe,st);
    if(!warnings.isEmpty()){
      sb.append("\nGeometry warnings:");
      for(String w:warnings)sb.append("\n- ").append(w);
    }
    if(notificationsSection!=null&&!notificationsSection.trim().isEmpty())
      sb.append("\n").append(notificationsSection.trim());
    return sb.toString();
  }

  /** Library inventory with names (paged 60), for insert-library. */
  public static String libraryText(List<LibraryEntry> library,int page){
    if(library==null||library.isEmpty())return "Library: empty.";
    int pages=Math.max(1,(library.size()+59)/60);
    int p=Math.max(0,Math.min(page,pages-1));
    StringBuilder sb=new StringBuilder("Library: "+library.size()
      +" items, page "+(p+1)+"/"+pages+" (insert with action: insert-library <n|id|name>):");
    for(int i=p*60;i<Math.min(library.size(),p*60+60);i++){
      LibraryEntry e=library.get(i);
      sb.append("\n").append(i+1).append(". \"").append(e.name()).append("\"")
        .append(" id=").append(e.id())
        .append(" category=").append(e.category())
        .append(" elements=").append(e.elementCount())
        .append(String.format(Locale.ROOT," size=%.0fx%.0f",e.width(),e.height()));
      if(!e.texts().isEmpty())
        sb.append(" texts=").append(cap(String.join(" / ",e.texts()),120));
    }
    if(pages>1)sb.append("\nMore library: [[observe: library N]]");
    return sb.toString();
  }

  /** Answer an [[observe: ...]] scope with board/library detail. */
  public static String observeText(List<El> els,BoardState state,
      List<LibraryEntry> library,String scope){
    List<El> safe=els==null?List.of():els;
    BoardState st=state==null?new BoardState():state;
    String s=scope==null?"":scope.trim().toLowerCase(Locale.ROOT);
    if(s.startsWith("library")){
      int page=parsePage(s);
      return libraryText(library,page);
    }
    if(s.startsWith("ids")){
      StringBuilder sb=new StringBuilder("Observed elements:");
      for(String id:s.substring(3).split("[,\\s]+")){
        if(id.isEmpty())continue;
        El e=byId(safe,id);
        sb.append("\n- ").append(e==null?id+" (not on board)":elementLine(e,st));
      }
      return sb.toString();
    }
    if(s.equals("viewport")){
      float[] vp=st.viewportWorld();
      if(vp==null)return "Viewport unknown (screen size not supplied).";
      StringBuilder sb=new StringBuilder(String.format(Locale.ROOT,
        "Viewport world=[%.0f,%.0f to %.0f,%.0f], elements inside:",vp[0],vp[1],vp[2],vp[3]));
      int shown=0;
      for(El e:safe){
        float[] b=e.rotatedBounds();
        if(b[2]<vp[0]||b[0]>vp[2]||b[3]<vp[1]||b[1]>vp[3])continue;
        if(++shown>60){sb.append("\n- …more in viewport");break;}
        sb.append("\n- ").append(elementLine(e,st));
      }
      if(shown==0)sb.append("\n- (none)");
      return sb.toString();
    }
    // page N (default first page)
    return awarenessText(safe,st,library,"",parsePage(s));
  }
  private static int parsePage(String scope){
    java.util.regex.Matcher m=java.util.regex.Pattern.compile("(\\d+)").matcher(scope);
    return m.find()?Math.max(0,Integer.parseInt(m.group(1))-1):0; }

  /** Overlap / off-viewport / size warnings as evidence for the model. */
  public static List<String> geometryWarnings(List<El> els,BoardState state){
    List<String> out=new ArrayList<>();
    if(els==null)return out;
    float[] vp=state==null?null:state.viewportWorld();
    for(El e:els){
      float[] b=e.rotatedBounds();
      if(b[2]-b[0]<4||b[3]-b[1]<4)out.add(e.id+" is tiny ("+(int)(b[2]-b[0])+"x"+(int)(b[3]-b[1])+")");
      if(b[2]-b[0]>2400||b[3]-b[1]>2400)out.add(e.id+" is very large");
      if(vp!=null&&(b[2]<vp[0]||b[0]>vp[2]||b[3]<vp[1]||b[1]>vp[3])
          &&out.size()<12)out.add(e.id+" is outside the current viewport");
      if(out.size()>=12)break;
    }
    int overlaps=0;
    for(int i=0;i<els.size()&&overlaps<6;i++)for(int j=i+1;j<els.size()&&overlaps<6;j++){
      El a=els.get(i),b=els.get(j);
      if(a.type==Type.FRAME||b.type==Type.FRAME||a.isPointType()||b.isPointType())continue;
      if(!a.labelId.isEmpty()&&a.labelId.equals(b.id))continue;
      if(!b.labelId.isEmpty()&&b.labelId.equals(a.id))continue;
      float[] ab=a.rotatedBounds(),bb=b.rotatedBounds();
      float ox=Math.min(ab[2],bb[2])-Math.max(ab[0],bb[0]);
      float oy=Math.min(ab[3],bb[3])-Math.max(ab[1],bb[1]);
      if(ox>24&&oy>24){out.add(a.id+" overlaps "+b.id);overlaps++;}
    }
    return out;
  }

  /**
   * Idle-watcher diff: notices for elements added/removed/changed
   * since the last snapshot (first 8 added named). Feed these into
   * the notification queue; no model run happens while idle.
   */
  public static List<String> diffNotices(List<El> before,List<El> after){
    List<String> out=new ArrayList<>();
    Map<String,El> oldById=new HashMap<>(),newById=new HashMap<>();
    if(before!=null)for(El e:before)oldById.put(e.id,e);
    if(after!=null)for(El e:after)newById.put(e.id,e);
    List<El> added=new ArrayList<>(),removed=new ArrayList<>(),changed=new ArrayList<>();
    for(El e:newById.values()){
      El old=oldById.get(e.id);
      if(old==null)added.add(e);
      else if(Math.abs(old.x-e.x)>1||Math.abs(old.y-e.y)>1
          ||!Objects.equals(old.text,e.text))changed.add(e);
    }
    for(El e:oldById.values())if(!newById.containsKey(e.id))removed.add(e);
    if(!added.isEmpty()){
      StringBuilder sb=new StringBuilder(added.size()+" element(s) added:");
      for(int i=0;i<Math.min(8,added.size());i++){
        El e=added.get(i);
        sb.append(" ").append(e.id).append(" ").append(e.type.name().toLowerCase(Locale.ROOT));
        if(e.text!=null&&!e.text.isEmpty())sb.append(" \"").append(cap(e.text,40)).append("\"");
        sb.append(";");
      }
      out.add(sb.toString());
    }
    if(!removed.isEmpty()){
      StringBuilder sb=new StringBuilder(removed.size()+" element(s) removed:");
      for(int i=0;i<Math.min(8,removed.size());i++)sb.append(" ").append(removed.get(i).id).append(";");
      out.add(sb.toString());
    }
    if(!changed.isEmpty())
      out.add(changed.size()+" element(s) moved/edited by the learner.");
    return out;
  }

  /** Board-feedback summary appended for the next turn after drawing. */
  public static String verifyFeedback(ParsedReply pr,List<El> boardAfter){
    StringBuilder sb=new StringBuilder("[Board feedback] ");
    if(pr==null||pr.elements.isEmpty()){
      sb.append("No elements were drawn.");
    }else{
      List<String> landed=new ArrayList<>(),missing=new ArrayList<>();
      for(El e:pr.elements){
        if(boardAfter!=null&&byId(boardAfter,e.id)!=null)landed.add(e.id);
        else missing.add(e.id);
      }
      sb.append(landed.size()).append("/").append(pr.elements.size())
        .append(" drawn elements are on the board: ").append(landed).append(".");
      if(!missing.isEmpty())sb.append(" Missing: ").append(missing).append(".");
    }
    if(pr!=null&&!pr.directives.isEmpty()){
      sb.append(" Directives: ");
      for(Directive d:pr.directives)sb.append(d.kind()).append(":").append(d.name()).append(" ");
      sb.append(".");
    }
    if(pr!=null&&!pr.warnings.isEmpty())
      sb.append(" Warnings: ").append(pr.warnings).append(".");
    if(boardAfter!=null){
      List<String> gw=geometryWarnings(boardAfter,null);
      if(!gw.isEmpty())sb.append(" Geometry: ").append(gw).append(".");
    }
    return sb.toString();
  }

  // ---- applying a reply to the live board ----------------------------

  /**
   * Apply parsed elements + board actions to the live element list:
   * id reuse updates in place (learner-moved position kept), erase/
   * clear/move/set/select/zoom/highlight/group/front/back execute,
   * clear preserves learner elements unless explicitly whole-board.
   * Tool/toggle/action directives stay in the ParsedReply for the
   * host to execute and verify. Caller snapshots for undo first.
   */
  public static ApplyResult applyToBoard(List<El> els,ParsedReply pr){
    return applyToBoard(els,pr,false);
  }
  public static ApplyResult applyToBoard(List<El> els,ParsedReply pr,boolean explicitClearAll){
    ApplyResult r=new ApplyResult();
    if(els==null||pr==null)return r;
    r.warnings.addAll(pr.warnings);
    for(BoardAction act:pr.actions){
      if(act.name().equals("clear")){
        boolean all=explicitClearAll||act.args().contains("all")
          ||act.args().contains("whole")||act.args().contains("board");
        List<El> remove=new ArrayList<>();
        for(El e:els)if(all||"ai".equals(e.origin))remove.add(e);
        for(El e:remove){els.remove(e);r.removedIds.add(e.id);}
        if(!remove.isEmpty())r.changed=true;
      }
    }
    for(El incoming:pr.elements){
      El existing=byId(els,incoming.id);
      if(existing==null){
        els.add(incoming);r.addedIds.add(incoming.id);r.changed=true;
      }else{
        // Id reuse: update content/style, keep learner-moved position.
        float keepX=existing.x,keepY=existing.y;
        List<float[]> keepPoints=new ArrayList<>();
        for(float[] q:existing.points)keepPoints.add(new float[]{q[0],q[1]});
        boolean moved=Math.abs(existing.x-incoming.x)>2||Math.abs(existing.y-incoming.y)>2;
        existing.type=incoming.type;existing.text=incoming.text;
        existing.stroke=incoming.stroke;existing.fill=incoming.fill;
        existing.strokeWidth=incoming.strokeWidth;existing.fontSize=incoming.fontSize;
        existing.dashed=incoming.dashed;existing.strokeStyle=incoming.strokeStyle;
        existing.opacity=incoming.opacity;existing.origin=incoming.origin;
        existing.groupId=incoming.groupId;
        existing.startBindingId=incoming.startBindingId;
        existing.endBindingId=incoming.endBindingId;
        if(moved&&!existing.isPointType()){
          existing.x=keepX;existing.y=keepY;
          existing.w=incoming.w;existing.h=incoming.h;
        }else{
          existing.x=incoming.x;existing.y=incoming.y;
          existing.w=incoming.w;existing.h=incoming.h;
          existing.points=new ArrayList<>();
          for(float[] q:incoming.points)existing.points.add(new float[]{q[0],q[1]});
        }
        r.updatedIds.add(existing.id);r.changed=true;
      }
    }
    for(BoardAction act:pr.actions){
      switch(act.name()){
        case "erase":case "delete":
          for(String id:act.args()){
            El e=byId(els,id);
            if(e!=null){els.remove(e);r.removedIds.add(id);r.changed=true;}
            else r.warnings.add("erase: no element "+id);
          }break;
        case "select":case "lasso":
          for(String id:act.args())if(byId(els,id)!=null)r.selectionIds.add(id);
          break;
        case "highlight":case "laser":case "point":
          for(String id:act.args())if(byId(els,id)!=null)r.highlightIds.add(id);
          break;
        case "zoom":
          if(act.args().isEmpty()||act.args().contains("all"))r.zoomAll=true;
          else for(String id:act.args())if(byId(els,id)!=null)r.zoomIds.add(id);
          break;
        case "move":
          if(act.args().size()>=3){
            El e=byId(els,act.args().get(0));
            try{
              float dx=Float.parseFloat(act.args().get(1));
              float dy=Float.parseFloat(act.args().get(2));
              if(e!=null){e.move(dx,dy);r.changed=true;}
            }catch(Exception ignored){r.warnings.add("move: bad numbers");}
          }break;
        case "set":case "edit":
          applySet(els,act,r);break;
        case "duplicate":
          for(String id:act.args()){
            El src=byId(els,id);
            if(src==null){r.warnings.add("duplicate: no element "+id);continue;}
            El copy=src.copy();
            copy.id=id+"-copy";
            int n=2;while(byId(els,copy.id)!=null)copy.id=id+"-copy"+(n++);
            copy.move(24,24);copy.origin=src.origin;
            els.add(copy);r.addedIds.add(copy.id);r.changed=true;
          }break;
        case "group":
          if(act.args().size()>=2){
            String gid="ai-group-"+act.args().get(0);
            for(String id:act.args()){El e=byId(els,id);if(e!=null){e.groupId=gid;r.changed=true;}}
          }break;
        case "front":case "back":{
          List<El> moving=new ArrayList<>();
          for(String id:act.args()){El e=byId(els,id);if(e!=null)moving.add(e);}
          els.removeAll(moving);
          if(act.name().equals("front"))els.addAll(moving);
          else els.addAll(0,moving);
          if(!moving.isEmpty())r.changed=true;
          break;}
        default:break; // clear handled above
      }
    }
    syncLabels(els);updateBindings(els);
    recordAiDrawn(pr.elements);
    r.feedback=verifyFeedback(pr,els);
    recordBoardFeedback(r.feedback);
    return r;
  }

  private static void applySet(List<El> els,BoardAction act,ApplyResult r){
    if(act.args().isEmpty())return;
    String rest=act.args().get(0).trim();
    int sp=rest.indexOf(' ');
    if(sp<0){r.warnings.add("set: needs id and key=value");return;}
    El e=byId(els,rest.substring(0,sp).trim());
    if(e==null){r.warnings.add("set: no element "+rest.substring(0,sp));return;}
    String kv=rest.substring(sp+1).trim();
    // text= takes the remainder (may contain spaces); others are tokens.
    if(kv.startsWith("text=")){
      String v=kv.substring(5).trim();
      if(v.length()>=2&&v.startsWith("\"")&&v.endsWith("\""))v=v.substring(1,v.length()-1);
      e.text=cap(v,980);r.changed=true;return;}
    for(String token:kv.split("\\s+")){
      int eq=token.indexOf('=');
      if(eq<0)continue;
      String key=token.substring(0,eq).toLowerCase(Locale.ROOT),value=token.substring(eq+1);
      switch(key){
        case "color":case "stroke":e.stroke=parseColor(value,e.stroke);r.changed=true;break;
        case "fill":e.fill=parseColor(value,e.fill);r.changed=true;break;
        case "opacity":
          try{e.opacity=Math.max(0,Math.min(100,Float.parseFloat(value)));r.changed=true;}
          catch(Exception ignored){}break;
        case "size":
          try{e.fontSize=Math.max(8,Math.min(120,Float.parseFloat(value)));r.changed=true;}
          catch(Exception ignored){}break;
        case "width":
          try{e.strokeWidth=Math.max(0.5f,Math.min(24,Float.parseFloat(value)));r.changed=true;}
          catch(Exception ignored){}break;
        case "dashed":e.dashed=value.equalsIgnoreCase("true")||value.equals("on");
          e.strokeStyle=e.dashed?"dashed":"solid";r.changed=true;break;
        case "x":try{e.move(Float.parseFloat(value)-e.x,0);r.changed=true;}catch(Exception ignored){}break;
        case "y":try{e.move(0,Float.parseFloat(value)-e.y);r.changed=true;}catch(Exception ignored){}break;
        case "dx":try{e.move(Float.parseFloat(value),0);r.changed=true;}catch(Exception ignored){}break;
        case "dy":try{e.move(0,Float.parseFloat(value));r.changed=true;}catch(Exception ignored){}break;
        case "w":try{e.w=clampSize(Float.parseFloat(value));r.changed=true;}catch(Exception ignored){}break;
        case "h":try{e.h=clampSize(Float.parseFloat(value));r.changed=true;}catch(Exception ignored){}break;
        case "angle":try{e.angle=normAngle(Float.parseFloat(value));r.changed=true;}catch(Exception ignored){}break;
        case "fontsize":try{e.fontSize=Math.max(8,Math.min(120,Float.parseFloat(value)));r.changed=true;}catch(Exception ignored){}break;
        case "locked":e.locked=value.equalsIgnoreCase("true")||value.equals("on");r.changed=true;break;
        default:r.warnings.add("set: unknown key "+key);break;
      }
    }
  }

  /**
   * Convert a provider tool call into board directive/draw text the
   * host already understands, or null for a genuinely custom tool
   * (caller surfaces it readably; it is never an empty error).
   */
  public static String directiveForToolCall(String name,String argumentsJson){
    if(name==null)return null;
    String n=name.trim().toLowerCase(Locale.ROOT).replace('-','_');
    org.json.JSONObject args;
    try{args=new org.json.JSONObject(argumentsJson==null?"{}":argumentsJson);}
    catch(Exception e){args=new org.json.JSONObject();}
    switch(n){
      case "draw_board":case "board_draw":case "draw":case "draw_dsl":case "board_dsl":{
        String dsl=args.optString("dsl",args.optString("draw",
          args.optString("text",args.optString("content",""))));
        if(dsl.trim().isEmpty())return null;
        return dsl.contains("[[draw]]")?dsl:"[[draw]]\n"+dsl.trim()+"\n[[/draw]]";
      }
      case "set_tool":case "tool":case "switch_tool":{
        String tool=canonicalTool(args.optString("tool",args.optString("name","")));
        return tool==null?null:"tool: "+tool;
      }
      case "toggle":case "set_toggle":case "board_toggle":{
        String toggle=canonicalToggle(args.optString("toggle",args.optString("name","")));
        if(toggle==null)return null;
        String value=args.optString("value",args.has("on")
          ?(args.optBoolean("on")?"on":"off"):"on");
        return "toggle: "+toggle+" "+value;
      }
      case "board_action":case "action":{
        String action=canonicalAction(args.optString("action",args.optString("name","")));
        if(action==null)return null;
        String arg=args.optString("arg",args.optString("argument",""));
        return "action: "+action+(arg.isEmpty()?"":" "+arg);
      }
      case "observe":case "board_observe":{
        String scope=args.optString("scope","page 1");
        return "[[observe: "+scope+"]]";
      }
      case "select":case "erase":case "highlight":case "zoom":{
        String ids=args.optString("ids",args.optString("id","all"));
        return "[[draw]]\n"+n+": "+ids+"\n[[/draw]]";
      }
      default:{
        String tool=canonicalTool(name);
        if(tool!=null)return "tool: "+tool;
        String action=canonicalAction(name);
        if(action!=null){
          String arg=args.optString("arg",args.optString("ids",args.optString("id","")));
          return "action: "+action+(arg.isEmpty()?"":" "+arg);
        }
        return null;
      }
    }
  }
}
