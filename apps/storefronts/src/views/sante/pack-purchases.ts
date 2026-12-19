/* My Purchases (/dashboard/purchases/), the Santé member dashboard (ClickUp z8uq9mpxgr; SANTE-MY-PURCHASES-TWC-UI, Coach Ed 2026-12-04).
   Adapted from TWCinc (read only, never imported), layout, design and interactions:
     /Users/edgeronilla/Dev/twcinc/app/dashboard/templates/dashboard/purchases/home.html          (membership card + purchase timeline by year)
     /Users/edgeronilla/Dev/twcinc/app/dashboard/templates/dashboard/purchases/_receipt_card.html  (acknowledgment receipt card)
     /Users/edgeronilla/Dev/twcinc/app/dashboard/templates/dashboard/purchases/_receipt_fragment.html, receipt.html (receipt in a modal)
     /Users/edgeronilla/Dev/twcinc/app/static/dashboard/subscriber/css/purchases.css, js/purchases.js
   Dropped: every TWC ordering, balance top-up and reapply action (no ordering in our dashboard). The data is the member/orders card
   list the page already read; the receipt is drawn from the same card, so there is no new route and no new field. */
import { escapeHtml, html, safe, type Markup } from "../../lib/html.ts";
import { trackingText } from "../../lib/tracking-link.ts";
import type { OrderCard, OrderStep } from "../../lib/pack-api.ts";
import type { MembershipType } from "../../lib/django.ts";
import { PURCHASES_LIST_ERROR } from "./member-pages.ts";
import { HELP_PATH, PURCHASES_PATH } from "./member.ts";
import { REGISTERED_LINE, shortDate } from "./pack-orders.ts";
import { receiptModal } from "./pack-receipt.ts";
import type { ShopOrderDetail, ShopOrderRow } from "../../lib/shop-types.ts";
import type { LinkOrder } from "../../lib/link-orders.ts";
import { shipmentLabel } from "./shop.ts";

/* SALE-1212-MY-PURCHASES (Coach Ed, 2026-12-09): "all personal purchases must be recored in My Purchases Page". The member's own 12.12 sale orders
   (backend sale-1212/orders/ rows) are cards in the same timeline, linked to their own order page; no receipt for them. */
const SALE_ORDERS_PATH = "/dashboard/sale-1212/orders/";
/* The member's own Affiliate Shop orders (backend shop/orders/, same row shape) are cards too, linked to /dashboard/shop/orders/<id>/ (manager addition, same ruling, 2026-12-09). */
const SHOP_ORDERS_PATH = "/dashboard/shop/orders/";
/* The Christmas Wellness Gift Sale's orders (ClickUp z8uq9mu87d) are the same cards, linked to /dashboard/sale-xmas/orders/<id>/; the card says the gifts are included (the gift lines themselves are on the order page). */
const XMAS_ORDERS_PATH = "/dashboard/sale-xmas/orders/";
type PersonalKind = { headline: string; label: string; path: string; expired: string; note?: string };
const SALE_KIND: PersonalKind = { headline: "12.12 Mega Sale order", label: "12.12 Mega Sale", path: SALE_ORDERS_PATH, expired: "The payment page expired before payment was made. Place a new order from the 12.12 Mega Sale." };
const XMAS_KIND: PersonalKind = { headline: "Christmas Wellness Gift Sale order", label: "Christmas Wellness Gift Sale", path: XMAS_ORDERS_PATH, expired: "The payment page expired before payment was made. Place a new order from the Christmas Wellness Gift Sale.", note: "Includes your FREE gifts." };
const SHOP_KIND: PersonalKind = { headline: "Affiliate Shop order", label: "Affiliate Shop", path: SHOP_ORDERS_PATH, expired: "The payment page expired before payment was made. Place a new order in the Affiliate Shop." };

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

