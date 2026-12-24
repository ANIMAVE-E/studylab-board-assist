import assert from 'node:assert/strict';
import fs from 'node:fs';
await import('../../public/study/boarddsl.js');
const D=globalThis.SLBoardDSL;
const bp=fs.readFileSync(new URL('../../public/study/boardpage.js',import.meta.url),'utf8');
const block=bp.slice(bp.indexOf('  function prepareBoardDraw('),bp.indexOf('  function compileBlocks('));
const prepare=new Function(block+';return prepareBoardDraw;')();
const first=D.compile('title: 3-Tier Architecture\npres[Presentation]\napp[Application]\ndb[Data]\npres ->|HTTPS| app\napp ->|Queries| db');
assert.equal(first.errors.length,0);
let live=first.all.map(e=>({...e,version:1,
  ...(e.start?{startBinding:{elementId:e.start.id}}:{}),
  ...(e.end?{endBinding:{elementId:e.end.id}}:{})})).concat([{id:'learner',type:'text',x:20,y:1500,width:160,height:25,text:'My own note'}]);
const own=new Set(first.allIds), initialIds=new Set(live.map(e=>e.id));let updates=0;
const native=D.createNativeBoard({getElements:()=>live,getAppState:()=>({width:1280,height:800,zoom:{value:1}}),
 appendSkeletons:skels=>{live=live.concat(skels.map(e=>({...e,version:1,...(e.start?{startBinding:{elementId:e.start.id}}:{}),...(e.end?{endBinding:{elementId:e.end.id}}:{})})));skels.forEach(e=>own.add(e.id));},
 updateScene:u=>{updates++;if(u.elements)live=u.elements;}},{trustedSkeleton:true,getContext:()=>({teacherIds:[...own]})});
const second=D.compile('clear:\ntext presExp[Presentation: Browser; UI only]\ntext appExp[Application: Business logic]\ntext dbExp[Data: Persistence]\ntext flowExp[Flow: User -> Presentation -> Application -> Data -> Application -> Presentation -> User]\ntext whyExp[Why: Security; maintainability]\nframe allTiers[3 tiers] {presExp,appExp,dbExp,flowExp,whyExp}',{knownIds:[...initialIds]});
assert.equal(second.errors.length,0);
assert(second.all.find(e=>e.id==='flowExp').text.includes('->'));
const selected=prepare(second,'explain and write everything in board');
assert.equal(selected.preserved,true);assert(selected.compiled.steps.every(s=>s.actions.every(a=>a.type!=='clear')));assert(second.steps.some(s=>s.actions.some(a=>a.type==='clear')));
const result=native.applyCompiled(selected.compiled,{turnId:'3tier-followup',clearTeacherOnly:selected.clearTeacherOnly});
assert(result.ok,JSON.stringify(result.results?.filter(x=>!x.ok).map(x=>x.error)));assert(Number.isFinite(result.timing.executeMs));
assert(live.find(e=>e.id==='flowExp'&&!e.isDeleted));assert(live.find(e=>e.id==='allTiers'&&!e.isDeleted));
assert(live.find(e=>e.id==='flowExp').frameId==='allTiers');
for(const id of initialIds)assert(live.some(e=>e.id===id&&!e.isDeleted),'existing element erased '+id);
assert.equal(prepare(second,'clear the board').explicit,true);
assert.equal(prepare(second,"don't clear the board").explicit,false);
for(const source of ['text x[Literal :: semicolon ; arrow -> and | pipes]','box a "A -> B"','a[A -> B] ->|call -> response; state| b[B]; b -> c[C]'])assert.equal(D.compile(source).errors.length,0,source);
assert.equal(D.compile('a[A] -> b[B] -> c[C]').all.filter(e=>e.type==='arrow').length,2);
const long='Explain each layer clearly and retain every part of the explanation. '.repeat(10).trim();
const note=D.compile('text detail['+long+']');assert.equal(note.errors.length,0);assert.equal(note.all.find(e=>e.id==='detail').text.replace(/\s+/g,' '),long);
// Exercise the exact trace functions, not mock expected strings.
const logger=bp.slice(bp.indexOf('  function blogRedact('),bp.indexOf('  function paintLog()'));
const local=new Map(), localStorage={getItem:k=>local.get(k)||null,setItem:(k,v)=>local.set(k,v)};
const state={chatId:'fixture-chat',askSeq:7,busy:true};
const L=new Function('S','localStorage','sceneElements','blogSync','BOARD_LOG_KEY','paintLog','blogScheduleSync',
 logger+';return {blogDetail,blogRead,blogText,boardTraceSnapshot,boardTraceDiff,safeExistingLog,safeChangeSummary};')
 (state,localStorage,()=>live,{seq:0,status:''},'test-log',()=>{},()=>{});
const before=L.boardTraceSnapshot();live=live.concat([{id:'new',type:'text',x:92,y:125,width:220,height:30,text:'Detailed explanation'}]);
L.boardTraceDiff(before,L.boardTraceSnapshot(),'3tier');
L.blogDetail('chat-output',{surface:'chat',role:'assistant',text:'Now look at the board.'});
L.blogDetail('tool-result',{elapsedMs:23,op:'annotate',ok:true});
L.blogDetail('model-output',{api_key:'secretFixtureValue',password:'badFixtureValue',token:'t0k3nFixtureValue',visibleText:'api_key=redactFixture'});
L.blogDetail('long-output','a'.repeat(8000));
L.blogDetail('model-output',{visibleText:JSON.stringify({api_key:'nested-secret-987',token:'nested-token-987'})});
L.blogDetail('change',L.safeChangeSummary({id:'model-schema',type:'textarea',tagName:'TEXTAREA',value:'raw-secret-987',getAttribute:()=>null}));
assert(!L.safeExistingLog('state','tool call requested: tool({"other":"legacy-raw-987"}) -- no local function attached').includes('legacy-raw-987'));
const log=L.blogText();
assert.match(log,/\[board-write\].*"id":"new".*"x":92.*"y":125/);
assert.match(log,/\[chat-output\].*Now look at the board/);assert.match(log,/\[tool-result\].*"elapsedMs":23/);
assert.match(log,/chat=fixture-chat turn=7/);assert.match(log,/part 3\/3/);
for(const secret of ['secretFixtureValue','badFixtureValue','t0k3nFixtureValue','redactFixture','nested-secret-987','nested-token-987','raw-secret-987'])assert(!log.includes(secret),'secret not redacted: '+secret);
assert(bp.includes('the Excalidraw canvas is the shared classroom'));assert(bp.includes('body.teacherLoop = false'));
console.log('PASS 3-tier follow-up, literal arrows/semicolon/pipes, preservation, native batch timing, actual board/chat trace, credential redaction, no teaching loop');
