import in.neotech.studylab.board.nativeapp.*;
import java.util.*;
import java.util.concurrent.*;

/**
 * Board harness tests: DSL compiler, directives, awareness, board
 * ops, tool-call/citation parsing, notifications, queue/stop/retry,
 * prompt building, no silent fallback. Plain JVM, fake transport,
 * no live model calls.
 */
public class HarnessTest {
    static int checks;
    public static void main(String[] args) throws Exception {
        dslSemantic();
        dslFreeAndLegacy();
        directives();
        awarenessAndObserve();
        applyToBoardOps();
        toolCallsAndCitations();
        settingsAndRouting();
        notificationsAndQueue();
        aiClientTurns();
        System.out.println("HarnessTest: ALL " + checks + " checks passed");
    }

    // ------------------------------------------------------------ DSL
    static void dslSemantic() {
        Model.clearAiReadback();
        String reply = "Here:\n[[draw]]\n"
            + "title: Linked List\nlayout: lr\n"
            + "a[Head|client] +bold\nb[Node|db]\nc{Empty?}\nd((Tail))\ne(Rounded)\n"
            + "a ->|next| b\nb -> c\nc ~> d\nd -.-> e\ne ==> a\na -- b\na <-> b\n"
            + "sticky s1[Remember]\ntext t1[Explanation below the diagram]\n"
            + "sketch tree1[mango tree]\nimage img1[photo of a leaf]\n"
            + "step: Insert at head\nnote: exam tip\n"
            + "frame f1[Group] {a,b}\ngroup: a,b\nfront: a\n"
            + "highlight: b\nzoom: a,b\nerase: old1\n"
            + "[[/draw]]\nDone";
        Model.ParsedReply pr = Model.parseReply(reply, 40, 40);
        eq("Linked List", pr.title, "dsl title");
        eq("Here:\n\nDone", pr.cleanText, "clean text strips draw block");
        Model.El a = Model.byId(pr.elements, "a");
        check(a != null && a.type == Model.Type.RECT, "node a rect with stable id");
        eq("Head", a.text, "kind stripped from label");
        check(a.strokeWidth == 4f, "+bold modifier");
        eq("ai-group-a", a.groupId, "group action assigns group");
        check(Model.byId(pr.elements, "c").type == Model.Type.DIAMOND, "diamond node");
        check(Model.byId(pr.elements, "d").type == Model.Type.ELLIPSE, "ellipse node");
        check(Model.byId(pr.elements, "s1").type == Model.Type.STICKY, "sticky node");
        Model.El sketch = Model.byId(pr.elements, "tree1");
        check(sketch.type == Model.Type.FREEDRAW && sketch.points.size() > 20,
            "sketch is pencil strokes, not shapes");
        Model.El arrow = Model.byId(pr.elements, "a->b");
        check(arrow != null && "a".equals(arrow.startBindingId)
            && "b".equals(arrow.endBindingId), "arrow bound to node ids");
        check(Model.byId(pr.elements, "a-b-label") != null, "arrow label element");
        check(Model.byId(pr.elements, "f1").type == Model.Type.FRAME, "frame around members");
        check(pr.elements.get(0).id.equals("f1"), "frame behind members");
        check(pr.actions.stream().anyMatch(x -> x.name().equals("highlight")), "highlight action");
        check(pr.actions.stream().anyMatch(x -> x.name().equals("zoom")), "zoom action");
        check(pr.actions.stream().anyMatch(x -> x.name().equals("erase")), "erase action");
        // Layout: horizontal page, b right of a, all within paper width-ish
        check(Model.byId(pr.elements, "b").x > a.x, "lr layout flows right");
        // Layout variants
        Model.ParsedReply tb = Model.parseReply(
            "[[draw]]\nlayout: tb\nx[One]\ny[Two]\nx -> y\n[[/draw]]", 0, 0);
        check(Model.byId(tb.elements, "y").y > Model.byId(tb.elements, "x").y, "tb layout flows down");
        Model.ParsedReply tree = Model.parseReply(
            "[[draw]]\nlayout: tree\nr[Root]\nl[Left]\nrr[Right]\nr -> l\nr -> rr\n[[/draw]]", 0, 0);
        check(Model.byId(tree.elements, "l").y > Model.byId(tree.elements, "r").y, "tree levels");
        // Implicit nodes + chain
        Model.ParsedReply chain = Model.parseReply("[[draw]]\np -> q -> r\n[[/draw]]", 0, 0);
        check(Model.byId(chain.elements, "q") != null, "chain implicit node");
        check(Model.byId(chain.elements, "q->r") != null, "chain second arrow");
        // Malformed inside block warns, valid lines still land
        Model.ParsedReply bad = Model.parseReply(
            "[[draw]]\n@@@ nonsense\na[Ok]\n[[/draw]]", 0, 0);
        check(Model.byId(bad.elements, "a") != null && !bad.warnings.isEmpty(),
            "malformed line warned, not silent");
        // parseDraw records readback for next turn
        Model.clearAiReadback();
        List<Model.El> drawn = Model.parseDraw("[[draw]]\na[Box]\n[[/draw]]");
        eq(1, drawn.size(), "parseDraw semantic");
        check(Model.lastAiReadbackText().contains("a rect"), "readback has id/type");
        check(Model.pendingBoardFeedback().contains("1/1"), "feedback recorded");
        Model.clearAiReadback();
    }

