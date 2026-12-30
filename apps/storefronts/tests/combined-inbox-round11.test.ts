/* The combined Inbox (ClickUp z8uq9n1kk7, round 11, four LOW faults P1-P4): over the real page scripts and a fake proxy; all data is made up. */
/* eslint-disable @typescript-eslint/no-explicit-any -- the made-up DOM of tests/dom.mjs has no types */
import { test } from "node:test";
import assert from "node:assert/strict";
import { page, tick } from "./combined-inbox-screen.mjs";
import { listRoutes } from "./combined-inbox-list-fake.mjs";
const SCRIPTS = ["owner-dash.js","quick-reply.js","store-sms-text.js","store-email-compose.js","phone-box.js","contact-editor.js","store-inbox.js","store-sms-bulk.js","store-sms-schedule.js","store-sms.js","store-email-bulk.js","store-email-schedule.js","store-email.js","store-inbox-screens.js","store-inbox-marketing.js","store-inbox-messenger.js","store-inbox-msg-kit.js","store-inbox-reply.js","store-inbox-broadcast.js","store-inbox-schedule.js","store-inbox-hub.js"];
const M="inquiries/messenger",B=`${M}/broadcasts`,S=`${B}/scheduled`;
const LIMIT={status:429,body:{error:{code:"rate_limited",message:"Too many requests."}}};
const bc=(o:any={})=>({id:"ibc_1",state:"sending",end_reason:"",text:"Offer",size:3,sent:1,skipped:0,failed:0,waiting:2,not_sent:0,created_at:"2026-01-01T02:00:00+00:00",finished_at:null,stopped_at:null,retry_at:null,problems:[],scheduled_at:null,waiting_for_broadcast:false,image_id:null,partly:0,...o});
const sc=(id:string)=>bc({id,state:"scheduled",text:"Sample "+id,size:0,sent:0,waiting:0,scheduled_at:"2099-01-01T00:00:00+00:00"});
const slist=(next:string|null,...items:any[])=>({body:{items,next_cursor:next,max_text:1999,messenger_image_available:true}});
const aud=(pictures=true)=>({body:{list_id:"l1",count:3,max_text:1999,messenger_image_available:pictures,people:[1,2,3].map(i=>({ref:"fm_"+i,display_name:"P"+i,seconds_left:9000}))}});
const NONE={body:{broadcast:null,messenger_image_available:true}},RUN={status:409,body:{error:{code:"broadcast_running",message:"Running."}}};
const PICOFF={status:409,body:{error:{code:"pictures_off",message:"Sending pictures is turned off."}}};
const OK={body:bc()},E={status:500,body:{}};
const WARN=/first one was sent/;
async function open(routes:any,search:string){
  const timers:any[]=[];
  const globals:any={setTimeout:(fn:any,ms:number)=>{timers.push({fn,ms,on:true});return timers.length;},clearTimeout:(i:number)=>{if(timers[i-1])timers[i-1].on=false;},
    FileReader:class{result="";onload:any=null;readAsDataURL(f:any){this.result="data:"+f.name;(this.onload||(()=>{}))({target:this});}addEventListener(t:string,f:any){if(t==="load")this.onload=f;}},
    URL:{createObjectURL:(f:any)=>"blob:"+f.name,revokeObjectURL(){}},Image:class{onload:any=null;set src(_v:string){setImmediate(()=>this.onload&&this.onload());}}};
  const p:any=page({scripts:SCRIPTS,search,globals,routes:listRoutes({
    "GET inquiries/channels/":[{body:{sms_available:true,sms_enabled:true,messenger_available:true,messenger_broadcast_available:true}}],"GET inquiries/email/status/":[{status:404}],
    "GET inquiries/conversations/":[{body:{items:[],stored_next_cursor:null,unread_total:0}}],"GET inquiries/unread/":[{body:{count:0}}],"GET sms-gateway/":[{status:404}],
    "GET contacts/status/":[{status:404}],"GET contacts/groups/":[{status:404}],"GET inquiries/sms/templates/":[{body:{items:[]}}],...routes})} as any);
  p.window.NOToast=()=>{};
  p.window.NOStoreInboxHub.show("");await tick();
  const all=(f:any):any[]=>p.byId("ib-root").all(f);
  const find=(l:string)=>all((n:any)=>n.tagName==="BUTTON"&&!n.hidden&&(n.getAttribute("aria-label")||n.textContent)===l)[0];
  const click=async(l:string)=>{const b=find(l);assert.ok(b&&!b.disabled,`button ${l} in: ${p.byId("ib-root").textContent}`);b.fire("click");await tick();};
  const ta=()=>all((n:any)=>n.tagName==="TEXTAREA")[0];
  const type=async(v:string)=>{if(!ta()&&find("New broadcast")){find("New broadcast").fire("click");await tick();}ta().value=v;ta().fire("input");await tick();};
  /* the Broadcast screen opens on its list; where nothing is running, New broadcast opens the form */
  const form=async()=>{const b=find("New broadcast");if(b){b.fire("click");await tick();}};
  const nav=async(s:string)=>{p.window.NOInboxScreens.open(s);await tick();if(s==="msg-bulk")await form();};
  if(search==="?screen=msg-bulk")await form();
  const pass=async()=>{timers.filter(t=>t.on&&t.ms>=3000&&t.ms<=60000).forEach(t=>{t.on=false;t.fn();});await tick();};
  const errs=()=>all((n:any)=>n.classList.contains("field-err")&&!n.hidden).map((n:any)=>n.textContent).join("|");
  return {p,all,find,click,ta,type,nav,form,pass,errs};
}
/* Broadcast: every send is held; `r[i].go(answer)` answers it. */
async function broadcast(){
  const t=await open({[`GET ${B}/latest/`]:[NONE],[`GET ${B}/audience/`]:[aud()],[`GET ${S}/`]:[slist(null)],[`GET ${B}/ibc_1/`]:[{body:bc({state:"finished",waiting:0})}]},"?screen=msg-bulk");
  const r:any[]=[],kit=t.p.window.NOInboxMsgKit,real=t.p.window.NOOwner.call;
  const cook=(a:any)=>a==="offline"?{ok:false,status:0,data:{}}:{ok:(a.status??200)<300,status:a.status??200,data:a.body?.error??a.body??{}};
  const held=(b:any)=>new Promise(d=>r.push({...b,go:async(a:any)=>{d(cook(a));await tick();}}));
  t.p.window.NOOwner.call=(m:string,u:string,b:any)=>m==="POST"&&/broadcasts\/$/.test(u)?held(b):real(m,u,b);
  kit.upload=(_u:string,f:any,file:any)=>held({...f,file:file.name});
  /* after a refusal the screen is on the list: the form is opened again with New broadcast */
  const send=async()=>{await t.form();await t.click("Preview");await t.click("Send now");};
  const leave=()=>t.nav("msg-schedule"),back=()=>t.nav("msg-bulk"),again=async()=>{await leave();await back();};
  const pic=async()=>{const i=t.all((x:any)=>x.tagName==="INPUT"&&x.getAttribute("type")==="file")[0];i.files=[new File(["x"],"p.png",{type:"image/png"})];i.fire("change");await tick();};
  const box=()=>{const b=!t.ta()&&t.find("New broadcast");if(b)b.fire("click");return t.ta()?.value;};
  return {...t,r,send,leave,back,again,pic,box};
}
/* "A" refused and kept, then sent twice under one id (from two screens), then "B" sent from a third: r[1], r[2] and r[3]. */
async function twins(){
  const t=await broadcast();await t.type("A");await t.send();await t.r[0].go(RUN);await t.send();await t.again();await t.send();await t.again();await t.type("B");await t.send();
  assert.equal(t.r[2].request_id,t.r[1].request_id);return t;
}
const warnsNew=async(t:any,text:string,earlier:number)=>{await t.type(text);assert.match(t.errs(),WARN);const n=t.r.length;await t.send();assert.notEqual(t.r[n].request_id,t.r[earlier].request_id);};

