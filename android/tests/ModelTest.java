import in.neotech.studylab.board.nativeapp.Model;
import in.neotech.studylab.board.nativeapp.Model.El;
import in.neotech.studylab.board.nativeapp.Model.Type;
import java.util.List;
import org.json.JSONObject;

/**
 * Plain-main test harness (no JUnit/Android) for Model logic.
 * Model references org.json, so the JSON jar is needed at compile+run time
 * (~/workspace/android-toolchain/local-maven/org/json/json/20240303/json-20240303.jar).
 * Easiest: tests/run-tests.sh. Manually:
 *   javac -cp json-20240303.jar -d <out> Model.java ModelTest.java
 *   java  -cp <out>:json-20240303.jar ModelTest
 * Exits non-zero (AssertionError) on the first failed check.
 */
public final class ModelTest {

    private static int checks = 0;

    public static void main(String[] args) throws Exception {
        textToDiagramChain();
        textToDiagramLinesAndFallback();
        mermaidEdges();
        mermaidUnlabeledAndFallback();
        parseDrawShapes();
        parseDrawAliasesAndMalformed();
        elContains();
        elMove();
        elJsonRoundtripAndCopy();
        boardJsonRoundtrip();
        newFieldsJsonAndOldScene();
        boundsAndRotatedContains();
        resizeAndScale();
        rotateAndSnapAngle();
        groupLockExpand();
        flipAlignDistribute();
        boundLabels();
        arrowBinding();
        marqueeLasso();
        snapping();
        roughStroke();
        generatorBindings();
        inlineLabelledArrow();
        pencilTypes();
        System.out.println("ModelTest: ALL " + checks + " checks passed");
    }

    // Screenshot regression: a[Kaju] ->|teaches live| b[Your board]
    private static void inlineLabelledArrow() {
        Model.ParsedReply pr = Model.parseReply(
            "[[draw]]\ntitle: Kaju connected\n"
            + "a[Kaju] ->|teaches live| b[Your board]\n"
            + "note: First lesson from Kaju. Live drawing works.\n[[/draw]]",
            28f, 120f);
        boolean kaju=false, board=false, arrow=false;
        for (El e : pr.elements) {
            if ("Kaju".equals(e.text)) kaju=true;
            if ("Your board".equals(e.text)) board=true;
            if (e.type == Type.ARROW) arrow=true;
            if (e.text != null && e.text.contains("->|"))
                throw new AssertionError("FAILED: raw DSL leaked as text: "+e.text);
        }
        checks++; if(!kaju) throw new AssertionError("FAILED: inline a[Kaju] node");
        checks++; if(!board) throw new AssertionError("FAILED: inline b[Your board] node");
        checks++; if(!arrow) throw new AssertionError("FAILED: inline arrow element");
        float[] b = Model.selectionBounds(pr.elements);
        checks++; if(b==null || b[0] < 0 || b[1] < 0)
            throw new AssertionError("FAILED: lesson bounds off-origin");
    }

    private static void pencilTypes() throws Exception {
        eq(7, Model.PENCILS.length, "seven pencil types");
        for (String[] pen : Model.PENCILS) {
            checks++; if (!Model.isPencil(pen[0]))
                throw new AssertionError("FAILED: pencil known "+pen[0]);
            El e = new El(Type.FREEDRAW,0,0,10,10); e.pencil = pen[0];
            eq(pen[0], El.fromJson(e.toJson()).pencil, "pencil roundtrip "+pen[0]);
        }
        checks++; if (!(Model.pencilWidthMul("shading") > Model.pencilWidthMul("graphite")))
            throw new AssertionError("FAILED: shading wider than graphite");
        checks++; if (!(Model.pencilAlphaMul("shading") < 0.5f))
            throw new AssertionError("FAILED: shading translucent");
        El old = El.fromJson(new JSONObject(
            "{\"type\":\"FREEDRAW\",\"x\":0,\"y\":0,\"w\":1,\"h\":1}"));
        eq("graphite", old.pencil, "old scene defaults graphite");
    }

    // ---- textToDiagram ----------------------------------------------------

    private static void textToDiagramChain() {
        List<El> els = Model.textToDiagram("A -> B -> C", 100, 200);
        eq(5, els.size(), "chain A->B->C: 3 boxes + 2 arrows");
        // Order: boxA, boxB, arrow A->B, boxC, arrow B->C
        eq(Type.RECT, els.get(0).type, "chain boxA type");
        eq("A", els.get(0).text, "chain boxA text");
        eq(100f, els.get(0).x, "chain boxA x = origin");
        eq(200f, els.get(0).y, "chain boxA y = origin");
        eq(150f, els.get(0).w, "chain box width");
        eq(64f, els.get(0).h, "chain box height");
        eq(0xFFE7E2FF, els.get(0).fill, "chain box fill");
        eq("B", els.get(1).text, "chain boxB text");
        eq(310f, els.get(1).x, "chain boxB x = origin + 210");
        eq(Type.ARROW, els.get(2).type, "chain arrow A->B type");
        eq(250f, els.get(2).x, "chain arrow starts at A right edge");
        eq(232f, els.get(2).y, "chain arrow y = origin + 32 (box mid)");
        eq(60f, els.get(2).w, "chain arrow width = gap");
        eq(2, els.get(2).points.size(), "chain arrow has 2 points");
        eq(250f, els.get(2).points.get(0)[0], "chain arrow point0 x");
        eq(310f, els.get(2).points.get(1)[0], "chain arrow point1 x = B left edge");
        eq("C", els.get(3).text, "chain boxC text");
        eq(520f, els.get(3).x, "chain boxC x = origin + 420");
        eq(Type.ARROW, els.get(4).type, "chain arrow B->C type");
        eq(460f, els.get(4).points.get(0)[0], "chain arrow B->C point0 x");
        eq(520f, els.get(4).points.get(1)[0], "chain arrow B->C point1 x");
    }

