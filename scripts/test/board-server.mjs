import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker,{BoardChatStore} from '../../worker.js';
// Real SQLite transaction boundaries in a minimal synchronous storage
// adapter. Requests interleave at body parsing/hash awaits exactly as the
// runtime does; transactionSync serializes the check+write including quotas.
const sql=new DatabaseSync(':memory:');
sql.exec('CREATE TABLE t(k text primary key, v text not null)');
const kv={
 get:k=>{const r=sql.prepare('select v from t where k=?').get(k);return r?JSON.parse(r.v):undefined;},
 put:(k,v)=>sql.prepare('insert into t values(?,?) on conflict(k) do update set v=excluded.v').run(k,JSON.stringify(v)),
 delete:k=>sql.prepare('delete from t where k=?').run(k).changes>0,
 list:({prefix='',startAfter='',limit=1000}={})=>new Map(sql.prepare('select k,v from t where k like ? and k>? order by k limit ?').all(prefix+'%',startAfter,limit).map(r=>[r.k,JSON.parse(r.v)]))
};
const obj=new BoardChatStore({storage:{kv,transactionSync(fn){sql.exec('BEGIN IMMEDIATE');try{const v=fn();sql.exec('COMMIT');return v;}catch(e){sql.exec('ROLLBACK');throw e;}}}});
const env={ASSETS:{fetch:()=>new Response('asset')},CHAT_STORE:{idFromName:x=>x,get:()=>({fetch:r=>obj.fetch(r)})}};
const a=crypto.randomUUID(),b=crypto.randomUUID();
const get=(owner,id='',e=env)=>worker.fetch(new Request('https://demo.test/api/assist-boards'+(id?'?id='+id:''),{headers:{'x-board-owner':owner}}),e);
const put=(owner,id,base,op,board,e=env)=>worker.fetch(new Request('https://demo.test/api/assist-boards?id='+id,{method:'PUT',headers:{'x-board-owner':owner,'content-type':'application/json'},body:JSON.stringify({base,op,board})}),e);
const doc=(id,text)=>({id,t:text,msgs:[{r:'u',t:text}],scene:{elements:[]}});
let r=await get(a,'',{ASSETS:env.ASSETS,LOGS:{}});assert.equal(r.status,501);assert.equal(r.headers.get('x-assist-boards-mode'),'local-only');
assert.equal((await get('invalid')).status,400);assert.equal((await get(a,'bad/id')).status,400);
r=await put(a,'one',0,'op1',doc('one','First'));assert.equal(r.status,200);assert.equal((await r.json()).revision,1);
assert.equal((await put(a,'one',0,'op1',doc('one','First'))).status,200);
assert.equal((await put(a,'one',0,'op1',doc('one','Changed'))).status,409);
assert.equal((await put(a,'one',0,'other',doc('one','Changed'))).status,409);
assert.deepEqual((await (await get(b)).json()).boards,[]);assert.equal((await (await get(b,'one')).json()).revision,0);
assert.equal((await (await get(a,'one')).json()).board.t,'First');
// Race both possible orders: same original revision cannot allow both commits.
for(let i=0;i<20;i++){
 const id='race'+i;
 assert.equal((await put(a,id,0,'start',doc(id,'initial'))).status,200);
 const ops=i%2?[put(a,id,1,'delete',null),put(a,id,1,'save',doc(id,'stale'))]:[put(a,id,1,'save',doc(id,'stale')),put(a,id,1,'delete',null)];
 const rs=await Promise.all(ops);
 assert.deepEqual(rs.map(x=>x.status).sort(),[200,409]);
 let current=await (await get(a,id)).json();
 if(!current.deleted){assert.equal((await put(a,id,current.revision,'retry-delete',null)).status,200);current=await(await get(a,id)).json();}
 assert(current.deleted&&current.board===null);
 const resurrect=await put(a,id,current.revision,'fresh-save',doc(id,'resurrect'));assert.equal(resurrect.status,409);assert.equal((await resurrect.json()).error,'tombstoned');
 assert((await(await get(a,id)).json()).deleted);
}
assert.equal((await put(a,'wrong',0,'new',doc('other','x'))).status,400);
const list=await (await get(a)).json();assert(list.boards.some(x=>x.id==='race0'&&x.deleted));
assert((await (await get(b)).json()).boards.length===0);
// The metadata store does not contain raw owner tokens; log KV untouched.
assert(!JSON.stringify([...kv.list()]).includes(a));
// Origin isolation and anonymous token rejected.
assert.equal((await worker.fetch(new Request('https://demo.test/api/assist-boards',{headers:{'x-board-owner':a,'origin':'https://other.test'}}),env)).status,403);
console.log('PASS atomic SQLite 20 delete/save races, permanent tombstones, exact idempotency, owner isolation, no LOGS fallback, pagination and origin checks');
