/* My Purchases (/dashboard/purchases/), the Santé member dashboard (ClickUp z8uq9mpxgr; SANTE-MY-PURCHASES-TWC-UI, Coach Ed 2026-12-04).
   Adapted from TWCinc (read only, never imported), layout, design and interactions:
     /Users/edgeronilla/Dev/twcinc/app/dashboard/templates/dashboard/purchases/home.html          (membership card + purchase timeline by year)
     /Users/edgeronilla/Dev/twcinc/app/dashboard/templates/dashboard/purchases/_receipt_card.html  (acknowledgment receipt card)
     /Users/edgeronilla/Dev/twcinc/app/dashboard/templates/dashboard/purchases/_receipt_fragment.html, receipt.html (receipt in a modal)
     /Users/edgeronilla/Dev/twcinc/app/static/dashboard/subscriber/css/purchases.css, js/purchases.js
   Dropped: every TWC ordering, balance top-up and reapply action (no ordering in our dashboard). The data is the member/orders card
   list the page already read; the receipt is drawn from the same card, so there is no new route and no new field. */
import { escapeHtml, html, safe, type Markup } from "../../lib/html.ts";
/* MYPURCHASES-FIX-2 (Coach Ed, 2026-12-20): the View Details Courier row links to J&T's public tracking page. */
import { isJnt } from "../../lib/tracking-link.ts";
const JNT_TRACK_URL = "https://www.jtexpress.ph/track-and-trace";
import type { OrderCard, OrderStep } from "../../lib/pack-api.ts";
import type { MembershipType } from "../../lib/django.ts";
import { PURCHASES_LIST_ERROR } from "./member-pages.ts";
import { HELP_PATH, PURCHASES_PATH } from "./member.ts";
import { REGISTERED_LINE, shortDate } from "./pack-orders.ts";
import { receiptModal } from "./pack-receipt.ts";
import type { ShopOrderDetail, ShopOrderRow } from "../../lib/shop-types.ts";
import type { LinkOrder } from "../../lib/link-orders.ts";
import { SHOP_API, dayOf, manilaWhen } from "./shop.ts";
import { SHOP_PAYMENT } from "../../lib/shop-payment.ts";
import { CAMPAIGN_1212, CAMPAIGN_JANUARY, CAMPAIGN_XMAS, CAMPAIGN_YEAR_END } from "../../lib/sale-1212.ts";

/* SALE-1212-MY-PURCHASES (Coach Ed, 2026-12-09): "all personal purchases must be recored in My Purchases Page". The member's own 12.12 sale orders
   (backend sale-1212/orders/ rows) are cards in the same timeline, linked to their own order page; no receipt for them. */
const SALE_ORDERS_PATH = "/dashboard/sale-1212/orders/";
/* The member's own Affiliate Shop orders (backend shop/orders/, same row shape) are cards too, linked to /dashboard/shop/orders/<id>/ (manager addition, same ruling, 2026-12-09). */
const SHOP_ORDERS_PATH = "/dashboard/shop/orders/";
/* The Christmas Wellness Gift Sale's orders (ClickUp z8uq9mu87d) are the same cards, linked to /dashboard/sale-xmas/orders/<id>/; the card says the gifts are included (the gift lines themselves are on the order page). */
const XMAS_ORDERS_PATH = "/dashboard/sale-xmas/orders/";
type PersonalKind = { headline: string; label: string; path: string; expired: string; note?: string; noteOnlyWithGift?: boolean; api: string; sale: boolean };
const SALE_KIND: PersonalKind = { headline: "12.12 Mega Sale order", label: "12.12 Mega Sale", path: SALE_ORDERS_PATH, expired: "The payment page expired before payment was made. Place a new order from the 12.12 Mega Sale.", api: CAMPAIGN_1212.api, sale: true };
const XMAS_KIND: PersonalKind = { headline: "Christmas Wellness Gift Sale order", label: "Christmas Wellness Gift Sale", path: XMAS_ORDERS_PATH, expired: "The payment page expired before payment was made. Place a new order from the Christmas Wellness Gift Sale.", note: "Includes your FREE gifts.", api: CAMPAIGN_XMAS.api, sale: true };
/* The Year-End Mega Clearance Sale's orders (ClickUp z8uq9mykg1): the same cards, with no gifts. */
const YEAR_END_KIND: PersonalKind = { headline: "Year-End Mega Clearance Sale order", label: "Year-End Mega Clearance Sale", path: CAMPAIGN_YEAR_END.ordersPath, expired: "The payment page expired before payment was made. Place a new order from the Year-End Mega Clearance Sale.", api: CAMPAIGN_YEAR_END.api, sale: true };
/* The January Stock-Up Sale's orders: the same cards. Not every order has a gift, so the card says gifts are included only when that order's own lines show one. */
const JANUARY_KIND: PersonalKind = { headline: "January Stock-Up Sale order", label: "January Stock-Up Sale", path: CAMPAIGN_JANUARY.ordersPath, expired: "The payment page expired before payment was made. Place a new order from the January Stock-Up Sale.", note: "Includes your FREE Shaker.", noteOnlyWithGift: true, api: CAMPAIGN_JANUARY.api, sale: true };
const SHOP_KIND: PersonalKind = { headline: "Affiliate Shop order", label: "Affiliate Shop", path: SHOP_ORDERS_PATH, expired: "The payment page expired before payment was made. Place a new order in the Affiliate Shop.", api: SHOP_API, sale: false };

