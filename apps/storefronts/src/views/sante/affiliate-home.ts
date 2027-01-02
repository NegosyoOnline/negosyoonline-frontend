/* The Home of a legacy TWC affiliate, /dashboard/ (LEGACY-AFFILIATES-AND-AFFILIATE-SHOP; AFFILIATE-HOME-REDESIGN, Coach Ed, 2026-12-07). An affiliate is not a member: no package order and
   no membership card. The page is the member Home's own pieces (same markup, classes and sheet, css/pack-member-home.css): the hero, a promotion to become a Santé member in the two-card row
   where the member sees "Your Membership Package" and "Your Santé Membership", "Discover more from Santé" and "Need a hand?". Shop and Orders are in the nav, so there is no button card.
   Copy is only wording already in the membership funnel (views/sante/pack-landing.ts, pack-checkout.ts) or the member Home (views/sante/member-home.ts, upgrade-sale.ts SALE_CTA): no new price,
   discount, percentage or promise. The explore links and "View all products" go to the Shop (the Shop page has no category filter, so none is added).
   KEPT_LINE is the one neutral line shown on the Home of someone who already was a member or a distributor after they claimed an affiliate invite (they kept their type): ?claimed=kept. */
import { html, safe, type Markup } from "../../lib/html.ts";
import { asset } from "../../lib/assets.ts";
import { LANDING_PATH } from "../../lib/seo.ts";
import { UPGRADE_SALE_PATH } from "./upgrade-sale.ts";
import { SHOP_PATH } from "./member.ts";
import { BENEFIT_ICONS, BENEFIT_LINES, BENEFIT_SHORT_LINE, LEAF_ART, MEMBERSHIP_HEADLINE, exploreSection, groupedList, icons, supportStrip, welcomeText } from "./member-home.ts";
import { CANISTER_HEADLINE, WHILE_SUPPLIES } from "./pack-offer.ts";

const { ICON, I } = icons;

export const AFFILIATE_LEAD = "Your membership, products and order updates in one place.";
export const AFFILIATE_LEAD_SHORT = "Your membership at a glance.";
export const KEPT_LINE = "Your account was already active, so it keeps its current membership type. Your affiliate list entry is now claimed.";
export const NOT_ALLOWED_LINE = "That page is not available for your account.";

/* The promotion's lines, each from an existing source: the funnel's headline (pack-landing.ts "Get 2 Boxes. Unlock Your Lifetime Membership."), its lede ("Get 2 boxes of Santé Barley Powder"),
   its payment line ("One-Time Payment", "Lifetime Membership"), the eyebrow (pack-checkout.ts "Santé Membership Package") and the sale's CTA (upgrade-sale.ts SALE_CTA, as a sentence). */
export const PROMO_EYEBROW = "Santé Membership Package";
export const PROMO_HEADLINE = "Get 2 Boxes. Unlock Your Lifetime Membership.";
export const PROMO_LEDE = "Get 2 boxes of Santé Barley Powder.";
export const CANISTER_PROMO_HEADLINE = `${CANISTER_HEADLINE} Unlock Your Lifetime Membership.`;
export const CANISTER_PROMO_LEDE = `Get 1 canister of Santé Barley Powder with Stevia and a free shaker. ${WHILE_SUPPLIES}.`;
export const PROMO_STRIP = "One-Time Payment · Lifetime Membership";
export const PROMO_CTA = "Become a Santé member";
/* The CTA goes to the Upgrade Sale while it is open (the same saleOpen the sale page itself uses, from the pack read), else to the Membership Pack (AFF-MORNING-ROUND1-FEEDBACK). */
export const PROMO_HREF = LANDING_PATH;
export const PROMO_SALE_HREF = UPGRADE_SALE_PATH;
export const MEMBERSHIP_EYEBROW = "Santé Membership";

const PACKAGE_ART = html`<img class="mh-pkg-art" src="${asset("img/dash-parcel-brown-box.webp")}" alt="" width="400" height="400" decoding="async">`;

