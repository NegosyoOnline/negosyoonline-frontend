/* The combined Inbox (ClickUp z8uq9n1kk7, round 12, INBOX-BROADCAST-LIST-FIRST): Broadcast on Messenger opens on its list, and the Schedule list gets the
   numbers column. The real page scripts over a fake proxy that follows the round 12 contract; all data is made up. */
/* eslint-disable @typescript-eslint/no-explicit-any -- the made-up DOM of tests/dom.mjs has no types */
import assert from "node:assert/strict";
import { test } from "node:test";
import { messengerPlan } from "../src/lib/member-owner.ts";
import { page, tick } from "./combined-inbox-screen.mjs";

const SCRIPTS = ["owner-dash.js", "store-sms-text.js", "store-email-compose.js", "store-inbox.js", "store-sms-bulk.js", "store-sms-schedule.js", "store-sms.js", "store-email-bulk.js", "store-email-schedule.js",
  "store-email.js", "store-inbox-screens.js", "store-inbox-marketing.js", "store-inbox-messenger.js", "store-inbox-msg-kit.js", "store-inbox-broadcast.js", "store-inbox-schedule.js", "store-inbox-hub.js"];
const M = "inquiries/messenger", B = `${M}/broadcasts`, S = `${B}/scheduled`;
const LIST = `GET ${B}/`, ONE = (id: string) => `GET ${B}/${id}/`;
const DONE = "Your last broadcast is done. See how it went in the list below.";
const UNSURE = "We could not confirm that it was sent. If you press Send again, it will not go out twice.";
const LIMIT = { status: 429, body: { error: { code: "rate_limited", message: "Too many requests." } } };

const bc = (over: Record<string, unknown> = {}) => ({ id: "ibc_1", state: "sending", end_reason: "", text: "Sample offer", size: 3, sent: 1, skipped: 0, failed: 0, waiting: 2, not_sent: 0,
  created_at: "2026-01-01T02:00:00+00:00", finished_at: null, stopped_at: null, retry_at: null, problems: [] as unknown[], scheduled_at: null, waiting_for_broadcast: false, image_id: null, partly: 0, ...over });
/* a list row is the same without `problems` */
const row = (over: Record<string, unknown> = {}) => { const { problems, ...r } = bc(over); void problems; return r; };
const old = (id: string, over: Record<string, unknown> = {}) => row({ id, state: "finished", sent: 26, size: 26, waiting: 0, text: `Old ${id}`, finished_at: "2026-01-01T02:30:00+00:00", ...over });
const list = (items: unknown[] = [], over: Record<string, unknown> = {}) => ({ body: { items, next_cursor: null, active: null, messenger_image_available: true, ...over } });
const running = (over: Record<string, unknown> = {}, rest: unknown[] = []) => list([row(over), ...rest], { active: bc(over) });
const people = () => ({ body: { list_id: "list0001", count: 3, max_text: 1999, messenger_image_available: true, people: [1, 2, 3].map((i) => ({ ref: `fm_${i}`, display_name: `Person ${i}`, seconds_left: 7200 })) } });

async function open(routes: Record<string, unknown[]> = {}, screen = "msg-bulk") {
  const timers: { fn: () => void; ms: number; on: boolean }[] = [], toasts: string[] = [];
  const globals = { setTimeout: (fn: () => void, ms: number) => { timers.push({ fn, ms, on: true }); return timers.length; }, clearTimeout: (id: number) => { if (timers[id - 1]) timers[id - 1].on = false; } };
  const p = page({ scripts: SCRIPTS, search: `?screen=${screen}`, globals, routes: {
    "GET inquiries/channels/": [{ body: { sms_available: true, sms_enabled: true, messenger_available: true, messenger_broadcast_available: true } }], "GET inquiries/email/status/": [{ status: 404 }],
    "GET inquiries/conversations/": [{ body: { items: [], stored_next_cursor: null, unread_total: 0 } }], "GET inquiries/unread/": [{ body: { count: 0 } }], "GET inquiries/sms/bulk/status/": [{ status: 404 }],
    "GET sms-gateway/": [{ status: 404 }], [`GET ${M}/connection/`]: [{ body: { status: "active", page_name: "Sample Page" } }], [`GET ${B}/audience/`]: [people()], ...routes } });
  p.window.NOToast = (a: string, b: string) => toasts.push(a + "|" + b);
  p.window.NOStoreInboxHub.show(""); await tick();
  const all = (f: (n: any) => boolean): any[] => p.byId("ib-root").all(f);
  const shown = () => p.byId("ib-root").textContent as string;
  const cls = (c: string) => all((n) => n.classList.contains(c));
  const find = (label: string) => all((n) => n.tagName === "BUTTON" && !n.hidden && (n.getAttribute("aria-label") || n.textContent) === label)[0];
  const click = async (label: string) => { const b = find(label); assert.ok(b, `button ${label} in: ${shown()}`); assert.ok(!b.disabled, `${label} is off`); b.fire("click"); await tick(); };
  const type = async (v: string) => { const t = all((n) => n.tagName === "TEXTAREA")[0]; t.value = v; t.fire("input"); await tick(); };
  const text = () => all((n) => n.tagName === "TEXTAREA")[0]?.value as string | undefined;
  const send = async () => { await click("Preview"); await click("Send now"); };
  const wait = async () => { for (const t of timers.splice(0)) if (t.on && t.ms >= 3000) t.fn(); await tick(); };
  const nav = async (s: string) => { p.window.NOInboxScreens.open(s); await tick(); };
  const gets = (rest: string) => p.calls.filter((c: any) => c.method === "GET" && c.rest.split("?")[0] === rest);
  const posts = (rest: string) => p.calls.filter((c: any) => c.method !== "GET" && c.rest === rest);
  const rows = () => all((n) => n.tagName === "TR" && n.classList.contains("ib-bk-tr"));
  const card = () => cls("ib-bk-run")[0];
  /* every answer to a matching call is kept back until release() */
  const hold = (re: RegExp) => {
    const real = p.window.NOOwner.call, go: (() => Promise<void>)[] = []; let on = true;
    p.window.NOOwner.call = (m: string, u: string, b: unknown) => { const a = real(m, u, b); return on && re.test(m + " " + u) ? new Promise((d) => go.push(async () => { d(await a); await tick(); })) : a; };
    return { stop: () => { on = false; }, release: async () => { on = false; for (const g of go.splice(0)) await g(); } };
  };
  return { p, timers, toasts, all, shown, cls, find, click, type, text, send, wait, nav, gets, posts, rows, card, hold };
}
const cells = (tr: any) => tr.all((n: any) => n.tagName === "TD").map((n: any) => n.textContent);

