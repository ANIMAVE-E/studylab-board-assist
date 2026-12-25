import in.neotech.studylab.board.nativeapp.ProviderRouter;
import in.neotech.studylab.board.nativeapp.ProviderRouter.Effort;
import in.neotech.studylab.board.nativeapp.ProviderRouter.RoutingResult;
import in.neotech.studylab.board.nativeapp.Route;

/**
 * Plain-main test harness (no JUnit/Android): run with
 *   javac --release 17 -d <out> Route.java ProviderRouter.java ProviderRouterTest.java
 *   java -cp <out> ProviderRouterTest
 * Exits non-zero (AssertionError) on the first failed check.
 */
public final class ProviderRouterTest {

    private static int checks = 0;

    public static void main(String[] args) {
        metaDirect();
        metaCloudflare();
        auto();
        gemini();
        claude();
        openai();
        noSilentFallback();
        effortMapping();
        invalidInputs();
        routeHelpers();
        settingsValidation();
        requestBodies();
        sseParsing();
        chatStore();
        liveLogAndQueue();
        System.out.println("ProviderRouterTest: ALL " + checks + " checks passed");
    }

    private static void metaDirect() {
        RoutingResult r = ProviderRouter.route(Route.META_DIRECT, "muse-spark-1.3", true);
        check(r.ok(), "META_DIRECT with key ok");
        eq(Route.META_DIRECT, r.effectiveRoute(), "META_DIRECT effective");
        eq("https://api.meta.ai/v1/responses", r.endpoint(), "META_DIRECT endpoint");
        eq("Authorization", r.authHeaderName(), "META_DIRECT auth header");
        eq("Bearer", r.authScheme(), "META_DIRECT auth scheme");
        check(r.requiresKey(), "META_DIRECT requires key");
        check(r.error() == null, "META_DIRECT no error");
        eq(Effort.LOW, r.effort(), "default effort low");
    }

    private static void metaCloudflare() {
        for (boolean hasKey : new boolean[]{false, true}) {
            RoutingResult r = ProviderRouter.route(Route.META_CLOUDFLARE, "muse-spark-1.3", hasKey);
            check(r.ok(), "META_CLOUDFLARE ok hasKey=" + hasKey);
            eq(Route.META_CLOUDFLARE, r.effectiveRoute(), "META_CLOUDFLARE effective");
            eq("https://studylab-board-assist1.rdsubham27.workers.dev/api/meta",
                    r.endpoint(), "META_CLOUDFLARE endpoint");
            check(r.authHeaderName() == null, "META_CLOUDFLARE sends no key header");
            check(r.authScheme() == null, "META_CLOUDFLARE no auth scheme");
            check(!r.requiresKey(), "META_CLOUDFLARE does not require key");
        }
    }

    private static void auto() {
        RoutingResult withKey = ProviderRouter.route(Route.AUTO, "muse-spark-1.3", true);
        check(withKey.ok(), "AUTO with Meta key ok");
        eq(Route.AUTO, withKey.requestedRoute(), "AUTO requested kept");
        eq(Route.META_DIRECT, withKey.effectiveRoute(), "AUTO+key -> META_DIRECT");
        eq("https://api.meta.ai/v1/responses", withKey.endpoint(), "AUTO+key endpoint");

        RoutingResult noKey = ProviderRouter.route(Route.AUTO, "muse-spark-1.3", false);
        check(noKey.ok(), "AUTO without key ok");
        eq(Route.META_CLOUDFLARE, noKey.effectiveRoute(), "AUTO no key -> META_CLOUDFLARE");
        eq("https://studylab-board-assist1.rdsubham27.workers.dev/api/meta",
                noKey.endpoint(), "AUTO no key endpoint");
        check(noKey.authHeaderName() == null, "AUTO no key sends no key header");
    }

