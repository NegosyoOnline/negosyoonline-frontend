/* The Home of a legacy TWC affiliate, /dashboard/ (LEGACY-AFFILIATES-AND-AFFILIATE-SHOP, Coach Ed, 2026-12-07). An affiliate is not a member: no package order, no
   membership card, no benefits copy. Three links only: Shop, Orders (the Shop team's routes, /dashboard/shop/ and /dashboard/shop/orders/) and Account Settings.
   KEPT_LINE is the one neutral line shown on the Home of someone who already was a member or a distributor after they claimed an affiliate invite (they kept their type): ?claimed=kept. */
import { html, type Markup } from "../../lib/html.ts";
import { SHOP_ORDERS_PATH, SHOP_PATH } from "./member.ts";
import { welcomeText } from "./member-home.ts";

export const AFFILIATE_LEAD = "Welcome to Santé. Order the products you need from the Shop, and follow your orders in Orders.";
export const KEPT_LINE = "Your account was already active, so it keeps its current membership type. Your affiliate list entry is now claimed.";
export const NOT_ALLOWED_LINE = "That page is not available for your account.";

export type AffiliateHomeInput = { first_name: string; notAllowed?: boolean };

export function affiliateHomeBody(i: AffiliateHomeInput): Markup {
  return html`<header class="mh-welcome"><p class="mh-type" style="margin:0 0 8px"><span class="mh-pill mh-pill-plain" data-membership-type="affiliate">Affiliate</span></p><h1>${welcomeText(i.first_name)}</h1><p>${AFFILIATE_LEAD}</p></header>
${i.notAllowed ? html`<div class="note" role="status" data-affiliate-note="not-allowed">${NOT_ALLOWED_LINE}</div>` : ""}
<div class="mh-top"><section class="mh-card" data-affiliate-home>
  <div class="mh-actions"><a class="mh-btn mh-btn-primary" href="${SHOP_PATH}">Shop</a><a class="mh-btn" href="${SHOP_ORDERS_PATH}">Orders</a><a class="mh-btn" href="/dashboard/account/">Account Settings</a></div>
</section></div>`;
}