/* ---- the contract through the storefront's proxy ---- */
test("the list is GET broadcasts/, planned as the owner's broadcasts/list with the scheduled list's cursor and limit rules", () => {
  const plan = (q: Record<string, string>) => messengerPlan("GET", B.split("/"), q, undefined);
  assert.equal(plan({})?.path, `${B}/list`);
  assert.equal(plan({})?.combined, true);
  assert.deepEqual(plan({})?.payload, {});
  assert.deepEqual(plan({ cursor: "c".repeat(120), limit: "30" })?.payload, { cursor: "c".repeat(120), limit: 30 });
  assert.deepEqual(plan({ limit: "x" })?.payload, {});
  for (const [m, p] of [["GET", `${B}/list`], ["POST", `${B}/list/stop`], ["PATCH", `${B}/list`]]) assert.equal(messengerPlan(m, p.split("/"), {}, {}), null, `${m} ${p}`);
});

/* ---- L1 ---- */
test("L1 the screen opens on the list and reads no audience", async () => {
  const t = await open({ [LIST]: [list([old("a")])] });
  assert.match(t.shown(), /Broadcasts on Messenger/);
  assert.ok(t.find("New broadcast"));
  assert.equal(t.text(), undefined);
  assert.equal(t.gets(`${B}/audience/`).length, 0);
  assert.equal(t.gets(`${B}/latest/`).length, 0);
});

test("L1 it opens on the list with unsent text kept, while one is running, and with the Page not connected", async () => {
  const kept = await open({ [LIST]: [list(), running()], [`POST ${B}/`]: [{ status: 409, body: { error: { code: "broadcast_running", message: "Running." } } }], [`GET ${S}/`]: [{ body: { items: [] } }] });
  await kept.click("New broadcast"); await kept.type("Kept"); await kept.send();
  await kept.nav("msg-schedule"); await kept.nav("msg-bulk");
  assert.equal(kept.text(), undefined);
  assert.ok(kept.card());
  const off = await open({ [LIST]: [list([old("a")])], [`GET ${B}/audience/`]: [{ status: 409, body: { error: { code: "page_not_connected", message: "Connect your Facebook Page first." } } }] });
  assert.equal(off.rows().length, 1);
  await off.click("New broadcast");
  assert.match(off.shown(), /Connect your Facebook Page first\./);
  await off.click("Back to list");
  assert.equal(off.rows().length, 1);
});

/* ---- L2 ---- */
test("L2 the columns, a row, and the empty list", async () => {
  const empty = await open({ [LIST]: [list()] });
  assert.match(empty.shown(), /No broadcasts yet\./);
  const t = await open({ [LIST]: [list([
    old("a", { sent: 20, skipped: 4, failed: 2, image_id: "img_1", scheduled_at: "2026-01-03T04:00:00+00:00" }),
    old("b", { state: "stopped", size: 1, sent: 0, not_sent: 1, text: "", image_id: "img_2" }),
    old("c", { state: "ended", size: 0, sent: 0, end_reason: "missed", scheduled_at: "2026-01-02T02:00:00+00:00" }),
  ])] });
  assert.deepEqual(t.all((n) => n.tagName === "TH").map((n) => n.textContent), ["Date", "Audience", "Sent / Skipped / Failed", "Status", "Message", "Details"]);
  const [a, b, c] = t.rows();
  assert.deepEqual(cells(a).slice(1), ["26 people", "20 / 4 / 2", "Finished", "Old a", "View"]);
  assert.match(cells(a)[0], /Jan 3, 2026.*12:00/, "scheduled_at first");
  assert.match(cells(b)[0], /Jan 1, 2026.*10:00/, "else created_at");
  assert.deepEqual(cells(b).slice(1), ["1 person", "0 / 0 / 0", "Stopped", "Picture", "View"]);
  assert.ok(b.all((n: any) => n.classList.contains("ib-bk-chip"))[0].classList.contains("is-stopped"));
  assert.deepEqual(cells(c).slice(1, 4), ["0 people", "-None", "Not sentNot sent. The scheduled time was missed."]);
  assert.deepEqual(a.all((n: any) => n.tagName === "IMG").map((n: any) => n.getAttribute("src")), ["/dashboard/store/api/inquiries/messenger/images/img_1"]);
});

