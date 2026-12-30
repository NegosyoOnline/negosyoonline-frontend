/* The combined Inbox (ClickUp z8uq9n1kk7, fix round 5, R5): the server's hourly read limit (429) keeps what a screen shows, says the server's own words and
   tries again no sooner than 60 s later. The real page scripts over a fake proxy; all data is made up. */
/* eslint-disable @typescript-eslint/no-explicit-any -- the made-up DOM of tests/dom.mjs has no types */
import assert from "node:assert/strict";
import { test } from "node:test";
import { page, tick } from "./combined-inbox-screen.mjs";
import { listRoutes } from "./combined-inbox-list-fake.mjs";

const SCRIPTS = ["owner-dash.js", "store-sms-text.js", "store-email-compose.js", "store-inbox.js", "store-inbox-screens.js", "store-inbox-messenger.js", "store-inbox-msg-kit.js",
  "store-inbox-reply.js", "store-inbox-broadcast.js", "store-sms-schedule.js", "store-inbox-schedule.js", "store-inbox-hub.js"];
const C = "inquiries/conversations", M = "inquiries/messenger", B = `${M}/broadcasts`, S = `${B}/scheduled`;
const WORDS = "Too many requests. Please wait and try again.";
const LIMIT = { status: 429, body: { error: { code: "rate_limited", message: WORDS } } };
const NOT_OPEN = /not available yet|not open for this store|not open for this site/i;

const row = (ref: string, name: string) => ({ ref, channel: "messenger", display_name: name, snippet: "hello", updated_at: "2026-01-01T02:00:00Z", unread: false, status: "open" });
const listed = (...items: unknown[]) => ({ body: { items, stored_next_cursor: null, unread_total: 0 } });
const thread = (text = "Hi there") => ({ body: { ref: "fm_1", channel: "messenger", display_name: "Ana Sample", status: "open", unread: false, reply: { open: true, reason: "" },
  reply_window: { open: true, closes_at: "2099-01-01T00:00:00+00:00" }, messages: [{ id: 1, direction: "in", text, at: "2026-01-01T02:00:00+00:00", attachments: [], delivery_state: "" }], replies: [] } });
const broadcast = (over: Record<string, unknown> = {}) => ({ id: "ibc_1", state: "sending", end_reason: "", text: "Sample offer", size: 3, sent: 1, skipped: 0, failed: 0, waiting: 2, not_sent: 0,
  created_at: "2026-01-01T02:00:00+00:00", finished_at: null, stopped_at: null, retry_at: null, problems: [], scheduled_at: null, waiting_for_broadcast: false, image_id: null, partly: 0, ...over });
const scheduled = (state: string, over: Record<string, unknown> = {}) => broadcast({ id: "a", state, text: "Sample a", size: 3, sent: 0, waiting: 0, scheduled_at: "2026-01-01T01:00:00+00:00", ...over });

