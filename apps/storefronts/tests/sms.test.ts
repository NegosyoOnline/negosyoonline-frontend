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
import { PASS, memberSms, planOf, queryOf } from "../src/lib/member-sms.ts";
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

test("the old ?tab=contacts address of SMS Marketing goes to Partnership > My Team; the Add contact dialog New SMS uses stays", async () => {
  const f = fake({ "member/me": [DIST], "member/pack": [NOPACK] });
  const res = await smsPage(dashOf(f, "http://www.santetest.com/dashboard/partnership/sms/?tab=contacts"));
  assert.equal(res.status, 308);
  assert.equal(res.headers.get("location"), "/dashboard/partnership/#team");
  const inbox = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "sms-inbox.js"), "utf8");
  assert.doesNotMatch(inbox, /ib-ctpane|mountContacts|view-contacts|tab=contacts/);
  const page = await (await smsPage(dashOf(fake({ "member/me": [DIST], "member/pack": [NOPACK] }), "http://www.santetest.com/dashboard/partnership/sms/"))).text();
  assert.match(page, /id="ct-dialog-slot"/);
  assert.doesNotMatch(page, /data-sample=/);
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

test("QUICK-REPLY-TEMPLATES: a distributor's own templates go to their POST sub-paths, with only shortcut and message", () => {
  const body = { shortcut: "hello", message: "", member_id: "m_2" };
  assert.equal(plan("GET", "inquiries/sms/templates")?.path, "templates");
  assert.deepEqual(plan("POST", "inquiries/sms/templates", {}, body)?.payload, { shortcut: "hello", message: "" });
  assert.equal(plan("POST", "inquiries/sms/templates", {}, body)?.path, "templates/add");
  assert.equal(plan("PATCH", "inquiries/sms/templates/sqr_1", {}, body)?.path, "templates/sqr_1/update");
  assert.equal(plan("DELETE", "inquiries/sms/templates/sqr_1")?.path, "templates/sqr_1/delete");
  for (const [m, p] of [["GET", "inquiries/sms/templates/sqr_1"], ["DELETE", "inquiries/sms/templates"], ["PATCH", "inquiries/sms/templates/.."]]) assert.equal(plan(m, p), null, `${m} ${p}`);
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
  assert.equal(plan("GET", "contacts/status")!.path, "contacts/status"); // the owner's status answer: {contacts, count, max, referrals}
  assert.deepEqual(plan("GET", "contacts/status")!.payload, {});
  assert.deepEqual(plan("GET", "contacts/status")!.adapt({ contacts: true, count: 7, max: null, referrals: 2 }), { contacts: true, count: 7, max: null, referrals: 2 });
  assert.equal(plan("GET", "contacts/cont_1/main-group")!.path, "contacts/cont_1/main-group"); // read when a contact is opened for edit: null for her
  assert.deepEqual(plan("GET", "contacts", { q: "an", group: "g1", cursor: "c", limit: "50", zzz: "1" })!.payload, { q: "an", group: "g1", cursor: "c", limit: 50 });
  // every query the owner's My Team sends (DIST-MY-TEAM-EXACT-COPY, MY-TEAM-AFFILIATE-FILTER)
  assert.deepEqual(plan("GET", "contacts", { referrals: "1", kind: "distributor", rank: "director" })!.payload, { referrals: true, kind: "distributor", rank: "director" });
  for (const kind of ["member", "distributor", "affiliate"]) assert.equal(plan("GET", "contacts", { kind })!.payload.kind, kind, kind);
  assert.deepEqual(plan("GET", "contacts", { referrals: "0", kind: "boss", rank: "king" })!.payload, {});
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

test("a visitor_ip sent by the browser never reaches Django (OWNER-VISITOR-IP, z8uq9n1kvf): the server's address is sent when there is one, else the field is absent", async () => {
  const own = { host: "demo.negosyotest.com", token: TOKEN };
  const body = { text: "Hello", visitor_ip: "198.51.100.7" };
  const p = planOf("POST", ["inquiries", "sms", "compose"], {}, body)!;
  for (const [server, sent] of [["203.0.113.9", { visitor_ip: "203.0.113.9" }], ["", {}], [undefined, {}]] as const) {
    const f = fake({ "member/sms/compose": [{ status: 200, body: {} }] });
    await memberSms({ ...own, visitor_ip: server, plan: p }, { env, fetchImpl: f.fetchImpl, log: () => {} });
    assert.deepEqual(f.calls[0].body, { text: "Hello", ...own, ...sent }, `function, server address ${server}`);
  }
  for (const [server, sent] of [["203.0.113.9", { visitor_ip: "203.0.113.9" }], ["", {}]] as const) {
    const f = fake({ "member/sms/compose": [{ status: 200, body: {} }] });
    const d = dashOf(f, "http://www.santetest.com/dashboard/sms/api/inquiries/sms/compose", { method: "POST", body: JSON.stringify(body) });
    d.call = { ...d.call, visitor_ip: server };
    assert.equal((await smsApi(d, ["inquiries", "sms", "compose"])).status, 200);
    assert.deepEqual(f.calls[0].body, { text: "Hello", ...own, ...sent }, `route, server address "${server}"`);
  }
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
  assert.match(u.roomText({ you: { left_today: 150, daily_limit: 200 }, site: { left_today: 1800, daily_limit: 2000 } }), /^You can send 150 more texts today \(limit 200\)\.$/);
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

test("the page tabs are Inbox, Bulk SMS, Schedule SMS and Settings (their own phone, DIST-OWN-PHONE), at the Partnership frame's paths; Contacts moved into My Team (DIST-CONTACTS-IN-MY-TEAM)", () => {
  const w = load(["sms-dash.js", "sms-compose.js", "sms-bulk.js", "sms-schedule.js", "sms-contacts.js", "sms-inbox.js"]);
  const u = w.NOInbox.util;
  assert.deepEqual(JSON.parse(JSON.stringify(u.pageTabs("sms"))), [["", "Inbox"], ["bulk", "Bulk SMS"], ["schedule", "Schedule SMS"], ["settings", "Settings"]]);
  assert.equal(u.normTab("sms", "contacts"), ""); // an old ?tab=contacts opens the Inbox
  assert.equal(u.pathOf("sms", "contacts"), "/dashboard/partnership/sms/");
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

test("Settings of a distributor (DIST-OWN-PHONE): their own phone card, the status words, the one APK URL, no store line", () => {
  const w = load(["sms-settings.js"]);
  const u = w.NOSmsSettings.util;
  assert.equal(u.stateKey(null), "no_phone");
  assert.equal(u.stateKey({ connection: "connected" }), "connected");
  assert.equal(u.stateKey({ connection: "offline" }), "offline");
  assert.equal(u.stateKey({ connection: "waiting" }), "waiting");
  assert.equal(u.stateKey({ enabled: false }), "disabled");
  assert.equal(u.stateKey({ connection: "disabled" }), "disabled");
  assert.equal(u.address({ server_address: "https://api.example.com" }), "https://api.example.com");
  assert.equal(u.address({ server_address: "javascript:alert(1)" }), "");
  assert.equal(u.refusedText({ status: 409, data: { code: "phone_exists" } }, "x"), "You already have a phone. Use Replace phone to change it.");
  for (const c of ["no_phone", "phone_disabled", "step_up_required", "reauth_required", "wrong_code", "code_expired", "code_burned", "rate_limited"]) assert.notEqual(u.refusedText({ status: 403, data: { code: c } }, "FALLBACK"), "FALLBACK", c);
  assert.equal(u.refusedText({ status: 403, data: { code: "step_up_channel_unavailable" } }, "FALLBACK"), "FALLBACK");
  assert.equal(u.refusedText({ status: 429, data: {} }, "x"), "Too many tries. Wait a little and try again.");
  assert.equal(u.ago(new Date(Date.now() - 5 * 60000).toISOString()), "5 minutes ago");
  const src = readFileSync(path.join(JS, "sms-settings.js"), "utf8");
  assert.equal(u.GATEWAY_APP_URL, "https://qwas8x6ypjvemymt.public.blob.vercel-storage.com/negosyoonline-sms-gateway-0.2.0.apk"); // the same file as the store owner's card
  const owner = readFileSync(path.join(JS, "store-sms.js"), "utf8");
  assert.ok(owner.includes(`GATEWAY_APP_URL = "${u.GATEWAY_APP_URL}"`), "same APK URL as store-sms.js");
  assert.doesNotMatch(src, /Santé store's line|Santé line|innerHTML|localStorage|sessionStorage/);
  for (const route of ["sms/gateway/", "sms/gateway/register/", "sms/gateway/step-up/", "sms/gateway/rotate/", "sms/gateway/disable/"]) assert.ok(src.includes(route), route);
  for (const words of ["not shown again", "own SIM and load", "cannot send texts", "only through your own Android phone and SIM", "Replace phone", "Disable phone", "Set up your phone", "Download"]) assert.ok(src.includes(words), words);
});

test("no own phone (no_line): New SMS, Bulk and Schedule say Connect your phone in Settings to send, and the Santé line count is gone", () => {
  const w = load(["sms-dash.js", "sms-compose.js", "sms-bulk.js"]);
  const u = w.NOInboxSms.util;
  assert.equal(u.noLine({ no_line: true }), true);
  assert.equal(u.noLine({ own_phone: false }), true);
  assert.equal(u.noLine({ blocked: "no_line" }), true);
  assert.equal(u.noLine({ own_phone: true, no_line: false }), false);
  assert.equal(u.noLine(null), false);
  assert.equal(u.NO_PHONE, "Connect your phone in Settings to send.");
  assert.equal(u.SETTINGS_PATH, "/dashboard/partnership/sms/?tab=settings");
  assert.equal(w.NOInboxBulk.util.blockedText({ blocked: "no_line" }), "Connect your phone in Settings to send.");
  assert.equal(w.NOInboxBulk.util.blockedText({ no_line: true }), "Connect your phone in Settings to send.");
  assert.equal(w.NOInboxBulk.util.blockedText({}), "");
  assert.equal(u.roomText({ you: { daily_limit: null, used_today: 3, left_today: null }, site: { daily_limit: null, used_today: null, left_today: null }, left_today: null }), ""); // no cap on an own phone: no "null" or "NaN"
  assert.equal(u.refusal({ status: 409, data: { code: "no_line", message: "x" } }), "Connect your phone in Settings to send.");
  assert.equal(w.NOInboxBulk.util.refusal({ status: 409, data: { code: "no_line" } }, "f"), "Connect your phone in Settings to send.");
  assert.equal(u.roomText({ you: { left_today: 5, daily_limit: 10 }, site: { left_today: 1, daily_limit: 2 } }), "You can send 5 more texts today (limit 10).");
  for (const f of ["sms-compose.js", "sms-bulk.js", "sms-schedule.js"]) assert.doesNotMatch(readFileSync(path.join(JS, f), "utf8"), /Santé (SMS )?line/, f);
});

test("the proxy has the distributor's own-phone routes, with one place that reads the status", () => {
  const j = (x: unknown) => JSON.parse(JSON.stringify(x));
  const status = planOf("GET", ["sms", "gateway"], {}, null);
  assert.equal(status?.path, "gateway");
  assert.deepEqual(j(status?.adapt({ server_address: "https://x.test", device: { name: "line-m-1", connection: "connected", last_poll_at: "t", battery: 80, charging: true, app_version: "0.2.0", enabled: true, forwards_incoming: true, token: "SECRET", token_hash: "h" }, step_up: { channel: "email", masked_destination: "a***@x" }, extra: 1 })),
    { server_address: "https://x.test", device: { name: "line-m-1", connection: "connected", last_poll_at: "t", battery: 80, charging: true, app_version: "0.2.0", enabled: true, forwards_incoming: true }, step_up: { channel: "email", masked_destination: "a***@x" } });
  assert.deepEqual(j(status?.adapt({ server_address: "https://x.test", device: null, step_up: { channel: "", masked_destination: "" } })).step_up, { channel: "", masked_destination: "" });
  assert.equal(j(status?.adapt({ server_address: "https://x.test", device: null })).device, null);
  assert.deepEqual(j(planOf("POST", ["sms", "gateway", "register"], {}, { junk: 1 })), { path: "gateway/register", payload: {} });
  assert.deepEqual(j(planOf("POST", ["sms", "gateway", "register"], {}, { step_up_code: "123456", junk: 1 })), { path: "gateway/register", payload: { step_up_code: "123456" } });
  assert.deepEqual(j(planOf("POST", ["sms", "gateway", "disable"], {}, { step_up_code: "123456", junk: 1 })), { path: "gateway/disable", payload: { step_up_code: "123456" } });
  const step = planOf("POST", ["sms", "gateway", "step-up"], {}, { channel: "email", purpose: "sms_line_rotate", junk: 1 });
  assert.deepEqual(j({ path: step?.path, payload: step?.payload }), { path: "gateway/step-up", payload: {} }); // no body: any extra key is a 422
  assert.deepEqual(j(step?.adapt({ kind: "x", step: 1, channel: "sms", masked_destination: "09***", resend_after_seconds: 45, no_code_needed: false, sent: true, extra: 1 })), { channel: "sms", masked_destination: "09***", resend_after_seconds: 45, no_code_needed: false, sent: true });
  assert.deepEqual(j(planOf("POST", ["sms", "gateway", "rotate"], {}, { step_up_code: "123456", junk: 1 })), { path: "gateway/rotate", payload: { step_up_code: "123456" } });
  for (const [m, p] of [["POST", ["sms", "gateway"]], ["GET", ["sms", "gateway", "register"]], ["DELETE", ["sms", "gateway"]], ["POST", ["sms", "gateway", "other"]]] as const) assert.equal(planOf(m, p, {}, {}), null, `${m} ${p.join("/")}`);
});

test("the distributor's SMS page carries the Settings holder and its script before the Inbox, and ?tab=settings opens it", async () => {
  const { smsContent, SMS_SCRIPTS } = await import("../src/views/sante/sms.ts");
  assert.ok(SMS_SCRIPTS.indexOf("js/sms-settings.js") > -1 && SMS_SCRIPTS.indexOf("js/sms-settings.js") < SMS_SCRIPTS.indexOf("js/sms-inbox.js"));
  const page = smsContent("settings").value;
  assert.match(page, /id="ib-settings" hidden/);
  assert.match(page, /id="ds-root"/);
  assert.match(page, /data-tab="settings"/);
});

test("SMS Marketing has no Contacts tab (DIST-CONTACTS-IN-MY-TEAM): the contacts script still loads before the Inbox for the Add contact dialog", async () => {
  const { smsContent, SMS_SCRIPTS, SMS_TITLES } = await import("../src/views/sante/sms.ts");
  assert.ok(SMS_SCRIPTS.indexOf("js/sms-contacts.js") > -1 && SMS_SCRIPTS.indexOf("js/sms-contacts.js") < SMS_SCRIPTS.indexOf("js/sms-inbox.js"));
  assert.equal("contacts" in SMS_TITLES, false);
  assert.doesNotMatch(smsContent("").value, /view-contacts|data-sample/);
  const st = readFileSync(path.join(JS, "sms-settings.js"), "utf8");
  assert.equal(st.split("Without a connected phone you cannot send texts.").length - 1, 1, "that sentence shows once, in the cost line");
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

test("a refused contact delete (403) reaches the page with the server's message; the member SMS contacts hide Delete when can_delete is false", async () => {
  const f = fake({ "member/sms/contacts/c1/delete": [{ status: 403, body: { error: { code: "forbidden", message: "Only Prospect contacts can be deleted." } } }] });
  const res = await smsApi(dashOf(f, "http://www.santetest.com/dashboard/sms/api/contacts/c1", { method: "DELETE", headers: { Origin: "http://www.santetest.com" } }), ["contacts", "c1"]);
  assert.equal(res.status, 403);
  assert.equal(((await res.json()) as { error: { message: string } }).error.message, "Only Prospect contacts can be deleted.");
  assert.match(readFileSync(path.join(JS, "sms-contacts.js"), "utf8"), /can_delete !== false/);
});

test("New SMS Add contact popup: one Close X, no Cancel, and the X closes it (POPUP-CLOSE-X)", async () => {
  const { makeDocument } = await import("./dom.mjs");
  type N = { setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; appendChild(n: N): void; textContent: string; all(f: (n: N) => boolean): N[]; fire(t: string, e?: object): unknown; tagName: string };
  const doc = makeDocument() as unknown as { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null };
  const slot = doc.createElement("div"); slot.setAttribute("id", "ct-dialog-slot"); doc.body.appendChild(slot);
  (doc as unknown as { createElementNS: (ns: string, t: string) => N }).createElementNS = (_ns, t) => doc.createElement(t);
  const window: Record<string, any> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, scrollTo() {} }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const context = vm.createContext({ window, document: doc, location: { search: "", pathname: "/dashboard/partnership/sms/" }, history: { replaceState() {} }, console, URLSearchParams, Promise, Intl, Uint8Array, Date, setTimeout, clearTimeout });
  for (const f of ["sms-dash.js", "phone-box.js", "contact-editor.js", "sms-contacts.js"]) vm.runInContext(readFileSync(path.join(JS, f), "utf8"), context, { filename: f });
  window.NOContacts.addDialog({ site: "me", groups: [], opener: null });
  const buttons = () => slot.all((n) => n.tagName === "BUTTON");
  assert.ok(!buttons().some((n) => n.textContent === "Cancel"));
  assert.ok(buttons().some((n) => n.textContent === "Add contact"));
  const x = buttons().filter((n) => n.getAttribute("aria-label") === "Close");
  assert.equal(x.length, 1);
  assert.equal(x[0].getAttribute("type"), "button");
  assert.equal(slot.all((n) => n.getAttribute("role") === "dialog").length, 1);
  x[0].fire("click");
  assert.equal(slot.all((n) => n.getAttribute("role") === "dialog").length, 0);
});

/* QUICK-REPLY-SAVE-FIX (ClickUp z8uq9mxvyn): Django answers a delete with 204 and no body; the proxy read that as "failed" (503), so a deleted quick reply stayed on the screen. */
test("a distributor's quick reply delete: Django's 204 reaches the browser as a 204", async () => {
  const f = fake({});
  const d = dashOf(f, "http://demo.negosyotest.com/dashboard/sms/api/inquiries/sms/templates/sqr_1/", { method: "DELETE" });
  d.calls = { ...d.calls, fetchImpl: () => Promise.resolve(new Response(null, { status: 204 })) };
  const r = await smsApi(d, ["inquiries", "sms", "templates", "sqr_1"]);
  assert.equal(r.status, 204);
  assert.equal(await r.text(), "");
});
