package in.neotech.studylab.board.nativeapp;
import android.animation.ValueAnimator; import android.content.Context;
import android.graphics.*; import android.provider.Settings; import android.view.*;
import java.util.*;

/**
 * Native Excalidraw-style board. Offline, no WebView.
 * Selection is multi-element ({@link #selection}); {@link #selected} stays as
 * the primary element for existing callers (style menu, library, text edit).
 * Assigning {@code selected} or {@code els} directly is reconciled on the
 * next draw/touch. Locked elements are never selectable/movable/erasable.
 */
public class BoardView extends View {
  public enum Tool{HAND,SELECT,PENCIL,DIAMOND,RECT,ARROW,TEXT,ELLIPSE,LINE,ERASER,LASER,BUCKET,DRAW_TO_SHAPE}
  public Tool tool=Tool.SELECT;
  public List<Model.El> els=new ArrayList<>();
  public Model.El selected=null, current=null;
  public final List<Model.El> selection=new ArrayList<>();
  public int strokeColor=0xFF1E1E1E, fillColor=0x00000000; public float strokeWidth=2f;
  public String fillStyle="solid", strokeStyle="solid", textAlign="left";
  public float roughness=1f, roundness=1f, opacity=100f, fontSize=20f; public int fontFamily=5;
  public String pencilType="graphite"; // current freedraw pencil
  public boolean dark=false, grid=false;
  // View preferences (hooks for the menu in MainActivity).
  public boolean snapEnabled=true;    // snap moves to grid (when shown) + objects
  public boolean objectSnap=true;     // snap to other elements' edges/centres
  public boolean lassoMode=false;     // SELECT drag on empty: lasso instead of marquee
  public boolean zenMode=false;       // chrome hidden by host; board stays editable
  public boolean viewMode=false;      // read-only: pan/zoom only, no edits
  public boolean angleSnap=true;      // rotation snaps to 15-degree steps
  // Harness toggles (web toggle: directives verify against these fields).
  public boolean toolLock=true;       // true = keep tool after drawing (native default)
  public boolean snapMidpoints=true;  // snap to element centres as well as edges
  public boolean arrowBinding=true;   // arrows bind to shapes on drop
  public boolean toolbarHints=true;   // toolbar tooltips/content descriptions
  public boolean boxContain=false;    // marquee: false=overlap (native), true=contain
  public boolean trackpadInput=false; // wheel: false=zoom (mouse), true=pan (trackpad)
  public boolean minimap=false;       // corner overview minimap
  public boolean showProps=true;      // contextual shape properties sheet
  public Integer canvasBackground=null; // null = theme background
  public float gridSize=40f;
  public float camX=0,camY=0,zoom=1f;
  public Runnable onChange; public interface TextRequest{void request(Model.El el,boolean isNew);}
  public TextRequest textRequest;
  public Runnable onWelcomeOpen, onWelcomeHelp;   // welcome-screen Open / Help rows
  public Runnable onPrefsChanged;                 // grid/snap/zen/view toggles
  public Runnable onSelectionChanged;
  public Runnable onToolChanged;                  // tool changed inside the board
  // ---- AI harness: revision, teacher pointer, pulses, live draft ----------
  private long sceneRevision=0;
  public long sceneRevision(){return sceneRevision;}
  private float pointerSx=-1,pointerSy=-1; private boolean pointerVisible=false;
  private long pointerClickAt=0; private ValueAnimator pointerAnim,cameraAnim;
  private static final class Pulse{float[] b;int color;long at;boolean laser;}
  private final List<Pulse> pulses=new ArrayList<>();
  private Model.El draftEl=null; private float draftFraction=1f;
  public boolean reducedMotion(){try{return Settings.Global.getFloat(
    getContext().getContentResolver(),Settings.Global.ANIMATOR_DURATION_SCALE,1f)==0f;}
    catch(Exception e){return false;}}
  public Model.El elById(String id){return Model.byId(els,id);}
  /** Glide the teacher pointer (small black arrow, purple outline) to a
   *  world point: duration clamp(dist*1.35,240,620)ms, smoothstep, ~web. */
  public void glidePointerTo(float wx,float wy,Runnable done){
    float tx=wx*zoom+camX,ty=wy*zoom+camY;
    if(pointerSx<0){pointerSx=getWidth()-60f;pointerSy=getHeight()/2f;}
    pointerVisible=true;
    if(reducedMotion()){pointerSx=tx;pointerSy=ty;invalidate();
      if(done!=null)done.run();return;}
    if(pointerAnim!=null)pointerAnim.cancel();
    final float fx=pointerSx,fy=pointerSy;
    double dist=Math.hypot(tx-fx,ty-fy);
    long dur=(long)Math.max(240,Math.min(620,dist*1.35));
    pointerAnim=ValueAnimator.ofFloat(0f,1f);pointerAnim.setDuration(dur);
    pointerAnim.addUpdateListener(a->{float t=(Float)a.getAnimatedValue();
      float s=t*t*(3-2*t); // smoothstep
      pointerSx=fx+(tx-fx)*s;pointerSy=fy+(ty-fy)*s;invalidate();});
    pointerAnim.addListener(new android.animation.AnimatorListenerAdapter(){
      boolean cancelled=false;
      public void onAnimationCancel(android.animation.Animator a){cancelled=true;}
      public void onAnimationEnd(android.animation.Animator a){
        if(!cancelled&&done!=null)done.run();}});
    pointerAnim.start(); }
  public void showPointerAt(float wx,float wy){pointerVisible=true;
    pointerSx=wx*zoom+camX;pointerSy=wy*zoom+camY;invalidate();}
  public void pointerClick(){pointerClickAt=System.currentTimeMillis();invalidate();}
  public void hidePointer(){pointerVisible=false;
    if(pointerAnim!=null)pointerAnim.cancel();invalidate();}
  public boolean pointerVisible(){return pointerVisible;}
  /** Laser/highlight ring around bounds, ~1800ms (web pulse). */
  public void pulse(float[] bounds,boolean laser){
    if(bounds==null||reducedMotion())return;
    Pulse pu=new Pulse();pu.b=bounds.clone();pu.laser=laser;
    pu.color=laser?0xFFEF4444:0xFFF59E0B;pu.at=System.currentTimeMillis();
    pulses.add(pu);while(pulses.size()>24)pulses.remove(0);invalidate(); }
  /** Live-drawing draft: element rendered partially (stroke-by-stroke /
   *  typed text) until the host commits it into els. */
  public void beginDraft(Model.El e){draftEl=e;draftFraction=0f;invalidate();}
  public void setDraftProgress(float f){draftFraction=Math.max(0f,Math.min(1f,f));invalidate();}
  public float draftProgress(){return draftFraction;}
  public void endDraft(){draftEl=null;draftFraction=1f;invalidate();}
  public boolean hasDraft(){return draftEl!=null;}
  /** Animated camera move (teacher framing); manual touch cancels it. */
  public void animateCamera(float nCamX,float nCamY,float nZoom,long ms,Runnable done){
    cancelCameraAnim();
    float tz=Math.max(0.1f,Math.min(30f,nZoom));
    if(reducedMotion()||ms<=0){camX=nCamX;camY=nCamY;zoom=tz;invalidate();
      if(done!=null)done.run();return;}
    final float fx=camX,fy=camY,fz=zoom;
    cameraAnim=ValueAnimator.ofFloat(0f,1f);cameraAnim.setDuration(ms);
    cameraAnim.addUpdateListener(a->{float t=(Float)a.getAnimatedValue();
      float s=t*t*(3-2*t);camX=fx+(nCamX-fx)*s;camY=fy+(nCamY-fy)*s;
      zoom=fz+(tz-fz)*s;invalidate();});
    cameraAnim.addListener(new android.animation.AnimatorListenerAdapter(){
      boolean cancelled=false;
      public void onAnimationCancel(android.animation.Animator a){cancelled=true;}
      public void onAnimationEnd(android.animation.Animator a){
        if(!cancelled&&done!=null)done.run();}});
    cameraAnim.start(); }
  public void cancelCameraAnim(){if(cameraAnim!=null){cameraAnim.cancel();cameraAnim=null;}}
  /** Frame bounds in the viewport (margin px), only zooming out if needed
   *  unless forceZoom. Returns true when the camera moved. */
  public boolean frameBounds(float[] b,float margin,boolean animate){
    if(b==null||getWidth()==0)return false;
    float w=Math.max(1,b[2]-b[0]),h=Math.max(1,b[3]-b[1]);
    float fit=Math.max(0.1f,Math.min(30f,Math.min(
      (getWidth()-2*margin)/w,(getHeight()-2*margin)/h)));
    float tz=Math.min(zoom,fit); // never zoom in just to frame one action
    float ncx=getWidth()/2f-(b[0]+b[2])/2f*tz;
    float ncy=getHeight()/2f-(b[1]+b[3])/2f*tz;
    boolean off=b[0]*zoom+camX<margin||b[1]*zoom+camY<margin
      ||b[2]*zoom+camX>getWidth()-margin||b[3]*zoom+camY>getHeight()-margin;
    if(!off&&Math.abs(tz-zoom)<0.001f)return false;
    if(animate)animateCamera(ncx,ncy,tz,320,null);
    else{camX=ncx;camY=ncy;zoom=tz;invalidate();}
    return true; }
  private final Deque<String> undoStack=new ArrayDeque<>(), redoStack=new ArrayDeque<>();
  private enum Drag{NONE,PAN,MOVE,RESIZE,ROTATE,ENDPOINT,MARQUEE,LASSO}
  private Drag drag=Drag.NONE;
  private float lastX,lastY,startX,startY;         // screen / world anchors
  private Model.Handle dragHandle=null; private int endpointIndex=-1;
  private float[] origBounds=null, guides=null;    // guides: {guideX,guideY} or null
  private final Map<String,Model.El> origCopies=new HashMap<>();
  private boolean dragSnapshotTaken=false, eraserSnapshotTaken=false;
  private final List<float[]> marquee=new ArrayList<>(); // 2 corners, world
  private final List<float[]> lasso=new ArrayList<>();   // polygon, world
  private Model.El bindHighlight=null;
  private long lastDownAt=0; private float lastDownSx=0,lastDownSy=0;
  private boolean pinching=false; // ignore the leftover finger after pinch-zoom
  private final List<float[]> laser=new ArrayList<>(); private long laserAt=0;
  private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
  private final Paint wp=new Paint(Paint.ANTI_ALIAS_FLAG); // welcome screen only
  public Map<String,Bitmap> images=new HashMap<>();
  static final int ACCENT=0xFF6965DB;
  public BoardView(Context c){super(c);setFocusable(true);}

