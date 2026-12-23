// Model-in-place test: actual API / typed board validator / native adapter,
// deterministic synthetic model and fake renderer, real SQLite journal.
// No credentials, network, real Excalidraw browser, or paid model calls.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { onRequest } from '../../functions/api/tutor.js'
import '../../public/study/boarddsl.js'

const sql = new DatabaseSync(':memory:')
sql.exec("CREATE TABLE users(id INTEGER PRIMARY KEY, is_admin INTEGER, flags TEXT, disabled INTEGER); INSERT INTO users VALUES(1,1,'{}',0); CREATE TABLE config(k TEXT PRIMARY KEY,v TEXT)")
const DB = { prepare(query) {
  const st=sql.prepare(query)
  const make=(p=[])=>({
    first:async()=>st.get(...p)??null,
    all:async()=>({results:st.all(...p)}),
    run:async()=>({meta:st.run(...p)})
  });
  return {...make(),bind:(...p)=>make(p)}
}}
let elems=[{id:'learner-note',type:'text',text:'My own note',x:0,y:0,width:100,height:20,version:1}]
const owned = new Set()
const app = {width:1280,height:720,zoom:{value:1},scrollX:0,scrollY:0,selectedElementIds:{}}
const fake = {
  getElements:()=>elems, getAppState:()=>app, getFiles:()=>({}),
  updateScene:u=>{if(u.elements)elems=u.elements;if(u.appState)Object.assign(app,u.appState)},
  appendSkeletons: (skels) => { for(const source of skels) {
    const sk=structuredClone(source)
    const el={...sk,version:1,boundElements:sk.label?[{id:sk.id+'-t',type:'text'}]:null}
    if(sk.start)el.startBinding={elementId:sk.start.id,focus:0,gap:1}
    if(sk.end)el.endBinding={elementId:sk.end.id,focus:0,gap:1}
    elems.push(el);owned.add(el.id)
    if(sk.label){elems.push({id:sk.id+'-t',type:'text',text:sk.label.text,x:sk.x+10,y:sk.y+8,width:80,height:20,containerId:sk.id,version:1});owned.add(sk.id+'-t')}
    for(const endpoint of [sk.start?.id,sk.end?.id]){const end=elems.find(e=>e.id===endpoint);if(end)end.boundElements=[...(end.boundElements||[]),{id:el.id,type:el.type}]}
  }},
  highlight:()=>{},focus:()=>{},pan:()=>{}
}
const board=globalThis.SLBoardDSL.createNativeBoard(fake,{getContext:()=>({teacherIds:[...owned]})})
const complex=process.argv.includes('--complex'), textMode=process.argv.includes('--text'), tamper=process.argv.includes('--tamper'), retry=process.argv.includes('--retry')
const turnId=complex?'modelrole02':'modelrole01', boardId='model-role-board'
const env=textMode?{DB,GEMINI_API_KEY:'synthetic-gemini-no-network',TUTOR_DAILY:'100'}:{DB,TUTOR_LLM_URL:'https://api.meta.ai/v1',TUTOR_LLM_FORMAT:'openai',TUTOR_LLM_MODEL:'muse-ember-1.1',TUTOR_LLM_KEY:'synthetic-no-network',TUTOR_LLM_USERS:'all',TUTOR_DAILY:'100'}
let actual=board.observe(), feedback=null, logicalTurnId=null, calls=0
const trace=[]
const act=(op,payload)=>({kind:'tool',turnId,actions:[{turnId,actionId:'act'+(calls),expectedRevision:actual.revision,op,payload}]})
const decide=()=>{
  const ids=new Set(actual.elements.map(e=>e.id))
  const nodes=complex?[
    {id:'client',label:'Clients',x:80,y:180,width:150,height:70},
    {id:'balancer',label:'Load balancer',x:310,y:180,width:165,height:70},
    {id:'app-a',label:'App server A',x:560,y:80,width:165,height:70},
    {id:'app-b',label:'App server B',x:560,y:280,width:165,height:70},
    {id:'store',label:'Database',x:860,y:180,width:150,height:70}
  ]:[
    {id:'client',label:'Browser',x:150,y:160,width:160,height:70},
    {id:'resolver',label:'DNS resolver',x:430,y:160,width:160,height:70}
  ]
  for(const n of nodes)if(!ids.has(n.id))return act('add',{type:'rectangle',...n})
  const relations=complex?[
    {id:'request',from:'client',to:'balancer',label:'Request'},
    {id:'route-a',from:'balancer',to:'app-a',label:'Healthy A'},
    {id:'route-b',from:'balancer',to:'app-b',label:'Healthy B'},
    {id:'query-a',from:'app-a',to:'store',label:'Read/write'},
    {id:'query-b',from:'app-b',to:'store',label:'Read/write'}
  ]:[
    {id:'dns-query',from:'client',to:'resolver',label:'Domain name'},
    {id:'dns-response',from:'resolver',to:'client',label:'IP address'}
  ]
  for(const relation of relations)if(!actual.relations.some(e=>e.id===relation.id))return act('connect',relation)
  const note=complex?{id:'lb-note',text:'The load balancer routes traffic to healthy servers; failed health checks remove unhealthy targets.',x:80,y:460}:{id:'dns-note',text:'DNS maps a hostname to an IP address.',x:150,y:330}
  if(!ids.has(note.id))return act('annotate',note)
  return {kind:'complete',turnId,text:complex?'The load balancer distributes incoming requests across healthy servers. We can discuss health checks and failover later.':'DNS resolves the domain name, then the browser connects to the returned IP. We will do questions later as requested.'}
}
const oldFetch=globalThis.fetch
globalThis.fetch=async(url,init)=>{
  assert.ok(String(url).startsWith(textMode?'https://generativelanguage.googleapis.com/':'https://api.meta.ai/'),'unexpected network destination')
  const input=JSON.parse(init.body);calls++
  const modelMessages=input.messages||input.contents
  assert.ok(modelMessages?.length,'model sees prompt')
  assert.ok(JSON.stringify(input).includes(turnId),'model sees current turn')
  if(feedback) assert.ok(JSON.stringify(input).includes(feedback.appliedIds[0]),'model sees prior verified effect')
  if(textMode)assert.ok(!input.tools?.length,'do not advertise unsupported native tool') 
  const decision=decide()
  trace.push({call:calls,observed:actual.elements.map(e=>e.id),relations:actual.relations.map(e=>e.id),decision:decision.kind==='tool'?decision.actions[0].op+':'+decision.actions[0].payload.id:decision.kind})
  if(textMode)return new Response(JSON.stringify({candidates:[{content:{parts:[{text:'[[decision]]'+JSON.stringify(decision)+'[[/decision]]'}]},finishReason:'STOP'}]}),{status:200})
  return new Response(JSON.stringify({model:'muse-ember-1.1',choices:[{message:{content:null,tool_calls:[{id:'mock-call-'+calls,type:'function',function:{name:'teacher_decision',arguments:JSON.stringify({decision})}}]},finish_reason:'tool_calls'}]}),{status:200})
}
const learner=complex?'Teach a highly available web service with load balancer, two app servers, database and health checks; explain the architecture first, questions afterward.':'Teach me DNS from scratch. Explain everything first, and ask questions later.'
try {
  for(let i=0;i<16;i++){
    const body={boardId,turnId,qid:turnId,mode:feedback?'assist_data':'assist',surface:'board',teacherLoop:true,question:learner,boardState:actual,
      pick:textMode?{provider:'gemini'}:{provider:'auto',effort:'low'}, ...(feedback?{boardResult:feedback,logicalTurnId}:{})}
    const request = data => new Request('https://fixture.test/api/tutor',{method:'POST',headers:{'content-type':'application/json',cookie:'__Host-sl_gate=1.9999999999.'+'a'.repeat(43),origin:'https://fixture.test'},body:JSON.stringify(data)})
    if(tamper && feedback && feedback.appliedIds.includes('dns-query')) {
      const invalid=structuredClone(body)
      invalid.boardState.relations.find(r=>r.id==='dns-query').to='client'
      const rr=invalid.boardResult.evidence.relations.find(r=>r.id==='dns-query')
      if(rr)rr.to='client'
      const beforeCalls=calls
      const rejected=await onRequest({request:request(invalid),env})
      assert.equal(rejected.status,409,'wrong relation evidence must be rejected')
      assert.equal(calls,beforeCalls,'must reject before calling model')
    }
    const response=await onRequest({request:request(body),env})
    const j=await response.json()
    assert.equal(response.status,200,JSON.stringify({body:j,trace}))
    const decision=j.boardDecision
    assert.ok(decision,JSON.stringify(j))
    if(retry && feedback && feedback.appliedIds.includes('dns-query')){
      const afterCalls=calls
      const again=await onRequest({request:request(body),env})
      assert.equal(again.status,200,'accepted prior ACK replays the same decision')
      const replay=await again.json()
      assert.deepEqual(replay.boardDecision,decision)
      assert.equal(replay.logicalTurnId,j.logicalTurnId)
      assert.equal(calls,afterCalls,'retry cannot invoke or charge another model')
      const altered=await onRequest({request:request({...body,question:body.question+' Changed.'}),env})
      assert.equal(altered.status,409,'changed request must not replay previous ACK')
      assert.equal(calls,afterCalls)
    }
    logicalTurnId=j.logicalTurnId
    if(decision.kind==='complete'){
      assert.ok(actual.elements.some(e=>e.id===(complex?'lb-note':'dns-note')))
      assert.deepEqual(actual.relations.map(r=>r.id).sort(),complex?['query-a','query-b','request','route-a','route-b']:['dns-query','dns-response'])
      assert.equal(elems.find(e=>e.id==='learner-note').text,'My own note')
      assert.equal(calls,complex?12:6)
      console.log('MODEL ROLE PASS: '+(complex?'load balancer':'DNS')+', actual API + native typed decisions + verified observations, '+calls+' synthetic model calls; deferred questions respected. Route: '+(textMode?'validated text':'native')+(tamper?'; tampered ack rejected then genuine ack accepted':''))
      console.log(JSON.stringify(trace));break
    }
    assert.equal(decision.kind,'tool')
    assert.ok(decision.decisionId)
    const action=decision.actions[0]
    const before=structuredClone(actual)
    const result=board.execute(action)
    assert.ok(result.ok,JSON.stringify(result.error))
    actual=board.observe()
    feedback={ok:true,code:'verified',revision:actual.revision,appliedIds:result.appliedIds,
      decisionId:decision.decisionId,actionIds:decision.actions.map(a=>a.actionId),observation:actual,
      beforeRevision:before.revision, evidence:{elements:actual.elements.filter(e=>result.appliedIds.includes(e.id)),relations:actual.relations.filter(e=>result.appliedIds.includes(e.id)),absentIds:[]}}
    if(i===15)assert.fail('model did not finish')
  }
}catch(e){console.error('MODEL ROLE FAIL',JSON.stringify(trace));throw e}
finally{globalThis.fetch=oldFetch;sql.close()}
