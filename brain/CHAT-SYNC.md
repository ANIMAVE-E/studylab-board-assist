# Board chat backup and consistency

Local IndexedDB is the default. Choose **Enable cloud backup** in Chats to
copy existing chats and their board scenes to the server, and keep them
backed up. Pause stops further network writes and leaves the local data
available. The previously uploaded server copy is not erased by pausing.
The separate LOGS binding does not enable chat backup.

The Worker routes /api/assist-boards to the SQLite-backed BoardChatStore
Durable Object provisioned by the Wrangler migration. A browser-generated
random bearer token isolates each device. This is not account authentication
or automatic cross-device syncing: export chats to retain a portable copy.
Losing the browser token means losing access to that device's remote copy.

Writes use transactional revision comparison, persistent deletion tombstones,
and identical-operation replay detection. Local outbox updates are atomic.
A stale edit cannot resurrect a deleted chat; conflicting genuine edits may
be recovered separately. Network failures use backoff; oversized writes remain
local. Limits are 4 MB per request, 24 MB and 400 records per device, 128 MB
and 512 device owners globally; write rate limits protect the service.
No model API requests are required for backup.

Offline regression:
- node scripts/test/board-server.mjs
- node scripts/test/meta-playground.mjs
- node scripts/test/pr-log-privacy.mjs
- Install fake-indexeddb in an isolated test directory, then run
  BOARD_TEST_DEPS=/path/to/test-deps node scripts/test/board-local-sync.mjs