    static void dslFreeAndLegacy() {
        Model.ParsedReply pr = Model.parseReply("[[draw]]\n"
            + "path p1 #red w4 fill #00ff00: 0,0 100,50 200,0\n"
            + "curve cv1: 0,100 100,0 200,100\n"
            + "poly pl1 fill blue: 0,0 100,0 50,80\n"
            + "ellipse e1 #purple fill #e7e2ff at 500,350 200x100\n"
            + "text tx1 #blue at 100,600 size28: Hello board\n"
            + "rect 10 20 100 50 \"Legacy\"\n"
            + "[[/draw]]", 40, 40);
        Model.El p1 = Model.byId(pr.elements, "p1");
        check(p1 != null && p1.type == Model.Type.FREEDRAW && p1.points.size() == 3,
            "free path points");
        check(p1.stroke == 0xFFE03131 && p1.strokeWidth == 4f, "free path style tokens");
        check(Math.abs(p1.points.get(1)[0] - (40 + 72)) < 0.01, "free path 1000-space scaled");
        check(Model.byId(pr.elements, "cv1").points.size() > 3, "curve smoothed");
        Model.El poly = Model.byId(pr.elements, "pl1");
        check(poly.points.size() == 4, "poly closed");
        Model.El e1 = Model.byId(pr.elements, "e1");
        check(e1 != null && e1.type == Model.Type.ELLIPSE, "free ellipse");
        check(Math.abs(e1.center()[0] - (40 + 360)) < 0.01, "free shape centre scaled");
        Model.El tx = Model.byId(pr.elements, "tx1");
        check(tx != null && "Hello board".equals(tx.text) && tx.fontSize == 28f, "free text");
        check(pr.elements.stream().anyMatch(e -> "Legacy".equals(e.text) && e.x == 10f),
            "legacy absolute line unchanged");
    }

    static void directives() {
        Model.ParsedReply pr = Model.parseReply(
            "tool: pencil\ntoggle: grid on\ntoggle: theme dark\n"
            + "action: insert-library Mango Tree\naction: zoom-fit\n"
            + "action: delete-chat current\n[[observe: page 2]]\n"
            + "tool: nope-tool\nHello");
        eq(6, pr.directives.size(), "directives parsed, unknown warned");
        eq("freedraw", pr.directives.get(0).name(), "tool alias pencil->freedraw");
        eq("grid", pr.directives.get(1).name(), "toggle grid");
        eq("Mango Tree", pr.directives.get(3).arg(), "action arg kept");
        check(pr.directives.get(5).requiresApproval(), "delete-chat needs approval");
        eq(List.of("page 2"), pr.observeScopes, "observe scope");
        check(!pr.warnings.isEmpty(), "unknown tool warned");
        eq("Hello", pr.cleanText, "directives stripped from chat text");
        eq("selection", Model.canonicalTool("select"), "canonical tool");
        eq("snap-to-objects", Model.canonicalToggle("snap"), "canonical toggle");
        eq("clear-board", Model.canonicalAction("clear"), "canonical action");
        check(Model.canonicalTool("bogus") == null, "unknown tool null");
    }

