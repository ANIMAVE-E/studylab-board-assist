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