/** What differs for an order that is not the member's own Membership Pack order (an order from their link, an Affiliate Shop order): the one card, the same renderer. */
type EventOpts = {
  pill?: Pill; paid?: boolean;
  /** False where the receipt dialog cannot show the order (only the member's own paid pack orders have one). */
  receipt?: boolean;
  /** Replaces the status note under the second line. */
  body?: Markup;
  /** After the payment method in the second line, for example the buyer. */
  mid?: Markup;
  /** Attributes (already escaped) on the card. */
  attrs?: Markup;
  /** Extra rows of the Details list. */
  rows?: Markup;
  /** Inside Details, after the list (the actions). */
  after?: Markup;
};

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
    ${paid && o.receipt !== false ? html`<button type="button" class="mp-rcpt" data-mp-receipt="${c.order_number}">View receipt</button>` : ""}
  </div>`;
  const body = o.body !== undefined ? o.body : c.payment_status === "rejected"
    ? html`<div class="mp-reject"><div class="mp-reject-head">Not approved</div><p class="mp-reject-note">${c.problem_line} Send a new proof of payment, or contact the store with this order number.</p></div>`
    : c.problem ? html`<p class="mp-note">${c.problem_line}</p>`
    : c.under_review ? html`<p class="mp-note">We received your payment. The store is checking it, and your order starts processing once it is verified.</p>`
    : c.awaiting_payment ? html`<p class="mp-note">This purchase will start processing once payment is completed.</p>`
    : "";
  const steps = paid && c.steps.length ? html`<ol class="mp-steps">${c.steps.map((s) => html`<li class="mp-step is-${s.state}"><span class="mp-step-dot">${s.state === "done" ? safe("&#10003;") : s.num}</span><span class="mp-step-lbl">${s.label}</span>${s.date && shortDate(s.date, false) ? html`<span class="mp-step-date">${shortDate(s.date, false)}</span>` : ""}</li>`)}</ol>` : "";
  const detail = html`<details class="mp-fold"${regForm ? html` open` : ""}>
    <summary class="mp-fold-sum">Details</summary>
    <dl class="mp-dl">
      <div><dt>Item</dt><dd>${c.item_lines.length ? c.item_lines.map((l) => html`<span class="mp-dd">&times;${l.qty} ${l.name}</span>`) : c.headline}</dd></div>
      ${o.rows ?? ""}
      ${c.shipping_label ? html`<div><dt>Shipping fee</dt><dd>${c.shipping_label}</dd></div>` : ""}
      ${c.courier || c.tracking ? html`<div><dt>Waybill</dt><dd>${c.courier}${c.courier && c.tracking ? " · " : ""}${trackingText(c.courier, c.tracking)}</dd></div>` : ""}
      ${c.address ? html`<div><dt>Deliver to</dt><dd>${c.receiver_name}${c.receiver_mobile ? html` &middot; ${c.receiver_mobile}` : ""}<br>${c.address}</dd></div>` : ""}
      ${m ? html`<div><dt>Membership</dt><dd><b>${!m.registered && reg ? reg.label || m.label : m.label}</b><br>${m.registered ? REGISTERED_LINE : reg && reg.line ? reg.line : m.line}${m.registered && m.sante_member_id ? html`<br>Member / Reference ID ${m.sante_member_id}` : ""}</dd></div>` : ""}
    </dl>
    ${regForm ?? ""}${o.after ?? ""}
  </details>`;
  return html`<article class="mp-event${cls}" id="order-${c.order_number}"${o.attrs ?? ""}>
  <div class="mp-event-top">
    <b>${c.headline}</b>
    <span class="mp-pill mp-pill-${p.cls}">${p.label}</span>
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

function personalEvent(r: ShopOrderRow, k: PersonalKind): Markup {
  const p = salePillOf(r);
  const paid = saleIsPaid(r);
  const note = r.payment_state === "awaiting_payment" ? html`<p class="mp-note">This purchase will start processing once payment is completed.</p>`
    : r.payment_state === "expired" ? html`<p class="mp-note">${k.expired}</p>` : "";
  return html`<article class="mp-event" id="order-${r.order_number}">
  <div class="mp-event-top">
    <b>${k.headline}</b>
    <span class="mp-pill mp-pill-${p.cls}">${p.label}</span>
    <span class="mp-event-date">${shortDate(r.created_at)}</span>
  </div>
  <div class="mp-event-mid">${r.order_number} &middot; ${k.label}</div>
  ${k.note ? html`<p class="mp-gift">${k.note}</p>` : ""}
  ${note}
  <div class="mp-event-bot">
    <span class="mp-amt">&#8369;${pesoText(r.total_centavos)}</span>
    ${paid ? html`<span class="mp-detail">${shipmentLabel(r.status)}</span>` : ""}
    <span class="mp-flex"></span>
    <a class="mp-rcpt" href="${k.path}${r.id}/">View order</a>
  </div>
</article>`;
}


