// Bridge anchor/dedupe/readout wiring (2026-12-29 user order).
import fs from 'fs'; import assert from 'assert';
const bp = fs.readFileSync(new URL('../../public/study/boardpage.js', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../../public/study/boardpage.css', import.meta.url), 'utf8');
const relay = fs.readFileSync(new URL('../../connector-relay.js', import.meta.url), 'utf8');
// Anchor captured at receipt, not execution; user pan/zoom cannot move it.
assert(bp.includes('kajuCaptureAnchor(m.command)'), 'ws receipt captures anchor');
assert(bp.includes('kajuCaptureAnchor(cmd)'), 'poll receipt captures anchor');
assert(bp.includes('anchor:anchorInfo.anchor'), 'drawing uses captured anchor');
assert(!bp.includes('allowClearAll:true,anchor:kajuAnchor()'), 'no execution-time anchor');
// Client dedupe by nonce.
assert(bp.includes('kajuSeenNonce(cmd.nonce||cmd.id)'), 'client dedupes redelivery');
// Anchored drawing bounds + arrows exposed in state.
assert(bp.includes('anchoredDrawing:S.kajuDrawing'), 'state exposes anchoredDrawing');
assert(bp.includes('S.kajuDrawing.bounds='), 'bounds recorded');
assert(bp.includes('S.kajuDrawing.arrows='), 'arrow coords recorded');
// Coordinate readout below undo/redo.
assert(bp.includes('id="bdCoords"') || bp.includes('box.id="bdCoords"'), 'readout element');
assert(bp.includes('.undo-redo-buttons'), 'readout positions under undo/redo');
assert(css.includes('.bd-coords{'), 'readout style');
// Relay idempotency + slim state.
assert(relay.includes('deduped: true'), 'relay dedupes same nonce+dsl');
assert(relay.includes('delete out.live.elements'), 'default state slimmed');
console.log('PASS board-bridge-anchor');