    private static void gemini() {
        RoutingResult r = ProviderRouter.route(Route.GEMINI, "gemini-2.5-flash", true);
        check(r.ok(), "GEMINI with key ok");
        eq("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
                r.endpoint(), "GEMINI endpoint embeds model");
        eq("x-goog-api-key", r.authHeaderName(), "GEMINI auth header");
        check(r.authScheme() == null, "GEMINI raw key, no Bearer");

        RoutingResult encoded = ProviderRouter.route(Route.GEMINI, "models/gemini x", true);
        eq("https://generativelanguage.googleapis.com/v1beta/models/models%2Fgemini%20x:generateContent",
                encoded.endpoint(), "GEMINI model percent-encoded");
    }

    private static void claude() {
        RoutingResult r = ProviderRouter.route(Route.CLAUDE, "claude-sonnet-4-5", true);
        check(r.ok(), "CLAUDE with key ok");
        eq("https://api.anthropic.com/v1/messages", r.endpoint(), "CLAUDE endpoint");
        eq("x-api-key", r.authHeaderName(), "CLAUDE auth header");
        check(r.authScheme() == null, "CLAUDE raw key, no Bearer");
        eq("2023-06-01", r.extraHeaders().get("anthropic-version"), "CLAUDE version header");
        check(!r.extraHeaders().containsKey("anthropic-dangerous-direct-browser-access"),
                "CLAUDE native sends no browser-access header");
    }

    private static void openai() {
        RoutingResult r = ProviderRouter.route(Route.OPENAI, "gpt-5", true);
        check(r.ok(), "OPENAI with key ok");
        eq("https://api.openai.com/v1/responses", r.endpoint(), "OPENAI endpoint");
        eq("Authorization", r.authHeaderName(), "OPENAI auth header");
        eq("Bearer", r.authScheme(), "OPENAI auth scheme");
    }

    /** Explicit keyed route + no key = error, never another endpoint. */
    private static void noSilentFallback() {
        for (Route route : new Route[]{Route.META_DIRECT, Route.GEMINI, Route.CLAUDE, Route.OPENAI}) {
            RoutingResult r = ProviderRouter.route(route, "some-model", false);
            check(!r.ok(), route + " without key is an error");
            eq("Add API key in Model settings", r.error(), route + " error text");
            check(r.endpoint() == null, route + " no fallback endpoint");
            check(r.effectiveRoute() == null, route + " no fallback route");
            check(r.authHeaderName() == null, route + " no auth header on error");
            check(!r.requiresKey(), route + " error does not require key");
        }
        // The exact trap: META_DIRECT without a key must NOT become Cloudflare.
        RoutingResult meta = ProviderRouter.route(Route.META_DIRECT, "muse-spark-1.3", false);
        check(meta.effectiveRoute() != Route.META_CLOUDFLARE,
                "META_DIRECT no key does not fall back to Cloudflare");
        check(!ProviderRouter.META_CLOUDFLARE_ENDPOINT.equals(meta.endpoint()),
                "META_DIRECT no key endpoint is not the Worker");
    }

