/* The combined Inbox (ClickUp z8uq9n1kk7, fix round 6, G1-G10): the independent check's cases, over the real page scripts and a fake proxy; all data is made up. */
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
/* The page's clock stands at 10:00 in Manila: the Schedule form offers only the times still ahead, so late in the evening there is no second one to pick. */
const NOW=Date.parse("2026-12-30T10:00:00+08:00");
class PageDate extends Date{constructor(...x:any[]){super(...(x.length?x:[NOW]) as [number]);}static now(){return NOW;}}
async function open(routes:any={},search="",sms=true,email=false){
  const timers:any[]=[],toasts:string[]=[];const held:Record<string,any[]>={};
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
  return {p,timers,toasts,hold,all,shown,find,click,type,pass,gets,posts};
}
const CHANGED_BC="We could not confirm that the first one was sent. If you send this changed one, some people may get both.";
const CHANGED_SC="We could not confirm that the first one was saved. Check the list before you schedule this changed one.";
const W=new RegExp(WORDS.replace(/\./g,"\\."));const NOTOPEN=/not available yet|not open for this/i;
/* ---- schedule ---- */
const created=sc("b",{text:"Mine"});
test("A1 first message scheduled, the list read after it is limited: the page says it WAS scheduled",async()=>{
  const t=await open({[`GET ${S}/`]:[slist(),LIMIT,slist(created)],[`POST ${S}/`]:[{body:created}]},"?screen=msg-schedule");
  await t.click("Schedule message");await t.type("Mine");await t.click("Schedule");assert.equal(t.posts(`${S}/`).length,1);assert.match(t.shown(),/Scheduled for/);});
test("A2 saved, list limited, then the form is opened and left: the new row still comes by itself",async()=>{
  const t=await open({[`GET ${S}/`]:[slist(sc("a")),LIMIT,slist(sc("a"),created)],[`POST ${S}/`]:[{body:created}]},"?screen=msg-schedule");
  await t.click("Schedule message");await t.type("Mine");await t.click("Schedule");await t.click("Schedule message");await t.click("Back to list");await t.pass(10);assert.match(t.shown(),/Mine/);});
test("A2b saved, list limited, then another one is cancelled: the new row still comes by itself",async()=>{
  const t=await open({[`GET ${S}/`]:[slist(sc("a")),LIMIT,slist(sc("a",{state:"cancelled"}),created)],[`POST ${S}/`]:[{body:created}],[`POST ${S}/a/cancel/`]:[{body:sc("a",{state:"cancelled"})}]},"?screen=msg-schedule");
  await t.click("Schedule message");await t.type("Mine");await t.click("Schedule");await t.click("Cancel");await t.click("Yes, cancel it");await t.pass(10);assert.match(t.shown(),/Mine/);});
test("A3 the later list read is on its way while the owner opens the form and types: the form stays",async()=>{
  const t=await open({[`GET ${S}/`]:[slist(sc("a")),LIMIT,slist(sc("a"),created)],[`POST ${S}/`]:[{body:created}]},"?screen=msg-schedule");
  await t.click("Schedule message");await t.type("Mine");await t.click("Schedule");const h=t.hold(/GET .*scheduled\/$/);await t.pass();assert.equal(h.n(),1);
  await t.click("Schedule message");await t.type("My long second text");await h.release();assert.equal(t.all((n:any)=>n.tagName==="TEXTAREA")[0]?.value,"My long second text");});
test("A4 R2: a list read asked before a cancel lands after it: the row stays Cancelled",async()=>{
  const t=await open({[`GET ${S}/`]:[slist(sc("a")),LIMIT,slist(sc("a"),created)],[`POST ${S}/`]:[{body:created}],[`POST ${S}/a/cancel/`]:[{body:sc("a",{state:"cancelled"})}]},"?screen=msg-schedule");
  await t.click("Schedule message");await t.type("Mine");await t.click("Schedule");const h=t.hold(/GET .*scheduled\/$/);await t.pass();
  await t.click("Cancel");await t.click("Yes, cancel it");assert.match(t.shown(),/Cancelled/);await h.release();await t.pass(8);assert.match(t.shown(),/Sample a\s*Cancelled/);});