    private static void textToDiagramLinesAndFallback() {
        List<El> lines = Model.textToDiagram("One\nTwo", 0, 0);
        eq(3, lines.size(), "newline input: 2 boxes + 1 arrow");
        eq("One", lines.get(0).text, "newline first box");
        eq("Two", lines.get(1).text, "newline second box");

        List<El> solo = Model.textToDiagram("Solo", 10, 20);
        eq(1, solo.size(), "single label: 1 box, no arrow");
        eq("Solo", solo.get(0).text, "single label text");

        List<El> gaps = Model.textToDiagram("A ->  -> B", 0, 0);
        eq(3, gaps.size(), "empty chain segment skipped: 2 boxes + 1 arrow");
        eq("B", gaps.get(1).text, "empty segment does not become a box");

        List<El> blank = Model.textToDiagram("   ", 5, 6);
        eq(1, blank.size(), "blank input: fallback box");
        eq(180f, blank.get(0).w, "fallback box width 180");
        eq("", blank.get(0).text, "fallback box text is trimmed input");
        eq(5f, blank.get(0).x, "fallback box at origin x");
    }

    // ---- mermaid ----------------------------------------------------------

    private static void mermaidEdges() {
        // NOTE: a later unlabeled mention (B -->) overwrites B's label with "B"
        // in Model.mermaid, so the label is repeated here; see report.
        List<El> els = Model.mermaid(
                "graph TD\nA[Start] --> B[Process]\nB[Process] --> C[End]", 100, 50);
        eq(5, els.size(), "mermaid: 3 boxes + 2 arrows");
        // Boxes first (insertion order), then arrows.
        eq("Start", els.get(0).text, "mermaid box A label");
        eq("Process", els.get(1).text, "mermaid box B label (reused, not duplicated)");
        eq("End", els.get(2).text, "mermaid box C label");
        eq(0xFFE0F2FE, els.get(0).fill, "mermaid box fill");
        eq(100f, els.get(0).x, "mermaid A x");
        eq(310f, els.get(1).x, "mermaid B x = origin + 210");
        eq(520f, els.get(2).x, "mermaid C x = origin + 420");
        eq(50f, els.get(2).y, "mermaid first row y");

        eq(Type.ARROW, els.get(3).type, "mermaid arrow A->B type");
        eq(175f, els.get(3).points.get(0)[0], "mermaid arrow from A centre x");
        eq(114f, els.get(3).points.get(0)[1], "mermaid arrow from A bottom y");
        eq(385f, els.get(3).points.get(1)[0], "mermaid arrow to B centre x");
        eq(50f, els.get(3).points.get(1)[1], "mermaid arrow to B top y");
        eq(Type.ARROW, els.get(4).type, "mermaid arrow B->C type");
        eq(595f, els.get(4).points.get(1)[0], "mermaid arrow to C centre x");

        // Fourth node wraps to the second row (3 per row).
        List<El> grid = Model.mermaid("A --> B\nC --> D", 0, 0);
        eq(6, grid.size(), "mermaid grid: 4 boxes + 2 arrows");
        eq(0f, grid.get(3).x, "mermaid 4th box wraps to column 0");
        eq(130f, grid.get(3).y, "mermaid 4th box on row 2 (y + 130)");
    }

    private static void mermaidUnlabeledAndFallback() {
        List<El> els = Model.mermaid("A --> B", 0, 0);
        eq(3, els.size(), "mermaid unlabeled: 2 boxes + 1 arrow");
        eq("A", els.get(0).text, "mermaid unlabeled uses node id as label");
        eq("B", els.get(1).text, "mermaid unlabeled target label");

        List<El> single = Model.mermaid("A[Only] -> B[Next]", 0, 0);
        eq(3, single.size(), "mermaid single-dash -> also an edge");
        eq("Only", single.get(0).text, "mermaid -> source label");

        List<El> fallback = Model.mermaid("hello world", 7, 8);
        eq(1, fallback.size(), "mermaid with no edges falls back to textToDiagram");
        eq("hello world", fallback.get(0).text, "mermaid fallback box text");
        eq(7f, fallback.get(0).x, "mermaid fallback at origin");
    }

    // ---- parseDraw --------------------------------------------------------

