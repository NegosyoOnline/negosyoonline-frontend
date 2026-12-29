/* The combined Inbox (ClickUp z8uq9n1kk7, part 6): Messenger Broadcast and Schedule, with a picture, run with the real page scripts over a fake proxy. All data is made up. */
/* eslint-disable @typescript-eslint/no-explicit-any -- the made-up DOM of tests/dom.mjs has no types */
import assert from "node:assert/strict";
import { test } from "node:test";
import { COMBINED_INBOX_SCRIPTS, INBOX_SCRIPTS } from "../src/views/sante/owner.ts";
import { page, tick } from "./combined-inbox-screen.mjs";
import { listRoutes } from "./combined-inbox-list-fake.mjs";

const SCRIPTS = ["owner-dash.js", "store-sms-text.js", "store-email-compose.js", "store-inbox.js", "store-sms-bulk.js", "store-sms-schedule.js", "store-sms.js", "store-email-bulk.js", "store-email-schedule.js",
  "store-email.js", "store-inbox-screens.js", "store-inbox-marketing.js", "store-inbox-messenger.js", "store-inbox-msg-kit.js", "store-inbox-broadcast.js", "store-inbox-schedule.js", "store-inbox-hub.js"];
const M = "inquiries/messenger", B = `${M}/broadcasts`, S = `${B}/scheduled`;

const person = (i: number, over: Record<string, unknown> = {}) => ({ ref: `fm_${i}`, display_name: `Person ${i}`, avatar_url: null, seconds_left: 7200 + i, closes_at: "2026-01-01T00:00:00+00:00", ...over });
const audience = (people = [person(1), person(2), person(3)], over: Record<string, unknown> = {}) => ({ body: { list_id: "list0001", count: people.length, max_text: 1999, people, messenger_image_available: true, ...over } });
const broadcast = (over: Record<string, unknown> = {}) => ({ id: "ibc_1", state: "sending", end_reason: "", text: "Sample offer", size: 3, sent: 1, skipped: 0, failed: 0, waiting: 2, not_sent: 0,
  created_at: "2026-01-01T02:00:00+00:00", finished_at: null, stopped_at: null, retry_at: null, problems: [], scheduled_at: null, waiting_for_broadcast: false, image_id: null, partly: 0, ...over });
const latest = (b: unknown = null) => ({ body: { broadcast: b, messenger_image_available: true } });
const listOf = (items: unknown[], over: Record<string, unknown> = {}) => ({ body: { items, next_cursor: null, max_text: 1999, messenger_image_available: true, ...over } });

/* a browser's picture pieces: the reader that gives a data: address, and an Image and a canvas that shrink to `out` bytes */
function pictureGlobals(out = 1000) {
  const drawn: { w: number; h: number }[] = [];
  class Reader { result = ""; onload: (() => void) | null = null; onerror: (() => void) | null = null;
    readAsDataURL(f: File) { this.result = `data:${f.type};base64,AAAA`; setImmediate(() => this.onload?.()); } }
  class Img { width = 4000; height = 3000; onload: (() => void) | null = null; onerror: (() => void) | null = null; set src(_v: string) { setImmediate(() => this.onload?.()); } }
  const canvas = () => { const c: any = { width: 0, height: 0, getContext: () => ({ fillRect() {}, drawImage() { drawn.push({ w: c.width, h: c.height }); } }),
    toBlob: (done: (b: Blob) => void, type: string) => setImmediate(() => done(new Blob([new Uint8Array(out)], { type }))) }; return c; };
  return { drawn, globals: { FileReader: Reader, Image: Img }, canvas };
}

type Open = { routes?: Record<string, unknown[]>; search?: string; broadcastOn?: boolean; shrunk?: number };
async function open(o: Open = {}) {
  const routes: Record<string, unknown[]> = {
    "GET inquiries/channels/": [{ body: { sms_available: true, sms_enabled: true, messenger_available: true, messenger_broadcast_available: o.broadcastOn !== false } }],
    "GET inquiries/email/status/": [{ status: 404 }],
    "GET inquiries/conversations/": [{ body: { items: [], stored_next_cursor: null, unread_total: 0 } }],
    "GET inquiries/unread/": [{ body: { count: 0 } }],
    "GET inquiries/sms/bulk/status/": [{ status: 404 }],
    "GET sms-gateway/": [{ status: 404 }],
    [`GET ${M}/connection/`]: [{ body: { status: "active", page_name: "Sample Page" } }],
    ...o.routes,
  };
  const pic = pictureGlobals(o.shrunk);
  const timers: { fn: () => void; ms: number; on: boolean }[] = [];
  const globals = { ...pic.globals, setTimeout: (fn: () => void, ms: number) => { timers.push({ fn, ms, on: true }); return timers.length; }, clearTimeout: (id: number) => { if (timers[id - 1]) timers[id - 1].on = false; } };
  const p = page({ scripts: SCRIPTS, routes: listRoutes(routes), search: o.search ?? "", globals });
  const make = (p.document as any).createElement;
  (p.document as any).createElement = (tag: string) => tag === "canvas" ? pic.canvas() : make(tag);
  p.window.NOStoreInboxHub.show("");
  await tick();
  /* runs the screen's own waits (the refresh of a sending broadcast); the toast's and others are short and harmless */
  const wait = async () => { for (const t of timers.splice(0)) if (t.on && t.ms >= 3000) t.fn(); await tick(); };
  const root = () => p.byId("ib-root");
  const all = (test: (n: any) => boolean): any[] => root().all(test);
  const shown = () => root().textContent as string;
  const byClass = (c: string) => all((n) => n.classList.contains(c));
  const find = (label: string) => all((n) => n.tagName === "BUTTON" && !n.hidden && (n.getAttribute("aria-label") || n.textContent) === label)[0];
  const click = async (label: string) => { const b = find(label); assert.ok(b, `button ${label} in: ${shown()}`); assert.ok(!b.disabled, `${label} is off`); b.fire("click"); await tick(); };
  const type = async (value: string) => { const t = all((n) => n.tagName === "TEXTAREA")[0]; t.value = value; t.fire("input"); await tick(); };
  const attach = async (file: File) => { const i = all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "file")[0]; i.files = [file]; i.fire("change"); await tick(); };
  const posts = (rest: string) => p.calls.filter((c: any) => c.method !== "GET" && c.rest === rest);
  const gets = (rest: string) => p.calls.filter((c: any) => c.method === "GET" && c.rest.split("?")[0] === rest);
  return { p, pic, timers, wait, shown, byClass, find, click, type, attach, posts, gets, all };
}
const goto = (screen: string, routes: Record<string, unknown[]>, more: Open = {}) => open({ ...more, search: `?screen=${screen}`, routes: { ...routes } });
const onList = (routes: Record<string, unknown[]> = {}, more: Open = {}) => goto("msg-bulk", { [`GET ${B}/latest/`]: [latest()], [`GET ${B}/audience/`]: [audience()], ...routes }, more);
/* the screen opens on the list; where nothing is running, New broadcast opens the form */
const bulk = async (routes: Record<string, unknown[]> = {}, more: Open = {}) => { const t = await onList(routes, more); if (t.find("New broadcast")) await t.click("New broadcast"); return t; };
const picture = (type = "image/png", size = 100, name = "sample.png") => new File([new Uint8Array(size)], name, { type });