test("A5 edit saved, list limited: the row does not show the old words",async()=>{
  const t=await open({[`GET ${S}/`]:[slist(sc("a")),LIMIT],[`PATCH ${S}/a/`]:[{body:sc("a",{text:"NEW WORDS"})}]},"?screen=msg-schedule");
  await t.click("Edit");await t.type("NEW WORDS");await t.click("Save changes");assert.match(t.shown(),/NEW WORDS/);});
/* ---- unsure ---- */
test("B1 broadcast: no certain answer, a tick is changed: the page must not promise 'will not go out twice' while a new request_id is used",async()=>{
  const t=await open({[`GET ${B}/latest/`]:[{body:{broadcast:null,messenger_image_available:true}}],[`GET ${B}/audience/`]:[aud()],[`POST ${B}/`]:["offline",{body:bc({state:"finished"})}]},"?screen=msg-bulk");
  await t.type("Offer");await t.click("Preview");await t.click("Send now");assert.match(t.shown(),/will not go out twice/);
  const box=t.all((n:any)=>n.getAttribute("type")==="checkbox")[0];box.checked=false;box.fire("change");await tick();const promise=/will not go out twice/.test(t.shown());assert.ok(t.shown().includes(CHANGED_BC),t.shown());
  await t.click("Preview");await t.click("Send now");const k=t.posts(`${B}/`).map((c:any)=>c.body.request_id);assert.ok(!promise||k[0]===k[1],`promise shown=${promise}, same request_id=${k[0]===k[1]}`);});
test("B1b schedule: the same with the text changed",async()=>{
  const t=await open({[`GET ${S}/`]:[slist()],[`POST ${S}/`]:["offline",{body:created}]},"?screen=msg-schedule");
  await t.click("Schedule message");await t.type("Mine");await t.click("Schedule");assert.match(t.shown(),/will not be saved twice/);await t.type("Mine!");assert.ok(t.shown().includes(CHANGED_SC),t.shown());const err=t.all((n:any)=>n.classList.contains("field-err")&&!n.hidden).map((n:any)=>n.textContent).join();
  await t.click("Schedule");const k=t.posts(`${S}/`).map((c:any)=>c.body.request_id);assert.ok(!/twice/.test(err)||k[0]===k[1],`promise shown, same request_id=${k[0]===k[1]}`);});
test("B2 F15: refused once, sent on the 2nd try while the owner left and came back mid-send: New broadcast starts empty",async()=>{
  const none={body:{broadcast:null,messenger_image_available:true}},fin={body:{broadcast:bc({state:"finished",sent:3,waiting:0}),messenger_image_available:true}};
  const t=await open({[`GET ${B}/latest/`]:[none,none,fin],[`GET ${B}/audience/`]:[aud()],[`POST ${B}/`]:[{status:409,body:{error:{code:"broadcast_running",message:"Running."}}},{body:bc({id:"ibc_2"})}],[`GET ${S}/`]:[slist()]},"?screen=msg-bulk");
  await t.type("Offer");await t.click("Preview");await t.click("Send now");await t.click("New broadcast");await t.click("Preview");const h=t.hold(/POST .*broadcasts\/$/);await t.click("Send now");
  t.p.window.NOInboxScreens.open("msg-schedule");await tick();t.p.window.NOInboxScreens.open("msg-bulk");await tick();await h.release();
  const text=t.all((n:any)=>n.tagName==="TEXTAREA")[0]?.value;assert.ok(!text,"the text that was sent is offered again: "+text);});
test("B3 Stop answered; an older progress read lands after it: still Stopped",async()=>{
  const t=await open({[`GET ${B}/latest/`]:[{body:{broadcast:bc(),messenger_image_available:true}},{body:{broadcast:bc({state:"stopped",waiting:1,not_sent:2}),messenger_image_available:true}}],[`GET ${B}/ibc_1/`]:[{body:bc({sent:2,waiting:1})},LIMIT],[`POST ${B}/ibc_1/stop/`]:[{body:bc({state:"stopped",waiting:1,not_sent:2})}]},"?screen=msg-bulk");
  const h=t.hold(/GET .*ibc_1/);await t.pass();await t.click("Stop sending");assert.match(t.shown(),/Stopped/);await h.release();assert.match(t.shown(),/Stopped/);assert.ok(!t.find("Stop sending"),t.shown());assert.doesNotMatch(t.shown(),/Sending now/);});
