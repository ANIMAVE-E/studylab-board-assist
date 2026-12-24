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


## Detailed execution trace

The exported local log includes correlated chat/turn identifiers,
`model-request` (provider/model/effort, task, observation size),
`model-output` (visible response and DSL, not private reasoning),
`chat-output` (the final content actually displayed in chat),
`board-compile` (commands, compilation duration, parser errors),
`tool-call` / `tool-result` (typed action, exact target, success/error,
batch planning/execution time or individual direct-tool duration),
`board-output` / `board-write` (actual scene additions/updates/removals
with text, object ID and coordinates), and camera/laser/reveal details.
The recorded purpose comes from the user task and any visible model
explanation; hidden reasoning and invented reasons are not logged.
Long events are split into numbered entries. Recent 800 events are
kept; local quota may shorten retention. The export includes redacted
detail while the panel shows a short recent preview. Logs still follow
the existing optional LOGS binding; no API headers, provider secrets
or image file bytes are included. Known credential-shaped strings and
sensitive JSON fields are redacted before logging and again server-side.

Free-form settings are recorded by field/type, not value. Clicked URLs log only the origin (not path/query/hash). Existing local log entries are sanitized on read, and the server sanitizes historical entries when read or appended. This does not guarantee that all arbitrary unlabelled strings are credentials; never paste real API keys into chat or learning content.

Provider function requests log only the name, argument shape/count/types, and timing; raw argument values are never recorded. Unattached functions are reported as not executed. Advanced setting and example contents are not written to the interaction-change log.
