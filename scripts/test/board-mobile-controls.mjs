// UI entry-point regression with the actual boardpage and its current dependencies.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=join(dirname(fileURLToPath(import.meta.url)),'..','..');
const n8Tick = (ms = 0) => new Promise(r => setTimeout(r, ms))
class N8El {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.events = {}; this.open=false; this.children = []; this.dataset = {}
    this.style = { setProperty() {} }; this.attrs = {}; this._q = new Map()
    this.textHistory = []; this.textContent = ''; this.value = ''; this.hidden = false; this.disabled = false
    this.inert = false; this.offsetParent = null; this.parentNode = null
    this.scrollTop = 0; this.scrollHeight = 0; this.clientHeight = 600
    const set = new Set()
    this.classList = { add: c => set.add(c), remove: c => set.delete(c),
      contains: c => set.has(c), toggle: (c, f) => { if (f === undefined ? !set.has(c) : f) set.add(c); else set.delete(c) } }
  }
  set textContent(v) { this._text = String(v); if (this.textHistory) this.textHistory.push(this._text) }
  get textContent() { return this._text || '' }
  set innerHTML(v) { this._html = String(v); this._q.clear() }
  get innerHTML() { return this._html || '' }
  get firstChild() { if (!this._first) this._first = new N8El(); return this._first }
  querySelector(sel) {
    if (!this._q.has(sel)) { const e = new N8El(); e._sel = sel; this._q.set(sel, e) }
    return this._q.get(sel)
  }
  querySelectorAll() { return [] }
  closest() { return null }
  contains(el) { return el===this||this.children.includes(el); }
  setAttribute(k, v) { this.attrs[k] = String(v) }
  getAttribute(k) { return this.attrs[k] ?? null }
  addEventListener(name, handler) { (this.events[name] ||= []).push(handler); }
  emit(name,event={}) { const e={target:this,preventDefault(){},stopPropagation(){},...event}; for(const f of this.events[name]||[])f(e); }
  showModal(){this.open=true;}
  close(){this.open=false;this.emit("close");}
  appendChild(c) { this.children.push(c); c.parentNode = this; return c }
  focus() {} select() {} click() { this.clicked = true; this.emit("click"); }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(x => x !== this); this.parentNode = null; this.removed = true }
  scrollIntoView() {}
  getBoundingClientRect() { return { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 } }
}

