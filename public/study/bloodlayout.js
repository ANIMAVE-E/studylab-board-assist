/* Blood WASM layer ordering for large diagrams (>80 nodes).
   Source: blood/layout.blood (blood 0.0.28, wasm32 cdylib, 8.4KB).
   Exact replica of the JS barycenter sweeps in boarddsl.js; any
   failure/not-ready/disabled path returns null and JS layout runs.
   Feature flag: localStorage "sl.bloodLayout" = "0" disables,
   window.SL_BLOOD_LAYOUT = false disables. */
(function () {
  "use strict";
  var B64 =
    "AGFzbQEAAAABZhFgAn9+AGAAAGACf38AYAF/AX9gAn9/AX9gAX8AYAABf2ADf39/AX9gBX9+fn5+AGABfgBgA39/fgBgBH9/f38B" +
    "f2AFf39/f38Bf2ACfn4BfmAEfn5+fgF+YAJ+fgF/YAN+fn4BfwM6OQECAgMEBQUEAgYDBQcECAECAAUFBQUFBQUFBQUFBQUFBQUF" +
    "BQUFAgICCQEKBQsHAwsMDAsLDQ4PEAQFAXABAQEFAwEAEQYJAX8BQYCAwAALB8UBDQZtZW1vcnkCABFfX3dhc21fY2FsbF9jdG9y" +
    "cwAAC2Jsb29kX2FsbG9jAAcKYmxvb2RfZnJlZQAIFV9fYmxvb2RfbGFzdF90cmFwX3B0cgAJB2NlbnRyZXMALQ1jaGFubmVsX2Ns" +
    "YW1wAC4KZ3V0dGVyX29mZgAvDG9yZGVyX2xheWVycwAwDW92ZXJsYXBfcGFpcnMAMQxwb3J0X29mZnNldHMAMg1yZXZpc2lvbl9o" +
    "YXNoADMMc2NlbmVfYm91bmRzADQKiVA5AgALyQEBAX8CQCAAQQAoAqiAQEcNAEEAQQA2AqiAQA8LIAAoAgQhAgJAIAAoAggiAEUN" +
    "ACAAIAI2AgQLAkACQCACRQ0AIAIgADYCCAwBCwJAAkAgAUH/A0sNACABQQR2IQIMAQsgAUEbIAFnIgJrdkEPcSACQQR0a0GAA2oh" +
    "AgsgAkECdCAANgKsgEAgAA0AIAJBBHYiAUECdCIAIAAoAuyMQEF+IAJBD3F3cSIANgLsjEAgAA0AQQBBACgC0I1AQX4gAXdxNgLQ" +
    "jUAPCwvnAQEDfyAAIAFBAnI2AgAgASAAaiICQXxqIAE2AgACQCACQQAoAqSAQEcNAEEAIAA2AqiAQCAAQQA2AgQPCwJAAkAgAUH/" +
    "A0sNACABQQR2IQEMAQsgAUEbIAFnIgNrdkEPcSADQQR0a0GAA2ohAQsgACABQQJ0IgQoAqyAQCIDNgIIIABBADYCBCAEIAA2AqyA" +
    "QAJAAkAgA0UNACADIAA2AgQMAQtBAEEAKALQjUBBASABQQR2IgB0cjYC0I1AIABBAnQiACAAKALsjEBBASABQQ9xdHI2AuyMQAsg" +
    "AiACKAIAQX1xNgIAC24BAn8CQAJAIABBEEkNACAAQQ9xDQBBACgCpIBAIgEgAE0NACAAQXhqIgBBACgCoIBASQ0AIAAoAgRBzILJ" +
    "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" +
    "Rw0BIAQoAAQhAUEAIAA2AtSNQEEAIAM2AtiNQEEAIAE2AtyNQEEAQQA2AuCNQEEAQQI2ApCSQAALQQAgADYC1I1AQQBBfzYC2I1A" +
    "QQAgAUEBdjYC3I1AQQBBADYC4I1AQQBBAjYCkJJAAAtBACEBA0AgBCABaiECIAFBAWoiBSEBIAItAAANAAtBACAANgLUjUBBACAD" +
    "NgLYjUBBACAENgLcjUBBACAFQX9qNgLgjUBBAEECNgKQkkAAC+MBAQF/QYyAwAAgAacgAUICVBshAgJAAkACQAJAAkACQAJAAkAC" +
    "QAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAIABB/wBxQX9qDhUBAgMEBQYHCAkKCwwNDg8QERITFBUACxAPAAsgAhASAAsgAhAT" +
    "AAsgAhAUAAsgAhAVAAsgAhAWAAsgAhAXAAsgAhAYAAsgAhAZAAsgAhAaAAsgAhAbAAsgAhAcAAsgAhAdAAsgAhAeAAsgAhAfAAsg" +
    "AhAgAAsgAhAhAAsgAhAiAAsgAhAjAAsgAhAGAAsgAhAkAAsgAhAlAAsJAEEBIAAQEAALCQBBAiAAEBAACwkAQQMgABAQAAsJAEEE" +
    "IAAQEAALCQBBBSAAEBAACwkAQQYgABAQAAsJAEEHIAAQEAALCQBBCCAAEBAACwkAQQkgABAQAAsJAEEKIAAQEAALCQBBCyAAEBAA" +
    "CwkAQQwgABAQAAsJAEENIAAQEAALCQBBDiAAEBAACwkAQQ8gABAQAAsJAEEQIAAQEAALCQBBESAAEBAACwkAQRIgABAQAAsJAEEU" +
    "IAAQEAALCQBBFSAAEBAACzAAQQBBATYC1I1AQQAgATYC2I1AQQAgADYC3I1AQQBBADYC4I1AQQBBAjYCkJJAAAswAEEAQQQ2AtSN" +
    "QEEAIAE2AtiNQEEAIAA2AtyNQEEAQQA2AuCNQEEAQQI2ApCSQAALMABBAEEJNgLUjUBBACABNgLYjUBBACAANgLcjUBBAEEANgLg" +
    "jUBBAEECNgKQkkAAC0kBAX8CQANAQQAoApiSQCIBRQ0BIAEpAwggAFQNAUEAIAEoAgA2ApiSQCABKAIQIAEpAxggASgCIBEAAAwA" +
    "CwtBACAANwOAjkALKQEBfwJAQQAoAviNQCIARQ0AQQBCADcDgI5AQQBBADYC+I1AIAAQBQsLTwEBfwJAQQAoApCSQCIDQQNxRQ0A" +
    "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" +
    "ASgCACIhTQ0GIAMpAwAiIiAeICFBA3RqKQMAfCIXICJUDQUgAyAXNwMAIAopAwBCAXwiIkIAUQ0EIAogIjcDACAHQgF8IQcgAUEE" +
    "aiEBIAlCf3wiCVBFDQAMAgsLICkgAWoiAykDAEIAUg0AICogAWogLTcDACADQgE3AwALIC1CAXwiLSAsUg0AC0IAIQcgLEIIQhBC" +
    "9+Ls/AsQNiI7pyIMIQEDQCABIAc3AwAgAUEIaiEBICwgB0IBfCIHUg0AC0IBISYgDCEWA0ACQAJAAkACQAJAAkAgDCAmIiKnQQN0" +
    "aikDACItICxaDQAgIkIBfCEmICsgLadBA3QiAWohJSApIAFqISEgKiABaiEKIBYhAQNAIAEpAwAiByAsWg0CIARBIGogCikDAEIA" +
    "ICkgB6dBA3QiA2opAwBCABAOIAQpAyhQRQ0DIAQpAyAhCSAEQRBqICogA2opAwBCACAhKQMAQgAQDiAEKQMYUEUNBAJAIAkgBCkD" +
    "ECIXVA0AIAkgF1INBiAtIAdUDQAgLSAHUg0GICUpAwAgKyADaikDAFoNBgsgAUEIaiAHNwMAIAFBeGohAUIAIQcgIkJ/fCIiQgBS" +
    "DQAMBgsLQbuxtv4FQcwDECcAC0G7sbb+BUHPAxAnAAtBu7G2/gVBywMQJgALQbuxtv4FQdMDECYACyAiIQcLIAwgB6dBA3RqIC03" +
    "AwAgFkEIaiEWICYgLFINAAsgOkL/////D4MgLEIIEDgaIDlC/////w+DICxCCBA4GiA4Qv////8PgyAsQggQOBogLEIIQhBC9+Ls" +
    "/AsQNiIipyIDIQEgLCEHAkACQANAIAwpAwAgN3wiCSAOWg0BIAEgHyAJp0EDdGopAwA3AwAgDEEIaiEMIAFBCGohASAHQn98IgdQ" +
    "RQ0ACyA7Qv////8PgyAsQggQOBogLCEHA0AgKFANAiATIAMpAwA3AwAgKEJ/fCEoIANBCGohAyATQQhqIRMgB0J/fCIHUEUNAAsg" +
    "IkL/////D4MgLEIIEDgaDA8LQbuxtv4FQZIEECcAC0G7sbb+BUGcBBAnAAtBu7G2/gVBjQMQJgALQbuxtv4FQf0CECYAC0G7sbb+" +
    "BUGBAxAnAAtBu7G2/gVBhAMQJwALQbuxtv4FQe0CECcAC0G7sbb+BUHmAhAnAAtBu7G2/gVB1QIQJwALQbuxtv4FQdcCECYAC0G7" +
    "sbb+BUHKAhAnAAtBu7G2/gVBrwIQJgALQbuxtv4FQZACECcAC0G7sbb+BUGTAhAnAAtBu7G2/gVB+gEQJgALICdCAXwiJyANUg0A" +
    "C0IAIQcgHyEBA0AgASkDACIJQgJ8IiIgCVQNByAiIAhaDQYgECAAICKnQQJ0ajUCAHwiIiAIWg0FIAcgACAip0ECdGo1AgB9IiIg" +
    "B1YNBCAJIA5aDQMgHiAJp0EDdGogIjcDACABQQhqIQEgDiAHQgF8IgdSDQALQgAhKAJAIBhFDQAgLyEnIBohNCAuIQxCACEmA0AC" +
    "QAJAAkACQAJAAkACQAJAAkACQAJAAkACQCAmQgGGIgcgGnwiCSAIWg0AICZCAXwiJiAZWg0MIB4gACAJp0ECdGooAgAiIUEDdGoh" +
    "KSAeIAAgByAjfKdBAnRqKAIAIipBA3RqISsgACAhrUICfCIsp0ECdGohCiAnIQkgNCEHIAwhAQNAIAdCAnwiByAIWg0CICwgCFoN" +
    "AyABQXxqKAIAIgOtQgJ8IiIgCFoNBAJAIAooAgAgACAip0ECdGooAgBHDQAgCyAhTQ0GIAsgA00NByApKQMAIiIgHiADQQN0aikD" +
    "ACIXUyAiIBd9IiJCAFNHDQggCyAqTQ0JIAsgASgCACIDTQ0KICspAwAiFyAeIANBA3RqKQMAIi1TIBcgLX0iF0IAU0cNCyAEICIg" +
    "IkI/hyAXIBdCP4cQDiAEKQMIIAQpAwAiIkI/h1INDCAiQn9VDQAgKEIBfCIoQgBRDQ0LIAFBCGohASAJQn98IglQDQ0MAAsLQZeF" +
    "v4kDQSMQJwALQZeFv4kDQT4QJwALQZeFv4kDQdQAECcAC0GXhb+JA0HZABAnAAtBl4W/iQNB4QAQJwALQZeFv4kDQeUAECcAC0GX" +
    "hb+JA0HfABAmAAtBl4W/iQNB6wAQJwALQZeFv4kDQe8AECcAC0GXhb+JA0HpABAmAAtBl4W/iQNB9AAQJgALQZeFv4kDQfoAECYA" +
    "CyAnQn98IScgNEICfCE0IAxBCGohDCAmIBlSDQALCwJAAkACQCAoICRaDQAgDiEHIB8hASAgIQMDQCADIAEpAwA3AwAgAUEIaiEB" +
    "IANBCGohAyAHQn98IgdCAFINAAsgKCEkDAELIDFCAlQNACAoICRRDQELIDBCCFINAQsLIB1C/////w+DIA5CCBA4GiAbQv////8P" +
    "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";
  var exports_ = null, failed = false;
  function enabled() {
    try {
      if (typeof window !== "undefined" && window.SL_BLOOD_LAYOUT === false) return false;
      if (typeof localStorage !== "undefined" && localStorage.getItem("sl.bloodLayout") === "0") return false;
    } catch (e) { /* storage unavailable: stay enabled */ }
    return true;
  }
  var ready = (async function () {
    try {
      var bin = typeof atob === "function"
        ? Uint8Array.from(atob(B64), function (c) { return c.charCodeAt(0); })
        : Buffer.from(B64, "base64");
      var inst = (await WebAssembly.instantiate(bin, {})).instance;
      if (inst.exports.__wasm_call_ctors) inst.exports.__wasm_call_ctors();
      exports_ = inst.exports;
      return true;
    } catch (e) { failed = true; return false; }
  })();
  // input: Uint32Array in blood/layout.blood encoding; n: node count.
  // Returns Uint32Array best order (grouped by layer) or null -> JS fallback.
  function order(input, n) {
    if (!exports_ || failed || !enabled()) return null;
    var inPtr = 0, outPtr = 0;
    try {
      inPtr = exports_.blood_alloc(input.length * 4, 4) >>> 0;
      outPtr = exports_.blood_alloc(n * 4, 4) >>> 0;
      if (!inPtr || !outPtr) return null;
      new Uint32Array(exports_.memory.buffer, inPtr, input.length).set(input);
      var score = exports_.order_layers(inPtr, input.length, outPtr, n) >>> 0;
      if (score === 4294967295) return null;
      return new Uint32Array(new Uint32Array(exports_.memory.buffer, outPtr, n));
    } catch (e) {
      failed = true; exports_ = null; // trap: discard instance, JS forever
      return null;
    } finally {
      try {
        if (inPtr) exports_ && exports_.blood_free(inPtr, input.length * 4);
        if (outPtr) exports_ && exports_.blood_free(outPtr, n * 4);
      } catch (e) { /* already discarded */ }
    }
  }
  // rects: Int32Array [x,y,w,h]*n -> [minX,minY,maxX,maxY] or null.
  function bounds(rects) {
    if (!exports_ || failed || !enabled() || !exports_.scene_bounds) return null;
    var inPtr = 0, outPtr = 0;
    try {
      inPtr = exports_.blood_alloc(rects.length * 4, 4) >>> 0;
      outPtr = exports_.blood_alloc(16, 4) >>> 0;
      if (!inPtr || !outPtr) return null;
      new Int32Array(exports_.memory.buffer, inPtr, rects.length).set(rects);
      if (exports_.scene_bounds(inPtr, rects.length, outPtr, 4) !== 0) return null;
      return Array.from(new Int32Array(exports_.memory.buffer, outPtr, 4));
    } catch (e) { failed = true; exports_ = null; return null; }
    finally { try { if (exports_) { if (inPtr) exports_.blood_free(inPtr, rects.length * 4); if (outPtr) exports_.blood_free(outPtr, 16); } } catch (e) {} }
  }

  function call(fn, inArr, outLen, outType) {
    if (!exports_ || failed || !enabled() || !exports_[fn]) return null;
    var inPtr=0,outPtr=0;
    try {
      inPtr=exports_.blood_alloc(Math.max(4,inArr.length*4),4)>>>0;
      outPtr=exports_.blood_alloc(Math.max(4,outLen*4),4)>>>0;
      if(!inPtr||!outPtr) return null;
      new inArr.constructor(exports_.memory.buffer,inPtr,inArr.length).set(inArr);
      var r=exports_[fn](inPtr,inArr.length,outPtr,outLen);
      if(r<0) return null;
      return {r:r,out:Array.from(new outType(exports_.memory.buffer,outPtr,outLen))};
    } catch(e){failed=true;exports_=null;return null;}
    finally{try{if(exports_){if(inPtr)exports_.blood_free(inPtr,Math.max(4,inArr.length*4));if(outPtr)exports_.blood_free(outPtr,Math.max(4,outLen*4));}}catch(e){}}
  }
  var S=function(v){return Math.round(v*100)};
  function gutterOff(laneOff){ if(!exports_||failed||!enabled()||!exports_.gutter_off)return null;
    try{return exports_.gutter_off(S(laneOff||0))/100}catch(e){failed=true;exports_=null;return null} }
  function channelClamp(lo,hi,want){ if(!exports_||failed||!enabled()||!exports_.channel_clamp)return null;
    try{return exports_.channel_clamp(S(lo),S(hi),S(want))/100}catch(e){failed=true;exports_=null;return null} }
  function portOffsets(count,sideLen,want){
    if(!exports_||failed||!enabled()||!exports_.port_offsets)return null;
    var outPtr=0; try{ outPtr=exports_.blood_alloc(Math.max(4,count*4),4)>>>0; if(!outPtr)return null;
      if(exports_.port_offsets(count,S(sideLen),S(want),outPtr,count)!==0)return null;
      return Array.from(new Int32Array(exports_.memory.buffer,outPtr,count),function(v){return v/100});
    }catch(e){failed=true;exports_=null;return null}
    finally{try{if(exports_&&outPtr)exports_.blood_free(outPtr,Math.max(4,count*4))}catch(e){}} }
  function overlapPairs(rects,inflate){ // rects flat [x,y,w,h]*n plain units
    var scaled=new Int32Array(rects.length); for(var i=0;i<rects.length;i++)scaled[i]=S(rects[i]);
    var cap=Math.max(16,rects.length*2);
    if(!exports_||failed||!enabled()||!exports_.overlap_pairs)return null;
    var inPtr=0,outPtr=0; try{
      inPtr=exports_.blood_alloc(scaled.length*4,4)>>>0; outPtr=exports_.blood_alloc(cap*4,4)>>>0;
      if(!inPtr||!outPtr)return null;
      new Int32Array(exports_.memory.buffer,inPtr,scaled.length).set(scaled);
      var k=exports_.overlap_pairs(inPtr,scaled.length,S(inflate||0),outPtr,cap);
      if(k<0)return null;
      var raw=new Uint32Array(exports_.memory.buffer,outPtr,k*2),pairs=[];
      for(var j=0;j<k;j++)pairs.push([raw[j*2],raw[j*2+1]]);
      return pairs;
    }catch(e){failed=true;exports_=null;return null}
    finally{try{if(exports_){if(inPtr)exports_.blood_free(inPtr,scaled.length*4);if(outPtr)exports_.blood_free(outPtr,cap*4)}}catch(e){}} }
  function centres(rects){ var scaled=new Int32Array(rects.length);
    for(var i=0;i<rects.length;i++)scaled[i]=S(rects[i]);
    var r=call("centres",scaled,rects.length/2,Int32Array); if(!r)return null;
    var out=[]; for(var j=0;j<r.out.length;j+=2)out.push([r.out[j]/200,r.out[j+1]/200]); return out; }
  function revisionHash(str,seed){ var codes=new Uint32Array(str.length);
    for(var i=0;i<str.length;i++)codes[i]=str.charCodeAt(i);
    if(!exports_||failed||!enabled()||!exports_.revision_hash)return null;
    var inPtr=0,outPtr=0; try{
      inPtr=exports_.blood_alloc(Math.max(4,codes.length*4),4)>>>0; outPtr=exports_.blood_alloc(8,4)>>>0;
      if(!inPtr||!outPtr)return null;
      new Uint32Array(exports_.memory.buffer,inPtr,codes.length).set(codes);
      new Uint32Array(exports_.memory.buffer,outPtr,2).set(seed);
      if(exports_.revision_hash(inPtr,codes.length,outPtr,2)!==0)return null;
      return Array.from(new Uint32Array(exports_.memory.buffer,outPtr,2));
    }catch(e){failed=true;exports_=null;return null}
    finally{try{if(exports_){if(inPtr)exports_.blood_free(inPtr,Math.max(4,codes.length*4));if(outPtr)exports_.blood_free(outPtr,8)}}catch(e){}} }
  var api = { ready: ready, order: order, bounds: bounds, enabled: enabled, threshold: 80,
              gutterOff: gutterOff, channelClamp: channelClamp, portOffsets: portOffsets,
              overlapPairs: overlapPairs, centres: centres, revisionHash: revisionHash,
              isReady: function () { return !!exports_; } };
  if (typeof globalThis !== "undefined") globalThis.SLBloodLayout = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
