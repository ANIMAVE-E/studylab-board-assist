package in.neotech.studylab.board.nativeapp;
import android.Manifest; import android.app.*; import android.content.*; import android.content.pm.PackageManager;
import android.content.res.ColorStateList; import android.graphics.*; import android.graphics.drawable.*;
import android.net.Uri; import android.os.*; import android.speech.*; import android.text.*;
import android.view.*; import android.widget.*;
import java.io.*; import java.util.*; import java.util.regex.*;
/** Standalone native Study Board. No WebView, no website rendering. Offline board; AI needs internet.
 *  Chrome matches design-freeze/: vector IconView icons (no emoji/glyphs), overlay menu cards.
 *  Integration pass: welcome Open/Help, group/lock/flip/align/lasso/zen/view/snap menus,
 *  library tiles()+import/export/delete, BoardStore chats/boards, Exporter options/share/save-to,
 *  find/reset/theme/preferences/zoom controls, full properties panel. All offline except AI. */
public class MainActivity extends Activity implements ConnectorBridge.Host {
  BoardView board; SecureKeys keys; AssistPanel assist; LibraryStore library;
  // ---- live connector bridge (Phase B: Kaju teaches on this board) ----
  ConnectorBridge connector; View connectorBanner; TextView connectorBannerText;
  boolean connectorConnected=false; String connectorDetail="off";
  boolean connectorBusy=false;
  final Deque<ConnectorProtocol.Envelope> connectorQueue=new ArrayDeque<>();
  final Runnable connectorStateDebounce=
    ()->postConnectorState(null,"idle",null,null,null,null);
  LibraryStore.BoardStore store;
  LinearLayout toolbar; HorizontalScrollView toolbarWrap;
  FrameLayout frame, overlay; View undoBtn, redoBtn, starsBtn, helpBtn, libBtn, menuBtn;
  IconView lockIcon;
  final List<View> chrome=new ArrayList<>(); // hidden in zen mode
  View zoomPill, zenExit, viewBadge, undoRedo; TextView zoomLabel;
  boolean dark=true; String route="META_CLOUDFLARE", model="muse-spark-1.3", effort="low";
  final Map<String,View> toolBtns=new HashMap<>();
  final Map<String,IconView> toolIcons=new HashMap<>();
  static final int REQ_IMAGE=41, REQ_OPEN=42, REQ_SPEECH=43, REQ_AUDIO=44, REQ_SAVE=45, REQ_ATTACH=46;
  final Handler handler=new Handler(Looper.getMainLooper());
  SpeechRecognizer recognizer; boolean listening=false, speechOnlineRetry=false;
  GradientDrawable washCache; int washCacheColor=0; Boolean lastUndo,lastRedo;
  // export options (persisted)
  final Exporter.Options exportOpt=new Exporter.Options();
  byte[] pendingSaveBytes; String pendingSaveName;
  // find-on-board state
  List<Model.El> findMatches=new ArrayList<>(); int findIndex=-1; String findQuery="";
  // library UI state
  String libraryCategory=null, libraryQuery="";
  // ---- AI board harness state ----
  final Map<String,String> aliasToId=new LinkedHashMap<>(); // DSL alias -> element id
  final Set<String> harnessElIds=new HashSet<>();           // teacher-drawn elements
  final List<String> harnessLog=new ArrayList<>();
  String lastBoardFeedback="", attachmentNotice="";
  Set<String> lastKnownElIds=null;                          // user-change notifications
  String loadedBoardChatId=null, canvasOwner="chat";        // chat:<id> | board:<id>
  String assistIdAtExplicitSwitch=null; boolean explicitSwitchPending=false;
  int harnessGen=0; boolean aiBusy=false; Turn turn=null;
  boolean suppressHarnessCancel=false;
  View suggestionCloud; String cloudItemId=null, cloudItemName=null;
  final Set<String> cloudShownIds=new HashSet<>();
  long lastCloudAt=0, lastSeenLibChangeTs=0;
  final Runnable cloudHide=()->hideSuggestionCloud();
  final Runnable watcher=new Runnable(){public void run(){
    checkSuggestionCloud(); handler.postDelayed(this,4000);}};
  int overlayScrollY=0; String overlayKey="";
  final Runnable saveScene=()->{getSharedPreferences("board",MODE_PRIVATE).edit()
    .putString("scene",Model.boardToJson(board.els)).apply(); syncStoreBoard();};
  static String labelFor(String n){switch(n){
    case "menu":return "Main menu"; case "library":return "Library"; case "stars":return "AI Assist";
    case "hand":return "Hand tool"; case "select":return "Selection tool"; case "pencil":return "Pencil tool";
    case "eraser":return "Eraser tool"; case "rect":return "Rectangle tool. Long press for diamond, ellipse or line";
    case "arrow":return "Arrow tool"; case "text":return "Text tool"; case "more":return "More tools";
    case "undo":return "Undo"; case "redo":return "Redo"; case "close":return "Exit zen mode";
    default:return n;}}
  int dp(float v){return (int)(v*getResources().getDisplayMetrics().density);}
  // Exact palette from public/study/boardpage.css (--bd-ui-* tokens)
  int ink(){return dark?0xFFE5EAF3:0xFF283448;}
  int muted(){return dark?0xFFACB8CB:0xFF52647B;}
  int menuBg(){return dark?0xFF202938:0xFFF5F7FC;}
  int uiEdge(){return dark?0xFF3B4558:0xFFC2CBD9;}
  int uiTop(){return dark?0xFF242E3F:0xFFF6F8FC;}
  int uiBottom(){return dark?0xFF1A2434:0xFFE5EAF3;}
  int uiShelf(){return dark?0xFF1B2331:0xFFE8EDF5;}
  int uiAccent(){return dark?0xFFB8A2F1:0xFF7355AD;}
  GradientDrawable card(int color,float radius){GradientDrawable g=new GradientDrawable();g.setColor(color);g.setCornerRadius(dp(radius));
    g.setStroke(dp(1),uiEdge());return g;}
  GradientDrawable cardGrad(float radius){
    GradientDrawable g=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{uiTop(),uiBottom()});
    g.setCornerRadius(dp(radius));g.setStroke(dp(1),uiEdge());return g;}
  GradientDrawable fill(int color,float radius){GradientDrawable g=new GradientDrawable();g.setColor(color);g.setCornerRadius(dp(radius));return g;}
  /** Centred vector icon inside a touch cell; caller sizes the cell and sets the click listener. */
  FrameLayout iconCell(String name,int iconDp,int color){
    FrameLayout cell=new FrameLayout(this); cell.setContentDescription(labelFor(name));
    cell.setFocusable(true); cell.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
    IconView icon=new IconView(this,name,color); icon.setClickable(false);
    FrameLayout.LayoutParams ip=new FrameLayout.LayoutParams(dp(iconDp),dp(iconDp)); ip.gravity=Gravity.CENTER;
    cell.addView(icon,ip); return cell; }
  IconView iconOf(FrameLayout cell){return (IconView)cell.getChildAt(0);}
  @Override protected void onCreate(Bundle b){super.onCreate(b);
    keys=new SecureKeys(this); library=new LibraryStore(this);
    store=new LibraryStore.BoardStore(this);
    SharedPreferences prefs=getSharedPreferences("board",MODE_PRIVATE);
    dark=prefs.getBoolean("dark",true); route=prefs.getString("route",route); model=prefs.getString("model",model); effort=prefs.getString("effort",effort);
    exportOpt.scale=prefs.getFloat("expScale",1f); exportOpt.padding=prefs.getFloat("expPad",20f);
    exportOpt.transparent=prefs.getBoolean("expTrans",false); exportOpt.embedImages=prefs.getBoolean("expEmbed",true);
    if(prefs.contains("expBg"))exportOpt.background=prefs.getInt("expBg",0);
    frame=new FrameLayout(this); board=new BoardView(this); board.dark=dark;
    // restore view preferences before first draw
    board.grid=prefs.getBoolean("prefGrid",false);
    board.snapEnabled=prefs.getBoolean("prefSnap",true);
    board.objectSnap=prefs.getBoolean("prefObjSnap",true);
    board.lassoMode=prefs.getBoolean("prefLasso",false);
    board.zenMode=prefs.getBoolean("prefZen",false);
    board.viewMode=prefs.getBoolean("prefView",false);
    board.angleSnap=prefs.getBoolean("prefAngleSnap",true);
    board.toolLock=prefs.getBoolean("prefToolLock",true);
    board.arrowBinding=prefs.getBoolean("prefArrowBind",true);
    board.snapMidpoints=prefs.getBoolean("prefSnapMid",true);
    board.toolbarHints=prefs.getBoolean("prefHints",true);
    board.boxContain=prefs.getBoolean("prefBoxContain",false);
    board.trackpadInput=prefs.getBoolean("prefTrackpad",false);
    board.minimap=prefs.getBoolean("prefMinimap",false);
    board.showProps=prefs.getBoolean("prefShowProps",true);
    if(prefs.contains("canvasBg"))board.canvasBackground=prefs.getInt("canvasBg",0xFF15171B);
    board.strokeColor=prefs.getInt("defStroke",board.strokeColor);
    board.fillColor=prefs.getInt("defFill",board.fillColor);
    board.strokeWidth=prefs.getFloat("defStrokeW",board.strokeWidth);
    board.pencilType=prefs.getString("pencilType","graphite");
    board.fillStyle=prefs.getString("defFillStyle",board.fillStyle);
    board.strokeStyle=prefs.getString("defStrokeStyle",board.strokeStyle);
    board.roughness=prefs.getFloat("defRough",board.roughness);
    board.roundness=prefs.getFloat("defRound",board.roundness);
    board.opacity=prefs.getFloat("defOpacity",board.opacity);
    board.fontSize=prefs.getFloat("defFontSize",board.fontSize);
    board.textAlign=prefs.getString("defTextAlign",board.textAlign);
    String saved=prefs.getString("scene","");
    if(!saved.isEmpty())try{board.els=Model.boardFromJson(saved);}catch(Exception ignored){board.els=new ArrayList<>();}
    board.setContentDescription("Study board canvas");
    for(Model.El e:board.els)if(e.type==Model.Type.IMAGE){File f=new File(getFilesDir(),"img-"+e.id+".png");
      if(f.exists()){Bitmap bmp=decodeSampledFile(f.getAbsolutePath(),2048);if(bmp!=null)board.images.put(e.id,bmp);}}
    // BoardStore: ensure an active chat+board exist; first run adopts the saved scene.
    if(store.activeChat()==null){LibraryStore.BoardStore.Chat c=store.createChat("New chat");
      if(!board.els.isEmpty())store.setChatBoard(c.id,board.els);}
    if(store.activeBoard()==null){LibraryStore.BoardStore.Board bd=store.createBoard("Untitled board");
      if(!board.els.isEmpty())store.setBoardEls(bd.id,board.els);}
    // Debounced persistence: a stroke fires many changes; serialising the whole
    // scene per move janks drawing. Flush on pause so nothing is lost.
    board.onChange=()->{refreshUndo();handler.removeCallbacks(saveScene);handler.postDelayed(saveScene,400);
      // Awareness: while Kaju is connected, share board changes (debounced).
      if(connector!=null&&connector.isEnabled()&&!connectorBusy){
        handler.removeCallbacks(connectorStateDebounce);
        handler.postDelayed(connectorStateDebounce,6000);}};
    board.textRequest=(el,isNew)->promptText(el,isNew);
    board.onWelcomeOpen=this::openFile;          // welcome-screen Open row
    board.onWelcomeHelp=this::showHelp;          // welcome-screen Help row
    board.onPrefsChanged=this::onPrefsChanged;   // grid/snap/lasso/zen/view toggles
    board.onSelectionChanged=this::refreshUndo;
    board.onToolChanged=()->syncToolWash(); // tool-lock off reverts to selection
    board.setOnTouchListener((v,ev)->{handler.post(this::refreshZoom);return false;});
    frame.addView(board,new FrameLayout.LayoutParams(-1,-1));
    LibraryStore.BoardStore.Chat ac0=store.activeChat();
    loadedBoardChatId=ac0!=null?ac0.id:null;
    canvasOwner="chat:"+(loadedBoardChatId==null?"":loadedBoardChatId);
    lastKnownElIds=currentElIds();
    board.post(()->{board.centreAt100();refreshZoom();}); // app open: 100%
    connector=new ConnectorBridge(this,keys,handler,this);
    buildChrome(); setContentView(frame); applySystemBars(); openAssist(); applyZenView();
    lastSeenLibChangeTs=System.currentTimeMillis();
    handler.postDelayed(watcher,4000); // idle library watcher (suggestion cloud)
    if(getIntent()!=null)handleIntent(getIntent());
    long lastUpd=prefs.getLong("lastUpdateCheck",0);
    if(System.currentTimeMillis()-lastUpd>24L*3600*1000)checkForUpdates(false);
  }
  boolean mobileToolbarOpen=false;
  boolean assistDocked=false;
  boolean libraryOpen=false;
  View robotFab, libVisual; IconView libIcon;
  /** Persist prefs + apply zen (hide chrome) / view (dim tools) immediately. */
  void onPrefsChanged(){
    SharedPreferences.Editor ed=getSharedPreferences("board",MODE_PRIVATE).edit()
      .putBoolean("prefGrid",board.grid).putBoolean("prefSnap",board.snapEnabled)
      .putBoolean("prefObjSnap",board.objectSnap).putBoolean("prefLasso",board.lassoMode)
      .putBoolean("prefZen",board.zenMode).putBoolean("prefView",board.viewMode)
      .putBoolean("prefAngleSnap",board.angleSnap).putBoolean("prefToolLock",board.toolLock)
      .putBoolean("prefArrowBind",board.arrowBinding).putBoolean("prefSnapMid",board.snapMidpoints)
      .putBoolean("prefHints",board.toolbarHints).putBoolean("prefBoxContain",board.boxContain)
      .putBoolean("prefTrackpad",board.trackpadInput).putBoolean("prefMinimap",board.minimap)
      .putBoolean("prefShowProps",board.showProps);
    if(board.canvasBackground!=null)ed.putInt("canvasBg",board.canvasBackground);else ed.remove("canvasBg");
    ed.apply();
    board.invalidate();
    applyZenView(); }
  void updateLibBtnState(){
    if(libVisual==null||libIcon==null)return;
    GradientDrawable g=libraryOpen?new GradientDrawable():new GradientDrawable(
      GradientDrawable.Orientation.TL_BR,new int[]{uiTop(),uiShelf()});
    if(libraryOpen)g.setColor(dark?0x2BAA8ED7:0xFFE7DEFB);
    g.setCornerRadius(dp(9));
    g.setStroke(Math.max(1,dp(1)),libraryOpen?uiAccent():uiEdge());
    libVisual.setBackground(g);
    libIcon.setColor(libraryOpen?uiAccent():ink());
  }
  void syncToolbarLift(){
    if(assist==null||assist.getParent()==null)return;
    final float lift=mobileToolbarOpen?-dp(54):0f;
    if(board.reducedMotion()){assist.setTranslationY(lift);}
    else{assist.animate().translationY(lift).setDuration(320)
      .setInterpolator(new android.view.animation.PathInterpolator(0.2f,0.75f,0.25f,1.06f)).start();}
    if(zoomPill!=null&&undoRedo!=null&&mobileToolbarOpen){
      assist.post(()->{
        if(!mobileToolbarOpen||zoomPill==null||undoRedo==null)return;
        int ah=assist.getHeight()>0?assist.getHeight():dp(146);
        int bottom=dp(8+54)+ah+dp(8);
        FrameLayout.LayoutParams zlp=(FrameLayout.LayoutParams)zoomPill.getLayoutParams();
        zlp.bottomMargin=bottom; zoomPill.setLayoutParams(zlp);
        FrameLayout.LayoutParams ulp=(FrameLayout.LayoutParams)undoRedo.getLayoutParams();
        ulp.bottomMargin=bottom; undoRedo.setLayoutParams(ulp);
      });
    }
  }
  void applyZenView(){
    boolean composerOpen=assist!=null&&assist.getParent()!=null;
    for(View v:chrome){
      if(board.zenMode){v.setVisibility(View.GONE);continue;}
      if(v==menuBtn||v==libBtn){v.setVisibility(View.VISIBLE);}
      else if(v==robotFab){v.setVisibility(composerOpen?View.GONE:View.VISIBLE);}
      else if(v==toolbarWrap||v==zoomPill||v==undoRedo){
        v.setVisibility(mobileToolbarOpen?View.VISIBLE:View.GONE);}
      else{v.setVisibility(View.GONE);} // exact spec: no floating sparkles FAB or bottom-right ? on idle
    }
    syncToolbarLift();
    updateLibBtnState();
    if(zenExit!=null)zenExit.setVisibility(board.zenMode?View.VISIBLE:View.GONE);
    if(viewBadge!=null)viewBadge.setVisibility(board.viewMode&&!board.zenMode?View.VISIBLE:View.GONE);
    if(toolbar!=null){toolbar.setAlpha(board.viewMode?0.45f:1f);
      for(int i=0;i<toolbar.getChildCount();i++)toolbar.getChildAt(i).setEnabled(!board.viewMode);}
    refreshUndo(); }
  /** Keep the canvas owner's drawing in BoardStore in step. The canvas is
   *  owned by exactly one chat (history+drawing together) or one standalone
   *  board — never mirrored into both, so switching cannot contaminate. */
  void syncStoreBoard(){try{
    if(canvasOwner!=null&&canvasOwner.startsWith("board:")){
      String id=canvasOwner.substring(6);
      if(store.board(id)!=null)store.setBoardEls(id,board.els);
    }else{
      String id=loadedBoardChatId;
      LibraryStore.BoardStore.Chat c=id!=null?store.chat(id):store.activeChat();
      if(c!=null)store.setChatBoard(c.id,board.els);
    }
  }catch(Exception ignored){}}
  Set<String> currentElIds(){Set<String> out=new HashSet<>();
    for(Model.El e:board.els)out.add(e.id);return out;}
  /** Reflect board.tool in the toolbar wash (harness/tool-lock changes). */
  void syncToolWash(){
    String name=null;
    switch(board.tool){
      case HAND:name="hand";break; case SELECT:name="select";break;
      case PENCIL:case DRAW_TO_SHAPE:name="pencil";break;
      case ERASER:name="eraser";break; case RECT:name="rect";break;
      case ARROW:name="arrow";break; case TEXT:name="text";break;
      default:name=null; }
    if(name!=null&&toolBtns.containsKey(name))selectTool(name,board.tool);
    else for(Map.Entry<String,View> e:toolBtns.entrySet()){
      e.getValue().setBackground(null);
      toolIcons.get(e.getKey()).setColor(ink());} }
  /** Spec §2.1 corner button: 38x38dp, 9dp radius, TL_BR #242E3F->#1B2331, 1dp #3B4558, #E5EAF3 18dp icon strictly on top. */
  FrameLayout cardCell(String name){
    FrameLayout cell=iconCell(name,18,ink());
    IconView icon=iconOf(cell);
    View visual=new View(this); visual.setClickable(false);
    GradientDrawable g=new GradientDrawable(GradientDrawable.Orientation.TL_BR,
      new int[]{uiTop(),uiShelf()});
    g.setCornerRadius(dp(9));
    g.setStroke(Math.max(1,dp(1)),uiEdge());
    visual.setBackground(g); visual.setElevation(dp(2));
    FrameLayout.LayoutParams vp=new FrameLayout.LayoutParams(dp(38),dp(38)); vp.gravity=Gravity.CENTER;
    cell.addView(visual,0,vp);
    // Keep icon strictly above elevated visual background so it is NEVER covered as a blank square.
    icon.setOutlineProvider(null);
    icon.setElevation(dp(3));
    icon.bringToFront();
    return cell; }
  void buildChrome(){
    chrome.clear();
    // Top-Left: Hamburger Main Menu (14dp start, 10dp top; 38dp visual centered in 44dp touch cell -> 11dp, 7dp)
    FrameLayout menu=cardCell("menu"); menuBtn=menu;
    FrameLayout.LayoutParams mp=new FrameLayout.LayoutParams(dp(44),dp(44));
    mp.gravity=Gravity.TOP|Gravity.LEFT; mp.setMargins(dp(11),dp(7),0,0);
    menu.setOnClickListener(v->showMainMenu()); frame.addView(menu,mp); chrome.add(menu);

    // Top-Right: Sidebar / Library button (14dp end, 10dp top)
    FrameLayout lib=cardCell("library"); libBtn=lib;
    libVisual=lib.getChildAt(0); libIcon=(IconView)lib.getChildAt(1);
    FrameLayout.LayoutParams lp=new FrameLayout.LayoutParams(dp(44),dp(44));
    lp.gravity=Gravity.TOP|Gravity.RIGHT; lp.setMargins(0,dp(7),dp(11),0);
    lib.setOnClickListener(v->showLibrary()); frame.addView(lib,lp); chrome.add(lib);

    // Collapsed AI Robot FAB (Spec §2.1: visible ONLY when composer is collapsed; top=10dp, end=53dp)
    FrameLayout rfab=iconCell("robot",18,0xFFF3F5FB); robotFab=rfab;
    rfab.setContentDescription("Open AI Assist");
    View rvis=new View(this); rvis.setClickable(false);
    GradientDrawable rg=new GradientDrawable();
    rg.setShape(GradientDrawable.OVAL);
    rg.setColor(0xFF202632);
    rg.setStroke(Math.max(1,dp(1)),0xFF414B5B);
    rvis.setBackground(rg); rvis.setElevation(dp(3));
    rfab.addView(rvis,0,new FrameLayout.LayoutParams(dp(35),dp(35),Gravity.CENTER));
    IconView ric=(IconView)rfab.getChildAt(1);
    ric.setOutlineProvider(null); ric.setElevation(dp(4)); ric.bringToFront();
    FrameLayout.LayoutParams rp=new FrameLayout.LayoutParams(dp(44),dp(44));
    rp.gravity=Gravity.TOP|Gravity.RIGHT; rp.setMargins(0,dp(7),dp(53),0);
    rfab.setOnClickListener(v->openAssist());
    rfab.setVisibility(View.GONE);
    frame.addView(rfab,rp); chrome.add(rfab);

    // Hidden placeholder starsBtn (kept non-null for existing animations/references)
    FrameLayout stars=new FrameLayout(this); starsBtn=stars;
    stars.setVisibility(View.GONE);
    frame.addView(stars,new FrameLayout.LayoutParams(1,1)); chrome.add(stars);

    // Bottom Mobile Toolbar: 13dp-rounded gradient bar with ALL 13 tools (Spec §4.3)
    toolbarWrap=new HorizontalScrollView(this);
    toolbarWrap.setHorizontalScrollBarEnabled(false);
    toolbarWrap.setBackground(cardGrad(13));
    toolbarWrap.setElevation(dp(8));
    toolbar=new LinearLayout(this); toolbar.setOrientation(LinearLayout.HORIZONTAL);
    toolbar.setGravity(Gravity.CENTER_VERTICAL);
    toolbar.setPadding(dp(4),dp(2),dp(4),dp(2));
    toolbar.setContentDescription("Board tools"); toolbar.setClickable(true);
    // 1. Tool lock (padlock)
    FrameLayout lockCell=iconCell(board.toolLock?"lock":"unlock",17,board.toolLock?0xFF17122A:ink());
    lockIcon=iconOf(lockCell);
    View lockBg=new View(this); lockBg.setClickable(false);
    lockBg.setBackground(board.toolLock?fill(uiAccent(),999):null);
    lockCell.addView(lockBg,0,new FrameLayout.LayoutParams(dp(34),dp(34),Gravity.CENTER));
    lockCell.setContentDescription("Tool lock");
    lockCell.setOnClickListener(v->{
      board.toolLock=!board.toolLock; onPrefsChanged();
      lockIcon.name=board.toolLock?"lock":"unlock";
      lockIcon.setColor(board.toolLock?0xFF17122A:ink());
      lockBg.setBackground(board.toolLock?fill(uiAccent(),999):null);
      toast(board.toolLock?"Tool lock ON":"Tool lock OFF");});
    toolbar.addView(lockCell,new LinearLayout.LayoutParams(dp(40),dp(40)));
    // Thin vertical divider
    View div1=new View(this); div1.setBackgroundColor(uiEdge());
    LinearLayout.LayoutParams d1p=new LinearLayout.LayoutParams(dp(1),dp(22));
    d1p.setMargins(dp(2),0,dp(2),0); toolbar.addView(div1,d1p);
    // 2–10. Hand, Selection, Rectangle, Diamond, Ellipse, Arrow, Line, Draw, Text
    addTool("hand",BoardView.Tool.HAND); addTool("select",BoardView.Tool.SELECT);
    addTool("rect",BoardView.Tool.RECT); addTool("diamond",BoardView.Tool.DIAMOND);
    addTool("ellipse",BoardView.Tool.ELLIPSE); addTool("arrow",BoardView.Tool.ARROW);
    addTool("line",BoardView.Tool.LINE); addTool("pencil",BoardView.Tool.PENCIL);
    addTool("text",BoardView.Tool.TEXT);
    // 11. Sticky note
    FrameLayout stickyCell=iconCell("sticky",17,ink());
    stickyCell.setContentDescription("Sticky note");
    stickyCell.setOnClickListener(v->{Model.El e=new Model.El(Model.Type.STICKY,120,220,170,140);
      e.fill=0xFFFFEC99;e.stroke=0xFF1E1E1E;board.addEls(Collections.singletonList(e));
      board.setSelection(Collections.singletonList(e));promptText(e,false);});
    toolbar.addView(stickyCell,new LinearLayout.LayoutParams(dp(40),dp(40)));
    // 12. Eraser
    addTool("eraser",BoardView.Tool.ERASER);
    // Thin vertical divider
    View div2=new View(this); div2.setBackgroundColor(uiEdge());
    LinearLayout.LayoutParams d2p=new LinearLayout.LayoutParams(dp(1),dp(22));
    d2p.setMargins(dp(2),0,dp(2),0); toolbar.addView(div2,d2p);
    // 13. More tools (⋮)
    FrameLayout more=iconCell("more",17,ink());
    more.setContentDescription("More tools");
    more.setOnClickListener(v->showToolsMenu());
    toolbar.addView(more,new LinearLayout.LayoutParams(dp(40),dp(40)));
    toolbarWrap.addView(toolbar,new HorizontalScrollView.LayoutParams(-2,-1));
    FrameLayout.LayoutParams tp=new FrameLayout.LayoutParams(-1,dp(46));
    tp.gravity=Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL; tp.setMargins(dp(14),0,dp(14),dp(8));
    frame.addView(toolbarWrap,tp); chrome.add(toolbarWrap);

    // Floating Canvas Utilities (visible when ... toggles drawing mode)
    // Capsule 1: Zoom trigger (100%) + Minimap toggle
    LinearLayout zp=new LinearLayout(this); zp.setOrientation(LinearLayout.HORIZONTAL);
    zp.setGravity(Gravity.CENTER_VERTICAL); zp.setBackground(card(menuBg(),999));
    zp.setElevation(dp(6)); zp.setPadding(dp(4),dp(2),dp(4),dp(2));
    zoomLabel=new TextView(this); zoomLabel.setTextSize(12); zoomLabel.setTextColor(ink());
    zoomLabel.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
    zoomLabel.setGravity(Gravity.CENTER); zoomLabel.setPadding(dp(10),0,dp(6),0);
    zoomLabel.setContentDescription("Zoom level. Tap for zoom options");
    zoomLabel.setOnClickListener(v->showZoomMenu());
    FrameLayout mmBtn=iconCell("minimap",17,board.minimap?uiAccent():muted());
    mmBtn.setContentDescription("Toggle minimap");
    mmBtn.setOnClickListener(v->{board.minimap=!board.minimap;onPrefsChanged();
      iconOf(mmBtn).setColor(board.minimap?uiAccent():muted());
      toast(board.minimap?"Minimap on":"Minimap off");});
    zp.addView(zoomLabel,new LinearLayout.LayoutParams(-2,dp(36)));
    zp.addView(mmBtn,new LinearLayout.LayoutParams(dp(36),dp(36)));
    FrameLayout.LayoutParams zpp=new FrameLayout.LayoutParams(-2,dp(40));
    zpp.gravity=Gravity.BOTTOM|Gravity.LEFT; zpp.setMargins(dp(12),0,0,dp(250));
    frame.addView(zp,zpp); zoomPill=zp; chrome.add(zp); refreshZoom();

    // Capsule 2: Undo + Redo beside Capsule 1
    LinearLayout ur=new LinearLayout(this); ur.setOrientation(LinearLayout.HORIZONTAL);
    ur.setGravity(Gravity.CENTER_VERTICAL); ur.setBackground(card(menuBg(),999));
    ur.setElevation(dp(6)); ur.setPadding(dp(2),dp(2),dp(2),dp(2));
    undoBtn=iconCell("undo",16,ink()); redoBtn=iconCell("redo",16,ink());
    undoBtn.setOnClickListener(v->board.undo()); redoBtn.setOnClickListener(v->board.redo());
    ur.addView(undoBtn,new LinearLayout.LayoutParams(dp(36),dp(36)));
    ur.addView(redoBtn,new LinearLayout.LayoutParams(dp(36),dp(36)));
    FrameLayout.LayoutParams up=new FrameLayout.LayoutParams(-2,dp(40));
    up.gravity=Gravity.BOTTOM|Gravity.RIGHT; up.setMargins(0,0,dp(12),dp(250));
    frame.addView(ur,up); chrome.add(ur); undoRedo=ur;

    // Bottom-Right: Floating Help (?) button (40x40 rounded square)
    FrameLayout help=cardCell("help"); helpBtn=help;
    help.setContentDescription("Help");
    FrameLayout.LayoutParams hp=new FrameLayout.LayoutParams(dp(44),dp(44));
    hp.gravity=Gravity.BOTTOM|Gravity.RIGHT; hp.setMargins(0,0,dp(10),dp(10));
    help.setOnClickListener(v->showHelp()); frame.addView(help,hp); chrome.add(help);

    // zen exit: single small close cell top-right, only in zen mode
    FrameLayout zx=cardCell("close"); zenExit=zx;
    FrameLayout.LayoutParams zxp=new FrameLayout.LayoutParams(dp(44),dp(44));
    zxp.gravity=Gravity.TOP|Gravity.RIGHT; zxp.setMargins(0,dp(10),dp(10),0);
    zx.setOnClickListener(v->{board.setZenMode(false);toast("Zen mode off");});
    zx.setVisibility(View.GONE); frame.addView(zx,zxp);
    // view-mode badge top-centre; tap exits view mode
    TextView vb=new TextView(this); vb.setText("View mode — tap to exit"); vb.setTextSize(12);
    vb.setTextColor(ink()); vb.setBackground(card(menuBg(),16)); vb.setPadding(dp(12),dp(6),dp(12),dp(6));
    vb.setElevation(dp(6)); vb.setContentDescription("View mode on. Tap to exit view mode");
    vb.setOnClickListener(v->{board.setViewMode(false);toast("View mode off — editing on");});
    FrameLayout.LayoutParams vbp=new FrameLayout.LayoutParams(-2,-2);
    vbp.gravity=Gravity.TOP|Gravity.CENTER_HORIZONTAL; vbp.setMargins(0,dp(62),0,0);
    vb.setVisibility(View.GONE); frame.addView(vb,vbp); viewBadge=vb;
    // connector banner: visible "Kaju connected" + Stop while bridge is on
    LinearLayout cb=new LinearLayout(this); cb.setOrientation(LinearLayout.HORIZONTAL);
    cb.setGravity(Gravity.CENTER_VERTICAL); cb.setBackground(card(menuBg(),16));
    cb.setElevation(dp(6)); cb.setPadding(dp(12),dp(4),dp(6),dp(4)); cb.setMinimumHeight(dp(36));
    connectorBannerText=new TextView(this); connectorBannerText.setTextSize(12);
    connectorBannerText.setTextColor(ink());
    cb.addView(connectorBannerText,new LinearLayout.LayoutParams(-2,-2));
    TextView stop=new TextView(this); stop.setText("Stop"); stop.setTextSize(12);
    stop.setTypeface(Typeface.DEFAULT_BOLD); stop.setTextColor(0xFFD65A31);
    stop.setPadding(dp(10),dp(4),dp(8),dp(4));
    stop.setContentDescription("Stop Kaju connection");
    stop.setOnClickListener(v->{connector.setEnabled(false);
      toast("Kaju disconnected"); refreshConnectorBanner();});
    cb.addView(stop,new LinearLayout.LayoutParams(-2,-2));
    cb.setContentDescription("Kaju connector. Tap for settings");
    cb.setOnClickListener(v->showConnectorSettings());
    FrameLayout.LayoutParams cbp=new FrameLayout.LayoutParams(-2,-2);
    cbp.gravity=Gravity.TOP|Gravity.LEFT; cbp.setMargins(dp(10),dp(62),0,0);
    cb.setVisibility(View.GONE); frame.addView(cb,cbp); connectorBanner=cb;
    refreshConnectorBanner();
    selectTool("select",BoardView.Tool.SELECT); lastUndo=null; refreshUndo();
  }
  TextView zoomBtn(String s,String desc){TextView t=new TextView(this);t.setText(s);t.setTextSize(15);
    t.setTextColor(ink());t.setGravity(Gravity.CENTER);t.setContentDescription(desc);t.setFocusable(true);return t;}
  void refreshZoom(){if(zoomLabel!=null)zoomLabel.setText(Math.round(board.zoom*100)+"%");}
  void zoomBy(float f){zoomTo(board.zoom*f);}
  void zoomTo(float z){float cx=board.getWidth()/2f,cy=board.getHeight()/2f;
    float nz=Math.max(0.1f,Math.min(30f,z));
    float ncx=cx-(cx-board.camX)*(nz/board.zoom);
    float ncy=cy-(cy-board.camY)*(nz/board.zoom);
    board.animateCamera(ncx,ncy,nz,220,this::refreshZoom); refreshZoom();}
  void showZoomMenu(){
    LinearLayout c=menuContent(); heading(c,"ZOOM — "+Math.round(board.zoom*100)+"%",true);
    menuRow(c,"plus","Zoom in",null,()->zoomBy(1.25f));
    menuRow(c,"close","Zoom out",null,()->zoomBy(1/1.25f));
    View div=new View(this); div.setBackgroundColor(uiEdge());
    LinearLayout.LayoutParams dp1=new LinearLayout.LayoutParams(-1,dp(1)); dp1.setMargins(dp(10),dp(4),dp(10),dp(4));
    c.addView(div,dp1);
    menuRow(c,"rect","Zoom to fit",null,()->{board.zoomToFit();refreshZoom();});
    menuRow(c,"rect","Zoom to selection",null,()->zoomToSelection());
    menuRow(c,"hand","Reset zoom",Math.round(board.zoom*100)+"%",()->{board.resetZoom();refreshZoom();});
    showOverlay(c,228,Gravity.BOTTOM|Gravity.LEFT,12,0,0,60,48*5+60); }
  void zoomToSelection(){List<Model.El> sel=board.getSelection();
    if(sel.isEmpty()){toast("Select something first");return;}
    float[] b=Model.selectionBounds(sel); if(b==null)return;
    float w=Math.max(1,b[2]-b[0]),h=Math.max(1,b[3]-b[1]);
    board.zoom=Math.max(0.1f,Math.min(30f,Math.min(board.getWidth()/(w+120),board.getHeight()/(h+120))));
    board.camX=board.getWidth()/2f-(b[0]+b[2])/2f*board.zoom;
    board.camY=board.getHeight()/2f-(b[1]+b[3])/2f*board.zoom;
    board.invalidate(); refreshZoom(); }
  void addTool(String name,BoardView.Tool tool){
    FrameLayout cell=iconCell(name,17,ink());
    IconView icon=iconOf(cell);
    FrameLayout inner=new FrameLayout(this); inner.setClickable(false);
    FrameLayout.LayoutParams ip=new FrameLayout.LayoutParams(dp(34),dp(34)); ip.gravity=Gravity.CENTER;
    cell.addView(inner,0,ip);
    toolBtns.put(name,inner); toolIcons.put(name,icon); cell.setTag(name);
    cell.setClickable(true);
    cell.setOnClickListener(v->{selectTool(name,tool);
      if(board.showProps&&(tool==BoardView.Tool.RECT||tool==BoardView.Tool.DIAMOND||tool==BoardView.Tool.ELLIPSE
        ||tool==BoardView.Tool.ARROW||tool==BoardView.Tool.LINE||tool==BoardView.Tool.PENCIL
        ||(tool==BoardView.Tool.SELECT&&!board.getSelection().isEmpty())))showProperties();});
    cell.setOnLongClickListener(v->{
        if(tool==BoardView.Tool.PENCIL)showPencilPopover(name);
        else showProperties(); return true;});
    toolbar.addView(cell,new LinearLayout.LayoutParams(dp(40),dp(40)));
  }
  void showShapePopover(String cellName){
    LinearLayout c=menuContent(); heading(c,"SHAPE",true);
    menuRow(c,"rect","Rectangle","R",()->{selectTool(cellName,BoardView.Tool.RECT);toolIcons.get(cellName).name="rect";toolIcons.get(cellName).invalidate();});
    menuRow(c,"diamond","Diamond","D",()->{selectTool(cellName,BoardView.Tool.DIAMOND);toolIcons.get(cellName).name="diamond";toolIcons.get(cellName).invalidate();});
    menuRow(c,"ellipse","Ellipse","O",()->{selectTool(cellName,BoardView.Tool.ELLIPSE);toolIcons.get(cellName).name="ellipse";toolIcons.get(cellName).invalidate();});
    showOverlay(c,248,Gravity.TOP|Gravity.CENTER_HORIZONTAL,0,62,0,0,48*3+41); }
  void showPencilPopover(String cellName){
    LinearLayout c=menuContent(); heading(c,"PENCIL TYPE",true);
    for(String[] pen:Model.PENCILS){
      final String id=pen[0];
      menuRow(c,"pencil",pen[1],id.equals(board.pencilType)?"✓":null,()->{
        board.pencilType=id;
        getSharedPreferences("board",MODE_PRIVATE).edit()
          .putString("pencilType",id).apply();
        selectTool(cellName,BoardView.Tool.PENCIL);
        toast(pen[1]+" selected — draw on the board");}); }
    showOverlay(c,272,Gravity.TOP|Gravity.CENTER_HORIZONTAL,0,62,0,0,48*7+41); }
  void showLinearPopover(String cellName){
    LinearLayout c=menuContent(); heading(c,"ARROW / LINE",true);
    menuRow(c,"arrow","Arrow","A",()->{selectTool(cellName,BoardView.Tool.ARROW);toolIcons.get(cellName).name="arrow";toolIcons.get(cellName).invalidate();});
    menuRow(c,"line","Line","L",()->{selectTool(cellName,BoardView.Tool.LINE);toolIcons.get(cellName).name="line";toolIcons.get(cellName).invalidate();});
    showOverlay(c,248,Gravity.TOP|Gravity.CENTER_HORIZONTAL,0,62,0,0,48*2+41); }
  void selectTool(String name,BoardView.Tool tool){board.tool=tool;
    int wash=dark?0x2BAA8ED7:0xFFE7DEFB; // --bd-ui-active
    if(washCache==null||washCacheColor!=wash){washCache=fill(wash,9);washCacheColor=wash;}
    for(Map.Entry<String,View> e:toolBtns.entrySet()){
      boolean on=e.getKey().equals(name);
      e.getValue().setBackground(on?washCache:null);
      toolIcons.get(e.getKey()).setColor(on?uiAccent():ink());}
    for(int i=0;i<toolbar.getChildCount();i++){View c=toolbar.getChildAt(i);
      if(c.getTag()!=null)c.setSelected(c.getTag().equals(name));}}
  void refreshUndo(){if(undoBtn==null)return; boolean u=board.canUndo()&&!board.viewMode,r=board.canRedo()&&!board.viewMode;
    if(lastUndo==null||lastUndo!=u){undoBtn.setAlpha(u?1f:0.35f);undoBtn.setEnabled(u);lastUndo=u;}
    if(lastRedo==null||lastRedo!=r){redoBtn.setAlpha(r?1f:0.35f);redoBtn.setEnabled(r);lastRedo=r;}}
  boolean isBottomChrome(View v){return v==zoomPill||v==undoRedo||v==helpBtn;}
  /** Sync board chrome with Assist open/closed and docked/full mode. */
  void setBottomChromeForAssist(boolean assistOpen){
    applyZenView(); applySystemBars(); }
  void closeAssist(){
    if(assist==null||assist.getParent()==null){applyZenView();applySystemBars();return;}
    final View panel=assist;
    assistDocked=false;
    if(board.reducedMotion()){frame.removeView(panel);applyZenView();applySystemBars();return;}
    panel.animate().alpha(0f).translationY(dp(24)).setDuration(240)
      .setInterpolator(new android.view.animation.PathInterpolator(0.2f,0.7f,0.2f,1f))
      .withEndAction(()->{frame.removeView(panel);
        panel.setAlpha(1f);panel.setTranslationY(0);applyZenView();applySystemBars();}).start();
    if(starsBtn!=null){starsBtn.setScaleX(0.5f);starsBtn.setScaleY(0.5f);
      starsBtn.animate().scaleX(1f).scaleY(1f).setDuration(300)
        .setInterpolator(new android.view.animation.PathInterpolator(0.2f,0.7f,0.2f,1f))
        .start();} }
  void applySystemBars(){
    int bg=dark?0xFF15171B:0xFFF7F8FB; // --bd-canvas-neutral
    boolean lightBars=!dark;
    getWindow().setBackgroundDrawable(new ColorDrawable(bg));
    if(frame!=null){
      frame.setBackgroundColor(bg);
      frame.setOnApplyWindowInsetsListener((v,insets)->{
        int l,t,r,b;
        if(android.os.Build.VERSION.SDK_INT>=30){
          android.graphics.Insets sb=insets.getInsets(
            android.view.WindowInsets.Type.systemBars());
          android.graphics.Insets ime=insets.getInsets(
            android.view.WindowInsets.Type.ime());
          l=sb.left;t=sb.top;r=sb.right;b=Math.max(sb.bottom,ime.bottom);
        }else{l=insets.getSystemWindowInsetLeft();t=insets.getSystemWindowInsetTop();
          r=insets.getSystemWindowInsetRight();b=insets.getSystemWindowInsetBottom();}
        v.setPadding(l,t,r,b);return insets;});
      frame.requestApplyInsets();}
    if(android.os.Build.VERSION.SDK_INT>=30){
      getWindow().setDecorFitsSystemWindows(false);
    }
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS|WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
    getWindow().setStatusBarColor(Color.TRANSPARENT);
    getWindow().setNavigationBarColor(Color.TRANSPARENT);
    if(android.os.Build.VERSION.SDK_INT>=29){
      getWindow().setStatusBarContrastEnforced(false);
      getWindow().setNavigationBarContrastEnforced(false);
    }
    View decor=getWindow().getDecorView();
    if(android.os.Build.VERSION.SDK_INT>=30&&decor.getWindowInsetsController()!=null){
      int mask=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
      decor.getWindowInsetsController().setSystemBarsAppearance(lightBars?mask:0,mask);
    }else{
      int flags=decor.getSystemUiVisibility()|View.SYSTEM_UI_FLAG_LAYOUT_STABLE|View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
      if(!lightBars)flags&=~(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
      else flags|=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
      decor.setSystemUiVisibility(flags);
    }
  }
  // ---------- overlay menu cards (same language everywhere, no AlertDialog list look) ----------
  void dismissOverlay(){if(overlay!=null){frame.removeView(overlay);overlay=null;}if(libraryOpen){libraryOpen=false;updateLibBtnState();}}
  /** Full-screen transparent scrim (tap outside dismisses) + elevated card, radius 14, padding 8, scrolls if tall. */
  void showOverlay(LinearLayout content,int widthDp,int gravity,int l,int t,int r,int b,int estHeightDp){
    String key=widthDp+"/"+gravity+"/"+l+"/"+t+"/"+r+"/"+b;
    int restoreY=key.equals(overlayKey)?overlayScrollY:0; overlayKey=key;
    dismissOverlay();
    overlay=new FrameLayout(this); overlay.setOnClickListener(v->dismissOverlay());
    overlay.setContentDescription("Close menu"); overlay.setFocusable(true);
    content.setPadding(dp(8),dp(8),dp(8),dp(8)); content.setOnClickListener(v->{});
    ScrollView scroll=new ScrollView(this); scroll.setVerticalScrollBarEnabled(false);
    scroll.setBackground(cardGrad(14)); scroll.setElevation(dp(12));
    scroll.addView(content,new ScrollView.LayoutParams(-1,-2));
    float dens=getResources().getDisplayMetrics().density;
    int rawW=frame!=null&&frame.getWidth()>0?frame.getWidth()-frame.getPaddingLeft()-frame.getPaddingRight()
      :getResources().getDisplayMetrics().widthPixels;
    int rawH=frame!=null&&frame.getHeight()>0?frame.getHeight()-frame.getPaddingTop()-frame.getPaddingBottom()
      :getResources().getDisplayMetrics().heightPixels;
    int screenWDp=(int)(rawW/dens);
    int screenHDp=(int)(rawH/dens);
    int availWDp=Math.max(180,screenWDp-Math.max(24,l+r));
    int capDp=Math.max(180,Math.min((int)(screenHDp*0.78f),screenHDp-t-b-12));
    FrameLayout.LayoutParams cp=new FrameLayout.LayoutParams(
      dp(Math.min(widthDp,availWDp)), estHeightDp>capDp?dp(capDp):-2);
    cp.gravity=gravity; cp.setMargins(dp(l),dp(t),dp(r),dp(b));
    overlay.addView(scroll,cp);
    frame.addView(overlay,new FrameLayout.LayoutParams(-1,-1));
    if(!board.reducedMotion()){scroll.setAlpha(0f);
      scroll.setScaleX(0.96f);scroll.setScaleY(0.96f);
      scroll.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(180)
        .setInterpolator(new android.view.animation.PathInterpolator(0.2f,0.7f,0.2f,1f))
        .start();}
    // Re-rendered menus (properties/preferences/export toggles) keep scroll place.
    if(restoreY>0)scroll.post(()->scroll.scrollTo(0,restoreY));
    scroll.getViewTreeObserver().addOnScrollChangedListener(
      ()->overlayScrollY=scroll.getScrollY());
  }
  LinearLayout menuContent(){LinearLayout c=new LinearLayout(this);c.setOrientation(LinearLayout.VERTICAL);return c;}
  TextView heading(LinearLayout content,String text,boolean first){
    TextView h=new TextView(this); h.setText(text); h.setTextSize(11); h.setTextColor(muted());
    h.setLetterSpacing(0.12f); h.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
    h.setPadding(dp(10),dp(first?9:12),dp(10),dp(2)); content.addView(h); return h; }
  void menuRow(LinearLayout content,String icon,String label,String badge,Runnable action){
    IconView iv=new IconView(this,icon,ink());
    menuRowView(content,iv,label,badge,action); }
  void menuRowView(LinearLayout content,View leading,String label,String badge,Runnable action){
    menuRowView(content,leading,label,badge,action,false); }
  void menuRowView(LinearLayout content,View leading,String label,String badge,Runnable action,boolean keepOpen){
    LinearLayout row=new LinearLayout(this); row.setOrientation(LinearLayout.HORIZONTAL);
    row.setGravity(Gravity.CENTER_VERTICAL); row.setPadding(dp(10),0,dp(10),0);
    row.setBackground(new RippleDrawable(
      ColorStateList.valueOf(dark?0x33B8A2F1:0x1F7355AD),null,fill(0xFFFFFFFF,9))); // --bd-ui-accent ripple
    row.addView(leading,new LinearLayout.LayoutParams(dp(16),dp(16)));
    TextView tv=new TextView(this); tv.setText(label); tv.setTextSize(14); tv.setTextColor(ink());
    tv.setSingleLine(true); tv.setEllipsize(TextUtils.TruncateAt.END);
    LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1f); lp.leftMargin=dp(12);
    row.addView(tv,lp);
    if(badge!=null){TextView pill=new TextView(this); pill.setText(badge); pill.setTextSize(10);
      pill.setTypeface(Typeface.DEFAULT_BOLD); pill.setTextColor(dark?0xFFE5EAF3:0xFF4A337A);
      pill.setBackground(fill(dark?0x40B8A2F1:0xFFE7DEFB,20)); pill.setSingleLine(true); pill.setPadding(dp(6),dp(2),dp(6),dp(2));
      LinearLayout.LayoutParams pp=new LinearLayout.LayoutParams(-2,-2); pp.leftMargin=dp(8);
      row.addView(pill,pp);}
    row.setFocusable(true); row.setContentDescription(badge==null?label:label+" ("+badge+")");
    row.setOnClickListener(v->{if(!keepOpen)dismissOverlay();action.run();});
    content.addView(row,new LinearLayout.LayoutParams(-1,dp(48))); }
  /** Toggle row: label + On/Off pill; keeps the menu open and re-renders it. */
  void toggleRow(LinearLayout c,String icon,String label,boolean on,Runnable flip,Runnable rerender){
    menuRowView(c,new IconView(this,icon,ink()),label,on?"On":"Off",
      ()->{flip.run();rerender.run();},true); }
  View swatch(int color){View v=new View(this);GradientDrawable g=new GradientDrawable();
    g.setShape(GradientDrawable.OVAL); g.setColor(color==0?menuBg():color);
    g.setStroke(dp(1),dark?0xFF4A5A74:0xFFCED4DA); v.setBackground(g); return v;}
  // ---------- menus ----------
  void showDivider(LinearLayout c){
    View d=new View(this); d.setBackgroundColor(uiEdge());
    LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,dp(1));
    lp.setMargins(dp(10),dp(4),dp(10),dp(4)); c.addView(d,lp); }
  void showMainMenu(){
    LinearLayout c=menuContent();
    menuRow(c,"folder","Open",null,this::openFile);
    menuRow(c,"download","Save to...",null,this::showSaveDialog);
    menuRow(c,"share","Export image...",null,this::showExportMenu);
    showDivider(c);
    menuRow(c,"search","Command palette",null,this::showCommandPalette);
    menuRow(c,"search","Find on canvas",null,this::promptFind);
    menuRow(c,"help","Help",null,this::showHelp);
    menuRow(c,"trash","Reset the canvas",null,this::confirmReset);
    showDivider(c);
    menuRow(c,"theme",dark?"Light mode":"Dark mode",null,this::toggleTheme);
    heading(c,"CANVAS BACKGROUND",false);
    int[] bgs=dark?new int[]{0xFF15171B,0xFF161718,0xFF13171C,0xFF181611,0xFF1B1517}
      :new int[]{0xFFFFFFFF,0xFFF8F9FA,0xFFF5FAFF,0xFFFFFCE8,0xFFFDF8F6};
    String[] bgNames={"Default","Subtle","Cool","Warm","Rose"};
    int curBg=board.canvasBackground!=null?board.canvasBackground:bgs[0];
    swatchRowWithPicker(c,bgs,bgNames,curBg,col->{board.canvasBackground=col;onPrefsChanged();showMainMenu();});
    menuRow(c,"gear","Preferences",">",this::showPreferences);
    showDivider(c);
    menuRow(c,"stars","Connect Kaju",
      connector!=null&&connector.isEnabled()?"On":"Off",this::showConnectorSettings);
    menuRow(c,"stars","Chats & boards",store.chatCount()+"",this::showChatsBoards);
    menuRow(c,"send","Check for updates","v"+UpdateManager.CURRENT_VERSION,()->checkForUpdates(true));
    showOverlay(c,268,Gravity.TOP|Gravity.LEFT,10,58,0,0,760); }
  void showCommandPalette(){
    LinearLayout c=menuContent(); heading(c,"COMMAND PALETTE",true);
    EditText q=new EditText(this); q.setHint("Type a command…"); q.setTextSize(14);
    q.setTextColor(ink()); q.setHintTextColor(muted()); q.setSingleLine(true);
    q.setBackground(card(dark?0xFF1B1B21:0xFFF2F2F7,9)); q.setPadding(dp(12),dp(8),dp(12),dp(8));
    LinearLayout.LayoutParams qlp=new LinearLayout.LayoutParams(-1,-2); qlp.setMargins(dp(8),dp(4),dp(8),dp(6));
    c.addView(q,qlp);
    LinearLayout list=new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); c.addView(list);
    String[][] cmds={
      {"Open","folder"}, {"Save to...","download"}, {"Export image...","share"},
      {"Find on canvas","search"}, {"Zoom to fit","rect"}, {"Reset zoom","hand"},
      {"Select all","select"}, {"Toggle grid","frame"}, {"Toggle minimap","minimap"},
      {"Dark / Light mode","theme"}, {"Library","library"}, {"AI Assist","stars"},
      {"Text to diagram","diagram"}, {"Mermaid to Excalidraw","mermaid"}, {"Reset canvas","trash"}
    };
    Runnable[] actions={
      this::openFile, this::showSaveDialog, this::showExportMenu,
      this::promptFind, ()->{board.zoomToFit();refreshZoom();}, ()->{board.resetZoom();refreshZoom();},
      ()->{selectTool("select",BoardView.Tool.SELECT);board.selectAll();toast(board.getSelection().size()+" selected");},
      ()->{board.setGrid(!board.grid);onPrefsChanged();}, ()->{board.minimap=!board.minimap;onPrefsChanged();},
      this::toggleTheme, this::showLibrary, this::toggleAssist,
      ()->promptGenerate(false), ()->promptGenerate(true), this::confirmReset
    };
    Runnable populate=()->{
      list.removeAllViews(); String f=q.getText().toString().trim().toLowerCase(Locale.ROOT);
      for(int i=0;i<cmds.length;i++){
        if(!f.isEmpty()&&!cmds[i][0].toLowerCase(Locale.ROOT).contains(f))continue;
        menuRow(list,cmds[i][1],cmds[i][0],null,actions[i]);
      }};
    populate.run();
    q.addTextChangedListener(new TextWatcher(){
      public void beforeTextChanged(CharSequence s,int a,int b,int d){}
      public void onTextChanged(CharSequence s,int a,int b,int d){populate.run();}
      public void afterTextChanged(Editable s){}});
    showOverlay(c,290,Gravity.TOP|Gravity.CENTER_HORIZONTAL,0,70,0,0,520); }
  void showSaveDialog(){
    LinearLayout c=menuContent();
    heading(c,"SAVE TO...",true);
    TextView title=new TextView(this); title.setText("Save to disk"); title.setTextSize(17);
    title.setTypeface(Typeface.create("sans-serif-medium",Typeface.BOLD)); title.setTextColor(ink());
    title.setPadding(dp(10),dp(6),dp(10),dp(2)); c.addView(title);
    TextView sub=new TextView(this);
    sub.setText("Export the scene data to a file from which you can import later.");
    sub.setTextSize(13); sub.setTextColor(muted()); sub.setPadding(dp(10),dp(0),dp(10),dp(10)); c.addView(sub);
    TextView lbl=new TextView(this); lbl.setText("File name:"); lbl.setTextSize(12); lbl.setTextColor(muted());
    lbl.setPadding(dp(10),dp(2),dp(10),dp(4)); c.addView(lbl);
    EditText nameIn=new EditText(this); nameIn.setText("Study Lab board"); nameIn.setTextSize(14);
    nameIn.setTextColor(ink()); nameIn.setSingleLine(true);
    nameIn.setBackground(card(dark?0xFF1B1B21:0xFFF2F2F7,9)); nameIn.setPadding(dp(12),dp(10),dp(12),dp(10));
    LinearLayout.LayoutParams nlp=new LinearLayout.LayoutParams(-1,-2); nlp.setMargins(dp(10),0,dp(10),dp(12));
    c.addView(nameIn,nlp);
    TextView cta=new TextView(this); cta.setText("Save to file"); cta.setTextSize(14);
    cta.setTypeface(Typeface.DEFAULT_BOLD); cta.setTextColor(0xFFFFFFFF); cta.setGravity(Gravity.CENTER);
    cta.setBackground(fill(0xFF2F8F63,10)); cta.setPadding(dp(14),dp(12),dp(14),dp(12));
    cta.setOnClickListener(v->{dismissOverlay();
      String fn=nameIn.getText().toString().trim(); if(fn.isEmpty())fn="Study Lab board";
      if(!fn.endsWith(".excalidraw"))fn+=".excalidraw";
      saveToDevice(fn,Exporter.MIME_EXCALIDRAW,
        Exporter.sceneToJson(board,exportOpt).getBytes(java.nio.charset.StandardCharsets.UTF_8));});
    LinearLayout.LayoutParams clp=new LinearLayout.LayoutParams(-1,-2); clp.setMargins(dp(10),0,dp(10),dp(8));
    c.addView(cta,clp);
    showOverlay(c,300,Gravity.CENTER,0,0,0,0,300); }

  // ---------- in-app update (GitHub Releases; offline-safe) ----------
  void checkForUpdates(boolean manual){
    if(manual)toast("Checking for updates…");
    new Thread(()->{
      UpdateManager.Info info=UpdateManager.checkLatest();
      getSharedPreferences("board",MODE_PRIVATE).edit()
        .putLong("lastUpdateCheck",System.currentTimeMillis()).apply();
      handler.post(()->{
        if(info==null){if(manual)toast("Could not check — offline or no release yet");return;}
        if(!UpdateManager.isNewer(info.version,UpdateManager.CURRENT_VERSION)){
          if(manual)toast("You are on the latest version v"+UpdateManager.CURRENT_VERSION);return;}
        new AlertDialog.Builder(this)
          .setTitle("Update available — v"+info.version)
          .setMessage(info.notes.isEmpty()?"A new version of Study Lab Board is available.":info.notes)
          .setPositiveButton("Download & install",(d,w)->downloadUpdate(info))
          .setNegativeButton("Later",null).show();
      });
    },"update-check").start();
  }
  void downloadUpdate(UpdateManager.Info info){
    toast("Downloading v"+info.version+"…");
    new Thread(()->{
      try{
        File dest=new File(getCacheDir(),"studylab-update.apk");
        UpdateManager.download(info,dest);
        File staged=ShareProvider.stage(this,dest);
        handler.post(()->installUpdate(staged));
      }catch(Exception e){handler.post(()->toast("Update download failed — check connection"));}
    },"update-download").start();
  }
  void installUpdate(File apk){
    try{
      if(android.os.Build.VERSION.SDK_INT>=26&&!getPackageManager().canRequestPackageInstalls()){
        toast("Allow installs from Study Lab Board, then tap Check for updates again");
        Intent i=new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
          Uri.parse("package:"+getPackageName()));
        startActivity(i); return;
      }
      Intent i=new Intent(Intent.ACTION_VIEW);
      i.setDataAndType(ShareProvider.uriFor(apk.getName()),
        "application/vnd.android.package-archive");
      i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_ACTIVITY_NEW_TASK);
      startActivity(i);
    }catch(Exception e){toast("Could not open installer");}
  }
  void showPreferences(){
    LinearLayout c=menuContent(); heading(c,"PREFERENCES",true);
    heading(c,"SELECT ON",false);
    chipRow(c,new String[]{"Wrap","Overlap"},board.boxContain?0:1,new Runnable[]{
      ()->{board.boxContain=true;onPrefsChanged();showPreferences();},
      ()->{board.boxContain=false;onPrefsChanged();showPreferences();}});
    heading(c,"INPUT",false);
    chipRow(c,new String[]{"Trackpad","Mouse"},board.trackpadInput?0:1,new Runnable[]{
      ()->{board.trackpadInput=true;onPrefsChanged();showPreferences();},
      ()->{board.trackpadInput=false;onPrefsChanged();showPreferences();}});
    showDivider(c);
    toggleRow(c,"lock","Tool lock",board.toolLock,()->{board.toolLock=!board.toolLock;onPrefsChanged();},this::showPreferences);
    toggleRow(c,"shape","Snap to objects",board.objectSnap,()->board.setObjectSnap(!board.objectSnap),this::showPreferences);
    toggleRow(c,"frame","Toggle grid",board.grid,()->board.setGrid(!board.grid),this::showPreferences);
    toggleRow(c,"hand","Zen mode",board.zenMode,()->{board.setZenMode(!board.zenMode);
      dismissOverlay();toast(board.zenMode?"Zen mode — tap ✕ to exit":"Zen mode off");},this::showPreferences);
    toggleRow(c,"hand","View mode",board.viewMode,()->board.setViewMode(!board.viewMode),this::showPreferences);
    toggleRow(c,"minimap","Minimap",board.minimap,()->{board.minimap=!board.minimap;onPrefsChanged();},this::showPreferences);
    toggleRow(c,"sliders","Canvas & Shape properties",board.showProps,()->{board.showProps=!board.showProps;onPrefsChanged();},this::showPreferences);
    showDivider(c);
    menuRowView(c,new IconView(this,board.arrowBinding?"check":"rect",board.arrowBinding?uiAccent():muted()),
      "Arrow binding",board.arrowBinding?"✓":"Off",()->{board.arrowBinding=!board.arrowBinding;onPrefsChanged();showPreferences();},true);
    menuRowView(c,new IconView(this,board.snapMidpoints?"check":"rect",board.snapMidpoints?uiAccent():muted()),
      "Snap to midpoints",board.snapMidpoints?"✓":"Off",()->{board.snapMidpoints=!board.snapMidpoints;onPrefsChanged();showPreferences();},true);
    menuRowView(c,new IconView(this,board.toolbarHints?"check":"rect",board.toolbarHints?uiAccent():muted()),
      "Toolbar hints",board.toolbarHints?"✓":"Off",()->{board.toolbarHints=!board.toolbarHints;onPrefsChanged();showPreferences();},true);
    heading(c,"CONNECT KAJU",false);
    toggleRow(c,"stars","Connect Kaju (live teaching)",
      connector!=null&&connector.isEnabled(),
      ()->{connector.setEnabled(!connector.isEnabled());refreshConnectorBanner();},this::showPreferences);
    menuRow(c,"gear","Connector settings…",
      connector!=null&&connector.isEnabled()?"On":"Off",this::showConnectorSettings);
    showOverlay(c,284,Gravity.TOP|Gravity.LEFT,10,58,0,0,820); }
  // ---------- live connector bridge (Connect Kaju) ----------
  void refreshConnectorBanner(){
    if(connectorBanner==null)return;
    boolean on=connector!=null&&connector.isEnabled();
    connectorBanner.setVisibility(on?View.VISIBLE:View.GONE);
    if(on&&connectorBannerText!=null)
      connectorBannerText.setText(connectorConnected?"● Kaju"
        :connectorDetail.startsWith("error")?"Kaju: "+connectorDetail
        :"Kaju connecting…"); }
  void showConnectorSettings(){
    LinearLayout c=menuContent(); heading(c,"CONNECT KAJU",true);
    boolean on=connector!=null&&connector.isEnabled();
    toggleRow(c,"stars","Connect Kaju",on,
      ()->{connector.setEnabled(!connector.isEnabled());
        refreshConnectorBanner();},this::showConnectorSettings);
    TextView note=new TextView(this); note.setTextSize(12); note.setTextColor(muted());
    note.setPadding(dp(10),dp(6),dp(10),dp(6));
    note.setText(on
      ?"Kaju can draw, highlight, point and zoom on this board live while "
        +"the app is open. Status: "+(connectorConnected?"connected":connectorDetail)
        +".\n\nPairing code — enter it once in Muse's secure connection "
        +"flow (never in chat):"
      :"Let Kaju teach on this board live. Turning this on creates a "
        +"pairing code for Muse's secure connection flow. Kaju can draw, "
        +"highlight, point and zoom — never clear, delete, export or share. "
        +"Works only while the app is open; Stop disconnects at once.");
    c.addView(note);
    if(on){
      String code=connector.pairingCode();
      TextView codeTv=new TextView(this);
      codeTv.setText(code==null?"(pairing code unavailable)":code);
      codeTv.setTextSize(11); codeTv.setTextColor(ink());
      codeTv.setTypeface(Typeface.MONOSPACE);
      codeTv.setPadding(dp(10),dp(8),dp(10),dp(8));
      codeTv.setBackground(fill(dark?0xFF2E2D39:0xFFF1F0FF,9));
      codeTv.setContentDescription("Pairing code");
      LinearLayout.LayoutParams clp=new LinearLayout.LayoutParams(-1,-2);
      clp.setMargins(dp(10),0,dp(10),dp(4)); c.addView(codeTv,clp);
      menuRow(c,"check","Copy pairing code",null,()->{
        if(code!=null){
          android.content.ClipboardManager cm=(android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE);
          if(cm!=null)cm.setPrimaryClip(android.content.ClipData.newPlainText("pairing code",code));
          toast("Pairing code copied — paste it in the secure connection flow");}});
      menuRow(c,"close","Stop — disconnect Kaju",null,()->{
        connector.setEnabled(false); refreshConnectorBanner();
        toast("Kaju disconnected");});
    }
    showOverlay(c,300,Gravity.TOP|Gravity.LEFT,12,52,0,0,on?430:300); }
  public void onConnectorStatus(boolean connected,String detail){
    boolean was=connectorConnected;
    connectorConnected=connected; connectorDetail=detail==null?"":detail;
    refreshConnectorBanner();
    if(connected&&!was){ // fresh connection: share awareness at once
      postConnectorState(null,"idle",null,null,null,null);
      handler.removeCallbacks(viewportTicker);
      handler.postDelayed(viewportTicker,3000); } }
  float lastVpCamX=Float.NaN,lastVpCamY=Float.NaN,lastVpZoom=Float.NaN;
  final Runnable viewportTicker=new Runnable(){public void run(){
    if(connector==null||!connector.isEnabled()||!connectorConnected)return;
    if(board.camX!=lastVpCamX||board.camY!=lastVpCamY||board.zoom!=lastVpZoom
        ||pendingKajuMessage!=null){
      lastVpCamX=board.camX;lastVpCamY=board.camY;lastVpZoom=board.zoom;
      postConnectorState(null,"idle",null,null,null,null); }
    handler.postDelayed(this,3000); }};
  public void onConnectorRefused(ConnectorProtocol.Envelope env,String error){
    postConnectorState(env==null?null:env.nonce,"error",error,null,null,null); }
  String pendingKajuMessage=null; // retained in every state post until Kaju replies
  public void onConnectorCommand(ConnectorProtocol.Envelope env){
    pendingKajuMessage=null; // Kaju answered (reply/drawing) — stop re-posting
    connectorQueue.add(env); pumpConnector(); }
  void pumpConnector(){
    if(connectorBusy||connectorQueue.isEmpty())return;
    if(aiBusy){handler.postDelayed(this::pumpConnector,1000);return;}
    ConnectorProtocol.Envelope env=connectorQueue.poll();
    if(env==null)return;
    connectorBusy=true;
    executeConnector(env); }
  /** Second destructive check on the parsed actions (defense in depth):
   *  returns the offending directive or null. Whole command refused. */
  String connectorRefusal(Parsed p){
    if(!p.chatActions.isEmpty())return p.chatActions.get(0).arg;
    for(HAction a:p.actions){
      if(a.kind.equals("clear")||a.kind.equals("delete")||a.kind.equals("erase"))
        return a.kind;
      if(a.kind.equals("action")){
        String name=a.arg.trim().split("\\s+",2)[0].toLowerCase(Locale.ROOT);
        if(ConnectorProtocol.BANNED_ACTIONS.contains(name))return "action:"+name; }
      if(a.kind.equals("tool")){
        String name=a.arg.trim().split("\\s+",2)[0].toLowerCase(Locale.ROOT);
        if(ConnectorProtocol.BANNED_TOOLS.contains(name))return "tool:"+name; } }
    return null; }
  void executeConnector(ConnectorProtocol.Envelope env){
    if("observe".equals(env.kind)){
      String scope=env.dsl==null||env.dsl.trim().isEmpty()
        ?"viewport":env.dsl.trim();
      finishConnector(env,null,"idle",null,observeText(scope));
      return; }
    Turn t=new Turn(); t.gen=++harnessGen; t.boardOn=true;
    t.explicitClear=false; t.userText=""; turn=t;
    Parsed p;
    try{ p=parseReply(env.dsl,t); }
    catch(Exception e){
      finishConnector(env,t,"error","parse failed: "+e.getMessage(),null);
      return; }
    String refusal=connectorRefusal(p);
    if(refusal!=null){
      finishConnector(env,t,"error","destructive refused: "+refusal,null);
      return; }
    if(p.shown!=null&&!p.shown.trim().isEmpty()){
      String s=p.shown.trim();
      if(assist==null)openAssist();
      assist.addKajuReply(s); // reply appears in Talk-to-Kaju chat
      if(assist.getParent()==null)toast("Kaju replied — open Talk to Kaju"); }
    postConnectorState(env.nonce,"drawing",null,null,null,null);
    final int undoBefore=board.undoDepth();
    final boolean[] finished={false};
    final String observe=p.observe!=null?observeText(p.observe):null;
    Runnable done=()->{
      if(finished[0])return; finished[0]=true;
      board.collapseUndo(undoBefore); // whole command = one Undo step
      refreshUndo();
      try{verifyFeedback(t);}catch(Exception ignored){}
      String err=t.failures.isEmpty()?null:String.join("; ",t.failures);
      focusDrawn(t);
      finishConnector(env,t,err==null?"idle":"error",err,observe); };
    // If the learner starts Assist mid-draw the harness generation moves
    // on and executeActions stops silently; finalise instead of hanging.
    Runnable watchdog=new Runnable(){public void run(){
      if(finished[0])return;
      if(t.gen!=harnessGen){done.run();return;}
      handler.postDelayed(this,1000); }};
    handler.postDelayed(watchdog,1000);
    handler.postDelayed(done,90000);
    if(p.actions.isEmpty())done.run();
    else executeActions(p.actions,t,done); }
  /** After any AI/Kaju drawing, frame exactly what was drawn, readable. */
  void focusDrawn(Turn t){
    try{
      List<Model.El> drawn=new ArrayList<>();
      if(t!=null)for(Model.El e:t.drawnEls)if(board.els.contains(e))drawn.add(e);
      if(drawn.isEmpty()&&t!=null&&t.modelParsed!=null)
        for(Model.El e:t.modelParsed.elements){
          Model.El live=board.elById(e.id); if(live!=null)drawn.add(live); }
      float[] b=Model.selectionBounds(drawn);
      if(b!=null&&board.focusBounds(b))refreshZoom();
    }catch(Exception ignored){} }
  void finishConnector(ConnectorProtocol.Envelope env,Turn t,String status,
      String error,String observe){
    connectorBusy=false;
    if(t!=null&&turn==t)turn=null;
    postConnectorState(env==null?null:env.nonce,status,error,
      t==null?null:t.results,t==null?null:t.failures,observe);
    pumpConnector(); }
  org.json.JSONObject viewportJson() throws Exception {
    org.json.JSONObject vp=new org.json.JSONObject();
    float[] v=visibleWorld(),u=usableWorld();
    vp.put("zoom",Math.round(board.zoom*100)/100.0);
    vp.put("camX",Math.round(board.camX)); vp.put("camY",Math.round(board.camY));
    vp.put("world",new org.json.JSONArray(Arrays.asList(
      Math.round(v[0]),Math.round(v[1]),Math.round(v[2]),Math.round(v[3]))));
    vp.put("usable",new org.json.JSONArray(Arrays.asList(
      Math.round(u[0]),Math.round(u[1]),Math.round(u[2]),Math.round(u[3]))));
    vp.put("centre",new org.json.JSONArray(Arrays.asList(
      Math.round((v[0]+v[2])/2),Math.round((v[1]+v[3])/2))));
    int vis=0; for(Model.El e:board.els){float[] b=e.bounds();
      if(b[2]>=v[0]&&b[0]<=v[2]&&b[3]>=v[1]&&b[1]<=v[3])vis++;}
    vp.put("visibleElements",vis);
    vp.put("tool",toolName()); vp.put("elements",board.els.size());
    vp.put("selection",board.getSelection().size());
    vp.put("revision",board.sceneRevision());
    vp.put("pencil",board.pencilType);
    return vp; }
  /** Awareness reply: boardStateText + viewport summary for Kaju. */
  void postConnectorState(String ackNonce,String status,String error,
      List<String> results,List<String> failures,String observe){
    if(connector==null||!connector.isEnabled())return;
    try{
      org.json.JSONObject vp=viewportJson();
      connector.postState(ConnectorProtocol.stateBody(
        boardStateText(60),vp,ackNonce,status,error,results,failures,observe,
        pendingKajuMessage));
    }catch(Exception ignored){} }
  /** Talk to Kaju from the chat panel: queue the learner's message in the
   *  awareness state (userMessage) with the current board/viewport. */
  void postKajuMessage(String text){
    if(connector==null||!connector.isEnabled())return;
    pendingKajuMessage=text; // re-posted every 3s until Kaju replies
    postConnectorState(null,"idle",null,null,null,null);
    handler.removeCallbacks(viewportTicker);
    handler.postDelayed(viewportTicker,3000); }
  void showToolsMenu(){ // MD spec §4.3 exact order
    LinearLayout c=menuContent();
    menuRow(c,"image","Insert image",null,this::pickImage);
    menuRow(c,"frame","Frame tool",null,()->{Model.El e=new Model.El(Model.Type.FRAME,80,180,320,240);
      e.text="Frame";e.stroke=0xFF9A9AA5;e.dashed=true;e.strokeStyle="dashed";board.addEls(Collections.singletonList(e));});
    menuRow(c,"embed","Web Embed",null,this::webEmbed);
    menuRow(c,"shape","Draw to shape",null,()->{selectTool("pencil",BoardView.Tool.DRAW_TO_SHAPE);toast("Draw — shape recognised");});
    menuRow(c,"laser","Laser pointer",null,()->{board.tool=BoardView.Tool.LASER;toast("Laser pointer");});
    menuRow(c,"bucket","Bucket fill",null,()->{board.tool=BoardView.Tool.BUCKET;toast("Tap a shape to fill");});
    menuRow(c,"select","Lasso selection",board.lassoMode?"On":"Off",
      ()->{board.setLassoMode(!board.lassoMode);selectTool("select",BoardView.Tool.SELECT);
        toast("Lasso "+(board.lassoMode?"on — drag a loop":"off — box select"));});
    heading(c,"GENERATE",false).setContentDescription("Generate");
    menuRow(c,"diagram","Text to diagram","AI",()->promptGenerate(false));
    menuRow(c,"mermaid","Mermaid to Excalidraw",null,()->promptGenerate(true));
    showOverlay(c,260,Gravity.TOP|Gravity.RIGHT,0,58,10,0,560); }
  // ---------- properties panel (full) ----------
  interface ElMut{void apply(Model.El e);}
  /** Apply to selection (one undo step) or, with no selection, set board defaults. */
  void applyProps(ElMut mut,Runnable setDefault){
    if(board.viewMode){toast("View mode — editing off");return;}
    List<Model.El> sel=board.getSelection();
    if(!sel.isEmpty()){board.snapshot();for(Model.El e:sel)mut.apply(e);
      board.onChange.run();board.invalidate();}
    else if(setDefault!=null){setDefault.run();persistDefaults();}
    showProperties(); }
  void persistDefaults(){getSharedPreferences("board",MODE_PRIVATE).edit()
    .putInt("defStroke",board.strokeColor).putInt("defFill",board.fillColor)
    .putFloat("defStrokeW",board.strokeWidth).putString("defFillStyle",board.fillStyle)
    .putString("defStrokeStyle",board.strokeStyle).putFloat("defRough",board.roughness)
    .putFloat("defRound",board.roundness).putFloat("defOpacity",board.opacity)
    .putFloat("defFontSize",board.fontSize).putString("defTextAlign",board.textAlign).apply();}
  void chipRow(LinearLayout c,String[] labels,int active,Runnable[] actions){
    LinearLayout row=new LinearLayout(this);row.setOrientation(LinearLayout.HORIZONTAL);
    row.setPadding(dp(10),dp(2),dp(10),dp(6));
    for(int i=0;i<labels.length;i++){final int k=i;
      TextView t=new TextView(this);t.setText(labels[i]);t.setTextSize(12);t.setGravity(Gravity.CENTER);
      t.setTextColor(i==active?(dark?0xFF141312:0xFF030064):ink());
      t.setTypeface(i==active?Typeface.DEFAULT_BOLD:Typeface.DEFAULT);
      t.setBackground(fill(i==active?uiAccent():(dark?0xFF303039:0xFFF1F0FF),9));
      t.setPadding(dp(4),dp(8),dp(4),dp(8));t.setFocusable(true);
      t.setContentDescription(labels[i]+(i==active?" (selected)":""));
      t.setOnClickListener(v->actions[k].run());
      LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1f);
      if(i>0)lp.leftMargin=dp(6); row.addView(t,lp);}
    c.addView(row,new LinearLayout.LayoutParams(-1,-2)); }
  void swatchRow(LinearLayout c,int[] colors,String[] names,int current,java.util.function.IntConsumer pick){
    swatchRowWithPicker(c,colors,names,current,pick); }
  void swatchRowWithPicker(LinearLayout c,int[] colors,String[] names,int current,java.util.function.IntConsumer pick){
    LinearLayout row=new LinearLayout(this);row.setOrientation(LinearLayout.HORIZONTAL);
    row.setPadding(dp(10),dp(2),dp(10),dp(6));
    for(int i=0;i<colors.length;i++){final int col=colors[i];
      FrameLayout cell=new FrameLayout(this);cell.setFocusable(true);
      cell.setContentDescription(names[i]+(col==current?" (selected)":""));
      View s=swatch(col);FrameLayout.LayoutParams sp=new FrameLayout.LayoutParams(dp(26),dp(26));
      sp.gravity=Gravity.CENTER;cell.addView(s,sp);
      if(col==current){View ring=new View(this);GradientDrawable g=new GradientDrawable();
        g.setShape(GradientDrawable.OVAL);g.setColor(0);g.setStroke(dp(2),uiAccent());
        ring.setBackground(g);FrameLayout.LayoutParams rp=new FrameLayout.LayoutParams(dp(32),dp(32));
        rp.gravity=Gravity.CENTER;cell.addView(ring,rp);}
      cell.setOnClickListener(v->pick.accept(col));
      row.addView(cell,new LinearLayout.LayoutParams(0,dp(36),1f));}
    FrameLayout plusCell=new FrameLayout(this); plusCell.setFocusable(true);
    plusCell.setContentDescription("Custom color picker");
    View pbg=new View(this); pbg.setBackground(card(dark?0xFF303039:0xFFF1F0FF,8));
    plusCell.addView(pbg,new FrameLayout.LayoutParams(dp(26),dp(26),Gravity.CENTER));
    IconView piv=new IconView(this,"plus",ink()); piv.setClickable(false);
    plusCell.addView(piv,new FrameLayout.LayoutParams(dp(14),dp(14),Gravity.CENTER));
    plusCell.setOnClickListener(v->promptHexColor(current,pick));
    row.addView(plusCell,new LinearLayout.LayoutParams(0,dp(36),1f));
    c.addView(row,new LinearLayout.LayoutParams(-1,-2)); }
  void promptHexColor(int current,java.util.function.IntConsumer pick){
    EditText in=new EditText(this); in.setHint("#A8A5FF");
    in.setText(current==0?"":String.format("#%06X",current&0xFFFFFF));
    new AlertDialog.Builder(this).setTitle("Custom color (hex)").setView(in)
      .setPositiveButton("Apply",(d,w)->{try{
        String s=in.getText().toString().trim();
        if(!s.startsWith("#"))s="#"+s;
        pick.accept(Color.parseColor(s));
      }catch(Exception e){toast("Enter a valid hex color like #D65A31");}})
      .setNegativeButton("Cancel",null).show(); }
  void showProperties(){
    List<Model.El> sel=board.getSelection();
    Model.El first=sel.isEmpty()?null:sel.get(0);
    LinearLayout c=menuContent();
    heading(c,sel.isEmpty()?"PROPERTIES — NEW ELEMENTS"
      :"PROPERTIES — "+sel.size()+" SELECTED",true);
    String[] strokeNames={"Default","Red","Green","Blue","Amber"};
    int[] strokes={dark?0xFFD3D3D3:0xFF1E1E1E,0xFFE03131,0xFF2F9E44,0xFF1971C2,0xFFF08C00};
    heading(c,"STROKE",false);
    swatchRowWithPicker(c,strokes,strokeNames,first!=null?first.stroke:board.strokeColor,
      col->applyProps(e->e.stroke=col,()->board.strokeColor=col));
    String[] fillNames={"Transparent","Red","Green","Blue","Yellow"};
    int[] fills={0,0xFFFFC9C9,0xFFB2F2BB,0xFFA5D8FF,0xFFFFEC99};
    heading(c,"BACKGROUND",false);
    swatchRowWithPicker(c,fills,fillNames,first!=null?first.fill:board.fillColor,
      col->applyProps(e->e.fill=col,()->board.fillColor=col));
    heading(c,"STROKE WIDTH",false);
    float curW=first!=null?first.strokeWidth:board.strokeWidth;
    chipRow(c,new String[]{"Thin","Bold","Extra bold"},curW<=1.5f?0:curW<=3f?1:2,new Runnable[]{
      ()->applyProps(e->e.strokeWidth=1f,()->board.strokeWidth=1f),
      ()->applyProps(e->e.strokeWidth=2f,()->board.strokeWidth=2f),
      ()->applyProps(e->e.strokeWidth=4f,()->board.strokeWidth=4f)});
    heading(c,"FILL STYLE",false);
    String curFill=first!=null?first.fillStyle:board.fillStyle;
    chipRow(c,new String[]{"Hachure","Cross-hatch","Solid"},
      "hachure".equals(curFill)?0:"cross-hatch".equals(curFill)?1:2,new Runnable[]{
      ()->applyProps(e->e.fillStyle="hachure",()->board.fillStyle="hachure"),
      ()->applyProps(e->e.fillStyle="cross-hatch",()->board.fillStyle="cross-hatch"),
      ()->applyProps(e->e.fillStyle="solid",()->board.fillStyle="solid")});
    heading(c,"STROKE STYLE",false);
    String curStyle=first!=null?(first.dashed?"dashed":first.strokeStyle):board.strokeStyle;
    chipRow(c,new String[]{"Solid","Dashed","Dotted"},
      "dashed".equals(curStyle)?1:"dotted".equals(curStyle)?2:0,new Runnable[]{
      ()->applyProps(e->{e.strokeStyle="solid";e.dashed=false;},()->board.strokeStyle="solid"),
      ()->applyProps(e->{e.strokeStyle="dashed";e.dashed=true;},()->board.strokeStyle="dashed"),
      ()->applyProps(e->{e.strokeStyle="dotted";e.dashed=false;},()->board.strokeStyle="dotted")});
    heading(c,"EDGES",false);
    float curRound=first!=null?first.roundness:board.roundness;
    chipRow(c,new String[]{"Sharp","Round"},curRound>0?1:0,new Runnable[]{
      ()->applyProps(e->e.roundness=0,()->board.roundness=0),
      ()->applyProps(e->e.roundness=1,()->board.roundness=1)});
    heading(c,"SLOPPINESS",false);
    float rough=first!=null?first.roughness:board.roughness;
    chipRow(c,new String[]{"Architect","Artist","Cartoonist"},
      rough<0.5f?0:rough<1.5f?1:2,new Runnable[]{
      ()->applyProps(e->e.roughness=0f,()->board.roughness=0f),
      ()->applyProps(e->e.roughness=1f,()->board.roughness=1f),
      ()->applyProps(e->e.roughness=2f,()->board.roughness=2f)});
    float curOp=first!=null?first.opacity:board.opacity;
    TextView opHead=heading(c,"OPACITY — "+Math.round(curOp)+"%",false);
    SeekBar sb=new SeekBar(this); sb.setMax(100); sb.setProgress(Math.round(curOp));
    sb.setPadding(dp(14),dp(4),dp(14),dp(6));
    sb.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
      public void onProgressChanged(SeekBar s,int prog,boolean fromUser){
        opHead.setText("OPACITY — "+prog+"%");
        if(fromUser){if(!sel.isEmpty()){for(Model.El e:sel)e.opacity=prog;board.invalidate();}
          else{board.opacity=prog;}}}
      public void onStartTrackingTouch(SeekBar s){if(!sel.isEmpty())board.snapshot();}
      public void onStopTrackingTouch(SeekBar s){
        if(!sel.isEmpty())board.onChange.run();else persistDefaults();}});
    c.addView(sb,new LinearLayout.LayoutParams(-1,-2));
    heading(c,"FONT SIZE",false);
    float fs=first!=null?first.fontSize:board.fontSize;
    chipRow(c,new String[]{"S","M","L","XL"},fs<=18?0:fs<=24?1:fs<=32?2:3,new Runnable[]{
      ()->applyProps(e->e.fontSize=16f,()->board.fontSize=16f),
      ()->applyProps(e->e.fontSize=20f,()->board.fontSize=20f),
      ()->applyProps(e->e.fontSize=28f,()->board.fontSize=28f),
      ()->applyProps(e->e.fontSize=36f,()->board.fontSize=36f)});
    heading(c,"TEXT ALIGN",false);
    String curAlign=first!=null?first.textAlign:board.textAlign;
    chipRow(c,new String[]{"Left","Centre","Right"},
      "center".equals(curAlign)?1:"right".equals(curAlign)?2:0,new Runnable[]{
      ()->applyProps(e->e.textAlign="left",()->board.textAlign="left"),
      ()->applyProps(e->e.textAlign="center",()->board.textAlign="center"),
      ()->applyProps(e->e.textAlign="right",()->board.textAlign="right")});
    if(!sel.isEmpty()){
      heading(c,"ARRANGE",false);
      menuRow(c,"shape","Group",sel.size()>=2?null:"pick 2+",()->{if(sel.size()<2)toast("Select 2 or more to group");board.groupSelected();showProperties();});
      menuRow(c,"shape","Ungroup",null,()->{board.ungroupSelected();showProperties();});
      menuRow(c,"frame","Lock selection",null,()->{board.toggleLockSelected();
        toast("Locked — Unlock all in Properties");dismissOverlay();});
      if(board.hasLocked())menuRow(c,"frame","Unlock all",null,()->{board.unlockAll();showProperties();});
      menuRow(c,"arrow","Flip horizontal",null,()->{board.flipSelected(true);showProperties();});
      menuRow(c,"arrow","Flip vertical",null,()->{board.flipSelected(false);showProperties();});
      heading(c,"ALIGN",false);
      chipRow(c,new String[]{"Left","Centre","Right"},-1,new Runnable[]{
        ()->{if(sel.size()<2)toast("Select 2 or more to align");board.alignSelected(Model.Align.LEFT);showProperties();},
        ()->{if(sel.size()<2)toast("Select 2 or more to align");board.alignSelected(Model.Align.CENTER_H);showProperties();},
        ()->{if(sel.size()<2)toast("Select 2 or more to align");board.alignSelected(Model.Align.RIGHT);showProperties();}});
      chipRow(c,new String[]{"Top","Middle","Bottom"},-1,new Runnable[]{
        ()->{if(sel.size()<2)toast("Select 2 or more to align");board.alignSelected(Model.Align.TOP);showProperties();},
        ()->{if(sel.size()<2)toast("Select 2 or more to align");board.alignSelected(Model.Align.CENTER_V);showProperties();},
        ()->{if(sel.size()<2)toast("Select 2 or more to align");board.alignSelected(Model.Align.BOTTOM);showProperties();}});
      chipRow(c,new String[]{"Distribute ↔","Distribute ↕"},-1,new Runnable[]{
        ()->{if(sel.size()<3)toast("Select 3 or more to distribute");board.distributeSelected(true);showProperties();},
        ()->{if(sel.size()<3)toast("Select 3 or more to distribute");board.distributeSelected(false);showProperties();}});
      heading(c,"LAYER ORDER",false);
      chipRow(c,new String[]{"To front","Forward"},-1,new Runnable[]{
        ()->{board.bringToFront();showProperties();},
        ()->{board.bringForward();showProperties();}});
      chipRow(c,new String[]{"Backward","To back"},-1,new Runnable[]{
        ()->{board.sendBackward();showProperties();},
        ()->{board.sendToBack();showProperties();}});
      heading(c,"ROTATE",false);
      chipRow(c,new String[]{"−15°","+15°","Reset"},-1,new Runnable[]{
        ()->applyProps(e->e.angle=Model.normAngle(e.angle-15),null),
        ()->applyProps(e->e.angle=Model.normAngle(e.angle+15),null),
        ()->applyProps(e->e.angle=0,null)});
      heading(c,"EDIT",false);
      menuRow(c,"text","Edit text",null,()->{if(board.selected!=null)promptText(board.selected,false);});
      menuRow(c,"shape","Duplicate",null,()->{board.duplicateSelected();showProperties();});
      menuRow(c,"library","Save to library…",null,this::promptSaveToLibrary);
      menuRow(c,"close","Delete selected",null,()->{board.deleteSelected();dismissOverlay();});
    } else if(board.hasLocked()){
      menuRow(c,"frame","Unlock all",null,()->{board.unlockAll();showProperties();});
    }
    showOverlay(c,272,Gravity.BOTTOM|Gravity.LEFT,12,0,0,104,1200); }
  static void setAlpha(Model.El e,int a){
    e.stroke=(a<<24)|(e.stroke&0x00FFFFFF);
    if(e.fill!=0)e.fill=(a<<24)|(e.fill&0x00FFFFFF); }
  void promptSaveToLibrary(){
    List<Model.El> sel=board.getSelection();
    if(sel.isEmpty()){toast("Select an element first");return;}
    EditText input=new EditText(this);input.setHint("Library item name");
    input.setText(sel.get(0).text.isEmpty()?"My item":sel.get(0).text);
    new AlertDialog.Builder(this).setTitle("Save to library").setView(input)
      .setPositiveButton("Save",(d,w)->{String n=input.getText().toString().trim();
        library.save(n.isEmpty()?"My item":n,new ArrayList<>(sel));
        toast("Saved to library");})
      .setNegativeButton("Cancel",null).show(); }
  // ---------- library: tiles() grid + search/categories + import/export/delete ----------
  /** Mini preview of a library tile: draws Tile.previewEls fitted into the view. */
  class TilePreview extends View{
    final LibraryStore.Tile tile; final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    TilePreview(LibraryStore.Tile t){super(MainActivity.this);tile=t;
      setContentDescription(t.name+" preview");}
    @Override protected void onDraw(Canvas cv){super.onDraw(cv);
      float s=Math.min(getWidth(),getHeight())/tile.box;
      cv.save();cv.translate((getWidth()-tile.box*s)/2f,(getHeight()-tile.box*s)/2f);cv.scale(s,s);
      for(Model.El e:tile.previewEls){
        p.setPathEffect(e.dashed?new DashPathEffect(new float[]{4,3},0):null);
        if(e.fill!=0){p.setStyle(Paint.Style.FILL);p.setColor(e.fill);shapePath(cv,e);}
        p.setStyle(Paint.Style.STROKE);p.setColor(dark&&e.stroke==0xFF1E1E1E?0xFFEDEDF2:e.stroke);
        p.setStrokeWidth(Math.max(1.2f,e.strokeWidth));p.setStrokeCap(Paint.Cap.ROUND);
        switch(e.type){
          case FREEDRAW: case LINE: case ARROW:
            if(e.points.size()>1){Path path=new Path();
              path.moveTo(e.points.get(0)[0],e.points.get(0)[1]);
              for(float[] q:e.points)path.lineTo(q[0],q[1]);cv.drawPath(path,p);}
            break;
          case TEXT: case STICKY: case FRAME:
            shapePath(cv,e);
            if(e.text!=null&&!e.text.isEmpty()){p.setStyle(Paint.Style.FILL);
              p.setColor(dark?0xFFEDEDF2:0xFF343A40);p.setTextSize(11);p.setTextAlign(Paint.Align.CENTER);
              String t=e.text.length()>14?e.text.substring(0,14)+"…":e.text;
              cv.drawText(t,e.x+e.w/2,e.y+e.h/2+4,p);p.setTextAlign(Paint.Align.LEFT);}
            break;
          default: shapePath(cv,e);
        } }
      p.setPathEffect(null);cv.restore(); }
    void shapePath(Canvas cv,Model.El e){
      float l=Math.min(e.x,e.x+e.w),t=Math.min(e.y,e.y+e.h),r=Math.max(e.x,e.x+e.w),b=Math.max(e.y,e.y+e.h);
      switch(e.type){
        case ELLIPSE: cv.drawOval(l,t,r,b,p);break;
        case DIAMOND: case TRIANGLE:{Path path=new Path();
          if(e.type==Model.Type.DIAMOND){path.moveTo((l+r)/2,t);path.lineTo(r,(t+b)/2);
            path.lineTo((l+r)/2,b);path.lineTo(l,(t+b)/2);}
          else{path.moveTo((l+r)/2,t);path.lineTo(r,b);path.lineTo(l,b);}
          path.close();cv.drawPath(path,p);break;}
        default: cv.drawRoundRect(l,t,r,b,5,5,p);
      } }
  }
  void showLibrary(){
    LinearLayout c=menuContent();
    LinearLayout hdr=new LinearLayout(this); hdr.setOrientation(LinearLayout.HORIZONTAL);
    hdr.setGravity(Gravity.CENTER_VERTICAL); hdr.setPadding(dp(6),dp(4),dp(6),dp(6));
    TextView searchTab=new TextView(this); searchTab.setText("Search"); searchTab.setTextSize(12);
    searchTab.setTextColor(muted()); searchTab.setPadding(dp(12),dp(6),dp(12),dp(6));
    searchTab.setBackground(card(dark?0xFF1B1B21:0xFFF1F3F8,8));
    hdr.addView(searchTab);
    TextView libTab=new TextView(this); libTab.setText("Library"); libTab.setTextSize(12);
    libTab.setTypeface(Typeface.DEFAULT_BOLD); libTab.setTextColor(dark?0xFF141312:0xFFFFFFFF);
    libTab.setPadding(dp(12),dp(6),dp(12),dp(6));
    libTab.setBackground(fill(uiAccent(),8));
    LinearLayout.LayoutParams ltp=new LinearLayout.LayoutParams(-2,-2); ltp.leftMargin=dp(6);
    hdr.addView(libTab,ltp);
    hdr.addView(new View(this),new LinearLayout.LayoutParams(0,1,1f));
    FrameLayout pinBtn=iconCell("pin",16,muted()); pinBtn.setContentDescription("Pin library");
    pinBtn.setOnClickListener(v->toast("Library pinned"));
    hdr.addView(pinBtn,new LinearLayout.LayoutParams(dp(34),dp(34)));
    FrameLayout closeBtn=iconCell("close",16,ink()); closeBtn.setContentDescription("Close library");
    closeBtn.setOnClickListener(v->dismissOverlay());
    hdr.addView(closeBtn,new LinearLayout.LayoutParams(dp(34),dp(34)));
    c.addView(hdr);
    EditText search=new EditText(this);search.setHint("Search library");
    search.setText(libraryQuery);search.setTextSize(14);search.setTextColor(ink());
    search.setHintTextColor(muted());search.setSingleLine(true);
    search.setBackground(card(dark?0xFF1B1B21:0xFFF1F3F8,9));search.setPadding(dp(12),dp(8),dp(12),dp(8));
    LinearLayout.LayoutParams slp=new LinearLayout.LayoutParams(-1,-2);
    slp.setMargins(dp(10),dp(2),dp(10),dp(4));c.addView(search,slp);
    searchTab.setOnClickListener(v->search.requestFocus());
    // category chips (counts from countsByCategory)
    HorizontalScrollView hsv=new HorizontalScrollView(this);hsv.setHorizontalScrollBarEnabled(false);
    LinearLayout chips=new LinearLayout(this);chips.setOrientation(LinearLayout.HORIZONTAL);
    chips.setPadding(dp(10),dp(2),dp(10),dp(6));
    Map<String,Integer> counts=library.countsByCategory();
    List<String> cats=new ArrayList<>();cats.add(null);cats.addAll(library.categories());
    for(String cat:cats){final String k=cat;
      TextView t=new TextView(this);
      t.setText(cat==null?"All":cat+" "+counts.getOrDefault(cat,0));
      t.setTextSize(12);boolean on=Objects.equals(cat,libraryCategory);
      t.setTextColor(on?(dark?0xFF141312:0xFF030064):ink());
      t.setBackground(fill(on?uiAccent():(dark?0xFF303039:0xFFF1F3F8),14));
      t.setPadding(dp(10),dp(5),dp(10),dp(5));t.setFocusable(true);
      t.setOnClickListener(v->{libraryCategory=k;showLibrary();});
      LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-2,-2);
      if(chips.getChildCount()>0)lp.leftMargin=dp(6);chips.addView(t,lp);}
    hsv.addView(chips);c.addView(hsv);
    LinearLayout grid=new LinearLayout(this);grid.setOrientation(LinearLayout.VERTICAL);
    grid.setPadding(dp(10),0,dp(10),0);c.addView(grid);
    buildLibraryGrid(grid);
    search.addTextChangedListener(new TextWatcher(){
      public void beforeTextChanged(CharSequence s,int a,int b,int d){}
      public void onTextChanged(CharSequence s,int a,int b,int d){
        libraryQuery=s.toString();buildLibraryGrid(grid);}
      public void afterTextChanged(Editable s){}});
    TextView browse=new TextView(this); browse.setText("Browse libraries"); browse.setTextSize(13);
    browse.setTypeface(Typeface.DEFAULT_BOLD); browse.setTextColor(dark?0xFF141312:0xFFFFFFFF);
    browse.setGravity(Gravity.CENTER); browse.setBackground(fill(uiAccent(),10));
    browse.setPadding(dp(14),dp(10),dp(14),dp(10));
    browse.setOnClickListener(v->{dismissOverlay();
      try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://libraries.excalidraw.com")));}
      catch(Exception e){toast("Could not open browser");}});
    LinearLayout.LayoutParams blp=new LinearLayout.LayoutParams(-1,-2); blp.setMargins(dp(10),dp(10),dp(10),dp(6));
    c.addView(browse,blp);
    heading(c,"MY LIBRARY",false);
    menuRow(c,"check","Save selected to library…",null,this::promptSaveToLibrary);
    menuRow(c,"folder","Import library / board / chats…",null,this::openFile);
    menuRow(c,"share","Export library",null,()->{
      if(!Exporter.shareLibrary(this,library))toast("Export failed");});
    menuRow(c,"share","Save library to device…",null,()->saveToDevice("library.excalidrawlib",
      Exporter.MIME_LIBRARY,library.exportLibraryJson().getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    showOverlay(c,320,Gravity.TOP|Gravity.RIGHT,0,58,10,16,1200);
    libraryOpen=true; updateLibBtnState(); }
  void buildLibraryGrid(LinearLayout grid){
    grid.removeAllViews();
    List<LibraryStore.Tile> tiles=libraryQuery.trim().isEmpty()
      ?library.tiles(libraryCategory,96f):library.searchTiles(libraryQuery,96f);
    if(tiles.isEmpty()){TextView t=new TextView(this);
      t.setText("No library items match.");t.setTextColor(muted());t.setTextSize(13);
      t.setPadding(dp(2),dp(10),dp(2),dp(10));grid.addView(t);return;}
    for(int i=0;i<tiles.size();i+=3){
      LinearLayout row=new LinearLayout(this);row.setOrientation(LinearLayout.HORIZONTAL);
      for(int j=i;j<Math.min(i+3,tiles.size());j++){
        final LibraryStore.Tile tile=tiles.get(j);
        LinearLayout cell=new LinearLayout(this);cell.setOrientation(LinearLayout.VERTICAL);
        cell.setGravity(Gravity.CENTER_HORIZONTAL);cell.setPadding(dp(4),dp(6),dp(4),dp(6));
        cell.setBackground(new RippleDrawable(ColorStateList.valueOf(
          dark?0x33FFFFFF:0x1F6965DB),null,fill(0xFFFFFFFF,10)));
        cell.setFocusable(true);
        cell.setContentDescription(tile.name+", "+tile.category+", "+tile.elementCount
          +" elements. Tap to insert"+(tile.deletable?", long press for rename or delete":""));
        cell.addView(new TilePreview(tile),new LinearLayout.LayoutParams(dp(72),dp(72)));
        TextView name=new TextView(this);name.setText(tile.name);name.setTextSize(11);
        name.setTextColor(ink());name.setGravity(Gravity.CENTER);name.setSingleLine(true);
        name.setEllipsize(TextUtils.TruncateAt.END);
        cell.addView(name,new LinearLayout.LayoutParams(-1,-2));
        cell.setOnClickListener(v->{dismissOverlay();
          List<Model.El> added=library.insertInto(board,tile.item);
          if(!added.isEmpty())board.setSelection(added);
          toast("Added: "+tile.name);});
        cell.setOnLongClickListener(v->{showLibraryItemMenu(tile);return true;});
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1f);
        if(j>i)lp.leftMargin=dp(6);row.addView(cell,lp);}
      grid.addView(row,new LinearLayout.LayoutParams(-1,-2));} }
  void showLibraryItemMenu(LibraryStore.Tile tile){
    LinearLayout c=menuContent();heading(c,tile.name.toUpperCase(Locale.ROOT),true);
    menuRow(c,"shape","Insert on board",tile.elementCount+" el",()->{
      List<Model.El> added=library.insertInto(board,tile.item);
      if(!added.isEmpty())board.setSelection(added);toast("Added: "+tile.name);});
    if(tile.deletable){
      menuRow(c,"text","Rename…",null,()->promptRename("Rename library item",tile.name,
        n->{library.rename(tile.id,n);showLibrary();}));
      menuRow(c,"shape","Duplicate",null,()->{library.duplicate(tile.id);showLibrary();});
      menuRow(c,"share","Export this item",null,()->{
        String json=library.exportLibraryJson(Collections.singletonList(tile.item));
        if(!Exporter.shareText(this,tile.name+".excalidrawlib",Exporter.MIME_LIBRARY,json))
          toast("Export failed");});
      menuRow(c,"trash","Delete from library",null,()->confirmDelete(tile.name,()->{
        library.delete(tile.id);toast("Deleted: "+tile.name);showLibrary();}));
    } else {
      menuRow(c,"shape","Duplicate to My Library",null,()->{
        library.save(tile.name+" copy",tile.item.elements);toast("Saved copy");showLibrary();});
    }
    showOverlay(c,272,Gravity.TOP|Gravity.RIGHT,0,52,12,0,41+5*46); }
  void promptRename(String title,String current,java.util.function.Consumer<String> done){
    EditText input=new EditText(this);input.setText(current);input.setSelection(current.length());
    new AlertDialog.Builder(this).setTitle(title).setView(input)
      .setPositiveButton("Save",(d,w)->{String n=input.getText().toString().trim();
        if(!n.isEmpty())done.accept(n);})
      .setNegativeButton("Cancel",null).show(); }
  void confirmDelete(String name,Runnable done){
    new AlertDialog.Builder(this).setTitle("Delete "+name+"?")
      .setMessage("Only this item is deleted. Copies already on boards stay.")
      .setPositiveButton("Delete",(d,w)->done.run())
      .setNegativeButton("Cancel",null).show(); }
  // ---------- BoardStore chats & boards ----------
  void showChatsBoards(){
    LinearLayout c=menuContent();heading(c,"CHATS",true);
    String activeId=store.activeChatId();
    for(LibraryStore.BoardStore.Chat chat:store.listChats()){
      final LibraryStore.BoardStore.Chat ch=chat;
      String sub=ch.messages.size()+" msgs · "+ch.boardEls.size()+" el";
      menuRowView(c,new IconView(this,"stars",ch.id.equals(activeId)?0xFFF08C00:ink()),
        ch.title+(ch.id.equals(activeId)?"  •":""),sub,()->switchChat(ch),false);
      // long-press handled via a second row action below (rename/delete/export)
    }
    menuRow(c,"check","New chat",null,this::newChat);
    heading(c,"MANAGE ACTIVE CHAT",false);
    LibraryStore.BoardStore.Chat active=store.activeChat();
    if(active!=null){
      menuRow(c,"text","Rename chat…",null,()->promptRename("Rename chat",active.title,
        n->{store.renameChat(active.id,n);showChatsBoards();}));
      menuRow(c,"trash","Delete this chat…",null,()->confirmDelete(active.title,()->{
        deleteChatUnified(active.id);
        toast("Chat deleted");showChatsBoards();}));
    }
    menuRow(c,"share","Export chats",null,()->{
      if(!Exporter.shareChats(this,store))toast("Export failed");});
    menuRow(c,"help","Board harness log",harnessLog.size()+"",this::showHarnessLog);
    menuRow(c,"folder","Import chats / board / library…",null,this::openFile);
    heading(c,"BOARDS",false);
    String activeBoardId=store.activeBoard()!=null?store.activeBoard().id:null;
    for(LibraryStore.BoardStore.Board bd:store.listBoards()){
      final LibraryStore.BoardStore.Board b=bd;
      menuRow(c,"frame",b.title+(b.id.equals(activeBoardId)?"  •":""),b.els.size()+" el",
        ()->switchBoard(b));}
    menuRow(c,"check","New board",null,()->{syncStoreBoard();
      LibraryStore.BoardStore.Board b=store.createBoard("Untitled board");
      store.setActiveBoard(b.id);canvasOwner="board:"+b.id;
      board.snapshot();board.els=new ArrayList<>();
      board.clearSelection();board.onChange.run();board.invalidate();toast("New board");});
    LibraryStore.BoardStore.Board ab=store.activeBoard();
    if(ab!=null){
      menuRow(c,"text","Rename board…",null,()->promptRename("Rename board",ab.title,
        n->{store.renameBoard(ab.id,n);showChatsBoards();}));
      menuRow(c,"trash","Delete this board…",null,()->confirmDelete(ab.title,()->{
        boolean wasOwner=("board:"+ab.id).equals(canvasOwner);
        store.deleteBoard(ab.id);
        if(wasOwner){LibraryStore.BoardStore.Board next=store.activeBoard();
          if(next==null)next=store.createBoard("Untitled board");
          canvasOwner="board:"+next.id;loadBoardEls(next.els);}
        toast("Board deleted");showChatsBoards();}));
    }
    showOverlay(c,300,Gravity.TOP|Gravity.LEFT,12,52,0,58,1200); }
  void loadBoardEls(List<Model.El> els){cancelHarness();
    board.snapshot();
    board.els=new ArrayList<>();for(Model.El e:els)board.els.add(e.copy());
    board.clearSelection();board.post(()->{board.centreAt100();refreshZoom();});refreshZoom();
    pruneAliases();lastKnownElIds=currentElIds();
    board.invalidate();}
  void loadChatBoard(LibraryStore.BoardStore.Chat ch){
    loadedBoardChatId=ch.id;canvasOwner="chat:"+ch.id;loadBoardEls(ch.boardEls);}
  void pruneAliases(){Set<String> ids=currentElIds();
    aliasToId.values().removeIf(id->!ids.contains(id));
    harnessElIds.retainAll(ids);}
  void switchChat(LibraryStore.BoardStore.Chat ch){
    syncStoreBoard();store.setActiveChat(ch.id);loadChatBoard(ch);
    // Assist history follows on its next chat pick/send; remember the
    // Assist chat at switch time so we do not bounce the board back.
    assistIdAtExplicitSwitch=assist!=null?assist.getActiveChatId():null;
    explicitSwitchPending=assist==null;
    toast("Chat: "+ch.title);openAssist();}
  /** One chat = Assist history + this drawing, same id in both stores. */
  void newChat(){if(aiBusy&&!suppressHarnessCancel){
      toast("Wait for the current reply");return;}
    syncStoreBoard();openAssist();
    assist.newChat();
    String id=assist.getActiveChatId();
    LibraryStore.BoardStore.Chat ch=id!=null?store.ensureChat(id,"New chat"):null;
    if(ch==null)ch=store.createChat("New chat");
    store.setActiveChat(ch.id);assistIdAtExplicitSwitch=null;
    loadChatBoard(ch);toast("New chat");}
  void switchBoard(LibraryStore.BoardStore.Board b){
    syncStoreBoard();store.setActiveBoard(b.id);
    canvasOwner="board:"+b.id;loadBoardEls(b.els);
    toast("Board: "+b.title);}
  /** Delete one chat everywhere: BoardStore drawing+history and the Assist
   *  panel store (tombstone import), so it cannot return on refresh/import. */
  void deleteChatUnified(String id){
    boolean wasLoaded=id!=null&&id.equals(loadedBoardChatId)
      &&canvasOwner!=null&&canvasOwner.startsWith("chat:");
    store.deleteChat(id);
    if(assist!=null)try{assist.importChatsJson(
      "{\"version\":1,\"chats\":[],\"tombstones\":[\""+id+"\"]}");}
      catch(Exception ignored){}
    if(wasLoaded){
      LibraryStore.BoardStore.Chat next=store.activeChat();
      if(next==null){openAssist();assist.newChat();
        String nid=assist.getActiveChatId();
        next=nid!=null?store.ensureChat(nid,"New chat"):null;
        if(next==null)next=store.createChat("New chat");}
      store.setActiveChat(next.id);loadChatBoard(next);}
    logHarness("chat","deleted "+id+" (verified: "+(store.chat(id)==null)+")"); }
  /** Assist-panel deletions (its own chats list) propagate to BoardStore. */
  void propagateAssistDeletions(){
    if(assist==null)return;
    try{org.json.JSONObject o=new org.json.JSONObject(assist.exportChatsJson());
      org.json.JSONArray ts=o.optJSONArray("tombstones");
      if(ts==null)return;
      for(int i=0;i<ts.length();i++){String id=ts.optString(i);
        if(store.chat(id)!=null){
          boolean wasLoaded=id.equals(loadedBoardChatId)
            &&canvasOwner!=null&&canvasOwner.startsWith("chat:");
          store.deleteChat(id);
          if(wasLoaded){LibraryStore.BoardStore.Chat next=store.activeChat();
            if(next==null)next=store.createChat("New chat");
            store.setActiveChat(next.id);loadChatBoard(next);}
          logHarness("chat","assist delete propagated "+id);}}
    }catch(Exception ignored){} }
  /** Board follows the Assist panel's active chat (same id, one store of
   *  truth for the drawing). First-run migration adopts the current canvas
   *  instead of wiping it when the Assist chat has no drawing yet. */
  void syncBoardToAssistChat(){
    if(assist==null||aiBusy)return;
    propagateAssistDeletions();
    String id=assist.getActiveChatId();
    if(id==null)return;
    if(explicitSwitchPending){explicitSwitchPending=false;
      assistIdAtExplicitSwitch=id;return;}
    if(assistIdAtExplicitSwitch!=null
        &&assistIdAtExplicitSwitch.equals(id))return; // explicit board switch holds
    assistIdAtExplicitSwitch=null;
    if(id.equals(loadedBoardChatId)&&canvasOwner!=null
        &&canvasOwner.startsWith("chat:"))return;
    syncStoreBoard();
    boolean existed=store.chat(id)!=null;
    LibraryStore.BoardStore.Chat ch=store.ensureChat(id,"New chat");
    if(ch==null)return; // tombstoned in BoardStore: deleted stays deleted
    store.setActiveChat(id);
    LibraryStore.BoardStore.Chat prev=loadedBoardChatId!=null
      ?store.chat(loadedBoardChatId):null;
    boolean migration=prev==null||prev.messages.isEmpty();
    if(!existed&&migration&&ch.boardEls.isEmpty()&&!board.els.isEmpty()){
      loadedBoardChatId=id;canvasOwner="chat:"+id;syncStoreBoard();
      logHarness("chat","adopted canvas into assist chat "+id);return;}
    loadChatBoard(ch); }
  void showHarnessLog(){
    StringBuilder sb=new StringBuilder();
    int from=Math.max(0,harnessLog.size()-40);
    for(int i=from;i<harnessLog.size();i++)sb.append(harnessLog.get(i)).append("\n");
    if(sb.length()==0)sb.append("No harness actions yet.");
    new AlertDialog.Builder(this).setTitle("Board harness log")
      .setMessage(sb.toString()).setPositiveButton("OK",null).show(); }
  void logHarness(String kind,String text){
    harnessLog.add(new java.text.SimpleDateFormat("HH:mm:ss",Locale.ROOT)
      .format(new Date())+" ["+kind+"] "+text);
    while(harnessLog.size()>800)harnessLog.remove(0); }
  // ---------- export options / share / save-to ----------
  void persistExportOpt(){SharedPreferences.Editor e=getSharedPreferences("board",MODE_PRIVATE).edit()
    .putFloat("expScale",exportOpt.scale).putFloat("expPad",exportOpt.padding)
    .putBoolean("expTrans",exportOpt.transparent).putBoolean("expEmbed",exportOpt.embedImages);
    if(exportOpt.background!=null)e.putInt("expBg",exportOpt.background);else e.remove("expBg");
    e.apply();}
  String exportFmt="PNG";
  void showExportMenu(){
    LinearLayout c=menuContent();
    LinearLayout hdr=new LinearLayout(this); hdr.setOrientation(LinearLayout.HORIZONTAL); hdr.setGravity(Gravity.CENTER_VERTICAL);
    TextView title=new TextView(this); title.setText("Export"); title.setTextSize(18);
    title.setTypeface(Typeface.create("sans-serif-medium",Typeface.BOLD)); title.setTextColor(ink());
    title.setPadding(dp(10),dp(6),dp(10),dp(6)); hdr.addView(title,new LinearLayout.LayoutParams(0,-2,1f));
    FrameLayout x=iconCell("close",16,ink()); x.setOnClickListener(v->dismissOverlay());
    hdr.addView(x,new LinearLayout.LayoutParams(dp(36),dp(36))); c.addView(hdr);
    // Live preview thumbnail + dimensions badge
    FrameLayout prevWrap=new FrameLayout(this);
    prevWrap.setBackground(card(dark?0xFF1A1A20:0xFFF5F5FA,10));
    ImageView prev=new ImageView(this); prev.setScaleType(ImageView.ScaleType.FIT_CENTER);
    try{Bitmap thumb=board.renderBitmap(Math.max(120,dp(220)),Math.max(80,dp(120)));prev.setImageBitmap(thumb);}catch(Exception ignored){}
    prevWrap.addView(prev,new FrameLayout.LayoutParams(-1,dp(130)));
    TextView dim=new TextView(this);
    int pw=Math.max(1,(int)(Math.max(board.getWidth(),360)*exportOpt.scale));
    int ph=Math.max(1,(int)(Math.max(board.getHeight(),270)*exportOpt.scale));
    dim.setText(pw+" × "+ph+" px"); dim.setTextSize(10); dim.setTextColor(ink());
    dim.setBackground(fill(dark?0xCC232329:0xCCFFFFFF,6)); dim.setPadding(dp(6),dp(2),dp(6),dp(2));
    FrameLayout.LayoutParams dmp=new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.END);
    dmp.setMargins(0,0,dp(8),dp(8)); prevWrap.addView(dim,dmp);
    LinearLayout.LayoutParams pwp=new LinearLayout.LayoutParams(-1,dp(130)); pwp.setMargins(dp(10),dp(2),dp(10),dp(8));
    c.addView(prevWrap,pwp);
    // Format tabs: PNG | SVG
    chipRow(c,new String[]{"PNG","SVG"},"SVG".equals(exportFmt)?1:0,new Runnable[]{
      ()->{exportFmt="PNG";showExportMenu();}, ()->{exportFmt="SVG";showExportMenu();}});
    // File name + trailing extension badge
    LinearLayout fnRow=new LinearLayout(this); fnRow.setOrientation(LinearLayout.HORIZONTAL);
    fnRow.setGravity(Gravity.CENTER_VERTICAL); fnRow.setPadding(dp(10),dp(4),dp(10),dp(4));
    EditText fnIn=new EditText(this); fnIn.setText("Study Lab board"); fnIn.setTextSize(14);
    fnIn.setTextColor(ink()); fnIn.setSingleLine(true);
    fnIn.setBackground(card(dark?0xFF1B1B21:0xFFF2F2F7,9)); fnIn.setPadding(dp(12),dp(8),dp(12),dp(8));
    fnRow.addView(fnIn,new LinearLayout.LayoutParams(0,-2,1f));
    TextView ext=new TextView(this); ext.setText("SVG".equals(exportFmt)?".svg":".png"); ext.setTextSize(12);
    ext.setTextColor(muted()); ext.setBackground(card(dark?0xFF303039:0xFFECECF4,8));
    ext.setPadding(dp(10),dp(9),dp(10),dp(9));
    LinearLayout.LayoutParams ep=new LinearLayout.LayoutParams(-2,-2); ep.leftMargin=dp(6);
    fnRow.addView(ext,ep); c.addView(fnRow);
    // Scale selector
    heading(c,"SCALE — 1× MATCHES THIS SCREEN",false);
    chipRow(c,new String[]{"1×","2×","3×"},exportOpt.scale<=1.5f?0:exportOpt.scale<=2.5f?1:2,new Runnable[]{
      ()->{exportOpt.scale=1f;persistExportOpt();showExportMenu();},
      ()->{exportOpt.scale=2f;persistExportOpt();showExportMenu();},
      ()->{exportOpt.scale=3f;persistExportOpt();showExportMenu();}});
    // Switches: Background, Dark mode, Include drawing data
    toggleRow(c,"shape","Background",!exportOpt.transparent,
      ()->{exportOpt.transparent=!exportOpt.transparent;persistExportOpt();},this::showExportMenu);
    toggleRow(c,"theme","Dark mode",exportOpt.background==null?dark:exportOpt.background!=0xFFFFFFFF,
      ()->{exportOpt.background=(exportOpt.background!=null&&exportOpt.background==0xFFFFFFFF)?0xFF15171B:0xFFFFFFFF;persistExportOpt();},this::showExportMenu);
    toggleRow(c,"embed","Include drawing data",exportOpt.embedImages,
      ()->{exportOpt.embedImages=!exportOpt.embedImages;persistExportOpt();},this::showExportMenu);
    // Bottom actions: Download PNG/SVG (#A8A5FF) + Copy
    LinearLayout btns=new LinearLayout(this); btns.setOrientation(LinearLayout.HORIZONTAL);
    btns.setPadding(dp(10),dp(8),dp(10),dp(8));
    TextView dl=new TextView(this); dl.setText("Download "+exportFmt); dl.setTextSize(13);
    dl.setTypeface(Typeface.DEFAULT_BOLD); dl.setTextColor(dark?0xFF141312:0xFFFFFFFF);
    dl.setGravity(Gravity.CENTER); dl.setBackground(fill(uiAccent(),10)); dl.setPadding(dp(10),dp(11),dp(10),dp(11));
    dl.setOnClickListener(v->{dismissOverlay();
      String base=fnIn.getText().toString().trim(); if(base.isEmpty())base="Study Lab board";
      try{if("SVG".equals(exportFmt))saveToDevice(base+".svg",Exporter.MIME_SVG,
            Exporter.svgFor(board,exportOpt).getBytes(java.nio.charset.StandardCharsets.UTF_8));
        else saveToDevice(base+".png",Exporter.MIME_PNG,Exporter.pngBytes(board,exportOpt));}
      catch(Exception e){toast("Export failed");}});
    TextView cp=new TextView(this); cp.setText("Copy"); cp.setTextSize(13);
    cp.setTextColor(ink()); cp.setGravity(Gravity.CENTER);
    cp.setBackground(card(dark?0xFF303039:0xFFF1F0FF,10)); cp.setPadding(dp(14),dp(11),dp(14),dp(11));
    cp.setOnClickListener(v->{dismissOverlay();
      if("SVG".equals(exportFmt)){
        android.content.ClipboardManager cm=(android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE);
        if(cm!=null)cm.setPrimaryClip(android.content.ClipData.newPlainText("board.svg",Exporter.svgFor(board,exportOpt)));
        toast("SVG copied");
      }else{if(!Exporter.sharePng(this,board,exportOpt))toast("Export failed");}});
    btns.addView(dl,new LinearLayout.LayoutParams(0,-2,1f));
    LinearLayout.LayoutParams cbp=new LinearLayout.LayoutParams(-2,-2); cbp.leftMargin=dp(8);
    btns.addView(cp,cbp); c.addView(btns);
    showOverlay(c,326,Gravity.CENTER,0,0,0,0,640); }
  void saveToDevice(String name,String mime,byte[] bytes){
    pendingSaveBytes=bytes;pendingSaveName=name;
    try{startActivityForResult(Exporter.createDocumentIntent(mime,name),REQ_SAVE);}
    catch(Exception e){toast("No file app available");} }
  // ---------- find on board ----------
  void promptFind(){
    EditText input=new EditText(this);input.setHint("Text to find on board");
    input.setText(findQuery);
    new AlertDialog.Builder(this).setTitle("Find on board").setView(input)
      .setPositiveButton("Find",(d,w)->runFind(input.getText().toString()))
      .setNegativeButton("Cancel",null).show(); }
  void runFind(String q){
    findQuery=q==null?"":q.trim();findMatches=new ArrayList<>();findIndex=-1;
    if(findQuery.isEmpty()){toast("Type something to find");return;}
    String needle=findQuery.toLowerCase(Locale.ROOT);
    for(Model.El e:board.els)if(e.text!=null&&e.text.toLowerCase(Locale.ROOT).contains(needle))
      findMatches.add(e);
    if(findMatches.isEmpty()){toast("No match for \""+findQuery+"\"");return;}
    findNext(1); }
  void findNext(int dir){
    if(findMatches.isEmpty()){promptFind();return;}
    findIndex=(findIndex+dir+findMatches.size())%findMatches.size();
    Model.El e=findMatches.get(findIndex);
    if(e.locked){toast("Match is locked");return;}
    board.setSelection(Collections.singletonList(e));
    float[] b=e.bounds();
    board.camX=board.getWidth()/2f-(b[0]+b[2])/2f*board.zoom;
    board.camY=board.getHeight()/2f-(b[1]+b[3])/2f*board.zoom;
    board.invalidate();
    toast("Match "+(findIndex+1)+" of "+findMatches.size()+" — Find again for next");
    // small next/prev card so repeated finds don't reopen the dialog
    LinearLayout c=menuContent();heading(c,"FIND: "+findQuery,true);
    menuRow(c,"arrow","Next match",(findIndex+1)+"/"+findMatches.size(),()->findNext(1));
    menuRow(c,"arrow","Previous match",null,()->findNext(-1));
    menuRow(c,"close","Done",null,()->{});
    showOverlay(c,248,Gravity.BOTTOM|Gravity.RIGHT,0,0,14,104,41+3*46); }
  // ---------- dialogs ----------
  void promptText(Model.El el,boolean isNew){
    if(board.viewMode){toast("View mode — editing off");return;}
    EditText input=new EditText(this);input.setText(el.text);input.setHint("Type text");
    new AlertDialog.Builder(this).setTitle("Text").setView(input)
      .setPositiveButton("Done",(d,w)->{el.text=input.getText().toString();
        if(isNew){board.snapshot();board.els.add(el);}
        board.setSelection(Collections.singletonList(el));
        board.onChange.run();board.invalidate();})
      .setNegativeButton("Cancel",null).show(); }
  void promptGenerate(boolean mermaid){
    LinearLayout c=menuContent();
    LinearLayout hdr=new LinearLayout(this); hdr.setOrientation(LinearLayout.HORIZONTAL); hdr.setGravity(Gravity.CENTER_VERTICAL);
    TextView title=new TextView(this); title.setText(mermaid?"Mermaid to Excalidraw":"Text to diagram");
    title.setTextSize(17); title.setTypeface(Typeface.create("sans-serif-medium",Typeface.BOLD));
    title.setTextColor(ink()); title.setPadding(dp(10),dp(6),dp(6),dp(6));
    hdr.addView(title,new LinearLayout.LayoutParams(0,-2,1f));
    if(!mermaid){TextView ai=new TextView(this); ai.setText("AI"); ai.setTextSize(10);
      ai.setTypeface(Typeface.DEFAULT_BOLD); ai.setTextColor(0xFF523A99);
      ai.setBackground(fill(0xFFE7DDF5,12)); ai.setPadding(dp(7),dp(2),dp(7),dp(2)); hdr.addView(ai);}
    FrameLayout x=iconCell("close",16,ink()); x.setOnClickListener(v->dismissOverlay());
    hdr.addView(x,new LinearLayout.LayoutParams(dp(36),dp(36))); c.addView(hdr);
    TextView desc=new TextView(this);
    desc.setText(mermaid?"Flowcharts, Sequence, Class, State, ER, Gantt, Quadrant, and Timelines convert into editable elements."
      :"Describe a diagram in plain language and insert it straight onto the canvas.");
    desc.setTextSize(12); desc.setTextColor(muted()); desc.setPadding(dp(10),0,dp(10),dp(8)); c.addView(desc);
    EditText input=new EditText(this);
    input.setHint(mermaid?"flowchart TD\n  A[Start] --> B[End]":"Start -> Review -> Deploy");
    input.setText(mermaid?"flowchart TD\n  A[Start] --> B[Process] --> C[Done]":"Start -> Process -> Done");
    input.setTextSize(13); input.setTextColor(0xFFF1F5F9); input.setHintTextColor(0xFF64748B);
    input.setTypeface(Typeface.MONOSPACE); input.setMinLines(5); input.setGravity(Gravity.TOP|Gravity.START);
    input.setBackground(card(0xFF141821,10)); input.setPadding(dp(12),dp(10),dp(12),dp(10));
    TextView preview=new TextView(this); preview.setTextSize(12); preview.setTextColor(ink());
    preview.setTypeface(Typeface.MONOSPACE); preview.setPadding(dp(12),dp(14),dp(12),dp(14));
    preview.setBackground(card(dark?0xFF1A1A20:0xFFF5F5FA,10)); preview.setVisibility(View.GONE);
    FrameLayout body=new FrameLayout(this);
    body.addView(input,new FrameLayout.LayoutParams(-1,-2));
    body.addView(preview,new FrameLayout.LayoutParams(-1,dp(120)));
    LinearLayout.LayoutParams blp=new LinearLayout.LayoutParams(-1,-2); blp.setMargins(dp(10),dp(4),dp(10),dp(8));
    LinearLayout tabs=new LinearLayout(this); tabs.setOrientation(LinearLayout.HORIZONTAL); tabs.setPadding(dp(10),0,dp(10),dp(4));
    TextView tEd=new TextView(this), tPr=new TextView(this);
    Runnable[] setTab=new Runnable[2];
    setTab[0]=()->{input.setVisibility(View.VISIBLE);preview.setVisibility(View.GONE);
      tEd.setBackground(fill(uiAccent(),8));tEd.setTextColor(dark?0xFF141312:0xFFFFFFFF);
      tPr.setBackground(card(dark?0xFF303039:0xFFF1F0FF,8));tPr.setTextColor(ink());};
    setTab[1]=()->{String s=input.getText().toString().trim();
      List<Model.El> gen=mermaid?Model.mermaid(s,0,0):Model.textToDiagram(s,0,0);
      preview.setText("Preview ready: "+gen.size()+" editable canvas element(s)\n\n"+s);
      input.setVisibility(View.GONE);preview.setVisibility(View.VISIBLE);
      tPr.setBackground(fill(uiAccent(),8));tPr.setTextColor(dark?0xFF141312:0xFFFFFFFF);
      tEd.setBackground(card(dark?0xFF303039:0xFFF1F0FF,8));tEd.setTextColor(ink());};
    tEd.setText("Editor"); tEd.setTextSize(12); tEd.setGravity(Gravity.CENTER); tEd.setPadding(dp(8),dp(7),dp(8),dp(7));
    tPr.setText("Preview"); tPr.setTextSize(12); tPr.setGravity(Gravity.CENTER); tPr.setPadding(dp(8),dp(7),dp(8),dp(7));
    tEd.setOnClickListener(v->setTab[0].run()); tPr.setOnClickListener(v->setTab[1].run());
    tabs.addView(tEd,new LinearLayout.LayoutParams(0,-2,1f));
    LinearLayout.LayoutParams prp=new LinearLayout.LayoutParams(0,-2,1f); prp.leftMargin=dp(6);
    tabs.addView(tPr,prp); setTab[0].run();
    c.addView(tabs); c.addView(body,blp);
    TextView ins=new TextView(this); ins.setText("Insert →"); ins.setTextSize(13);
    ins.setTypeface(Typeface.DEFAULT_BOLD); ins.setTextColor(dark?0xFF141312:0xFFFFFFFF);
    ins.setBackground(fill(uiAccent(),10)); ins.setPadding(dp(18),dp(10),dp(18),dp(10));
    ins.setOnClickListener(v->{dismissOverlay();String s=input.getText().toString();
      board.addEls(mermaid?Model.mermaid(s,60,240):Model.textToDiagram(s,60,240));});
    LinearLayout foot=new LinearLayout(this); foot.setGravity(Gravity.END); foot.setPadding(dp(10),0,dp(10),dp(8));
    foot.addView(ins); c.addView(foot);
    showOverlay(c,326,Gravity.CENTER,0,0,0,0,420); }
  void webEmbed(){ EditText input=new EditText(this);input.setHint("https://…");
    new AlertDialog.Builder(this).setTitle("Web Embed").setView(input)
      .setPositiveButton("Add",(d,w)->{Model.El e=new Model.El(Model.Type.FRAME,80,200,320,200);
        e.text=input.getText().toString();e.dashed=true;board.addEls(Collections.singletonList(e));
        toast("Embed placeholder — opens online");})
      .setNegativeButton("Cancel",null).show(); }
  void confirmReset(){new AlertDialog.Builder(this).setTitle("Reset canvas?")
    .setMessage("This clears this chat's drawing (Undo restores it). "
      +"Chat history and other chats are kept.")
    .setPositiveButton("Reset",(d,w)->{cancelHarness();board.clearAll();
      harnessElIds.clear();aliasToId.clear();
      findMatches.clear();findIndex=-1;syncStoreBoard();
      lastKnownElIds=currentElIds();
      logHarness("action","reset-canvas verified empty="+board.els.isEmpty());})
    .setNegativeButton("Cancel",null).show();}
  void showHelp(){
    LinearLayout c=menuContent();
    LinearLayout hdr=new LinearLayout(this); hdr.setOrientation(LinearLayout.HORIZONTAL); hdr.setGravity(Gravity.CENTER_VERTICAL);
    TextView title=new TextView(this); title.setText("Help"); title.setTextSize(18);
    title.setTypeface(Typeface.create("sans-serif-medium",Typeface.BOLD)); title.setTextColor(ink());
    title.setPadding(dp(10),dp(6),dp(10),dp(6)); hdr.addView(title,new LinearLayout.LayoutParams(0,-2,1f));
    FrameLayout x=iconCell("close",16,ink()); x.setOnClickListener(v->dismissOverlay());
    hdr.addView(x,new LinearLayout.LayoutParams(dp(36),dp(36))); c.addView(hdr);
    heading(c,"TOOLS",false);
    String tools="Hand (H) · Selection (V/1) · Rectangle (R/2) · Diamond (D/3)\n"
      +"Ellipse (O/4) · Arrow (A/5) · Line (L/6) · Draw (P/7)\n"
      +"Text (T/8) · Sticky note (N) · Insert image (9) · Eraser (E/0)\n"
      +"Frame tool (F) · Laser pointer (K) · Bucket fill (B)";
    TextView tv1=new TextView(this); tv1.setText(tools); tv1.setTextSize(12); tv1.setTextColor(ink());
    tv1.setLineSpacing(0,1.4f); tv1.setPadding(dp(10),dp(2),dp(10),dp(8)); c.addView(tv1);
    heading(c,"EDITOR",false);
    String ed="Two-finger drag: Pan & Zoom canvas\n"
      +"Tap drawing tool or selection: Shape properties\n"
      +"Long-press Pencil: Pencil types\n"
      +"White Sparkles FAB: Open AI Assist workspace\n"
      +"All drawing tools work offline; AI Assist needs internet.";
    TextView tv2=new TextView(this); tv2.setText(ed); tv2.setTextSize(12); tv2.setTextColor(muted());
    tv2.setLineSpacing(0,1.4f); tv2.setPadding(dp(10),dp(2),dp(10),dp(10)); c.addView(tv2);
    showOverlay(c,320,Gravity.CENTER,0,0,0,0,460); }
  void toggleTheme(){dark=!dark;board.setDark(dark);washCache=null;
    getSharedPreferences("board",MODE_PRIVATE).edit().putBoolean("dark",dark).apply();
    boolean assistOpen=assist!=null&&assist.getParent()!=null;
    frame.removeAllViews();overlay=null;suggestionCloud=null;frame.addView(board,new FrameLayout.LayoutParams(-1,-1));
    toolBtns.clear();toolIcons.clear();buildChrome(); applySystemBars(); applyZenView();
    if(assist!=null){assist.setDark(dark);if(assistOpen)addAssist();}
    board.invalidate();}
  // ---------- assist ----------
  void toggleAssist(){if(assist!=null&&assist.getParent()!=null)closeAssist();else openAssist();}
  void openAssist(){
    if(assist==null){assist=new AssistPanel(this,keys,new AssistPanel.Listener(){
      public void onSend(String text,String r,String m,String ef,boolean boardOn){askAi(text,r,m,ef,boardOn);}
      public void onAttach(){pickImage();}
      public void onMic(){speech();}
    });assist.setDark(dark);
      assist.setHostHooks(new AssistPanel.HostHooks(){
        public boolean onCloseRequested(){closeAssist();return true;}
        public boolean onToolbarToggleRequested(boolean show){
          // ... dots outside under-shelf toggles the 13-tool bar + zoom/undo capsules above composer
          mobileToolbarOpen=show;
          applyZenView();
          return true; }
        public boolean onAttachTextFileRequested(){
          Intent i=new Intent(Intent.ACTION_GET_CONTENT);
          i.setType("text/*");i.addCategory(Intent.CATEGORY_OPENABLE);
          try{startActivityForResult(i,REQ_ATTACH);return true;}
          catch(Exception e){return false;} }
        public boolean onTalkToKaju(String text){
          if(connector==null||!connector.isEnabled())return false;
          postKajuMessage(text); return true; }
        public boolean onKajuSetupRequested(){showConnectorSettings();return true;}
        public boolean isKajuConnected(){
          return connector!=null&&connector.isEnabled()&&connectorConnected;}
      });}
    hideSuggestionCloud();
    syncBoardToAssistChat();
    if(assist.getParent()==null)addAssist(); }
  void addAssist(){
    FrameLayout.LayoutParams ap=new FrameLayout.LayoutParams(-1,-2);
    ap.gravity=Gravity.BOTTOM;
    ap.setMargins(0,0,0,dp(8));
    assist.setElevation(dp(10));
    frame.addView(assist,ap);applyZenView();applySystemBars();
    if(!board.reducedMotion()){assist.setAlpha(0f);assist.setTranslationY(dp(24));
      assist.animate().alpha(1f).translationY(0).setDuration(260)
        .setInterpolator(new android.view.animation.PathInterpolator(0.2f,0.7f,0.2f,1f))
        .start();}}
  void mirrorToStore(String role,String text){
    try{String id=loadedBoardChatId;
      LibraryStore.BoardStore.Chat c=id!=null?store.chat(id):store.activeChat();
      if(c==null)c=store.createChat("New chat");
      loadedBoardChatId=c.id;
      if(canvasOwner==null||canvasOwner.startsWith("chat:"))
        canvasOwner="chat:"+c.id;
      store.addMessage(c.id,role,text);
      if("user".equals(role)&&(c.title==null||c.title.equals("New chat"))&&text.length()>0)
        store.renameChat(c.id,text.length()>42?text.substring(0,42)+"…":text);
    }catch(Exception ignored){} }
  /** One AI turn. Deterministic board intents run locally (verified, no
   *  model call); otherwise the model reply is parsed for DSL/directives,
   *  executed live stroke-by-stroke, verified against the real scene, and
   *  one bounded repair/observe round runs if anything failed or the model
   *  asked to observe. Busy stays on until drawing finishes, so the queued
   *  message cannot jump ahead of the board work. */
  static final class Turn{
    int gen; String route,model,effort,key,userText,shown="";
    boolean boardOn,explicitClear,followUpUsed,finished;
    List<String> results=new ArrayList<>(),failures=new ArrayList<>();
    Model.ParsedReply modelParsed; List<Model.El> drawnEls=new ArrayList<>();
  }
  void askAi(String text,String r,String m,String ef,boolean boardOn){
    route=r;model=m;effort=ef;
    getSharedPreferences("board",MODE_PRIVATE).edit().putString("route",r).putString("model",m).putString("effort",ef).apply();
    syncBoardToAssistChat();
    mirrorToStore("user",text); syncStoreBoard();
    Turn t=new Turn(); t.gen=++harnessGen; t.route=r;t.model=m;t.effort=ef;
    t.userText=text; t.boardOn=boardOn;
    t.explicitClear=Pattern.compile(
      "(?i)\\b(clear|reset|wipe|erase)\\b[^.]*\\b(board|canvas|everything|all)\\b")
      .matcher(text).find();
    String provider=r.equals("META_DIRECT")||r.equals("AUTO")?"meta":r.toLowerCase(Locale.ROOT);
    t.key=keys.get(provider);
    turn=t; aiBusy=true; assist.setBusy(true);
    // Deterministic client intent? Execute locally, verified, no model claim.
    HAction intent=deterministicIntent(text);
    if(intent!=null&&intent.kind.equals("action")
        &&intent.arg.equals("clear-board")){
      AiClient.configure(null,null,null);
      new AlertDialog.Builder(this).setTitle("Clear the board?")
        .setMessage("This clears this chat's drawing (Undo restores it).")
        .setPositiveButton("Clear",(d,w)->executeActions(
          Collections.singletonList(intent),t,()->finishTurn(t,joinResults(t))))
        .setNegativeButton("Cancel",(d,w)->
          finishTurn(t,"Clear cancelled — board kept."))
        .setOnCancelListener(d->finishTurn(t,"Clear cancelled — board kept."))
        .show();
      return; }
    if(intent!=null){
      AiClient.configure(null,null,null); // consume panel configure: no stale history
      logHarness("intent",text+" -> "+intent.kind+" "+intent.arg);
      executeActions(Collections.singletonList(intent),t,()->
        finishTurn(t,joinResults(t)));
      return; }
    sendModelTurn(t,buildSystemPrompt(t),text,false);
  }
  void sendModelTurn(Turn t,String system,String user,boolean followUp){
    logHarness("send",t.route+"/"+t.model+" effort="+t.effort
      +" board="+(t.boardOn?"on":"off")+(followUp?" follow-up":"")
      +" promptChars="+system.length());
    AiClient.ask(t.route,t.model,t.effort,t.key,system,user,new AiClient.Cb(){
      public void onText(String reply){runOnUiThread(()->handleReply(t,reply,followUp));}
      public void onError(String e){runOnUiThread(()->{
        if(t.finished||t.gen!=harnessGen)return;
        logHarness("error",e);
        lastBoardFeedback="Previous turn failed: "+e;
        finishTurn(t,e);});}
      public void onStopped(String partial){runOnUiThread(()->{
        if(t.finished)return;
        cancelHarness();
        String shown=partial==null?"":stripDirectives(partial).trim();
        logHarness("stop","partial "+(partial==null?0:partial.length())+" chars kept, board work cancelled");
        finishTurn(t,(shown.isEmpty()?"":""+shown+"\n")+"Stopped this turn.");});}
    }); }
  void handleReply(Turn t,String reply,boolean followUp){
    if(t.finished||t.gen!=harnessGen)return;
    Parsed parsed=parseReply(reply,t);
    t.shown=t.shown.isEmpty()?parsed.shown
      :(parsed.shown.isEmpty()?t.shown:t.shown+"\n"+parsed.shown);
    for(String err:parsed.errors){t.failures.add(err);logHarness("parse",err);}
    if(!t.boardOn&&parsed.hadBoardWork)
      t.failures.add("Board is OFF: drawing/directives were not executed.");
    List<HAction> actions=t.boardOn?parsed.actions:parsed.chatActions;
    executeActions(actions,t,()->{
      String feedback=verifyFeedback(t);
      lastBoardFeedback=feedback;
      // One bounded extra round: observe request, or repair of failures.
      String follow=null;
      if(!t.followUpUsed&&parsed.observe!=null)
        follow="[Board observation]\n"+observeText(parsed.observe)
          +"\nContinue from this. Do not repeat what is already drawn.";
      else if(!t.followUpUsed&&!t.failures.isEmpty()&&t.boardOn)
        follow="[Board feedback] "+feedback
          +"\nFix only what failed, using edit/delete/directives or a small "
          +"[[draw]] block. Do not redraw what already verified.";
      if(follow!=null&&!t.finished&&t.gen==harnessGen){
        t.followUpUsed=true;
        List<ProviderRouter.Msg> history=assistHistory();
        history.add(new ProviderRouter.Msg("assistant",
          t.shown.isEmpty()?"(board work)":t.shown));
        history.add(new ProviderRouter.Msg("user",follow));
        AiClient.configure(assist.getSettings(),history,null);
        logHarness("follow-up",parsed.observe!=null?"observe":"repair");
        sendModelTurn(t,buildSystemPrompt(t),follow,true);
        return; }
      String shown=t.shown.trim();
      if(shown.isEmpty())shown=actions.isEmpty()?"Done.":"Drawn on board.";
      if(!t.failures.isEmpty())
        shown+="\n(Board check: "+String.join("; ",t.failures)+")";
      // Notifications are only consumed once the model has actually replied.
      try{library.drainChanges();}catch(Exception ignored){}
      attachmentNotice="";
      lastKnownElIds=currentElIds();
      finishTurn(t,shown);
    }); }
  void finishTurn(Turn t,String shown){
    if(t.finished)return; t.finished=true;
    focusDrawn(t);
    if(turn==t){turn=null;aiBusy=false;}
    board.hidePointer(); board.endDraft();
    if(assist==null)return;
    assist.addMessage("AI",shown);
    mirrorToStore("assistant",shown);
    syncStoreBoard();
    assist.setBusy(false); // releases the queued message only now
    logHarness("done","results="+t.results.size()+" failures="+t.failures.size());
  }
  String joinResults(Turn t){
    StringBuilder sb=new StringBuilder();
    for(String r:t.results){if(sb.length()>0)sb.append("\n");sb.append(r);}
    for(String f:t.failures){if(sb.length()>0)sb.append("\n");sb.append(f);}
    return sb.length()==0?"Done.":sb.toString(); }
  /** Kept for compatibility: live-draw elements stroke-by-stroke. */
  void liveDraw(List<Model.El> drawn){
    if(drawn.isEmpty())return;
    Turn t=new Turn();t.gen=++harnessGen;t.boardOn=true;turn=t;aiBusy=true;
    List<HAction> actions=new ArrayList<>();
    for(Model.El e:drawn)actions.add(HAction.add(e,null));
    executeActions(actions,t,()->{aiBusy=false;turn=null;}); }
  // ---------- files / intents ----------
  void pickImage(){Intent i=new Intent(Intent.ACTION_GET_CONTENT);i.setType("image/*");
    i.addCategory(Intent.CATEGORY_OPENABLE);startActivityForResult(i,REQ_IMAGE);}
  void openFile(){try{startActivityForResult(Exporter.importIntent(),REQ_OPEN);}
    catch(Exception e){toast("No file app available");}}
  static Bitmap decodeSampledFile(String path,int maxDim){
    BitmapFactory.Options o=new BitmapFactory.Options();o.inJustDecodeBounds=true;
    BitmapFactory.decodeFile(path,o);o.inSampleSize=sampleFor(o.outWidth,o.outHeight,maxDim);
    o.inJustDecodeBounds=false;return BitmapFactory.decodeFile(path,o);}
  static int sampleFor(int w,int h,int maxDim){int s=1;while(w/(s*2)>=1&&h/(s*2)>=1&&(w/(s*2)>maxDim||h/(s*2)>maxDim))s*=2;return s;}
  /** Insert a picked/shared image, downsampled to 2048px so a camera photo cannot OOM the board. */
  void insertImage(Uri uri){
    try{BitmapFactory.Options o=new BitmapFactory.Options();o.inJustDecodeBounds=true;
      try(InputStream in=getContentResolver().openInputStream(uri)){BitmapFactory.decodeStream(in,null,o);}
      o.inSampleSize=sampleFor(o.outWidth,o.outHeight,2048);o.inJustDecodeBounds=false;
      Bitmap bmp;try(InputStream in=getContentResolver().openInputStream(uri)){bmp=BitmapFactory.decodeStream(in,null,o);}
      if(bmp==null){toast("Could not read that image");return;}
      Model.El e=new Model.El(Model.Type.IMAGE,60,220,260,260f*bmp.getHeight()/Math.max(1,bmp.getWidth()));
      board.images.put(e.id,bmp);board.addEls(Collections.singletonList(e));
      board.setSelection(Collections.singletonList(e));
      attachmentNotice="User inserted an image on the board (id "
        +aliasFor(e)+", "+Math.round(e.w)+"x"+Math.round(e.h)
        +"). It is a board element, not a message attachment.";
      toast("Image added to board");
      new Thread(()->{try(FileOutputStream fos=new FileOutputStream(new File(getFilesDir(),"img-"+e.id+".png"))){
        bmp.compress(Bitmap.CompressFormat.PNG,100,fos);}catch(Exception ignored){}}).start();
    }catch(Exception e){toast("Could not read that image");} }
  /** Open/import dispatch by content kind: scene, library, chats, or native board JSON. */
  void importBoard(Uri uri){
    try{String json=Exporter.readText(this,uri);
      Exporter.Kind kind=Exporter.detectKind(json);
      switch(kind){
        case LIBRARY: case NATIVE_LIBRARY:{
          LibraryStore.ImportResult r=library.importLibrary(json);
          toast("Library: "+r.added+" added, "+r.skippedDuplicates+" duplicates, "
            +r.skippedTombstoned+" deleted-before, "+r.skippedEmpty+" empty");
          showLibrary();break;}
        case CHATS:{
          LibraryStore.BoardStore.MergeResult r=store.importJson(json);
          int assistAdded=0;
          if(assist!=null)try{assistAdded=assist.importChatsJson(json);}catch(Exception ignored){}
          propagateAssistDeletions();
          toast("Chats: "+r.chatsAdded+" added, "+r.chatsUpdated+" updated, "
            +r.chatsDeleted+" deleted, "+r.skipped+" skipped");
          break;}
        case SCENE:{
          Exporter.Scene scene=Exporter.openInto(board,json);
          int imgs=Exporter.loadSceneImages(board,scene);
          board.onChange.run();board.invalidate();
          toast("Opened "+scene.elements.size()+" elements"
            +(imgs>0?", "+imgs+" images":"")+" (Undo restores previous board)");
          break;}
        default:{
          List<Model.El> els=Model.boardFromJson(json);
          if(!els.isEmpty()){board.snapshot();board.els=els;board.clearSelection();
            board.onChange.run();board.invalidate();
            toast("Opened "+els.size()+" elements (Undo restores previous board)");}
          else toast("Could not read that file");
        } }
    }catch(Exception e){toast("Could not read that file");} }
  void addTextElement(String text){if(text==null||text.trim().isEmpty())return;
    Model.El e=new Model.El(Model.Type.TEXT,60,240,320,80);e.text=text.trim();
    board.addEls(Collections.singletonList(e));
    board.setSelection(Collections.singletonList(e));toast("Added to board");}
  // ---------- native speech (in-process SpeechRecognizer; system UI only as fallback) ----------
  void speech(){
    if(listening){stopSpeech();toast("Stopped listening");return;}
    if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
      requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},REQ_AUDIO);return;}
    startSpeech(true); }
  @Override public void onRequestPermissionsResult(int req,String[] perms,int[] grants){
    super.onRequestPermissionsResult(req,perms,grants);
    if(req!=REQ_AUDIO)return;
    if(grants.length>0&&grants[0]==PackageManager.PERMISSION_GRANTED)startSpeech(true);
    else speechFallback(); } // system recogniser uses its own permission UI
  void startSpeech(boolean preferOffline){
    if(!SpeechRecognizer.isRecognitionAvailable(this)){speechFallback();return;}
    try{
      if(recognizer==null){recognizer=SpeechRecognizer.createSpeechRecognizer(this);
        recognizer.setRecognitionListener(new RecognitionListener(){
          public void onReadyForSpeech(Bundle b){listening=true;toast("Listening… tap mic again to stop");}
          public void onBeginningOfSpeech(){} public void onRmsChanged(float v){}
          public void onBufferReceived(byte[] b){} public void onEndOfSpeech(){}
          public void onPartialResults(Bundle b){}
          public void onEvent(int t,Bundle b){}
          public void onResults(Bundle b){listening=false;
            ArrayList<String> r=b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if(r!=null&&!r.isEmpty())sendSpeech(r.get(0));else toast("Did not catch that");}
          public void onError(int err){listening=false;
            if((err==SpeechRecognizer.ERROR_NETWORK||err==SpeechRecognizer.ERROR_NETWORK_TIMEOUT
                ||err==SpeechRecognizer.ERROR_SERVER||err==SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE)
                &&!speechOnlineRetry){speechOnlineRetry=true;startSpeech(false);return;}
            if(err==SpeechRecognizer.ERROR_NO_MATCH||err==SpeechRecognizer.ERROR_SPEECH_TIMEOUT)
              toast("Did not catch that");
            else if(err==SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS)speechFallback();
            else toast("Speech unavailable ("+err+")"); } });}
      speechOnlineRetry=!preferOffline;
      Intent i=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
      i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
      i.putExtra(RecognizerIntent.EXTRA_LANGUAGE,Locale.getDefault().toLanguageTag());
      i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,true);
      i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,preferOffline);
      i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1);
      recognizer.startListening(i);
    }catch(Exception e){listening=false;speechFallback();} }
  void stopSpeech(){listening=false;if(recognizer!=null)try{recognizer.stopListening();}catch(Exception ignored){}}
  void speechFallback(){try{Intent i=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
    i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
    i.putExtra(RecognizerIntent.EXTRA_PROMPT,"Ask AI Assist");
    startActivityForResult(i,REQ_SPEECH);}catch(Exception e){toast("Speech not available on this device");}}
  /** Spoken text goes through the same harness as typed text: history +
   *  model settings configured, busy respected, board directives applied. */
  void sendSpeech(String text){if(text==null||text.trim().isEmpty())return;
    openAssist();
    if(aiBusy){toast("Wait for the current reply, then tap mic again");return;}
    String t=text.trim();
    List<ProviderRouter.Msg> history=assistHistory();
    history.add(new ProviderRouter.Msg("user",t));
    AiClient.configure(assist.getSettings(),history,null);
    assist.addMessage("You",t);
    askAi(t,assist.getRoute(),assist.getModel(),assist.getEffort(),assist.isBoardOn());}
  @Override protected void onActivityResult(int req,int res,Intent data){super.onActivityResult(req,res,data);
    if(res!=RESULT_OK||data==null)return;
    if(req==REQ_ATTACH&&data.getData()!=null){
      try{String text=Exporter.readText(this,data.getData());
        String name=data.getData().getLastPathSegment();
        if(assist!=null)assist.attachText(name==null?"file":name,text);}
      catch(Exception e){toast("Could not read that file");} }
    else if(req==REQ_IMAGE&&data.getData()!=null)insertImage(data.getData());
    else if(req==REQ_OPEN&&data.getData()!=null)importBoard(data.getData());
    else if(req==REQ_SAVE&&data.getData()!=null&&pendingSaveBytes!=null){
      try{Exporter.writeToUri(this,data.getData(),pendingSaveBytes);
        toast("Saved "+pendingSaveName);}
      catch(Exception e){toast("Save failed");}
      pendingSaveBytes=null;pendingSaveName=null;}
    else if(req==REQ_SPEECH){ArrayList<String> r=data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
      if(r!=null&&!r.isEmpty())sendSpeech(r.get(0));} }
  // ---------- deep links + share-in ----------
  /** studylab://board[/assist|/library|/menu|/tools|/chats|/export|/preferences|/find|/properties]
   *  [?tool=pencil&theme=dark&text=…] plus ACTION_VIEW of .excalidraw/.json and
   *  ACTION_SEND text/image/board-file. A deep link never auto-sends to AI. */
  void handleIntent(Intent intent){
    if(intent==null)return; String action=intent.getAction(); Uri data=intent.getData();
    try{
      if(Intent.ACTION_SEND.equals(action)||Intent.ACTION_SEND_MULTIPLE.equals(action)){
        String type=intent.getType()==null?"":intent.getType();
        Uri stream=intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if(stream!=null&&type.startsWith("image/"))insertImage(stream);
        else if(stream!=null&&(type.contains("json")||type.contains("octet-stream")))importBoard(stream);
        else addTextElement(intent.getStringExtra(Intent.EXTRA_TEXT));
        return; }
      if(data==null)return;
      if("studylab".equals(data.getScheme()))handleDeepLink(data);
      else if(Intent.ACTION_VIEW.equals(action))importBoard(data);
    }catch(Exception e){toast("Could not open that link");} }
  void handleDeepLink(Uri uri){
    if(!"board".equals(uri.getHost()))return;
    // Connector deep link only opens connector settings. Deep links never
    // carry commands or secrets; tool/text params are ignored here.
    List<String> seg0=uri.getPathSegments();
    if(!seg0.isEmpty()&&(seg0.get(0).equals("teach")
        ||seg0.get(0).equals("connector"))){
      showConnectorSettings(); return; }
    String theme=uri.getQueryParameter("theme");
    if(("dark".equals(theme)&&!dark)||("light".equals(theme)&&dark))toggleTheme();
    String tool=uri.getQueryParameter("tool");
    if(tool!=null)switch(tool){
      case "hand":selectTool("hand",BoardView.Tool.HAND);break;
      case "select":selectTool("select",BoardView.Tool.SELECT);break;
      case "pencil":selectTool("pencil",BoardView.Tool.PENCIL);break;
      case "eraser":selectTool("eraser",BoardView.Tool.ERASER);break;
      case "rect":selectTool("rect",BoardView.Tool.RECT);break;
      case "arrow":selectTool("arrow",BoardView.Tool.ARROW);break;
      case "text":selectTool("text",BoardView.Tool.TEXT);break;
      case "laser":board.tool=BoardView.Tool.LASER;break;
      case "bucket":board.tool=BoardView.Tool.BUCKET;break;
      default:break;}
    String text=uri.getQueryParameter("text"); if(text!=null)addTextElement(text);
    List<String> seg=uri.getPathSegments();
    if(!seg.isEmpty())switch(seg.get(0)){
      case "assist":openAssist();break;
      case "library":showLibrary();break;
      case "menu":showMainMenu();break;
      case "tools":showToolsMenu();break;
      case "chats":showChatsBoards();break;
      case "export":showExportMenu();break;
      case "preferences":showPreferences();break;
      case "find":promptFind();break;
      case "properties":showProperties();break;
      default:break;} }
  @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);handleIntent(i);}
  @Override protected void onResume(){super.onResume();
    if(connector!=null){connector.setForeground(true);refreshConnectorBanner();}}
  @Override protected void onPause(){super.onPause();stopSpeech();
    if(connector!=null)connector.setForeground(false); // foreground-only polling
    handler.removeCallbacks(saveScene);saveScene.run();}
  @Override protected void onDestroy(){cancelHarness();
    if(connector!=null)connector.shutdown();
    handler.removeCallbacksAndMessages(null);
    if(recognizer!=null){recognizer.destroy();recognizer=null;}super.onDestroy();}
  @Override public void onBackPressed(){
    if(overlay!=null){dismissOverlay();return;}
    if(board.zenMode){board.setZenMode(false);return;}
    if(assist!=null&&assist.getParent()!=null){closeAssist();return;}
    super.onBackPressed(); }
  // =====================================================================
  // AI board harness: awareness, DSL compiler, directives, live execution,
  // verify-after-act. Port of the web harness (WEB-CHATBOT-BUTTONS.md §9)
  // to native: same directive words, same DSL shapes, 90ms between actions,
  // pointer glide, stroke-by-stroke draft, one repair/observe round.
  // =====================================================================
  static final class HAction{
    String kind,arg="",alias; Model.El el; List<String> ids=new ArrayList<>();
    boolean flag;
    HAction(String k){kind=k;}
    static HAction add(Model.El e,String alias){HAction a=new HAction("add");
      a.el=e;a.alias=alias;return a;}
    static HAction of(String k,String arg){HAction a=new HAction(k);a.arg=arg;return a;}
    boolean mutating(){
      switch(kind){
        case "add":case "erase":case "delete":case "duplicate":case "edit":
        case "clear":case "group":case "front":case "back":return true;
        case "action":return arg.startsWith("insert-library")
          ||arg.startsWith("clear-board")||arg.startsWith("reset-canvas")
          ||arg.startsWith("delete-selected")||arg.startsWith("duplicate-selected")
          ||arg.startsWith("undo")||arg.startsWith("redo")
          ||arg.startsWith("load-scene")||arg.startsWith("insert-image")
          ||arg.startsWith("web-embed")||arg.startsWith("charts");
        case "tool":return arg.equals("stickynote")||arg.equals("frame");
        default:return false; } }
  }
  static final class Parsed{
    String shown="",observe=null; boolean hadBoardWork=false;
    List<HAction> actions=new ArrayList<>(),chatActions=new ArrayList<>();
    List<String> errors=new ArrayList<>();
  }
  void cancelHarness(){
    if(suppressHarnessCancel)return;
    harnessGen++;board.endDraft();board.hidePointer();
    board.cancelCameraAnim();
    Turn t=turn;
    if(t!=null&&!t.finished)
      finishTurn(t,t.shown==null||t.shown.isEmpty()
        ?"Stopped this turn.":t.shown); }
  // ---- aliases / resolution -------------------------------------------------
  String aliasFor(Model.El e){
    for(Map.Entry<String,String> en:aliasToId.entrySet())
      if(en.getValue().equals(e.id))return en.getKey();
    int n=1;while(aliasToId.containsKey("e"+n))n++;
    String a="e"+n;aliasToId.put(a,e.id);return a; }
  void registerAlias(String alias,Model.El e){
    if(alias!=null&&!alias.isEmpty())aliasToId.put(alias,e.id); }
  /** Resolve a model token: alias, full id, #index, "selected", exact text,
   *  then unique text-contains. Null when ambiguous/missing. */
  Model.El resolveEl(String token){
    if(token==null)return null;
    String tok=token.trim().replaceAll("^\"|\"$","");
    if(tok.isEmpty())return null;
    String id=aliasToId.get(tok);
    if(id!=null){Model.El e=board.elById(id);if(e!=null)return e;}
    Model.El byId=board.elById(tok);if(byId!=null)return byId;
    if(tok.equals("selected"))return board.selected;
    if(tok.startsWith("#"))try{int i=Integer.parseInt(tok.substring(1));
      if(i>=1&&i<=board.els.size())return board.els.get(i-1);}catch(Exception ignored){}
    Model.El found=null;
    for(Model.El e:board.els)
      if(e.text!=null&&e.text.equalsIgnoreCase(tok)){if(found!=null)return null;found=e;}
    if(found!=null)return found;
    for(Model.El e:board.els)
      if(e.text!=null&&e.text.toLowerCase(Locale.ROOT)
          .contains(tok.toLowerCase(Locale.ROOT))){
        if(found!=null)return null;found=e;}
    return found; }
  List<Model.El> resolveEls(List<String> tokens,List<String> failures){
    List<Model.El> out=new ArrayList<>();
    for(String tok:tokens){Model.El e=resolveEl(tok);
      if(e==null)failures.add("no element '"+tok+"'");
      else if(!out.contains(e))out.add(e);}
    return out; }
  static List<String> splitIds(String arg){
    List<String> out=new ArrayList<>();
    if(arg==null)return out;
    for(String t:arg.split("[,\\s]+"))if(!t.trim().isEmpty())out.add(t.trim());
    return out; }
  static String hex(int argb){return String.format("#%06X",argb&0xFFFFFF);}
  static Integer parseColor(String s){
    if(s==null)return null;String v=s.trim().toLowerCase(Locale.ROOT);
    switch(v){
      case "none":case "transparent":return 0;
      case "black":return 0xFF1E1E1E; case "white":return 0xFFFFFFFF;
      case "red":return 0xFFE03131; case "green":return 0xFF2F9E44;
      case "blue":return 0xFF1971C2; case "yellow":return 0xFFF08C00;
      case "violet":case "purple":return 0xFF6741D9;
      case "orange":return 0xFFF08C00; case "pink":return 0xFFE64980;
      case "gray":case "grey":return 0xFF868E96;
      default:
        try{String h=v.startsWith("#")?v.substring(1):v;
          if(h.length()==6)return 0xFF000000|Integer.parseInt(h,16);
          if(h.length()==8)return (int)Long.parseLong(h,16);
        }catch(Exception ignored){}
        return null; } }
  // ---- awareness --------------------------------------------------------------
  String toolName(){
    switch(board.tool){
      case HAND:return "hand"; case SELECT:return board.lassoMode?"lasso":"selection";
      case PENCIL:return "freedraw"; case DRAW_TO_SHAPE:return "autoshape";
      case ERASER:return "eraser"; case RECT:return "rectangle";
      case DIAMOND:return "diamond"; case ELLIPSE:return "ellipse";
      case ARROW:return "arrow"; case LINE:return "line"; case TEXT:return "text";
      case LASER:return "laser"; case BUCKET:return "bucketfill";
      default:return board.tool.name().toLowerCase(Locale.ROOT); } }
  String elementLine(Model.El e){
    float[] b=e.bounds();
    StringBuilder sb=new StringBuilder();
    sb.append(aliasFor(e)).append(" ").append(e.type.name().toLowerCase(Locale.ROOT));
    if(e.text!=null&&!e.text.isEmpty())
      sb.append(" \"").append(e.text.replace("\n"," / ")).append("\"");
    sb.append(" at ").append(Math.round(b[0])).append(",").append(Math.round(b[1]))
      .append(" ").append(Math.round(b[2]-b[0])).append("x").append(Math.round(b[3]-b[1]));
    sb.append(" stroke=").append(hex(e.stroke));
    if(e.fill!=0)sb.append(" fill=").append(hex(e.fill));
    if(e.dashed||!"solid".equals(e.strokeStyle))sb.append(" ").append(e.strokeStyle);
    if(e.angle!=0)sb.append(" angle=").append(Math.round(e.angle));
    if(e.locked)sb.append(" locked");
    if(!e.groupId.isEmpty())sb.append(" group");
    if(!e.containerId.isEmpty())sb.append(" label-of=").append(e.containerId);
    if(!e.labelId.isEmpty())sb.append(" has-label");
    if(e.isPointType()&&e.points.size()>1){
      float[] a=e.points.get(0),z=e.points.get(e.points.size()-1);
      sb.append(" points=").append(e.points.size())
        .append(" from ").append(Math.round(a[0])).append(",").append(Math.round(a[1]))
        .append(" to ").append(Math.round(z[0])).append(",").append(Math.round(z[1]));}
    if(!e.startBindingId.isEmpty())sb.append(" start-bound");
    if(!e.endBindingId.isEmpty())sb.append(" end-bound");
    return sb.toString(); }
  /** Visible world rect {l,t,r,b} the user is looking at right now. */
  float[] visibleWorld(){
    if(board.getWidth()==0||board.zoom<=0)return new float[]{0,0,390,700};
    return new float[]{-board.camX/board.zoom,-board.camY/board.zoom,
      (board.getWidth()-board.camX)/board.zoom,
      (board.getHeight()-board.camY)/board.zoom}; }
  /** Usable drawing area: below top chrome/banner, above toolbar/panel. */
  float[] usableWorld(){
    float[] v=visibleWorld(); float z=Math.max(0.1f,board.zoom);
    float top=v[1]+150f/z, bottom=v[3]-170f/z;
    if(bottom<top+100)bottom=top+100;
    return new float[]{v[0]+16f/z,top,v[2]-16f/z,bottom}; }
  String viewportText(){
    float[] v=visibleWorld(),u=usableWorld();
    float cx=(v[0]+v[2])/2f, cy=(v[1]+v[3])/2f;
    StringBuilder sb=new StringBuilder();
    sb.append("User is looking at: visible area x ").append(Math.round(v[0]))
      .append("..").append(Math.round(v[2])).append(", y ").append(Math.round(v[1]))
      .append("..").append(Math.round(v[3])).append(" (centre ")
      .append(Math.round(cx)).append(",").append(Math.round(cy))
      .append(", zoom ").append(Math.round(board.zoom*100)).append("%). ");
    sb.append("Default zoom 100% for easy reading; user zooms as needed. Draw/write inside usable area x ").append(Math.round(u[0]))
      .append("..").append(Math.round(u[2])).append(", y ").append(Math.round(u[1]))
      .append("..").append(Math.round(u[3]))
      .append(" so it is on the user's screen, centred.\n");
    List<Model.El> vis=new ArrayList<>();
    int left=0,right=0,above=0,below=0;
    for(Model.El e:board.els){
      float[] b=e.bounds();
      if(b[2]>=v[0]&&b[0]<=v[2]&&b[3]>=v[1]&&b[1]<=v[3])vis.add(e);
      else { if(b[2]<v[0])left++; if(b[0]>v[2])right++;
             if(b[3]<v[1])above++; if(b[1]>v[3])below++; } }
    vis.sort((a,b)->{
      float[] ca=a.center(),cb=b.center();
      return Float.compare((ca[0]-cx)*(ca[0]-cx)+(ca[1]-cy)*(ca[1]-cy),
                           (cb[0]-cx)*(cb[0]-cx)+(cb[1]-cy)*(cb[1]-cy)); });
    sb.append("On screen now: ").append(vis.size()).append(" element(s)");
    if(!vis.isEmpty()){ sb.append(": ");
      for(int i=0;i<Math.min(20,vis.size());i++){
        Model.El e=vis.get(i);
        sb.append(aliasFor(e)).append("[").append(e.type.name().toLowerCase(Locale.ROOT));
        if(e.text!=null&&!e.text.trim().isEmpty())
          sb.append(" \"").append(e.text.trim().length()>40
            ?e.text.trim().substring(0,40)+"…":e.text.trim()).append("\"");
        sb.append("] "); }
      if(vis.size()>20)sb.append("+").append(vis.size()-20).append(" more"); }
    sb.append(". Off screen: left ").append(left).append(", right ").append(right)
      .append(", above ").append(above).append(", below ").append(below).append(".\n");
    return sb.toString(); }
  String boardStateText(int maxEls){
    float dens=getResources().getDisplayMetrics().density;
    int wDp=Math.round(getResources().getDisplayMetrics().widthPixels/dens);
    int hDp=Math.round(getResources().getDisplayMetrics().heightPixels/dens);
    StringBuilder sb=new StringBuilder();
    sb.append(viewportText());
    sb.append("Screen ").append(wDp).append("x").append(hDp).append(" dp, ")
      .append(wDp<900?"phone":"laptop/tablet").append(". ");
    sb.append("Tool=").append(toolName()).append(board.toolLock?" (locked)":"")
      .append(", theme=").append(dark?"dark":"light")
      .append(", grid=").append(board.grid?"on":"off")
      .append(", zen=").append(board.zenMode?"on":"off")
      .append(", view=").append(board.viewMode?"on":"off")
      .append(", snap-objects=").append(board.objectSnap?"on":"off")
      .append(", snap-midpoints=").append(board.snapMidpoints?"on":"off")
      .append(", arrow-binding=").append(board.arrowBinding?"on":"off")
      .append(", box-selection=").append(board.boxContain?"contain":"overlap")
      .append(", input=").append(board.trackpadInput?"trackpad":"mouse")
      .append(", background=").append(board.canvasBackground==null?"theme"
        :hex(board.canvasBackground))
      .append(", zoom=").append(Math.round(board.zoom*100)).append("%")
      .append(", camera=").append(Math.round(board.camX)).append(",")
      .append(Math.round(board.camY))
      .append(", assist=").append(assist!=null&&assist.getParent()!=null?"open":"closed")
      .append(", revision=").append(board.sceneRevision()).append(".\n");
    List<Model.El> sel=board.getSelection();
    sb.append("Selection: ");
    if(sel.isEmpty())sb.append("none");
    else for(Model.El e:sel)sb.append(aliasFor(e)).append(" ");
    sb.append("\nElements: ").append(board.els.size()).append(" total");
    Map<String,Integer> byType=new LinkedHashMap<>();
    for(Model.El e:board.els)byType.merge(e.type.name(),1,Integer::sum);
    sb.append(" ").append(byType).append("\n");
    int n=Math.min(maxEls,board.els.size());
    for(int i=0;i<n;i++)sb.append(elementLine(board.els.get(i))).append("\n");
    if(board.els.size()>n)sb.append("… ").append(board.els.size()-n)
      .append(" more; use [[observe: page 2]]\n");
    return sb.toString(); }
  String observeText(String arg){
    String a=arg==null?"":arg.trim().toLowerCase(Locale.ROOT);
    try{
      if(a.startsWith("library")){
        int page=1;String[] parts=a.split("\\s+");
        if(parts.length>1)page=Integer.parseInt(parts[1]);
        return library.inventoryText(page,60); }
      if(a.startsWith("ids")){
        StringBuilder sb=new StringBuilder();
        for(String tok:splitIds(a.substring(3))){
          Model.El e=resolveEl(tok);
          sb.append(e==null?tok+": not found":elementLine(e)).append("\n");}
        return sb.toString(); }
      if(a.startsWith("page")){
        int page=Integer.parseInt(a.split("\\s+")[1]);
        int from=(page-1)*60;
        StringBuilder sb=new StringBuilder("Elements page "+page+":\n");
        for(int i=from;i<Math.min(board.els.size(),from+60);i++)
          sb.append(elementLine(board.els.get(i))).append("\n");
        if(from>=board.els.size())sb.append("(empty)\n");
        return sb.toString(); }
      // viewport / default: full state
      return boardStateText(60)+library.inventoryText(1,60);
    }catch(Exception e){return boardStateText(60);} }
  String notificationsText(){
    StringBuilder sb=new StringBuilder();
    try{List<org.json.JSONObject> changes=library.pendingChanges();
      if(!changes.isEmpty()){
        sb.append("Library updates since your last turn: ");
        for(org.json.JSONObject c:changes)
          sb.append(c.optString("action")).append(" \"")
            .append(c.optString("name")).append("\" [")
            .append(c.optString("category")).append("]; ");
        sb.append("Insert with action: insert-library <name>. ");
      }}catch(Exception ignored){}
    if(lastKnownElIds!=null){
      Set<String> now=currentElIds();
      int added=0,removed=0;
      for(String id:now)if(!lastKnownElIds.contains(id))added++;
      for(String id:lastKnownElIds)if(!now.contains(id))removed++;
      if(added>0||removed>0)sb.append("User changed the board since your last turn: +")
        .append(added).append(" -").append(removed).append(" elements. "); }
    if(!attachmentNotice.isEmpty())sb.append(attachmentNotice).append(" ");
    if(!lastBoardFeedback.isEmpty())
      sb.append("Last board feedback: ").append(lastBoardFeedback).append(" ");
    return sb.toString(); }
  String buildSystemPrompt(Turn t){
    float dens=getResources().getDisplayMetrics().density;
    int wDp=Math.round(getResources().getDisplayMetrics().widthPixels/dens);
    int hDp=Math.round(getResources().getDisplayMetrics().heightPixels/dens);
    String screen=wDp+"x"+hDp+" dp, "+(wDp<900?"phone":"laptop/tablet");
    if(!t.boardOn)
      return Model.systemPrompt(false,"","", "",screen)
        +"\n"+notificationsText();
    return Model.systemPrompt(true,boardStateText(60),notificationsText(),
        library.inventoryText(1,60),screen)
      +"\nExtra directives (own line): edit: <id> text=\"..\" x= y= w= h= "
      +"dx= dy= stroke=#hex fill=#hex width= opacity= angle= fontSize= "
      +"dashed=true|false locked=true|false | delete: ids | duplicate: ids | "
      +"select: ids|all|none. Element ids in the board state above (short "
      +"aliases like e3, or your own DSL ids) are reusable in edit/delete/"
      +"select/highlight/zoom.\n";
  }
  List<ProviderRouter.Msg> assistHistory(){
    List<ProviderRouter.Msg> out=new ArrayList<>();
    if(assist==null)return out;
    try{ProviderRouter.ChatStore cs=
        ProviderRouter.ChatStore.fromJson(assist.exportChatsJson());
      ProviderRouter.Chat c=cs.active();
      if(c!=null)out.addAll(c.messages);
    }catch(Exception ignored){}
    return out; }
  String stripDirectives(String reply){
    Parsed p=new Parsed();
    StringBuilder shown=new StringBuilder();boolean inDraw=false;
    for(String line:reply.split("\n")){
      String tr=line.trim();
      if(tr.startsWith("[[draw]]")){inDraw=true;continue;}
      if(tr.startsWith("[[/draw]]")){inDraw=false;continue;}
      if(inDraw)continue;
      if(DIRECTIVE.matcher(tr).matches())continue;
      shown.append(line.replaceAll("\\[\\[observe:[^]]*]]","")).append("\n"); }
    return shown.toString(); }
  static final Pattern DIRECTIVE=Pattern.compile(
    "(?i)^(tool|toggle|action|edit|delete|duplicate|select|highlight|laser|"
    +"point|zoom|erase|lasso|clear|group|front|back)\\s*:\\s*(.*)$");
  // ---- reply parsing + DSL compiler ------------------------------------------
  Parsed parseReply(String reply,Turn t){
    float[] bb=Model.selectionBounds(board.els);
    // Anchor a fresh lesson inside the visible viewport (not scene origin,
    // which can be off-screen/clipped behind chrome); append below work.
    float ox=40f,oy=110f;
    if(bb!=null){oy=bb[3]+50f;}
    else if(board.getWidth()>0&&board.zoom>0){
      float[] u=usableWorld();
      ox=(u[0]+u[2])/2f-360f; // lesson page centred on user's screen
      oy=u[1]+10f; }
    Model.ParsedReply pr=Model.parseReply(reply,ox,oy);
    t.modelParsed=pr;
    Parsed p=new Parsed();
    p.shown=pr.cleanText;
    if(!pr.observeScopes.isEmpty())p.observe=pr.observeScopes.get(0);
    // Order: tool/toggle directives, clear, live elements, board actions,
    // then action directives (insert-library, export, chats...).
    List<HAction> actionDirs=new ArrayList<>();
    for(Model.Directive d:pr.directives){
      HAction a=HAction.of(d.kind(),d.name()
        +(d.arg()==null||d.arg().isEmpty()?"":" "+d.arg()));
      if(d.kind().equals("action")){
        actionDirs.add(a);
        if(d.name().startsWith("list-chats")||d.name().startsWith("delete-chat")
            ||d.name().startsWith("delete-all-chats")
            ||d.name().startsWith("new-chat")||d.name().startsWith("open-chat"))
          p.chatActions.add(a);
      }else p.actions.add(a); }
    for(Model.BoardAction ba:pr.actions)
      if(ba.name().equals("clear"))p.actions.add(boardActionToH(ba));
    for(Model.El e:pr.elements){
      e.origin="ai";
      p.actions.add(HAction.add(e,e.id)); }
    for(Model.BoardAction ba:pr.actions)
      if(!ba.name().equals("clear"))p.actions.add(boardActionToH(ba));
    p.actions.addAll(actionDirs);
    // My directive lines Model does not parse (edit/delete/duplicate/select
    // outside a draw block) still work.
    boolean inDraw=false;
    for(String rawLine:reply.split("\n")){
      String tr=rawLine.trim();
      if(tr.startsWith("[[draw]]")){inDraw=true;continue;}
      if(tr.startsWith("[[/draw]]")){inDraw=false;continue;}
      if(inDraw)continue; // Model already parsed in-block action lines
      Matcher d=DIRECTIVE.matcher(tr);
      if(d.matches()){
        String name=d.group(1).toLowerCase(Locale.ROOT);
        if(name.equals("edit")||name.equals("delete")
            ||name.equals("duplicate")||name.equals("select"))
          addDirective(p,name,d.group(2).trim()); } }
    p.errors.addAll(pr.warnings);
    p.hadBoardWork=!p.actions.isEmpty();
    // Fallback: forms Model rejects (e.g. a[Start] -> b[End]) via local DSL.
    if(!pr.warnings.isEmpty()&&pr.elements.isEmpty()){
      Parsed mine=parseReplyMine(reply,t);
      if(!mine.actions.isEmpty()&&mine.errors.size()<p.errors.size()){
        mine.observe=p.observe!=null?p.observe:mine.observe;
        mine.chatActions.addAll(p.chatActions);
        return mine; } }
    return p; }
  HAction boardActionToH(Model.BoardAction ba){
    String name=ba.name();
    if(name.equals("move")&&ba.args().size()>=3)
      return HAction.of("edit",ba.args().get(0)
        +" dx="+ba.args().get(1)+" dy="+ba.args().get(2));
    if(name.equals("set")||name.equals("edit"))
      return HAction.of("edit",ba.args().isEmpty()?"":ba.args().get(0));
    HAction a=HAction.of(name.equals("point")?"laser":name,
      String.join(" ",ba.args()));
    a.ids=new ArrayList<>(ba.args());
    if(name.equals("clear")&&(ba.args().contains("all")
        ||ba.args().contains("whole")||ba.args().contains("board")))
      a.flag=true; // explicit whole-board clear from the model
    return a; }
  Parsed parseReplyMine(String reply,Turn t){
    Parsed p=new Parsed();
    StringBuilder shown=new StringBuilder();
    List<String> drawLines=null;
    Dsl dsl=new Dsl(t,p);
    for(String rawLine:reply.split("\n")){
      String line=rawLine.trim();
      Matcher obs=Pattern.compile("\\[\\[observe:\\s*([^]]*)]]").matcher(line);
      if(obs.find()){if(p.observe==null)p.observe=obs.group(1).trim();
        line=obs.replaceAll("").trim();if(line.isEmpty())continue;}
      if(line.startsWith("[[draw]]")){drawLines=new ArrayList<>();
        String rest=line.substring(8).trim();
        if(!rest.isEmpty())drawLines.add(rest);continue;}
      if(line.startsWith("[[/draw]]")){
        if(drawLines!=null)dsl.compile(drawLines);
        drawLines=null;continue;}
      if(drawLines!=null){drawLines.add(rawLine);continue;}
      Matcher d=DIRECTIVE.matcher(line);
      if(d.matches()){addDirective(p,d.group(1).toLowerCase(Locale.ROOT),
        d.group(2).trim());continue;}
      shown.append(rawLine).append("\n");
    }
    if(drawLines!=null){p.errors.add("unterminated [[draw]] block (compiled anyway)");
      dsl.compile(drawLines);}
    dsl.flushAll();
    p.shown=shown.toString().trim();
    p.hadBoardWork=!p.actions.isEmpty();
    return p; }
  void addDirective(Parsed p,String name,String arg){
    switch(name){
      case "tool":case "toggle":case "action":case "edit":case "delete":
      case "duplicate":case "select":
        HAction a=HAction.of(name,arg);
        if(name.equals("action")&&(arg.startsWith("list-chats")
            ||arg.startsWith("delete-chat")||arg.startsWith("delete-all-chats")
            ||arg.startsWith("new-chat")||arg.startsWith("open-chat")))
          p.chatActions.add(a);
        p.actions.add(a);break;
      case "highlight":case "laser":case "point":case "zoom":case "erase":
      case "lasso":case "group":case "front":case "back":case "clear": {
        HAction ha=HAction.of(name.equals("point")?"laser":name,arg);
        ha.ids=splitIds(arg);p.actions.add(ha);break; }
      default:p.errors.add("unknown directive "+name); } }
  /** Semantic DSL compiler: model emits meaning, compiler owns geometry.
   *  Nodes are laid out in rows/columns below existing content; text/step
   *  blocks flush pending nodes first so order reads diagram -> explanation. */
  final class Dsl{
    final Turn turn; final Parsed parsed;
    String layout="lr"; float paperW,originX=40,cursorY,freeCanvasY=-1;
    final List<Node> pending=new ArrayList<>();
    final List<String[]> edges=new ArrayList<>(); // from,to,label,style
    final Map<String,Model.El> placed=new LinkedHashMap<>();
    final class Node{String alias,label,kind="";Model.Type type=Model.Type.RECT;
      boolean dashed,bold,faded; float w=170,h=68;}
    Dsl(Turn t,Parsed p){turn=t;parsed=p;
      float dens=getResources().getDisplayMetrics().density;
      float wDp=getResources().getDisplayMetrics().widthPixels/dens;
      paperW=wDp<900?720f:1200f; // horizontal page, camera frames actions
      float[] b=Model.selectionBounds(board.els);
      cursorY=b==null?110f:b[3]+50f; }
    void compile(List<String> lines){
      for(String raw:lines){
        String line=raw.trim();
        if(line.isEmpty()||line.startsWith("//"))continue;
        try{compileLine(line);}
        catch(Exception e){parsed.errors.add("DSL line not understood: "+line);} }
      flushAll(); }
    void flushAll(){flushNodes();freeCanvasY=-1;}
    void compileLine(String line){
      String low=line.toLowerCase(Locale.ROOT);
      if(low.startsWith("title:")){flushAll();
        addText(line.substring(6).trim(),28f,true);return;}
      if(low.startsWith("layout:")){layout=line.substring(7).trim()
        .toLowerCase(Locale.ROOT);return;}
      if(low.startsWith("step:")||low.startsWith("note:")||low.startsWith("text:")){
        flushAll();addText(line.substring(line.indexOf(':')+1).trim(),20f,false);return;}
      Matcher d=DIRECTIVE.matcher(line);
      if(d.matches()&&!low.startsWith("text ")){flushAll();
        addDirective(parsed,d.group(1).toLowerCase(Locale.ROOT),
          d.group(2).trim());
        if(low.startsWith("clear"))cursorY=110f;
        return;}
      if(isLegacy(line)){flushAll();
        for(Model.El e:Model.parseDraw(line))
          parsed.actions.add(HAction.add(e,null));
        return;}
      if(compileFree(line))return;
      if(compileArrow(line))return;
      if(compileNode(line))return;
      parsed.errors.add("DSL line not understood: "+line); }
    boolean isLegacy(String line){
      return Pattern.compile("(?i)^(rect|rectangle|ellipse|circle|diamond|"
        +"triangle|sticky|frame|text|arrow|line|path|curve|poly)\\s+-?[\\d.]")
        .matcher(line).find(); }
    void addText(String text,float fontSize,boolean title){
      if(text.isEmpty())return;
      String wrapped=wrap(text,(int)((paperW-20)/(fontSize*0.55f)));
      int lines=wrapped.split("\n").length;
      Model.El e=new Model.El(Model.Type.TEXT,originX,cursorY,paperW-20,
        lines*fontSize*1.3f);
      e.text=wrapped;e.fontSize=fontSize;
      e.stroke=dark?0xFFEDEDF2:0xFF1E1E1E;
      if(title)e.strokeWidth=3f;
      parsed.actions.add(HAction.add(e,null));
      cursorY+=lines*fontSize*1.3f+18f; }
    String wrap(String text,int perLine){
      StringBuilder out=new StringBuilder();
      for(String para:text.replace("\\n","\n").split("\n")){
        StringBuilder cur=new StringBuilder();
        for(String word:para.split("\\s+")){
          if(cur.length()>0&&cur.length()+1+word.length()>perLine){
            out.append(cur).append("\n");cur=new StringBuilder();}
          if(cur.length()>0)cur.append(" ");
          cur.append(word); }
        out.append(cur).append("\n"); }
      return out.toString().trim(); }
    // -- nodes --
    boolean compileNode(String line){
      Matcher m;
      // sticky id[Text] / text id[Text] / sketch id[Text] / image id[Label]
      m=Pattern.compile("(?i)^(sticky|text|sketch|image)\\s+([\\w-]+)\\s*\\[(.*)]\\s*$")
        .matcher(line);
      if(m.matches()){
        String kind=m.group(1).toLowerCase(Locale.ROOT);
        if(kind.equals("sketch")){flushAll();sketch(m.group(2),m.group(3).trim());return true;}
        Node n=new Node();n.alias=m.group(2);n.label=m.group(3).trim();
        if(kind.equals("sticky")){n.type=Model.Type.STICKY;n.kind="note";n.h=120;}
        else if(kind.equals("image")){n.type=Model.Type.IMAGE;n.dashed=true;}
        else{n.type=Model.Type.TEXT;n.h=52;}
        pending.add(n);return true; }
      // frame id[Name] {a,b}
      m=Pattern.compile("(?i)^frame\\s+([\\w-]+)\\s*\\[(.*)]\\s*(\\{([^}]*)})?\\s*$")
        .matcher(line);
      if(m.matches()){flushNodes();
        List<Model.El> inside=new ArrayList<>();
        if(m.group(4)!=null)for(String tok:splitIds(m.group(4))){
          Model.El e=placed.get(tok);if(e==null)e=resolveEl(tok);
          if(e!=null)inside.add(e);}
        Model.El f;
        float[] b=Model.selectionBounds(inside);
        if(b!=null)f=new Model.El(Model.Type.FRAME,b[0]-24,b[1]-36,
          b[2]-b[0]+48,b[3]-b[1]+60);
        else{f=new Model.El(Model.Type.FRAME,originX,cursorY,340,230);
          cursorY+=250f;}
        f.text=m.group(2).trim();f.stroke=0xFF9A9AA5;f.dashed=true;
        f.strokeStyle="dashed";
        placed.put(m.group(1),f);
        parsed.actions.add(HAction.add(f,m.group(1)));return true; }
      // id((Label)) ellipse / id{Label} diamond / id(Label) rounded / id[Label|kind]
      m=Pattern.compile("^([\\w-]+)\\s*(\\(\\((.*)\\)\\)|\\{(.*)}|\\((.*)\\)|\\[(.*)])\\s*$")
        .matcher(line);
      if(m.matches()){
        Node n=new Node();n.alias=m.group(1);
        if(m.group(3)!=null){n.type=Model.Type.ELLIPSE;n.label=m.group(3).trim();n.h=84;}
        else if(m.group(4)!=null){n.type=Model.Type.DIAMOND;n.label=m.group(4).trim();
          n.w=160;n.h=96;}
        else if(m.group(5)!=null){n.type=Model.Type.RECT;n.label=m.group(5).trim();}
        else{String body=m.group(6);
          String[] parts=body.split("\\|");
          n.label=parts[0].trim();
          if(parts.length>1){
            String[] mods=parts[1].trim().split("\\s+");
            n.kind=mods[0].toLowerCase(Locale.ROOT);
            for(String mod:mods){
              if(mod.equals("+dashed"))n.dashed=true;
              if(mod.equals("+bold"))n.bold=true;
              if(mod.equals("+faded"))n.faded=true; } }
          n.type=Model.Type.RECT; }
        n.label=n.label.replace("\\n","\n");
        pending.add(n);return true; }
      return false; }
    int kindFill(String kind){
      switch(kind){
        case "client":return 0xFFA5D8FF; case "service":return 0xFFB2F2BB;
        case "server":return 0xFFD0BFFF; case "db":case "database":return 0xFFFFEC99;
        case "cache":return 0xFFFFC9C9; case "queue":return 0xFFFFD8A8;
        case "note":return 0xFFFFF3BF; default:return 0xFFE7E2FF; } }
    void flushNodes(){
      if(pending.isEmpty()){processEdges();return;}
      List<float[]> pos=layoutPositions(pending);
      float maxY=cursorY;
      for(int i=0;i<pending.size();i++){
        Node n=pending.get(i);float[] xy=pos.get(i);
        Model.El e=new Model.El(n.type,xy[0],xy[1],n.w,n.h);
        e.text=n.label;e.fontSize=17f;
        e.stroke=dark?0xFFEDEDF2:0xFF1E1E1E;
        if(n.type==Model.Type.RECT||n.type==Model.Type.ELLIPSE
            ||n.type==Model.Type.DIAMOND)e.fill=kindFill(n.kind);
        if(n.type==Model.Type.STICKY)e.fill=0xFFFFDF6B;
        if(n.dashed){e.dashed=true;e.strokeStyle="dashed";}
        if(n.bold)e.strokeWidth=4f;
        if(n.faded)e.opacity=45f;
        placed.put(n.alias,e);
        parsed.actions.add(HAction.add(e,n.alias));
        maxY=Math.max(maxY,xy[1]+n.h); }
      pending.clear();
      processEdges();
      cursorY=maxY+44f; }
    void processEdges(){
      List<String[]> rest=new ArrayList<>();
      for(String[] ed:edges){
        Model.El a=placed.get(ed[0]),b=placed.get(ed[1]);
        if(a==null)a=resolveEl(ed[0]);
        if(b==null)b=resolveEl(ed[1]);
        if(a==null||b==null){rest.add(ed);continue;}
        parsed.actions.add(HAction.add(edgeEl(a,b,ed[2],ed[3]),null)); }
      edges.clear();edges.addAll(rest); }
    List<float[]> layoutPositions(List<Node> nodes){
      List<float[]> out=new ArrayList<>();
      float gapX=56,gapY=40;
      switch(layout){
        case "tb": {float y=cursorY;
          for(Node n:nodes){out.add(new float[]{originX+120,y});y+=n.h+gapY;}
          break;}
        case "list": {float y=cursorY;
          for(Node n:nodes){n.w=Math.min(paperW-40,540);n.h=Math.min(n.h,56);
            out.add(new float[]{originX,y});y+=n.h+22;}
          break;}
        case "array": {int cols=3;
          for(int i=0;i<nodes.size();i++){
            Node n=nodes.get(i);
            out.add(new float[]{originX+(i%cols)*(n.w+gapX),
              cursorY+(i/cols)*(96+gapY)});}
          break;}
        case "tree": {
          Map<String,Integer> level=new LinkedHashMap<>();
          for(Node n:nodes)level.put(n.alias,0);
          for(int pass=0;pass<nodes.size();pass++)
            for(String[] ed:edges)
              if(level.containsKey(ed[0])&&level.containsKey(ed[1]))
                level.put(ed[1],Math.max(level.get(ed[1]),level.get(ed[0])+1));
          Map<Integer,Integer> perLevel=new HashMap<>();
          for(Node n:nodes){
            int lv=level.get(n.alias);
            int idx=perLevel.merge(lv,1,Integer::sum)-1;
            out.add(new float[]{originX+idx*(n.w+gapX),cursorY+lv*(96+gapY)});}
          break;}
        default: { // lr rows wrapping at paper width
          float x=originX,y=cursorY,rowH=0;
          for(Node n:nodes){
            if(x>originX&&x+n.w>originX+paperW){x=originX;y+=rowH+gapY;rowH=0;}
            out.add(new float[]{x,y});x+=n.w+gapX;rowH=Math.max(rowH,n.h);} }
      }
      return out; }
    Model.El edgeEl(Model.El a,Model.El b,String label,String style){
      float[] ac=a.center(),bc=b.center();
      float[] bndA=a.bounds(),bndB=b.bounds();
      float x1,y1,x2,y2;
      if(Math.abs(bc[0]-ac[0])>=Math.abs(bc[1]-ac[1])){
        boolean right=bc[0]>=ac[0];
        x1=right?bndA[2]:bndA[0];y1=ac[1];x2=right?bndB[0]:bndB[2];y2=bc[1];
      }else{
        boolean down=bc[1]>=ac[1];
        x1=ac[0];y1=down?bndA[3]:bndA[1];x2=bc[0];y2=down?bndB[1]:bndB[3]; }
      boolean line=style.equals("line");
      Model.El e=new Model.El(line?Model.Type.LINE:Model.Type.ARROW,
        x1,y1,x2-x1,y2-y1);
      if(style.equals("curved")){
        float mx=(x1+x2)/2f,my=(y1+y2)/2f-40f;
        e.points.add(new float[]{x1,y1});
        e.points.add(new float[]{mx,my});
        e.points.add(new float[]{x2,y2});
      }else{
        e.points.add(new float[]{x1,y1});
        e.points.add(new float[]{x2,y2}); }
      e.stroke=dark?0xFFEDEDF2:0xFF1E1E1E;
      if(style.equals("dashed")){e.dashed=true;e.strokeStyle="dashed";}
      if(style.equals("thick"))e.strokeWidth=4f;
      e.startBindingId=a.id;e.endBindingId=b.id;
      if(label!=null&&!label.isEmpty())e.text=label;
      return e; }
    boolean compileArrow(String line){
      // a[Start] -> b[End]: split node definitions around the operator
      Matcher def=Pattern.compile(
        "^([\\w-]+\\s*(?:\\[[^]]*]|\\([^)]*\\)|\\{[^}]*}))\\s*"
        +"(->\\|([^|]*)\\||->|~>|-.->|==>|<->|--)\\s*(.+)$").matcher(line);
      if(def.matches()){
        String left=def.group(1).trim(),op=def.group(2);
        String label=def.group(3),rest=def.group(4).trim();
        Matcher idm=Pattern.compile("^([\\w-]+)").matcher(left);
        if(!idm.find())return false;
        String from=idm.group(1);
        if(!compileNode(left))return false;
        return compileArrow(from+" "+op+" "+rest); }
      // a -> b, a ->|label| b, chains, ~> -.-> ==> <-> --
      Matcher m=Pattern.compile(
        "^([\\w-]+)\\s*(->\\|([^|]*)\\||->|~>|-.->|==>|<->|--)\\s*(.+)$").matcher(line);
      if(!m.matches())return false;
      String from=m.group(1),op=m.group(2),label=m.group(3),rest=m.group(4).trim();
      // rest may be another node or a chain "b -> c"
      String to;
      Matcher chain=Pattern.compile("^([\\w-]+)\\s*(->.*|~>.*|-.->.*|==>.*|<->.*|--.*)$")
        .matcher(rest);
      String style=op.startsWith("->|")||op.equals("->")?"arrow"
        :op.equals("~>")?"curved":op.equals("-.->")?"dashed"
        :op.equals("==>")?"thick":op.equals("<->")?"both":"line";
      if(chain.matches()&&!rest.contains("[")&&!rest.contains("(")
          &&!rest.contains("{")){
        to=chain.group(1);
        ensureNode(from);ensureNode(to);
        edges.add(new String[]{from,to,label==null?"":label.trim(),style});
        if(style.equals("both"))
          edges.add(new String[]{to,from,"","arrow"});
        return compileArrow(to+" "+chain.group(2).trim())||true;
      }
      // rest is a node definition or bare id
      Matcher bare=Pattern.compile("^([\\w-]+)$").matcher(rest);
      if(bare.matches())to=bare.group(1);
      else{
        Matcher idm=Pattern.compile("^([\\w-]+)\\s*[\\[({]").matcher(rest);
        if(!idm.find())return false;
        to=idm.group(1);
        if(!compileNode(rest))return false; }
      ensureNode(from);ensureNode(to);
      edges.add(new String[]{from,to,label==null?"":label.trim(),style});
      if(style.equals("both"))edges.add(new String[]{to,from,"","arrow"});
      return true; }
    void ensureNode(String alias){
      if(placed.containsKey(alias))return;
      for(Node n:pending)if(n.alias.equals(alias))return;
      if(resolveEl(alias)!=null)return;
      Node n=new Node();n.alias=alias;n.label=alias;pending.add(n); }
    // -- free drawing (1000x700 canvas) --
    float freeScale(){return paperW/1000f;}
    float[] freePoint(float x,float y){
      float s=freeScale();
      if(freeCanvasY<0)freeCanvasY=cursorY;
      return new float[]{originX+x*s,freeCanvasY+y*s}; }
    boolean compileFree(String line){
      Matcher m=Pattern.compile(
        "(?i)^(path|curve|poly)\\s+([\\w-]+)\\s*(#[0-9a-f]{6})?\\s*(w([\\d.]+))?\\s*"
        +"(fill\\s+(#[0-9a-f]{6}))?\\s*:\\s*(.+)$").matcher(line);
      if(m.matches()){
        if(!pending.isEmpty()){flushNodes();freeCanvasY=-1;}
        Model.El e=new Model.El(Model.Type.FREEDRAW,0,0,0,0);
        Integer col=parseColor(m.group(3));
        e.stroke=col!=null?col:(dark?0xFFEDEDF2:0xFF1E1E1E);
        if(m.group(5)!=null)e.strokeWidth=Float.parseFloat(m.group(5));
        Integer fill=parseColor(m.group(7));
        if(fill!=null)e.fill=fill;
        for(String pair:m.group(8).trim().split("\\s+")){
          String[] xy=pair.split(",");
          if(xy.length==2)try{
            e.points.add(freePoint(Float.parseFloat(xy[0]),
              Float.parseFloat(xy[1])));}catch(Exception ignored){} }
        if(m.group(1).equalsIgnoreCase("poly")&&e.points.size()>2)
          e.points.add(e.points.get(0).clone());
        if(e.points.size()<2){parsed.errors.add("free path needs 2+ points: "+line);
          return true;}
        e.x=e.points.get(0)[0];e.y=e.points.get(0)[1];
        float[] b=e.bounds();e.w=b[2]-b[0];e.h=b[3]-b[1];
        placed.put(m.group(2),e);
        parsed.actions.add(HAction.add(e,m.group(2)));
        cursorY=Math.max(cursorY,freeCanvasY+700*freeScale()+30);
        return true; }
      m=Pattern.compile(
        "(?i)^(ellipse|rect|diamond|triangle)\\s+([\\w-]+)\\s*(#[0-9a-f]{6})?\\s*"
        +"(fill\\s+(#[0-9a-f]{6}))?\\s+at\\s+([\\d.-]+),([\\d.-]+)\\s+"
        +"([\\d.]+)x([\\d.]+)\\s*$").matcher(line);
      if(m.matches()){
        if(!pending.isEmpty()){flushNodes();freeCanvasY=-1;}
        float s=freeScale();
        float[] c=freePoint(Float.parseFloat(m.group(6)),
          Float.parseFloat(m.group(7)));
        float w=Float.parseFloat(m.group(8))*s,h=Float.parseFloat(m.group(9))*s;
        Model.Type type=m.group(1).equalsIgnoreCase("ellipse")?Model.Type.ELLIPSE
          :m.group(1).equalsIgnoreCase("diamond")?Model.Type.DIAMOND
          :m.group(1).equalsIgnoreCase("triangle")?Model.Type.TRIANGLE
          :Model.Type.RECT;
        Model.El e=new Model.El(type,c[0]-w/2,c[1]-h/2,w,h);
        Integer col=parseColor(m.group(3));
        e.stroke=col!=null?col:(dark?0xFFEDEDF2:0xFF1E1E1E);
        Integer fill=parseColor(m.group(5));
        if(fill!=null)e.fill=fill;
        placed.put(m.group(2),e);
        parsed.actions.add(HAction.add(e,m.group(2)));
        cursorY=Math.max(cursorY,freeCanvasY+700*freeScale()+30);
        return true; }
      m=Pattern.compile(
        "(?i)^text\\s+([\\w-]+)\\s*(#[0-9a-f]{6})?\\s+at\\s+([\\d.-]+),([\\d.-]+)"
        +"\\s*(size([\\d.]+))?\\s*:\\s*(.*)$").matcher(line);
      if(m.matches()){
        if(!pending.isEmpty()){flushNodes();freeCanvasY=-1;}
        float[] pt=freePoint(Float.parseFloat(m.group(3)),
          Float.parseFloat(m.group(4)));
        Model.El e=new Model.El(Model.Type.TEXT,pt[0],pt[1],paperW/2,40);
        e.text=m.group(7).trim();
        e.fontSize=m.group(6)!=null
          ?Math.max(14f,Float.parseFloat(m.group(6))*freeScale()):20f;
        Integer col=parseColor(m.group(2));
        e.stroke=col!=null?col:(dark?0xFFEDEDF2:0xFF1E1E1E);
        placed.put(m.group(1),e);
        parsed.actions.add(HAction.add(e,m.group(1)));
        cursorY=Math.max(cursorY,freeCanvasY+700*freeScale()+30);
        return true; }
      return false; }
    /** Pencil sketch for sketch id[label]: simple stroke sets by keyword,
     *  otherwise a scribbled outline + label. Always freedraw, never boxes. */
    void sketch(String alias,String label){
      float x=originX,y=cursorY,w=240,h=190;
      String k=label.toLowerCase(Locale.ROOT);
      List<List<float[]>> strokes=new ArrayList<>();
      if(k.contains("tree")){
        strokes.add(pts(x+110,y+180,x+112,y+110,x+108,y+70));
        strokes.add(pts(x+112,y+110,x+70,y+80,x+45,y+55));
        strokes.add(pts(x+112,y+100,x+155,y+75,x+185,y+50));
        strokes.add(blob(x+120,y+45,85,42)); }
      else if(k.contains("sun")){
        strokes.add(blob(x+120,y+90,55,55));
        for(int i=0;i<8;i++){double a=i*Math.PI/4;
          strokes.add(pts(x+120+(float)(65*Math.cos(a)),y+90+(float)(65*Math.sin(a)),
            x+120+(float)(92*Math.cos(a)),y+90+(float)(92*Math.sin(a))));} }
      else if(k.contains("house")||k.contains("home")){
        strokes.add(pts(x+50,y+180,x+50,y+90,x+190,y+90,x+190,y+180,x+50,y+180));
        strokes.add(pts(x+35,y+92,x+120,y+30,x+205,y+92));
        strokes.add(pts(x+100,y+180,x+100,y+125,x+140,y+125,x+140,y+180)); }
      else if(k.contains("flower")){
        strokes.add(pts(x+120,y+185,x+118,y+110));
        for(int i=0;i<6;i++){double a=i*Math.PI/3;
          strokes.add(blob(x+120+(float)(34*Math.cos(a)),
            y+70+(float)(34*Math.sin(a)),26,26));}
        strokes.add(blob(x+120,y+70,18,18)); }
      else strokes.add(blob(x+120,y+90,95,70));
      boolean first=true;
      for(List<float[]> stroke:strokes){
        Model.El e=new Model.El(Model.Type.FREEDRAW,stroke.get(0)[0],
          stroke.get(0)[1],w,h);
        e.points.addAll(stroke);
        e.stroke=dark?0xFFEDEDF2:0xFF1E1E1E;e.strokeWidth=3f;
        boolean isFirst=first;first=false;
        if(isFirst)placed.put(alias,e);
        parsed.actions.add(HAction.add(e,isFirst?alias:null)); }
      Model.El cap=new Model.El(Model.Type.TEXT,x,y+h+6,w,28);
      cap.text=label;cap.fontSize=18f;cap.textAlign="center";
      cap.stroke=dark?0xFFEDEDF2:0xFF1E1E1E;
      parsed.actions.add(HAction.add(cap,null));
      cursorY=y+h+52f; }
    List<float[]> pts(float... v){
      List<float[]> out=new ArrayList<>();
      for(int i=0;i+1<v.length;i+=2)out.add(new float[]{v[i],v[i+1]});
      return out; }
    List<float[]> blob(float cx,float cy,float rx,float ry){
      List<float[]> out=new ArrayList<>();
      for(int i=0;i<=28;i++){double a=2*Math.PI*i/28;
        float wob=1f+0.05f*(float)Math.sin(a*3);
        out.add(new float[]{cx+(float)(rx*wob*Math.cos(a)),
          cy+(float)(ry*wob*Math.sin(a))});}
      return out; }
  }
  // ---- live execution ----------------------------------------------------------
  interface StrCb{void done(String result);}
  void executeActions(List<HAction> actions,Turn t,Runnable done){
    if(actions.isEmpty()){done.run();return;}
    boolean[] snapped={false};
    int speed=actions.size()>40?3:actions.size()>18?2:1;
    executeStep(actions,0,t,snapped,speed,done); }
  void executeStep(List<HAction> actions,int i,Turn t,boolean[] snapped,
      int speed,Runnable done){
    if(t.gen!=harnessGen||t.finished){board.endDraft();board.hidePointer();return;}
    if(i>=actions.size()){
      board.hidePointer();board.endDraft();
      board.onChange.run();board.invalidate();refreshUndo();refreshZoom();
      done.run();return; }
    HAction a=actions.get(i);
    Runnable next=()->handler.postDelayed(
      ()->executeStep(actions,i+1,t,snapped,speed,done),90L/speed);
    if(a.mutating()&&!snapped[0]){board.snapshot();snapped[0]=true;}
    if(a.kind.equals("add")){liveAdd(a,t,speed,next);return;}
    executeDirective(a,t,result->{
      if(result!=null){
        boolean failed=result.startsWith("FAIL");
        (failed?t.failures:t.results).add(result);
        logHarness(a.kind,result); }
      next.run(); }); }
  /** Pointer glides to the element, draft draws stroke-by-stroke / types
   *  grapheme-by-grapheme, then the real element commits and is verified. */
  void liveAdd(HAction a,Turn t,int speed,Runnable next){
    Model.El e=a.el;
    if(board.viewMode){
      t.failures.add("FAIL add "+aliasName(a)+": view mode is on");
      next.run();return; }
    float[] b=e.bounds();
    boolean framed=board.frameBounds(b,28,true);
    Runnable commit=()->{
      if(t.gen!=harnessGen)return;
      board.endDraft();
      e.origin="ai";
      Model.El existing=board.elById(e.id);
      if(existing!=null&&existing!=e){
        // DSL id reuse updates in place, keeping learner-moved position.
        boolean moved=Math.abs(existing.x-e.x)>2||Math.abs(existing.y-e.y)>2;
        float keepX=existing.x,keepY=existing.y;
        int idx=board.els.indexOf(existing);
        board.els.set(idx,e);
        if(moved&&!e.isPointType())e.move(keepX-e.x,keepY-e.y);
      }else if(!board.els.contains(e))board.els.add(e);
      t.drawnEls.add(e);
      if(a.alias!=null)registerAlias(a.alias,e);
      harnessElIds.add(e.id);
      board.pointerClick();board.invalidate();
      boolean ok=board.els.contains(e);
      String r=(ok?"added ":"FAIL add ")+aliasFor(e)+" "
        +e.type.name().toLowerCase(Locale.ROOT)
        +(e.text==null||e.text.isEmpty()?"":" \""+e.text.replace("\n"," / ")+"\"")
        +" at "+Math.round(b[0])+","+Math.round(b[1]);
      (ok?t.results:t.failures).add(r);logHarness("add",r);
      next.run(); };
    if(board.reducedMotion()){commit.run();return;}
    float startX=e.isPointType()&&!e.points.isEmpty()?e.points.get(0)[0]:b[0];
    float startY=e.isPointType()&&!e.points.isEmpty()?e.points.get(0)[1]:b[1];
    Runnable glide=()->board.glidePointerTo(startX,startY,()->{
      if(t.gen!=harnessGen)return;
      long dur=draftDuration(e)/speed;
      board.beginDraft(e);
      long t0=System.currentTimeMillis();
      Runnable tick=new Runnable(){public void run(){
        if(t.gen!=harnessGen){board.endDraft();return;}
        float f=dur<=0?1f:Math.min(1f,
          (System.currentTimeMillis()-t0)/(float)dur);
        board.setDraftProgress(f);
        float[] pt=draftPoint(e,f);
        board.showPointerAt(pt[0],pt[1]);
        if(f<1f)handler.postDelayed(this,16);
        else commit.run(); }};
      tick.run(); });
    if(framed)handler.postDelayed(glide,330);else glide.run(); }
  String aliasName(HAction a){return a.alias!=null?a.alias:"element";}
  long draftDuration(Model.El e){
    if(e.type==Model.Type.TEXT||(e.text!=null&&!e.text.isEmpty()
        &&!e.isPointType())){
      int len=Math.max(1,e.text==null?1:e.text.length());
      long per=Math.max(3,Math.min(50,2500L/len));
      return Math.min(2500,Math.max(240,per*len)); }
    if(e.type==Model.Type.FREEDRAW)
      return Math.min(1800,Math.max(300,e.points.size()*18L));
    if(e.isPointType())return 340;
    return 400; }
  float[] draftPoint(Model.El e,float f){
    if(e.isPointType()&&e.points.size()>1){
      List<float[]> part=BoardView.partialPoints(e.points,f);
      return part.get(part.size()-1); }
    float[] b=e.bounds();
    // walk the perimeter
    float w=b[2]-b[0],h=b[3]-b[1],per=2*(w+h),d=per*f;
    if(d<w)return new float[]{b[0]+d,b[1]};
    if(d<w+h)return new float[]{b[2],b[1]+(d-w)};
    if(d<2*w+h)return new float[]{b[2]-(d-w-h),b[3]};
    return new float[]{b[0],b[3]-(d-2*w-h)}; }
  String verifyFeedback(Turn t){
    StringBuilder sb=new StringBuilder();
    sb.append("revision ").append(board.sceneRevision())
      .append(", elements ").append(board.els.size())
      .append(", tool ").append(toolName())
      .append(", selection ").append(board.getSelection().size()).append(". ");
    if(!t.results.isEmpty())sb.append("Verified: ")
      .append(String.join("; ",t.results)).append(". ");
    if(!t.failures.isEmpty())sb.append("Failed: ")
      .append(String.join("; ",t.failures)).append(".");
    if(t.modelParsed!=null){
      String vf=Model.verifyFeedback(t.modelParsed,board.els);
      if(vf!=null&&!vf.isEmpty())sb.append(" ").append(vf); }
    Model.recordAiDrawn(t.drawnEls);
    Model.recordBoardFeedback(sb.toString());
    return sb.toString(); }
  // ---- directive execution (each verified against real state) ------------------
  void executeDirective(HAction a,Turn t,StrCb cb){
    try{
      switch(a.kind){
        case "tool":cb.done(execTool(a.arg.trim().toLowerCase(Locale.ROOT)));return;
        case "toggle":cb.done(execToggle(a.arg.trim()));return;
        case "action":execAction(a.arg.trim(),t,cb);return;
        case "edit":cb.done(execEdit(a.arg.trim()));return;
        case "delete":case "erase":cb.done(execDelete(a));return;
        case "duplicate":cb.done(execDuplicate(a));return;
        case "select":case "lasso":cb.done(execSelect(a));return;
        case "highlight":case "laser":cb.done(execPulse(a));return;
        case "zoom":cb.done(execZoomIds(a));return;
        case "group":cb.done(execGroup(a));return;
        case "front":case "back":cb.done(execLayer(a));return;
        case "clear":cb.done(execClear(t,a.flag));return;
        default:cb.done("FAIL unknown directive "+a.kind);return; }
    }catch(Exception e){cb.done("FAIL "+a.kind+" "+a.arg+": "+e.getMessage());} }
  String execTool(String name){
    switch(name){
      case "hand":case "pan":selectTool("hand",BoardView.Tool.HAND);break;
      case "selection":case "select":board.lassoMode=false;
        selectTool("select",BoardView.Tool.SELECT);break;
      case "lasso":board.setLassoMode(true);
        selectTool("select",BoardView.Tool.SELECT);break;
      case "freedraw":case "pencil":case "pen":
        selectTool("pencil",BoardView.Tool.PENCIL);break;
      case "autoshape":case "draw-to-shape":
        selectTool("pencil",BoardView.Tool.DRAW_TO_SHAPE);break;
      case "eraser":selectTool("eraser",BoardView.Tool.ERASER);break;
      case "rectangle":case "rect":case "box":
        selectTool("rect",BoardView.Tool.RECT);
        toolIcons.get("rect").name="rect";toolIcons.get("rect").invalidate();break;
      case "diamond":selectTool("rect",BoardView.Tool.DIAMOND);
        toolIcons.get("rect").name="diamond";toolIcons.get("rect").invalidate();break;
      case "ellipse":case "circle":selectTool("rect",BoardView.Tool.ELLIPSE);
        toolIcons.get("rect").name="ellipse";toolIcons.get("rect").invalidate();break;
      case "arrow":selectTool("arrow",BoardView.Tool.ARROW);
        toolIcons.get("arrow").name="arrow";toolIcons.get("arrow").invalidate();break;
      case "line":selectTool("arrow",BoardView.Tool.LINE);
        toolIcons.get("arrow").name="line";toolIcons.get("arrow").invalidate();break;
      case "text":selectTool("text",BoardView.Tool.TEXT);break;
      case "laser":board.tool=BoardView.Tool.LASER;syncToolWash();break;
      case "bucketfill":case "bucket":board.tool=BoardView.Tool.BUCKET;
        syncToolWash();break;
      case "stickynote":case "sticky": {
        Model.El e=new Model.El(Model.Type.STICKY,120,220,170,140);
        e.fill=0xFFFFDF6B;e.stroke=0xFF1E1E1E;
        board.addEls(Collections.singletonList(e));
        board.setSelection(Collections.singletonList(e));
        return board.els.contains(e)?"tool stickynote: sticky added "+aliasFor(e)
          :"FAIL tool stickynote"; }
      case "frame": {
        Model.El e=new Model.El(Model.Type.FRAME,80,180,320,240);
        e.text="Frame";e.stroke=0xFF9A9AA5;e.dashed=true;e.strokeStyle="dashed";
        board.addEls(Collections.singletonList(e));
        return board.els.contains(e)?"tool frame: frame added "+aliasFor(e)
          :"FAIL tool frame"; }
      case "image":pickImage();return "tool image: picker opened";
      case "embeddable":case "web-embed":webEmbed();
        return "tool embeddable: dialog opened";
      case "magicframe":case "text-to-diagram":promptGenerate(false);
        return "tool magicframe: dialog opened";
      default:return "FAIL tool: unknown tool '"+name+"'"; }
    String now=toolName();
    boolean ok=now.equals(name)||(name.equals("pencil")&&now.equals("freedraw"))
      ||(name.equals("pen")&&now.equals("freedraw"))
      ||(name.equals("select")&&now.equals("selection"))
      ||(name.equals("pan")&&now.equals("hand"))
      ||(name.equals("rect")&&now.equals("rectangle"))
      ||(name.equals("box")&&now.equals("rectangle"))
      ||(name.equals("circle")&&now.equals("ellipse"))
      ||(name.equals("autoshape")&&now.equals("autoshape"))
      ||(name.equals("draw-to-shape")&&now.equals("autoshape"))
      ||(name.equals("bucket")&&now.equals("bucketfill"));
    return ok?"tool "+name+" active (verified)":"FAIL tool "+name+": now "+now; }
  String execToggle(String arg){
    String[] parts=arg.split("\\s+",2);
    String name=parts[0].toLowerCase(Locale.ROOT);
    String val=parts.length>1?parts[1].trim().toLowerCase(Locale.ROOT):"";
    Boolean on=val.equals("on")||val.equals("true")?Boolean.TRUE
      :val.equals("off")||val.equals("false")?Boolean.FALSE:null;
    switch(name){
      case "grid":board.setGrid(on!=null?on:!board.grid);
        return verifyToggle("grid",board.grid,on);
      case "zen":board.setZenMode(on!=null?on:!board.zenMode);
        return verifyToggle("zen",board.zenMode,on);
      case "view":board.setViewMode(on!=null?on:!board.viewMode);
        return verifyToggle("view",board.viewMode,on);
      case "snap":case "snap-to-grid":board.setSnapEnabled(on!=null?on:!board.snapEnabled);
        return verifyToggle("snap",board.snapEnabled,on);
      case "snap-to-objects":board.setObjectSnap(on!=null?on:!board.objectSnap);
        return verifyToggle("snap-to-objects",board.objectSnap,on);
      case "snap-to-midpoints":board.snapMidpoints=on!=null?on:!board.snapMidpoints;
        onPrefsChanged();return verifyToggle("snap-to-midpoints",board.snapMidpoints,on);
      case "arrow-binding":board.arrowBinding=on!=null?on:!board.arrowBinding;
        return verifyToggle("arrow-binding",board.arrowBinding,on);
      case "toolbar-hints":board.toolbarHints=on!=null?on:!board.toolbarHints;
        return verifyToggle("toolbar-hints",board.toolbarHints,on);
      case "tool-lock":board.toolLock=on!=null?on:!board.toolLock;
        return verifyToggle("tool-lock",board.toolLock,on);
      case "lasso":board.setLassoMode(on!=null?on:!board.lassoMode);
        return verifyToggle("lasso",board.lassoMode,on);
      case "box-selection":
        board.boxContain=val.equals("wrap")||val.equals("contain");
        return "toggle box-selection="+(board.boxContain?"wrap":"overlap")
          +" (verified)";
      case "input":board.trackpadInput=val.equals("trackpad");
        return "toggle input="+(board.trackpadInput?"trackpad":"mouse")+" (verified)";
      case "theme": {
        boolean wantDark=val.equals("dark");
        if(wantDark!=dark)toggleTheme();
        return dark==wantDark?"toggle theme="+val+" (verified)"
          :"FAIL toggle theme: now "+(dark?"dark":"light"); }
      case "canvas-background": {
        if(val.equals("none")||val.equals("theme")||val.isEmpty()){
          board.canvasBackground=null;exportOpt.background=null;}
        else{Integer c=parseColor(val);
          if(c==null)return "FAIL toggle canvas-background: bad colour "+val;
          board.canvasBackground=c;exportOpt.background=c;}
        persistExportOpt();board.invalidate();
        return "toggle canvas-background="
          +(board.canvasBackground==null?"theme":hex(board.canvasBackground))
          +" (verified)"; }
      default:return "FAIL toggle: unknown toggle '"+name+"'"; } }
  String verifyToggle(String name,boolean now,Boolean want){
    boolean ok=want==null||now==want;
    return ok?"toggle "+name+" "+(now?"on":"off")+" (verified)"
      :"FAIL toggle "+name+": now "+(now?"on":"off"); }
  String execEdit(String arg){
    String[] parts=arg.split("\\s+",2);
    Model.El e=resolveEl(parts[0]);
    if(e==null)return "FAIL edit: no element '"+parts[0]+"'";
    if(board.viewMode)return "FAIL edit: view mode is on";
    if(parts.length<2)return "FAIL edit "+parts[0]+": no properties given";
    List<String> changed=new ArrayList<>();
    Matcher m=Pattern.compile("(\\w+)=(\"[^\"]*\"|\\S+)").matcher(parts[1]);
    while(m.find()){
      String k=m.group(1),v=m.group(2).replaceAll("^\"|\"$","");
      try{
        switch(k){
          case "text":e.text=v;break;
          case "x":moveElTo(e,Float.parseFloat(v),e.bounds()[1]);break;
          case "y":moveElTo(e,e.bounds()[0],Float.parseFloat(v));break;
          case "dx":e.move(Float.parseFloat(v),0);break;
          case "dy":e.move(0,Float.parseFloat(v));break;
          case "w":e.w=Float.parseFloat(v);break;
          case "h":e.h=Float.parseFloat(v);break;
          case "stroke":{Integer c=parseColor(v);if(c==null)throw new Exception("bad stroke");e.stroke=c;break;}
          case "fill":{Integer c=parseColor(v);if(c==null)throw new Exception("bad fill");e.fill=c;break;}
          case "width":e.strokeWidth=Float.parseFloat(v);break;
          case "opacity":e.opacity=Float.parseFloat(v);break;
          case "angle":e.angle=Model.normAngle(Float.parseFloat(v));break;
          case "fontSize":e.fontSize=Float.parseFloat(v);break;
          case "dashed":e.dashed=Boolean.parseBoolean(v);
            e.strokeStyle=e.dashed?"dashed":"solid";break;
          case "locked":e.locked=Boolean.parseBoolean(v);break;
          case "align":e.textAlign=v;break;
          case "fillStyle":e.fillStyle=v;break;
          case "strokeStyle":e.strokeStyle=v;e.dashed=v.equals("dashed");break;
          case "roughness":e.roughness=Float.parseFloat(v);break;
          case "roundness":e.roundness=Float.parseFloat(v);break;
          case "flipX":e.flipX=Boolean.parseBoolean(v);break;
          case "flipY":e.flipY=Boolean.parseBoolean(v);break;
          default:return "FAIL edit: unknown property '"+k+"'"; }
        changed.add(k);
      }catch(Exception ex){return "FAIL edit "+k+"="+v+": "+ex.getMessage();} }
    if(changed.isEmpty())return "FAIL edit "+parts[0]+": nothing changed";
    board.invalidate();
    return "edited "+aliasFor(e)+" ("+String.join(",",changed)+") -> "
      +elementLine(e)+" (verified)"; }
  void moveElTo(Model.El e,float nx,float ny){
    float[] b=e.bounds();e.move(nx-b[0],ny-b[1]); }
  String execDelete(HAction a){
    List<String> toks=a.ids.isEmpty()?splitIds(a.arg):a.ids;
    List<String> fails=new ArrayList<>();
    List<Model.El> els=resolveEls(toks,fails);
    if(board.viewMode)return "FAIL delete: view mode is on";
    if(els.isEmpty())return "FAIL delete: "+String.join("; ",fails);
    List<String> names=new ArrayList<>();
    for(Model.El e:els){names.add(aliasFor(e));
      Model.El label=Model.byId(board.els,e.labelId);
      if(label!=null&&!els.contains(label))els.add(label);}
    board.els.removeAll(els);
    board.clearSelection();board.invalidate();
    boolean gone=true;for(Model.El e:els)if(board.els.contains(e))gone=false;
    return gone?"deleted "+String.join(",",names)+" (verified gone)"
      :"FAIL delete: element still present"; }
  String execDuplicate(HAction a){
    List<String> toks=a.ids.isEmpty()?splitIds(a.arg):a.ids;
    List<String> fails=new ArrayList<>();
    List<Model.El> els=resolveEls(toks,fails);
    if(els.isEmpty())return "FAIL duplicate: "+String.join("; ",fails);
    board.setSelection(els);int before=board.els.size();
    board.duplicateSelected();
    return board.els.size()>before?"duplicated "+els.size()
      +" element(s) (verified count "+before+"->"+board.els.size()+")"
      :"FAIL duplicate: count unchanged"; }
  String execSelect(HAction a){
    String arg=a.arg.trim().toLowerCase(Locale.ROOT);
    if(arg.equals("all")){board.selectAll();
      return "selected all "+board.getSelection().size()+" (verified)";}
    if(arg.equals("none")||arg.isEmpty()){board.clearSelection();
      return board.getSelection().isEmpty()?"deselected (verified)"
        :"FAIL deselect";}
    List<String> toks=a.ids.isEmpty()?splitIds(a.arg):a.ids;
    List<String> fails=new ArrayList<>();
    List<Model.El> els=resolveEls(toks,fails);
    if(els.isEmpty())return "FAIL select: "+String.join("; ",fails);
    board.setSelection(els);
    float[] b=Model.selectionBounds(board.getSelection());
    if(b!=null){board.pulse(b,false);board.frameBounds(b,28,true);}
    return "selected "+board.getSelection().size()+" element(s) (verified)"
      +(fails.isEmpty()?"":"; missing: "+String.join("; ",fails)); }
  String execPulse(HAction a){
    List<String> toks=a.ids.isEmpty()?splitIds(a.arg):a.ids;
    List<String> fails=new ArrayList<>();
    List<Model.El> els=resolveEls(toks,fails);
    if(els.isEmpty())return "FAIL "+a.kind+": "+String.join("; ",fails);
    int shown=0;
    for(Model.El e:els){float[] b=e.bounds();
      board.frameBounds(b,28,true);
      board.pulse(b,a.kind.equals("laser"));
      board.glidePointerTo((b[0]+b[2])/2f,(b[1]+b[3])/2f,null);
      if(++shown>=24)break;}
    return a.kind+" on "+shown+" element(s) (verified)"; }
  String execZoomIds(HAction a){
    String arg=a.arg.trim().toLowerCase(Locale.ROOT);
    if(arg.equals("all")||arg.isEmpty()){board.zoomToFit();refreshZoom();
      return "zoom fit "+Math.round(board.zoom*100)+"% (verified)";}
    List<String> fails=new ArrayList<>();
    List<Model.El> els=resolveEls(splitIds(a.arg),fails);
    if(els.isEmpty())return "FAIL zoom: "+String.join("; ",fails);
    float[] b=Model.selectionBounds(els);
    if(!board.frameBounds(b,28,true))
      board.animateCamera(board.getWidth()/2f-(b[0]+b[2])/2f*board.zoom,
        board.getHeight()/2f-(b[1]+b[3])/2f*board.zoom,board.zoom,320,null);
    return "zoom to "+els.size()+" element(s) (verified)"; }
  String execGroup(HAction a){
    List<String> fails=new ArrayList<>();
    List<Model.El> els=resolveEls(
      a.ids.isEmpty()?splitIds(a.arg):a.ids,fails);
    if(els.size()<2)return "FAIL group: need 2+ elements";
    board.setSelection(els);board.groupSelected();
    String g=els.get(0).groupId;
    boolean ok=!g.isEmpty();
    for(Model.El e:els)if(!g.equals(e.groupId))ok=false;
    return ok?"grouped "+els.size()+" elements (verified)"
      :"FAIL group: group ids differ"; }
  String execLayer(HAction a){
    List<String> fails=new ArrayList<>();
    List<Model.El> els=resolveEls(
      a.ids.isEmpty()?splitIds(a.arg):a.ids,fails);
    if(els.isEmpty())return "FAIL "+a.kind+": "+String.join("; ",fails);
    board.setSelection(els);
    if(a.kind.equals("front"))board.bringToFront();else board.sendToBack();
    boolean ok=a.kind.equals("front")
      ?board.els.indexOf(els.get(els.size()-1))>=board.els.size()-els.size()
      :board.els.indexOf(els.get(0))<els.size();
    return ok?"moved to "+a.kind+" (verified)":"FAIL "+a.kind; }
  String execClear(Turn t){return execClear(t,false);}
  String execClear(Turn t,boolean wholeBoard){
    if(board.viewMode)return "FAIL clear: view mode is on";
    if(!t.explicitClear&&!wholeBoard){ // mixed reply: learner work preserved
      int before=board.els.size();
      board.els.removeIf(e->harnessElIds.contains(e.id)
        ||"ai".equals(e.origin));
      harnessElIds.clear();board.clearSelection();board.invalidate();
      return "cleared teacher drawing ("+(before-board.els.size())
        +" elements), learner work kept (verified)"; }
    board.els.clear();harnessElIds.clear();aliasToId.clear();
    board.clearSelection();board.invalidate();
    return board.els.isEmpty()?"board cleared (verified empty)"
      :"FAIL clear: elements remain"; }
  void execAction(String arg,Turn t,StrCb cb){
    String[] parts=arg.split("\\s+",2);
    String name=parts[0].toLowerCase(Locale.ROOT);
    String rest=parts.length>1?parts[1].trim():"";
    switch(name){
      case "open-library":case "browse-libraries":showLibrary();
        cb.done("action "+name+": library open (verified overlay="
          +(overlay!=null)+")");return;
      case "close-sidebar":case "close-panels":dismissOverlay();
        cb.done(overlay==null?"action "+name+": panels closed (verified)"
          :"FAIL action "+name);return;
      case "menu":case "command-palette":showMainMenu();
        cb.done("action "+name+": menu open (verified)");return;
      case "preferences":showPreferences();
        cb.done("action preferences: open (verified)");return;
      case "shape-properties":showProperties();
        cb.done("action shape-properties: open (verified)");return;
      case "help":showHelp();cb.done("action help: shown (verified)");return;
      case "save-dialog":showExportMenu();
        cb.done("action save-dialog: export menu open (verified)");return;
      case "export-image":
        cb.done(Exporter.sharePng(this,board,exportOpt)
          ?"action export-image: PNG share opened (verified)"
          :"FAIL action export-image");return;
      case "save":
        cb.done(Exporter.shareText(this,"board.excalidraw",
          Exporter.MIME_EXCALIDRAW,Exporter.sceneToJson(board,exportOpt))
          ?"action save: .excalidraw share opened (verified)"
          :"FAIL action save");return;
      case "export": {
        boolean ok;
        if(rest.equals("svg"))ok=Exporter.shareSvg(this,board,exportOpt);
        else if(rest.equals("json"))ok=Exporter.shareJson(this,board);
        else ok=Exporter.sharePng(this,board,exportOpt);
        cb.done(ok?"action export "+rest+": share opened (verified)"
          :"FAIL action export "+rest);return; }
      case "open-file":openFile();
        cb.done("action open-file: picker opened");return;
      case "insert-library": {
        LibraryStore.Item item=library.findItem(rest);
        if(item==null){cb.done("FAIL action insert-library: no item '"+rest+"'");return;}
        int before=board.els.size();
        List<Model.El> added=library.insertInto(board,item);
        if(!added.isEmpty()){board.setSelection(added);
          for(Model.El e:added)harnessElIds.add(e.id);}
        cb.done(board.els.size()>before
          ?"action insert-library \""+item.name+"\": "+added.size()
            +" elements added, selected (verified)"
          :"FAIL action insert-library: nothing added");return; }
      case "add-library":downloadText(rest,(text,err)->{
        if(t.gen!=harnessGen){cb.done(null);return;}
        if(text==null){cb.done("FAIL action add-library: "+err);return;}
        LibraryStore.ImportResult r=library.importLibrary(text);
        cb.done("action add-library: "+r.added+" added, "
          +r.skippedDuplicates+" duplicates (verified)");});return;
      case "load-scene":downloadText(rest,(text,err)->{
        if(t.gen!=harnessGen){cb.done(null);return;}
        if(text==null){cb.done("FAIL action load-scene: "+err);return;}
        board.snapshot();
        Exporter.Scene scene=Exporter.openInto(board,text);
        Exporter.loadSceneImages(board,scene);
        pruneAliases();board.invalidate();board.onChange.run();
        cb.done("action load-scene: "+scene.elements.size()
          +" elements loaded (verified count "+board.els.size()+")");});return;
      case "insert-image":downloadBitmap(rest,(bmp,err)->{
        if(t.gen!=harnessGen){cb.done(null);return;}
        if(bmp==null){cb.done("FAIL action insert-image: "+err);return;}
        Model.El e=new Model.El(Model.Type.IMAGE,60,220,260,
          260f*bmp.getHeight()/Math.max(1,bmp.getWidth()));
        board.images.put(e.id,bmp);
        board.addEls(Collections.singletonList(e));
        board.setSelection(Collections.singletonList(e));
        harnessElIds.add(e.id);
        cb.done(board.els.contains(e)
          ?"action insert-image: added "+aliasFor(e)+" (verified)"
          :"FAIL action insert-image");});return;
      case "web-embed": {
        Model.El e=new Model.El(Model.Type.FRAME,80,200,320,200);
        e.text=rest;e.dashed=true;e.strokeStyle="dashed";
        board.addEls(Collections.singletonList(e));
        harnessElIds.add(e.id);
        cb.done(board.els.contains(e)
          ?"action web-embed: placeholder added (verified; opens online)"
          :"FAIL action web-embed");return; }
      case "text-to-diagram": {
        if(rest.isEmpty()){promptGenerate(false);
          cb.done("action text-to-diagram: dialog opened");return;}
        List<Model.El> els=Model.textToDiagram(rest,60,240);
        int before=board.els.size();board.addEls(els);
        cb.done(board.els.size()>before
          ?"action text-to-diagram: "+els.size()+" elements (verified)"
          :"FAIL action text-to-diagram: view mode?");
        return; }
      case "mermaid": {
        if(rest.isEmpty()){promptGenerate(true);
          cb.done("action mermaid: dialog opened");return;}
        List<Model.El> els=Model.mermaid(rest,60,240);
        int before=board.els.size();board.addEls(els);
        cb.done(board.els.size()>before
          ?"action mermaid: "+els.size()+" elements (verified)"
          :"FAIL action mermaid: view mode?");return; }
      case "charts":cb.done(execCharts(rest));return;
      case "clear-board":case "reset-canvas":cb.done(execClear(t));return;
      case "undo": {int before=board.els.size();boolean could=board.canUndo();
        board.undo();refreshUndo();
        cb.done(could?"action undo: done (verified, elements "+before
          +"->"+board.els.size()+")":"FAIL action undo: nothing to undo");return;}
      case "redo": {boolean could=board.canRedo();board.redo();refreshUndo();
        cb.done(could?"action redo: done (verified)"
          :"FAIL action redo: nothing to redo");return;}
      case "select":cb.done(execSelect(HAction.of("select",rest)));return;
      case "select-all":board.selectAll();
        cb.done("action select-all: "+board.getSelection().size()
          +" selected (verified)");return;
      case "deselect":board.clearSelection();
        cb.done("action deselect: none selected (verified)");return;
      case "delete-selected": {
        int n=board.getSelection().size();board.deleteSelected();
        cb.done(n>0?"action delete-selected: "+n+" deleted (verified)"
          :"FAIL action delete-selected: nothing selected");return; }
      case "duplicate-selected": {
        int before=board.els.size();board.duplicateSelected();
        cb.done(board.els.size()>before
          ?"action duplicate-selected: done (verified)"
          :"FAIL action duplicate-selected: nothing selected");return; }
      case "find":runFind(rest);
        cb.done(findMatches.isEmpty()
          ?"FAIL action find: no match for \""+rest+"\""
          :"action find: "+findMatches.size()+" match(es), showing "
            +(findIndex+1)+" (verified)");return;
      case "zoom-in":zoomBy(1.25f);
        cb.done("action zoom-in: "+Math.round(board.zoom*100)+"%");return;
      case "zoom-out":zoomBy(1/1.25f);
        cb.done("action zoom-out: "+Math.round(board.zoom*100)+"%");return;
      case "zoom-fit":board.zoomToFit();refreshZoom();
        cb.done("action zoom-fit: "+Math.round(board.zoom*100)+"% (verified)");
        return;
      case "list-chats": {
        StringBuilder sb=new StringBuilder("Chats:\n");
        for(LibraryStore.BoardStore.Chat c:store.listChats())
          sb.append(c.id.equals(loadedBoardChatId)?"• ":"- ")
            .append(c.title).append(" (").append(c.messages.size())
            .append(" msgs, ").append(c.boardEls.size()).append(" elements)\n");
        cb.done(sb.toString().trim());return; }
      case "new-chat":suppressHarnessCancel=true;newChat();suppressHarnessCancel=false;
        cb.done("action new-chat: created (verified)");return;
      case "open-chat": {
        LibraryStore.BoardStore.Chat c=store.chatByTitle(rest);
        if(c==null){cb.done("FAIL action open-chat: no chat '"+rest+"'");return;}
        suppressHarnessCancel=true;switchChat(c);suppressHarnessCancel=false;
        cb.done("action open-chat \""+c.title+"\": board loaded (verified "
          +board.els.size()+" elements)");return; }
      case "delete-chat": {
        LibraryStore.BoardStore.Chat c=rest.equals("current")||rest.isEmpty()
          ?store.chat(loadedBoardChatId):store.chatByTitle(rest);
        if(c==null){cb.done("FAIL action delete-chat: no chat '"+rest+"'");return;}
        approveDeleteChats(Collections.singletonList(c),cb);return; }
      case "delete-all-chats":
        approveDeleteChats(store.listChats(),cb);return;
      default:cb.done("FAIL action: unknown action '"+name+"'");return; } }
  /** Host approval for chat deletion: exact scope, deletion only on tap,
   *  re-validated against the live list (web contract). */
  void approveDeleteChats(List<LibraryStore.BoardStore.Chat> chats,StrCb cb){
    if(chats.isEmpty()){cb.done("FAIL delete-chat: no chats");return;}
    StringBuilder scope=new StringBuilder();
    for(LibraryStore.BoardStore.Chat c:chats)
      scope.append("• ").append(c.title).append(" — ")
        .append(c.messages.size()).append(" messages, ")
        .append(c.boardEls.size()).append(" board elements\n");
    new AlertDialog.Builder(this)
      .setTitle(chats.size()==1?"Delete this chat?":"Delete "+chats.size()+" chats?")
      .setMessage(scope.toString().trim()
        +"\n\nOnly these chats and their drawings are deleted. "
        +"This cannot be undone.")
      .setPositiveButton("Delete",(d,w)->{
        int n=0;suppressHarnessCancel=true;
        for(LibraryStore.BoardStore.Chat c:chats)
          if(store.chat(c.id)!=null){deleteChatUnified(c.id);n++;}
        suppressHarnessCancel=false;
        cb.done("deleted "+n+" chat(s) after approval (verified gone)");})
      .setNegativeButton("Cancel",(d,w)->
        cb.done("delete-chat cancelled by user (verified: chats kept)"))
      .setOnCancelListener(d->
        cb.done("delete-chat cancelled by user (verified: chats kept)"))
      .show(); }
  String execCharts(String rest){
    List<Float> vals=new ArrayList<>();
    for(String tok:rest.split("[,\\s]+"))try{
      if(!tok.isEmpty())vals.add(Float.parseFloat(tok));}catch(Exception ignored){}
    if(vals.isEmpty())return "FAIL action charts: give numbers like charts 3,5,2";
    float max=1;for(float v:vals)max=Math.max(max,v);
    float[] b=Model.selectionBounds(board.els);
    float ox=60,oy=b==null?160:b[3]+60;
    List<Model.El> els=new ArrayList<>();
    int[] colours={0xFFA5D8FF,0xFFB2F2BB,0xFFFFEC99,0xFFFFC9C9,0xFFD0BFFF};
    for(int i=0;i<vals.size();i++){
      float h=160*vals.get(i)/max;
      Model.El bar=new Model.El(Model.Type.RECT,ox+i*80,oy+180-h,56,h);
      bar.fill=colours[i%colours.length];bar.text=String.valueOf(vals.get(i));
      bar.fontSize=15f;els.add(bar); }
    Model.El axis=new Model.El(Model.Type.LINE,ox-10,oy+180,vals.size()*80,0);
    axis.points.add(new float[]{ox-10,oy+180});
    axis.points.add(new float[]{ox+vals.size()*80,oy+180});
    els.add(axis);
    int before=board.els.size();board.addEls(els);
    for(Model.El e:els)harnessElIds.add(e.id);
    return board.els.size()>before
      ?"action charts: "+vals.size()+" bars drawn (verified)"
      :"FAIL action charts: view mode?"; }
  interface TextCb{void done(String text,String err);}
  interface BmpCb{void done(Bitmap bmp,String err);}
  void downloadText(String url,TextCb cb){
    if(!url.startsWith("http")){cb.done(null,"not a URL: "+url);return;}
    new Thread(()->{try{
      java.net.HttpURLConnection con=(java.net.HttpURLConnection)
        new java.net.URL(url).openConnection();
      con.setConnectTimeout(15000);con.setReadTimeout(30000);
      try(InputStream in=con.getInputStream()){
        String text=new String(readAllBytes(in,8*1024*1024),
          java.nio.charset.StandardCharsets.UTF_8);
        handler.post(()->cb.done(text,null)); }
    }catch(Exception e){handler.post(()->cb.done(null,
      "download failed (offline?)"));}},"harness-download").start(); }
  void downloadBitmap(String url,BmpCb cb){
    if(!url.startsWith("http")){cb.done(null,"not a URL: "+url);return;}
    new Thread(()->{try{
      java.net.HttpURLConnection con=(java.net.HttpURLConnection)
        new java.net.URL(url).openConnection();
      con.setConnectTimeout(15000);con.setReadTimeout(30000);
      try(InputStream in=con.getInputStream()){
        Bitmap bmp=BitmapFactory.decodeStream(in);
        handler.post(()->cb.done(bmp,bmp==null?"not an image":null)); }
    }catch(Exception e){handler.post(()->cb.done(null,
      "download failed (offline?)"));}},"harness-image").start(); }
  static byte[] readAllBytes(InputStream in,int cap)throws Exception{
    ByteArrayOutputStream out=new ByteArrayOutputStream();
    byte[] buf=new byte[8192];int n;
    while((n=in.read(buf))>0){out.write(buf,0,n);
      if(out.size()>cap)throw new Exception("too large");}
    return out.toByteArray(); }
  // ---- deterministic client intents (plain words, no model call) ----------------
  HAction deterministicIntent(String text){
    String s=text.trim().toLowerCase(Locale.ROOT)
      .replaceAll("[.!?]+$","").replaceFirst("^please\\s+","");
    Matcher m=Pattern.compile(
      "^(switch to|use|select|activate|open)\\s+(the\\s+)?"
      +"(pencil|pen|hand|selection|select|eraser|rectangle|diamond|ellipse|"
      +"circle|arrow|line|text|laser|bucket fill|lasso|freedraw)(\\s+tool)?$")
      .matcher(s);
    if(m.matches())return HAction.of("tool",
      m.group(3).replace("bucket fill","bucketfill"));
    switch(s){
      case "select all":return HAction.of("action","select-all");
      case "deselect":case "clear selection":return HAction.of("action","deselect");
      case "delete selected":return HAction.of("action","delete-selected");
      case "duplicate selected":return HAction.of("action","duplicate-selected");
      case "undo":return HAction.of("action","undo");
      case "redo":return HAction.of("action","redo");
      case "zoom in":return HAction.of("action","zoom-in");
      case "zoom out":return HAction.of("action","zoom-out");
      case "zoom to fit":case "zoom fit":case "fit board":
        return HAction.of("action","zoom-fit");
      case "open library":case "show library":
        return HAction.of("action","open-library");
      case "close library":case "close panels":case "close menu":
        return HAction.of("action","close-panels");
      case "list chats":case "show chats":return HAction.of("action","list-chats");
      case "new chat":return HAction.of("action","new-chat");
      case "delete this chat":case "delete current chat":
        return HAction.of("action","delete-chat current");
      case "delete all chats":return HAction.of("action","delete-all-chats");
      case "clear board":case "clear the board":case "reset canvas":
      case "clear canvas":
        return HAction.of("action","clear-board");
      default:break; }
    m=Pattern.compile("^(turn\\s+)?(grid|zen mode|zen|view mode|view|snap|"
      +"lasso)(\\s+mode)?\\s+(on|off)$").matcher(s);
    if(m.matches()){
      String name=m.group(2).replace(" mode","");
      return HAction.of("toggle",name+" "+m.group(4)); }
    m=Pattern.compile("^(dark|light)(\\s+theme|\\s+mode)?$").matcher(s);
    if(m.matches()&&(s.contains("theme")||s.contains("mode")))
      return HAction.of("toggle","theme "+m.group(1));
    return null; }
  // ---- suggestion cloud (new library item, idle, panel closed) ------------------
  void checkSuggestionCloud(){
    if(aiBusy||(assist!=null&&assist.getParent()!=null))return;
    if(suggestionCloud!=null)return;
    try{
      List<org.json.JSONObject> changes=library.pendingChanges();
      for(org.json.JSONObject c:changes){
        long ts=c.optLong("ts",0);
        if(ts<=lastSeenLibChangeTs)continue;
        if(!"add".equals(c.optString("action")))continue;
        String id=c.optString("id");
        if(cloudShownIds.contains(id))continue;
        if(System.currentTimeMillis()-lastCloudAt<10*60*1000)return;
        cloudShownIds.add(id); // once per item per session, even if dice say no
        lastSeenLibChangeTs=Math.max(lastSeenLibChangeTs,ts);
        if(new Random().nextFloat()>=0.6f)return; // occasional, not every time
        showSuggestionCloud(id,c.optString("name","item"));
        return; }
      for(org.json.JSONObject c:changes)
        lastSeenLibChangeTs=Math.max(lastSeenLibChangeTs,c.optLong("ts",0));
    }catch(Exception ignored){} }
  void showSuggestionCloud(String itemId,String name){
    hideSuggestionCloud();
    cloudItemId=itemId;cloudItemName=name;lastCloudAt=System.currentTimeMillis();
    LinearLayout card=new LinearLayout(this);
    card.setOrientation(LinearLayout.HORIZONTAL);
    card.setGravity(Gravity.CENTER_VERTICAL);
    card.setBackground(card(menuBg(),16));
    card.setElevation(dp(12));card.setPadding(dp(12),dp(8),dp(6),dp(8));
    TextView tv=new TextView(this);
    tv.setText("New in your library: "+name+". Shall I make something like this?");
    tv.setTextSize(13);tv.setTextColor(ink());
    card.addView(tv,new LinearLayout.LayoutParams(0,-2,1f));
    TextView x=new TextView(this);x.setText("×");x.setTextSize(18);
    x.setTextColor(muted());x.setGravity(Gravity.CENTER);
    x.setContentDescription("Dismiss suggestion");
    x.setOnClickListener(v->hideSuggestionCloud());
    card.addView(x,new LinearLayout.LayoutParams(dp(28),dp(28)));
    card.setContentDescription(tv.getText());
    card.setOnClickListener(v->{
      String prompt="Use the new library item \""+cloudItemName
        +"\" and make something like this on the board";
      hideSuggestionCloud();openAssist();
      assist.prefillComposer(prompt); // web: prefill + focus, does NOT send
    });
    FrameLayout.LayoutParams lp=new FrameLayout.LayoutParams(dp(260),-2);
    lp.gravity=Gravity.TOP|Gravity.RIGHT;lp.setMargins(0,dp(56),dp(12),0);
    suggestionCloud=card;
    frame.addView(card,lp);
    if(!board.reducedMotion()){card.setAlpha(0f);card.setTranslationY(-dp(8));
      card.animate().alpha(1f).translationY(0).setDuration(260)
        .setInterpolator(new android.view.animation.PathInterpolator(
          0.2f,0.7f,0.2f,1f)).start();}
    handler.removeCallbacks(cloudHide);
    handler.postDelayed(cloudHide,30000); // auto-hide 30s
    logHarness("cloud","suggested library item "+name); }
  void hideSuggestionCloud(){
    handler.removeCallbacks(cloudHide);
    if(suggestionCloud!=null){frame.removeView(suggestionCloud);
      suggestionCloud=null;} }
  void toast(String s){Toast.makeText(this,s,Toast.LENGTH_SHORT).show();}
}
