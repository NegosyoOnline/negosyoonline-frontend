/* The Christmas Wellness Gift Sale (ClickUp z8uq9mu87d, XMAS-FE): the 12.12 block generalised to a campaign config. Parse, render, gifts, phases, the proxy and order paths, the Home's choice of block, and My Purchases. The backend is mocked to the 12.12 contract plus gifts. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { randomBytes } from "node:crypto";
import { CAMPAIGN_XMAS, cartTotals, parseGifts, parseState, saleApi, type SaleState } from "../src/lib/sale-1212.ts";
import { VIEW_XMAS, giftText, saleSection, startDay } from "../src/views/sante/sale-1212.ts";
import { saleOrderPage, saleReturnPage } from "../src/lib/sale-orders-flow.ts";
import { purchasesTimeline } from "../src/views/sante/pack-purchases.ts";
import { homePage, pickSale, purchasesPage } from "../src/lib/dashboard-flow.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { parseOrder, type ShopOrderRow } from "../src/lib/shop-types.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret };
const fullEnv = { ...env, hostAliases: "" };
const TOKEN = "M".repeat(43);

const BOX = { code: "SPHN01001", name: "Santé Barley Powder 10's", image_url: "https://abc.public.blob.vercel-storage.com/box.webp" };
const CAN = { code: "SPHN01005", name: "Santé Barley Canister with Stevia (200g)", image_url: "https://abc.public.blob.vercel-storage.com/can.webp" };
const MIXER = { code: "GIFT-MIXER", name: "Electric Mixer", qty: 1 };
const SHAKER = { code: "GIFT-SHAKER", name: "Shaker", qty: 1 };
const XA = { id: "XMAS-A", label: "BUNDLE A", name: "Christmas Gift Pack", description: "4 Boxes of SB 10's", components: [{ ...BOX, qty: 4 }], gifts: [MIXER], retail_centavos: 296000, price_centavos: 118400, savings_centavos: 177600, sold_out: false };
const XB = { id: "XMAS-B", label: "BUNDLE B", name: "Christmas Combo Pack", description: "1 SB Canister + 2 Boxes of SB 10's", components: [{ ...CAN, qty: 1 }, { ...BOX, qty: 2 }], gifts: [MIXER], retail_centavos: 428000, price_centavos: 171200, savings_centavos: 256800, sold_out: false };
const XC = { id: "XMAS-C", label: "BUNDLE C", name: "Premium Gift Pack", description: "2 SB Canisters", components: [{ ...CAN, qty: 2 }], gifts: [SHAKER, MIXER], retail_centavos: 560000, price_centavos: 224000, savings_centavos: 336000, sold_out: false };
const BODY = (over: Record<string, unknown> = {}) => ({
  campaign: "xmas_gift_2026", title: "Christmas Wellness Gift Sale", state: "during", starts_at: "2026-12-16T00:00:00+08:00", ends_at: "2026-12-26T00:00:00+08:00", server_now: "2026-12-20T10:00:00+08:00",
  eligible: true, reason: null, bundles: [XA, XB, XC], payment_methods: ["xendit"], ...over,
});
const state = (over: Record<string, unknown> = {}): SaleState => parseState(BODY(over)) as SaleState;
const section = (over: Record<string, unknown> = {}) => saleSection(state(over), new Date("2026-12-20T02:00:00Z"), "idem", VIEW_XMAS).value;

test("parse: campaign, title and each bundle's gifts; a missing or malformed gifts is none", () => {
  const s = state();
  assert.equal(s.campaign, "xmas_gift_2026"); assert.equal(s.title, "Christmas Wellness Gift Sale");
  assert.deepEqual(s.bundles.map((b) => b.gifts.map((g) => g.code)), [["GIFT-MIXER"], ["GIFT-MIXER"], ["GIFT-SHAKER", "GIFT-MIXER"]]);
  const bare = { ...XA } as Record<string, unknown>; delete bare.gifts;
  assert.deepEqual(state({ bundles: [bare] }).bundles[0].gifts, []);
  assert.deepEqual(parseGifts("nope"), []); assert.deepEqual(parseGifts([{ code: "x" }, null, { code: "GIFT-X", name: "Cup", qty: 0 }]), [{ code: "GIFT-X", name: "Cup", qty: 1 }]);
  assert.equal(parseState({ ...BODY(), bundles: [{ id: "bad id!", components: [] }] }), null);
  assert.equal(parseState({ ...BODY(), campaign: undefined, title: undefined })!.campaign, ""); // a 12.12 answer has neither
});

test("cart math is unchanged by gifts: a gift has no price and adds nothing to the total or the components", () => {
  const t = cartTotals(state().bundles, [{ id: "XMAS-A", qty: 1 }, { id: "XMAS-B", qty: 1 }, { id: "XMAS-C", qty: 1 }]);
  assert.equal(t.total, 118400 + 171200 + 224000); assert.equal(t.retail, 296000 + 428000 + 560000); assert.equal(t.shipping, 0);
  assert.deepEqual(t.required, { SPHN01001: 6, SPHN01005: 3 });
});

test("gift text: FREE <name>, joined with +, never a price", () => {
  assert.equal(giftText([MIXER]), "FREE Electric Mixer");
  assert.equal(giftText([SHAKER, MIXER]), "FREE Shaker + Electric Mixer");
  assert.equal(giftText([{ ...MIXER, qty: 2 }]), "FREE 2 x Electric Mixer");
  assert.equal(giftText([]), "");
});

test("the Christmas block, during: hero banner, copy, three square-packshot cards with the gift line, no 70% or 12.12 words", () => {
  const out = section();
  assert.match(out, /<section class="s12 s12-xmas" id="s12"/);
  assert.match(out, /<img class="s12-hero-img" src="\/assets\/sante\/img\/sale-xmas\/hero-banner-2000x667\.webp\?v=[0-9a-f]{8}"[^>]* width="2000" height="667" fetchpriority="high"/);
  assert.match(out, /--s12-ar: 2000 \/ 667; --s12-ar-m: 2000 \/ 667;/); // the frame has the image's own ratio: no layout shift
  assert.match(out, /<h3 id="s12-count-h">Christmas Wellness Gift Sale<\/h3><p>December 16–25, 2026 · 60% OFF · Free Shipping Nationwide<\/p>/);
  for (const [id, f] of [["XMAS-A", "a"], ["XMAS-B", "b"], ["XMAS-C", "c"]]) assert.match(out, new RegExp(`data-s12-card="${id}"[^]*?sale-xmas/bundle-${f}\\.webp\\?v=[0-9a-f]{8}" alt="[^"]*" width="1254" height="1254"`));
  for (const t of ["Christmas Gift Pack", "4 Boxes of SB 10&#x27;s", "₱2,960", "₱1,184", "SAVE ₱1,776", "Christmas Combo Pack", "₱4,280", "₱1,712", "SAVE ₱2,568", "Premium Gift Pack", "₱5,600", "₱2,240", "SAVE ₱3,360"]) assert.ok(out.includes(t), t);
  assert.equal((out.match(/class="s12-gift"/g) ?? []).length, 3);
  assert.ok(out.includes("<span>FREE Electric Mixer</span>")); assert.ok(out.includes("<span>FREE Shaker + Electric Mixer</span>"));
  assert.doesNotMatch(out, /Suggested/); assert.doesNotMatch(out, /class="s12-badge"/);
  assert.doesNotMatch(out, /70%|12\.12|Mega Sale/);
  assert.match(out, /Christmas Discount \(60%\)/); assert.match(out, /SHOP NOW – 60% OFF/); assert.match(out, /Shop Our Christmas Exclusive Bundles/); assert.match(out, /60% OFF Exclusive Bundles/);
  assert.match(out, /SALE ENDS IN/); assert.match(out, /data-s12-d>05<\/b>/); // Dec 20 10:00 to Dec 26 00:00 is 5 days 14 hours
  assert.match(out, /id="s12-view" aria-expanded="false" aria-controls="s12-details"/); assert.match(out, /id="s12-details" hidden/);
  assert.doesNotMatch(out, /shipping expense|cash less|1,114/i); // the internal pricing table is never shown
  for (const b of [XA, XB, XC]) assert.match(out, new RegExp(`data-s12-add="${b.id}">(<svg|Add)`));
  // no price or quantity control on a gift: the gift line is text only
  assert.doesNotMatch(out, /data-s12-add="GIFT|data-s12-add="[^"]*MIXER/);
  const data = JSON.parse(out.match(/id="s12-data">([^]*?)<\/script>/)![1]) as { api: string; orders: string; key: string; ended: string; bundles: { id: string; gifts: unknown[]; packshot: string }[] };
  assert.equal(data.api, "/dashboard/sale-xmas/api"); assert.equal(data.orders, "/dashboard/sale-xmas/orders/"); assert.equal(data.key, "no_salexmas_cart_v1"); assert.match(data.ended, /Christmas Wellness Gift Sale has ended/);
  assert.deepEqual(data.bundles.map((b) => b.gifts.length), [1, 1, 2]); assert.match(data.bundles[1].packshot, /sale-xmas\/bundle-b\.webp/);
});

test("the Christmas block, before: buttons off 'Available December 16', SALE STARTS IN, the View button disabled, Opens Dec 16", () => {
  const out = saleSection(state({ state: "before", server_now: "2026-12-15T08:00:00+08:00" }), new Date("2026-12-15T00:00:00Z"), "i", VIEW_XMAS).value;
  assert.equal(startDay("2026-12-16T00:00:00+08:00"), "December 16");
  assert.equal((out.match(/disabled data-s12-add="XMAS-[ABC]">Available December 16</g) ?? []).length, 3);
  assert.match(out, /SALE STARTS IN/); assert.match(out, /VIEW 60% OFF DEALS/); assert.match(out, /Opens Dec 16, 12:00 AM/); assert.match(out, /disabled aria-disabled="true" id="s12-view"/);
});

test("the Christmas block, after: the same compact HAS ENDED strip, no prices", () => {
  const out = saleSection(state({ state: "after" }), new Date("2026-12-27T00:00:00Z"), "i", VIEW_XMAS).value;
  assert.match(out, /class="s12 s12-over s12-xmas"/); assert.match(out, /PROMOTION HAS ENDED/); assert.doesNotMatch(out, /₱|s12-card/);
});

test("ineligible and sold out still draw as in 12.12", () => {
  const out = section({ eligible: false, reason: "not_member", bundles: [{ ...XA, sold_out: true }, XB, XC] });
  assert.match(out, /exclusive to eligible Santé members and distributors/); assert.match(out, /disabled data-s12-add="XMAS-A">Sold Out</);
  assert.match(out, /disabled data-s12-add="XMAS-B">Members and distributors only</);
});

test("the 12.12 block is untouched by the generalisation: its copy and art stay", () => {
  const b = { id: "SALE1212-A", label: "Bundle A", name: "Canister Duo Pack", description: "2 Canisters (200g each)", components: [{ ...CAN, qty: 2 }], retail_centavos: 560000, price_centavos: 168000, savings_centavos: 392000 };
  const out = saleSection(parseState({ state: "during", starts_at: "2026-12-10T00:00:00+08:00", ends_at: "2026-12-16T00:00:00+08:00", server_now: "2026-12-12T10:00:00+08:00", eligible: true, reason: null, bundles: [b], payment_methods: ["xendit"] }) as SaleState, new Date("2026-12-12T02:00:00Z"), "i").value;
  assert.match(out, /<section class="s12" id="s12"/); assert.match(out, /12\.12 Discount \(70%\)/); assert.match(out, /class="s12-badge"/); assert.doesNotMatch(out, /s12-gift|s12-xmas/);
  const data = JSON.parse(out.match(/id="s12-data">([^]*?)<\/script>/)![1]) as { api: string; orders: string };
  assert.equal(data.api, "/dashboard/sale-1212/api"); assert.equal(data.orders, "/dashboard/sale-1212/orders/");
});

test("XMAS-CARD-NO-HEADER: Christmas cards have no green header or label pill, keep the name as a screen-reader h3; 12.12 cards keep the header", () => {
  const out = section();
  assert.doesNotMatch(out, /s12-card-h/); assert.doesNotMatch(out, /class="s12-label"/); assert.doesNotMatch(out, /BUNDLE [ABC]</);
  for (const b of [XA, XB, XC]) {
    assert.ok(out.includes(`<h3 id="s12-n-${b.id}" class="s12-sr">${b.name}</h3>`), b.id);
    assert.match(out, new RegExp(`<article class="s12-card s12-card-bare" data-s12-card="${b.id}" aria-labelledby="s12-n-${b.id}">\\s*<h3`));
  }
  const b = { id: "SALE1212-A", label: "Bundle A", name: "Canister Duo Pack", description: "2 Canisters", components: [{ ...CAN, qty: 2 }], retail_centavos: 560000, price_centavos: 168000, savings_centavos: 392000 };
  const old = saleSection(parseState({ state: "during", starts_at: "2026-12-10T00:00:00+08:00", ends_at: "2026-12-16T00:00:00+08:00", server_now: "2026-12-12T10:00:00+08:00", eligible: true, reason: null, bundles: [b], payment_methods: ["xendit"] }) as SaleState, new Date("2026-12-12T02:00:00Z"), "idem").value;
  assert.ok(old.includes('<header class="s12-card-h"><span class="s12-label">Bundle A</span><h3 id="s12-n-SALE1212-A">Canister Duo Pack</h3></header>'));
  assert.doesNotMatch(old, /s12-card-bare/);
});

/* ---- the proxy and the order pages ---- */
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

