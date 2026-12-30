/* The combined Inbox (ClickUp z8uq9n1kk7, fix round 7, K1-K5): the independent check's cases, over the real page scripts and a fake proxy; all data is made up. */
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
  const timers:any[]=[],toasts:string[]=[];const held:Record<string,any[]>={};
  const globals:any={setTimeout:(fn:any,ms:number)=>{timers.push({fn,ms,on:true});return timers.length;},clearTimeout:(i:number)=>{if(timers[i-1])timers[i-1].on=false;}};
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
  return {p,timers,toasts,hold,all,shown,find,click,type,pass,gets,posts};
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
/* ---- K1 ---- */
for(const [n,bad] of [["500",{status:500,body:{}}],["no network","offline"],["429",LIMIT],["a broken body",{body:{}}]] as any){
 test(`K1 saved, then the list read fails (${n}): the rows and the note stay, never "Nothing was changed"`,async()=>{
  const t=await open({[`GET ${S}/`]:[slist(sc("a")),bad,bad,slist(sc("a"),created)],[`POST ${S}/`]:[{body:created}]},SP);await save(t,"Mine");
  assert.doesNotMatch(t.shown(),/Nothing was changed/);assert.match(t.shown(),/Scheduled for/);assert.match(t.shown(),/Sample a/);assert.equal(count(t.shown(),"Mine"),1);assert.ok(!t.find("Try again"));
  const k=t.gets(`${S}/`);await t.pass();assert.equal(t.gets(`${S}/`),k+1,"asked again later");assert.match(t.shown(),/Mine/);await t.pass();assert.equal(count(t.shown(),"Mine"),1);});
}
test("K1 an edit saved and the list read fails: the new words stay",async()=>{
  const t=await open({[`GET ${S}/`]:[slist(sc("a")),{status:500,body:{}}],[`PATCH ${S}/a/`]:[{body:sc("a",{text:"NEW WORDS"})}]},SP);
  await t.click("Edit");await t.type("NEW WORDS");await t.click("Save changes");assert.match(t.shown(),/Your changes were saved/);assert.match(t.shown(),/NEW WORDS/);assert.doesNotMatch(t.shown(),/Nothing was changed/);});
test("K1 already started and the list read fails: the row and the server's words stay",async()=>{
  const t=await open({[`GET ${S}/`]:[slist(sc("a")),"offline"],[`PATCH ${S}/a/`]:[{status:409,body:{error:{code:"already_started",message:"It has started."}}}]},SP);
  await t.click("Edit");await t.type("NEW");await t.click("Save changes");assert.match(t.shown(),/It has started\./);assert.match(t.shown(),/Sample a/);assert.doesNotMatch(t.shown(),/Nothing was changed/);});
/* a sending row is asked for by itself, so its limited re-read is the one that can toast */
const run=sc("m",{state:"sending"});
const BUSY=(t:any)=>t.toasts.filter((x:string)=>DIDNOT.test(x)).length;
const started={status:409,body:{error:{code:"already_started",message:"It has started."}}};
const edit=async(t:any)=>{await t.click("Edit");await t.type("NEW");await t.click("Save changes");};
for(const [n,extra,go] of [["saved",{[`POST ${S}/`]:[{body:created}]},(t:any)=>save(t,"Mine")],["edited",{[`PATCH ${S}/a/`]:[{body:sc("a",{text:"NEW"})}]},edit],["already started",{[`PATCH ${S}/a/`]:[started]},edit]] as any){
 test(`K1 ${n}, the list read and the next re-read limited: no toast; a later limited read toasts once`,async()=>{
  const t=await open({[`GET ${S}/`]:[slist(run,sc("a")),LIMIT],[`GET ${B}/m/`]:[LIMIT],...extra},SP);await go(t);assert.equal(BUSY(t),0,t.toasts.join());
  const k=t.gets(`${B}/m/`);await t.pass();assert.equal(t.gets(`${B}/m/`),k+1);assert.equal(BUSY(t),0,t.toasts.join());assert.match(t.shown(),/Sample m/);
  await t.pass();assert.equal(BUSY(t),1,t.toasts.join());await t.pass();assert.equal(BUSY(t),1);});
}
test("K1 a limited read with no answered action before it toasts as before",async()=>{
  const t=await open({[`GET ${S}/`]:[slist(run)],[`GET ${B}/m/`]:[LIMIT]},SP);await t.pass();assert.equal(BUSY(t),1,t.toasts.join());await t.pass();assert.equal(BUSY(t),1);});