for(const [name,late] of [["a refusal",RUN],["a 429",LIMIT],["a 500",E],["no answer","offline"],["an unreadable 200",{body:{}}]] as any)
  test(`P1 ${name} for a text already known as sent leaves the warning about another text`,async()=>{
    const t=await twins();await t.r[2].go(OK);await t.r[3].go(E);await t.r[1].go(late);await warnsNew(t,"B!",3);});
test("P1 the same when the screen was left and opened again before the change",async()=>{
  const t=await twins();await t.r[2].go(OK);await t.r[3].go(E);await t.r[1].go(RUN);await t.again();await warnsNew(t,"B!",3);});
test("P2 accepting another text's send does not end the doubt about this one",async()=>{
  const t=await broadcast();await t.type("A");await t.send();await t.r[0].go(RUN);await t.send();await t.again();await t.type("B");await t.send();
  await t.r[2].go(E);await t.r[1].go(OK);await warnsNew(t,"B!",2);});
test("P2 a text known as sent never raises the warning by itself (two sends under one id, one accepted)",async()=>{
  const t=await broadcast();await t.type("A");await t.send();await t.r[0].go(RUN);await t.send();await t.again();await t.send();
  await t.r[1].go(OK);await t.r[2].go(E);await t.again();await t.type("A!");assert.doesNotMatch(t.errs(),WARN);});
test("P2 with several doubtful sends the warning stays while any one is open",async()=>{
  const t=await broadcast();await t.type("A");await t.send();await t.r[0].go(RUN);await t.send();await t.again();await t.type("B");await t.send();await t.r[2].go(E);
  await t.type("C");await t.send();await t.r[3].go(E);await t.r[1].go(OK);await warnsNew(t,"C!",3);});
test("P2 a doubtful send stays doubtful while a changed text holds its own request_id (refused, then pressed again)",async()=>{
  const t=await broadcast();await t.type("A");await t.send();await t.r[0].go("offline");await t.type("B");await t.send();await t.r[1].go(RUN);
  await t.form(); /* the refusal shows the list: the warning is on the form */
  assert.match(t.errs(),WARN);});
