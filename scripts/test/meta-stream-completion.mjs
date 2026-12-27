// Exercise the live request adapter with synthetic SSE and JSON, no network.
import fs from 'node:fs';
import assert from 'node:assert/strict';
await import('../../public/study/meta-playground.js');
await import('../../public/study/boarddsl.js');
const src=fs.readFileSync(new URL('../../public/study/boardpage.js',import.meta.url),'utf8');
const block=src.slice(src.indexOf('  function sendAsk'),src.indexOf('  // Every Check answer'));
const state={askSeq:1,busy:true};const noop=()=>{};let transport;let setting={};let fetches=0;let queue=[];let payloads=[];let effort='low';
const make=new Function('S','window','fetch','BOARD_TOOL_KNOWLEDGE','boardFullStateText','paintMobileComposer','askTimeouts','setStatus','boardOwnerCurrent','blog','stepNote','paintMsgs','packs','paintPack','paintPanel','metaSel','standaloneEffort','metaSettings','boardFeedbackContext','diag','blogDetail','blogRedact','cacheWindow','boardFeedbackSummary','providerOfModel','PROVIDERS','providerKey',block+';return sendAsk;');
const send=make(state,{AbortController,SLBoardDSL:globalThis.SLBoardDSL,SLMetaPlayground:globalThis.SLMetaPlayground},async(url,init)=>{fetches++;payloads.push(JSON.parse(init.body));return queue.length?queue.shift():transport;},'tools',()=>'',noop,()=>({idle:1000,overall:1500}),noop,()=>true,noop,noop,noop,()=>null,noop,noop,()=>({model:globalThis.__model||'muse-spark-1.3'}),()=>effort,()=>globalThis.SLMetaPlayground.settings(setting),()=>'',noop,noop,String,(l)=>l.slice(),()=>'',()=>({id:'meta',label:'Meta'}),[{id:'meta',label:'Meta'}],()=>'fake-key');
const draw='[[draw]]\na[A]\n[[/draw]]';
const event=x=>'data: '+JSON.stringify(x)+'\n\n';
const delta=event({type:'response.output_text.delta',delta:draw});
const done=event({type:'response.completed',response:{status:'completed',output_text:draw}});
const json=x=>new Response(JSON.stringify(x),{headers:{'content-type':'application/json'}});
const sse=(data,fragmented=false)=>new Response(fragmented?new ReadableStream({start(ctrl){const bytes=new TextEncoder().encode(data);for(let i=0;i<bytes.length;i+=7)ctrl.enqueue(bytes.slice(i,i+7));ctrl.close();}}):data,{headers:{'content-type':'text/event-stream'}});
async function run(response, stream=true, boardMode=true){
  setting={stream};transport=response;
  return send({boardMode,question:'Draw A',history:[]},{},1,state);
}
function interrupted(r){assert.equal(r._status,502);assert.equal(r.error,'incomplete-provider-response');assert.equal(r.text,undefined);}
interrupted(await run(sse(delta)));
interrupted(await run(sse(delta+'data: [DONE]\n\n')));
interrupted(await run(sse(delta+event({type:'response.incomplete'}))));
interrupted(await run(sse(delta+event({type:'response.failed'}))));
interrupted(await run(sse(delta+event({type:'response.cancelled'}))));
interrupted(await run(sse(delta+event({type:'response.completed',response:{status:'in_progress',output_text:draw}}))));
interrupted(await run(sse(delta+'data: {broken}\n\n'+done)));
interrupted(await run(sse(delta+event({type:'response.completed'}))));
interrupted(await run(sse(event({type:'response.output_text.delta',delta:'Ordinary chat'})),true,false));
assert.deepEqual(await run(sse(delta+done,true)),{_status:200,text:draw});
assert.deepEqual(await run(sse(delta+done+done,true)),{_status:200,text:draw});
const multiline=delta+'event: response.completed\r\ndata: {"type":"response.completed",\r\ndata: "response":{"status":"completed","output_text":'+JSON.stringify(draw)+'}}\r\n\r\n';
assert.deepEqual(await run(sse(multiline,true)),{_status:200,text:draw});
assert.deepEqual(await run(json({status:'completed',output_text:draw}),false),{_status:200,text:draw});
assert.deepEqual(await run(json({status:'completed',output_text:draw}),true),{_status:200,text:draw});
interrupted(await run(json({status:'incomplete',output_text:draw}),false));
interrupted(await run(json({status:'queued',output_text:draw}),false));
interrupted(await run(json({status:'unknown',output_text:draw}),false));
interrupted(await run(sse(event({type:'response.completed',response:{status:'completed',output_text:'[[draw]]\na[A]'}}))));
const normal='नमस्ते — Hello!';assert.deepEqual(await run(sse(event({type:'response.output_text.delta',delta:normal})+event({type:'response.completed',response:{status:'completed',output_text:normal}}),true),true,false),{_status:200,text:normal});
assert.equal(fetches,19,'one provider call per non-empty test only');
// --- Empty-text regressions (live 2026-12-24: Ember 1.1, effort max,
// "Teach me system design in depth" -> HTTP 200, no text) ---
async function runQ(responses,{stream=true,boardMode=true,eff='max',set={}}={}){
  setting={stream,...set};effort=eff;queue=responses.slice();payloads=[];
  const before=fetches;
  const r=await send({boardMode,question:'Teach me system design in depth',history:[]},{},1,state);
  return {r,calls:fetches-before,payloads:payloads.slice()};
}
// 1. Reasoning-only incomplete (max_output_tokens) then retry succeeds at
//    same effort with a larger budget. First attempt already floored.
let q=await runQ([
  json({status:'incomplete',incomplete_details:{reason:'max_output_tokens'},
    output:[{type:'reasoning',summary:[]}],output_text:'',
    usage:{output_tokens:2500,output_tokens_details:{reasoning_tokens:2500}}}),
  json({status:'completed',output_text:draw})],{stream:false});