    private static void parseDrawShapes() {
        String reply = "Here is the drawing:\n[[draw]]\n"
                + "rect 10 20 100 50 \"Hello World\"\n"
                + "ellipse 200 20 80 80 \"Round\"\n"
                + "text 5 6 \"Hi there\"\n"
                + "arrow 0 0 100 50\n"
                + "path 0 0 10 10 20 5 30 15\n"
                + "[[/draw]]\nHope that helps!";
        List<El> els = Model.parseDraw(reply);
        eq(5, els.size(), "parseDraw: 5 elements, prose outside markers ignored");

        El rect = els.get(0);
        eq(Type.RECT, rect.type, "parseDraw rect type");
        eq(10f, rect.x, "parseDraw rect x");
        eq(20f, rect.y, "parseDraw rect y");
        eq(100f, rect.w, "parseDraw rect w");
        eq(50f, rect.h, "parseDraw rect h");
        eq("Hello World", rect.text, "parseDraw rect quoted label with space");

        El ellipse = els.get(1);
        eq(Type.ELLIPSE, ellipse.type, "parseDraw ellipse type");
        eq(200f, ellipse.x, "parseDraw ellipse x");
        eq(80f, ellipse.w, "parseDraw ellipse w");
        eq("Round", ellipse.text, "parseDraw ellipse label");

        El text = els.get(2);
        eq(Type.TEXT, text.type, "parseDraw text type");
        eq(5f, text.x, "parseDraw text x");
        eq(6f, text.y, "parseDraw text y");
        eq("Hi there", text.text, "parseDraw text label");
        eq(88f, text.w, "parseDraw text width = label length * 11");
        eq(26f, text.h, "parseDraw text height");

        El arrow = els.get(3);
        eq(Type.ARROW, arrow.type, "parseDraw arrow type");
        eq(100f, arrow.w, "parseDraw arrow w = x2 - x1");
        eq(50f, arrow.h, "parseDraw arrow h = y2 - y1");
        eq(2, arrow.points.size(), "parseDraw arrow 2 points");
        eq(0f, arrow.points.get(0)[0], "parseDraw arrow start x");
        eq(100f, arrow.points.get(1)[0], "parseDraw arrow end x");
        eq(50f, arrow.points.get(1)[1], "parseDraw arrow end y");

        El path = els.get(4);
        eq(Type.FREEDRAW, path.type, "parseDraw path type is FREEDRAW");
        eq(4, path.points.size(), "parseDraw path point count");
        eq(0f, path.x, "parseDraw path x = first point x");
        eq(20f, path.points.get(2)[0], "parseDraw path third point x");
        eq(5f, path.points.get(2)[1], "parseDraw path third point y");
        eq(15f, path.points.get(3)[1], "parseDraw path last point y");
    }

    private static void parseDrawAliasesAndMalformed() {
        List<El> els = Model.parseDraw(
                "rectangle 1 2 3 4\n"
                + "circle 10 10 30 30 \"C\"\n"
                + "diamond 0 0 40 40 \"D\"\n"
                + "line 5 5 25 5\n"
                + "curve 1 1 2 2\n"
                + "poly 3 3 4 4 5 5");
        eq(6, els.size(), "parseDraw without markers parses whole reply");
        eq(Type.RECT, els.get(0).type, "parseDraw rectangle alias");
        eq("", els.get(0).text, "parseDraw unquoted rect has empty label");
        eq(Type.ELLIPSE, els.get(1).type, "parseDraw circle alias");
        eq(Type.DIAMOND, els.get(2).type, "parseDraw diamond");
        eq(Type.LINE, els.get(3).type, "parseDraw line type");
        eq(20f, els.get(3).w, "parseDraw line w = x2 - x1");
        eq(0f, els.get(3).h, "parseDraw horizontal line h = 0");
        eq(Type.FREEDRAW, els.get(4).type, "parseDraw curve alias");
        eq(2, els.get(4).points.size(), "parseDraw curve points");
        eq(Type.FREEDRAW, els.get(5).type, "parseDraw poly alias");
        eq(3, els.get(5).points.size(), "parseDraw poly points");

        List<El> bad = Model.parseDraw(
                "bogus 1 2 3 4\nrect a b c d\n\nrect 1 2 3 4 \"ok\"\npath");
        eq(1, bad.size(), "parseDraw malformed/unknown/empty lines skipped");
        eq("ok", bad.get(0).text, "parseDraw valid line after malformed ones kept");

        eq(0, Model.parseDraw("").size(), "parseDraw empty reply");
        eq(0, Model.parseDraw("just chatting, no drawing").size(),
                "parseDraw plain prose yields nothing");
    }

    // ---- El.contains / move ----------------------------------------------