test("L2 Show more adds the next page under, a row seen twice keeps the newest copy, and a refusal keeps the rows", async () => {
  const t = await open({ [LIST]: [list([old("a"), old("b")], { next_cursor: "cur+1" }), LIMIT, list([old("b", { sent: 25 }), old("c")])] });
  await t.click("Show more");
  assert.equal(t.rows().length, 2);
  assert.match(t.toasts.join(), /Too many requests\./);
  await t.click("Show more");
  assert.deepEqual(t.rows().map((r) => cells(r)[4]), ["Old a", "Old b", "Old c"]);
  assert.equal(cells(t.rows()[1])[2], "25 / 0 / 0");
  assert.match(t.gets(`${B}/`)[1].rest, /\?cursor=cur%2B1$/);
  assert.equal(t.find("Show more"), undefined);
});

test("L2 a first load that is closed, fails or is limited says so; the limited one asks again", async () => {
  assert.match((await open({ [LIST]: [{ status: 404 }] })).shown(), /not open for this store/);
  const down = await open({ [LIST]: ["offline" as any, list()] });
  await down.click("Try again");
  assert.match(down.shown(), /No broadcasts yet\./);
  const slow = await open({ [LIST]: [LIMIT, list()] });
  assert.match(slow.shown(), /Too many requests\./);
  await slow.wait();
  assert.match(slow.shown(), /No broadcasts yet\./);
});

/* ---- L3 ---- */
test("L3 View opens the details under the row, one at a time, and Hide closes them", async () => {
  const full = bc({ id: "a", state: "finished", sent: 1, failed: 2, size: 3, waiting: 0, partly: 1, text: "Old a", finished_at: "2026-01-01T02:30:00+00:00", problems: [{ ref: "fm_2", display_name: "Person 2", state: "failed", reason: "text_not_sent" }] });
  const t = await open({ [LIST]: [list([old("a"), old("b")])], [ONE("a")]: [{ body: full }], [ONE("b")]: [{ body: bc({ id: "b", state: "ended", end_reason: "page_disconnected", sent: 0, waiting: 0, not_sent: 3 }) }] });
  assert.equal(t.gets(`${B}/a/`).length, 0);
  await t.click("View");
  assert.equal(t.cls("ib-bk-dr").length, 1);
  for (const words of ["Finished", "Sent1", "Skipped0", "Failed2", "Not sent0", "1 person got the picture but may not have the message.", "Skipped and failed", "Person 2", "Picture sent. Message not sent.", "Message"]) {
    assert.ok(t.cls("ib-bk-dr")[0].textContent.includes(words), words);
  }
  assert.ok(t.find("Hide"));
  await t.click("View");
  assert.equal(t.cls("ib-bk-dr").length, 1, "one at a time");
  assert.match(t.cls("ib-bk-dr")[0].textContent, /Your Facebook Page was disconnected\. 3 people did not get it\./);
  await t.click("Reconnect Page");
  assert.equal(t.p.window.NOInboxScreens.current(), "messenger-settings");
  await t.nav("msg-bulk");
  await t.click("View"); await t.click("Hide");
  assert.equal(t.cls("ib-bk-dr").length, 0);
});

test("L3 a refused or lost read of the details says so under the row and can be tried again; a late one after Hide is dropped", async () => {
  const t = await open({ [LIST]: [list([old("a")])], [ONE("a")]: [LIMIT, { body: bc({ id: "a", state: "finished", sent: 3, waiting: 0 }) }] });
  await t.click("View");
  assert.match(t.shown(), /Too many requests\./);
  assert.equal(t.rows().length, 1);
  await t.wait();
  assert.match(t.shown(), /Sent3/);
  const late = await open({ [LIST]: [list([old("a")])], [ONE("a")]: [{ body: bc({ id: "a", state: "finished", sent: 3, waiting: 0 }) }] });
  const h = late.hold(/GET .*\/a\/$/);
  await late.click("View"); await late.click("Hide"); await h.release();
  assert.equal(late.cls("ib-bk-dr").length, 0);
});

/* ---- L4 ---- */
test("L4 the running one is a card above the list, not a row; New broadcast is hidden; when it ends the card goes and the list is read again", async () => {
  const t = await open({ [LIST]: [running({}, [old("a")]), list([old("ibc_1", { sent: 3, size: 3 }), old("a")])], [ONE("ibc_1")]: [{ body: bc({ sent: 2, waiting: 1 }) }, { body: bc({ state: "finished", sent: 3, waiting: 0 }) }] });
  assert.match(t.card().textContent, /1 of 3 done.*Sent1Skipped0Failed0Waiting2.*You can leave this page\. Sending continues\.Stop sending/);
  assert.equal(t.rows().length, 1);
  assert.equal(t.find("New broadcast"), undefined);
  await t.wait();
  assert.match(t.card().textContent, /2 of 3 done/);
  await t.wait();
  assert.equal(t.card(), undefined);
  assert.equal(t.rows().length, 2);
  assert.ok(t.shown().includes(DONE));
  assert.ok(t.find("New broadcast"));
  assert.equal(t.gets(`${B}/`).length, 2);
  await t.wait();
  assert.equal(t.gets(`${B}/ibc_1/`).length, 2, "not asked about again");
});

test("L4 after Stop, one still on its way keeps being read until it is settled, and the row follows", async () => {
  const stopped = { state: "stopped", sent: 1, not_sent: 2, stopped_at: "2026-01-01T02:05:00+00:00" };
  const t = await open({ [LIST]: [running(), list([row({ ...stopped, waiting: 1 })])], [`POST ${B}/ibc_1/stop/`]: [{ body: bc({ ...stopped, waiting: 1 }) }], [ONE("ibc_1")]: [{ body: bc({ ...stopped, sent: 2, waiting: 0 }) }] });
  await t.click("Stop sending");
  assert.equal(t.card(), undefined);
  assert.equal(cells(t.rows()[0])[3], "Stopped");
  assert.ok(t.shown().includes(DONE));
  assert.ok(t.find("New broadcast"));
  await t.wait();
  assert.equal(cells(t.rows()[0])[2], "2 / 0 / 0");
  await t.wait();
  assert.equal(t.gets(`${B}/ibc_1/`).length, 1);
  await t.click("View");
  assert.match(t.cls("ib-bk-dr")[0].textContent, /You stopped this broadcast\. 2 people did not get it\./);
});