function promoCard(saleOpen: boolean, canister: boolean): Markup {
  return html`<section class="mh-card mh-order" id="mh-upgrade" data-affiliate-upgrade aria-labelledby="mh-upgrade-h">
  <div class="mh-order-top"><p class="mh-eyebrow"><span class="mh-eyebrow-ic" aria-hidden="true">${ICON(I.box, 22)}</span><span>${PROMO_EYEBROW}</span></p></div>
  <div class="mh-order-main"><div class="mh-order-art">${PACKAGE_ART}</div><div class="mh-order-body"><h2 id="mh-upgrade-h">${canister ? CANISTER_PROMO_HEADLINE : PROMO_HEADLINE}</h2><p class="mh-order-meta">${canister ? CANISTER_PROMO_LEDE : PROMO_LEDE}</p></div></div>
  <div class="mh-strip"><span class="mh-strip-ic" aria-hidden="true">${ICON(I.shield, 24)}</span><span class="mh-strip-text">${PROMO_STRIP}</span>
    <span class="mh-strip-actions"><a class="mh-btn mh-btn-primary" href="${saleOpen ? PROMO_SALE_HREF : PROMO_HREF}" data-affiliate-upgrade-cta>${PROMO_CTA}</a></span></div>
</section>`;
}

function benefitsCard(): Markup {
  return html`<section class="mh-card mh-member" id="mh-member" data-affiliate-benefits aria-labelledby="mh-member-h">
  <span class="mh-leaf-wrap" aria-hidden="true">${LEAF_ART}</span>
  <p class="mh-eyebrow"><span class="mh-eyebrow-ic" aria-hidden="true">${ICON(I.shield, 22)}</span><span>${safe("Sant&eacute; Membership")}</span></p>
  <h2 id="mh-member-h">${MEMBERSHIP_HEADLINE}</h2>
  <ul class="mh-benefits mh-d">${BENEFIT_LINES.map((b, i) => html`<li><span aria-hidden="true">${ICON(BENEFIT_ICONS[i]!, 22)}</span>${b}</li>`)}</ul>
  <p class="mh-benefit-line mh-m">${BENEFIT_SHORT_LINE}</p>
</section>`;
}

const DECO = html`<svg class="mh-deco" viewBox="0 0 260 150" fill="none" aria-hidden="true" focusable="false">
  <path d="M258 6C200 22 150 56 120 104" stroke="#8CC63F" stroke-width="1.6" stroke-linecap="round" opacity=".55"/>
  <path d="M234 14c-16 2-34 12-42 30 18 0 36-10 42-30z" fill="#CFE8B8" opacity=".7"/>
  <path d="M206 34c-18 4-34 18-38 38 20-2 36-16 38-38z" fill="#B7DC96" opacity=".6"/>
  <path d="M176 62c-16 6-28 20-30 38 18-4 30-18 30-38z" fill="#CFE8B8" opacity=".75"/>
  <path d="M252 30c-8 10-10 26-4 40 10-8 12-26 4-40z" fill="#B7DC96" opacity=".5"/>
</svg>`;

export type AffiliateHomeInput = { first_name: string; notAllowed?: boolean; saleOpen?: boolean; canister?: boolean; upgradePromo?: Markup };

export function affiliateHomeBody(i: AffiliateHomeInput): Markup {
  return html`${i.upgradePromo ?? ""}<header class="mh-welcome">${DECO}<p class="mh-type" style="margin:0 0 8px"><span class="mh-pill mh-pill-plain" data-membership-type="affiliate">Affiliate</span></p><h1>${welcomeText(i.first_name)}</h1><p><span class="mh-d">${AFFILIATE_LEAD}</span><span class="mh-m">${AFFILIATE_LEAD_SHORT}</span></p></header>
<div class="mh-top" data-affiliate-home>${promoCard(i.saleOpen === true, i.canister === true)}${benefitsCard()}</div>
${i.notAllowed ? html`<div class="note" role="status" data-affiliate-note="not-allowed">${NOT_ALLOWED_LINE}</div>` : ""}
${exploreSection(SHOP_PATH)}
${groupedList()}
${supportStrip()}`;
}
