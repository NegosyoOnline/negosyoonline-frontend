/* The store owner's pages inside the Santé Dashboard (ClickUp z8uq9mpr5g, S0 of the sales menus). S0 has one page, Orders, and it is empty:
   "Orders are coming here soon". The page is a frame; the owner shim (public/assets/sante/js/owner-dash.js, an external file, no inline script)
   is what the later slices' screens call Django through. */
import { html, type Markup } from "../../lib/html.ts";
import { pageHero } from "./member-dash.ts";

export const OWNER_SCRIPTS = ["js/owner-dash.js"];

export function storeOrdersContent(): Markup {
  return html`<div class="pd" id="pp-dash-store-orders" data-owner-page="orders">${pageHero("Orders", "")}
  <section class="md-card" data-md-page="store-orders"><p>Orders are coming here soon.</p></section>
</div>`;
}