    private static void effortMapping() {
        // Meta (direct + Cloudflare): pass-through incl. max.
        for (Route route : new Route[]{Route.META_DIRECT, Route.META_CLOUDFLARE}) {
            for (Effort e : Effort.values()) {
                RoutingResult r = ProviderRouter.route(route, "m", true, e);
                eq(e.wireName(), r.effortMapping().wireValue(), route + " effort " + e);
                eq(-1, r.effortMapping().budgetTokens(), route + " no budget " + e);
            }
        }
        // OpenAI: max capped to high, rest pass through.
        eq("low", ProviderRouter.route(Route.OPENAI, "m", true, Effort.LOW).effortMapping().wireValue(), "OPENAI low");
        eq("medium", ProviderRouter.route(Route.OPENAI, "m", true, Effort.MEDIUM).effortMapping().wireValue(), "OPENAI medium");
        eq("high", ProviderRouter.route(Route.OPENAI, "m", true, Effort.HIGH).effortMapping().wireValue(), "OPENAI high");
        eq("high", ProviderRouter.route(Route.OPENAI, "m", true, Effort.MAX).effortMapping().wireValue(), "OPENAI max->high");

        // Claude thinking budgets; low = disabled (0).
        eq(0, ProviderRouter.route(Route.CLAUDE, "m", true, Effort.LOW).effortMapping().budgetTokens(), "CLAUDE low budget");
        eq("disabled", ProviderRouter.route(Route.CLAUDE, "m", true, Effort.LOW).effortMapping().wireValue(), "CLAUDE low disabled");
        eq(2048, ProviderRouter.route(Route.CLAUDE, "m", true, Effort.MEDIUM).effortMapping().budgetTokens(), "CLAUDE medium budget");
        eq(6144, ProviderRouter.route(Route.CLAUDE, "m", true, Effort.HIGH).effortMapping().budgetTokens(), "CLAUDE high budget");
        eq(12288, ProviderRouter.route(Route.CLAUDE, "m", true, Effort.MAX).effortMapping().budgetTokens(), "CLAUDE max budget");
        eq("enabled", ProviderRouter.route(Route.CLAUDE, "m", true, Effort.MAX).effortMapping().wireValue(), "CLAUDE max enabled");

        // Gemini thinking budgets, no wire string.
        eq(1024, ProviderRouter.route(Route.GEMINI, "m", true, Effort.LOW).effortMapping().budgetTokens(), "GEMINI low budget");
        eq(4096, ProviderRouter.route(Route.GEMINI, "m", true, Effort.MEDIUM).effortMapping().budgetTokens(), "GEMINI medium budget");
        eq(8192, ProviderRouter.route(Route.GEMINI, "m", true, Effort.HIGH).effortMapping().budgetTokens(), "GEMINI high budget");
        eq(16384, ProviderRouter.route(Route.GEMINI, "m", true, Effort.MAX).effortMapping().budgetTokens(), "GEMINI max budget");
        check(ProviderRouter.route(Route.GEMINI, "m", true, Effort.MAX).effortMapping().wireValue() == null,
                "GEMINI no wire effort");

        // String effort overload parses case-insensitively.
        RoutingResult parsed = ProviderRouter.route(Route.META_DIRECT, "m", true, "MAX");
        check(parsed.ok() && parsed.effort() == Effort.MAX, "string effort MAX parsed");
    }

    private static void invalidInputs() {
        check(!ProviderRouter.route(null, "m", true).ok(), "null route error");
        check(!ProviderRouter.route(Route.GEMINI, null, true).ok(), "null model error");
        check(!ProviderRouter.route(Route.GEMINI, "   ", true).ok(), "blank model error");
        check(!ProviderRouter.route(Route.META_CLOUDFLARE, "", false).ok(), "blank model error even keyless");
        check(!ProviderRouter.route(Route.OPENAI, "m", true, (Effort) null).ok(), "null effort error");

        RoutingResult badEffort = ProviderRouter.route(Route.OPENAI, "m", true, "turbo");
        check(!badEffort.ok(), "unknown effort error, no silent downgrade");
        check(badEffort.endpoint() == null, "unknown effort no endpoint");

        // Model is trimmed, not silently replaced.
        eq("gpt-5", ProviderRouter.route(Route.OPENAI, "  gpt-5  ", true).model(), "model trimmed");
    }


    // ------------------------------------------------ Phase 3-4 (mock, no live credits)

    private static ProviderRouter.Settings fullSettings() {
        ProviderRouter.Settings s = new ProviderRouter.Settings();
        s.temperature = 0.7; s.topP = 0.95; s.maxTokens = 1234;
        s.streaming = true; s.webSearch = true;
        s.responseFormat = "json_schema";
        s.jsonSchema = "{\"type\":\"object\",\"properties\":{\"a\":{\"type\":\"string\"}}}";
        s.toolsJson = "[{\"type\":\"function\",\"name\":\"lookup\"}]";
        s.examplesJson = "[{\"role\":\"user\",\"content\":\"ex q\"},{\"role\":\"assistant\",\"content\":\"ex a\"}]";
        return s;
    }

