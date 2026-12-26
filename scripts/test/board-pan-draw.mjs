// Pan/zoom while drawing: camera move is viewing, not an edit.
import fs from 'fs'; import vm from 'vm'; import assert from 'assert';
const bp = fs.readFileSync(new URL('../../public/study/boardpage.js', import.meta.url), 'utf8');
assert(!bp.includes('S.manualNavAt = Date.now();\n            clearNativeVisual'));
assert(bp.includes('tx.traceStartedAt'));
assert(!bp.includes('Pan once to the action'));
assert(bp.includes('!(S.manualNavAt > turnStartedAt)')); // no fit yank after manual nav
assert(bp.includes('anchor:ctx.anchor'));
const src = fs.readFileSync(new URL('../../public/study/boarddsl.js', import.meta.url), 'utf8');
const ctx = { window: {}, console }; ctx.window = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
const D = ctx.SLBoardDSL; assert(D);
let els = [{ id:'old', type:'rectangle', x:0, y:0, width:200, height:80, version:1,
  customData:{slOwner:'teacher'} }];
const nb = D.createNativeBoard({ getElements:()=>els,
  getAppState:()=>({width:900,height:700,zoom:{value:1},scrollX:-5000,scrollY:-5000}),
  appendSkeletons:sk=>{els=els.concat(sk)}, updateScene:u=>{if(u.elements)els=u.elements} },
  { trustedSkeleton:true, getContext:()=>({teacherIds:['old']}) });
const compiled = D.compile('title: New\nbox[Hello]');
const plan = nb.planCompiled(compiled, { anchor:{x:5000,y:5000} });
assert(plan.ok, JSON.stringify(plan.error||{}));
const skels = plan.actions.map(a=>a.payload&&a.payload.skeleton).filter(Boolean);
assert(skels.length && skels.every(e=>e.x>=4900 && e.y>=4900),
  'anchored at ask-time visible area: '+JSON.stringify(skels.map(e=>[e.id,e.x,e.y])));
console.log('PASS board-pan-draw');
