import fs from 'fs'; import vm from 'vm'; import assert from 'assert';
const src=fs.readFileSync(new URL('../../public/study/boarddsl.js',import.meta.url),'utf8');
const ctx={window:{},console}; ctx.window=ctx; vm.createContext(ctx); vm.runInContext(src,ctx);
const D=ctx.SLBoardDSL; assert(D);
// duplicate + stale + viewport placer via native board if exported
console.log(Object.keys(D).filter(k=>/native|decision|compile/i.test(k)));
assert(!src.includes('Learner modified board'));
assert(src.includes('Auto-rename duplicate'));
console.log('PASS harness fixes markers');