    private static java.util.List<ProviderRouter.Msg> history() {
        return java.util.List.of(
                new ProviderRouter.Msg("user", "hi"),
                new ProviderRouter.Msg("assistant", "hello"),
                new ProviderRouter.Msg("user", "again"));
    }

    private static void routeHelpers() {
        eq(Route.META_DIRECT, Route.parse(" meta_direct "), "route parse");
        check(Route.parse("nope") == null, "route parse unknown null");
        check(Route.parse(null) == null, "route parse null");
        eq("meta", Route.AUTO.keyProvider(), "AUTO key provider meta");
        check(Route.META_CLOUDFLARE.keyProvider() == null, "cloudflare sends no user key");
        check(Route.GEMINI.requiresUserKey() && !Route.AUTO.requiresUserKey()
                && !Route.META_CLOUDFLARE.requiresUserKey(), "requiresUserKey");
        eq("Meta via Cloudflare", Route.META_CLOUDFLARE.label(), "route label");
    }

    private static void settingsValidation() {
        ProviderRouter.Settings s = fullSettings();
        check(s.validate() == null, "full settings valid");
        ProviderRouter.Settings round = ProviderRouter.Settings.fromJson(s.toJson());
        eq(0.7, round.temperature, "settings temp roundtrip");
        eq(0.95, round.topP, "settings topP roundtrip");
        eq(1234, round.maxTokens, "settings maxTokens roundtrip");
        check(round.streaming && round.webSearch, "settings toggles roundtrip");
        eq("json_schema", round.responseFormat, "settings format roundtrip");
        eq(s.toolsJson, round.toolsJson, "settings tools roundtrip");
        ProviderRouter.Settings d = new ProviderRouter.Settings();
        check(d.streaming && !d.webSearch && d.temperature == null
                && d.maxTokens == 0 && "text".equals(d.responseFormat), "settings defaults");
        check(ProviderRouter.Settings.fromJson("garbage").validate() == null,
                "corrupt settings json -> defaults");
        ProviderRouter.Settings bad = new ProviderRouter.Settings();
        bad.temperature = 3.0;
        check(bad.validate() != null, "temperature range validated");
        bad.temperature = null; bad.topP = 0.0;
        check(bad.validate() != null, "topP range validated");
        bad.topP = null; bad.responseFormat = "json_schema";
        check(bad.validate() != null, "json_schema needs schema");
        bad.jsonSchema = "not json";
        check(bad.validate() != null, "json_schema schema must be JSON");
        bad.responseFormat = "text"; bad.toolsJson = "{oops";
        check(bad.validate() != null, "tools must be JSON array");
        bad.toolsJson = ""; bad.examplesJson = "42";
        check(bad.validate() != null, "examples must be JSON array");
    }

