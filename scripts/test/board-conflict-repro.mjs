import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import worker,{BoardChatStore} from '../../worker.js';
const require=createRequire(import.meta.url), deps=process.env.BOARD_TEST_DEPS;
const fake=require(deps?deps+'/node_modules/fake-indexeddb':'fake-indexeddb');
globalThis.indexedDB=fake.indexedDB;
globalThis.window=globalThis;
const values=new Map();
globalThis.localStorage={getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};
globalThis.SLSync={current:()=>true};
const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE t(k text primary key, v text not null)');
const kv={get:k=>{const r=db.prepare('select v from t where k=?').get(k);return r?JSON.parse(r.v):undefined;},
 put:(k,v)=>db.prepare('insert into t values(?,?) on conflict(k) do update set v=excluded.v').run(k,JSON.stringify(v)),
 delete:k=>db.prepare('delete from t where k=?').run(k).changes>0,
 list:({prefix='',startAfter='',limit=1000}={})=>new Map(db.prepare('select k,v from t where k like ? and k>? order by k limit ?').all(prefix+'%',startAfter,limit).map(r=>[r.k,JSON.parse(r.v)]))};
const obj=new BoardChatStore({storage:{kv,transactionSync(fn){db.exec('begin immediate');try{const v=fn();db.exec('commit');return v;}catch(e){db.exec('rollback');throw e;}}}});
const env={ASSETS:{fetch:()=>new Response('asset')},CHAT_STORE:{idFromName:x=>x,get:()=>({fetch:r=>obj.fetch(r)})}};
let net=0,online=true;globalThis.fetch=async(url,init)=>{net++;if(!online)throw Error('offline test');return worker.fetch(new Request(new URL(url,'https://fixture.test'),init),env);};
await import('../../public/study/boardstore.js');
const doc=(id,text)=>({id,t:text,u:Date.now(),msgs:[{mid:'m1',r:'u',t:text}],scene:{elements:[]}});
const scope={id:'device-test'}, open=()=>SLBoardStore.open(scope,()=>{});
async function flush(s){await s.flush();await s.refresh();}
const A=open();await A.load();A.stage('alpha',doc('alpha','initial'));await flush(A);assert.equal(net,0);assert(A.boards().some(x=>x.id==='alpha'));
const B=open();await B.load();assert(B.boards().some(x=>x.id==='alpha'));
A.stage('alpha',null);await flush(A);B.stage('alpha',doc('alpha','stale autosave'));await flush(B);
const C=open();await C.load();assert(!C.boards().some(x=>x.id==='alpha'),'deleted chat must survive reload even if stale tab saves');
C.stage('beta',doc('beta','kept locally'));await flush(C);assert.equal(net,0,'No device upload without opt-in');
assert(C.enableCloud(true));await flush(C);for(let i=0;i<4;i++)await flush(C);
assert(net>0);const owner=localStorage.getItem('studylab:board-owner-v1');assert(/^[a-f0-9]{64}$/.test(owner));
const get=async(id)=>{const r=await worker.fetch(new Request('https://fixture.test/api/assist-boards?id='+id,{headers:{'x-board-owner':owner}}),env);return r.json();};
assert((await get('alpha')).deleted);assert.equal((await get('beta')).board.t,'kept locally');
C.stage('beta',null);await flush(C);for(let i=0;i<3;i++)await flush(C);
assert((await get('beta')).deleted);
const D=open();await D.load();await D.refresh();assert(!D.boards().some(x=>x.id==='beta'));
assert(C.enableCloud(false));const before=net;C.stage('offlineLocal',doc('offlineLocal','offline'));await flush(C);assert.equal(net,before);
assert(C.enableCloud(true));await flush(C);for(let i=0;i<3;i++)await flush(C);assert.equal((await get('offlineLocal')).board.t,'offline');
// A pending local delete must rebase against a remote edit, not resurrect.
C.stage('gamma',doc('gamma','initial'));await flush(C);for(let i=0;i<3;i++)await flush(C);
let gamma=await get('gamma');assert.equal(gamma.board.t,'initial');
assert(C.enableCloud(false));C.stage('gamma',null);await flush(C);
let changed=await worker.fetch(new Request('https://fixture.test/api/assist-boards?id=gamma',{method:'PUT',headers:{'x-board-owner':owner,'content-type':'application/json'},body:JSON.stringify({base:gamma.revision,op:'other-edit',board:doc('gamma','other tab edit')})}),env);assert.equal(changed.status,200);
assert(C.enableCloud(true));for(let i=0;i<30;i++){await flush(C);if((await get('gamma')).deleted)break;await new Promise(r=>setTimeout(r,20));}
assert((await get('gamma')).deleted,'local delete must win after revision conflict');
assert(!C.boards().some(x=>x.id==='gamma'));
// Reproduce live page holding its displayedBase while the AI is busy.
C.enableCloud(false);
const E=open();await E.load();E.stage('cascade',doc('cascade','initial'));await flush(E);
const base=E.baseline('cascade');
for(let i=1;i<=12;i++){E.stage('cascade',doc('cascade','autosave '+i),base);await flush(E);}
await E.refresh();const copies=E.boards().filter(b=>b.t.includes('conflict copy'));
console.log('REGRESSION same-tab 12 autosaves with unchanged displayedBase:',copies.length,'copies, original:',E.boards().find(x=>x.id==='cascade')?.t);
assert.equal(copies.length,0,'Sequential same-tab saves must not create conflict copies');assert.equal(E.boards().find(x=>x.id==='cascade').t,'autosave 12');
// Also test same stale displayed baseline on the cloud-backed route.
assert(E.enableCloud(true));for(let i=0;i<5;i++)await flush(E);
E.stage('cloudCascade',doc('cloudCascade','initial'));await flush(E);
const cloudBase=E.baseline('cloudCascade');
for(let i=1;i<=12;i++){E.stage('cloudCascade',doc('cloudCascade','cloud autosave '+i),cloudBase);await flush(E);}
assert.equal((await get('cloudCascade')).board.t,'cloud autosave 12');
assert.equal(E.boards().filter(b=>b.t.includes('conflict copy')).length,0);
// Genuine independent writer conflicts still preserve both variants.
E.enableCloud(false);E.stage('realConflict',doc('realConflict','initial'));await flush(E);
const old=E.baseline('realConflict');
await import('../../public/study/boardstore.js?other-writer');
const Other=SLBoardStore.open(scope,()=>{});await Other.load();
Other.stage('realConflict',doc('realConflict','other writer'),Other.baseline('realConflict'));await flush(Other);
E.stage('realConflict',doc('realConflict','mine'),old);await flush(E);await E.refresh();
assert.equal(E.boards().find(b=>b.id==='realConflict').t,'other writer');
assert(E.boards().some(b=>b.t.includes('mine (conflict copy)')));
console.log('PASS cloud repeated autosaves and genuine independent conflict preservation');
console.log('PASS IndexedDB local save/delete/reload, stale-tab no resurrection, no implicit network upload, opt-in migration/tombstones, pause/resume');
process.exit(0);