  // ---- history / scene ------------------------------------------------------
  public void snapshot(){undoStack.push(Model.boardToJson(els));if(undoStack.size()>80)undoStack.removeLast();redoStack.clear();}
  public void undo(){if(undoStack.isEmpty()||viewMode)return;redoStack.push(Model.boardToJson(els));els=Model.boardFromJson(undoStack.pop());clearSelectionInternal();changed();}
  public void redo(){if(redoStack.isEmpty()||viewMode)return;undoStack.push(Model.boardToJson(els));els=Model.boardFromJson(redoStack.pop());clearSelectionInternal();changed();}
  public boolean canUndo(){return !undoStack.isEmpty();} public boolean canRedo(){return !redoStack.isEmpty();}
  public int undoDepth(){return undoStack.size();}
  /** Collapse every snapshot taken since keepDepth into one Undo step,
   *  keeping the earliest (pre-batch) snapshot. Connector drawing is one
   *  Undo step even when a sub-action snapshots again (addEls). */
  public void collapseUndo(int keepDepth){
    if(undoStack.size()<=keepDepth+1)return;
    List<String> all=new ArrayList<>(undoStack); // head=latest snapshot
    int earliestNew=all.size()-keepDepth-1;
    undoStack.clear();
    for(int i=earliestNew;i<all.size();i++)undoStack.addLast(all.get(i)); }
  void changed(){sceneRevision++;Model.syncLabels(els);Model.updateBindings(els);reconcileSelection();invalidate();if(onChange!=null)onChange.run();}
  public void addEls(List<Model.El> list){if(viewMode)return;snapshot();els.addAll(list);
    if(arrowBinding)for(Model.El e:list)if((e.type==Model.Type.ARROW||e.type==Model.Type.LINE)
        &&e.startBindingId.isEmpty()&&e.endBindingId.isEmpty())Model.bindArrow(e,els,30f);
    changed();}
  public void clearAll(){if(viewMode)return;snapshot();els.clear();clearSelectionInternal();changed();}

  // ---- selection --------------------------------------------------------------
  void clearSelectionInternal(){selection.clear();selected=null;}
  public void clearSelection(){clearSelectionInternal();invalidate();notifySelection();}
  public List<Model.El> getSelection(){reconcileSelection();return Collections.unmodifiableList(selection);}
  public void setSelection(Collection<Model.El> sel){
    List<Model.El> free=new ArrayList<>();
    for(Model.El e:sel)if(e!=null&&!e.locked&&els.contains(e))free.add(e);
    selection.clear();selection.addAll(Model.expandSelection(els,free));
    selected=selection.isEmpty()?null:selection.get(selection.size()-1);
    // Primary = the element the caller picked last, when it survived expansion.
    for(Model.El e:free)if(selection.contains(e))selected=e;
    invalidate();notifySelection(); }
  void notifySelection(){if(onSelectionChanged!=null)onSelectionChanged.run();}
  /** Tolerate direct assignment of selected/els by existing callers. */
  void reconcileSelection(){
    selection.removeIf(e->!els.contains(e)||e.locked);
    if(selected!=null&&(!els.contains(selected)||selected.locked))selected=null;
    if(selected!=null&&!selection.contains(selected)){
      selection.clear();selection.addAll(Model.expandSelection(els,Collections.singletonList(selected)));}
    if(selected==null&&!selection.isEmpty())selected=selection.get(selection.size()-1);
    if(selection.isEmpty())selected=null; }
  public void selectAll(){if(viewMode)return;setSelection(new ArrayList<>(els));}
  Model.El hit(float x,float y){for(int i=els.size()-1;i>=0;i--){Model.El e=els.get(i);
    if(!e.locked&&e.contains(x,y))return e;}return null;}

  // ---- element operations (menu hooks) -----------------------------------------
  public void deleteSelected(){reconcileSelection();if(selection.isEmpty()||viewMode)return;
    snapshot();els.removeAll(selection);clearSelectionInternal();changed();}
  public void duplicateSelected(){reconcileSelection();if(selection.isEmpty()||viewMode)return;
    snapshot();Map<String,String> idMap=new HashMap<>();Map<String,String> groupMap=new HashMap<>();
    List<Model.El> copies=new ArrayList<>();
    for(Model.El e:selection){Model.El c=e.copy();String oldId=c.id;c.id=UUID.randomUUID().toString();
      idMap.put(oldId,c.id);c.move(24,24);copies.add(c);}
    for(Model.El c:copies){
      if(!c.groupId.isEmpty())c.groupId=groupMap.computeIfAbsent(c.groupId,k->UUID.randomUUID().toString());
      c.containerId=idMap.getOrDefault(c.containerId,"");
      c.labelId=idMap.getOrDefault(c.labelId,"");
      c.startBindingId=idMap.getOrDefault(c.startBindingId,"");
      c.endBindingId=idMap.getOrDefault(c.endBindingId,""); }
    els.addAll(copies);changed();setSelection(copies);}
  public void groupSelected(){reconcileSelection();if(viewMode||selection.size()<2)return;
    snapshot();if(Model.group(selection)==null)undoStack.poll();else changed();}
  public void ungroupSelected(){reconcileSelection();if(viewMode||selection.isEmpty())return;
    snapshot();Model.ungroup(selection);changed();}
  /** Lock the selection (it deselects: locked elements are not selectable). */
  public void toggleLockSelected(){reconcileSelection();if(viewMode||selection.isEmpty())return;
    snapshot();Model.setLocked(selection,true);clearSelectionInternal();changed();notifySelection();}
  public void unlockAll(){if(viewMode)return;boolean any=false;
    for(Model.El e:els)if(e.locked)any=true; if(!any)return;
    snapshot();Model.setLocked(els,false);changed();}
  public boolean hasLocked(){for(Model.El e:els)if(e.locked)return true;return false;}
  public void flipSelected(boolean horizontal){reconcileSelection();if(viewMode||selection.isEmpty())return;
    snapshot();Model.flip(selection,horizontal);changed();}
  public void alignSelected(Model.Align mode){reconcileSelection();if(viewMode||selection.size()<2)return;
    snapshot();Model.align(els,selection,mode);changed();}
  public void distributeSelected(boolean horizontal){reconcileSelection();if(viewMode||selection.size()<3)return;
    snapshot();Model.distribute(els,selection,horizontal);changed();}
  public void setRoughnessSelected(float roughness){reconcileSelection();if(viewMode||selection.isEmpty())return;
    snapshot();for(Model.El e:selection)e.roughness=Math.max(0f,roughness);changed();}
  public void bringToFront(){reorder(true,true);} public void sendToBack(){reorder(false,true);}
  public void bringForward(){reorder(true,false);} public void sendBackward(){reorder(false,false);}
  void reorder(boolean forward,boolean toEnd){reconcileSelection();if(viewMode||selection.isEmpty())return;
    snapshot();
    if(toEnd){List<Model.El> rest=new ArrayList<>(els);rest.removeAll(selection);
      if(forward){rest.addAll(selection);}else{rest.addAll(0,selection);}els=rest;}
    else if(forward){for(int i=els.size()-2;i>=0;i--)
      if(selection.contains(els.get(i))&&!selection.contains(els.get(i+1)))Collections.swap(els,i,i+1);}
    else{for(int i=1;i<els.size();i++)
      if(selection.contains(els.get(i))&&!selection.contains(els.get(i-1)))Collections.swap(els,i,i-1);}
    changed();}

  // ---- view preference hooks -----------------------------------------------------
  public void setGrid(boolean v){grid=v;prefsChanged();}
  public void setSnapEnabled(boolean v){snapEnabled=v;prefsChanged();}
  public void setObjectSnap(boolean v){objectSnap=v;prefsChanged();}
  public void setLassoMode(boolean v){lassoMode=v;prefsChanged();}
  public void setZenMode(boolean v){zenMode=v;prefsChanged();}
  public void setViewMode(boolean v){viewMode=v;if(v){drag=Drag.NONE;current=null;}prefsChanged();}
  public void setDark(boolean v){dark=v;prefsChanged();}
  void prefsChanged(){invalidate();if(onPrefsChanged!=null)onPrefsChanged.run();}
  /** Focus freshly drawn lesson: centred in the usable area (below top
   *  chrome/banner, above bottom toolbar), readable zoom floor 0.5 so a
   *  lesson never lands tiny/clipped in a corner. */
  public boolean focusBounds(float[] b){
    if(b==null||getWidth()==0||getHeight()==0)return false;
    float w=Math.max(1,b[2]-b[0]),h=Math.max(1,b[3]-b[1]);
    float tz=1f; // default 100%: easy read; user zooms in/out as needed
    float ncx=getWidth()/2f-(b[0]+b[2])/2f*tz;
    float ncy=getHeight()*0.44f-(b[1]+b[3])/2f*tz;
    animateCamera(ncx,ncy,tz,380,null);
    return true; }
  public void zoomToFit(){float[] b=Model.selectionBounds(els);
    if(b==null||getWidth()==0){camX=0;camY=0;zoom=1f;invalidate();return;}
    float w=Math.max(1,b[2]-b[0]),h=Math.max(1,b[3]-b[1]);
    zoom=Math.max(0.1f,Math.min(30f,Math.min(getWidth()/(w+80),getHeight()/(h+80)))); // official MIN/MAX_ZOOM
    camX=getWidth()/2f-(b[0]+b[2])/2f*zoom;camY=getHeight()/2f-(b[1]+b[3])/2f*zoom;invalidate();}
  public void resetZoom(){camX=0;camY=0;zoom=1f;invalidate();}
  /** 100% zoom, existing drawing centred (app open / chat change). */
  public void centreAt100(){
    zoom=1f;
    float[] b=Model.selectionBounds(els);
    if(b==null||getWidth()==0){camX=0;camY=0;}
    else{camX=getWidth()/2f-(b[0]+b[2])/2f;
         camY=getHeight()*0.44f-(b[1]+b[3])/2f;}
    invalidate(); }

  float wx(float sx){return (sx-camX)/zoom;} float wy(float sy){return (sy-camY)/zoom;}

