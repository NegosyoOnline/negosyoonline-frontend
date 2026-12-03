/* The store owner's pages inside the Santé Dashboard (ClickUp z8uq9mpr5g, S0 of the sales menus; z8uq9mptz0, S1: Orders). The page is a frame with the
   same element ids as the dash Orders (view-pack-orders, orders-tabs, po-body, mr-root, reg-root, view-shop-orders, so-body): the screens are drawn by the
   scripts ported from the approved dash UI (apps/dash pack-orders.js, shop-orders.js, member-recovery.js, registrations.js) into public/assets/sante/js/store-*.js,
   and they reach Django only through the owner shim (owner-dash.js) and the proxy /dashboard/store/api/. No inline script. */
import { html, type Markup } from "../../lib/html.ts";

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
