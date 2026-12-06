/* The distributor SMS Marketing pages (ClickUp z8uq9mn1rd): the gating of every /dashboard/sms/* page, the proxy's allow-list
   and passthrough (Django faked), and the ported page helpers (the scripts run in a bare vm context). */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { smsApi, smsMoved, smsPage } from "../src/lib/sms-flow.ts";
import { PASS, planOf, queryOf } from "../src/lib/member-sms.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);

type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    calls.push({ path: route, body: init.body === undefined ? {} : JSON.parse(String(init.body)) });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>, url: string, init: RequestInit = {}, token = TOKEN): Dash {
  const request = new Request(url, init);
  return {
    site: SITE, now: new Date("2026-12-01T00:00:00Z"), appUrl: "",
    call: { request, host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const member = (extra: Record<string, unknown>): Reply => ({ status: 200, body: { member: { id: "m1", full_name: "Ana Santos", email: "a@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, ...extra } } });
const DIST = member({ membership_type: "distributor", capabilities: { sms_marketing: true } });
const PLAIN = member({ membership_type: "member", capabilities: { sms_marketing: false } });
const NOPACK: Reply = { status: 200, body: { pack: null, registration: null } };

test("a distributor with SMS Marketing gets every page, with the member chrome and the ported scripts", async () => {
  for (const [tab, title] of [["", "SMS Marketing"], ["bulk", "Bulk SMS"], ["schedule", "Schedule SMS"]] as const) {
    const f = fake({ "member/me": [DIST], "member/pack": [NOPACK] });
    const res = await smsPage(dashOf(f, "http://www.santetest.com/dashboard/partnership/sms/" + (tab ? `?tab=${tab}` : "")));
    assert.equal(res.status, 200);
    const page = await res.text();
    assert.match(page, new RegExp(`<title>${title} \\|`));
    assert.match(page, new RegExp(`id="view-inbox"[^>]*data-tab="${tab}"`));
    assert.match(page, /js\/sms-dash\.js\?v=[0-9a-f]{8}/);
    // inside the Partnership frame (PARTNER-UI-UPDATE-1-FIX-1): the rank hero, the vertical menu with SMS Marketing current, the card, the frame's script and sheet first
    assert.match(page, /class="pd md-plain phq" data-md-page="partnership-sms"/);
    assert.match(page, /<a class="sec-tab active" href="\/dashboard\/partnership\/sms\/" aria-current="page" data-phq="sms-tab">/);
    assert.match(page, /class="phq-card phq-store"/);
    assert.ok(page.indexOf("pack-partnership.js") < page.indexOf("sms-dash.js") && page.indexOf("pack-partnership.css") < page.indexOf("pack-sms.css"));
    assert.doesNotMatch(page, /Settings<\/button><\/div><\/section>[^]*ib-tab-settings|data-ch="settings"/);
    assert.ok(page.indexOf("sms-inbox.js") < page.indexOf("sms-boot.js"));
    assert.doesNotMatch(page, /<script>[^<]/); // no inline script
  }
});

test("a member without sms_marketing goes to Home from every page, and nothing else is read", async () => {
  for (const kind of ["sms", "bulk", "schedule"]) {
    const f = fake({ "member/me": [PLAIN] });
    const d = dashOf(f, "http://www.santetest.com/dashboard/x/");
    const res = await smsPage(d);
    assert.equal(res.status, 303);
    assert.equal(res.headers.get("location"), "/dashboard/");
    assert.deepEqual(f.calls.map((c) => c.path), ["member/me"]);
  }
  const old = fake({ "member/me": [member({})] }); // an older API answer: no capabilities at all
  assert.equal((await smsPage(dashOf(old, "http://www.santetest.com/dashboard/partnership/sms/"))).headers.get("location"), "/dashboard/");
});

test("the member Contacts page /dashboard/contacts/ is gone: no route file, no handler, no page constants (CONTACTS-REMOVE, z8uq9mqbb9)", async () => {
  const root = path.join(import.meta.dirname, "..");
  assert.equal(existsSync(path.join(root, "src", "app", "dashboard", "contacts")), false); // no route: the path answers 404 like any unknown dashboard path
  const flow = await import("../src/lib/sms-flow.ts");
  assert.equal("contactsPage" in flow, false);
  const views = await import("../src/views/sante/sms.ts");
  for (const gone of ["CONTACTS_PATH", "CONTACTS_SCRIPTS", "contactsContent"]) assert.equal(gone in views, false, gone);
  assert.doesNotMatch(readFileSync(path.join(root, "public", "assets", "sante", "js", "sms-boot.js"), "utf8"), /view-contacts/);
  // what New SMS and Bulk SMS use stays: the Add contact dialog and the contacts/groups proxy routes
  assert.match(readFileSync(path.join(root, "public", "assets", "sante", "js", "sms-contacts.js"), "utf8"), /window\.NOContacts = \{[^}]*addDialog/);
  assert.equal(planOf("GET", ["contacts", "groups"], {}, {})?.path, "groups");
});

test("signed out goes to the store home; a rejected order goes to My Purchases", async () => {
  const f = fake({});
  const res = await smsPage(dashOf(f, "http://www.santetest.com/dashboard/partnership/sms/", {}, ""));
  assert.equal(res.headers.get("location"), "/");
  const g = fake({ "member/me": [DIST], "member/pack": [{ status: 200, body: { pack: { order_number: "SP-1", payment_status: "rejected", payment_label: "Needs attention", method_label: "Bank transfer", price_centavos: 100, tone: "att", benefits_off: true, proofs: [], lock: { reason_label: "Amount does not match", other_text: "", resubmitted: false, accounts: [] } }, registration: null } }] });
  const locked = await smsPage(dashOf(g, "http://www.santetest.com/dashboard/partnership/sms/"));
  assert.equal(locked.status, 303);
  assert.notEqual(locked.headers.get("location"), "/dashboard/partnership/sms/");
});

const plan = (method: string, path: string, query: Record<string, string> = {}, body: unknown = {}) => planOf(method, path.split("/"), query, body);

test("the proxy turns the dash's calls into the contract's routes, and refuses everything else", () => {
  assert.equal(plan("GET", "inquiries/channels")?.path, "status");
  assert.equal(plan("GET", "inquiries/sms/status")?.path, "status");
  assert.equal(plan("GET", "inquiries/sms/bulk/status")?.path, "status");
  assert.equal(plan("POST", "inquiries/sms/compose", {}, { contact_id: "c1", text: "Hi", idempotency_key: "k1k1k1k1" })?.path, "compose");
  assert.equal(plan("GET", "inquiries/conversations/sm_ab12")?.path, "conversations/sm_ab12");
  assert.equal(plan("POST", "inquiries/conversations/sm_ab12/reply")?.path, "conversations/sm_ab12/reply");
  assert.equal(plan("POST", "inquiries/conversations/sm_ab12/read")?.path, "conversations/sm_ab12/read");
  assert.equal(plan("POST", "inquiries/sms/bulk/audience")?.path, "bulk/audience");
  assert.equal(plan("POST", "inquiries/sms/bulk/preview")?.path, "bulk/preview");
  assert.equal(plan("POST", "inquiries/sms/bulk/test")?.path, "bulk/test");
  assert.equal(plan("POST", "inquiries/sms/bulk/batches")?.path, "bulk/batches/create");
  assert.equal(plan("GET", "inquiries/sms/bulk/batches/b1")?.path, "bulk/batches/b1");
  assert.equal(plan("POST", "inquiries/sms/bulk/batches/b1/stop")?.path, "bulk/batches/b1/stop");
  assert.equal(plan("POST", "inquiries/sms/bulk/scheduled")?.path, "bulk/scheduled/create");
  assert.equal(plan("PATCH", "inquiries/sms/bulk/scheduled/s1")?.path, "bulk/scheduled/s1/update");
  assert.equal(plan("POST", "inquiries/sms/bulk/scheduled/s1/cancel")?.path, "bulk/scheduled/s1/cancel");
  assert.equal(plan("POST", "contacts")?.path, "contacts/create");
  assert.equal(plan("GET", "contacts/c1")?.path, "contacts/c1");
  assert.equal(plan("PATCH", "contacts/c1")?.path, "contacts/c1/update");
  assert.equal(plan("DELETE", "contacts/c1")?.path, "contacts/c1/delete");
  assert.equal(plan("GET", "contacts/groups")?.path, "groups");
  assert.equal(plan("POST", "contacts/groups")?.path, "groups/create");
  assert.equal(plan("PATCH", "contacts/groups/g1")?.path, "groups/g1/update");
  assert.equal(plan("DELETE", "contacts/groups/g1")?.path, "groups/g1/delete");
  assert.equal(plan("POST", "contacts/upload/check")?.path, "contacts/upload/check");
  // close and reopen are a distributor's own (FIX-2 F6.1), with no body; not for a distributor: continue, comments, stream, settings
  assert.equal(plan("POST", "inquiries/conversations/sm_1/close")?.path, "conversations/sm_1/close");
  assert.equal(plan("POST", "inquiries/conversations/sm_1/reopen", {}, { x: 1 })?.path, "conversations/sm_1/reopen");
  assert.deepEqual(plan("POST", "inquiries/conversations/sm_1/reopen", {}, { x: 1 })?.payload, {});
  for (const [m, p] of [["GET", "inquiries/conversations/sm_1/close"], ["POST", "inquiries/conversations/sm_1/delete"], ["POST", "inquiries/sms/bulk/batches/b1/continue"],
    ["GET", "inquiries/comments"], ["GET", "inquiries/stream"], ["GET", "settings"], ["DELETE", "inquiries/conversations"], ["POST", "inquiries/conversations/../reply"], ["GET", ""]]) {
    assert.equal(plan(m, p), null, `${m} ${p}`);
  }
});

test("the proxy sends only the fields the contract lists, and reads the contract's answers in the dash's shapes", () => {
  const list = plan("GET", "inquiries/conversations", { channel: "sms", status: "open", answered: "answered", stored_cursor: "cur1", q: "ana", unread: "1" })!;
  assert.deepEqual(list.payload, { q: "ana", unread: "1", cursor: "cur1" }); // no channel, status or answered: an unknown key is a 422
  assert.deepEqual(plan("GET", "inquiries/conversations", { q: "a", unread: "x" })!.payload, {});
  const l = list.adapt({ items: [{ ref: "sm_0123456789abcdef01234567", display_name: "Ana", contact_mobile: "0917***4567", snippet: "Hi", updated_at: "2026-12-01T00:00:00Z", unread: true }], next_cursor: "n2", unread_total: 3 }) as Record<string, unknown>;
  assert.deepEqual((l.items as Record<string, unknown>[])[0], { ref: "sm_0123456789abcdef01234567", display_name: "Ana", contact_mobile: "0917***4567", snippet: "Hi", updated_at: "2026-12-01T00:00:00Z", unread: true }); // the contract's row as it is: no channel, status or answered
  assert.equal(l.stored_next_cursor, "n2");
  assert.equal(l.unread_total, 3);
  assert.equal(plan("GET", "inquiries/conversations/sm_0123456789abcdef01234567")!.path, "conversations/sm_0123456789abcdef01234567");
  const th = { ref: "sm_1", display_name: "Ana", contact_mobile: "0917***4567", unread: false, messages: [], opted_out: false, max_length: 160, reply: { open: true, reason: "" } };
  assert.deepEqual(plan("GET", "inquiries/conversations/sm_1")!.adapt(th), th);
  assert.deepEqual(plan("POST", "inquiries/conversations/sm_1/reply")!.adapt({ state: "sending", error_code: "", created_at: "2026-12-01T00:00:00Z" }), { state: "sending", error_code: "", created_at: "2026-12-01T00:00:00Z" });
  assert.deepEqual(plan("POST", "inquiries/sms/compose")!.adapt({ ref: "sm_1", new_conversation: true, state: "failed", error_code: "x", created_at: "t", message: "No." }), { ref: "sm_1", new_conversation: true, state: "failed", error_code: "x", created_at: "t", message: "No." });
  assert.deepEqual(plan("POST", "inquiries/conversations/sm_1/read")!.payload, {});
  assert.deepEqual(plan("POST", "inquiries/sms/bulk/preview")!.adapt({ text: "Hi", length: 2, max_length: 160, remaining: 158 }), { text: "Hi", length: 2, max_length: 160, remaining: 158 });
  assert.equal((plan("GET", "inquiries/sms/status")!.adapt({ available: true, incoming_ready: true }) as Record<string, unknown>).incoming_ready, true);
  assert.equal((plan("GET", "inquiries/sms/status")!.adapt({ available: true, incoming_ready: false }) as Record<string, unknown>).incoming_ready, false);
  const batches = { items: [{ id: "b1", state: "ended", sent: 3, groups: [{ id: "g1", name: "A" }], contacts: [{ id: "c1", first_name: "Ana", last_name: "", mobile_masked: "0917***4567" }] }], next_cursor: "n3" };
  assert.deepEqual(plan("GET", "inquiries/sms/bulk/batches", { cursor: "n2", limit: "20" })!.adapt(batches), batches);
  assert.deepEqual(plan("GET", "inquiries/sms/bulk/batches", { cursor: "n2", limit: "20" })!.payload, { cursor: "n2", limit: 20 });
  assert.deepEqual(plan("GET", "inquiries/sms/bulk/scheduled")!.adapt(batches), batches);
  assert.deepEqual(plan("GET", "inquiries/channels")!.adapt({ available: true }), { sms_available: true, sms_enabled: true });
  assert.deepEqual(plan("GET", "inquiries/channels")!.adapt({ available: false }), { sms_available: false, sms_enabled: false });
  assert.deepEqual(plan("GET", "inquiries/unread", { channel: "sms" })!.adapt({ unread_total: 4 }), { count: 4 });
  const b = plan("GET", "inquiries/sms/bulk/status")!.adapt({ available: true, left_today: 150, you: { daily_limit: 200, used_today: 50, left_today: 150 }, site: { daily_limit: 2000, used_today: 0, left_today: 2000 } }) as Record<string, unknown>;
  assert.equal(b.daily_limit, 200);
  assert.equal(b.left_today, 150);
  assert.deepEqual(plan("GET", "contacts/groups")!.adapt({ groups: [{ id: "g1", name: "A", count: 2 }] }), { results: [{ id: "g1", name: "A", count: 2 }] });
  assert.deepEqual(plan("GET", "contacts/status")!.payload, {}); // count is the total of every match: no limit trick
  assert.deepEqual(plan("GET", "contacts/status")!.adapt({ results: [{ id: "c1", first_name: "A", last_name: "", mobile_masked: "0917***4567", groups: [{ id: "g1", name: "A" }], opted_out: false }], next: "c1", count: 7 }), { contacts: true, count: 7 });
  assert.deepEqual(plan("GET", "contacts", { q: "an", group: "g1", cursor: "c", limit: "50", zzz: "1" })!.payload, { q: "an", group: "g1", cursor: "c", limit: 50 });
  assert.deepEqual(queryOf(new URLSearchParams("q=ann&channel=sms&Bad=1&long=" + "x".repeat(201))), { q: "ann", channel: "sms" });
  assert.ok(PASS.has(422) && !PASS.has(500));
});

test("the proxy: 401 without a session, 404 off the list, the contract's call made, Django's answer and status passed on", async () => {
  const f = fake({});
  const url = "http://www.santetest.com/dashboard/sms/api/inquiries/channels";
  assert.equal((await smsApi(dashOf(f, url, {}, ""), ["inquiries", "channels"])).status, 401);
  assert.equal((await smsApi(dashOf(f, url), ["inquiries", "stream"])).status, 404);
  assert.equal((await smsApi(dashOf(f, url, {}, ""), ["inquiries", "stream"])).status, 404);
  assert.equal(f.calls.length, 0);

  const g = fake({ "member/sms/status": [{ status: 200, body: { available: true } }], "member/sms/compose": [{ status: 422, body: { error: { code: "invalid", message: "Nope" } } }] });
  const ok = await smsApi(dashOf(g, url), ["inquiries", "channels"]);
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { sms_available: true, sms_enabled: true });
  assert.equal(ok.headers.get("cache-control"), "no-store");
  assert.deepEqual(g.calls[0].body, { host: "demo.negosyotest.com", token: TOKEN }); // visitor_ip is left out while empty
  const post = await smsApi(dashOf(g, "http://www.santetest.com/dashboard/sms/api/x", { method: "POST", body: JSON.stringify({ contact_id: "c1", text: "Hi", idempotency_key: "k1k1k1k1" }) }), ["inquiries", "sms", "compose"]);
  assert.equal(post.status, 422);
  assert.equal(((await post.json()) as { error: { message: string } }).error.message, "Nope");
  assert.deepEqual(g.calls[1].body, { contact_id: "c1", text: "Hi", idempotency_key: "k1k1k1k1", host: "demo.negosyotest.com", token: TOKEN });

  assert.equal((await smsApi(dashOf(g, url, { method: "POST", body: "not json" }), ["inquiries", "sms", "compose"])).status, 400);
  const down = fake({ "member/sms/status": [{ status: 500, body: {} }] });
  assert.equal((await smsApi(dashOf(down, url), ["inquiries", "channels"])).status, 503);
});

test("the contract's gates reach the screens as they read them: 404 stays 404, a member-type 403 is a 404, 401 stays 401, 409 and 429 pass", async () => {
  const url = "http://www.santetest.com/dashboard/sms/api/inquiries/channels";
  const cases: [number, number][] = [[404, 404], [403, 404], [401, 401], [409, 409], [429, 429]];
  for (const [from, to] of cases) {
    const f = fake({ "member/sms/status": [{ status: from, body: { error: { code: "x", message: "Msg" } } }] });
    const res = await smsApi(dashOf(f, url), ["inquiries", "channels"]);
    assert.equal(res.status, to, `${from}`);
  }
  const f = fake({ "member/sms/status": [{ status: 403, body: { error: { code: "forbidden", message: "No." } } }] });
  const body = (await (await smsApi(dashOf(f, url), ["inquiries", "channels"])).json()) as { error: { message: string } };
  assert.equal(body.error.message, "SMS Marketing is not available right now.");
});

/* ---- the ported scripts' pure helpers ---- */

const JS = path.join(import.meta.dirname, "..", "public", "assets", "sante", "js");
function load(files: string[]): Record<string, any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const window: Record<string, any> = { addEventListener() {} }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, createElement: () => ({ setAttribute() {}, appendChild() {} }), body: {} };
  const context = vm.createContext({ window, document, location: { search: "" }, console, Promise, setTimeout, clearTimeout, Intl, URLSearchParams });
  for (const f of files) vm.runInContext(readFileSync(path.join(JS, f), "utf8"), context, { filename: f });
  return window;
}

test("the New SMS helpers: 160 characters, plain text, no links, contacts only", () => {
  const w = load(["sms-dash.js", "sms-compose.js"]);
  const u = w.NOInboxSms.util;
  assert.equal(u.maxOf({ max_length: 70 }), 160); // the room is always 160, from the typed text only
  assert.equal(u.maxOf({}), null);
  assert.equal(u.problem("Hello Ana!", 160), "");
  assert.equal(u.problem("", 160), "");
  assert.match(u.problem("x".repeat(161), 160), /over 160 characters/);
  assert.match(u.roomText({ you: { left_today: 150, daily_limit: 200 }, site: { left_today: 1800, daily_limit: 2000 } }), /You can send 150 more texts today \(limit 200\)\. The Santé line has 1,800 left today \(limit 2,000\)\./);
  assert.equal(u.roomText({}), "");
  assert.match(u.problem("see https://example.com", 160), /web link/);
  assert.match(u.problem("see example.ph now", 160), /web link/);
  assert.match(u.problem("Hello 😀", 160), /160 plain characters/);
  assert.deepEqual(JSON.parse(JSON.stringify(u.contactItems([{ id: "c1", first_name: "Ana", last_name: "Cruz", mobile_masked: "0917***4567" }])[0])), { key: "c:c1", kind: "contact", id: "c1", name: "Ana Cruz", label: "Ana Cruz · 0917***4567" });
  assert.deepEqual(JSON.parse(JSON.stringify(u.composeBody({ kind: "contact", id: "c1" }, "Hi", "k1"))), { contact_id: "c1", text: "Hi", idempotency_key: "k1" });
  assert.equal(u.refusal({ status: 0, data: {} }), "We could not confirm it was sent. Press Try again: it will not be sent twice.");
  assert.equal(u.refusal({ status: 422, data: { message: "Over the limit." } }), "Over the limit.");
});

test("the shim: the dash's site paths go to this storefront's proxy; a member has one desk", async () => {
  const w = load(["sms-dash.js"]);
  const d = w.NODash;
  assert.equal(d.util.restOf("/sites/me/inquiries/channels/"), "/inquiries/channels/");
  assert.equal(d.util.restOf("/sites/me/contacts/?q=ann"), "/contacts/?q=ann");
  assert.equal(d.util.restOf("/me/"), null);
  const sites = await d.call("GET", "/sites/");
  assert.deepEqual(JSON.parse(JSON.stringify(sites.data.items)), [{ id: "me" }]);
  assert.equal(d.siteFromQuery(["me"]), "me");
  assert.deepEqual(JSON.parse(JSON.stringify(d.util.flatten({ error: { code: "c", message: "m", fields: { mobile: ["bad", "worse"] } } }))), { code: "c", message: "m", fields: { mobile: "bad worse" } });
  assert.equal((await d.call("GET", "/elsewhere/")).status, 404);
});

test("the page tabs are Inbox, Bulk SMS, Schedule SMS and Settings (the line's status, FIX-2 G4), at the Partnership frame's paths", () => {
  const w = load(["sms-dash.js", "sms-compose.js", "sms-bulk.js", "sms-schedule.js", "sms-contacts.js", "sms-inbox.js"]);
  const u = w.NOInbox.util;
  assert.deepEqual(JSON.parse(JSON.stringify(u.pageTabs("sms"))), [["", "Inbox"], ["bulk", "Bulk SMS"], ["schedule", "Schedule SMS"], ["settings", "Settings"]]);
  assert.equal(u.normTab("sms", "settings"), "settings");
  assert.equal(u.normTab("inbox", "settings"), "");
  assert.equal(u.pathOf("sms", "settings"), "/dashboard/partnership/sms/?tab=settings");
  assert.deepEqual(JSON.parse(JSON.stringify(u.cycles.map((c: { dim: string }) => c.dim))), ["unread", "answered", "status"]); // the screen shows only unread (shownCycles)
  assert.equal(u.normTab("sms", "bulk"), "bulk");
  assert.equal(u.pathOf("sms", "schedule"), "/dashboard/partnership/sms/?tab=schedule");
  assert.equal(u.pathOf("sms", "bulk"), "/dashboard/partnership/sms/?tab=bulk");
  assert.equal(u.pathOf("sms", ""), "/dashboard/partnership/sms/");
});

test("the old SMS Marketing addresses redirect into the Partnership frame (308), tab kept", () => {
  for (const [tab, to] of [["", "/dashboard/partnership/sms/"], ["bulk", "/dashboard/partnership/sms/?tab=bulk"], ["schedule", "/dashboard/partnership/sms/?tab=schedule"]] as const) {
    const res = smsMoved(tab);
    assert.equal(res.status, 308);
    assert.equal(res.headers.get("location"), to);
  }
});

test("Settings of a distributor (FIX-2 G4): the line's status, read-only, from what the status route says; no store switch, no phone, no app steps", () => {
  const w = load(["sms-settings.js"]);
  const u = w.NOSmsSettings.util;
  const j = (x: unknown) => JSON.parse(JSON.stringify(x));
  assert.deepEqual(j(u.stateOf({ line_ready: true, phone_online: true })), ["ok", "Ready"]);
  assert.deepEqual(j(u.stateOf({ line_ready: true, phone_online: false })), ["warn", "Offline"]);
  assert.deepEqual(j(u.stateOf({ line_ready: false, phone_online: true })), ["warn", "Not ready"]);
  assert.deepEqual(j(u.stateOf(null)), ["neutral", "Not known"]);
  assert.equal(u.roomLine({ left_today: 150, daily_limit: 200 }), "150 of 200 left today");
  const facts = j(u.facts({ line_ready: true, phone_online: true, incoming_ready: false, you: { left_today: 150, daily_limit: 200 }, site: { left_today: 1800, daily_limit: 2000 }, window: { start: "06:00", end: "22:00" }, in_window: true, mobile_verified: true }));
  assert.deepEqual(facts, [["Santé line phone", "Online"], ["Replies arriving", "Off"], ["Your texts", "150 of 200 left today"], ["Santé line", "1,800 of 2,000 left today"], ["Sending window", "06:00 to 22:00 Manila time (open now)"], ["Your mobile number", "Verified"]]);
  assert.deepEqual(j(u.facts({ line_ready: false, blocked_message: "SMS Marketing is not available right now." }))[0], ["Why texts are held", "SMS Marketing is not available right now."]);
  assert.deepEqual(j(u.facts({})), []);
  const src = readFileSync(path.join(JS, "sms-settings.js"), "utf8");
  assert.doesNotMatch(src, /sms_enabled|sms-gateway|\.call\("(POST|PATCH|PUT|DELETE)"/);
});

test("the distributor's SMS page carries the Settings holder and its script before the Inbox, and ?tab=settings opens it", async () => {
  const { smsContent, SMS_SCRIPTS } = await import("../src/views/sante/sms.ts");
  assert.ok(SMS_SCRIPTS.indexOf("js/sms-settings.js") > -1 && SMS_SCRIPTS.indexOf("js/sms-settings.js") < SMS_SCRIPTS.indexOf("js/sms-inbox.js"));
  const page = smsContent("settings").value;
  assert.match(page, /id="ib-settings" hidden/);
  assert.match(page, /id="ds-root"/);
  assert.match(page, /data-tab="settings"/);
});

test("the Inbox card is sized from its real top so the composer is on screen without scrolling (ClickUp z8uq9mq8a4)", () => {
  const dir = path.join(import.meta.dirname, "..", "public", "assets", "sante");
  const css = readFileSync(path.join(dir, "css", "pack-sms.css"), "utf8");
  const storeCss = readFileSync(path.join(dir, "css", "pack-store-inbox.css"), "utf8");
  for (const name of ["sms-inbox.js", "store-inbox.js"]) {
    const js = readFileSync(path.join(dir, "js", name), "utf8");
    assert.match(js, /function fitRoot\(\)/, name + ": measures where the card starts");
    assert.match(js, /setProperty\("--ib-top"/, name);
    assert.match(js, /fitRoot\(\);\n\s*if \(!keepView\) revealComposer\(\);/, name + ": fitted on every draw, the background refresh included");
    assert.match(js, /function fixedSync\(\) \{[^}]*fitRoot\(\); \}/, name + ": fitted when the tab opens");
    assert.match(js, /addEventListener\("resize", again\)/, name);
    assert.match(js, /function revealComposer\(\)/, name);
    assert.match(js, /if \(isPhone\(\)\) \{ var dy = r\.top - headBottom\(\) - 4;/, name + ": on a phone the card top is put just under the header");
    assert.match(js, /setProperty\("--ib-head"/, name);
  }
  assert.match(css, /\.sms-app\.ib-fixed #ib-root \{[^}]*height: max\(480px, calc\(100dvh - var\(--ib-top, 0px\) - 12px\)\)/, "desktop: the screen less where the card starts");
  assert.match(css, /\.sms-app\.ib-fixed #ib-root \{[^}]*height: max\(380px, calc\(100dvh - var\(--ib-head, 56px\) - 4px - var\(--mbn-h, 68px\)[^}]*env\(safe-area-inset-bottom/, "phone: between the header and the bottom bar, not from the card top");
  assert.match(storeCss, /#ib-root \{ height: max\(480px, calc\(100dvh - var\(--ib-top, 200px\) - 12px\)\); \}/, "store inbox, desktop");
  assert.match(storeCss, /max-width: 899px[^\n]*height: max\(380px, calc\(100dvh - var\(--ib-head, 56px\) - 4px - var\(--mbn-h, 68px\)/, "store inbox, phone");
  assert.doesNotMatch(css + storeCss, /#ib-root \{[^}]*height: clamp\(/, "no fixed offset or cap");
  assert.match(css, /#view-inbox \.ib-reply \{ flex: none; position: sticky; bottom: 0; background: var\(--card\);/, "the reply box is sticky at the bottom of the pane, with a solid background");
  assert.match(css, /#view-inbox \.ib-reply \{ flex: none;/, "the reply box keeps its height; the messages give way");
  assert.match(css, /#view-inbox \.ib-msgs \{ flex: 1; min-height: 0; overflow-y: auto;/, "the messages scroll inside the thread");
});