/** The anchor of the timeline; the old /dashboard/sales/ address redirects to it. */
export const TIMELINE_ANCHOR = "purchase-timeline";
export const NO_PURCHASES_LINE = "No purchases yet.";

const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "14 November 2026" in Manila time; "" for an unreadable date. */
function longDate(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const d = new Date(t + 8 * 3600 * 1000);
  return `${d.getUTCDate()} ${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
const yearOf = (iso: string): string => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? String(new Date(t + 8 * 3600 * 1000).getUTCFullYear()) : "";
};
const centavos = (text: string): number => Math.round((Number.parseFloat(text.replace(/,/g, "")) || 0) * 100);
const pesoText = (c: number): string => `${Math.trunc(c / 100).toLocaleString("en-US")}.${String(c % 100).padStart(2, "0")}`;

type Pill = { cls: string; label: string };
/** The payment pill of a purchase: ok, warn, mut or rej, in TWC's pill set. */
function pillOf(c: OrderCard): Pill {
  switch (c.payment_status) {
    case "verified": return { cls: "ok", label: "Paid" };
    case "rejected": return { cls: "rej", label: "Needs attention" };
    case "awaiting_xendit": return { cls: "warn", label: "Waiting for payment" };
    case "xendit_expired": return { cls: "mut", label: "Payment not completed" };
    default: return { cls: "warn", label: "Under review" };
  }
}
const isPaid = (c: OrderCard) => c.payment_status === "verified";

/** The ordered steps' date for a label ("" when none). */
const stepDate = (c: OrderCard, label: string): string => c.steps.find((s) => s.label === label && s.state === "done")?.date ?? "";

function shipmentLine(c: OrderCard): string {
  if (stepDate(c, "Delivered") || c.steps.find((s) => s.label === "Delivered")?.state === "done") return "Delivered";
  if (c.steps.find((s) => s.label === "Shipped")?.state === "done") return "Shipped";
  return "Preparing your order";
}

/** What differs for an order that is not the member's own Membership Pack order (an order from their link, a sale order, an Affiliate Shop order): the one card, the same renderer. */
type EventOpts = {
  pill?: Pill; paid?: boolean;
  /** False where the receipt dialog cannot show the order (an order from the member's link has none). */
  receipt?: boolean;
  /** Replaces the status note under the second line. */
  body?: Markup;
  /** After the payment method in the second line, for example the buyer. */
  mid?: Markup;
  /** Attributes (already escaped) on the card. */
  attrs?: Markup;
  /** The card's anchor id (default "order-<order number>"). */
  id?: string;
  /** Replaces the Item row's text (lines with their prices). */
  items?: Markup;
  /** Extra rows of the View Details list, before the shipping fee, waybill and address. */
  rows?: Markup;
  /** Extra rows after the address (a note). */
  more?: Markup;
  /** MYPURCHASES-FIX-4 row slots: View Details reads Placed, Item, Shipping fee, Total, Payment, Courier, Deliver to, Shipped, Delivered. */
  placed?: Markup; total?: Markup; payment?: Markup; shipped?: Markup; delivered?: Markup;
  /** Inside View Details, after the list (the actions). */
  after?: Markup;
  /** In the bottom row, before View receipt (Continue to payment, Pay again). */
  act?: Markup;
};

/** ORDERS-MENU MYPURCHASES-ORDER-CARDS (Coach Ed, 2026-12-20): every paid order card has the same five steps. "For Booking" is the existing derived stage (the owner's For booking: paid, waiting for the store to book the courier): it is the
    current step from payment verified until the shipment is recorded, it turns done together with the shipment and has no date of its own. Step 4 reads "Shipping" while it is the current step (shipped, not yet delivered) and "Shipped" once delivered (MYPURCHASES-FIX-3); Delivered is done (a check) when the order is delivered. The backend's four steps (or any card's) are read by label, so a pack card and a shop card draw alike. */
export const JOURNEY = ["Order Placed", "Payment Verified", "For Booking", "Shipped", "Delivered"] as const;
export function journeySteps(src: OrderStep[]): OrderStep[] {
  const at = (label: string) => src.find((s) => s.label === label);
  const done = (label: string) => at(label)?.state === "done";
  const flags = [true, done("Payment Verified"), done("Shipped"), done("Delivered"), done("Delivered")];
  const open = flags.indexOf(false);
  return JOURNEY.map((label, i) => ({ state: flags[i] ? "done" : i === open ? "current" : "todo", num: i + 1, label: i === 2 ? (flags[2] ? "Booked" : "For Booking") : i === 3 && !flags[i] && i === open ? "Shipping" : label, date: i === 2 ? "" : i === 3 ? (done("Shipped") ? at("Shipped")?.date ?? "" : "") : !flags[i] ? "" : at(label)?.date ?? "" }));
}

function event(c: OrderCard, reg: PurchasesArgs["registration"] = undefined, o: EventOpts = {}): Markup {
  const regForm = reg?.form ?? null;
  const p = o.pill ?? pillOf(c);
  const paid = o.paid ?? isPaid(c);
  const cls = p.cls === "rej" ? " mp-event-rej" : "";
  const m = c.membership;
  const bot = html`<div class="mp-event-bot">
    <span class="mp-amt">&#8369;${c.total}</span>
    ${paid ? html`<span class="mp-detail">${shipmentLine(c)}${c.courier ? html` &middot; ${c.courier}` : ""}${c.tracking ? html` &middot; Tracking# ${c.tracking}` : ""}</span>` : ""}
    <span class="mp-flex"></span>
    ${o.act ?? ""}${paid && o.receipt !== false ? html`<button type="button" class="mp-rcpt" data-mp-receipt="${c.order_number}">View receipt</button>` : ""}
  </div>`;
  const body = o.body !== undefined ? o.body : c.payment_status === "rejected"
    ? html`<div class="mp-reject"><div class="mp-reject-head">Not approved</div><p class="mp-reject-note">${c.problem_line} Send a new proof of payment, or contact the store with this order number.</p></div>`
    : c.problem ? html`<p class="mp-note">${c.problem_line}</p>`
    : c.under_review ? html`<p class="mp-note">We received your payment. The store is checking it, and your order starts processing once it is verified.</p>`
    : c.awaiting_payment ? html`<p class="mp-note">This purchase will start processing once payment is completed.</p>`
    : "";
  const steps = (paid || c.awaiting_payment || c.payment_status === "awaiting_xendit") && c.steps.length ? html`<ol class="mp-steps" aria-label="Order progress">${journeySteps(c.steps).map((s) => html`<li class="mp-step is-${s.state}"${s.state === "current" ? html` aria-current="step"` : ""}><span class="mp-step-dot">${s.state === "done" ? safe("&#10003;") : s.num}</span><span class="mp-step-lbl">${s.label}</span>${s.date && shortDate(s.date, false) ? html`<span class="mp-step-date">${shortDate(s.date, false)}</span>` : ""}</li>`)}</ol>` : "";
  const open = !!regForm;
  const detail = html`<details class="mp-fold"${open ? html` open` : ""}>
    <summary class="mp-fold-sum" aria-expanded="${open ? "true" : "false"}">View Details</summary>
    <dl class="mp-dl">
      ${o.placed ?? ""}
      <div><dt>Item</dt><dd>${o.items ?? (c.item_lines.length ? c.item_lines.map((l) => html`<span class="mp-dd">&times;${l.qty} ${l.name}</span>`) : c.headline)}</dd></div>
      ${o.rows ?? ""}
      ${c.shipping_label ? html`<div><dt>Shipping fee</dt><dd>${c.shipping_label}</dd></div>` : ""}
      ${o.total ?? ""}${o.payment ?? ""}
      ${c.tracking ? html`<div><dt>Courier</dt><dd>${!c.courier || isJnt(c.courier) ? html`<a class="mp-track" href="${JNT_TRACK_URL}" target="_blank" rel="noopener noreferrer">${c.tracking} (J&amp;T)</a>` : html`${c.tracking} (${c.courier})`}</dd></div>` : ""}
      ${c.address ? html`<div><dt>Deliver to</dt><dd>${c.receiver_name}${c.receiver_mobile ? html` &middot; ${c.receiver_mobile}` : ""}<br>${c.address}</dd></div>` : ""}
      ${o.shipped ?? ""}${o.delivered ?? ""}${o.more ?? ""}
      ${m ? html`<div><dt>Membership</dt><dd><b>${!m.registered && reg ? reg.label || m.label : m.label}</b><br>${m.registered ? REGISTERED_LINE : reg && reg.line ? reg.line : m.line}${m.registered && m.sante_member_id ? html`<br>Member / Reference ID ${m.sante_member_id}` : ""}</dd></div>` : ""}
    </dl>
    ${regForm ?? ""}${o.after ?? ""}
  </details>`;
  return html`<article class="mp-event${cls}" id="${o.id ?? `order-${c.order_number}`}"${o.attrs ?? ""}>
  <div class="mp-event-top">
    <b>${c.headline}</b>
    ${p.label === "Paid" ? "" : html`<span class="mp-pill mp-pill-${p.cls}">${p.label}</span>`}
    <span class="mp-event-date">${shortDate(c.created_at)}</span>
  </div>
  <div class="mp-event-mid">${c.order_number} &middot; ${c.payment_label}${o.mid ?? ""}${m?.registered ? html` &middot; <span class="mp-joined">Membership registered</span>` : ""}</div>
  ${body}${steps}${bot}${detail}
</article>`;
}

/** The payment pill of a sale order, from the backend row's payment_state (awaiting_payment, verified, expired, cancelled). */
export function salePillOf(r: ShopOrderRow): Pill {
  switch (r.payment_state) {
    case "verified": return { cls: "ok", label: "Paid" };
    case "expired": return { cls: "mut", label: "Payment not completed" };
    case "cancelled": return { cls: "mut", label: "Cancelled" };
    default: return { cls: "warn", label: "Waiting for payment" };
  }
}
const saleIsPaid = (r: ShopOrderRow) => r.payment_state === "verified";

const MANILA_STEPS = ["Order Placed", "Payment Verified", "Shipped", "Delivered"];
/** The backend rows' dates as the four base steps (journeySteps adds For Booking); a step with no date shows no date. */
function trackerSteps(placed: string, done: [boolean, boolean, boolean], dates: [string, string, string]): OrderStep[] {
  const flags = [true, ...done];
  const firstOpen = flags.indexOf(false);
  return MANILA_STEPS.map((label, i) => ({ state: flags[i] ? "done" : i === firstOpen ? "current" : "todo", num: i + 1, label, date: i === 0 ? placed : flags[i] ? dates[i - 1] : "" }));
}
const blankCard = (): OrderCard => ({
  order_number: "", created_at: "", total: "0.00", payment_status: "", payment_label: "", headline: "", chip_class: "", chip_label: "", problem: false, problem_line: "", note: "", awaiting_payment: false, under_review: false, steps: [],
  courier: "", tracking: "", shipping_label: "", item_count: 1, item_lines: [], address: "", receiver_name: "", receiver_mobile: "", membership: null,
});

const isGift = (l: { code: string; line_charged_centavos: number }): boolean => l.code.startsWith("GIFT-") && l.line_charged_centavos === 0;
const giftName = (name: string): string => (/^free\b/i.test(name) ? name : `FREE ${name}`);
const lineName = (l: ShopOrderDetail["lines"][number]): string => (isGift(l) ? giftName(l.name) : l.name);
const row = (label: string, v: Markup | string): Markup => html`<div><dt>${label}</dt><dd>${v}</dd></div>`;

/** A sale (12.12, Christmas, Year-End) or Affiliate Shop order as a card of the timeline, drawn by event(): its tracker, a View receipt once paid, and every detail the old order page showed in View Details (ORDERS-MENU MYPURCHASES-ORDER-CARDS).
    `d` is the order's own read (lines, dates, courier, address, invoice), null when that read failed: the card then shows what the row has. An order awaiting payment polls its state (a sale order by POST, data-mp-status-post, because the sale proxies take POST only; a Shop order by GET) and offers Continue to payment; an expired one offers Pay again when the server allows it. */
function personalEvent(r: ShopOrderRow, k: PersonalKind, d: ShopOrderDetail | null): Markup {
  const returned = r.status === "returned" || !!d?.returned;
  const p: Pill = returned ? { cls: "rej", label: "Returned" } : salePillOf(r);
  const verified = saleIsPaid(r);
  const delivered = r.status === "delivered" || !!d?.delivered_on;
  const shipped = delivered || r.status === "shipped" || !!d?.shipped_on;
  const lines = d?.lines ?? [];
  const qty = lines.reduce((n, l) => n + l.quantity, 0);
  const c = blankCard();
  c.order_number = r.order_number;
  c.created_at = r.created_at;
  c.total = pesoText(r.total_centavos);
  c.payment_status = verified ? "verified" : r.payment_state === "awaiting_payment" ? "awaiting_xendit" : "xendit_expired";
  c.payment_label = k.label;
  c.headline = k.sale ? k.headline : lines.length === 1 ? `${lines[0]!.name} ×${lines[0]!.quantity}` : lines.length ? `${k.headline} ×${qty}` : k.headline;
  c.item_lines = lines.map((l) => ({ qty: l.quantity, name: lineName(l) }));
  c.shipping_label = k.sale ? "Free" : r.shipping_charged_centavos > 0 ? `₱${pesoText(r.shipping_charged_centavos)}` : "Free";
  c.courier = d?.courier ?? "";
  c.tracking = d?.tracking_no ?? "";
  c.address = d?.delivery_address ?? "";
  c.receiver_name = d?.receiver_name ?? "";
  c.receiver_mobile = d?.receiver_mobile ?? "";
  c.steps = trackerSteps(r.created_at, [verified, shipped, delivered], ["", d?.shipped_on ?? "", d?.delivered_on ?? ""]);
  const st = r.payment_state;
  const waiting = st === "awaiting_payment";
  const payPath = `${k.api}/orders/${r.id}/pay`;
  const payBtn = (label: string) => html`<button type="button" class="mp-rcpt" data-mp-pay="${payPath}">${label}</button>`;
  const act: Markup | undefined = waiting ? (d?.invoice_url ? html`<a class="mp-rcpt" href="${d.invoice_url}" rel="noopener">Continue to payment</a>` : payBtn("Continue to payment"))
    : st === "expired" ? html`${d?.can_pay_again ? payBtn("Pay again") : ""}${k.sale ? html`<a class="mp-rcpt" href="/dashboard/#s12">Place a new order</a>` : ""}` : undefined;
  const note = waiting ? html`<p class="mp-note">This purchase will start processing once payment is completed.</p>`
    : st === "expired" ? html`<p class="mp-note">${k.expired}</p>`
    : st === "cancelled" && d?.cancel_note ? html`<p class="mp-note">${d.cancel_note}</p>`
    : returned ? html`<p class="mp-note">This order was returned to the sender.</p>` : "";
  const body = html`${k.note && (!k.noteOnlyWithGift || lines.some(isGift)) ? html`<p class="mp-gift">${k.note}</p>` : ""}${note}${act ? html`<p class="err" data-mp-pay-err role="alert" hidden></p>` : ""}`;
  const items = html`${lines.length ? lines.map((l) => html`<span class="mp-dd">&times;${l.quantity} ${lineName(l)}${isGift(l) ? html` &middot; &#8369;0.00` : html` &middot; ${l.line_charged_centavos < l.line_srp_total_centavos ? html`<s class="mp-srp">&#8369;${pesoText(l.line_srp_total_centavos)}</s> ` : ""}&#8369;${pesoText(l.line_charged_centavos)}`}</span>`) : c.headline}`;
  return event(c, undefined, {
    pill: p, paid: verified, body, act, items, id: `order-${r.id}`,
    attrs: safe(` data-mp-order="${escapeHtml(r.id)}"${waiting ? ` data-mp-poll="1" data-mp-status="${escapeHtml(st)}" data-mp-status-path="${escapeHtml(`${k.api}/orders/${r.id}`)}"${k.sale ? ` data-mp-status-post="1"` : ""}` : ""}`),
    placed: row("Placed", manilaWhen(r.created_at)),
    total: row("Total", html`&#8369;${pesoText(r.total_centavos)}`),
    payment: row("Payment", html`${p.label} &middot; Xendit (${SHOP_PAYMENT.label})`),
    shipped: d?.shipped_on && dayOf(d.shipped_on) ? row("Shipped", dayOf(d.shipped_on)) : undefined,
    delivered: d?.delivered_on && dayOf(d.delivered_on) ? row("Delivered", dayOf(d.delivered_on)) : undefined,
  });
}


/* ORDERS-MENU-MYPURCHASES-LAYOUT (Coach Ed, 2026-12-20: "follow this for member and affiliate"): an order from the member's link is a card of the same timeline, drawn by event() above. */
const LINK_ITEM: Record<string, [string, string]> = {
  regular: ["Santé Membership Package, Regular", "Regular · ₱1,488"],
  sale_a: ["Santé Membership Package, Upgrade Sale Package A", "₱1,388 offer · Package A"],
  sale_b: ["Santé Membership Package, Upgrade Sale Package B", "₱1,688 offer · Package B"],
};
const LINK_NOTE_NO_ADDRESS = "This order has no shipping details yet. Open View Details to add them.";
/** The order from a member's link as a card of the timeline: only a paid order (ready, shipped, delivered) has the tracker. */
function linkEvent(r: LinkOrder): Markup {
  const known: [string, string] | null = r.package === "regular" && r.contents === "canister_shaker" ? ["Santé Membership Package, 1 Canister + FREE Shaker", "Canister + Shaker · ₱1,488"]
    : Object.prototype.hasOwnProperty.call(LINK_ITEM, r.package) ? LINK_ITEM[r.package]! : null;
  const name = known ? known[0] : "Membership order";
  const verified = r.status === "ready" || r.status === "shipped" || r.status === "delivered";
  /* needs_attention on a paid order means the buyer's registration is pending (second line, not the pill); the pill warns only where the member has an action: an order with no shipping details that can still take them. */
  const attn = r.status === "ready" && r.missing_address;
  const pill: Pill = attn ? { cls: "warn", label: "Needs attention" } : r.status === "rejected" ? { cls: "rej", label: "Rejected" } : r.status === "returned" ? { cls: "rej", label: "Returned" } : r.status === "review" ? { cls: "warn", label: "Under review" } : { cls: "ok", label: "Paid" };
  const c = blankCard();
  c.order_number = r.number;
  c.created_at = r.placed_at;
  c.total = pesoText(r.total);
  c.payment_status = r.status === "rejected" ? "rejected" : r.status === "review" ? "pending_review" : "verified";
  c.payment_label = "From your link";
  c.headline = `${name} ×1`;
  c.item_lines = [{ qty: 1, name }];
  c.steps = trackerSteps(r.placed_at, [verified, r.status === "shipped" || r.status === "delivered", r.status === "delivered"], ["", "", ""]);
  const body = r.status === "rejected" ? html`<div class="mp-reject"><div class="mp-reject-head">Not approved</div><p class="mp-reject-note">The payment for this order was not approved.</p></div>`
    : r.status === "review" ? html`<p class="mp-note">The store is checking this payment.</p>`
    : r.status === "returned" ? html`<p class="mp-note">This order was returned to the sender.</p>`
    : attn ? html`<p class="mp-note">${LINK_NOTE_NO_ADDRESS}</p>` : html``;
  const canAdd = r.missing_address && r.status !== "rejected" && r.status !== "returned" && r.status !== "shipped" && r.status !== "delivered";
  const canUpdate = r.status !== "shipped" && r.status !== "delivered" && r.status !== "returned";
  /* The two actions live in Details; public/assets/sante/js/member-sales.js opens their pop-ups and loads the buyer's contact and delivery address into the list when Details opens. */
  const acts = canAdd || canUpdate ? html`<div class="mp-event-bot mp-acts">${canAdd ? html`<button type="button" class="mp-rcpt" id="ad-open-${r.id}" data-sl-add>Add shipping details</button>` : ""}${canUpdate ? html`<button type="button" class="mp-rcpt" id="ct-open-${r.id}" data-sl-update aria-label="Update the member's email or mobile number">Update</button>` : ""}</div>` : "";
  return event(c, undefined, {
    pill, paid: verified, receipt: false, body,
    mid: html` &middot; ${r.member_name}${verified ? (r.needs_attention ? html` &middot; Registration pending` : html` &middot; <span class="mp-joined">Membership registered</span>`) : ""}`,
    attrs: safe(` data-sl-id="${escapeHtml(r.id)}" data-sl-number="${escapeHtml(r.number)}" data-sl-state="${escapeHtml(r.state_version ?? "")}" data-sl-status="${escapeHtml(r.status)}"`),
    rows: html`<div><dt>Buyer</dt><dd>${r.member_name || "Not given"}</dd></div>${known ? html`<div><dt>Package</dt><dd>${known[1]}</dd></div>` : ""}`,
    after: html`<p class="mp-note" data-sl-load hidden>Loading the buyer's contact and delivery address&hellip;</p><noscript><p class="mp-note">Turn on JavaScript to see the buyer's contact and delivery address.</p></noscript>${acts}`,
  });
}

export type PurchasesArgs = { cards: OrderCard[] | null; name: string; tier: MembershipType; store: string; noPurchaseLine: string; sales?: ShopOrderRow[]; xmas?: ShopOrderRow[]; yearend?: ShopOrderRow[]; january?: ShopOrderRow[]; shop?: ShopOrderRow[];
  /** Each sale, Christmas sale and Affiliate Shop order's own read (lines, dates, courier, delivery address, invoice), by order id: an order with none draws its card from the row, with no dates. */
  shopDetails?: Record<string, ShopOrderDetail>;
  /** The orders placed through the member's referral link (ORDERS-MENU): cards of the same timeline, never in the card's Purchases or Total Payment. */
  link?: LinkOrder[];
  /** The account's join date (member/account/ member_since, ISO) and the member's username (referral_username): the card's Member since and, for an affiliate, "Affiliate · username". */
  since?: string; username?: string;
  /** A legacy affiliate (ORDERS-MENU, z8uq9mwhfr): the same page with the membership card ("Affiliate"), their Affiliate Shop orders in the timeline, and no pack receipts. */
  affiliate?: boolean;
  /** The registration details form (ClickUp z8uq9mt5z9), drawn inside the purchase card of this order, whose fold then starts open. */
  registration?: { order_number: string; form: Markup | null; label: string; line: string; registered: boolean } };
type Entry = { at: number; iso: string; view: Markup };

/** The one JSON block the receipt modal reads (contract with pack-receipt.ts): per order number, only fields this page already has. */
function receiptsData(paid: OrderCard[], a: PurchasesArgs): Markup {
  const data: Record<string, unknown> = {};
  /* The member's paid sale, Christmas sale and Affiliate Shop orders (MYPURCHASES-ORDER-CARDS): the same receipt, drawn from the row and its own read; no read means a receipt with the total only. */
  for (const [rows, k] of [[a.sales ?? [], SALE_KIND], [a.xmas ?? [], XMAS_KIND], [a.yearend ?? [], YEAR_END_KIND], [a.january ?? [], JANUARY_KIND], [a.shop ?? [], SHOP_KIND]] as const) {
    for (const r of rows.filter(saleIsPaid)) {
      const d = a.shopDetails?.[r.id] ?? null;
      const free = k.sale || r.shipping_charged_centavos === 0;
      data[r.order_number] = {
        number: r.order_number, placed_at: r.created_at, store: a.store, received_from: d?.receiver_name || a.name,
        status: "Paid", payment_status: "verified", method: `Xendit (${SHOP_PAYMENT.label})`,
        items: (d?.lines ?? []).map((l) => (isGift(l)
          ? { name: giftName(l.name), qty: l.quantity, unit_price: "0.00", line_total: "0.00" }
          : { name: l.name, qty: l.quantity, unit_price: pesoText(l.quantity ? Math.round(l.line_charged_centavos / l.quantity) : l.line_charged_centavos), line_total: pesoText(l.line_charged_centavos) })),
        subtotal: pesoText(r.subtotal_centavos), shipping: free ? "FREE" : pesoText(r.shipping_charged_centavos), discount: null, total: pesoText(r.total_centavos),
        ship_to: { name: d?.receiver_name ?? "", phone: d?.receiver_mobile ?? "", address: d?.delivery_address ?? "" }, courier: d?.courier || null, tracking: d?.tracking_no || null,
      };
    }
  }
  for (const c of paid) {
    const one = c.item_lines.length === 1 && c.item_lines[0]!.qty === 1;
    data[c.order_number] = {
      number: c.order_number, placed_at: c.created_at, paid_at: stepDate(c, "Payment Verified") || null, store: a.store, received_from: c.receiver_name || a.name,
      status: c.chip_label, payment_status: c.payment_status, payment_label: c.payment_label, method: c.payment_label,
      items: c.item_lines.map((l) => ({ name: l.name, qty: l.qty, unit_price: one ? c.total : null, line_total: one ? c.total : null })),
      subtotal: c.total, shipping: c.shipping_label, discount: null, total: c.total,
      ship_to: { name: c.receiver_name, phone: c.receiver_mobile, address: c.address }, courier: c.courier || null, tracking: c.tracking || null,
    };
  }
  const json = JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return html`<script type="application/json" id="mp-receipts">${safe(json)}</script>`;
}

/** The page body under the hero: the membership card on the left, the purchase timeline (by year) on the right, and one receipt dialog per paid purchase. */
export function purchasesTimeline(a: PurchasesArgs): Markup {
  if (a.cards === null) {
    return html`<section class="mp-empty" data-mh-list="error" role="alert">${PURCHASES_LIST_ERROR} <a class="mp-link" href="${PURCHASES_PATH}">Try again</a> or <a class="mp-link" href="${HELP_PATH}#order">get help</a>.</section>`;
  }
  const sorted = [...a.cards].sort((x, y) => (Date.parse(y.created_at) || 0) - (Date.parse(x.created_at) || 0));
  const sales = a.sales ?? [];
  const xmas = a.xmas ?? [];
  const yearend = a.yearend ?? [];
  const january = a.january ?? [];
  const shop = a.shop ?? [];
  const link = a.link ?? [];
  const paid = sorted.filter(isPaid);
  const paidSales = [...sales, ...xmas, ...yearend, ...january, ...shop].filter(saleIsPaid);
  /* ORDERS-MENU-CARD-TOTALS (Coach Ed, 2026-12-20): the card matches the timeline beside it. Purchases = the cards in the timeline; Total Payment = the paid ones (own verified, sale/xmas/shop verified, link ready/shipped/delivered/returned). */
  const paidLink = link.filter((r) => r.status === "ready" || r.status === "shipped" || r.status === "delivered" || r.status === "returned");
  const total = paid.reduce((n, c) => n + centavos(c.total), 0) + paidSales.reduce((n, r) => n + r.total_centavos, 0) + paidLink.reduce((n, r) => n + r.total, 0);
  const since = [...paid].reverse()[0];
  const reg = sorted.find((c) => c.membership?.registered && c.membership.sante_member_id)?.membership;
  const entries: Entry[] = [
    ...sorted.map((c) => ({ at: Date.parse(c.created_at) || 0, iso: c.created_at, view: event(c, a.registration && a.registration.order_number === c.order_number ? a.registration : undefined) })),
    ...sales.map((r) => ({ at: Date.parse(r.created_at) || 0, iso: r.created_at, view: personalEvent(r, SALE_KIND, a.shopDetails?.[r.id] ?? null) })),
    ...xmas.map((r) => ({ at: Date.parse(r.created_at) || 0, iso: r.created_at, view: personalEvent(r, XMAS_KIND, a.shopDetails?.[r.id] ?? null) })),
    ...january.map((r) => ({ at: Date.parse(r.created_at) || 0, iso: r.created_at, view: personalEvent(r, JANUARY_KIND, a.shopDetails?.[r.id] ?? null) })),
    ...yearend.map((r) => ({ at: Date.parse(r.created_at) || 0, iso: r.created_at, view: personalEvent(r, YEAR_END_KIND, a.shopDetails?.[r.id] ?? null) })),
    ...shop.map((r) => ({ at: Date.parse(r.created_at) || 0, iso: r.created_at, view: personalEvent(r, SHOP_KIND, a.shopDetails?.[r.id] ?? null) })),
    ...link.map((r) => ({ at: Date.parse(r.placed_at) || 0, iso: r.placed_at, view: linkEvent(r) })),
  ].sort((x, y) => y.at - x.at); // stable: the pack orders stay ahead of a sale order of the same instant
  const card = html`<aside class="mp-card" aria-label="Membership card">
    <div class="mp-card-kicker">${a.store}</div>
    <div class="mp-card-name">${a.name}</div>
    <div class="mp-card-tier">${a.affiliate ? "Affiliate" : a.tier === "distributor" ? "Distributor" : "Member"}${reg ? html` &middot; ${reg.sante_member_id}` : a.affiliate && a.username ? html` &middot; ${a.username}` : ""}</div>
    <div class="mp-card-row"><span>Member since</span><b>${a.since && shortDate(a.since) ? shortDate(a.since) : since ? shortDate(since.created_at) : "-"}</b></div>
    <div class="mp-card-row"><span>Total Payment</span><b>&#8369;${pesoText(total)}</b></div>
    <div class="mp-card-row"><span>Purchases</span><b>${sorted.length + sales.length + xmas.length + yearend.length + january.length + shop.length + link.length}</b></div>
  </aside>`;
  let last = "";
  const rows = entries.map((e) => {
    const y = yearOf(e.iso);
    const head = y !== last ? html`<div class="mp-year">${y}</div>` : "";
    last = y;
    return html`${head}${e.view}`;
  });
  return html`<div class="mp-page" id="pp-dash-orders" data-mh-list="orders">
  <div class="mp-grid">
    ${card}
    <section class="mp-timeline" id="${TIMELINE_ANCHOR}" aria-label="Purchase timeline">${entries.length ? rows : html`<div class="mp-empty">${a.cards.length === 0 ? a.noPurchaseLine : NO_PURCHASES_LINE}</div>`}</section>
  </div>
  ${receiptsData(sorted.filter(isPaid), a)}
  ${safe(receiptModal())}
</div>`;
}
