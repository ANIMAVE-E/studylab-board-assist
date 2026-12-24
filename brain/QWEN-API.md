# Qwen model in AI Assist — Cloudflare setup

Qwen3.8-27B (Q4_K_M, ~12 tok/s, one request at a time) runs on a Kaggle
session behind a Cloudflare tunnel and speaks the OpenAI API:
`POST {base}/v1/chat/completions`, `GET {base}/health`, Bearer auth.
Replies start with `<think>...</think>`; Assist strips that from the
visible answer and keeps it in the Live log.

The board never sees the key. Assist calls the Worker route
`POST /api/qwen` (worker.js), which forwards to the tunnel with the
secret. The tunnel URL and key change every time the Kaggle session
restarts — that is why both are Cloudflare variables, not code.

## One-time setup (Cloudflare dashboard)

Worker: **studylab-board-assist1** → Settings → Variables and secrets →
**Production** → **Runtime variables and secrets** (NOT Builds variables —
that mistake caused the earlier Meta 501s). Add:

1. `QWEN_API_KEY` — type **Secret** — the Bearer key from the Kaggle session.
2. `QWEN_BASE_URL` — type **Variable** — the tunnel base URL, e.g.
   `https://characterized-rush-isaac-classics.trycloudflare.com`
   (no trailing path; worker.js has this as the current default, but set
   it explicitly so the next tunnel change is a dashboard edit only).
3. Optional `QWEN_MODEL` — Variable — upstream model id if it ever
   differs from the default `Qwen3.8-27B Q4_K_M` (exact id from the integration example).

Save/deploy the variables, then open the board, pick **Qwen3.8-27B** in
the model picker, Board On or Off, and send "Hi".

## When the Kaggle session restarts

The old URL/key stop working. Assist will say the Qwen server is
unreachable or the key was rejected. Update `QWEN_BASE_URL` and
`QWEN_API_KEY` in the same Production runtime place — no code change,
no redeploy of the repo needed.

## Notes

- Slow by design: ~12 tok/s and one request at a time (queue upstream).
  Streaming is on by default (Model settings in the left pane:
  temperature / max tokens / top P / streaming).
- Reasoning effort picker works for Qwen too. Mapping (worker.js):
  low = reasoning_effort low + thinking off + 1200 max_tokens;
  medium = 2500, high = 5000, max = 8000 (thinking on), plus a system
  instruction per level. If the upstream rejects the optional
  reasoning_effort/chat_template_kwargs params (HTTP 400), the Worker
  retries once without them — budget + instruction still apply.
- No web search, no custom function tools
  for Qwen; board tools work the same as with Meta models (Board On
  sends the same board-tool knowledge + board state).
- `GET /api/qwen` answers `{configured, baseUrlConfigured, model}` for
  setup checks. It never returns the key.
- Never commit the key to this repo, chat, or logs.
