/* The Affiliate Shop in the Santé dashboard (ruling LEGACY-AFFILIATES-AND-AFFILIATE-SHOP part B): the one-page Order Builder for a legacy TWC affiliate, ported from TWCinc
   app/commerce/templates/commerce/order_builder.html (+ _product_cards.html, _cart_items.html) and static/dashboard/subscriber/js/commerce.js, and its order history
   (home.html). Santé only, so no merchant tabs; no "Earn" badge; the price is what the server returns (the SRP, or an affiliate price with the SRP struck through).
   The page holds product cards, the cart panel (the server's quote), the recipient, the payment and a confirm modal; public/assets/sante/js/shop-order.js drives it
   through the same-origin proxy /dashboard/shop/api/. The server reprices everything: no total here is the client's. Plain markup, no inline script. */
import { html, type Markup } from "../../lib/html.ts";
import { PROOF_MAX_BYTES } from "../../lib/pack-api.ts";
import { drawableMethods } from "../../lib/shop-payment.ts";
import type { ShopAccount, ShopOrderDetail, ShopOrderRow, ShopPayment, ShopProduct } from "../../lib/shop-types.ts";
import { ZIP_PATH, addressPicker, pickerData } from "./address-picker.ts";
import { pesos } from "./pack-page.ts";

export const SHOP_PATH = "/dashboard/shop/";
export const SHOP_ORDERS_PATH = "/dashboard/shop/orders/";
export const SHOP_API = "/dashboard/shop/api";
export const SHOP_STYLES = ["css/pack-picker.css", "css/pack-select.css", "css/pack-forms.css", "css/shop.css"];
/** The shim first (the house combo, the toast), then the address picker, the dropdown and date components, the page last. */
export const SHOP_SCRIPTS = ["js/owner-dash.js", "js/pack-address.js", "js/pack-select.js", "js/shop-order.js"];
export const ORDERS_STYLES = ["css/shop.css"];

export const MAX_QTY = 99;
export const EMPTY_CART = "Your cart is empty. Add a product to start your order.";

/** The price line of a card or a line: the server's unit price, with the SRP small, muted and struck through when the unit price is lower. */
export function priceMarkup(unit: number, srp: number | undefined): Markup {
  return srp !== undefined && unit < srp
    ? html`<span class="sh-now">${pesos(unit)}</span> <s class="sh-srp" aria-label="SRP ${pesos(srp)}">${pesos(srp)}</s>`
    : html`<span class="sh-now">${pesos(unit)}</span>`;
}

function image(p: ShopProduct): Markup {
  return p.image_url
    ? html`<img src="${p.image_url}" alt="" loading="lazy" width="160" height="160">`
    : html`<span class="sh-noimg" aria-hidden="true">${[...p.name][0] ?? ""}</span>`;
}

export function productCard(p: ShopProduct): Markup {
  const sub = [p.variant_label, p.packaging].filter(Boolean).join(" \u00B7 ");
  return html`<article class="sh-card${p.shipping_ready ? "" : " is-off"}" data-sh-card data-product-id="${p.id}" data-unit="${pesos(p.price_centavos)}" data-srp="${p.price_centavos < p.srp_centavos ? pesos(p.srp_centavos) : ""}">
  <div class="sh-img">${image(p)}</div>
  <h3 class="sh-name">${p.name}</h3>
  ${sub ? html`<p class="sh-code">${sub}</p>` : p.code ? html`<p class="sh-code">${p.code}</p>` : ""}
  ${p.shipping_ready ? html`<p class="sh-price" data-sh-price>${priceMarkup(p.price_centavos, p.srp_centavos)}</p>
  <div class="sh-qty" role="group" aria-label="Quantity of ${p.name}">
    <button type="button" class="sh-step" data-sh-minus aria-label="Remove one ${p.name}" disabled>&minus;</button>
    <output class="sh-n" data-sh-qty aria-live="polite">0</output>
    <button type="button" class="sh-step" data-sh-plus aria-label="Add one ${p.name}">+</button>
  </div>` : html`<p class="sh-price sh-muted">Not available right now</p>`}
</article>`;
}

function field(id: string, label: string, name: string, extra: Markup = html``, hint = ""): Markup {
  return html`<div class="fld"><label for="${id}">${label} *</label><input class="inp" id="${id}" name="${name}" ${extra}>${hint ? html`<p class="hint">${hint}</p>` : ""}<p class="err" data-sh-err="${name}" hidden></p></div>`;
}

