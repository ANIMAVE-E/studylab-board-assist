import assert from 'node:assert';import fs from 'node:fs';
const js=fs.readFileSync('public/study/boardpage.js','utf8'),css=fs.readFileSync('public/study/boardpage.css','utf8');
for(const c of ['.bd-fab','.bd-chat','.bd-coords','.main-menu-trigger','.welcome-screen-center'])assert(css.includes(c),c);
assert(css.includes('Clean board'),'clean css');
assert(js.includes('bdMinimapToggle')&&js.includes('bdConnectChip'),'minimap toggle + connect chip');
assert(js.includes('/api/connector/next')&&js.includes('kajuPollStart'),'bridge intact');
console.log('board-clean: passed');
assert(css.includes('Bottom toolbar back')&&css.includes('.App-bottom-bar{display:flex!important}'),'bottom toolbar back');
assert(js.includes('kajuShare(true)')&&!js.includes('cc.remove()'),'connect chip always, tap copies link');
