import fs from 'node:fs';const css=fs.readFileSync(new URL('../../public/study/boardpage.css',import.meta.url),'utf8');
for(const s of ['.bd-pane__i{','--bd-card-r:24px','.bd-composer-menu','.kc-effort-option','.dropdown-menu-item','.bd-pane__storage{','@media(max-width:899.98px)'])if(!css.includes(s))throw new Error('missing '+s);
for(const s of ['Desktop redesign (2026-12-26','@media (min-width:1024px)','.bd-board{inset:12px;border-radius:22px','.bd-chat{top:12px;right:12px;bottom:12px;width:380px','@media (min-width:1700px)'])if(!css.includes(s))throw new Error('missing desktop '+s);
console.log('board-pane-cards PASS');
