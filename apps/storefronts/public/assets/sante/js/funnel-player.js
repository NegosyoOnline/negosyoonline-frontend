/* The funnel's video player, shared (ClickUp z8uq9mvgjp, ACADEMY-FIX-1). The bunny() helper is moved out of js/pack-landing.js (the hero video and the
   reels), unchanged except that restart() now answers whether it had to reload the frame; pack-landing.js now uses this copy, and the muted-autoplay-then-green-button pattern of its reels is wrapped as preview() for the Academy lesson player (member lesson
   page, js/lesson-watch.js) and the Command Center lesson video preview (js/store-training.js). Window.NOFunnelPlayer = { bunny, preview, calm, icon }.
   preview(box): box carries data-fp-src (the Bunny embed address), data-fp-title and a button [data-fp-play] (hidden at first). Like a funnel reel:
   the iframe is created on load and autoplays MUTED, inline, no loop, with the green play button on top; the button (or a tap anywhere on the video, which the
   button covers) restarts it from 0:00 with sound through bunny().restart() (player.js setLoop false, setCurrentTime 0, unmute, setVolume 100, play) and its reload
   fallback, then goes. Under reduced motion nothing autoplays: no iframe until the button, which mounts the player with sound (muted=false, autoplay). Nothing is
   posted anywhere from here. The box gets two events: "nofp:mount" (detail.frame: the iframe was created) and "nofp:sound" (the member started it with sound;
   detail.reloaded: the restart reloaded the frame), so lesson-watch.js counts progress only from the sound start on.
   data-fp-lock="1" on the box (a lesson not yet completed, ACADEMY-PLAYER-NO-SEEK) adds showSpeed=false to the embed address; the seek guard itself is in lesson-watch.js. */
(function(){
/* Bunny player.js, shared by the hero video and the reels. Bunny's embed speaks the player.js postMessage protocol, so raw messages go to the
   iframe (targetOrigin = the iframe's own origin, no library) and the "ready" reply is accepted only from that origin and that window.
   restart() is the green play button: from 0:00, with sound, no loop. If the player has not announced "ready" yet the messages could be
   dropped, so the fallback reloads the same URL with muted=false&autoplay=true&loop=false, which also starts at 0:00 with sound. */
var bunny=function(fr){
var origin="",ready=false;
try{origin=new URL(fr.src).origin;}catch{return null;}
var send=function(m,v){
var o={context:"player.js",version:"0.0.11",method:m};
if(v!==undefined){o.value=v;}
try{fr.contentWindow.postMessage(JSON.stringify(o),origin);}catch{}
};
var onMsg=function(e){
if(e.origin!==origin||e.source!==fr.contentWindow){return;}
var d=e.data;
if(typeof d==="string"){try{d=JSON.parse(d);}catch{return;}}
if(d&&d.context==="player.js"&&d.event==="ready"){ready=true;}
};
window.addEventListener("message",onMsg);
var listen=function(){send("addEventListener","ready");};
fr.addEventListener("load",listen);
listen();
return{
restart:function(){
if(ready){
send("setLoop",false);send("setCurrentTime",0);send("unmute");send("setVolume",100);send("play");
return false;
}else{
var u=new URL(fr.src);u.searchParams.set("muted","false");u.searchParams.set("autoplay","true");u.searchParams.set("loop","false");
fr.src=u.toString();
return true;
}
},
destroy:function(){window.removeEventListener("message",onMsg);}
};
};
var calm=function(){return !!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);};
/* the funnel's green play button, the same SVG as .pp-reel-icon in pack-landing.ts (styles: css/pack-focus.css, css/pack-store-training.css) */
var ICON='<span class="pp-reel-icon"><svg viewBox="0 0 24 24" class="pp-reel-tri" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.2-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg></span>';
var fire=function(box,name,detail){
var ev;
try{ev=new CustomEvent(name,{bubbles:true,detail:detail});}catch{ev=document.createEvent("CustomEvent");ev.initCustomEvent(name,true,false,detail);}
box.dispatchEvent(ev);
};
/* the funnel's reel URL: autoplay, preload, no loop, inline; muted for the preview, with sound when the button mounts the player */
var urlOf=function(src,muted,lock){
var u=new URL(src);
if(lock){u.searchParams.set("showSpeed","false");} /* ACADEMY-PLAYER-NO-SEEK: no speed menu until the lesson is completed (the embed documents showSpeed; there is no param for the timeline) */
u.searchParams.set("autoplay","true");u.searchParams.set("muted",muted?"true":"false");u.searchParams.set("preload","true");
u.searchParams.set("loop","false");u.searchParams.set("playsinline","true");
return u.toString();
};
var preview=function(box){
var src=box.getAttribute("data-fp-src"),btn=box.querySelector("[data-fp-play]"),bn=null,fr=null,gone=false;
if(!src||!btn){return{destroy:function(){}};}
try{new URL(src);}catch{return{destroy:function(){}};}
if(!btn.firstChild){btn.innerHTML=ICON;}
var mount=function(muted){
if(fr){return;}
fr=document.createElement("iframe");
fr.src=urlOf(src,muted,box.getAttribute("data-fp-lock")==="1");
fr.title=box.getAttribute("data-fp-title")||"Video";
fr.style.cssText="border:0;position:absolute;top:0;left:0;height:100%;width:100%;";
fr.setAttribute("allow","accelerometer;gyroscope;autoplay;encrypted-media;picture-in-picture;fullscreen;");
fr.setAttribute("allowfullscreen","true");
fr.setAttribute("referrerpolicy","strict-origin-when-cross-origin");
if(box.getAttribute("data-fp-sandbox")){fr.setAttribute("sandbox","allow-scripts allow-same-origin allow-presentation");}
box.insertBefore(fr,box.firstChild);
bn=bunny(fr);
btn.hidden=!muted;
fire(box,"nofp:mount",{frame:fr,muted:muted});
if(!muted){fire(box,"nofp:sound",{reloaded:false});}
};
btn.addEventListener("click",function(){
if(gone){return;}
if(fr&&bn){
var reloaded=bn.restart();
btn.hidden=true;btn.remove();
fire(box,"nofp:sound",{reloaded:reloaded});
return;
}
mount(false);
btn.hidden=true;btn.remove();
});
if(calm()){btn.hidden=false;}else{mount(true);}
return{destroy:function(){gone=true;if(bn){bn.destroy();bn=null;}}};
};
var auto=function(){
[].forEach.call(document.querySelectorAll("[data-fp]"),function(box){if(!box._fp){box._fp=preview(box);}});
};
window.NOFunnelPlayer={bunny:bunny,preview:preview,calm:calm,icon:function(){return ICON;}};
auto();
})();