    private static void elContains() {
        El rect = new El(Type.RECT, 100, 100, 50, 40);
        check(rect.contains(125, 120), "contains: rect centre");
        check(rect.contains(100, 100), "contains: rect corner");
        check(rect.contains(156, 146), "contains: rect within +6 tolerance");
        check(rect.contains(94, 94), "contains: rect within -6 tolerance");
        check(!rect.contains(157, 120), "contains: rect just outside +6");
        check(!rect.contains(93, 120), "contains: rect just outside -6");
        check(!rect.contains(125, 200), "contains: rect far below");

        // Negative width/height (drawn right-to-left) still hit-tests.
        El flipped = new El(Type.RECT, 150, 140, -50, -40);
        check(flipped.contains(125, 120), "contains: negative w/h rect centre");
        check(!flipped.contains(200, 120), "contains: negative w/h rect outside");

        El free = new El(Type.FREEDRAW, 0, 0, 0, 0);
        free.points.add(new float[]{10, 10});
        free.points.add(new float[]{100, 100});
        check(free.contains(10, 10), "contains: freedraw on a point");
        check(free.contains(20, 10), "contains: freedraw within 14 of a point");
        check(!free.contains(50, 50), "contains: freedraw far from all points");

        El emptyFree = new El(Type.FREEDRAW, 100, 100, 50, 40);
        check(emptyFree.contains(108, 108), "contains: point-less freedraw bbox +8 slack");
        check(!emptyFree.contains(200, 200), "contains: point-less freedraw outside bbox");

        El arrow = new El(Type.ARROW, 0, 0, 100, 0);
        arrow.points.add(new float[]{0, 0});
        arrow.points.add(new float[]{100, 0});
        check(arrow.contains(100, 5), "contains: arrow near endpoint");
        check(!arrow.contains(50, 0), "contains: arrow midpoint far from points is a miss");
    }

    private static void elMove() {
        El rect = new El(Type.RECT, 100, 100, 50, 40);
        rect.move(10, -5);
        eq(110f, rect.x, "move: rect x shifted");
        eq(95f, rect.y, "move: rect y shifted");
        eq(50f, rect.w, "move: rect w unchanged");

        El free = new El(Type.FREEDRAW, 10, 10, 0, 0);
        free.points.add(new float[]{10, 10});
        free.points.add(new float[]{30, 40});
        free.move(5, 7);
        eq(15f, free.x, "move: freedraw x shifted");
        eq(17f, free.y, "move: freedraw y shifted");
        eq(15f, free.points.get(0)[0], "move: freedraw point0 x shifted");
        eq(17f, free.points.get(0)[1], "move: freedraw point0 y shifted");
        eq(35f, free.points.get(1)[0], "move: freedraw point1 x shifted");
        eq(47f, free.points.get(1)[1], "move: freedraw point1 y shifted");
        check(free.contains(35, 47), "move: hit-test follows moved points");
    }

    // ---- JSON roundtrip / copy -------------------------------------------

    private static void elJsonRoundtripAndCopy() throws Exception {
        El e = new El(Type.ELLIPSE, 12.5f, -3f, 80, 60);
        e.text = "Label \"quoted\"";
        e.stroke = 0xFF112233;
        e.fill = 0xFF445566;
        e.strokeWidth = 3.5f;
        e.fontSize = 28f;
        e.dashed = true;
        e.points.add(new float[]{1, 2});
        e.points.add(new float[]{3.5f, 4.5f});

        JSONObject json = e.toJson();
        eq("ELLIPSE", json.getString("type"), "toJson type name");
        eq(e.id, json.getString("id"), "toJson id");
        eq(2, json.getJSONArray("points").length(), "toJson points count");

        El back = El.fromJson(new JSONObject(json.toString()));
        eq(e.id, back.id, "roundtrip id preserved");
        eq(Type.ELLIPSE, back.type, "roundtrip type");
        eq(12.5f, back.x, "roundtrip x");
        eq(-3f, back.y, "roundtrip y");
        eq(80f, back.w, "roundtrip w");
        eq(60f, back.h, "roundtrip h");
        eq("Label \"quoted\"", back.text, "roundtrip text with quotes");
        eq(0xFF112233, back.stroke, "roundtrip stroke");
        eq(0xFF445566, back.fill, "roundtrip fill");
        eq(3.5f, back.strokeWidth, "roundtrip strokeWidth");
        eq(28f, back.fontSize, "roundtrip fontSize");
        check(back.dashed, "roundtrip dashed");
        eq(2, back.points.size(), "roundtrip points count");
        eq(3.5f, back.points.get(1)[0], "roundtrip point x");
        eq(4.5f, back.points.get(1)[1], "roundtrip point y");

        // Defaults fill in for a minimal object.
        El minimal = El.fromJson(new JSONObject(
                "{\"type\":\"RECT\",\"x\":1,\"y\":2,\"w\":3,\"h\":4}"));
        eq("", minimal.text, "fromJson default text");
        eq(2f, minimal.strokeWidth, "fromJson default strokeWidth");
        eq(20f, minimal.fontSize, "fromJson default fontSize");
        check(!minimal.dashed, "fromJson default dashed false");
        eq(0, minimal.points.size(), "fromJson default no points");
        check(minimal.id != null && !minimal.id.isEmpty(), "fromJson generates id if absent");

        El copy = e.copy();
        check(copy != e, "copy is a distinct object");
        eq(e.id, copy.id, "copy keeps id");
        eq(e.text, copy.text, "copy keeps text");
        eq(2, copy.points.size(), "copy keeps points");
        copy.text = "changed";
        copy.points.get(0)[0] = 999;
        copy.move(100, 100);
        eq("Label \"quoted\"", e.text, "mutating copy text leaves original");
        eq(1f, e.points.get(0)[0], "mutating copy points leaves original (deep copy)");
        eq(12.5f, e.x, "moving copy leaves original");
    }