/* ---- K2 ---- */
const R={id:"s1",state:"scheduled",text:"Old words",scheduled_at:"2099-01-01T00:00:00+00:00",size:3,audience:"all",subject:"Old subj"};
const act=(o:any={})=>({id:"b1",state:"sending",size:9,sent:1,failed:0,not_sent:0,left_out:0,text:"T",subject:"Subj",created_at:"2026-01-01T02:00:00Z",...o});
const st=(b:any)=>({body:{available:true,active_batch:b}});
const nn={body:{will_send:3}},preview={body:{text:"x",size:3,will_send:3}};
const BASE:any={"GET inquiries/sms/bulk/status/":[st(null)],"GET inquiries/sms/bulk/batches/":[{body:{items:[]}}],"GET inquiries/email/settings/":[{body:{}}],"POST inquiries/sms/bulk/audience/":[nn],"POST inquiries/sms/bulk/preview/":[preview],"POST email/bulk/preview/":[{body:{size:3,left_out:{},sender_ready:true}}]};
/* the text preview waits 400 ms */
const previewNow=async(t:any)=>{t.timers.filter((x:any)=>x.on&&x.ms===400).forEach((x:any)=>{x.on=false;x.fn();});await tick();};
const fire=async(t:any,id:string)=>{const b=t.p.byId(id);assert.ok(b&&!b.disabled,id+" in "+t.shown());b.fire("click");await tick();};
const pickAll=async(t:any,id:string)=>{const s=t.p.byId(id);s.value="all";s.fire("change");await tick();};
const quiet=(t:any)=>assert.ok(!t.toasts.some((x:string)=>DIDNOT.test(x)),t.toasts.join());
test("K2 SMS schedule: a new one saved, the list read limited: it is in the list at once, no toast",async()=>{
  const N={...R,id:"s2",text:"Brand new"};const t=await open({...BASE,"GET inquiries/sms/bulk/scheduled/":[{body:{items:[R]}},LIMIT,LIMIT,{body:{items:[R,N]}}],"POST inquiries/sms/bulk/scheduled/":[{body:N}]},"?screen=sms-schedule",true,true);
  await t.click("Schedule SMS");await t.type("Brand new");await pickAll(t,"ib-sc-to");await previewNow(t);await fire(t,"ib-sc-go");assert.match(t.shown(),/Old words/);assert.equal(count(t.shown(),"Brand new"),1);quiet(t);
  await t.pass();assert.equal(count(t.shown(),"Brand new"),1);quiet(t);await t.pass();assert.equal(count(t.shown(),"Brand new"),1);quiet(t);});
test("K2 SMS schedule: an edit saved, the list read limited: the new words, no toast",async()=>{
  const t=await open({...BASE,"GET inquiries/sms/bulk/scheduled/":[{body:{items:[R]}},LIMIT],"GET inquiries/sms/bulk/scheduled/s1/":[{body:R}],"PATCH inquiries/sms/bulk/scheduled/s1/":[{body:{...R,text:"New words"}}]},"?screen=sms-schedule",true,true);
  await t.click("Edit");await t.type("New words");await previewNow(t);await fire(t,"ib-sc-go");assert.match(t.shown(),/New words/);assert.doesNotMatch(t.shown(),/Old words/);quiet(t);});
test("K2 SMS schedule: cancelled, the list read limited: no Cancel on it any more, no toast",async()=>{
  const c={...R,state:"cancelled"};const t=await open({...BASE,"GET inquiries/sms/bulk/scheduled/":[{body:{items:[R]}},LIMIT],"POST inquiries/sms/bulk/scheduled/s1/cancel/":[{body:c}]},"?screen=sms-schedule",true,true);
  await t.click("Cancel");await t.click("Yes, cancel it");assert.ok(!t.find("Cancel"),t.shown());assert.match(t.shown(),/Old words/);quiet(t);});