function n8World(seed = {}) {
  const store = new Map(Object.entries(seed))
  const records=new Map(); let prefs={};let cloud=false; const copy=x=>x==null?x:JSON.parse(JSON.stringify(x));
  const mounts = []; const downloads = []; const rafQ = []; const created = []
  const sandbox = {}
  sandbox.window = sandbox; sandbox.globalThis = sandbox
  sandbox.crypto = { randomUUID: (()=>{let n=0;return ()=>"id-"+(++n)})() }
  const scope={id:1,epoch:1}; sandbox.SLSync={capture:()=>scope,current:s=>s===scope}
  const fakeBoardStore={load:async()=>[...records.values()].map(copy),boards:()=>[...records.values()].map(copy),
    preferences:()=>copy(prefs),setPreferences:p=>{prefs=copy(p)},baseline:id=>copy(records.get(id)),
    stage:(id,value)=>value==null?records.delete(id):records.set(id,copy(value)),
    hasPending:()=>false,isOwnAcknowledged:()=>false,refresh:async()=>{},flush:async()=>{},status:()=> "Saved",legacyRecovery:()=>null,exportLegacy:()=>null,cloudEnabled:()=>cloud,enableCloud:v=>(cloud=!!v,true)}
  sandbox.SLBoardStore={open:()=>fakeBoardStore}
  sandbox.console = console; sandbox.setTimeout = setTimeout; sandbox.clearTimeout = clearTimeout
  sandbox.setInterval = setInterval; sandbox.clearInterval = clearInterval
  sandbox.performance = performance; sandbox.TextEncoder = TextEncoder; sandbox.TextDecoder = TextDecoder; sandbox.Blob = Blob; sandbox.AbortController = AbortController
  sandbox.URL = class extends URL { static createObjectURL(b) { downloads.push(b); return 'blob:x' + downloads.length } static revokeObjectURL() {} }
  sandbox.requestAnimationFrame = fn => { rafQ.push(fn); return rafQ.length }
  sandbox.innerWidth = 1280; sandbox.innerHeight = 800
  sandbox.matchMedia = () => ({ matches: false })
  sandbox.getComputedStyle = () => ({ display: 'block', visibility: 'visible', opacity: '1' })
  sandbox.confirm = () => true
  sandbox.fetch = () => Promise.reject(new Error('offline'))
  sandbox.location = { hash: '#/board', origin: 'https://example.test', pathname: '/study/', href: 'https://example.test/study/' }
  sandbox.history = { replaceState() {} }
  sandbox.navigator = {}
  sandbox.localStorage = {
    getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  }
  const documentEl = new N8El('html')
  documentEl.getAttribute = k => k === 'data-theme' ? 'light' : null
  sandbox.document = {
    body: new N8El('body'), documentElement: documentEl, head: new N8El('head'),
    title: '', hidden: false, activeElement: null,
    createElement: t => { const el = new N8El(t); created.push(el); return el },
    createElementNS: (_, t) => { const el = new N8El(t); created.push(el); return el },
    querySelector: () => null,
    getElementById: () => new N8El(), addEventListener() {},
  }
  sandbox.addEventListener = () => {}
  sandbox.MutationObserver = class { observe() {} disconnect() {} }
  // Fake Excalidraw bundle: controllable async mount.
  sandbox.SLBoard = {
    mount(el, opts) {
      const m = { el, opts, destroyed: false, elements: JSON.parse(JSON.stringify(opts.initialData?.elements || [])),
        files: JSON.parse(JSON.stringify(opts.initialData?.files || {})),
        appState: { width: 1280, height: 720, scrollX: opts.initialData?.appState?.scrollX || 0,
          scrollY: opts.initialData?.appState?.scrollY || 0,
          zoom: { value: opts.initialData?.appState?.zoom?.value || 1 }, selectedElementIds: {} } }
      m.fire = () => opts.onChange(m.elements, m.appState, m.files)
      const handle = {
        appendStep(skels) {
          for (const sk of skels) {
            const e = JSON.parse(JSON.stringify(sk)); e.version = 1; e.isDeleted = false
            if (sk.label) { e.boundElements = [{ id: sk.id + '-t', type: 'text' }]
              m.elements.push(e, { id: sk.id + '-t', type: 'text', x: sk.x, y: sk.y, width: 80, height: 20,
                text: sk.label.text, containerId: sk.id, version: 1, isDeleted: false }) }
            else m.elements.push(e)
          }
          m.fire()
        },
        setViewMode() {}, setTheme() {}, destroy() { m.destroyed = true },
        getAppState: () => m.appState,
        getElements: () => m.elements,
        scrollTo() {},
        api: {
          updateScene(u) {
            if (u.elements) m.elements = u.elements
            if (u.appState) Object.assign(m.appState, u.appState)
            m.fire()
          },
          getSceneElements: () => m.elements.filter(e => !e.isDeleted),
          getSceneElementsIncludingDeleted: () => m.elements,
          getAppState: () => m.appState,
          updateLibrary: async o => Array.isArray(o.libraryItems) ? o.libraryItems : [],
          addFiles() {}, scrollToContent() {},
        },
      }
      m.handle = handle
      m.promise = new Promise(res => { m.resolve = () => res(handle) })
      mounts.push(m)
      return m.promise
    },
  }
  vm.createContext(sandbox)
  for (const f of ['boarddsl.js', 'agentcore.js', 'board-awareness.js', 'meta-playground.js', 'provider-client.js', 'boardpage.js'])
    vm.runInContext(readFileSync(join(root, 'public/study', f), 'utf8'), sandbox, { filename: f })
  const elInner = new N8El(); const elFoot = new N8El()
  function saved(){const active=records.get(prefs.active);return active&&{...copy(active),activeChat:prefs.active,scene:{...copy(active.scene),appState:prefs.camera&&{scrollX:prefs.camera.scrollX,scrollY:prefs.camera.scrollY,zoom:{value:prefs.camera.zoom}}},chats:[...records.values()].filter(x=>x.id!==prefs.active).map(copy)}}
  return { sandbox, store, saved, records, fakeBoardStore, mounts, downloads, rafQ, created, elInner, elFoot,
    BP: sandbox.SL.boardPage, T: sandbox.SL.boardPage._test,
    async settle() { let stable = 0
      for (let i = 0; i < 50 && stable < 3; i++) { let any = false
        for (const m of mounts) if (!m.resolved) { m.resolved = true; m.resolve(); any = true }
        await n8Tick(0); stable = any ? 0 : stable + 1 } },
  }
}
const n8El = (id, extra = {}) => ({ id, type: 'rectangle', x: 0, y: 0, width: 100, height: 60, version: 1, isDeleted: false, ...extra })



