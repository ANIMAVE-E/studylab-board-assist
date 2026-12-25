package in.neotech.studylab.board.nativeapp;
import java.io.*; import java.net.*; import java.nio.charset.StandardCharsets; import java.util.*;
import java.util.concurrent.atomic.*;
/**
 * Streaming AI client for every route, with the board harness around
 * it. Routing/body/SSE parsing live in {@link ProviderRouter}, the
 * draw DSL/awareness in {@link Model}; this class does HTTP plus
 * turn management:
 *
 * <ul>
 * <li>No silent fallback, ever: the picked route/model is resolved
 * once via ProviderRouter; missing key, model/route mismatch, HTTP
 * error or bad settings surface as an error naming that route+model.
 * Only AUTO resolves (Meta key -&gt; Direct, else Cloudflare).</li>
 * <li>Light pre-context + BOARD_TOOL_KNOWLEDGE are injected when the
 * host's system prompt shows Board On; Board Off stays plain chat.
 * Live awareness comes from {@link #setAwarenessProvider} when the
 * host registers it, else from the last drawing's readback.</li>
 * <li>Board/library notifications ({@link #notifyBoardUpdate}) are
 * peeked into the prompt and drained only after a successful reply,
 * so a failed/stopped turn never loses them.</li>
 * <li>One turn at a time: concurrent asks queue FIFO and run after a
 * successful turn; after Stop/failure the queue is held (website
 * parity) until {@link #releaseHeldQueue()}.</li>
 * <li>An empty/incomplete reply gets one bounded retry on the same
 * route/model with a raised token floor. A reply that only calls a
 * tool is converted to board directives / a readable summary, never
 * an empty-reply error. Web-search citations are appended as
 * Sources. Stop keeps partial text and invalidates the turn.</li>
 * </ul>
 *
 * <p>Legacy {@link #ask} keeps its exact signature for MainActivity;
 * AssistPanel first calls {@link #configure} with history, settings
 * and a delta listener, which the next ask consumes.
 * {@link #askStream} is the direct streaming API. Callbacks run on a
 * worker thread (queued/stopped callbacks may run on the caller's).
 */
public class AiClient {
  public static final String WORKER="https://studylab-board-assist1.rdsubham27.workers.dev";

  public interface Cb{
    void onText(String t);
    void onError(String e);
    /** Streamed chunk (full text so far). Default: ignore. */
    default void onDelta(String fullSoFar){}
    /** User stopped; partial text kept (may be empty). */
    default void onStopped(String partial){ if(partial==null||partial.isEmpty())onError("Stopped"); else onText(partial); }
    /** A completed model tool call (also converted into the reply). */
    default void onToolCall(ProviderRouter.ToolCall call){}
    /** Web-search citations carried by the reply. */
    default void onCitations(List<ProviderRouter.Citation> citations){}
  }
  public interface LogSink{ void log(String kind,String text); }
  /** Host-supplied live board awareness text for the next turns. */
  public interface AwarenessProvider{ String awarenessText(); }

  public static final class Handle{
    private final AtomicBoolean cancelled=new AtomicBoolean();
    private volatile HttpURLConnection con;
    private volatile Request request;
    public void cancel(){
      if(!cancelled.compareAndSet(false,true))return;
      HttpURLConnection c=con; if(c!=null)c.disconnect();
      Request r=request;
      if(r!=null)cancelQueued(r);
    }
    public boolean isCancelled(){ return cancelled.get(); }
  }

  /** One turn's inputs. Key is held only for the turn, never logged. */
  public static final class Request{
    public final Route route; public final String model,effort,key,system;
    public final List<ProviderRouter.Msg> history;
    public final ProviderRouter.Settings settings;
    public final Cb cb; public final Handle handle=new Handle();
    /** null = infer from the system prompt; TRUE/FALSE = explicit. */
    public final Boolean boardOn;
    public final String awarenessOverride;
    long seq, terminalSeq; // queue ordering vs failure callback
    Request(Route route,String model,String effort,String key,String system,
        List<ProviderRouter.Msg> history,ProviderRouter.Settings settings,Cb cb,
        Boolean boardOn,String awarenessOverride){
      this.route=route;this.model=model;this.effort=effort;this.key=key;
      this.system=system;this.history=history;this.settings=settings;this.cb=cb;
      this.boardOn=boardOn;this.awarenessOverride=awarenessOverride;
      handle.request=this;
    }
    String label(){return (route==null?"?":route.label())+" / "+model;}
  }

