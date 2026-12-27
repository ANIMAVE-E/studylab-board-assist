import fs from 'node:fs';
import assert from 'node:assert';
const css = fs.readFileSync(new URL('../../public/study/boardpage.css', import.meta.url), 'utf8');
const js = fs.readFileSync(new URL('../../public/study/boardpage.js', import.meta.url), 'utf8');

// Full-height left overlay drawer, ~82% on phones, slide in/out.
for (const s of [
  '.bd > .bd-pane{position:fixed;z-index:96;top:0;bottom:0;left:0;',
  'width:min(82vw,360px);height:100dvh',
  'transform:translateX(-105%)',
  '.bd.is-drawer > .bd-pane{visibility:visible;transform:translateX(0);',
  '.bd.is-drawer > .bd-pane-scrim{opacity:.45;pointer-events:auto}',
  '[data-theme="dark"] .bd > .bd-pane{background:#000', // AMOLED night
  'font-size:27px;font-weight:750', // big Study Lab title
  '.bd > .bd-pane .bd-pane__new,.bd > .bd-pane .bd-pane__nav{min-height:58px;',
  '.bd > .bd-pane .bd-pane__i{min-height:58px;',
  '[data-theme="dark"] .bd > .bd-pane .bd-pane__i.is-on{background:#232323}', // active pill
  '.bd-drawer__bottom{position:sticky;bottom:0;',
  '.bd-drawer__search{flex:1;',
  '#bdMobileBody .bd-drawer-only{display:none!important}', // settings sheet clean
  // top overlap: sheet/card below native top bar, Stop pill never clips
  'height:min(88dvh,720px,calc(100dvh - 140px - env(safe-area-inset-top,0px)))',
  '.bd-mobile-settings-head #bdMobileStop{flex:none;white-space:nowrap;',
]) assert.ok(css.includes(s), 'drawer css missing ' + s);

// Markup + handlers: title, bottom gear/Search/compose, shelf trigger,
// search filter, every old pane function still present.
for (const s of [
  '<b>Study Lab</b>',
  'data-bd="drawer-settings"',
  'id="bdPaneSearch" type="search" placeholder="Search"',
  'bd-drawer__compose" data-bd="newchat"',
  'bd-mobile-drawer" data-bd="chats"',
  'S.paneSearch = e.target.value; paintChats();',
  'No chats match your search.',
  'id="bdChatList"', 'id="bdApiKeys"', 'id="bdMetaSettings"', 'id="bdLogBox"',
  'data-bd="openchat"', 'data-bd="renamechat"', 'data-bd="delchat"',
  'data-bd="export-chats"', 'data-bd="import-chats"',
  'S.chatsOpen = false; // left drawer starts closed',
]) assert.ok(js.includes(s), 'drawer js missing ' + s);

// Composer design untouched by the drawer block: only whole-form hide.
const block = css.slice(css.indexOf('Left drawer (2026-12-27'));
for (const bad of ['.bd-card{padding', '.bd-input{', '.bd-send{', '.bd-shelf{'])
  assert.ok(!block.includes(bad), 'composer design changed: ' + bad);

console.log('board-drawer: passed');