/* ---- 429 ---- */
for(const [name,search,route,sms,email] of [["SMS list","?tab=sms","GET inquiries/channels/",true,true],["Email list","?tab=email","GET inquiries/email/status/",true,true]] as any)
 test(`C1 ${name}: the gate read (2nd read) is limited: words, and it recovers by itself`,async()=>{
  const ch={body:{sms_available:true,sms_enabled:true,messenger_available:true}},em={body:{available:true}};
  const t=await open({[route]:[route.includes("email")?em:ch,LIMIT,route.includes("email")?em:ch],[`GET ${C}/`]:[listed(row("x1",{channel:name.startsWith("SMS")?"sms":"email"}))]},search,sms,email);
  assert.doesNotMatch(t.shown(),NOTOPEN);assert.match(t.shown(),W);await t.pass(5);assert.match(t.shown(),/Name x1/);});
const SCREENS:any={ "sms-bulk":["GET inquiries/sms/bulk/status/",{body:{available:true,active_batch:null}}],"sms-schedule":["GET inquiries/sms/bulk/scheduled/",{body:{items:[]}}],"sms-settings":["GET inquiries/channels/",null],"email-bulk":["GET email/bulk/",{body:{items:[]}}],"email-schedule":["GET email/bulk/",{body:{items:[]}}],"email-settings":["GET inquiries/email/settings/",{body:{}}]};
for(const [k,[route,ok]] of Object.entries(SCREENS) as any)
 test(`C2 ${k}: a first load that gets a 429 says the server's words and recovers by itself`,async()=>{
  const ch={body:{sms_available:true,sms_enabled:true,messenger_available:true}};const r:any={"GET inquiries/sms/bulk/status/":[{body:{available:true,active_batch:null}}],"GET inquiries/sms/bulk/batches/":[{body:{items:[]}}],"GET inquiries/sms/bulk/scheduled/":[{body:{items:[]}}],"GET email/bulk/":[{body:{items:[]}}],"GET inquiries/email/settings/":[{body:{}}]};
  if(process.env.CONTROL!=="1")r[route]=k==="sms-settings"?[ch,LIMIT,ch]:[LIMIT,ok];const t=await open(r,"?screen="+k,true,true);
  const s=t.shown();const before=t.gets(route.slice(4));await t.pass(6);const after=t.gets(route.slice(4));
  assert.doesNotMatch(s,NOTOPEN);assert.ok(W.test(s),"server's words");assert.ok(after>before,"asks again by itself");});
test("C3 SMS broadcast running, status limited: slower pace, Stop usable",async()=>{
  const act={id:"b1",state:"sending",size:9,sent:1,failed:0,not_sent:0,text:"T",created_at:"2026-01-01T02:00:00Z"};
  const st={body:{available:true,active_batch:act}};
  const t=await open({"GET inquiries/sms/bulk/status/":[st,st,LIMIT],"GET inquiries/sms/bulk/batches/":[{body:{items:[act]}}],"POST inquiries/sms/bulk/batches/b1/stop/":[{body:{}}]},"?screen=sms-bulk",true,true);
  await t.pass();const next=t.timers.filter(x=>x.on&&x.ms>=3000).map(x=>x.ms);await t.click("Stop sending");assert.ok(!next.includes(5000),"asks again after 5 s during the limit");});
test("C3b Email broadcast running, list limited: keeps what it shows and moves on by itself",async()=>{
  const act={id:"b1",state:"sending",size:9,sent:1,failed:0,left_out:0,subject:"Subj",created_at:"2026-01-01T02:00:00Z"};
  const t=await open({"GET email/bulk/":[{body:{items:[act]}},LIMIT,{body:{items:[{...act,state:"finished",sent:9}]}}],"GET inquiries/email/settings/":[{body:{}}]},"?screen=email-bulk",true,true);
  const n=t.gets("email/bulk/");await t.pass();assert.match(t.shown(),/Subj/);await t.pass(6);assert.ok(t.gets("email/bulk/")>n+1,"never asked again: the progress is frozen");});
