/* The Year-End Mega Clearance Sale (ClickUp z8uq9mykg1): the shared sale block with its own config. Render, cards with quantity and Buy Now, phases, the proxy and return paths, the Home's choice of block, and My Purchases. The backend is mocked to the sale-xmas contract without gifts. */
import test from "node:test";
import vm from "node:vm";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { CAMPAIGNS, CAMPAIGN_XMAS, CAMPAIGN_YEAR_END, cartTotals, parseState, saleApi, type SaleState } from "../src/lib/sale-1212.ts";
import { BUNDLE_PACKSHOTS, VIEW_XMAS, VIEW_YEAR_END, saleSection, viewOf } from "../src/views/sante/sale-1212.ts";
import { saleOrderPage, saleReturnPage } from "../src/lib/sale-orders-flow.ts";
import { purchasesTimeline } from "../src/views/sante/pack-purchases.ts";
import { homePage, pickSale, purchasesPage } from "../src/lib/dashboard-flow.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import type { ShopOrderRow } from "../src/lib/shop-types.ts";
import { SITE } from "./site.ts";
import { makeDocument } from "./dom.mjs";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret };
const fullEnv = { ...env, hostAliases: "" };
const TOKEN = "M".repeat(43);

const BOX = { code: "SPHN01001", name: "Santé Barley Powder 10's", image_url: "https://abc.public.blob.vercel-storage.com/box.webp" };
const CAN = { code: "SPHN01005", name: "Santé Barley Canister with Stevia (200g)", image_url: "https://abc.public.blob.vercel-storage.com/can.webp" };
const YA = { id: "YE-A6", label: "Bundle A", name: "Barley 10's Stock-Up Pack", description: "6 Boxes of SB 10's", components: [{ ...BOX, qty: 6 }], gifts: [], retail_centavos: 444000, price_centavos: 111000, savings_centavos: 333000, sold_out: false };
const YB = { id: "YE-B3", label: "Bundle B", name: "Barley Combo Pack", description: "1 SB Canister + 3 Boxes of SB 10's", components: [{ ...CAN, qty: 1 }, { ...BOX, qty: 3 }], gifts: [], retail_centavos: 502000, price_centavos: 125500, savings_centavos: 376500, sold_out: false };
const YC = { id: "YE-C", label: "Bundle C", name: "Canister Duo Pack", description: "2 SB Canisters", components: [{ ...CAN, qty: 2 }], gifts: [], retail_centavos: 560000, price_centavos: 140000, savings_centavos: 420000, sold_out: false };
const BODY = (over: Record<string, unknown> = {}) => ({
  campaign: "year_end_2026", title: "Year-End Mega Clearance Sale", state: "during", starts_at: "2026-12-26T00:00:00+08:00", ends_at: "2027-01-01T00:00:00+08:00", server_now: "2026-12-27T10:00:00+08:00",
  eligible: true, reason: null, bundles: [YA, YB, YC], payment_methods: ["xendit"], ...over,
});
const state = (over: Record<string, unknown> = {}): SaleState => parseState(BODY(over)) as SaleState;
const section = (over: Record<string, unknown> = {}) => saleSection(state(over), new Date("2026-12-27T02:00:00Z"), "idem", VIEW_YEAR_END).value;

test("the campaign: its slug, paths and view; newest first", () => {
  assert.deepEqual(CAMPAIGN_YEAR_END, { key: "yearend", slug: "sale-year-end", api: "/dashboard/sale-year-end/api", returnPath: "/dashboard/sale-year-end/return/", ordersPath: "/dashboard/sale-year-end/orders/" });
  assert.equal(CAMPAIGNS[0], CAMPAIGN_YEAR_END); assert.equal(viewOf(CAMPAIGN_YEAR_END), VIEW_YEAR_END); assert.equal(viewOf(CAMPAIGN_XMAS), VIEW_XMAS);
});