  /** Transport outcome: text, tool calls, citations, or an error. */
  public static final class Outcome{
    public String text="",error;
    public List<ProviderRouter.ToolCall> toolCalls=new ArrayList<>();
    public List<ProviderRouter.Citation> citations=new ArrayList<>();
    public boolean stopped,retryableEmpty;
    public long firstTokenMs=-1;
    public static Outcome text(String t){Outcome o=new Outcome();o.text=t==null?"":t;return o;}
    public static Outcome error(String e){Outcome o=new Outcome();o.error=e;return o;}
  }

  /** HTTP seam (host/testing); default does real provider HTTP+SSE. */
  public interface Transport{ Outcome send(Request request,String system,
      List<ProviderRouter.Msg> history,ProviderRouter.Settings settings) throws Exception; }

  private static final Object LOCK=new Object();
  private static Request active;
  private static final ArrayDeque<Request> QUEUE=new ArrayDeque<>();
  private static boolean queueHeld;
  private static long nextSeq;
  private static ProviderRouter.Settings pendingSettings;
  private static List<ProviderRouter.Msg> pendingHistory;
  private static Cb pendingDeltaCb;
  private static Boolean pendingBoardOn;
  private static String pendingAwareness;
  private static LogSink logSink;
  private static AwarenessProvider awarenessProvider;
  private static Transport transport=new HttpTransport();
  private static Request lastAsk; // for Retry; stored without the key
  private static String lastExtractedNotice;
  private static final ProviderRouter.NotificationQueue NOTIFICATIONS=
    new ProviderRouter.NotificationQueue();

  /** Panel hook: settings+history+deltas for the next ask() call. */
  public static void configure(ProviderRouter.Settings settings,
      List<ProviderRouter.Msg> history, Cb deltaCb){
    configure(settings,history,deltaCb,null,null);
  }
  /** Panel hook with explicit Board toggle + live awareness text. */
  public static void configure(ProviderRouter.Settings settings,
      List<ProviderRouter.Msg> history, Cb deltaCb, Boolean boardOn, String awareness){
    synchronized(LOCK){
      pendingSettings=settings==null?null:settings.copy();
      pendingHistory=history==null?null:new ArrayList<>(history);
      pendingDeltaCb=deltaCb; pendingBoardOn=boardOn; pendingAwareness=awareness;
    }
  }
  public static void setLogSink(LogSink sink){ logSink=sink; }
  public static void setAwarenessProvider(AwarenessProvider provider){
    awarenessProvider=provider; }
  public static void setTransport(Transport t){ if(t!=null)transport=t; }
  private static void log(String kind,String text){
    LogSink s=logSink; if(s!=null)s.log(kind,ProviderRouter.redact(text)); }

  // ---- notifications (preserved on failure) -------------------------
  /** Queue a board/library update for the model's next Board-On turn. */
  public static void notifyBoardUpdate(String text){
    if(NOTIFICATIONS.enqueue(text))log("notify","queued: "+text); }
  public static List<String> pendingNotifications(){return NOTIFICATIONS.peekAll();}
  public static void clearNotifications(){NOTIFICATIONS.clear();}

