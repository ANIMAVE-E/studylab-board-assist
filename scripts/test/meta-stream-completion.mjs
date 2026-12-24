// Exercise the live request adapter with synthetic SSE and JSON, no network.
import fs from 'node:fs';
import assert from 'node:assert/strict';
await import('../../public/study/meta-playground.js');
await import('../../public/study/qwen-client.js');
await import('../../public/study/boarddsl.js');
const src=fs.readFileSync(new URL('../../public/study/boardpage.js',import.meta.url),'utf8');
const block=src.slice(src.indexOf('  // Qwen via Worker'),src.indexOf('  // Every Check answer'));
const state={askSeq:1,busy:true};const noop=()=>{};let transport;let setting={};let fetches=0;
const make=new Function('S','window','fetch','BOARD_TOOL_KNOWLEDGE','boardFullStateText','paintMobileComposer','askTimeouts','setStatus','boardOwnerCurrent','blog','stepNote','paintMsgs','packs','paintPack','paintPanel','metaSel','standaloneEffort','metaSettings','boardFeedbackContext','diag','blogDetail','blogRedact','isQwenModel','QWEN_MODEL','SLQwen',block+';return sendAsk;');
const send=make(state,{AbortController,SLBoardDSL:globalThis.SLBoardDSL,SLMetaPlayground:globalThis.SLMetaPlayground},async()=>{fetches++;return transport;},'tools',()=>'',noop,()=>({idle:1000,overall:1500}),noop,()=>true,noop,noop,noop,()=>null,noop,noop,()=>({model:globalThis.__model||'muse-spark-1.3'}),()=> 'low',()=>globalThis.SLMetaPlayground.settings(setting),()=>'',noop,noop,String,(m)=>m==='qwen3.8-27b','qwen3.8-27b',globalThis.SLQwen);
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
// Qwen path: think stripped from streamed and JSON replies, error plain.
globalThis.__model='qwen3.8-27b';
const qSse='data: '+JSON.stringify({choices:[{delta:{content:'<think>plan'}}]})+'\n\n'+
 'data: '+JSON.stringify({choices:[{delta:{content:'</think>Hello Qwen'},finish_reason:'stop'}]})+'\n\n'+'data: [DONE]\n\n';
assert.deepEqual(await run(sse(qSse),true,false),{_status:200,text:'Hello Qwen'});
assert.deepEqual(await run(json({text:'JSON Qwen',thinking:'t'}),false,false),{_status:200,text:'JSON Qwen'});
const qErr=await run(new Response(JSON.stringify({error:'qwen_upstream_unreachable'}),{status:502,headers:{'content-type':'application/json'}}),false,false);
assert.equal(qErr._status,502);assert.match(qErr.reason,/Kaggle/);
globalThis.__model='';
assert.equal(fetches,22,'one provider call per test only');
console.log('PASS 22 transport cases (19 Meta + 3 Qwen): EOF, DONE-only, malformed/failed/cancelled/incomplete, split UTF-8/CRLF, completed duplicate, JSON fallback/status, plain chat, closed DSL');
