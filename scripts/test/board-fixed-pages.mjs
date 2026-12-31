// Fixed A4 pages: placement inside page, full -> new page, scale to fit.
import assert from 'node:assert/strict';
import fs from 'node:fs';
await import('../../public/study/boarddsl.js');
const D = globalThis.SLBoardDSL;
assert.equal(D.PAGE_W,1600); assert.equal(D.PAGE_H,2263);
function board(els){ return D.createNativeBoard({getElements:()=>els,getAppState:()=>({width:900,height:700,scrollX:99999,scrollY:99999,zoom:{value:0.1}}),appendSkeletons:sk=>{els.push(...sk)},updateScene:u=>{if(u.elements)els.splice(0,els.length,...u.elements)}},{trustedSkeleton:true,getContext:()=>({teacherIds:els.map(e=>e.id)})}); }
function bounds(acts){let b=[1e9,1e9,-1e9,-1e9];for(const a of acts){const s=a.payload&&a.payload.skeleton;if(!s)continue;
 b[0]=Math.min(b[0],s.x);b[1]=Math.min(b[1],s.y);b[2]=Math.max(b[2],s.x+(s.width||0));b[3]=Math.max(b[3],s.y+(s.height||0));}return b;}
// empty board -> page 1 top-left margin, inside page
let plan=board([]).planCompiled(D.compile('title: T\na[Alpha]\nb[Beta]\na -> b'),{anchor:{x:-7000,y:-10000}});
let b=bounds(plan.actions); assert.equal(plan.page,0);
assert(b[0]>=56&&b[1]>=56&&b[2]<=D.PAGE_W-56&&b[3]<=D.PAGE_H-56,JSON.stringify(b));
// page 1 nearly full -> page 2
let filler=[{id:'old',type:'rectangle',x:56,y:56,width:800,height:2100,isDeleted:false,label:{text:'Old'}}];
plan=board(filler).planCompiled(D.compile('x[Xray]\ny[Yankee]\nx -> y'),{});
b=bounds(plan.actions); assert.equal(plan.page,1,JSON.stringify(b));
assert(b[1]>=D.PAGE_H+D.PAGE_GAP+56&&b[3]<=(D.PAGE_H+D.PAGE_GAP)+D.PAGE_H-56,JSON.stringify(b));
// scattered old work outside pages does not drag placement
plan=board([{id:'far',type:'rectangle',x:-7000,y:-10000,width:300,height:200,isDeleted:false,label:{text:'Far'}}])
 .planCompiled(D.compile('p[Papa]\nq[Quebec]\np -> q'),{});
assert.equal(plan.page,0); b=bounds(plan.actions); assert(b[0]>=0&&b[1]>=0,JSON.stringify(b));
// nav + minimap fixed bounds in page code
const page=fs.readFileSync(new URL('../../public/study/boardpage.js',import.meta.url),'utf8');
assert(page.includes('bd-pages')&&page.includes('ensurePageFrames')&&page.includes('slPage'));
assert(page.includes('Minimap bounds are the fixed pages'));
console.log('PASS board-fixed-pages');