test("the combined page loads the Messenger screens after the SMS schedule pieces and before the hub; the plain Inbox page loads none of them", () => {
  const at = (f: string) => COMBINED_INBOX_SCRIPTS.indexOf("js/" + f);
  for (const f of ["store-inbox-msg-kit.js", "store-inbox-broadcast.js", "store-inbox-schedule.js"]) {
    assert.ok(at(f) > at("store-sms-schedule.js") && at(f) < at("store-inbox-hub.js"), f);
    assert.ok(!INBOX_SCRIPTS.includes("js/" + f), f);
  }
  assert.ok(at("store-inbox-msg-kit.js") < at("store-inbox-broadcast.js") && at("store-inbox-msg-kit.js") < at("store-inbox-schedule.js"));
});

test("Messenger is in the Broadcast and Schedule menus only when the server says Messenger Broadcast is open", async () => {
  const on = await open();
  on.p.byId("cb-h-broadcast").fire("click"); await tick();
  assert.deepEqual(on.p.byId("cb-tools").all((n: any) => n.getAttribute("role") === "menuitem").map((o: any) => o.textContent), ["SMS", "Messenger"]);
  const off = await open({ broadcastOn: false, search: "?screen=msg-bulk" });
  assert.equal(off.p.byId("cb-h-broadcast").getAttribute("aria-haspopup"), null);
  assert.equal(off.gets(`${B}/latest/`).length, 0);
  assert.equal(off.p.location.search, "");
});

test("Broadcast: write, untick, Preview, and one Send press sends once to the ticked people", async () => {
  const over = broadcast({ size: 2, state: "finished", sent: 2, waiting: 0, finished_at: "2026-01-01T02:32:00+00:00" });
  const t = await bulk({ [`GET ${B}/latest/`]: [latest(), latest(over)], [`POST ${B}/`]: [{ status: 201, body: broadcast({ size: 2, sent: 0, state: "waiting" }) }], [`GET ${B}/ibc_1/`]: [{ body: over }] });
  assert.match(t.shown(), /3 of 3 people selected/);
  assert.match(t.shown(), /Person 1/);
  assert.equal(t.find("Preview").disabled, true);
  await t.type("Sample offer");
  assert.equal(t.find("Preview").disabled, false);
  const box = t.all((n) => n.getAttribute("type") === "checkbox")[1]; box.checked = false; box.fire("change"); await tick();
  assert.match(t.shown(), /2 of 3 people selected/);
  await t.click("Preview");
  assert.match(t.shown(), /Send to 2 people now\?/);
  assert.equal(t.posts(`${B}/`).length, 0);
  await t.click("Send now");
  assert.equal(t.posts(`${B}/`).length, 1);
  const body = t.posts(`${B}/`)[0].body as any;
  assert.deepEqual([body.list_id, body.text, body.all_except], ["list0001", "Sample offer", ["fm_2"]]);
  assert.match(body.request_id, /^[A-Za-z0-9_-]{8,64}$/);
  assert.equal(body.only, undefined);
  assert.match(t.shown(), /0 of 2 done/);
  assert.match(t.shown(), /You can leave this page\. Sending continues\./);
  await t.wait();
  assert.equal(listRows(t)[0][3], "Finished");
  await t.wait();
  assert.equal(t.gets(`${B}/ibc_1/`).length, 1, "a finished broadcast is not asked about again");
  assert.match(await view(t), /Finished .*10:32 AM/);
});

test("Broadcast: Escape and Back close the preview and send nothing; a text over the limit is kept whole and cannot be sent", async () => {
  const t = await bulk();
  await t.type("x".repeat(2000));
  assert.equal((t.all((n) => n.tagName === "TEXTAREA")[0].value as string).length, 2000);
  assert.equal(t.all((n) => n.tagName === "TEXTAREA")[0].getAttribute("maxlength"), null);
  assert.match(t.shown(), /2000 \/ 1999/);
  assert.match(t.shown(), /Too long\. Shorten it to 1,999 characters\./);
  assert.equal(t.find("Preview").disabled, true);
  await t.type("Sample offer");
  await t.click("Preview");
  t.byClass("ib-bk-dlg")[0].fire("keydown", { key: "Escape", stopPropagation() {} }); await tick();
  assert.equal(t.byClass("ib-bk-dlg").length, 0);
  assert.equal(t.p.document.activeElement, t.find("Preview"));
  await t.click("Preview");
  await t.click("Back");
  assert.equal(t.posts(`${B}/`).length, 0);
});

test("Broadcast: leaving and coming back while it sends shows it again; leaving stops the asking, not the sending", async () => {
  const t = await bulk({ [`GET ${B}/latest/`]: [latest(broadcast())], [`GET ${B}/ibc_1/`]: [{ body: broadcast({ sent: 2, waiting: 1 }) }] });
  assert.match(t.shown(), /1 of 3 done/);
  assert.equal(t.gets(`${B}/audience/`).length, 0, "no people list while one is sending");
  await t.wait();
  assert.match(t.shown(), /2 of 3 done/);
  const asked = t.gets(`${B}/ibc_1/`).length;
  t.p.byId("view-inbox").all((n: any) => n.classList.contains("cb-back"))[0].fire("click"); await tick();
  await t.wait();
  assert.equal(t.gets(`${B}/ibc_1/`).length, asked);
  assert.equal(t.posts(`${B}/ibc_1/stop/`).length, 0);
  t.p.window.NOInboxScreens.open("msg-bulk"); await tick();
  assert.match(t.shown(), /1 of 3 done/);
});