test("during: hero, panel copy, countdown to the end of December 31, reveal CTA; 75% OFF, no gifts, no older campaign words", () => {
  const out = section();
  assert.match(out, /<section class="s12 s12-yearend" id="s12"/);
  assert.match(out, /<img class="s12-hero-img" src="\/assets\/sante\/img\/sale-year-end\/hero-banner-2000x667\.webp\?v=[0-9a-f]{8}"[^>]* width="2000" height="667" fetchpriority="high"/);
  assert.match(out, /<h3 id="s12-count-h">Year-End Mega Clearance Sale<\/h3><p>December 26–31, 2026 Only<\/p>/);
  assert.match(out, /SALE ENDS IN/); assert.match(out, /data-s12-d>04<\/b>/); assert.match(out, /data-s12-h>14<\/b>/);
  assert.match(out, /VIEW PROMO BUNDLES/); assert.match(out, /id="s12-view" aria-expanded="false" aria-controls="s12-details"/); assert.match(out, /id="s12-details" hidden/);
  assert.doesNotMatch(out, /s12-gift|60%|70%|12\.12|Christmas/);
  const data = JSON.parse(out.match(/id="s12-data">([^]*?)<\/script>/)![1]) as { api: string; orders: string; key: string; ended: string };
  assert.equal(data.api, "/dashboard/sale-year-end/api"); assert.equal(data.orders, "/dashboard/sale-year-end/orders/"); assert.equal(data.key, "no_saleyearend_cart_v1"); assert.equal(data.ended, "Year-End Clearance Sale Has Ended.");
});

test("cards: no header band; image, visible name, quantities, SRP, price, 75% badge, savings, quantity selector, Buy Now", () => {
  const out = section();
  assert.doesNotMatch(out, /s12-card-h|class="s12-label"/);
  for (const [b, f, srp, price, save] of [[YA, "a6", "₱4,440", "₱1,110", "₱3,330"], [YB, "b3", "₱5,020", "₱1,255", "₱3,765"], [YC, "c", "₱5,600", "₱1,400", "₱4,200"]] as const) {
    const card = out.match(new RegExp(`data-s12-card="${b.id}"[^]*?</article>`))![0];
    assert.match(card, new RegExp(`sale-year-end/bundle-${f}\\.webp\\?v=[0-9a-f]{8}" alt="${b.description.replaceAll("+", "\\+").replaceAll("'", "&#x27;")}" width="1254" height="1254"`));
    assert.match(card, /<b>75%<\/b><i>OFF<\/i>/);
    assert.ok(card.includes(`<s aria-label="Retail value ${srp}">${srp}</s><strong>${price}</strong>`), b.id); assert.ok(card.includes(`SAVE ${save}`), b.id);
    assert.ok(card.includes(`class="s12-name">`), b.id); assert.ok(card.includes(`data-s12-pick-n="${b.id}" aria-live="polite">1</b>`), b.id);
    assert.match(card, new RegExp(`data-s12-add="${b.id}">[^]*?<span>Buy Now</span>`));
    assert.ok(card.indexOf("s12-packshot") < card.indexOf("s12-name"), "image first");
  }
  const t = cartTotals(state().bundles, [{ id: "YE-A6", qty: 2 }, { id: "YE-C", qty: 1 }]);
  assert.equal(t.total, 2 * 111000 + 140000); assert.equal(t.shipping, 0);
});

test("before, sold out and ineligible: no quantity selector, the button off; the other campaigns have none at all", () => {
  const before = section({ state: "before", server_now: "2026-12-25T20:00:00+08:00" });
  assert.equal((before.match(/disabled data-s12-add="YE-(?:A6|B3|C)">Available December 26</g) ?? []).length, 3); assert.doesNotMatch(before, /data-s12-pick/);
  const off = section({ eligible: false, reason: "not_member", bundles: [{ ...YA, sold_out: true }, YB] });
  assert.match(off, /disabled data-s12-add="YE-A6">Sold Out</); assert.match(off, /disabled data-s12-add="YE-B3">Members and distributors only</); assert.doesNotMatch(off, /data-s12-pick/);
  assert.doesNotMatch(saleSection(state(), new Date("2026-12-27T02:00:00Z"), "i", VIEW_XMAS).value, /data-s12-pick|Buy Now|class="s12-name"/);
});