    private static void boardJsonRoundtrip() {
        List<El> els = Model.textToDiagram("A -> B", 0, 0);
        String json = Model.boardToJson(els);
        check(json.contains("\"excalidraw\""), "boardToJson declares excalidraw type");
        check(json.contains("\"studylab-native\""), "boardToJson source tag");

        List<El> back = Model.boardFromJson(json);
        eq(els.size(), back.size(), "board roundtrip element count");
        eq("A", back.get(0).text, "board roundtrip first label");
        eq(Type.ARROW, back.get(2).type, "board roundtrip arrow kept");
        eq(2, back.get(2).points.size(), "board roundtrip arrow points kept");

        // NOTE: bare elements array (no wrapper) currently returns empty:
        // new JSONObject(arrayString) throws before the array fallback runs.
        // Not asserted here; see report.

        // One bad element does not lose the good ones.
        List<El> mixed = Model.boardFromJson("{\"elements\":["
                + "{\"type\":\"NOPE\",\"x\":0,\"y\":0,\"w\":1,\"h\":1},"
                + "{\"type\":\"RECT\",\"x\":0,\"y\":0,\"w\":1,\"h\":1,\"text\":\"good\"}]}");
        eq(1, mixed.size(), "boardFromJson skips bad element, keeps good");
        eq("good", mixed.get(0).text, "boardFromJson surviving element");

        eq(0, Model.boardFromJson("not json at all").size(), "boardFromJson garbage -> empty");
        eq(0, Model.boardFromJson("{}").size(), "boardFromJson no elements -> empty");
        eq("[]", Model.boardFromJson(Model.boardToJson(List.of())).toString(),
                "board roundtrip of empty board is empty");
    }

    // ---- Phase 1-2 board core ----------------------------------------------

    private static void newFieldsJsonAndOldScene() throws Exception {
        El e = new El(Type.RECT, 0, 0, 100, 50);
        e.angle = 30; e.locked = true; e.flipX = true; e.roughness = 0f;
        e.groupId = "g1"; e.labelId = "lab1";
        El back = El.fromJson(new JSONObject(e.toJson().toString()));
        eq(30f, back.angle, "json angle");
        check(back.locked, "json locked");
        check(back.flipX && !back.flipY, "json flip flags");
        eq(0f, back.roughness, "json roughness 0 kept");
        eq("g1", back.groupId, "json groupId");
        eq("lab1", back.labelId, "json labelId");

        // Old saved scene without the new keys loads with old behaviour.
        El old = El.fromJson(new JSONObject(
                "{\"type\":\"RECT\",\"x\":1,\"y\":2,\"w\":3,\"h\":4,\"text\":\"hi\"}"));
        eq(0f, old.angle, "old scene angle default");
        check(!old.locked && !old.flipX, "old scene lock/flip default");
        eq(1f, old.roughness, "old scene roughness default");
        eq("", old.groupId, "old scene groupId default");
        eq("", old.startBindingId, "old scene binding default");

        // Bare elements array (no wrapper) parses too.
        List<El> bare = Model.boardFromJson(
                "[{\"type\":\"RECT\",\"x\":0,\"y\":0,\"w\":1,\"h\":1,\"text\":\"bare\"}]");
        eq(1, bare.size(), "boardFromJson bare array");
        eq("bare", bare.get(0).text, "boardFromJson bare array label");
    }

    private static void boundsAndRotatedContains() {
        El free = new El(Type.FREEDRAW, 10, 10, 0, 0);
        free.points.add(new float[]{10, 10});
        free.points.add(new float[]{110, 60});
        float[] b = free.bounds();
        eq(10f, b[0], "freedraw bounds left from points");
        eq(110f, b[2], "freedraw bounds right from points");
        eq(60f, b[3], "freedraw bounds bottom from points");

        El rect = new El(Type.RECT, 0, 0, 200, 40); // centre (100,20)
        rect.angle = 90; // now tall: x in [80,120], y in [-80,120]
        check(rect.contains(100, 100), "rotated rect contains along long axis");
        check(!rect.contains(190, 20), "rotated rect misses old long axis");
        float[] rb = rect.rotatedBounds();
        eq(80f, rb[0], "rotated bounds left");
        eq(120f, rb[2], "rotated bounds right");
        eq(-80f, rb[1], "rotated bounds top");
        eq(120f, rb[3], "rotated bounds bottom");

        eq(170f, Model.normAngle(530), "normAngle wraps");
        eq(-170f, Model.normAngle(190), "normAngle to (-180,180]");
    }