function transferSheet(accounts: ShopAccount[]): Markup {
  const many = accounts.length > 1;
  return html`<div class="sh-transfer" id="sh-transfer" data-sh-method="transfer">
  ${accounts.map((a) => html`<div class="sh-acct"><p class="sh-acct-t">Send your payment to</p><dl><dt>${a.kind === "ewallet" ? "E-wallet" : "Bank"}</dt><dd>${a.provider_name}</dd><dt>Account name</dt><dd>${a.account_name}</dd><dt>Account number</dt><dd>${a.account_number}</dd></dl></div>`)}
  <p class="sh-pay-head">Your payment details</p>
  <div class="sh-grid2">
    ${many ? html`<div class="fld sh-span2"><label for="sh-account">Account You Paid To *</label>
      <select id="sh-account" name="account_id" data-pk-select data-placeholder="Choose an account"><option value="">Choose an account</option>${accounts.map((a) => html`<option value="${a.id}">${a.provider_name} \u00B7 ${a.account_name}</option>`)}</select>
      <p class="err" data-sh-err="account_id" hidden></p></div>` : accounts.map((a) => html`<input type="hidden" id="sh-account" name="account_id" value="${a.id}">`)}
    ${field("sh-reference", "Reference Number", "reference_number", html`maxlength="64" autocomplete="off"`)}
    <div class="fld"><label for="sh-amount">Amount *</label><input class="inp" id="sh-amount" name="amount_sent" inputmode="decimal" readonly aria-describedby="sh-amount-hint"><p class="hint" id="sh-amount-hint">The total of your order.</p><p class="err" data-sh-err="amount_sent" hidden></p></div>
    <div class="fld sh-span2"><label for="sh-proof">Upload the Payment Receipt *</label>
      <input class="inp sh-file" id="sh-proof" type="file" name="proof" accept="image/jpeg,image/png,image/webp,application/pdf">
      <p class="hint">A screenshot or receipt. JPEG, PNG, WebP or PDF, up to ${PROOF_MAX_BYTES / (1024 * 1024)} MB.</p><p class="err" data-sh-err="proof" hidden></p></div>
  </div>
</div>`;
}

export type ShopPageInput = { products: ShopProduct[]; payment: ShopPayment | null; idempotency_key: string; name: string; mobile: string; email: string };