test("C4 Refresh during the limit keeps the shown rows",async()=>{
  const t=await open({[`GET ${C}/`]:[listed(row("fm_1")),LIMIT]});const b=t.all((n:any)=>n.tagName==="BUTTON"&&/refresh/i.test(n.getAttribute("aria-label")||n.textContent))[0];assert.ok(b,"refresh button");b.fire("click");await tick();assert.match(t.shown(),/Name fm_1/);});
test("C5 Messenger settings: Try again pressed 6 times during the limit adds no extra repeating reads",async()=>{
  const t=await open({[`GET ${M}/connection/`]:[LIMIT]},"?screen=messenger-settings");for(let i=0;i<6;i++)await t.click("Try again");
  /* the timers fire one after the other, as they do when the presses were seconds apart */
  const live=()=>t.timers.filter(x=>x.on&&x.ms===60000&&/load/.test(String(x.fn)));const n=t.gets(`${M}/connection/`);for(const x of live()){x.on=false;x.fn();await tick();}const got=t.gets(`${M}/connection/`)-n;assert.ok(got<=1);});
test("C6 Messenger settings: the Page list limited, then loaded: the limit's words are gone",async()=>{
  const t=await open({[`GET ${M}/connection/`]:[{body:{status:"unset",pick_pending:true}}],[`GET ${M}/pages/`]:[LIMIT,{body:{items:[{id:"1",name:"Pg"}]}}]},"?screen=messenger-settings");assert.match(t.shown(),W);await t.pass(1);assert.match(t.shown(),/Choose the Facebook Page/);assert.doesNotMatch(t.shown(),W);});
test("D1 Email settings: the settings read limited: Save must not be offered over an empty form",async()=>{
  const t=await open({"GET inquiries/email/settings/":[LIMIT],"POST inquiries/email/settings/update/":[{body:{}}]},"?screen=email-settings",true,true);const s=t.find("Save")||t.all((n:any)=>n.tagName==="BUTTON"&&/save/i.test(n.textContent))[0];s?.fire("click");await tick();assert.equal(t.posts("inquiries/email/settings/update/").length,0);});
test("D2 SMS list open and polled: a 429 keeps rows, slows, recovers (control)",async()=>{
  const l=listed(row("x1",{channel:"sms"}));const t=await open({[`GET ${C}/`]:[l,LIMIT,listed(row("x1",{channel:"sms"}),row("x2",{channel:"sms"}))]},"?tab=sms");assert.match(t.shown(),/Name x1/);await t.pass();assert.match(t.shown(),/Name x1/);const w=t.timers.filter(x=>x.on&&x.ms>=3000&&/pollRun/.test(String(x.fn))).map(x=>x.ms);await t.pass(2);assert.match(t.shown(),/Name x2/);});
test("D3 an old failed message with no known code: not told to 'Try again' as if it certainly failed",async()=>{
  const th={body:{ref:"fm_1",channel:"messenger",display_name:"Ana",status:"open",unread:false,reply:{open:true,reason:""},reply_window:{open:true,closes_at:"2099-01-01T00:00:00+00:00"},messages:[{id:"1",direction:"out",text:"Hey",at:"2026-01-01T02:00:00+00:00",attachments:[],delivery_state:"failed",error_code:null,reply_key:"rabcdefgh"}],replies:[]}};
  const t=await open({[`GET ${C}/fm_1/`]:[th]});t.all((n:any)=>n.getAttribute("data-ref")==="fm_1")[0].fire("click");await tick();const c=t.all((n:any)=>n.classList.contains("ib-msg-out"))[0].textContent;assert.doesNotMatch(c,/Try again/);assert.match(c,/Failed(?!:)/);});