const w=n8World({'studylab:api-keys-v1':JSON.stringify({meta:'fake-meta-key'})});w.sandbox.innerWidth=390;
w.sandbox.SL.assist={pick:()=>({model:"stale-shared",effort:"low"}),modelInfo:()=>({choices:{models:[],efforts:[]},providers:[]}),setSharedModelInfo(){},setEffort(){throw Error("Shared setter must not control standalone model");}};
let payloads=[],providerReply="Hello";
let providerInits=[];w.sandbox.fetch=async(url,init)=>{if(url==="https://api.meta.ai/v1/responses"){payloads.push(JSON.parse(init.body));providerInits.push(init);assert.equal(init.headers.Authorization,'Bearer fake-meta-key','direct call with user key');assert(!init.body.includes('fake-meta-key'),'key never in body');return {ok:true,status:200,json:async()=>({status:"completed",output_text:providerReply})};}return {ok:true,json:async()=>({choices:{models:[],efforts:[]},providers:[]})};};
w.BP.render(['board'],w.elInner,w.elFoot);await w.settle();await n8Tick(30);
assert.equal(w.mounts.length,1);
const one={id:'one',t:'First saved chat',rn:1,u:1,msgs:[{r:'u',t:'Keep until approved'}],scene:{elements:[n8El('n1')],files:{}}},two={id:'two',t:'Second saved chat',rn:1,u:2,msgs:[{r:'u',t:'Keep until approved'}],scene:{elements:[n8El('n2')],files:{}}};
w.records.set('one',one);w.records.set('two',two);w.T.applyChat(w.T.cleanChat(one));await w.settle();w.T.state().chats=[two];
const dialog=()=>w.created.filter(e=>e.tagName==='DIALOG'&&e.open).at(-1);
let q=w.T.requestChatManagement('delete-all-chats','');await n8Tick(10);
assert(dialog()?.innerHTML.includes('Delete 2 chats?'));assert.equal(w.records.size,2,'none deleted before approval');
dialog().querySelector('[data-chat-delete-cancel]').click();let r=await q;assert(r.cancelled);assert(w.records.has('one')&&w.records.has('two'));
q=w.T.requestChatManagement('delete-chat','two');await n8Tick(10);assert(dialog().innerHTML.includes('Second saved chat'));dialog().querySelector('[data-chat-delete-confirm]').click();r=await q;assert(r.ok);assert(w.records.has('one')&&!w.records.has('two'),'only approved target deleted');
w.records.set('two',two);w.T.state().chats=[two];
q=w.T.requestChatManagement('delete-all-chats','');await n8Tick(10);w.records.set('third',{...two,id:'third',t:'Added from elsewhere'});dialog().querySelector('[data-chat-delete-confirm]').click();r=await q;assert(!r.ok);assert(w.records.size===3,'changed scope requires fresh approval');
assert(w.T.pureChatCommand('clear all the chat').name==='delete-all-chats');assert(!w.T.pureChatCommand("don't delete all chats"));assert(!w.T.pureChatCommand('explain how to delete all chats'));
let S=w.T.state();
const fab=new N8El('button');fab.setAttribute('data-bd','panel');fab.closest=sel=>sel==='.bd-fab'||sel==='[data-bd]'?fab:null;
S.panel=false;w.elInner.emit('pointerdown',{target:fab,pointerId:13});assert(!S.panel,'do not open or hide on pointerdown');
w.elInner.emit('click',{target:fab});assert(S.panel,'single tap click opens Assist');
function mobileClick(act){const b=new N8El('button');b.setAttribute('data-bd',act);b.closest=sel=>sel==='[data-bd]'?b:null;w.elInner.emit('click',{target:b});}
assert(w.elInner.innerHTML.includes('bdMobileSettings')&&w.elInner.innerHTML.includes('bd-thinking-trace'),'in-place settings and trace mounted');
const taper=[...w.elInner.innerHTML.matchAll(/class="bd-trace-segment"[^>]*--bd-drop-width:([0-9.]+);--bd-drop-alpha:([0-9.]+);--bd-drop-start:([-0-9.]+);--bd-drop-end:([-0-9.]+);/g)];
assert.equal(taper.length,16,'continuous overlapping border segments are mounted');
for(let i=0;i<taper.length;i++){assert(Math.abs((+taper[i][3])-(+taper[i][4])-100)<0.001,'each segment completes one full perimeter');if(i)assert(Math.abs(+taper[i][1]-+taper[i-1][1])<.12,'no abrupt thickness jump');}
assert(+taper[0][1]<+taper[12][1]&&+taper[15][1]<+taper[12][1],'soft tapered drop with rounded leading tip');

