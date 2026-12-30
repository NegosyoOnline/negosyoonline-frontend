/* The home of the pop-ups of a member's orders from their link (ORDERS-PAGE-REWORK R-F5, ClickUp z8uq9mq7zw; moved into My Purchases by ORDERS-MENU, z8uq9mwhfr; the cards are the timeline's own, ORDERS-MENU-MYPURCHASES-LAYOUT).
   The orders themselves are cards of My Purchases' timeline (src/views/sante/pack-purchases.ts); the only script is public/assets/sante/js/member-sales.js, which loads a card's buyer contact and delivery address when its Details
   open and runs the Add shipping details and Update pop-ups through the owner shim (owner-dash.js) and the proxy /dashboard/sales/api/. No inline script. The owner has their own Orders (the Command Center) and no such cards. */
import { html, type Markup } from "../../lib/html.ts";
import { SALES_PATH } from "./member.ts";
import { OWNER_STYLES, addressPickerData } from "./owner.ts";

export { SALES_PATH };
export const SALES_API = "/dashboard/sales/api";
export const SALES_STYLES = OWNER_STYLES;
/** The shim first, the screen last. */
export const SALES_SCRIPTS = ["js/owner-dash.js", "js/pack-address.js", "js/order-address.js", "js/contact-editor.js", "js/order-contact.js", "js/member-sales.js"];

/** The empty .sms-app host: the pop-ups' sheet is scoped to it, and it carries the proxy address and the address picker's data. */
export function salesHost(): Markup {
  return html`<div class="sms-app so-orders so-sales" id="pp-dash-sales" data-owner-page="sales" data-owner-api="${SALES_API}" ${addressPickerData()}></div>`;
}
