import fs from 'node:fs';
import assert from 'node:assert';
const css = fs.readFileSync(new URL('../../public/study/boardpage.css', import.meta.url), 'utf8');
const js = fs.readFileSync(new URL('../../public/study/boardpage.js', import.meta.url), 'utf8');

// Composer closes while the left drawer is open at every width (draft
// kept); inside the phone settings sheet the pane is a subpage and the
// form stays mounted.
assert.ok(css.includes('.bd.is-drawer .bd-form{opacity:0;visibility:hidden;pointer-events:none'),
  'composer hidden when drawer open');
assert.ok(js.includes('var hideForm = drawer;'), 'hide in drawer mode only');
assert.ok(js.includes('var drawer = !!S.chatsOpen && !S.mobilePage;'),
  'settings subpage is not drawer mode');
assert.ok(js.includes('form.inert = hideForm'), 'hidden composer inert');
assert.ok(js.includes('"is-pane-hidden"'), 'pane-hidden class toggled');

// Original composer design intact: appended block has no composer
// design rules (only the whole-form hide above).
const block = css.slice(css.indexOf('Pane-open composer hide'));
for (const bad of ['.bd-card{padding', '.bd-input{order', '.bd-send{', '.bd-shelf{'])
  assert.ok(!block.includes(bad), 'composer design changed: ' + bad);

// Left pane matches composer style (surface/edge/radius/shadow language).
for (const s of ['--pane-composer-bg:linear-gradient(145deg,#141414,#0a0a0a)',
  '--pane-composer-edge:#262626',
  '.bd-pane__i{min-height:60px;border-radius:16px',
  '.bd-pane__new,.bd-pane__replay,.bd-pane__nav{min-height:48px;border-radius:16px',
  'background:linear-gradient(160deg,#101010,#050505)'])
  assert.ok(css.includes(s), 'pane composer-style missing ' + s);

// Settings subviews polished: grouped cards, aligned fields/toggles/acts.
for (const s of ['#bdMobileBody .bd-pane__storage,#bdMobileBody .bd-meta-settings',
  'border-radius:20px;padding:14px',
  '.bd-pane .bd-meta-settings__row input{order:2;margin-left:auto',
  '.bd-pane .bd-log__pre{border-radius:14px;padding:12px',
  '#bdKajuBox .bd-kaju-share{min-height:50px;border-radius:14px'])
  assert.ok(css.includes(s), 'subview polish missing ' + s);

// AMOLED pure black night + picker only entered-API models.
assert.ok(css.includes('[data-theme="dark"] body.is-board,[data-theme="dark"] .bd{background:#000}'),
  'AMOLED pure black');
assert.ok(js.includes('Please enter your API in settings'), 'no-key picker label');
assert.ok(!js.includes('Meta via Cloudflare'), 'no Cloudflare model rows');

console.log('board-pane-composer: passed');
