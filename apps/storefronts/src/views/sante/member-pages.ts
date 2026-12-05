/* Help (/dashboard/help/) and the purchases list (ClickUp z8uq9mgmjg; the My Membership page was removed 2026-12-01).
   Real data only: the registration state and the official member ID (only when issued) come from the member pack read, the
   statements are Coach Ed's approved funnel copy, the terms are the central agreement PDF, the help entries are this store's own
   contact details. No invented eligibility, discount percentage, deadline or deep link. */
import { html, type Markup } from "../../lib/html.ts";
import { appButtons, hasAppLink, type AppLinkInput } from "./app-links.ts";
import { pageHero } from "./member-dash.ts";
import {
  NO_APP_LINK_LINE, type Contacts,
} from "./member-home.ts";
import { HELP_PATH, PURCHASES_PATH } from "./member.ts";
import { card as orderCard } from "./pack-orders.ts";
import type { OrderCard } from "../../lib/pack-api.ts";

export const PURCHASES_LIST_ERROR = "We couldn't load your full purchase list.";

/** Every membership-package order of the member, each a card with its details (items, amount, address snapshot, steps, courier and tracking).
    Orders are not editable here. `null` is a failed read: said plainly, never shown as no purchases. */
export function purchasesList(cards: OrderCard[] | null): Markup {
  if (cards === null) return html`<section class="mh-card mh-card-warn" data-mh-list="error" role="alert"><p>${PURCHASES_LIST_ERROR} <a class="mh-link" href="${PURCHASES_PATH}">Try again</a> or <a class="mh-link" href="${HELP_PATH}#order">get help</a>.</p></section>`;
  if (cards.length === 0) return html``;
  const sorted = [...cards].sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
  return html`<section id="pp-dash-orders" class="mh-list-wrap" data-mh-list="orders" aria-labelledby="mh-all-h"><h2 id="mh-all-h" class="mh-list-h">All my purchases</h2><div class="oc-list">${sorted.map((c, i) => orderCard(c, i))}</div></section>`;
}

/** Help: order, membership or app setup, and product questions, each pointing at this store's own contact details. */
export function helpContent(ct: Contacts, appUrl: AppLinkInput): Markup {
  const contact = html`${ct.email || ct.mobile ? html`<p class="mh-contact">${ct.email ? html`<a class="mh-link" href="mailto:${ct.email}">${ct.email}</a>` : ""}${ct.email && ct.mobile ? " · " : ""}${ct.mobile ? html`<a class="mh-link" href="tel:${ct.mobile_raw}">${ct.mobile}</a>` : ""}</p>` : ""}<p><a class="mh-link" href="/#contact">Send a message through the store's contact form &rarr;</a></p>`;
  const block = (id: string, title: string, text: string, extra: Markup = html``) => html`<section class="mh-card" id="${id}" aria-labelledby="${id}-h"><h2 id="${id}-h">${title}</h2><p>${text}</p>${extra}<p><a class="mh-link" href="#contact">Contact your store &rarr;</a></p></section>`;
  return html`<div class="pd mh md-plain" data-md-page="help" id="pp-dash-help">
${pageHero("Help", "Your store is here to help.")}
<section class="mh-card" id="contact" aria-labelledby="contact-h"><h2 id="contact-h">Contact your store</h2><p>Reach your store directly for anything about your order, membership or products.</p>${contact}</section>
${block("order", "About my order", "Tell us your order number and what you need. You can find it under My Purchases.", html`<p><a class="mh-link" href="${PURCHASES_PATH}">Open My Purchases &rarr;</a></p>`)}
${block("membership", "Membership or app setup", "Ask about your membership registration, your member ID or getting the Santé Mobile App.", hasAppLink(appUrl) ? html`<div class="mh-actions">${appButtons(appUrl, "mh-btn")}</div>` : html`<p class="mh-muted">${NO_APP_LINK_LINE}</p>`)}
${block("product", "A product question", "Ask about how to use, prepare or store a product. Each product page also has its own FAQs.", html`<p><a class="mh-link" href="/dashboard/products/">Browse products &rarr;</a></p>`)}
</div>`;
}