  // ---- drawing ------------------------------------------------------------------
  @Override protected void onDraw(Canvas cv){
    reconcileSelection();
    cv.drawColor(canvasBackground!=null?canvasBackground:(dark?0xFF121212:0xFFFFFFFF)); // MD spec §2.3
    // Welcome is a fixed screen-space overlay (like Excalidraw's): it must not
    // pan/zoom with the camera, so draw it before the camera transform.
    if(els.isEmpty()&&current==null&&draftEl==null)drawWelcome(cv);
    cv.save();cv.translate(camX,camY);cv.scale(zoom,zoom);
    if(grid){p.setStyle(Paint.Style.STROKE);p.setPathEffect(null);p.setAlpha(255);
      p.setColor(dark?0xFF2A2A2A:0xFFE5E7EB);p.setStrokeWidth(1/zoom);
      float l=wx(0),t=wy(0),r=wx(getWidth()),b=wy(getHeight());
      for(float x=(float)Math.floor(l/gridSize)*gridSize;x<r;x+=gridSize)cv.drawLine(x,t,x,b,p);
      for(float y=(float)Math.floor(t/gridSize)*gridSize;y<b;y+=gridSize)cv.drawLine(l,y,r,y,p);}
    for(Model.El e:els)drawEl(cv,e);
    if(current!=null)drawEl(cv,current);
    if(draftEl!=null)drawDraft(cv);
    drawPulses(cv);
    if(bindHighlight!=null){float[] b=bindHighlight.rotatedBounds();
      p.setStyle(Paint.Style.STROKE);p.setColor(ACCENT);p.setAlpha(255);p.setStrokeWidth(2f/zoom);
      p.setPathEffect(new DashPathEffect(new float[]{6/zoom,4/zoom},0));
      cv.drawRect(b[0]-4,b[1]-4,b[2]+4,b[3]+4,p);p.setPathEffect(null);}
    if(!selection.isEmpty()&&!viewMode)drawSelection(cv);
    if(drag==Drag.MARQUEE&&marquee.size()==2){
      float l=Math.min(marquee.get(0)[0],marquee.get(1)[0]),t=Math.min(marquee.get(0)[1],marquee.get(1)[1]);
      float r=Math.max(marquee.get(0)[0],marquee.get(1)[0]),b=Math.max(marquee.get(0)[1],marquee.get(1)[1]);
      p.setStyle(Paint.Style.FILL);p.setColor(ACCENT);p.setAlpha(10);cv.drawRect(l,t,r,b,p); // rgba(0,0,200,0.04)
      p.setStyle(Paint.Style.STROKE);p.setAlpha(255);p.setStrokeWidth(1.5f/zoom);
      p.setPathEffect(new DashPathEffect(new float[]{6/zoom,4/zoom},0));
      cv.drawRect(l,t,r,b,p);p.setPathEffect(null);}
    if(drag==Drag.LASSO&&lasso.size()>1){
      Path path=new Path();for(int i=0;i<lasso.size();i++){float[] q=lasso.get(i);
        if(i==0)path.moveTo(q[0],q[1]);else path.lineTo(q[0],q[1]);}path.close();
      p.setStyle(Paint.Style.FILL);p.setColor(ACCENT);p.setAlpha(10);cv.drawPath(path,p);
      p.setStyle(Paint.Style.STROKE);p.setAlpha(255);p.setStrokeWidth(1.5f/zoom);
      p.setPathEffect(new DashPathEffect(new float[]{6/zoom,4/zoom},0));
      cv.drawPath(path,p);p.setPathEffect(null);}
    if(guides!=null){p.setStyle(Paint.Style.STROKE);p.setPathEffect(null);p.setAlpha(255);
      p.setColor(0xFFFF3B9A);p.setStrokeWidth(1f/zoom);
      if(!Float.isNaN(guides[0]))cv.drawLine(guides[0],wy(0),guides[0],wy(getHeight()),p);
      if(!Float.isNaN(guides[1]))cv.drawLine(wx(0),guides[1],wx(getWidth()),guides[1],p);}
    if(!laser.isEmpty()&&System.currentTimeMillis()-laserAt<1200){p.setStyle(Paint.Style.STROKE);p.setColor(0xFFFF3B30);p.setAlpha(255);p.setStrokeWidth(3/zoom);p.setStrokeCap(Paint.Cap.ROUND);
      Path path=new Path();for(int i=0;i<laser.size();i++){float[] q=laser.get(i);if(i==0)path.moveTo(q[0],q[1]);else path.lineTo(q[0],q[1]);}cv.drawPath(path,p);
      postInvalidateDelayed(100);}
    cv.restore();
    drawPointer(cv);
    if(minimap)drawMinimap(cv);
  }
  void drawMinimap(Canvas cv){
    float d=getResources().getDisplayMetrics().density;
    float mw=120*d,mh=82*d,ml=12*d,mb=64*d,mt=getHeight()-mb-mh,mr=ml+mw;
    if(mt<60*d)return;
    p.setStyle(Paint.Style.FILL);p.setPathEffect(null);p.setColor(dark?0xE6232329:0xE6FFFFFF);
    cv.drawRoundRect(ml,mt,mr,mt+mh,10*d,10*d,p);
    p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(d);p.setColor(dark?0xFF3A3A44:0xFFD8D8E4);
    cv.drawRoundRect(ml,mt,mr,mt+mh,10*d,10*d,p);
    float vl=wx(0),vt=wy(0),vr=wx(getWidth()),vb=wy(getHeight());
    float minX=vl,minY=vt,maxX=vr,maxY=vb;
    for(Model.El e:els){float[] b=e.bounds();minX=Math.min(minX,b[0]);minY=Math.min(minY,b[1]);maxX=Math.max(maxX,b[2]);maxY=Math.max(maxY,b[3]);}
    float pad=80;minX-=pad;minY-=pad;maxX+=pad;maxY+=pad;
    float s=Math.min((mw-12*d)/Math.max(1,maxX-minX),(mh-12*d)/Math.max(1,maxY-minY));
    float ox=ml+6*d+(mw-12*d-(maxX-minX)*s)/2f,oy=mt+6*d+(mh-12*d-(maxY-minY)*s)/2f;
    p.setStyle(Paint.Style.FILL);
    for(Model.El e:els){float[] b=e.bounds();p.setColor(dark?0x99A8A5FF:0x996965DB);
      cv.drawRect(ox+(b[0]-minX)*s,oy+(b[1]-minY)*s,ox+(b[2]-minX)*s,oy+(b[3]-minY)*s,p);}
    p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(1.5f*d);p.setColor(0xFFA8A5FF);
    cv.drawRect(ox+(vl-minX)*s,oy+(vt-minY)*s,ox+(vr-minX)*s,oy+(vb-minY)*s,p);
  }
  /** Highlight/laser rings (world space, inside camera transform). */
  void drawPulses(Canvas cv){
    if(pulses.isEmpty())return;
    long now=System.currentTimeMillis();boolean active=false;
    for(Iterator<Pulse> it=pulses.iterator();it.hasNext();){
      Pulse pu=it.next();long age=now-pu.at;
      if(age>1800){it.remove();continue;}
      active=true;float t=age/1800f;
      float grow=(6+10*t)/zoom;
      p.setStyle(Paint.Style.STROKE);p.setColor(pu.color);
      p.setAlpha(Math.round(255*(1-t)));p.setStrokeWidth(3f/zoom);
      p.setPathEffect(new DashPathEffect(new float[]{10f/zoom,6f/zoom},-age/18f/zoom));
      cv.drawOval(pu.b[0]-grow,pu.b[1]-grow,pu.b[2]+grow,pu.b[3]+grow,p);
      p.setPathEffect(null);
      if(pu.laser){p.setStyle(Paint.Style.FILL);
        cv.drawCircle((pu.b[0]+pu.b[2])/2f,(pu.b[1]+pu.b[3])/2f,4f/zoom,p);} }
    p.setAlpha(255);
    if(active)postInvalidateDelayed(33); }
  /** Teacher pointer: small sharp black arrow, thin purple outline (screen
   *  space, 18x24), click ring 380ms scale .45->1.5 fade. */
  void drawPointer(Canvas cv){
    if(!pointerVisible||pointerSx<0)return;
    long age=System.currentTimeMillis()-pointerClickAt;
    if(age<380){float t=age/380f;
      p.setStyle(Paint.Style.STROKE);p.setColor(0xFF9B7BE1);
      p.setAlpha(Math.round(255*(1-t)));p.setStrokeWidth(2f);p.setPathEffect(null);
      cv.drawCircle(pointerSx,pointerSy,10f*(0.45f+1.05f*t),p);p.setAlpha(255);
      postInvalidateDelayed(16);}
    Path arrow=new Path();
    arrow.moveTo(pointerSx,pointerSy);
    arrow.lineTo(pointerSx+17,pointerSy+7);
    arrow.lineTo(pointerSx+10.5f,pointerSy+10);
    arrow.lineTo(pointerSx+14,pointerSy+19);
    arrow.lineTo(pointerSx+10.5f,pointerSy+20.5f);
    arrow.lineTo(pointerSx+7.5f,pointerSy+12.5f);
    arrow.lineTo(pointerSx,pointerSy+16);
    arrow.close();
    p.setStyle(Paint.Style.FILL);p.setColor(0xFF111111);p.setAlpha(255);
    p.setPathEffect(null);cv.drawPath(arrow,p);
    p.setStyle(Paint.Style.STROKE);p.setColor(0xFF9B7BE1);p.setStrokeWidth(1.5f);
    p.setStrokeJoin(Paint.Join.ROUND);cv.drawPath(arrow,p); }
  /** Partial draft rendering: freedraw/line/arrow by arc length, shapes by
   *  perimeter, text grapheme-by-grapheme with caret. */
  void drawDraft(Canvas cv){
    Model.El e=draftEl;float f=draftFraction;
    p.setPathEffect(null);p.setStrokeCap(Paint.Cap.ROUND);p.setStrokeJoin(Paint.Join.ROUND);
    if(e.isPointType()&&e.points.size()>1){
      List<float[]> part=partialPoints(e.points,f);
      if(part.size()>1){p.setStyle(Paint.Style.STROKE);
        p.setColor(darkColor(e.stroke));p.setAlpha(255);
        p.setStrokeWidth(e.type==Model.Type.FREEDRAW?Math.max(1f,e.strokeWidth/2f)
          :Math.max(2f/zoom,e.strokeWidth));
        cv.drawPath(smoothPath(part),p);
        if(e.type==Model.Type.ARROW&&f>=0.99f){
          float[] a=part.get(part.size()-2),b=part.get(part.size()-1);
          double ang=Math.atan2(b[1]-a[1],b[0]-a[0]);
          for(int sg=-1;sg<=1;sg+=2)cv.drawLine(b[0],b[1],
            b[0]-(float)(14*Math.cos(ang+sg*0.45)),
            b[1]-(float)(14*Math.sin(ang+sg*0.45)),p);} }
      if(e.text!=null&&!e.text.isEmpty()&&f>0.6f)drawDraftText(cv,e,f);
      return; }
    float l=Math.min(e.x,e.x+e.w),t=Math.min(e.y,e.y+e.h);
    float r=Math.max(e.x,e.x+e.w),b=Math.max(e.y,e.y+e.h);
    if(e.fill!=0&&e.type!=Model.Type.TEXT){p.setStyle(Paint.Style.FILL);
      p.setColor(darkColor(e.fill));p.setAlpha(Math.round(140*f));
      shape(cv,e,true);p.setAlpha(255);}
    if(e.type!=Model.Type.TEXT){
      List<float[]> outline=outlinePoints(e,l,t,r,b);
      List<float[]> part=partialPointsClosed(outline,f);
      if(part.size()>1){p.setStyle(Paint.Style.STROKE);
        p.setColor(darkColor(e.stroke));p.setAlpha(209); // .82 draft opacity
        p.setStrokeWidth(Math.max(2f/zoom,e.strokeWidth));
        Path path=new Path();path.moveTo(part.get(0)[0],part.get(0)[1]);
        for(float[] q:part)path.lineTo(q[0],q[1]);
        if(f>=0.99f)path.close();
        cv.drawPath(path,p);p.setAlpha(255);} }
    if(e.text!=null&&!e.text.isEmpty())drawDraftText(cv,e,f); }
  void drawDraftText(Canvas cv,Model.El e,float f){
    String full=e.text;
    int chars=(int)Math.round(full.codePointCount(0,full.length())*f);
    int end=chars<=0?0:full.offsetByCodePoints(0,Math.min(chars,
      full.codePointCount(0,full.length())));
    String shown=full.substring(0,end);
    p.setStyle(Paint.Style.FILL);p.setColor(darkColor(e.stroke));p.setAlpha(255);
    p.setTextSize(e.fontSize);
    boolean centred=e.type!=Model.Type.TEXT;
    p.setTextAlign(centred?Paint.Align.CENTER:Paint.Align.LEFT);
    String[] lines=shown.split("\n",-1);
    float x=centred?e.x+e.w/2f:e.x;
    float firstY=centred?e.y+e.h/2f-((lines.length-1)*e.fontSize*1.25f)/2f+e.fontSize*0.36f
      :e.y+e.fontSize;
    for(int i=0;i<lines.length;i++)
      cv.drawText(lines[i],x,firstY+i*e.fontSize*1.25f,p);
    if(f<1f){ // caret after the last typed grapheme
      String last=lines[lines.length-1];
      float tw=p.measureText(last);
      float cx=centred?x+tw/2f:x+tw;
      float cy=firstY+(lines.length-1)*e.fontSize*1.25f;
      p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(2f/zoom);
      cv.drawLine(cx+2f/zoom,cy-e.fontSize*0.8f,cx+2f/zoom,cy+e.fontSize*0.2f,p);}
    p.setTextAlign(Paint.Align.LEFT); }
  static List<float[]> partialPoints(List<float[]> pts,float f){
    List<float[]> out=new ArrayList<>();
    if(pts.isEmpty())return out;
    float total=0;for(int i=1;i<pts.size();i++)
      total+=Math.hypot(pts.get(i)[0]-pts.get(i-1)[0],pts.get(i)[1]-pts.get(i-1)[1]);
    float want=total*Math.max(0f,Math.min(1f,f)),acc=0;
    out.add(pts.get(0));
    for(int i=1;i<pts.size();i++){
      float seg=(float)Math.hypot(pts.get(i)[0]-pts.get(i-1)[0],
        pts.get(i)[1]-pts.get(i-1)[1]);
      if(acc+seg<=want){out.add(pts.get(i));acc+=seg;}
      else{if(seg>0){float k=(want-acc)/seg;
        out.add(new float[]{pts.get(i-1)[0]+(pts.get(i)[0]-pts.get(i-1)[0])*k,
          pts.get(i-1)[1]+(pts.get(i)[1]-pts.get(i-1)[1])*k});}
        break;} }
    return out; }
  static List<float[]> partialPointsClosed(List<float[]> pts,float f){
    if(pts.size()<2)return pts;
    List<float[]> loop=new ArrayList<>(pts);loop.add(pts.get(0));
    return partialPoints(loop,f); }