test("K2 Email schedule: cancelled, the list read limited: the row is taken out, no toast",async()=>{
  const t=await open({...BASE,"GET email/bulk/":[{body:{items:[R]}},LIMIT],"POST email/bulk/s1/cancel/":[{body:{...R,state:"cancelled"}}]},"?screen=email-schedule",true,true);
  await t.click("Cancel");await t.click("Yes, cancel it");assert.doesNotMatch(t.shown(),/Old subj/);assert.ok(!t.find("Cancel"));quiet(t);});
const writeEmail=async(t:any,subject:string)=>{const su=t.p.byId("ib-em-subject");su.value=subject;su.fire("input");const b=t.p.byId("ib-em-body");b.value="Hello";b.fire("input");await tick();};
test("K2 Email schedule: a new one saved, the list read limited: it is in the list, no toast",async()=>{
  const N={...R,id:"e2",subject:"Fresh subj"};const t=await open({...BASE,"GET email/bulk/":[{body:{items:[R]}},LIMIT],"POST email/bulk/create/":[{body:N}]},"?screen=email-schedule",true,true);
  await t.click("Schedule email");await writeEmail(t,"Fresh subj");await fire(t,"ib-em-go");assert.match(t.shown(),/Old subj/);assert.match(t.shown(),/Fresh subj/);quiet(t);});
test("K2 Email schedule: an edit saved, the list read limited: the new subject, no toast",async()=>{
  const t=await open({...BASE,"GET email/bulk/":[{body:{items:[R]}},LIMIT],"GET email/bulk/s1/":[{body:{...R,text:"Hi"}}],"POST email/bulk/s1/update/":[{body:{...R,subject:"Changed subj"}}]},"?screen=email-schedule",true,true);
  await t.click("Edit");const su=t.p.byId("ib-em-subject");su.value="Changed subj";su.fire("input");await tick();await fire(t,"ib-em-go");assert.match(t.shown(),/Changed subj/);assert.doesNotMatch(t.shown(),/Old subj/);quiet(t);});
test("K2 Email broadcast sent, the list read limited: it is on the page, no toast",async()=>{
  const y=act({id:"y",state:"finished",subject:"Yed"});const t=await open({...BASE,"GET email/bulk/":[{body:{items:[y]}},LIMIT],"POST email/bulk/create/":[{body:act({id:"n",subject:"New subj"})}]},"?screen=email-bulk",true,true);
  await t.click("Send bulk email");await writeEmail(t,"New subj");await fire(t,"ib-em-go");assert.match(t.shown(),/Sending now/);assert.match(t.shown(),/New subj/);assert.match(t.shown(),/Yed/);assert.ok(!t.find("Send bulk email"));quiet(t);});
test("K2 SMS broadcast sent, the reads after it limited: it is on the page, no toast",async()=>{
  const y=act({id:"y",state:"finished",text:"Yed"});const t=await open({...BASE,"GET inquiries/sms/bulk/status/":[st(null),st(null),LIMIT],"GET inquiries/sms/bulk/batches/":[{body:{items:[y]}},LIMIT],"POST inquiries/sms/bulk/batches/":[{body:act({id:"n",text:"Brand new"})}]},"?screen=sms-bulk",true,true);
  await t.click("Send Bulk SMS");await t.type("Brand new");await pickAll(t,"ib-bk-to");await previewNow(t);await fire(t,"ib-bk-go");await fire(t,"ib-bk-dlg-go");assert.match(t.shown(),/Sending now/);assert.match(t.shown(),/Yed/);await t.pass();quiet(t);});
