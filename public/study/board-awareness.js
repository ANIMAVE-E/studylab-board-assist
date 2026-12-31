/* Provider-neutral, screenshot-free Excalidraw observation and camera math.
 * Read native scene data; never prescribe a teaching sequence. */
(function (root) {
  "use strict";
  var finite = function (x, fallback) { return Number.isFinite(x) ? x : fallback; };
  var clamp = function (n, min, max) { return Math.max(min, Math.min(max, n)); };
  function bounds(e, padding) {
    var x = finite(e.x,0), y = finite(e.y,0), w = finite(e.width,0), h = finite(e.height,0);
    var cx = x+w/2, cy = y+h/2, a = finite(e.angle,0), cos=Math.cos(a), sin=Math.sin(a);
    var pts = Array.isArray(e.points) && e.points.length
      ? e.points.map(function(p){return [x+p[0],y+p[1]];})
      : [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
    if(Array.isArray(e.points)&&e.points.length){
      var minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
      pts.forEach(function(p){minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minY=Math.min(minY,p[1]);maxY=Math.max(maxY,p[1]);});
      cx=(minX+maxX)/2;cy=(minY+maxY)/2;
    }
    var l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
    pts.forEach(function(p) {
      var dx=p[0]-cx,dy=p[1]-cy, px=cx+dx*cos-dy*sin, py=cy+dx*sin+dy*cos;
      l=Math.min(l,px); r=Math.max(r,px); t=Math.min(t,py); b=Math.max(b,py);
    });
    var pad=finite(padding,0);
    return {x:l-pad,y:t-pad,w:r-l+pad*2,h:b-t+pad*2};
  }
  function alive(e) { return e && e.id && !e.isDeleted && !(e.customData && e.customData.slPulse); }
  function viewport(st, host, insets) {
    st=st||{}; host=host||{}; insets=insets||{};
    var w=Math.max(1,finite(st.width,finite(host.width,1))), h=Math.max(1,finite(st.height,finite(host.height,1)));
    // Host chrome is measured in page CSS pixels. Convert to the actual
    // native canvas origin before intersecting with the canvas viewport.
    var ox=finite(st.offsetLeft,finite(host.left,0)), oy=finite(st.offsetTop,finite(host.top,0)),
      hx=finite(host.left,ox), hy=finite(host.top,oy), hw=finite(host.width,w), hh=finite(host.height,h);
    var l=clamp(hx + finite(insets.left,0)-ox,0,w-1),
      t=clamp(hy + finite(insets.top,0)-oy,0,h-1),
      r=clamp(hx+hw-finite(insets.right,0)-ox,l+1,w),
      b=clamp(hy+hh-finite(insets.bottom,0)-oy,t+1,h);
    return {width:w,height:h,offsetLeft:ox,offsetTop:oy,hostLeft:hx,hostTop:hy,
      zoom:Math.max(.01,finite(st.zoom && st.zoom.value,finite(st.zoom,1))),
      scrollX:finite(st.scrollX,0),scrollY:finite(st.scrollY,0),
      usable:{x:l,y:t,w:r-l,h:b-t}};
  }
  function screenRect(b, v) {
    return {x:(b.x+v.scrollX)*v.zoom,y:(b.y+v.scrollY)*v.zoom,w:b.w*v.zoom,h:b.h*v.zoom};
  }
  function intersects(a,b) { return a.x+a.w>=b.x && a.x<=b.x+b.w && a.y+a.h>=b.y && a.y<=b.y+b.h; }
  function union(rects) {
    if(!rects.length)return null;
    try { var bl=root.SLBloodLayout;
      if (bl && bl.isReady() && bl.enabled() && rects.length>80 && bl.bounds) {
        var flat=new Int32Array(rects.length*4);
        rects.forEach(function(v,i){flat[i*4]=Math.round(v.x);flat[i*4+1]=Math.round(v.y);
          flat[i*4+2]=Math.round(v.w);flat[i*4+3]=Math.round(v.h);});
        var bb=bl.bounds(flat);
        if (bb) return {x:bb[0],y:bb[1],w:bb[2]-bb[0],h:bb[3]-bb[1]};
      } } catch(e) {}
    var x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;
    rects.forEach(function(v){x=Math.min(x,v.x);y=Math.min(y,v.y);r=Math.max(r,v.x+v.w);b=Math.max(b,v.y+v.h);});
    return {x:x,y:y,w:r-x,h:b-y};
  }
  function targetElements(elements, ids) {
    var wanted=new Set(ids||[]), all=wanted.has("all");
    return (elements||[]).filter(alive).filter(function(e) {
      var from=e.startBinding&&e.startBinding.elementId, to=e.endBinding&&e.endBinding.elementId;
      return all||wanted.has(e.id)||wanted.has(e.frameId)||wanted.has(e.containerId)||
        wanted.has(e.customData&&e.customData.slLabelFor)||(wanted.has(from)&&wanted.has(to));
    });
  }
  function fit(elements, v, opts) {
    opts=opts||{};
    var bs=elements.filter(alive).map(function(e){
      var b=bounds(e,Math.max(3,finite(e.strokeWidth,1)*2));
      if(e.type==="frame") { b.y-=34; b.h+=34; }
      return b;
    });
    var b=union(bs); if(!b)return null;
    var u=v.usable, margin=Math.min(24,u.w*.06,u.h*.06);
    var ideal=Math.min((u.w-2*margin)/Math.max(1,b.w),(u.h-2*margin)/Math.max(1,b.h));
    var zoom=clamp(ideal,finite(opts.minZoom,.1),finite(opts.maxZoom,1.1));
    return {zoom:zoom,scrollX:(u.x+u.w/2)/zoom-(b.x+b.w/2),
      scrollY:(u.y+u.h/2)/zoom-(b.y+b.h/2),bounds:b,
      fits:ideal>=finite(opts.minZoom,.1),legible:zoom>=.5};
  }
  function geometryWarnings(records, cap) {
    var grid=new Map(), giant=[], warnings=[], seen=new Set(), cell=256;
    function cells(b) {
      var x1=Math.floor(b.x/cell),x2=Math.floor((b.x+b.w)/cell),y1=Math.floor(b.y/cell),y2=Math.floor((b.y+b.h)/cell);
      if((x2-x1+1)*(y2-y1+1)>64)return null;
      var out=[];for(var x=x1;x<=x2;x++)for(var y=y1;y<=y2;y++)out.push(x+","+y);return out;
    }
    var solids=records.filter(function(r){return !["frame","arrow","line","freedraw"].includes(r.e.type)&&r.b.w>0&&r.b.h>0&&!r.e.containerId;});
    solids.forEach(function(r){
      var c=cells(r.b);if(!c){giant.push(r);return;}
      c.forEach(function(k){if(!grid.has(k))grid.set(k,[]);grid.get(k).push(r);});
    });
    function candidates(b) {
      var c=cells(b);if(!c)return solids;
      var out=new Set(giant);c.forEach(function(k){(grid.get(k)||[]).forEach(function(r){out.add(r);});});return Array.from(out);
    }
    function issue(a,b,msg) {
      var k=[a,b].sort().join("|")+msg;if(seen.has(k)||warnings.length>=cap)return;
      seen.add(k);warnings.push(a+" / "+b+": "+msg);
    }
    solids.forEach(function(r){if(warnings.length>=cap)return;
      candidates(r.b).forEach(function(o){if(r.i>=o.i||warnings.length>=cap)return;
        var w=Math.min(r.b.x+r.b.w,o.b.x+o.b.w)-Math.max(r.b.x,o.b.x),
          h=Math.min(r.b.y+r.b.h,o.b.y+o.b.h)-Math.max(r.b.y,o.b.y);
        if(w>3&&h>3&&w*h>.06*Math.min(r.b.w*r.b.h,o.b.w*o.b.h))issue(r.e.id,o.e.id,"overlapping bounds");
      });
    });
    // A connector or an annotation passing through an unrelated object
    // is useful evidence, not an obligation to redraw or move that work.
    function crosses(a,b,o) {
      var dx=b[0]-a[0],dy=b[1]-a[1],lo=0,hi=1;
      var p=[-dx,dx,-dy,dy],q=[a[0]-o.x,o.x+o.w-a[0],a[1]-o.y,o.y+o.h-a[1]];
      for(var i=0;i<4;i++){if(!p[i]){if(q[i]<0)return false;continue;}var z=q[i]/p[i];if(p[i]<0)lo=Math.max(lo,z);else hi=Math.min(hi,z);if(lo>hi)return false;}return true;
    }
    records.forEach(function(r){var e=r.e;if(warnings.length>=cap||!["arrow","line"].includes(e.type)||!e.points||e.points.length<2)return;
      var a=finite(e.angle,0),cos=Math.cos(a),sin=Math.sin(a),raw=bounds(Object.assign({},e,{angle:0})),cx=raw.x+raw.w/2,cy=raw.y+raw.h/2;
      var path=e.points.map(function(p){var dx=e.x+p[0]-cx,dy=e.y+p[1]-cy;return [cx+dx*cos-dy*sin,cy+dx*sin+dy*cos];});
      var from=e.startBinding&&e.startBinding.elementId,to=e.endBinding&&e.endBinding.elementId;
      candidates(r.b).forEach(function(o){if(o.e.id===from||o.e.id===to||warnings.length>=cap)return;
        if(o.e.customData&&o.e.customData.slLabelFor===e.id)return;
        if(path.slice(1).some(function(p,i){return crosses(path[i],p,o.b);}))issue(e.id,o.e.id,"connector crosses object or label");
      });
    });
    return warnings;
  }
  function scopeOf(input) {
    var s=String(input||"all").trim(), m=s.match(/^page\s+(\d+)$/i);
    if(m)return {kind:"all",page:Math.max(1,Number(m[1]))};
    if(/^(all|viewport|selection)$/i.test(s))return {kind:s.toLowerCase(),page:1};
    var ids=s.replace(/^ids?\s*[: ]\s*/i,"").split(/[\s,]+/).filter(Boolean);
    return {kind:"ids",ids:ids.slice(0,40),page:1};
  }
  function number(n){return Math.round(finite(n,0));}
  function rect(r){return [r.x,r.y,r.w,r.h].map(number).join(",");}
  // What part of the board is on the user's screen right now: information
  // only (visible area, centre, zoom, on/off-screen elements and where the
  // off-screen ones are), so the model knows what the user is looking at.
  function lookingAt(records, v, selected) {
    selected=selected||{};
    var u=v.usable, cx=u.x+u.w/2, cy=u.y+u.h/2;
    var visScene={x:u.x/v.zoom-v.scrollX,y:u.y/v.zoom-v.scrollY,w:u.w/v.zoom,h:u.h/v.zoom};
    var centre={x:visScene.x+visScene.w/2,y:visScene.y+visScene.h/2};
    var on=[], fully=0, partly=0, off={left:0,right:0,above:0,below:0}, atCentre=null;
    var bloodCentres=null;
    try { var blc=root.SLBloodLayout;
      if (blc && blc.isReady() && blc.enabled() && (records||[]).length>80 && blc.centres) {
        var flatC=[]; records.forEach(function(r){flatC.push(r.screen.x,r.screen.y,r.screen.w,r.screen.h);});
        bloodCentres=blc.centres(flatC);
      } } catch(e) {}
    (records||[]).forEach(function(r,ri){
      var s=r.screen, mx=bloodCentres?bloodCentres[ri][0]:s.x+s.w/2,
          my=bloodCentres?bloodCentres[ri][1]:s.y+s.h/2;
      if(r.visible){
        var full=s.x>=u.x&&s.y>=u.y&&s.x+s.w<=u.x+u.w&&s.y+s.h<=u.y+u.h;
        if(full)fully++;else partly++;
        on.push({r:r,full:full,d:Math.hypot(mx-cx,my-cy)});
        if(cx>=s.x&&cx<=s.x+s.w&&cy>=s.y&&cy<=s.y+s.h&&!atCentre)atCentre=r;
      }else{
        if(mx<u.x)off.left++;else if(mx>u.x+u.w)off.right++;
        if(my<u.y)off.above++;else if(my>u.y+u.h)off.below++;
      }
    });
    on.sort(function(a,b){return a.d-b.d;});
    var shown=on.slice(0,20).map(function(o){
      var t=o.r.text?(" "+JSON.stringify(o.r.text.slice(0,40))):"";
      return o.r.e.id+":"+o.r.e.type+t+(o.full?"":" (partly cut off)")+(selected[o.r.e.id]?" SELECTED":"");
    });
    var offTotal=(records||[]).length-on.length;
    var dirs=["left","right","above","below"].filter(function(k){return off[k];})
      .map(function(k){return k+" "+off[k];}).join(", ");
    var sel=Object.keys(selected).filter(function(id){return selected[id];});
    var selNote=sel.length?(" Selected: "+sel.map(function(id){
      var r=(records||[]).find(function(x){return x.e.id===id;});
      return id+(r?(r.visible?" (on screen)":" (off screen)"):"");
    }).join(", ")+"."):"";
    return "User is looking at: visible scene area x="+number(visScene.x)+",y="+number(visScene.y)+
      " size "+number(visScene.w)+"x"+number(visScene.h)+" scene units, screen centre at scene "+
      number(centre.x)+","+number(centre.y)+", zoom "+Math.round(v.zoom*100)+"% on a usable screen of "+
      number(u.w)+"x"+number(u.h)+"px (panel/chrome already excluded). "+
      on.length+" of "+(records||[]).length+" elements are on screen ("+fully+" fully, "+partly+
      " partly cut off); "+offTotal+" off screen"+(dirs?" ("+dirs+")":"")+". "+
      "At screen centre: "+(atCentre?atCentre.e.id+":"+atCentre.e.type+
        (atCentre.text?" "+JSON.stringify(atCentre.text.slice(0,40)):""):"empty canvas")+". "+
      (on.length?("On screen now, nearest centre first: "+shown.join("; ")+
        (on.length>shown.length?"; +"+(on.length-shown.length)+" more on screen":"")+".")
        :"Nothing is drawn in the visible area.")+selNote;
  }
  function describe(elements, st, v, scope, options) {
    options=options||{}; st=st||{}; var sc=scopeOf(scope);
    var live=(elements||[]).filter(alive), selected=st.selectedElementIds||{};
    var textByContainer=new Map(), labelByEdge=new Map();
    live.forEach(function(e){if(e.type==="text"&&e.containerId)textByContainer.set(e.containerId,e.text||"");
      if(e.type==="text"&&e.customData&&e.customData.slLabelFor)labelByEdge.set(e.customData.slLabelFor,e.text||"");});
    var records=live.map(function(e,i){
      var b=bounds(e), screen=screenRect(b,v), visible=intersects(screen,v.usable), label=e.text||textByContainer.get(e.id)||labelByEdge.get(e.id)||(e.label&&e.label.text)||e.name||"";
      return {e:e,i:i,b:b,screen:screen,visible:visible,text:String(label)};
    });
    var filtered=records.filter(function(r) {
      if(sc.kind==="viewport")return r.visible;
      if(sc.kind==="selection")return !!selected[r.e.id];
      if(sc.kind==="ids")return sc.ids.includes(r.e.id)||sc.ids.includes(r.e.containerId)||sc.ids.includes(r.e.frameId)||
        sc.ids.includes(r.e.customData&&r.e.customData.slLabelFor);
      return true;
    });
    // Prioritize what the model and learner are currently looking at; later
    // pages still expose every remaining live record, never half an ID.
    filtered.sort(function(a,b){return (Number(!!selected[b.e.id])-Number(!!selected[a.e.id]))||
      (Number(b.visible)-Number(a.visible))||a.i-b.i;});
    var detailed=sc.kind==="ids", budget=options.budget||18000, pages=[[]], size=0;
    function line(r) {
      var e=r.e, limit=detailed?2500:240, txt=r.text.slice(0,limit), x=number(e.x),y=number(e.y),w=number(e.width),h=number(e.height);
      var s=e.id+":"+e.type+(txt?" "+JSON.stringify(txt):"")+(r.text.length>limit?" [text truncated; observe id]":"")+
        " @"+x+","+y+" "+w+"x"+h+" bounds="+rect(r.b)+" screen="+rect(r.screen)+" "+(r.visible?"visible":"offscreen")+
        (selected[e.id]?" SELECTED":"")+(e.angle?" angle="+number(e.angle):"")+(e.locked?" locked":"");
      if(e.startBinding||e.endBinding)s+=" endpoints="+(e.startBinding&&e.startBinding.elementId||"unbound")+"->"+(e.endBinding&&e.endBinding.elementId||"unbound");
      if(e.containerId)s+=" container="+e.containerId;
      if(e.customData&&e.customData.slLabelFor)s+=" labelFor="+e.customData.slLabelFor;
      if(e.frameId)s+=" frame="+e.frameId;
      if(e.groupIds&&e.groupIds.length)s+=" group="+e.groupIds.join("+");
      if(e.strokeColor&&e.strokeColor!=="#1e1e1e")s+=" stroke="+e.strokeColor;
      if(e.backgroundColor&&e.backgroundColor!=="transparent")s+=" fill="+e.backgroundColor;
      if(e.strokeStyle&&e.strokeStyle!=="solid")s+=" style="+e.strokeStyle;
      if(e.opacity!=null&&e.opacity!==100)s+=" opacity="+e.opacity;
      if(e.fileId)s+=" file="+e.fileId;
      if(e.link)s+=" link="+JSON.stringify(String(e.link).slice(0,240));
      if(e.type==="arrow"||e.type==="line"||detailed&&e.type==="freedraw") {
        var points=e.points||[], count=detailed?200:16;
        if(points.length)s+=" path(relative)="+JSON.stringify(points.slice(0,count).map(function(p){return p.map(number);}))+(points.length>count?" (+"+(points.length-count)+" points)":"");
      }
      return s;
    }
    filtered.forEach(function(r){
      var l=line(r); if(size&&size+l.length+1>budget){pages.push([]);size=0;}
      pages[pages.length-1].push(l);size+=l.length+1;
    });
    var idx=Math.min(sc.page-1,pages.length-1), pg=pages[idx];
    var header="Scene: "+live.length+" live elements; revision="+(options.revision||"current")+"; scope="+sc.kind+" matched="+filtered.length+
      "; page "+(idx+1)+"/"+pages.length+"; sent="+pg.length+"; coordinates=scene units, screen=canvas-local CSS px.\n"+
      "Viewport "+v.width+"x"+v.height+"; canvas page offset="+v.offsetLeft+","+v.offsetTop+"; usable="+rect(v.usable)+
      "; zoom="+v.zoom+" scroll="+v.scrollX+","+v.scrollY+"; visibleScene="+rect({x:v.usable.x/v.zoom-v.scrollX,y:v.usable.y/v.zoom-v.scrollY,w:v.usable.w/v.zoom,h:v.usable.h/v.zoom})+"\n"+
      lookingAt(records,v,selected)+"\n"+
      (sc.kind==="viewport"?"Answer scope: this observation contains ONLY the visible/marked area on the user's screen; elements listed below are the ones inside it. Off-screen elements are counted by direction only, not described.\n":"")+
      "Optional inspect [[observe: page N]], [[observe: viewport]], [[observe: ids ID,ID]].";
    var warnings=geometryWarnings(records,24);
    if(warnings.length)header+="\nPotential geometry issues (native bounds/path, not visual guesses): "+warnings.join("; ");
    if(sc.kind==="ids"){var found=new Set(records.map(function(r){return r.e.id;}));var missing=sc.ids.filter(function(id){return !found.has(id);});if(missing.length)header+="\nUnknown ids: "+missing.join(", ");}
    return {text:header+"\n"+pg.join("\n"),total:live.length,matched:filtered.length,pages:pages.length,page:idx+1,viewport:v};
  }
  function laserRing(b,v,pad) {
    var r=screenRect(b,v), p=finite(pad,10);
    return {cx:r.x+r.w/2+v.offsetLeft-v.hostLeft,cy:r.y+r.h/2+v.offsetTop-v.hostTop,rx:Math.max(10,r.w/2+p),ry:Math.max(10,r.h/2+p)};
  }
  // "What am I seeing / looking at right now?" — the user means only the
  // marked visible area on their screen, not the whole board. Information
  // for scope selection; the model still decides how to answer.
  function seeingQuestion(text) {
    var s=String(text||"").toLowerCase();
    return /\b(what|which|describe|tell me|explain)\b[^?.!]{0,60}\b(seeing|looking at|on (my |the )?screen|visible|in front of me|in this (area|part|view|frame|box))\b/.test(s)
      || /\bwhat('s| is) (on|in) (my |the )?(screen|view|visible area)\b/.test(s)
      || /\b(main|mein|mai)\b[^?.!]{0,40}\b(dekh|dikha|dikh)\b/.test(s)
      || /\b(kya|kyu)\b[^?.!]{0,40}\b(dikh raha|dikha raha|dekh raha|screen par|screen pe)\b/.test(s);
  }
  var api={bounds:bounds,viewport:viewport,screenRect:screenRect,targetElements:targetElements,fit:fit,describe:describe,lookingAt:lookingAt,scopeOf:scopeOf,laserRing:laserRing,intersects:intersects,geometryWarnings:geometryWarnings,seeingQuestion:seeingQuestion};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  root.SLBoardAwareness=api;
})(typeof window!=="undefined"?window:globalThis);