  // ---- queue / stop / retry state ------------------------------------
  public static boolean cancelActive(){
    Request r; synchronized(LOCK){r=active;}
    if(r==null)return false; r.handle.cancel(); return true; }
  public static boolean isActive(){ synchronized(LOCK){return active!=null;} }
  public static int queuedCount(){ synchronized(LOCK){return QUEUE.size();} }
  public static boolean isQueueHeld(){ synchronized(LOCK){return queueHeld;} }
  /** Release a queue held after Stop/failure; runs the next turn. */
  public static void releaseHeldQueue(){
    synchronized(LOCK){queueHeld=false;}
    log("queue","held queue released");
    pumpQueue(); }
  /** Discard held/queued turns, notifying each caller. */
  public static void discardQueued(){
    List<Request> dropped;
    synchronized(LOCK){dropped=new ArrayList<>(QUEUE);QUEUE.clear();queueHeld=false;}
    for(Request r:dropped)r.cb.onError("Queued message discarded");
    if(!dropped.isEmpty())log("queue","discarded "+dropped.size()+" queued turn(s)"); }
  private static void cancelQueued(Request r){
    boolean removed;
    synchronized(LOCK){removed=QUEUE.remove(r);}
    if(removed){log("queue","queued turn cancelled: "+r.label());r.cb.onStopped("");} }
  public static boolean hasLastAsk(){ synchronized(LOCK){return lastAsk!=null;} }
  /** Retry button: replay the exact last ask (same route/model). */
  public static Handle retryLast(String key,Cb cb){
    Request last; synchronized(LOCK){last=lastAsk;}
    if(last==null){cb.onError("Nothing to retry yet");return new Handle();}
    log("retry","replaying last ask: "+last.label());
    return enqueue(new Request(last.route,last.model,last.effort,key,last.system,
      last.history,last.settings==null?null:last.settings.copy(),cb,
      last.boardOn,last.awarenessOverride));
  }

  /** Legacy entry (MainActivity): streams internally, reports final text. */
  public static Handle ask(String route,String model,String effort,String key,
      String system,String user,Cb cb){
    ProviderRouter.Settings settings; List<ProviderRouter.Msg> history; Cb deltaCb;
    Boolean boardOn; String awareness;
    synchronized(LOCK){
      settings=pendingSettings; history=pendingHistory; deltaCb=pendingDeltaCb;
      boardOn=pendingBoardOn; awareness=pendingAwareness;
      pendingSettings=null;pendingHistory=null;pendingDeltaCb=null;
      pendingBoardOn=null;pendingAwareness=null;
    }
    if(history==null||history.isEmpty())
      history=Collections.singletonList(new ProviderRouter.Msg("user",user));
    final Cb fwd=deltaCb;
    Cb wrapped=new Cb(){
      public void onText(String t){ if(fwd!=null)fwd.onText(t); cb.onText(t); }
      public void onError(String e){ if(fwd!=null)fwd.onError(e); cb.onError(e); }
      public void onDelta(String full){ cb.onDelta(full); if(fwd!=null)fwd.onDelta(full); }
      public void onStopped(String p){ if(fwd!=null)fwd.onStopped(p); cb.onStopped(p); }
      public void onToolCall(ProviderRouter.ToolCall c){
        if(fwd!=null)fwd.onToolCall(c); cb.onToolCall(c); }
      public void onCitations(List<ProviderRouter.Citation> c){
        if(fwd!=null)fwd.onCitations(c); cb.onCitations(c); }
    };
    return enqueue(new Request(Route.parse(route),model,effort,key,system,
      history,settings,wrapped,boardOn,awareness));
  }

  /** Streaming ask on exactly the picked route. Callbacks on worker thread. */
  public static Handle askStream(Route route,String model,String effort,String key,
      String system,List<ProviderRouter.Msg> history,ProviderRouter.Settings settings,Cb cb){
    return enqueue(new Request(route,model,effort,key,system,history,settings,cb,null,null));
  }
  /** Streaming ask with explicit Board toggle + live awareness text. */
  public static Handle askStream(Route route,String model,String effort,String key,
      String system,List<ProviderRouter.Msg> history,ProviderRouter.Settings settings,
      boolean boardOn,String awareness,Cb cb){
    return enqueue(new Request(route,model,effort,key,system,history,settings,cb,
      boardOn,awareness));
  }