    private static void resizeAndScale() {
        float[] ob = {100, 100, 300, 200};
        float[] se = Model.resizeBounds(ob, Model.Handle.SE, 50, 30, false);
        eq(350f, se[2], "resize SE right");
        eq(230f, se[3], "resize SE bottom");
        eq(100f, se[0], "resize SE left fixed");
        float[] nw = Model.resizeBounds(ob, Model.Handle.NW, -20, -10, false);
        eq(80f, nw[0], "resize NW left");
        eq(90f, nw[1], "resize NW top");
        float[] e = Model.resizeBounds(ob, Model.Handle.E, -1000, 0, false);
        eq(110f, e[2], "resize clamps to min width 10");
        float[] asp = Model.resizeBounds(ob, Model.Handle.SE, 100, 0, true);
        eq(400f, asp[2], "keepAspect width");
        eq(250f, asp[3], "keepAspect height follows 2:1 ratio");

        El rect = new El(Type.RECT, 100, 100, 100, 50);
        El arrow = new El(Type.ARROW, 100, 100, 200, 100);
        arrow.points.add(new float[]{100, 100});
        arrow.points.add(new float[]{300, 200});
        rect.scaleFrom(ob, new float[]{100, 100, 500, 300}); // x2 both axes
        eq(200f, rect.w, "scaleFrom doubles width");
        eq(100f, rect.h, "scaleFrom doubles height");
        arrow.scaleFrom(ob, new float[]{100, 100, 500, 300});
        eq(500f, arrow.points.get(1)[0], "scaleFrom scales points x");
        eq(300f, arrow.points.get(1)[1], "scaleFrom scales points y");

        El text = new El(Type.TEXT, 100, 100, 80, 26);
        text.fontSize = 20;
        text.scaleFrom(ob, new float[]{100, 100, 500, 300});
        eq(40f, text.fontSize, "scaleFrom scales text font");
    }

    private static void rotateAndSnapAngle() {
        El a = new El(Type.RECT, 0, 0, 100, 50);      // centre (50,25)
        El b = new El(Type.RECT, 200, 0, 100, 50);    // centre (250,25)
        Model.rotateSelection(List.of(a, b), 150, 25, 180);
        eq(200f, a.x, "rotate 180: a takes b's place");
        eq(0f, b.x, "rotate 180: b takes a's place");
        eq(180f, a.angle, "rotate advances own angle");
        Model.rotateSelection(List.of(a), a.center()[0], a.center()[1], 90);
        eq(-90f, a.angle, "rotate normalises angle");
        eq(200f, a.x, "rotate about own centre keeps position");

        El locked = new El(Type.RECT, 0, 0, 10, 10);
        locked.locked = true;
        Model.rotateSelection(List.of(locked), 0, 0, 45);
        eq(0f, locked.angle, "locked element does not rotate");

        eq(15f, Model.snapAngle(17, 4), "snapAngle to 15 within tolerance");
        eq(22f, Model.snapAngle(22, 4), "snapAngle leaves far angle");
        eq(0f, Model.snapAngle(3, 4), "snapAngle to 0");
    }

    private static void groupLockExpand() {
        El a = new El(Type.RECT, 0, 0, 10, 10);
        El b = new El(Type.RECT, 20, 0, 10, 10);
        El c = new El(Type.RECT, 40, 0, 10, 10);
        List<El> els = List.of(a, b, c);
        check(Model.group(List.of(a)) == null, "group of one is null");
        String gid = Model.group(List.of(a, b));
        check(gid != null && gid.equals(a.groupId) && gid.equals(b.groupId), "group assigns shared id");
        eq(2, Model.expandSelection(els, List.of(a)).size(), "expand pulls group mate");
        Model.ungroup(List.of(a, b));
        eq("", a.groupId, "ungroup clears");
        eq(1, Model.expandSelection(els, List.of(a)).size(), "expand after ungroup is solo");

        Model.group(List.of(a, b));
        Model.setLocked(List.of(b), true);
        List<El> exp = Model.expandSelection(els, List.of(a));
        eq(1, exp.size(), "locked group mate is not pulled into selection");
        check(Model.group(List.of(a, b)) == null, "group with one locked member is null");
    }

    private static void flipAlignDistribute() {
        El a = new El(Type.RECT, 0, 0, 100, 50);
        El b = new El(Type.RECT, 300, 0, 100, 50);
        Model.flip(List.of(a, b), true); // about x=200
        eq(300f, a.x, "flip H mirrors a to b's x");
        eq(0f, b.x, "flip H mirrors b to a's x");
        check(a.flipX && b.flipX, "flip H toggles flipX");
        Model.flip(List.of(a, b), true);
        eq(0f, a.x, "flip H twice restores");
        check(!a.flipX, "flip H twice clears flipX");

        El arrow = new El(Type.ARROW, 0, 0, 100, 0);
        arrow.points.add(new float[]{0, 0});
        arrow.points.add(new float[]{100, 0});
        Model.flip(List.of(arrow), true); // about its own centre x=50
        eq(100f, arrow.points.get(0)[0], "flip mirrors arrow start point");
        eq(0f, arrow.points.get(1)[0], "flip mirrors arrow end point");

        El r1 = new El(Type.RECT, 50, 0, 100, 50);
        El r2 = new El(Type.RECT, 300, 80, 60, 50);
        El r3 = new El(Type.RECT, 500, 200, 100, 50);
        List<El> els = List.of(r1, r2, r3);
        Model.align(els, els, Model.Align.LEFT);
        eq(50f, r2.x, "align LEFT");
        eq(50f, r3.x, "align LEFT all");
        Model.align(els, els, Model.Align.CENTER_V);
        eq(r1.center()[1], r2.center()[1], "align CENTER_V centres match");
        eq(r1.center()[1], r3.center()[1], "align CENTER_V all match");

        El d1 = new El(Type.RECT, 0, 0, 100, 50);
        El d2 = new El(Type.RECT, 130, 0, 100, 50);
        El d3 = new El(Type.RECT, 400, 0, 100, 50);
        List<El> dels = List.of(d1, d2, d3);
        Model.distribute(dels, dels, true); // span 0..500, sizes 300, gaps 100
        eq(0f, d1.x, "distribute keeps first");
        eq(200f, d2.x, "distribute equal gap middle");
        eq(400f, d3.x, "distribute keeps last");
    }