  /** Selection box + 8 resize handles + rotate handle (Excalidraw styling). */
  void drawSelection(Canvas cv){
    float[] b=selectionBoundsForHandles(); if(b==null)return;
    boolean single=selection.size()==1;
    Model.El e=single?selection.get(0):null;
    boolean lineLike=single&&(e.type==Model.Type.LINE||e.type==Model.Type.ARROW);
    cv.save();
    if(single&&e.angle!=0){float[] c=e.center();cv.rotate(e.angle,c[0],c[1]);}
    p.setStyle(Paint.Style.STROKE);p.setColor(dark?0xFFB4B0FF:ACCENT);p.setAlpha(255);p.setStrokeWidth(1f/zoom);
    p.setPathEffect(selection.size()>1?new DashPathEffect(new float[]{2f/zoom,2f/zoom},0):null);
    cv.drawRect(b[0],b[1],b[2],b[3],p);p.setPathEffect(null);
    float cx=(b[0]+b[2])/2f,ry=b[1]-16f/zoom; // official: gap 16, no stem
    drawHandleCircle(cv,cx,ry);
    if(lineLike&&e.points.size()>=2){
      // Endpoint handles: drag to re-bind / unbind the arrow.
      cv.restore();
      for(float[] q:new float[][]{e.points.get(0),e.points.get(e.points.size()-1)}){
        float[] v=visualPoint(e,q);drawHandleCircle(cv,v[0],v[1]);}
      return;
    }
    float hs=8f/zoom; // official handle 8px
    for(float[] q:handlePositions(b)){
      p.setStyle(Paint.Style.FILL);p.setColor(dark?0xFF232329:0xFFFFFFFF);p.setAlpha(255);
      cv.drawRoundRect(q[0]-hs/2,q[1]-hs/2,q[0]+hs/2,q[1]+hs/2,2f/zoom,2f/zoom,p);
      p.setStyle(Paint.Style.STROKE);p.setColor(ACCENT);p.setStrokeWidth(1.5f/zoom);
      cv.drawRoundRect(q[0]-hs/2,q[1]-hs/2,q[0]+hs/2,q[1]+hs/2,2f/zoom,2f/zoom,p);}
    cv.restore();
  }
  void drawHandleCircle(Canvas cv,float x,float y){
    float r=4f/zoom; // official rotation/point handle 8-10px diameter
    p.setStyle(Paint.Style.FILL);p.setColor(dark?0xFF232329:0xFFFFFFFF);p.setAlpha(255);
    cv.drawCircle(x,y,r,p);
    p.setStyle(Paint.Style.STROKE);p.setColor(ACCENT);p.setStrokeWidth(1.5f/zoom);
    cv.drawCircle(x,y,r,p);}
  /** Bounds the handles sit on: padded element bounds (single) or union (multi). */
  float[] selectionBoundsForHandles(){
    if(selection.isEmpty())return null;
    if(selection.size()==1){float[] b=selection.get(0).bounds();
      return new float[]{b[0]-4f/zoom,b[1]-4f/zoom,b[2]+4f/zoom,b[3]+4f/zoom};} // padding 4/zoom
    float[] b=Model.selectionBounds(selection);
    return new float[]{b[0]-4f/zoom,b[1]-4f/zoom,b[2]+4f/zoom,b[3]+4f/zoom}; }
  static float[][] handlePositions(float[] b){
    float cx=(b[0]+b[2])/2f,cy=(b[1]+b[3])/2f;
    return new float[][]{{b[0],b[1]},{cx,b[1]},{b[2],b[1]},{b[2],cy},
      {b[2],b[3]},{cx,b[3]},{b[0],b[3]},{b[0],cy}}; } // NW N NE E SE S SW W
  static final Model.Handle[] HANDLE_ORDER={Model.Handle.NW,Model.Handle.N,Model.Handle.NE,
    Model.Handle.E,Model.Handle.SE,Model.Handle.S,Model.Handle.SW,Model.Handle.W};
  /** Stored point -> visual point (rotation about the element centre). */
  float[] visualPoint(Model.El e,float[] q){
    if(e.angle==0)return q;float[] c=e.center();
    return Model.rotatePoint(q[0],q[1],c[0],c[1],e.angle); }
  /** Handle under a world point, or null. Sets endpointIndex for line ends. */
  Model.Handle hitHandle(float x,float y){
    endpointIndex=-1;
    if(selection.isEmpty()||viewMode)return null;
    float tol=16f/zoom;
    boolean single=selection.size()==1;
    Model.El e=single?selection.get(0):null;
    float[] b=selectionBoundsForHandles();
    float cx=(b[0]+b[2])/2f;
    float[] rotate={cx,b[1]-16f/zoom};
    if(single&&e.angle!=0){float[] c=e.center();rotate=Model.rotatePoint(rotate[0],rotate[1],c[0],c[1],e.angle);}
    if(Math.hypot(x-rotate[0],y-rotate[1])<=tol)return Model.Handle.ROTATE;
    if(single&&(e.type==Model.Type.LINE||e.type==Model.Type.ARROW)&&e.points.size()>=2){
      float[] s=visualPoint(e,e.points.get(0)),en=visualPoint(e,e.points.get(e.points.size()-1));
      if(Math.hypot(x-s[0],y-s[1])<=tol){endpointIndex=0;return Model.Handle.NW;}
      if(Math.hypot(x-en[0],y-en[1])<=tol){endpointIndex=e.points.size()-1;return Model.Handle.SE;}
      return null; }
    float[][] pos=handlePositions(b);
    for(int i=0;i<pos.length;i++){float[] q=pos[i];
      if(single&&e.angle!=0){float[] c=e.center();q=Model.rotatePoint(q[0],q[1],c[0],c[1],e.angle);}
      if(Math.abs(x-q[0])<=tol&&Math.abs(y-q[1])<=tol)return HANDLE_ORDER[i];}
    return null; }

  /** Welcome Open/Help hit rects in screen coords {open,help}, each {l,t,r,b}. */
  float[][] welcomeRowRects(float w,float h){
    float u=w/390f,ru=Math.min(u,h/620f),cy=h*0.38f;
    // Same wordmark measure as drawWelcome, to place rows identically.
    wp.setTypeface(Typeface.create(Typeface.SANS_SERIF,Typeface.BOLD));
    wp.setLetterSpacing(0.015f);wp.setTextSize(100f);
    float ts=Math.min(100f*(w*0.62f)/wp.measureText("EXCALIDRAW"),h*0.062f);
    float subY=cy+ts*1.75f;
    float rowX=w*0.18f,openY=Math.max(h*0.524f,subY+34f*ru),helpY=openY+50f*ru;
    float rowH=Math.max(44f*ru,36f),rowW=170f*ru;
    return new float[][]{
      {rowX-10f*ru,openY-rowH*0.72f,rowX+rowW,openY+rowH*0.28f},
      {rowX-10f*ru,helpY-rowH*0.72f,rowX+rowW,helpY+rowH*0.28f}}; }
  boolean welcomeTap(float sx,float sy){
    if(!els.isEmpty()||current!=null||getWidth()==0)return false;
    float[][] rows=welcomeRowRects(getWidth(),getHeight());
    if(sx>=rows[0][0]&&sx<=rows[0][2]&&sy>=rows[0][1]&&sy<=rows[0][3]){
      if(onWelcomeOpen!=null)onWelcomeOpen.run();return true;}
    if(sx>=rows[1][0]&&sx<=rows[1][2]&&sy>=rows[1][1]&&sy<=rows[1][3]){
      if(onWelcomeHelp!=null)onWelcomeHelp.run();return true;}
    return false; }