  private static Handle enqueue(Request request){
    boolean startNow;
    synchronized(LOCK){
      request.seq=++nextSeq;
      // A fresh explicit send with nothing running starts even if an
      // older queue is held; held items stay held behind it.
      startNow=active==null&&(QUEUE.isEmpty()||!queueHeld);
      if(startNow){active=request;if(QUEUE.isEmpty())queueHeld=false;}
      else QUEUE.add(request);
    }
    if(startNow)startThread(request);
    else log("queue","turn queued behind active reply: "+request.label()
      +" (queue "+queuedCount()+(isQueueHeld()?", held":"")+")");
    return request.handle;
  }
  private static void startThread(Request request){
    new Thread(()->run(request),"ai-client").start(); }
  private static void pumpQueue(){
    Request next=null;
    synchronized(LOCK){
      if(active==null&&!queueHeld&&!QUEUE.isEmpty()){
        next=QUEUE.poll(); active=next;
      }
    }
    if(next!=null)startThread(next);
  }
  /** Turn finished: success runs the next queued turn; stop/failure holds it. */
  private static void finishTurn(Request request,boolean success){
    Request next=null;
    synchronized(LOCK){
      if(active==request)active=null;
      if(success){
        if(active==null&&!queueHeld&&!QUEUE.isEmpty()){next=QUEUE.poll();active=next;}
      }else{
        // Hold only turns queued before the failure was reported; a
        // send issued after seeing the error runs normally.
        for(Request q:QUEUE)
          if(q.seq>request.terminalSeq){next=q;break;}
        if(next!=null){QUEUE.remove(next);active=next;}
        if(!QUEUE.isEmpty())queueHeld=true;
      }
    }
    if(next!=null)startThread(next);
    else if(!success&&queuedCount()>0)log("queue","queue held after stop/failure ("
      +queuedCount()+" waiting; releaseHeldQueue to run)");
  }
  private static void markTerminal(Request request){
    synchronized(LOCK){request.terminalSeq=nextSeq;} }

  private static void run(Request request){
    long t0=System.currentTimeMillis();
    boolean success=false;
    try{
      synchronized(LOCK){ // retry copy never retains the key
        lastAsk=new Request(request.route,request.model,request.effort,null,
          request.system,request.history,
          request.settings==null?null:request.settings.copy(),request.cb,
          request.boardOn,request.awarenessOverride);
      }
      boolean boardOn=resolveBoardOn(request);
      ProviderRouter.Settings cfg=request.settings==null
        ?new ProviderRouter.Settings():request.settings.copy();
      if(boardOn&&cfg.responseFormat!=null&&!cfg.responseFormat.equals("text")){
        log("settings","Board On uses text format; "+cfg.responseFormat
          +" applies again when Board is Off");
        cfg=cfg.forBoard(true);
      }
      List<String> deliveredNotices=boardOn?NOTIFICATIONS.peekAll():List.of();
      String system=buildSystem(request,boardOn,deliveredNotices);
      List<ProviderRouter.Msg> history=ProviderRouter.prepareHistory(request.history);
      Outcome outcome=null;
      for(int attempt=0;attempt<2;attempt++){
        if(request.handle.isCancelled()){outcome=stoppedOutcome("");break;}
        outcome=transport.send(request,system,history,cfg);
        if(outcome==null)outcome=Outcome.error("Empty reply from "+request.label());
        boolean hasText=outcome.text!=null&&!outcome.text.trim().isEmpty();
        boolean hasCalls=outcome.toolCalls!=null&&!outcome.toolCalls.isEmpty();
        boolean retryable=outcome.error==null&&!outcome.stopped
          ?ProviderRouter.shouldRetryEmpty(attempt,request.handle.isCancelled(),hasText,hasCalls)
          :attempt==0&&outcome.retryableEmpty&&!request.handle.isCancelled()&&!hasText&&!hasCalls;
        if(!retryable)break;
        int raised=ProviderRouter.retryMaxTokens(cfg,
          ProviderRouter.Effort.parse(request.effort));
        log("retry","empty/incomplete reply from "+request.label()
          +"; one bounded retry on the same route, max tokens "+raised);
        cfg=cfg.copy(); cfg.maxTokens=raised;
      }
      long ms=System.currentTimeMillis()-t0;
      if(request.handle.isCancelled()||outcome.stopped){
        String partial=outcome.text==null?"":outcome.text;
        log("stop",request.label()+" stopped after "+ms+"ms, kept "
          +partial.length()+" chars; notifications kept for next turn");
        markTerminal(request);
        request.cb.onStopped(partial);
        return;
      }
      if(outcome.error!=null){
        String msg=ProviderRouter.redact(outcome.error);
        log("error",msg+"; notifications kept for next turn");
        if(outcome.text!=null&&!outcome.text.trim().isEmpty()){
          // Partial text plus a stream error: keep the text (as before).
          success=deliver(request,outcome,deliveredNotices,ms);
        }else{markTerminal(request);request.cb.onError(msg);}
        return;
      }
      success=deliver(request,outcome,deliveredNotices,ms);
    }catch(Exception e){
      if(request.handle.isCancelled()){markTerminal(request);request.cb.onStopped("");return;}
      String msg=request.label()+": "+(e.getMessage()==null
        ?"Network error — AI needs internet":ProviderRouter.redact(e.getMessage()));
      log("error",msg+"; notifications kept for next turn");
      markTerminal(request);
      request.cb.onError(msg);
    }finally{
      finishTurn(request,success);
    }
  }