    static void awarenessAndObserve() {
        Model.El a = new Model.El(Model.Type.RECT, 100, 100, 180, 70);
        a.id = "a"; a.text = "Head"; a.origin = "ai";
        Model.El b = new Model.El(Model.Type.ELLIPSE, 400, 100, 120, 90);
        b.id = "b"; b.text = "Tail";
        Model.BoardState st = new Model.BoardState();
        st.tool = "freedraw"; st.screenW = 390; st.screenH = 844; st.zoom = 1f;
        st.selectionIds = List.of("a");
        List<Model.LibraryEntry> lib = List.of(
            new Model.LibraryEntry("lib1", "Mango Tree", "Icons", 5, 100, 120,
                List.of("mango")),
            new Model.LibraryEntry("lib2", "Flowchart", "Diagram templates", 9, 400, 300,
                List.of()));
        String text = Model.awarenessText(List.of(a, b), st, lib,
            "Notifications/updates since your last turn:\n- library added", 0);
        check(text.contains("2 elements"), "awareness count");
        check(text.contains("activeTool=freedraw"), "awareness tool");
        check(text.contains("a rect \"Head\""), "awareness element id/text");
        check(text.contains("bounds=[100,100 180x70]"), "awareness bounds");
        check(text.contains("Selection: [a]"), "awareness selection");
        check(text.contains("\"Mango Tree\""), "awareness library names, not just counts");
        check(text.contains("insert-library"), "awareness library insert hint");
        check(text.contains("library added"), "awareness notifications");
        check(Model.observeText(List.of(a, b), st, lib, "ids a,missing")
            .contains("missing (not on board)"), "observe ids");
        check(Model.observeText(List.of(a, b), st, lib, "viewport")
            .contains("a rect"), "observe viewport");
        check(Model.observeText(List.of(a, b), st, lib, "library 1")
            .contains("Flowchart"), "observe library");
        // Diff notices
        Model.El c = new Model.El(Model.Type.TEXT, 0, 300, 100, 30);
        c.id = "c"; c.text = "learner note";
        List<String> notices = Model.diffNotices(List.of(a, b), List.of(a, c));
        check(notices.stream().anyMatch(n -> n.contains("added") && n.contains("c")),
            "diff added notice");
        check(notices.stream().anyMatch(n -> n.contains("removed")), "diff removed notice");
        // Prompt assembly
        String on = Model.systemPrompt(true, text, "", "", "390x844 CSS px, phone");
        check(on.contains("BOARD_TOOL_KNOWLEDGE"), "board-on prompt has tool knowledge");
        check(on.contains("[Current board full state]"), "board-on prompt has awareness");
        check(on.contains("390x844"), "board-on prompt has screen");
        String off = Model.systemPrompt(false, text, "secret notice", "lib", "390x844");
        check(!off.contains("BOARD_TOOL_KNOWLEDGE") && !off.contains("Mango"),
            "board-off prompt is plain chat, no board state");
        check(off.contains("delete-chat"), "board-off keeps chat management");
        check(Model.BOARD_TOOL_KNOWLEDGE.contains("tool: ")
            && Model.BOARD_TOOL_KNOWLEDGE.contains("toggle: ")
            && Model.BOARD_TOOL_KNOWLEDGE.contains("action: ")
            && Model.BOARD_TOOL_KNOWLEDGE.contains("[[observe:"),
            "knowledge covers directives");
    }

    static void applyToBoardOps() {
        List<Model.El> board = new ArrayList<>();
        Model.El mine = new Model.El(Model.Type.RECT, 500, 500, 100, 60);
        mine.id = "learner1"; mine.text = "mine";
        board.add(mine);
        Model.ParsedReply pr = Model.parseReply(
            "[[draw]]\na[Box]\nb[Next]\na -> b\n[[/draw]]", 40, 40);
        Model.ApplyResult r = Model.applyToBoard(board, pr);
        eq(3, r.addedIds.size(), "apply adds nodes+arrow");
        check(r.feedback.contains("3/3"), "apply feedback verifies");
        // Learner moves a; model redraws same id with new label: position kept
        Model.byId(board, "a").move(300, 300);
        float movedX = Model.byId(board, "a").x;
        Model.ParsedReply pr2 = Model.parseReply("[[draw]]\na[Box v2]\n[[/draw]]", 40, 40);
        Model.ApplyResult r2 = Model.applyToBoard(board, pr2);
        eq(List.of("a"), r2.updatedIds, "id reuse updates, no duplicate");
        eq("Box v2", Model.byId(board, "a").text, "id reuse updates label");
        check(Model.byId(board, "a").x == movedX, "learner-moved position kept");
        // move/set/erase/select/zoom/highlight
        Model.ParsedReply ops = Model.parseReply("[[draw]]\n"
            + "move: b 10 20\nset: b text=Renamed box\nset: b color=#ff0000 opacity=50\n"
            + "select: a\nhighlight: b\nzoom: a,b\nerase: a->b\n[[/draw]]", 0, 0);
        float bx = Model.byId(board, "b").x;
        Model.ApplyResult r3 = Model.applyToBoard(board, ops);
        check(Model.byId(board, "b").x == bx + 10, "move action");
        eq("Renamed box", Model.byId(board, "b").text, "set text");
        check(Model.byId(board, "b").opacity == 50f, "set opacity");
        eq(List.of("a"), r3.selectionIds, "select action");
        eq(List.of("b"), r3.highlightIds, "highlight action");
        eq(2, r3.zoomIds.size(), "zoom action");
        check(Model.byId(board, "a->b") == null, "erase action");
        // clear preserves learner elements; clear all removes everything
        Model.ParsedReply clear = Model.parseReply("[[draw]]\nclear:\n[[/draw]]", 0, 0);
        Model.applyToBoard(board, clear);
        check(Model.byId(board, "learner1") != null && Model.byId(board, "a") == null,
            "clear keeps learner workspace");
        Model.ParsedReply clearAll = Model.parseReply("[[draw]]\nclear: all\n[[/draw]]", 0, 0);
        Model.applyToBoard(board, clearAll);
        check(board.isEmpty(), "clear all empties board");
        // edit:/duplicate: actions
        List<Model.El> board2 = new ArrayList<>();
        Model.El orig = new Model.El(Model.Type.RECT, 0, 0, 100, 60);
        orig.id = "orig"; orig.text = "Old";
        board2.add(orig);
        Model.applyToBoard(board2, Model.parseReply(
            "[[draw]]\nedit: orig text=\"New label\"\nduplicate: orig\n[[/draw]]", 0, 0));
        eq("New label", Model.byId(board2, "orig").text, "edit text quoted");
        check(Model.byId(board2, "orig-copy") != null, "duplicate action copies");
        eq("new-chat", Model.canonicalAction("new-chat"), "new-chat action known");
        Model.clearAiReadback();
    }