  void drawWelcome(Canvas cv){
    float w=cv.getWidth(),h=cv.getHeight(); if(w<=0||h<=0)return;
    float u=w/390f;                       // design unit of the reference
    float ru=Math.min(u,h/620f);          // row unit: stops rows ballooning in landscape
    float cy=h*0.38f;                     // vertical centre of the wordmark
    int navy=dark?0xFFE2DFFF:0xFF190064; // official --color-logo-text
    int muted=dark?0xFF9A9AA5:0xFF8A8A93;
    // --- wordmark: measure at a probe size, scale to exactly ~62% width ---
    String word="EXCALIDRAW";
    wp.setStyle(Paint.Style.FILL);wp.setColor(navy);wp.setAlpha(255);
    wp.setTypeface(Typeface.create(Typeface.SANS_SERIF,Typeface.BOLD));
    wp.setLetterSpacing(0.015f);wp.setTextAlign(Paint.Align.LEFT);
    wp.setTextSize(100f);
    float ts=100f*(w*0.62f)/wp.measureText(word);
    ts=Math.min(ts,h*0.062f);             // landscape guard; portrait unaffected
    wp.setTextSize(ts);
    float wordW=wp.measureText(word);
    float mark=ts*1.05f,gap=ts*0.22f;     // pencil-mark box + gap before word
    float left=(w-(mark+gap+wordW))/2f;   // whole lockup centred
    float baseline=cy+ts*0.36f;
    drawPencilMark(cv,left+mark/2f,cy,mark);
    wp.setColor(navy);wp.setAlpha(255); // pencil mark leaves paint at bg colour (wordmark was invisible on phone)
    // Hand-lettered feel: each glyph gets a tiny fixed tilt / baseline shift.
    // Advances are rescaled so the word still spans exactly wordW.
    float[] adv=new float[word.length()];float advSum=0;
    for(int i=0;i<word.length();i++){adv[i]=wp.measureText(word,i,i+1);advSum+=adv[i];}
    float advScale=advSum>0?wordW/advSum:1f;
    float[] tilt={-1.2f,0.8f,-0.6f,1.0f,-0.8f,0.5f,-1.0f,0.7f,-0.5f,1.1f};
    float[] lift={0f,-0.020f,0.015f,-0.010f,0.020f,-0.015f,0.010f,-0.020f,0.015f,-0.005f};
    wp.setStyle(Paint.Style.FILL_AND_STROKE);wp.setStrokeWidth(ts*0.015f);
    wp.setStrokeJoin(Paint.Join.ROUND);   // chunky, rounded lettering
    float x=left+mark+gap;
    for(int i=0;i<word.length();i++){
      cv.save();cv.translate(x,baseline+lift[i]*ts);cv.rotate(tilt[i]);
      cv.scale(1f,1.25f); // tall, chunky cap height like the reference
      cv.drawText(word,i,i+1,0,0,wp);cv.restore();
      x+=adv[i]*advScale;
    }
    wp.setStyle(Paint.Style.FILL);wp.setStrokeWidth(0);
    // --- subtitle: grey handwriting, centred under the lockup ---
    wp.setTypeface(Typeface.create("cursive",Typeface.NORMAL));
    wp.setLetterSpacing(0f);wp.setTextAlign(Paint.Align.CENTER);
    wp.setColor(dark?0xFF8E8E99:0xFF9A9AA5);wp.setTextSize(ts*0.62f);
    float subY=cy+ts*1.75f;
    cv.drawText("Study Lab board",w/2f,subY,wp);
    // --- Open / Help rows: muted, left-aligned at x~18% ---
    wp.setTypeface(Typeface.DEFAULT);wp.setTextAlign(Paint.Align.LEFT);
    wp.setColor(muted);wp.setTextSize(16f*ru);
    float rowX=w*0.18f,icon=18f*ru;
    float openY=Math.max(h*0.524f,subY+34f*ru);
    float helpY=openY+50f*ru;
    drawFolderIcon(cv,rowX,openY-icon*0.82f,icon,muted);
    cv.drawText("Open",rowX+28f*ru,openY,wp);
    drawHelpIcon(cv,rowX,helpY-icon*0.82f,icon,muted);
    cv.drawText("Help",rowX+28f*ru,helpY,wp);
    wp.setLetterSpacing(0f);wp.setTextAlign(Paint.Align.LEFT);
  }
  /** Purple Excalidraw pencil mark: a diagonal pencil crossing a broken X. */
  void drawPencilMark(Canvas cv,float cx,float cy,float s){
    float k=s/2f; // half-size; geometry below is in -1..1 units
    wp.setStyle(Paint.Style.FILL);wp.setAlpha(255);
    // Back stroke of the X (NW leaf + SE segment), lighter purple.
    wp.setColor(0xFF8B89E8);
    Path leaf=new Path();
    leaf.moveTo(cx-0.92f*k,cy-0.92f*k);
    leaf.quadTo(cx-0.30f*k,cy-0.88f*k,cx-0.34f*k,cy-0.30f*k);
    leaf.quadTo(cx-0.36f*k,cy-0.10f*k,cx-0.52f*k,cy-0.16f*k);
    leaf.quadTo(cx-0.86f*k,cy-0.34f*k,cx-0.92f*k,cy-0.92f*k);
    leaf.close();cv.drawPath(leaf,wp);
    cv.save();cv.translate(cx,cy);cv.rotate(45f); // SE segment of the X
    cv.drawRoundRect(0.22f*k,-0.27f*k,0.88f*k,0.27f*k,0.10f*k,0.10f*k,wp);
    cv.restore();
    // Pencil on top, axis SW->NE, tip at NE with the white dot.
    cv.save();cv.translate(cx,cy);cv.rotate(-45f);
    wp.setColor(0xFF6965DB);
    Path pencil=new Path();
    pencil.moveTo(-0.94f*k,-0.30f*k);
    pencil.lineTo(0.42f*k,-0.30f*k);
    pencil.lineTo(0.98f*k,0f);            // pointed tip
    pencil.lineTo(0.42f*k,0.30f*k);
    pencil.lineTo(-0.94f*k,0.30f*k);
    pencil.quadTo(-1.06f*k,0f,-0.94f*k,-0.30f*k); // rounded butt end
    pencil.close();cv.drawPath(pencil,wp);
    wp.setColor(0xFF8B89E8);              // light facet along the body
    Path facet=new Path();
    facet.moveTo(-0.94f*k,-0.30f*k);facet.lineTo(0.42f*k,-0.30f*k);
    facet.lineTo(0.62f*k,-0.10f*k);facet.lineTo(-0.94f*k,-0.06f*k);
    facet.close();cv.drawPath(facet,wp);
    wp.setColor(dark?0xFF121212:0xFFFBFBFC); // punched dot near the tip
    cv.drawCircle(0.52f*k,0f,0.11f*k,wp);
    cv.restore();
  }
  void drawFolderIcon(Canvas cv,float x,float y,float s,int color){
    wp.setStyle(Paint.Style.STROKE);wp.setColor(color);wp.setAlpha(255);
    wp.setStrokeWidth(Math.max(1.2f,s*0.085f));
    wp.setStrokeCap(Paint.Cap.ROUND);wp.setStrokeJoin(Paint.Join.ROUND);
    Path f=new Path(); // folder: tab on top-left, body below
    f.moveTo(x,y+s*0.22f);
    f.lineTo(x+s*0.34f,y+s*0.22f);
    f.lineTo(x+s*0.46f,y+s*0.38f);
    f.lineTo(x+s*0.96f,y+s*0.38f);
    f.quadTo(x+s,y+s*0.38f,x+s,y+s*0.46f);
    f.lineTo(x+s,y+s*0.84f);
    f.quadTo(x+s,y+s*0.94f,x+s*0.90f,y+s*0.94f);
    f.lineTo(x+s*0.10f,y+s*0.94f);
    f.quadTo(x,y+s*0.94f,x,y+s*0.84f);
    f.close();cv.drawPath(f,wp);
    wp.setStyle(Paint.Style.FILL);
  }
  void drawHelpIcon(Canvas cv,float x,float y,float s,int color){
    wp.setStyle(Paint.Style.STROKE);wp.setColor(color);wp.setAlpha(255);
    wp.setStrokeWidth(Math.max(1.2f,s*0.085f));
    wp.setStrokeCap(Paint.Cap.ROUND);wp.setStrokeJoin(Paint.Join.ROUND);
    cv.drawCircle(x+s/2f,y+s/2f,s*0.44f,wp);
    float oldSize=wp.getTextSize();
    wp.setStyle(Paint.Style.FILL);wp.setTextAlign(Paint.Align.CENTER);
    wp.setTypeface(Typeface.DEFAULT);wp.setTextSize(s*0.62f);
    cv.drawText("?",x+s/2f,y+s*0.72f,wp);
    wp.setTextSize(oldSize);wp.setTextAlign(Paint.Align.LEFT);
  }

