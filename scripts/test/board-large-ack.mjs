import assert from 'node:assert/strict';
await import('../../public/study/boarddsl.js');
const D=SLBoardDSL;
function make(wrong=false){
  let scene=Array.from({length:180},(_,i)=>({id:'old'+i,type:'rectangle',x:(i%12)*180,y:Math.floor(i/12)*120,width:120,height:60,version:1}));
  // Both endpoints are outside the 80-object compact observation.
  scene.push({id:'lateA',type:'rectangle',x:0,y:2200,width:120,height:60,version:1},{id:'lateB',type:'rectangle',x:360,y:2200,width:120,height:60,version:1});
  const board=D.createNativeBoard({getElements:()=>scene,getAppState:()=>({width:1024,height:640,zoom:{value:.65},scrollX:0,scrollY:0}),appendSkeletons:sk=>{for(const e of sk){scene.push({...structuredClone(e),version:1,...(e.start?{startBinding:{elementId:wrong?'old0':e.start.id}}:{}),...(e.end?{endBinding:{elementId:e.end.id}}:{})})}},updateScene:u=>{if(u.elements)scene=structuredClone(u.elements)}},{trustedSkeleton:true});
  return {board,scene:()=>scene};
}
for(const wrong of [false,true]){
  const {board,scene}=make(wrong);
  assert(!board.observe().elements.some(x=>x.id==='lateA'));
  const result=board.execute({actionId:'late-connector',turnId:'run',expectedRevision:board.revision(),op:'connect',payload:{id:'lateEdge',from:'lateA',to:'lateB',style:'solid'}});
  assert.equal(result.ok,!wrong,JSON.stringify(result.error));
  if(!wrong){assert(result.observation.evidence.relations.some(r=>r.id==='lateEdge'&&r.from==='lateA'&&r.to==='lateB'));assert(scene().some(e=>e.id==='lateEdge'));}
}
console.log('PASS large scene exact late-edge acknowledgment, real wrong binding fails closed');