    // ------------------------------------------------- provider parsing
    static void toolCallsAndCitations() {
        // Responses function_call + annotation, non-streamed
        ProviderRouter.Reply r = ProviderRouter.extractReply(
            "{\"output\":[{\"type\":\"function_call\",\"call_id\":\"c1\","
            + "\"name\":\"draw_board\",\"arguments\":\"{\\\"dsl\\\":\\\"a[Box]\\\"}\"},"
            + "{\"type\":\"message\",\"content\":[{\"type\":\"output_text\","
            + "\"text\":\"see source\",\"annotations\":[{\"type\":\"url_citation\","
            + "\"url\":\"https://example.com/x\",\"title\":\"Example\"}]}]}]}");
        eq(1, r.toolCalls().size(), "responses tool call parsed");
        eq("draw_board", r.toolCalls().get(0).name(), "responses tool name");
        eq(1, r.citations().size(), "responses citation parsed");
        check(!r.isEmpty(), "tool-only reply is not empty");
        // Claude tool_use + citations
        ProviderRouter.Reply cl = ProviderRouter.extractReply(
            "{\"content\":[{\"type\":\"text\",\"text\":\"hi\",\"citations\":"
            + "[{\"url\":\"https://a.b/c\",\"title\":\"AB\"}]},"
            + "{\"type\":\"tool_use\",\"id\":\"t1\",\"name\":\"lookup\","
            + "\"input\":{\"q\":\"trees\"}}]}");
        eq(1, cl.toolCalls().size(), "claude tool_use parsed");
        check(cl.toolCalls().get(0).argumentsJson().contains("trees"), "claude tool input");
        eq(1, cl.citations().size(), "claude citation");
        // Gemini functionCall + grounding
        ProviderRouter.Reply g = ProviderRouter.extractReply(
            "{\"candidates\":[{\"content\":{\"parts\":[{\"functionCall\":"
            + "{\"name\":\"set_tool\",\"args\":{\"tool\":\"pencil\"}}}]},"
            + "\"groundingMetadata\":{\"groundingChunks\":[{\"web\":"
            + "{\"uri\":\"https://g.example\",\"title\":\"G\"}}]}}]}");
        eq(1, g.toolCalls().size(), "gemini functionCall parsed");
        eq(1, g.citations().size(), "gemini grounding citation");
        // SSE: annotation + output_item.done
        ProviderRouter.Delta ann = ProviderRouter.parseSseLine(Route.META_DIRECT,
            "data: {\"type\":\"response.output_text.annotation.added\","
            + "\"annotation\":{\"type\":\"url_citation\",\"url\":\"https://e.com\",\"title\":\"E\"}}");
        eq(1, ann.citations().size(), "sse citation delta");
        ProviderRouter.Delta item = ProviderRouter.parseSseLine(Route.OPENAI,
            "data: {\"type\":\"response.output_item.done\",\"item\":"
            + "{\"type\":\"function_call\",\"call_id\":\"c9\",\"name\":\"observe\","
            + "\"arguments\":\"{\\\"scope\\\":\\\"viewport\\\"}\"}}");
        eq(1, item.toolCalls().size(), "sse tool call delta");
        // StreamParser accumulates Claude input fragments once
        ProviderRouter.StreamParser sp = new ProviderRouter.StreamParser();
        sp.feed("data: {\"type\":\"content_block_start\",\"index\":0,\"content_block\":"
            + "{\"type\":\"tool_use\",\"id\":\"t2\",\"name\":\"draw_board\",\"input\":{}}}");
        sp.feed("data: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":"
            + "{\"type\":\"input_json_delta\",\"partial_json\":\"{\\\"dsl\\\":\\\"a[Bo\"}}");
        sp.feed("data: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":"
            + "{\"type\":\"input_json_delta\",\"partial_json\":\"x]\\\"}\"}}");
        ProviderRouter.Delta done = sp.feed(
            "data: {\"type\":\"content_block_stop\",\"index\":0}");
        eq(1, done.toolCalls().size(), "claude streamed tool call emitted once");
        check(done.toolCalls().get(0).argumentsJson().contains("a[Box]"),
            "claude tool input fragments joined");
        // Citations append + dedupe
        String withSources = ProviderRouter.appendCitations("Answer.",
            List.of(new ProviderRouter.Citation("Ex", "https://example.com/x"),
                    new ProviderRouter.Citation("Ex", "https://example.com/x")));
        check(withSources.contains("Sources:") && withSources.indexOf("example.com")
            == withSources.lastIndexOf("example.com"), "sources deduped");
        // Tool call -> directive conversion
        check(Model.directiveForToolCall("draw_board", "{\"dsl\":\"a[Box]\"}")
            .contains("[[draw]]"), "draw_board tool -> draw block");
        eq("tool: freedraw", Model.directiveForToolCall("set_tool", "{\"tool\":\"pencil\"}"),
            "set_tool -> tool directive");
        eq("toggle: grid on", Model.directiveForToolCall("toggle",
            "{\"toggle\":\"grid\",\"on\":true}"), "toggle tool -> directive");
        check(Model.directiveForToolCall("lookup", "{\"q\":\"x\"}") == null,
            "custom tool stays custom");
    }

