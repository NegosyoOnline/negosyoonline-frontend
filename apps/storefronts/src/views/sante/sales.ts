/* A signed-in member's orders from their link (ORDERS-PAGE-REWORK R-F5, ClickUp z8uq9mq7zw; moved into My Purchases by ORDERS-MENU, z8uq9mwhfr): the sales they closed. The block is a frame with the owner Orders' ids
   (po-body); the screens are drawn by public/assets/sante/js/member-sales.js through the owner shim (owner-dash.js) and the proxy /dashboard/sales/api/.
   No inline script. The owner has their own Orders (the Command Center) and no such section. */
import { html, type Markup } from "../../lib/html.ts";
import { SALES_PATH } from "./member.ts";
import { OWNER_STYLES, addressPickerData } from "./owner.ts";

export { SALES_PATH };
export const SALES_API = "/dashboard/sales/api";
export const SALES_STYLES = OWNER_STYLES;
/** The shim first, the screen last. */
export const SALES_SCRIPTS = ["js/owner-dash.js", "js/pack-address.js", "js/order-address.js", "js/order-contact.js", "js/member-sales.js"];

/** The anchor of the section in My Purchases; /dashboard/sales/ redirects to it. */
export const LINK_ORDERS_ANCHOR = "orders-from-your-link";

/** "Orders from your link" (ORDERS-MENU, z8uq9mwhfr; Coach Ed 2026-12-19; layout ORDERS-MENU-MYPURCHASES-LAYOUT, 2026-12-20): the orders other buyers placed through this member's referral link, a second section of My Purchases below their own
    purchases, drawn in My Purchases' own design: one purchase card (article.mp-event) per order, in the same timeline look, with a Details fold. It is hidden until member-sales.js has read the list and finds at least one order.
    #po-body holds the cards; the empty .sms-app host is only the home of the Add shipping details and Update pop-ups (their sheet is scoped to .sms-app), the proxy address and the picker data. */
export function salesContent(): Markup {
  return html`<section class="mp-link-orders" id="${LINK_ORDERS_ANCHOR}" aria-labelledby="h-sales" hidden>
<div class="mp-link-head"><h2 id="h-sales" tabindex="-1">Orders from your link</h2><p>Orders placed through your referral link.</p></div>
<div class="mp-timeline mp-link-list" id="po-body" aria-live="polite" aria-busy="true"></div>
<div class="sms-app so-orders so-sales" id="pp-dash-sales" data-owner-page="sales" data-owner-api="${SALES_API}" ${addressPickerData()}></div>
<noscript><p class="mp-note">These orders need JavaScript. Please turn it on to see them.</p></noscript>
</section>`;
}