test("L4 one stopped and still on its way when the list is opened is read until settled", async () => {
  const t = await open({ [LIST]: [list([row({ state: "stopped", waiting: 1, not_sent: 2 })])], [ONE("ibc_1")]: [{ body: bc({ state: "stopped", sent: 2, waiting: 0, not_sent: 2 }) }] });
  await t.wait();
  assert.equal(cells(t.rows()[0])[2], "2 / 0 / 0");
  assert.equal(t.card(), undefined);
});

test("L4 a list read asked before Stop is answered is dropped", async () => {
  const stopped = { state: "stopped", waiting: 0, not_sent: 2 };
  const t = await open({ [LIST]: [running({}, []), list([row()], { active: bc() }), list([row(stopped)])], [`POST ${B}/ibc_1/stop/`]: [{ body: bc(stopped) }], [`GET ${S}/`]: [{ body: { items: [] } }] });
  const h = t.hold(/GET .*broadcasts\/$/);
  await t.nav("msg-schedule"); await t.nav("msg-bulk"); h.stop();
  await h.release();
  await t.click("Stop sending");
  assert.equal(t.card(), undefined);
  const u = await open({ [LIST]: [list([row()], { active: bc(), next_cursor: "c" }), list([row()], { active: bc() }), list([row(stopped)])], [`POST ${B}/ibc_1/stop/`]: [{ body: bc(stopped) }] });
  const g = u.hold(/cursor/);
  await u.click("Show more"); await u.click("Stop sending"); await g.release();
  assert.equal(u.card(), undefined);
  assert.equal(cells(u.rows()[0])[3], "Stopped");
});

test("L4 a 429 on the progress keeps the card with the server's words, and asks more slowly", async () => {
  const t = await open({ [LIST]: [running()], [ONE("ibc_1")]: [LIMIT, { body: bc({ sent: 2, waiting: 1 }) }] });
  await t.wait();
  assert.match(t.card().textContent, /1 of 3 done/);
  assert.match(t.toasts.join(), /Too many requests\./);
  assert.ok(t.timers.some((x) => x.on && x.ms === 60000));
});

/* ---- L5 ---- */
test("L5 an accepted send goes to the list with the progress card, and New broadcast starts empty afterwards", async () => {
  const t = await open({ [LIST]: [list(), list([old("ibc_1", { sent: 3, size: 3 })])], [`POST ${B}/`]: [{ status: 201, body: bc({ state: "waiting", sent: 0, waiting: 3 }) }], [ONE("ibc_1")]: [{ body: bc({ state: "finished", sent: 3, waiting: 0 }) }] });
  await t.click("New broadcast");
  const box = t.all((n) => n.getAttribute("type") === "checkbox")[1]; box.checked = false; box.fire("change"); await tick();
  await t.type("Sample offer"); await t.send();
  assert.ok(t.card());
  assert.equal(t.text(), undefined);
  await t.wait();
  await t.click("New broadcast");
  assert.equal(t.text(), "");
  assert.match(t.shown(), /3 of 3 people selected/);
});

test("L5 Back to list keeps the text, picture, ticks, request_id and doubt, and reads the list again", async () => {
  const t = await open({ [LIST]: [list()], [`POST ${B}/`]: ["offline" as any] });
  await t.click("New broadcast");
  const box = t.all((n) => n.getAttribute("type") === "checkbox")[1]; box.checked = false; box.fire("change"); await tick();
  await t.type("Sample offer"); await t.send();
  assert.ok(t.shown().includes(UNSURE));
  await t.click("Back to list");
  assert.equal(t.gets(`${B}/`).length, 2);
  await t.click("New broadcast");
  assert.equal(t.text(), "Sample offer");
  assert.match(t.shown(), /2 of 3 people selected/);
  assert.ok(t.shown().includes(UNSURE));
  await t.send();
  const [one, two] = t.posts(`${B}/`).map((c: any) => c.body.request_id);
  assert.equal(one, two);
  await t.click("Back to list"); await t.click("New broadcast"); await t.type("Changed");
  assert.match(t.shown(), /We could not confirm that the first one was sent/);
  await t.send();
  assert.notEqual(t.posts(`${B}/`)[2].body.request_id, one);
});

test("L5 Back to list is off while a send is on its way; a late audience after Back changes nothing", async () => {
  const t = await open({ [LIST]: [list()], [`POST ${B}/`]: ["offline" as any] });
  await t.click("New broadcast"); await t.type("Sample offer");
  const h = t.hold(/POST .*broadcasts\/$/);
  await t.send();
  assert.equal(t.find("Back to list").disabled, true);
  await h.release();
  assert.equal(t.find("Back to list").disabled, false);
  const u = await open({ [LIST]: [list([old("a")])] });
  const a = u.hold(/GET .*audience/);
  await u.click("New broadcast"); await u.click("Back to list"); await a.release();
  assert.equal(u.text(), undefined);
  assert.equal(u.rows().length, 1);
});

/* ---- L6 ---- */
test("L6 a send answered after the screen was left shows on the newly opened list", async () => {
  const t = await open({ [LIST]: [list(), list(), running()], [`POST ${B}/`]: [{ status: 201, body: bc() }], [`GET ${S}/`]: [{ body: { items: [] } }] });
  await t.click("New broadcast"); await t.type("Sample offer");
  const h = t.hold(/POST .*broadcasts\/$/);
  await t.send();
  await t.nav("msg-schedule"); await t.nav("msg-bulk");
  await h.release();
  assert.ok(t.card());
});

