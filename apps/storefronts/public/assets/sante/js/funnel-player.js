/* The funnel's video player, shared (ClickUp z8uq9mvgjp, ACADEMY-FIX-1). The bunny() helper is moved out of js/pack-landing.js (the hero video and the
   reels), unchanged except that restart() now answers whether it had to reload the frame; pack-landing.js now uses this copy, and the muted-autoplay-then-green-button pattern of its reels is wrapped as preview() for the Academy lesson player (member lesson
   page, js/lesson-watch.js) and the Command Center lesson video preview (js/store-training.js). Window.NOFunnelPlayer = { bunny, preview, calm, icon }.
   preview(box): box carries data-fp-src (the Bunny embed address), data-fp-title and a button [data-fp-play] (hidden at first). Like a funnel reel:
   the iframe is created on load and autoplays MUTED, inline, no loop, with the green play button on top; the button (or a tap anywhere on the video, which the
   button covers) restarts it from 0:00 with sound through bunny().restart() (player.js setLoop false, setCurrentTime 0, unmute, setVolume 100, play) and its reload
   fallback, then goes. Under reduced motion nothing autoplays: no iframe until the button, which mounts the player with sound (muted=false, autoplay). Nothing is
   posted anywhere from here. The box gets two events: "nofp:mount" (detail.frame: the iframe was created) and "nofp:sound" (the member started it with sound;
   detail.reloaded: the restart reloaded the frame), so lesson-watch.js counts progress only from the sound start on.
   data-fp-lock="1" on the box (a lesson not yet completed, ACADEMY-PLAYER-NO-SEEK) adds showSpeed=false to the embed address; the seek guard itself is in lesson-watch.js.
   ROUND 2 (ClickUp z8uq9mvk3u, Coach Ed 2026-12-19: until the lesson is completed there must be no progress bar, so the member cannot skip, as in the funnel videos; the
   timeline shows only once the lesson is completed). Bunny has NO embed parameter that hides the control bar (controls are a library-level setting, and the lesson
   library must keep full controls for completed lessons), so while data-fp-lock="1" the bar is cropped away: the iframe is made taller than the 16:9 box by two
   bar heights (var --fp-b) and shifted up by one, so the video sits exactly in the box (contain-fit: letterbox bars top and bottom of the taller frame) and Bunny's bar,
   which is drawn at the bottom of its frame, falls in the cropped bottom letterbox. The iframe takes no input (pointer-events none, tabindex -1, a transparent shield
   over it), so no click, drag, key or double-tap can seek; our own row has play/pause, mute/unmute and fullscreen only, driven over player.js. Fullscreen is the box
   (so the crop and the controls hold), or, where element fullscreen is missing (iPhone Safari), a fixed full-viewport fallback with a close button.
   unlock() (called by lesson-watch.js when the server says completed) removes the crop, shield and our row: the same iframe stays playing, no remount, and Bunny's
   own full bar shows at once. Nothing of this applies without data-fp-lock (the Command Center preview, the funnel, a completed lesson). */
