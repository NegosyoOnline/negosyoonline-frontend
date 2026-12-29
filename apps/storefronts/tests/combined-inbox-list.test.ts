/* The combined Inbox (ClickUp z8uq9n1kk7): the list with its one channel button, run with the real page scripts over a fake proxy. All data is made up. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { page, tick } from "./combined-inbox-screen.mjs";

const SCRIPTS = ["owner-dash.js", "store-sms-text.js", "store-email-compose.js", "store-inbox.js", "store-inbox-screens.js", "store-inbox-messenger.js", "store-inbox-hub.js"];
const item = (ref: string, channel: string, name: string, more: Record<string, unknown> = {}) => ({ ref, channel, display_name: name, snippet: "hello " + channel, updated_at: "2026-12-29T01:00:00Z", unread: false, status: "open", ...more });
const ROWS = [item("fm_1", "messenger", "<i>Maria</i>"), item("sm_1", "sms", "Jose"), item("em_1", "email", "Ana")];

function routes(channels: Record<string, unknown> = {}, list: unknown[] = [{ body: { items: ROWS, stored_next_cursor: null, unread_total: 0 } }], email = true) {
  return {
    "GET inquiries/channels/": [{ body: { sms_available: true, sms_enabled: true, messenger_available: true, ...channels } }],
    "GET inquiries/email/status/": [email ? { body: { available: true } } : { status: 404 }],
    "GET inquiries/conversations/": list,
    "GET inquiries/unread/": [{ body: { count: 0 } }],
  } as Record<string, unknown[]>;
}

async function open(r: Record<string, unknown[]> = routes(), search = "") {
  const p = page({ scripts: SCRIPTS, routes: r, search, extra: {} });
  p.window.NOStoreInboxHub.show(new URLSearchParams(search).get("tab") ?? "");
  await tick();
  return p;
}
const reads = (p: Awaited<ReturnType<typeof open>>) => p.calls.filter((c) => c.rest.startsWith("inquiries/conversations/?")).map((c) => new URLSearchParams(c.rest.split("?")[1]));
const rows = (p: Awaited<ReturnType<typeof open>>) => p.app.all((n: { attrs: Record<string, string> }) => !!n.attrs["data-ref"]).map((n: { getAttribute: (k: string) => string }) => n.getAttribute("data-ref"));
const line = (p: Awaited<ReturnType<typeof open>>) => { const l = p.byId("cb-only"); return l && !l.hidden ? l.textContent : ""; };
const channel = (p: Awaited<ReturnType<typeof open>>) => p.byId("ib-b-channel");
const press = async (n: { fire: (t: string) => void }) => { n.fire("click"); await tick(); };

test("All is read as channel=all and shows the three channels together, names as text, the button right after Search", async () => {
  const p = await open();
  assert.equal(reads(p)[0].get("channel"), "all");
  assert.deepEqual(rows(p), ["fm_1", "sm_1", "em_1"]);
  assert.match(p.text(), /<i>Maria<\/i>/);
  assert.equal(p.byId("ib-frow").children[1], channel(p));
  assert.equal(channel(p).getAttribute("aria-label"), "Showing all channels");
  assert.equal(line(p), "");
  assert.equal(p.byId("ib-b-select"), null);
});

test("each press: SMS only, Messenger only, Email only, All again; the line names it and focus stays on the button", async () => {
  const p = await open();
  for (const [label, ch, tab] of [["SMS only", "sms", "?tab=sms"], ["Messenger only", "messenger", "?tab=messenger"], ["Email only", "email", "?tab=email"], ["Showing all channels", "all", ""]]) {
    await press(channel(p));
    assert.equal(channel(p).getAttribute("aria-label"), label);
    assert.equal(reads(p).at(-1)!.get("channel"), ch);
    assert.equal(line(p), ch === "all" ? "" : label);
    assert.equal(p.location.search, tab);
    assert.equal(p.document.activeElement, channel(p));
  }
});

test("Select sits on the channel line under SMS only and Email only, never in the icon row while there is a channel button", async () => {
  const p = await open();
  for (const has of [true, false, true, false]) {
    await press(channel(p));
    const select = p.byId("ib-b-select");
    assert.equal(!!select, has, channel(p).getAttribute("aria-label"));
    if (select) assert.equal(select.parentNode, p.byId("cb-only"));
  }
  assert.ok(p.byId("ib-frow").children.length <= 6);
});

test("a closed channel is skipped; with one channel there is no button, no line, and Select stays in the icon row", async () => {
  const two = await open(routes({ messenger_available: false }));
  await press(channel(two));
  await press(channel(two));
  assert.equal(channel(two).getAttribute("aria-label"), "Email only");
  const one = await open(routes({ messenger_available: false }, undefined, false));
  assert.equal(reads(one)[0].get("channel"), "sms");
  assert.equal(channel(one), null);
  assert.equal(one.byId("cb-only"), null);
  assert.equal(one.byId("ib-b-select").parentNode, one.byId("ib-frow"));
});

test("old links open their channel; an unknown or closed one opens All", async () => {
  for (const [search, ch] of [["?tab=sms", "sms"], ["?tab=email", "email"], ["?tab=messenger", "messenger"], ["?tab=zzz", "all"]]) {
    assert.equal(reads(await open(routes(), search))[0].get("channel"), ch, search);
  }
  const p = await open(routes({ messenger_available: false }), "?tab=messenger");
  assert.equal(reads(p)[0].get("channel"), "all");
  assert.equal(p.location.search, "");
});

test("the Unread filter stays through a channel press and a trip to a screen and back", async () => {
  const r = routes();
  r["GET inquiries/messenger/connection/"] = [{ body: { status: "unset" } }];
  const p = await open(r);
  await press(p.byId("ib-b-read"));
  assert.equal(line(p), "Unread only");
  await press(channel(p));
  assert.equal(line(p), "SMS only, unread only");
  assert.equal(reads(p).at(-1)!.get("unread"), "1");
  p.window.NOInboxScreens.open("messenger-settings");
  await tick();
  await p.press("Back to Inbox");
  assert.equal(line(p), "SMS only, unread only");
  assert.equal(reads(p).at(-1)!.get("unread"), "1");
});

test("an empty channel can still be left: the button stays beside Refresh", async () => {
  const p = await open(routes({}, [{ body: { items: [], stored_next_cursor: null, unread_total: 0 } }]));
  assert.match(p.text(), /No messages yet[\s\S]*When a customer messages your store/);
  assert.match(p.text(), /Start a conversation[\s\S]*Send a new SMS or email\./);
  await press(channel(p));
  assert.equal(channel(p).getAttribute("aria-label"), "SMS only");
});

test("New message offers SMS and Email in a menu; Messenger only has no New message", async () => {
  const p = await open();
  await press(p.byId("ib-newtext-btn"));
  const menu = p.byId("ib-newtext-btn-menu");
  assert.equal(menu.getAttribute("role"), "menu");
  assert.deepEqual(menu.children.map((c: { textContent: string }) => c.textContent), ["SMS", "Email"]);
  menu.parentNode.fire("keydown", { key: "Escape" });
  assert.equal(p.byId("ib-newtext-btn-menu"), null);
  await press(channel(p)); await press(channel(p));
  assert.equal(p.byId("ib-newtext-btn"), null);
});

test("a Messenger page that needs connecting does not hide texts and emails; with connect_here its button opens the settings screen", async () => {
  const r = routes({ messenger_connection: "invalid", messenger_connect_here: true });
  r["GET inquiries/messenger/connection/"] = [{ body: { status: "invalid", page_name: "Sample Page" } }];
  const p = await open(r);
  assert.deepEqual(rows(p), ["fm_1", "sm_1", "em_1"]);
  assert.match(p.text(), /The connection to your Facebook Page stopped working/);
  await p.press("Reconnect");
  assert.match(p.text(), /Back to Inbox[\s\S]*Needs reconnecting/);
  assert.equal(p.opened.length, 0);
});

test("a backend without channel=all shows the list's load error, never a read without a channel", async () => {
  const p = await open(routes({}, [{ status: 422, body: { error: { code: "invalid_channel", message: "x" } } }]));
  assert.match(p.text(), /We couldn't load your conversations/);
  assert.ok(reads(p).every((q) => q.get("channel") === "all"));
});

/* One failed or closed channel must not take the channel button with it (SCOPE.md section 5). */
const listOk = { body: { items: ROWS, stored_next_cursor: null, unread_total: 0 } };
const still = (p: Awaited<ReturnType<typeof open>>, label: string) => {
  assert.ok(channel(p), "the channel button is still there");
  assert.equal(channel(p).getAttribute("aria-label"), label);
};