test("K2 SMS broadcast stopped, the reads after it limited: the row says Stopped at once, no toast",async()=>{
  const t=await open({...BASE,"GET inquiries/sms/bulk/status/":[st(act()),st(act()),LIMIT],"GET inquiries/sms/bulk/batches/":[{body:{items:[act()]}},LIMIT],"POST inquiries/sms/bulk/batches/b1/stop/":[{body:{}}]},"?screen=sms-bulk",true,true);
  await t.click("Stop sending");assert.match(t.shown(),/Sending was stopped/);assert.doesNotMatch(t.shown(),/Sending now/);assert.match(t.shown(),/Stopped/);assert.doesNotMatch(t.shown(),/could not load/);assert.doesNotMatch(t.all((n:any)=>n.tagName==="TBODY")[0].textContent,/Sending/);quiet(t);});
test("K2 SMS broadcast continued, the reads after it limited: it shows as sending at once, no toast",async()=>{
  const e=act({state:"ended",can_continue:true,continue_count:2});const t=await open({...BASE,"GET inquiries/sms/bulk/status/":[st(null),st(null),LIMIT],"GET inquiries/sms/bulk/batches/":[{body:{items:[e]}},LIMIT],"POST inquiries/sms/bulk/batches/b1/continue/":[{body:act({state:"waiting"})}]},"?screen=sms-bulk",true,true);
  await t.click("Continue sending");await fire(t,"ib-bk-dlg-go");assert.match(t.shown(),/Sending now/);assert.ok(!t.find("Continue sending"),t.shown());quiet(t);});
/* ---- K3 ---- */
test("K3 schedule: unsure, pressed again and refused (429), then changed: still warned, beside the limit's words",async()=>{
  const t=await open({[`GET ${S}/`]:[slist()],[`POST ${S}/`]:["offline",LIMIT,REFUSED,{body:created}]},SP);await save(t,"Mine");assert.match(errs(t),/will not be saved twice/);await t.click("Schedule");assert.match(errs(t),W);
  await t.type("Mine!");assert.match(errs(t),W);assert.ok(errs(t).includes(CHANGED_SC),errs(t));await t.click("Schedule");assert.match(errs(t),/REFUSED WORDS/);await t.type("Mine!!");assert.ok(errs(t).includes(CHANGED_SC),errs(t));
  const k=t.posts(`${S}/`).map((c:any)=>c.body.request_id);assert.equal(k[0],k[1]);assert.notEqual(k[1],k[2]);});
test("K3 schedule: a new empty form starts without the warning",async()=>{
  const t=await open({[`GET ${S}/`]:[slist()],[`POST ${S}/`]:["offline"]},SP);await save(t,"Mine");await t.click("Back to list");await t.click("Schedule message");assert.equal(errs(t),"");await t.type("Other");assert.equal(errs(t),"");});
test("K3 broadcast: unsure, again refused (429), then changed: still warned; a certain success ends it",async()=>{
  const t=await open({[`GET ${B}/latest/`]:[NONE],[`GET ${B}/audience/`]:[aud()],[`POST ${B}/`]:["offline",LIMIT,{body:bc({state:"finished",waiting:0})}]},BP);await t.type("Offer");await send(t);await send(t);assert.match(errs(t),W);
  await t.type("Offer!");assert.ok(errs(t).includes(CHANGED_BC),errs(t));assert.match(errs(t),W);await send(t);const k=t.posts(`${B}/`).map((c:any)=>c.body.request_id);assert.equal(k[0],k[1]);assert.notEqual(k[1],k[2]);
  await t.click("New broadcast");await t.type("Next");assert.equal(errs(t),"");});
test("K3 broadcast: unsure, the screen left and opened again: still warned before a new request_id",async()=>{
  const t=await open({[`GET ${B}/latest/`]:[NONE],[`GET ${B}/audience/`]:[aud()],[`POST ${B}/`]:[RUN,"offline",{body:bc()}],[`GET ${S}/`]:[slist()]},BP);await t.type("Offer");await send(t);await send(t);assert.match(errs(t),/will not go out twice/);await nav(t,"msg-schedule");await nav(t,"msg-bulk");
  await t.type("Offer!");assert.ok(errs(t).includes(CHANGED_BC),errs(t));await send(t);const k=t.posts(`${B}/`).map((c:any)=>c.body.request_id);assert.notEqual(k[1],k[2]);});
