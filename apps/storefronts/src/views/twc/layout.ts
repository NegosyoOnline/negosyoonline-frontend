/* The TWC team site chrome (ClickUp z8uq9mte7t): navy header with the menu, Login and Join, and the footer with the team's own words, the
   registrations, the registered business details from the site record, the legal links and the wellness line. Layout and section order follow
   the TWC Inc site (source: /Users/edgeronilla/Dev/twcinc/app/business_sites/templates/business_sites/twc_website/main_site/base.html). One
   document function, used by the team pages, the contact form's answers and the store policy pages. No Santé logo, name or green anywhere in
   it. Nothing here is inline: one stylesheet, scripts by name. */
import { asset } from "../../lib/assets.ts";
import { html, type Markup } from "../../lib/html.ts";
import { COOKIE_SETTINGS_LABEL, COOKIE_SETTINGS_PATH } from "../../lib/meta.ts";
import type { TwcOffer } from "../../lib/twc.ts";
import { chatWidgetCss, chatWidgetScript } from "../sante/chat-widget.ts";
import type { HomeModel } from "../sante/model.ts";
import { PAGE_LABEL, PAGE_PATH, PAGES, TWC_SEC, TWC_TIN, type TwcPage } from "./content.ts";

/** The team's name on every TWC page, title and copyright line. It is the team's, not the site record's display name (which names the installed app). */
export const TWC_NAME = "Techno Wealth Creators";
export const TWC_NOT_SANTE = "We are not Santé and not a Santé branch.";
export const TWC_STANCE = `A team of independent Santé distributors. ${TWC_NOT_SANTE}`;
export const WELLNESS_LINE = "Products are for general wellness support only. Not intended to diagnose, treat, cure, or prevent any disease. Results may vary.";
export const SIGN_IN_PATH = "/dashboard/sign-in/";

/** A member-route link of the team pages: absolute on the member host when the page is served elsewhere (`v.member_base`), relative otherwise. */
export const memberLink = (v: { member_base?: string }, path: string): string => `${v.member_base ?? ""}${path}`;

/** The brand files the head tags and the share card use (src/lib/seo.ts SeoBrand). */
export const TWC_BRAND = {
  favicon: "img/twc-favicon-32.png",
  touch: "img/twc-touch-180.png",
  share: "img/twc-share-1200x630.jpg",
  shareAlt: "Techno Wealth Creators logo",
  logo: "img/twc-logo.webp",
};

/** "Join for <price>" as a button to the existing Membership Pack checkout, or nothing when the pack cannot be bought now. */
export function joinButton(offer: TwcOffer | null, cls: string): Markup {
  return offer?.checkout ? html`<a class="${cls}" href="${offer.checkout}">Join for ${offer.price}</a>` : html``;
}

export function twcHeader(v: HomeModel, offer: TwcOffer | null, page: TwcPage | null): Markup {
  return html`
<header class="twc-header">
  <div class="twc-wrap twc-header-row">
    <a class="twc-brand" href="/"><img src="${asset("img/twc-logo-horizontal-light.svg")}" alt="${TWC_NAME}" width="208" height="40"></a>
    <button type="button" class="twc-burger" aria-label="Menu" aria-controls="twcNav" aria-expanded="false" data-twc-nav-toggle><span></span><span></span><span></span></button>
    <nav class="twc-nav" id="twcNav" aria-label="Main">
      ${PAGES.map((p) => html`<a href="${PAGE_PATH[p]}"${p === page ? html` class="on" aria-current="page"` : ""}>${PAGE_LABEL[p]}</a>`)}
      <span class="twc-nav-actions">
        ${v.signed_in ? html`<a class="twc-login" href="${memberLink(v, "/dashboard/")}">Dashboard</a>` : html`<a class="twc-login" href="${memberLink(v, SIGN_IN_PATH)}">Login</a>`}
        ${joinButton(offer, "twc-btn gold sm")}
      </span>
    </nav>
  </div>
</header>
`;
}

