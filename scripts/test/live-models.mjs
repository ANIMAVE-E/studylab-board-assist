// Live model list: provider models endpoint with user's key, mocked.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import worker from '../../worker.js'
const env={ASSETS:{fetch:()=>new Response('ok')}}
const calls=[]; let reply=null
globalThis.fetch=async(url,init)=>{calls.push({url:String(url),init});return reply(url,init)}
const get=(p,k)=>worker.fetch(new Request('https://x.test/api/models',{headers:{'x-provider':p,...(k?{'x-user-api-key':k}:{})}}),env)
let r=await get('gemini',''); assert.equal(r.status,401); assert.equal(calls.length,0)
// Gemini 75-style list, embed-only filtered, prefix stripped
reply=async()=>Response.json({models:[
 {name:'models/gemini-2.5-flash',supportedGenerationMethods:['generateContent']},
 {name:'models/gemini-3-pro',supportedGenerationMethods:['generateContent']},
 {name:'models/text-embedding-004',supportedGenerationMethods:['embedContent']}]})
r=await get('gemini','fake-gemini-key'); assert.equal(r.status,200)
assert.deepEqual((await r.json()).models,['gemini-2.5-flash','gemini-3-pro'])
assert.ok(calls.at(-1).url.includes('generativelanguage.googleapis.com/v1beta/models'))
assert.equal(calls.at(-1).init.headers['x-goog-api-key'],'fake-gemini-key')
assert.ok(!calls.at(-1).url.includes('fake-gemini-key'))
// OpenAI/Claude/Meta data[] shape
for(const [p,host] of [['chatgpt','api.openai.com/v1/models'],['claude','api.anthropic.com/v1/models'],['meta','api.meta.ai/v1/models']]){
 reply=async()=>Response.json({data:[{id:'b-model'},{id:'a-model'},{id:'a-model'}]})
 r=await get(p,'fake-key'); assert.equal(r.status,200)
 assert.deepEqual((await r.json()).models,['a-model','b-model'])
 assert.ok(calls.at(-1).url.includes(host),p+' host')}
 // Real provider error, key redacted
reply=async()=>Response.json({error:{message:'bad key fake-key here'}},{status:400})
r=await get('gemini','fake-key'); assert.equal(r.status,400)
const t=await r.text(); assert.ok(!t.includes('fake-key')); assert.ok(t.includes('HTTP 400'))
// Live (non-catalog) model passes proxy validation
globalThis.fetch=async(url,init)=>{calls.push({url:String(url),init});return Response.json({candidates:[{content:{parts:[{text:'hi'}]},finishReason:'STOP'}]})}
r=await worker.fetch(new Request('https://x.test/api/provider',{method:'POST',
 headers:{'content-type':'application/json','x-provider':'gemini','x-user-api-key':'fake-key'},
 body:JSON.stringify({model:'gemini-3-pro',stream:false,input:[{role:'user',content:'Hi'}]})}),env)
assert.equal(r.status,200)
// Client contract
const js=fs.readFileSync(new URL('../../public/study/boardpage.js',import.meta.url),'utf8')
for(const s of ['fetchLiveModels','providerModels(prov)','live models from your API key',
 'Loading live models','Live list failed:','studylab:live-models-v1','/api/models',
 'apiKeyModelsHtml','bd-apikey__modellist','tap to select','data-bd-model-choice'])
 assert.ok(js.includes(s),'missing '+s)
console.log('live-models: passed')