/* ORDERS-MENU-MYPURCHASES-LAYOUT (Coach Ed, 2026-12-20: "follow this for member and affiliate"): an order from the member's link and an Affiliate Shop order are cards of the same timeline, drawn by event() above: each row of
   the backend is mapped to the OrderCard that event() takes. The steps come from the dates the backend sends and from the status; a step with no date shows no date. */
const MANILA_STEPS = ["Order Placed", "Payment Verified", "Shipped", "Delivered"];
function trackerSteps(placed: string, done: [boolean, boolean, boolean], dates: [string, string, string]): OrderStep[] {
  const flags = [true, ...done];
  const firstOpen = flags.indexOf(false);
  return MANILA_STEPS.map((label, i) => ({ state: flags[i] ? "done" : i === firstOpen ? "current" : "todo", num: i + 1, label, date: i === 0 ? placed : flags[i] ? dates[i - 1] : "" }));
}
const blankCard = (): OrderCard => ({
  order_number: "", created_at: "", total: "0.00", payment_status: "", payment_label: "", headline: "", chip_class: "", chip_label: "", problem: false, problem_line: "", note: "", awaiting_payment: false, under_review: false, steps: [],
  courier: "", tracking: "", shipping_label: "", item_count: 1, item_lines: [], address: "", receiver_name: "", receiver_mobile: "", membership: null,
});