async function open(routes: Record<string, unknown[]> = {}, screen = "") {
  const timers: { fn: () => void; ms: number; on: boolean }[] = [];
  const globals = { setTimeout: (fn: () => void, ms: number) => { timers.push({ fn, ms, on: true }); return timers.length; }, clearTimeout: (id: number) => { if (timers[id - 1]) timers[id - 1].on = false; } };
  const p = page({ scripts: SCRIPTS, search: screen ? `?screen=${screen}` : "", globals, routes: listRoutes({
    "GET inquiries/channels/": [{ body: { sms_available: true, sms_enabled: true, messenger_available: true, messenger_broadcast_available: true } }],
    "GET inquiries/email/status/": [{ status: 404 }], [`GET ${C}/`]: [listed(row("fm_1", "Ana Sample"))], "GET inquiries/unread/": [{ body: { count: 0 } }],
    [`GET ${C}/fm_1/`]: [thread()], [`POST ${C}/fm_1/read/`]: [{ body: {} }], ...routes }) });
  p.window.NOStoreInboxHub.show("");
  await tick();
  const all = (test: (n: any) => boolean): any[] => p.byId("ib-root").all(test);
  const shown = () => p.byId("ib-root").textContent as string;
  const find = (label: string) => all((n) => n.tagName === "BUTTON" && !n.hidden && (n.getAttribute("aria-label") || n.textContent) === label)[0];
  const click = async (label: string) => { const b = find(label); assert.ok(b, `button ${label} in: ${shown()}`); b.fire("click"); await tick(); };
  /* runs the page's waits of 3 s and more once, and says how long they were */
  const wait = async () => { const due = timers.splice(0).filter((t) => t.on && t.ms >= 3000); due.forEach((t) => t.fn()); await tick(); return due.map((t) => t.ms); };
  const pending = () => timers.filter((t) => t.on && t.ms >= 3000).map((t) => t.ms);
  const gets = (rest: string) => p.calls.filter((c: any) => c.method === "GET" && c.rest.split("?")[0] === rest).length;
  const posts = (rest: string) => p.calls.filter((c: any) => c.method === "POST" && c.rest === rest).length;
  /* nothing is asked again within a minute: every shorter wait is run and no new read of `rest` goes out, and something does wait 60 s or more */
  const slow = async (rest: string) => {
    const before = gets(rest);
    timers.filter((t) => t.on && t.ms >= 3000 && t.ms < 60000).forEach((t) => { t.on = false; t.fn(); });
    await tick();
    assert.equal(gets(rest), before, `${rest} was asked again within a minute`);
    assert.ok(pending().some((v) => v >= 60000), `${rest}: nothing waits to try again: ${pending()}`);
  };
  /* the Broadcast screen opens on its list; where nothing is running, New broadcast opens the form */
  if (screen === "msg-bulk" && find("New broadcast")) await click("New broadcast");
  return { p, all, shown, find, click, wait, slow, pending, gets, posts };
}

test("first load: a 429 says the server's words with Try again, never 'not open', and comes back by itself", async () => {
  for (const route of ["GET inquiries/channels/", "GET inquiries/email/status/", `GET ${C}/`]) {
    const ok = route === "GET inquiries/channels/" ? { body: { messenger_available: true } } : route === `GET ${C}/` ? listed(row("fm_1", "Ana Sample")) : { status: 404 };
    const t = await open({ [route]: [LIMIT, ok] });
    assert.match(t.shown(), new RegExp(WORDS), route);
    assert.doesNotMatch(t.shown(), NOT_OPEN, route);
    assert.ok(t.find("Try again"), route);
    await t.slow(route.slice(4));
    await t.wait();
    assert.match(t.shown(), /Ana Sample/, route);
  }
});

test("first load: a 429 with no words falls back to the page's own", async () => {
  const t = await open({ "GET inquiries/channels/": [{ status: 429, body: {} }] });
  assert.match(t.shown(), /Please try again\./);
  assert.doesNotMatch(t.shown(), NOT_OPEN);
});

test("list: a 429 on the poll keeps the rows, waits 60 s or more, and moves on after the limit clears", async () => {
  const t = await open({ [`GET ${C}/`]: [listed(row("fm_1", "Ana Sample")), LIMIT, LIMIT, listed(row("fm_1", "Ana Sample"), row("fm_2", "Ben Sample"))] });
  await t.wait();
  assert.match(t.shown(), /Ana Sample/);
  await t.slow(`${C}/`);
  await t.wait();
  await t.slow(`${C}/`);
  await t.wait();
  assert.match(t.shown(), /Ben Sample/);
});

test("conversation: a 429 keeps the messages; a first opening says the server's words and opens later", async () => {
  const t = await open({ [`GET ${C}/fm_1/`]: [LIMIT, thread(), LIMIT, thread("A newer one")] });
  t.all((n) => n.getAttribute("data-ref") === "fm_1")[0].fire("click"); await tick();
  assert.match(t.shown(), new RegExp(WORDS));
  assert.ok(t.find("Try again"));
  await t.wait();
  assert.match(t.shown(), /Hi there/);
  await t.wait();
  assert.match(t.shown(), /Hi there/, "kept through the limited poll");
  assert.equal(t.gets(`${C}/fm_1/`), 3);
  await t.slow(`${C}/fm_1/`);
  await t.wait();
  assert.match(t.shown(), /A newer one/);
});