assert(w.elInner.innerHTML.includes('data-bd="mobile-tools"'),'toolbar dots mounted');
assert(w.elInner.querySelector('.bd').classList.contains('bd-mobile-tools-collapsed'),'open composer collapses native toolbar');
const nativeBar=w.elInner.querySelector('.bd-board .excalidraw--mobile .App-bottom-bar');
nativeBar.nodeType=1;nativeBar.removeAttribute=k=>delete nativeBar.attrs[k];
nativeBar.getBoundingClientRect=()=>({top:510,bottom:560,height:50,left:14,right:376,width:362});
nativeBar.offsetHeight=50;
w.elInner.querySelector('.bd-shelf').getBoundingClientRect=()=>({bottom:538,top:507,height:31,left:20,right:340,width:320});
mobileClick('mobile-tools');assert(S.mobileToolsOpen);assert(w.elInner.querySelector('.bd').classList.contains('bd-mobile-tools-open'));assert.equal(S.mobileToolbarLift,37);
assert(!nativeBar.inert,'native toolbar is interactive after expanding');
mobileClick('mobile-tools');assert(!S.mobileToolsOpen&&nativeBar.inert,'collapse keeps native tools mounted but noninteractive');
mobileClick('mobile-gear');assert.equal(S.mobilePage,'settings');assert(w.elInner.querySelector('.bd-card').classList.contains('is-mobile-settings'));
mobileClick('mobile-storage');assert.equal(S.mobilePage,'storage');assert.equal(w.elInner.querySelector('#bdMobileBody').getAttribute('data-page'),'storage');
mobileClick('mobile-back');assert.equal(S.mobilePage,'settings');
mobileClick('mobile-advanced');assert.equal(S.mobilePage,'advanced');assert(S.metaAdvanced);
mobileClick('mobile-log');assert.equal(S.mobilePage,'log');
mobileClick('mobile-back');mobileClick('mobile-back');assert(!S.mobilePage);assert(w.elInner.querySelector('#bdMobileSettings').hidden);
const webKey='studylab:meta-server-v1';mobileClick('mobile-web');assert.equal(JSON.parse(w.store.get(webKey)).settings['muse-spark-1.3'].web_search,true);
mobileClick('mobile-web');assert.equal(JSON.parse(w.store.get(webKey)).settings['muse-spark-1.3'].web_search,false);
mobileClick('mobile-history');assert(S.mobileHistory);mobileClick('mobile-history');assert(!S.mobileHistory);
const blankCard=new N8El();blankCard.closest=sel=>sel==='.bd-card'?blankCard:null;
w.elInner.emit('pointerup',{target:blankCard,pointerType:'touch',clientX:100,clientY:100});assert(S.panel,'first tap does not close');
w.elInner.emit('pointerup',{target:blankCard,pointerType:'touch',clientX:100,clientY:100});assert(!S.panel&&S.mobileCollapsed,'second tap collapses');
w.elInner.emit('click',{target:fab});assert(S.panel&&!S.mobileCollapsed,'single tap restores without long press');