test("P2 a send answered as certainly not sent raises no warning",async()=>{
  const t=await broadcast();await t.type("A");await t.send();await t.r[0].go(RUN);await t.again();await t.type("B");assert.doesNotMatch(t.errs(),WARN);});
test("P2 a kept text accepted late empties the box but not the doubt about another send",async()=>{
  const t=await broadcast();await t.type("A");await t.send();await t.r[0].go(RUN);await t.send();await t.again();await t.type("B");await t.send();await t.r[2].go(E);
  await t.type("A");await t.again(); /* back to the words of the send still out */
  await t.r[1].go(OK);assert.equal(t.box(),"");await warnsNew(t,"B!",2);});
/* A text with a picture, refused and kept, sent again and left; pictures are turned off before Broadcast is opened again. */
async function picturesOff(){
  const t=await broadcast();await t.type("A");await t.pic();await t.send();await t.r[0].go(RUN);await t.send();await t.leave();
  t.p.window.NOOwner.call=((real:any)=>(m:string,u:string,b:any)=>/audience/.test(u)?Promise.resolve({ok:true,status:200,data:aud(false).body}):real(m,u,b))(t.p.window.NOOwner.call);
  await t.back();assert.equal(t.box(),"A");return t;
}
test("P3 pictures turned off meanwhile: the accepted text leaves the box",async()=>{const t=await picturesOff();await t.r[1].go(OK);assert.equal(t.box(),"");});
test("P3 the same when the screen was left once more",async()=>{const t=await picturesOff();await t.again();await t.r[1].go(OK);assert.equal(t.box(),"");});
test("P3 a text the owner changed is not cleared",async()=>{const t=await picturesOff();await t.type("A today");await t.r[1].go(OK);assert.equal(t.box(),"A today");});
test("P3 the same when a send's own answer says pictures are off",async()=>{
  const t=await broadcast();await t.type("A");await t.pic();await t.send();await t.r[0].go(RUN);await t.send();await t.again();await t.send();
  await t.r[2].go(PICOFF);assert.equal(t.box(),"A");await t.r[1].go(OK);assert.equal(t.box(),"");});
/* Schedule: two pages loaded, the list read after a save fails (rows kept, read again in a minute), then Load more (page 3). */
async function schedule(...reads:any[]){
  const t=await open({[`GET ${S}/`]:[slist("c2",sc("p1")),slist("c3",sc("p2")),LIMIT,...reads],[`POST ${S}/`]:[{body:sc("n")}]},"?screen=msg-schedule");
  await t.click("Load more");await t.click("Schedule message");await t.type("M");await t.click("Schedule");
  const holds:{re:RegExp;go:(()=>Promise<void>)[]}[]=[],real=t.p.window.NOOwner.call;
  t.p.window.NOOwner.call=(m:string,u:string,b:any)=>{const h=holds.find(x=>x.re.test(u));if(!h)return real(m,u,b);const a=real(m,u,b);return new Promise(d=>h.go.push(async()=>{d(await a);await tick();}));};
  const hold=(re:RegExp)=>{const h={re,go:[] as (()=>Promise<void>)[]};holds.push(h);return async()=>{holds.splice(holds.indexOf(h),1);for(const g of h.go)await g();};};
  const rows=()=>t.all((n:any)=>n.getAttribute&&n.getAttribute("data-sc")).map((n:any)=>n.getAttribute("data-sc"));
  return {...t,hold,rows};
}
/* every page loaded from here: nothing skipped, nothing twice */
async function loadAll(t:any){
  for(let i=0;i<3&&t.find("Load more");i++){assert.equal(t.find("Load more").disabled,false,"Load more is stuck");await t.click("Load more");}
  assert.deepEqual(t.rows().filter((x:string)=>/^p/.test(x)),["p1","p2","p3"]);
}
test("P4 the minute re-read answers before the Load more: no page is skipped",async()=>{
  const t=await schedule(slist(null,sc("p3")),slist("c2",sc("p1")),slist("c3",sc("p2")),slist(null,sc("p3")));
  const more=t.hold(/cursor/);await t.click("Load more");await t.pass();await more();
  assert.deepEqual(t.rows(),["p1"]);await loadAll(t);});
test("P4 the Load more answers before the re-read asked earlier: no page is skipped",async()=>{
  const t=await schedule(slist("c2",sc("p1")),slist(null,sc("p3")),slist("c3",sc("p2")),slist(null,sc("p3")));
  const read=t.hold(/scheduled\/$/);await t.pass();await t.click("Load more");assert.deepEqual(t.rows().filter((x:string)=>/^p/.test(x)),["p1","p2","p3"]);await read();await loadAll(t);});
test("P4 a Load more pressed again while the dropped one is still out adds its page once",async()=>{
  const t=await schedule(slist(null,sc("p3")),slist("c2",sc("p1")),slist("c3",sc("p2")),slist(null,sc("p3")));
  const old=t.hold(/cursor=c3/);await t.click("Load more");await t.pass();await t.click("Load more");await old();await loadAll(t);});
