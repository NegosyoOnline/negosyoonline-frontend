/* The combined Inbox (ClickUp z8uq9n1kk7, part 5): the three header icons and the SMS and Email Marketing screens inside the card, with the real page scripts over a fake proxy. */
/* eslint-disable @typescript-eslint/no-explicit-any -- the made-up DOM of tests/dom.mjs has no types */
import assert from "node:assert/strict";
import { test } from "node:test";
import { COMBINED_INBOX_SCRIPTS, INBOX_SCRIPTS } from "../src/views/sante/owner.ts";
import { page, tick } from "./combined-inbox-screen.mjs";

const SCRIPTS = ["owner-dash.js", "store-sms-text.js", "store-email-compose.js", "store-inbox.js", "store-sms-bulk.js", "store-sms-schedule.js", "store-sms.js", "store-email-bulk.js", "store-email-schedule.js",
  "store-email.js", "store-inbox-screens.js", "store-inbox-marketing.js", "store-inbox-messenger.js", "store-inbox-hub.js"];

type Open = { channels?: Record<string, unknown>; email?: boolean; search?: string; hash?: string };
async function open(o: Open = {}) {
  const routes: Record<string, unknown[]> = {
    "GET inquiries/channels/": [{ body: { sms_available: true, sms_enabled: true, messenger_available: true, ...o.channels } }],
    "GET inquiries/email/status/": [o.email === false ? { status: 404 } : { body: { available: true, reply_ready: true } }],
    "GET inquiries/email/settings/": [{ body: { from_name: "Sample Store", from_address: "hi@inbox.example.test", ready: true } }],
    "GET inquiries/conversations/": [{ body: { items: [], stored_next_cursor: null, unread_total: 0 } }],
    "GET inquiries/unread/": [{ body: { count: 0 } }],
    "GET inquiries/sms/bulk/status/": [{ status: 404 }],
    "GET sms-gateway/": [{ status: 404 }],
  };
  const p = page({ scripts: SCRIPTS, routes, search: o.search ?? "", hash: o.hash ?? "" });
  p.window.NOStoreInboxHub.show(new URLSearchParams(o.search ?? "").get("tab") ?? "");
  await tick();
  return p;
}
type Page = Awaited<ReturnType<typeof open>>;
type El = { textContent: string; getAttribute: (k: string) => string | null; fire: (t: string, e?: Record<string, unknown>) => unknown; classList: { contains: (c: string) => boolean }; all: (t: (n: El) => boolean) => El[] };
const head = (p: Page, key: string) => p.byId("cb-h-" + key);
const press = async (n: El) => { n.fire("click"); await tick(); };
const menuItems = (p: Page) => p.byId("cb-tools").all((n: El) => n.getAttribute("role") === "menuitem") as El[];
const choose = async (p: Page, key: string, label: string) => { await press(head(p, key)); await press(menuItems(p).find((o) => o.textContent === label)!); };

test("the combined page loads the marketing scripts after the list and before the screens; the plain Inbox page loads none of them", () => {
  const at = (f: string) => COMBINED_INBOX_SCRIPTS.indexOf("js/" + f);
  for (const f of SCRIPTS) assert.ok(at(f) >= 0, f);
  for (const f of ["store-sms-bulk.js", "store-sms-schedule.js", "store-sms.js", "store-email-bulk.js", "store-email-schedule.js", "store-email.js"]) {
    assert.ok(at(f) > at("store-inbox.js") && at(f) < at("store-inbox-marketing.js"), f);
    assert.ok(!INBOX_SCRIPTS.includes("js/" + f), f);
  }
  assert.ok(at("store-inbox-marketing.js") < at("store-inbox-hub.js"));
  assert.ok(!COMBINED_INBOX_SCRIPTS.some((f) => f.endsWith("-boot.js") && f !== "js/store-inbox-boot.js"));
});

test("three header icons; a menu lists its open channels in the order SMS, Messenger, Email", async () => {
  const p = await open();
  assert.deepEqual(p.byId("cb-tools").all((n: El) => n.classList.contains("cb-hbtn")).map((b: El) => b.getAttribute("aria-label")), ["Broadcast", "Schedule", "Settings"]);
  await press(head(p, "settings"));
  assert.equal(head(p, "settings").getAttribute("aria-expanded"), "true");
  assert.deepEqual(menuItems(p).map((o) => o.textContent), ["SMS", "Messenger", "Email"]);
  assert.equal(p.document.activeElement, menuItems(p)[0]);
  await press(head(p, "settings"));
  assert.equal(menuItems(p).length, 0);
  assert.equal(head(p, "settings").getAttribute("aria-expanded"), "false");
});

test("the menu by keyboard: arrows move, Escape closes back to the icon, Tab closes, a click outside closes", async () => {
  const p = await open();
  await press(head(p, "schedule"));
  const wrap = head(p, "schedule").parentNode;
  wrap.fire("keydown", { key: "ArrowDown" });
  assert.equal(p.document.activeElement, menuItems(p)[1]);
  wrap.fire("keydown", { key: "ArrowUp" });
  wrap.fire("keydown", { key: "ArrowUp" });
  assert.equal(p.document.activeElement, menuItems(p).at(-1));
  wrap.fire("keydown", { key: "Escape" });
  assert.equal(menuItems(p).length, 0);
  assert.equal(p.document.activeElement, head(p, "schedule"));
  await press(head(p, "schedule"));
  wrap.fire("keydown", { key: "Tab" });
  assert.equal(menuItems(p).length, 0);
  await press(head(p, "schedule"));
  (p.document as any).fire("click", { target: p.byId("ib-root") });
  assert.equal(menuItems(p).length, 0);
});

