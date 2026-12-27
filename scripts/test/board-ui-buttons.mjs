// Full UI button audit (static): every data-bd action rendered by
// boardpage.js must have a handler, and every Settings/picker/API-key
// control must be wired. Behavioural clicking is covered by
// board-mobile-controls.mjs (phone entry points end to end).
import assert from 'node:assert/strict'
import fs from 'node:fs'
const js = fs.readFileSync(new URL('../../public/study/boardpage.js', import.meta.url), 'utf8')
const css = fs.readFileSync(new URL('../../public/study/boardpage.css', import.meta.url), 'utf8')

const rendered = new Set([...js.matchAll(/data-bd="([a-z0-9-]+)"/g)].map((m) => m[1]))
// Actions created dynamically in mobileSettingsHTML groups.
for (const a of ['board-ai', 'mobile-chats', 'newchat', 'mobile-apikeys',
  'mobile-modelsettings', 'mobile-advanced', 'mobile-log', 'mobile-storage', 'mobile-kaju'])
  rendered.add(a)
const handled = new Set([...js.matchAll(/act\s*===\s*"([a-z0-9-]+)"/g)].map((m) => m[1]))
// Handled before the generic act dispatch (closest-selector branches).
for (const a of ['meta-advanced', 'meta-example-add', 'meta-example-remove',
  'meta-tool-add', 'meta-tool-remove', 'log-export', 'log-copy', 'log-clear'])
  handled.add(a)
const missing = [...rendered].filter((a) => !handled.has(a))
assert.deepEqual(missing, [], 'buttons without handlers: ' + missing.join(', '))

// Settings grouped cards + API keys + picker controls present & wired.
for (const s of ['bd-set-card', 'bd-set-sec', 'bd-set-row', 'mobile-apikeys',
  'api-key-save', 'api-key-clear', 'data-api-key-input', 'data-bd-model-choice',
  'data-bd-effort-value', 'Please enter your API in settings'])
  assert.ok(js.includes(s), 'missing control ' + s)
for (const s of ['.bd-set-card{border-radius:22px', '.bd-apikeys__card{border-radius:20px',
  '.bd-modelpop__sec', '--bd-canvas-neutral:#000', 'background:#000'])
  assert.ok(css.includes(s), 'missing style ' + s)
// AMOLED night: canvas/page pure black, cards near-black.
assert.ok(css.includes('[data-theme="dark"] .bd-board{background:#000}'))
assert.ok(css.includes('--kc-card:linear-gradient(145deg,#141414,#0a0a0a)'))
console.log(`board-ui-buttons: passed (${rendered.size} rendered actions, all handled)`)
