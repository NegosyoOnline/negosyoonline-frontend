/* ORDERS-PAGE-REWORK R-F5 (ClickUp z8uq9mq7zw): a signed-in member's orders from their link, the sales they closed. Since ORDERS-MENU-MYPURCHASES-LAYOUT (Coach Ed, 2026-12-20) they are cards of the My Purchases timeline, drawn on the server by the one purchase-card renderer:
   the page, the proxy's allow-list (two reads, nothing else) and the contract calls (Django faked), and the small script run in a stand-in browser (the buyer's details when Details open, Add shipping details and Update). */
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


const AFFILIATE = member({ sms_marketing: false, store_owner: false, affiliate: true });
const ORDERS_PAGE_MARKUP = /ol-tiles|ol-tile\b|po-hero|ol-hero|so-hero|ol-search|ol-table|ol-pager|Your sales|Search order|po-head\b/;
const sale = (id: string, n: string, over: Record<string, unknown> = {}) => ({ id, number: n, placed_at: "2026-12-04T02:00:00Z", member_name: `Member ${n}`, package: "regular", total: 148800, status: "review", needs_attention: false, state_version: 3, missing_address: false, ...over });
const salesPageOf = (rows: Record<string, unknown>[], more = false): Reply => ({ status: 200, body: { rows, counts: {}, shipping_enabled: true, page: 1, has_more: more } });
const OWN_PACK_ORDERS: Reply = { status: 200, body: { cards: [] } };
const page = async (f: ReturnType<typeof fake>) => (await purchasesPage(dashOf(f, "http://www.santetest.com/dashboard/purchases/"))).text();
const articles = (html: string) => html.match(/<article class="mp-event[^]*?<\/article>/g) ?? [];

const LINK_ROWS = [
  sale("o1", "SMP90090", { status: "ready", needs_attention: true, missing_address: true, placed_at: "2026-12-10T02:00:00Z" }),
  sale("o2", "SMP90091", { status: "delivered", placed_at: "2026-12-08T02:00:00Z", package: "sale_a" }),
  sale("o3", "SMP90092", { status: "review", placed_at: "2026-12-06T02:00:00Z" }),
  sale("o4", "SMP90093", { status: "shipped", placed_at: "2026-12-05T02:00:00Z", needs_attention: false }),
];
const linkFake = () => fake({ "member/me": [PLAIN], "member/pack": [NOPACK], "member/orders": [OWN_PACK_ORDERS], "member/sales": [salesPageOf(LINK_ROWS)] });

test("ORDERS-MENU-MYPURCHASES-LAYOUT: a member's link orders are mp-event cards with the tracker in the same right-hand timeline beside the membership card, not a separate section", async () => {
  const body = await page(linkFake());
  const grid = /<div class="mp-grid">([^]*?)<\/div>\s*<\/div>\s*<div class="sms-app/.exec(body);
  assert.ok(grid, "the grid, then only the pop-up host after it");
  const inGrid = grid![1];
  assert.match(inGrid, /<aside class="mp-card" aria-label="Membership card">/);
  assert.match(inGrid, /<div class="mp-card-kicker">Demo Store<\/div>/, "ORDERS-MENU-STAGING-FIX: the member card eyebrow is the store name only");
  assert.doesNotMatch(inGrid, /mp-card-kicker">[^<]*Membership/);
  assert.match(inGrid, /<section class="mp-timeline" id="purchase-timeline"/);
  const cards = articles(inGrid);
  assert.equal(cards.length, 4, "each link order is a card of the one timeline");
  for (const c of cards) { assert.match(c, /<ol class="mp-steps" aria-label="Order progress">|<p class="mp-note">/); assert.match(c, /<details class="mp-fold">/); assert.match(c, /<div class="mp-event-bot">/); assert.doesNotMatch(c, /data-mp-receipt|View receipt/); }
  assert.doesNotMatch(body, /mp-link-orders|mp-link-list|id="po-body"|id="h-sales"|Orders from your link/);
  assert.doesNotMatch(body, ORDERS_PAGE_MARKUP);
  assert.equal(body.split("mp-year\">").length - 1, 1, "one 2026 group, newest card first");
  assert.deepEqual(cards.map((c) => /id="order-(SMP\d+)"/.exec(c)![1]), ["SMP90090", "SMP90091", "SMP90092", "SMP90093"]);
  /* the second line carries the buyer; the date and amount are the card's own */
  assert.match(cards[0], /<div class="mp-event-mid">SMP90090 &middot; From your link &middot; Member SMP90090 &middot; Registration pending<\/div>/);
  assert.match(cards[0], /<span class="mp-event-date">Dec 10, 2026<\/span>/);
  assert.match(cards[0], /<span class="mp-amt">&#8369;1,488\.00<\/span>/);
  assert.match(cards[1], /<b>Santé Membership Package, Upgrade Sale Package A ×1<\/b>/);
  /* the steps: Order Placed with its date, then the ones the status reached (the backend sends no later date) */
  assert.match(cards[1], /is-done"><span class="mp-step-dot">&#10003;<\/span><span class="mp-step-lbl">Delivered<\/span><\/li>/);
  assert.match(cards[1], /<span class="mp-step-lbl">Order Placed<\/span><span class="mp-step-date">Dec 8<\/span>/);
  assert.match(cards[3], /is-current" aria-current="step"><span class="mp-step-dot">4<\/span><span class="mp-step-lbl">Shipping<\/span>/); // shipped, not delivered: step 4 is current and reads Shipping (MYPURCHASES-FIX-3)
  assert.match(cards[3], /mp-step is-todo"><span class="mp-step-dot">5<\/span><span class="mp-step-lbl">Delivered/);
  /* MYPURCHASES-ORDER-CARDS: five steps; For Booking is current from payment verified until shipped, done together with Shipped, and has no date */
  assert.deepEqual([...cards[3].matchAll(/<span class="mp-step-lbl">([^<]+)</g)].map((m) => m[1]), ["Order Placed", "Payment Verified", "Booked", "Shipping", "Delivered"]);
  assert.match(cards[3], /is-done"><span class="mp-step-dot">&#10003;<\/span><span class="mp-step-lbl">Booked<\/span><\/li>/);
  assert.match(cards[0], /mp-step is-current" aria-current="step"><span class="mp-step-dot">3<\/span><span class="mp-step-lbl">For Booking/); // paid, waiting for the courier booking (here also needs attention)
  assert.match(cards[3], /<span class="mp-detail">Shipped<\/span>/);
  assert.doesNotMatch(cards[2], /mp-steps/, "an order under review has no tracker, as an unpaid purchase has none");
  assert.deepEqual(cards.map((c) => /mp-pill mp-pill-(\w+)">([^<]+)</.exec(c)?.slice(1).join(":") ?? "none"), ["warn:Needs attention", "none", "warn:Under review", "none"]);
  assert.match(cards[0], /This order has no shipping details yet\. Open View Details to add them\./);
  /* the registration status is on the second line, never the pill */
  assert.match(cards[0], /From your link &middot; Member SMP90090 &middot; Registration pending<\/div>/);
  assert.match(cards[1], /Member SMP90091 &middot; <span class="mp-joined">Membership registered<\/span><\/div>/);
  assert.match(cards[2], /Member SMP90092<\/div>/, "an order under review has no registration status");
});

test("a shipped or delivered order with a pending registration shows no Paid pill and says Registration pending on the second line; only an order with no shipping details wears Needs attention", async () => {
  const rows = [sale("o1", "SMP1", { status: "shipped", needs_attention: true }), sale("o2", "SMP2", { status: "delivered", needs_attention: true, missing_address: true }), sale("o3", "SMP3", { status: "ready", needs_attention: true }), sale("o4", "SMP4", { status: "ready", missing_address: true }), sale("o5", "SMP5", { status: "rejected" }), sale("o6", "SMP6", { status: "returned" })];
  const cards = articles(await page(fake({ "member/me": [PLAIN], "member/pack": [NOPACK], "member/orders": [OWN_PACK_ORDERS], "member/sales": [salesPageOf(rows)] })));
  assert.deepEqual(cards.map((c) => /mp-pill mp-pill-(\w+)">([^<]+)</.exec(c)?.slice(1).join(":") ?? "none"), ["none", "none", "none", "warn:Needs attention", "rej:Rejected", "rej:Returned"]);
  assert.deepEqual(cards.map((c) => /Member SMP\d(.*)<\/div>/.exec(c)![1]), [" &middot; Registration pending", " &middot; Registration pending", " &middot; Registration pending", " &middot; <span class=\"mp-joined\">Membership registered</span>", "", ""]);
});

test("ORDERS-MENU-CARD-TOTALS: the membership card matches the timeline beside it: Purchases = the cards shown, Total Payment = the paid ones (link orders ready, shipped, delivered, returned)", async () => {
  const body = await page(linkFake());
  /* 4 cards; review is not paid: 3 x 1,488.00 */
  assert.match(body, /<div class="mp-card-row"><span>Total Payment<\/span><b>&#8369;4,464\.00<\/b>/);
  assert.match(body, /<div class="mp-card-row"><span>Purchases<\/span><b>4<\/b>/);
  const allPaid = fake({ "member/me": [PLAIN], "member/pack": [NOPACK], "member/orders": [OWN_PACK_ORDERS], "member/sales": [salesPageOf([sale("a", "S1", { status: "ready" }), sale("b", "S2", { status: "shipped" }), sale("c", "S3", { status: "delivered" }), sale("d", "S4", { status: "returned" }), sale("e", "S5", { status: "rejected" })])] });
  const p2 = await page(allPaid);
  assert.match(p2, /<span>Total Payment<\/span><b>&#8369;5,952\.00<\/b>/);
  assert.match(p2, /<span>Purchases<\/span><b>5<\/b>/);
  assert.doesNotMatch(body, /<div class="mp-empty">/, "a member with no pack of their own but link orders sees the link orders, not the empty box");
  const none = fake({ "member/me": [PLAIN], "member/pack": [NOPACK], "member/orders": [OWN_PACK_ORDERS], "member/sales": [salesPageOf([])] });
  const empty = await page(none);
  assert.match(empty, /<div class="mp-empty">/);
  assert.doesNotMatch(empty, /member-sales\.js|pp-dash-sales/, "no link order: no pop-up script or host");
});

test("a link order's Details hold the actions: Add shipping details only with no address and not rejected, returned, shipped or delivered; Update until it ships; they stay on the proxy scripts", async () => {
  const rows = [
    sale("o1", "SMP90090", { status: "ready", needs_attention: true, missing_address: true, state_version: 7 }),
    sale("o2", "SMP90091", { status: "ready", missing_address: false }),
    sale("o3", "SMP90092", { status: "shipped", missing_address: true }),
    sale("o4", "SMP90093", { status: "rejected", missing_address: true }),
  ];
  const body = await page(fake({ "member/me": [PLAIN], "member/pack": [NOPACK], "member/orders": [OWN_PACK_ORDERS], "member/sales": [salesPageOf(rows)] }));
  const [a, b, c, d] = articles(body) as [string, string, string, string];
  const fold = (x: string) => /<details class="mp-fold">([^]*?)<\/details>/.exec(x)![1];
  assert.match(a, /data-sl-id="o1" data-sl-number="SMP90090" data-sl-state="7" data-sl-status="ready"/);
  assert.match(fold(a), /<button type="button" class="mp-rcpt" id="ad-open-o1" data-sl-add>Add shipping details<\/button>/);
  assert.match(fold(a), /id="ct-open-o1" data-sl-update/);
  assert.doesNotMatch(fold(b), /Add shipping details/);
  assert.match(fold(b), /data-sl-update/);
  assert.doesNotMatch(fold(c), /Add shipping details|data-sl-update/);
  assert.doesNotMatch(fold(d), /Add shipping details/);
  assert.doesNotMatch(a.replace(fold(a), ""), /Add shipping details|data-sl-update/, "the actions are inside Details only");
  assert.match(body, /data-owner-api="\/dashboard\/sales\/api"/);
  assert.match(body, /js\/owner-dash\.js\?v=[0-9a-f]{8}/);
  assert.match(body, /js\/member-sales\.js\?v=[0-9a-f]{8}/);
  assert.ok(body.indexOf("js/owner-dash.js") < body.indexOf("js/member-sales.js"));
  for (const f of ["js/pack-address.js", "js/order-address.js", "js/order-contact.js"]) assert.match(body, new RegExp(f.replace(".", "\\.")));
  /* ORDER-CONTACT-COUNTRY (z8uq9n2dy1): the form's country picker is contact-editor.js's: loaded before the form, with its sheet ahead of the Orders sheet */
  assert.ok(body.indexOf("js/contact-editor.js") > 0 && body.indexOf("js/contact-editor.js") < body.indexOf("js/order-contact.js"));
  assert.ok(body.indexOf("css/contact-editor.css") > 0 && body.indexOf("css/contact-editor.css") < body.indexOf("css/pack-store-orders.css"));
  assert.match(body, /css\/pack-purchases\.css\?v=[0-9a-f]{8}/);
  assert.doesNotMatch(body, /store-pack-orders\.js|store-registrations\.js|store-recovery\.js/);
  assert.doesNotMatch(body, /<script>[^<]/);
  assert.doesNotMatch(body, /<a [^>]*href="\/dashboard\/sales\/"/);
  const ids = [...body.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, "no duplicate ids");
});

test("the server reads the link orders page by page (10 to a page) up to 5 pages, 50 orders, and stops when the server has no more", async () => {
  const many = (from: number) => Array.from({ length: 10 }, (_, i) => sale(`o${from + i}`, `SMP${from + i}`, { placed_at: `2026-12-0${(i % 9) + 1}T02:00:00Z` }));
  const f = fake({ "member/me": [PLAIN], "member/pack": [NOPACK], "member/orders": [OWN_PACK_ORDERS], "member/sales": [1, 11, 21, 31, 41, 51].map((n) => salesPageOf(many(n), true)) });
  const body = await page(f);
  const reads = f.calls.filter((c) => c.path === "member/sales");
  assert.equal(reads.length, 5, "capped at five pages");
  assert.deepEqual(reads.map((c) => c.body.page), [undefined, 2, 3, 4, 5]);
  assert.equal(articles(body).length, 50);
  const two = fake({ "member/me": [PLAIN], "member/pack": [NOPACK], "member/orders": [OWN_PACK_ORDERS], "member/sales": [salesPageOf(many(1), true), salesPageOf(many(11).slice(0, 3), false)] });
  assert.equal(articles(await page(two)).length, 13);
  assert.equal(two.calls.filter((c) => c.path === "member/sales").length, 2);
  const failed = fake({ "member/me": [PLAIN], "member/pack": [NOPACK], "member/orders": [OWN_PACK_ORDERS], "member/sales": [{ status: 503, body: { error: { code: "x" } } }] });
  const bare = await page(failed);
  assert.equal(articles(bare).length, 0, "a failed read only leaves the link orders out");
  assert.match(bare, /<aside class="mp-card"/);
});

test("a member who also has a pack order sees link orders and their own order in one timeline by date, the own order with its receipt", async () => {
  const card = { order_number: "SMP00004", created_at: "2026-12-09T02:00:00Z", total_text: "1,488.00", payment_status: "verified", payment_label: "Credit / Debit Card / GCash / Maya", headline: "Santé Membership Package ×1", chip_class: "ok", chip_label: "Paid", steps: [{ state: "done", num: 1, label: "Order Placed", date: "2026-12-09T02:00:00Z" }, { state: "done", num: 2, label: "Payment Verified", date: "2026-12-09T03:00:00Z" }], item_lines: [{ qty: 1, name: "Santé Membership Package" }] };
  const f = fake({ "member/me": [PLAIN], "member/pack": [NOPACK], "member/orders": [{ status: 200, body: { cards: [card] } }], "member/sales": [salesPageOf(LINK_ROWS)] });
  const body = await page(f);
  assert.deepEqual(articles(body).map((c) => /id="order-(SMP\d+)"/.exec(c)![1]), ["SMP90090", "SMP00004", "SMP90091", "SMP90092", "SMP90093"]);
  assert.equal((body.match(/data-mp-receipt="/g) ?? []).length, 1, "only the member's own paid order has View receipt");
  assert.match(body, /<div class="mp-card-row"><span>Purchases<\/span><b>5<\/b>/);
  assert.match(body, /<div class="mp-card-row"><span>Total Payment<\/span><b>&#8369;5,952\.00<\/b>/, "own 1,488.00 + three paid link orders");
});

test("Member since is the account's join date (member/account/ member_since) when it is sent, else the first paid pack order, else '-'; an affiliate's line carries the username", async () => {
  const acct = (extra: Record<string, unknown> = {}): Reply => ({ status: 200, body: { member_since: "2026-10-02T03:00:00+00:00", referral_username: "lorna", ...extra } });
  const a = await page(fake({ "member/me": [PLAIN], "member/pack": [NOPACK], "member/orders": [OWN_PACK_ORDERS], "member/sales": [salesPageOf(LINK_ROWS)], "member/account": [acct()] }));
  assert.match(a, /<span>Member since<\/span><b>Oct 2, 2026<\/b>/);
  const none = await page(linkFake());
  assert.match(none, /<span>Member since<\/span><b>-<\/b>/);
});

test("the owner's My Purchases reads no link orders and has none; the owner's Command Center Orders markup is untouched", async () => {
  const o = fake({ "member/me": [OWNER], "member/pack": [NOPACK], "member/orders": [OWN_PACK_ORDERS] });
  const body = await page(o);
  assert.doesNotMatch(body, /member-sales\.js|data-sl-id|pp-dash-sales/);
  assert.ok(!o.calls.some((c) => c.path === "member/sales"));
  const owner = readFileSync(path.join(import.meta.dirname, "..", "src", "views", "sante", "owner.ts"), "utf8");
  assert.match(owner, /view-pack-orders/);
});

test("the legacy affiliate's My Purchases has no link orders, no Orders page markup and no sales script", async () => {
  const f = fake({ "member/me": [AFFILIATE], "member/pack": [{ status: 403, body: { error: { code: "affiliate_not_allowed", message: "No." } } }], "member/orders": [{ status: 403, body: { error: { code: "affiliate_not_allowed", message: "No." } } }] });
  const res = await purchasesPage(dashOf(f, "http://www.santetest.com/dashboard/purchases/"));
  assert.equal(res.status, 200);
  const body = await res.text();
  assert.match(body, /class="mp-page"/);
  assert.match(body, /<div class="mp-grid">\s*<aside class="mp-card"/);
  assert.doesNotMatch(body, ORDERS_PAGE_MARKUP);
  assert.doesNotMatch(body, /orders-from-your-link|mp-link-orders|po-body|member-sales\.js|owner-dash\.js|pp-dash-sales|sales\/api/);
  assert.ok(!f.calls.some((c) => c.path === "member/sales"), "an affiliate is never asked for member sales");
});

test("/dashboard/sales/ redirects to the My Purchases timeline (for everyone: My Purchases does the sign-in and owner checks)", async () => {
  const f = fake({});
  for (const token of [TOKEN, ""]) {
    const res = await salesPage(dashOf(f, "http://www.santetest.com/dashboard/sales/", token));
    assert.equal(res.status, 308);
    assert.equal(res.headers.get("location"), "/dashboard/purchases/#purchase-timeline");
  }
  assert.deepEqual(f.calls, []);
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


/* ---- the screen script: the stand-in browser gets the cards the server draws (one article per link order) ---- */
const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const tick = () => new Promise<void>((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 12; i++) await tick(); };
type N = { parentNode: N | null; tagName: string; textContent: string; hidden: boolean; open?: boolean; classList: { contains(c: string): boolean }; all(t?: (n: N) => boolean): N[]; fire(t: string, e?: object): void; appendChild(n: N): N; setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; value: string; querySelector(s: string): N | null };
type Doc = { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: (s: string) => N[]; querySelector: (s: string) => N | null };

async function openSales(o: { rows: Record<string, unknown>[]; address?: { status: number; body: unknown }; contact?: { status: number; body: unknown }; detailFails?: boolean }) {
  const doc = makeDocument() as unknown as Doc;
  const app = doc.createElement("div"); app.setAttribute("class", "sms-app so-orders so-sales"); app.setAttribute("id", "pp-dash-sales"); app.setAttribute("data-owner-api", "/dashboard/sales/api"); doc.body.appendChild(app);
  const make = (tag: string, attrs: Record<string, string>, text?: string, parent?: N) => { const n = doc.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (text) n.textContent = text; if (parent) parent.appendChild(n); return n; };
  const timeline = make("section", { class: "mp-timeline" }, "", doc.body);
  /* what the server draws (src/views/sante/pack-purchases.ts linkEvent): the card, its pill, note, Details with the list, the loading note and the actions */
  const cards = o.rows.map((r) => {
    const status = String(r.status), attn = status === "ready" && (r.needs_attention === true || r.missing_address === true);
    const a = make("article", { class: "mp-event", id: `order-${r.number}`, "data-sl-id": String(r.id), "data-sl-number": String(r.number), "data-sl-state": String(r.state_version ?? ""), "data-sl-status": status }, "", timeline);
    if (attn) make("span", { class: "mp-pill mp-pill-warn" }, "Needs attention", a);
    if (attn && r.missing_address === true) make("p", { class: "mp-note" }, "This order has no shipping details yet. Open View Details to add them.", a);
    const fold = make("details", { class: "mp-fold" }, "", a);
    make("dl", { class: "mp-dl" }, "", fold);
    const note = make("p", { class: "mp-note", "data-sl-load": "" }, "Loading", fold); note.hidden = true;
    const acts = make("div", { class: "mp-event-bot mp-acts" }, "", fold);
    if (r.missing_address === true && !["rejected", "returned", "shipped", "delivered"].includes(status)) make("button", { type: "button", class: "mp-rcpt", id: `ad-open-${r.id}`, "data-sl-add": "" }, "Add shipping details", acts);
    if (!["shipped", "delivered", "returned"].includes(status)) make("button", { type: "button", class: "mp-rcpt", id: `ct-open-${r.id}`, "data-sl-update": "" }, "Update", acts);
    return a;
  });
  doc.querySelectorAll = (sel: string) => (sel === "article[data-sl-id]" ? cards : []);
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
      if (!o.address && r) { r.missing_address = false; r.needs_attention = false; } /* the server's row now says the address is on file */
      ans = o.address ?? { status: 200, body: { ...r, missing_address: false, needs_attention: false, state_version: 4, member: { name: "Joy", username: "joyd" }, address: { line: "12 Mabini St", receiver_name: "Ana" } } };
    } else if (/^\/dashboard\/sales\/api\/sales\/[^/]+\/$/.test(u.pathname) && !o.detailFails) {
      const id = u.pathname.split("/")[5], r = o.rows.find((x) => x.id === id);
      if (r) ans = { status: 200, body: { ...r, member: { name: "Joy Dela Cruz", username: "joyd", mobile: "+639171112222", email: "joy@example.test", email_state: "pending", mobile_state: "verified", has_signed_in: false, city: "Pasig", province: "Metro Manila" }, address: r.missing_address === true ? { line: "", barangay: "", city: "", province: "", zip: "", landmark: "", receiver_name: "", receiver_mobile: "" } : { line: "12 Kalayaan St", barangay: "Brgy Kapitolyo", city: "Pasig", province: "Metro Manila", zip: "1603", landmark: "Blue gate", receiver_name: "Rey Receiver", receiver_mobile: "09171234567" } } };
    }
    return Promise.resolve({ ok: ans.status === 200, status: ans.status, json: () => Promise.resolve(ans.body) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800 };
  const context = vm.createContext({
    window, document: doc, location: { search: "", pathname: "/dashboard/purchases/", replace() {} }, console, URLSearchParams, Promise, Intl, Date, URL,
    Event: class { type: string; constructor(t: string) { this.type = t; } }, setTimeout, clearTimeout, requestAnimationFrame() {}, fetch, encodeURIComponent,
  });
  for (const f of ["sante-toast.js", "owner-dash.js", "order-address.js", "contact-editor.js", "order-contact.js", "member-sales.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  await settle();
  const openFold = async (i: number) => { const fold = cards[i].querySelector(".mp-fold")!; fold.open = true; fold.fire("toggle"); await settle(); };
  return { cards, calls, settle, openFold, page: () => doc.body.textContent, body: () => doc.body as N, doc };
}
const pillOf = (a: N) => a.querySelector(".mp-pill")!;
const btns = (n: N) => n.all((x) => x.tagName === "BUTTON").map((b) => b.textContent);

test("nothing is read until a card's Details open; then the buyer's contact and the whole delivery address the backend sends join the card's list, and nothing here changes anything", async () => {
  const t = await openSales({ rows: [sale("o1", "SMP1", { status: "ready" }), sale("o2", "SMP2")] });
  assert.equal(t.calls.length, 0, "closed cards read nothing");
  await t.openFold(0);
  assert.deepEqual(t.calls, ["GET /dashboard/sales/api/sales/o1/"]);
  const fold = t.cards[0].querySelector(".mp-fold")!;
  const text = fold.textContent;
  for (const v of ["joyd", "+639171112222", "joy@example.test", "Rey Receiver", "09171234567", "12 Kalayaan St, Brgy Kapitolyo, Pasig, Metro Manila, 1603", "Blue gate"]) assert.ok(text.includes(v), v);
  assert.ok(!/[*•]/.test(text), "nothing masked");
  assert.equal((text.match(/\(not yet verified\)/g) ?? []).length, 1, "the pending email is marked");
  assert.doesNotMatch(t.cards[0].textContent, /Approve|Reject\b|Book to courier|Register|Help this member|Start registration|Mark delivered|Add shipment/);
  assert.deepEqual(btns(t.cards[0]), ["Update"]);
  await t.openFold(0);
  assert.equal(t.calls.length, 1, "opened again: the detail is not read twice");
  await t.openFold(1);
  assert.equal(t.calls.length, 2, "each card has its own Details");
  assert.ok(t.calls.every((c) => c.startsWith("GET ")), "only reads");
});

test("a failed detail read says so inside Details and asks nothing else", async () => {
  const t = await openSales({ rows: [sale("o1", "SMP1")], detailFails: true });
  await t.openFold(0);
  const note = t.cards[0].querySelector("[data-sl-load]")!;
  assert.equal(note.hidden, false);
  assert.match(note.textContent, /could not load the buyer's details/);
});

test("the script draws no card, no Orders page markup and no list: it only fills a server-drawn card", () => {
  const js = readFileSync(path.join(PUBLIC, "js", "member-sales.js"), "utf8");
  for (const w of ["ol-tiles", "ol-tile", "ol-hero", "po-hero", "ol-search", "ol-table", "ol-pager", "so-hero", "Your sales", "STAGES", "Search orders", "mc-rowwrap", "mp-event\"", "mp-pill mp-pill-warn", "Show more", "orders-from-your-link", "po-body"]) assert.ok(!js.includes(w), w);
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|document\.write/);
  assert.match(js, /article\[data-sl-id\]/);
});

const GOODA: Record<string, string> = { receiver_name: "Ana Santos", receiver_mobile: "917 555 0705", province: "Rizal", city: "Antipolo", barangay: "San Roque", zip: "1870", line: "12 Mabini St, Unit 3B", landmark: "Near the barangay hall" };
async function openAddr(extra: Record<string, unknown> = {}, address?: { status: number; body: unknown }) {
  const t = await openSales({ rows: [sale("o1", "SMP1", { status: "ready", needs_attention: true, missing_address: true, state_version: 3, ...extra })], address });
  const open = t.body().all((n) => n.getAttribute("id") === "ad-open-o1")[0];
  return { t, open };
}
const fillA = (t: Awaited<ReturnType<typeof openSales>>, vals: Record<string, string>) => { for (const [k, v] of Object.entries(vals)) { const i = t.body().all((n) => n.getAttribute("id") === `ad-${k}-o1`)[0]; i.value = v; i.fire("input"); } };
const saveBtn = (t: Awaited<ReturnType<typeof openSales>>) => t.body().all((n) => n.tagName === "BUTTON" && n.textContent === "Continue")[0];

test("Add shipping details in the card's Details: opens the pop-up with the same form, saves with state_version, then the card stops needing it (pill, note and button), and the Details show the address", async () => {
  const { t, open } = await openAddr();
  assert.equal(pillOf(t.cards[0]).textContent, "Needs attention");
  assert.ok(open.classList.contains("mp-rcpt"), "in the My Purchases action style");
  assert.ok(t.cards[0].all((n) => n.getAttribute("id") === "ct-open-o1").length === 1, "the contact Update beside it");
  open.fire("click"); await t.settle();
  fillA(t, GOODA); saveBtn(t).fire("click"); await t.settle();
  const post = t.calls.filter((c) => c.startsWith("POST") && /address\/ /.test(c));
  assert.equal(post.length, 1);
  assert.deepEqual(JSON.parse(post[0].replace(/^POST \S+ /, "")), { state_version: 3, receiver_name: "Ana Santos", receiver_mobile: "09175550705", line: "12 Mabini St, Unit 3B", province: "Rizal", city: "Antipolo", barangay: "San Roque", landmark: "Near the barangay hall", zip: "1870" });
  assert.equal(t.cards[0].querySelector(".mp-pill"), null, "address added: no longer Needs attention, and a paid card has no pill");
  assert.ok(!/no shipping details yet/.test(t.cards[0].textContent), "the note is gone");
  assert.ok(!t.cards[0].all((n) => n.getAttribute("id") === "ad-open-o1").length, "the Add button is gone");
  assert.ok(t.cards[0].textContent.includes("12 Mabini St"), "the Details now show the address");
  assert.ok(!saveBtn(t), "the pop-up closes after the save");
});

test("Add shipping details: client checks block the post; 422 marks fields; stale 409 says changed; other 409 shows the server's message", async () => {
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
    const seen = t.page();
    assert.ok(seen.includes(want), want);
    assert.ok(!seen.includes(notWant), notWant);
  }
});

test("Update in the card's Details: the form posts only new_email and new_mobile, shows the saved message and reads the order again; field errors show inline; no help flow", async () => {
  const t = await openSales({ rows: [sale("o1", "SMP1", { status: "ready" })] });
  await t.openFold(0);
  const btn = (label: string) => t.cards[0].all((n) => n.tagName === "BUTTON" && n.textContent === label)[0];
  assert.ok(t.cards[0].textContent.includes("joy@example.test"));
  assert.ok(!/Help this member|sign in/i.test(t.cards[0].textContent));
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
  assert.ok(t.calls.filter((c) => /^GET .*sales\/o1\/$/.test(c)).length >= 2, "the order detail is read again");
  assert.ok(!pbtn("Continue"), "the pop-up closes");
});

test("Update: 422 and 409 field messages show under the fields, and another 409 shows its message", async () => {
  const bad = await openSales({ rows: [sale("o1", "SMP1", { status: "ready" })], contact: { status: 422, body: { code: "invalid", message: "Check.", fields: { new_email: "That email is already used by another member." } } } });
  await bad.openFold(0);
  bad.cards[0].all((n) => n.tagName === "BUTTON" && n.textContent === "Update")[0].fire("click"); await bad.settle();
  const em = bad.body().all((n) => n.getAttribute("name") === "new_email")[0]; em.value = "x@example.test"; em.fire("input");
  bad.body().all((n) => n.tagName === "BUTTON" && n.textContent === "Continue")[0].fire("click"); await bad.settle();
  assert.match(bad.body().textContent, /already used by another member/);
  const closed = await openSales({ rows: [sale("o1", "SMP1", { status: "ready" })], contact: { status: 409, body: { code: "member_closed", message: "This member's account is closed." } } });
  await closed.openFold(0);
  closed.cards[0].all((n) => n.tagName === "BUTTON" && n.textContent === "Update")[0].fire("click"); await closed.settle();
  const mo = closed.body().all((n) => n.getAttribute("name") === "new_mobile")[0]; mo.value = "9171234567"; mo.fire("input");
  closed.body().all((n) => n.tagName === "BUTTON" && n.textContent === "Continue")[0].fire("click"); await closed.settle();
  assert.match(closed.page(), /This member's account is closed\./);
});

test("Update on My Sales: the country picker starts on the Philippines; an overseas number is sent as +CC, survives a refused save, and a short one is refused in the editor's words", async () => {
  const t = await openSales({ rows: [sale("o1", "SMP1", { status: "ready" })], contact: { status: 422, body: { code: "invalid", message: "Check.", fields: { new_mobile: "That mobile is already used." } } } });
  await t.openFold(0);
  t.cards[0].all((n) => n.tagName === "BUTTON" && n.textContent === "Update")[0].fire("click"); await t.settle();
  const at = (id: string) => t.body().all((n) => n.getAttribute("id") === id)[0];
  const go = async () => { t.body().all((n) => n.tagName === "BUTTON" && n.textContent === "Continue")[0].fire("click"); await t.settle(); };
  const num = "ct-new_mobile-o1", cc = "ct-new_mobile-o1-country";
  const type = (v: string) => { const n = at(num); n.value = v; n.fire("input"); };
  assert.equal(at(cc).value, "PH +63");
  assert.equal(t.body().all((n) => n.tagName === "LABEL" && n.textContent === "New mobile")[0].getAttribute("for"), num);
  type("+65 8123");
  await go();
  assert.equal(at(`${num}-err`).textContent, "Enter a complete mobile number.");
  assert.equal(at(cc).value, "SG +65");
  type("8123 4567");
  await go();
  const post = t.calls.filter((c) => /^POST .*sales\/o1\/contact\/ /.test(c));
  assert.deepEqual(post.map((c) => JSON.parse(c.replace(/^POST \S+ /, ""))), [{ new_mobile: "+6581234567" }]);
  assert.equal(at(`${num}-err`).textContent, "That mobile is already used.");
  assert.equal(at(cc).value, "SG +65");
  assert.equal(at(num).value, "81234567");
});

test("Update on My Sales: the country search stays open when its own input or its list scrolls, and closes when the popup or the page scrolls (PICKER-SEARCH-FIX, z8uq9n2dy1)", async () => {
  const t = await openSales({ rows: [sale("o1", "SMP1", { status: "ready" })] });
  await t.openFold(0);
  t.cards[0].all((n) => n.tagName === "BUTTON" && n.textContent === "Update")[0].fire("click"); await t.settle();
  const at = (id: string) => t.body().all((n) => n.getAttribute("id") === id)[0];
  const input = at("ct-new_mobile-o1-country"), box = input.parentNode!, wrap = box.parentNode!, list = at("ct-new_mobile-o1-country-list");
  /* the stand-in nodes have no contains() of their own */
  const contains = function (this: N, n: N | null) { for (; n; n = n.parentNode) if (n === this) return true; return false; };
  Object.assign(wrap, { contains }); Object.assign(list, { contains });
  const scroll = (target: unknown) => (t.doc as unknown as { fire(type: string, e: object): void }).fire("scroll", { target });
  box.fire("click");
  assert.equal(list.hidden, false);
  scroll(input);
  assert.equal(list.hidden, false, "a long name scrolls the narrow input sideways");
  scroll(list);
  assert.equal(list.hidden, false, "the list scrolls");
  scroll(wrap.parentNode);
  assert.equal(list.hidden, true, "the popup scrolls");
  box.fire("click");
  scroll(t.doc);
  assert.equal(list.hidden, true, "the page scrolls");
});

test("Update follows contact_update_allowed from the detail: gone when the backend says no, even before the order ships", async () => {
  const t = await openSales({ rows: [sale("o1", "SMP1", { status: "ready", contact_update_allowed: false })] });
  assert.equal(t.cards[0].all((n) => n.tagName === "BUTTON" && n.textContent === "Update").length, 1, "the server draws it by status");
  await t.openFold(0);
  assert.ok(!t.cards[0].all((n) => n.tagName === "BUTTON" && n.textContent === "Update").length);
  const on = await openSales({ rows: [sale("o1", "SMP1", { status: "ready", contact_update_allowed: true })] });
  await on.openFold(0);
  assert.equal(on.cards[0].all((n) => n.tagName === "BUTTON" && n.textContent === "Update").length, 1);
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


test("the proxy lets one more write through: sales/<id>/contact with only new_email and new_mobile", () => {
  assert.deepEqual(planOf("POST", ["sales", "o1", "contact"], {}, { new_mobile: "+6581234567" }), { path: "sales/o1/contact", payload: { new_mobile: "+6581234567" } }, "an overseas number passes as typed");
  assert.deepEqual(planOf("POST", ["sales", "o1", "contact"], {}, { new_email: "a@b.test", new_mobile: "09171234567", state_version: 3, evil: "x", new_mobile2: 1 }), { path: "sales/o1/contact", payload: { new_email: "a@b.test", new_mobile: "09171234567" } });
  assert.equal(planOf("GET", ["sales", "o1", "contact"], {}), null);
  assert.equal(planOf("POST", ["sales", "..", "contact"], {}, {}), null);
});

