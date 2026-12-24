import assert from 'node:assert/strict';
import fs from 'node:fs';
await import('../../public/study/meta-playground.js');
const M=globalThis.SLMetaPlayground;
const set=M.settings({temperature:99,top_p:-3,max_output_tokens:1000.8,response_format:'json_schema',response_schema:'{"type":"object","properties":{"answer":{"type":"string"}}}',web_search:true,tools:[{name:'fixture',description:'Unattached',parameters:'{"type":"object","properties":{}}'}]});
assert.equal(set.temperature,2);assert.equal(set.top_p,0);assert.equal(set.max_output_tokens,1001);
const def=M.extras({model:'muse'},M.settings({}),true);assert.deepEqual(def.payload,{model:'muse'});
const board=M.extras({model:'muse'},set,true);assert(!board.payload.text);assert.deepEqual(board.payload.tools,[{type:'web_search'}]);assert(board.notes.length>=2);
const plain=M.extras({model:'muse'},set,false);assert.equal(plain.payload.text.format.type,'json_schema');assert.equal(plain.payload.tools[1].name,'fixture');
const bad=M.extras({},M.settings({response_format:'json_schema',response_schema:'[]',tools:[{name:'bad',parameters:'not json'}]}),false);assert(!bad.payload.text&&!bad.payload.tools);
const output={id:'call1',type:'function_call',name:'fixture',arguments:JSON.stringify({password:'secret123',opaque:'opaque456'})};
const c=M.collector();c.event({type:'response.output_item.done',item:output});c.event({type:'response.output_text.delta',delta:'Hello '});c.event({type:'response.output_text.delta',delta:'board'});
c.event({type:'response.completed',response:{output_text:'Hello board',output:[output,{id:'s1',type:'web_search_call'},{id:'t1',content:[{annotations:[{type:'url_citation',url:'https://example.test/ok',title:'Source'},{type:'url_citation',url:'javascript:alert(1)',title:'Bad'}]}]}]}});
const r=c.result();assert.equal(r.calls.length,1);assert.equal(r.searches,1);assert.equal(r.citations.length,1);assert.equal(r.text,'Hello board');assert(!JSON.stringify(r).includes('secret123'));assert(!JSON.stringify(r).includes('opaque456'));assert.equal(r.calls[0].argumentShape.fields,2);assert(!r.failed);
const i=M.collector();i.event({type:'response.incomplete'});assert(i.result().failed);
const html=fs.readFileSync(new URL('../../public/study/index.html',import.meta.url),'utf8');assert(html.includes('board-awareness.js'));assert(html.includes('meta-playground.js'));
console.log('PASS default request unchanged, advanced settings, Board On native DSL compatibility, safe provider citations, deduped and redacted tool requests, explicit incomplete failure');
// Empty-text fix: effort budget floor + all response text shapes.
assert.equal(M.outputBudget('max',2500),16000);
assert.equal(M.outputBudget('max',64),16000);
assert.equal(M.outputBudget('high',2500),8000);
assert.equal(M.outputBudget('medium',2500),4000);
assert.equal(M.outputBudget('low',2500),2500);
assert.equal(M.outputBudget('max',20000),20000);
const empty=M.collector();
empty.response({status:'incomplete',incomplete_details:{reason:'max_output_tokens'},
  output:[{type:'reasoning',summary:[]}],output_text:'',
  usage:{output_tokens:2500,output_tokens_details:{reasoning_tokens:2500}}});
assert.equal(empty.result().text,'');assert.equal(empty.result().failed,true);
assert.equal(empty.result().incompleteReason,'max_output_tokens');
assert.equal(empty.result().usage.reasoning_tokens,2500);
const parts=M.collector();
parts.response({status:'completed',output_text:'',output:[
  {type:'message',content:[{type:'output_text',text:'Hello '},{type:'text',text:'board'}]}]});
assert.equal(parts.result().text,'Hello board');assert(!parts.result().failed);
console.log('PASS effort budget floor, reasoning-only incomplete reason/usage, content-parts text');