    static void settingsAndRouting() {
        // No silent fallback: known model on wrong route errors by name
        ProviderRouter.RoutingResult wrong =
            ProviderRouter.route(Route.GEMINI, "muse-spark-1.3", true);
        check(!wrong.ok() && wrong.error().contains("Meta")
            && wrong.error().contains("Gemini"), "model/route mismatch explicit error");
        check(!ProviderRouter.route(Route.AUTO, "gpt-5", false).ok(),
            "auto does not reroute gpt model to meta");
        check(ProviderRouter.route(Route.GEMINI, "custom-model-x", true).ok(),
            "unknown model allowed on its route");
        // Examples: system/developer roles preserved per provider
        ProviderRouter.Settings s = new ProviderRouter.Settings();
        s.examplesJson = "[{\"role\":\"system\",\"content\":\"be brief\"},"
            + "{\"role\":\"developer\",\"content\":\"use examples\"},"
            + "{\"role\":\"user\",\"content\":\"q\"},{\"role\":\"assistant\",\"content\":\"a\"}]";
        List<ProviderRouter.Msg> hist = List.of(new ProviderRouter.Msg("user", "hi"));
        String meta = ProviderRouter.buildBody(
            ProviderRouter.route(Route.META_DIRECT, "muse-spark-1.3", true), "SYS", hist, s);
        check(meta.contains("\"role\":\"developer\""), "responses keeps developer example");
        String gem = ProviderRouter.buildBody(
            ProviderRouter.route(Route.GEMINI, "gemini-2.5-flash", true), "SYS", hist, s);
        check(gem.contains("be brief") && gem.contains("use examples")
            && gem.contains("systemInstruction"), "gemini system examples folded");
        ProviderRouter.Settings cs = new ProviderRouter.Settings();
        cs.examplesJson = s.examplesJson;
        String cl = ProviderRouter.buildBody(
            ProviderRouter.route(Route.CLAUDE, "claude-sonnet-4-5", true), "SYS", hist, cs);
        check(cl.contains("be brief") && !cl.contains("\"role\":\"system\""),
            "claude system examples folded, not a message role");
        // Tool shape conversion per provider
        ProviderRouter.Settings ts = new ProviderRouter.Settings();
        ts.toolsJson = "[{\"type\":\"function\",\"name\":\"lookup\",\"description\":\"look\","
            + "\"parameters\":{\"type\":\"object\",\"properties\":{},"
            + "\"additionalProperties\":false}}]";
        String clTools = ProviderRouter.buildBody(
            ProviderRouter.route(Route.CLAUDE, "claude-sonnet-4-5", true), "SYS", hist, ts);
        check(clTools.contains("\"input_schema\""), "claude tool shape converted");
        String gemTools = ProviderRouter.buildBody(
            ProviderRouter.route(Route.GEMINI, "gemini-2.5-flash", true), "SYS", hist, ts);
        check(gemTools.contains("function_declarations")
            && !gemTools.contains("additionalProperties"), "gemini tool shape converted");
        // Settings caps + board format
        ProviderRouter.Settings many = new ProviderRouter.Settings();
        many.toolsJson = "[" + "{\"name\":\"t\"},".repeat(9).replaceAll(",$", "") + "]";
        check(many.validate() != null, "tool cap validated");
        ProviderRouter.Settings fmt = new ProviderRouter.Settings();
        fmt.responseFormat = "json_object";
        check(fmt.validate(true) != null && fmt.validate(false) == null,
            "board-on format validation");
        eq("text", fmt.forBoard(true).responseFormat, "forBoard forces text");
        // Effort floors + retry budget
        eq(8000, new ProviderRouter.Settings().effectiveMaxTokens(
            ProviderRouter.Effort.HIGH), "effort floor when unset");
        ProviderRouter.Settings user = new ProviderRouter.Settings();
        user.maxTokens = 1234;
        eq(1234, user.effectiveMaxTokens(ProviderRouter.Effort.HIGH),
            "user max tokens never silently raised");
        check(ProviderRouter.retryMaxTokens(user, ProviderRouter.Effort.HIGH) >= 8000,
            "retry raises token floor");
        check(ProviderRouter.shouldRetryEmpty(0, false, false, false)
            && !ProviderRouter.shouldRetryEmpty(1, false, false, false)
            && !ProviderRouter.shouldRetryEmpty(0, true, false, false),
            "one bounded retry only");
        // History preparation + context windows
        List<ProviderRouter.Msg> longHist = List.of(
            new ProviderRouter.Msg("assistant", "x".repeat(3000)),
            new ProviderRouter.Msg("user", "y".repeat(3000)));
        List<ProviderRouter.Msg> prepared = ProviderRouter.prepareHistory(longHist);
        check(prepared.get(0).text().length() <= 1501, "older history capped");
        eq(3000, prepared.get(1).text().length(), "final user message whole");
        eq(1000000, ProviderRouter.contextWindowFor("gemini-2.5-flash"), "gemini window");
        check(ProviderRouter.contextPercent(hist, "gemini-2.5-flash", 4000, s) >= 0,
            "context percent with system+examples");
    }

