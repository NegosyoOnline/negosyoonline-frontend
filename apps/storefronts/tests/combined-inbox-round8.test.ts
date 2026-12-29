/* The combined Inbox (ClickUp z8uq9n1kk7, fix round 8, L1-L5): the independent check's cases, over the real page scripts and a fake proxy; all data is made up. */
/* eslint-disable @typescript-eslint/no-explicit-any -- the made-up DOM of tests/dom.mjs has no types */
import { test } from "node:test";
import assert from "node:assert/strict";
import { page, tick } from "./combined-inbox-screen.mjs";
import { listRoutes } from "./combined-inbox-list-fake.mjs";
const SCRIPTS = ["owner-dash.js","quick-reply.js","store-sms-text.js","store-email-compose.js","phone-box.js","contact-editor.js","store-inbox.js","store-sms-bulk.js","store-sms-schedule.js","store-sms.js","store-email-bulk.js","store-email-schedule.js","store-email.js","store-inbox-screens.js","store-inbox-marketing.js","store-inbox-messenger.js","store-inbox-msg-kit.js","store-inbox-reply.js","store-inbox-broadcast.js","store-inbox-schedule.js","store-inbox-hub.js"];
const C="inquiries/conversations",M="inquiries/messenger",B=`${M}/broadcasts`,S=`${B}/scheduled`;
const WORDS="Too many requests. Please wait and try again.";
const LIMIT={status:429,body:{error:{code:"rate_limited",message:WORDS}}};
const row=(ref:string,o:any={})=>({ref,channel:"messenger",display_name:"Name "+ref,snippet:"x",updated_at:"2026-01-01T02:00:00Z",unread:false,status:"open",...o});
const listed=(...items:any[])=>({body:{items,stored_next_cursor:null,unread_total:0}});
const bc=(o:any={})=>({id:"ibc_1",state:"sending",end_reason:"",text:"Offer",size:3,sent:1,skipped:0,failed:0,waiting:2,not_sent:0,created_at:"2026-01-01T02:00:00+00:00",finished_at:null,stopped_at:null,retry_at:null,problems:[],scheduled_at:null,waiting_for_broadcast:false,image_id:null,partly:0,...o});
const sc=(id:string,o:any={})=>bc({id,state:"scheduled",text:"Sample "+id,size:0,sent:0,waiting:0,scheduled_at:"2099-01-01T00:00:00+00:00",...o});
const slist=(...items:any[])=>({body:{items,next_cursor:null,max_text:1999,messenger_image_available:true}});
const aud=(n=3)=>({body:{list_id:"l1",count:n,max_text:1999,messenger_image_available:true,people:Array.from({length:n},(_,i)=>({ref:"fm_"+(i+1),display_name:"P"+(i+1),seconds_left:9000}))}});
async function open(routes:any={},search="",sms=true,email=false){
  const timers:any[]=[],toasts:string[]=[];const clock={ahead:0};
  class PageDate extends Date{static now(){return Date.now()+clock.ahead;}}
  const globals:any={Date:PageDate,setTimeout:(fn:any,ms:number)=>{timers.push({fn,ms,on:true});return timers.length;},clearTimeout:(i:number)=>{if(timers[i-1])timers[i-1].on=false;}};
  const p:any=page({scripts:SCRIPTS,search,globals,routes:listRoutes({
    "GET inquiries/channels/":[{body:{sms_available:sms,sms_enabled:sms,messenger_available:true,messenger_broadcast_available:true}}],
    "GET inquiries/email/status/":[email?{body:{available:true,sending_ready:true}}:{status:404}],[`GET ${C}/`]:[listed(row("fm_1"))],"GET inquiries/unread/":[{body:{count:0}}],
    "GET sms-gateway/":[{status:404}],"GET contacts/status/":[{status:404}],"GET contacts/groups/":[{status:404}],"GET inquiries/sms/templates/":[{body:{items:[]}}],...routes})} as any);
  p.window.NOToast=(a:string,b:string)=>toasts.push(a+"|"+b);
  const real=p.window.NOOwner.call;const holds:{re:RegExp;go:any[]}[]=[];
  p.window.NOOwner.call=(m:string,u:string,b:any)=>{const h=holds.find(x=>x.re.test(m+" "+u));if(!h)return real(m,u,b);const ans=real(m,u,b);return new Promise(d=>h.go.push(async()=>{d(await ans);await tick();}));};
  const hold=(re:RegExp)=>{const h={re,go:[] as any[]};holds.push(h);return {set re(v:any){h.re=v;},release:async()=>{holds.splice(holds.indexOf(h),1);for(const g of h.go)await g();},n:()=>h.go.length};};
  p.window.NOStoreInboxHub.show(new URLSearchParams(search).get("tab")||"");await tick();
  const all=(f:any):any[]=>p.byId("ib-root").all(f);const shown=()=>p.byId("ib-root").textContent as string;
  const find=(l:string)=>all((n:any)=>n.tagName==="BUTTON"&&!n.hidden&&(n.getAttribute("aria-label")||n.textContent)===l)[0];
  const click=async(l:string)=>{const b=find(l);assert.ok(b&&!b.disabled,`button ${l} in: ${shown()}`);b.fire("click");await tick();};
  const type=async(v:string)=>{const t=all((n:any)=>n.tagName==="TEXTAREA")[0];t.value=v;t.fire("input");await tick();};
  /* lets `ms` of page time go by: every wait up to it fires once per lapse */
  const pass=async(times=1)=>{for(let i=0;i<times;i++){const due=timers.filter(t=>t.on&&t.ms>=3000&&t.ms<=60000);due.forEach(t=>{t.on=false;t.fn();});await tick();}};
  const gets=(r:string)=>p.calls.filter((c:any)=>c.method==="GET"&&c.rest.split("?")[0]===r).length;
  const posts=(r:string)=>p.calls.filter((c:any)=>c.method==="POST"&&c.rest===r);
  if(search==="?screen=msg-bulk"&&find("New broadcast"))await click("New broadcast");
  return {p,clock,timers,toasts,hold,all,shown,find,click,type,pass,gets,posts};
}
const CHANGED_BC="We could not confirm that the first one was sent. If you send this changed one, some people may get both.";
const CHANGED_SC="We could not confirm that the first one was saved. Check the list before you schedule this changed one.";
const W=new RegExp(WORDS.replace(/\./g,"\\."));const DIDNOT=/did not work/i;
const SP="?screen=msg-schedule",BP="?screen=msg-bulk";
const created=sc("b",{text:"Mine"});
const count=(s:string,x:string)=>s.split(x).length-1;
const errs=(t:any)=>t.all((n:any)=>n.classList.contains("field-err")&&!n.hidden).map((n:any)=>n.textContent).join("|");
const ta=(t:any)=>t.all((n:any)=>n.tagName==="TEXTAREA")[0];
/* the Broadcast screen opens on its list; where nothing is running, New broadcast opens the form */
const nav=async(t:any,s:string)=>{t.p.window.NOInboxScreens.open(s);await tick();const b=s==="msg-bulk"&&t.find("New broadcast");if(b){b.fire("click");await tick();}};
const save=async(t:any,x:string)=>{await t.click("Schedule message");await t.type(x);await t.click("Schedule");};
/* after a refusal the screen is on the list: the form is opened again with New broadcast */
const reopen=async(t:any)=>{const b=!ta(t)&&t.find("New broadcast");if(b){b.fire("click");await tick();}};
const send=async(t:any)=>{await reopen(t);await t.click("Preview");await t.click("Send now");};
const NONE={body:{broadcast:null,messenger_image_available:true}},RUN={status:409,body:{error:{code:"broadcast_running",message:"Running."}}};
const REFUSED={status:400,body:{error:{code:"x",message:"REFUSED WORDS"}}};
const R={id:"s1",state:"scheduled",text:"Old words",scheduled_at:"2099-01-01T00:00:00+00:00",size:3,audience:"all",subject:"Old subj"};
const act=(o:any={})=>({id:"b1",state:"sending",size:9,sent:1,failed:0,not_sent:0,left_out:0,text:"T",subject:"Subj",created_at:"2026-01-01T02:00:00Z",...o});
const st=(b:any)=>({body:{available:true,active_batch:b}});
const nn={body:{will_send:3}},preview={body:{text:"x",size:3,will_send:3}};
const BASE:any={"GET inquiries/sms/bulk/status/":[st(null)],"GET inquiries/sms/bulk/batches/":[{body:{items:[]}}],"GET inquiries/email/settings/":[{body:{}}],"POST inquiries/sms/bulk/audience/":[nn],"POST inquiries/sms/bulk/preview/":[preview],"POST email/bulk/preview/":[{body:{size:3,left_out:{},sender_ready:true}}]};
const previewNow=async(t:any)=>{t.timers.filter((x:any)=>x.on&&x.ms===400).forEach((x:any)=>{x.on=false;x.fn();});await tick();};
const fire=async(t:any,id:string)=>{const b=t.p.byId(id);assert.ok(b&&!b.disabled,id+" in "+t.shown());b.fire("click");await tick();};
const pickAll=async(t:any,id:string)=>{const s=t.p.byId(id);s.value="all";s.fire("change");await tick();};
const writeEmail=async(t:any,subject:string)=>{const su=t.p.byId("ib-em-subject");su.value=subject;su.fire("input");const b=t.p.byId("ib-em-body");b.value="Hello";b.fire("input");await tick();};
const TOLD=(t:any)=>t.toasts.filter((x:string)=>DIDNOT.test(x)).length;
/* ---- L1 ---- */
const lost=async(begun:string,leave:boolean)=>{
  const t=await open({[`GET ${B}/latest/`]:[NONE],[`GET ${B}/audience/`]:[aud()],[`POST ${B}/`]:[RUN],[`GET ${S}/`]:[slist()]},BP);await t.type("Long offer A");await t.click("Preview");const h=t.hold(/POST .*broadcasts\/$/);await t.click("Send now");
  await nav(t,"msg-schedule");await nav(t,"msg-bulk");if(begun)await t.type(begun);if(leave)await nav(t,"msg-schedule");await h.release();if(!leave)await nav(t,"msg-schedule");await nav(t,"msg-bulk");return t;};
