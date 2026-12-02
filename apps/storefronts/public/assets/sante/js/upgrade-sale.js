/* This storefront's own file: the Upgrade Sale page's countdown and its visit. The countdown counts only to the instant the server
   put in data-ends (the API's sale.ends_at); when it reaches zero the page is reloaded, and the server then answers the ended page.
   The visit is the same one the Membership Pack landing page begins (same ref in localStorage, same same-origin post); nothing here
   goes to Meta or a third party, and a failure is ignored. */
(function(){
var KEY="np:visit-ref",URL="/funnel/membership-pack/visit/";
function store(v){try{if(v===undefined){return window.localStorage.getItem(KEY)||"";}window.localStorage.setItem(KEY,v);}catch(e){}return "";}
try{
fetch(URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"begin",ref:store()}),credentials:"same-origin",keepalive:true})
.then(function(r){return r.ok?r.json():null;}).then(function(a){if(a&&typeof a.ref==="string"){store(a.ref);}}).catch(function(){});
}catch(e){}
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
if(cells.d){cells.d.textContent=String(Math.floor(left/86400));}
if(cells.h){cells.h.textContent=pad(Math.floor(left%86400/3600));}
if(cells.m){cells.m.textContent=pad(Math.floor(left%3600/60));}
if(cells.s){cells.s.textContent=pad(left%60);}
if(left<=0){window.clearInterval(timer);reload();}
}
var timer=window.setInterval(tick,1000);
tick();
})();