export function shopContent(i: ShopPageInput): Markup {
  const methods = drawableMethods(i.payment);
  const accounts = i.payment?.accounts ?? [];
  return html`<div class="sh" id="pp-dash-shop" data-owner-api="${SHOP_API}" data-idem="${i.idempotency_key}" data-max-qty="${String(MAX_QTY)}" data-proof-max="${String(PROOF_MAX_BYTES)}" data-orders="${SHOP_ORDERS_PATH}" ${pickerData(ZIP_PATH)}>
<header class="sh-head"><p class="sh-eyebrow">Shop</p><h1 id="sh-h" tabindex="-1">Order Santé products</h1><p class="sh-sub">Choose your products, tell us where to send them and pay by transfer. All on this page.</p></header>
<noscript><p class="sh-note">The Shop needs JavaScript. Please turn it on to use this page.</p></noscript>
<div id="sh-live" class="sh-sr" aria-live="polite"></div>
<div id="sh-form" class="sh-layout">
  <section class="sh-products" aria-labelledby="sh-products-h">
    <h2 id="sh-products-h">1. Choose products</h2>
    ${i.products.length ? html`<div class="sh-cards" id="sh-cards">${i.products.map(productCard)}</div>` : html`<p class="sh-note">No products are open for ordering right now. Please check again soon.</p>`}
  </section>
  <aside class="sh-cart" aria-labelledby="sh-cart-h">
    <h2 id="sh-cart-h">Your order</h2>
    <ul class="sh-lines" id="sh-lines"><li class="sh-empty">${EMPTY_CART}</li></ul>
    <dl class="sh-totals" id="sh-totals">
      <div><dt>Subtotal</dt><dd id="sh-subtotal">&mdash;</dd></div>
      <div><dt id="sh-ship-label">Shipping</dt><dd id="sh-shipping">&mdash;</dd></div>
      <div class="sh-grand"><dt>Total</dt><dd id="sh-total">&mdash;</dd></div>
    </dl>
    <p class="sh-hint" id="sh-ship-hint" hidden>Shipping is an estimate until you choose your delivery address.</p>
    <p class="err" id="sh-cart-err" role="alert" hidden></p>
  </aside>
  <section class="sh-recipient" aria-labelledby="sh-rcp-h">
    <h2 id="sh-rcp-h">2. Who receives it</h2>
    <div class="sh-grid2">
      ${field("sh-name", "Recipient name", "receiver_name", html`maxlength="120" autocomplete="name" value="${i.name}"`)}
      ${field("sh-mobile", "Mobile number", "receiver_mobile", html`maxlength="20" inputmode="tel" autocomplete="tel" placeholder="09XXXXXXXXX" value="${i.mobile}"`)}
      <div class="fld sh-span2"><label for="sh-email">Email for order updates</label><input class="inp" id="sh-email" name="contact_email" type="email" maxlength="254" autocomplete="email" value="${i.email}"><p class="hint">We email you when your payment is confirmed and when your order ships.</p><p class="err" data-sh-err="contact_email" hidden></p></div>
    </div>
    <div class="sh-addr" id="sh-addr">
      ${addressPicker({ style: "ob", zipName: "zip", ids: { province: "sh-province", city: "sh-city", barangay: "sh-barangay", zip: "sh-zip" }, values: { province: "", city: "", barangay: "", zip: "" }, errors: {} })}
      ${field("sh-line", "Street name, Building, House no.", "line", html`maxlength="200" autocomplete="address-line1"`)}
      ${field("sh-landmark", "Landmark", "landmark", html`maxlength="200"`)}
    </div>
  </section>
  <section class="sh-payment" aria-labelledby="sh-pay-h">
    <h2 id="sh-pay-h">3. Payment</h2>
    ${methods.length ? methods.map((m) => html`<p class="sh-method"><strong>${m.label}</strong></p>`) : html`<p class="sh-note">Payment is not available right now.</p>`}
    ${methods.some((m) => m.kind === "transfer") && accounts.length ? transferSheet(accounts) : ""}
    <p class="err" id="sh-form-err" role="alert" hidden></p>
    <button type="button" class="btn sh-place" id="sh-review" disabled>Review and place order</button>
  </section>
</div>
<div class="sh-modal" id="sh-confirm" role="dialog" aria-modal="true" aria-labelledby="sh-confirm-h" hidden>
  <div class="sh-modal-bg" data-sh-close></div>
  <div class="sh-modal-card">
    <h2 id="sh-confirm-h">Confirm your order</h2>
    <ul class="sh-lines" id="sh-confirm-lines"></ul>
    <dl class="sh-totals"><div><dt>Subtotal</dt><dd id="sh-c-subtotal"></dd></div><div><dt>Shipping</dt><dd id="sh-c-shipping"></dd></div><div class="sh-grand"><dt>Total</dt><dd id="sh-c-total"></dd></div></dl>
    <p class="sh-c-who" id="sh-c-who"></p>
    <p class="sh-hint">After you place it, the store checks your payment and then ships your order.</p>
    <p class="err" id="sh-c-err" role="alert" hidden></p>
    <div class="sh-actions"><button type="button" class="btn ghost sm" data-sh-close>Back</button><button type="button" class="btn sm" id="sh-confirm-go">Place order</button></div>
  </div>
</div>
<section class="sh-placed" id="sh-placed" hidden aria-labelledby="sh-placed-h">
  <h2 id="sh-placed-h" tabindex="-1">Thank you. Your order is placed.</h2>
  <p>Order <strong id="sh-placed-no"></strong> &middot; <span id="sh-placed-total"></span></p>
  <p>The store will check your payment, then ship your order. You can follow it under My orders.</p>
  <p><a class="btn sm sh-link" id="sh-placed-link" href="${SHOP_ORDERS_PATH}">View my orders</a></p>
</section>
</div>`;
}

/* ---- My orders ---- */

const PAYMENT: Record<string, string> = { pending_review: "Payment under review", verified: "Paid", cancelled: "Cancelled" };
const SHIPMENT: Record<string, string> = { placed: "Waiting for payment check", confirmed: "Preparing to ship", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled" };
const words = (s: string): string => (s ? s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : "");
export const paymentLabel = (s: string): string => PAYMENT[s] ?? words(s);
export const shipmentLabel = (s: string): string => SHIPMENT[s] ?? words(s);

/** "12 Dec 2026, 3:04 PM" in Manila time; "" for anything that is not a date. */
export function manilaWhen(iso: string): string {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day} ${String(p.month).replace(/\.$/, "")} ${p.year}, ${p.hour}:${p.minute} ${String(p.dayPeriod).toUpperCase().replace(/\./g, "")}`;
}

/** A calendar day "2026-12-07" as "7 Dec 2026", with no time-zone shift. */
export function dayOf(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${Number(m[3])} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m[2]) - 1]} ${m[1]}` : "";
}

