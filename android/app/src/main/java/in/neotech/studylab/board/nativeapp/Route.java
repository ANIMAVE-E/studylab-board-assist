package in.neotech.studylab.board.nativeapp;

import java.util.Locale;

/**
 * Explicit provider route chosen by the user.
 *
 * <p>{@link #AUTO} is the only route allowed to resolve to another route
 * (Meta direct when the user has saved a Meta key, otherwise Meta via
 * Cloudflare). Every other route is strict: it either routes exactly as
 * named or returns an error \u2014 it never silently falls back to a
 * different provider/endpoint.
 */
public enum Route {
    AUTO,
    META_DIRECT,
    META_CLOUDFLARE,
    GEMINI,
    CLAUDE,
    OPENAI;

    /** Parses a route name (case-insensitive, trimmed); null if unknown. */
    public static Route parse(String value) {
        if (value == null) return null;
        try {
            return valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    /** SecureKeys provider name whose key this route uses, or null when
     *  the route never sends a user key (Meta via Cloudflare). AUTO uses
     *  the Meta key when present (that is its definition). */
    public String keyProvider() {
        switch (this) {
            case AUTO:
            case META_DIRECT: return "meta";
            case GEMINI: return "gemini";
            case CLAUDE: return "claude";
            case OPENAI: return "openai";
            case META_CLOUDFLARE:
            default: return null;
        }
    }

    /** True when an explicit pick of this route needs a saved user key. */
    public boolean requiresUserKey() {
        return this != AUTO && this != META_CLOUDFLARE;
    }

    /** Short user-facing label for log/error lines. */
    public String label() {
        switch (this) {
            case AUTO: return "Auto";
            case META_DIRECT: return "Meta Direct";
            case META_CLOUDFLARE: return "Meta via Cloudflare";
            case GEMINI: return "Gemini";
            case CLAUDE: return "Claude";
            case OPENAI: return "OpenAI";
            default: return name();
        }
    }
}
