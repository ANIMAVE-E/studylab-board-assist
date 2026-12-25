// Regressions for 2026-12-25 AWS log + screenshot: observe loop,
// blind library paging, text[...] at x,y parse failure, slow drawing.
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
await import('../../public/study/board-awareness.js')
await import('../../public/study/boarddsl.js')
const D = globalThis.SLBoardDSL
const bp = readFileSync(join(root, 'public/study/boardpage.js'), 'utf8')

// DSL: headings with coordinates parse, in flow, no errors
const aws = ['title: AWS Detailed Notes',
 'text s1t[1. COMPUTE — Detailed Notes] at 860,80',
 'ec2[EC2|service]','ec2d[Virtual servers, pricing, AMI, instance store]',
 'lambda[Lambda|service]','lambdad[Serverless functions, event driven]',
 'ec2 -> ec2d','lambda -> lambdad',
 'text otherdb[Others: Redshift = OLAP (petabyte analytics) | ElastiCache = cache | Neptune = graph] at 860,1560',
 'layout: tb'].join('\n')
const d = D.compile(aws)
assert.deepEqual(d.errors, [])
assert.ok(d.all.find(e=>e.id==='s1t') && d.all.find(e=>e.id==='otherdb'))
assert.ok(D.verifyGeometry(d).ok, JSON.stringify(D.verifyGeometry(d)))
// Pure sketch text bracket form keeps coordinates
const sk = D.compile('text lab[Hello board] at 120,90')
assert.deepEqual(sk.errors, []); assert.equal(sk.all[0].x, 120)

// Library search/index/batch via tool block harness
let state={activeTool:{type:'selection'},theme:'dark',selectedElementIds:{},
 openSidebar:null,openMenu:null,openDialog:null,openPopup:null,
 zoom:{value:1},scrollX:0,scrollY:0,width:900,height:700,viewBackgroundColor:'#000'}
let elements=[]
const api={updateScene:u=>{if(u.appState)Object.assign(state,u.appState);if(u.elements)elements=u.elements},
 getSceneElements:()=>elements,getFiles:()=>({}),addFiles:()=>{}}
const item=(i,name)=>({id:'lib'+i,name,elements:[{id:'e'+i,type:'rectangle',x:0,y:0,width:80,height:60,text:name}]})
const library=[]
for(let i=0;i<576;i++) library.push(item(i, i>=180&&i<240?'AWS EC2 S3 Lambda '+i : i<120?'GCP Compute '+i:'Frontend React '+i))
let S={api:{api,getAppState:()=>state},chatId:'c',scene:{files:{}},library,
 el:{querySelectorAll:()=>[],querySelector:()=>null}}
const block=bp.split('// __BOARD_TOOL_BLOCK_START__')[1].split('// __BOARD_TOOL_BLOCK_END__')[0]
const fn=new Function('S','rawApi','blog','sceneElements','sceneElementsAll','exportAs','importLibrary','setPanel','document','window','fetch','location',
 block+'; return {boardFullStateText,boardAction}')
const T=fn(S,()=>api,()=>{},()=>elements,()=>elements,()=>true,async()=>true,()=>{},
 {body:{appendChild(){}},createElement:()=>({click(){}})},
 {SLBoardAwareness:globalThis.SLBoardAwareness,open:()=>{}},
 async()=>({ok:true,json:async()=>({})}),{origin:'https://x.test',pathname:'/'})
const search=T.boardFullStateText('library search aws ec2')
assert.match(search,/library search "aws ec2": 60 match/)
assert.match(search,/library\[181\]/)
assert.ok(!/User is looking at/.test(search),'library-only peek skips full scene')
const idx=T.boardFullStateText('library index')
assert.match(idx,/library page 4:.*aws/)
const batch=T.boardFullStateText('library 2 + library 3 + library search lambda')
assert.match(batch,/library page 2\/10/); assert.match(batch,/library page 3\/10/)
assert.match(batch,/library search "lambda"/)
const clamp=T.boardFullStateText('library 999')
assert.match(clamp,/does not exist; showing page 10/)
const def=T.boardFullStateText()
assert.match(def,/library index \(576 items/)

// Observe batching + visited memory + loop break in source
assert.match(bp,/matchAll\(\/\\\[\\\[\\s\*observe/)
assert.match(bp,/observedScopes/)
assert.match(bp,/observeLoopBroken/)
assert.match(bp,/Already inspected this turn/)
// Drawing speed scales, glide divided by speed
assert.match(bp,/queue\.length > 50 \? 5/)
assert.match(bp,/duration\) \/ speed/)
// Insert anchors at viewport centre, not scroll+160
assert.match(bp,/centreX - itemW \/ 2/)
console.log('PASS board optimization: DSL headings, library search/index/batch/clamp, observe batch+visited, drawing speed, insert centre')