for(const [n,begun,leave] of [["other words begun in a second screen, then left","B",true],["other words begun in a second screen, still open","B",false],["nothing typed since","",true]] as any)
  test(`L1 a send refused late (another running), ${n}: the refused text is offered again`,async()=>{const t=await lost(begun,leave);assert.equal(ta(t)?.value,"Long offer A");});
/* ---- L2 ---- */
const L=(items:any[])=>({body:{items,next_cursor:"c"}});
const smsCancel=async(...reads:any[])=>{const t=await open({...BASE,"GET inquiries/sms/bulk/scheduled/":reads,"POST inquiries/sms/bulk/scheduled/s1/cancel/":[{body:{...R,state:"cancelled"}}]},"?screen=sms-schedule",true,true);await t.click("Cancel");await t.click("Yes, cancel it");return t;};
test("L2 SMS schedule: cancelled and the list read, then a refused Show more says so, and again on the next press",async()=>{
  const t=await smsCancel(L([R]),L([R]),LIMIT);assert.equal(TOLD(t),0);await t.click("Show more");assert.equal(TOLD(t),1,t.toasts.join());await t.click("Show more");assert.equal(TOLD(t),2,t.toasts.join());});
test("L2 SMS schedule: the quiet read after a cancel does not silence a refused Show more",async()=>{
  const t=await smsCancel(L([R]),LIMIT);assert.equal(TOLD(t),0);await t.click("Show more");assert.equal(TOLD(t),1,t.toasts.join());});
