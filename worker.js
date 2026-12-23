// Cloudflare Worker entry for Study Lab Board + AI Assist.
//
// Serves the static board from Workers Static Assets (env.ASSETS) and
// proxies POST /api/meta to the Meta Responses API using the
// META_API_KEY secret (set in the Cloudflare dashboard /
// `wrangler secret put META_API_KEY` — never commit the key).
//
// GitHub Pages keeps working unchanged: it serves index.html directly
// and never runs this file.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/meta") {
      return proxyMeta(request, env);
    }

    // Everything else: static assets (index.html, public/study/**, ...).
    return env.ASSETS.fetch(request);
  },
};

async function proxyMeta(request, env) {
  if (request.method !== "POST") {
    return json({ error: "method_not_allowed", message: "Use POST." }, 405);
  }

  if (!env.META_API_KEY) {
    return json(
      {
        error: "meta_key_not_configured",
        message:
          "META_API_KEY secret is not set on this Worker. Add it in Cloudflare: Worker > Settings > Variables and Secrets.",
      },
      501
    );
  }

  let body;
  try {
    body = await request.text();
    JSON.parse(body); // validate before forwarding
  } catch {
    return json({ error: "bad_request", message: "Body must be JSON." }, 400);
  }

  let upstream;
  try {
    upstream = await fetch("https://api.meta.ai/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.META_API_KEY}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body,
    });
  } catch (err) {
    return json(
      { error: "upstream_unreachable", message: String(err && err.message || err) },
      502
    );
  }

  // Stream the response straight through (SSE when stream:true).
  const headers = new Headers();
  const contentType = upstream.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  headers.set("cache-control", "no-store");

  return new Response(upstream.body, {
    status: upstream.status,
    headers,
  });
}

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}
