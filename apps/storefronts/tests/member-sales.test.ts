/* ORDERS-PAGE-REWORK R-F5 (ClickUp z8uq9mq7zw): a signed-in member's read-only Orders, the sales they closed. The page and its menu item for a non-owner (since ORDERS-MENU a section of My Purchases; the owner has none), the proxy's allow-list (two reads, nothing else) and the contract calls (Django faked), and the screen script run in a stand-in browser: the table, the status
   cards that filter the member's own list, the member's details in Show details, the empty state, and, besides the one Add shipping details write, not one control that changes anything. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { PASS, memberSales, planOf } from "../src/lib/member-sales.ts";
import { purchasesPage } from "../src/lib/dashboard-flow.ts";
import { salesApi, salesPage } from "../src/lib/sales-flow.ts";
import { makeDocument } from "./dom.mjs";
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
function dashOf(f: ReturnType<typeof fake>, url: string, token = TOKEN): Dash {
  const request = new Request(url);
  return {
    site: SITE, now: new Date("2026-12-03T00:00:00Z"), appUrl: "",
    call: { request, host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const member = (caps: Record<string, unknown>): Reply => ({ status: 200, body: { member: { id: "m1", full_name: "Ana Santos", email: "a@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, capabilities: caps } } });
const OWNER = member({ sms_marketing: false, store_owner: true });
const PLAIN = member({ sms_marketing: false, store_owner: false });
const NOPACK: Reply = { status: 200, body: { pack: null, registration: null } };

test("a member's My Purchases carries the \"Orders from your link\" section below their purchases: hidden at first, the sales proxy, the scripts and sheets, no inline script, no Orders item in the bars", async () => {
  const f = fake({ "member/me": [PLAIN], "member/pack": [NOPACK], "member/orders": [{ status: 200, body: { orders: [] } }] });
  const res = await purchasesPage(dashOf(f, "http://www.santetest.com/dashboard/purchases/"));
  assert.equal(res.status, 200);
  const page = await res.text();
  assert.match(page, /<title>My Purchases \|/);
  assert.match(page, /<section class="mp-link-orders" id="orders-from-your-link"[^>]* hidden>/);
  assert.match(page, /<h2 id="h-sales" tabindex="-1">Orders from your link<\/h2>/);
  assert.ok(page.indexOf("Orders from your link") > page.indexOf('id="pp-dash-orders"'), "below the member's own purchases");
  assert.match(page, /id="po-body"/);
  assert.match(page, /data-owner-api="\/dashboard\/sales\/api"/);
  assert.match(page, /js\/owner-dash\.js\?v=[0-9a-f]{8}/);
  assert.match(page, /js\/member-sales\.js\?v=[0-9a-f]{8}/);
  assert.ok(page.indexOf("js/owner-dash.js") < page.indexOf("js/member-sales.js"));
  assert.doesNotMatch(page, /store-pack-orders\.js|store-registrations\.js|store-recovery\.js/); // none of the owner's controls
  assert.doesNotMatch(page, /<script>[^<]/);
  assert.doesNotMatch(page, /<a [^>]*href="\/dashboard\/sales\/"/);
  const own = [...page.matchAll(/ id="(po-body|view-pack-orders|h-sales|pp-dash-sales)"/g)].map((m) => m[1]);
  assert.equal(new Set(own).size, own.length, "no duplicate ids");
});

const AFFILIATE = member({ sms_marketing: false, store_owner: false, affiliate: true });
const ORDERS_PAGE_MARKUP = /ol-tiles|ol-tile\b|po-hero|ol-hero|so-hero|ol-search|ol-table|ol-pager|Your sales|Search order|po-head\b/;

test("ORDERS-MENU-MYPURCHASES-LAYOUT: the member's My Purchases keeps its own design: the link orders are drawn in the purchase timeline's card style, with none of the Orders page's markup", async () => {
  const f = fake({ "member/me": [PLAIN], "member/pack": [NOPACK], "member/orders": [{ status: 200, body: { orders: [] } }] });
  const page = await (await purchasesPage(dashOf(f, "http://www.santetest.com/dashboard/purchases/"))).text();
  const section = /<section class="mp-link-orders"[^]*?<\/section>/.exec(page)![0];
  assert.match(section, /<div class="mp-timeline mp-link-list" id="po-body"/, "the cards go in the timeline look");
  assert.doesNotMatch(page, ORDERS_PAGE_MARKUP);
  assert.doesNotMatch(section, /<table|<input|view-pack-orders|po-hero-on/);
  assert.match(page, /css\/pack-purchases\.css\?v=[0-9a-f]{8}/);
});

test("the legacy affiliate's My Purchases is mp cards only: no link-orders section, no Orders page markup, no script of it; the owner's My Purchases has none either", async () => {
  const f = fake({ "member/me": [AFFILIATE], "member/pack": [{ status: 403, body: { error: { code: "affiliate_not_allowed", message: "No." } } }], "member/orders": [{ status: 403, body: { error: { code: "affiliate_not_allowed", message: "No." } } }] });
  const res = await purchasesPage(dashOf(f, "http://www.santetest.com/dashboard/purchases/"));
  assert.equal(res.status, 200);
  const page = await res.text();
  assert.match(page, /class="mp-page"/);
  assert.doesNotMatch(page, ORDERS_PAGE_MARKUP);
  assert.doesNotMatch(page, /orders-from-your-link|mp-link-orders|po-body|member-sales\.js|owner-dash\.js|pp-dash-sales|sales\/api/);
});

test("/dashboard/sales/ redirects to the section of My Purchases (for everyone: My Purchases does the sign-in and owner checks); the owner has no such section", async () => {
  const f = fake({});
  for (const token of [TOKEN, ""]) {
    const res = await salesPage(dashOf(f, "http://www.santetest.com/dashboard/sales/", token));
    assert.equal(res.status, 308);
    assert.equal(res.headers.get("location"), "/dashboard/purchases/#orders-from-your-link");
  }
  assert.deepEqual(f.calls, []);
  const o = fake({ "member/me": [OWNER], "member/pack": [NOPACK], "member/orders": [{ status: 200, body: { orders: [] } }] });
  const page = await (await purchasesPage(dashOf(o, "http://www.santetest.com/dashboard/purchases/"))).text();
  assert.doesNotMatch(page, /orders-from-your-link|member-sales\.js/);
});

test("the proxy's allow-list is two GET reads (sales, sales/<id>) and one POST write (sales/<id>/address)", () => {
  assert.deepEqual(planOf("GET", ["sales"], { status: "review", q: " Ana ", page: "2", junk: "x" }), { path: "sales", payload: { status: "review", q: "Ana", page: 2 } });
  assert.deepEqual(planOf("GET", ["sales"], { status: "everything" }), { path: "sales", payload: {} });
  assert.deepEqual(planOf("GET", ["sales", "ord_1"], {}), { path: "sales/ord_1", payload: {} });
  for (const [m, p] of [["POST", ["sales"]], ["GET", ["sales", "a", "b"]], ["GET", ["sales", ".."]], ["DELETE", ["sales", "a"]], ["GET", ["owner", "ping"]], ["GET", []], ["PATCH", ["sales", "a"]]] as const) assert.equal(planOf(m, p, {}), null, `${m} ${p.join("/")}`);
  assert.deepEqual(planOf("POST", ["sales", "o1", "address"], {}, { state_version: 3, receiver_name: "Ana", zip: "1870", evil: "x", receiver_mobile: 5 }), { path: "sales/o1/address", payload: { state_version: 3, receiver_name: "Ana", zip: "1870" } });
  for (const [m, p] of [["GET", ["sales", "o1", "address"]], ["POST", ["sales", "o1", "approve"]], ["POST", ["sales", "..", "address"]]] as const) assert.equal(planOf(m, p, {}), null, `${m} ${p.join("/")}`);
  assert.ok(PASS.has(404) && PASS.has(200) && PASS.has(409) && PASS.has(422) && !PASS.has(500));
});

test("the proxy posts {host, token, status, q, page} to member/sales/ and {host, token} to member/sales/<id>/, and passes the answer on", async () => {
  const rows = { rows: [], counts: {}, shipping_enabled: false, page: 1, has_more: false };
  const f = fake({ "member/sales": [{ status: 200, body: rows }], "member/sales/o1": [{ status: 404, body: { error: { code: "not_found", message: "Not found." } } }] });
  const list = await salesApi(dashOf(f, "http://www.santetest.com/dashboard/sales/api/sales?status=review&q=ana"), ["sales"]);
  assert.equal(list.status, 200);
  assert.deepEqual(await list.json(), rows);
  assert.deepEqual(f.calls[0], { path: "member/sales", body: { status: "review", q: "ana", host: "demo.negosyotest.com", token: TOKEN } });
  const one = await salesApi(dashOf(f, "http://www.santetest.com/dashboard/sales/api/sales/o1"), ["sales", "o1"]);
  assert.equal(one.status, 404);
  assert.deepEqual(f.calls[1].body, { host: "demo.negosyotest.com", token: TOKEN });
  assert.equal((await salesApi(dashOf(f, "http://www.santetest.com/x"), ["pack", "orders"])).status, 404);
  assert.equal((await salesApi(dashOf(f, "http://www.santetest.com/x?", ""), ["sales"])).status, 401);
  const down = await memberSales({ host: "h", token: TOKEN, plan: { path: "sales", payload: {} } }, { env, fetchImpl: () => Promise.reject(new Error("down")), log: () => {} });
  assert.equal(down.state, "failed");
});

/* ---- the screen script ---- */
const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const tick = () => new Promise<void>((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 12; i++) await tick(); };
type N = { parentNode: N | null; tagName: string; textContent: string; classList: { contains(c: string): boolean }; all(t?: (n: N) => boolean): N[]; fire(t: string, e?: object): void; appendChild(n: N): N; setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; value: string };
type Doc = { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: (s: string) => N | null };

