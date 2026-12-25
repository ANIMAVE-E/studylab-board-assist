package in.neotech.studylab.board.nativeapp;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Map;

/**
 * Pure-Java provider routing: decides the endpoint and auth header for a
 * chosen {@link Route}, model and key presence. No Android imports, no
 * network calls, no key material — {@code hasKey} is a boolean only, so
 * a secret never enters this module.
 *
 * <p>STRICT, no silent fallback: an explicit route that cannot be served
 * as named (e.g. {@link Route#META_DIRECT} without a saved key) returns
 * an error result instead of rerouting to another provider. Only
 * {@link Route#AUTO} resolves to another route, by definition: Meta
 * direct when a Meta key is saved, otherwise Meta via Cloudflare.
 *
 * <p>Endpoints/auth/effort mappings mirror
 * {@code studylab-android/www/direct-provider.js} ({@code buildRequest}).
 * The one deliberate difference: Claude's
 * {@code anthropic-dangerous-direct-browser-access} header is a
 * browser-CORS opt-in and is not sent from native code.
 */
public final class ProviderRouter {

    public static final String META_DIRECT_ENDPOINT = "https://api.meta.ai/v1/responses";
    public static final String META_CLOUDFLARE_ENDPOINT =
            "https://studylab-board-assist1.rdsubham27.workers.dev/api/meta";
    public static final String GEMINI_ENDPOINT_PREFIX =
            "https://generativelanguage.googleapis.com/v1beta/models/";
    public static final String GEMINI_ENDPOINT_SUFFIX = ":generateContent";
    public static final String CLAUDE_ENDPOINT = "https://api.anthropic.com/v1/messages";
    public static final String OPENAI_ENDPOINT = "https://api.openai.com/v1/responses";

    /** Exact user-facing error when an explicit keyed route has no key. */
    public static final String ERROR_ADD_API_KEY = "Add API key in Model settings";

    private ProviderRouter() {
    }

    /** Reasoning effort as picked in the UI. */
    public enum Effort {
        LOW, MEDIUM, HIGH, MAX;

        /** Wire name used by Meta/OpenAI-style {@code reasoning.effort}. */
        public String wireName() {
            return name().toLowerCase(Locale.ROOT);
        }

        /** Parses {@code low|medium|high|max} (case-insensitive); null if invalid. */
        public static Effort parse(String value) {
            if (value == null) {
                return null;
            }
            switch (value.trim().toLowerCase(Locale.ROOT)) {
                case "low":
                    return LOW;
                case "medium":
                    return MEDIUM;
                case "high":
                    return HIGH;
                case "max":
                    return MAX;
                default:
                    return null;
            }
        }
    }

    /**
     * How an {@link Effort} is expressed to the effective provider.
     *
     * @param wireValue    value for a string effort field
     *                     ({@code reasoning.effort} for Meta/OpenAI;
     *                     {@code "enabled"}/{@code "disabled"} for Claude
     *                     thinking; {@code null} for Gemini, which takes
     *                     only a numeric budget)
     * @param budgetTokens thinking-token budget for Claude/Gemini,
     *                     or {@code -1} when the provider takes no budget
     *                     (Meta/OpenAI). Claude {@code LOW} maps to 0 =
     *                     thinking disabled, matching direct-provider.js.
     */
    public record EffortMapping(String wireValue, int budgetTokens) {
    }

    /**
     * Routing decision. On error {@code ok} is false, {@code error} holds
     * the user-facing message and {@code endpoint}/{@code effectiveRoute}
     * are null — there is no fallback endpoint to accidentally use.
     *
     * @param authHeaderName header to put the key in, or null when no key
     *                       is sent (Meta via Cloudflare)
     * @param authScheme     prefix for the header value ("Bearer"), or
     *                       null when the raw key is the value
     * @param extraHeaders   additional fixed headers (e.g. Claude's
     *                       {@code anthropic-version}); never contains a key
     */
    public record RoutingResult(
            boolean ok,
            Route requestedRoute,
            Route effectiveRoute,
            String endpoint,
            String authHeaderName,
            String authScheme,
            Map<String, String> extraHeaders,
            String model,
            Effort effort,
            EffortMapping effortMapping,
            String error) {

        static RoutingResult success(Route requested, Route effective, String endpoint,
                                     String authHeaderName, String authScheme,
                                     Map<String, String> extraHeaders,
                                     String model, Effort effort) {
            return new RoutingResult(true, requested, effective, endpoint,
                    authHeaderName, authScheme, Map.copyOf(extraHeaders),
                    model, effort, ProviderRouter.effortMapping(effective, effort), null);
        }

        static RoutingResult failure(Route requested, String model, Effort effort, String error) {
            return new RoutingResult(false, requested, null, null, null, null,
                    Map.of(), model, effort, null, error);
        }

        /** True when the caller must attach the user's saved key. */
        public boolean requiresKey() {
            return ok && authHeaderName != null;
        }
    }

    /** Routes with the default effort ({@link Effort#LOW}). */
    public static RoutingResult route(Route route, String model, boolean hasKey) {
        return route(route, model, hasKey, Effort.LOW);
    }

    /**
     * Routes with a string effort ({@code low|medium|high|max}). An
     * unrecognised effort is an error, never a silent downgrade.
     */
    public static RoutingResult route(Route route, String model, boolean hasKey, String effort) {
        Effort parsed = Effort.parse(effort);
        if (parsed == null) {
            return RoutingResult.failure(route, trimToNull(model), null,
                    "Unknown effort: " + effort);
        }
        return route(route, model, hasKey, parsed);
    }

    /**
     * Decides endpoint + auth for {@code route}.
     *
     * @param hasKey whether the user has saved a key for this route's
     *               provider (for {@link Route#AUTO}: a Meta key)
     */
    public static RoutingResult route(Route route, String model, boolean hasKey, Effort effort) {
        String cleanModel = trimToNull(model);
        if (route == null) {
            return RoutingResult.failure(null, cleanModel, effort, "No provider route selected");
        }
        if (effort == null) {
            return RoutingResult.failure(route, cleanModel, null, "No effort selected");
        }
        if (cleanModel == null) {
            return RoutingResult.failure(route, null, effort, "Select a model in Model settings");
        }
        // No silent fallback/reroute: a known-family model picked on the
        // wrong route is an explicit error naming both, never a quiet
        // send to another provider (and never a Meta fallback). Unknown
        // model ids stay allowed (custom/future models on their route).
        String family = modelFamily(cleanModel);
        if (family != null && !familyMatchesRoute(family, route)) {
            return RoutingResult.failure(route, cleanModel, effort,
                    "Model " + cleanModel + " is a " + family + " model but the picked route is "
                            + route.label() + " — pick the matching route/model in Model settings. "
                            + "Nothing was sent to another provider.");
        }

        switch (route) {
            case AUTO:
                // AUTO's definition, not a fallback: user's Meta key if
                // saved, otherwise the Cloudflare Worker (server key).
                return hasKey
                        ? metaDirect(route, cleanModel, effort)
                        : metaCloudflare(route, cleanModel, effort);
            case META_DIRECT:
                if (!hasKey) {
                    return RoutingResult.failure(route, cleanModel, effort, ERROR_ADD_API_KEY);
                }
                return metaDirect(route, cleanModel, effort);
            case META_CLOUDFLARE:
                // Always the Worker, never sends a user key — even if one
                // is saved, this explicit choice stays keyless.
                return metaCloudflare(route, cleanModel, effort);
            case GEMINI:
                if (!hasKey) {
                    return RoutingResult.failure(route, cleanModel, effort, ERROR_ADD_API_KEY);
                }
                return RoutingResult.success(route, Route.GEMINI,
                        GEMINI_ENDPOINT_PREFIX + percentEncode(cleanModel) + GEMINI_ENDPOINT_SUFFIX,
                        "x-goog-api-key", null, Map.of(), cleanModel, effort);
            case CLAUDE:
                if (!hasKey) {
                    return RoutingResult.failure(route, cleanModel, effort, ERROR_ADD_API_KEY);
                }
                return RoutingResult.success(route, Route.CLAUDE, CLAUDE_ENDPOINT,
                        "x-api-key", null,
                        Map.of("anthropic-version", "2023-06-01"),
                        cleanModel, effort);
            case OPENAI:
                if (!hasKey) {
                    return RoutingResult.failure(route, cleanModel, effort, ERROR_ADD_API_KEY);
                }
                return RoutingResult.success(route, Route.OPENAI, OPENAI_ENDPOINT,
                        "Authorization", "Bearer", Map.of(), cleanModel, effort);
            default:
                // Unreachable for the current enum; fail closed rather
                // than guessing an endpoint if a route is ever added.
                return RoutingResult.failure(route, cleanModel, effort,
                        "Unsupported route: " + route);
        }
    }

