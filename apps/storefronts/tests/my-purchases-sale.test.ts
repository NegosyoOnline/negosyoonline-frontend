/* SALE-1212-MY-PURCHASES (Coach Ed, 2026-12-09): the member's own 12.12 sale orders sit in the My Purchases timeline with the pack orders. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { purchasesPage, type Dash } from "../src/lib/dashboard-flow.ts";
import { purchasesTimeline, salePillOf } from "../src/views/sante/pack-purchases.ts";
import type { OrderCard } from "../src/lib/pack-api.ts";
import type { ShopOrderRow } from "../src/lib/shop-types.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);

type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const fetchImpl = (url: string) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>): Dash {
  return {
    site: SITE, now: new Date("2026-12-10T00:00:00Z"), appUrl: "",
    call: { request: new Request("http://www.santetest.com/dashboard/purchases/"), host: "demo.negosyotest.com", visitor_ip: "", member_token: TOKEN, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const ok = (body: unknown): Reply => ({ status: 200, body });
const ME = ok({ member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true } });

const STEPS = ["Placed", "Verified", "Shipped", "Delivered"].map((label, i) => ({ num: i + 1, label, state: i < 2 ? "done" : "todo", date: i < 2 ? "2026-11-17" : null }));
const card = (over: Record<string, unknown> = {}): OrderCard => ({
  order_number: "SP-1001", created_at: "2026-11-17T02:00:00Z", total: "1,488.00", payment_status: "verified", payment_label: "Bank transfer", chip_label: "Preparing your order", chip_class: "",
  problem: false, problem_line: "", awaiting_payment: false, under_review: false, steps: STEPS, courier: "", tracking: "", shipping_label: "FREE", headline: "Membership Package",
  item_lines: [{ qty: 1, name: "Membership Package" }], address: "", receiver_name: "Juan Dela Cruz", receiver_mobile: "", membership: null, ...over,
}) as unknown as OrderCard;
const sale = (over: Partial<ShopOrderRow> = {}): ShopOrderRow => ({
  id: "ord_1", order_number: "S12-0001", status: "confirmed", payment_status: "paid", payment_state: "verified", subtotal_centavos: 518400, shipping_charged_centavos: 0, total_centavos: 518400, created_at: "2026-12-09T05:00:00Z", ...over,
});
const timeline = (cards: OrderCard[] | null, sales?: ShopOrderRow[], shop?: ShopOrderRow[]) => String(purchasesTimeline({ cards, name: "Juan Dela Cruz", tier: "member", store: "Santé", noPurchaseLine: "No purchases yet.", sales, shop }));

test("a sale order is a card in the same timeline, newest first with the pack orders, with View receipt and View Details (no separate order page)", () => {
  const h = timeline([card()], [sale()]);
  assert.match(h, /12\.12 Mega Sale order/);
  assert.match(h, /S12-0001/);
  assert.match(h, /&#8369;5,184\.00/);
  assert.match(h, /id="order-ord_1"/);
  assert.match(h, /data-mp-receipt="S12-0001">View receipt<\/button>/);
  assert.doesNotMatch(h, /View order|\/dashboard\/sale-1212\/orders\//);
  assert.ok(h.indexOf("S12-0001") < h.indexOf("SP-1001"), "newest first across both kinds");
  assert.match(h, /Preparing your order/);
  assert.equal((h.match(/class="mp-year"/g) ?? []).length, 1); // 2026 for both: one group
});

test("sale orders in a different year get their own year heading, in order", () => {
  const h = timeline([card({ created_at: "2025-12-30T02:00:00Z" })], [sale()]);
  assert.ok(h.indexOf(">2026<") < h.indexOf(">2025<"));
});

test("the pill follows the sale row's payment state", () => {
  assert.deepEqual(salePillOf(sale()), { cls: "ok", label: "Paid" });
  assert.deepEqual(salePillOf(sale({ payment_state: "awaiting_payment" })), { cls: "warn", label: "Waiting for payment" });
  assert.deepEqual(salePillOf(sale({ payment_state: "expired" })), { cls: "mut", label: "Payment not completed" });
  assert.deepEqual(salePillOf(sale({ payment_state: "cancelled" })), { cls: "mut", label: "Cancelled" });
  const h = timeline([], [sale({ payment_state: "awaiting_payment", status: "placed" })]);
  assert.match(h, /Waiting for payment/); assert.match(h, /once payment is completed/); assert.doesNotMatch(h, /Preparing your order/);
});

test("the membership card counts and totals paid sale orders only; Member since stays on the pack order", () => {
  const h = timeline([card()], [sale(), sale({ id: "o2", order_number: "S12-0002", payment_state: "awaiting_payment", total_centavos: 100000 })]);
  assert.match(h, /Total Payment<\/span><b>&#8369;6,672\.00/); // 1,488.00 + 5,184.00
  assert.match(h, /Purchases<\/span><b>3</); // the cards in the timeline (an unpaid one is counted, not totalled)
  assert.match(h, /Member since<\/span><b>Nov 17, 2026/);
});

test("no sale orders: the output is the same as before (sales undefined or empty)", () => {
  const base = timeline([card()]);
  assert.equal(timeline([card()], []), base);
  assert.doesNotMatch(base, /12\.12|View order/);
  assert.match(timeline([], []), /No purchases yet\./);
  assert.match(timeline(null, [sale()]), /data-mh-list="error"/); // the pack list failing still shows its error
});

test("only sale orders: the timeline still shows them", () => {
  const h = timeline([], [sale()]);
  assert.match(h, /S12-0001/); assert.doesNotMatch(h, /No purchases yet\./);
});

test("My Purchases page: reads sale-1212/orders; a failed, switched-off or unreadable read leaves the pack list alone", async () => {
  const base = () => ({ "member/me": [ME], "member/pack": [ok({ pack: null, registration: null })] });
  const withSale = async (r: Reply | null) => (await purchasesPage(dashOf(fake({ ...base(), "member/orders": [ok({ cards: [card()] })], ...(r ? { "sale-1212/orders": [r] } : {}) })))).text();
  const good = await withSale(ok({ orders: [sale()] }));
  assert.match(good, /S12-0001/); assert.match(good, /SP-1001/);
  for (const r of [null, { status: 404, body: {} }, { status: 503, body: {} }, ok({ nope: 1 })]) {
    const h = await withSale(r);
    assert.match(h, /SP-1001/, JSON.stringify(r)); assert.doesNotMatch(h, /S12-0001/);
    assert.doesNotMatch(h, /data-mh-list="error"/);
  }
});

test("Affiliate Shop orders: same card (View receipt, View Details, anchored at order-<id>), sorted with the rest, paid ones counted", () => {
  const shop = [sale({ id: "shp_1", order_number: "AS-0001", created_at: "2026-12-01T05:00:00Z", total_centavos: 250000 }), sale({ id: "shp_2", order_number: "AS-0002", payment_state: "expired", created_at: "2026-12-02T05:00:00Z" })];
  const h = timeline([card()], [sale()], shop);
  assert.match(h, /Affiliate Shop order/); assert.match(h, /id="order-shp_1"/); assert.match(h, /data-mp-receipt="AS-0001">View receipt<\/button>/); assert.doesNotMatch(h, /View order/);
  assert.match(h, /Payment not completed/); assert.match(h, /Place a new order in the Affiliate Shop/);
  assert.ok(h.indexOf("S12-0001") < h.indexOf("AS-0002") && h.indexOf("AS-0002") < h.indexOf("AS-0001") && h.indexOf("AS-0001") < h.indexOf("SP-1001"));
  assert.match(h, /Total Payment<\/span><b>&#8369;9,172\.00/); // 1,488 + 5,184 + 2,500
  assert.match(h, /Purchases<\/span><b>4</);
  assert.equal(timeline([card()], [], []), timeline([card()]));
});

test("My Purchases page: Affiliate Shop orders are read from member/shop/orders; a refusal (403) or failure leaves the rest alone", async () => {
  const shopRow = sale({ id: "shp_1", order_number: "AS-0001" });
  const page = async (r: Reply | null) => (await purchasesPage(dashOf(fake({ "member/me": [ME], "member/pack": [ok({ pack: null, registration: null })], "member/orders": [ok({ cards: [card()] })], ...(r ? { "member/shop/orders": [r] } : {}) })))).text();
  const good = await page(ok({ orders: [shopRow] }));
  assert.match(good, /AS-0001/); assert.match(good, /SP-1001/);
  for (const r of [null, { status: 403, body: {} }, { status: 503, body: {} }, ok({ nope: 1 })]) {
    const h = await page(r);
    assert.match(h, /SP-1001/); assert.doesNotMatch(h, /AS-0001/); assert.doesNotMatch(h, /data-mh-list="error"/);
  }
});