const sale = (id: string, n: string, over: Record<string, unknown> = {}) => ({ id, number: n, placed_at: "2026-12-04T02:00:00Z", member_name: `Member ${n}`, package: "regular", total: 148800, status: "review", ...over });

async function openSales(o: { section?: boolean; rows: Record<string, unknown>[]; counts?: Record<string, number>; shipping?: boolean; more?: boolean; address?: { status: number; body: unknown }; contact?: { status: number; body: unknown } }) {
  const doc = makeDocument() as unknown as Doc;
  const app = doc.createElement("div"); app.setAttribute("class", "sms-app so-orders so-sales"); app.setAttribute("data-owner-api", "/dashboard/sales/api"); doc.body.appendChild(app);
  const section = doc.createElement("section"); section.setAttribute("id", "orders-from-your-link"); (section as unknown as { hidden: boolean }).hidden = true;
  if (o.section) doc.body.appendChild(section);
  const vw = doc.createElement("div"); vw.setAttribute("id", "view-pack-orders"); app.appendChild(vw);
  const body = doc.createElement("div"); body.setAttribute("id", "po-body"); vw.appendChild(body);
  doc.querySelectorAll = () => [];
  doc.querySelector = (sel: string) => (sel === "[data-owner-api]" ? app : null);
  const calls: string[] = [];
  const fetch = (url: string, init: { method: string; body?: string }) => {
    calls.push(`${init.method} ${url}${init.body ? " " + init.body : ""}`);
    const u = new URL(url, "http://x");
    let ans: { status: number; body: unknown } = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    if (init.method === "POST" && /^\/dashboard\/sales\/api\/sales\/[^/]+\/contact\/$/.test(u.pathname)) {
      ans = o.contact ?? { status: 200, body: { email: "new@example.test", mobile: "09171234567", saved_message: "Saved. The member can sign in with the new email." } };
    } else if (init.method === "POST" && /^\/dashboard\/sales\/api\/sales\/[^/]+\/address\/$/.test(u.pathname)) {
      const id = u.pathname.split("/")[5], r = o.rows.find((x) => x.id === id);
      if (!o.address && r) { r.missing_address = false; r.needs_attention = false; } /* the server's list now says the address is on file */
      ans = o.address ?? { status: 200, body: { ...r, missing_address: false, needs_attention: false, state_version: 4, member: { name: "Joy" }, address: { line: "12 Mabini St", receiver_name: "Ana" } } };
    } else if (u.pathname === "/dashboard/sales/api/sales/") {
      const st = u.searchParams.get("status"), q = (u.searchParams.get("q") ?? "").toLowerCase();
      const all = o.rows.filter((r) => (!st || r.status === st) && (!q || String(r.number).toLowerCase().includes(q))), page = Number(u.searchParams.get("page") ?? 1);
      ans = { status: 200, body: { rows: all.slice((page - 1) * 10, page * 10), counts: o.counts ?? {}, shipping_enabled: o.shipping === true, page, has_more: o.more === true || all.length > page * 10 } };
    } else if (/^\/dashboard\/sales\/api\/sales\/[^/]+\/$/.test(u.pathname)) {
      const id = u.pathname.split("/")[5], r = o.rows.find((x) => x.id === id);
      if (r) ans = { status: 200, body: { ...r, member: { name: "Joy Dela Cruz", username: "joyd", mobile: "+639171112222", email: "joy@example.test", email_state: "pending", mobile_state: "verified", has_signed_in: false, city: "Pasig", province: "Metro Manila" }, address: r.missing_address === true ? { line: "", barangay: "", city: "", province: "", zip: "", landmark: "", receiver_name: "", receiver_mobile: "" } : { line: "12 Kalayaan St", barangay: "Brgy Kapitolyo", city: "Pasig", province: "Metro Manila", zip: "1603", landmark: "Blue gate", receiver_name: "Rey Receiver", receiver_mobile: "09171234567" } } };
    }
    return Promise.resolve({ ok: ans.status === 200, status: ans.status, json: () => Promise.resolve(ans.body) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800 };
  const context = vm.createContext({
    window, document: doc, location: { search: "", pathname: "/dashboard/sales/", replace() {} }, console, URLSearchParams, Promise, Intl, Date, URL,
    Event: class { type: string; constructor(t: string) { this.type = t; } }, setTimeout, clearTimeout, requestAnimationFrame() {}, fetch, encodeURIComponent,
  });
  for (const f of ["sante-toast.js", "owner-dash.js", "order-address.js", "order-contact.js", "member-sales.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  await settle();
  const $ = (id: string) => doc.getElementById(id)!;
  const rows = () => $("po-body").all((n) => n.classList.contains("mp-event"));
  return { $, rows, calls, settle, section: () => (section as unknown as { hidden: boolean }).hidden, page: () => doc.body.textContent, body: () => doc.body as N };
}

test("\"Orders from your link\" stays hidden for a member with no such orders, opens once there is one", async () => {
  const none = await openSales({ section: true, rows: [] });
  assert.equal(none.section(), true, "no orders: the section never shows");
  const some = await openSales({ section: true, rows: [sale("o1", "SMP1"), sale("o2", "SMP2", { status: "rejected" })] });
  assert.equal(some.section(), false, "one order or more: the section shows");
  assert.equal(some.rows().length, 2);
});

const pillOf = (r: N) => r.all((n) => n.classList.contains("mp-pill"))[0];
const toggleOf = (r: N) => r.all((n) => n.tagName === "BUTTON" && (n.textContent === "View order" || n.textContent === "Hide details"))[0];
const ORDERS_PAGE = ["ol-tiles", "ol-tile", "ol-hero", "po-hero", "ol-search", "ol-tools", "ol-table", "ol-row", "ol-th", "ol-pager", "ol-clear", "so-hero"];

test("each order from the link is a My Purchases card: headline, status pill, date, order number line, total and View order; no banner, status cards, search or table", async () => {
  const t = await openSales({ rows: [sale("o1", "SMP1"), sale("o2", "SMP2", { package: "sale_a", status: "rejected" }), sale("o3", "SMP3", { package: "sale_b", status: "ready" })], counts: { review: 1 } });
  const cls = (r: N, c: string) => r.all((n) => n.classList.contains(c));
  assert.equal(t.rows().length, 3);
  for (const r of t.rows()) assert.equal(r.tagName, "ARTICLE");
  assert.deepEqual(t.rows().map((r) => cls(r, "mp-event-top")[0].all((n) => n.tagName === "B")[0].textContent), ["Santé Membership Package, Regular", "Santé Membership Package, Upgrade Sale Package A", "Santé Membership Package, Upgrade Sale Package B"]);
  assert.deepEqual(t.rows().map((r) => pillOf(r).textContent), ["Under review", "Rejected", "Verified"]); // no shipping: ready is just Verified
  assert.deepEqual(t.rows().map((r) => pillOf(r).classList.contains("mp-pill-warn") ? "warn" : pillOf(r).classList.contains("mp-pill-rej") ? "rej" : "ok"), ["warn", "rej", "ok"]);
  assert.ok(t.rows()[1].classList.contains("mp-event-rej"));
  assert.deepEqual(t.rows().map((r) => cls(r, "mp-event-mid")[0].textContent), ["SMP1 · Member SMP1", "SMP2 · Member SMP2", "SMP3 · Member SMP3"]);
  assert.deepEqual(t.rows().map((r) => cls(r, "mp-amt")[0].textContent), ["₱1,488.00", "₱1,488.00", "₱1,488.00"]);
  assert.match(cls(t.rows()[0], "mp-event-date")[0].textContent, /^Dec 4, 2026$/);
  assert.deepEqual(t.rows().map((r) => toggleOf(r).textContent), ["View order", "View order", "View order"]);
  assert.ok(toggleOf(t.rows()[0]).classList.contains("mp-rcpt"));
  const body = t.$("po-body");
  for (const c of ORDERS_PAGE) assert.equal(body.all((n) => n.classList.contains(c)).length, 0, c);
  assert.equal(body.all((n) => n.tagName === "INPUT" || n.tagName === "TABLE").length, 0, "no search box, no table");
  assert.doesNotMatch(body.textContent, /Your sales|Under review.*Needs attention.*Verified.*Rejected \/ RTS|Search/);
  const read = t.calls.filter((c) => c.startsWith("GET "));
  assert.ok(read.every((c) => !/status=|q=/.test(c)), "no filter or search is asked of the server");
});

test("View order opens the card's Details: the order, the buyer and the whole delivery address the backend sends, and nothing here changes anything", async () => {
  const t = await openSales({ rows: [sale("o1", "SMP1", { status: "ready" })], shipping: true });
  const row = () => t.rows()[0];
  const buttons = (n: N) => n.all((x) => x.tagName === "BUTTON").map((b) => b.textContent);
  assert.deepEqual(buttons(row()), ["View order"]);
  assert.ok(!row().all((n) => n.classList.contains("mp-fold")).length, "closed: no fold");
  toggleOf(row()).fire("click"); await t.settle();
  const fold = row().all((n) => n.classList.contains("mp-fold"))[0];
  assert.ok(fold, "the Details fold of the card");
  assert.equal(fold.all((n) => n.tagName === "DL" && n.classList.contains("mp-dl")).length, 1);
  const text = fold.textContent;
  for (const v of ["SMP1", "Joy Dela Cruz", "joyd", "+639171112222", "joy@example.test", "Rey Receiver", "09171234567", "12 Kalayaan St, Brgy Kapitolyo, Pasig, Metro Manila, 1603", "Blue gate", "Regular · ₱1,488", "₱1,488.00", "Ready to ship"]) assert.ok(text.includes(v), v);
  assert.ok(!/[*•]/.test(text), "nothing masked");
  assert.equal((text.match(/\(not yet verified\)/g) ?? []).length, 1, "the pending email is marked");
  assert.doesNotMatch(row().textContent, /Approve|Reject\b|Book to courier|Register|Help this member|Start registration|Mark delivered|Add shipment/);
  assert.deepEqual(buttons(row()), ["Hide details", "Update"], "the only write beside Add shipping details is the contact Update");
  assert.equal(toggleOf(row()).getAttribute("aria-expanded"), "true");
  assert.ok(t.calls.every((c) => c.startsWith("GET ")), "only reads");
  toggleOf(row()).fire("click"); await t.settle();
  assert.ok(!row().all((n) => n.classList.contains("mp-fold")).length, "Hide details closes the fold");
});

test("an order can be open next to another one: each card has its own Details", async () => {
  const t = await openSales({ rows: [sale("o1", "SMP1"), sale("o2", "SMP2")] });
  toggleOf(t.rows()[0]).fire("click"); await t.settle();
  toggleOf(t.rows()[1]).fire("click"); await t.settle();
  assert.equal(t.$("po-body").all((n) => n.classList.contains("mp-fold")).length, 2);
});

test("no orders: the section stays hidden and draws no card, no empty banner", async () => {
  const t = await openSales({ section: true, rows: [] });
  assert.equal(t.rows().length, 0);
  assert.equal(t.$("po-body").textContent, "");
  assert.equal(t.section(), true);
});

test("10 orders a page: a plain Show more adds the next page under the cards, until the server has no more; there is no pager, filter or search", async () => {
  const many = Array.from({ length: 23 }, (_, i) => sale(`o${i + 1}`, `SMP${String(i + 1).padStart(2, "0")}`, i % 2 ? { status: "rejected" } : {}));
  const t = await openSales({ rows: many, counts: { review: 12, rejected: 11 } });
  const nos = () => t.rows().map((r) => r.all((n) => n.classList.contains("mp-event-mid"))[0].textContent.split(" · ")[0]);
  const more = () => t.$("po-body").all((n) => n.tagName === "BUTTON" && n.textContent === "Show more")[0];
  assert.equal(t.rows().length, 10);
  assert.ok(more());
  more().fire("click"); await t.settle();
  assert.ok(t.calls.some((c) => /page=2/.test(c)));
  assert.equal(t.rows().length, 20, "the next page is added, the first stays");
  assert.equal(nos()[0], "SMP01"); assert.equal(nos()[10], "SMP11");
  more().fire("click"); await t.settle();
  assert.equal(t.rows().length, 23);
  assert.ok(!more(), "no more pages: no Show more");
  const few = await openSales({ rows: many.slice(0, 5) });
  assert.ok(!few.$("po-body").all((n) => n.textContent === "Show more").length, "one page: no Show more");
  for (const c of ORDERS_PAGE) assert.equal(t.$("po-body").all((n) => n.classList.contains(c)).length, 0, c);
});

test("the script draws the Orders page's markup nowhere: no hero, status cards, search, table or pager in the file", () => {
  const js = readFileSync(path.join(PUBLIC, "js", "member-sales.js"), "utf8");
  for (const w of ["ol-tiles", "ol-tile", "ol-hero", "po-hero", "ol-search", "ol-table", "ol-pager", "so-hero", "Your sales", "STAGES", "Search orders", "mc-rowwrap"]) assert.ok(!js.includes(w), w);
  assert.match(js, /"mp-event/); assert.match(js, /mp-pill mp-pill-/); assert.match(js, /"mp-amt"/); assert.match(js, /"mp-fold"/);
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|document\.write/);
});

test("the proxy posts the address body to member/sales/<id>/address/ and passes a 409 and a 422 on", async () => {
  const f = fake({ "member/sales/o1/address": [{ status: 200, body: { id: "o1" } }, { status: 422, body: { error: { code: "invalid_address", message: "Check.", fields: { zip: ["Bad."] } } } }, { status: 409, body: { error: { code: "address_on_file", message: "On file." } } }] });
  const mk = (b: unknown) => { const d = dashOf(f, "http://www.santetest.com/dashboard/sales/api/sales/o1/address/"); return { ...d, call: { ...d.call, request: new Request("http://www.santetest.com/dashboard/sales/api/sales/o1/address/", { method: "POST", body: JSON.stringify(b) }) } } as Dash; };
  const body = { state_version: 3, receiver_name: "Ana", receiver_mobile: "09175550705", line: "1 A St", province: "Rizal", city: "Antipolo", barangay: "SR", landmark: "x", zip: "1870" };
  assert.equal((await salesApi(mk(body), ["sales", "o1", "address"])).status, 200);
  assert.deepEqual(f.calls[0].body, { ...body, host: "demo.negosyotest.com", token: TOKEN });
  assert.equal((await salesApi(mk(body), ["sales", "o1", "address"])).status, 422);
  assert.equal((await salesApi(mk(body), ["sales", "o1", "address"])).status, 409);
  assert.equal((await salesApi(mk([1]), ["sales", "o1", "address"])).status, 400);
});

const GOODA: Record<string, string> = { receiver_name: "Ana Santos", receiver_mobile: "917 555 0705", province: "Rizal", city: "Antipolo", barangay: "San Roque", zip: "1870", line: "12 Mabini St, Unit 3B", landmark: "Near the barangay hall" };
async function openAddr(extra: Record<string, unknown> = {}, address?: { status: number; body: unknown }) {
  const t = await openSales({ rows: [sale("o1", "SMP1", { status: "ready", needs_attention: true, missing_address: true, state_version: 3, ...extra })], address });
  t.rows()[0].all((n) => n.tagName === "BUTTON" && n.textContent === "View order")[0].fire("click"); await t.settle();
  const open = t.$("po-body").all((n) => n.getAttribute("id") === "ad-open-o1")[0];
  return { t, open };
}
const fillA = (t: Awaited<ReturnType<typeof openSales>>, vals: Record<string, string>) => { for (const [k, v] of Object.entries(vals)) { const i = t.body().all((n) => n.getAttribute("id") === `ad-${k}-o1`)[0]; i.value = v; i.fire("input"); } };
const saveBtn = (t: Awaited<ReturnType<typeof openSales>>) => t.body().all((n) => n.tagName === "BUTTON" && n.textContent === "Continue")[0];

test("ORDERS-LOCAL-FEEDBACK-4: a paid order with no shipping details wears the Needs attention chip (the card's count), Ready to ship only when it can be booked, and it turns back once the address is added", async () => {
  const rows = [sale("o1", "SMP1", { status: "ready", needs_attention: true, missing_address: true, state_version: 3 }), sale("o2", "SMP2", { status: "ready", needs_attention: false, missing_address: false }), sale("o3", "SMP3", { status: "ready", missing_address: true }), sale("o4", "SMP4", { status: "review", needs_attention: true }), sale("o5", "SMP5", { status: "shipped", needs_attention: false, missing_address: false })];
  const five = await openSales({ rows, shipping: true });
  assert.deepEqual(five.rows().map((r) => pillOf(r).textContent), ["Needs attention", "Ready to ship", "Needs attention", "Under review", "Shipped"]);
  const three = await openSales({ rows: rows.slice(0, 2) });
  assert.deepEqual(three.rows().map((r) => pillOf(r).textContent), ["Needs attention", "Verified"]);
  const { t, open } = await openAddr();
  assert.equal(pillOf(t.rows()[0]).textContent, "Needs attention");
  open!.fire("click"); await t.settle();
  fillA(t, GOODA); saveBtn(t).fire("click"); await t.settle();
  assert.equal(pillOf(t.rows()[0]).textContent, "Verified", "address added: the chip is no longer Needs attention");
});

test("Add shipping details on the Sales view: only when the order has no address; saves with state_version and the order stops needing it", async () => {
  const none = await openSales({ rows: [sale("o1", "SMP1", { status: "ready", missing_address: false })] });
  none.rows()[0].all((n) => n.tagName === "BUTTON" && n.textContent === "View order")[0].fire("click"); await none.settle();
  assert.ok(!none.$("po-body").textContent.includes("Add shipping details"));
  const { t, open } = await openAddr();
  assert.ok(open, "the button is in the order's Details");
  assert.ok(open.classList.contains("mp-rcpt"), "in the My Purchases action style");
  assert.match(t.rows()[0].textContent, /no shipping details yet/);
  assert.ok(t.rows()[0].all((n) => n.getAttribute("id") === "ct-open-o1").length === 1, "the contact Update beside it");
  open.fire("click"); await t.settle();
  fillA(t, GOODA); saveBtn(t).fire("click"); await t.settle();
  const post = t.calls.filter((c) => c.startsWith("POST") && /address\/ /.test(c));
  assert.equal(post.length, 1);
  assert.deepEqual(JSON.parse(post[0].replace(/^POST \S+ /, "")), { state_version: 3, receiver_name: "Ana Santos", receiver_mobile: "09175550705", line: "12 Mabini St, Unit 3B", province: "Rizal", city: "Antipolo", barangay: "San Roque", landmark: "Near the barangay hall", zip: "1870" });
  assert.ok(t.$("po-body").textContent.includes("12 Mabini St"), "the Details now show the address");
  assert.ok(!t.page().includes("Save shipping details") && !saveBtn(t), "the pop-up closes after the save");
});

test("Add shipping details on the Sales view: client checks block the post; 422 marks fields; stale 409 says changed; other 409 shows the server's message", async () => {
  const a = await openAddr(); a.open.fire("click"); await a.t.settle();
  fillA(a.t, { ...GOODA, receiver_name: "", receiver_mobile: "817 555 0705", zip: "18A" }); saveBtn(a.t).fire("click"); await a.t.settle();
  assert.ok(!a.t.calls.some((c) => c.startsWith("POST")));
  for (const w of ["Enter the receiver name.", "10-digit mobile number, starting with 9", "4-digit ZIP code"]) assert.ok(a.t.page().includes(w), w);
  for (const [ans, want, notWant] of [
    [{ status: 422, body: { error: { code: "invalid_address", message: "Check.", fields: { zip: ["That ZIP code does not match the city."] } } } }, "That ZIP code does not match the city.", "This order changed"],
    [{ status: 409, body: { error: { code: "stale", message: "Old." } } }, "This order changed", "Shipping details added"],
    [{ status: 409, body: { error: { code: "address_on_file", message: "This order already has shipping details." } } }, "This order already has shipping details.", "This order changed"],
  ] as const) {
    const { t, open } = await openAddr({}, ans); open.fire("click"); await t.settle();
    fillA(t, GOODA); saveBtn(t).fire("click"); await t.settle();
    const seen = t.page(); /* field errors stay in the form; a stale or other 409 is a toast (TOAST-MATCH-DASH) */
    assert.ok(seen.includes(want), want);
    assert.ok(!seen.includes(notWant), notWant);
  }
});

test("the proxy lets one more write through: sales/<id>/contact with only new_email and new_mobile", () => {
  assert.deepEqual(planOf("POST", ["sales", "o1", "contact"], {}, { new_email: "a@b.test", new_mobile: "09171234567", state_version: 3, evil: "x", new_mobile2: 1 }), { path: "sales/o1/contact", payload: { new_email: "a@b.test", new_mobile: "09171234567" } });
  assert.equal(planOf("GET", ["sales", "o1", "contact"], {}), null);
  assert.equal(planOf("POST", ["sales", "..", "contact"], {}, {}), null);
});

test("Sales Show details: the Member card shows the full Email with Update; the form posts only new_email and new_mobile, shows the saved message and reads the order again; field errors show inline; no help flow", async () => {
  const t = await openSales({ rows: [sale("o1", "SMP1", { status: "verified" })] });
  const open = () => t.rows()[0].all((n) => n.tagName === "BUTTON")[0].fire("click");
  open(); await t.settle();
  const wrap = () => t.rows()[0];
  const btn = (label: string) => wrap().all((n) => n.tagName === "BUTTON" && n.textContent === label)[0];
  assert.ok(wrap().textContent.includes("joy@example.test"));
  assert.equal((wrap().textContent.match(/\(not yet verified\)/g) ?? []).length, 1, "the pending email is marked");
  assert.ok(!/Help this member|sign in/i.test(wrap().textContent));
  btn("Update").fire("click"); await t.settle();
  const pop = () => t.body(), pbtn = (label: string) => pop().all((n) => n.tagName === "BUTTON" && n.textContent === label)[0];
  assert.match(pop().textContent, /New email/); assert.match(pop().textContent, /New mobile/);
  assert.ok(pbtn("Continue") && !pbtn("Cancel") && !pbtn("Close"), "one Continue, no Cancel or Close button");
  assert.equal(pop().all((n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "Close").length, 1, "the X");
  pbtn("Continue").fire("click"); await t.settle();
  assert.match(pop().textContent, /Nothing to change\. Enter a new email or mobile\./);
  const input = (name: string) => pop().all((n) => n.getAttribute("name") === name)[0];
  const em = input("new_email"); em.value = "new@example.test"; em.fire("input");
  const mo = input("new_mobile"); mo.value = "917 123 4567"; mo.fire("input");
  pbtn("Continue").fire("click"); await t.settle();
  const post = t.calls.filter((c) => /^POST .*sales\/o1\/contact\/ /.test(c));
  assert.equal(post.length, 1, t.calls.join("\n"));
  assert.deepEqual(JSON.parse(post[0].replace(/^POST \S+ /, "")), { new_email: "new@example.test", new_mobile: "09171234567" });
  assert.ok(t.$("po-body").textContent.length > 0);
  assert.ok(t.calls.filter((c) => /^GET .*sales\/o1\/$/.test(c)).length >= 2, "the order detail is read again");
  assert.ok(!pbtn("Continue"), "the pop-up closes");
});

test("Sales Update: 422 and 409 field messages show under the fields, and another 409 shows its message", async () => {
  const bad = await openSales({ rows: [sale("o1", "SMP1", { status: "verified" })], contact: { status: 422, body: { code: "invalid", message: "Check.", fields: { new_email: "That email is already used by another member." } } } });
  bad.rows()[0].all((n) => n.tagName === "BUTTON")[0].fire("click"); await bad.settle();
  const w = () => bad.rows()[0];
  w().all((n) => n.tagName === "BUTTON" && n.textContent === "Update")[0].fire("click"); await bad.settle();
  const em = bad.body().all((n) => n.getAttribute("name") === "new_email")[0]; em.value = "x@example.test"; em.fire("input");
  bad.body().all((n) => n.tagName === "BUTTON" && n.textContent === "Continue")[0].fire("click"); await bad.settle();
  assert.match(bad.body().textContent, /already used by another member/);
  const closed = await openSales({ rows: [sale("o1", "SMP1", { status: "verified" })], contact: { status: 409, body: { code: "member_closed", message: "This member's account is closed." } } });
  closed.rows()[0].all((n) => n.tagName === "BUTTON")[0].fire("click"); await closed.settle();
  const c = () => closed.rows()[0];
  c().all((n) => n.tagName === "BUTTON" && n.textContent === "Update")[0].fire("click"); await closed.settle();
  const mo = closed.body().all((n) => n.getAttribute("name") === "new_mobile")[0]; mo.value = "9171234567"; mo.fire("input");
  closed.body().all((n) => n.tagName === "BUTTON" && n.textContent === "Continue")[0].fire("click"); await closed.settle();
  assert.match(closed.page(), /This member's account is closed\./);
});

test("Sales: Update is gone for a shipped order and follows the API flag when it is sent", async () => {
  for (const over of [{ status: "shipped" }, { status: "delivered" }, { status: "verified", contact_update_allowed: false }]) {
    const t = await openSales({ rows: [sale("o1", "SMP1", over)] });
    t.rows()[0].all((n) => n.tagName === "BUTTON")[0].fire("click"); await t.settle();
    const w = t.rows()[0];
    assert.ok(w.textContent.includes("joy@example.test"), JSON.stringify(over));
    assert.ok(!w.all((n) => n.tagName === "BUTTON" && n.textContent === "Update").length, JSON.stringify(over));
  }
  const on = await openSales({ rows: [sale("o1", "SMP1", { status: "shipped", contact_update_allowed: true })] });
  on.rows()[0].all((n) => n.tagName === "BUTTON")[0].fire("click"); await on.settle();
  assert.equal(on.rows()[0].all((n) => n.tagName === "BUTTON" && n.textContent === "Update").length, 1, "contact_update_allowed wins over the status");
});
