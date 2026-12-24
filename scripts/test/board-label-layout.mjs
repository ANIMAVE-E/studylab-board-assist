import assert from 'node:assert/strict';await import('../../public/study/boarddsl.js');const d=SLBoardDSL.compile('title: Load Balancer System | layout: tb\nclient[Client]\nlb[Load Balancer|service]\napp1[App Server 1]\napp2[App Server 2]\ndb[Database|db]\nclient -> lb\nlb -> app1\nlb ->|primary| app1\nlb ->|backup| app2\napp1 -> db\napp2 -> db\ntext failover[Failover: App server health checks route to healthy servers.]');
assert.equal(d.title,'Load Balancer System');assert.equal(d.layout,'tb');assert.equal(d.errors.length,0);
const labels=d.all.filter(e=>e.customData?.slLabelFor);const arrows=d.all.filter(e=>e.type==='arrow');
let overlaps=0;for(const l of labels){for(const a of arrows){let p=a.points.map(([x,y])=>[x+a.x,y+a.y]);for(let k=1;k<p.length;k++){let [x,y]=p[k-1],[xx,yy]=p[k];let n=Math.max(1,Math.ceil(Math.hypot(xx-x,yy-y)/2));for(let i=0;i<=n;i++){let px=x+(xx-x)*i/n,py=y+(yy-y)*i/n;if(px>l.x+2&&px<l.x+l.width-2&&py>l.y+2&&py<l.y+l.height-2){overlaps++;break;}}}}}
assert.equal(overlaps,0,'Standalone edge label overlaps arrow shaft');assert.equal(SLBoardDSL.compile('title: A | B\nx[X]').title,'A | B');console.log('PASS exact live title/layout drift and standalone edge labels clear of shafts');

const detail='1. Buy servers upfront - expensive\n2. You maintain, patch, repair them\n3. You guess capacity - too little = crash, too much = wasted money\n4. One location - slow for far users\n5. You handle security, backups, downtime yourself\n6. Takes weeks/months to set up';
const long=SLBoardDSL.compile('own-text['+detail.replace(/\n/g,'\\n')+']');const el=long.all.find(x=>x.id==='own-text');assert(el.label.text.replace(/\s+/g,' ')===detail.replace(/\s+/g,' '));assert(!el.label.text.includes('…'));assert.equal(long.errors.length,0);
console.log('PASS observed long rectangular explanation preserved without ellipsis');

const nic=SLBoardDSL.compile('nic[NIC|service]\nram[RAM|db]\ncpu[CPU]\nnic ->|1. DMA write packet| ram\nnic ->|2. Interrupt IRQ| cpu\ncpu ->|3. Read packet| ram\ninfo[NIC receives frames, DMA-writes them directly to RAM ring buffers with no CPU copy, then raises an interrupt so the CPU driver reads descriptors and processes packets.]');
const dma=nic.all.find(e=>e.id==='e1_nic_ram');assert(dma.points.length>4);assert.equal(dma.elbowed,false);assert(dma.customData.slPreserveRoute);assert.equal(dma.start.id,'nic');assert.equal(dma.end.id,'ram');assert(SLBoardDSL.verifyGeometry(nic).ok);
const basic=SLBoardDSL.compile('lb[LB|service] -> s1[S1|service]; lb -> s2[S2|service]; lb -> s3[S3|service]');assert(basic.all.some(e=>e.elbowed&&e.points.length>=4));
console.log('PASS preserve obstacle-clearing NIC DMA detour and native binding endpoints, ordinary elbows retained');