test("L6 broadcast_running: the reason shows with the running one, and the unsent text is under New broadcast later", async () => {
  const words = "A broadcast is still sending. Wait for it or stop it.";
  const t = await open({ [LIST]: [list(), running(), list([old("ibc_1")])], [`POST ${B}/`]: [{ status: 409, body: { error: { code: "broadcast_running", message: words } } }], [ONE("ibc_1")]: [{ body: bc({ state: "finished", sent: 3, waiting: 0 }) }] });
  await t.click("New broadcast"); await t.type("Sample offer"); await t.send();
  assert.ok(t.shown().includes(words));
  assert.ok(t.card());
  await t.wait();
  assert.ok(!t.shown().includes(words));
  await t.click("New broadcast");
  assert.equal(t.text(), "Sample offer");
  assert.ok(!t.shown().includes(words));
});

/* ---- S1, S2 ---- */
test("S1/S2 the Schedule list has the numbers in their own column and the status text no longer repeats them", async () => {
  const sc = (id: string, over: Record<string, unknown>) => row({ id, state: "scheduled", text: id, size: 4, sent: 0, waiting: 0, scheduled_at: "2027-03-05T01:00:00+00:00", ...over });
  const items = [sc("s", {}), sc("c", { state: "cancelled" }), sc("g", { state: "sending", sent: 2, skipped: 1, waiting: 1 }), sc("f", { state: "finished", sent: 3, failed: 1 }),
    sc("p", { state: "stopped", sent: 2, not_sent: 2 }), sc("n", { state: "ended", end_reason: "missed" }), sc("x", { state: "ended", end_reason: "stalled", sent: 2, not_sent: 2 })];
  const t = await open({ [`GET ${S}/`]: [{ body: { items, next_cursor: null, max_text: 1999, messenger_image_available: true } }] }, "msg-schedule");
  assert.deepEqual(t.all((n) => n.tagName === "TH").map((n) => n.textContent), ["Date and time", "Audience", "Sent / Skipped / Failed", "Message", "Status", "Actions"]);
  const of = (id: string) => cells(t.all((n) => n.getAttribute("data-sc") === id)[0]);
  assert.deepEqual(["s", "c", "g", "f", "p", "n", "x"].map((id) => of(id)[2]), ["-None yet", "-None", "2 / 1 / 0", "3 / 0 / 1", "2 / 0 / 0", "-None", "2 / 0 / 0"]);
  const dash = t.all((n) => n.getAttribute("data-sc") === "s")[0].all((n: any) => n.tagName === "TD")[2];
  assert.equal(dash.all((n: any) => n.getAttribute("aria-hidden") === "true")[0].textContent, "-");
  assert.equal(dash.all((n: any) => n.classList.contains("bl-sr"))[0].textContent, "None yet");
  assert.deepEqual(["s", "c", "g", "f", "p", "n", "x"].map((id) => of(id)[4]), ["Scheduled", "Cancelled", "Sending", "Sent", "StoppedYou stopped it part-way.", "Not sentNot sent. The scheduled time was missed.", "SentNothing could be sent for 30 minutes."]);
});

test("a message stopped part-way says Stopped in the Broadcast list and its details", async () => {
  const t = await open({ [LIST]: [list([old("a", { state: "stopped", sent: 2, not_sent: 24 })])], [ONE("a")]: [{ body: bc({ id: "a", state: "stopped", sent: 2, waiting: 0, not_sent: 24 }) }] });
  assert.equal(cells(t.rows()[0])[3], "Stopped");
  await t.click("View");
  assert.match(t.cls("ib-bk-dr")[0].textContent, /You stopped this broadcast\./);
});

/* ---- round 12c, C1: opening a form puts the focus on its title, so the message box is not scrolled past ---- */
const focused = (t: any) => t.p.document.activeElement;
function isTitle(t: any, words: string) {
  const h = focused(t);
  assert.equal(h.tagName, "H2");
  assert.equal(h.textContent, words);
  assert.equal(h.getAttribute("tabindex"), "-1");
  assert.ok(t.all((n: any) => n === h).length, "it is the title on the screen now");
}

test("C1 New broadcast puts the focus on the form's title and brings it into view, also after the people are read", async () => {
  const t = await open({ [LIST]: [list()] });
  const h = t.hold(/GET .*audience/);
  await t.click("New broadcast");
  isTitle(t, "Broadcast on Messenger");
  assert.equal(JSON.stringify((t.p.document as any).scrolled.map((x: any) => x.o)), '[{"block":"nearest"}]');
  await h.release();
  assert.ok(t.all((n: any) => n.tagName === "TEXTAREA").length);
  isTitle(t, "Broadcast on Messenger");
  assert.equal((t.p.document as any).scrolled.length, 1, "a redraw does not move the page again");
});

test("C1 Schedule message and Edit put the focus on the form's title", async () => {
  const items = [row({ id: "s", state: "scheduled", sent: 0, waiting: 0, scheduled_at: "2027-03-05T01:00:00+00:00" })];
  const t = await open({ [`GET ${S}/`]: [{ body: { items, next_cursor: null, max_text: 1999, messenger_image_available: true } }] }, "msg-schedule");
  await t.click("Schedule message");
  isTitle(t, "Schedule a message: write it and choose when");
  await t.click("Back to list");
  await t.click("Edit");
  isTitle(t, "Edit scheduled message");
  assert.equal((t.p.document as any).scrolled.length, 2);
});

