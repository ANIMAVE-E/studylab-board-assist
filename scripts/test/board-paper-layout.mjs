import assert from 'node:assert/strict';await import('../../public/study/boarddsl.js');
const D=SLBoardDSL;
const words='A reverse proxy sits in front of a service and routes incoming requests, terminates TLS, and spreads traffic over available instances. ';
const notes=Array.from({length:5},(_,i)=>'text note'+i+'[Section '+(i+1)+': '+words.repeat(2).trim()+']').join('\n');
const desktop=D.compile(notes,{paperWidth:850}),mobile=D.compile(notes,{paperWidth:440});
const height=d=>d.bounds.y2-d.bounds.y1;assert(height(desktop)<700);assert(desktop.all.every(e=>e.width>650));assert(mobile.all.every(e=>e.width<520));assert(D.verifyGeometry(desktop).ok);assert(D.verifyGeometry(mobile).ok);
const mixed=D.compile('title: Service\nlayout: tb\na[Client] -> b[API]\ntext x[Short note A]\ntext y[Short note B]\ntext z['+words.repeat(3).trim()+']',{paperWidth:850});assert(D.verifyGeometry(mixed).ok,JSON.stringify(D.verifyGeometry(mixed)));assert(mixed.all.find(e=>e.id==='x').x!==mixed.all.find(e=>e.id==='y').x);
console.log('PASS readable desktop page, compact phone width, graph + row-wrapped notes and no geometry overlap');

const math=['text title[Solving 2x^2 - 5x - 3 = 0]','text m1h[Method 1: FACTORIZATION]','text m1a[Identify a=2, b=-5 and c=-3]','text m1b[Middle-term split: product -6, sum -5]','text m1c[Split equation using -6x + x]','text m1d[Group: 2x(x-3) + 1(x-3) = 0]','text m1e[(x-3)(2x+1) = 0]','text m1f[Zero product: x=3 or x=-1/2]','frame f1[Factorization] {m1h,m1a,m1b,m1c,m1d,m1e,m1f}','text m2h[Method 2: QUADRATIC FORMULA]','text m2a[Discriminant D = 25 + 24 = 49]','text m2b[sqrt(D) = 7]','text m2c[Substitute x = (5 +/- 7)/4]','text m2d[Two roots: x=3 or x=-1/2]','frame f2[Formula] {m2h,m2a,m2b,m2c,m2d}','text chkh[CHECK both roots]','text chka[For x=3: 18-15-3 = 0]','text chkb[For x=-1/2: 1/2 + 5/2 - 3 = 0]','text ans[Answer: x=3 or x=-1/2]','frame f3[Check] {chkh,chka,chkb,ans}'].join('\n');
for (const paperWidth of [440,850]) {
 const d=D.compile(math,{paperWidth});assert.equal(d.errors.length,0,JSON.stringify(d.errors));
 const f=['f1','f2','f3'].map(id=>d.all.find(e=>e.id===id));assert(f.every(Boolean));assert(f[1].y>f[0].y+f[0].height+30);assert(f[2].y>f[1].y+f[1].height+30);
 const native=D.createNativeBoard({getElements:()=>[],getAppState:()=>({width:900,height:700,zoom:{value:1}}),appendSkeletons:()=>{},updateScene:()=>{}},{trustedSkeleton:true});
 const plan=native.planCompiled(d,{turnId:'math'});assert(plan.ok);
 const frames=plan.actions.filter(a=>a.op==='group').map(a=>a.payload.skeleton).sort((a,b)=>a.y-b.y);
 assert.equal(frames.length,3);for(let i=1;i<frames.length;i++)assert(frames[i].y>frames[i-1].y+frames[i-1].height+20,'native frame gutter (page-scaled)');
}
console.log('PASS exact math-inspired three disjoint frames maintain native gutters on mobile and desktop');

// Owner 2026-12-24: a system-design lesson landed as one narrow vertical
// column (672x4134). The board is a wide horizontal blackboard: sections
// flow across the page in rows, readable 20px text, no overlap.
{
 const sec=n=>'text s'+n+'['+n+'. Section topic '+n+' '+'Explanation words here to fill the section with readable teaching content about tradeoffs, examples, numbers and failure cases. '.repeat(4)+']';
 const dsl=['title: System Design in Depth','layout: tb','client((Client))','lb[Load Balancer]','api[Stateless API Servers|service]','cache[Cache Redis / CDN|cache]','db[(Primary Database)]','queue[Async Queue Kafka / SQS|queue]','client -> lb','lb -> api','api -> cache','api -> db','api -> queue'];
 for(let i=1;i<=9;i++)dsl.push(sec(i));
 const d=D.compile(dsl.join('\n'));
 const w=d.bounds.x2-d.bounds.x1,h=d.bounds.y2-d.bounds.y1;
 assert.equal(d.errors.length,0,JSON.stringify(d.errors));
 assert(w>=1400,'lesson uses the wide page, width '+Math.round(w));
 assert(w/h>0.7,'not a thin vertical column, ratio '+(w/h).toFixed(2));
 const texts=d.all.filter(e=>e.type==='text'&&/^s\d+$/.test(e.id));
 assert(texts.length===9&&texts.every(e=>e.fontSize===20),'readable text size');
 assert(new Set(texts.map(e=>Math.round(e.x))).size>=2,'sections side by side across the board');
 assert(D.verifyGeometry(d).ok,JSON.stringify(D.verifyGeometry(d).issues));
 console.log('PASS system-design lesson spreads across a wide horizontal blackboard ('+Math.round(w)+'x'+Math.round(h)+'), readable, no overlap');
}
