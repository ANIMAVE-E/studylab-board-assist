import { connectorStoreFetch, connectorWsMessage } from "./connector-relay.js";
// Cloudflare SQLite-backed Durable Object. A single small standalone store
// owns all device-scoped records so quotas, revision CAS and tombstones are
// atomic. No LOGS namespace fallback, and raw device tokens never persist.
const MAX_BODY=4*1024*1024, OWNER_MAX_BYTES=24*1024*1024, GLOBAL_MAX_BYTES=128*1024*1024;
const OWNER_MAX_RECORDS=400, GLOBAL_MAX_OWNERS=512, OWNER_RATE=180, GLOBAL_RATE=1200;
const ID=/^[A-Za-z0-9_-]{1,128}$/, OWNER=/^[a-f0-9]{64}$/;
const json=(o,status=200,headers={})=>new Response(JSON.stringify(o),{status,headers:{"content-type":"application/json","cache-control":"no-store",...headers}});
const err=(error,status,extra={})=>json({error,...extra},status);
const encoder=new TextEncoder();
async function hash(t){const buf=await crypto.subtle.digest("SHA-256",encoder.encode(t));return Array.from(new Uint8Array(buf)).map(x=>x.toString(16).padStart(2,"0")).join("");}
async function readBounded(req){
  if(Number(req.headers.get("content-length")||0)>MAX_BODY)return null;
  if(!req.body)return "";
  const reader=req.body.getReader(),decoder=new TextDecoder();let size=0,str="";
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY){await reader.cancel();return null;}str+=decoder.decode(value,{stream:true});}return str+decoder.decode();}
  finally{reader.releaseLock();}
}
export async function assistBoards(request,env,url=new URL(request.url)){
  if(!env.CHAT_STORE)return json({error:"local_only",message:"Cloud backup is not configured. Chats stay on this device."},501,{"x-assist-boards-mode":"local-only"});
  if(!["GET","PUT"].includes(request.method))return err("method_not_allowed",405);
  const token=request.headers.get("x-board-owner")||"";
  // UUID or a 32-byte random device token encoded as hex. Treat it as a
  // bearer credential, hash before routing, and never log its value.
  if(!/^(?:[a-f0-9]{64}|[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/i.test(token))return err("bad_owner",400);
  const id=url.searchParams.get("id");
  if((request.method==="PUT"||id!==null)&&(!id||!ID.test(id)))return err("bad_id",400);
  // Explicit same-origin check for browser requests; no CORS or credentials in responses.
  const origin=request.headers.get("origin");
  if(origin && origin!==url.origin)return err("origin_denied",403);
  const owner=await hash(token),headers=new Headers({"x-board-owner-hash":owner,"content-type":"application/json"});
  if(request.method==="GET")return env.CHAT_STORE.get(env.CHAT_STORE.idFromName("standalone-chat-store-v1")).fetch(new Request(url,{headers}));
  const raw=await readBounded(request);if(raw===null)return err("too_large",413);
  return env.CHAT_STORE.get(env.CHAT_STORE.idFromName("standalone-chat-store-v1")).fetch(new Request(url,{method:"PUT",headers,body:raw}));
}
export class BoardChatStore {
  constructor(ctx,env){this.ctx=ctx;this.storage=ctx.storage;}
  async webSocketMessage(ws,message){return connectorWsMessage(ws,message,this.storage,this.ctx);}
  async webSocketClose(){}
  async webSocketError(){}
  async fetch(request){
    // Connector relay lives in a separate instance of this class
    // ("connector-relay-v1"); only worker.js sets this header, and the
    // relay paths are the only ones it may reach.
    if(request.headers.get("x-connector-relay")==="1"&&new URL(request.url).pathname.startsWith("/api/connector/"))
      return connectorStoreFetch(request,this.storage,this.ctx);
    const u=new URL(request.url), owner=request.headers.get("x-board-owner-hash")||"", id=u.searchParams.get("id"), kv=this.storage.kv;
    if(!OWNER.test(owner))return err("bad_owner",400);
    if(!kv||typeof this.storage.transactionSync!=="function")return err("atomic_storage_unavailable",503);
    const prefix="m:"+owner+":", metaKey=prefix+id,recordKey="b:"+owner+":"+id,ownerKey="o:"+owner;
    if(request.method==="GET"){
      if(id===null){
        const after=u.searchParams.get("after");if(after&&!ID.test(after))return err("bad_cursor",400);
        const rows=[...kv.list({prefix,limit:101,...(after?{startAfter:prefix+after}:{})})].map(pair=>pair[1]);
        const boards=rows.slice(0,100).map(({id,revision,deleted})=>({id,revision,deleted}));
        return json({boards,next:rows.length>100?boards[boards.length-1].id:null});
      }
      if(!ID.test(id))return err("bad_id",400);
      const m=kv.get(metaKey);
      if(!m)return json({board:null,revision:0,deleted:true});
      if(m.deleted)return json({board:null,revision:m.revision,deleted:true});
      const board=kv.get(recordKey);if(!board)return err("storage_inconsistent",503);
      return json({board,revision:m.revision,deleted:false});
    }
    if(request.method!=="PUT"||!id||!ID.test(id))return err("bad_request",400);
    const raw=await readBounded(request);if(raw===null)return err("too_large",413);
    let payload;try{payload=JSON.parse(raw);}catch{return err("bad_request",400);}
    if(!payload||typeof payload!=="object"||Array.isArray(payload))return err("bad_request",400);
    const {base,op,board}=payload;
    if(!Number.isSafeInteger(base)||base<0||typeof op!=="string"||!ID.test(op)||
       (board!==null&&(!board||typeof board!=="object"||Array.isArray(board)||board.id!==id)))return err("bad_request",400);
    const boardSize=board===null?0:encoder.encode(JSON.stringify(board)).length;
    if(boardSize>MAX_BODY)return err("too_large",413);
    const fingerprint=await hash(JSON.stringify({base,op,board})),minute=Math.floor(Date.now()/60000);
    // Only synchronous storage methods inside transactionSync: concurrent
    // requests cannot race a deletion against a save. No awaits or KV read-then-put.
    return this.storage.transactionSync(()=>{
      const existing=kv.get(metaKey),current=existing?.revision||0;
      if(existing?.op===op){
        if(existing.fingerprint!==fingerprint)return err("operation_conflict",409,{revision:current,deleted:!!existing.deleted});
        return json({revision:current,deleted:!!existing.deleted,deduped:true});
      }
      if(existing?.deleted&&board!==null)return err("tombstoned",409,{revision:current,deleted:true});
      if(base!==current)return err("conflict",409,{revision:current,deleted:!!existing?.deleted});
      if(existing?.deleted&&board===null)return json({revision:current,deleted:true,deduped:true});
      const oldOwner=kv.get(ownerKey),global=kv.get("global")||{bytes:0,owners:0,minute:0,writes:0};
      const own=oldOwner||{bytes:0,count:0,minute:0,writes:0};
      const nextOwnBytes=own.bytes-(existing?.bytes||0)+boardSize;
      const nextGlobalBytes=global.bytes-(existing?.bytes||0)+boardSize;
      if(nextOwnBytes>OWNER_MAX_BYTES||nextGlobalBytes>GLOBAL_MAX_BYTES||(!existing&&own.count>=OWNER_MAX_RECORDS)||(!oldOwner&&global.owners>=GLOBAL_MAX_OWNERS))return err("quota",413);
      const writes=(own.minute===minute?own.writes:0)+1, globalWrites=(global.minute===minute?global.writes:0)+1;
      // Deletes remain possible at the write quota to let the owner remove data.
      if(board!==null&&(writes>OWNER_RATE||globalWrites>GLOBAL_RATE))return err("rate_limited",429);
      const revision=current+1,meta={id,revision,deleted:board===null,bytes:boardSize,op,fingerprint};
      if(board===null)kv.delete(recordKey);else kv.put(recordKey,board);
      kv.put(metaKey,meta);
      kv.put(ownerKey,{bytes:nextOwnBytes,count:own.count+(existing?0:1),minute,writes});
      kv.put("global",{bytes:nextGlobalBytes,owners:global.owners+(oldOwner?0:1),minute,writes:globalWrites});
      return json({revision,deleted:meta.deleted});
    });
  }
}