// Integration: input -> actual delegated arrow click -> provider; keyboard and native submit exercise same path.
// Default Meta max token value (2500) is not divisible by the old step=64.
// The previous mobile reparenting enrolled this hidden, invalid input in the chat form.
assert(w.elInner.innerHTML.includes('class="bd-form" novalidate'));
assert(w.elInner.innerHTML.includes('formnovalidate class="bd-send" data-bd="composer-send"'));
assert(w.elInner.querySelector('#bdMetaSettings').innerHTML.includes('step="1" value="2500"'));
const input=w.elInner.querySelector('#bdIn');input.id='bdIn';input.closest=()=>null;
let count=payloads.length;S.boardAI=false;
input.value='Mobile arrow event check';w.elInner.emit('input',{target:input});
mobileClick('composer-send');await n8Tick(30);assert.equal(payloads.length,count+1,'arrow click calls actual provider');assert.equal(input.value,'');
count=payloads.length;input.value='Mobile keyboard event check';w.elInner.emit('input',{target:input});
w.elInner.emit('keydown',{target:input,key:'Enter',shiftKey:false,isComposing:false});await n8Tick(30);
assert.equal(payloads.length,count+1,'keyboard Enter sends once');assert.equal(input.value,'');
count=payloads.length;input.value='Mobile native form event check';
const form=new N8El('form');form.closest=sel=>sel==='.bd-form'?form:null;
w.elInner.emit('submit',{target:form});await n8Tick(30);assert.equal(payloads.length,count+1,'native form submit sends once');
count=payloads.length;input.value='Keep draft while adjusting settings';mobileClick('mobile-gear');
w.elInner.emit('submit',{target:form});await n8Tick(15);assert.equal(payloads.length,count,'settings Enter never sends draft');
assert.equal(input.value,'Keep draft while adjusting settings');mobileClick('mobile-gear');input.value='';