test("L2 SMS schedule: the quiet read does not silence the page's own later read",async()=>{
  const t=await smsCancel(L([R]),LIMIT);assert.equal(TOLD(t),0);t.clock.ahead=60000;await t.pass();assert.equal(TOLD(t),1,t.toasts.join());t.clock.ahead=120000;await t.pass();assert.equal(TOLD(t),1,t.toasts.join());});
test("L2 Email broadcast sent and the list read, then a refused Show more says so",async()=>{
  const y=act({id:"y",state:"finished",subject:"Yed"});const t=await open({...BASE,"GET email/bulk/":[L([y]),L([y]),LIMIT],"POST email/bulk/create/":[{body:act({id:"n",state:"finished",subject:"New subj"})}]},"?screen=email-bulk",true,true);
  await t.click("Send bulk email");await writeEmail(t,"New subj");await fire(t,"ib-em-go");await t.click("Show more");assert.equal(TOLD(t),1,t.toasts.join());});
test("L2 Email broadcast sending: a refused Refresh says so although the read after the send was quiet",async()=>{
  const t=await open({...BASE,"GET email/bulk/":[L([]),LIMIT],"POST email/bulk/create/":[{body:act({id:"n",subject:"New subj"})}]},"?screen=email-bulk",true,true);
  await t.click("Send bulk email");await writeEmail(t,"New subj");await fire(t,"ib-em-go");assert.equal(TOLD(t),0);await fire(t,"ib-em-refresh");assert.equal(TOLD(t),1,t.toasts.join());});