test("Broadcast: Stop sending, and a broadcast that had already ended", async () => {
  const halted = broadcast({ state: "stopped", waiting: 0, not_sent: 2, stopped_at: "2026-01-01T02:05:00+00:00" });
  const t = await bulk({ [`GET ${B}/latest/`]: [latest(broadcast()), latest(halted)], [`POST ${B}/ibc_1/stop/`]: [{ body: halted }], [`GET ${B}/ibc_1/`]: [{ body: halted }] });
  await t.click("Stop sending");
  assert.equal(t.posts(`${B}/ibc_1/stop/`).length, 1);
  assert.equal(listRows(t)[0][3], "Stopped");
  const under = await view(t);
  assert.match(under, /You stopped this broadcast\. 2 people did not get it\./);
  assert.match(under, /Not sent/);
  assert.ok(t.find("New broadcast"));
  const late = await bulk({ [`GET ${B}/latest/`]: [latest(broadcast()), latest(broadcast({ state: "finished", sent: 3, waiting: 0 }))], [`POST ${B}/ibc_1/stop/`]: [{ status: 409, body: { error: { code: "not_running", message: "That broadcast is not sending." } } }],
    [`GET ${B}/ibc_1/`]: [{ body: broadcast({ state: "finished", sent: 3, waiting: 0, finished_at: "2026-01-01T02:05:00+00:00" }) }] });
  await late.click("Stop sending");
  assert.equal(listRows(late)[0][3], "Finished");
  assert.equal(late.find("Stop sending"), undefined);
});

test("Broadcast results: one from the list by View, its counts, the people skipped or failed with why, and the picture's words", async () => {
  const done = broadcast({ state: "finished", sent: 1, failed: 2, skipped: 1, size: 4, waiting: 0, image_id: "img_1", partly: 2, finished_at: "2026-01-01T02:00:00+00:00",
    problems: [{ ref: "fm_1", display_name: "<img src=x>", state: "skipped", reason: "window_closed" }, { ref: "fm_2", display_name: "Person 2", state: "failed", reason: "text_not_sent" },
      { ref: "fm_3", display_name: "Person 3", state: "failed", reason: "text_unknown" }] });
  const t = await onList({ [`GET ${B}/latest/`]: [latest(done)], [`GET ${B}/ibc_1/`]: [{ body: done }] });
  assert.equal(listRows(t)[0][2], "1 / 1 / 2");
  await t.click("View");
  for (const words of ["Skipped and failed", "<img src=x>", "24-hour window closed", "Picture sent. Message not sent.", "Picture sent. The message may have arrived.", "2 people got the picture but may not have the message."]) assert.ok(t.shown().includes(words), words);
  assert.deepEqual([...new Set(t.all((n) => n.tagName === "IMG").map((n) => n.getAttribute("src")))], ["/dashboard/store/api/inquiries/messenger/images/img_1"], "names are text, the one picture is the stored one");
  await t.click("New broadcast");
  assert.match(t.shown(), /3 of 3 people selected/);
});

test("Broadcast end reasons: the picture ones, a disconnected Page with Reconnect, and a scheduled one that sent nothing says Not sent once", async () => {
  const ended = async (over: Record<string, unknown>) => {
    const one = broadcast({ state: "ended", sent: 0, waiting: 0, not_sent: 3, ...over });
    const t = await onList({ [`GET ${B}/latest/`]: [latest(one)], [`GET ${B}/ibc_1/`]: [{ body: one }] });
    await t.click("View");
    return t;
  };
  assert.match((await ended({ end_reason: "picture_refused" })).shown(), /Facebook did not accept the picture\. 3 people did not get it\./);
  const lost = await ended({ end_reason: "page_disconnected" });
  assert.match(lost.shown(), /Your Facebook Page was disconnected\. 3 people did not get it\./);
  await lost.click("Reconnect Page");
  assert.equal(lost.p.window.NOInboxScreens.current(), "messenger-settings");
  const scheduled = await ended({ end_reason: "picture_missing", scheduled_at: "2026-01-01T02:00:00+00:00" });
  assert.equal(scheduled.shown().split("Not sent. ").length, 3, "once under the row's chip, once in its details");
  assert.match(scheduled.shown(), /Not sent\. We could not open the picture\./);
});

test("Broadcast: nobody to send to, a Page not connected, a closed screen and a load that failed", async () => {
  const empty = await bulk({ [`GET ${B}/audience/`]: [audience([])] });
  assert.match(empty.shown(), /No one to send to right now/);
  const off = await bulk({ [`GET ${B}/audience/`]: [{ status: 409, body: { error: { code: "page_not_connected", message: "Connect your Facebook Page first." } } }] });
  assert.match(off.shown(), /Connect your Facebook Page first\./);
  await off.click("Open Messenger settings");
  assert.equal(off.p.window.NOInboxScreens.current(), "messenger-settings");
  const closed = await bulk({ [`GET ${B}/latest/`]: [{ status: 404 }] });
  assert.match(closed.shown(), /not open for this store/);
  const down = await bulk({ [`GET ${B}/latest/`]: ["offline" as any, latest()] });
  await down.click("Try again");
  await down.click("New broadcast");
  assert.match(down.shown(), /3 of 3 people selected/);
});

test("Broadcast: a lost answer is retried under the same key; a changed message gets a new one; an old list is read again and keeps the words", async () => {
  const t = await bulk({ [`POST ${B}/`]: ["offline" as any, "offline" as any, { status: 410, body: { error: { code: "list_expired", message: "That list is too old. Open the list again." } } }] });
  await t.type("Sample offer");
  const send = async () => { await t.click("Preview"); await t.click("Send now"); };
  await send();
  assert.match(t.shown(), /will not go out twice/);
  await send();
  const keys = () => t.posts(`${B}/`).map((c: any) => c.body.request_id);
  assert.equal(keys()[0], keys()[1]);
  await t.type("Sample offer two");
  await send();
  assert.notEqual(keys()[2], keys()[1]);
  assert.match(t.shown(), /That list is too old/);
  assert.equal(t.gets(`${B}/audience/`).length, 2);
  assert.equal(t.all((n) => n.tagName === "TEXTAREA")[0].value, "Sample offer two");
});

