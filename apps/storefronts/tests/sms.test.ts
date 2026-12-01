/* The distributor SMS Marketing pages (ClickUp z8uq9mn1rd): the gating of every /dashboard/sms/* and /dashboard/contacts/* page, the proxy's allow-list
   and passthrough (Django faked), and the ported page helpers (the scripts run in a bare vm context). */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { contactsPage, smsApi, smsPage } from "../src/lib/sms-flow.ts";
import { PASS, queryOf, routeOf } from "../src/lib/member-sms.ts";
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
  for (const [tab, title, run] of [["", "SMS Marketing", smsPage], ["bulk", "Bulk SMS", smsPage], ["schedule", "Schedule SMS", smsPage]] as const) {
    const f = fake({ "member/me": [DIST], "member/pack": [NOPACK] });
    const res = await run(dashOf(f, "http://www.santetest.com/dashboard/sms/"), tab);
    assert.equal(res.status, 200);
    const page = await res.text();
    assert.match(page, new RegExp(`<title>${title} \\|`));
    assert.match(page, new RegExp(`id="view-inbox"[^>]*data-tab="${tab}"`));
    assert.match(page, /js\/sms-dash\.js\?v=[0-9a-f]{8}/);
    assert.ok(page.indexOf("sms-inbox.js") < page.indexOf("sms-boot.js"));
    assert.doesNotMatch(page, /<script>[^<]/); // no inline script
  }
  const f = fake({ "member/me": [DIST], "member/pack": [NOPACK] });
  const page = await (await contactsPage(dashOf(f, "http://www.santetest.com/dashboard/contacts/"))).text();
  assert.match(page, /id="view-contacts"[^>]*data-sample="\/assets\/sante\/data\/contacts-sample\.csv\?v=[0-9a-f]{8}"/);
});

test("a member without sms_marketing goes to Home from every page, and nothing else is read", async () => {
  for (const kind of ["sms", "bulk", "schedule", "contacts"]) {
    const f = fake({ "member/me": [PLAIN] });
    const d = dashOf(f, "http://www.santetest.com/dashboard/x/");
    const res = kind === "contacts" ? await contactsPage(d) : await smsPage(d, kind === "sms" ? "" : (kind as "bulk" | "schedule"));
    assert.equal(res.status, 303);
    assert.equal(res.headers.get("location"), "/dashboard/");
    assert.deepEqual(f.calls.map((c) => c.path), ["member/me"]);
  }
  const old = fake({ "member/me": [member({})] }); // an older API answer: no capabilities at all
  assert.equal((await smsPage(dashOf(old, "http://www.santetest.com/dashboard/sms/"), "")).headers.get("location"), "/dashboard/");
});

test("signed out goes to the store home; a rejected order goes to My Purchases", async () => {
  const f = fake({});
  const res = await smsPage(dashOf(f, "http://www.santetest.com/dashboard/sms/", {}, ""), "");
  assert.equal(res.headers.get("location"), "/");
  const g = fake({ "member/me": [DIST], "member/pack": [{ status: 200, body: { pack: { order_number: "SP-1", payment_status: "rejected", payment_label: "Needs attention", method_label: "Bank transfer", price_centavos: 100, tone: "att", benefits_off: true, proofs: [], lock: { reason_label: "Amount does not match", other_text: "", resubmitted: false, accounts: [] } }, registration: null } }] });
  const locked = await smsPage(dashOf(g, "http://www.santetest.com/dashboard/sms/"), "");
  assert.equal(locked.status, 303);
  assert.notEqual(locked.headers.get("location"), "/dashboard/sms/");
});