test("L2 SMS broadcast stopped and the reads good, then a refused Show more says so",async()=>{
  const l=L([act({state:"stopped"})]);const t=await open({...BASE,"GET inquiries/sms/bulk/status/":[st(act()),st(act()),st(null)],"GET inquiries/sms/bulk/batches/":[l,l,LIMIT],"POST inquiries/sms/bulk/batches/b1/stop/":[{body:{}}]},"?screen=sms-bulk",true,true);
  await t.click("Stop sending");await t.click("Show more");assert.equal(TOLD(t),1,t.toasts.join());});
const smsSent=async(status:any[],batches:any[])=>{const t=await open({...BASE,"GET inquiries/sms/bulk/status/":status,"GET inquiries/sms/bulk/batches/":batches,"POST inquiries/sms/bulk/batches/":[{body:act({id:"n",text:"Brand new"})}]},"?screen=sms-bulk",true,true);
  await t.click("Send Bulk SMS");await t.type("Brand new");await pickAll(t,"ib-bk-to");await previewNow(t);await fire(t,"ib-bk-go");await fire(t,"ib-bk-dlg-go");return t;};
const y=act({id:"y",state:"finished",text:"Yed"}),Y={body:{items:[y]}};
test("L2 SMS broadcast sent, then a refused Refresh says so",async()=>{
  const t=await smsSent([st(null),st(null),LIMIT],[Y]);await fire(t,"ib-bk-refresh");assert.equal(TOLD(t),1,t.toasts.join());});
test("L2 SMS broadcast sent, Refresh answered but its history read refused: says so",async()=>{
  const t=await smsSent([st(null),st(null),st(act({id:"n"}))],[Y,Y,LIMIT]);await fire(t,"ib-bk-refresh");assert.equal(TOLD(t),1,t.toasts.join());});
/* ---- L3 ---- */
for(const [n,mod,list,go] of [
  ["broadcast history","bulk","inquiries/sms/bulk/batches/",async(t:any)=>{await t.click("Send Bulk SMS");await t.type("Brand new");await pickAll(t,"ib-bk-to");await previewNow(t);await fire(t,"ib-bk-go");await fire(t,"ib-bk-dlg-go");}],
  ["scheduled list","schedule","inquiries/sms/bulk/scheduled/",async(t:any)=>{await t.click("Schedule SMS");await t.type("Brand new");await pickAll(t,"ib-sc-to");await previewNow(t);await fire(t,"ib-sc-go");}]] as any)