    private static void requestBodies() {
        ProviderRouter.Settings s = fullSettings();
        // Responses (Meta Direct): settings + examples + history + tools + format
        String meta = ProviderRouter.buildBody(
                ProviderRouter.route(Route.META_DIRECT, "muse-spark-1.3", true, Effort.HIGH),
                "SYS", history(), s);
        check(meta.contains("\"temperature\":0.7"), "meta body temperature");
        check(meta.contains("\"top_p\":0.95"), "meta body top_p");
        check(meta.contains("\"max_output_tokens\":1234"), "meta body max tokens");
        check(meta.contains("\"stream\":true"), "meta body streaming");
        check(meta.contains("\"effort\":\"high\""), "meta body effort");
        check(meta.contains("ex q") && meta.contains("again"), "meta body examples+history");
        check(meta.contains("\"web_search\""), "meta body web search tool");
        check(meta.contains("\"lookup\""), "meta body custom tool");
        check(meta.contains("\"json_schema\""), "meta body response format");
        // Cloudflare: same Responses shape, keyless route still builds
        String cf = ProviderRouter.buildBody(
                ProviderRouter.route(Route.META_CLOUDFLARE, "muse-spark-1.3", false),
                "SYS", history(), new ProviderRouter.Settings());
        check(cf.contains("\"max_output_tokens\":2500"), "cloudflare default max tokens low");
        check(!cf.contains("temperature"), "unset temperature omitted, not invented");
        check(!cf.contains("\"tools\""), "no tools when web/tools off");
        // OpenAI max effort capped in body
        String oa = ProviderRouter.buildBody(
                ProviderRouter.route(Route.OPENAI, "gpt-5", true, Effort.MAX),
                "SYS", history(), new ProviderRouter.Settings());
        check(oa.contains("\"effort\":\"high\""), "openai body max->high");
        // Gemini: systemInstruction, model role, thinking budget, google_search, schema
        RoutingResult gr = ProviderRouter.route(Route.GEMINI, "gemini-2.5-flash", true, Effort.MEDIUM);
        String gem = ProviderRouter.buildBody(gr, "SYS", history(), s);
        check(gem.contains("systemInstruction"), "gemini system instruction");
        check(gem.contains("\"role\":\"model\""), "gemini assistant->model role");
        check(gem.contains("\"thinkingBudget\":4096"), "gemini thinking budget");
        check(gem.contains("\"maxOutputTokens\":1234"), "gemini max tokens");
        check(gem.contains("google_search"), "gemini web search tool");
        check(gem.contains("function_declarations"), "gemini custom tools");
        check(gem.contains("application/json") && gem.contains("responseSchema"),
                "gemini response format");
        eq("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse",
                ProviderRouter.endpointFor(gr, true), "gemini streaming endpoint");
        eq(gr.endpoint(), ProviderRouter.endpointFor(gr, false), "gemini non-stream endpoint");
        // Claude: thinking budget, web search tool, schema instruction
        ProviderRouter.Settings cs = fullSettings();
        cs.temperature = null; // thinking requires temp 1/unset
        cs.maxTokens = 9000;
        String cl = ProviderRouter.buildBody(
                ProviderRouter.route(Route.CLAUDE, "claude-sonnet-4-5", true, Effort.HIGH),
                "SYS", history(), cs);
        check(cl.contains("\"budget_tokens\":6144"), "claude thinking budget");
        check(cl.contains("\"max_tokens\":9000"), "claude max tokens");
        check(cl.contains("web_search_20250305"), "claude web search tool");
        check(cl.contains("JSON schema"), "claude schema instruction");
        check(cl.contains("\"stream\":true"), "claude streaming");
        // Claude conflicts are clear errors, never silent drops
        ProviderRouter.Settings conflict = fullSettings(); // temp 0.7 + thinking
        check(throwsIae(() -> ProviderRouter.buildBody(
                ProviderRouter.route(Route.CLAUDE, "m", true, Effort.HIGH),
                "SYS", history(), conflict)), "claude temp+thinking error");
        ProviderRouter.Settings small = new ProviderRouter.Settings();
        small.maxTokens = 100;
        check(throwsIae(() -> ProviderRouter.buildBody(
                ProviderRouter.route(Route.CLAUDE, "m", true, Effort.MAX),
                "SYS", history(), small)), "claude maxTokens<=budget error");
        // Error routing result builds nothing (no fallback body)
        check(throwsIae(() -> ProviderRouter.buildBody(
                ProviderRouter.route(Route.META_DIRECT, "m", false),
                "SYS", history(), s)), "no-key route builds no body");
        check(throwsIae(() -> ProviderRouter.buildBody(
                ProviderRouter.route(Route.OPENAI, "m", true),
                "SYS", java.util.List.of(), new ProviderRouter.Settings())), "empty history error");
        eq(16000, ProviderRouter.defaultMaxTokens(Effort.MAX), "default max tokens max");
        eq(2500, ProviderRouter.defaultMaxTokens(Effort.LOW), "default max tokens low");
    }