test("after: the strip says the sale has ended, with no price or control", () => {
  const out = section({ state: "after", server_now: "2027-01-01T09:00:00+08:00" });
  assert.match(out, /class="s12 s12-over s12-yearend"/); assert.match(out, /Year-End Clearance Sale Has Ended\./); assert.doesNotMatch(out, /₱|s12-card|<button|<img/);
});

type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: unknown }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/$/, "");
    calls.push({ path: route, body: init.body instanceof FormData ? init.body : JSON.parse(String(init.body)) });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
const dashOf = (f: ReturnType<typeof fake>, request: Request, token = TOKEN): Dash => ({ site: SITE, call: { request, host: "demo.negosyotest.com", visitor_ip: "203.0.113.9", member_token: token, binding: "", env: fullEnv }, calls: { env, fetchImpl: f.fetchImpl, log: () => {} } }) as unknown as Dash;
const ME: Reply = { status: 200, body: { member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true } } };


test("proxy and return: Django's sale-year-end/ with the session token; Xendit's return and the old order address go to My Purchases", async () => {
  const f = fake({ "sale-year-end/quote": [{ status: 200, body: { total_centavos: 74000 } }], "member/me": [ME] });
  const req = new Request("http://www.santetest.com/dashboard/sale-year-end/api/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lines: [{ id: "YE-A6", qty: 1 }] }) });
  assert.equal((await saleApi(dashOf(f, req), ["quote"], CAMPAIGN_YEAR_END)).status, 200);
  assert.equal(f.calls[0].path, "sale-year-end/quote");
  assert.equal(saleReturnPage(dashOf(f, new Request("http://www.santetest.com/dashboard/sale-year-end/return/?order=ord_9"))).headers.get("location"), "/dashboard/purchases/#order-ord_9");
  assert.equal((await saleOrderPage(dashOf(f, new Request("http://www.santetest.com/")), "ord_9")).headers.get("location"), "/dashboard/purchases/#order-ord_9");
  for (const r of ["api/[...path]", "return", "orders", "orders/[id]"]) assert.ok(readFileSync(path.join(import.meta.dirname, `../src/app/dashboard/sale-year-end/${r}/route.ts`), "utf8").length > 0, r);
  assert.match(readFileSync(path.join(import.meta.dirname, "../src/app/dashboard/sale-year-end/api/[...path]/route.ts"), "utf8"), /saleApi\(d, path, CAMPAIGN_YEAR_END\)/);
});

/* ---- the Home and My Purchases ---- */
const XMAS_ENDED = { ...BODY({ state: "after" }), campaign: "xmas_gift_2026" };
const home = async (ye: Reply | null) => (await homePage(dashOf(fake({ "member/me": [ME], "member/pack": [{ status: 200, body: { pack: null, registration: null } }], "member/orders": [{ status: 200, body: { cards: [] } }], "member/notices": [{ status: 200, body: { notices: [] } }],
  "sale-xmas/state": [{ status: 200, body: XMAS_ENDED }], "sale-1212/state": [{ status: 200, body: XMAS_ENDED }], ...(ye ? { "sale-year-end/state": [ye] } : {}) }), new Request("http://www.santetest.com/dashboard/")))).text();

test("Home: Year-End replaces the ended Christmas block, with its script; once ended, only its own strip", async () => {
  const during = await home({ status: 200, body: BODY() });
  assert.match(during, /class="s12 s12-yearend" id="s12"/); assert.match(during, /js\/sale-1212\.js/); assert.doesNotMatch(during, /PROMOTION HAS ENDED|sale-xmas|Christmas/);
  assert.equal((during.match(/id="s12"/g) ?? []).length, 1);
  const over = await home({ status: 200, body: BODY({ state: "after" }) });
  assert.match(over, /Year-End Clearance Sale Has Ended\./); assert.doesNotMatch(over, /js\/sale-1212\.js|data-s12-add/);
  assert.equal(pickSale([{ campaign: CAMPAIGN_YEAR_END, state: state({ state: "after" }) }, { campaign: CAMPAIGN_XMAS, state: state({ state: "after" }) }])!.campaign, CAMPAIGN_YEAR_END);
});

const row = (over: Partial<ShopOrderRow> = {}): ShopOrderRow => ({ id: "ord_9", order_number: "YE-0001", status: "confirmed", payment_status: "paid", payment_state: "verified", subtotal_centavos: 74000, shipping_charged_centavos: 0, total_centavos: 74000, created_at: "2026-12-27T05:00:00Z", ...over });

test("My Purchases: a Year-End order is a card like the other sales, counted in the totals, with no gift note", async () => {
  const h = purchasesTimeline({ cards: [], name: "Juan", tier: "member", store: "Santé", noPurchaseLine: "x", yearend: [row(), row({ id: "ord_8", order_number: "YE-0002", payment_state: "awaiting_payment" })] }).value;
  assert.match(h, /Year-End Mega Clearance Sale order/); assert.match(h, /data-mp-receipt="YE-0001">View receipt<\/button>/);
  assert.match(h, /data-mp-status-path="\/dashboard\/sale-year-end\/api\/orders\/ord_8"/);
  assert.match(h, /Total Payment<\/span><b>&#8369;740\.00/); assert.match(h, /Purchases<\/span><b>2</); assert.doesNotMatch(h, /FREE gifts/);
  const replies = { "member/me": [ME], "member/pack": [{ status: 200, body: { pack: null, registration: null } }], "member/orders": [{ status: 200, body: { cards: [] } }], "sale-year-end/orders": [{ status: 200, body: { orders: [row()] } }] };
  const page = await (await purchasesPage(dashOf(fake(replies), new Request("http://www.santetest.com/dashboard/purchases/")))).text();
  assert.match(page, /YE-0001/);
});

test("page script and sheet: Buy Now adds the selected quantity; the Year-End rules", () => {
  const js = readFileSync(path.join(import.meta.dirname, "../public/assets/sante/js/sale-1212.js"), "utf8");
  assert.match(js, /setQty\(id, qtyOf\(id\) \+ n\)/); assert.match(js, /data-s12-pick-n="' \+ id/);
  const css = readFileSync(path.join(import.meta.dirname, "../public/assets/sante/css/sale-1212.css"), "utf8");
  assert.match(css, /\.s12-yearend \.s12-prices strong \{[^}]*font-size: 52px/);
});

/* ---- YEAR-END-BUNDLES-AB (ClickUp z8uq9mywgv): new bundle pictures, a saved cart holding a bundle no longer sold, and the server's bundle_updated answer ---- */
test("bundle pictures: the new ids have their own, the old ids still map to theirs (either deploy order, and a rollback)", () => {
  for (const [id, file] of [["YE-A6", "bundle-a6"], ["YE-B3", "bundle-b3"], ["YE-A", "bundle-a"], ["YE-B", "bundle-b"], ["YE-C", "bundle-c"]] as const) {
    assert.deepEqual(BUNDLE_PACKSHOTS[id], { file: `img/sale-year-end/${file}.webp`, width: 1254, height: 1254 }, id);
    assert.ok(readFileSync(path.join(import.meta.dirname, "../public/assets/sante", BUNDLE_PACKSHOTS[id].file)).length > 100_000, id);
  }
});

const UPDATED = "This bundle has been updated. Refresh the page to see the new bundle.";
const NOTICE = "A bundle in your cart has been updated. Please add the new bundle to your cart.";
const QUOTE_OK: Reply = { status: 200, body: { retail_total_centavos: 560000, discount_centavos: 420000, total_centavos: 140000, fingerprint: "fp_1" } };
const REFUSED: Reply = { status: 409, body: { error: { code: "bundle_updated", message: UPDATED, fields: { bundles: ["YE-A6"] } } } };
type Node = {
  hidden: boolean; disabled: boolean; value: string; textContent: string;
  setAttribute(k: string, v: string): void; fire(type: string): void;
  querySelector(sel: string): Node | null; querySelectorAll(sel: string): Node[];
};

/** The page script on a stand-in page: every element it asks for by selector is made once and kept. */
function page(saved: Partial<Record<string, number>> | null, replies: { quote?: Reply[]; place?: Reply[] } = {}) {
  const doc = makeDocument() as unknown as { createElement(tag: string): Node };
  const found = new Map<string, Node>();
  const get = (sel: string): Node => {
    if (!found.has(sel)) {
      const n = doc.createElement("div");
      n.querySelector = (s: string) => (s.includes(":not([hidden])") ? null : get(s));
      n.querySelectorAll = () => [];
      found.set(sel, n);
    }
    return found.get(sel)!;
  };
  const adds = [YA, YB, YC].map((b) => { const n = doc.createElement("button"); n.setAttribute("data-s12-add", b.id); return n; });
  const data = doc.createElement("script");
  data.textContent = JSON.stringify({ phase: "during", starts_at: "2026-12-26T00:00:00+08:00", ends_at: "2027-01-01T00:00:00+08:00", server_now: "2026-12-28T10:00:00+08:00", eligible: true, bundles: [YA, YB, YC], api: "/a", key: "k" });
  const store = new Map<string, string>(saved ? [["k", JSON.stringify(saved)]] : []);
  const timers: ((() => void) | null)[] = [];
  const calls: string[] = [];
  const document = Object.assign(doc, { querySelector: get, querySelectorAll: (s: string) => (s === "[data-s12-add]" ? adds : []), getElementById: (id: string) => (id === "s12-data" ? data : get("#" + id)), documentElement: doc.createElement("html") });
  const window = { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } }, sessionStorage: { getItem: () => null, setItem: () => {} }, location: { assign: () => {}, reload: () => {} } };
  const fetch = (url: string) => {
    const kind = url.endsWith("/quote") ? "quote" : "place";
    calls.push(kind);
    const next = replies[kind]?.shift() ?? (kind === "quote" ? QUOTE_OK : null);
    if (!next) throw new Error("unexpected " + url);
    return Promise.resolve({ status: next.status, ok: next.status < 400, json: () => Promise.resolve(next.body) });
  };
  vm.runInNewContext(readFileSync(path.join(import.meta.dirname, "../public/assets/sante/js/sale-1212.js"), "utf8"), { window, document, fetch, FormData, setTimeout: (f: () => void) => timers.push(f), clearTimeout: (n: number) => { timers[n - 1] = null; }, setInterval: () => 0 });
  const msg = get("[data-s12-msg]");
  return {
    get, adds, calls, msg,
    said: () => (msg.hidden ? "" : msg.textContent),
    cart: () => JSON.parse(store.get("k") ?? "null") as Record<string, number> | null,
    /** Run the script's waiting timers and let the answers arrive. */
    async settle() { for (let i = 0; i < 4; i++) { for (let t = 0; t < timers.length; t++) { const f = timers[t]; timers[t] = null; f?.(); } await new Promise((r) => setImmediate(r)); } },
    proceed: get("[data-s12-proceed]"),
    open: () => get("[data-s12-open]"),
  };
}

test("a saved cart with a bundle no longer sold: dropped, never swapped, and said in the cart until the buyer changes it", async () => {
  const p = page({ "YE-A": 2, "YE-C": 1 });
  assert.equal(p.said(), NOTICE);
  assert.deepEqual(p.cart(), { "YE-C": 1 }, "the cleaned cart is saved");
  await p.settle();
  assert.equal(p.calls.length, 1); assert.equal(p.said(), NOTICE, "the quote's answer does not clear it"); assert.equal(p.proceed.disabled, false, "what is left can be bought");
  p.adds[0].fire("click");
  assert.equal(p.said(), "");
  await p.settle();
  assert.equal(p.said(), ""); assert.deepEqual(p.cart(), { "YE-A6": 1, "YE-C": 1 });
  assert.equal(page(p.cart()).said(), "", "not on a later load");
});

test("the notice also shows when nothing is left, and not for a cart of current bundles or a bad one", async () => {
  const p = page({ "YE-B": 1 });
  assert.equal(p.said(), NOTICE); assert.deepEqual(p.cart(), {}); assert.equal(p.proceed.disabled, true);
  await p.settle();
  assert.equal(p.calls.length, 0); assert.equal(p.said(), NOTICE);
  assert.equal(page(p.cart()).said(), "");
  for (const saved of [null, { "YE-A6": 1 }, { "YE-A": 0 }]) assert.equal(page(saved).said(), "", JSON.stringify(saved));
});

test("409 bundle_updated on quote: the server's message in the cart, no checkout, no requote loop, no Sold Out", async () => {
  const p = page({ "YE-A6": 1 }, { quote: [REFUSED] });
  await p.settle();
  assert.equal(p.said(), UPDATED); assert.equal(p.proceed.disabled, true); assert.equal(p.adds[0].textContent, ""); assert.notEqual(p.adds[0].disabled, true);
  p.open().fire("click"); await p.settle();
  assert.equal(p.calls.length, 1); assert.equal(p.said(), UPDATED);
  p.adds[2].fire("click"); await p.settle(); /* the buyer changes the cart: it is priced again */
  assert.equal(p.calls.length, 2); assert.equal(p.said(), ""); assert.equal(p.proceed.disabled, false);
});

test("409 bundle_updated on placement: back to the cart with the message, nothing in the checkout form", async () => {
  const p = page({ "YE-A6": 1 }, { place: [REFUSED] });
  await p.settle();
  const form = p.get('[data-s12-view="checkout"]');
  for (const id of ["s12-name", "s12-province", "s12-city", "s12-barangay", "s12-line", "s12-landmark"]) p.get("#" + id).value = "x";
  p.get("#s12-mobile").value = "9171234567"; p.get("#s12-zip").value = "1210";
  p.proceed.fire("click"); assert.equal(form.hidden, false);
  form.fire("submit"); await p.settle();
  assert.deepEqual(p.calls, ["quote", "place"]);
  assert.equal(form.hidden, true); assert.equal(p.get('[data-s12-view="cart"]').hidden, false);
  assert.equal(p.said(), UPDATED); assert.equal(p.proceed.disabled, true);
  assert.equal(p.get("[data-s12-co-err]").textContent, ""); assert.equal(p.get('[data-s12-err="bundles"]').textContent, "");
  form.fire("submit"); await p.settle();
  assert.deepEqual(p.calls, ["quote", "place"]);
});

test("My Purchases: an order of the old bundle and one of the new show their own line names", async () => {
  const detail = (id: string, number: string, code: string, name: string, centavos: number) => ({ status: 200, body: { ...row({ id, order_number: number, total_centavos: centavos }), receiver_name: "Juan", receiver_mobile: "+639171234567", delivery_address: "1 Main St", courier: "", tracking_no: "", shipped_on: "", delivered_on: "", cancel_note: "", invoice_url: "", can_pay_again: false, returned: false,
    lines: [{ code, name, quantity: 1, srp_centavos: centavos * 4, line_srp_total_centavos: centavos * 4, line_charged_centavos: centavos }] } });
  const replies = { "member/me": [ME], "member/pack": [{ status: 200, body: { pack: null, registration: null } }], "member/orders": [{ status: 200, body: { cards: [] } }],
    "sale-year-end/orders": [{ status: 200, body: { orders: [row({ id: "ord_old", order_number: "YE-0001" }), row({ id: "ord_new", order_number: "YE-0002", total_centavos: 111000 })] } }],
    "sale-year-end/orders/ord_old": [detail("ord_old", "YE-0001", "YE-A", "Barley 10's Stock-Up Pack", 74000)],
    "sale-year-end/orders/ord_new": [detail("ord_new", "YE-0002", "YE-A6", "Barley 10's Stock-Up Pack (6 Boxes of SB 10's)", 111000)] };
  const out = await (await purchasesPage(dashOf(fake(replies), new Request("http://www.santetest.com/dashboard/purchases/")))).text();
  const cardOf = (id: string) => out.slice(out.indexOf(`id="order-${id}"`)).split('data-mp-order="')[1];
  assert.match(cardOf("ord_new"), /&times;1 Barley 10&#x27;s Stock-Up Pack \(6 Boxes of SB 10&#x27;s\)/);
  assert.match(cardOf("ord_old"), /&times;1 Barley 10&#x27;s Stock-Up Pack &middot;/);
  assert.doesNotMatch(cardOf("ord_old"), /6 Boxes/);
});