test("picture: no button while pictures are off; a wrong type is refused; a picture alone can be sent as one multipart upload", async () => {
  const off = await bulk({ [`GET ${B}/latest/`]: [{ body: { broadcast: null } }], [`GET ${B}/audience/`]: [audience(undefined, { messenger_image_available: undefined })] });
  assert.equal(off.find("Attach a picture"), undefined);
  const t = await bulk({ [`POST ${B}/picture/`]: [{ status: 201, body: broadcast({ state: "waiting", image_id: "img_1", text: "" }) }] });
  await t.attach(picture("image/gif", 10, "moving.gif"));
  assert.match(t.shown(), /Only JPG, PNG or WebP pictures can be sent\./);
  assert.equal(t.find("Preview").disabled, true);
  await t.attach(picture());
  assert.match(t.shown(), /sample\.png/);
  assert.equal(t.find("Preview").disabled, false);
  const box = t.all((n) => n.getAttribute("type") === "checkbox")[0]; box.checked = false; box.fire("change"); await tick();
  await t.click("Preview");
  await t.click("Send now");
  const sent = t.posts(`${B}/picture/`);
  assert.equal(sent.length, 1);
  const form = sent[0].body as unknown as FormData;
  assert.equal((form.get("image") as File).name, "sample.png");
  assert.equal(form.get("list_id"), "list0001");
  assert.equal(form.get("all_except"), JSON.stringify(["fm_1"]));
  assert.equal(form.get("only"), null);
  assert.match(String(form.get("request_id")), /^[A-Za-z0-9_-]{8,64}$/);
});

test("picture: a photo over 4 MB is shrunk in the browser first; one still too big is refused with the server's words; Remove takes it off", async () => {
  const big = () => picture("image/jpeg", 4 * 1024 * 1024 + 1, "photo.jpeg");
  const t = await bulk({}, { shrunk: 500_000 });
  await t.attach(big());
  assert.deepEqual(t.pic.drawn, [{ w: 2048, h: 1536 }]);
  assert.match(t.shown(), /photo\.jpg/);
  await t.click("Remove");
  assert.ok(!t.shown().includes("photo.jpg"));
  assert.equal(t.find("Preview").disabled, true);
  const no = await bulk({}, { shrunk: 4 * 1024 * 1024 + 5 });
  await no.attach(big());
  assert.match(no.shown(), /The picture is at most 4 MB\./);
  assert.equal(no.find("Preview").disabled, true);
});

/* ---- Schedule ---- */
const row = (id: string, over: Record<string, unknown> = {}) => broadcast({ id, state: "scheduled", text: `Sample ${id}`, size: 0, sent: 0, waiting: 0, scheduled_at: "2027-03-05T01:00:00+00:00", ...over });
const sched = (routes: Record<string, unknown[]> = {}, more: Open = {}) => goto("msg-schedule", { [`GET ${S}/`]: [listOf([])], ...routes }, more);
const rows = (t: Awaited<ReturnType<typeof open>>) => t.all((n) => n.tagName === "TR" && n.hasAttribute("data-sc")) as any[];
/* the cells of a row of the Broadcast list: date, audience, numbers, status, message, View */
const listRows = (t: Awaited<ReturnType<typeof open>>) => t.all((n) => n.tagName === "TR" && n.classList.contains("ib-bk-tr")).map((r: any) => r.all((n: any) => n.tagName === "TD").map((n: any) => n.textContent));
const view = async (t: Awaited<ReturnType<typeof open>>) => { await t.click("View"); return t.byClass("ib-bk-dr")[0].textContent as string; };

test("Schedule list: the server's order, the Messenger state words and every Not sent reason, added once", async () => {
  const ended = (id: string, end_reason: string, over: Record<string, unknown> = {}) => row(id, { state: "ended", end_reason, ...over });
  const items = [row("s"), row("w", { waiting_for_broadcast: true }), row("g", { state: "sending", size: 5, sent: 2, waiting: 3 }),
    row("f", { state: "finished", size: 3, sent: 2, failed: 1, partly: 1 }), row("p", { state: "stopped", size: 4, sent: 2, not_sent: 2 }), row("c", { state: "cancelled", end_reason: "cancelled" }),
    ended("r1", "empty_audience"), ended("r2", "page_disconnected"), ended("r3", "page_changed"), ended("r4", "missed"), ended("r5", "broadcast_running"), ended("r6", "site_held"), ended("r7", "switched_off"),
    ended("r8", "picture_switched_off"), ended("r9", "picture_refused"), ended("r10", "picture_missing"), ended("x", "page_disconnected", { size: 4, sent: 2, not_sent: 2 })];
  const t = await sched({ [`GET ${S}/`]: [listOf(items)], [`GET ${B}/g/`]: [{ body: items[2] }], [`GET ${B}/w/`]: [{ body: items[1] }] });
  assert.deepEqual(rows(t).map((r) => r.getAttribute("data-sc")), items.map((i: any) => i.id));
  const text = (id: string) => rows(t).find((r) => r.getAttribute("data-sc") === id)!.textContent as string;
  assert.match(text("s"), /Mar 5, 2027.*9:00.*\(Manila\)Everyone with an open 24-hour window-None yetSample sScheduled/);
  assert.match(text("w"), /Waiting for another broadcast to finish/);
  assert.match(text("g"), /2 \/ 0 \/ 0Sample gSending$|2 \/ 0 \/ 0Sample gSendingStop$/);
  assert.match(text("f"), /2 \/ 0 \/ 1Sample fSent1 person got the picture but may not have the message\./);
  assert.match(text("p"), /2 \/ 0 \/ 0Sample pStoppedYou stopped it part-way\./);
  /* the word and look the Broadcast screen uses for the same thing */
  const badge = rows(t).find((r) => r.getAttribute("data-sc") === "p")!.all((n: any) => n.classList.contains("ib-bk-chip"))[0];
  assert.equal(badge.textContent, "Stopped");
  assert.ok(badge.classList.contains("is-stopped"));
  assert.match(text("c"), /Cancelled/);
  const reasons: [string, string][] = [["r1", "Nobody's 24-hour window was open at that time."], ["r2", "Your Facebook Page was not connected."], ["r3", "Your Facebook Page was changed after you scheduled this."],
    ["r4", "The scheduled time was missed."], ["r5", "Another broadcast was still sending."], ["r6", "This store was on hold."], ["r7", "Messenger Broadcast was not available at that time."],
    ["r8", "Sending pictures is turned off."], ["r9", "Facebook did not accept the picture."], ["r10", "We could not open the picture."]];
  for (const [id, why] of reasons) { assert.ok(text(id).includes("Not sentNot sent. " + why), id + ": " + text(id)); assert.equal(text(id).split("Not sent. ").length, 2, id); }
  assert.ok(!text("x").includes("Not sent. "), "some went out, so no prefix");
  assert.match(text("x"), /2 \/ 0 \/ 0Sample xSentYour Facebook Page was not connected\./);
});

