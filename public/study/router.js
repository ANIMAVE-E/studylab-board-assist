(function(){"use strict";function route(){var inner=document.getElementById("readerInner"),foot=document.getElementById("readerFoot");
if(!/^#\/board/.test(location.hash))location.hash="#/board";
if(window.SL&&SL.boardPage)SL.boardPage.render(["board"],inner,foot);}
SL.route=route;window.addEventListener("hashchange",route);route();})();
