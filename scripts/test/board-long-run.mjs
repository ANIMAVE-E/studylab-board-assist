// One fresh synthetic long lesson, using the actual native host animation and
// verified action engine. No external model or API key. The DOM stand-in
// exercises the cursor timing, not browser visual fidelity.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker,{BoardChatStore} from '../../worker.js';
await import('../../public/study/boarddsl.js');
const D=SLBoardDSL, bp=fs.readFileSync(new URL('../../public/study/boardpage.js',import.meta.url),'utf8');
const quick=process.argv.includes('--quick'), start=Date.now(), maxRounds=Number(process.argv.find(x=>x.startsWith('--rounds='))?.split('=')[1])||0;
const ids=new Set(), seen=new Set(), msgs=[], logs=[], owner=crypto.randomUUID(), chatId='soak-fresh';
let els=[{id:'learner-note',type:'text',text:'Student note: preserve this',x:0,y:0,width:250,height:40,version:1}], writes=0;
const app={width:1280,height:800,zoom:{value:1},scrollX:0,scrollY:0,selectedElementIds:{}};
class Node {
  constructor(){this.style={};this.children=[];this.attrs={};}
  appendChild(n){n.parentNode=this;this.children.push(n);return n;}
  remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(n=>n!==this);}
  setAttribute(k,v){this.attrs[k]=v;}
  getBoundingClientRect(){return {left:0,top:0,width:1280,height:800};}
}
const host=new Node(), document={createElement:()=>new Node(),createElementNS:()=>new Node()};
const api={getElements:()=>els,getAppState:()=>app,appendSkeletons:(sk)=>{
  assert.equal(sk.length,1,'incremental native commit');
  writes++;
  for(const x of sk){assert(!els.some(e=>e.id===x.id),'duplicate native id');ids.add(x.id);
    els.push({...structuredClone(x),version:1,...(x.start?{startBinding:{elementId:x.start.id}}:{}),...(x.end?{endBinding:{elementId:x.end.id}}:{})});}
},updateScene:u=>{if(u.elements)els=structuredClone(u.elements);if(u.appState)Object.assign(app,u.appState);}};
const nb=D.createNativeBoard(api,{trustedSkeleton:true,deferAck:true,getContext:()=>({teacherIds:[...ids]})});
const S={el:{querySelector:()=>host},api,manualNavAt:0,learnerEditAt:0};
const source=bp.slice(bp.indexOf('  async function performNativeTools('),bp.indexOf('  function failAsk('));
const delta=bp.slice(bp.indexOf('  function nativeIndex('),bp.indexOf('  function rollbackNativeChanges('));
const visuals=bp.slice(bp.indexOf('  function clearNativeDrafts('),bp.indexOf('  function finishNativeTxn('));
const drawing=bp.slice(bp.indexOf('  function mobileDrawingStarted('),bp.indexOf('  function submitComposerInput('));
const run=new Function('S','window','document','rawApi','chromeInsets','geomOf','nativeSnapshot','cloneJSON','setStatus','paintMobileComposer',delta+visuals+drawing+source+';return {performNativeTools,clearNativeVisual};')(S,{matchMedia:()=>({matches:quick}),SLBoardDSL:D},document,()=>api,()=>({left:80,right:260,top:40,bottom:80}),id=>els.find(e=>e.id===id&&!e.isDeleted),()=>structuredClone(els),v=>structuredClone(v),s=>logs.push(s),()=>{});
const sql=new DatabaseSync(':memory:');sql.exec('CREATE TABLE t(k text primary key,v text not null)');
const kv={get:k=>{const r=sql.prepare('select v from t where k=?').get(k);return r?JSON.parse(r.v):undefined;},put:(k,v)=>sql.prepare('insert into t values(?,?) on conflict(k) do update set v=excluded.v').run(k,JSON.stringify(v)),delete:k=>sql.prepare('delete from t where k=?').run(k),list:({prefix='',startAfter='',limit=1000}={})=>new Map(sql.prepare('select k,v from t where k like ? and k>? order by k limit ?').all(prefix+'%',startAfter,limit).map(r=>[r.k,JSON.parse(r.v)]))};
const store=new BoardChatStore({storage:{kv,transactionSync(fn){sql.exec('begin immediate');try{const v=fn();sql.exec('commit');return v;}catch(e){sql.exec('rollback');throw e;}}}});
const env={ASSETS:{fetch:()=>new Response('asset')},CHAT_STORE:{idFromName:x=>x,get:()=>({fetch:r=>store.fetch(r)})}};
const req=(method,id,body)=>worker.fetch(new Request('https://fixture.test/api/assist-boards?id='+id,{method,headers:{'x-board-owner':owner,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),env);
let revision=0;
const sections=['DNS resolution','TLS handshake','CDN edge caching','Load balancing','API gateway','Authentication service','Database replication','Connection pooling','Distributed cache','Message queue','Event consumer','Idempotency','Rate limiting','Sharding','Backpressure','Circuit breaker','Observability','Failure recovery','Regional failover','Data consistency','Capacity planning','Latency budget','Storage durability','Scaling bottlenecks','Cache invalidation','Request tracing','Disaster recovery','Deployment strategy','Schema migration','Security boundaries','Cost controls','Architecture recap'];
for(let i=0;i<(maxRounds|| (quick?2:sections.length));i++){
  const p='s'+i, topic=sections[i], before=Date.now();
  const concepts=[topic+' request',topic+' router',topic+' controller',topic+' worker',topic+' storage',topic+' response'];
  const lines=['layout: lr',...concepts.map((x,j)=>p+'n'+j+'['+x+']'),...concepts.slice(1).map((_,j)=>p+'n'+j+' -> '+p+'n'+(j+1)),
    'text '+p+'note1['+topic+': the client requests a resource; the next boundary must validate input before passing the request onward.]',
    'text '+p+'note2[Measure latency across this boundary, including queueing time, network time and service execution. Retries must preserve the original request identity.]',
    'text '+p+'note3[Design for failure: isolate slow components, observe actual capacity, and recover only the work that did not complete.]',
    'text '+p+'note4[Example: compare the happy path with a timeout; the storage state and the response must agree before claiming success.]'];
  const compiled=D.compile(lines.join('\n'),{paperWidth:i%2?440:850,knownIds:els.map(e=>e.id)});
  assert.equal(compiled.errors.length,0,JSON.stringify(compiled.errors));
  const plan=nb.planCompiled(compiled,{turnId:'long-run',actionIdPrefix:'long-r'+i});
  assert(plan.ok,JSON.stringify(plan.errors||plan.error));
  for(const a of plan.actions){assert(!seen.has(a.actionId));seen.add(a.actionId);}
  const tx={changes:[],actionIds:{},unsettled:false};
  const result=await run.performNativeTools(nb,{actions:plan.actions,expectedRevision:plan.revision,turnId:'long-run'},tx,()=>true,start);
  if(!result.ok){const bad=result.results.find(x=>!x.ok);console.error(JSON.stringify({round:i+1,bad,planned:plan.actions.find(a=>bad?.actionId?.endsWith(a.actionId)),relevant:els.filter(e=>e.id.includes('s'+i+'n')||e.id.includes('s'+i+'note'))}));}
  assert(result.ok,JSON.stringify(result.results?.map(x=>x.error)));run.clearNativeVisual(tx);
  assert.equal(host.children.length,0,'one transaction leaves no ghost cursor');
  assert(els.some(e=>e.id==='learner-note'&&e.text==='Student note: preserve this'));
  assert(els.some(e=>e.id===p+'note4'));
  msgs.push({mid:'turn'+i,r:'a',t:topic,boardFeedback:{status:'applied',changes:result.appliedIds.length}});
  const board={id:chatId,t:'Long fresh lesson',u:Date.now(),msgs,scene:{elements:els,files:{}}};
  const saved=await req('PUT',chatId,{base:revision,op:'r'+i,board});assert.equal(saved.status,200,await saved.clone().text());revision=(await saved.json()).revision;
  const restored=await(await req('GET',chatId)).json();assert.equal(restored.board.msgs.length,msgs.length);assert.equal(restored.board.scene.elements.length,els.length);assert.equal(restored.revision,revision);
  console.log(JSON.stringify({round:i+1,topic,actions:result.results.length,scene:els.length,ms:Date.now()-before,elapsedSec:Math.round((Date.now()-start)/1000),revision}));
}
console.log(JSON.stringify({status:'PASS',minutes:(Date.now()-start)/60000,writes,uniqueActions:seen.size,sections:msgs.length,sceneElements:els.length,providerCalls:0}));
process.exit(0);