test("proxy: the Christmas proxy calls Django's sale-xmas/, with the same allow-list and the session token", async () => {
  const f = fake({ "sale-xmas/quote": [{ status: 200, body: { total_centavos: 118400 } }] });
  const req = new Request("http://www.santetest.com/dashboard/sale-xmas/api/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lines: [{ id: "XMAS-A", qty: 1 }] }) });
  assert.equal((await saleApi(dashOf(f, req), ["quote"], CAMPAIGN_XMAS)).status, 200);
  assert.equal(f.calls[0].path, "sale-xmas/quote");
  assert.deepEqual(f.calls[0].body, { lines: [{ id: "XMAS-A", qty: 1 }], host: "demo.negosyotest.com", token: TOKEN, visitor_ip: "203.0.113.9" });
  const bad = new Request("http://www.santetest.com/dashboard/sale-xmas/api/nope", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  assert.equal((await saleApi(dashOf(f, bad), ["nope"], CAMPAIGN_XMAS)).status, 404);
});

const DETAIL = {
  id: "ord_9", order_number: "XM-0001", status: "confirmed", payment_status: "paid", payment_state: "verified", subtotal_centavos: 224000, shipping_charged_centavos: 0, total_centavos: 224000, created_at: "2026-12-20T02:00:00Z",
  receiver_name: "Juan", receiver_mobile: "+639171234567", delivery_address: "1 Main St", courier: "", tracking_no: "", shipped_on: "", delivered_on: "", cancel_note: "", invoice_url: "", returned: false, can_pay_again: false,
  lines: [
    { code: "XMAS-C", name: "Premium Gift Pack", quantity: 1, srp_centavos: 560000, line_srp_total_centavos: 560000, line_charged_centavos: 224000 },
    { code: "GIFT-SHAKER", name: "FREE Shaker", quantity: 1, srp_centavos: 0, line_srp_total_centavos: 0, line_charged_centavos: 0 },
    { code: "GIFT-MIXER", name: "Electric Mixer", quantity: 1, srp_centavos: 0, line_srp_total_centavos: 0, line_charged_centavos: 0 },
  ],
};

test("the old Christmas order page redirects to the order's card in My Purchases; the Xendit return too", async () => {
  const f = fake({ "member/me": [ME] });
  const res = await saleOrderPage(dashOf(f, new Request("http://www.santetest.com/")), "ord_9");
  assert.equal(res.status, 308);
  assert.equal(res.headers.get("location"), "/dashboard/purchases/#order-ord_9");
  const to = (u: string) => saleReturnPage(dashOf(fake({}), new Request(u))).headers.get("location");
  assert.equal(to("http://www.santetest.com/dashboard/sale-xmas/return/?order=ord_9"), "/dashboard/purchases/#order-ord_9");
  assert.equal(to("http://www.santetest.com/dashboard/sale-xmas/return/?order=../x"), "/dashboard/purchases/");
});

test("My Purchases: a Christmas order's View Details lists the gifts as FREE <name> at 0, and its receipt carries them", () => {
  const d = parseOrder(DETAIL)!;
  const row = { id: d.id, order_number: d.order_number, status: d.status, payment_status: d.payment_status, payment_state: d.payment_state, subtotal_centavos: d.subtotal_centavos, shipping_charged_centavos: 0, total_centavos: d.total_centavos, created_at: d.created_at };
  const h = String(purchasesTimeline({ cards: [], name: "Juan", tier: "member", store: "Santé", noPurchaseLine: "x", xmas: [row], shopDetails: { [d.id]: d } }));
  assert.match(h, /id="order-ord_9"/);
  assert.match(h, /&times;1 Premium Gift Pack &middot; <s class="mp-srp">&#8369;5,600\.00<\/s> &#8369;2,240\.00/);
  assert.match(h, /&times;1 FREE Shaker &middot; &#8369;0\.00/);
  assert.match(h, /&times;1 FREE Electric Mixer/); // a name without the word gets it
  assert.match(h, /data-mp-receipt="XM-0001">View receipt<\/button>/);
  assert.match(h, /"name":"FREE Shaker","qty":1,"unit_price":"0\.00"/);
});

/* ---- the Home picks one block ---- */
const homeReplies = (r1212: Reply | null, rx: Reply | null) => ({ "member/me": [ME], "member/pack": [{ status: 200, body: { pack: null, registration: null } }], "member/orders": [{ status: 200, body: { cards: [] } }], "member/notices": [{ status: 200, body: { notices: [] } }], ...(r1212 ? { "sale-1212/state": [r1212] } : {}), ...(rx ? { "sale-xmas/state": [rx] } : {}) });
const B1212 = (st: string) => ({ state: st, starts_at: "2026-12-10T00:00:00+08:00", ends_at: "2026-12-16T00:00:00+08:00", server_now: "2026-12-12T10:00:00+08:00", eligible: true, reason: null, payment_methods: ["xendit"],
  bundles: [{ id: "SALE1212-A", label: "Bundle A", name: "Canister Duo Pack", description: "2 Canisters", components: [{ ...CAN, qty: 2 }], retail_centavos: 560000, price_centavos: 168000, savings_centavos: 392000 }] });
const home = async (r1212: Reply | null, rx: Reply | null) => (await homePage(dashOf(fake(homeReplies(r1212, rx)), new Request("http://www.santetest.com/dashboard/")))).text();

test("Home: Christmas before or during shows the Christmas block (and not 12.12's ended strip); 12.12 stays while it runs; both ended shows one Christmas strip", async () => {
  const ended1212: Reply = { status: 200, body: B1212("after") };
  const during = await home(ended1212, { status: 200, body: BODY() });
  assert.match(during, /class="s12 s12-xmas" id="s12"/); assert.doesNotMatch(during, /12\.12 Mega Sale|PROMOTION HAS ENDED/); assert.match(during, /js\/sale-1212\.js/);
  const before = await home(ended1212, { status: 200, body: BODY({ state: "before" }) });
  assert.match(before, /class="s12 s12-xmas"/); assert.match(before, /SALE STARTS IN/); assert.doesNotMatch(before, /PROMOTION HAS ENDED/);
  const live1212 = await home({ status: 200, body: B1212("during") }, { status: 200, body: BODY({ state: "before" }) });
  assert.match(live1212, /<section class="s12" id="s12"/); assert.doesNotMatch(live1212, /s12-xmas/); // 12.12 is not hidden while it is on
  const over = await home(ended1212, { status: 200, body: BODY({ state: "after" }) });
  assert.equal((over.match(/id="s12"/g) ?? []).length, 1); assert.match(over, /class="s12 s12-over s12-xmas"/); assert.doesNotMatch(over, /js\/sale-1212\.js/);
  const noXmas = await home(ended1212, { status: 404, body: {} }); // the backend has no Christmas sale for this site: 12.12 behaves as before
  assert.match(noXmas, /class="s12 s12-over"/); assert.doesNotMatch(noXmas, /s12-xmas/);
  const none = await home(null, null);
  assert.doesNotMatch(none, /id="s12"/); assert.match(none, /mh-welcome/);
});

test("pickSale: during beats before beats after; a tie goes to the newer campaign; nothing answered is null", () => {
  const x = state({ state: "before" }), t = state({ state: "during" }), a = state({ state: "after" });
  assert.equal(pickSale([{ campaign: CAMPAIGN_XMAS, state: x }, { campaign: CAMPAIGN_XMAS, state: t }])!.state, t);
  assert.equal(pickSale([{ campaign: CAMPAIGN_XMAS, state: null }, { campaign: CAMPAIGN_XMAS, state: a }])!.state, a);
  assert.equal(pickSale([{ campaign: CAMPAIGN_XMAS, state: null }]), null);
});

/* ---- My Purchases: both campaigns' orders with the pack and shop orders ---- */
const row = (over: Partial<ShopOrderRow> = {}): ShopOrderRow => ({ id: "ord_1", order_number: "S12-0001", status: "confirmed", payment_status: "paid", payment_state: "verified", subtotal_centavos: 168000, shipping_charged_centavos: 0, total_centavos: 168000, created_at: "2026-12-12T05:00:00Z", ...over });
const timeline = (sales?: ShopOrderRow[], xmas?: ShopOrderRow[], shop?: ShopOrderRow[]) => purchasesTimeline({ cards: [], name: "Juan", tier: "member", store: "Santé", noPurchaseLine: "No purchases yet.", sales, xmas, shop }).value;

test("My Purchases: a Christmas order is a card linked to sale-xmas, with both campaigns and shop orders sorted together and paid ones counted", () => {
  const h = timeline([row()], [row({ id: "ord_9", order_number: "XM-0001", created_at: "2026-12-20T05:00:00Z", total_centavos: 224000 }), row({ id: "ord_8", order_number: "XM-0002", created_at: "2026-12-21T05:00:00Z", payment_state: "awaiting_payment", total_centavos: 118400 })], [row({ id: "shp_1", order_number: "AS-0001", created_at: "2026-12-01T05:00:00Z", total_centavos: 100000 })]);
  assert.match(h, /Christmas Wellness Gift Sale order/); assert.match(h, /12\.12 Mega Sale order/); assert.match(h, /Affiliate Shop order/);
  assert.match(h, /id="order-ord_9"[^>]*>[^]*?data-mp-receipt="XM-0001">View receipt<\/button>/); // anchored at its id; no separate order page
  assert.match(h, /id="order-ord_1"/); assert.match(h, /data-mp-poll="1" data-mp-status="awaiting_payment" data-mp-status-path="\/dashboard\/sale-xmas\/api\/orders\/ord_8"/);
  assert.doesNotMatch(h, /View order|\/orders\/ord_9\//);
  assert.equal((h.match(/Includes your FREE gifts\./g) ?? []).length, 2);
  assert.ok(h.indexOf("XM-0002") < h.indexOf("XM-0001") && h.indexOf("XM-0001") < h.indexOf("S12-0001") && h.indexOf("S12-0001") < h.indexOf("AS-0001"));
  assert.match(h, /Total Payment<\/span><b>&#8369;4,920\.00/); // 1,680 + 2,240 + 1,000; the order awaiting payment is not counted
  assert.match(h, /Purchases<\/span><b>4</);
  assert.equal(timeline([row()], [], []), timeline([row()])); // no Christmas orders: the output is as before
  assert.doesNotMatch(timeline([row()]), /Christmas/);
});

test("My Purchases page: reads sale-xmas/orders as well; a failed or switched-off Christmas read leaves the rest alone", async () => {
  const page = async (r: Reply | null) => {
    const replies = { "member/me": [ME], "member/pack": [{ status: 200, body: { pack: null, registration: null } }], "member/orders": [{ status: 200, body: { cards: [] } }], "sale-1212/orders": [{ status: 200, body: { orders: [row()] } }], ...(r ? { "sale-xmas/orders": [r] } : {}) };
    return (await purchasesPage(dashOf(fake(replies), new Request("http://www.santetest.com/dashboard/purchases/")))).text();
  };
  const good = await page({ status: 200, body: { orders: [row({ id: "ord_9", order_number: "XM-0001" })] } });
  assert.match(good, /XM-0001/); assert.match(good, /S12-0001/);
  for (const r of [null, { status: 404, body: {} }, { status: 503, body: {} }, { status: 200, body: { nope: 1 } }]) {
    const h = await page(r);
    assert.match(h, /S12-0001/); assert.doesNotMatch(h, /XM-0001/); assert.doesNotMatch(h, /data-mh-list="error"/);
  }
});

test("page script: gift text, the cart line shows the gift as text only, the storage key and ended words come from the campaign data", () => {
  const src = readFileSync(path.join(import.meta.dirname, "../public/assets/sante/js/sale-1212.js"), "utf8");
  const window: Record<string, unknown> = {};
  vm.runInNewContext(src, { window });
  const h = window.NOSale1212 as { giftText(g: unknown): string };
  assert.equal(h.giftText([{ name: "Shaker", qty: 1 }, { name: "Electric Mixer", qty: 1 }]), "FREE Shaker + Electric Mixer");
  assert.equal(h.giftText(undefined), ""); assert.equal(h.giftText([]), "");
  assert.match(src, /el\("div", "s12-line-gift", gt\)/); assert.match(src, /D\.key \|\| "no_sale1212_cart_v1"/); assert.match(src, /D\.ended \|\|/);
  assert.doesNotMatch(src.slice(src.indexOf("function lineNode"), src.indexOf("function render")), /gift[^;]*(price|peso|qty-input|s12-qty)/i); // no price or quantity control for a gift
});

test("the Christmas sheet: square packshots, gift line, and the 12.12 rules are still there", () => {
  const css = readFileSync(path.join(import.meta.dirname, "../public/assets/sante/css/sale-1212.css"), "utf8");
  assert.match(css, /\.s12-xmas \.s12-pic-wrap \{ aspect-ratio: 1 \/ 1; \}/); assert.match(css, /\.s12-gift \{/); assert.match(css, /\.s12-line-gift \{/);
  assert.match(css, /\.s12-pic-wrap \{[^}]*aspect-ratio: 3 \/ 2/);
});