for(const [a,reread,want] of [["good",{body:{items:[act({id:"p1",state:"finished",text:"PageOne",scheduled_at:R.scheduled_at})],next_cursor:"c"}},["MoreRow","PageOne"]],["failed",{status:500,body:{}},["MoreRow"]]] as any)
test(`L3 other stores, SMS ${n}: Show more answered before the ${a} re-read, rows as before the combined page`,async()=>{
  const row1=(id:string,text:string)=>act({id,text,state:"finished",scheduled_at:R.scheduled_at});
  const scripts=["owner-dash.js","quick-reply.js","store-sms-text.js","store-email-compose.js","store-inbox.js","store-sms-bulk.js","store-sms-schedule.js","store-sms.js"];
  const timers:any[]=[];
  const p:any=page({scripts,combined:false,globals:{setTimeout:(fn:any,ms:number)=>{timers.push({fn,ms,on:true});return timers.length;},clearTimeout:(i:number)=>{if(timers[i-1])timers[i-1].on=false;}},routes:structuredClone({...BASE,"GET inquiries/channels/":[{body:{sms_available:true,sms_enabled:true}}],"GET sms-gateway/":[{status:404}],"GET contacts/status/":[{status:404}],"GET contacts/groups/":[{status:404}],"GET inquiries/sms/templates/":[{body:{items:[]}}],
    [`GET ${list}`]:[{body:{items:[row1("o","OldRow")],next_cursor:"c"}},reread,{body:{items:[row1("m","MoreRow")],next_cursor:"c"}}],"POST inquiries/sms/bulk/batches/":[{body:act({id:"n",text:"Brand new"})}],"POST inquiries/sms/bulk/scheduled/":[{body:{...R,id:"s2",text:"Brand new"}}]})} as any);
  const all=(f:any)=>p.byId("ib-root").all(f),shown=()=>p.byId("ib-root").textContent as string;
  const t:any={p,timers,shown,click:async(l:string)=>{const b=p.buttons().find((x:any)=>x.textContent===l);assert.ok(b&&!b.disabled,l+" in "+shown());b.fire("click");await tick();},
    type:async(v:string)=>{const x=all((e:any)=>e.tagName==="TEXTAREA")[0];x.value=v;x.fire("input");await tick();}};
  p.window.NOStoreSms.show(mod);await tick();
  /* the re-read after the send waits; Show more, pressed on the rows still shown, answers first */
  const real=p.window.NOOwner.call;let release:any;
  p.window.NOOwner.call=(m:string,u:string,b:any,z:any)=>{const r=real(m,u,b,z);if(m!=="GET"||!u.includes(list.split("inquiries/")[1])||release)return r;return new Promise(d=>{release=async()=>{d(await r);await tick();};});};
  const more=p.buttons().find((x:any)=>x.textContent==="Show more");await go(t);assert.ok(release,"no re-read in "+shown());more.fire("click");await tick();await release();
  for(const w of want)assert.match(shown(),new RegExp(w),shown());});
/* ---- L4 ---- */
const BROKEN={body:{}};
const reqs=(t:any,r:string)=>t.posts(r).map((c:any)=>c.body.request_id);
test("L4 broadcast answered 200 with a body that cannot be read: unconfirmed, same request_id again, a changed one warned",async()=>{
  const t=await open({[`GET ${B}/latest/`]:[NONE],[`GET ${B}/audience/`]:[aud()],[`POST ${B}/`]:[BROKEN]},BP);await t.type("Offer");await send(t);
  assert.equal(errs(t),"We could not confirm that it was sent. If you press Send again, it will not go out twice.");await send(t);const k=reqs(t,`${B}/`);assert.equal(k[0],k[1]);
  await t.type("Offer!");assert.equal(errs(t),CHANGED_BC);});