test("Schedule list: the next page is added under, and a row seen twice keeps only the newest copy", async () => {
  const t = await sched({ [`GET ${S}/`]: [listOf([row("a"), row("b")], { next_cursor: "cur+1" }), listOf([row("c"), row("a", { state: "cancelled", end_reason: "cancelled" })])] });
  await t.click("Load more");
  assert.deepEqual(rows(t).map((r) => r.getAttribute("data-sc")), ["b", "c", "a"]);
  assert.match(rows(t)[2].textContent, /Cancelled/);
  assert.match(t.gets(`${S}/`)[1].rest, /\?cursor=cur%2B1$/);
  assert.equal(t.find("Load more"), undefined);
});

const pickSlot = async (t: Awaited<ReturnType<typeof open>>) => {
  const sel = (id: string) => t.p.byId(id);
  const date = sel("cb-sc-date"); date.value = date.children[2].value; date.fire("change"); await tick();
  const time = sel("cb-sc-time"); time.value = "14:15"; time.fire("change"); await tick();
  return `${date.value}T14:15:00+08:00`;
};

test("Schedule: the form says who gets it, and Schedule sends once with a Manila time", async () => {
  const t = await sched({ [`POST ${S}/`]: [{ status: 201, body: row("new") }], [`GET ${S}/`]: [listOf([]), listOf([row("new")])] });
  assert.match(t.shown(), /Nothing is scheduled yet\./);
  await t.click("Schedule message");
  assert.match(t.shown(), /Goes to everyone whose 24-hour window is open at that time\./);
  assert.match(t.shown(), /How scheduled sending works/);
  assert.equal(t.gets(`${B}/audience/`).length, 0, "no people list");
  assert.equal(t.find("Schedule").disabled, true);
  await t.type("Sample later");
  const at = await pickSlot(t);
  await t.click("Schedule");
  const body = t.posts(`${S}/`)[0].body as any;
  assert.deepEqual([body.text, body.scheduled_at], ["Sample later", at]);
  assert.match(body.request_id, /^[A-Za-z0-9_-]{8,64}$/);
  assert.match(t.shown(), /Scheduled for .* \(Manila time\)\./);
  assert.equal(rows(t).length, 1);
});

test("Schedule: with a picture it is one multipart upload; a refusal from the server stays on the form", async () => {
  const t = await sched({ [`POST ${S}/picture/`]: [{ status: 422, body: { error: { code: "too_soon", message: "Choose a time at least 10 minutes from now.", fields: { scheduled_at: ["Too soon."] } } } }] });
  await t.click("Schedule message");
  await t.attach(picture());
  const at = await pickSlot(t);
  await t.click("Schedule");
  const form = t.posts(`${S}/picture/`)[0].body as unknown as FormData;
  assert.equal(form.get("scheduled_at"), at);
  assert.equal((form.get("image") as File).name, "sample.png");
  assert.match(t.shown(), /Choose a time at least 10 minutes from now\./);
  assert.ok(t.find("Schedule"));
});

test("Schedule edit: only what changed is sent; a removed picture says so; a new picture goes as an upload", async () => {
  const had = row("a", { image_id: "img_1" });
  const t = await sched({ [`GET ${S}/`]: [listOf([had])], [`PATCH ${S}/a/`]: [{ body: had }], [`POST ${S}/a/picture/`]: [{ body: had }] });
  await t.click("Edit");
  assert.match(t.shown(), /Edit scheduled message/);
  await t.type("Sample changed");
  await t.click("Save changes");
  assert.deepEqual(t.posts(`${S}/a/`)[0].body, { text: "Sample changed" });
  assert.match(t.shown(), /Your changes were saved\./);
  await t.click("Edit");
  await t.click("Remove");
  await t.click("Save changes");
  assert.deepEqual(t.posts(`${S}/a/`)[1].body, { remove_picture: true });
  await t.click("Edit");
  await t.attach(picture());
  await t.click("Save changes");
  const form = t.posts(`${S}/a/picture/`)[0].body as unknown as FormData;
  assert.equal((form.get("image") as File).name, "sample.png");
  assert.equal(form.get("scheduled_at"), null, "the time did not change");
});

test("Schedule while pictures are off: an existing picture shows why, can be removed, and none can be added", async () => {
  const t = await sched({ [`GET ${S}/`]: [listOf([row("a", { image_id: "img_1" })], { messenger_image_available: false })], [`PATCH ${S}/a/`]: [{ body: row("a") }] });
  await t.click("Edit");
  assert.match(t.shown(), /Sending pictures is turned off\./);
  assert.equal(t.find("Attach a picture"), undefined);
  await t.click("Remove");
  assert.equal(t.find("Attach a picture"), undefined);
  await t.click("Save changes");
  assert.deepEqual(t.posts(`${S}/a/`)[0].body, { remove_picture: true });
});

test("Schedule: cancel and edit that race the start say it already started and read the list again; Stop asks first", async () => {
  const started = { status: 409, body: { error: { code: "already_started", message: "That message has already started or was cancelled, so it cannot be changed." } } };
  const going = row("a", { state: "sending", size: 3, sent: 1, waiting: 2 });
  const t = await sched({ [`GET ${S}/`]: [listOf([row("a")]), listOf([going])], [`POST ${S}/a/cancel/`]: [started], [`GET ${B}/a/`]: [{ body: going }],
    [`POST ${B}/a/stop/`]: [{ body: row("a", { state: "stopped", size: 3, sent: 1, not_sent: 2 }) }] });
  await t.click("Cancel");
  assert.match(t.shown(), /Cancel the message scheduled for .*2027/);
  await t.click("Keep it");
  assert.equal(t.posts(`${S}/a/cancel/`).length, 0);
  await t.click("Cancel");
  await t.click("Yes, cancel it");
  assert.match(t.shown(), /has already started or was cancelled/);
  assert.match(rows(t)[0].textContent, /Sending/);
  await t.click("Stop");
  assert.match(t.shown(), /Stop sending this message\?/);
  await t.click("Stop sending");
  assert.equal(t.posts(`${B}/a/stop/`).length, 1);
  assert.match(t.shown(), /Stopped\. 1 had been sent\./);
  const e = await sched({ [`GET ${S}/`]: [listOf([row("a")]), listOf([going])], [`PATCH ${S}/a/`]: [started], [`GET ${B}/a/`]: [{ body: going }] });
  await e.click("Edit");
  await e.type("Sample too late");
  await e.click("Save changes");
  assert.match(e.shown(), /has already started or was cancelled/);
  assert.match(rows(e)[0].textContent, /Sending/);
});