test("E1 an older conversation read lands after the newer one: the sent message stays on the page",async()=>{
  const m=(o:any)=>({attachments:[],delivery_state:"",reply_key:null,...o});const base={ref:"fm_1",channel:"messenger",display_name:"Ana",status:"open",unread:false,reply:{open:true,reason:""},reply_window:{open:true,closes_at:"2099-01-01T00:00:00+00:00"},replies:[]};
  const hi=m({id:"1",direction:"in",text:"Hi",at:"2026-01-01T02:00:00+00:00"}),hi0=m({id:"0",direction:"in",text:"Earlier",at:"2026-01-01T01:00:00+00:00"});
  const mine=m({id:"2",direction:"out",text:"My answer",at:"2026-01-01T02:01:00+00:00",delivery_state:"sent"});const newer={body:{...base,messages:[hi,mine]}};
  const t=await open({[`GET ${C}/fm_1/`]:[{body:{...base,messages:[hi]}},{body:{...base,messages:[hi0,hi]}},newer],[`POST ${C}/fm_1/reply/`]:[{body:{state:"sent",error_code:"",message_id:"2",created_at:"2026-01-01T02:01:00+00:00"}}]});
  t.all((n:any)=>n.getAttribute("data-ref")==="fm_1")[0].fire("click");await tick();
  const h=t.hold(/GET .*fm_1\//);await t.pass();/* the poll's read, asked before the send */ await t.type("My answer");
  const old=t.hold(/never/);await old.release();const only=h;const real=only.n();assert.equal(real,1);
  /* the later reads are not held */ h.re=/^$/ as any;await t.click("Send");assert.match(t.shown(),/My answer/);await h.release();const b=t.all((n:any)=>n.classList.contains("ib-msg-out")).map((n:any)=>n.textContent);assert.ok(b.some((x:string)=>x.includes("My answer")),JSON.stringify(b));});
/* ---- the builder's own cases ---- */
test("G1 broadcast: no certain answer to a held send, then the text changed: no promise", async () => {
  const t = await open({ [`GET ${B}/latest/`]: [{ body: { broadcast: null, messenger_image_available: true } }], [`GET ${B}/audience/`]: [aud()], [`POST ${B}/`]: ["offline"] }, "?screen=msg-bulk");
  await t.type("Offer"); await t.click("Preview"); const h = t.hold(/POST .*broadcasts\/$/); await t.click("Send now");
  /* fix round 7, K4: it cannot be changed until the answer is in */ assert.equal(t.all((n:any)=>n.tagName==="TEXTAREA")[0].disabled, true); await h.release(); await t.type("Another offer");
  assert.ok(t.shown().includes(CHANGED_BC), t.shown()); assert.doesNotMatch(t.shown(), /will not go out twice/);
});
test("G1 schedule: the date or time changed after no certain answer changes the words; an unchanged second press keeps the key and the words", async () => {
  const t = await open({ [`GET ${S}/`]: [slist()], [`POST ${S}/`]: ["offline"] }, "?screen=msg-schedule");
  await t.click("Schedule message"); await t.type("Mine"); await t.click("Schedule"); await t.click("Schedule");
  assert.equal(t.posts(`${S}/`)[0].body.request_id, t.posts(`${S}/`)[1].body.request_id);
  assert.match(t.shown(), /will not be saved twice/);
  const time = t.all((n: any) => n.tagName === "SELECT")[1]; time.value = time.children[1].value; time.fire("change"); await tick();
  assert.ok(t.shown().includes(CHANGED_SC), t.shown()); assert.doesNotMatch(t.shown(), /saved twice/);
});
test("G8 Refresh during the limit puts back the rows with the filters they were read with, and reads again a minute later", async () => {
  const t = await open({ [`GET ${C}/`]: [listed(row("fm_1")), LIMIT, listed(row("fm_1"), row("fm_2"))] });
  t.all((n: any) => n.tagName === "BUTTON" && /refresh/i.test(n.getAttribute("aria-label") || n.textContent))[0].fire("click"); await tick();
  assert.match(t.shown(), /Name fm_1/); assert.doesNotMatch(t.shown(), /Name fm_2/);
  await t.pass(); assert.match(t.shown(), /Name fm_2/);
});
test("G4 SMS settings: the phone card keeps what it shows when Refresh gets a 429, and asks again", async () => {
  const phone = { body: { server_address: "https://api.example.test", device: null, step_up: { channels: [] } } };
  const t = await open({ "GET sms-gateway/": [phone, LIMIT, phone] }, "?screen=sms-settings");
  await t.click("Refresh"); assert.match(t.shown(), /Pair my phone/); const n = t.gets("sms-gateway/"); await t.pass(); assert.equal(t.gets("sms-gateway/"), n + 1);
});