const chip = (kind: string, text: string): Markup => html`<span class="sh-chip sh-chip-${kind}">${text}</span>`;
const payTone = (s: string): string => (s === "verified" ? "ok" : s === "cancelled" ? "bad" : "warn");
const shipTone = (s: string): string => (s === "delivered" ? "ok" : s === "cancelled" ? "bad" : s === "shipped" ? "info" : "warn");

export function ordersContent(rows: ShopOrderRow[], placed = ""): Markup {
  return html`<div class="sh" id="pp-dash-shop-orders">
<header class="sh-head"><p class="sh-eyebrow">Shop</p><h1>My orders</h1><p class="sh-sub">Your Shop orders and where they are.</p>
<p><a class="btn sm sh-link" href="${SHOP_PATH}">Order more</a></p></header>
${placed ? html`<p class="sh-note sh-ok" role="status">Order ${placed} is placed. The store will check your payment next.</p>` : ""}
${rows.length ? html`<div class="sh-table" role="table" aria-label="My orders">
  <div class="sh-tr sh-th" role="row"><span role="columnheader">Order</span><span role="columnheader">Placed</span><span role="columnheader">Payment</span><span role="columnheader">Shipment</span><span role="columnheader" class="sh-r">Total</span></div>
  ${rows.map((r) => html`<a class="sh-tr" role="row" href="${SHOP_ORDERS_PATH}${r.id}/"><span role="cell" data-l="Order"><strong>${r.order_number}</strong></span><span role="cell" data-l="Placed">${manilaWhen(r.created_at)}</span><span role="cell" data-l="Payment">${chip(payTone(r.payment_status), paymentLabel(r.payment_status))}</span><span role="cell" data-l="Shipment">${chip(shipTone(r.status), shipmentLabel(r.status))}</span><span role="cell" class="sh-r" data-l="Total">${pesos(r.total_centavos)}</span></a>`)}
</div>` : html`<div class="sh-empty-box"><p>You have not placed a Shop order yet.</p><p><a class="btn sm sh-link" href="${SHOP_PATH}">Start an order</a></p></div>`}
</div>`;
}

export function orderContent(o: ShopOrderDetail): Markup {
  return html`<div class="sh" id="pp-dash-shop-order">
<header class="sh-head"><p class="sh-eyebrow"><a href="${SHOP_ORDERS_PATH}">&larr; My orders</a></p><h1>Order ${o.order_number}</h1>
<p class="sh-sub">Placed ${manilaWhen(o.created_at)}</p>
<p>${chip(payTone(o.payment_status), paymentLabel(o.payment_status))} ${chip(shipTone(o.status), shipmentLabel(o.status))}</p></header>
<div class="sh-detail">
  <section class="sh-box"><h2>Items</h2>
    <ul class="sh-lines">${o.lines.map((l) => html`<li class="sh-line"><span class="sh-line-n">${l.name}<small> &times; ${String(l.quantity)}</small></span><span class="sh-line-p">${l.line_charged_centavos < l.line_srp_total_centavos ? html`<s class="sh-srp" aria-label="SRP ${pesos(l.line_srp_total_centavos)}">${pesos(l.line_srp_total_centavos)}</s>` : ""}</span><span class="sh-line-t">${pesos(l.line_charged_centavos)}</span></li>`)}</ul>
    <dl class="sh-totals"><div><dt>Subtotal</dt><dd>${pesos(o.subtotal_centavos)}</dd></div><div><dt>Shipping</dt><dd>${pesos(o.shipping_charged_centavos)}</dd></div><div class="sh-grand"><dt>Total</dt><dd>${pesos(o.total_centavos)}</dd></div></dl>
  </section>
  <section class="sh-box"><h2>Delivery</h2>
    <dl class="sh-facts">
      ${o.receiver_name ? html`<dt>Recipient</dt><dd>${o.receiver_name}${o.receiver_mobile ? html`, ${o.receiver_mobile}` : ""}</dd>` : ""}
      ${o.delivery_address ? html`<dt>Address</dt><dd>${o.delivery_address}</dd>` : ""}
      <dt>Courier</dt><dd>${o.courier || html`<span class="sh-muted">Not assigned yet</span>`}</dd>
      <dt>Tracking number</dt><dd>${o.tracking_no || html`<span class="sh-muted">Not available yet</span>`}</dd>
      ${o.shipped_on ? html`<dt>Shipped</dt><dd>${dayOf(o.shipped_on)}</dd>` : ""}
      ${o.delivered_on ? html`<dt>Delivered</dt><dd>${dayOf(o.delivered_on)}</dd>` : ""}
      ${o.cancel_note ? html`<dt>Note</dt><dd>${o.cancel_note}</dd>` : ""}
    </dl>
  </section>
</div>
</div>`;
}
