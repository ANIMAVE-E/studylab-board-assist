import fs from 'node:fs';import assert from 'node:assert/strict';
const bp=fs.readFileSync(new URL('../../public/study/boardpage.js',import.meta.url),'utf8');
const fn=bp.slice(bp.indexOf('  function nativeGestureActive('),bp.indexOf('  function paintChats('));
let current={id:'chat',u:1,msgs:[{r:'a',t:'This turn was interrupted. Retry when you are ready.'}]};
let pending=false,own=true,applied=[],base={revision:1,board:current};
const store={status:()=>'Saved locally',boards:()=>[current],baseline:()=>base,hasPending:()=>pending,isOwnAcknowledged:()=>own};
const S={store,chatId:'chat',el:{querySelector:()=>null},api:{getAppState:()=>({})},busy:false,saveT:0,renaming:false,chatGen:1,savedSignature:JSON.stringify({id:'chat',u:0,msgs:[{r:'a',t:'Completed answer'}]})};
const invoke=new Function('S','SLSync','cleanChat','paintChats','sessionCamera','canonicalScene','applyChat','newChatId',fn+';return boardStoreUpdated;')(S,{current:()=>true},x=>x,()=>{},()=>null,x=>x,x=>applied.push(x),()=> 'new');
invoke({},store);assert.equal(applied.length,0,'Own stale interrupted snapshot must not replace completed live answer');
pending=true;own=false;invoke({},store);assert.equal(applied.length,0,'Pending save must not rehydrate old snapshot');
pending=false;S.busy=true;S.savedSignature=JSON.stringify({...current,u:0});invoke({},store);assert.equal(S.displayedBase,base,'Matching own baseline can advance while busy');assert.equal(applied.length,0);
S.busy=false;current={id:'chat',u:2,msgs:[{r:'a',t:'Actual external edit'}]};
for(const k of ['selectedElementsAreBeingDragged','isResizing','isRotating','draggingElement','editingTextElement']){S.api.getAppState=()=>({[k]:true});invoke({},store);assert.equal(applied.length,0,'No rehydrate during '+k);}
S.api.getAppState=()=>({});S._canvasPointerIds=new Set([1]);invoke({},store);assert.equal(applied.length,0,'No rehydrate while native pointer is down');S._canvasPointerIds.clear();
invoke({},store);assert.equal(applied.length,1);assert.equal(applied[0].msgs[0].t,'Actual external edit');
assert(bp.includes('This turn was interrupted. Retry when you are ready.'),'Genuine interrupted reload still has retry');
console.log('PASS live stale interruption suppression, pending save protection, busy matching baseline, actual external hydration, real retry retained');
// Outbox and comparison baseline must detach from mutable native records.
const bs=fs.readFileSync(new URL('../../public/study/boardstore.js',import.meta.url),'utf8');
const stageCode=bs.slice(bs.indexOf('    function stage('),bs.indexOf('    async function cacheBoard('));
const outbox=new Map(),cache=new Map(),known=new Map(),written=[];
const staged=new Function('outbox','cache','ownAcknowledged','written','crypto',
'var instance="test",pending=Promise.resolve(),valid=()=>true,deadRow=()=>false,same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),remoteRev=r=>r?.revision||0,dirty=()=>false,put=r=>{written.push(r);return Promise.resolve()},status=()=>{},schedule=()=>{};'+stageCode+';return {stage,flush:()=>pending};')(outbox,cache,known,written,crypto);
const old={id:'a',scene:{elements:[{id:'x',x:0}]}};cache.set('a',{board:old,revision:1});
const live={id:'a',scene:{elements:[{id:'x',x:123}]}};staged.stage('a',live);
live.scene.elements[0].x=999;old.scene.elements[0].x=456;
await staged.flush();
assert.equal(written[0].board.scene.elements[0].x,123);assert.equal(written[0].before.scene.elements[0].x,0);
console.log('PASS durable queued scene and comparison base detached before async write');
