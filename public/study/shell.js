(function(){"use strict";window.SL=window.SL||{};SL.LS=SL.core.LS;SL.esc=SL.core.esc;SL.ico=SL.core.ico;SL.flat=[];SL.byKey={};SL.done=new Set();SL.viewAs=false;
SL.account={me:function(){return{id:"local",isAdmin:false}},toolOff:function(){return false},pathOff:function(){return false},mine:function(){return null}};
SL.searchIndex=function(){return[]};SL.loadCourse=function(){return Promise.resolve()};SL.searchText=function(){return[]};
window.SLToast=function(){};window.SLSync={capture:function(){return{id:"local",epoch:1}},current:function(){return true},api:function(){return Promise.reject(new Error("offline"))},mergeAssistMessages:function(a,b){return b}};
})();
