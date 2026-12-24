const { Miniflare }=require(process.env.BOARD_TEST_DEPS?process.env.BOARD_TEST_DEPS+'/node_modules/miniflare':'miniflare');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{const mf=new Miniflare({workers:[{name:'board',modules:true,modulesRules:[{type:'ESModule',include:['**/*.js']}],scriptPath:path.resolve(__dirname,'../../worker.js'),compatibilityDate:'2025-01-01',durableObjects:{CHAT_STORE:{className:'BoardChatStore',useSQLite:true}}}]});
try{
 const owner=require('node:crypto').randomUUID(), base='http://example.test/api/assist-boards';
 const req=(id,op)=>mf.dispatchFetch(base+'?id='+id,{method:op?'PUT':'GET',headers:{'x-board-owner':owner,'content-type':'application/json'},...(op?{body:JSON.stringify(op)}:{})});
 const d={id:'a',t:'initial',scene:{elements:[]}};
 let r=await req('a',{base:0,op:'one',board:d});console.log('initial',r.status,await r.text());assert.equal(r.status,200);
 const race=await Promise.all([req('a',{base:1,op:'delete',board:null}),req('a',{base:1,op:'stale',board:{...d,t:'stale'}})]);
 assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
 let x=await(await req('a')).json();if(!x.deleted){assert.equal((await req('a',{base:x.revision,op:'retry-delete',board:null})).status,200);x=await(await req('a')).json();}
 assert(x.deleted);assert.equal((await req('a',{base:x.revision,op:'resurrect',board:d})).status,409);
 const l=await mf.dispatchFetch(base,{headers:{'x-board-owner':owner}});console.log('list',l.status,await l.text());assert.equal(l.status,200);
 console.log('PASS actual local Cloudflare workerd SQLite Durable Object race, list, tombstone');
}finally{await mf.dispose();}})().catch(e=>{console.error(e);process.exitCode=1;});