  /** Dark theme: official invert(93%) hue-rotate(180) approximated per colour. */
  int darkColor(int col){ if(!dark||col==0)return col;
    float[] hsv=new float[3];Color.colorToHSV(col,hsv);
    hsv[0]=(hsv[0]+180f)%360f; hsv[2]=0.93f-0.86f*hsv[2];
    return (col&0xFF000000)| (Color.HSVToColor(hsv)&0x00FFFFFF); }
  void drawFill(Canvas cv,Model.El e){
    int alpha=p.getAlpha();
    if("solid".equals(e.fillStyle)){p.setStyle(Paint.Style.FILL);p.setColor(darkColor(e.fill));p.setAlpha(alpha);shape(cv,e,true);return;}
    // hachure / cross-hatch: clipped diagonal lines, gap=sw*4, weight=sw/2
    cv.save(); Path clip=new Path();
    float l=Math.min(e.x,e.x+e.w),t=Math.min(e.y,e.y+e.h),r=Math.max(e.x,e.x+e.w),b=Math.max(e.y,e.y+e.h);
    if(e.type==Model.Type.ELLIPSE)clip.addOval(l,t,r,b,Path.Direction.CW);
    else if(e.type==Model.Type.DIAMOND){clip.moveTo((l+r)/2,t);clip.lineTo(r,(t+b)/2);clip.lineTo((l+r)/2,b);clip.lineTo(l,(t+b)/2);clip.close();}
    else clip.addRect(l,t,r,b,Path.Direction.CW);
    cv.clipPath(clip);
    p.setStyle(Paint.Style.STROKE);p.setColor(darkColor(e.fill));p.setAlpha(alpha);
    p.setStrokeWidth(Math.max(0.5f,e.strokeWidth/2f));p.setPathEffect(null);
    float gap=Math.max(4f,e.strokeWidth*4f);
    for(float d=-((b-t)+(r-l));d<(r-l)+(b-t);d+=gap)cv.drawLine(l+d,b,l+d+(b-t),t,p);
    if("cross-hatch".equals(e.fillStyle))
      for(float d=-((b-t)+(r-l));d<(r-l)+(b-t);d+=gap)cv.drawLine(l+d,t,l+d+(b-t),b,p);
    cv.restore(); }
  /** Pencil rendering per type: width/alpha from Model.PENCILS plus
   *  texture (soft/shading blur, charcoal/crayon speckle, marker flat). */
  void drawPencil(Canvas cv,Model.El e){
    if(e.points.size()<2)return;
    String type=e.pencil==null?"graphite":e.pencil;
    int baseAlpha=p.getAlpha();
    float w=Math.max(0.6f,e.strokeWidth/2f*Model.pencilWidthMul(type));
    p.setStrokeWidth(w);
    p.setAlpha(Math.round(baseAlpha*Model.pencilAlphaMul(type)));
    Path path=smoothPath(e.points);
    if(type.equals("soft")||type.equals("shading"))
      p.setMaskFilter(new android.graphics.BlurMaskFilter(
          Math.max(1f,w*0.45f),android.graphics.BlurMaskFilter.Blur.NORMAL));
    cv.drawPath(path,p);
    p.setMaskFilter(null);
    if(type.equals("charcoal")||type.equals("crayon")){
      // deterministic speckle along the stroke (seeded, stable redraw)
      java.util.Random rnd=new java.util.Random(Model.seedOf(e));
      p.setStyle(Paint.Style.FILL);
      int step=type.equals("charcoal")?2:3;
      for(int i=0;i<e.points.size();i+=step){
        float[] q=e.points.get(i);
        for(int k=0;k<5;k++){
          float dx=(rnd.nextFloat()-0.5f)*w*1.7f, dy=(rnd.nextFloat()-0.5f)*w*1.7f;
          p.setAlpha(Math.round(baseAlpha*(0.25f+rnd.nextFloat()*0.5f)));
          cv.drawCircle(q[0]+dx,q[1]+dy,Math.max(0.5f,w*0.14f*rnd.nextFloat()),p);
        }
      }
      p.setStyle(Paint.Style.STROKE);
    }
    p.setAlpha(baseAlpha);
  }
  void drawEl(Canvas cv,Model.El e){
    p.setAlpha(Math.round(255*Math.max(0,Math.min(100,e.opacity))/100f));
    p.setLetterSpacing(0f);p.setTypeface(Typeface.DEFAULT);
    String ss=e.dashed?"dashed":e.strokeStyle;
    p.setPathEffect("dashed".equals(ss)?new DashPathEffect(new float[]{8,8+e.strokeWidth},0)
      :"dotted".equals(ss)?new DashPathEffect(new float[]{1.5f,6+e.strokeWidth},0):null);
    cv.save();
    float[] c=e.center();
    if(e.angle!=0)cv.rotate(e.angle,c[0],c[1]);
    // Flip mirrors shape/image geometry; text labels stay readable.
    if((e.flipX||e.flipY)&&e.type!=Model.Type.TEXT)cv.scale(e.flipX?-1f:1f,e.flipY?-1f:1f,c[0],c[1]);
    if(e.fill!=0&&(e.type==Model.Type.RECT||e.type==Model.Type.ELLIPSE||e.type==Model.Type.DIAMOND||e.type==Model.Type.STICKY||e.type==Model.Type.TRIANGLE)){
      drawFill(cv,e);}
    p.setStyle(Paint.Style.STROKE);p.setColor(darkColor(e.stroke));
    p.setStrokeWidth(e.strokeWidth+("solid".equals(ss)?0:0.5f));p.setStrokeCap(Paint.Cap.ROUND);p.setStrokeJoin(Paint.Join.ROUND);
    switch(e.type){
      case FREEDRAW: {
        drawPencil(cv,e);
        break;}
      case LINE: case ARROW: {
        if(e.points.size()>1){
          drawRough(cv,e.points,false,Model.seedOf(e),Model.roughAmp(e));
          if(e.type==Model.Type.ARROW){float[] a=e.points.get(e.points.size()-2),b=e.points.get(e.points.size()-1);
            double ang=Math.atan2(b[1]-a[1],b[0]-a[0]);
            for(int s=-1;s<=1;s+=2){
              List<float[]> wing=Arrays.asList(b,new float[]{
                b[0]-(float)(14*Math.cos(ang+s*0.45)),b[1]-(float)(14*Math.sin(ang+s*0.45))});
              drawRough(cv,wing,false,Model.seedOf(e)+s*131L,Model.roughAmp(e)*0.7f);}}}
        break;}
      case IMAGE: {Bitmap bmp=images.get(e.id); if(bmp!=null)cv.drawBitmap(bmp,null,new RectF(e.x,e.y,e.x+e.w,e.y+e.h),p);
        else{shape(cv,e,false);drawLabel(cv,e);} break;}
      case TEXT: {
        if(!e.containerId.isEmpty()){drawBoundLabel(cv,e);break;}
        p.setStyle(Paint.Style.FILL);p.setColor(darkColor(e.stroke));p.setTextSize(e.fontSize);p.setTextAlign("center".equals(e.textAlign)?Paint.Align.CENTER:"right".equals(e.textAlign)?Paint.Align.RIGHT:Paint.Align.LEFT);
        String[] lines=e.text.split("\n");for(int i=0;i<lines.length;i++)cv.drawText(lines[i],"center".equals(e.textAlign)?e.x+e.w/2:"right".equals(e.textAlign)?e.x+e.w:e.x,e.y+e.fontSize+i*e.fontSize*1.25f,p);break;}
      default: shape(cv,e,false);
        if(e.labelId.isEmpty()){ // bound label element draws itself
          if(e.flipX||e.flipY){cv.save();cv.scale(e.flipX?-1f:1f,e.flipY?-1f:1f,c[0],c[1]);
            drawLabel(cv,e);cv.restore();}
          else drawLabel(cv,e);}
    }
    p.setPathEffect(null);
    cv.restore();
  }
  /** Bound label: centred inside its container, counter-flipped so it reads. */
  void drawBoundLabel(Canvas cv,Model.El label){
    Model.El container=Model.byId(els,label.containerId);
    float[] b=container!=null?container.bounds():label.bounds();
    float cx=(b[0]+b[2])/2f,cy=(b[1]+b[3])/2f;
    p.setStyle(Paint.Style.FILL);
    p.setColor(darkColor(label.stroke));
    p.setTextSize(label.fontSize);p.setTextAlign(Paint.Align.CENTER);
    String[] lines=label.text.split("\n");
    float firstBaseline=cy-((lines.length-1)*label.fontSize*1.25f)/2f+label.fontSize*0.36f;
    for(int i=0;i<lines.length;i++)cv.drawText(lines[i],cx,firstBaseline+i*label.fontSize*1.25f,p);
    p.setTextAlign(Paint.Align.LEFT); }
  void shape(Canvas cv,Model.El e,boolean fill){
    float l=Math.min(e.x,e.x+e.w),t=Math.min(e.y,e.y+e.h),r=Math.max(e.x,e.x+e.w),b=Math.max(e.y,e.y+e.h);
    // Strokes of rect/ellipse/diamond/triangle get Excalidraw-style
    // roughness; the fill underneath (and sticky/frame) keeps exact geometry.
    if(!fill&&(e.type==Model.Type.RECT||e.type==Model.Type.ELLIPSE||e.type==Model.Type.DIAMOND||e.type==Model.Type.TRIANGLE)){
      drawRough(cv,outlinePoints(e,l,t,r,b),true,Model.seedOf(e),Model.roughAmp(e));return;
    }
    switch(e.type){
      case ELLIPSE: cv.drawOval(l,t,r,b,p);break;
      case DIAMOND: {Path path=new Path();path.moveTo((l+r)/2,t);path.lineTo(r,(t+b)/2);path.lineTo((l+r)/2,b);path.lineTo(l,(t+b)/2);path.close();cv.drawPath(path,p);break;}
      case TRIANGLE: {Path path=new Path();path.moveTo((l+r)/2,t);path.lineTo(r,b);path.lineTo(l,b);path.close();cv.drawPath(path,p);break;}
      case STICKY: cv.drawRoundRect(l,t,r,b,6,6,p);break;
      case FRAME: cv.drawRect(l,t,r,b,p);break;
      default: float rad=e.roundness>0?Math.min(32f,0.25f*Math.min(r-l,b-t)):0;cv.drawRoundRect(l,t,r,b,rad,rad,p);
    } }
  /** Perimeter sample points for the rough-stroked shapes. */
  List<float[]> outlinePoints(Model.El e,float l,float t,float r,float b){
    List<float[]> pts=new ArrayList<>();
    switch(e.type){
      case ELLIPSE: {
        float cx=(l+r)/2f,cy=(t+b)/2f,rx=(r-l)/2f,ry=(b-t)/2f;
        int n=Math.max(24,Math.min(64,(int)(Math.PI*(rx+ry)/14f)));
        for(int i=0;i<n;i++){double a=2*Math.PI*i/n;
          pts.add(new float[]{cx+(float)(rx*Math.cos(a)),cy+(float)(ry*Math.sin(a))});}
        break;}
      case DIAMOND:
        pts.add(new float[]{(l+r)/2f,t});pts.add(new float[]{r,(t+b)/2f});
        pts.add(new float[]{(l+r)/2f,b});pts.add(new float[]{l,(t+b)/2f});
        break;
      case TRIANGLE:
        pts.add(new float[]{(l+r)/2f,t});pts.add(new float[]{r,b});pts.add(new float[]{l,b});
        break;
      default: { // RECT with the same 10-unit rounded corners as before
        float rad=e.roundness>0?Math.min(32f,Math.min(0.25f*Math.min(r-l,b-t),Math.min((r-l)/2f,(b-t)/2f))):0;
        float[][] corners={{r-rad,t+rad,-90},{r-rad,b-rad,0},{l+rad,b-rad,90},{l+rad,t+rad,180}};
        for(float[] cn:corners)for(int i=0;i<=3;i++){double a=Math.toRadians(cn[2]+i*30f);
          pts.add(new float[]{cn[0]+(float)(rad*Math.cos(a)),cn[1]+(float)(rad*Math.sin(a))});}
      }
    }
    return pts;
  }
  /**
   * Double stroke like rough.js/Excalidraw: one full-strength jittered pass
   * plus a fainter, slightly wider second pass. Deterministic per element
   * (Model.roughPoints), so shapes never shimmer while panning/zooming.
   * Uses paint p as configured by the caller (colour/width/dash preserved).
   */
  void drawRough(Canvas cv,List<float[]> raw,boolean closed,long seed,float amp){
    if(raw.size()<2)return;
    float baseWidth=p.getStrokeWidth();int baseAlpha=p.getAlpha();
    for(int pass=0;pass<2;pass++){
      List<float[]> pts=Model.roughPoints(raw,closed,seed+pass*4096L,amp*(pass==0?1f:1.7f));
      if(pts.size()<2)continue;
      p.setStrokeWidth(baseWidth*(pass==0?1f:0.72f));
      p.setAlpha(pass==0?baseAlpha:Math.round(baseAlpha*0.45f));
      cv.drawPath(smoothPath(pts,closed),p);
    }
    p.setStrokeWidth(baseWidth);p.setAlpha(baseAlpha);
  }
  /** Smooth open path through points (midpoint quadratics). */
  static Path smoothPath(List<float[]> pts){return smoothPath(pts,false);}
  static Path smoothPath(List<float[]> pts,boolean closed){
    Path path=new Path();int n=pts.size();if(n==0)return path;
    if(n==2&&!closed){path.moveTo(pts.get(0)[0],pts.get(0)[1]);
      path.lineTo(pts.get(1)[0],pts.get(1)[1]);return path;}
    if(closed){
      float[] last=pts.get(n-1),first=pts.get(0);
      path.moveTo((last[0]+first[0])/2f,(last[1]+first[1])/2f);
      for(int i=0;i<n;i++){float[] q=pts.get(i),nx=pts.get((i+1)%n);
        path.quadTo(q[0],q[1],(q[0]+nx[0])/2f,(q[1]+nx[1])/2f);}
      path.close();
    }else{
      path.moveTo(pts.get(0)[0],pts.get(0)[1]);
      for(int i=1;i<n-1;i++){float[] q=pts.get(i),nx=pts.get(i+1);
        path.quadTo(q[0],q[1],(q[0]+nx[0])/2f,(q[1]+nx[1])/2f);}
      path.lineTo(pts.get(n-1)[0],pts.get(n-1)[1]);
    }
    return path;
  }
  void drawLabel(Canvas cv,Model.El e){ if(e.text==null||e.text.isEmpty())return;
    p.setStyle(Paint.Style.FILL);p.setColor(darkColor(e.stroke));p.setTextSize(e.fontSize);p.setTextAlign(Paint.Align.CENTER);
    String[] lines=e.text.split("\n");float cy=e.y+e.h/2-((lines.length-1)*10);
    for(int i=0;i<lines.length;i++)cv.drawText(lines[i],e.x+e.w/2,cy+6+i*21,p);p.setTextAlign(Paint.Align.LEFT); }

  // ---- touch ----------------------------------------------------------------------
  private float[] origMoveBounds=null;
  void captureOrig(){origCopies.clear();for(Model.El e:selection)origCopies.put(e.id,e.copy());
    origBounds=selection.size()==1?selection.get(0).bounds():Model.selectionBounds(selection);
    origMoveBounds=Model.selectionBounds(selection);dragSnapshotTaken=false;}
  void restoreOrig(){for(Model.El e:selection){Model.El o=origCopies.get(e.id);
    if(o!=null)e.restoreGeometryFrom(o);}}
  void ensureDragSnapshot(){if(!dragSnapshotTaken){snapshot();dragSnapshotTaken=true;}}
  void liveSync(){Model.syncLabels(els);Model.updateBindings(els);invalidate();}

