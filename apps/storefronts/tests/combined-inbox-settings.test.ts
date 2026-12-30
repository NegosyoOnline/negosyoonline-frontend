/* The combined Inbox (ClickUp z8uq9n1kk7): Messenger settings inside the TWCako dashboard, with the real page scripts. The proxy is faked; no Facebook call. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { page, tick } from "./combined-inbox-screen.mjs";

const SCRIPTS = ["store-inbox-ticket.js", "owner-dash.js", "store-inbox-screens.js", "store-inbox-messenger.js"];
const M = "inquiries/messenger";
const conn = (status: string, more: Record<string, unknown> = {}) => ({ body: { status, page_id: null, page_name: null, connected_at: null, pick_pending: false, ...more } });
const active = conn("active", { page_id: "101", page_name: "Sample <b>Page</b>" });

async function open(routes: Record<string, unknown[]>, o: { search?: string; hash?: string; open?: string[] } = {}) {
  const p = page({ scripts: SCRIPTS, routes, search: o.search ?? "?screen=messenger-settings", hash: o.hash ?? "" });
  const shown: number[] = [];
  p.window.NOInboxScreens.start({ open: o.open ?? ["sms", "messenger"], broadcast: false, showList: () => shown.push(1) });
  await tick();
  return { ...p, shown };
}

test("not connected: the chip, the words and Connect; start/ answers a Facebook address and only that is opened", async () => {
  const p = await open({ [`GET ${M}/connection/`]: [conn("unset")], [`POST ${M}/start/`]: [{ body: { url: "https://www.facebook.com/dialog/oauth?x=1" } }] });
  assert.match(p.text(), /Back to Inbox[\s\S]*Facebook Messenger[\s\S]*Not connected[\s\S]*Connect your Facebook Page to receive and answer Messenger messages in your Inbox\./);
  await p.press("Connect Facebook Page");
  assert.deepEqual(p.opened, ["https://www.facebook.com/dialog/oauth?x=1"]);
});

test("ticket rule 6: a start/ address that does not begin with https://www.facebook.com/ is never opened", async () => {
  for (const url of ["http://www.facebook.com/x", "https://www.facebook.com.evil.test/x", "https://evil.test/https://www.facebook.com/", "javascript:alert(1)", "//www.facebook.com/x", "", 5]) {
    const p = await open({ [`GET ${M}/connection/`]: [conn("unset")], [`POST ${M}/start/`]: [{ body: { url } }] });
    await p.press("Connect Facebook Page");
    assert.deepEqual(p.opened, [], String(url));
    assert.match(p.text(), /We could not connect your Facebook Page\. Please try again\./);
    assert.equal(p.button("Connect Facebook Page").disabled, false);
  }
});

test("ticket rule 5: the ticket is sent once, to finish/, in the body; never stored, logged or in an address", async () => {
  const p = await open({
    [`POST ${M}/finish/`]: [{ body: { items: [{ id: "101", name: "Sample Page" }] } }],
    [`GET ${M}/connection/`]: [conn("unset", { pick_pending: true })],
  }, { search: "", hash: "#messenger_ticket=TICKET-abc123", open: ["sms"] });
  assert.equal(p.location.hash, "");
  assert.equal(p.location.search, "?screen=messenger-settings");
  assert.deepEqual(p.calls.filter((c) => c.rest === `${M}/finish/`).map((c) => [c.method, c.body]), [["POST", { ticket: "TICKET-abc123" }]]);
  assert.match(p.text(), /Choose the Facebook Page to connect\./);
  p.window.NOInboxScreens.close();
  p.window.NOInboxScreens.open("messenger-settings");
  await tick();
  assert.equal(p.calls.filter((c) => c.rest.includes("finish")).length, 1, "not sent again");
  assert.doesNotMatch(JSON.stringify([p.calls.map((c) => c.rest), p.stored, p.logged, p.location.search, p.location.hash, p.text()]), /TICKET-abc123/);
});

test("ticket rule 5: finish/ that fails or does not answer is not tried again, and says so", async () => {
  for (const [reply, words] of [["offline", /We could not connect your Facebook Page/], [{ status: 409, body: { error: { code: "ticket_expired", message: "Connect to Facebook again to pick a Page." } } }, /Connect to Facebook again to pick a Page\./]] as const) {
    const p = await open({ [`POST ${M}/finish/`]: [reply], [`GET ${M}/connection/`]: [conn("unset")] }, { search: "", hash: "#messenger_ticket=TICKET-abc123" });
    assert.match(p.text(), words);
    assert.ok(p.button("Connect Facebook Page"));
    assert.equal(p.calls.filter((c) => c.rest.includes("finish")).length, 1);
  }
});

test("an error return says the plain line for its code, and a code nobody knows says the general one", async () => {
  for (const [code, words] of [["cancelled", /The Facebook connection was cancelled\. Nothing was changed\./], ["no_pages", /We found no Facebook Page that you manage/], ["zzz", /We could not connect your Facebook Page\. Please try again\./]] as const) {
    const p = await open({ [`GET ${M}/connection/`]: [conn("unset")] }, { search: "", hash: `#messenger_error=${code}` });
    assert.match(p.text(), words);
    assert.equal(p.calls.filter((c) => c.method === "POST").length, 0);
  }
});

test("pick a Page: the house dropdown, Connect waits for a choice, then the connected card; Page names are text", async () => {
  const combos: unknown[] = [];
  const p = page({ scripts: SCRIPTS, search: "?screen=messenger-settings", routes: {
    [`GET ${M}/connection/`]: [conn("unset", { pick_pending: true })],
    [`GET ${M}/pages/`]: [{ body: { items: [{ id: "101", name: "Sample <b>Page</b>" }] } }],
    [`POST ${M}/connect/`]: [active],
  }, extra: { NOStoreInbox: { combo: (...a: unknown[]) => combos.push(a), hide() {} } } });
  p.window.NOInboxScreens.start({ open: ["messenger"], showList() {} });
  await tick();
  assert.equal(combos.length, 1);
  const select = p.byId("cb-page");
  assert.deepEqual(select.children.map((o: { textContent: string }) => o.textContent), ["Facebook Page", "Sample <b>Page</b>"]);
  assert.equal(p.button("Connect").disabled, true);
  select.value = "101"; select.fire("change");
  assert.equal(p.button("Connect").disabled, false);
  await p.press("Connect");
  assert.deepEqual(p.calls.at(-1), { method: "POST", rest: `${M}/connect/`, body: { page_id: "101" } });
  assert.match(p.text(), /Connected[\s\S]*Connected Page: Sample <b>Page<\/b>Messages sent to this Page show in your Inbox as Facebook Messenger\./);
});

test("Disconnect asks in a centred popup, focus on Keep connected; Esc and the backdrop keep it; Disconnect sends one POST", async () => {
  const p = await open({ [`GET ${M}/connection/`]: [active], [`POST ${M}/disconnect/`]: [{ status: 204 }] });
  const dialog = () => p.app.querySelector(".ss-dialog");
  await p.press("Disconnect");
  assert.equal(dialog().getAttribute("role"), "dialog");
  assert.equal(dialog().getAttribute("aria-modal"), "true");
  assert.match(dialog().textContent, /Disconnect this Page\?New Messenger messages will stop arriving in your Inbox\. Your past conversations stay\./);
  assert.equal((p.document.activeElement as unknown as { textContent: string }).textContent, "Keep connected");
  dialog().fire("keydown", { key: "Tab", preventDefault() {} });
  assert.equal((p.document.activeElement as unknown as { textContent: string }).textContent, "Disconnect");
  dialog().fire("keydown", { key: "Escape", preventDefault() {}, stopPropagation() {} });
  assert.equal(dialog(), null);
  assert.equal(p.calls.filter((c) => c.method === "POST").length, 0);
  await p.press("Disconnect");
  dialog().all((n: { textContent: string; tagName: string }) => n.tagName === "BUTTON" && n.textContent === "Disconnect")[0].fire("click");
  await tick();
  assert.deepEqual(p.calls.filter((c) => c.method === "POST").map((c) => c.rest), [`${M}/disconnect/`]);
  assert.match(p.text(), /Not connected[\s\S]*Connect Facebook Page/);
});

test("a stopped connection says Needs reconnecting with Reconnect; a 404 says it is not open here; a failed read offers Try again", async () => {
  const bad = await open({ [`GET ${M}/connection/`]: [conn("invalid", { page_name: "Sample Page" })] });
  assert.match(bad.text(), /Needs reconnecting[\s\S]*The connection to Sample Page stopped working\. Connect it again to receive and answer Messenger messages\.Reconnect/);
  const closed = await open({ [`GET ${M}/connection/`]: [{ status: 404 }] });
  assert.match(closed.text(), /Facebook Messenger[\s\S]*not open for this store/);
  const down = await open({ [`GET ${M}/connection/`]: ["offline", conn("unset")] });
  await down.press("Try again");
  assert.match(down.text(), /Connect Facebook Page/);
});

test("a screen of a channel that is not open, or an unknown one, is the list; Back to Inbox returns to the list", async () => {
  for (const search of ["?screen=messenger-settings", "?screen=nope"]) {
    const p = await open({}, { search, open: ["sms"] });
    assert.equal(p.shown.length, 1);
    assert.equal(p.calls.length, 0);
    assert.equal(p.location.search, "");
  }
  const p = await open({ [`GET ${M}/connection/`]: [active] });
  assert.equal(p.app.classList.contains("so-sms"), true);
  await p.press("Back to Inbox");
  assert.equal(p.shown.length, 1);
  assert.equal(p.app.classList.contains("so-inbox"), true);
  assert.equal(p.app.classList.contains("so-sms"), false);
  assert.equal(p.location.search, "");
});

test("a fragment change on the open page (another site can cause one) opens nothing and posts nothing", async () => {
  const p = await open({}, { search: "", open: ["sms", "messenger"] });
  assert.equal(p.shown.length, 1);
  await p.hashchange("#messenger_error=cancelled");
  await p.hashchange("#messenger_ticket=abc");
  assert.equal(p.calls.length, 0);
  assert.equal(p.shown.length, 1);
  assert.doesNotMatch(p.text(), /Facebook connection was cancelled/);
  assert.equal(p.location.hash, "");
});