    private static void boundLabels() {
        El box = new El(Type.RECT, 100, 100, 200, 80);
        El label = new El(Type.TEXT, 0, 0, 10, 10);
        label.text = "Hello";
        Model.attachLabel(box, label);
        eq(label.id, box.labelId, "attachLabel container link");
        eq(box.id, label.containerId, "attachLabel label link");
        eq(200f, label.center()[0], "label centred in container x");
        eq(140f, label.center()[1], "label centred in container y");
        eq(184f, label.w, "label width = container - 16");

        List<El> els = new java.util.ArrayList<>(List.of(box, label));
        box.move(50, 20);
        Model.syncLabels(els);
        eq(250f, label.center()[0], "syncLabels follows container move");

        eq(2, Model.expandSelection(els, List.of(box)).size(), "select container pulls label");
        eq(2, Model.expandSelection(els, List.of(label)).size(), "select label pulls container");

        Model.detachLabel(els, label);
        eq("", label.containerId, "detachLabel clears label");
        eq("", box.labelId, "detachLabel clears container");

        // Orphan label link is dropped by syncLabels.
        label.containerId = "gone";
        Model.syncLabels(els);
        eq("", label.containerId, "syncLabels drops orphan container link");
    }

    private static void arrowBinding() {
        El a = new El(Type.RECT, 0, 0, 100, 60);
        El b = new El(Type.RECT, 300, 0, 100, 60);
        El arrow = new El(Type.ARROW, 90, 30, 220, 0);
        arrow.points.add(new float[]{90, 30});   // inside a
        arrow.points.add(new float[]{310, 30});  // inside b
        List<El> els = new java.util.ArrayList<>(List.of(a, b, arrow));
        Model.bindArrow(arrow, els, 24);
        eq(a.id, arrow.startBindingId, "bind start to shape under it");
        eq(b.id, arrow.endBindingId, "bind end to shape under it");
        eq(101f, arrow.points.get(0)[0], "bound start snapped to a's right edge +1");
        eq(299f, arrow.points.get(1)[0], "bound end snapped to b's left edge -1");
        eq(30f, arrow.points.get(0)[1], "bound start y at centre height");

        // Moving the target drags the bound endpoint along.
        b.move(0, 200);
        Model.updateBindings(els);
        check(arrow.points.get(1)[1] > 60, "endpoint follows moved target");
        check(arrow.points.get(1)[0] >= 299 && arrow.points.get(1)[0] <= 401,
                "endpoint stays on target perimeter x range");

        // Deleting the target clears the binding, endpoint stays put.
        float ex = arrow.points.get(1)[0], ey = arrow.points.get(1)[1];
        els.remove(b);
        Model.updateBindings(els);
        eq("", arrow.endBindingId, "binding to deleted shape cleared");
        eq(ex, arrow.points.get(1)[0], "endpoint unchanged after target deleted");
        eq(ey, arrow.points.get(1)[1], "endpoint y unchanged after target deleted");

        // Endpoint dropped on empty board unbinds.
        arrow.points.get(0)[0] = 1000;
        arrow.points.get(0)[1] = 1000;
        Model.bindArrow(arrow, els, 24);
        eq("", arrow.startBindingId, "drop on empty unbinds");

        // Ellipse perimeter: point toward the right sits on the ellipse edge.
        El ell = new El(Type.ELLIPSE, 0, 0, 200, 100);
        float[] p = Model.perimeterPoint(ell, 1000, 50);
        eq(201f, p[0], "ellipse perimeter right point");
        eq(50f, p[1], "ellipse perimeter y");
    }

    private static void marqueeLasso() {
        El a = new El(Type.RECT, 0, 0, 100, 100);
        El b = new El(Type.RECT, 300, 300, 100, 100);
        El locked = new El(Type.RECT, 10, 10, 50, 50);
        locked.locked = true;
        List<El> els = List.of(a, b, locked);
        eq(1, Model.elsInRect(els, -10, -10, 150, 150).size(), "marquee picks intersecting, skips locked");
        eq(1, Model.elsInRect(els, 150, 150, -10, -10).size(), "marquee corner order irrelevant");
        eq(2, Model.elsInRect(els, -10, -10, 500, 500).size(), "marquee all unlocked");

        List<float[]> poly = List.of(
                new float[]{-10, -10}, new float[]{150, -10},
                new float[]{150, 150}, new float[]{-10, 150});
        check(Model.pointInPolygon(poly, 50, 50), "pointInPolygon inside");
        check(!Model.pointInPolygon(poly, 200, 50), "pointInPolygon outside");
        List<El> inLasso = Model.elsInLasso(els, poly);
        eq(1, inLasso.size(), "lasso picks enclosed, skips locked");
        eq(a.id, inLasso.get(0).id, "lasso picks the right element");
        eq(0, Model.elsInLasso(els, List.of(new float[]{0, 0})).size(), "degenerate lasso picks nothing");
    }