const LINK_ITEM: Record<string, [string, string]> = {
  regular: ["Santé Membership Package, Regular", "Regular · ₱1,488"],
  sale_a: ["Santé Membership Package, Upgrade Sale Package A", "₱1,388 offer · Package A"],
  sale_b: ["Santé Membership Package, Upgrade Sale Package B", "₱1,688 offer · Package B"],
};
const LINK_NOTE_NO_ADDRESS = "This order has no shipping details yet. Open Details to add them.";
/** The order from a member's link as a card of the timeline: only a paid order (ready, shipped, delivered) has the tracker. */
function linkEvent(r: LinkOrder): Markup {
  const known = Object.prototype.hasOwnProperty.call(LINK_ITEM, r.package) ? LINK_ITEM[r.package]! : null;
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

/** An Affiliate Shop order as a card of the timeline. `d` is the order's own read (its dates, courier and delivery address), null when that read failed: the steps then show no date. */
function shopEvent(r: ShopOrderRow, d: ShopOrderDetail | null): Markup {
  const verified = r.payment_state === "verified";
  const delivered = r.status === "delivered" || !!d?.delivered_on;
  const shipped = delivered || r.status === "shipped" || !!d?.shipped_on;
  const lines = d?.lines ?? [];
  const qty = lines.reduce((n, l) => n + l.quantity, 0);
  const c = blankCard();
  c.order_number = r.order_number;
  c.created_at = r.created_at;
  c.total = pesoText(r.total_centavos);
  c.payment_status = verified ? "verified" : r.payment_state === "awaiting_payment" ? "awaiting_xendit" : "xendit_expired";
  c.payment_label = SHOP_KIND.label;
  c.headline = lines.length === 1 ? `${lines[0]!.name} ×${lines[0]!.quantity}` : lines.length ? `${SHOP_KIND.headline} ×${qty}` : SHOP_KIND.headline;
  c.item_lines = lines.map((l) => ({ qty: l.quantity, name: l.name }));
  c.shipping_label = r.shipping_charged_centavos > 0 ? `₱${pesoText(r.shipping_charged_centavos)}` : "Free";
  c.courier = d?.courier ?? "";
  c.tracking = d?.tracking_no ?? "";
  c.address = d?.delivery_address ?? "";
  c.receiver_name = d?.receiver_name ?? "";
  c.receiver_mobile = d?.receiver_mobile ?? "";
  c.steps = trackerSteps(r.created_at, [verified, shipped, delivered], ["", d?.shipped_on ?? "", d?.delivered_on ?? ""]);
  const body = r.payment_state === "awaiting_payment" ? html`<p class="mp-note">This purchase will start processing once payment is completed.</p>` : r.payment_state === "expired" ? html`<p class="mp-note">${SHOP_KIND.expired}</p>` : html``;
  return event(c, undefined, {
    pill: salePillOf(r), paid: verified, receipt: false, body,
    after: html`<div class="mp-event-bot"><a class="mp-rcpt" href="${SHOP_KIND.path}${r.id}/">View order</a></div>`,
  });
}

export type PurchasesArgs = { cards: OrderCard[] | null; name: string; tier: MembershipType; store: string; noPurchaseLine: string; sales?: ShopOrderRow[]; xmas?: ShopOrderRow[]; shop?: ShopOrderRow[];
  /** Each Affiliate Shop order's own read (dates, courier, delivery address), by order id: an order with none draws its steps without dates. */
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
  const shop = a.shop ?? [];
  const link = a.link ?? [];
  const paid = sorted.filter(isPaid);
  const paidSales = [...sales, ...xmas, ...shop].filter(saleIsPaid);
  /* ORDERS-MENU-CARD-TOTALS (Coach Ed, 2026-12-20): the card matches the timeline beside it. Purchases = the cards in the timeline; Total Payment = the paid ones (own verified, sale/xmas/shop verified, link ready/shipped/delivered/returned). */
  const paidLink = link.filter((r) => r.status === "ready" || r.status === "shipped" || r.status === "delivered" || r.status === "returned");
  const total = paid.reduce((n, c) => n + centavos(c.total), 0) + paidSales.reduce((n, r) => n + r.total_centavos, 0) + paidLink.reduce((n, r) => n + r.total, 0);
  const since = [...paid].reverse()[0];
  const reg = sorted.find((c) => c.membership?.registered && c.membership.sante_member_id)?.membership;
  const entries: Entry[] = [
    ...sorted.map((c) => ({ at: Date.parse(c.created_at) || 0, iso: c.created_at, view: event(c, a.registration && a.registration.order_number === c.order_number ? a.registration : undefined) })),
    ...sales.map((r) => ({ at: Date.parse(r.created_at) || 0, iso: r.created_at, view: personalEvent(r, SALE_KIND) })),
    ...xmas.map((r) => ({ at: Date.parse(r.created_at) || 0, iso: r.created_at, view: personalEvent(r, XMAS_KIND) })),
    ...shop.map((r) => ({ at: Date.parse(r.created_at) || 0, iso: r.created_at, view: shopEvent(r, a.shopDetails?.[r.id] ?? null) })),
    ...link.map((r) => ({ at: Date.parse(r.placed_at) || 0, iso: r.placed_at, view: linkEvent(r) })),
  ].sort((x, y) => y.at - x.at); // stable: the pack orders stay ahead of a sale order of the same instant
  const card = html`<aside class="mp-card" aria-label="Membership card">
    <div class="mp-card-kicker">${a.affiliate ? a.store : html`${a.store} Membership`}</div>
    <div class="mp-card-name">${a.name}</div>
    <div class="mp-card-tier">${a.affiliate ? "Affiliate" : a.tier === "distributor" ? "Distributor" : "Member"}${reg ? html` &middot; ${reg.sante_member_id}` : a.affiliate && a.username ? html` &middot; ${a.username}` : ""}</div>
    <div class="mp-card-row"><span>Member since</span><b>${a.since && shortDate(a.since) ? shortDate(a.since) : since ? shortDate(since.created_at) : "-"}</b></div>
    <div class="mp-card-row"><span>Total Payment</span><b>&#8369;${pesoText(total)}</b></div>
    <div class="mp-card-row"><span>Purchases</span><b>${sorted.length + sales.length + xmas.length + shop.length + link.length}</b></div>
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
  ${a.affiliate ? "" : receiptsData(sorted.filter(isPaid), a)}
  ${a.affiliate ? "" : safe(receiptModal())}
</div>`;
}
