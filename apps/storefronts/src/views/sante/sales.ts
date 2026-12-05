/* A signed-in member's Orders (ORDERS-PAGE-REWORK R-F5, ClickUp z8uq9mq7zw): the sales they closed, read only. The page is a frame with the owner Orders' ids
   (po-body); the screens are drawn by public/assets/sante/js/member-sales.js through the owner shim (owner-dash.js) and the proxy /dashboard/sales/api/.
   No inline script. The owner has their own Orders (store-orders) and is sent there. */
import { html, type Markup } from "../../lib/html.ts";
import { SALES_PATH } from "./member.ts";
import { OWNER_STYLES, addressPickerData } from "./owner.ts";

export { SALES_PATH };
export const SALES_API = "/dashboard/sales/api";
export const SALES_STYLES = OWNER_STYLES;
/** The shim first, the screen last. */
export const SALES_SCRIPTS = ["js/owner-dash.js", "js/pack-address.js", "js/order-address.js", "js/order-contact.js", "js/member-sales.js"];

export function salesContent(): Markup {
  return html`<div class="sms-app so-orders so-sales" id="pp-dash-sales" data-owner-page="sales" data-owner-api="${SALES_API}" ${addressPickerData()}>
<section class="view" id="view-sales" data-md-page="sales">
  <div id="view-pack-orders" class="po-hero-on" aria-live="polite">
    <h1 class="bl-sr" id="h-sales" tabindex="-1">Orders</h1>
    <div id="po-body" aria-busy="true"><p class="sms-boot">Loading…</p></div>
  </div>
</section>
<noscript><p class="sms-boot">Orders need JavaScript. Please turn it on to use this page.</p></noscript>
</div>`;
}
