/* The store owner's pages inside the Santé Dashboard (ClickUp z8uq9mpr5g, S0 of the sales menus; z8uq9mptz0, S1: Orders). The page is a frame with the
   same element ids as the dash Orders (view-pack-orders, orders-tabs, po-body, mr-root, reg-root, view-shop-orders, so-body): the screens are drawn by the
   scripts ported from the approved dash UI (apps/dash pack-orders.js, shop-orders.js, member-recovery.js, registrations.js) into public/assets/sante/js/store-*.js,
   and they reach Django only through the owner shim (owner-dash.js) and the proxy /dashboard/store/api/. No inline script. */
import { html, type Markup } from "../../lib/html.ts";
import { PARTNERSHIP_PATH, STORE_INBOX_PATH } from "./partnership.ts";
export { STORE_INBOX_PATH };

export const STORE_ORDERS_PATH = "/dashboard/store-orders/";
/** The dash tokens and shared pieces under .sms-app first, then the Orders sheet. */
export const OWNER_STYLES = ["css/pack-sms-base.css", "css/pack-store-orders.css"];
/** The load order matters: the shim first, the recovery and registrations screens before the Package screen that asks for them, the boot script last. */
export const OWNER_SCRIPTS = ["js/owner-dash.js", "js/store-recovery.js", "js/store-registrations.js", "js/store-pack-orders.js", "js/store-shop-orders.js", "js/store-boot.js"];

export function storeOrdersContent(): Markup {
  return html`<div class="sms-app so-orders" id="pp-dash-store-orders" data-owner-page="orders">
<nav class="set-tabs" id="orders-tabs" aria-label="Orders"><a href="${STORE_ORDERS_PATH}" data-tab="pack" aria-current="page">Package Orders</a><a href="${STORE_ORDERS_PATH}?tab=product" data-tab="product">Product Orders</a><a href="${STORE_ORDERS_PATH}?tab=registrations" data-tab="registrations">Registrations</a></nav>
<section class="view" id="view-orders" data-md-page="store-orders">
  <div id="view-pack-orders" aria-live="polite">
    <header class="view-head"><p class="dash-eyebrow">Orders</p><h1 id="h-orders" tabindex="-1">Orders</h1><p class="view-sub" id="po-sub" hidden></p></header>
    <div id="po-body" aria-busy="true"><p class="sms-boot">Loading…</p></div>
  </div>
  <div id="po-dlg-slot"></div>
  <div id="mr-root" hidden></div>
  <div id="reg-root" hidden></div>
</section>
<section class="view" id="view-shop-orders" hidden>
  <div id="view-product-orders" aria-live="polite">
    <header class="view-head"><p class="dash-eyebrow">Orders</p><h1 id="h-shop-orders" tabindex="-1">Orders</h1><p class="view-sub" id="so-sub" hidden></p></header>
    <div id="so-body" aria-busy="true"><p class="sms-boot">Loading…</p></div>
  </div>
  <div id="so-dlg-slot"></div>
</section>
<noscript><p class="sms-boot">Orders need JavaScript. Please turn it on to use this page.</p></noscript>
</div>`;
}

/* Store Inbox (ClickUp z8uq9mpu7f, S3 of the sales menus): a tab of the Partnership page at /dashboard/partnership/store-inbox/, owner only. The screens are drawn by
   public/assets/sante/js/store-inbox.js and store-inbox-comments.js (ported from apps/dash inbox.js and inbox-comments.js), through the same shim and proxy; the page
   has the dash's ids (view-inbox, ib-root, ib-live). The sheets are the Inbox look the Store SMS page already carries (pack-sms.css) and a small one of its own. */
export const INBOX_STYLES = ["css/pack-partnership.css", "css/pack-sms-base.css", "css/pack-sms.css", "css/pack-store-inbox.css"];
/** The load order matters: the shim first, the Inbox before the comment detail that asks for it, the boot script last. */
export const INBOX_SCRIPTS = ["js/owner-dash.js", "js/store-inbox.js", "js/store-inbox-comments.js", "js/store-inbox-boot.js"];
const INBOX_PARTNERSHIP_TABS: [string, string][] = [["prospects", "Prospects"], ["team", "My Team"], ["academy", "Academy"], ["media", "Media Library"], ["settings", "Settings"]];

export function storeInboxContent(): Markup {
  return html`<div class="pd md-plain phq" data-md-page="store-inbox">
  <div class="sec-tabs" aria-label="Partnership sections">
    ${INBOX_PARTNERSHIP_TABS.map(([key, label]) => html`<a class="sec-tab" href="${PARTNERSHIP_PATH}#${key}">${label}</a>`)}<a class="sec-tab active" href="${STORE_INBOX_PATH}" aria-current="page">Store Inbox</a>
  </div>
</div>
<div class="sms-app so-inbox" id="pp-dash-store-inbox" data-owner-page="inbox">
<section class="view" id="view-inbox" aria-labelledby="h-inbox">
  <h1 class="bl-sr" id="h-inbox" tabindex="-1">Store Inbox</h1>
  <div id="ib-root"><p class="sms-boot">Loading…</p></div>
  <div class="bl-sr" id="ib-live" aria-live="polite"></div>
</section>
<noscript><p class="sms-boot">Store Inbox needs JavaScript. Please turn it on to use this page.</p></noscript>
</div>`;
}
