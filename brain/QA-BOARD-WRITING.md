# Board writing and progressive native execution
User asked for paper/blackboard-style explanations, not narrow vertical columns, and actual incremental drawing/writing with optional observation. No compulsory teaching sequence or forced questions.

## Reproduction and changes
- Prior compiler wrapped long standalone text at 38 characters and used minimum 360px row width for text-only lessons. Five 260-character reverse proxy notes all landed at x=56, 399px wide, extending to y=1350.
- New page flow uses available native viewport width (scene logical units), preserves paragraph breaks, expands longer paragraphs, and lays compact notes in rows if they fit, for both graph orientations. The fixture reduced five-note content height from 1182 to 662 pixels and retained all text. Phone uses narrower reading-width; no existing objects reflow.
- Previous normal draw path appended all shapes at once, then hid/revealed opacity with the cursor. New creation path plans the accepted complete response, uses existing native visual trace (typing/drag-style previews) and performs verified individual native operations in dependency order, no bulk opacity trick. Ordinary editing/erase actions retain atomic host behavior. Native cursor is a truthful preview, not physical OS mouse input.
- Model may request optional board observation after small batches or tool actions; existing observations carry actual host receipts and distinct action IDs per round/block. No required observation or automatic model re-call unless requested. Actual incomplete responses still rejected, Stop/chat switch prevents stale mutation. Technical round/wall-clock bound protects against endless requests, not teaching order.
- Factual capability text describes optional observation only, no new pedagogical constraints.

## Legacy runtime removal
- Removed the unreachable old lesson executor, forced teacher-decision loop, repair path used only by that loop, old response processing, and five dead archived UI render bodies. The current direct native tool path and ordinary chat response remain.
- Preserved saved-chat migration and historical replay compatibility, board ownership and destructive-action permission checks, native verification, transaction rollback, cancellation, and credential redaction. No new pedagogical rules.
- Reused the native observation interface for a legacy explicit board observation marker, rather than the obsolete repair path.
- Local test status: staged native commits, 154 board-tool checks, routing, two viewport sizes, geometry, error receipts, directive cancellation, chat UI sync, and privacy passed. IndexedDB-specific tests require fake-indexeddb, not installed in this VM. SQLite server tests run separately.
- Production publication is pending; live provider tests will be distinct from synthetic host regression evidence.

## Live QA of 284580a
All four deployment checks succeeded. Muse Spark 1.3, Low, 2500 max output; four separate test chats in an isolated browser. No new conflict copies, zero unexpected Retry. First board and chat survived reload.
- Highly available web service: 27 native actions, individual drawing visible, complete broad topology plus five notes. End-of-lesson overview at 35% is small.
- URL shortener: provider responded in 14.3s with only a promise to draw, no board blocks; host did not execute anything. Not a parser or provider transport failure; no claim of completed teaching.
- CPU memory: 19 verified actions, broad topology and two explanation paragraphs. Missing the requested detailed cache/TLB miss example and page fault walkthrough, despite successful host execution.
- Quadratic equation: 20 verified actions, both methods and correct roots 3 and -1/2, checks written. Native frames overlapped because the row-flow layout ignored distinct note-only frame membership. Trace bounds f1 y58..406, f2 y342..630, f3 y454..828. Reproduction based on actual note groups now tests native bounds at desktop/mobile.
- Follow-up frame fix: separate exclusive note-section frames with a 140 logical-pixel gutter and accurate member bounds. Native tests pass. The separate local no-action receipt/status and factual tool-contract change was blocked by automated publishing review due to remaining legacy machinery/reset concerns in boardpage.js; it is NOT included in this release. No automatic pedagogical retry or prescribed sequence. Real provider remains autonomous and may choose insufficient content; no claim of guaranteed performance.