  private static Outcome stoppedOutcome(String partial){
    Outcome o=Outcome.text(partial); o.stopped=true; return o; }

  /** Final delivery: tool-call conversion, citations, drain notices. */
  private static boolean deliver(Request request,Outcome outcome,
      List<String> deliveredNotices,long ms){
    String text=outcome.text==null?"":outcome.text;
    List<ProviderRouter.ToolCall> calls=outcome.toolCalls==null
      ?List.of():outcome.toolCalls;
    for(ProviderRouter.ToolCall call:calls){
      request.cb.onToolCall(call);
      String directive=Model.directiveForToolCall(call.name(),call.argumentsJson());
      if(directive!=null){
        log("tool","tool call "+call.name()+" -> board directive");
        if(!text.trim().isEmpty())text=text.trim()+"\n";
        text+=directive;
      }else{
        log("tool","custom tool call not executed in app: "+call.summary());
        if(!text.trim().isEmpty())text=text.trim()+"\n";
        text+=call.summary()+" (custom tools are not executed in the app yet)";
      }
    }
    List<ProviderRouter.Citation> cites=ProviderRouter.dedupeCitations(outcome.citations);
    if(!cites.isEmpty()){
      request.cb.onCitations(cites);
      text=ProviderRouter.appendCitations(text,cites);
      log("cite",cites.size()+" source(s) appended");
    }
    if(text.trim().isEmpty()){
      // Should be unreachable (retry + tool conversion), but never
      // report success with nothing.
      markTerminal(request);
      request.cb.onError("Empty reply from "+request.label()
        +" — try again or raise effort/max tokens");
      return false;
    }
    // Success: notices included in this prompt are now delivered once.
    NOTIFICATIONS.drain(deliveredNotices);
    if(!deliveredNotices.isEmpty())
      log("notify","delivered "+deliveredNotices.size()+" update(s) to the model");
    Model.drainBoardFeedback();
    log("done",request.label()+" "+text.length()+" chars in "+ms+"ms"
      +(outcome.firstTokenMs>=0?" (first token "+outcome.firstTokenMs+"ms)":""));
    markTerminal(request);
    request.cb.onText(text);
    return true;
  }

  private static boolean resolveBoardOn(Request request){
    if(request.boardOn!=null)return request.boardOn;
    String s=request.system==null?"":request.system;
    if(s.contains("Board is OFF")||s.contains("Board Off"))return false;
    return s.contains("Board is ON")||s.contains("Board On")
      ||s.contains("[[draw]]")||s.contains("BOARD_TOOL_KNOWLEDGE")
      ||awarenessProvider!=null||request.awarenessOverride!=null;
  }

