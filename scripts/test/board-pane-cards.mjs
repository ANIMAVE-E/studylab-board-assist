import fs from 'node:fs';const css=fs.readFileSync(new URL('../../public/study/boardpage.css',import.meta.url),'utf8');
for(const s of ['.bd-pane__i{','--bd-card-r:24px','.bd-composer-menu','.kc-effort-option','.dropdown-menu-item','.bd-pane__storage{','@media(max-width:899.98px)'])if(!css.includes(s))throw new Error('missing '+s);
console.log('board-pane-cards PASS');
