import assert from 'node:assert/strict';await import('../../public/study/boarddsl.js');
const D=SLBoardDSL;
const words='A reverse proxy sits in front of a service and routes incoming requests, terminates TLS, and spreads traffic over available instances. ';
const notes=Array.from({length:5},(_,i)=>'text note'+i+'[Section '+(i+1)+': '+words.repeat(2).trim()+']').join('\n');
const desktop=D.compile(notes,{paperWidth:850}),mobile=D.compile(notes,{paperWidth:440});
const height=d=>d.bounds.y2-d.bounds.y1;assert(height(desktop)<700);assert(desktop.all.every(e=>e.width>650));assert(mobile.all.every(e=>e.width<520));assert(D.verifyGeometry(desktop).ok);assert(D.verifyGeometry(mobile).ok);
const mixed=D.compile('title: Service\nlayout: tb\na[Client] -> b[API]\ntext x[Short note A]\ntext y[Short note B]\ntext z['+words.repeat(3).trim()+']',{paperWidth:850});assert(D.verifyGeometry(mixed).ok,JSON.stringify(D.verifyGeometry(mixed)));assert(mixed.all.find(e=>e.id==='x').x!==mixed.all.find(e=>e.id==='y').x);
console.log('PASS readable desktop page, compact phone width, graph + row-wrapped notes and no geometry overlap');
