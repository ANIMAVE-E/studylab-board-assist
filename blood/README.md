# Blood WASM board-tools core

`layout.blood` is an exact replica of the JS barycenter layer-ordering
sweeps in `public/study/boarddsl.js`, compiled to WebAssembly and
embedded (base64) in `public/study/bloodlayout.js`.

Used only for large diagrams (>80 nodes incl. dummy nodes), behind a
feature flag (`localStorage sl.bloodLayout=0` or
`window.SL_BLOOD_LAYOUT=false` disables). Any failure falls back to JS.

Rebuild (blood 0.0.28):
```
cd blood && blood test && blood build --target wasm32-unknown-unknown --emit cdylib --opt s -o layout.wasm
```
then re-embed layout.wasm base64 into public/study/bloodlayout.js.
Verify: `node scripts/test/blood-layout.mjs` (identical geometry).

PR51 exports: `gutter_off`, `channel_clamp`, `port_offsets` (arrow routing),
`overlap_pairs` (geometry verify), `centres` + `scene_bounds` (awareness/minimap),
`revision_hash` (DSL/scene revision). Fixed-point x100, identical to JS,
JS fallback on any failure. Tests: `node scripts/test/blood-layout.mjs` (13/13).