test("running broadcast: a 429 keeps the progress, Stop stays pressable and is sent, and the progress moves on afterwards", async () => {
  const t = await open({ [`GET ${B}/latest/`]: [{ body: { broadcast: broadcast(), messenger_image_available: true } }],
    [`GET ${B}/ibc_1/`]: [LIMIT, LIMIT, { body: broadcast({ sent: 2, waiting: 1 }) }], [`POST ${B}/ibc_1/stop/`]: [LIMIT] }, "msg-bulk");
  await t.wait();
  assert.match(t.shown(), /1 of 3 done/);
  await t.slow(`${B}/ibc_1/`);
  assert.equal(t.find("Stop sending").disabled, false);
  await t.click("Stop sending");
  assert.equal(t.posts(`${B}/ibc_1/stop/`), 1);
  await t.slow(`${B}/ibc_1/`);
  assert.equal(t.find("Stop sending").disabled, false);
  await t.wait();
  await t.wait();
  assert.match(t.shown(), /2 of 3 done/);
});

test("broadcast: a first load that gets a 429 says the server's words with Try again and loads later", async () => {
  const latest = { body: { broadcast: null, messenger_image_available: true } };
  const people = { body: { list_id: "l1", count: 1, max_text: 1999, people: [{ ref: "fm_1", display_name: "Ana Sample", seconds_left: 7200 }], messenger_image_available: true } };
  const cases: [Record<string, unknown[]>, string][] = [[{ [`GET ${B}/latest/`]: [LIMIT, latest], [`GET ${B}/audience/`]: [people] }, `${B}/`], [{ [`GET ${B}/latest/`]: [latest], [`GET ${B}/audience/`]: [LIMIT, people] }, `${B}/audience/`]];
  for (const [routes, asked] of cases) {
    const t = await open(routes, "msg-bulk");
    assert.match(t.shown(), new RegExp(WORDS));
    assert.ok(t.find("Try again"));
    await t.slow(asked);
    await t.wait();
    if (t.find("New broadcast")) await t.click("New broadcast"); /* the list was the limited one: the form opens from it */
    assert.match(t.shown(), /Ana Sample/);
  }
});

test("schedule: a row's 429 keeps the rows and the list still moves on; a first load says the server's words", async () => {
  const list = (it: unknown) => ({ body: { items: [it], next_cursor: null, messenger_image_available: true, max_text: 1999 } });
  const t = await open({ [`GET ${S}/`]: [LIMIT, list(scheduled("sending", { waiting: 2 }))], [`GET ${B}/a/`]: [LIMIT, { body: scheduled("finished", { sent: 3 }) }] }, "msg-schedule");
  assert.match(t.shown(), new RegExp(WORDS));
  await t.slow(`${S}/`);
  await t.wait();
  assert.match(t.shown(), /Sample a/);
  await t.wait();
  assert.match(t.shown(), /Sample a[\s\S]*Sending/);
  await t.slow(`${B}/a/`);
  await t.wait();
  assert.match(t.shown(), /3 \/ 0 \/ 0/);
});

test("schedule: a save followed by a limited list read keeps the rows", async () => {
  const list = { body: { items: [scheduled("cancelled")], next_cursor: null, messenger_image_available: true, max_text: 1999 } };
  const t = await open({ [`GET ${S}/`]: [list, LIMIT, list], [`POST ${S}/`]: [{ body: scheduled("scheduled", { id: "b", scheduled_at: "2099-01-01T00:00:00+00:00" }) }] }, "msg-schedule");
  await t.click("Schedule message");
  const box = t.all((n) => n.tagName === "TEXTAREA")[0]; box.value = "Sample b"; box.fire("input");
  await t.click("Schedule");
  assert.match(t.shown(), /Sample a/);
  await t.slow(`${S}/`);
});

test("Messenger settings: a 429 says the server's words with Try again and loads later", async () => {
  const t = await open({ [`GET ${M}/connection/`]: [LIMIT, { body: { status: "active", page_name: "Sample Page" } }] }, "messenger-settings");
  assert.match(t.shown(), new RegExp(WORDS));
  assert.ok(t.find("Try again"));
  await t.slow(`${M}/connection/`);
  await t.wait();
  assert.match(t.shown(), /Sample Page/);
});