test("Schedule: a cancelled message says so; twenty scheduled is the limit", async () => {
  const t = await sched({ [`GET ${S}/`]: [listOf([row("a")]), listOf([row("a", { state: "cancelled", end_reason: "cancelled" })])], [`POST ${S}/a/cancel/`]: [{ body: row("a", { state: "cancelled" }) }] });
  await t.click("Cancel");
  await t.click("Yes, cancel it");
  assert.match(t.shown(), /The scheduled message was cancelled\./);
  const full = await sched({ [`GET ${S}/`]: [listOf(Array.from({ length: 20 }, (_, i) => row("q" + i)))] });
  await full.click("Schedule message");
  assert.match(full.shown(), /You can have at most 20 scheduled messages\. Cancel one first\./);
  assert.equal(full.find("Back to list"), undefined);
});

const ticks = (t: Awaited<ReturnType<typeof open>>) => t.all((n) => n.getAttribute("type") === "checkbox") as any[];
const tick1 = async (t: Awaited<ReturnType<typeof open>>, i: number, on: boolean) => { const b = ticks(t)[i]; b.checked = on; b.fire("change"); await tick(); };
const refused = (status: number, code: string, message: string) => ({ status, body: { error: { code, message } } });
const send = async (t: Awaited<ReturnType<typeof open>>) => { await t.click("Preview"); await t.click("Send now"); };

test("Broadcast: people the owner unticked stay unticked when the list is read again; new people come ticked", async () => {
  for (const [status, code] of [[410, "list_expired"], [409, "page_changed"]] as const) {
    const t = await bulk({
      [`GET ${B}/audience/`]: [audience(), audience([person(1), person(3), person(4)]), audience([person(1), person(2), person(3), person(4), person(5)], { list_id: "list0003" })],
      [`POST ${B}/`]: [refused(status, code, "Open the list again."), refused(status, code, "Open the list again."), { status: 201, body: broadcast({ state: "waiting" }) }],
    });
    await tick1(t, 1, false);
    await t.type("Sample offer");
    await send(t);
    assert.match(t.shown(), /3 of 3 people selected/, `${code}: 1, 3 and the new 4`);
    await send(t);
    assert.match(t.shown(), /4 of 5 people selected/, `${code}: 2 is back and still unticked`);
    assert.equal(ticks(t)[1].checked, false);
    await send(t);
    assert.deepEqual((t.posts(`${B}/`).at(-1)!.body as any).all_except, ["fm_2"]);
  }
});

test("Broadcast: a tick put back, and Select all, are kept too", async () => {
  const t = await bulk({ [`GET ${B}/audience/`]: [audience()], [`POST ${B}/`]: [refused(410, "list_expired", "Open the list again.")] });
  await tick1(t, 0, false);
  await tick1(t, 0, true);
  await t.type("Sample offer");
  await send(t);
  assert.match(t.shown(), /3 of 3 people selected/);
  await t.click("Untick all");
  await t.click("Select all");
  await send(t);
  assert.match(t.shown(), /3 of 3 people selected/);
  await t.click("Untick all");
  await tick1(t, 0, true);
  await send(t);
  assert.match(t.shown(), /1 of 3 people selected/);
});

test("Broadcast: refused because one is already running, the server's words stay above the running one until it ends", async () => {
  const words = "A broadcast is still sending. Wait for it or stop it.";
  const t = await bulk({
    [`GET ${B}/latest/`]: [latest(), latest(broadcast()), latest(broadcast({ state: "finished", sent: 3, waiting: 0 }))], [`POST ${B}/`]: [refused(409, "broadcast_running", words)],
    [`GET ${B}/ibc_1/`]: [{ body: broadcast({ sent: 2, waiting: 1 }) }, { body: broadcast({ state: "finished", sent: 3, waiting: 0, finished_at: "2026-01-01T02:32:00+00:00" }) }],
  });
  await t.type("Sample offer");
  await send(t);
  assert.match(t.shown(), /1 of 3 done/);
  assert.ok(t.shown().includes(words), t.shown());
  await t.wait();
  assert.ok(t.shown().includes(words), "still there on the next refresh");
  await t.wait();
  assert.match(t.shown(), /Finished/);
  assert.ok(!t.shown().includes(words), "gone once nothing is running");
});

test("Schedule: the refresh does not redraw under an open popup; the list catches up when it closes", async () => {
  for (const [state, button, keepLabel] of [["scheduled", "Cancel", "Keep it"], ["sending", "Stop", "Keep sending"]] as const) {
    const running = row("ibc_9", { state: "sending", size: 3, sent: 1, waiting: 2 });
    const items = state === "sending" ? [running] : [running, row("ibc_1")];
    const t = await sched({ [`GET ${S}/`]: [listOf(items)], [`GET ${B}/ibc_9/`]: [{ body: { ...running, sent: 2, waiting: 1 } }] });
    await t.click(button === "Cancel" ? "Cancel" : "Stop");
    const popup = t.byClass("ib-bk-dlg")[0];
    const yes = popup.all((n: any) => n.tagName === "BUTTON")[1];
    yes.focus();
    await t.wait();
    assert.equal(t.gets(`${B}/ibc_9/`).length, 1, "it still asks");
    assert.ok(t.byClass("ib-bk-dlg")[0] === popup, `${button}: the popup is the same one`);
    assert.ok(t.p.document.activeElement === yes, `${button}: focus stays on the button`);
    await t.click(keepLabel);
    assert.match(t.shown(), /2 \/ 0 \/ 0/);
  }
});

test("Broadcast: stopped with one message still on its way, the screen keeps asking until it is counted", async () => {
  const stopped = { state: "stopped", sent: 0, not_sent: 2, stopped_at: "2026-01-01T02:05:00+00:00" };
  const t = await bulk({ [`GET ${B}/latest/`]: [latest(broadcast()), latest(broadcast({ ...stopped, waiting: 1 }))], [`POST ${B}/ibc_1/stop/`]: [{ body: broadcast({ ...stopped, waiting: 1 }) }],
    [`GET ${B}/ibc_1/`]: [{ body: broadcast({ ...stopped, sent: 1, waiting: 0 }) }] });
  await t.click("Stop sending");
  await t.wait();
  assert.equal(t.gets(`${B}/ibc_1/`).length, 1);
  assert.equal(listRows(t)[0][2], "1 / 0 / 0");
  await t.wait();
  assert.equal(t.gets(`${B}/ibc_1/`).length, 1, "nothing left to count, so no more asking");
});