/* ---- round 12c, C2: a scheduled message that never started reads the same on both screens ---- */
const REASONS: Record<string, string> = {
  empty_audience: "Nobody's 24-hour window was open at that time.", page_disconnected: "Your Facebook Page was not connected.", page_invalid: "Your Facebook Page was not connected.",
  page_changed: "Your Facebook Page was changed after you scheduled this.", missed: "The scheduled time was missed.", broadcast_running: "Another broadcast was still sending.",
  site_held: "This store was on hold.", billing_only: "This store was on hold.", switched_off: "Messenger Broadcast was not available at that time.",
  not_configured: "Messenger Broadcast was not available at that time.", stalled: "Nothing could be sent for 30 minutes.", meta_blocked: "Facebook paused sending from your Page.",
  no_permission: "Facebook did not allow sending from your Page.", picture_switched_off: "Sending pictures is turned off.", picture_refused: "Facebook did not accept the picture.",
  picture_missing: "We could not open the picture.", something_new: "Sending ended early."
};
const AT = "2026-01-02T02:00:00+00:00";
const over = (id: string, o: Record<string, unknown> = {}) => row({ id, state: "ended", sent: 0, waiting: 0, size: 0, end_reason: "missed", scheduled_at: AT, text: id, ...o });
const sched = (items: unknown[]) => open({ [`GET ${S}/`]: [{ body: { items, next_cursor: null, max_text: 1999, messenger_image_available: true } }] }, "msg-schedule");
const whys = (n: any) => n.all((x: any) => x.classList.contains("ib-sc-why")).map((x: any) => x.textContent).filter((w: string) => w !== "Open Messenger settings");

test("C2 every end reason: Not sent with the same line on the Broadcast list and the Schedule list", async () => {
  const items = Object.keys(REASONS).map((r) => over(r, { end_reason: r }));
  const b = await open({ [LIST]: [list(items)] }), s = await sched(items);
  Object.keys(REASONS).forEach((r, i) => {
    const words = `Not sent. ${REASONS[r]}`, br = b.rows()[i], sr = s.all((n: any) => n.getAttribute("data-sc") === r)[0];
    const chip = br.all((n: any) => n.classList.contains("ib-bk-chip"))[0];
    assert.equal(chip.textContent, "Not sent", r);
    assert.ok(br.classList.contains("cb-why"), "on a phone its chip gets a line of its own");
    assert.ok(chip.classList.contains("is-ended"));
    assert.deepEqual(whys(br), [words], r);
    assert.deepEqual(whys(sr), [words], r);
    assert.equal(cells(br)[2], "-None", r);
    assert.equal(cells(sr)[2], "-None", r);
  });
});

test("C2 never started with nobody: the details say the line, with no boxes of zeros and no count", async () => {
  const t = await open({ [LIST]: [list([over("a")])], [ONE("a")]: [{ body: { ...over("a"), problems: [] } }] });
  await t.click("View");
  const d = t.cls("ib-bk-dr")[0];
  assert.equal(t.cls("ib-bk-prog")[0].textContent, "Not sent. The scheduled time was missed.");
  assert.equal(t.cls("cb-nums").length, 0);
  assert.doesNotMatch(d.textContent, /did not get it/);
  assert.match(d.textContent, /Message/);
});

test("C2 never started with people: the count and the boxes stay; all skipped shows its numbers on both screens", async () => {
  const items = [over("k", { size: 3, skipped: 3, end_reason: "empty_audience" }), over("n", { size: 2, not_sent: 2, end_reason: "page_invalid" })];
  const t = await open({ [LIST]: [list(items)], [ONE("k")]: [{ body: { ...items[0], problems: [] } }], [ONE("n")]: [{ body: { ...items[1], problems: [] } }] });
  assert.deepEqual(t.rows().map((r) => cells(r)[2]), ["0 / 3 / 0", "-None"]);
  const s = await sched(items);
  assert.deepEqual(["k", "n"].map((id) => cells(s.all((n: any) => n.getAttribute("data-sc") === id)[0])[2]), ["0 / 3 / 0", "-None"]);
  await t.click("View");
  assert.equal(t.cls("ib-bk-prog")[0].textContent, "Not sent. Nobody's 24-hour window was open at that time. 3 people did not get it.");
  assert.equal(t.cls("cb-nums")[0].textContent, "Sent0Skipped3Failed0Not sent0");
  await t.click("Hide");
  await t.nav("msg-bulk");
  t.rows()[1].all((n: any) => n.tagName === "BUTTON")[0].fire("click"); await tick();
  assert.equal(t.cls("ib-bk-prog")[0].textContent, "Not sent. Your Facebook Page was not connected. 2 people did not get it.");
  assert.equal(t.cls("cb-nums")[0].textContent, "Sent0Skipped0Failed0Not sent2");
  assert.ok(t.find("Reconnect Page"));
});

test("C2 one that ended early after sending, and one that was not scheduled, stay Ended with their numbers and words", async () => {
  const items = [over("e", { size: 3, sent: 2, not_sent: 1, end_reason: "page_disconnected" }), over("p", { size: 3, not_sent: 3, end_reason: "stalled", scheduled_at: null })];
  const t = await open({ [LIST]: [list(items)], [ONE("e")]: [{ body: { ...items[0], problems: [] } }] });
  assert.deepEqual(t.rows().map((r) => cells(r).slice(2, 4)), [["2 / 0 / 0", "Ended"], ["0 / 0 / 0", "Ended"]]);
  await t.click("View");
  assert.equal(t.cls("ib-bk-prog")[0].textContent, "Your Facebook Page was disconnected. 1 person did not get it.");
});