mobileClick('composer-plus');assert(!w.elInner.querySelector('#bdComposerMenu').hidden);
mobileClick('attach');assert(w.elInner.querySelector('#bdFileIn').clicked,'attachment opens file picker');
mobileClick('model');assert(S.modelpop);assert(w.elInner.querySelector('#bdModelPop').innerHTML.includes('data-bd-effort-value="max"'));assert(w.elInner.querySelector('#bdModelPop').innerHTML.includes('muse-spark-1.3'));assert(!w.elInner.querySelector('#bdModelPop').innerHTML.includes('claude-sonnet'),'picker hides providers without a saved key');
const modelChoice=new N8El('button');modelChoice.setAttribute('data-bd-model-choice','muse-ember-1.1');
modelChoice.closest=sel=>sel==='[data-bd-model-choice],[data-bd-meta-model]'?modelChoice:null;
w.elInner.emit('click',{target:modelChoice});assert.equal(JSON.parse(w.store.get(webKey)).model,'muse-ember-1.1');assert(!S.modelpop);
modelChoice.setAttribute('data-bd-model-choice','muse-spark-1.3');w.elInner.emit('click',{target:modelChoice});
mobileClick('mobile-gear');const wasBoard=S.boardAI;mobileClick('board-ai');assert.equal(S.boardAI,!wasBoard);mobileClick('board-ai');assert.equal(S.boardAI,wasBoard);
mobileClick('mobile-storage');mobileClick('cloud-enable');assert(w.fakeBoardStore.cloudEnabled());mobileClick('cloud-pause');assert(!w.fakeBoardStore.cloudEnabled());
mobileClick('import-chats');assert(w.elInner.querySelector('#bdImport').clicked,'Import opens file chooser');
const dlBefore=w.downloads.length;mobileClick('export-chats');assert(w.downloads.length>dlBefore,'Export produces file');
mobileClick('mobile-back');mobileClick('mobile-log');let copied='';w.sandbox.navigator.clipboard={writeText:t=>{copied=t;return Promise.resolve();}};
mobileClick('log-copy');assert(copied.length>0,'Copy log puts trace on clipboard');
const logBefore=w.downloads.length;mobileClick('log-export');assert(w.downloads.length>logBefore,'Export log produces file');
mobileClick('log-clear');assert(w.records.has('one'),'clearing log does not delete chats');
mobileClick('mobile-back');mobileClick('mobile-back');
for(const val of ['medium','high','max','low']){
  const option=new N8El('button');option.setAttribute('data-bd-effort-value',val);option.closest=sel=>sel==='[data-bd-effort-value]'||sel==='.bd-effort-chip'?option:null;
  S.effortChoices=['low','medium','high','max'];S.effortpop=true;w.elInner.emit('pointerdown',{target:option,pointerId:14});w.elInner.emit('click',{target:option});
  assert.equal(w.T.standaloneEffort(),val,'selected actual standalone value '+val);
  S.boardAI=false;assert(w.T.ask('Explain fixture concept '+val));assert(S.mobileThinking,'outline starts while provider waits');await n8Tick(30);
  assert.equal(payloads.at(-1).reasoning.effort,val,'actual serialized provider effort '+val);
  assert(!S.busy);assert(!S.mobileThinking,'thinking stops after response');
}
providerReply='Okay, we can continue.';S.boardAI=true;
const priorCount=payloads.length;assert(w.T.ask('हाँ हाँ'));await n8Tick(30);
assert.equal(payloads.length,priorCount+1,'acknowledgment goes through the actual model path, not a deterministic laser command');
assert(payloads.at(-1).input.some(x=>x.role==='user'&&x.content.includes('हाँ हाँ')));
assert(!S.busy);
// Light pre-context carries the actual screen as information (phone here),
// with the soft horizontal-blackboard suggestion, no strict layout rule.
{
 const sys=payloads.at(-1).input.find(x=>x.role==='system').content;
 const tail=payloads.at(-1).input.at(-1).content;
 assert(!sys.includes('390x800'),'volatile screen not in cacheable system prefix');
 assert(tail.includes('390x800')&&tail.includes('a phone'),'phone viewport in volatile tail: '+tail.slice(0,400));
 assert(sys.includes('wide horizontal blackboard')&&sys.includes('not a rule'),'soft horizontal suggestion');
 assert(sys.includes('next diagram'),'diagram pacing suggestion');
 // Same ask on a laptop screen reports the laptop viewport instead.
 w.sandbox.innerWidth=1440;w.sandbox.innerHeight=900;
 const c2=payloads.length;assert(w.T.ask('Explain caching on the board'));await n8Tick(80);
 assert(payloads.length>=c2+1);
 const sys2=payloads[c2].input.find(x=>x.role==='system').content;
 const tail2=payloads[c2].input.at(-1).content;
 assert.equal(sys2,sys,'system prefix identical phone vs laptop (cache)');
 assert(tail2.includes('1440x900')&&tail2.includes('laptop/desktop'),'laptop viewport in volatile tail');
 assert(!S.busy);
 w.sandbox.innerWidth=390;w.sandbox.innerHeight=800;
}
const boardHost=w.elInner.querySelector('.bd-board');boardHost.clientWidth=390;boardHost.clientHeight=750;
const beforeLaser=w.created.filter(e=>e.getAttribute('class')==='bd-laser-trail').length;
providerReply='Okay, let us continue.\ntool: laser';assert(w.T.ask('हाँ हाँ'));await n8Tick(50);
assert.equal(w.mounts.at(-1).appState.activeTool?.type,'laser','model tool selection remains a real native selection');
assert.equal(w.created.filter(e=>e.getAttribute('class')==='bd-laser-trail').length,beforeLaser,'model selection never invents a host demo stroke');
assert(S.msgs.at(-1).t.includes('Okay, let us continue.'),'normal prose not replaced by tool receipt');
assert(!S.busy);
// Real UI dispatcher + model-driven native tool mutation, with no paid request.
const originalFetch=w.sandbox.fetch;
const toolText='tool: rectangle';
const sseEvent=ev=>'data: '+JSON.stringify(ev)+'\n\n';
const nativeBefore=w.mounts.at(-1).appState.activeTool?.type;
const sceneBefore=JSON.stringify(w.mounts.at(-1).elements);
let completeStream=false;
w.sandbox.fetch=async(url,init)=>url==='https://api.meta.ai/v1/responses'?new Response(
  sseEvent({type:'response.output_text.delta',delta:toolText})+
  (completeStream?sseEvent({type:'response.completed',response:{status:'completed',output_text:toolText}}):''),
  {headers:{'content-type':'text/event-stream'}}):originalFetch(url,init);