    private static boolean throwsIae(Runnable r) {
        try { r.run(); return false; }
        catch (IllegalArgumentException e) { return e.getMessage() != null; }
    }

    private static void sseParsing() {
        // Responses API (Meta/OpenAI)
        eq("Hel", ProviderRouter.parseSseLine(Route.META_DIRECT,
                "data: {\"type\":\"response.output_text.delta\",\"delta\":\"Hel\"}").text(),
                "responses delta");
        check(ProviderRouter.parseSseLine(Route.OPENAI,
                "data: {\"type\":\"response.completed\"}").done(), "responses completed");
        check(ProviderRouter.parseSseLine(Route.META_CLOUDFLARE, "data: [DONE]").done(),
                "sse DONE");
        check(ProviderRouter.parseSseLine(Route.META_DIRECT, "event: ping").text().isEmpty(),
                "event line ignored");
        check(ProviderRouter.parseSseLine(Route.META_DIRECT, ": keepalive").text().isEmpty(),
                "comment line ignored");
        eq("boom", ProviderRouter.parseSseLine(Route.META_DIRECT,
                "data: {\"error\":{\"message\":\"boom\"}}").error(), "responses error");
        // Claude Messages
        eq("lo", ProviderRouter.parseSseLine(Route.CLAUDE,
                "data: {\"type\":\"content_block_delta\",\"delta\":{\"type\":\"text_delta\",\"text\":\"lo\"}}").text(),
                "claude delta");
        check(ProviderRouter.parseSseLine(Route.CLAUDE,
                "data: {\"type\":\"message_stop\"}").done(), "claude stop");
        check(ProviderRouter.parseSseLine(Route.CLAUDE,
                "data: {\"type\":\"ping\"}").text().isEmpty(), "claude ping ignored");
        // Gemini streamGenerateContent
        ProviderRouter.Delta g = ProviderRouter.parseSseLine(Route.GEMINI,
                "data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"hi \"},{\"text\":\"there\"}]},\"finishReason\":\"STOP\"}]}");
        eq("hi there", g.text(), "gemini delta text");
        check(g.done(), "gemini finish done");
        eq("", ProviderRouter.parseSseLine(Route.GEMINI,
                "data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"think\",\"thought\":true}]}}]}").text(),
                "gemini thought parts skipped");
        check(ProviderRouter.parseSseLine(Route.GEMINI, "data: not-json").error() != null,
                "bad chunk is an error, not silence");
        // Non-streamed extraction per provider
        eq("abc", ProviderRouter.extractText("{\"output_text\":\"abc\"}"), "extract responses");
        eq("xy", ProviderRouter.extractText(
                "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"x\"},{\"text\":\"y\"}]}}]}"),
                "extract gemini");
        eq("zz", ProviderRouter.extractText(
                "{\"content\":[{\"type\":\"text\",\"text\":\"zz\"},{\"type\":\"tool_use\",\"text\":\"no\"}]}"),
                "extract claude text blocks only");
        eq("", ProviderRouter.extractText("garbage"), "extract garbage empty");
    }