export function twcFooter(v: HomeModel): Markup {
  const b = v.biz;
  const registered = b.registered_name || b.dti_business_number || b.tin || b.has_seal;
  const social = [["Facebook", v.socials.facebook], ["Instagram", v.socials.instagram], ["TikTok", v.socials.tiktok]].filter(([, url]) => url);
  return html`
<footer class="twc-footer">
  <div class="twc-wrap">
    <div class="twc-footer-cols">
      <div>
        <img class="twc-footer-logo" src="${asset("img/twc-logo-horizontal-light.svg")}" alt="${TWC_NAME}" width="208" height="40">
        <p>${TWC_STANCE}</p>
      </div>
      <div>
        <b>Explore</b>
        ${PAGES.map((p) => html`<a href="${PAGE_PATH[p]}">${PAGE_LABEL[p]}</a>`)}
      </div>
      ${v.policy_links.length || v.cookie_settings ? html`<div>
        <b>Legal</b>
        ${v.policy_links.map((l) => html`<a href="${l.path}">${l.label}</a>`)}
        ${v.cookie_settings ? html`<a href="${COOKIE_SETTINGS_PATH}" class="footer-cookie-settings">${COOKIE_SETTINGS_LABEL}</a>` : ""}
      </div>` : ""}
      <div>
        <b>Contact</b>
        ${b.contact_email ? html`<a href="mailto:${b.contact_email}">${b.contact_email}</a>` : ""}
        ${b.contact_mobile ? html`<a href="tel:${b.contact_tel}">${b.contact_mobile}</a>` : ""}
        ${social.map(([label, url]) => html`<a href="${url}" target="_blank" rel="noopener noreferrer">${label} &#8599;</a>`)}
        <a href="${PAGE_PATH.help}">Send a message</a>
      </div>
    </div>
    <ul class="twc-reg">
      <li><span>TWC Inc SEC registration no.</span>${TWC_SEC}</li>
      <li><span>TWC Inc TIN</span>${TWC_TIN}</li>
      ${registered ? html`
      ${b.registered_name ? html`<li><span>Registered business</span>${b.registered_name}</li>` : ""}
      ${b.dti_business_number ? html`<li><span>DTI registration no.</span>${b.dti_business_number}</li>` : ""}
      ${b.tin ? html`<li><span>BIR tax ID no. (TIN)</span>${b.tin}</li>` : ""}
      ${b.has_seal ? html`<li class="twc-seal"><img src="/business-seal/" alt="BIR registered business seal" width="240" height="84"></li>` : ""}` : ""}
    </ul>
    <div class="twc-legal">
      <div>&#169; ${v.year} ${TWC_NAME}. All rights reserved.</div>
      <div>${WELLNESS_LINE}</div>
    </div>
  </div>
</footer>
`;
}

export type TwcDocArgs = {
  v: HomeModel;
  offer: TwcOffer | null;
  /** The menu item to mark, or null (a policy page). */
  page: TwcPage | null;
  title: string;
  body: Markup;
  /** Extra scripts, as asset keys. */
  scripts?: string[];
};

export function twcDocument(a: TwcDocArgs): Markup {
  const { v } = a;
  return html`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  ${v.seo ?? html`<meta name="robots" content="noindex">
  <link rel="icon" type="image/png" sizes="32x32" href="${asset(TWC_BRAND.favicon)}">
  <link rel="apple-touch-icon" sizes="180x180" href="${asset(TWC_BRAND.touch)}">`}
  <title>${a.title}</title>
  <link rel="stylesheet" href="${asset("css/twc.css")}">
  ${chatWidgetCss()}
</head>
<body class="twc">
<a class="twc-skip" href="#main-content">Skip to content</a>
${twcHeader(v, a.offer, a.page)}
<main id="main-content" tabindex="-1">
${a.body}
</main>
${twcFooter(v)}
<script src="${asset("js/twc-nav.js")}"></script>
${(a.scripts ?? []).map((s) => html`<script src="${asset(s)}"></script>`)}
${chatWidgetScript(TWC_NAME)}
${v.tracking ?? ""}
</body>
</html>
`;
}

/** A store policy page inside the team chrome. */
export function twcPolicyDocument(v: HomeModel, offer: TwcOffer | null, title: string, policy: Markup): Markup {
  return twcDocument({ v, offer, page: null, title: `${title} | ${TWC_NAME}`, body: html`<div class="twc-policy">${policy}</div>` });
}