test("the proxy allow-list passes the dash's own paths and nothing else", () => {
  assert.equal(routeOf("GET", ["inquiries", "conversations"]), "inquiries/conversations");
  assert.equal(routeOf("POST", ["inquiries", "conversations", "sm_ab12", "reply"]), "inquiries/conversations/sm_ab12/reply");
  assert.equal(routeOf("POST", ["inquiries", "sms", "bulk", "batches", "b1", "continue"]), "inquiries/sms/bulk/batches/b1/continue");
  assert.equal(routeOf("PATCH", ["inquiries", "sms", "bulk", "scheduled", "s1"]), "inquiries/sms/bulk/scheduled/s1");
  assert.equal(routeOf("POST", ["contacts", "upload", "check"]), "contacts/upload/check");
  assert.equal(routeOf("DELETE", ["contacts", "groups", "g1"]), "contacts/groups/g1");
  assert.equal(routeOf("GET", ["inquiries", "stream"]), null);
  assert.equal(routeOf("GET", ["inquiries", "comments"]), null);
  assert.equal(routeOf("DELETE", ["inquiries", "conversations"]), null);
  assert.equal(routeOf("POST", ["inquiries", "conversations", "..", "reply"]), null);
  assert.equal(routeOf("GET", ["settings"]), null);
  assert.equal(routeOf("GET", []), null);
  assert.deepEqual(queryOf(new URLSearchParams("q=ann&channel=sms&Bad=1&long=" + "x".repeat(201))), { q: "ann", channel: "sms" });
  assert.ok(PASS.has(422) && !PASS.has(500));
});

test("the proxy: 401 without a session, 404 off the list, Django's answer and status passed on, 503 when it fails", async () => {
  const f = fake({});
  const url = "http://www.santetest.com/dashboard/sms/api/inquiries/channels";
  assert.equal((await smsApi(dashOf(f, url, {}, ""), ["inquiries", "channels"])).status, 401);
  assert.equal((await smsApi(dashOf(f, url), ["inquiries", "stream"])).status, 404);
  assert.equal(f.calls.length, 0);

  const g = fake({ "member/sms/inquiries/channels": [{ status: 200, body: { sms_available: true } }], "member/sms/inquiries/sms/compose": [{ status: 422, body: { error: { code: "x", message: "Nope" } } }] });
  const ok = await smsApi(dashOf(g, url + "?channel=sms"), ["inquiries", "channels"]);
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { sms_available: true });
  assert.equal(ok.headers.get("cache-control"), "no-store");
  assert.equal(g.calls[0].body.token, TOKEN);
  assert.equal(g.calls[0].body.host, "demo.negosyotest.com");
  const post = await smsApi(dashOf(g, "http://www.santetest.com/dashboard/sms/api/x", { method: "POST", body: JSON.stringify({ text: "Hi" }) }), ["inquiries", "sms", "compose"]);
  assert.equal(post.status, 422);
  assert.equal(((await post.json()) as { error: { message: string } }).error.message, "Nope");

  const bad = await smsApi(dashOf(g, url, { method: "POST", body: "not json" }), ["inquiries", "sms", "compose"]);
  assert.equal(bad.status, 400);
  const down = fake({ "member/sms/inquiries/channels": [{ status: 500, body: {} }] });
  assert.equal((await smsApi(dashOf(down, url), ["inquiries", "channels"])).status, 503);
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

test("the page tabs are Inbox, Bulk SMS and Schedule SMS, with no Settings tab, at the dash's own paths", () => {
  const w = load(["sms-dash.js", "sms-compose.js", "sms-bulk.js", "sms-schedule.js", "sms-contacts.js", "sms-inbox.js"]);
  const u = w.NOInbox.util;
  assert.deepEqual(JSON.parse(JSON.stringify(u.pageTabs("sms"))), [["", "Inbox"], ["bulk", "Bulk SMS"], ["schedule", "Schedule SMS"]]);
  assert.equal(u.normTab("sms", "settings"), "");
  assert.equal(u.normTab("sms", "bulk"), "bulk");
  assert.equal(u.pathOf("sms", "schedule"), "/dashboard/sms/schedule/");
  assert.equal(u.pathOf("sms", ""), "/dashboard/sms/");
});