assert.deepEqual(q.r,{_status:200,text:draw});assert.equal(q.calls,2);
assert.equal(q.payloads[0].reasoning.effort,'max');
assert.equal(q.payloads[0].max_output_tokens,16000,'max effort budget floor over 2500 default');
assert.equal(q.payloads[1].reasoning.effort,'max','retry keeps effort');
assert.equal(q.payloads[1].max_output_tokens,32000,'retry doubles budget');
// 2. output_text empty but message content parts present: no retry.
q=await runQ([json({status:'completed',output_text:'',
  output:[{type:'reasoning',summary:[]},
          {type:'message',content:[{type:'output_text',text:draw}]}]})],{stream:false});
assert.deepEqual(q.r,{_status:200,text:draw});assert.equal(q.calls,1);
// 3. Streaming deltas then completed with empty output_text: deltas win.
q=await runQ([sse(delta+event({type:'response.completed',
  response:{status:'completed',output_text:'',output:[]}}))]);
assert.deepEqual(q.r,{_status:200,text:draw});assert.equal(q.calls,1);
// 4. Streaming incomplete max_output_tokens, no text, then retry succeeds.
q=await runQ([
  sse(event({type:'response.incomplete',response:{status:'incomplete',
    incomplete_details:{reason:'max_output_tokens'},output:[{type:'reasoning',summary:[]}]}})),
  sse(delta+done)]);
assert.deepEqual(q.r,{_status:200,text:draw});assert.equal(q.calls,2);
// 5. Completed empty twice, third attempt one effort lower succeeds.
q=await runQ([
  json({status:'completed',output_text:'',output:[{type:'reasoning',summary:[]}]}),
  json({status:'completed',output_text:'',output:[]}),
  json({status:'completed',output_text:draw})],{stream:false,set:{max_output_tokens:64}});
assert.deepEqual(q.r,{_status:200,text:draw});assert.equal(q.calls,3);
assert.equal(q.payloads[0].max_output_tokens,16000,'low user setting floored at max effort');
assert.equal(q.payloads[2].reasoning.effort,'high','final fallback one level lower');
// 6. Refusal content part surfaces as text, no retry.
q=await runQ([json({status:'completed',output:[{type:'message',
  content:[{type:'refusal',refusal:'I cannot help with that.'}]}]})],{stream:false,boardMode:false,eff:'low'});
assert.deepEqual(q.r,{_status:200,text:'I cannot help with that.'});assert.equal(q.calls,1);
// 7. Always empty: bounded attempts, real reason in the error.
q=await runQ([
  json({status:'incomplete',incomplete_details:{reason:'max_output_tokens'},output:[]}),
  json({status:'incomplete',incomplete_details:{reason:'max_output_tokens'},output:[]}),
  json({status:'completed',output_text:'',output:[]})],{stream:false});
assert.equal(q.calls,3);assert.equal(q.r.error,'model_failed');
assert.match(q.r.reason,/no text after 3 attempt/);
assert.match(q.r.reason,/max_output_tokens|response completed/);
effort='low';
console.log('PASS 19 transport + 7 empty-text cases (Meta): EOF/DONE/malformed/failed/cancelled/incomplete, split UTF-8/CRLF, JSON fallback, reasoning-only incomplete retry, content-parts, deltas-then-empty-completed, streaming incomplete retry, lower-effort fallback, refusal, bounded empty error');
