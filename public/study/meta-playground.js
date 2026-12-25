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
// Reasoning tokens count against max_output_tokens. At high/max effort the
// 2500 default can be spent entirely on reasoning, returning HTTP 200 with
// no message text (live 2026-12-24, muse-ember-1.1 effort max). Floor the
// budget by effort; a larger user setting always wins.
function outputBudget(effort,setTokens){
  const floor={low:0,medium:4000,high:8000,max:16000}[effort]||0;
  const n=typeof setTokens==="number"&&Number.isFinite(setTokens)?setTokens:2500;
  return Math.max(64,Math.min(32000,Math.max(Math.round(n),floor)));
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
  let ids=new Set(),calls=[],searches=0,citations=[],failed=false,completed=false,text="",
      status="",incompleteReason="",refusal="",usage=null;
  function cite(a){const x=safeCitation(a);if(x&&!citations.some(v=>v.url===x.url))citations.push(x);}
  function partText(c){
    if(!c)return "";
    if(typeof c==="string")return c;
    if(c.type==="refusal"&&typeof c.refusal==="string"){refusal+=c.refusal;return "";}
    if(typeof c.text==="string")return c.text;
    if(typeof c.output_text==="string")return c.output_text;
    return "";
  }
  function itemsText(items){
    if(!Array.isArray(items))return "";
    let t="";
    for(const o of items){if(!o||o.type==="reasoning")continue;
      if(typeof o.text==="string"&&o.type!=="function_call")t+=o.text;
      for(const c of (Array.isArray(o.content)?o.content:[]))t+=partText(c);
    }
    return t;
  }
  function output(items,final){
    if(!Array.isArray(items))return;
    if(final&&items.length){ids.clear();calls=[];searches=0;}
    for(const o of items){if(!o)continue;const id=o.call_id||o.id;if(id&&ids.has(id))continue;if(id)ids.add(id);
      if(o.type==="web_search_call")searches++;
      if(o.type==="function_call")calls.push({name:/^[A-Za-z0-9_.-]{1,64}$/.test(o.name||"")?o.name:"tool",argumentShape:shape(o.arguments||"")});
      for(const c of o.content||[])for(const a of c.annotations||[])cite(a);
    }
  }
  function noteResponse(r){
    if(!r||typeof r!=="object")return;
    if(typeof r.status==="string")status=r.status;
    const reason=r.incomplete_details?.reason||r.error?.code||r.error?.type||"";
    if(reason)incompleteReason=String(reason).slice(0,80);
    if(r.usage&&typeof r.usage==="object")usage={
      input_tokens:r.usage.input_tokens??r.usage.prompt_tokens??null,
      cached_tokens:r.usage.input_tokens_details?.cached_tokens??r.usage.prompt_tokens_details?.cached_tokens??null,
      output_tokens:r.usage.output_tokens??r.usage.completion_tokens??null,
      reasoning_tokens:r.usage.output_tokens_details?.reasoning_tokens??r.usage.reasoning_tokens??null};
  }
  function event(ev){
    if(!ev)return;
    if(ev.type==="response.output_text.delta"){
      if(typeof ev.delta==="string")text+=ev.delta;
      else if(ev.delta&&typeof ev.delta.text==="string")text+=ev.delta.text;
    }
    else if(ev.type==="response.output_text.done"&&typeof ev.text==="string"&&ev.text.length>text.length)text=ev.text;
    else if(ev.type==="response.content_part.done"){const t=partText(ev.part);if(t&&!text.includes(t))text+=t;}
    else if(ev.type==="response.refusal.delta"&&typeof ev.delta==="string")refusal+=ev.delta;
    else if(ev.type==="response.refusal.done"&&typeof ev.refusal==="string")refusal=ev.refusal;
    else if(ev.type==="response.output_item.done"){
      output([ev.item],false);
      const t=itemsText([ev.item]);if(t&&!text)text=t;
    }
    else if(["response.completed","response.incomplete","response.failed"].includes(ev.type)){
      if(ev.response&&typeof ev.response==="object"&&!Array.isArray(ev.response)){
        if(ev.type==="response.completed")completed=true;
        response(ev.response);
      }else if(ev.type==="response.completed")failed=true;
      if(ev.type!=="response.completed"){failed=true;if(!incompleteReason)incompleteReason=ev.type.replace("response.","");}
    }
    if(ev.error||["response.cancelled","error"].includes(ev.type)){failed=true;
      if(!incompleteReason)incompleteReason=String(ev.error?.code||ev.type).slice(0,80);}
  }
  function response(r){
    if(!r)return;
    noteResponse(r);
    if((r.status!=null&&r.status!=="completed")||r.incomplete_details||r.error||
      (Array.isArray(r.choices)&&r.choices.some(c=>c?.finish_reason&&["length","content_filter"].includes(c.finish_reason))))failed=true;
    if(Array.isArray(r.choices)&&r.choices.some(c=>c?.finish_reason==="length")&&!incompleteReason)incompleteReason="max_output_tokens";
    let t="";
    if(typeof r.output_text==="string"&&r.output_text.length)t=r.output_text;
    if(!t)t=itemsText(r.output);
    if(!t&&r.choices?.[0]?.message){
      const m=r.choices[0].message;
      t=typeof m.content==="string"?m.content:(Array.isArray(m.content)?m.content.map(partText).join(""):"");
      if(!t&&typeof m.refusal==="string")refusal+=m.refusal;
    }
    // Streamed deltas win over an empty terminal payload; a fuller final
    // text wins over partial deltas.
    if(t&&(t.length>=text.length||!text))text=t;
    output(r.output,true);
  }
  // An SSE response is complete only after its terminal response.completed event.
  // A closed connection (even after a syntactically complete draw block) is not that event.
  function finish(streamed){if(streamed&&!completed&&!failed)failed=true;return result();}
  function result(){return {text:text||refusal,failed,completed,calls,searches,citations,
    status,incompleteReason,refusal:!!refusal&&!text,usage};}
  return {event,response,finish,result,malformed:()=>{failed=true;}};
}
const api={settings,extras,collector,shape,safeCitation,outputBudget};if(typeof module!=="undefined"&&module.exports)module.exports=api;root.SLMetaPlayground=api;
})(typeof window!=="undefined"?window:globalThis);