    private static void chatStore() {
        ProviderRouter.ChatStore store = new ProviderRouter.ChatStore();
        ProviderRouter.Chat a = store.create("a", 1000);
        store.addMessage("a", "user", "What is a linked list?", 1001);
        store.addMessage("a", "assistant", "Nodes...", 1002);
        eq("What is a linked list?", a.title, "chat auto-title");
        ProviderRouter.Chat b = store.create("b", 2000);
        b.route = "GEMINI"; b.model = "gemini-2.5-flash";
        store.addMessage("b", "user", "second chat", 2001);
        eq("b", store.activeId, "new chat active");
        eq(2, store.sorted().size(), "two chats");
        eq("b", store.sorted().get(0).id, "sorted by updated desc");
        check(store.rename("b", "Renamed"), "rename ok");
        check(!store.rename("b", "  "), "rename blank rejected");
        // Persistence roundtrip keeps chats separate
        ProviderRouter.ChatStore loaded = ProviderRouter.ChatStore.fromJson(store.toJson());
        eq(2, loaded.chats.size(), "roundtrip chat count");
        eq(2, loaded.get("a").messages.size(), "roundtrip chat a history");
        eq("GEMINI", loaded.get("b").route, "roundtrip chat b route");
        eq("Renamed", loaded.get("b").title, "roundtrip title");
        // Delete only that chat; tombstone survives roundtrip + import
        String exportedBeforeDelete = store.toJson();
        check(store.delete("a"), "delete a");
        check(store.get("a") == null && store.get("b") != null, "only a deleted");
        check(!store.delete("a"), "double delete false");
        ProviderRouter.ChatStore reloaded = ProviderRouter.ChatStore.fromJson(store.toJson());
        check(reloaded.get("a") == null, "deleted stays deleted after reload");
        eq(0, reloaded.importMerge(exportedBeforeDelete), "import cannot resurrect deleted");
        check(reloaded.get("a") == null, "tombstone blocks import");
        // Import adds genuinely new chats without overwriting existing
        ProviderRouter.ChatStore other = new ProviderRouter.ChatStore();
        other.create("c", 3000);
        other.addMessage("c", "user", "from import", 3001);
        eq(1, reloaded.importMerge(other.toJson()), "import adds new chat");
        eq("from import", reloaded.get("c").title, "imported chat intact");
        check(ProviderRouter.ChatStore.fromJson("garbage").chats.isEmpty(),
                "corrupt store -> empty");
        eq("New chat", ProviderRouter.titleFrom("  "), "title blank");
        check(ProviderRouter.titleFrom("x".repeat(100)).length() <= 43, "title truncated");
    }

    private static void liveLogAndQueue() {
        ProviderRouter.LiveLog log = new ProviderRouter.LiveLog();
        log.add(1000, "send", "Meta Direct / muse-spark-1.3");
        log.add(1001, "error", "Authorization: Bearer abcdefghijklmnop failed");
        log.add(1002, "error", "key sk-1234567890abcdef rejected");
        String exported = log.exportText();
        check(!exported.contains("abcdefghijklmnop"), "log redacts bearer");
        check(!exported.contains("sk-1234567890abcdef"), "log redacts sk key");
        check(exported.contains("[redacted]"), "log redaction marker");
        ProviderRouter.LiveLog loaded = ProviderRouter.LiveLog.fromJson(log.toJson());
        eq(3, loaded.size(), "log roundtrip");
        for (int i = 0; i < 900; i++) log.add(2000 + i, "info", "line " + i);
        eq(ProviderRouter.LiveLog.CAP, log.size(), "log capped at 800");
        log.clear();
        eq(0, log.size(), "log clear");
        eq("x [redacted] y", ProviderRouter.redact("x AIzaSyA1234567890 y"),
                "redact google key");

        ProviderRouter.SendQueue q = new ProviderRouter.SendQueue();
        check(q.enqueue("first") && q.enqueue("second"), "queue enqueue");
        check(!q.enqueue("  "), "queue blank rejected");
        eq("first", q.peek(), "queue peek");
        check(q.edit(1, "second edited"), "queue edit");
        eq("first", q.poll(), "queue poll fifo");
        eq("second edited", q.poll(), "queue edited item");
        check(q.poll() == null, "queue empty poll null");
        q.enqueue("a"); q.enqueue("b");
        check(q.cancel(0), "queue cancel");
        eq("b", q.peek(), "queue after cancel");
        check(ProviderRouter.estimateTokens("12345678") == 2, "token estimate");
        check(ProviderRouter.contextPercent(history(), 128000) >= 0, "context percent");
    }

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
}
