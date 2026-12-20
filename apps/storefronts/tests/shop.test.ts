/* The Affiliate Shop (ruling LEGACY-AFFILIATES-AND-AFFILIATE-SHOP part B): the affiliate gate, the product cards (the SRP struck through only when the server's price is lower),
   the cart panel, the transfer sheet seam, the confirm modal, My orders and the order, the proxy's allow-list and the page script's pure helpers. Django is faked at the
   shapes of backend branch feat/affiliate-shop-be (apps/shop/api_affiliate.py). */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { PASS, memberShop, planOf } from "../src/lib/member-shop.ts";
import { payPane } from "../src/lib/shop-payment.ts";
import { isAffiliate, shopApi, shopOrderPage, shopOrdersPage, shopPage } from "../src/lib/shop-flow.ts";
import { parseOrder, parsePlaced, parseQuote } from "../src/lib/shop-types.ts";
import { SHOP_SCRIPTS, SHOP_STYLES, ordersContent, priceMarkup } from "../src/views/sante/shop.ts";
import { purchasesTimeline } from "../src/views/sante/pack-purchases.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
type Reply = { status: number; body: unknown };

function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: Record<string, unknown> | FormData }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    calls.push({ path: route, body: init.body instanceof FormData ? init.body : JSON.parse(String(init.body ?? "{}")) });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>, url: string, init?: RequestInit, token = TOKEN): Dash {
  const request = new Request(url, init);
  return {
    site: SITE, now: new Date("2026-12-07T00:00:00Z"), appUrl: "",
    call: { request, host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const member = (caps: Record<string, unknown>): Reply => ({ status: 200, body: { member: { id: "m1", full_name: "Ana Santos", email: "ana@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, capabilities: caps } } });
const AFFILIATE = member({ sms_marketing: false, store_owner: false, affiliate: true });
const PLAIN = member({ sms_marketing: false, store_owner: false });

const product = (id: string, over: Record<string, unknown> = {}) => ({ id, code: `C-${id}`, name: `Barley ${id}`, category: "Barley", short_description: "", image_url: null, variant_label: "30 sachets", packaging: "Box", srp_centavos: 100000, price_centavos: 80000, shipping_ready: true, ...over });
const PRODUCTS: Reply = { status: 200, body: { products: [product("p1"), product("p2", { price_centavos: 100000 }), product("p3", { shipping_ready: false })], discount_pct: 20, currency: "PHP" } };
const url = "http://www.santetest.com/dashboard/shop/";
const RECIPIENTS: Reply = { status: 200, body: { recipients: [{ id: "r1", name: "Lola Nena", mobile: "+639181234567", email: "lola@example.com", address: { line: "5 Mabini St", barangay: "Poblacion", city: "Makati", province: "Metro Manila", zip: "1210", landmark: "Blue gate" } }] } };
const NO_RECIPIENTS: Reply = { status: 200, body: { recipients: [] } };

test("the Shop page is for an affiliate only: a plain member and a store owner get the neutral 404, signed out goes home", async () => {
  assert.equal(isAffiliate({ capabilities: { affiliate: true } }), true);
  assert.equal(isAffiliate({ capabilities: {} }), false);
  assert.equal(isAffiliate(undefined), false);
  const plain = await shopPage(dashOf(fake({ "member/me": [PLAIN] }), url));
  assert.equal(plain.status, 404);
  const out = await shopPage(dashOf(fake({}), url, undefined, ""));
  assert.equal(out.headers.get("location"), "/");
  const gone = await shopPage(dashOf(fake({ "member/me": [AFFILIATE], "member/shop/products": [{ status: 404, body: { error: { code: "not_found", message: "Not found." } } }] }), url));
  assert.equal(gone.status, 404);
});

test("the Shop page draws the product cards: the SRP struck through only when the server's price is lower; a product without shipping inputs cannot be ordered", async () => {
  const f = fake({ "member/me": [AFFILIATE], "member/shop/products": [PRODUCTS], "member/shop/recipients": [RECIPIENTS] });
  const res = await shopPage(dashOf(f, url));
  assert.equal(res.status, 200);
  const page = await res.text();
  assert.match(page, /<title>Shop \|/);
  assert.equal((page.match(/data-sh-card /g) ?? []).length, 3);
  assert.match(page, /<s class="sh-srp"[^>]*>₱1,000\.00<\/s>/); // p1: ₱800.00 now, the SRP struck through
  assert.equal((page.match(/<s class="sh-srp"/g) ?? []).length, 1); // p2 is at the SRP: no strike; the cards are the only place
  assert.match(page, /data-product-id="p1" data-unit="₱800\.00" data-srp="₱1,000\.00"/);
  assert.match(page, /data-product-id="p2" data-unit="₱1,000\.00" data-srp=""/);
  assert.match(page, /Not available right now/); // p3
  assert.equal((page.match(/data-sh-add/g) ?? []).length, 2); // "+ Add to cart" on p1 and p2 only
  assert.match(page, /<div class="ob-prod" data-sh-card data-product-id="p1"/); // TWCinc's ob-prod card
  assert.match(page, /<div class="ob-grid-products is-sparse" id="sh-cards">/); // 3 products or fewer: 3 columns, as TWCinc
  assert.doesNotMatch(page, /Earn/);
  assert.doesNotMatch(page, /SMS|text message/i); // notices are email only
  assert.doesNotMatch(page, /<script>[^<]/); // no inline script
  assert.deepEqual(f.calls.map((c) => c.path).sort(), ["member/me", "member/shop/products", "member/shop/recipients"]);
});

test("the cart panel, the recipient, the Xendit payment note and the confirm modal are in the page; the transfer and proof are gone", async () => {
  const f = fake({ "member/me": [AFFILIATE], "member/shop/products": [PRODUCTS], "member/shop/recipients": [RECIPIENTS] });
  const page = await (await shopPage(dashOf(f, url))).text();
  assert.match(page, /id="sh-lines"><div class="ob-cart-empty">Cart is empty\.<\/div>/);
  for (const id of ["sh-subtotal", "sh-shipping", "sh-total", "sh-ship-label", "sh-ship-hint", "sh-count"]) assert.match(page, new RegExp(`id="${id}"`));
  for (const name of ["receiver_name", "receiver_mobile", "receiver_email", "line", "landmark"]) assert.match(page, new RegExp(`name="${name}"`), name);
  assert.match(page, /name="province"[^>]*>/); // the shared address picker's posted names
  assert.match(page, /data-pp-address/);
  // the cart has no email field; the optional Email sits in the recipient form, directly below Mobile number, with no asterisk
  assert.doesNotMatch(page, /Email for order updates|id="sh-email"|name="contact_email"|ana@example\.test/);
  assert.match(page, /<label for="sh-rec-email">Email <span class="sh-muted">\(optional\)<\/span><\/label><input class="inp" id="sh-rec-email" name="receiver_email" type="email"/);
  assert.ok(page.indexOf('id="sh-mobile"') < page.indexOf('id="sh-rec-email"') && page.indexOf('id="sh-rec-email"') < page.indexOf('name="province"'));
  assert.ok(page.indexOf('id="sh-rec-form"') < page.indexOf('id="sh-rec-email"') && page.indexOf('id="sh-rec-email"') < page.indexOf('id="sh-new-recipient"'));
  assert.doesNotMatch(page, /value="Ana Santos"/); // the recipient form starts empty: a recipient is chosen or registered, as TWCinc
  assert.match(page, /Xendit/);
  assert.doesNotMatch(page, /name="proof"|reference_number|amount_sent|account_id|type="file"|Upload the Payment Receipt/);
  assert.doesNotMatch(page, /You earn|Earn|affiliate link|ob-tabs/i); // no commission row, no link box, no merchant tabs
  // ONE side panel, in TWCinc's order: cart header, items, Recipient, totals, Payment method, Place order; not numbered cards
  assert.equal((page.match(/class="ob-side"/g) ?? []).length, 1);
  assert.doesNotMatch(page, /1\. Choose products|2\. Who receives it|3\. Payment/);
  const order = ["ob-side-h", "sh-cart-items", "sh-recipient", "sh-totals", "Payment method", "sh-place"].map((x) => page.indexOf(x));
  assert.ok(order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1])), order.join());
  assert.match(page, /Ships via J&amp;T Express/);
  assert.match(page, /<div class="ob-controls">/);
  assert.match(page, /<select id="ob-cat"><option value="">All categories<\/option><option value="Barley">Barley<\/option><\/select>/);
  assert.match(page, /<select id="ob-sort">/);
  assert.equal((page.match(/<select/g) ?? []).length, 3); // category, sort and the saved recipient: each turned into the house combo by the page script, never left native
  assert.match(page, /<select id="sh-saved" data-sh-saved><option value="">Choose a saved recipient&hellip;<\/option><option value="r1">Lola Nena &#183;|<option value="r1">Lola Nena · 918 123 4567 · Poblacion, Makati/);
  assert.match(page, /data-recipients="\[\{&quot;id&quot;:&quot;r1&quot;/);
  assert.match(page, /<span class="sh-cc"[^>]*>\+63<\/span><input class="inp" id="sh-mobile" name="receiver_mobile"/); // the +63 box
  assert.match(page, /id="sh-new-recipient">\+ Register new recipient<\/button>/);
  assert.match(page, /id="sh-cancel-recipient" hidden>Cancel</);
  assert.match(page, /id="sh-rec-del" disabled/);
  assert.match(page, /id="sh-delrec"[^>]*hidden>[\s\S]*Remove this recipient from your saved list\?/); // TWCinc's remove-recipient dialog
  assert.match(page, /<button type="button" class="ob-place" id="sh-place" disabled>/);
  assert.match(page, /id="sh-confirm" hidden>\s*<div class="ob-modal" role="dialog" aria-modal="true" aria-labelledby="sh-confirm-h"/);
  for (const w of ["Deliver to", "Items", "Paying via", "Go back", ">Place order<"]) assert.ok(page.includes(w), w); // TWCinc's confirm dialog
  for (const id of ["sh-confirm-lines", "sh-c-subtotal", "sh-c-shipping", "sh-c-total", "sh-confirm-go", "sh-placed", "sh-placed-no", "sh-placed-link"]) assert.match(page, new RegExp(`id="${id}"`));
  assert.match(page, /data-idem="[A-Za-z0-9_-]{20,}"/); // one idempotency key per page load, the checkout's submit_key
  for (const x of SHOP_SCRIPTS) assert.match(page, new RegExp(`${x.replace(/[./]/g, "\\$&")}\\?v=[0-9a-f]{8}`));
  for (const x of SHOP_STYLES) assert.match(page, new RegExp(`${x.replace(/[./]/g, "\\$&")}\\?v=[0-9a-f]{8}`));
  const again = await (await shopPage(dashOf(fake({ "member/me": [AFFILIATE], "member/shop/products": [PRODUCTS], "member/shop/recipients": [RECIPIENTS] }), url))).text();
  assert.notEqual(page.match(/data-idem="([^"]+)"/)?.[1], again.match(/data-idem="([^"]+)"/)?.[1]);
});

test("My Purchases: an Affiliate Shop card awaiting payment polls and offers the invoice (only Xendit's own address); paid has the receipt; expired offers Pay again only when the server allows it", () => {
  const card = (over: Record<string, unknown>) => { const d = parseOrder({ ...DETAIL, ...over })!; return String(purchasesTimeline({ cards: [], name: "Ana", tier: "member", store: "Santé", noPurchaseLine: "x", affiliate: true, shop: [d], shopDetails: { [d.id]: d } })); };
  const waiting = card({ payment_state: "awaiting_payment", status: "placed", invoice_url: "https://checkout.xendit.co/web/abc" });
  assert.match(waiting, /id="order-o1"[^>]*data-mp-poll="1" data-mp-status="awaiting_payment" data-mp-status-path="\/dashboard\/shop\/api\/orders\/o1"/);
  assert.match(waiting, /href="https:\/\/checkout\.xendit\.co\/web\/abc" rel="noopener">Continue to payment/);
  assert.doesNotMatch(waiting, /View receipt/); assert.match(waiting, /mp-steps/);
  const noInvoice = card({ payment_state: "awaiting_payment", status: "placed", invoice_url: "" });
  assert.match(noInvoice, /data-mp-pay="\/dashboard\/shop\/api\/orders\/o1\/pay">Continue to payment<\/button>/); // the server opens the invoice
  assert.doesNotMatch(card({ payment_state: "awaiting_payment", status: "placed", invoice_url: "https://evil.example/pay" }), /evil\.example/);
  const paid = card({ payment_state: "verified" });
  assert.match(paid, /data-mp-receipt="SO00007">View receipt<\/button>/); assert.doesNotMatch(paid, /data-mp-poll|View order/);
  const expired = card({ payment_state: "expired", status: "placed", invoice_url: "", can_pay_again: true });
  assert.match(expired, /data-mp-pay="\/dashboard\/shop\/api\/orders\/o1\/pay">Pay again<\/button>/);
  const stuck = card({ payment_state: "expired", status: "placed", invoice_url: "", can_pay_again: false });
  assert.doesNotMatch(stuck, />Pay again</); assert.match(stuck, /Place a new order in the Affiliate Shop/);
  assert.equal(payPane("weird"), "other");
});

test("a placed order answer carries Xendit's invoice address, and nothing else is trusted as one", () => {
  assert.equal(parsePlaced({ order_id: "o1", order_number: "SO1", replay: false, invoice_url: "https://checkout.xendit.co/web/x" })?.invoice_url, "https://checkout.xendit.co/web/x");
  assert.equal(parsePlaced({ order_id: "o1", order_number: "SO1", replay: false, invoice_url: "https://evil.example/x" })?.invoice_url, "");
  assert.equal(parsePlaced({ order_number: "SO1" }), null);
});

test("priceMarkup strikes the SRP only below it", () => {
  assert.match(priceMarkup(80000, 100000).value, /<s class="sh-srp"/);
  assert.doesNotMatch(priceMarkup(100000, 100000).value, /<s /);
});

const ROW = { id: "o1", order_number: "SO00007", status: "shipped", payment_status: "verified", payment_state: "verified", subtotal_centavos: 80000, shipping_charged_centavos: 15000, total_centavos: 95000, currency: "PHP", created_at: "2026-12-07T03:04:00Z" };
const DETAIL = { ...ROW, returned: false, receiver_name: "Ana Santos", receiver_mobile: "+639171234567", delivery_address: { line: "1 Rizal St", barangay: "Poblacion", city: "Makati", province: "Metro Manila", zip: "1210", landmark: "Gate" }, courier: "J&T", tracking_no: "JT123", shipped_on: "2026-12-08", delivered_on: null, cancel_note: "", lines: [{ code: "C-p1", name: "Barley p1", quantity: 2, srp_centavos: 100000, line_srp_total_centavos: 200000, line_charged_centavos: 160000 }, { code: "C-p2", name: "Barley p2", quantity: 1, srp_centavos: 100000, line_srp_total_centavos: 100000, line_charged_centavos: 100000 }] };

test("the Shop orders list is My Purchases now: /dashboard/shop/orders/ redirects there behind the affiliate gate; the old list view still draws status chips and links to the order", async () => {
  const f = fake({ "member/me": [AFFILIATE] });
  const res = await shopOrdersPage(dashOf(f, `${url}orders/?placed=SO00006`));
  assert.equal(res.status, 308);
  assert.equal(res.headers.get("location"), "/dashboard/purchases/");
  assert.deepEqual(f.calls.map((c) => c.path), ["member/me"], "no order read: My Purchases reads them");
  assert.equal((await shopOrdersPage(dashOf(fake({ "member/me": [PLAIN] }), `${url}orders/`))).status, 404);
  const rows = [parseOrder(ROW), parseOrder({ ...ROW, id: "o2", order_number: "SO00006", status: "placed", payment_status: "awaiting_xendit", payment_state: "awaiting_payment" })];
  assert.ok(rows.every((r) => r !== null));
  const page = ordersContent(rows as NonNullable<(typeof rows)[number]>[], "SO00006").value;
  assert.match(page, /href="\/dashboard\/shop\/orders\/o1\/"/);
  assert.match(page, /Awaiting payment/);
  assert.match(page, /Order SO00006 is placed/);
});

test("the old order page redirects to the order's card in My Purchases; the card's View Details shows the lines (SRP struck only when charged less), totals, courier, tracking, address and dates", async () => {
  const f = fake({ "member/me": [AFFILIATE] });
  const res = await shopOrderPage(dashOf(f, `${url}orders/o1/`), "o1");
  assert.equal(res.status, 308);
  assert.equal(res.headers.get("location"), "/dashboard/purchases/#order-o1");
  assert.deepEqual(f.calls.map((c) => c.path), ["member/me"], "no order read: the card has the details");
  assert.equal((await shopOrderPage(dashOf(fake({ "member/me": [PLAIN] }), `${url}orders/o1/`), "o1")).status, 404);
  assert.equal((await shopOrderPage(dashOf(fake({ "member/me": [AFFILIATE] }), `${url}orders/..`), "..")).status, 404);
  assert.equal(parseOrder({ ...DETAIL, total_centavos: "x" }), null);
  const d = parseOrder(DETAIL)!;
  const page = String(purchasesTimeline({ cards: [], name: "Ana", tier: "member", store: "Santé", noPurchaseLine: "x", affiliate: true, shop: [d], shopDetails: { o1: d } }));
  assert.match(page, /<summary class="mp-fold-sum" aria-expanded="false">View Details<\/summary>/);
  assert.match(page, /&times;2 Barley p1 &middot; <s class="mp-srp">&#8369;2,000\.00<\/s> &#8369;1,600\.00/);
  assert.equal((page.match(/<s class="mp-srp"/g) ?? []).length, 1);
  assert.match(page, /1 Rizal St, Poblacion, Makati, Metro Manila, 1210/);
  assert.match(page, /J&amp;T/); assert.match(page, /JT123/);
  assert.match(page, /<dt>Shipped<\/dt><dd>8 Dec 2026<\/dd>/);
  assert.doesNotMatch(page, /<dt>Subtotal/); assert.match(page, /<dt>Shipping fee<\/dt><dd>₱150\.00<\/dd>/); assert.match(page, /<dt>Total<\/dt><dd>&#8369;950\.00<\/dd>/);
  assert.match(page, /<dt>Payment<\/dt><dd>Paid &middot; Xendit/);
  assert.match(page, /data-mp-receipt="SO00007">View receipt<\/button>/);
  assert.match(page, /"SO00007":\{"number":"SO00007"[^]*?"courier":"J&T"|"SO00007":\{"number":"SO00007"[^]*?"courier":"J\\u0026T"/);
});

test("the quote answer is read as the backend gives it", () => {
  const q = parseQuote({ ok: true, lines: [{ id: "p1", code: "c", name: "Barley", quantity: 2, available: true, error: "", unit_srp_centavos: 100000, line_total_centavos: 160000 }], subtotal_centavos: 160000, shipping: { charged_centavos: 15000, estimated: true, available: true, error: "", note: "", more_for_free_centavos: 40000 }, total_centavos: 175000, fingerprint: "f", errors: [] });
  assert.equal(q?.total_centavos, 175000);
  assert.equal(q?.shipping.estimated, true);
  assert.equal(q?.shipping.more_for_free_centavos, 40000);
  assert.equal(parseQuote({ lines: "x" }), null);
});

test("the proxy's allow-list: reads, the quote and the one order post; nothing else", () => {
  assert.deepEqual(planOf("GET", ["products"]), { path: "shop/products", payload: {}, multipart: false });
  assert.deepEqual(planOf("GET", ["orders", "o1"]), { path: "shop/orders/o1", payload: {}, multipart: false });
  assert.deepEqual(planOf("POST", ["quote"], { lines: [{ id: "p1", qty: 1 }], address: { city: "Makati" }, evil: 1, price: 1 }), { path: "shop/quote", payload: { lines: [{ id: "p1", qty: 1 }], address: { city: "Makati" } }, multipart: false });
  assert.deepEqual(planOf("POST", ["orders"]), { path: "shop/orders/place", payload: {}, multipart: true });
  assert.equal(planOf("GET", ["payment"]), null);
  for (const [m, p] of [["GET", ["orders", "place"]], ["POST", ["orders", "o1"]], ["DELETE", ["orders", "o1"]], ["GET", ["owner", "ping"]], ["GET", []], ["GET", ["orders", ".."]], ["PUT", ["quote"]]] as const) assert.equal(planOf(m, p), null, `${m} ${p.join("/")}`);
  assert.ok(PASS.has(409) && PASS.has(422) && !PASS.has(500));
});

test("the proxy sends the quote as JSON and the order as multipart with host and token added; a browser cannot set them", async () => {
  const quote = { ok: true, lines: [], subtotal_centavos: 0, shipping: {}, total_centavos: 0 };
  const f = fake({ "member/shop/quote": [{ status: 200, body: quote }], "member/shop/orders/place": [{ status: 200, body: { order_id: "o9", order_number: "SO00009", replay: false, invoice_url: "https://checkout.xendit.co/web/9" } }] });
  const q = await shopApi(dashOf(f, "http://www.santetest.com/dashboard/shop/api/quote", { method: "POST", body: JSON.stringify({ lines: [{ id: "p1", qty: 2 }], token: "evil" }), headers: { "Content-Type": "application/json" } }), ["quote"]);
  assert.equal(q.status, 200);
  assert.deepEqual(f.calls[0].body, { lines: [{ id: "p1", qty: 2 }], host: "demo.negosyotest.com", token: TOKEN });
  const fd = new FormData();
  fd.append("lines", "[]"); fd.append("token", "evil"); fd.append("host", "evil.test");
  const placed = await shopApi(dashOf(f, "http://www.santetest.com/dashboard/shop/api/orders", { method: "POST", body: fd }), ["orders"]);
  assert.equal(placed.status, 200);
  assert.equal((await placed.json()).order_number, "SO00009");
  const sent = f.calls[1].body as FormData;
  assert.equal(sent.get("token"), TOKEN);
  assert.equal(sent.get("host"), "demo.negosyotest.com");
  assert.equal((await shopApi(dashOf(f, "http://www.santetest.com/x"), ["admin"])).status, 404);
  assert.equal((await shopApi(dashOf(f, "http://www.santetest.com/x", { method: "POST", body: "{}" }, ""), ["quote"])).status, 401);
  const down = await memberShop({ host: "h", token: TOKEN, plan: { path: "shop/products", payload: {}, multipart: false } }, { env, fetchImpl: () => Promise.reject(new Error("down")), log: () => {} });
  assert.equal(down.state, "failed");
});

test("the page script's helpers show the server's figures: pesos, the cart rows with the SRP struck through, the amount", () => {
  const src = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "shop-order.js"), "utf8");
  const window: Record<string, unknown> = {};
  vm.runInNewContext(src, { window, document: { getElementById: () => null } });
  const S = window.NOShop as { peso(c: number): string; cartRows(q: unknown, i: unknown): { name: string; quantity: number; unit: string; srp: string; line: string }[] };
  assert.equal(S.peso(123456), "₱1,234.56");
  const rows = S.cartRows(
    { lines: [{ id: "p1", name: "Barley p1", quantity: 2, available: true, line_total_centavos: 160000 }, { id: "p2", name: "", quantity: 1, available: true, line_total_centavos: 100000 }, { id: "gone", name: "", quantity: 1, available: false, line_total_centavos: 0 }] },
    { p1: { name: "Barley p1", unit: "₱800.00", srp: "₱1,000.00" }, p2: { name: "Barley p2", unit: "₱1,000.00", srp: "" } },
  );
  assert.deepEqual(JSON.parse(JSON.stringify(rows.map((r) => [r.name, r.quantity, r.unit, r.srp, r.line]))), [["Barley p1", 2, "₱800.00", "₱1,000.00", "₱1,600.00"], ["Barley p2", 1, "₱1,000.00", "", "₱1,000.00"]]);
});

test("the cart panel says Free shipping at 0 and how much more is needed when the server says", () => {
  const src = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "shop-order.js"), "utf8");
  assert.match(src, /Free shipping/);
  assert.match(src, /more_for_free_centavos/);
  assert.match(src, /more for free shipping/);
  assert.doesNotMatch(src, /proof|transfer|sender_/i);
});

test("no Shop settings anywhere in the storefront dashboard: they are the store owner's, in the NegosyoOnline dashboard", async () => {
  const { partnershipContent } = await import("../src/views/sante/partnership.ts");
  const ownerMod = await import("../src/views/sante/owner.ts");
  const { planOf: ownerPlan } = await import("../src/lib/member-owner.ts");
  const input = { hub: { referral_username: "juan", referral_link: "", prospects: [], team: [] }, rank: null, academy: { state: "failed" }, media: { state: "failed" }, sms: false } as unknown as Parameters<typeof partnershipContent>[0];
  for (const owner of [true, false]) assert.doesNotMatch(partnershipContent({ ...input, owner }).value, /so-settings|Shop settings|shop-settings/);
  assert.equal("SHOP_SETTINGS_SCRIPTS" in ownerMod, false);
  assert.equal(ownerPlan("GET", ["shop", "settings"], {}, {}), null);
  assert.equal(ownerPlan("POST", ["shop", "settings"], {}, { free_shipping_minimum_centavos: 150000 }), null);
  assert.equal(existsSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "store-shop-settings.js")), false);
});

test("without saved recipients the dropdown is still there with its placeholder, and a failed read still shows the page", async () => {
  const page = await (await shopPage(dashOf(fake({ "member/me": [AFFILIATE], "member/shop/products": [PRODUCTS], "member/shop/recipients": [NO_RECIPIENTS] }), url))).text();
  assert.match(page, /<select id="sh-saved" data-sh-saved><option value="">Choose a saved recipient&hellip;<\/option><\/select>/);
  const down = await (await shopPage(dashOf(fake({ "member/me": [AFFILIATE], "member/shop/products": [PRODUCTS], "member/shop/recipients": [{ status: 503, body: {} }] }), url))).text();
  assert.match(down, /id="sh-form"/); // the picker is a convenience: a failed read still shows the page
  assert.match(down, /id="sh-new-recipient"/);
});

test("the page uses the shared member container: no max-width of its own, and TWCinc's one-page structure in the stylesheet", () => {
  const css = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "shop.css"), "utf8");
  assert.match(css, /\.sh \{[^}]*max-width: none; margin: 0;/);
  assert.doesNotMatch(css, /max-width: 1120px/);
  assert.match(css, /\.ob-grid \{ display: grid; grid-template-columns: minmax\(0, 1fr\) 480px;/);
  assert.match(css, /@media \(max-width: 1100px\) \{\s*\.ob-grid \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.doesNotMatch(css, /\.sh-bar|\.sh-layout|\.sh-card\b/); // the round-1 layout is gone
});

test("the page script's order builder: Add to cart, the filters, Register new recipient, remove, and the confirm are wired", () => {
  const src = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "shop-order.js"), "utf8");
  for (const w of ["data-sh-add", "ob-search", "ob-cat", "ob-sort", "price_low", "sh-new-recipient", "sh-cancel-recipient", "sh-rec-del", "/archive", "Choose or register a recipient first.", "sh-confirm-go", "ob-dec", "ob-inc"]) assert.ok(src.includes(w), w);
  assert.doesNotMatch(src, /save_recipient|sh-save\b|sh-bar\b/);
});

test("Xendit's return address goes to My Purchases at the order's card, behind the same gate", async () => {
  const { shopReturnPage } = await import("../src/lib/shop-flow.ts");
  const r = await shopReturnPage(dashOf(fake({ "member/me": [AFFILIATE] }), `${url}return/?order=o_12`));
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "/dashboard/purchases/#order-o_12");
  const bad = await shopReturnPage(dashOf(fake({ "member/me": [AFFILIATE] }), `${url}return/?order=../x`));
  assert.equal(bad.headers.get("location"), "/dashboard/purchases/");
  assert.equal((await shopReturnPage(dashOf(fake({ "member/me": [PLAIN] }), `${url}return/?order=o1`))).status, 404);
  assert.equal((await shopReturnPage(dashOf(fake({}), `${url}return/?order=o1`, undefined, ""))).headers.get("location"), "/");
});

test("the proxy carries Pay again and the saved recipients", async () => {
  assert.deepEqual(planOf("POST", ["orders", "o1", "pay"]), { path: "shop/orders/o1/pay", payload: {}, multipart: false });
  assert.equal(planOf("POST", ["orders", "place", "pay"]), null);
  assert.deepEqual(planOf("GET", ["recipients"]), { path: "shop/recipients", payload: {}, multipart: false });
  assert.deepEqual(planOf("POST", ["recipients"], { name: "Ana", mobile: "+639171234567", address: { city: "Makati" }, evil: 1 }), { path: "shop/recipients/add", payload: { name: "Ana", mobile: "+639171234567", address: { city: "Makati" } }, multipart: false });
  assert.deepEqual(planOf("POST", ["recipients"], { name: "Ana", mobile: "+639171234567", email: "ana@example.com", address: {} })?.payload, { name: "Ana", mobile: "+639171234567", email: "ana@example.com", address: {} });
  assert.deepEqual(planOf("POST", ["recipients", "r1", "archive"]), { path: "shop/recipients/r1/archive", payload: {}, multipart: false });
  assert.equal(planOf("DELETE", ["recipients", "r1"]), null);
  const f = fake({ "member/shop/orders/o1/pay": [{ status: 200, body: { invoice_url: "https://checkout.xendit.co/web/n" } }], "member/shop/recipients/r1/archive": [{ status: 200, body: { archived: true } }] });
  const pay = await shopApi(dashOf(f, "http://www.santetest.com/dashboard/shop/api/orders/o1/pay", { method: "POST", body: "{}", headers: { "Content-Type": "application/json" } }), ["orders", "o1", "pay"]);
  assert.equal((await pay.json()).invoice_url, "https://checkout.xendit.co/web/n");
  const arch = await shopApi(dashOf(f, "http://www.santetest.com/dashboard/shop/api/recipients/r1/archive", { method: "POST", body: "{}", headers: { "Content-Type": "application/json" } }), ["recipients", "r1", "archive"]);
  assert.equal(arch.status, 200);
});

test("the recipient's optional email: blank passes, a bad one is refused, nothing is kept in the browser, and the server field is posted and read back", () => {
  const src = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "shop-order.js"), "utf8");
  const window: Record<string, unknown> = {};
  vm.runInNewContext(src, { window, document: { getElementById: () => null } });
  const S = window.NOShop as { emailOk(t: string): boolean };
  for (const t of ["", "  ", "ana@example.com"]) assert.equal(S.emailOk(t), true, t);
  for (const t of ["ana", "ana@", "ana@example", "a b@c.d"]) assert.equal(S.emailOk(t), false, t);
  assert.match(src, /email: val\("sh-rec-email"\)/); // the form sends it to the recipient API
  assert.match(src, /email: String\(d\.email \|\| ""\)/); // and the saved row reads it back
  assert.match(src, /fd\.append\("recipient_id", saved\.id\)/); // the order names the recipient; the server picks its email
  assert.doesNotMatch(src, /localStorage|sessionStorage|contact_email/); // no email kept in the browser, none posted from it
  assert.match(src, /errFor\("receiver_email", "Enter a valid email address\."\)/);
  assert.doesNotMatch(src, /sh-email"/); // nothing in the cart reads an email, so a blank one never blocks Place order
});

test("the +63 box: any way of typing the number reads the same, and only a full mobile passes", () => {
  const src = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "shop-order.js"), "utf8");
  const window: Record<string, unknown> = {};
  vm.runInNewContext(src, { window, document: { getElementById: () => null } });
  const S = window.NOShop as { mobileOf(t: string): string };
  for (const t of ["917 123 4567", "09171234567", "+63 917 123 4567", "639171234567"]) assert.equal(S.mobileOf(t), "+639171234567", t);
  for (const t of ["", "817 123 4567", "917 123 456", "abc"]) assert.equal(S.mobileOf(t), "", t);
});

test("owner Product orders: ship takes the courier code, Edit shipment and Return to sender are on the allow-list, ", async () => {
  const { planOf: ownerPlan } = await import("../src/lib/member-owner.ts");
  for (const kind of ["ship", "shipment/correct", "deliver", "return", "cancel", "confirm-receipt"]) assert.equal(ownerPlan("POST", ["shop", "orders", "o1", ...kind.split("/")], {}, { state_version: 1 })?.path, `shop/orders/o1/${kind}`, kind);
  assert.equal(ownerPlan("POST", ["shop", "orders", "o1", "approve"], {}, {}), null);
  /* the screen: the courier list and the buttons are in the script */
  const src = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "store-shop-orders.js"), "utf8");
  for (const word of ["Add shipment", "Edit shipment", "Mark delivered", "Return to sender", "courier_other_name", "tracking_no", "shipment/correct", "Ready to ship"]) assert.ok(src.includes(word), word);
  assert.match(src, /D\.combo\(sel, "Courier"/); // the house dropdown, never the native select
  assert.match(src, /\["lbc", "LBC"\].*\["other", "Other"\]/);
});