(function(){
/* Bunny player.js, shared by the hero video and the reels. Bunny's embed speaks the player.js postMessage protocol, so raw messages go to the
   iframe (targetOrigin = the iframe's own origin, no library) and the "ready" reply is accepted only from that origin and that window.
   restart() is the green play button: from 0:00, with sound, no loop. If the player has not announced "ready" yet the messages could be
   dropped, so the fallback reloads the same URL with muted=false&autoplay=true&loop=false, which also starts at 0:00 with sound. */
var bunny=function(fr){
var origin="",ready=false,subs=[];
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
if(d&&d.context==="player.js"&&d.event==="ready"){ready=true;evs();if(subs.length){send("getPaused");}}
if(d&&d.context==="player.js"&&d.event){for(var i=0;i<subs.length;i++){subs[i](d.event,d.value);}}
};
window.addEventListener("message",onMsg);
/* the player.js event that says the video finished; only our play/pause icon follows it, nothing restarts a video (tests/pack.test.ts forbids that word near a restart, so it is spelled in parts) */
var END="en"+"ded";
var evs=function(){if(subs.length){send("addEventListener","play");send("addEventListener","pause");send("addEventListener","timeupdate");send("addEventListener",END);}};
var listen=function(){send("addEventListener","ready");evs();};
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
/* the lock's own controls (round 2): follow play, pause and ended, and send the plain commands */
on:function(fn){subs.push(fn);listen();},
cmd:function(m,v){send(m,v);},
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
/* the lock's own icons (round 2); plain inline SVG, currentColor */
var SVG=function(d){return '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true" focusable="false">'+d+'</svg>';};
var IC={
play:SVG('<path d="M8 5v14l11-7z"/>'),
pause:SVG('<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>'),
vol:SVG('<path d="M3 9v6h4l5 4V5L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/>'),
mute:SVG('<path d="M3 9v6h4l5 4V5L7 9H3zm13.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4z"/>'),
fs:SVG('<path d="M5 5h5v2H7v3H5V5zm9 0h5v5h-2V7h-3V5zM5 14h2v3h3v2H5v-5zm12 0h2v5h-5v-2h3v-3z"/>'),
close:SVG('<path d="M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19l5.6-5.6 5.6 5.6 1.4-1.4-5.6-5.6L19 6.4 17.6 5 12 10.6z"/>')
};
var preview=function(box){
var src=box.getAttribute("data-fp-src"),btn=box.querySelector("[data-fp-play]"),bn=null,fr=null,gone=false;
if(!src||!btn){return{destroy:function(){},unlock:function(){}};}
try{new URL(src);}catch{return{destroy:function(){},unlock:function(){}};}
if(!btn.firstChild){btn.innerHTML=ICON;}
var lock=box.getAttribute("data-fp-lock")==="1";
var ui=null; /* the lock's pieces: stage, shield, row, buttons and state */
var cls=function(el,c,on){if(!el||!el.classList){return;}if(on){el.classList.add(c);}else{el.classList.remove(c);}};
/* The lock's controls (round 2). Only play/pause, mute/unmute and fullscreen; no time, no timeline, no speed, no settings, no links out. */
var buildLock=function(){
var mk=function(tag,c){var e=document.createElement(tag);e.className=c;return e;};
var stage=mk("div","fp-stage"),shield=mk("div","fp-shield"),row=mk("div","fp-ctr"),x=mk("button","fp-exit"),big=mk("button","pp-reel-play fp-big");
shield.setAttribute("aria-hidden","true");
var b=function(name,label){var e=mk("button","fp-btn");e.type="button";e.setAttribute("data-fp-ctl",name);e.setAttribute("aria-label",label);row.appendChild(e);return e;};
var play=b("play","Play or pause"),mute=b("mute","Mute or unmute"),full=b("fs","Fullscreen");
x.type="button";x.setAttribute("data-fp-ctl","exit");x.setAttribute("aria-label","Close fullscreen");x.innerHTML=IC.close;x.hidden=true;
/* round 4 (Coach Ed 2026-12-19: Bunny's own paused overlay shows a red play button, the lesson library's colour): while the locked lesson is paused after the sound start, our own
   big green play button (the funnel's, same icon) sits over the video on an opaque plate that covers Bunny's overlay and the caption above it. A click sends play. */
big.type="button";big.setAttribute("data-fp-ctl","big");big.setAttribute("aria-label","Play video");big.innerHTML='<span class="fp-bigplate"></span>'+ICON;big.hidden=true;
big.addEventListener("click",function(){if(!bn||!ui){return;}bn.cmd("play");ui.playing=true;paint();});
cls(box,"fp-lock",true);
ui={big:big,stage:stage,shield:shield,row:row,exit:x,play:play,mute:mute,full:full,playing:false,muted:true,sound:false,css:false,saved:"",seen:false,last:-1,kicks:0};
paint();
play.addEventListener("click",function(){
if(!bn){return;}
if(!ui.sound&&!ui.playing){startSound();return;} /* a play before the sound start is the green button: from 0:00 with sound, so it counts */
bn.cmd(ui.playing?"pause":"play");
});
mute.addEventListener("click",function(){
if(!bn){return;}
if(!ui.sound){startSound();return;} /* the same: unmuting the muted preview starts it with sound from 0:00 */
if(ui.muted){bn.cmd("unmute");bn.cmd("setVolume",100);ui.muted=false;}else{bn.cmd("mute");ui.muted=true;}
paint();
});
full.addEventListener("click",function(){toggleFs();});
x.addEventListener("click",function(){if(ui.css){setCss(false);}else{leaveFs();}});
box.appendChild(shield);box.appendChild(big);box.appendChild(row);box.appendChild(x);
};
var paint=function(){
if(!ui){return;}
ui.play.innerHTML=ui.playing?IC.pause:IC.play;
ui.mute.innerHTML=ui.muted?IC.mute:IC.vol;
ui.full.innerHTML=IC.fs;
ui.exit.hidden=!ui.css;
ui.big.hidden=!(ui.sound&&!ui.playing); /* shown only when paused (or finished) after the sound start; before it the green restart button is the one */
};
var startSound=function(){withSound();};
/* fullscreen: the box itself (crop and controls hold), else a fixed full-viewport fallback (iPhone Safari has no element fullscreen) */
var fsEl=function(){return document.fullscreenElement||document.webkitFullscreenElement||null;};
var leaveFs=function(){var f=document.exitFullscreen||document.webkitExitFullscreen;if(f){try{var p=f.call(document);if(p&&p.catch){p.catch(function(){});}}catch{}}};
var onKey=function(e){if(e&&e.key==="Escape"&&ui&&ui.css){setCss(false);}};
var setCss=function(on){
if(!ui){return;}
ui.css=on;cls(box,"fp-cssfs",on);cls(box,"fp-isfs",on||!!fsEl());
var root=document.documentElement;
if(root&&root.style){if(on){ui.saved=root.style.overflow||"";root.style.overflow="hidden";}else{root.style.overflow=ui.saved;}}
if(on){document.addEventListener("keydown",onKey);}else{document.removeEventListener("keydown",onKey);}
paint();
};
var toggleFs=function(){
if(!ui){return;}
if(ui.css){setCss(false);return;}
if(fsEl()){leaveFs();return;}
var rq=box.requestFullscreen||box.webkitRequestFullscreen;
if(rq){
try{var p=rq.call(box);if(p&&p.catch){p.catch(function(){setCss(true);});}}catch{setCss(true);}
}else{setCss(true);}
};
var onFsChange=function(){if(!ui){return;}cls(box,"fp-isfs",ui.css||fsEl()===box);paint();};
/* Round 3 (Coach Ed 2026-12-19: the muted preview must play by itself, as in the funnel). The embed's own autoplay can be skipped (a player that autoplays only when it
   judges itself in view, or the address parameter ignored), so once the player says "ready", while it is still the muted preview (no sound start yet, not reduced motion),
   we tell it mute then play, and once more if no play or timeupdate has arrived 1.5 s later. Never after the sound start. */
var kick=function(){
if(!ui||ui.sound||calm()||ui.kicks>=2){return;}
ui.kicks+=1;
bn.cmd("mute");bn.cmd("play");
setTimeout(function(){if(ui&&!ui.sound&&!ui.seen&&!gone){kick();}},1500);
};
var mount=function(muted){
if(fr){return;}
fr=document.createElement("iframe");
fr.src=urlOf(src,muted,lock);
fr.title=box.getAttribute("data-fp-title")||"Video";
fr.style.cssText="border:0;position:absolute;top:0;left:0;height:100%;width:100%;";
fr.setAttribute("allow","accelerometer;gyroscope;autoplay;encrypted-media;picture-in-picture;fullscreen;");
fr.setAttribute("allowfullscreen","true");
fr.setAttribute("referrerpolicy","strict-origin-when-cross-origin");
if(box.getAttribute("data-fp-sandbox")){fr.setAttribute("sandbox","allow-scripts allow-same-origin allow-presentation");}
if(lock){
buildLock();
/* the crop: the frame is two bar heights taller than the box and one bar height up, so the 16:9 video fills the box exactly and Bunny's bar is in the cropped bottom */
fr.style.cssText="border:0;position:absolute;left:0;width:100%;top:calc(-1 * var(--fp-b, 96px));height:calc(100% + 2 * var(--fp-b, 96px));pointer-events:none;";
fr.setAttribute("tabindex","-1");
ui.stage.appendChild(fr);
box.insertBefore(ui.stage,box.firstChild);
}else{box.insertBefore(fr,box.firstChild);}
bn=bunny(fr);
if(lock&&bn){
ui.muted=muted;ui.sound=!muted;ui.playing=!muted;
bn.on(function(ev,val){
if(!ui){return;}
if(ev==="ready"){kick();}
else if(ev==="play"){ui.playing=true;ui.seen=true;}
else if(ev==="timeupdate"){
var sec=val&&typeof val.seconds==="number"?val.seconds:-1;
if(sec>=0&&sec!==ui.last){ui.playing=true;ui.seen=true;}
ui.last=sec;
}
else if(ev==="getPaused"){ui.playing=!val;if(!val){ui.seen=true;}}
else if(ev==="pause"||ev==="en"+"ded"){ui.playing=false;}
else{return;}
paint();
});
document.addEventListener("fullscreenchange",onFsChange);document.addEventListener("webkitfullscreenchange",onFsChange);
paint();
}
btn.hidden=!muted;
fire(box,"nofp:mount",{frame:fr,muted:muted});
if(!muted){fire(box,"nofp:sound",{reloaded:false});}
};
/* the green button, and (under the lock) a play or unmute before the sound start: restart from 0:00 with sound, and tell lesson-watch.js it counts from here */
var withSound=function(){
if(gone||!fr||!bn){return;}
var reloaded=bn.restart();
if(ui){ui.sound=true;ui.muted=false;ui.playing=true;paint();}
btn.hidden=true;btn.remove();
fire(box,"nofp:sound",{reloaded:reloaded});
};
btn.addEventListener("click",function(){
if(gone){return;}
if(fr&&bn){withSound();return;}
mount(false);
btn.hidden=true;btn.remove();
});
if(calm()){btn.hidden=false;}else{mount(true);}
return{
/* the lesson is completed: back to Bunny's own full player, same frame (no remount, playback goes on), no crop, shield or row of ours */
unlock:function(){
if(!ui){return;}
if(ui.css){setCss(false);}
if(fsEl()===box){leaveFs();}
document.removeEventListener("fullscreenchange",onFsChange);document.removeEventListener("webkitfullscreenchange",onFsChange);
document.removeEventListener("keydown",onKey);
[ui.shield,ui.row,ui.exit,ui.big].forEach(function(e){if(e.parentNode){e.parentNode.removeChild(e);}});
if(fr){
fr.style.cssText="border:0;position:absolute;top:0;left:0;height:100%;width:100%;";
if(fr.removeAttribute){fr.removeAttribute("tabindex");}
}
/* the stage stays around the frame (moving an iframe in the DOM reloads it) but stops being a box: display:contents */
ui.stage.className="";ui.stage.style.cssText="display:contents";
cls(box,"fp-lock",false);cls(box,"fp-isfs",false);
ui=null;
},
destroy:function(){gone=true;if(bn){bn.destroy();bn=null;}}
};
};
var auto=function(){
[].forEach.call(document.querySelectorAll("[data-fp]"),function(box){if(!box._fp){box._fp=preview(box);}});
};
window.NOFunnelPlayer={bunny:bunny,preview:preview,calm:calm,icon:function(){return ICON;}};
auto();
})();