    private static RoutingResult metaDirect(Route requested, String model, Effort effort) {
        return RoutingResult.success(requested, Route.META_DIRECT, META_DIRECT_ENDPOINT,
                "Authorization", "Bearer", Map.of(), model, effort);
    }

    private static RoutingResult metaCloudflare(Route requested, String model, Effort effort) {
        return RoutingResult.success(requested, Route.META_CLOUDFLARE, META_CLOUDFLARE_ENDPOINT,
                null, null, Map.of(), model, effort);
    }

    /** Per-provider effort mapping, mirroring direct-provider.js. */
    public static EffortMapping effortMapping(Route effectiveRoute, Effort effort) {
        if (effectiveRoute == null || effort == null) {
            return null;
        }
        switch (effectiveRoute) {
            case META_DIRECT:
            case META_CLOUDFLARE:
                // reasoning.effort passed through, max included.
                return new EffortMapping(effort.wireName(), -1);
            case OPENAI:
                // OpenAI has no "max": direct-provider.js caps it at high.
                return new EffortMapping(effort == Effort.MAX ? "high" : effort.wireName(), -1);
            case CLAUDE: {
                int budget;
                switch (effort) {
                    case LOW: budget = 0; break;
                    case MEDIUM: budget = 2048; break;
                    case HIGH: budget = 6144; break;
                    case MAX: budget = 12288; break;
                    default: budget = 0; break;
                }
                return new EffortMapping(budget > 0 ? "enabled" : "disabled", budget);
            }
            case GEMINI: {
                int budget;
                switch (effort) {
                    case LOW: budget = 1024; break;
                    case MEDIUM: budget = 4096; break;
                    case HIGH: budget = 8192; break;
                    case MAX: budget = 16384; break;
                    default: budget = 1024; break;
                }
                return new EffortMapping(null, budget);
            }
            case AUTO:
            default:
                // AUTO must be resolved by route() before mapping.
                return null;
        }
    }

    /**
     * Known model family for an id ({@code Meta|Gemini|Claude|OpenAI}),
     * or null for unknown/custom ids. Used only to refuse a known model
     * on a mismatched route instead of silently rerouting it.
     */
    public static String modelFamily(String model) {
        if (model == null) return null;
        String m = model.trim().toLowerCase(Locale.ROOT);
        if (m.startsWith("models/")) m = m.substring("models/".length());
        if (m.startsWith("muse-") || m.startsWith("muse_")) return "Meta";
        if (m.startsWith("gemini-") || m.startsWith("gemini_")) return "Gemini";
        if (m.startsWith("claude-") || m.startsWith("claude_")) return "Claude";
        if (m.startsWith("gpt-") || m.startsWith("gpt_") || m.startsWith("chatgpt")
                || m.matches("o[134](-.*)?")) return "OpenAI";
        return null;
    }

