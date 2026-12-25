import assert from 'node:assert/strict';
import fs from 'node:fs';
import {performance} from 'node:perf_hooks';
await import('../../public/study/board-awareness.js');
await import('../../public/study/boarddsl.js');
const A=globalThis.SLBoardAwareness, DSL=globalThis.SLBoardDSL;
const box=(id,x,y,w=120,h=60,extra={})=>({id,type:'rectangle',x,y,width:w,height:h,...extra});
const a=box('aws',-420,120,160,80,{strokeColor:'#ffffff',backgroundColor:'#dddddd'});
const b=box('lambda',260,310,130,60,{angle:Math.PI/4});
const label={id:'aws-label',type:'text',x:-410,y:145,width:100,height:24,text:'AWS',containerId:'aws'};
const edge={id:'edge-a-b',type:'arrow',x:-260,y:160,width:520,height:180,points:[[0,0],[520,0],[520,180]],startBinding:{elementId:'aws'},endBinding:{elementId:'lambda'},strokeStyle:'dashed'};
const edgeLabel={id:'edge-label',type:'text',x:0,y:140,width:120,height:30,text:'invokes',customData:{slLabelFor:'edge-a-b'}};
const scene=[a,b,label,edge,edgeLabel,box('deleted',0,0,10,10,{isDeleted:true}),box('pulse',0,0,10,10,{customData:{slPulse:true}})];
const desktop=A.viewport({width:1360,height:936,offsetLeft:12,offsetTop:20,zoom:{value:.6},scrollX:520,scrollY:100},{left:12,top:20,width:1360,height:936},{top:70,right:594,bottom:70,left:20});
const mobile=A.viewport({width:443,height:800,offsetLeft:0,offsetTop:0,zoom:{value:1},scrollX:0,scrollY:0}, {width:443,height:800},{top:70,right:16,bottom:280,left:16});
assert.equal(desktop.usable.w,746);
for (const v of [desktop,mobile]) {
  const focus=A.fit(A.targetElements(scene,['aws','lambda']),v,{minZoom:.1,maxZoom:1.1});
  assert(focus.fits);
  const next={...v,zoom:focus.zoom,scrollX:focus.scrollX,scrollY:focus.scrollY};
  const rect=A.screenRect(focus.bounds,next), u=v.usable;
  assert(rect.x>=u.x-.01 && rect.y>=u.y-.01 && rect.x+rect.w<=u.x+u.w+.01 && rect.y+rect.h<=u.y+u.h+.01);
  assert(focus.zoom<=1.1);
  const ring=A.laserRing(A.bounds(a),next,9);
  const sr=A.screenRect(A.bounds(a),next);
  assert(Math.abs(ring.cx-sr.x-sr.w/2)<.01);
  assert(Math.abs(ring.cy-sr.y-sr.h/2)<.01);
}
assert(A.bounds(b).w>b.width);
assert(A.targetElements(scene,['aws','lambda']).some(e=>e.id==='edge-a-b'));
assert(A.targetElements(scene,['aws']).some(e=>e.id==='aws-label'));
const full=A.describe(scene,{selectedElementIds:{aws:true}},desktop,'all');
assert.equal(full.total,5);assert.match(full.text,/aws:rectangle "AWS" @-420,120 160x80/);
assert.match(full.text,/endpoints=aws->lambda/);assert.match(full.text,/path\(relative\)=/);
assert.match(full.text,/stroke=#ffffff/);assert.match(full.text,/screen=/);assert.match(full.text,/zoom=0\.6/);
assert(!full.text.includes('deleted:'));assert(!full.text.includes('pulse:'));
assert.match(A.describe(scene,{},mobile,'ids edge-a-b').text,/labelFor=edge-a-b/);
assert.match(A.describe(scene,{},mobile,'ids missing').text,/Unknown ids: missing/);
assert.match(A.describe(scene,{},desktop,'selection').text,/matched=0/);
const huge=Array.from({length:700},(_,i)=>box('n'+i,i%20*225,Math.floor(i/20)*150,70,40,{text:'node '+i}));
const start=performance.now();const p1=A.describe(huge,{},mobile,'all',{budget:3000});const p2=A.describe(huge,{},mobile,'page 2',{budget:3000});
assert(p1.pages>2);assert.equal(p2.page,2);assert.match(p1.text,/700 live elements/);
assert.match(A.describe(huge,{},mobile,'ids n699').text,/n699:rectangle/);
const pageIds=new Set();
for(let page=1;page<=p1.pages;page++)for(const m of A.describe(huge,{},mobile,'page '+page,{budget:3000}).text.matchAll(/^n(\d+):rectangle/gm))pageIds.add(Number(m[1]));
assert.equal(pageIds.size,700);
console.log('700-element read (two pages) '+(performance.now()-start).toFixed(0)+'ms including complete pagination verification');
const overlap=A.describe([box('one',0,0),box('two',10,10)],{},mobile,'all');
assert.match(overlap.text,/one \/ two: overlapping bounds/);
const offset=A.viewport({width:800,height:600,offsetLeft:100,offsetTop:50,zoom:{value:2},scrollX:-16,scrollY:8},{left:80,top:20,width:900,height:700},{left:40,top:40,right:100,bottom:140});
assert.equal(offset.usable.x,20);const rr=A.laserRing(A.bounds(a),offset,0), sr=A.screenRect(A.bounds(a),offset);
assert.equal(rr.cx,sr.x+sr.w/2+20);assert.equal(rr.cy,sr.y+sr.h/2+30);
const far=A.fit([box('far',0,0,1e6,1e6)],mobile);assert.equal(far.fits,false);
// Real DSL: existing exact targets (no artificial new shapes), one group focus.
const calls=[]; const live=[a,b,label,edge,edgeLabel];
const nb=DSL.createNativeBoard({getElements:()=>live,getAppState:()=>({width:1360,height:936,zoom:{value:1}}),
  updateScene:()=>{},focus:ids=>calls.push(['focus',ids]),highlight:(id,kind)=>calls.push(['highlight',id,kind])},{trustedSkeleton:true});
const compiled=DSL.compile('zoom: aws, lambda\nlaser: aws',{knownIds:live.map(x=>x.id)});
assert.equal(compiled.errors.length,0);assert.equal(compiled.all.length,0);
const plan=nb.planCompiled(compiled,{turnId:'t1'});assert(plan.ok,JSON.stringify(plan));
assert.equal(plan.actions.filter(x=>x.op==='focus').length,1);
assert.deepEqual(plan.actions.find(x=>x.op==='focus').payload.ids,['aws','lambda']);
assert.equal(plan.actions.find(x=>x.op==='highlight').payload.kind,'laser');
const result=nb.applyCompiled(compiled,{turnId:'t1'});
assert(result.ok,JSON.stringify(result.results?.map(r=>r.error)));assert.deepEqual(calls,[['focus',['aws','lambda']],['highlight','aws','laser']]);
const src=fs.readFileSync(new URL('../../public/study/boardpage.js',import.meta.url),'utf8');
const block=src.slice(src.indexOf('  function compileBlocks('),src.indexOf('  // Chat vs board captions'));
const compileBlocks=new Function('window','S','sceneElements','stripPageTags',block+';return compileBlocks;')({SLBoardDSL:DSL},{dsl:''},()=>live,x=>x);
assert.equal(compileBlocks('[[draw]]\nzoom: aws, lambda\nlaser: aws\n[[/draw]]',{boardMode:true}).lessons.length,1);
assert.equal(compileBlocks('[[draw]]\nlaser: missing\n[[/draw]]',{boardMode:true}).lessons.length,0);
assert(src.includes('boardObservationScope:scope'));
assert(src.includes('No screenshot is needed'));
assert(src.includes('S.turnGen===turn&&S.mountGen===mount'));
assert(src.includes('SIMPLE CHAT (2026-12-24)'));assert(src.includes('body.teacherLoop = false'));
// Viewport awareness: what part of the board the user is looking at.
const lookScene=[box('centre',180,270,80,60,{text:'Centre box'}),box('edge',400,300,120,60),
  box('far-left',-900,300),box('far-below',180,2000),box('sel-off',180,-900)];
const look=A.describe(lookScene,{selectedElementIds:{'sel-off':true}},mobile,'all');
assert.match(look.text,/User is looking at: visible scene area x=16,y=70 size 411x450/);
assert.match(look.text,/screen centre at scene 222,295, zoom 100%/);
assert.match(look.text,/2 of 5 elements are on screen \(1 fully, 1 partly cut off\); 3 off screen \(left 1, above 1, below 1\)/);
assert.match(look.text,/At screen centre: centre:rectangle "Centre box"/);
assert.match(look.text,/On screen now, nearest centre first: centre:rectangle "Centre box"; edge:rectangle \(partly cut off\)/);
assert.match(look.text,/Selected: sel-off \(off screen\)/);
const emptyLook=A.describe([box('far',5000,5000)],{},mobile,'viewport');
assert.match(emptyLook.text,/0 of 1 elements are on screen/);
assert.match(emptyLook.text,/At screen centre: empty canvas/);
assert.match(emptyLook.text,/Nothing is drawn in the visible area/);
// Seeing question: answer scope = only visible/marked area.
for(const q of ['What am I seeing right now?','what am I looking at','What is on my screen?','describe what is visible','main kya dekh raha hu','screen par kya dikh raha hai'])
  assert.equal(A.seeingQuestion(q),true,q);
for(const q of ['Draw a tree','Explain AWS','What is photosynthesis?','look at the whole board and summarise'])
  assert.equal(A.seeingQuestion(q),false,q);
const vpOnly=A.describe(lookScene,{},mobile,'viewport');
assert.match(vpOnly.text,/Answer scope: this observation contains ONLY the visible\/marked area/);
assert(!vpOnly.text.includes('far-left:rectangle'),'off-screen element detail leaked');
assert(src.includes('seeingQuestion(q)'));
assert(src.includes('scope=viewport-only'));
console.log('PASS native observation, full paged coverage, exact IDs, geometry, two viewport sizes, offset laser, group camera, action-only DSL, simple chat remains');