test("L4 broadcast: the screen left, the late 200 cannot be read: the text another one refused is still offered",async()=>{
  const t=await open({[`GET ${B}/latest/`]:[NONE],[`GET ${B}/audience/`]:[aud()],[`POST ${B}/`]:[RUN,BROKEN],[`GET ${S}/`]:[slist()]},BP);await t.type("Offer");await send(t);await reopen(t);await t.click("Preview");const h=t.hold(/POST .*broadcasts\/$/);await t.click("Send now");
  await nav(t,"msg-schedule");await h.release();await nav(t,"msg-bulk");assert.equal(ta(t)?.value,"Offer");});
test("L4 schedule answered 200 with a body that cannot be read: unconfirmed, same request_id again, a changed one warned",async()=>{
  const t=await open({[`GET ${S}/`]:[slist()],[`POST ${S}/`]:[BROKEN]},SP);await save(t,"Mine");
  assert.match(errs(t),/will not be saved twice/);await t.click("Schedule");const k=reqs(t,`${S}/`);assert.equal(k[0],k[1]);
  await t.type("Mine!");assert.equal(errs(t),CHANGED_SC);});
test("L4 an edit answered 200 with a body that cannot be read: the words for no answer",async()=>{
  const t=await open({[`GET ${S}/`]:[slist(sc("a"))],[`PATCH ${S}/a/`]:[BROKEN]},SP);await t.click("Edit");await t.type("NEW");await t.click("Save changes");assert.equal(errs(t),"We could not reach the server. Please try again.");});
/* ---- L5 ---- */
const unsure=async(...reads:any[])=>{const t=await open({[`GET ${S}/`]:reads,[`POST ${S}/`]:["offline"]},SP);await save(t,"Mine");return t;};
test("L5 an unconfirmed save, Back to list: the list is read again",async()=>{
  const t=await unsure(slist(sc("a")),slist(sc("a"),created));await t.click("Back to list");assert.equal(t.gets(`${S}/`),2);assert.match(t.shown(),/Mine/);});
for(const [n,bad] of [["500",{status:500,body:{}}],["429",LIMIT]] as any){
  test(`L5 the same, the read ${n}: the rows stay and are asked again`,async()=>{
    const t=await unsure(slist(sc("a")),bad,slist(sc("a"),created));await t.click("Back to list");assert.match(t.shown(),/Sample a/);assert.doesNotMatch(t.shown(),/Nothing was changed/);await t.pass();assert.match(t.shown(),/Mine/);});
  test(`L5 the same with an empty list, the read ${n}: never "Nothing was changed"`,async()=>{
    const t=await unsure(slist(),bad);await t.click("Back to list");assert.equal(t.gets(`${S}/`),2);assert.doesNotMatch(t.shown(),/Nothing was changed|Nothing is scheduled yet/);});
}
test("L5 a save that was refused, Back to list: no new read",async()=>{
  const t=await open({[`GET ${S}/`]:[slist(sc("a"))],[`POST ${S}/`]:[REFUSED]},SP);await save(t,"Mine");await t.click("Back to list");assert.equal(t.gets(`${S}/`),1);});
