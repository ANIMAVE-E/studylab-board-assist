# Live-log backend sync — Cloudflare setup

The board batches its live-log entries (taps, chats, AI input/reply,
timings, errors, state — never any API key) to `POST /api/log` on the
Cloudflare Worker. Entries are stored per browser session in KV, last
800, deduped by entry id. The local log and Export/Copy/Clear in the
left pane keep working exactly as before, with or without this setup;
the Live log panel shows the sync status.

Until the steps below are done, `POST /api/log` answers
`501 log_kv_not_configured` and the panel says sync is not configured.

## One-time Cloudflare steps (dashboard, phone or laptop)

1. Workers & Pages → KV → Create a namespace, name it e.g.
   `studylab-board-logs`.
2. Workers & Pages → `studylab-board-assist1` → Settings → Bindings
   (Runtime) → Add binding → KV namespace:
   - Variable name: `LOGS` (exact)
   - KV namespace: the one from step 1
   - Environment: Production
   Save / Deploy.
3. Same Worker → Settings → Runtime variables and secrets →
   `+ Add variable` (top, under Runtime — NOT under Builds):
   - Type: Secret
   - Name: `LOG_READ_TOKEN` (exact)
   - Value: a long random token you invent and keep private
     (never paste it in chat or commit it to the repo)
   Save / Deploy.
4. Redeploy if the dashboard asks. Then open the board on the
   workers.dev link, chat once, wait a few seconds, and check
   left pane → Live log: status should read
   "Backend sync: on — last synced …".

## Reading the log back (for Kaju, with the token)

```
curl -H "Authorization: Bearer <LOG_READ_TOKEN>" \
  https://studylab-board-assist1.rdsubham27.workers.dev/api/log/latest
```

- No/wrong token → `401`. Token or KV missing → `501`.
- `?session=<id>` picks a session; `?limit=<n>` caps entries (max 800).
- Response lists recent sessions plus the latest session's entries.

## Limits / privacy

- Batch cap 200 entries / 256KB per POST; client sends ≤100 every ~4s
  and on tab hide. Server keeps the last 800 entries per session.
- Entry text is redacted client-side and again in the Worker
  (Bearer tokens / key-shaped strings). No API key is recorded or sent.
- Clearing the log in the pane clears this browser's copy; the server
  copy remains until overwritten by newer entries (800 cap).


## Redacted tool and board trace

Exports distinguish visible chat output, actual native scene writes, model
responses, compile results, tool/action status, IDs, geometry, and timing.
Custom provider function calls are *requests* only: record name, argument
shape/count/types, provider elapsed time, and not_executed with the
reason when no function is attached. Never emit arbitrary argument values
to the log or append them to chat. Free-form settings/input changes
record a field/type, not the entered value. Built-in numeric/checkbox
settings may be recorded. Clicked links omit path, query and hash.

Both browser-side export/sync and the worker sanitize historical log
entries. Old raw tool call requested: func(...) and arbitrary change
values are omitted, as are known credential-shaped strings and labeled
secret values. This protects known forms; don't paste real secrets into
learner chat or board text. No private chain-of-thought is captured; the
visible model explanation and user task are the purpose context.