test("a channel whose list fails keeps the button, with the focus on it, and a press reaches the next channel", async () => {
  const p = await open(routes({}, [listOk, listOk, listOk, { status: 500 }, listOk]));
  for (let i = 0; i < 3; i++) await press(channel(p));
  assert.match(p.text(), /We couldn't load your conversations/);
  still(p, "Email only");
  assert.equal(p.document.activeElement, channel(p));
  await press(channel(p));
  still(p, "Showing all channels");
  assert.deepEqual(rows(p), ["fm_1", "sm_1", "em_1"]);
});

test("a channel closed at its gate says so and keeps the button", async () => {
  const r = routes();
  r["GET inquiries/email/status/"] = [{ body: { available: true } }, { status: 404 }];
  const p = await open(r, "?tab=email");
  assert.match(p.text(), /Email is not available yet/);
  still(p, "Email only");
  await press(channel(p));
  still(p, "Showing all channels");
  assert.deepEqual(rows(p), ["fm_1", "sm_1", "em_1"]);
});

test("texts closed while the page is open: the SMS view says so, keeps the button, and a press reaches Messenger", async () => {
  const r = routes();
  r["GET inquiries/channels/"] = [{ body: { sms_available: true, messenger_available: true } }, { body: { sms_available: true, messenger_available: true } }, { body: { sms_available: false, messenger_available: true } }];
  const p = await open(r);
  await press(channel(p));
  assert.match(p.text(), /SMS is not available yet/);
  assert.doesNotMatch(p.text(), /Send New SMS/);
  still(p, "SMS only");
  assert.equal(p.document.activeElement, channel(p));
  await press(channel(p));
  still(p, "Messenger only");
  assert.equal(reads(p).at(-1)!.get("channel"), "messenger");
});

test("a list the account may not read keeps the button and shows the server's words", async () => {
  const p = await open(routes({}, [listOk, { status: 403, body: { error: { code: "billing_only", message: "Your plan needs attention." } } }, listOk]));
  await press(channel(p));
  assert.match(p.text(), /The inbox is not open for you[\s\S]*Your plan needs attention\./);
  still(p, "SMS only");
  await press(channel(p));
  still(p, "Messenger only");
  assert.deepEqual(rows(p), ["fm_1"]);
});

/* F10: a Facebook return is not lost when both channel reads fail. */
const bothFail = () => ({ "GET inquiries/channels/": ["offline"], "GET inquiries/email/status/": [{ status: 503 }], "GET inquiries/messenger/connection/": [{ body: { status: "unset" } }] }) as Record<string, unknown[]>;
async function returned(hash: string) {
  const p = page({ scripts: ["store-inbox-ticket.js", ...SCRIPTS], routes: bothFail(), hash });
  p.window.NOStoreInboxHub.show("");
  await tick();
  return p;
}

test("a Facebook return opens Messenger settings even when both channel reads fail", async () => {
  const p = await returned("#messenger_error=cancelled");
  assert.match(p.text(), /The Facebook connection was cancelled/);
  assert.doesNotMatch(p.text(), /The Inbox is not available yet/);
  await p.press("Back to Inbox");
  assert.match(p.text(), /The Inbox is not available yet/);
});

test("without a pending return the answer is as before when both channel reads fail", async () => {
  const p = await returned("");
  assert.match(p.text(), /The Inbox is not available yet/);
  assert.equal(p.calls.length, 2);
});
