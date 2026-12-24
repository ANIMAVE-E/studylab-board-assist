// Optional Meta playground settings, separated from native board semantics.
// Safe default is unchanged: no web search/tools/schema unless selected.
(function(root){
"use strict";
function settings(raw){
  raw=raw||{};
  function num(k,d,min,max){return typeof raw[k]==="number"&&Number.isFinite(raw[k])?Math.max(min,Math.min(max,raw[k])):d;}
  return {temperature:num("temperature",.4,0,2),top_p:num("top_p",.95,0,1),max_output_tokens:Math.round(num("max_output_tokens",2500,64,32000)),
    stream:raw.stream!==false,web_search:raw.web_search===true,response_format:["text","json_object","json_schema"].includes(raw.response_format)?raw.response_format:"text",response_schema:String(raw.response_schema||"").slice(0,8000),
    examples:(Array.isArray(raw.examples)?raw.examples:[]).slice(0,8).map(e=>({role:["user","assistant","system","developer"].includes(e?.role)?e.role:"user",content:String(e?.content||"").slice(0,2000)})),
    tools:(Array.isArray(raw.tools)?raw.tools:[]).slice(0,8).map(t=>({name:String(t?.name||"").slice(0,64),description:String(t?.description||"").slice(0,500),parameters:String(t?.parameters||"").slice(0,4000)}))};
}
function extras(payload,set,boardMode){
  const tools=[],notes=[];
  if(set.web_search)tools.push({type:"web_search"});
  // Custom declarations have no bound execution handler here. Keep native
  // board tool semantics unaffected; plain-chat playground can inspect
  // provider requests without falsely executing them.
  if(!boardMode)for(const t of set.tools){
    if(!/^[A-Za-z0-9_.-]{1,64}$/.test(t.name)||(t.name.match(/\./g)||[]).length>1){if(t.name)notes.push("Invalid function name; declaration omitted");continue;}
    let schema={type:"object",properties:{}};
    if(t.parameters.trim()){try{schema=JSON.parse(t.parameters);}catch{notes.push("Invalid function parameters JSON; declaration omitted");continue;}}
    if(!schema||schema.type!=="object"||Array.isArray(schema)||Array.isArray(schema.properties)){notes.push("Function parameters must be an object schema");continue;}
    tools.push({type:"function",name:t.name,...(t.description?{description:t.description}:{}),parameters:schema});
  }
  if(tools.length)payload.tools=tools;
  if(!boardMode&&set.response_format==="json_object")payload.text={format:{type:"json_object"}};
  else if(!boardMode&&set.response_format==="json_schema"){
    try{const schema=JSON.parse(set.response_schema||"{}");if(!schema||typeof schema!=="object"||Array.isArray(schema)||schema.type!=="object")throw Error();payload.text={format:{type:"json_schema",name:"response",schema,strict:true}};}
    catch{notes.push("Invalid response schema; using plain text");}
  }
  if(boardMode&&set.response_format!=="text")notes.push("JSON response format is paused for Board On so native drawing commands work");
  if(boardMode&&set.tools.length)notes.push("Unattached custom functions are available in Board Off playground only");
  return {payload,notes};
}
function shape(raw){
  let v=raw,len=typeof raw==="string"?raw.length:0;
  try{if(typeof raw==="string")v=JSON.parse(raw);}catch{return {format:"unparsed",chars:len,valuesLogged:false};}
  const type=v===null?"null":Array.isArray(v)?"array":typeof v,o={format:type,chars:len,valuesLogged:false};
  if(type==="object"&&v){o.fields=Object.keys(v).length;o.types={};Object.values(v).forEach(x=>{const t=x===null?"null":Array.isArray(x)?"array":typeof x;o.types[t]=(o.types[t]||0)+1;});}
  if(type==="array")o.items=v.length;return o;
}
function safeCitation(a){
  if(a?.type!=="url_citation"||!a.url)return null;
  try{const u=new URL(a.url);if(u.protocol!=="https:"||u.username||u.password)return null;
    // Safe user-facing sources. Avoid Markdown link injection.
    const url=u.href.replace(/[()]/g,c=>c==="("?"%28":"%29"),title=String(a.title||u.hostname).replace(/[\[\]\n\r]/g," ").slice(0,120);
    return {url,title};}catch{return null;}
}
function collector(){
  let ids=new Set(),calls=[],searches=0,citations=[],failed=false,completed=false,text="";
  function cite(a){const x=safeCitation(a);if(x&&!citations.some(v=>v.url===x.url))citations.push(x);}
  function output(items,final){
    if(!Array.isArray(items))return;
    if(final&&items.length){ids.clear();calls=[];searches=0;}
    for(const o of items){if(!o)continue;const id=o.call_id||o.id;if(id&&ids.has(id))continue;if(id)ids.add(id);
      if(o.type==="web_search_call")searches++;
      if(o.type==="function_call")calls.push({name:/^[A-Za-z0-9_.-]{1,64}$/.test(o.name||"")?o.name:"tool",argumentShape:shape(o.arguments||"")});
      for(const c of o.content||[])for(const a of c.annotations||[])cite(a);
    }
  }
  function event(ev){
    if(!ev)return;
    if(ev.type==="response.output_text.delta"&&typeof ev.delta==="string")text+=ev.delta;
    else if(ev.type==="response.output_text.annotation.added")cite(ev.annotation);
    else if(ev.type==="response.output_item.done")output([ev.item],false);
    else if(ev.type==="response.completed"){
      if(ev.response&&typeof ev.response==="object"&&!Array.isArray(ev.response)){completed=true;response(ev.response);}
      else failed=true;
    }
    if(ev.error||["response.failed","response.incomplete","response.cancelled","error"].includes(ev.type))failed=true;
  }
  function response(r){
    if(!r)return;
    if((r.status!=null&&r.status!=="completed")||r.incomplete_details||r.error||
      (Array.isArray(r.choices)&&r.choices.some(c=>c?.finish_reason&&["length","content_filter"].includes(c.finish_reason))))failed=true;
    if(typeof r.output_text==="string"&&r.output_text.length)text=r.output_text;
    else if(Array.isArray(r.output)){const t=r.output.flatMap(o=>o?.content||[]).map(c=>c?.text||"").join("");if(t)text=t;}
    else if(r.choices?.[0]?.message?.content)text=String(r.choices[0].message.content);
    output(r.output,true);
  }
  // An SSE response is complete only after its terminal response.completed event.
  // A closed connection (even after a syntactically complete draw block) is not that event.
  function finish(streamed){if(streamed&&!completed)failed=true;return result();}
  function result(){return {text,failed,completed,calls,searches,citations};}
  return {event,response,finish,result,malformed:()=>{failed=true;}};
}
const api={settings,extras,collector,shape,safeCitation};if(typeof module!=="undefined"&&module.exports)module.exports=api;root.SLMetaPlayground=api;
})(typeof window!=="undefined"?window:globalThis);