/* ---- fix round 5 ---- */
const done = (over: Record<string, unknown> = {}) => broadcast({ state: "finished", sent: 3, waiting: 0, finished_at: "2026-01-01T02:32:00+00:00", ...over });
const text = (t: Awaited<ReturnType<typeof open>>) => t.all((n) => n.tagName === "TEXTAREA")[0].value as string;

test("F11: after a broadcast_running refusal, New broadcast keeps the unsent text, picture and chosen people", async () => {
  /* the running one: started elsewhere or by a schedule; it ends on its own, or the owner stops it */
  for (const [how, running] of [["ends", {}], ["is stopped", {}], ["ends", { scheduled_at: "2026-01-01T02:00:00+00:00" }], ["is stopped", { scheduled_at: "2026-01-01T02:00:00+00:00" }]] as const) {
    const label = `${how} ${JSON.stringify(running)}`;
    const t = await bulk({
      [`GET ${B}/latest/`]: [latest(), latest(broadcast(running)), latest(done(running))], [`POST ${B}/picture/`]: [refused(409, "broadcast_running", "A broadcast is still sending."), { status: 201, body: broadcast({ id: "ibc_2", state: "waiting" }) }],
      [`GET ${B}/ibc_1/`]: [{ body: done(running) }], [`POST ${B}/ibc_1/stop/`]: [{ body: broadcast({ ...running, state: "stopped", waiting: 0, not_sent: 2 }) }], [`GET ${B}/audience/`]: [audience()],
    });
    await tick1(t, 1, false);
    await t.type("Sample offer");
    await t.attach(picture());
    await send(t);
    assert.equal(t.all((n) => n.tagName === "TEXTAREA").length, 0, `${label}: the running one is shown`);
    if (how === "ends") await t.wait(); else await t.click("Stop sending");
    await t.click("New broadcast");
    assert.equal(text(t), "Sample offer", label);
    assert.ok(t.find("Remove"), `${label}: the picture is still chosen`);
    assert.match(t.shown(), /2 of 3 people selected/, label);
    assert.ok(!t.shown().includes("A broadcast is still sending."), `${label}: the old refusal is gone`);
    await send(t);
    assert.equal(t.posts(`${B}/picture/`).length, 2, label);
    assert.equal((t.posts(`${B}/picture/`)[1].body as unknown as FormData).get("all_except"), JSON.stringify(["fm_2"]), label);
  }
});

test("F15: New broadcast after one that was really sent (finished, stopped or ended) starts empty with everybody ticked", async () => {
  for (const over of [{}, { state: "stopped", sent: 1, not_sent: 2 }, { state: "ended", end_reason: "stalled", sent: 1, not_sent: 2 }]) {
    const t = await bulk({ [`POST ${B}/`]: [{ status: 201, body: broadcast({ state: "waiting" }) }], [`GET ${B}/ibc_1/`]: [{ body: done(over) }], [`GET ${B}/audience/`]: [audience()] });
    await tick1(t, 1, false);
    await t.type("Sample offer");
    await send(t);
    await t.wait();
    await t.click("New broadcast");
    assert.match(t.shown(), /3 of 3 people selected/, JSON.stringify(over));
    assert.equal(text(t), "");
  }
});

test("L5: viewing one on the list changes no ticks; a kept refusal ends with the next real send", async () => {
  const t = await bulk({ [`GET ${B}/latest/`]: [latest(done())], [`GET ${B}/audience/`]: [audience()], [`GET ${B}/ibc_1/`]: [{ body: done() }] });
  await tick1(t, 1, false);
  await t.click("Back to list");
  await t.click("View");
  await t.click("New broadcast");
  assert.match(t.shown(), /2 of 3 people selected/);
  const u = await bulk({
    [`GET ${B}/latest/`]: [latest(), latest(broadcast()), latest(done())], [`POST ${B}/`]: [refused(409, "broadcast_running", "Still sending."), { status: 201, body: broadcast({ id: "ibc_2", state: "waiting" }) }],
    [`GET ${B}/ibc_1/`]: [{ body: done() }], [`GET ${B}/ibc_2/`]: [{ body: done({ id: "ibc_2" }) }], [`GET ${B}/audience/`]: [audience()],
  });
  await tick1(u, 1, false);
  await u.type("Sample offer");
  await send(u);
  await u.wait();
  await u.click("New broadcast");
  await send(u);
  await u.wait();
  await u.click("New broadcast");
  assert.match(u.shown(), /3 of 3 people selected/);
  assert.equal(text(u), "");
});

test("F13: the Schedule form's note has the message icon, and Back to Inbox has a chevron", async () => {
  const t = await sched();
  await t.click("Schedule message");
  const note = t.byClass("ib-note")[0];
  assert.deepEqual(note.all((n: any) => n.tagName === "PATH").map((n: any) => n.getAttribute("d")), ["M4 5h16v11H9l-5 4z"]);
  assert.match(note.textContent, /24-hour|window/i);
  const back = t.p.byId("view-inbox").all((n: any) => n.classList.contains("cb-back"))[0] as any;
  assert.deepEqual(back.all((n: any) => n.tagName === "PATH").map((n: any) => n.getAttribute("d")), ["M15 6l-6 6 6 6"]);
});

const pics = (t: Awaited<ReturnType<typeof open>>) => t.all((n) => n.tagName === "IMG") as any[];
const fail = async (img: any) => { img.fire("error"); await tick(); };

test("F16: a row's picture that will not load reads the list again once, and the row shows its current text and picture", async () => {
  const t = await sched({ [`GET ${S}/`]: [listOf([row("a", { image_id: "img_old" }), row("b")]), listOf([row("a", { image_id: "img_new", text: "Sample replaced" }), row("b")])] });
  await fail(pics(t)[0]);
  assert.equal(t.gets(`${S}/`).length, 2);
  assert.match(String(pics(t)[0].getAttribute("src")), /img_new$/);
  assert.match(rows(t)[0].textContent, /Sample replaced/);
  assert.deepEqual(rows(t).map((r) => r.getAttribute("data-sc")), ["a", "b"]);
});