    private static void snapping() {
        El other = new El(Type.RECT, 200, 0, 100, 50); // left edge x=200
        El moving = new El(Type.RECT, 0, 0, 100, 50);
        List<El> els = List.of(other, moving);
        // Moving right edge would land at 196, within 8 of other's left edge.
        float[] s = Model.snapDelta(els, List.of(moving), moving.bounds(), 96, 13, 0, 8, true);
        eq(100f, s[0], "object snap aligns edges");
        eq(200f, s[2], "object snap guide x");
        check(Float.isNaN(s[3]), "no y snap -> NaN guide");

        // Grid snap: left edge 0+37 -> 40.
        float[] g = Model.snapDelta(els, List.of(moving), moving.bounds(), 37, 0, 40, 8, false);
        eq(40f, g[0], "grid snap to 40");
        eq(40f, g[2], "grid guide x");

        // Too far: delta untouched.
        float[] none = Model.snapDelta(els, List.of(moving), moving.bounds(), 15, 15, 40, 4, false);
        eq(15f, none[0], "no snap beyond threshold");
        check(Float.isNaN(none[2]), "no snap guide NaN");
    }

    private static void roughStroke() {
        List<float[]> line = List.of(new float[]{0, 0}, new float[]{340, 0});
        List<float[]> rough = Model.roughPoints(line, false, 42L, 1.5f);
        check(rough.size() > 5, "rough subdivides long segment");
        eq(340f, rough.get(rough.size() - 1)[0], "rough open endpoint exact");
        eq(0f, rough.get(rough.size() - 1)[1], "rough open endpoint y exact");
        boolean wobbled = false;
        for (float[] q : rough) if (Math.abs(q[1]) > 0.01f) wobbled = true;
        check(wobbled, "rough points wobble off the straight line");

        List<float[]> again = Model.roughPoints(line, false, 42L, 1.5f);
        eq(rough.size(), again.size(), "rough deterministic size");
        eq(rough.get(3)[0], again.get(3)[0], "rough deterministic (no shimmer)");
        eq(rough.get(3)[1], again.get(3)[1], "rough deterministic y");

        List<float[]> exact = Model.roughPoints(line, false, 42L, 0f);
        eq(2, exact.size(), "amp 0 returns exact copy");
        eq(340f, exact.get(1)[0], "exact copy endpoint");

        El rect = new El(Type.RECT, 0, 0, 200, 100);
        check(Model.roughAmp(rect) > 0, "roughAmp positive by default");
        rect.roughness = 0;
        eq(0f, Model.roughAmp(rect), "roughness 0 -> exact stroke");
        rect.roughness = 2;
        El rect1 = new El(Type.RECT, 0, 0, 200, 100);
        eq(Model.roughAmp(rect1) * 2, Model.roughAmp(rect), "roughAmp scales with roughness");
        check(Model.jitter(7L, 3) >= -1 && Model.jitter(7L, 3) <= 1, "jitter in [-1,1]");
        eq(Model.jitter(7L, 3), Model.jitter(7L, 3), "jitter stable");
    }

    private static void generatorBindings() {
        List<El> els = Model.textToDiagram("A -> B", 0, 0);
        El arrow = els.get(2);
        eq(els.get(0).id, arrow.startBindingId, "textToDiagram arrow bound at start");
        eq(els.get(1).id, arrow.endBindingId, "textToDiagram arrow bound at end");
        // Moving box B keeps the arrow glued to it.
        els.get(1).move(0, 100);
        Model.updateBindings(els);
        check(arrow.points.get(1)[1] > 32, "diagram arrow follows moved box");

        List<El> m = Model.mermaid("A[Start] --> B\nB --> C[End]", 0, 0);
        eq("Start", m.get(0).text, "mermaid label survives bare mention");
        check(!m.get(3).startBindingId.isEmpty(), "mermaid arrow bound");

        List<El> drawn = Model.parseDraw("triangle 0 0 80 60 \"T\"\nsticky 0 0 90 90 \"note\"");
        eq(Type.TRIANGLE, drawn.get(0).type, "parseDraw triangle");
        eq(Type.STICKY, drawn.get(1).type, "parseDraw sticky");
    }

    // ---- helpers ----------------------------------------------------------

    private static void check(boolean condition, String label) {
        checks++;
        if (!condition) {
            throw new AssertionError("FAILED: " + label);
        }
    }

    private static void eq(Object expected, Object actual, String label) {
        checks++;
        if (expected == null ? actual != null : !expected.equals(actual)) {
            throw new AssertionError("FAILED: " + label + " expected=<" + expected + "> actual=<" + actual + ">");
        }
    }

    private static void eq(int expected, int actual, String label) {
        checks++;
        if (expected != actual) {
            throw new AssertionError("FAILED: " + label + " expected=<" + expected + "> actual=<" + actual + ">");
        }
    }

    private static void eq(float expected, float actual, String label) {
        checks++;
        if (Math.abs(expected - actual) > 0.001f) {
            throw new AssertionError("FAILED: " + label + " expected=<" + expected + "> actual=<" + actual + ">");
        }
    }
}