    private static boolean familyMatchesRoute(String family, Route route) {
        switch (family) {
            case "Meta":
                return route == Route.AUTO || route == Route.META_DIRECT
                        || route == Route.META_CLOUDFLARE;
            case "Gemini": return route == Route.GEMINI;
            case "Claude": return route == Route.CLAUDE;
            case "OpenAI": return route == Route.OPENAI;
            default: return true;
        }
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    /** Percent-encodes a model id for a URL path segment (encodeURIComponent-like). */
    private static String percentEncode(String value) {
        StringBuilder out = new StringBuilder(value.length());
        for (byte b : value.getBytes(StandardCharsets.UTF_8)) {
            int c = b & 0xFF;
            boolean unreserved = (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')
                    || (c >= '0' && c <= '9')
                    || c == '-' || c == '_' || c == '.' || c == '~';
            if (unreserved) {
                out.append((char) c);
            } else {
                out.append('%');
                out.append(Character.toUpperCase(Character.forDigit(c >> 4, 16)));
                out.append(Character.toUpperCase(Character.forDigit(c & 0xF, 16)));
            }
        }
        return out.toString();
    }

    // ==================================================================
    // Phase 3-4: model settings, request bodies, SSE parsing, chats,
    // live log, send queue. Pure Java (+ org.json): no Android, no
    // network, no key material. Mock-tested in ProviderRouterTest.
    // ==================================================================

    /**
     * One chat turn. Roles: {@code user}, {@code assistant},
     * {@code system}, {@code developer} (examples may use the last two;
     * each provider body maps them to that provider's system channel
     * instead of silently coercing them to user turns).
     */
    public record Msg(String role, String text) {
        public Msg {
            if ("assistant".equals(role) || "model".equals(role)) role = "assistant";
            else if ("system".equals(role)) role = "system";
            else if ("developer".equals(role)) role = "developer";
            else role = "user";
            text = text == null ? "" : text;
        }

        public boolean isSystemLike() {
            return "system".equals(role) || "developer".equals(role);
        }
    }

    /**
     * Model settings (Meta playground parity): temperature, top P, max
     * tokens, streaming, web search, response format (+ JSON schema),
     * custom tools JSON and example messages JSON. Null/0/empty means
     * "provider default" and the field is omitted from the request —
     * never replaced with an invented value.
     */
    public static final class Settings {
        public Double temperature;      // null = default
        public Double topP;             // null = default
        public int maxTokens;           // 0 = effort-based default
        public boolean streaming = true;
        public boolean webSearch = true;
        public String responseFormat = "text"; // text | json_object | json_schema
        public String jsonSchema = "";
        public String toolsJson = "";   // JSON array of tool objects
        public String examplesJson = ""; // JSON array of {role,content}

        public Settings copy() {
            Settings s = new Settings();
            s.temperature = temperature; s.topP = topP; s.maxTokens = maxTokens;
            s.streaming = streaming; s.webSearch = webSearch;
            s.responseFormat = responseFormat; s.jsonSchema = jsonSchema;
            s.toolsJson = toolsJson; s.examplesJson = examplesJson;
            return s;
        }

        /** User-facing validation error, or null when usable as-is. */
        public String validate() {
            if (temperature != null && (temperature < 0 || temperature > 2))
                return "Temperature must be between 0 and 2";
            if (topP != null && (topP <= 0 || topP > 1))
                return "Top P must be above 0 and at most 1";
            if (maxTokens < 0 || maxTokens > 200000)
                return "Max tokens must be 0 (auto) or 1-200000";
            String f = responseFormat == null ? "text" : responseFormat;
            if (!f.equals("text") && !f.equals("json_object") && !f.equals("json_schema"))
                return "Unknown response format: " + responseFormat;
            if (f.equals("json_schema")) {
                if (jsonSchema == null || jsonSchema.trim().isEmpty())
                    return "JSON schema response format needs a schema";
                if (jsonSchema.length() > 8000)
                    return "JSON schema is too long (max 8000 characters)";
                try { new org.json.JSONObject(jsonSchema); }
                catch (Exception e) { return "JSON schema is not valid JSON object"; }
            }
            if (toolsJson != null && !toolsJson.trim().isEmpty()) {
                try {
                    org.json.JSONArray tools = new org.json.JSONArray(toolsJson);
                    if (tools.length() > 8) return "At most 8 custom tools";
                    for (int i = 0; i < tools.length(); i++) {
                        org.json.JSONObject t = tools.optJSONObject(i);
                        if (t == null) return "Tool " + (i + 1) + " must be a JSON object";
                        String type = t.optString("type", "");
                        boolean providerTool = type.startsWith("web_search")
                                || t.has("google_search") || t.has("function_declarations")
                                || t.has("functionDeclarations");
                        org.json.JSONObject fn = t.optJSONObject("function");
                        String name = t.optString("name",
                                fn == null ? "" : fn.optString("name", ""));
                        if (!providerTool && name.trim().isEmpty())
                            return "Tool " + (i + 1) + " needs a name";
                        if (name.length() > 64) return "Tool name is too long (max 64 characters)";
                        String desc = t.optString("description",
                                fn == null ? "" : fn.optString("description", ""));
                        if (desc.length() > 500)
                            return "Tool description is too long (max 500 characters)";
                    }
                } catch (IllegalArgumentException e) { throw e; }
                catch (Exception e) { return "Tools must be a JSON array"; }
            }
            if (examplesJson != null && !examplesJson.trim().isEmpty()) {
                try {
                    org.json.JSONArray examples = new org.json.JSONArray(examplesJson);
                    if (examples.length() > 8) return "At most 8 example messages";
                    for (int i = 0; i < examples.length(); i++) {
                        org.json.JSONObject e = examples.optJSONObject(i);
                        if (e == null) return "Example " + (i + 1) + " must be a JSON object";
                        String role = e.optString("role", "user");
                        if (!role.equals("user") && !role.equals("assistant")
                                && !role.equals("system") && !role.equals("developer")
                                && !role.equals("model"))
                            return "Example " + (i + 1) + " has unknown role: " + role;
                        String content = e.optString("content", e.optString("text", ""));
                        if (content.length() > 2000)
                            return "Example " + (i + 1) + " is too long (max 2000 characters)";
                    }
                } catch (Exception e) {
                    if (e.getMessage() != null && e.getMessage().startsWith("Example"))
                        return e.getMessage();
                    if (e.getMessage() != null && e.getMessage().startsWith("At most"))
                        return e.getMessage();
                    return "Examples must be a JSON array";
                }
            }
            return null;
        }

        /**
         * Validation including the Board toggle: Board On uses text
         * format (the draw DSL rides in plain text), exactly like the
         * website's disabled format select. Returns the user-facing
         * reason, or null when usable.
         */
        public String validate(boolean boardOn) {
            String invalid = validate();
            if (invalid != null) return invalid;
            String f = responseFormat == null ? "text" : responseFormat;
            if (boardOn && !f.equals("text"))
                return "Board On uses text format — switch Board Off for " + f + " replies";
            return null;
        }

        /** Copy with the format Board On can actually use (text). */
        public Settings forBoard(boolean boardOn) {
            Settings s = copy();
            if (boardOn) s.responseFormat = "text";
            return s;
        }

        /**
         * Output-token budget that will be sent: the user's value when
         * set (never silently raised), else the effort floor so
         * reasoning cannot starve the reply (Ember empty-reply fix).
         */
        public int effectiveMaxTokens(Effort effort) {
            return maxTokens > 0 ? maxTokens : defaultMaxTokens(effort);
        }

        public String toJson() {
            try {
                org.json.JSONObject o = new org.json.JSONObject();
                if (temperature != null) o.put("temperature", temperature.doubleValue());
                if (topP != null) o.put("topP", topP.doubleValue());
                o.put("maxTokens", maxTokens);
                o.put("streaming", streaming);
                o.put("webSearch", webSearch);
                o.put("responseFormat", responseFormat == null ? "text" : responseFormat);
                o.put("jsonSchema", jsonSchema == null ? "" : jsonSchema);
                o.put("toolsJson", toolsJson == null ? "" : toolsJson);
                o.put("examplesJson", examplesJson == null ? "" : examplesJson);
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }

        public static Settings fromJson(String json) {
            Settings s = new Settings();
            if (json == null || json.trim().isEmpty()) return s;
            try {
                org.json.JSONObject o = new org.json.JSONObject(json);
                if (o.has("temperature") && !o.isNull("temperature")) s.temperature = o.getDouble("temperature");
                if (o.has("topP") && !o.isNull("topP")) s.topP = o.getDouble("topP");
                s.maxTokens = o.optInt("maxTokens", 0);
                s.streaming = o.optBoolean("streaming", true);
                s.webSearch = o.optBoolean("webSearch", true);
                s.responseFormat = o.optString("responseFormat", "text");
                s.jsonSchema = o.optString("jsonSchema", "");
                s.toolsJson = o.optString("toolsJson", "");
                s.examplesJson = o.optString("examplesJson", "");
            } catch (Exception ignored) { /* corrupt prefs -> defaults */ }
            return s;
        }
    }

    /** Effort-based output-token floor (Ember empty-reply fix values). */
    public static int defaultMaxTokens(Effort effort) {
        if (effort == null) return 2500;
        switch (effort) {
            case MAX: return 16000;
            case HIGH: return 8000;
            case MEDIUM: return 4000;
            default: return 2500;
        }
    }

    /** Endpoint for a request, honouring streaming (Gemini differs). */
    public static String endpointFor(RoutingResult r, boolean streaming) {
        if (r == null || !r.ok()) return null;
        if (streaming && r.effectiveRoute() == Route.GEMINI)
            return r.endpoint().replace(GEMINI_ENDPOINT_SUFFIX, ":streamGenerateContent?alt=sse");
        return r.endpoint();
    }

    private static java.util.List<Msg> withExamples(Settings s, java.util.List<Msg> history) {
        java.util.List<Msg> out = new java.util.ArrayList<>();
        if (s != null && s.examplesJson != null && !s.examplesJson.trim().isEmpty()) {
            try {
                org.json.JSONArray a = new org.json.JSONArray(s.examplesJson);
                for (int i = 0; i < a.length(); i++) {
                    org.json.JSONObject e = a.optJSONObject(i);
                    if (e == null) continue;
                    String text = e.optString("content", e.optString("text", ""));
                    if (!text.isEmpty()) out.add(new Msg(e.optString("role", "user"), text));
                }
            } catch (Exception e) {
                throw new IllegalArgumentException("Examples must be a JSON array");
            }
        }
        if (history != null) out.addAll(history);
        return out;
    }

    private static org.json.JSONArray customTools(Settings s) {
        if (s == null || s.toolsJson == null || s.toolsJson.trim().isEmpty())
            return new org.json.JSONArray();
        try { return new org.json.JSONArray(s.toolsJson); }
        catch (Exception e) { throw new IllegalArgumentException("Tools must be a JSON array"); }
    }

    /**
     * Normalises one user-entered tool (playground shape
     * {@code {type:function,name,description,parameters}}, chat shape
     * {@code {type:function,function:{...}}}, or Claude shape
     * {@code {name,description,input_schema}}) into name/description/
     * schema parts. Provider-native tools (web_search, google_search,
     * function_declarations) return null and pass through untouched.
     */
    private static org.json.JSONObject toolParts(org.json.JSONObject t) throws Exception {
        if (t == null) return null;
        String type = t.optString("type", "");
        if (type.startsWith("web_search") || t.has("google_search")
                || t.has("function_declarations") || t.has("functionDeclarations"))
            return null;
        org.json.JSONObject fn = t.optJSONObject("function");
        org.json.JSONObject src = fn != null ? fn : t;
        String name = src.optString("name", "").trim();
        if (name.isEmpty()) return null;
        org.json.JSONObject parts = new org.json.JSONObject();
        parts.put("name", name);
        String desc = src.optString("description", "");
        if (!desc.isEmpty()) parts.put("description", desc);
        org.json.JSONObject schema = src.optJSONObject("parameters");
        if (schema == null) schema = src.optJSONObject("input_schema");
        if (schema == null) schema = src.optJSONObject("inputSchema");
        if (schema == null)
            schema = new org.json.JSONObject("{\"type\":\"object\",\"properties\":{}}");
        parts.put("schema", schema);
        return parts;
    }

    /** Custom tools converted to the effective provider's wire shape. */
    private static org.json.JSONArray toolsFor(Route effective, Settings s) throws Exception {
        org.json.JSONArray raw = customTools(s);
        org.json.JSONArray out = new org.json.JSONArray();
        org.json.JSONArray geminiDecls = new org.json.JSONArray();
        for (int i = 0; i < raw.length(); i++) {
            org.json.JSONObject t = raw.optJSONObject(i);
            org.json.JSONObject parts = toolParts(t);
            if (parts == null) { // provider-native tool: pass through as entered
                if (t != null) out.put(t);
                continue;
            }
            switch (effective) {
                case CLAUDE: {
                    org.json.JSONObject tool = new org.json.JSONObject()
                            .put("name", parts.getString("name"))
                            .put("input_schema", parts.getJSONObject("schema"));
                    if (parts.has("description"))
                        tool.put("description", parts.getString("description"));
                    out.put(tool);
                    break;
                }
                case GEMINI: {
                    org.json.JSONObject decl = new org.json.JSONObject()
                            .put("name", parts.getString("name"))
                            .put("parameters", geminiSchema(parts.getJSONObject("schema")));
                    if (parts.has("description"))
                        decl.put("description", parts.getString("description"));
                    geminiDecls.put(decl);
                    break;
                }
                default: { // Responses API (Meta/OpenAI)
                    org.json.JSONObject tool = new org.json.JSONObject()
                            .put("type", "function")
                            .put("name", parts.getString("name"))
                            .put("parameters", parts.getJSONObject("schema"));
                    if (parts.has("description"))
                        tool.put("description", parts.getString("description"));
                    out.put(tool);
                    break;
                }
            }
        }
        if (geminiDecls.length() > 0)
            out.put(new org.json.JSONObject().put("function_declarations", geminiDecls));
        return out;
    }

    /** Gemini accepts only a JSON-schema subset; drop keys it rejects. */
    private static org.json.JSONObject geminiSchema(org.json.JSONObject schema) throws Exception {
        org.json.JSONObject copy = new org.json.JSONObject(schema.toString());
        stripSchemaKeys(copy);
        return copy;
    }

    private static void stripSchemaKeys(Object node) {
        if (node instanceof org.json.JSONObject) {
            org.json.JSONObject o = (org.json.JSONObject) node;
            o.remove("additionalProperties");
            o.remove("$schema");
            o.remove("strict");
            java.util.Iterator<String> keys = o.keys();
            while (keys.hasNext()) stripSchemaKeys(o.opt(keys.next()));
        } else if (node instanceof org.json.JSONArray) {
            org.json.JSONArray a = (org.json.JSONArray) node;
            for (int i = 0; i < a.length(); i++) stripSchemaKeys(a.opt(i));
        }
    }

    /**
     * Builds the exact request body for the effective route. Throws
     * {@link IllegalArgumentException} with a user-facing message when
     * settings cannot be honoured as picked — nothing is silently
     * dropped, downgraded or rerouted.
     */
    public static String buildBody(RoutingResult r, String system,
                                   java.util.List<Msg> history, Settings s) {
        if (r == null || !r.ok())
            throw new IllegalArgumentException(r == null ? "No provider route selected" : r.error());
        if (s == null) s = new Settings();
        String invalid = s.validate();
        if (invalid != null) throw new IllegalArgumentException(invalid);
        java.util.List<Msg> msgs = withExamples(s, history);
        if (msgs.isEmpty()) throw new IllegalArgumentException("Nothing to send");
        int maxTokens = s.maxTokens > 0 ? s.maxTokens : defaultMaxTokens(r.effort());
        try {
            switch (r.effectiveRoute()) {
                case META_DIRECT:
                case META_CLOUDFLARE:
                case OPENAI: return responsesBody(r, system, msgs, s, maxTokens);
                case GEMINI: return geminiBody(r, system, msgs, s, maxTokens);
                case CLAUDE: return claudeBody(r, system, msgs, s, maxTokens);
                default: throw new IllegalArgumentException("Unsupported route: " + r.effectiveRoute());
            }
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalArgumentException("Could not build request: " + e.getMessage());
        }
    }

    private static String responsesBody(RoutingResult r, String system,
            java.util.List<Msg> msgs, Settings s, int maxTokens) throws Exception {
        org.json.JSONObject o = new org.json.JSONObject();
        o.put("model", r.model());
        org.json.JSONArray input = new org.json.JSONArray();
        if (system != null && !system.isEmpty())
            input.put(new org.json.JSONObject().put("role", "system").put("content", system));
        for (Msg m : msgs)
            input.put(new org.json.JSONObject().put("role", m.role()).put("content", m.text()));
        o.put("input", input);
        o.put("reasoning", new org.json.JSONObject().put("effort", r.effortMapping().wireValue()));
        o.put("max_output_tokens", maxTokens);
        if (s.temperature != null) o.put("temperature", s.temperature.doubleValue());
        if (s.topP != null) o.put("top_p", s.topP.doubleValue());
        o.put("stream", s.streaming);
        String f = s.responseFormat == null ? "text" : s.responseFormat;
        if (!f.equals("text")) {
            org.json.JSONObject format = new org.json.JSONObject().put("type", f);
            if (f.equals("json_schema")) {
                format.put("name", "response");
                format.put("schema", new org.json.JSONObject(s.jsonSchema));
                format.put("strict", false);
            }
            o.put("text", new org.json.JSONObject().put("format", format));
        }
        org.json.JSONArray tools = toolsFor(r.effectiveRoute(), s);
        if (s.webSearch) {
            org.json.JSONArray withSearch = new org.json.JSONArray();
            withSearch.put(new org.json.JSONObject().put("type", "web_search"));
            for (int i = 0; i < tools.length(); i++) withSearch.put(tools.get(i));
            tools = withSearch;
        }
        if (tools.length() > 0) o.put("tools", tools);
        return o.toString();
    }

    private static String geminiBody(RoutingResult r, String system,
            java.util.List<Msg> msgs, Settings s, int maxTokens) throws Exception {
        org.json.JSONObject o = new org.json.JSONObject();
        StringBuilder sys = new StringBuilder(system == null ? "" : system);
        org.json.JSONArray contents = new org.json.JSONArray();
        for (Msg m : msgs) {
            if (m.isSystemLike()) {
                if (sys.length() > 0) sys.append("\n\n");
                sys.append(m.text());
                continue;
            }
            contents.put(new org.json.JSONObject()
                    .put("role", m.role().equals("assistant") ? "model" : "user")
                    .put("parts", new org.json.JSONArray()
                            .put(new org.json.JSONObject().put("text", m.text()))));
        }
        if (sys.length() > 0)
            o.put("systemInstruction", new org.json.JSONObject().put("parts",
                    new org.json.JSONArray().put(new org.json.JSONObject().put("text", sys.toString()))));
        if (contents.length() == 0)
            contents.put(new org.json.JSONObject().put("role", "user")
                    .put("parts", new org.json.JSONArray()
                            .put(new org.json.JSONObject().put("text", "Continue."))));
        o.put("contents", contents);
        org.json.JSONObject gen = new org.json.JSONObject();
        gen.put("maxOutputTokens", maxTokens);
        if (s.temperature != null) gen.put("temperature", s.temperature.doubleValue());
        if (s.topP != null) gen.put("topP", s.topP.doubleValue());
        gen.put("thinkingConfig", new org.json.JSONObject()
                .put("thinkingBudget", r.effortMapping().budgetTokens()));
        String f = s.responseFormat == null ? "text" : s.responseFormat;
        if (!f.equals("text")) {
            gen.put("responseMimeType", "application/json");
            if (f.equals("json_schema"))
                gen.put("responseSchema", new org.json.JSONObject(s.jsonSchema));
        }
        o.put("generationConfig", gen);
        org.json.JSONArray tools = new org.json.JSONArray();
        if (s.webSearch)
            tools.put(new org.json.JSONObject().put("google_search", new org.json.JSONObject()));
        org.json.JSONArray custom = toolsFor(Route.GEMINI, s);
        for (int i = 0; i < custom.length(); i++) tools.put(custom.get(i));
        if (tools.length() > 0) o.put("tools", tools);
        return o.toString();
    }

    private static String claudeBody(RoutingResult r, String system,
            java.util.List<Msg> msgs, Settings s, int maxTokens) throws Exception {
        int budget = r.effortMapping().budgetTokens();
        if (budget > 0 && s.temperature != null && s.temperature != 1.0)
            throw new IllegalArgumentException(
                    "Claude thinking (effort above Low) requires temperature 1 or unset");
        if (budget > 0 && maxTokens <= budget)
            throw new IllegalArgumentException(
                    "Max tokens must be above the Claude thinking budget (" + budget + ")");
        org.json.JSONObject o = new org.json.JSONObject();
        o.put("model", r.model());
        o.put("max_tokens", maxTokens);
        String sys = system == null ? "" : system;
        String f = s.responseFormat == null ? "text" : s.responseFormat;
        if (f.equals("json_object"))
            sys += "\n\nRespond with a single valid JSON object only.";
        else if (f.equals("json_schema"))
            sys += "\n\nRespond with a single valid JSON object only, matching this JSON schema:\n"
                    + s.jsonSchema;
        org.json.JSONArray messages = new org.json.JSONArray();
        for (Msg m : msgs) {
            if (m.isSystemLike()) {
                if (!sys.isEmpty()) sys += "\n\n";
                sys += m.text();
                continue;
            }
            messages.put(new org.json.JSONObject().put("role", m.role()).put("content", m.text()));
        }
        if (!sys.isEmpty()) o.put("system", sys);
        if (messages.length() == 0
                || !"user".equals(messages.optJSONObject(0).optString("role"))) {
            org.json.JSONArray fixed = new org.json.JSONArray();
            fixed.put(new org.json.JSONObject().put("role", "user").put("content", "Continue."));
            for (int i = 0; i < messages.length(); i++) fixed.put(messages.get(i));
            messages = fixed;
        }
        o.put("messages", messages);
        if (s.temperature != null) o.put("temperature", s.temperature.doubleValue());
        if (s.topP != null) o.put("top_p", s.topP.doubleValue());
        o.put("stream", s.streaming);
        if (budget > 0)
            o.put("thinking", new org.json.JSONObject()
                    .put("type", "enabled").put("budget_tokens", budget));
        org.json.JSONArray tools = toolsFor(Route.CLAUDE, s);
        if (s.webSearch) {
            org.json.JSONArray withSearch = new org.json.JSONArray();
            withSearch.put(new org.json.JSONObject()
                    .put("type", "web_search_20250305").put("name", "web_search"));
            for (int i = 0; i < tools.length(); i++) withSearch.put(tools.get(i));
            tools = withSearch;
        }
        if (tools.length() > 0) o.put("tools", tools);
        return o.toString();
    }

    /** A model tool/function call, normalised across providers. */
    public record ToolCall(String id, String name, String argumentsJson) {
        public ToolCall {
            id = id == null ? "" : id;
            name = name == null ? "" : name;
            argumentsJson = argumentsJson == null || argumentsJson.trim().isEmpty()
                    ? "{}" : argumentsJson;
        }

        /** Readable one-line summary (never an empty-reply error). */
        public String summary() {
            String args = argumentsJson.trim();
            if (args.length() > 300) args = args.substring(0, 300) + "…";
            return "[Tool call: " + name + " " + args + "]";
        }
    }

    /** A web-search citation/source, normalised across providers. */
    public record Citation(String title, String url) {
        public Citation {
            title = title == null ? "" : title.trim();
            url = url == null ? "" : url.trim();
        }
    }

    /** Full non-streamed reply: text + tool calls + citations. */
    public record Reply(String text, java.util.List<ToolCall> toolCalls,
                        java.util.List<Citation> citations, String error) {
        public Reply {
            text = text == null ? "" : text;
            toolCalls = toolCalls == null ? java.util.List.of() : java.util.List.copyOf(toolCalls);
            citations = citations == null ? java.util.List.of() : java.util.List.copyOf(citations);
        }

        public boolean isEmpty() {
            return text.trim().isEmpty() && toolCalls.isEmpty() && error == null;
        }
    }

    /**
     * One streamed chunk: text to append, any completed tool calls /
     * citations carried by this chunk, stream end, or an error.
     */
    public record Delta(String text, boolean done, String error,
                        java.util.List<ToolCall> toolCalls,
                        java.util.List<Citation> citations) {
        public Delta(String text, boolean done, String error) {
            this(text, done, error, java.util.List.of(), java.util.List.of());
        }

        public Delta {
            text = text == null ? "" : text;
            toolCalls = toolCalls == null ? java.util.List.of() : java.util.List.copyOf(toolCalls);
            citations = citations == null ? java.util.List.of() : java.util.List.copyOf(citations);
        }

        static Delta of(String t) { return new Delta(t, false, null); }
        static Delta end(String t) { return new Delta(t, true, null); }
        static Delta fail(String e) { return new Delta("", true, e); }
        static final Delta NONE = new Delta("", false, null);
    }

    /**
     * Parses one SSE line for the effective route (Responses API for
     * Meta/OpenAI, Anthropic Messages for Claude, streamGenerateContent
     * for Gemini). Non-data lines (event:, comments, blanks) are NONE.
     * Stateless: completed tool calls and citations on the line are
     * surfaced; use {@link StreamParser} to also accumulate Claude
     * {@code input_json_delta} / Responses argument fragments.
     */
    public static Delta parseSseLine(Route effective, String line) {
        if (line == null) return Delta.NONE;
        String l = line.trim();
        if (l.isEmpty() || l.startsWith(":") || l.startsWith("event:")) return Delta.NONE;
        if (!l.startsWith("data:")) return Delta.NONE;
        String data = l.substring(5).trim();
        if (data.isEmpty()) return Delta.NONE;
        if (data.equals("[DONE]")) return Delta.end("");
        org.json.JSONObject o;
        try { o = new org.json.JSONObject(data); }
        catch (Exception e) { return Delta.fail("Bad stream chunk from provider"); }
        return parseSseObject(o);
    }

    static Delta parseSseObject(org.json.JSONObject o) {
        if (o.has("error") && !o.isNull("error")) {
            Object err = o.opt("error");
            String msg = err instanceof org.json.JSONObject
                    ? ((org.json.JSONObject) err).optString("message", err.toString())
                    : String.valueOf(err);
            return Delta.fail(msg);
        }
        String type = o.optString("type", "");
        switch (type) {
            case "response.output_text.delta":
                return Delta.of(o.optString("delta", ""));
            case "response.output_text.annotation.added": {
                Citation c = citationFromAnnotation(o.optJSONObject("annotation"));
                return c == null ? Delta.NONE
                        : new Delta("", false, null, java.util.List.of(), java.util.List.of(c));
            }
            case "response.output_item.done": {
                ToolCall tc = toolCallFromResponsesItem(o.optJSONObject("item"));
                return tc == null ? Delta.NONE
                        : new Delta("", false, null, java.util.List.of(tc), java.util.List.of());
            }
            case "response.function_call_arguments.done": {
                String name = o.optString("name", "");
                if (name.isEmpty()) return Delta.NONE; // name arrives on output_item.done
                return new Delta("", false, null,
                        java.util.List.of(new ToolCall(o.optString("item_id", ""), name,
                                o.optString("arguments", "{}"))),
                        java.util.List.of());
            }
            case "response.completed":
            case "response.done": {
                org.json.JSONObject resp = o.optJSONObject("response");
                Reply r = resp == null ? new Reply("", null, null, null) : extractReply(resp);
                // Text was already streamed; only carry calls/citations.
                return new Delta("", true, null, r.toolCalls(), r.citations());
            }
            case "message_stop":
                return Delta.end("");
            case "response.failed":
            case "response.incomplete": {
                org.json.JSONObject resp = o.optJSONObject("response");
                String msg = resp != null && resp.optJSONObject("error") != null
                        ? resp.optJSONObject("error").optString("message", type) : type;
                return Delta.fail(msg);
            }
            case "content_block_start": {
                org.json.JSONObject block = o.optJSONObject("content_block");
                if (block != null && "tool_use".equals(block.optString("type"))) {
                    Object input = block.opt("input");
                    String args = input == null || input == org.json.JSONObject.NULL
                            ? "{}" : input.toString();
                    return new Delta("", false, null,
                            java.util.List.of(new ToolCall(block.optString("id", ""),
                                    block.optString("name", ""), args)),
                            java.util.List.of());
                }
                if (block != null && "web_search_tool_result".equals(block.optString("type")))
                    return new Delta("", false, null, java.util.List.of(),
                            citationsFromClaudeSearch(block));
                return Delta.NONE;
            }
            case "content_block_delta": {
                org.json.JSONObject d = o.optJSONObject("delta");
                if (d == null) return Delta.NONE;
                if ("text_delta".equals(d.optString("type")))
                    return Delta.of(d.optString("text", ""));
                if ("citations_delta".equals(d.optString("type"))) {
                    Citation c = citationFromClaude(d.optJSONObject("citation"));
                    return c == null ? Delta.NONE
                            : new Delta("", false, null, java.util.List.of(),
                                    java.util.List.of(c));
                }
                return Delta.NONE;
            }
            case "ping":
            case "message_start":
            case "content_block_stop":
            case "message_delta":
                return Delta.NONE;
            default:
                break;
        }
        // Gemini chunk (no "type"): candidates[].content.parts[]
        org.json.JSONArray cand = o.optJSONArray("candidates");
        if (cand != null && cand.length() > 0) {
            Reply r = extractReply(o);
            org.json.JSONObject c0 = cand.optJSONObject(0);
            boolean finished = c0 != null && c0.has("finishReason")
                    && !c0.isNull("finishReason");
            return new Delta(r.text(), finished, null, r.toolCalls(), r.citations());
        }
        Reply r = extractReply(o);
        if (r.text().isEmpty() && r.toolCalls().isEmpty() && r.citations().isEmpty())
            return Delta.NONE;
        return new Delta(r.text(), false, null, r.toolCalls(), r.citations());
    }

    /**
     * Stateful SSE parser for one reply: accumulates Claude tool-input
     * JSON fragments and Responses function-argument fragments so a
     * tool call is emitted once, complete, instead of as partials.
     * Text/citation deltas pass through immediately.
     */
    public static final class StreamParser {
        private final java.util.Map<Integer, String[]> claudeBlocks = new java.util.HashMap<>();
        private final java.util.Map<String, StringBuilder> argFragments = new java.util.HashMap<>();
        private final java.util.Set<String> emittedCalls = new java.util.HashSet<>();

        public Delta feed(String line) {
            if (line == null) return Delta.NONE;
            String l = line.trim();
            if (!l.startsWith("data:")) return parseSseLine(null, line);
            String data = l.substring(5).trim();
            if (data.isEmpty() || data.equals("[DONE]")) return parseSseLine(null, line);
            org.json.JSONObject o;
            try { o = new org.json.JSONObject(data); }
            catch (Exception e) { return Delta.fail("Bad stream chunk from provider"); }
            String type = o.optString("type", "");
            // Claude: remember tool block, accumulate input fragments,
            // emit the completed call on content_block_stop.
            if ("content_block_start".equals(type)) {
                org.json.JSONObject block = o.optJSONObject("content_block");
                if (block != null && "tool_use".equals(block.optString("type"))) {
                    claudeBlocks.put(o.optInt("index", -1), new String[]{
                            block.optString("id", ""), block.optString("name", ""), ""});
                    return Delta.NONE;
                }
            }
            if ("content_block_delta".equals(type)) {
                org.json.JSONObject d = o.optJSONObject("delta");
                if (d != null && "input_json_delta".equals(d.optString("type"))) {
                    String[] block = claudeBlocks.get(o.optInt("index", -1));
                    if (block != null) block[2] += d.optString("partial_json", "");
                    return Delta.NONE;
                }
            }
            if ("content_block_stop".equals(type)) {
                String[] block = claudeBlocks.remove(o.optInt("index", -1));
                if (block != null && !block[1].isEmpty())
                    return new Delta("", false, null,
                            java.util.List.of(new ToolCall(block[0], block[1],
                                    block[2].isEmpty() ? "{}" : block[2])),
                            java.util.List.of());
                return Delta.NONE;
            }
            // Responses: accumulate argument fragments by item id; the
            // completed call normally arrives on output_item.done.
            if ("response.function_call_arguments.delta".equals(type)) {
                argFragments.computeIfAbsent(o.optString("item_id", ""),
                        k -> new StringBuilder()).append(o.optString("delta", ""));
                return Delta.NONE;
            }
            Delta d = parseSseObject(o);
            if (!d.toolCalls().isEmpty()) {
                java.util.List<ToolCall> fresh = new java.util.ArrayList<>();
                for (ToolCall tc : d.toolCalls()) {
                    String key = tc.id().isEmpty() ? tc.name() + tc.argumentsJson() : tc.id();
                    if (!emittedCalls.add(key)) continue;
                    String args = tc.argumentsJson();
                    StringBuilder frag = argFragments.get(tc.id());
                    if ((args.equals("{}") || args.isEmpty()) && frag != null
                            && frag.length() > 0)
                        args = frag.toString();
                    fresh.add(new ToolCall(tc.id(), tc.name(), args));
                }
                d = new Delta(d.text(), d.done(), d.error(), fresh, d.citations());
            }
            return d;
        }
    }

    private static ToolCall toolCallFromResponsesItem(org.json.JSONObject item) {
        if (item == null) return null;
        String type = item.optString("type", "");
        if (!type.equals("function_call") && !type.equals("tool_call")) return null;
        String name = item.optString("name", "");
        if (name.isEmpty()) return null;
        String id = item.optString("call_id", item.optString("id", ""));
        Object args = item.opt("arguments");
        return new ToolCall(id, name,
                args == null || args == org.json.JSONObject.NULL ? "{}" : args.toString());
    }

    private static Citation citationFromAnnotation(org.json.JSONObject a) {
        if (a == null) return null;
        String url = a.optString("url", "");
        if (url.isEmpty()) return null;
        return new Citation(a.optString("title", ""), url);
    }

    private static Citation citationFromClaude(org.json.JSONObject c) {
        if (c == null) return null;
        String url = c.optString("url", "");
        if (url.isEmpty()) return null;
        return new Citation(c.optString("title", ""), url);
    }

    private static java.util.List<Citation> citationsFromClaudeSearch(org.json.JSONObject block) {
        java.util.List<Citation> out = new java.util.ArrayList<>();
        org.json.JSONArray content = block.optJSONArray("content");
        if (content != null)
            for (int i = 0; i < content.length(); i++) {
                org.json.JSONObject item = content.optJSONObject(i);
                if (item == null) continue;
                String url = item.optString("url", "");
                if (!url.isEmpty()) out.add(new Citation(item.optString("title", ""), url));
            }
        return out;
    }

    /**
     * Extracts the full reply (text + tool calls + citations) from a
     * non-streamed provider JSON body, any route. A reply that only
     * calls a tool is a real reply here, never an empty error.
     */
    public static Reply extractReply(String json) {
        if (json == null || json.trim().isEmpty())
            return new Reply("", null, null, null);
        try { return extractReply(new org.json.JSONObject(json)); }
        catch (Exception e) { return new Reply("", null, null, null); }
    }

    static Reply extractReply(org.json.JSONObject o) {
        java.util.List<ToolCall> calls = new java.util.ArrayList<>();
        java.util.List<Citation> cites = new java.util.ArrayList<>();
        StringBuilder sb = new StringBuilder();
        if (o.has("error") && !o.isNull("error")) {
            Object err = o.opt("error");
            String msg = err instanceof org.json.JSONObject
                    ? ((org.json.JSONObject) err).optString("message", err.toString())
                    : String.valueOf(err);
            return new Reply("", null, null, msg);
        }
        boolean hasOutputText = o.has("output_text") && !o.isNull("output_text")
                && !o.optString("output_text", "").isEmpty();
        if (hasOutputText) sb.append(o.optString("output_text", ""));
        // Responses API output[]
        org.json.JSONArray out = o.optJSONArray("output");
        if (out != null) {
            for (int i = 0; i < out.length(); i++) {
                org.json.JSONObject item = out.optJSONObject(i);
                if (item == null) continue;
                ToolCall tc = toolCallFromResponsesItem(item);
                if (tc != null) { calls.add(tc); continue; }
                org.json.JSONArray content = item.optJSONArray("content");
                if (content != null)
                    for (int j = 0; j < content.length(); j++) {
                        org.json.JSONObject part = content.optJSONObject(j);
                        if (part == null) continue;
                        if (!hasOutputText) sb.append(part.optString("text", ""));
                        org.json.JSONArray ann = part.optJSONArray("annotations");
                        if (ann != null)
                            for (int k = 0; k < ann.length(); k++) {
                                Citation c = citationFromAnnotation(ann.optJSONObject(k));
                                if (c != null) cites.add(c);
                            }
                    }
            }
        }
        // Gemini candidates[]
        org.json.JSONArray cand = o.optJSONArray("candidates");
        if (cand != null && cand.length() > 0) {
            org.json.JSONObject c0 = cand.optJSONObject(0);
            org.json.JSONObject content = c0 == null ? null : c0.optJSONObject("content");
            org.json.JSONArray parts = content == null ? null : content.optJSONArray("parts");
            if (parts != null)
                for (int i = 0; i < parts.length(); i++) {
                    org.json.JSONObject p = parts.optJSONObject(i);
                    if (p == null || p.optBoolean("thought", false)) continue;
                    sb.append(p.optString("text", ""));
                    org.json.JSONObject fc = p.optJSONObject("functionCall");
                    if (fc == null) fc = p.optJSONObject("function_call");
                    if (fc != null && !fc.optString("name", "").isEmpty()) {
                        Object args = fc.opt("args");
                        calls.add(new ToolCall(fc.optString("id", ""), fc.optString("name", ""),
                                args == null || args == org.json.JSONObject.NULL
                                        ? "{}" : args.toString()));
                    }
                }
            org.json.JSONObject grounding = c0 == null ? null
                    : c0.optJSONObject("groundingMetadata");
            org.json.JSONArray chunks = grounding == null ? null
                    : grounding.optJSONArray("groundingChunks");
            if (chunks != null)
                for (int i = 0; i < chunks.length(); i++) {
                    org.json.JSONObject web = chunks.optJSONObject(i) == null ? null
                            : chunks.optJSONObject(i).optJSONObject("web");
                    if (web != null && !web.optString("uri", "").isEmpty())
                        cites.add(new Citation(web.optString("title", ""),
                                web.optString("uri", "")));
                }
        }
        // Claude content[]
        org.json.JSONArray content = o.optJSONArray("content");
        if (content != null) {
            for (int i = 0; i < content.length(); i++) {
                org.json.JSONObject part = content.optJSONObject(i);
                if (part == null) continue;
                String type = part.optString("type", "text");
                if ("text".equals(type)) {
                    sb.append(part.optString("text", ""));
                    org.json.JSONArray ann = part.optJSONArray("citations");
                    if (ann != null)
                        for (int k = 0; k < ann.length(); k++) {
                            Citation c = citationFromClaude(ann.optJSONObject(k));
                            if (c != null) cites.add(c);
                        }
                } else if ("tool_use".equals(type)) {
                    Object input = part.opt("input");
                    calls.add(new ToolCall(part.optString("id", ""),
                            part.optString("name", ""),
                            input == null || input == org.json.JSONObject.NULL
                                    ? "{}" : input.toString()));
                } else if ("web_search_tool_result".equals(type)) {
                    cites.addAll(citationsFromClaudeSearch(part));
                }
            }
        }
        return new Reply(sb.toString(), calls, dedupeCitations(cites), null);
    }

    /** Extracts reply text from a non-streamed provider JSON body. */
    public static String extractText(String json) {
        return extractReply(json).text();
    }

    static String extractText(org.json.JSONObject o) {
        return extractReply(o).text();
    }

    public static java.util.List<Citation> dedupeCitations(java.util.List<Citation> cites) {
        java.util.Map<String, Citation> byUrl = new java.util.LinkedHashMap<>();
        if (cites != null)
            for (Citation c : cites)
                if (c != null && !c.url().isEmpty()) byUrl.putIfAbsent(c.url(), c);
        return new java.util.ArrayList<>(byUrl.values());
    }

    /**
     * Appends a deduped "Sources:" list for citations whose URL is not
     * already in the reply text. No citations = text unchanged.
     */
    public static String appendCitations(String text, java.util.List<Citation> cites) {
        String base = text == null ? "" : text;
        java.util.List<Citation> fresh = new java.util.ArrayList<>();
        for (Citation c : dedupeCitations(cites))
            if (!base.contains(c.url())) fresh.add(c);
        if (fresh.isEmpty()) return base;
        StringBuilder sb = new StringBuilder(base.trim());
        if (sb.length() > 0) sb.append("\n\n");
        sb.append("Sources:");
        for (Citation c : fresh) {
            sb.append("\n- ");
            if (!c.title().isEmpty() && !c.title().equals(c.url()))
                sb.append(c.title()).append(" — ");
            sb.append(c.url());
        }
        return sb.toString();
    }

    /** Rough token estimate for the context meter (chars/4). */
    public static int estimateTokens(String text) {
        return text == null ? 0 : (text.length() + 3) / 4;
    }

    public static int contextPercent(java.util.List<Msg> msgs, int windowTokens) {
        if (windowTokens <= 0 || msgs == null) return 0;
        int total = 0;
        for (Msg m : msgs) total += estimateTokens(m.text()) + 4;
        return Math.min(100, Math.round(100f * total / windowTokens));
    }

    /**
     * Approximate context window for the meter, per picked model
     * (instead of one fixed 128k for everything). Unknown models use
     * the conservative 128k default; this only drives the meter and
     * history preparation, never routing.
     */
    public static int contextWindowFor(String model) {
        if (model == null) return 128000;
        String m = model.trim().toLowerCase(Locale.ROOT);
        if (m.startsWith("gemini-")) return 1000000;
        if (m.startsWith("claude-")) return 200000;
        if (m.startsWith("gpt-5")) return 400000;
        if (m.startsWith("gpt-")) return 128000;
        return 128000; // muse-* and unknown: conservative
    }

    /** Context meter including system prompt + examples characters. */
    public static int contextPercent(java.util.List<Msg> msgs, String model,
                                     int systemChars, Settings settings) {
        int total = estimateTokens("x".repeat(Math.max(0, systemChars)));
        if (settings != null && settings.examplesJson != null)
            total += estimateTokens(settings.examplesJson);
        if (msgs != null)
            for (Msg m : msgs) total += estimateTokens(m.text()) + 4;
        int window = contextWindowFor(model);
        return Math.min(100, Math.round(100f * total / window));
    }

    /**
     * History as sent (website order for prefix cache): append-only,
     * each older message capped at 1500 chars, the final user message
     * kept whole. Stored history is never mutated.
     */
    public static java.util.List<Msg> prepareHistory(java.util.List<Msg> history) {
        java.util.List<Msg> out = new java.util.ArrayList<>();
        if (history == null) return out;
        for (int i = 0; i < history.size(); i++) {
            Msg m = history.get(i);
            if (m == null) continue;
            boolean last = i == history.size() - 1;
            String text = m.text();
            if (!last && text.length() > 1500)
                text = text.substring(0, 1500) + "…";
            out.add(new Msg(m.role(), text));
        }
        return out;
    }

    /**
     * One bounded repair/retry decision (website: one round only).
     * Retry an empty/incomplete reply once on the SAME route/model —
     * never a fallback — with a raised token floor so reasoning
     * cannot starve the retry either.
     */
    public static boolean shouldRetryEmpty(int attempt, boolean cancelled,
                                           boolean hasText, boolean hasToolCalls) {
        return attempt == 0 && !cancelled && !hasText && !hasToolCalls;
    }

    public static int retryMaxTokens(Settings settings, Effort effort) {
        int effective = settings == null
                ? defaultMaxTokens(effort) : settings.effectiveMaxTokens(effort);
        return Math.min(32000, Math.max(effective * 2, defaultMaxTokens(effort)));
    }

    // ------------------------------------------------------- notifications

    /**
     * Internal board/library update notices for the model (website:
     * idle watcher queue, max 40, delivered once inside the next
     * turn). Peek-then-drain: a failed/stopped turn must not consume
     * notices — callers peek for the prompt and drain only after a
     * successful reply, so updates survive failure.
     */
    public static final class NotificationQueue {
        public static final int CAP = 40;
        private final java.util.List<String> items = new java.util.ArrayList<>();

        /** Queues a notice; consecutive duplicates collapse. */
        public synchronized boolean enqueue(String text) {
            if (text == null || text.trim().isEmpty()) return false;
            String t = text.trim();
            if (!items.isEmpty() && items.get(items.size() - 1).equals(t)) return false;
            items.add(t);
            while (items.size() > CAP) items.remove(0);
            return true;
        }

        public synchronized java.util.List<String> peekAll() {
            return new java.util.ArrayList<>(items);
        }

        /** Removes exactly the notices that were delivered. */
        public synchronized void drain(java.util.List<String> delivered) {
            if (delivered == null) return;
            for (String d : delivered) items.remove(d);
        }

        public synchronized java.util.List<String> drainAll() {
            java.util.List<String> out = peekAll();
            items.clear();
            return out;
        }

        /** Puts notices back at the front (e.g. after a failed turn). */
        public synchronized void restore(java.util.List<String> notices) {
            if (notices == null || notices.isEmpty()) return;
            java.util.List<String> merged = new java.util.ArrayList<>();
            for (String n : notices)
                if (n != null && !n.trim().isEmpty() && !merged.contains(n.trim()))
                    merged.add(n.trim());
            for (String n : items) if (!merged.contains(n)) merged.add(n);
            items.clear();
            int from = Math.max(0, merged.size() - CAP);
            items.addAll(merged.subList(from, merged.size()));
        }

        public synchronized int size() { return items.size(); }
        public synchronized boolean isEmpty() { return items.isEmpty(); }
        public synchronized void clear() { items.clear(); }

        /** Prompt section, or "" when there is nothing to deliver. */
        public synchronized String promptSection() {
            if (items.isEmpty()) return "";
            StringBuilder sb = new StringBuilder(
                    "Notifications/updates since your last turn:");
            for (String n : items) sb.append("\n- ").append(n);
            return sb.toString();
        }
    }

    /** Removes anything that looks like a credential from log text. */
    public static String redact(String text) {
        if (text == null) return "";
        String out = text;
        out = out.replaceAll("(?i)Bearer\\s+[A-Za-z0-9._\\-]{8,}", "Bearer [redacted]");
        out = out.replaceAll("sk-[A-Za-z0-9_\\-]{8,}", "[redacted]");
        out = out.replaceAll("AIza[A-Za-z0-9_\\-]{8,}", "[redacted]");
        out = out.replaceAll("(?i)(x-api-key|x-goog-api-key|api[_-]?key|authorization)"
                + "(\\s*[:=]\\s*)[^\\s,;\"']+", "$1$2[redacted]");
        return out;
    }

    // ------------------------------------------------------------ chats

    /** One persisted chat: its own history + picker state. */
    public static final class Chat {
        public String id, title = "New chat", route = "META_CLOUDFLARE";
        public String model = "muse-spark-1.3", effort = "low";
        public boolean boardOn = true;
        /** Last board-feedback summary for the next turn (per chat). */
        public String boardFeedback = "";
        /** Unsent composer draft + queued message (per chat, website parity). */
        public String draft = "", queuedText = "";
        public long created, updated;
        public final java.util.List<Msg> messages = new java.util.ArrayList<>();

        org.json.JSONObject toJson() throws Exception {
            org.json.JSONObject o = new org.json.JSONObject();
            o.put("id", id); o.put("title", title); o.put("route", route);
            o.put("model", model); o.put("effort", effort);
            o.put("boardOn", boardOn); o.put("created", created); o.put("updated", updated);
            o.put("boardFeedback", boardFeedback == null ? "" : boardFeedback);
            o.put("draft", draft == null ? "" : draft);
            o.put("queuedText", queuedText == null ? "" : queuedText);
            org.json.JSONArray ms = new org.json.JSONArray();
            for (Msg m : messages)
                ms.put(new org.json.JSONObject().put("role", m.role()).put("text", m.text()));
            o.put("messages", ms);
            return o;
        }

        static Chat fromJson(org.json.JSONObject o) {
            Chat c = new Chat();
            c.id = o.optString("id", "");
            c.title = o.optString("title", "New chat");
            c.route = o.optString("route", "META_CLOUDFLARE");
            c.model = o.optString("model", "muse-spark-1.3");
            c.effort = o.optString("effort", "low");
            c.boardOn = o.optBoolean("boardOn", true);
            c.boardFeedback = o.optString("boardFeedback", "");
            c.draft = o.optString("draft", "");
            c.queuedText = o.optString("queuedText", "");
            c.created = o.optLong("created", 0);
            c.updated = o.optLong("updated", c.created);
            org.json.JSONArray ms = o.optJSONArray("messages");
            if (ms != null)
                for (int i = 0; i < ms.length(); i++) {
                    org.json.JSONObject m = ms.optJSONObject(i);
                    if (m != null) c.messages.add(new Msg(
                            m.optString("role", "user"), m.optString("text", "")));
                }
            return c;
        }
    }

    public static String titleFrom(String text) {
        if (text == null) return "New chat";
        String t = text.trim().replaceAll("\\s+", " ");
        if (t.isEmpty()) return "New chat";
        return t.length() <= 42 ? t : t.substring(0, 42).trim() + "…";
    }

    /**
     * Multi-chat store with delete tombstones: deleting a chat removes
     * only that chat and records its id, so an import/merge (or a stale
     * copy) can never bring it back. Serialises to one JSON string for
     * SharedPreferences/files; pure and unit-tested.
     */
    public static final class ChatStore {
        public final java.util.List<Chat> chats = new java.util.ArrayList<>();
        public final java.util.Set<String> tombstones = new java.util.LinkedHashSet<>();
        public String activeId;

        public Chat create(String id, long now) {
            Chat c = new Chat();
            c.id = id; c.created = now; c.updated = now;
            chats.add(c);
            activeId = id;
            return c;
        }

        public Chat get(String id) {
            if (id == null) return null;
            for (Chat c : chats) if (id.equals(c.id)) return c;
            return null;
        }

        public Chat active() { return get(activeId); }

        /** Deletes only this chat; returns false if it did not exist. */
        public boolean delete(String id) {
            Chat c = get(id);
            if (c == null) return false;
            chats.remove(c);
            tombstones.add(id);
            if (id.equals(activeId))
                activeId = chats.isEmpty() ? null : sorted().get(0).id;
            return true;
        }

        public boolean rename(String id, String title) {
            Chat c = get(id);
            if (c == null || title == null || title.trim().isEmpty()) return false;
            c.title = title.trim();
            return true;
        }

        public void addMessage(String id, String role, String text, long now) {
            Chat c = get(id);
            if (c == null || text == null) return;
            boolean firstUser = c.messages.stream().noneMatch(m -> m.role().equals("user"));
            c.messages.add(new Msg(role, text));
            c.updated = now;
            if (firstUser && "user".equals(role) && "New chat".equals(c.title))
                c.title = titleFrom(text);
        }

        /** Most recently updated first. */
        public java.util.List<Chat> sorted() {
            java.util.List<Chat> out = new java.util.ArrayList<>(chats);
            out.sort((a, b) -> Long.compare(b.updated, a.updated));
            return out;
        }

        public String toJson() {
            try {
                org.json.JSONObject o = new org.json.JSONObject();
                o.put("version", 1);
                o.put("activeId", activeId == null ? org.json.JSONObject.NULL : activeId);
                org.json.JSONArray cs = new org.json.JSONArray();
                for (Chat c : chats) cs.put(c.toJson());
                o.put("chats", cs);
                o.put("tombstones", new org.json.JSONArray(tombstones));
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }

        public static ChatStore fromJson(String json) {
            ChatStore store = new ChatStore();
            if (json == null || json.trim().isEmpty()) return store;
            try {
                org.json.JSONObject o = new org.json.JSONObject(json);
                org.json.JSONArray ts = o.optJSONArray("tombstones");
                if (ts != null)
                    for (int i = 0; i < ts.length(); i++) store.tombstones.add(ts.optString(i));
                org.json.JSONArray cs = o.optJSONArray("chats");
                if (cs != null)
                    for (int i = 0; i < cs.length(); i++) {
                        org.json.JSONObject co = cs.optJSONObject(i);
                        if (co == null) continue;
                        Chat c = Chat.fromJson(co);
                        if (!c.id.isEmpty() && !store.tombstones.contains(c.id)
                                && store.get(c.id) == null)
                            store.chats.add(c);
                    }
                store.activeId = o.isNull("activeId") ? null : o.optString("activeId", null);
                if (store.get(store.activeId) == null)
                    store.activeId = store.chats.isEmpty() ? null : store.sorted().get(0).id;
            } catch (Exception ignored) { /* corrupt store -> empty, never crash */ }
            return store;
        }

        /** Merges an exported store; tombstoned ids stay deleted and
         *  existing chats are never overwritten. Returns chats added. */
        public int importMerge(String json) {
            ChatStore other = fromJson(json);
            tombstones.addAll(other.tombstones);
            chats.removeIf(c -> tombstones.contains(c.id));
            int added = 0;
            for (Chat c : other.chats) {
                if (tombstones.contains(c.id) || get(c.id) != null) continue;
                chats.add(c);
                added++;
            }
            if (get(activeId) == null)
                activeId = chats.isEmpty() ? null : sorted().get(0).id;
            return added;
        }
    }

    // --------------------------------------------------------- live log

    /** Capped, redacted live log (800 entries, oldest dropped). */
    public static final class LiveLog {
        public static final int CAP = 800;
        public record Entry(long ts, String kind, String text) { }
        public final java.util.List<Entry> entries = new java.util.ArrayList<>();

        public void add(long ts, String kind, String text) {
            entries.add(new Entry(ts, kind == null ? "info" : kind, redact(text)));
            while (entries.size() > CAP) entries.remove(0);
        }

        public void clear() { entries.clear(); }
        public int size() { return entries.size(); }

        /** Last {@code n} entries (the UI shows the recent tail). */
        public java.util.List<Entry> recent(int n) {
            int from = Math.max(0, entries.size() - Math.max(0, n));
            return new java.util.ArrayList<>(entries.subList(from, entries.size()));
        }

        /** Entries whose kind or text contains the query (case-insensitive). */
        public java.util.List<Entry> search(String query) {
            java.util.List<Entry> out = new java.util.ArrayList<>();
            if (query == null || query.trim().isEmpty()) return out;
            String q = query.trim().toLowerCase(Locale.ROOT);
            for (Entry e : entries)
                if (e.kind().toLowerCase(Locale.ROOT).contains(q)
                        || e.text().toLowerCase(Locale.ROOT).contains(q))
                    out.add(e);
            return out;
        }

        public String exportText() {
            StringBuilder sb = new StringBuilder();
            for (Entry e : entries)
                sb.append(new java.util.Date(e.ts())).append(" [").append(e.kind())
                        .append("] ").append(e.text()).append('\n');
            return sb.toString();
        }

        public String toJson() {
            try {
                org.json.JSONArray a = new org.json.JSONArray();
                for (Entry e : entries)
                    a.put(new org.json.JSONObject().put("ts", e.ts())
                            .put("kind", e.kind()).put("text", e.text()));
                return a.toString();
            } catch (Exception e) { return "[]"; }
        }

        public static LiveLog fromJson(String json) {
            LiveLog log = new LiveLog();
            if (json == null || json.trim().isEmpty()) return log;
            try {
                org.json.JSONArray a = new org.json.JSONArray(json);
                for (int i = 0; i < a.length(); i++) {
                    org.json.JSONObject o = a.optJSONObject(i);
                    if (o != null) log.add(o.optLong("ts", 0),
                            o.optString("kind", "info"), o.optString("text", ""));
                }
            } catch (Exception ignored) { }
            return log;
        }
    }

    // ------------------------------------------------------------ queue

    /**
     * Messages typed while a reply is streaming (Edit/Cancel in UI).
     * Held state (website parity): after Stop/failure/chat-switch the
     * queue is held — {@link #poll()} returns null until released —
     * instead of auto-sending into the wrong moment.
     */
    public static final class SendQueue {
        public static final int CAP = 20;
        private final java.util.List<String> items = new java.util.ArrayList<>();
        private boolean held;

        public boolean enqueue(String text) {
            if (text == null || text.trim().isEmpty() || items.size() >= CAP) return false;
            items.add(text.trim());
            return true;
        }

        public String poll() {
            return held || items.isEmpty() ? null : items.remove(0);
        }

        public void hold() { held = true; }
        public void release() { held = false; }
        public boolean isHeld() { return held; }
        public String peek() { return items.isEmpty() ? null : items.get(0); }
        public int size() { return items.size(); }
        public boolean isEmpty() { return items.isEmpty(); }
        public java.util.List<String> items() { return java.util.List.copyOf(items); }

        public boolean edit(int index, String text) {
            if (index < 0 || index >= items.size()
                    || text == null || text.trim().isEmpty()) return false;
            items.set(index, text.trim());
            return true;
        }

        public boolean cancel(int index) {
            if (index < 0 || index >= items.size()) return false;
            items.remove(index);
            return true;
        }

        public void clear() { items.clear(); held = false; }
    }

}