test("F16: a picture that still will not load is hidden, with no loop and no new words", async () => {
  const same = () => listOf([row("a", { image_id: "img_gone" }), row("b", { image_id: "img_gone_too" })]);
  for (const second of [same(), { status: 500, body: {} }]) {
    const t = await sched({ [`GET ${S}/`]: [same(), second] });
    for (let i = 0; i < 4; i++) { for (const img of pics(t)) img.fire("error"); await tick(); } /* a browser's errors come in together */
    assert.equal(t.gets(`${S}/`).length, 2, "one read for both");
    assert.equal(pics(t).length, 0);
    assert.match(rows(t)[0].textContent, /Sample a/);
    assert.equal(rows(t).length, 2);
  }
});

test("F16: however often the server names another missing picture, the reading stops", async () => {
  const t = await sched({ [`GET ${S}/`]: Array.from({ length: 30 }, (_, i) => listOf([row("a", { image_id: `img_${i}` })])) });
  for (let i = 0; i < 20; i++) for (const img of pics(t)) await fail(img);
  assert.ok(t.gets(`${S}/`).length <= 6, String(t.gets(`${S}/`).length));
  assert.equal(pics(t).length, 0);
});

test("F17: the cancel and the Stop popup are each marked for their one-line buttons", async () => {
  const t = await sched({ [`GET ${S}/`]: [listOf([row("a"), row("b", { state: "sending", size: 3, sent: 1, waiting: 2 })])], [`GET ${B}/b/`]: [{ body: row("b", { state: "sending", size: 3, sent: 1, waiting: 2 }) }] });
  await t.click("Cancel");
  assert.ok(t.byClass("ib-bk-dlg")[0].classList.contains("cb-cancel"));
  await t.click("Keep it");
  await t.click("Stop");
  assert.ok(!t.byClass("ib-bk-dlg")[0].classList.contains("cb-cancel"));
  assert.ok(t.byClass("ib-bk-dlg")[0].classList.contains("cb-stop"));
});

/* ---- contract 3, R2 and R4 ---- */
const running = () => ({ [`GET ${B}/latest/`]: [latest(), latest(broadcast()), latest(done())], [`POST ${B}/picture/`]: [refused(409, "broadcast_running", "Running.")], [`POST ${B}/`]: [refused(409, "broadcast_running", "Running.")], [`GET ${B}/ibc_1/`]: [{ body: done() }] });
const leaveAndBack = async (t: Awaited<ReturnType<typeof open>>) => {
  t.p.window.NOInboxScreens.open("msg-schedule"); await tick();
  t.p.window.NOInboxScreens.open("msg-bulk"); await tick(); await t.wait();
};

test("B1: after broadcast_running the unsent text, picture and ticks survive leaving the screen", async () => {
  const t = await bulk({ ...running(), [`GET ${B}/audience/`]: [audience()] });
  await tick1(t, 1, false); await t.type("Offer"); await t.attach(picture()); await send(t);
  await leaveAndBack(t);
  await t.click("New broadcast");
  assert.equal(text(t), "Offer");
  assert.ok(t.find("Remove"), "the picture is still attached");
  assert.match(t.shown(), /2 of 3 people selected/);
});

test("B1: the same after the whole Inbox is left and opened again, and when the refusal answers after leaving", async () => {
  for (const late of [false, true]) {
    const t = await bulk({ ...running(), [`GET ${B}/audience/`]: [audience()] });
    const real = t.p.window.NOOwner.call;
    let release = () => {};
    if (late) t.p.window.NOOwner.call = (m: string, p: string, b: unknown) => m === "POST" ? new Promise((ok) => { release = () => real(m, p, b).then(ok); }) : real(m, p, b);
    await t.type("Offer"); await send(t);
    t.p.window.NOStoreInboxHub.hide(); release(); await tick();
    t.p.window.NOStoreInboxHub.show(""); await tick();
    t.p.window.NOInboxScreens.open("msg-bulk"); await tick(); await t.wait();
    await t.click("New broadcast");
    assert.equal(text(t), "Offer", String(late));
  }
});

test("B2: only some ticked: people who wrote meanwhile come unticked; everybody ticked: they come ticked", async () => {
  const more = [person(1), person(2), person(3), person(4), person(5)];
  for (const some of [true, false]) {
    const t = await bulk({ ...running(), [`GET ${B}/audience/`]: [audience(), audience(more)] });
    if (some) { await t.click("Untick all"); await tick1(t, 0, true); }
    await t.type("Offer"); await send(t); await t.wait(); await t.click("New broadcast");
    assert.match(t.shown(), some ? /1 of 5 people selected/ : /5 of 5 people selected/);
    if (!some) continue;
    await tick1(t, 3, true);
    await leaveAndBack(t);
    await t.click("New broadcast");
    assert.match(t.shown(), /2 of 5 people selected/, "a tick made afterwards stays");
  }
});

test("R4: a really sent broadcast still starts fresh, also after leaving the screen", async () => {
  const t = await bulk({ ...running(), [`POST ${B}/`]: [refused(409, "broadcast_running", "Running."), { body: done() }], [`GET ${B}/audience/`]: [audience()] });
  await tick1(t, 1, false); await t.type("Offer"); await send(t); await t.wait(); await t.click("New broadcast");
  await send(t); await leaveAndBack(t);
  if (t.find("New broadcast")) await t.click("New broadcast");
  assert.equal(text(t), "");
  assert.match(t.shown(), /3 of 3 people selected/);
});

test("C1: a list read started before a cancel is dropped, so the cancelled row stays cancelled", async () => {
  const items = [row("a", { image_id: "i1" }), row("b")];
  const t = await sched({ [`GET ${S}/`]: [listOf(items)], [`POST ${S}/b/cancel/`]: [{ body: row("b", { state: "cancelled" }) }] });
  const real = t.p.window.NOOwner.call;
  let release = () => {};
  t.p.window.NOOwner.call = (m: string, p: string, b: unknown) => m === "GET" && /scheduled\/$/.test(p) ? new Promise((ok) => { release = () => real(m, p, b).then(ok); }) : real(m, p, b);
  await fail(pics(t)[0]);
  t.all((n) => n.tagName === "BUTTON" && n.textContent === "Cancel")[1].fire("click"); await tick();
  await t.click("Yes, cancel it");
  release(); await tick();
  assert.match(rows(t)[1].textContent, /Cancelled/);
});