/* ---- round 9, M1: a text whose request_id was answered as gone is never offered again ---- */
const SENT={body:bc()},BC_LIST={[`GET ${B}/latest/`]:[NONE],[`GET ${B}/audience/`]:[aud()],[`GET ${S}/`]:[slist()],[`GET ${B}/ibc_1/`]:[{body:bc({state:"finished",waiting:0})}]};
/* "Offer A" is refused and kept, sent again, and sent a third time (the same request_id) from a new screen while the second is still out */
const twoOut=async()=>{
  const t=await open({...BC_LIST,[`POST ${B}/`]:[RUN]},BP);
  const real=t.p.window.NOOwner.call,out:any[]=[];let holding=false;
  t.p.window.NOOwner.call=(m:string,u:string,b:any)=>{if(!holding||m!=="POST"||!/broadcasts\/$/.test(u))return real(m,u,b);const routes=out.length;void routes;return new Promise(d=>out.push({id:b.request_id,go:async(a:any)=>{d(a==="offline"?{ok:false,status:0,data:{}}:{ok:(a.status??200)<300,status:a.status??200,data:a.body?.error??a.body});await tick();}}));};
  await t.type("Offer A");await send(t);holding=true;await send(t);await nav(t,"msg-schedule");await nav(t,"msg-bulk");await send(t);assert.equal(out[0].id,out[1].id);
  return {t,first:out[0],later:out[1]};};
for(const [n,answer] of [["a refusal (another running)",RUN],["a 429",LIMIT],["a 500",{status:500,body:{}}],["no answer","offline"],["an unreadable 200",{body:{}}]] as any)
for(const stays of [true,false])
test(`M1 the later send accepted ${stays?"while its screen is open":"after its screen was left"}, then ${n} for the earlier one: not offered again`,async()=>{
  const {t,first,later}=await twoOut();
  if(stays){await later.go(SENT);await nav(t,"msg-schedule");}else{await nav(t,"msg-schedule");await later.go(SENT);}
  await first.go(answer);await nav(t,"msg-bulk");assert.equal(ta(t)?.value,"",t.shown());});
test("M1 the refusal first, then the acceptance of the same request_id: not offered again",async()=>{
  const {t,first,later}=await twoOut();await nav(t,"msg-schedule");await first.go(RUN);await later.go(SENT);await nav(t,"msg-bulk");assert.equal(ta(t)?.value,"");});
/* ---- M2: the read after an unconfirmed save fails while rows are shown ---- */
const LOAD_WORDS="We could not load your scheduled messages.";
for(const [n,bad,words] of [["500",{status:500,body:{}},LOAD_WORDS],["429",LIMIT,WORDS],["403",{status:403,body:{error:{code:"x",message:"NOT YOU"}}},"NOT YOU"],["an unreadable body",{body:{}},LOAD_WORDS],["no network","offline",""]] as any)
test(`M2 Back to list after an unconfirmed save, the read ${n}: told once, not again by the re-reads`,async()=>{
  const t=await open({[`GET ${S}/`]:[slist(sc("a"),sc("m",{state:"sending"})),bad],[`GET ${B}/m/`]:[LIMIT],[`POST ${S}/`]:["offline"]},SP);await save(t,"Mine");await t.click("Back to list");
  assert.equal(TOLD(t),1,t.toasts.join());assert.ok(t.toasts[0].includes(words),t.toasts.join());assert.match(t.shown(),/Sample a/);await t.pass(4);assert.equal(TOLD(t),1,t.toasts.join());});
test("M2 a confirmed save whose list read fails: no toast",async()=>{
  const t=await open({[`GET ${S}/`]:[slist(sc("a")),{status:500,body:{}}],[`POST ${S}/`]:[{body:created}]},SP);await save(t,"Mine");assert.equal(TOLD(t),0,t.toasts.join());});
/* ---- M3 ---- */
for(const [n,read] of [["good",{body:{items:[sc("a")],next_cursor:"c2",max_text:1999,messenger_image_available:true}}],["failed",{status:500,body:{}}]] as any)
test(`M3 a Load more still out when the list is read again (${n}): Load more is not left disabled`,async()=>{
  const first={body:{items:[sc("a")],next_cursor:"c2",max_text:1999,messenger_image_available:true}};
  const t=await open({[`GET ${S}/`]:[first,first,read],[`POST ${S}/`]:["offline"]},SP);const h=t.hold(/cursor/);await t.click("Load more");await save(t,"Mine");await t.click("Back to list");await h.release();
  assert.ok(t.find("Load more")&&!t.find("Load more").disabled,t.shown());});
