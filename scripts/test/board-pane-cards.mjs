import fs from 'node:fs';const css=fs.readFileSync(new URL('../../public/study/boardpage.css',import.meta.url),'utf8');
for(const s of ['.bd-pane__i{','--bd-card-r:24px','.bd-composer-menu','.kc-effort-option','.dropdown-menu-item','.bd-pane__storage{','@media(max-width:899.98px)'])if(!css.includes(s))throw new Error('missing '+s);
for(const s of ['Desktop redesign (2026-12-26','@media (min-width:1024px)','.bd-board{inset:12px;border-radius:22px','.bd-chat{top:12px;right:12px;bottom:12px;width:380px','@media (min-width:1700px)'])if(!css.includes(s))throw new Error('missing desktop '+s);
for(const s of ['Mobile polish (2026-12-27','@media (max-width:1023.98px)','.bd-chat{border-radius:28px 28px 0 0','Composer card design intact'])if(!css.includes(s))throw new Error('missing mobile '+s);
const mob=css.slice(css.indexOf('Mobile polish (2026-12-27'),css.indexOf('Settings card redesign'));
for(const bad of ['.bd-card{','.bd-input{','.bd-send{','.bd-shelf{'])if(mob.includes(bad))throw new Error('composer changed '+bad);
for(const s of ['Settings card redesign (2026-12-27','.bd-set-ico{','.bd-set-toggle{','height:min(74dvh,580px)'])if(!css.includes(s))throw new Error('missing settings '+s);
const js=fs.readFileSync(new URL('../../public/study/boardpage.js',import.meta.url),'utf8');
for(const a of ['board-ai','mobile-chats','newchat','mobile-modelsettings','mobile-advanced','mobile-log','mobile-storage','mobile-kaju'])if(!js.includes('data-bd="'+a+'"')&&!js.includes('"'+a+'"'))throw new Error('missing action '+a);
if(!js.includes('bd-set-label'))throw new Error('missing settings label');
console.log('board-pane-cards PASS');

for(const s of ['Settings live-test visual fixes','.bd-shelf .bd-toolbar-dots{position:static','margin:4px 0 0','data-meta-set="top_p"','.bd-kaju-share','log:"Live log"'])if(!(css+js).includes(s))throw new Error('missing fix '+s);
if(!js.includes('"advanced"')||!js.includes('Plain chat only'))throw new Error('missing advanced/board-off');
for(const s of ['Settings subview fixes','data-page="kaju"] .bd-pane{display:none','bd-mobile-settings-head b::after{display:none','white-space:nowrap!important;font-size:12.5px'])if(!css.includes(s))throw new Error('missing subview '+s);
if(!js.includes('mb.scrollTop=0')||!js.includes('>Export</button>'))throw new Error('missing subview js');
console.log('settings-subview PASS');

for(const s of ['Settings opening position','data-page="log"] .bd-pane__list','data-page="storage"] #bdLogBox','data-page="storage"] .bd-pane__storage>.bd-chip'])if(!css.includes(s))throw new Error('missing opening '+s);
if(!js.includes('scrollIntoView({block:"start"})')||!js.includes('log:"#bdLogBox"'))throw new Error('missing opening js');
// composer restored: no design rules in settings-fix blocks
const fix=css.slice(css.indexOf('Settings live-test visual fixes'));
for(const bad of ['.bd-card{padding','.bd-input{order','.bd-card:not(.is-expanded)'])if(fix.includes(bad))throw new Error('composer design changed '+bad);
console.log('settings-opening+composer-restored PASS');
