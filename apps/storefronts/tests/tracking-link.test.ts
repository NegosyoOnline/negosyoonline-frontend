/* The J&T tracking link (ClickUp z8uq9mte73, gap 5): which couriers count as J&T, the escaping, and the two order-detail views that show it. */
import test from "node:test";
import assert from "node:assert/strict";
import { isJnt, trackingText, JNT_TRACK_URL } from "../src/lib/tracking-link.ts";
import { purchasesTimeline } from "../src/views/sante/pack-purchases.ts";
import { card } from "../src/views/sante/pack-orders.ts";
import type { ShopOrderDetail } from "../src/lib/shop-types.ts";
import type { OrderCard } from "../src/lib/pack-api.ts";

test("isJnt is true for the J&T spellings", () => {
  for (const c of ["J&T", "J&T Express", "JNT", "jnt express", "  J & T"]) assert.equal(isJnt(c), true, c);
});

test("isJnt is false for other couriers, empty and null", () => {
  for (const c of ["LBC", "JNTX", "Ninja Van", "", null, undefined]) assert.equal(isJnt(c), false, String(c));
});

test("trackingText escapes < and \" in the text and encodes them in the href", () => {
  const out = trackingText("J&T Express", 'A<b>"1').toString();
  assert.ok(!out.includes("<b>"));
  assert.match(out, /A&lt;b&gt;&quot;1<\/a>/);
  assert.ok(out.includes(`href="${JNT_TRACK_URL}A%3Cb%3E%221"`));
  assert.match(out, /target="_blank" rel="noopener noreferrer"/);
  assert.equal(trackingText("LBC", "A<b>").toString(), "A&lt;b&gt;");
  assert.equal(trackingText("J&T", "").toString(), "");
});

const shopOrder = (courier: string): ShopOrderDetail => ({
  id: "o1", order_number: "SO-1", status: "shipped", payment_status: "verified", payment_state: "verified", subtotal_centavos: 100000, shipping_charged_centavos: 0, total_centavos: 100000,
  created_at: "2026-11-17T02:00:00Z", receiver_name: "Juan", receiver_mobile: "09171234567", delivery_address: "1 Main St", courier, tracking_no: "JT123456789",
  shipped_on: "2026-11-18T02:00:00Z", delivered_on: "", cancel_note: "", invoice_url: "", returned: false, can_pay_again: false, lines: [],
}) as unknown as ShopOrderDetail;

const shopTimeline = (courier: string): string => String(purchasesTimeline({
  cards: [], name: "Juan", tier: "member", store: "Santé", noPurchaseLine: "No purchases yet.", affiliate: true, shop: [shopOrder(courier)], shopDetails: { o1: shopOrder(courier) },
}));

test("the shop order card's View Details links a J&T tracking number, and leaves another courier plain", () => {
  const jnt = shopTimeline("J&T Express");
  assert.ok(jnt.includes(`<a class="mp-track" href="https://www.jtexpress.ph/track-and-trace" target="_blank" rel="noopener noreferrer">JT123456789 (J&amp;T)</a>`));
  const lbc = shopTimeline("LBC");
  assert.ok(!lbc.includes("jtexpress"));
  assert.match(lbc, /<dd>JT123456789 \(LBC\)<\/dd>/);
});

const packCard = (courier: string): OrderCard => ({
  order_number: "SP-1001", created_at: "2026-11-17T02:00:00Z", total: "1,488.00", payment_status: "verified", payment_label: "Bank transfer", chip_label: "Shipped", chip_class: "",
  problem: false, problem_line: "", awaiting_payment: false, under_review: false, steps: [], courier, tracking: "JT123456789", note: "", shipping_label: "FREE", headline: "Barley",
  item_count: 0, item_lines: [], membership: null,
}) as unknown as OrderCard;

test("the My Orders card details link a J&T tracking number, and leave another courier plain", () => {
  const jnt = card(packCard("J&T"), 0).toString();
  assert.ok(jnt.includes(`<b><a class="mh-track-link" href="${JNT_TRACK_URL}JT123456789" target="_blank" rel="noopener noreferrer">JT123456789</a></b>`));
  const lbc = card(packCard("LBC"), 0).toString();
  assert.ok(!lbc.includes("jtexpress"));
  assert.match(lbc, /<span>Tracking #<\/span><b>JT123456789<\/b>/);
});
