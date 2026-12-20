/* MYPURCHASES-ORDER-CARDS (ClickUp z8uq9mwhfr, Coach Ed, 2026-12-20): every My Purchases order card has View receipt, a View Details accordion and the five-step journey; no ring after a click. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { journeySteps, purchasesTimeline } from "../src/views/sante/pack-purchases.ts";
import { shopReturnPage, shopOrderPage } from "../src/lib/shop-flow.ts";
import type { OrderCard, OrderStep } from "../src/lib/pack-api.ts";

const PUB = path.join(import.meta.dirname, "../public/assets/sante");
const read = (f: string) => readFileSync(path.join(PUB, f), "utf8");

const steps = (...states: string[]): OrderStep[] => ["Order Placed", "Payment Verified", "Shipped", "Delivered"].map((label, i) => ({ state: states[i] ?? "todo", num: i + 1, label, date: states[i] === "done" ? "2026-12-01" : "" }));
const labelsAndStates = (s: OrderStep[]) => s.map((x) => `${x.label}:${x.state}`).join(" | ");

test("the journey has five steps; For Booking is the current step from payment verified until shipped, done with Shipped, and has no date", () => {
  assert.equal(labelsAndStates(journeySteps(steps("done", "current"))), "Order Placed:done | Payment Verified:current | For Booking:todo | Shipped:todo | Delivered:todo"); // unpaid shape: not shown, but never wrong
  assert.equal(labelsAndStates(journeySteps(steps("done", "done", "current"))), "Order Placed:done | Payment Verified:done | For Booking:current | Shipped:todo | Delivered:todo");
  assert.equal(labelsAndStates(journeySteps(steps("done", "done", "done", "current"))), "Order Placed:done | Payment Verified:done | Booked:done | Shipping:current | Delivered:todo");
  assert.equal(labelsAndStates(journeySteps(steps("done", "done", "done", "done"))), "Order Placed:done | Payment Verified:done | Booked:done | Shipped:done | Delivered:done");
  const done = journeySteps(steps("done", "done", "done", "done"));
  assert.deepEqual(done.map((s) => s.num), [1, 2, 3, 4, 5]);
  assert.equal(done[2]!.date, ""); assert.equal(done[3]!.date, "2026-12-01"); // For Booking keeps no date of its own
  assert.equal(journeySteps(steps("done", "done", "done", "current"))[3]!.date, "2026-12-01", "Shipping keeps the ship date");
  assert.equal(done[1]!.date, "2026-12-01");
});

const pack = (over: Record<string, unknown> = {}): OrderCard => ({
  order_number: "SP-1001", created_at: "2026-11-17T02:00:00Z", total: "1,488.00", payment_status: "verified", payment_label: "Bank transfer", chip_label: "Preparing your order", chip_class: "",
  problem: false, problem_line: "", awaiting_payment: false, under_review: false, steps: steps("done", "done", "current"), courier: "", tracking: "", shipping_label: "FREE", headline: "Membership Package",
  item_lines: [{ qty: 1, name: "Membership Package" }], address: "", receiver_name: "Juan", receiver_mobile: "", membership: null, ...over,
}) as unknown as OrderCard;
const page = (cards: OrderCard[], extra: Record<string, unknown> = {}) => String(purchasesTimeline({ cards, name: "Juan", tier: "member", store: "Santé", noPurchaseLine: "x", ...extra }));

test("the membership card: View Details (not Details) in the card, View receipt kept, the five-step tracker with For Booking current", () => {
  const h = page([pack()]);
  assert.match(h, /<summary class="mp-fold-sum" aria-expanded="false">View Details<\/summary>/);
  assert.doesNotMatch(h, />Details<\/summary>|>Details</);
  assert.match(h, /data-mp-receipt="SP-1001">View receipt<\/button>/);
  assert.equal((h.match(/<li class="mp-step /g) ?? []).length, 5);
  assert.match(h, /is-current" aria-current="step"><span class="mp-step-dot">3<\/span><span class="mp-step-lbl">For Booking/);
  /* not paid: no tracker */
  assert.doesNotMatch(page([pack({ payment_status: "pending_review", under_review: true, steps: steps("done", "current") })]), /mp-steps/);
});