  @Override public boolean onTouchEvent(MotionEvent ev){
    float sx=ev.getX(),sy=ev.getY(),x=wx(sx),y=wy(sy);
    if(ev.getPointerCount()==2){ // pinch zoom + pan; cancels any drag in flight
      if(!pinching){pinching=true;
        if(current!=null){current=null;undoStack.poll();} // discard half-drawn element + its snapshot
        if(dragSnapshotTaken)restoreOrig();
        dragSnapshotTaken=false;invalidate();}
      drag=Drag.NONE;guides=null;bindHighlight=null;
      float d=(float)Math.hypot(ev.getX(0)-ev.getX(1),ev.getY(0)-ev.getY(1));
      float mx=(ev.getX(0)+ev.getX(1))/2f,my=(ev.getY(0)+ev.getY(1))/2f;
      if(ev.getActionMasked()==MotionEvent.ACTION_POINTER_DOWN){lastX=d;startX=mx;startY=my;}
      else if(ev.getActionMasked()==MotionEvent.ACTION_MOVE&&lastX>0){
        float nz=Math.max(0.1f,Math.min(30f,zoom*d/lastX)); // official 10%-3000%
        // anchor: world point under previous midpoint stays under new midpoint (zoom+pan)
        camX=mx-(startX-camX)*(nz/zoom); camY=my-(startY-camY)*(nz/zoom);
        zoom=nz;lastX=d;startX=mx;startY=my;invalidate();}
      return true; }
    if(pinching){ // leftover finger after pinch: no jump-draw, no stuck drag
      if(ev.getActionMasked()==MotionEvent.ACTION_UP
          ||ev.getActionMasked()==MotionEvent.ACTION_CANCEL)pinching=false;
      return true; }
    switch(ev.getActionMasked()){
      case MotionEvent.ACTION_DOWN: {
        cancelCameraAnim(); // manual pan/zoom instantly cancels teacher camera
        if(getParent()!=null)getParent().requestDisallowInterceptTouchEvent(true);
        reconcileSelection();
        startX=x;startY=y;lastX=sx;lastY=sy;drag=Drag.NONE;guides=null;bindHighlight=null;
        eraserSnapshotTaken=false;
        if((tool==Tool.SELECT||tool==Tool.HAND)&&welcomeTap(sx,sy))break;
        if(viewMode||tool==Tool.HAND){drag=Drag.PAN;break;}
        // Double-tap: edit bound label / text, or create text on empty board.
        long now=System.currentTimeMillis();
        boolean doubleTap=tool==Tool.SELECT&&now-lastDownAt<350
            &&Math.hypot(sx-lastDownSx,sy-lastDownSy)<48f;
        lastDownAt=now;lastDownSx=sx;lastDownSy=sy;
        if(doubleTap&&textRequest!=null){editAt(x,y);break;}
        if(tool==Tool.SELECT){
          Model.Handle h=hitHandle(x,y);
          if(h!=null){captureOrig();
            if(endpointIndex>=0)drag=Drag.ENDPOINT;
            else{dragHandle=h;drag=h==Model.Handle.ROTATE?Drag.ROTATE:Drag.RESIZE;}
            break;}
          Model.El hitEl=hit(x,y);
          if(hitEl!=null){
            if(!selection.contains(hitEl))setSelection(Collections.singletonList(hitEl));
            else selected=hitEl;
            captureOrig();drag=Drag.MOVE;
          }else{
            drag=lassoMode?Drag.LASSO:Drag.MARQUEE;
            marquee.clear();marquee.add(new float[]{x,y});marquee.add(new float[]{x,y});
            lasso.clear();lasso.add(new float[]{x,y});
          }
          invalidate();break; }
        if(tool==Tool.ERASER){eraseAt(x,y);break;}
        if(tool==Tool.BUCKET){Model.El h=hit(x,y);
          if(h!=null){snapshot();h.fill=fillColor!=0?fillColor:0xFFFFE08A;setSelection(Collections.singletonList(h));changed();}break;}
        if(tool==Tool.LASER){laser.clear();laser.add(new float[]{x,y});laserAt=System.currentTimeMillis();invalidate();break;}
        if(tool==Tool.TEXT){Model.El e=new Model.El(Model.Type.TEXT,x,y,160,28);e.stroke=strokeColor;
          if(textRequest!=null)textRequest.request(e,true);break;}
        snapshot();
        Model.Type t=tool==Tool.PENCIL||tool==Tool.DRAW_TO_SHAPE?Model.Type.FREEDRAW:
          tool==Tool.RECT?Model.Type.RECT:tool==Tool.ELLIPSE?Model.Type.ELLIPSE:
          tool==Tool.DIAMOND?Model.Type.DIAMOND:tool==Tool.ARROW?Model.Type.ARROW:Model.Type.LINE;
        current=new Model.El(t,x,y,0,0);current.stroke=strokeColor;current.fill=fillColor;current.strokeWidth=strokeWidth;
        current.fillStyle=fillStyle;current.strokeStyle=strokeStyle;current.dashed="dashed".equals(strokeStyle);
        current.roughness=roughness;current.roundness=roundness;current.opacity=opacity;current.pencil=pencilType;
        current.fontSize=fontSize;current.fontFamily=fontFamily;current.textAlign=textAlign;
        if(t==Model.Type.FREEDRAW||t==Model.Type.ARROW||t==Model.Type.LINE)current.points.add(new float[]{x,y});
        if(t==Model.Type.ARROW||t==Model.Type.LINE)
          bindHighlight=arrowBinding?Model.bindCandidate(els,current,x,y,24f/zoom):null;
        break; }
      case MotionEvent.ACTION_MOVE: {
        switch(drag){
          case PAN: camX+=sx-lastX;camY+=sy-lastY;lastX=sx;lastY=sy;invalidate();break;
          case MOVE: {
            float dx=x-startX,dy=y-startY;
            if(Math.hypot(dx,dy)*zoom<2f&&!dragSnapshotTaken)break;
            ensureDragSnapshot();restoreOrig();
            guides=null;
            if(snapEnabled&&origMoveBounds!=null){
              float[] s=snapMidpoints
                ?Model.snapDelta(els,selection,origMoveBounds,dx,dy,
                  grid?gridSize:0,8f/zoom,objectSnap)
                :snapEdgesOnly(dx,dy);
              dx=s[0];dy=s[1];
              if(!Float.isNaN(s[2])||!Float.isNaN(s[3]))guides=new float[]{s[2],s[3]}; }
            for(Model.El e:selection)e.move(dx,dy);
            liveSync();break; }
          case RESIZE: {
            float dx=x-startX,dy=y-startY;
            if(Math.hypot(dx,dy)*zoom<2f&&!dragSnapshotTaken)break;
            ensureDragSnapshot();restoreOrig();
            // Drag in the element's own frame when a single rotated element.
            if(selection.size()==1&&selection.get(0).angle!=0){
              float[] d=Model.rotatePoint(dx,dy,0,0,-selection.get(0).angle);dx=d[0];dy=d[1];}
            float[] nb=Model.resizeBounds(origBounds,dragHandle,dx,dy,false);
            for(Model.El e:selection)e.scaleFrom(origBounds,nb);
            liveSync();break; }
          case ROTATE: {
            if(origBounds==null)break;
            float cx=(origBounds[0]+origBounds[2])/2f,cy=(origBounds[1]+origBounds[3])/2f;
            double a0=Math.atan2(startY-cy,startX-cx),a1=Math.atan2(y-cy,x-cx);
            float delta=(float)Math.toDegrees(a1-a0);
            if(Math.abs(delta)<0.5f&&!dragSnapshotTaken)break;
            ensureDragSnapshot();restoreOrig();
            if(angleSnap)delta=Model.snapAngle(delta,4f);
            Model.rotateSelection(selection,cx,cy,delta);
            liveSync();break; }
          case ENDPOINT: {
            if(selected==null||endpointIndex<0||endpointIndex>=selected.points.size())break;
            ensureDragSnapshot();
            float px=x,py=y;
            if(selected.angle!=0){float[] c=selected.center();
              float[] u=Model.rotatePoint(x,y,c[0],c[1],-selected.angle);px=u[0];py=u[1];}
            float[] q=selected.points.get(endpointIndex);q[0]=px;q[1]=py;
            selected.x=selected.points.get(0)[0];selected.y=selected.points.get(0)[1];
            float[] last=selected.points.get(selected.points.size()-1);
            selected.w=last[0]-selected.x;selected.h=last[1]-selected.y;
            bindHighlight=arrowBinding?Model.bindCandidate(els,selected,x,y,24f/zoom):null;
            invalidate();break; }
          case MARQUEE:
            if(marquee.size()==2)marquee.set(1,new float[]{x,y});invalidate();break;
          case LASSO:
            if(lasso.isEmpty()||Math.hypot(x-lasso.get(lasso.size()-1)[0],y-lasso.get(lasso.size()-1)[1])>4f/zoom)
              lasso.add(new float[]{x,y});
            invalidate();break;
          default:
            if(tool==Tool.ERASER)eraseAt(x,y);
            else if(tool==Tool.LASER){laser.add(new float[]{x,y});laserAt=System.currentTimeMillis();invalidate();}
            else if(current!=null){current.w=x-current.x;current.h=y-current.y;
              if(current.type==Model.Type.FREEDRAW)current.points.add(new float[]{x,y});
              if(current.type==Model.Type.ARROW||current.type==Model.Type.LINE){
                if(current.points.size()<2)current.points.add(new float[]{x,y});else current.points.set(1,new float[]{x,y});
                bindHighlight=arrowBinding?Model.bindCandidate(els,current,x,y,24f/zoom):null;}
              invalidate();}
        }
        break; }
      case MotionEvent.ACTION_UP: case MotionEvent.ACTION_CANCEL: {
        boolean cancelled=ev.getActionMasked()==MotionEvent.ACTION_CANCEL;
        if(current!=null){Model.El done=current;current=null;bindHighlight=null;
          if(tool==Tool.DRAW_TO_SHAPE)done=recognise(done);
          if(cancelled||(Math.abs(done.w)<4&&Math.abs(done.h)<4&&done.points.size()<3))undoStack.poll();
          else{els.add(done);
            if(arrowBinding&&(done.type==Model.Type.ARROW||done.type==Model.Type.LINE))
              Model.bindArrow(done,els,24f/zoom);
            setSelection(Collections.singletonList(done));}
          if(!toolLock&&tool!=Tool.SELECT&&tool!=Tool.HAND){
            tool=Tool.SELECT;if(onToolChanged!=null)onToolChanged.run();}
          changed();}
        else switch(drag){
          case MOVE: case RESIZE: case ROTATE:
            guides=null;
            if(cancelled&&dragSnapshotTaken){restoreOrig();changed();}
            else if(dragSnapshotTaken)changed();else invalidate();break;
          case ENDPOINT:
            bindHighlight=null;
            if(selected!=null&&dragSnapshotTaken){
              if(cancelled)restoreOrig();
              else if(arrowBinding)Model.bindArrow(selected,els,24f/zoom);
              changed();}
            endpointIndex=-1;break;
          case MARQUEE: {
            float[] a=marquee.size()==2?marquee.get(0):new float[]{x,y};
            float[] b=marquee.size()==2?marquee.get(1):new float[]{x,y};
            if(Math.abs(b[0]-a[0])*zoom<6&&Math.abs(b[1]-a[1])*zoom<6)clearSelection();
            else{List<Model.El> in=Model.elsInRect(els,a[0],a[1],b[0],b[1]);
              if(boxContain){float l=Math.min(a[0],b[0]),r=Math.max(a[0],b[0]);
                float t=Math.min(a[1],b[1]),bb=Math.max(a[1],b[1]);
                in.removeIf(e->{float[] eb=e.rotatedBounds();
                  return eb[0]<l||eb[2]>r||eb[1]<t||eb[3]>bb;});}
              setSelection(in);}
            marquee.clear();invalidate();break; }
          case LASSO:
            if(lasso.size()<3)clearSelection();
            else setSelection(Model.elsInLasso(els,lasso));
            lasso.clear();invalidate();break;
          default: break;
        }
        drag=Drag.NONE;dragHandle=null;guides=null;bindHighlight=null;
        break; }
    }
    return true;
  }
  /** Edge-only snapping when snap-to-midpoints is off. */
  float[] snapEdgesOnly(float dx,float dy){
    float thr=8f/zoom,bestX=thr+1,bestY=thr+1,adjX=0,adjY=0;
    float gx=Float.NaN,gy=Float.NaN;float[] mb=origMoveBounds;
    float[] mx={mb[0]+dx,mb[2]+dx},my={mb[1]+dy,mb[3]+dy};
    if(grid){for(float v:mx){float g=Math.round(v/gridSize)*gridSize;
        if(Math.abs(g-v)<bestX){bestX=Math.abs(g-v);adjX=g-v;gx=g;}}
      for(float v:my){float g=Math.round(v/gridSize)*gridSize;
        if(Math.abs(g-v)<bestY){bestY=Math.abs(g-v);adjY=g-v;gy=g;}}}
    if(objectSnap)for(Model.El e:els){if(selection.contains(e))continue;
      float[] b=e.rotatedBounds();
      for(float v:mx)for(float o:new float[]{b[0],b[2]})
        if(Math.abs(o-v)<bestX){bestX=Math.abs(o-v);adjX=o-v;gx=o;}
      for(float v:my)for(float o:new float[]{b[1],b[3]})
        if(Math.abs(o-v)<bestY){bestY=Math.abs(o-v);adjY=o-v;gy=o;}}
    if(bestX>thr){adjX=0;gx=Float.NaN;}
    if(bestY>thr){adjY=0;gy=Float.NaN;}
    return new float[]{dx+adjX,dy+adjY,gx,gy}; }
  /** Mouse wheel zooms at the pointer; trackpad input pans instead. */
  @Override public boolean onGenericMotionEvent(MotionEvent ev){
    if(ev.getActionMasked()==MotionEvent.ACTION_SCROLL){
      float v=ev.getAxisValue(MotionEvent.AXIS_VSCROLL);
      float h=ev.getAxisValue(MotionEvent.AXIS_HSCROLL);
      cancelCameraAnim();
      if(trackpadInput){camX-=h*40f;camY-=v*40f;}
      else{float f=v>0?1.1f:1/1.1f;
        float nz=Math.max(0.1f,Math.min(30f,zoom*f));
        camX=ev.getX()-(ev.getX()-camX)*(nz/zoom);
        camY=ev.getY()-(ev.getY()-camY)*(nz/zoom);zoom=nz;}
      invalidate();return true; }
    return super.onGenericMotionEvent(ev); }
  void eraseAt(float x,float y){Model.El h=hit(x,y);if(h==null)return;
    if(!eraserSnapshotTaken){snapshot();eraserSnapshotTaken=true;}
    // Erasing a container takes its bound label with it (not group mates).
    List<Model.El> gone=new ArrayList<>();
    Model.El label=Model.byId(els,h.labelId); if(label!=null)gone.add(label);
    els.remove(h);els.removeAll(gone);
    selection.remove(h);selection.removeAll(gone);reconcileSelection();changed();}
  /** Double-tap editing: bound label if present, else create one; text edits itself. */
  void editAt(float x,float y){
    Model.El h=hit(x,y);
    if(h==null){Model.El e=new Model.El(Model.Type.TEXT,x,y,160,28);e.stroke=strokeColor;
      textRequest.request(e,true);return;}
    setSelection(Collections.singletonList(h));
    if(h.type==Model.Type.TEXT){textRequest.request(h,false);return;}
    Model.El label=Model.byId(els,h.labelId);
    if(label!=null){textRequest.request(label,false);return;}
    if(h.text!=null&&!h.text.isEmpty()){textRequest.request(h,false);return;}
    label=new Model.El(Model.Type.TEXT,h.x,h.y,Math.max(40,h.w-16),28);
    label.stroke=strokeColor;label.fontSize=17f;
    Model.attachLabel(h,label); // host adds it on Done; syncLabels re-links
    textRequest.request(label,true); }
  Model.El recognise(Model.El e){ if(e.points.size()<3)return e;
    float l=1e9f,t=1e9f,r=-1e9f,b=-1e9f;for(float[] q:e.points){l=Math.min(l,q[0]);t=Math.min(t,q[1]);r=Math.max(r,q[0]);b=Math.max(b,q[1]);}
    float w=r-l,h=b-t; float[] first=e.points.get(0),last=e.points.get(e.points.size()-1);
    boolean closed=Math.hypot(first[0]-last[0],first[1]-last[1])<Math.max(w,h)*0.35f;
    if(!closed&&Math.max(w,h)>Math.min(w,h)*3){Model.El a=new Model.El(Model.Type.ARROW,first[0],first[1],last[0]-first[0],last[1]-first[1]);
      a.points.add(first);a.points.add(last);a.stroke=e.stroke;a.strokeWidth=e.strokeWidth;return a;}
    Model.Type type=Math.abs(w-h)<Math.max(w,h)*0.35f?Model.Type.ELLIPSE:Model.Type.RECT;
    Model.El s=new Model.El(type,l,t,w,h);s.stroke=e.stroke;s.fill=e.fill;s.strokeWidth=e.strokeWidth;return s; }
  public Bitmap renderBitmap(int w,int h){Bitmap bmp=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);Canvas cv=new Canvas(bmp);
    float ox=camX,oy=camY,oz=zoom;camX=20;camY=20;zoom=1;draw(cv);camX=ox;camY=oy;zoom=oz;return bmp;}
  public String toSvg(){StringBuilder sb=new StringBuilder("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"1200\" height=\"800\">");
    sb.append("<rect width=\"1200\" height=\"800\" fill=\"").append(dark?"#15171b":"#f7f8fb").append("\"/>");
    for(Model.El e:els){String st=String.format("#%06X",e.stroke&0xFFFFFF),fl=e.fill==0?"none":String.format("#%06X",e.fill&0xFFFFFF);
      float[] b=e.bounds(),c=e.center();
      StringBuilder tr=new StringBuilder();
      if(e.angle!=0)tr.append(String.format(Locale.US,"rotate(%.1f %.0f %.0f) ",e.angle,c[0],c[1]));
      if((e.flipX||e.flipY)&&e.type!=Model.Type.TEXT)
        tr.append(String.format(Locale.US,"translate(%.0f %.0f) scale(%d %d) translate(%.0f %.0f) ",
          c[0],c[1],e.flipX?-1:1,e.flipY?-1:1,-c[0],-c[1]));
      if(tr.length()>0)sb.append("<g transform=\"").append(tr.toString().trim()).append("\">");
      String dash=e.dashed?" stroke-dasharray=\"8 6\"":"";
      switch(e.type){
        case RECT: case STICKY: case FRAME:
          sb.append(String.format(Locale.US,"<rect x=\"%.0f\" y=\"%.0f\" width=\"%.0f\" height=\"%.0f\" rx=\"%d\" fill=\"%s\" stroke=\"%s\" stroke-width=\"%.0f\"%s/>",
            b[0],b[1],b[2]-b[0],b[3]-b[1],e.type==Model.Type.FRAME?0:10,fl,st,e.strokeWidth,dash));break;
        case ELLIPSE: sb.append(String.format(Locale.US,"<ellipse cx=\"%.0f\" cy=\"%.0f\" rx=\"%.0f\" ry=\"%.0f\" fill=\"%s\" stroke=\"%s\" stroke-width=\"%.0f\"%s/>",c[0],c[1],(b[2]-b[0])/2,(b[3]-b[1])/2,fl,st,e.strokeWidth,dash));break;
        case DIAMOND: sb.append(String.format(Locale.US,"<polygon points=\"%.0f,%.0f %.0f,%.0f %.0f,%.0f %.0f,%.0f\" fill=\"%s\" stroke=\"%s\" stroke-width=\"%.0f\"%s/>",
          c[0],b[1],b[2],c[1],c[0],b[3],b[0],c[1],fl,st,e.strokeWidth,dash));break;
        case TRIANGLE: sb.append(String.format(Locale.US,"<polygon points=\"%.0f,%.0f %.0f,%.0f %.0f,%.0f\" fill=\"%s\" stroke=\"%s\" stroke-width=\"%.0f\"%s/>",
          c[0],b[1],b[2],b[3],b[0],b[3],fl,st,e.strokeWidth,dash));break;
        case TEXT:
          if(!e.containerId.isEmpty())
            sb.append(String.format(Locale.US,"<text x=\"%.0f\" y=\"%.0f\" font-size=\"%.0f\" text-anchor=\"middle\" fill=\"%s\">%s</text>",c[0],c[1]+e.fontSize*0.36f,e.fontSize,st,esc(e.text)));
          else
            sb.append(String.format(Locale.US,"<text x=\"%.0f\" y=\"%.0f\" font-size=\"%.0f\" fill=\"%s\">%s</text>",e.x,e.y+e.fontSize,e.fontSize,st,esc(e.text)));
          break;
        case IMAGE: sb.append(String.format(Locale.US,"<rect x=\"%.0f\" y=\"%.0f\" width=\"%.0f\" height=\"%.0f\" fill=\"none\" stroke=\"%s\"/>",b[0],b[1],b[2]-b[0],b[3]-b[1],st));break;
        default: if(e.points.size()>1){sb.append("<polyline fill=\"none\" stroke=\"").append(st).append("\" stroke-width=\"").append(e.strokeWidth).append("\"").append(dash).append(" points=\"");
          for(float[] q:e.points)sb.append(String.format(Locale.US,"%.0f,%.0f ",q[0],q[1]));sb.append("\"/>");
          if(e.type==Model.Type.ARROW){float[] a=e.points.get(e.points.size()-2),bb=e.points.get(e.points.size()-1);
            double ang=Math.atan2(bb[1]-a[1],bb[0]-a[0]);
            for(int s=-1;s<=1;s+=2)sb.append(String.format(Locale.US,
              "<line x1=\"%.0f\" y1=\"%.0f\" x2=\"%.0f\" y2=\"%.0f\" stroke=\"%s\" stroke-width=\"%.0f\"/>",
              bb[0],bb[1],bb[0]-14*Math.cos(ang+s*0.45),bb[1]-14*Math.sin(ang+s*0.45),st,e.strokeWidth));}}
      }
      if(!e.text.isEmpty()&&e.type!=Model.Type.TEXT&&e.labelId.isEmpty())
        sb.append(String.format(Locale.US,"<text x=\"%.0f\" y=\"%.0f\" font-size=\"17\" text-anchor=\"middle\">%s</text>",c[0],c[1]+6,esc(e.text)));
      if(tr.length()>0)sb.append("</g>");
    }
    return sb.append("</svg>").toString(); }
  static String esc(String s){return s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;");}
}
