/* The store owner's surface (ClickUp z8uq9mpr5g, S0 of the sales menus): the Orders nav gating (5 items for the owner, 4 for everyone else), the
   store-orders page and its 404 for a non-owner, the owner ping, and the owner proxy's allow-list and passthrough (Django faked). */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { homePage, purchasesPage } from "../src/lib/dashboard-flow.ts";
import { isMember, isStoreOwner, memberOwnerPing } from "../src/lib/django.ts";
import { commandCenterPage, ownerApi, storeOrdersPage } from "../src/lib/owner-flow.ts";
import { OWNER_SCRIPTS, OWNER_STYLES } from "../src/views/sante/owner.ts";
import { CSV_WRITE_TIMEOUT_MS, PASS, memberOwner, planOf, timeoutFor, type Plan } from "../src/lib/member-owner.ts";
import { SECTIONS, bottomItems, chrome, menuSections } from "../src/views/sante/member.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);

type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: Record<string, unknown>; auth: string | null }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    calls.push({ path: route, body: init.body === undefined ? {} : JSON.parse(String(init.body)), auth: new Headers(init.headers).get("authorization") });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>, url: string, init: RequestInit = {}, token = TOKEN): Dash {
  const request = new Request(url, init);
  return {
    site: SITE, now: new Date("2026-12-03T00:00:00Z"), appUrl: "",
    call: { request, host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const member = (caps: Record<string, unknown> | undefined): Reply => ({ status: 200, body: { member: { id: "m1", full_name: "Ana Santos", email: "a@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, ...(caps ? { capabilities: caps } : {}) } } });
const OWNER = member({ sms_marketing: false, store_owner: true });
const PLAIN = member({ sms_marketing: false, store_owner: false });
const NOPACK: Reply = { status: 200, body: { pack: null, registration: null } };
const OK: Reply = { status: 200, body: { ok: true } };
const NOT_FOUND: Reply = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };

const navOf = (page: string, cls: string) => {
  const start = page.indexOf(cls);
  return page.slice(start, page.indexOf("</nav>", start));
};
const labels = (nav: string) => [...nav.matchAll(/<a [^>]*>(?:[^]*?<span class="mbn-label">([^<]+)<\/span>|([^<]+)<\/a>)/g)].map((m) => m[1] ?? m[2]);

test("/me capabilities.store_owner is read, and only true counts", () => {
  assert.equal(isStoreOwner({ capabilities: { store_owner: true } }), true);
  assert.equal(isStoreOwner({ capabilities: { store_owner: false } }), false);
  assert.equal(isStoreOwner({ capabilities: { sms_marketing: true } }), false);
  assert.equal(isStoreOwner({}), false);
  assert.equal(isStoreOwner(null), false);
  const base = { id: "m", full_name: "A", email: "a@b.test", mobile: "+63", email_verified: true, mobile_verified: true };
  assert.equal(isMember({ ...base, capabilities: { sms_marketing: false, store_owner: true } }), true);
  assert.equal(isMember({ ...base, capabilities: { store_owner: "yes" } }), false);
});

test("no role has an Orders item (ORDERS-MENU): the owner's bar is Home, Products, Partnership, Command Center; a member's Home, Products, Partnership; an affiliate's Home, Products, Partnership, Shop; a signed-out page has none", () => {
  assert.deepEqual(menuSections(false).map((s) => s.label), ["Home", "Products", "Partnership"]);
  assert.deepEqual(menuSections(true).map((s) => s.label), ["Home", "Products", "Partnership", "Command Center"]); // the Command Center is the owner's only (ClickUp z8uq9m92fv)
  assert.equal(menuSections(true)[3].path, "/dashboard/command-center/");
  assert.ok(!menuSections(false).some((s) => s.key === "command-center"));
  assert.equal(SECTIONS.some((s) => s.key === "command-center"), false); // never in the static list
  assert.deepEqual(bottomItems().map((n) => n.label), ["Home", "Products", "Partnership"]);
  assert.deepEqual(bottomItems(true).map((n) => n.label), ["Home", "Products", "Partnership", "Command Center"]);
  assert.ok(!bottomItems(false).some((n) => n.key === "command-center"));
  assert.equal(bottomItems(true)[3].path, "/dashboard/command-center/");
  assert.deepEqual(menuSections(false, true).map((s) => s.label), ["Home", "Products", "Partnership", "Shop"]); // an affiliate never gets the Command Center, nor Orders
  assert.deepEqual(bottomItems(true, true).map((n) => n.label), ["Home", "Products", "Partnership", "Shop"]);
  for (const label of [...menuSections(true), ...menuSections(false), ...menuSections(false, true), ...bottomItems(true)].map((s) => s.label)) assert.notEqual(label, "Orders");
  assert.equal(SECTIONS.some((s) => s.key === "store-orders"), false); // never in the static list
  assert.equal(chrome(SITE).owner, undefined);
  assert.equal(chrome(SITE, new Date(), { capabilities: { store_owner: true } }).owner, true);
  assert.equal(chrome(SITE, new Date(), { capabilities: { store_owner: false } }).owner, undefined);
  assert.equal("sales" in chrome(SITE, new Date(), { capabilities: { store_owner: false } }), false); // no member "sales" flag any more
});

test("the owner sees 4 items (with the Command Center) and a member 3 on the desktop bar and the phone bar, with no Orders anywhere", async () => {
  const run = async (me: Reply) => {
    const f = fake({ "member/me": [me], "member/pack": [NOPACK], "member/orders": [{ status: 200, body: { orders: [] } }], "member/notices": [{ status: 200, body: { notices: [] } }] });
    const res = await purchasesPage(dashOf(f, "http://www.santetest.com/dashboard/purchases/"));
    assert.equal(res.status, 200);
    return res.text();
  };
  const owner = await run(OWNER);
  assert.deepEqual(labels(navOf(owner, '<ul class="pdn-links"')), ["Home", "Products", "Partnership", "Command Center"]);
  assert.deepEqual(labels(navOf(owner, '<nav class="mbn"')), ["Home", "Products", "Partnership", "Command Center"]); // four items: the normal four-item bar
  assert.match(owner, /<a href="\/dashboard\/command-center\/">Command Center<\/a>/);
  assert.doesNotMatch(owner, /href="\/dashboard\/(store-orders|sales)\/|>Orders<\/a>/);
  assert.doesNotMatch(owner, /My Purchases<\/a><\/li>/); // My Purchases is in the name dropdown
  assert.doesNotMatch(owner, /orders-from-your-link/); // the owner's orders are in the Command Center, not in a referral section
  const plain = await run(PLAIN);
  assert.deepEqual(labels(navOf(plain, '<ul class="pdn-links"')), ["Home", "Products", "Partnership"]);
  assert.deepEqual(labels(navOf(plain, '<nav class="mbn"')), ["Home", "Products", "Partnership"]);
  assert.doesNotMatch(plain, /href="\/dashboard\/(store-orders|command-center|sales)\/|Command Center/); // no nav item for a non-owner
  assert.doesNotMatch(plain, /orders-from-your-link|mp-link-orders/); // a member's link orders are cards of the My Purchases timeline (none here), never a section
  assert.doesNotMatch(plain, /mbn-five/);
  const old = await run(member(undefined)); // an older API answer: no capabilities at all
  assert.equal(old, plain);
});

test("/dashboard/store-orders/ redirects to the Orders item of the Command Center, keeping the query (?filter=, ?order=)", async () => {
  const f = fake({});
  const res = await storeOrdersPage(dashOf(f, "http://www.santetest.com/dashboard/store-orders/"));
  assert.equal(res.status, 308);
  assert.equal(res.headers.get("location"), "/dashboard/command-center/#orders");
  const q = await storeOrdersPage(dashOf(f, "http://www.santetest.com/dashboard/store-orders/?filter=shipped&order=abc_1"));
  assert.equal(q.headers.get("location"), "/dashboard/command-center/?filter=shipped&order=abc_1#orders");
  assert.deepEqual(f.calls, []); // the Command Center does its own owner checks
});

test("the Command Center's Orders item: the owner sees the Orders screen, its scripts (no boot script) and styles; a non-owner gets the 404 as before", async () => {
  const f = fake({ "member/me": [OWNER], "member/owner/ping": [OK], "member/pack": [NOPACK] });
  const res = await commandCenterPage(dashOf(f, "http://www.santetest.com/dashboard/command-center/"));
  assert.equal(res.status, 200);
  const page = await res.text();
  assert.match(page, /id="phq-sec-orders"[^]*id="view-pack-orders"[^]*id="po-body"/);
  assert.match(page, /id="po-dlg-slot"/);
  assert.doesNotMatch(page, /js\/store-boot\.js/); // js/pack-partnership.js starts the screen when the item opens
  for (const js of OWNER_SCRIPTS.filter((x) => x !== "js/store-boot.js")) assert.ok(page.includes(`/${js}?v=`), js);
  for (const css of OWNER_STYLES) assert.ok(page.includes(`/${css}?v=`), css);
  assert.ok(page.indexOf("js/order-address.js") < page.indexOf("js/store-pack-orders.js") && page.indexOf("js/store-pack-orders.js") < page.indexOf("js/pack-partnership.js"));
  assert.doesNotMatch(page, /<script>[^<]/);
  const none = fake({ "member/me": [PLAIN] });
  assert.equal((await commandCenterPage(dashOf(none, "http://www.santetest.com/dashboard/command-center/"))).status, 404);
});

test("the Command Center Orders item keeps the owner gate: a dead owner ping is a 404, a rejected order goes to My Purchases, signed out goes to the store home", async () => {
  for (const reply of [NOT_FOUND, { status: 200, body: { ok: false } }, { status: 500, body: {} }]) {
    const f = fake({ "member/me": [OWNER], "member/owner/ping": [reply], "member/pack": [NOPACK] });
    const res = await commandCenterPage(dashOf(f, "http://www.santetest.com/dashboard/command-center/"));
    assert.equal(res.status, 404);
    assert.doesNotMatch(await res.text(), /view-pack-orders/);
  }
  const out = await commandCenterPage(dashOf(fake({}), "http://www.santetest.com/dashboard/command-center/", {}, ""));
  assert.equal(out.headers.get("location"), "/");
});

test("the home page carries no Orders item for the owner either", async () => {
  const f = fake({ "member/me": [OWNER], "member/pack": [NOPACK], "member/orders": [{ status: 200, body: { orders: [] } }], "member/notices": [{ status: 200, body: { notices: [] } }] });
  const res = await homePage(dashOf(f, "http://www.santetest.com/dashboard/"));
  assert.equal(res.status, 200);
  assert.deepEqual(labels(navOf(await res.text(), '<nav class="mbn"')), ["Home", "Products", "Partnership", "Command Center"]);
});

test("memberOwnerPing sends the secret and {host, token}, and only {ok: true} is ok", async () => {
  const f = fake({ "member/owner/ping": [OK, NOT_FOUND, { status: 200, body: { ok: false } }] });
  const c = { env, fetchImpl: f.fetchImpl, log: () => {} };
  assert.equal((await memberOwnerPing({ host: "demo.negosyotest.com", token: TOKEN }, c)).state, "ok");
  assert.equal(f.calls[0].auth, `Bearer ${secret}`);
  assert.deepEqual(f.calls[0].body, { host: "demo.negosyotest.com", token: TOKEN });
  assert.equal((await memberOwnerPing({ host: "demo.negosyotest.com", token: TOKEN }, c)).state, "unavailable");
  assert.equal((await memberOwnerPing({ host: "demo.negosyotest.com", token: TOKEN }, c)).state, "failed");
});

const plan = (method: string, path: string): Plan | null => planOf(method, path.split("/"), {}, {});

test("the owner proxy relays every pack order action, onboarding-link included (z8uq9mqc4b), as a POST with the body as it is", () => {
  for (const kind of ["approve", "reject", "shipment", "shipment/correct", "delivery", "return", "address", "contact", "onboarding-link", "registration-entry"]) {
    assert.deepEqual(planOf("POST", ["pack", "orders", "o1", ...kind.split("/")], {}, {}), { path: `pack/orders/o1/${kind}`, payload: {}, adapt: planOf("POST", ["pack", "orders", "o1", ...kind.split("/")], {}, {})!.adapt }, kind);
  }
  assert.equal(plan("GET", "pack/orders/o1/onboarding-link"), null, "a GET is not relayed");
  assert.equal(plan("POST", "pack/orders/o1/onboarding-link/x"), null);
  assert.equal(plan("POST", "pack/orders/o1/onboarding"), null);
});

test("registration-entry (OWNER-REG-ENTRY, z8uq9mtbpw): a POST is planned with its body untouched and goes to the owner route with host and token; a GET and a look-alike are not", async () => {
  const body = { date_of_birth: "1990-05-17", desired_username: "anasantos1", alternate_username: "anasantos2", delivery_address: { receiver_name: "Ana" }, state_version: 4 };
  const p = planOf("POST", ["pack", "orders", "o1", "registration-entry"], {}, body)!;
  assert.equal(p.path, "pack/orders/o1/registration-entry"); assert.deepEqual(p.payload, body);
  assert.equal(plan("GET", "pack/orders/o1/registration-entry"), null);
  assert.equal(plan("POST", "pack/orders/o1/registration-entry/x"), null);
  assert.equal(plan("POST", "pack/orders/o1/registration"), null);
  const f = fake({ "member/owner/pack/orders/o1/registration-entry": [OK] });
  await memberOwner({ host: "demo.negosyotest.com", token: TOKEN, visitor_ip: "1.2.3.4", plan: p }, { env, fetchImpl: f.fetchImpl, log: () => {} });
  assert.deepEqual(f.calls[0].body, { ...body, host: "demo.negosyotest.com", token: TOKEN, visitor_ip: "1.2.3.4" });
});

test("the owner proxy's allow-list has ping (S0), the Orders routes (S1) and the Store Inbox routes (S3), and refuses everything else", () => {
  assert.equal(plan("GET", "ping")?.path, "ping");
  for (const [m, p] of [["POST", "ping"], ["GET", "orders"], ["GET", "pack/orders/x/delete"], ["GET", "ping/extra"], ["DELETE", "ping"], ["GET", ".."], ["GET", "inquiries/unread/x"]]) assert.equal(plan(m, p), null, `${m} ${p}`);
  assert.equal(planOf("GET", [], {}, {}), null);
  assert.ok(PASS.has(404) && PASS.has(200) && !PASS.has(500) && !PASS.has(401));
});

test("the owner proxy passes the call to Django with the secret, host, token and visitor ip, and nothing else", async () => {
  const f = fake({ "member/owner/ping": [OK] });
  const d = { ...dashOf(f, "http://www.santetest.com/dashboard/store/api/ping"), };
  d.call = { ...d.call, visitor_ip: "203.0.113.9" };
  const res = await ownerApi(d, ["ping"]);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(f.calls[0].auth, `Bearer ${secret}`);
  assert.deepEqual(f.calls[0].body, { host: "demo.negosyotest.com", token: TOKEN, visitor_ip: "203.0.113.9" });
});

test("a visitor_ip sent by the browser never reaches Django (OWNER-VISITOR-IP, z8uq9n1kvf): the server's address is sent when there is one, else the field is absent", async () => {
  const own = { host: "demo.negosyotest.com", token: TOKEN };
  const body = { state_version: 4, visitor_ip: "198.51.100.7" };
  const p = planOf("POST", ["pack", "orders", "o1", "approve"], {}, body)!;
  for (const [server, sent] of [["203.0.113.9", { visitor_ip: "203.0.113.9" }], ["", {}], [undefined, {}]] as const) {
    const f = fake({ "member/owner/pack/orders/o1/approve": [OK] });
    await memberOwner({ ...own, visitor_ip: server, plan: p }, { env, fetchImpl: f.fetchImpl, log: () => {} });
    assert.deepEqual(f.calls[0].body, { state_version: 4, ...own, ...sent }, `function, server address ${server}`);
  }
  for (const [server, sent] of [["203.0.113.9", { visitor_ip: "203.0.113.9" }], ["", {}]] as const) {
    const f = fake({ "member/owner/pack/orders/o1/approve": [OK] });
    const d = dashOf(f, "http://www.santetest.com/dashboard/store/api/pack/orders/o1/approve", { method: "POST", headers: { origin: "http://www.santetest.com" }, body: JSON.stringify(body) });
    d.call = { ...d.call, visitor_ip: server };
    assert.equal((await ownerApi(d, ["pack", "orders", "o1", "approve"])).status, 200);
    assert.deepEqual(f.calls[0].body, { state_version: 4, ...own, ...sent }, `route, server address "${server}"`);
  }
});

test("the owner proxy: a non-owner's ping is the same 404; a path off the list never reaches Django; signed out is a 401; Django down is a 503", async () => {
  const f = fake({ "member/owner/ping": [NOT_FOUND] });
  const res = await ownerApi(dashOf(f, "http://www.santetest.com/dashboard/store/api/ping"), ["ping"]);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: { code: "not_found", message: "Not found." } });
  const off = await ownerApi(dashOf(f, "http://www.santetest.com/dashboard/store/api/orders"), ["orders"]);
  assert.equal(off.status, 404);
  const post = await ownerApi(dashOf(f, "http://www.santetest.com/dashboard/store/api/ping", { method: "POST", body: "{}" }), ["ping"]);
  assert.equal(post.status, 404);
  assert.equal(f.calls.length, 1);
  const out = await ownerApi(dashOf(f, "http://www.santetest.com/dashboard/store/api/ping", {}, ""), ["ping"]);
  assert.equal(out.status, 401);
  const down = fake({ "member/owner/ping": [{ status: 500, body: {} }] });
  assert.equal((await ownerApi(dashOf(down, "http://www.santetest.com/dashboard/store/api/ping"), ["ping"])).status, 503);
});

test("memberOwner needs the secret", async () => {
  const f = fake({});
  const a = await memberOwner({ host: "h", token: TOKEN, plan: plan("GET", "ping")! }, { env: { ...env, secret: "" }, fetchImpl: f.fetchImpl, log: () => {} });
  assert.equal(a.state, "failed");
  assert.equal(f.calls.length, 0);
});

test("only the two CSV writes wait longer than 10 s; every other owner call, and contacts/upload/check, still aborts at 10 s", async () => {
  assert.equal(timeoutFor("members/distributors/import"), CSV_WRITE_TIMEOUT_MS);
  assert.equal(timeoutFor("contacts/upload/save"), CSV_WRITE_TIMEOUT_MS);
  for (const p of ["contacts/upload/check", "ping", "members/distributors", "members/distributors/add", "contacts", "pack/orders"]) assert.equal(timeoutFor(p), 10000, p);
  const slow = (ms: number) => (...args: [string, RequestInit]) =>
    new Promise<Response>((resolve, reject) => {
      const init = args[1];
      const t = setTimeout(() => resolve(Response.json({ added: 3 }, { status: 200 })), ms);
      init.signal?.addEventListener("abort", () => { clearTimeout(t); reject(init.signal?.reason); });
    });
  const c = (fetchImpl: (...args: [string, RequestInit]) => Promise<Response>) => ({ env, fetchImpl, log: () => {} });
  const run = (path: string, ms: number, method = "POST") => memberOwner({ host: "h", token: TOKEN, plan: planOf(method, path.split("/"), {}, { text: "x" })! }, c(slow(ms)));
  const [imp, save, check, ping] = await Promise.all([
    run("members/distributors/import", 10500),
    run("contacts/upload/save", 10500),
    run("contacts/upload/check", 10500),
    run("ping", 10500, "GET"),
  ]);
  assert.deepEqual(imp, { state: "ok", status: 200, body: { added: 3 } });
  assert.equal(save.state, "ok");
  assert.equal(check.state, "failed");
  assert.equal(ping.state, "failed");
});

test("the store api route exports a maxDuration above the CSV timeout", async () => {
  const route = await import("../src/app/dashboard/store/api/[...path]/route.ts");
  assert.ok(typeof route.maxDuration === "number" && route.maxDuration * 1000 > CSV_WRITE_TIMEOUT_MS);
});
