# Server chat storage — Cloudflare KV setup

Board chats (messages + drawing per chat) are stored **on the server**
in Cloudflare KV through `GET/PUT /api/assist-boards` in `worker.js`.
Deleting a chat writes a server **tombstone**, so the chat cannot come
back after refresh, on another tab, or after device storage is
cleared. The browser still keeps a local cache/outbox (IndexedDB) so
offline edits and deletes are not lost; they sync when the server is
reachable. Existing chats already on a device are uploaded
automatically on the first successful sync after this setup.

Until the steps below are done, the endpoint answers
`501 local-only`, the chat pane status reads
"Saved locally on this device", and chats (including deletes) persist
on that device only.

## One-time Cloudflare steps (dashboard, phone or laptop)

Do these slowly, one at a time:

1. Cloudflare dashboard → **Workers & Pages** → **KV** →
   **Create a namespace**. Name it e.g. `studylab-board-chats`.
2. **Workers & Pages** → `studylab-board-assist1` → **Settings** →
   **Bindings** (Runtime) → **Add binding** → **KV namespace**:
   - Variable name: `CHATS` (exact, capital)
   - KV namespace: the one from step 1
   - Environment: **Production**
   Save / Deploy.
3. Optional, same namespace for the live log: add a second KV
   binding with variable name `LOGS` pointing at the same namespace
   (chat records use the `chat:` key prefix, logs use `log:`), plus
   the `LOG_READ_TOKEN` secret — see `brain/LOG-SYNC.md`. Chats also
   work if only `LOGS` is bound, but `CHATS` is the clear name.
4. Redeploy if the dashboard asks (or push any commit; GitHub pushes
   auto-redeploy). Then open the board on the workers.dev link,
   open the chat pane, and check the status line under the chat
   list: it should read **"Chats saved on server"** after a few
   seconds. Delete a test chat and refresh — it must stay deleted.

No secret/token is needed for chat storage and none is committed.

## How ownership works (no login on this host)

There is no account/login in this separate project. Each browser
generates a random device token (`studylab:board-owner-v1` in
localStorage) and chats are stored in KV under that token, so another
visitor to the link never lists your chats. Consequences:

- Same browser: chats survive refresh and IndexedDB clears.
- Different browser/device (phone vs laptop): different token,
  different server chat list for now. A pairing/login step would be
  needed to share one list across devices — not built yet.
- Clearing site data including localStorage creates a new token;
  the old server chats remain in KV under the old token.

## Protocol / limits

- `GET /api/assist-boards` lists chat metadata (id, revision,
  deleted) for the device token; `GET ?id=` returns one chat;
  `PUT ?id=` with `{ base, op, board|null }` saves or deletes
  (`board: null` = tombstone, kept forever so deletes stick).
- `base` is the revision the change was based on; a mismatch returns
  `409` and the client merges or keeps a conflict copy. `op` makes
  retries idempotent. Body cap 8 MB per chat (`413` above that).
- KV is eventually consistent: a change can take a few seconds to be
  visible from another location. The local outbox covers that gap.