assert(w.T.ask('Select the shape that best fits my lesson'));await n8Tick(70);
assert.equal(w.mounts.at(-1).appState.activeTool?.type,nativeBefore,'interrupted model tool directive is not executed');
assert.equal(JSON.stringify(w.mounts.at(-1).elements),sceneBefore,'interrupted turn does not mutate existing scene');
assert(S.msgs.at(-1).err&&!S.busy,'interrupted turn is reported as retryable');
completeStream=true;
assert(w.T.ask('Select the shape that best fits my lesson'));await n8Tick(70);
assert.equal(w.mounts.at(-1).appState.activeTool?.type,'rectangle','completed response executes normal model-chosen native tool');assert(!S.busy);
w.sandbox.fetch=originalFetch;
providerReply='[[action: delete-all-chats]]';S.boardAI=false;
assert(w.T.ask('Please manage my unwanted conversations'));await n8Tick(20);
assert(dialog()?.innerHTML.includes('Delete 3 chats?'));assert.equal(w.records.size,3,'provider cannot delete before user tap');
dialog().querySelector('[data-chat-delete-confirm]').click();await n8Tick(100);await w.settle();
assert.equal(w.records.size,0);assert(!['one','two','third'].includes(w.T.state().chatId));assert.equal(w.T.state().msgs.length,0,'fresh chat does not resurrect deleted chat');
// Native scene snapshots must be immutable across Excalidraw's in-place mutation.
const native=n8El('mutable',{x:0});const first=w.T.canonicalScene({elements:[native],files:{}});native.x=123;
assert.equal(first.elements[0].x,0);assert.equal(w.T.canonicalScene({elements:[native],files:{}}).elements[0].x,123);
// Actual route onChange + pointer release, then reload after in-place native drag.
const m=w.mounts.at(-1);m.elements=[n8El('drag-me',{x:0,y:15})];m.fire();w.T.saveNow();
const movedId=w.T.state().chatId;assert(w.records.has(movedId));
w.T.state()._canvasPointerIds=new Set([99]);m.appState.selectedElementsAreBeingDragged=true;
m.elements[0].x=234;m.elements[0].y=456;m.fire();
assert.equal(w.T.state().scene.elements[0].x,234);
m.appState.selectedElementsAreBeingDragged=false;w.T.finishCanvasGesture({pointerId:99});await n8Tick(150);
assert.equal(w.records.get(movedId).scene.elements[0].x,234);assert.equal(w.records.get(movedId).scene.elements[0].y,456);
w.BP.teardown();w.BP.render(['board'],w.elInner,w.elFoot);await w.settle();
assert.equal(w.T.state().chatId,movedId);assert.equal(w.T.state().scene.elements[0].x,234);assert.equal(w.T.state().scene.elements[0].y,456);
w.BP.teardown();console.log('PASS actual phone-width entry point, native toolbar toggle and lift, acknowledgment and no fabricated laser demo, in-card settings, advanced, history, web search, double tap collapse/single tap restore, thinking lifecycle, four stored/payload efforts, explicit approval/cancel/stale scope, provider-requested deletion, native drag release and reload');process.exit(0);