/* ---- K4 ---- */
const off=(n:any)=>n.disabled===true;
test("K4 schedule: while the save is on its way the form cannot be changed or left; all comes back on the answer",async()=>{
  const t=await open({[`GET ${S}/`]:[slist()],[`POST ${S}/`]:[REFUSED]},SP);await t.click("Schedule message");await t.type("Mine");const h=t.hold(/POST .*scheduled\/$/);await t.click("Schedule");
  const fields=()=>[ta(t),t.p.byId("cb-sc-date"),t.p.byId("cb-sc-time"),t.find("Back to list"),t.find("Attach a picture"),...t.all((n:any)=>/ib-combo-input/.test(n.getAttribute("class")||n.className||""))];
  assert.ok(fields().length>=7);assert.ok(fields().every(off),fields().map(off).join());assert.equal(t.p.document.activeElement?.getAttribute("data-mk"),"sc-wait");
  await h.release();assert.match(errs(t),/REFUSED WORDS/);assert.ok(!fields().some(off),fields().map(off).join());assert.equal(ta(t).value,"Mine");});
test("K4 broadcast: while the send is on its way the form cannot be changed; all comes back on the answer",async()=>{
  const t=await open({[`GET ${B}/latest/`]:[{body:{broadcast:bc({state:"finished",sent:3,waiting:0}),messenger_image_available:true}}],[`GET ${B}/audience/`]:[aud()],[`POST ${B}/`]:[REFUSED]},BP);await t.type("Offer");await t.click("Preview");const h=t.hold(/POST .*broadcasts\/$/);await t.click("Send now");
  const fields=()=>[ta(t),t.find("Untick all"),t.find("Back to list"),t.find("Attach a picture"),...t.all((n:any)=>n.getAttribute("type")==="checkbox")];
  assert.ok(fields().every(off),fields().map(off).join());assert.equal(t.p.document.activeElement?.getAttribute("data-mk"),"bc-wait");
  await h.release();assert.match(errs(t),/REFUSED WORDS/);assert.ok(!fields().some(off),fields().map(off).join());});
/* ---- K5 ---- */
const twice=async(answer:any)=>{const t=await open({[`GET ${B}/latest/`]:[NONE],[`GET ${B}/audience/`]:[aud()],[`POST ${B}/`]:[RUN,answer],[`GET ${S}/`]:[slist()]},BP);await t.type("Offer");await send(t);await reopen(t);await t.click("Preview");const h=t.hold(/POST .*broadcasts\/$/);await t.click("Send now");await nav(t,"msg-schedule");await nav(t,"msg-bulk");return {t,h};};
for(const [n,answer] of [["success",{body:bc()}],["refusal",RUN],["refusal of another kind",REFUSED],["no answer","offline"]] as any)
 test(`K5 a late ${n} of a screen already left: the newer kept text stays`,async()=>{
  const {t,h}=await twice(answer);await t.type("A whole new text");await nav(t,"msg-schedule");await h.release();await nav(t,"msg-bulk");assert.equal(ta(t)?.value,"A whole new text");});
test("K5 a late success still takes out the same text kept since",async()=>{
  const {t,h}=await twice({body:bc()});await nav(t,"msg-schedule");await h.release();await nav(t,"msg-bulk");assert.equal(ta(t)?.value,"");});
test("K5/K3 the text changed while the first is still out, then no answer: warned",async()=>{
  const {t,h}=await twice("offline");await t.type("Offer!");assert.ok(errs(t).includes(CHANGED_BC),errs(t));await h.release();assert.ok(errs(t).includes(CHANGED_BC),errs(t));assert.equal(ta(t).value,"Offer!");});
test("K3 the first is certainly sent after all: the warning ends",async()=>{
  const {t,h}=await twice({body:bc()});await t.type("Offer!");await h.release();assert.equal(errs(t),"");assert.equal(ta(t).value,"Offer!");});