    static void notificationsAndQueue() {
        ProviderRouter.NotificationQueue q = new ProviderRouter.NotificationQueue();
        check(q.enqueue("library: Mango Tree added"), "notice queued");
        check(!q.enqueue("library: Mango Tree added"), "consecutive duplicate collapsed");
        q.enqueue("learner moved a");
        List<String> peeked = q.peekAll();
        eq(2, peeked.size(), "peek does not drain");
        eq(2, q.size(), "failure keeps notices (no drain called)");
        q.drain(peeked);
        eq(0, q.size(), "success drains delivered notices");
        q.restore(List.of("one", "two"));
        q.enqueue("three");
        check(q.promptSection().contains("since your last turn"), "notice prompt section");
        for (int i = 0; i < 60; i++) q.enqueue("n" + i);
        eq(ProviderRouter.NotificationQueue.CAP, q.size(), "notice cap 40");
        ProviderRouter.SendQueue sq = new ProviderRouter.SendQueue();
        sq.enqueue("next");
        sq.hold();
        check(sq.poll() == null && sq.isHeld(), "held queue does not auto-send");
        sq.release();
        eq("next", sq.poll(), "released queue polls");
        // Chat feedback/draft persistence
        ProviderRouter.ChatStore store = new ProviderRouter.ChatStore();
        ProviderRouter.Chat chat = store.create("c1", 1000);
        chat.boardFeedback = "[Board feedback] 2/2 landed";
        chat.draft = "half typed";
        chat.queuedText = "queued one";
        ProviderRouter.Chat loaded =
            ProviderRouter.ChatStore.fromJson(store.toJson()).get("c1");
        eq(chat.boardFeedback, loaded.boardFeedback, "chat feedback persists");
        eq("half typed", loaded.draft, "chat draft persists");
        eq("queued one", loaded.queuedText, "chat queued text persists");
    }

    // ------------------------------------------------------- AiClient
    static final class FakeTransport implements AiClient.Transport {
        final Queue<AiClient.Outcome> outcomes = new ConcurrentLinkedQueue<>();
        final List<String> systems = Collections.synchronizedList(new ArrayList<>());
        final List<ProviderRouter.Settings> settingsSeen =
            Collections.synchronizedList(new ArrayList<>());
        volatile CountDownLatch blockLatch;
        public AiClient.Outcome send(AiClient.Request request, String system,
                List<ProviderRouter.Msg> history, ProviderRouter.Settings settings)
                throws Exception {
            systems.add(system);
            settingsSeen.add(settings.copy());
            CountDownLatch latch = blockLatch;
            if (latch != null) {
                latch.await(5, TimeUnit.SECONDS);
                if (request.handle.isCancelled()) {
                    AiClient.Outcome o = AiClient.Outcome.text("partial");
                    o.stopped = true;
                    return o;
                }
            }
            AiClient.Outcome o = outcomes.poll();
            return o == null ? AiClient.Outcome.text("ok") : o;
        }
    }

    static final class CollectingCb implements AiClient.Cb {
        final CountDownLatch done = new CountDownLatch(1);
        volatile String text, error, stopped;
        final List<ProviderRouter.ToolCall> calls =
            Collections.synchronizedList(new ArrayList<>());
        public void onText(String t) { text = t; done.countDown(); }
        public void onError(String e) { error = e; done.countDown(); }
        public void onStopped(String p) { stopped = p; done.countDown(); }
        public void onToolCall(ProviderRouter.ToolCall c) { calls.add(c); }
        boolean await() throws Exception { return done.await(5, TimeUnit.SECONDS); }
    }

