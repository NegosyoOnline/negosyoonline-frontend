/* This storefront's own file: the Upgrade Sale page's countdown, profit calculator, mobile sticky bar and its visit. The countdown counts only to the instant the server
   put in data-ends (the API's sale.ends_at); when it reaches zero the page is reloaded, and the server then answers the ended page.
   The visit is the same one the Membership Pack landing page begins (same ref in localStorage, same same-origin post); nothing here
   goes to Meta or a third party, and a failure is ignored. */
(function(){
var KEY="np:visit-ref",URL="/funnel/membership-pack/visit/";
function store(v){try{if(v===undefined){return window.localStorage.getItem(KEY)||"";}window.localStorage.setItem(KEY,v);}catch(e){}return "";}
try{
fetch(URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"begin",ref:store(),funnel:"upgrade_sale",referrer:new URLSearchParams(window.location.search).get("ref")||undefined}),credentials:"same-origin",keepalive:true})
.then(function(r){return r.ok?r.json():null;}).then(function(a){if(a&&typeof a.ref==="string"){store(a.ref);}}).catch(function(){});
}catch(e){}
/* The profit calculator (Coach Ed's formulas, 2026-12-02). Sliders and number boxes stay in step, clamped to their range. */
(function(){
var SRP_BOX=740,SRP_CAN=2800;
var root=document.querySelector("[data-us-calc]");
if(!root){return;}
function peso(n){return "\u20B1"+Math.round(n).toLocaleString("en-US");}
function out(k){return root.querySelector('[data-us-out="'+k+'"]');}
function field(id){return {r:root.querySelector('[data-us-range="'+id+'"]'),n:root.querySelector('[data-us-num="'+id+'"]')};}
var box=field("us-box"),can=field("us-can");
if(!box.r||!box.n||!can.r||!can.n){return;}
function clamp(v,max){v=Math.floor(Number(v));if(!isFinite(v)||v<0){v=0;}return v>max?max:v;}
function put(k,t){var e=out(k);if(e){e.textContent=t;}}
function calc(){
var b=clamp(box.n.value===""?0:box.n.value,100),c=clamp(can.n.value===""?0:can.n.value,50);
var sales=b*SRP_BOX+c*SRP_CAN,aff=sales*0.2,mem=sales*0.4,extra=mem-aff;
put("sales",peso(sales));put("aff",peso(aff));put("mem",peso(mem));put("extra","+"+peso(extra));put("year",peso(extra*12)+" a year");
var note=root.querySelector(".us-extra small");
if(note){note.textContent="Additional Annual Gross Profit: "+peso(extra*12);}
}
function wire(f,max){
f.r.addEventListener("input",function(){f.n.value=String(clamp(f.r.value,max));calc();});
f.n.addEventListener("input",function(){if(f.n.value===""){calc();return;}var v=clamp(f.n.value,max);f.r.value=String(v);calc();});
f.n.addEventListener("change",function(){var v=clamp(f.n.value===""?0:f.n.value,max);f.n.value=String(v);f.r.value=String(v);calc();});
}
wire(box,100);wire(can,50);
calc();
})();

/* The mobile sticky bar hides while a package button, the hero button or the final button is on screen. */
(function(){
var bar=document.querySelector("[data-us-sticky]");
if(!bar){return;}
var watched=document.querySelectorAll("[data-us-watch]");
if(!watched.length||typeof window.IntersectionObserver!=="function"){return;}
var seen={},n=0;
var io=new window.IntersectionObserver(function(entries){
entries.forEach(function(e){var i=e.target.__usIdx;seen[i]=e.isIntersecting;});
var any=false;for(var k in seen){if(seen[k]){any=true;}}
bar.classList.toggle("is-hidden",any);
});
Array.prototype.forEach.call(watched,function(el){el.__usIdx=n++;seen[el.__usIdx]=false;io.observe(el);});
})();

var box=document.querySelector("[data-us-ends]");
if(!box){return;}
var end=Date.parse(box.getAttribute("data-us-ends"));
if(isNaN(end)){return;}
var cells={d:box.querySelector("[data-us-d]"),h:box.querySelector("[data-us-h]"),m:box.querySelector("[data-us-m]"),s:box.querySelector("[data-us-s]")};
/* One reload per end instant: a visitor clock ahead of the server's must not loop. */
function reload(){
var k="np:us-reloaded";
try{if(window.sessionStorage.getItem(k)===String(end)){return;}window.sessionStorage.setItem(k,String(end));}catch(e){return;}
window.setTimeout(function(){window.location.reload();},1500);
}
function pad(n){return n<10?"0"+n:String(n);}
function tick(){
var left=Math.max(0,Math.floor((end-Date.now())/1000));
if(cells.d){cells.d.textContent=pad(Math.floor(left/86400));}
if(cells.h){cells.h.textContent=pad(Math.floor(left%86400/3600));}
if(cells.m){cells.m.textContent=pad(Math.floor(left%3600/60));}
if(cells.s){cells.s.textContent=pad(left%60);}
if(left<=0){window.clearInterval(timer);reload();}
}
var timer=window.setInterval(tick,1000);
tick();
})();
