/* The return page (src/views/sante/pack-pay.ts), from TWCinc's return.html script: asks the status path how the payment is,
   every 3 seconds at first, then slower, for about ten minutes, and again when the tab is seen. It switches panes by itself
   (a payment that lands while "failed" or "expired" is open shows success) and never leaves the page for a paid order, except
   to reload it once when that page sends the Purchase event. The server decides every state: this only reads and shows it.
   With an order reference (data-o) it posts it in the body, so it is in no logged address. */
(function(){
var root=document.getElementById("pack-return");
if(!root||root.getAttribute("data-poll")!=="1"){return;}
var url=root.getAttribute("data-status-path"),onboarding=root.getAttribute("data-onboarding-path"),back=root.getAttribute("data-return-path"),
ref=root.getAttribute("data-o")||"",failed=root.getAttribute("data-failed")==="1",reload=root.getAttribute("data-reload")==="1",
tries=0,timer=null,busy=false,done=false;
function show(name,body){
var panes=root.querySelectorAll("[data-state]");
for(var i=0;i<panes.length;i++){panes[i].hidden=panes[i].getAttribute("data-state")!==name;}
var c=root.querySelector("[data-continue]");
if(c){c.hidden=!(body&&body.pay_url);}
}
/* The order box, from the paid answer's own strings, as text. A row without a value stays hidden. */
function fill(paid){
var box=root.querySelector("[data-paid-box]");
if(!box){return;}
var rows=box.querySelectorAll("[data-paid-row]"),any=false;
for(var i=0;i<rows.length;i++){
var v=paid&&paid[rows[i].getAttribute("data-paid-row")];
v=typeof v==="string"?v:"";
rows[i].querySelector("dd").textContent=v;
rows[i].hidden=!v;
if(v){any=true;}
}
box.hidden=!any;
}
function next(){
if(done||tries>=40){return;}
clearTimeout(timer);
timer=setTimeout(poll,tries<10?3000:tries<22?10000:30000);
}
function read(b){
var s=b.state;
if(b.clean){done=true;window.location.replace(back);return;}
if(s==="under_review"||s==="needs_attention"){done=true;window.location.href=onboarding;return;}
if(s==="paid"){done=true;var note=root.querySelector("[data-error]");if(note){note.hidden=true;}fill(b.paid);show("paid",b);if(reload){window.location.replace(back);}return;}
if(s==="mismatch"||s==="not_accepted"||s==="no_invoice"){done=true;show(s,b);return;}
if(s==="expired"){show("expired",b);}
if(s==="waiting"){show(failed?"failed":"waiting",b);}
next();
}
function poll(){
if(busy||done){return;}
busy=true;tries+=1;
var x=new XMLHttpRequest();
x.open(ref?"POST":"GET",url,true);
x.setRequestHeader("Accept","application/json");
if(ref){x.setRequestHeader("Content-Type","application/x-www-form-urlencoded");}
x.timeout=15000;
x.onload=function(){busy=false;var b={};try{b=JSON.parse(x.responseText)||{};}catch(e){}read(b);};
x.onerror=x.ontimeout=function(){busy=false;next();};
x.send(ref?"o="+encodeURIComponent(ref):null);
}
document.addEventListener("visibilitychange",function(){
if(document.visibilityState!=="visible"||done){return;}
clearTimeout(timer);tries=Math.min(tries,9);poll();
});
poll();
})();