/* ---- round 12d: the findings of the independent read ---- */
const CHANGED = "We could not confirm that the first one was sent. If you send this changed one, some people may get both.";
const BUSY = { status: 500 };
const more = (items: unknown[], cursor: string | null, over: Record<string, unknown> = {}) => list(items, { next_cursor: cursor, ...over });
const ids = (t: any) => t.rows().map((r: any) => cells(r)[4]);
/* New broadcast, one send that gets no certain answer, Back to list */
async function lostSend(reads: unknown[], edit = false, routes: Record<string, unknown[]> = {}) {
  const t = await open({ [LIST]: [list(), ...reads], [`POST ${B}/`]: ["offline"], ...routes });
  await t.click("New broadcast");
  await t.type("Hello");
  await t.send();
  assert.match(t.shown(), /We could not confirm that it was sent/);
  if (edit) await t.type("Hello again");
  await t.click("Back to list");
  return t;
}

for (const [name, fail] of [["500", BUSY], ["no network", "offline"], ["429", LIMIT]] as const)
  test(`D1 after a send with no certain answer, Back to list is not silent when the list read fails (${name}); the line goes with the next good read`, async () => {
    const t = await lostSend([fail, fail, list([old("a")])]);
    assert.ok(t.shown().includes(UNSURE), t.shown());
    await t.wait();
    assert.ok(t.shown().includes(UNSURE), "still not read");
    await t.wait();
    assert.ok(!t.shown().includes(UNSURE), t.shown());
    assert.match(t.shown(), /Old a/);
  });

test("D1 also when the hourly limit was already announced", async () => {
  const over = { state: "stopped", sent: 1, waiting: 1, not_sent: 1 };
  const t = await open({ [LIST]: [list([row(over)]), LIMIT], [ONE("ibc_1")]: [LIMIT], [`POST ${B}/`]: ["offline"] });
  await t.wait();
  assert.equal(t.toasts.length, 1);
  await t.click("New broadcast");
  await t.type("Hello");
  await t.send();
  await t.click("Back to list");
  assert.equal(t.toasts.length, 1, "no second toast");
  assert.ok(t.shown().includes(UNSURE), t.shown());
});

test("D1 a changed message after it gets the CHANGED words, and a read asked before the answer does not take the line away", async () => {
  const changed = await lostSend([BUSY], true);
  assert.ok(changed.shown().includes(CHANGED), changed.shown());
  assert.ok(!changed.shown().includes(UNSURE));
  const t = await open({ [LIST]: [list(), list(), BUSY], [`POST ${B}/`]: ["offline"] });
  await t.click("New broadcast");
  const h = t.hold(/GET .*broadcasts\/$/);
  await t.click("Back to list");
  h.stop();
  await t.click("New broadcast");
  await t.type("Hello");
  await t.send();
  await h.release(); /* asked before the send */
  await t.click("Back to list");
  assert.ok(t.shown().includes(UNSURE), t.shown());
});

test("D2 a picture that did not load is not asked for again on a later redraw, in the list and in the details", async () => {
  const pic = { image_id: "img_1", text: "Sale" };
  const t = await open({ [LIST]: [list([old("a", pic)])], [ONE("a")]: [{ body: bc({ id: "a", state: "finished", waiting: 0, ...pic }) }] });
  const imgs = () => t.all((n: any) => n.tagName === "IMG");
  await t.click("View");
  assert.equal(imgs().length, 2);
  imgs()[1].fire("error"); /* the one in the details */
  await t.click("Hide");
  assert.equal(imgs().length, 0);
  await t.click("View");
  assert.equal(imgs().length, 0);
  assert.match(t.shown(), /Sale/);
  const u = await open({ [LIST]: [list([old("a", pic)])] });
  u.all((n: any) => n.tagName === "IMG")[0].fire("error");
  await u.click("New broadcast");
  await u.click("Back to list");
  assert.equal(u.all((n: any) => n.tagName === "IMG").length, 0);
});

test("D3 a late list 404 does not take the form or its text away; the closed words show on the way back", async () => {
  const t = await open({ [LIST]: [list(), { status: 404 }], [`POST ${B}/`]: ["offline"] });
  await t.click("New broadcast");
  const h = t.hold(/GET .*broadcasts\/$/);
  await t.click("Back to list");
  h.stop();
  await t.click("New broadcast");
  await t.type("Hello");
  const s = t.hold(/POST/);
  await t.send();
  await h.release();
  assert.equal(t.text(), "Hello", t.shown());
  await s.release();
  assert.equal(t.text(), "Hello", t.shown());
  assert.ok(t.shown().includes(UNSURE), t.shown());
  await t.click("Back to list");
  assert.equal(t.text(), undefined);
  assert.equal(t.find("New broadcast"), undefined);
  assert.match(t.shown(), /It is not open for this store right now/);
  assert.ok(t.shown().includes(UNSURE), "not silent there either");
});

for (const state of ["ended", "finished", "stopped"])
  test(`D4 one that is over (${state}) with a message still on its way is read until it is settled`, async () => {
    const over = { state, end_reason: state === "ended" ? "stalled" : "", sent: 1, waiting: 1, not_sent: 1 };
    const t = await open({ [LIST]: [list([row(over)])], [ONE("ibc_1")]: [{ body: bc({ ...over, sent: 2, waiting: 0 }) }] });
    await t.wait();
    assert.match(cells(t.rows()[0])[2], /^2 /);
    await t.wait();
    assert.equal(t.gets(`${B}/ibc_1/`).length, 1);
  });

