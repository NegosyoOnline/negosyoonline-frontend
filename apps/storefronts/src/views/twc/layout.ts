/* The TWC team site chrome (ClickUp z8uq9mte7t): header with the menu and Member login, footer with the team's own words, the registered
   business details from the site record, the legal links and the wellness line. One document function, used by the team pages, the contact
   form's answers and the store policy pages. No Santé logo, name or green anywhere in it. Nothing here is inline: one stylesheet, one script. */
import { asset } from "../../lib/assets.ts";
import { html, type Markup } from "../../lib/html.ts";
import { COOKIE_SETTINGS_LABEL, COOKIE_SETTINGS_PATH } from "../../lib/meta.ts";
import { chatWidgetCss, chatWidgetScript } from "../sante/chat-widget.ts";
import type { HomeModel } from "../sante/model.ts";
import { pwaHead } from "../sante/pwa.ts";
import { PAGE_LABEL, PAGE_PATH, visiblePages, type TwcContent, type TwcPage } from "./content.ts";

/** The team's name on every TWC page, title and copyright line. It is the team's, not the site record's display name (which names the installed app). */
export const TWC_NAME = "Techno Wealth Creators";
export const TWC_NOT_SANTE = "We are not Santé and not a Santé branch.";
export const TWC_STANCE = `A team of independent Santé distributors. ${TWC_NOT_SANTE}`;
export const WELLNESS_LINE = "Products are for general wellness support only. Not intended to diagnose, treat, cure, or prevent any disease. Results may vary.";

/** The brand files the head tags and the share card use (src/lib/seo.ts SeoBrand). */
export const TWC_BRAND = {
  favicon: "img/twc-favicon-32.png",
  touch: "img/twc-touch-180.png",
  share: "img/twc-share-1200x630.jpg",
  shareAlt: "Techno Wealth Creators logo",
  logo: "img/twc-logo.webp",
};

export function twcHeader(v: HomeModel, c: TwcContent, page: TwcPage | null): Markup {
  return html`
<header class="twc-header">
  <div class="twc-wrap twc-header-row">
    <a class="twc-brand" href="/"><img src="${asset("img/twc-mark.webp")}" alt="TWC" width="58" height="34"><b>TECHNO WEALTH<br>CREATORS</b></a>
    <nav class="twc-nav" id="twcNav" aria-label="Main">
      ${visiblePages(c).map((p) => html`<a href="${PAGE_PATH[p]}"${p === page ? html` class="on" aria-current="page"` : ""}>${PAGE_LABEL[p]}</a>`)}
    </nav>
    ${v.signed_in ? html`<a class="twc-login" href="/dashboard/">Dashboard</a>` : html`<a class="twc-login" href="/dashboard/sign-in/">Member login</a>`}
    <button type="button" class="twc-burger" aria-label="Menu" aria-controls="twcNav" aria-expanded="false" data-twc-nav-toggle><span></span><span></span><span></span></button>
  </div>
</header>
`;
}

export function twcFooter(v: HomeModel, c: TwcContent): Markup {
  const explore = visiblePages(c).filter((p) => p !== "home" && p !== "contact");
  const b = v.biz;
  const registered = b.registered_name || b.dti_business_number || b.tin || b.has_seal || b.contact_email || b.contact_mobile;
  return html`
<footer class="twc-footer">
  <div class="twc-wrap">
    <div class="twc-footer-cols">
      <div>
        <img class="twc-footer-logo" src="${asset(c.logoTagline === true ? "img/twc-logo-tagline.webp" : "img/twc-logo.webp")}" alt="${TWC_NAME}" width="180" height="${c.logoTagline === true ? 136 : 126}">
        <p>${TWC_STANCE}</p>
      </div>
      <div>
        <b>Explore</b>
        ${explore.map((p) => html`<a href="${PAGE_PATH[p]}">${PAGE_LABEL[p]}</a>`)}
        <a href="${PAGE_PATH.contact}">${PAGE_LABEL.contact}</a>
      </div>
      ${v.policy_links.length || v.cookie_settings ? html`<div>
        <b>Legal</b>
        ${v.policy_links.map((l) => html`<a href="${l.path}">${l.label}</a>`)}
        ${v.cookie_settings ? html`<a href="${COOKIE_SETTINGS_PATH}" class="footer-cookie-settings">${COOKIE_SETTINGS_LABEL}</a>` : ""}
      </div>` : ""}
    </div>
    ${registered ? html`<ul class="twc-reg">
      ${b.registered_name ? html`<li><span>Registered business</span>${b.registered_name}</li>` : ""}
      ${b.dti_business_number ? html`<li><span>DTI registration no.</span>${b.dti_business_number}</li>` : ""}
      ${b.tin ? html`<li><span>BIR tax ID no. (TIN)</span>${b.tin}</li>` : ""}
      ${b.contact_email ? html`<li><span>Email</span><a href="mailto:${b.contact_email}">${b.contact_email}</a></li>` : ""}
      ${b.contact_mobile ? html`<li><span>Mobile</span><a href="tel:${b.contact_tel}">${b.contact_mobile}</a></li>` : ""}
      ${b.has_seal ? html`<li class="twc-seal"><img src="/business-seal/" alt="BIR registered business seal" width="240" height="84"></li>` : ""}
    </ul>` : ""}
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
  content: TwcContent;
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
  ${a.page === "home" ? pwaHead(v.pwa, false) : ""}
  ${v.seo ?? html`<meta name="robots" content="noindex">
  <link rel="icon" type="image/png" sizes="32x32" href="${asset(TWC_BRAND.favicon)}">
  <link rel="apple-touch-icon" sizes="180x180" href="${asset(TWC_BRAND.touch)}">`}
  <title>${a.title}</title>
  <link rel="stylesheet" href="${asset("css/twc.css")}">
  ${chatWidgetCss()}
</head>
<body class="twc">
<a class="twc-skip" href="#main-content">Skip to content</a>
${twcHeader(v, a.content, a.page)}
<main id="main-content" tabindex="-1">
${a.body}
</main>
${twcFooter(v, a.content)}
<script src="${asset("js/twc-nav.js")}"></script>
${(a.scripts ?? []).map((s) => html`<script src="${asset(s)}"></script>`)}
${chatWidgetScript(TWC_NAME)}
${v.tracking ?? ""}
</body>
</html>
`;
}

/** A store policy page inside the team chrome. */
export function twcPolicyDocument(v: HomeModel, content: TwcContent, title: string, policy: Markup): Markup {
  return twcDocument({ v, content, page: null, title: `${title} | ${TWC_NAME}`, body: html`<div class="twc-policy">${policy}</div>` });
}