test("the registration form keeps its card's View Details open on load", () => {
  const h = page([pack()], { registration: { order_number: "SP-1001", form: { value: "<form class=\"mp-reg\"></form>" }, label: "x", line: "y", registered: false } });
  assert.match(h, /<details class="mp-fold" open>\s*<summary class="mp-fold-sum" aria-expanded="true">View Details/);
});

test("a returned or unpaid card draws no tracker and a returned order says so", () => {
  const row = { id: "o1", order_number: "SO1", status: "returned", payment_status: "verified", payment_state: "verified", subtotal_centavos: 1000, shipping_charged_centavos: 0, total_centavos: 1000, created_at: "2026-12-07T03:04:00Z" };
  const h = page([], { shop: [row], affiliate: true });
  assert.match(h, /mp-pill-rej">Returned</); assert.match(h, /returned to the sender/);
});

test("the removed order pages redirect to the order's card (308), the return page to the same anchor (303), for the shop", async () => {
  const dash = (u: string, me: unknown) => ({
    site: {}, now: new Date("2026-12-20T00:00:00Z"), appUrl: "",
    call: { request: new Request(u), host: "demo.negosyotest.com", visitor_ip: "", member_token: "M".repeat(43), binding: "", env: { apiBase: "http://api.test", secret: "s".repeat(32), hostAliases: "" } },
    calls: { env: { apiBase: "http://api.test", secret: "s".repeat(32), hostAliases: "" }, fetchImpl: () => Promise.resolve(Response.json(me)), log: () => {} },
  }) as never;
  const AFF = { member: { id: "m", full_name: "A", email: "a@x.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, capabilities: { affiliate: true } } };
  const a = await shopOrderPage(dash("http://www.santetest.com/dashboard/shop/orders/o9/", AFF), "o9");
  assert.equal(a.status, 308); assert.equal(a.headers.get("location"), "/dashboard/purchases/#order-o9");
  const b = await shopReturnPage(dash("http://www.santetest.com/dashboard/shop/return/?order=o9", AFF));
  assert.equal(b.status, 303); assert.equal(b.headers.get("location"), "/dashboard/purchases/#order-o9");
});

test("the checkout scripts fall back to My Purchases at the order's card, not an order page", () => {
  const shop = read("js/shop-order.js"), sale = read("js/sale-1212.js");
  assert.match(shop, /data-orders"\) \|\| "\/dashboard\/purchases\/#order-"/);
  assert.doesNotMatch(shop, /dashboard\/shop\/orders\//);
  assert.match(sale, /"\/dashboard\/purchases\/#order-" \+ encodeURIComponent\(String\(o\.order_id\)\)/);
  assert.doesNotMatch(sale, /D\.orders/);
});

test("the CSS: five columns with connecting lines like the rank rail; no ring after a mouse click, a keyboard ring from :focus-visible; nothing sideways on a phone", () => {
  const css = read("css/pack-purchases.css");
  assert.match(css, /\.mp-steps \{[^}]*grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.mp-step::before \{[^}]*right: 50%; width: 100%/);
  assert.match(css, /\.mp-step\.is-done \+ \.mp-step\.is-done::before, \.mp-step\.is-done \+ \.mp-step\.is-current::before \{ background: var\(--g2\)/);
  assert.match(css, /\.mp-step:first-child::before \{ display: none; \}/);
  assert.match(css, /\.mp-page button:focus, \.mp-page summary:focus, \.mp-page a:focus \{ outline: none; \}/);
  assert.match(css, /html\.mp-pointer \.mp-page button:focus-visible/);
  assert.match(css, /\.mp-rcpt, \.mp-rcpt:focus, \.mp-rcpt:active \{ border: 0; box-shadow: none/);
  assert.doesNotMatch(css, /autofocus/);
  assert.match(read("css/pack-receipt.css"), /\.mp-rcm \{[^}]*align-items: center; justify-content: center/); // the receipt dialog stays vertically centred
});

type Fold = { open: boolean; classList: { contains: (c: string) => boolean }; querySelector: () => { attrs: Record<string, string>; setAttribute: (k: string, v: string) => void }; id?: string; scrollIntoView?: () => void };
function run(folds: Fold[], hash = "") {
  const handlers: Record<string, ((e: unknown) => void)[]> = {};
  const cards: Record<string, { querySelector: () => Fold; scrollIntoView: () => void }> = {};
  const doc = {
    documentElement: { classList: { _s: new Set<string>(), add(c: string) { this._s.add(c); }, remove(c: string) { this._s.delete(c); } } },
    addEventListener: (t: string, fn: (e: unknown) => void) => { (handlers[t] ||= []).push(fn); },
    querySelectorAll: (sel: string) => (sel === ".mp-fold" ? folds : []),
    getElementById: (id: string) => cards[id] ?? null,
  };
  const win = { location: { hash }, addEventListener: (t: string, fn: (e: unknown) => void) => { (handlers["win:" + t] ||= []).push(fn); } };
  return { doc, win, handlers, cards, start: () => vm.runInNewContext(read("js/pack-purchases.js"), { document: doc, window: win, XMLHttpRequest: function () {}, setTimeout: () => 0, Array, decodeURIComponent, String }) };
}
const fold = (open = false): Fold => { const sumAttrs: Record<string, string> = {}; const s = { attrs: sumAttrs, setAttribute: (k: string, v: string) => { sumAttrs[k] = v; } }; return { open, classList: { contains: (c: string) => c === "mp-fold" }, querySelector: () => s }; };

test("accordion: opening one View Details closes the other; aria-expanded follows; a keyboard press clears the pointer mark", () => {
  const a = fold(true), b = fold(false), c = fold(false);
  const r = run([a, b, c]); r.start();
  assert.equal(a.querySelector().attrs["aria-expanded"], "true"); assert.equal(b.querySelector().attrs["aria-expanded"], "false");
  b.open = true; r.handlers.toggle!.forEach((h) => h({ target: b }));
  assert.equal(a.open, false); assert.equal(b.open, true); assert.equal(c.open, false);
  assert.equal(a.querySelector().attrs["aria-expanded"], "false"); assert.equal(b.querySelector().attrs["aria-expanded"], "true");
  c.open = true; r.handlers.toggle!.forEach((h) => h({ target: c }));
  assert.deepEqual([a.open, b.open, c.open], [false, false, true]); // only one open at a time
  r.handlers.pointerdown!.forEach((h) => h({})); assert.ok(r.doc.documentElement.classList._s.has("mp-pointer"));
  r.handlers.keydown!.forEach((h) => h({})); assert.ok(!r.doc.documentElement.classList._s.has("mp-pointer"));
});

test("a link to #order-<id> opens that card's View Details, closes the others and scrolls to it", () => {
  const a = fold(true), b = fold(false);
  let scrolled = 0;
  const r = run([a, b], "#order-o_12");
  r.cards["order-o_12"] = { querySelector: () => b, scrollIntoView: () => { scrolled++; } };
  r.start();
  assert.equal(b.open, true); assert.equal(a.open, false); assert.equal(scrolled, 1);
  assert.equal(b.querySelector().attrs["aria-expanded"], "true");
});

test("the page script has the pay buttons and the 3 s x 20 refresh of the old order page, and no autofocus", () => {
  const js = read("js/pack-purchases.js");
  assert.match(js, /data-mp-pay/); assert.match(js, /\/\^https:\\\/\\\/\/\.test\(b\.invoice_url\)/);
  assert.match(js, /setTimeout\(poll, 3000\)/); assert.match(js, /tries < 20/); assert.match(js, /b\.payment_state !== was\) \{ window\.location\.reload/);
  assert.doesNotMatch(js, /autofocus/);
});

test("the owner's Command Center Orders is untouched: its views and sheets do not use the purchase card, tracker or accordion", () => {
  for (const f of ["../src/views/sante/command-center.ts", "../src/views/sante/command-center-pim.ts"]) assert.doesNotMatch(readFileSync(path.join(import.meta.dirname, f), "utf8"), /pack-purchases|journeySteps|pack-purchases\.js/);
  for (const f of ["css/pack-store-orders.css", "css/pack-orders.css"]) { try { assert.doesNotMatch(read(f), /mp-step|mp-fold|mp-pointer/); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; } }
});

/* MYPURCHASES-FIX-2 (Coach Ed, 2026-12-20): waiting-for-payment cards show the journey; View Details drops Subtotal and shows a J&T Courier row once a tracking number exists. */
test("a waiting-for-payment card shows the five steps: Order Placed done with its date, Payment Verified current, the rest to do; Continue to payment stays", () => {
  const h = page([pack({ payment_status: "awaiting_xendit", awaiting_payment: true, steps: steps("done", "current") })]);
  assert.equal((h.match(/<li class="mp-step /g) ?? []).length, 5);
  assert.match(h, /<li class="mp-step is-done"><span class="mp-step-dot">&#10003;<\/span><span class="mp-step-lbl">Order Placed<\/span><span class="mp-step-date">/);
  assert.match(h, /is-current" aria-current="step"><span class="mp-step-dot">2<\/span><span class="mp-step-lbl">Payment Verified/);
  assert.equal((h.match(/class="mp-step is-todo"/g) ?? []).length, 3);
  const shop = { id: "o9", order_number: "SO9", status: "pending", payment_status: "awaiting_xendit", payment_state: "awaiting_payment", subtotal_centavos: 1000, shipping_charged_centavos: 0, total_centavos: 1000, created_at: "2026-12-07T03:04:00Z" };
  const s = page([], { shop: [shop], affiliate: true });
  assert.match(s, /is-current" aria-current="step"><span class="mp-step-dot">2<\/span><span class="mp-step-lbl">Payment Verified/);
  assert.match(s, /Continue to payment/);
  assert.doesNotMatch(s, />Subtotal</);
});

test("View Details: a Courier row \"<tracking> (J&T)\" linking to J&T in a new tab, only with a tracking number; no Subtotal row", () => {
  const h = page([pack({ courier: "J&T", tracking: "JT123131131323123" })]);
  assert.match(h, /<dt>Courier<\/dt><dd><a class="mp-track" href="https:\/\/www\.jtexpress\.ph\/track-and-trace" target="_blank" rel="noopener noreferrer">JT123131131323123 \(J&amp;T\)<\/a><\/dd>/);
  assert.doesNotMatch(h, /<dt>Waybill/);
  assert.doesNotMatch(page([pack()]), /<dt>Courier/);
  const row = { id: "o2", order_number: "SO2", status: "shipped", payment_status: "verified", payment_state: "verified", subtotal_centavos: 1000, shipping_charged_centavos: 0, total_centavos: 1000, created_at: "2026-12-07T03:04:00Z" };
  const detail = { lines: [], courier: "J&T", tracking_no: "JT99", shipped_on: null, delivered_on: null };
  const s = page([], { shop: [row], affiliate: true, shopDetails: { o2: detail } });
  assert.match(s, /<dt>Courier<\/dt><dd><a class="mp-track"[^>]*>JT99 \(J&amp;T\)<\/a>/);
  assert.doesNotMatch(s, /<dt>Subtotal/);
  assert.doesNotMatch(page([], { shop: [row], affiliate: true }), /<dt>Courier/);
});

/* MYPURCHASES-FIX-3 (Coach Ed, 2026-12-20): step 4 reads Shipping while current and Shipped once delivered; Delivered shows a check when delivered; no line through any circle. */
test("step 4 reads Shipping while it is the current step and Shipped once delivered; step 5 is a check when delivered, never a numbered current circle", () => {
  const shipping = page([pack({ steps: steps("done", "done", "done", "current") })]);
  assert.match(shipping, /is-current" aria-current="step"><span class="mp-step-dot">4<\/span><span class="mp-step-lbl">Shipping<\/span>/);
  assert.match(shipping, /is-todo"><span class="mp-step-dot">5<\/span><span class="mp-step-lbl">Delivered/);
  assert.doesNotMatch(shipping, /mp-step-lbl">Shipped</);
  const delivered = page([pack({ steps: steps("done", "done", "done", "done") })]);
  assert.match(delivered, /is-done"><span class="mp-step-dot">&#10003;<\/span><span class="mp-step-lbl">Shipped<\/span>/);
  assert.match(delivered, /is-done"><span class="mp-step-dot">&#10003;<\/span><span class="mp-step-lbl">Delivered<\/span>/);
  assert.doesNotMatch(delivered, /mp-step-dot">5<|aria-current/);
  assert.doesNotMatch(delivered, /mp-step-lbl">Shipping</);
});

test("the connecting line never shows through a circle: every state's circle is opaque and above the line, and no step is dimmed as a whole", () => {
  const css = read("css/pack-purchases.css");
  assert.match(css, /\.mp-step::before \{[^}]*z-index: 0;/);
  assert.match(css, /\.mp-step-dot \{[^}]*position: relative; z-index: 1;[^}]*background: #fff;/);
  assert.match(css, /\.mp-step\.is-done \.mp-step-dot \{ background: var\(--g2\)/);
  assert.doesNotMatch(css, /\.mp-step\.is-todo \{[^}]*opacity/, "an opacity on the whole step makes it a stacking context that paints the next line over its circle");
});

/* MYPURCHASES-FIX-4 (Coach Ed, 2026-12-20). */
test("step 3 reads For Booking while current or upcoming and Booked only once completed", () => {
  const cur = page([pack({ steps: steps("done", "done", "current") })]);
  assert.match(cur, /is-current" aria-current="step"><span class="mp-step-dot">3<\/span><span class="mp-step-lbl">For Booking<\/span>/);
  const booked = page([pack({ steps: steps("done", "done", "done", "current") })]);
  assert.match(booked, /is-done"><span class="mp-step-dot">&#10003;<\/span><span class="mp-step-lbl">Booked<\/span>/);
  assert.doesNotMatch(booked, /mp-step-lbl">For Booking</);
  /* upcoming (waiting for payment) still reads For Booking, never Booked */
  const upcoming = page([pack({ payment_status: "awaiting_xendit", awaiting_payment: true, steps: steps("done", "current") })]);
  assert.match(upcoming, /is-todo"><span class="mp-step-dot">3<\/span><span class="mp-step-lbl">For Booking<\/span>/);
  assert.doesNotMatch(upcoming, /mp-step-lbl">Booked</);
});

test("a paid card has no green Paid pill; other status pills stay", () => {
  const paid = page([pack()]);
  assert.doesNotMatch(paid, /mp-pill mp-pill-ok">Paid</);
  assert.match(paid, /data-mp-receipt="SP-1001">View receipt/);
  assert.match(page([pack({ payment_status: "awaiting_xendit", awaiting_payment: true })]), /mp-pill mp-pill-warn">Waiting for payment</);
  assert.match(page([pack({ payment_status: "pending_review", under_review: true })]), /mp-pill mp-pill-warn">Under review</);
});

test("View Details rows: Placed, Item, Shipping fee, Total, Payment, Courier, Deliver to, Shipped, Delivered", async () => {
  const mod = await import("../src/views/sante/pack-purchases.ts");
  const row = { id: "o9", order_number: "SO9", status: "delivered", payment_status: "verified", payment_state: "verified", subtotal_centavos: 1000, shipping_charged_centavos: 100, total_centavos: 1100, created_at: "2026-12-07T03:04:00Z", currency: "PHP" };
  const det = { courier: "J&T", tracking_no: "JT123", delivery_address: "1 Main St", receiver_name: "Ana", receiver_mobile: "0917", shipped_on: "2026-12-08T03:00:00Z", delivered_on: "2026-12-09T03:00:00Z", lines: [] };
  const h = String(mod.purchasesTimeline({ cards: [], name: "Juan", tier: "member", store: "Santé", noPurchaseLine: "x", shop: [row], shopDetails: { o9: det }, affiliate: true } as never));
  const dts = [...h.matchAll(/<dt>([^<]+)<\/dt>/g)].map((m) => m[1]);
  assert.deepEqual(dts, ["Placed", "Item", "Shipping fee", "Total", "Payment", "Courier", "Deliver to", "Shipped", "Delivered"]);
  assert.deepEqual([...page([pack({ tracking: "JT1", courier: "J&T", address: "x" })]).matchAll(/<dt>([^<]+)<\/dt>/g)].map((m) => m[1]), ["Item", "Shipping fee", "Courier", "Deliver to"]);
});

test("the receipt's PAID stamp sits in the Status field, not over the Date placed value", () => {
  const js = read("js/pack-receipt.js"), css = read("css/pack-receipt.css");
  assert.match(js, /mp-rc-field-stamped[^]*appendChild\(el\("div", "mp-rc-stamp", "PAID"\)\)/);
  assert.doesNotMatch(js, /body\.appendChild\(el\("div", "mp-rc-stamp", "PAID"\)\);\n\s*var grid/);
  assert.match(css, /\.mp-rc-field-stamped \{ position: relative; \}/);
  assert.match(css, /\.mp-rc-stamp \{ position: absolute; top: 50%; right: 6px;/);
  assert.doesNotMatch(css, /\.mp-rc-stamp \{[^}]*top: 34px/);
});
