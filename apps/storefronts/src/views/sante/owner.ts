/* The store owner's pages inside the Santé Dashboard (ClickUp z8uq9mpr5g, S0 of the sales menus; z8uq9mptz0, S1: Orders). The page is a frame with the
   same element ids as the dash Orders (view-pack-orders, orders-tabs, po-body, mr-root, reg-root, view-shop-orders, so-body): the screens are drawn by the
   scripts ported from the approved dash UI (apps/dash pack-orders.js, shop-orders.js, member-recovery.js, registrations.js) into public/assets/sante/js/store-*.js,
   and they reach Django only through the owner shim (owner-dash.js) and the proxy /dashboard/store/api/. No inline script. */
import { html, type Markup } from "../../lib/html.ts";
import { PARTNERSHIP_PATH } from "./partnership.ts";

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

/* ---- S5: the store owner's Prospect List (ClickUp z8uq9mpu7g), /dashboard/partnership/store-prospects/ ---- */
export const STORE_PROSPECTS_PATH = "/dashboard/partnership/store-prospects/";
export const STORE_PROSPECTS_LABEL = "Store Prospect List";
export const PROSPECTS_STYLES = ["css/pack-partnership.css", "css/pack-sms-base.css", "css/pack-store-prospects.css"];
/** The Partnership tab strip, as the other owner Partnership pages draw it (the member's own tabs link to the hub, this page's tab is the current one). */
const PROSPECTS_PARTNERSHIP_TABS: [string, string][] = [["prospects", "Prospects"], ["team", "My Team"], ["academy", "Academy"], ["media", "Media Library"], ["settings", "Settings"]];
/** The shim first, then the list (ported from the dash journey.js), the start last. */
export const PROSPECTS_SCRIPTS = ["js/owner-dash.js", "js/store-prospects.js", "js/store-prospects-boot.js"];

/** The frame has the dash's own ids (view-journey, jr-root, jr-live); the list is drawn by js/store-prospects.js. `storeName` is the mail subject of the Email popup. */
export function storeProspectsContent(storeName: string): Markup {
  return html`<div class="pd md-plain phq" data-md-page="store-prospects-tabs">
  <div class="sec-tabs" aria-label="Partnership sections">
    ${PROSPECTS_PARTNERSHIP_TABS.map(([key, label]) => html`<a class="sec-tab" href="${PARTNERSHIP_PATH}#${key}">${label}</a>`)}<a class="sec-tab active" href="${STORE_PROSPECTS_PATH}" aria-current="page">${STORE_PROSPECTS_LABEL}</a>
  </div>
</div>
<div class="sms-app jr-page" id="pp-dash-store-prospects" data-owner-page="prospects">
<section class="view" id="view-journey" aria-labelledby="h-journey" data-md-page="store-prospects">
  <h1 class="bl-sr" id="h-journey" tabindex="-1">${STORE_PROSPECTS_LABEL}</h1>
  <div class="jr-root" id="jr-root" data-store-name="${storeName}" aria-busy="true"><p class="sms-boot">Loading…</p></div>
  <div class="bl-sr" id="jr-live" aria-live="polite"></div>
</section>
<noscript><p class="sms-boot">The Prospect List needs JavaScript. Please turn it on to use this page.</p></noscript>
</div>`;
}