  /**
   * Build the turn's system prompt. The host's legacy prompt is
   * replaced by light pre-context + tool knowledge + awareness; a
   * host prompt that already carries the knowledge is kept, with
   * volatile notices appended. Board Off sends no board state.
   */
  static String buildSystem(Request request,boolean boardOn,List<String> notices){
    String incoming=request.system==null?"":request.system;
    // Library changes the host drained into its prompt: move them to
    // the notification queue so failure cannot lose them.
    String libNotice=extractLibraryNotice(incoming);
    if(libNotice!=null&&!libNotice.equals(lastExtractedNotice)){
      lastExtractedNotice=libNotice;
      NOTIFICATIONS.enqueue(libNotice);
    }
    List<String> allNotices=boardOn?NOTIFICATIONS.peekAll():List.of();
    String noticeSection="";
    if(boardOn&&!allNotices.isEmpty()){
      StringBuilder sb=new StringBuilder("Notifications/updates since your last turn:");
      for(String n:allNotices)sb.append("\n- ").append(n);
      noticeSection=sb.toString();
      // Caller drains exactly what was peeked before build; include
      // any just-extracted notice in that delivery set too.
      notices.clear(); notices.addAll(allNotices);
    }
    if(!boardOn){
      boolean legacy=isLegacyPrompt(incoming);
      return legacy||incoming.trim().isEmpty()
        ?Model.systemPrompt(false,null,null,null,null):incoming;
    }
    String awareness=request.awarenessOverride;
    if((awareness==null||awareness.trim().isEmpty())&&awarenessProvider!=null){
      try{awareness=awarenessProvider.awarenessText();}catch(Exception ignored){}
    }
    if(awareness==null||awareness.trim().isEmpty()){
      String readback=Model.lastAiReadbackText();
      String count=extractElementCount(incoming);
      awareness=(count.isEmpty()?"":count+"\n")+readback;
    }
    String library=extractLibraryCounts(incoming);
    boolean legacy=isLegacyPrompt(incoming);
    if(legacy||incoming.trim().isEmpty())
      return Model.systemPrompt(true,awareness,noticeSection,library,null);
    if(incoming.contains("BOARD_TOOL_KNOWLEDGE")
        ||incoming.contains("[Current board full state]")){
      // Host already built the full prompt (knowledge + live
      // awareness); append only notices queued since, never duplicate
      // the knowledge or awareness sections.
      return noticeSection.isEmpty()?incoming:incoming+"\n\n"+noticeSection;
    }
    return incoming+"\n\n"+Model.lightPreContext()+Model.BOARD_TOOL_KNOWLEDGE
      +(awareness.trim().isEmpty()?"":"\n[Current board full state]\n"+awareness.trim()+"\n")
      +(noticeSection.isEmpty()?"":"\n"+noticeSection+"\n");
  }

  /** The pre-harness host prompt (replaced); newer host prompts kept. */
  private static boolean isLegacyPrompt(String system){
    return system.startsWith("You are AI Assist inside a study board")
      &&(system.contains("Canvas about 390 wide")
        ||system.contains("Board tools are connected: you may draw by ending"));
  }
  private static String extractLibraryNotice(String system){
    String marker="Library changed since last turn:";
    int i=system.indexOf(marker);
    if(i<0)return null;
    int end=system.indexOf(". Board is",i);
    String notice=(end>i?system.substring(i,end+1):system.substring(i)).trim();
    return notice.isEmpty()?null:notice;
  }
  private static String extractLibraryCounts(String system){
    String marker="Library items available:";
    int i=system.indexOf(marker);
    if(i<0)return "";
    int end=system.indexOf('.',i);
    return end>i?system.substring(i,end+1).trim():"";
  }
  private static String extractElementCount(String system){
    java.util.regex.Matcher m=java.util.regex.Pattern
      .compile("Current elements:\\s*(\\d+)").matcher(system);
    return m.find()?"Board currently has "+m.group(1)+" element(s).":"";
  }

  // ---- default HTTP transport -----------------------------------------