    static final String LEGACY_ON = "You are AI Assist inside a study board. "
        + "Board tools are connected: you may draw by ending your reply with "
        + "[[draw]] lines: rect x y w h \"label\". Canvas about 390 wide. "
        + "Library items available: {Icons=3}. "
        + "Library changed since last turn: [{\"name\":\"Mango Tree\"}]. "
        + "Board is ON. Current elements: 7.";
    static final String LEGACY_OFF = "You are AI Assist inside a study board. "
        + "Library items available: {Icons=3}. Board is OFF: chat only, do not draw.";

    static void aiClientTurns() throws Exception {
        FakeTransport fake = new FakeTransport();
        AiClient.setTransport(fake);
        AiClient.clearNotifications();
        Model.clearAiReadback();

        // Board On: prompt upgraded, notice delivered once on success
        fake.outcomes.add(AiClient.Outcome.text("hello"));
        CollectingCb cb1 = new CollectingCb();
        AiClient.ask("META_CLOUDFLARE", "muse-spark-1.3", "low", null,
            LEGACY_ON, "hi", cb1);
        check(cb1.await() && "hello".equals(cb1.text), "board-on turn replies");
        String sys1 = fake.systems.get(fake.systems.size() - 1);
        check(sys1.contains("BOARD_TOOL_KNOWLEDGE"), "legacy prompt upgraded with knowledge");
        check(sys1.contains("Mango Tree"), "library notice reaches model");
        check(sys1.contains("7 element"), "element count awareness");
        eq(0, AiClient.pendingNotifications().size(), "notice drained after success");

        // Failure preserves notifications for the next turn
        AiClient.notifyBoardUpdate("learner added a sticky");
        fake.outcomes.add(AiClient.Outcome.error("HTTP 500 from Meta via Cloudflare"));
        CollectingCb cb2 = new CollectingCb();
        AiClient.ask("META_CLOUDFLARE", "muse-spark-1.3", "low", null,
            LEGACY_ON, "hi again", cb2);
        check(cb2.await() && cb2.error != null, "failure surfaces error");
        eq(1, AiClient.pendingNotifications().size(), "notice preserved on failure");
        fake.outcomes.add(AiClient.Outcome.text("recovered"));
        CollectingCb cb3 = new CollectingCb();
        AiClient.ask("META_CLOUDFLARE", "muse-spark-1.3", "low", null,
            LEGACY_ON, "retry please", cb3);
        check(cb3.await() && "recovered".equals(cb3.text), "next turn recovers");
        check(fake.systems.get(fake.systems.size() - 1).contains("learner added a sticky"),
            "preserved notice delivered next turn");
        eq(0, AiClient.pendingNotifications().size(), "notice drained after recovery");

        // Board Off: plain chat prompt, notices held for board-on
        AiClient.notifyBoardUpdate("board-only update");
        fake.outcomes.add(AiClient.Outcome.text("chat only"));
        CollectingCb cb4 = new CollectingCb();
        AiClient.ask("META_CLOUDFLARE", "muse-spark-1.3", "low", null,
            LEGACY_OFF, "just chat", cb4);
        check(cb4.await(), "board-off turn replies");
        String sysOff = fake.systems.get(fake.systems.size() - 1);
        check(!sysOff.contains("BOARD_TOOL_KNOWLEDGE"), "board-off prompt has no tool knowledge");
        eq(1, AiClient.pendingNotifications().size(), "board-off does not consume notices");
        AiClient.clearNotifications();

        // Empty reply: one bounded retry on same route, raised floor
        fake.outcomes.add(AiClient.Outcome.text(""));
        fake.outcomes.add(AiClient.Outcome.text("second try"));
        CollectingCb cb5 = new CollectingCb();
        ProviderRouter.Settings st = new ProviderRouter.Settings();
        st.maxTokens = 100;
        AiClient.askStream(Route.META_CLOUDFLARE, "muse-ember-1.1", "high", null,
            "SYS [[draw]]", List.of(new ProviderRouter.Msg("user", "hi")), st, cb5);
        check(cb5.await() && "second try".equals(cb5.text), "empty reply retried once");
        check(fake.settingsSeen.get(fake.settingsSeen.size() - 1).maxTokens >= 8000,
            "retry raised token floor");

        // Tool-call-only reply becomes a directive, never empty error
        AiClient.Outcome toolOnly = AiClient.Outcome.text("");
        toolOnly.toolCalls.add(new ProviderRouter.ToolCall("c1", "draw_board",
            "{\"dsl\":\"a[Box]\"}"));
        fake.outcomes.add(toolOnly);
        CollectingCb cb6 = new CollectingCb();
        AiClient.askStream(Route.META_CLOUDFLARE, "muse-spark-1.3", "low", null,
            "SYS [[draw]]", List.of(new ProviderRouter.Msg("user", "draw")), null, cb6);
        check(cb6.await() && cb6.text != null && cb6.text.contains("[[draw]]"),
            "tool call converted to draw block");
        eq(1, cb6.calls.size(), "tool call callback fired");

        // Citations appended as Sources
        AiClient.Outcome cited = AiClient.Outcome.text("Fact.");
        cited.citations.add(new ProviderRouter.Citation("Ex", "https://example.com/x"));
        fake.outcomes.add(cited);
        CollectingCb cb7 = new CollectingCb();
        AiClient.askStream(Route.META_CLOUDFLARE, "muse-spark-1.3", "low", null,
            "plain system", List.of(new ProviderRouter.Msg("user", "fact?")), null, cb7);
        check(cb7.await() && cb7.text.contains("Sources:")
            && cb7.text.contains("https://example.com/x"), "citations appended");

        // Queue: second ask waits, runs after success; stop holds queue
        fake.blockLatch = new CountDownLatch(1);
        fake.outcomes.add(AiClient.Outcome.text("first"));
        fake.outcomes.add(AiClient.Outcome.text("second"));
        CollectingCb q1 = new CollectingCb(), q2 = new CollectingCb();
        AiClient.askStream(Route.META_CLOUDFLARE, "muse-spark-1.3", "low", null,
            "plain", List.of(new ProviderRouter.Msg("user", "one")), null, q1);
        Thread.sleep(150);
        AiClient.askStream(Route.META_CLOUDFLARE, "muse-spark-1.3", "low", null,
            "plain", List.of(new ProviderRouter.Msg("user", "two")), null, q2);
        Thread.sleep(150);
        eq(1, AiClient.queuedCount(), "concurrent ask queued, not racing");
        fake.blockLatch.countDown();
        fake.blockLatch = null;
        check(q1.await() && q2.await(), "queued turn runs after success");
        eq("second", q2.text, "queued reply delivered");

        // Stop: partial kept, queued held until released
        fake.blockLatch = new CountDownLatch(1);
        CollectingCb s1 = new CollectingCb(), s2 = new CollectingCb();
        AiClient.askStream(Route.META_CLOUDFLARE, "muse-spark-1.3", "low", null,
            "plain", List.of(new ProviderRouter.Msg("user", "long")), null, s1);
        Thread.sleep(150);
        AiClient.askStream(Route.META_CLOUDFLARE, "muse-spark-1.3", "low", null,
            "plain", List.of(new ProviderRouter.Msg("user", "held")), null, s2);
        Thread.sleep(100);
        check(AiClient.cancelActive(), "stop cancels active");
        fake.blockLatch.countDown();
        fake.blockLatch = null;
        check(s1.await() && "partial".equals(s1.stopped), "stop keeps partial text");
        Thread.sleep(200);
        check(AiClient.isQueueHeld() && s2.text == null, "queue held after stop");
        fake.outcomes.add(AiClient.Outcome.text("held reply"));
        AiClient.releaseHeldQueue();
        check(s2.await() && "held reply".equals(s2.text), "held queue released");

        // Host-built full prompt is kept, knowledge not duplicated
        String hostPrompt = "You are AI Assist inside a study board. The board "
            + "and all its tools are connected. DRAW with a [[draw]] block.\n"
            + "[Current board full state]\na rect \"Head\"";
        fake.outcomes.add(AiClient.Outcome.text("host prompt ok"));
        CollectingCb hp = new CollectingCb();
        AiClient.ask("META_CLOUDFLARE", "muse-spark-1.3", "low", null,
            hostPrompt, "hi", hp);
        check(hp.await(), "host prompt turn replies");
        String sentHost = fake.systems.get(fake.systems.size() - 1);
        check(sentHost.contains("[Current board full state]")
            && !sentHost.contains("BOARD_TOOL_KNOWLEDGE"),
            "host full prompt preserved without duplication");

        // Retry replays exact last ask
        check(AiClient.hasLastAsk(), "last ask remembered for retry");
        fake.outcomes.add(AiClient.Outcome.text("retried"));
        CollectingCb r1 = new CollectingCb();
        AiClient.retryLast(null, r1);
        check(r1.await() && "retried".equals(r1.text), "retryLast replays");
        Model.clearAiReadback();
    }

    static void check(boolean condition, String label) {
        checks++;
        if (!condition) throw new AssertionError("FAILED: " + label);
    }
    static void eq(Object expected, Object actual, String label) {
        checks++;
        if (expected == null ? actual != null : !expected.equals(actual))
            throw new AssertionError("FAILED: " + label
                + " expected=<" + expected + "> actual=<" + actual + ">");
    }
    static void eq(int expected, int actual, String label) {
        checks++;
        if (expected != actual)
            throw new AssertionError("FAILED: " + label
                + " expected=<" + expected + "> actual=<" + actual + ">");
    }
}