test("D5 the details read gives the row the same numbers and state", async () => {
  const t = await open({ [LIST]: [list([old("a", { state: "ended", sent: 0, size: 3, end_reason: "stalled", not_sent: 3 })])], [ONE("a")]: [{ body: bc({ id: "a", state: "stopped", sent: 1, waiting: 0, not_sent: 2 }) }] });
  await t.click("View");
  assert.match(cells(t.rows()[0])[2], /^1 /);
  assert.equal(cells(t.rows()[0])[3], "Stopped");
});

test("D5 a list read brings newer numbers: the open details follow, and an older details answer does not take them back", async () => {
  const r = (sent: number) => ({ state: "finished", sent, size: 3, waiting: 0 });
  const t = await open({ [LIST]: [running({}, [old("a", r(1))]), list([row({ state: "finished", sent: 3, waiting: 0 }), old("a", r(2))])],
    [ONE("ibc_1")]: [{ body: bc({ state: "finished", sent: 3, waiting: 0 }) }], [ONE("a")]: [{ body: bc({ id: "a", text: "Old a", ...r(1) }) }, { body: bc({ id: "a", text: "Old a", ...r(2) }) }] });
  const h = t.hold(/GET .*broadcasts\/a\/$/);
  await t.click("View");
  h.stop();
  await t.wait(); /* the running one ends and the list is read */
  await h.release();
  const at = ids(t).indexOf("Old a");
  assert.ok(at >= 0, t.shown());
  assert.match(cells(t.rows()[at])[2], /^2 /);
  assert.match(t.cls("cb-det")[0].textContent, /Sent2/);
});

for (const how of ["ends", "is stopped"])
  test(`D6 the running one ${how}: rows from Show more and the open details stay, no row twice, and Show more goes on`, async () => {
    const done = how === "ends" ? { state: "finished", sent: 3, waiting: 0 } : { state: "stopped", waiting: 0, not_sent: 2 };
    const t = await open({ [LIST]: [more([row(), old("a")], "c1", { active: bc() }), more([old("b")], "c2"), more([row(done), old("a")], "c1x"), more([old("c")], null)],
      [ONE("ibc_1")]: [{ body: bc(done) }], [ONE("b")]: [{ body: bc({ id: "b", state: "finished", sent: 26, size: 26, waiting: 0, text: "Old b" }) }], [`POST ${B}/ibc_1/stop/`]: [{ body: bc(done) }] });
    await t.click("Show more");
    t.rows()[1].all((n: any) => n.tagName === "BUTTON")[0].fire("click");
    await tick();
    if (how === "ends") await t.wait(); else await t.click("Stop sending");
    assert.deepEqual(ids(t), ["Sample offer", "Old a", "Old b"]);
    assert.equal(t.cls("cb-det").length, 1);
    await t.click("Show more");
    assert.match(t.p.calls.filter((c: any) => c.rest.includes("cursor=")).at(-1).rest, /cursor=c2$/);
    assert.deepEqual(ids(t), ["Sample offer", "Old a", "Old b", "Old c"]);
  });

test("D6 when the new first page does not meet the rows loaded, they are dropped and Show more goes on from that page", async () => {
  const t = await open({ [LIST]: [more([old("a")], "c1", { active: bc() }), more([old("b")], "c2"), more([old("x"), old("y")], "n1"), more([old("z")], null)], [ONE("ibc_1")]: [{ body: bc({ state: "finished", waiting: 0 }) }] });
  await t.click("Show more");
  await t.wait();
  assert.deepEqual(ids(t), ["Old x", "Old y"]);
  await t.click("Show more");
  assert.match(t.p.calls.at(-1).rest, /cursor=n1$/);
});

test("D7 the focus stays on Show more, then goes to the first new row's View, and more is announced", async () => {
  const t = await open({ [LIST]: [more([old("a")], "c1"), more([old("b")], "c2"), more([old("c"), old("d")], null)] });
  const press = async () => {
    const h = t.hold(/cursor=/);
    t.find("Show more").focus();
    await t.click("Show more");
    t.p.document.activeElement = null; /* a browser takes the focus from a disabled button */
    await h.release();
  };
  await press();
  assert.equal(focused(t), t.find("Show more"));
  assert.equal(t.p.byId("ib-live").textContent, "More broadcasts loaded.");
  await press();
  assert.equal(t.find("Show more"), undefined);
  assert.equal(focused(t), t.rows()[2].all((n: any) => n.tagName === "BUTTON")[0]);
});

test("D8 at most one retry waits for the open details", async () => {
  const t = await open({ [LIST]: [list([old("a")])], [ONE("a")]: [LIMIT] });
  const waiting = () => t.timers.filter((x) => x.on && x.ms === 60000).length;
  await t.click("View");
  for (let i = 0; i < 3; i++) await t.click("Try again");
  assert.equal(waiting(), 1);
  await t.click("Hide");
  assert.equal(waiting(), 0);
});

test("D9 a list read asked before the send does not take away the card of the one just started", async () => {
  const t = await open({ [LIST]: [list()], [`POST ${B}/`]: [{ body: bc() }] });
  await t.click("New broadcast");
  const h = t.hold(/GET .*broadcasts\/$/);
  await t.click("Back to list");
  h.stop();
  await t.click("New broadcast");
  await t.type("Hello");
  await t.send();
  await h.release();
  assert.ok(t.card(), t.shown());
  assert.ok(!t.shown().includes(DONE));
});

test("D10 a progress read that answers 404 does not leave the card stuck: the list is read again", async () => {
  const t = await open({ [LIST]: [running(), BUSY, list([old("a")])], [ONE("ibc_1")]: [{ status: 404 }] });
  await t.wait();
  await t.wait();
  assert.equal(t.card(), undefined, t.shown());
  assert.ok(!t.shown().includes(DONE));
  assert.match(t.shown(), /Old a/);
});