  private static final class HttpTransport implements Transport{
    public Outcome send(Request request,String system,
        List<ProviderRouter.Msg> history,ProviderRouter.Settings cfg){
      long t0=System.currentTimeMillis();
      String label=request.label();
      try{
        boolean hasKey=request.key!=null&&!request.key.trim().isEmpty();
        ProviderRouter.RoutingResult r=ProviderRouter.route(
          request.route,request.model,hasKey,request.effort);
        if(!r.ok())return Outcome.error(r.error());
        label=r.effectiveRoute().label()+" / "+r.model()
          +(r.requestedRoute()!=r.effectiveRoute()?" (Auto)":"");
        String body;
        try{body=ProviderRouter.buildBody(r,system,history,cfg);}
        catch(IllegalArgumentException e){return Outcome.error(e.getMessage());}
        String url=ProviderRouter.endpointFor(r,cfg.streaming);
        log("send",label+" effort="+r.effort().wireName()+" stream="+cfg.streaming
          +" web="+cfg.webSearch+" format="+cfg.responseFormat
          +" msgs="+(history==null?0:history.size())
          +" systemChars="+(system==null?0:system.length()));
        HttpURLConnection con=(HttpURLConnection)new URL(url).openConnection();
        request.handle.con=con;
        con.setRequestMethod("POST");con.setConnectTimeout(30000);con.setReadTimeout(180000);
        con.setDoOutput(true);con.setRequestProperty("Content-Type","application/json");
        if(cfg.streaming)con.setRequestProperty("Accept","text/event-stream");
        for(Map.Entry<String,String> h:r.extraHeaders().entrySet())
          con.setRequestProperty(h.getKey(),h.getValue());
        if(r.requiresKey())
          con.setRequestProperty(r.authHeaderName(),
            (r.authScheme()==null?"":r.authScheme()+" ")+request.key.trim());
        try(OutputStream os=con.getOutputStream()){
          os.write(body.getBytes(StandardCharsets.UTF_8));}
        if(request.handle.isCancelled())return stoppedOutcome("");
        int code=con.getResponseCode();
        if(code<200||code>=300){
          String resp=readAll(con.getErrorStream());
          String detail=ProviderRouter.extractReply(resp).error();
          if(detail==null||detail.isEmpty())
            detail=resp.substring(0,Math.min(300,resp.length()));
          return Outcome.error("HTTP "+code+" from "+label+": "
            +ProviderRouter.redact(detail)
            +" (picked route kept; no fallback was tried)");
        }
        Outcome outcome=new Outcome();
        StringBuilder full=new StringBuilder();
        ProviderRouter.StreamParser parser=new ProviderRouter.StreamParser();
        try(BufferedReader br=new BufferedReader(new InputStreamReader(
            con.getInputStream(),StandardCharsets.UTF_8))){
          String line;boolean sawSse=false;StringBuilder buffered=new StringBuilder();
          while((line=br.readLine())!=null){
            if(request.handle.isCancelled())break;
            String t=line.trim();
            if(!sawSse&&buffered.length()==0&&cfg.streaming
                &&(t.startsWith("data:")||t.startsWith("event:")||t.startsWith(":")))
              sawSse=true;
            if(sawSse){
              ProviderRouter.Delta d=parser.feed(line);
              if(d.error()!=null){
                outcome.error=label+": "+d.error();
                outcome.retryableEmpty=d.error().contains("incomplete");
                break;
              }
              if(!d.text().isEmpty()){
                if(outcome.firstTokenMs<0)outcome.firstTokenMs=System.currentTimeMillis()-t0;
                full.append(d.text());request.cb.onDelta(full.toString());
              }
              outcome.toolCalls.addAll(d.toolCalls());
              outcome.citations.addAll(d.citations());
              if(d.done())break;
            }else buffered.append(line).append('\n');
          }
          if(!sawSse&&outcome.error==null){
            ProviderRouter.Reply reply=ProviderRouter.extractReply(buffered.toString());
            if(reply.error()!=null)outcome.error=label+": "+reply.error();
            else{
              if(!reply.text().isEmpty()){
                full.append(reply.text());request.cb.onDelta(full.toString());
              }
              outcome.toolCalls.addAll(reply.toolCalls());
              outcome.citations.addAll(reply.citations());
            }
          }
        }
        outcome.text=full.toString();
        outcome.citations=ProviderRouter.dedupeCitations(outcome.citations);
        if(request.handle.isCancelled())outcome.stopped=true;
        return outcome;
      }catch(Exception e){
        if(request.handle.isCancelled())return stoppedOutcome("");
        String msg=(e instanceof UnknownHostException||e instanceof ConnectException
            ||e instanceof SocketTimeoutException)
          ?"You're offline or "+label+" timed out — AI needs internet. "
            +"Your drawing and chats work offline."
          :label+": "+(e.getMessage()==null
            ?"Network error — AI needs internet":ProviderRouter.redact(e.getMessage()));
        return Outcome.error(msg);
      }
    }
  }

  static String readAll(InputStream in)throws Exception{ if(in==null)return "";
    ByteArrayOutputStream b=new ByteArrayOutputStream(); byte[] buf=new byte[8192]; int n;
    while((n=in.read(buf))>0)b.write(buf,0,n); return b.toString("UTF-8"); }
  /** Kept for compatibility; delegates to the tested parser. */
  static String extract(String resp){ return ProviderRouter.extractText(resp); }
}
