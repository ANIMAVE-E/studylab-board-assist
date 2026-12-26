import fs from 'fs';const css=fs.readFileSync('public/study/boardpage.css','utf8'),js=fs.readFileSync('public/study/boardpage.js','utf8');
const ok=(n,c)=>{if(!c)throw new Error(n);console.log('ok',n)};
ok('more-tools z96',css.includes('z-index:96'));
ok('vertical dots',js.includes('cx="12" cy="5" r="2.4"'));
ok('log visible',css.includes('#bdMobileBody .bd-log__pre{min-height:120px'));
ok('picker align',css.includes('.bd-form .bd-modelpop{right:0!important'));
ok('kaju connect',js.includes('Connect Kaju')&&js.includes('/api/connector/next')&&js.includes('SLB1:'));
