/* The Year-End Mega Clearance Sale (ClickUp z8uq9mykg1): the shared sale block with its own config. Render, cards with quantity and Buy Now, phases, the proxy and return paths, the Home's choice of block, and My Purchases. The backend is mocked to the sale-xmas contract without gifts. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { CAMPAIGNS, CAMPAIGN_XMAS, CAMPAIGN_YEAR_END, cartTotals, parseState, saleApi, type SaleState } from "../src/lib/sale-1212.ts";
import { VIEW_XMAS, VIEW_YEAR_END, saleSection, viewOf } from "../src/views/sante/sale-1212.ts";
import { saleOrderPage, saleReturnPage } from "../src/lib/sale-orders-flow.ts";
import { purchasesTimeline } from "../src/views/sante/pack-purchases.ts";
import { homePage, pickSale, purchasesPage } from "../src/lib/dashboard-flow.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import type { ShopOrderRow } from "../src/lib/shop-types.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret };
const fullEnv = { ...env, hostAliases: "" };
const TOKEN = "M".repeat(43);

const BOX = { code: "SPHN01001", name: "Santé Barley Powder 10's", image_url: "https://abc.public.blob.vercel-storage.com/box.webp" };
const CAN = { code: "SPHN01005", name: "Santé Barley Canister with Stevia (200g)", image_url: "https://abc.public.blob.vercel-storage.com/can.webp" };
const YA = { id: "YE-A", label: "Bundle A", name: "Barley 10's Stock-Up Pack", description: "4 Boxes of SB 10's", components: [{ ...BOX, qty: 4 }], gifts: [], retail_centavos: 296000, price_centavos: 74000, savings_centavos: 222000, sold_out: false };
const YB = { id: "YE-B", label: "Bundle B", name: "Barley Combo Pack", description: "1 SB Canister + 2 Boxes of SB 10's", components: [{ ...CAN, qty: 1 }, { ...BOX, qty: 2 }], gifts: [], retail_centavos: 428000, price_centavos: 107000, savings_centavos: 321000, sold_out: false };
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
  for (const [b, f, srp, price, save] of [[YA, "a", "₱2,960", "₱740", "₱2,220"], [YB, "b", "₱4,280", "₱1,070", "₱3,210"], [YC, "c", "₱5,600", "₱1,400", "₱4,200"]] as const) {
    const card = out.match(new RegExp(`data-s12-card="${b.id}"[^]*?</article>`))![0];
    assert.match(card, new RegExp(`sale-year-end/bundle-${f}\\.webp\\?v=[0-9a-f]{8}" alt="[^"]*" width="1254" height="1254"`));
    assert.match(card, /<b>75%<\/b><i>OFF<\/i>/);
    assert.ok(card.includes(`<s aria-label="Retail value ${srp}">${srp}</s><strong>${price}</strong>`), b.id); assert.ok(card.includes(`SAVE ${save}`), b.id);
    assert.ok(card.includes(`class="s12-name">`), b.id); assert.ok(card.includes(`data-s12-pick-n="${b.id}" aria-live="polite">1</b>`), b.id);
    assert.match(card, new RegExp(`data-s12-add="${b.id}">[^]*?<span>Buy Now</span>`));
    assert.ok(card.indexOf("s12-packshot") < card.indexOf("s12-name"), "image first");
  }
  const t = cartTotals(state().bundles, [{ id: "YE-A", qty: 2 }, { id: "YE-C", qty: 1 }]);
  assert.equal(t.total, 2 * 74000 + 140000); assert.equal(t.shipping, 0);
});

test("before, sold out and ineligible: no quantity selector, the button off; the other campaigns have none at all", () => {
  const before = section({ state: "before", server_now: "2026-12-25T20:00:00+08:00" });
  assert.equal((before.match(/disabled data-s12-add="YE-[ABC]">Available December 26</g) ?? []).length, 3); assert.doesNotMatch(before, /data-s12-pick/);
  const off = section({ eligible: false, reason: "not_member", bundles: [{ ...YA, sold_out: true }, YB] });
  assert.match(off, /disabled data-s12-add="YE-A">Sold Out</); assert.match(off, /disabled data-s12-add="YE-B">Members and distributors only</); assert.doesNotMatch(off, /data-s12-pick/);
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
  const req = new Request("http://www.santetest.com/dashboard/sale-year-end/api/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lines: [{ id: "YE-A", qty: 1 }] }) });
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