test("a closed channel is out of the menus; one channel opens directly, with no menu", async () => {
  const two = await open({ email: false });
  await press(head(two, "settings"));
  assert.deepEqual(menuItems(two).map((o) => o.textContent), ["SMS", "Messenger"]);
  const one = await open({ email: false, channels: { messenger_available: false } });
  assert.equal(head(one, "broadcast").getAttribute("aria-haspopup"), null);
  await press(head(one, "broadcast"));
  assert.equal(menuItems(one).length, 0);
  assert.match(one.location.search, /screen=sms-bulk/);
});

test("a screen replaces the list inside the card, wears its sheet's class, marks its icon, and Back returns with the channel kept", async () => {
  const p = await open({ search: "?tab=sms" });
  await choose(p, "broadcast", "SMS");
  assert.equal(p.location.search, "?tab=sms&screen=sms-bulk");
  assert.ok(p.app.classList.contains("so-sms") && !p.app.classList.contains("so-inbox") && !p.app.classList.contains("ib-fixed"));
  assert.match(p.text(), /Back to Inbox[\s\S]*Bulk SMS is not available yet/);
  assert.equal(head(p, "broadcast").getAttribute("aria-current"), "true");
  assert.equal(head(p, "settings").getAttribute("aria-current"), null);
  const reads = p.calls.filter((c) => c.rest.startsWith("inquiries/conversations/")).length;
  await choose(p, "settings", "Email");
  assert.ok(p.app.classList.contains("so-email") && !p.app.classList.contains("so-sms"));
  assert.match(p.text(), /Email sender/);
  assert.doesNotMatch(p.text(), /Bulk SMS/);
  assert.equal(p.text().match(/Back to Inbox/g)!.length, 1);
  assert.equal(head(p, "settings").getAttribute("aria-current"), "true");
  assert.equal(head(p, "broadcast").getAttribute("aria-current"), null);
  assert.equal(p.calls.filter((c) => c.rest.startsWith("inquiries/conversations/")).length, reads, "the list is not drawn under a screen");
  await press(p.button("Back to Inbox")!);
  assert.ok(p.app.classList.contains("so-inbox") && !p.app.classList.contains("so-email"));
  assert.equal(p.location.search, "?tab=sms");
  assert.equal(p.byId("ib-b-channel").getAttribute("aria-label"), "SMS only");
  assert.equal(head(p, "settings").getAttribute("aria-current"), null);
});

test("each of the six addresses opens its screen; a closed channel's address and an unknown one open the list", async () => {
  for (const [key, words] of [["sms-bulk", /Bulk SMS/], ["sms-schedule", /Schedule SMS/], ["sms-settings", /Text messages \(SMS\)/], ["email-settings", /Email sender/]] as const) {
    const p = await open({ search: "?screen=" + key });
    assert.match(p.text(), words, key);
    assert.match(p.text(), /Back to Inbox/);
  }
  for (const key of ["email-bulk", "email-schedule"]) assert.match((await open({ search: "?screen=" + key })).text(), /Back to Inbox/, key);
  for (const o of [{ search: "?screen=email-bulk", email: false }, { search: "?screen=nope" }]) {
    const p = await open(o);
    assert.doesNotMatch(p.text(), /Back to Inbox/);
    assert.equal(p.location.search, "");
  }
});

test("an old #inbox address, which the redirect keeps, opens the SMS list", async () => {
  const p = await open({ search: "?screen=sms-bulk", hash: "#inbox" });
  assert.doesNotMatch(p.text(), /Back to Inbox/);
  assert.equal(p.location.search + p.location.hash, "?tab=sms");
  assert.equal(p.byId("ib-b-channel").getAttribute("aria-label"), "SMS only");
});

test("leaving the SMS Setting screen takes its popup with it", async () => {
  const p = await open({ search: "?screen=sms-settings" });
  const slot = (p.document as any).createElement("div"); slot.setAttribute("id", "ss-dialog"); p.byId("view-inbox").appendChild(slot);
  slot.appendChild((p.document as any).createElement("div"));
  await choose(p, "settings", "Email");
  assert.equal(slot.children.length, 0);
});

test("header tooltips: words from the label, shut while the menu is open, and a list redraw keeps them", async () => {
  const p = await open();
  const tip = () => p.byId("cb-h-settings-tip");
  head(p, "settings").fire("mouseenter");
  assert.equal(tip().textContent, "Settings");
  assert.ok(tip().classList.contains("is-open"));
  assert.equal(head(p, "settings").getAttribute("title"), null);
  await press(head(p, "settings"));
  assert.ok(!tip().classList.contains("is-open"));
  head(p, "settings").fire("focus");
  assert.ok(!tip().classList.contains("is-open"));
  await press(head(p, "settings"));
  p.byId("ib-b-channel").fire("click"); await tick();
  assert.ok(tip(), "still on the page");
});

test("the SMS screens name the header menu, not the dashboard's, where no phone is paired", async () => {
  const p = await open();
  const window = p.window, document = p.document as any;
  const bulk = window.NOStoreSmsBulk;
  assert.equal(bulk.util.noLine(), "Pair your phone in Settings → SMS to text many members.");
  document.getElementById("pp-dash-store-inbox").removeAttribute("data-combined");
  assert.equal(bulk.util.noLine(), "Pair your phone in Settings → SMS Gateway to text many members.");
});
