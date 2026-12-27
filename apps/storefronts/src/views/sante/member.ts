/* The Santé member pages: the shell, the sign-in page and the dashboard home.

   Transcribed from TWCinc's approved templates: negosyoonline_sante_pack/shell.html, sign_in.html, dash_home.html,
   _footer.html, and the member base negosyoonline_members/base.html. Markup, class names, text and order are the
   templates'. Different from them, on purpose:
   - asset links point at /assets/sante/ (src/lib/assets.ts);
   - no CSRF token field: every POST is checked by its Origin / Sec-Fetch-Site instead (src/lib/cookies.ts);
   - the shell's menu script is the external js/pack-nav-toggle.js, not an inline script (the policy allows none);
   - the signed-out menu's Shop link opens Santé's partner shop in a new tab and there is no basket icon (ROPD FE-1, ClickUp z8uq9mq892);
   - the menu holds only the sections that exist (SECTIONS below): My Orders and Commission come with their pages;
   - the home is the hero without its four tiles, the payment and registration panels, Order Monitoring and
     "View all orders": those come with the dashboard slice (PK11);
   - "Text me the code" shows only when TEXT_ME_ENABLED is true, which waits for the member SMS slice (PK2b). */
import { pwaMeta, type PwaMeta } from "../../lib/pwa.ts";
import { APP_PROMPT_SCRIPT, APP_PROMPT_STYLE, appPromptMarkup, type AppPrompt } from "./app-prompt.ts";
import { TWC_HOME_SCRIPT, TWC_HOME_STYLE, twcHomeMarkup } from "./twc-home-prompt.ts";
import { NOTICE_SCRIPT, NOTICE_STYLE, installNoticeMarkup } from "./install-notice.ts";
import { pwaHead, pwaInstallItem, twcIconHead, pwaNotice, pwaRoot, pwaScripts, pwaStyles } from "./pwa.ts";
import { asset } from "../../lib/assets.ts";
import { html, safe, type Markup } from "../../lib/html.ts";
import { isAffiliate, isStoreOwner, type Member, type Site } from "../../lib/django.ts";
import { COOKIE_SETTINGS_LABEL, COOKIE_SETTINGS_PATH, cookieSettingsItem, hasPixel } from "../../lib/meta.ts";
import { COUNTRIES, countryOf } from "./countries.ts";
import { formatMobile } from "./model.ts";
import { MEMBER_BASE_CSS } from "./member-base-css.ts";
import { chatWidgetCss, chatWidgetScript } from "./chat-widget.ts";
import { footerBottom } from "./footer-business.ts";
import { TWC_MEMBER_BRAND } from "../twc/brand.ts";
import { partnerShopUrl } from "./partner-shop.ts";

export const SIGN_IN_PATH = "/dashboard/sign-in/";
export const HOME_PATH = "/dashboard/";
export const USERNAME_PATH = "/dashboard/username/"; // the one-time "Your final Santé username" step (USERNAME-FINAL-AT-ONBOARDING)
export const PURCHASES_PATH = "/dashboard/purchases/";
/* The Help Center is the store's own contact section (Subscribers are separate businesses); /contact/ only takes the form post. */
export const HELP_CENTER_PATH = "/#contact";

/* The one switch for the "Text me the code" button and its handler. Flip it when the member SMS route exists. */
export const TEXT_ME_ENABLED = false;

/* The dashboard menu. `built: false` hides a section until its page exists (no dead link): the later slice
   flips it. The order is TWCinc's (dashboard.py SECTIONS). */
export type Section = { key: string; label: string; path: string; built: boolean; menu: boolean; earn?: boolean };
export const EARN_LABEL = "Earn with Santé";
/* The Earn with Santé menu (Training, Media Library, Affiliate Hub) is off: Coach Ed, 2026-12-01, "remove the training, media library and the affiliate hub menu".
   The pages, routes and code stay; flip this to put the "More" menu back (desktop bar, phone More tab and sheet). */
export const EARN_MENU_ENABLED = false;
export const MORE_LABEL = "More";
export const HELP_PATH = "/dashboard/help/";
/** Where Partnership in the top bar and the phone bar leads: the Partnership page, which opens on Academy (Coach Ed, 2026-12-15, PARTNERSHIP-MENU; this replaces the Referral Links landing of 2026-12-06). Equal to PARTNERSHIP_PATH in views/sante/partnership.ts (a test holds them together). */
export const PARTNERSHIP_HOME = "/dashboard/partnership/";
export const SECTIONS: readonly Section[] = [
  { key: "home", label: "Home", path: "/dashboard/", built: true, menu: true },
  { key: "products", label: "Products", path: "/dashboard/products/", built: true, menu: true },
  /* My Purchases is in the name dropdown and the phone More sheet, not the bar (Coach Ed, 2026-12-04, PARTNER-UI-UPDATE-1): */
  { key: "purchases", label: "My Purchases", path: PURCHASES_PATH, built: true, menu: false },
  /* Partnership (Coach Ed, 2026-12-01): in the top bar and the phone bar once another team's Partner HQ page exists; built:false keeps it out of every menu until that page flips it. */
  { key: "partnership", label: "Partnership", path: PARTNERSHIP_HOME, built: true, menu: true },
  /* In the name dropdown as "Help Center", not in the bar (Coach Ed, 2026-12-01): */
  { key: "help", label: "Help", path: HELP_PATH, built: true, menu: false },
  /* The "More" menu holds the Earn with Santé items (existing routes, permissions unchanged): */
  { key: "training", label: "Academy", path: "/dashboard/partnership/#academy", built: true, menu: false, earn: true }, // the Training index is gone (2026-12-01): the Academy tab
  { key: "media", label: "Media Library", path: "/dashboard/partnership/#media", built: true, menu: false, earn: true },
  { key: "affiliate", label: "Affiliate Hub", path: "/dashboard/affiliate/", built: true, menu: false, earn: true },
  { key: "account", label: "Account Settings", path: "/dashboard/account/", built: true, menu: false },
  { key: "commission", label: "Commission", path: "/dashboard/commission/", built: false, menu: false },
];

/* The store owner's Orders (ClickUp z8uq9mpr5g, S0 of the sales menus): after Products, only when the member's /me says capabilities.store_owner.
   It is not in SECTIONS, so the menu everyone else sees (and its HTML) is unchanged. */
export const STORE_ORDERS_PATH = "/dashboard/store-orders/";
/* ORDERS-PAGE-REWORK R-F5 (z8uq9mq7zw): every other signed-in member gets an "Orders" item too, a read-only list of the sales they closed (/dashboard/sales/). */
export const SALES_PATH = "/dashboard/sales/";
/* A legacy TWC affiliate (LEGACY-AFFILIATES-AND-AFFILIATE-SHOP; Coach Ed, 2026-12-07) is not a member: the bar carries Home, Products (Product Information), Partnership (Academy only) and Shop
   (AFFILIATE-MENU, Coach Ed 2026-12-20; no Orders item, ORDERS-MENU), and the name menu My Purchases (their
   Affiliate Shop orders, ORDERS-MENU 2026-12-19), Account Settings and Logout. The two routes are the Shop team's (BILLING owns every /dashboard/shop/* page); the links stay even before that
   branch is merged. Member-only pages send an affiliate back to Home (startGate in lib/dashboard-flow.ts), and the backend answers them 403 affiliate_not_allowed. */
export const SHOP_PATH = "/dashboard/shop/";
export const SHOP_ORDERS_PATH = "/dashboard/shop/orders/";
const AFFILIATE_SECTIONS: Section[] = [
  { key: "home", label: "Home", path: "/dashboard/", built: true, menu: true },
  { key: "products", label: "Products", path: "/dashboard/products/", built: true, menu: true },
  { key: "partnership", label: "Partnership", path: PARTNERSHIP_HOME, built: true, menu: true },
  { key: "shop", label: "Shop", path: SHOP_PATH, built: true, menu: true },
];
/* The Command Center (ClickUp z8uq9m92fv, Coach Ed 2026-12-15): the store owner's own main menu, last in the bar, only when /me says capabilities.store_owner. Like Orders it is not in SECTIONS. */
export const COMMAND_CENTER_PATH = "/dashboard/command-center/";
const COMMAND_CENTER: Section = { key: "command-center", label: "Command Center", path: COMMAND_CENTER_PATH, built: true, menu: true };
/** The bar's sections: the built menu ones and the Command Center last for the owner; an affiliate has its own four. No role has an Orders item (ORDERS-MENU, Coach Ed 2026-12-19): orders are in My Purchases (and, for the owner, the Command Center). */
export function menuSections(owner: boolean, affiliate = false): Section[] {
  if (affiliate) return AFFILIATE_SECTIONS;
  const base = SECTIONS.filter((s) => s.built && s.menu);
  return owner ? [...base, COMMAND_CENTER] : base;
}

/** The first page of the More / Earn with Santé menu: where "Explore ways to earn" leads. */
export const EARN_ENTRY_PATH = SECTIONS.find((s) => s.built && s.earn)?.path ?? "/dashboard/partnership/#academy";

/* The ?next= keys of TWCinc (site_views.NEXT_TARGETS). A key whose page is not built yet lands on the home. */
const NEXT_PATHS: Record<string, string> = {
  home: "/dashboard/", account: "/dashboard/account/",
  commission: "/dashboard/commission/", payout: "/dashboard/commission/payout/",
  withdraw: "/dashboard/commission/withdraw/", address: "/dashboard/address/",
};

export function nextKey(value: string | null | undefined): string {
  return value && Object.prototype.hasOwnProperty.call(NEXT_PATHS, value) ? value : "";
}

export function nextTarget(key: string): string {
  const path = NEXT_PATHS[key];
  const built = SECTIONS.some((s) => s.path === path && s.built);
  return path && built ? path : HOME_PATH;
}

export const EMAIL_HINT = "If you have verified your email, you can sign in with it instead.";

export type Chrome = {
  /** True only for the verified owner of this store (the member's /me says capabilities.store_owner): the bar and the phone bar then carry Orders. Absent for everyone else. */
  owner?: boolean;
  /** True for a legacy affiliate (the member's /me says capabilities.affiliate): a three-item menu (Home, Shop, Orders) and a short name menu. */
  affiliate?: boolean;
  /** Set only when the member has a profile photo: its cache-buster. The header then shows the photo (through AVATAR_PATH, never a storage URL) instead of the initials. */
  avatar_v?: string;
  /** Set only on the installable host (src/lib/pwa.ts): the member pages then carry the app's head tags and, signed in, the install UI. */
  pwa?: PwaMeta;
  /** "twc" on the member site (the site STOREFRONT_MEMBER_HOST names, found by its id: every host of it): the bar, title and colours carry the TWC brand instead of Santé's. */
  brand?: "twc";
  /** Set only when the backend says this member should be asked to install the Santé Mobile App (sante_app_prompt) or to add TWC to the Home Screen (twc_home_prompt): the signed-in pages then draw the popup(s) on a phone and the install notice on a tablet or computer (ClickUp z8uq9mwyub, z8uq9mwzz3). */
  app_prompt?: AppPrompt;
  store_name: string;
  accent_color: string;
  free_shipping_banner: boolean;
  /** The Shop link of the signed-out menu (partner-shop.ts). */
  shop_url: string;
  year: number;
  policy_links: { label: string; path: string }[];
  /* The footer's "Cookie settings" link: only on a site with a Meta Pixel (src/lib/meta.ts). */
  cookie_settings?: boolean;
  biz: { registered_name: string; dti_business_number: string; contact_email: string; contact_mobile: string; contact_mobile_raw: string; has_seal: boolean };
};

export function chrome(site: Site, now: Date = new Date(), member?: Pick<Member, "capabilities" | "membership_type" | "has_avatar" | "avatar_v"> | null, appPrompt?: AppPrompt): Chrome {
  const year = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", year: "numeric" }).format(now));
  const raw = site.business.contact_mobile;
  return {
    ...(isAffiliate(member) ? { affiliate: true } : isStoreOwner(member) ? { owner: true } : {}),
    ...(member?.has_avatar === true ? { avatar_v: member.avatar_v || "1" } : {}),
    ...(pwaMeta(site) ? { pwa: pwaMeta(site) } : {}),
    ...(appPrompt ? { app_prompt: appPrompt } : {}),
    ...(site.member_site === true ? { brand: "twc" as const } : {}),
    store_name: site.member_site === true ? TWC_MEMBER_BRAND.name : site.display_name,
    accent_color: site.member_site === true ? TWC_MEMBER_BRAND.color : /^#[0-9a-fA-F]{3,8}$/.test(site.accent_color) ? site.accent_color : "",
    free_shipping_banner: site.free_shipping_banner,
    shop_url: partnerShopUrl(site.owner_username),
    year,
    policy_links: site.policy_links.filter((link) => /^\/[^/\\]/.test(link.path)),
    cookie_settings: hasPixel(site),
    biz: {
      registered_name: site.business.registered_name,
      dti_business_number: site.business.dti_business_number,
      contact_email: site.business.contact_email,
      contact_mobile: formatMobile(raw) || raw,
      contact_mobile_raw: raw,
      has_seal: site.business.has_seal === true, // the owner's uploaded BIR badge, shown through /business-seal/
    },
  };
}

const ICON = (path: string) =>
  html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;

function footer(v: Chrome): Markup {
  const b = v.biz;
  return html`<div class="pb pd-footer"><footer class="footer">
  <div class="footer-inner">
    ${v.brand !== "twc" && (b.has_seal || b.registered_name || b.dti_business_number || b.contact_email || b.contact_mobile) ? html`
    <div class="footer-registration">
      <ul class="footer-reg-list">
        ${b.registered_name ? html`<li>${ICON("M4 21V6l8-3 8 3v15M9 21v-5h6v5M8 9h2M14 9h2M8 12.5h2M14 12.5h2")}<div><span>Registered business</span>${b.registered_name}</div></li>` : ""}
        ${b.dti_business_number ? html`<li>${ICON("M3 9l9-5 9 5M5 9v9M9.5 9v9M14.5 9v9M19 9v9M3 21h18M3 9h18")}<div><span>DTI registration no.</span>${b.dti_business_number}</div></li>` : ""}
        ${b.contact_email || b.contact_mobile ? html`<li class="footer-reg-contact"><div>
          ${b.contact_email ? html`<a href="mailto:${b.contact_email}">${ICON("M3 6h18v12H3zM3 7l9 6 9-6")}${b.contact_email}</a>` : ""}
          ${b.contact_mobile ? html`<a href="tel:${b.contact_mobile_raw}">${ICON("M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2")}${b.contact_mobile}</a>` : ""}
        </div></li>` : ""}
      </ul>
      ${b.has_seal ? html`<div class="footer-seal-box"><img class="footer-seal" src="/business-seal/" alt="BIR registered business seal" width="240" height="84"></div>` : ""}
    </div>
    ` : ""}
    <div class="footer-bottom">
      <div class="footer-meta">
        ${v.policy_links.length || v.cookie_settings ? html`<ul class="footer-legal-row">${v.policy_links.map((l) => html`<li><a href="${l.path}">${l.label}</a></li>`)}${cookieSettingsItem(v.cookie_settings)}</ul>` : ""}
        <div class="footer-copyright">&#169; ${v.year} ${v.store_name}. All rights reserved.</div>
        <div class="footer-disclaimer">Products are for general wellness support only. Not intended to diagnose, treat, cure, or prevent any disease. Results may vary.</div>
      </div>
    </div>
  </div>
</footer></div>`;
}

/** The proxy route that serves the member's own photo (the account page and the member bar both use it). */
export const AVATAR_PATH = "/dashboard/account/avatar/";

/** The avatar's inside: the photo when the member has one, else the initials. */
function avatarFace(v: Chrome, name: string): Markup {
  return v.avatar_v ? html`<img src="${AVATAR_PATH}?v=${v.avatar_v}" alt="">` : html`${initials(name)}`;
}

/** Two initials for the avatar (members have no picture data): the first letters of the first two words of the name. */
export function initials(name: string): string {
  const letters = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0].toUpperCase());
  return letters.join("") || "?";
}

const STROKE = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
const CHEV = safe(`<svg class="pdn-chev" ${STROKE}><path d="m9 6 6 6-6 6"/></svg>`);

/* The footer of the signed-in member pages (corrections 4, 2026-11-19): above 1024px only, the dark storefront footer's copyright and wellness lines, with no
   business-details card. Up to 1024px (phones and tablets) there is no footer: CSS hides this block there, and the page ends above the bottom navigation. */
function desktopFooter(v: Chrome): Markup {
  return html`<div class="pb pd-footer mfoot-desk" data-mfoot-desk><footer class="footer"><div class="footer-inner">${footerBottom(v)}</div></footer></div>`;
}

/* ---- the fixed bottom navigation and its More sheet (phones and tablets, up to 1024px: where the bar's links used to fold into a hamburger) ---- */

const NAV_ICONS = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
  products: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  help: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8.5 9.5h7M8.5 12.5h4"/>',
  partnership: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M15.5 14.3c.5-.2 1-.3 1.5-.3 2.2 0 4 1.8 4 4v2"/>',
  commandCenter: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8"/><path d="M12 16v4"/><path d="m7 12 3-3 2.5 2.5L17 7.5"/>',
  storeOrders: '<path d="M4 7h16l-1.4 12.2a1 1 0 0 1-1 .8H6.4a1 1 0 0 1-1-.8z"/><path d="M8.5 7a3.5 3.5 0 0 1 7 0"/><path d="M9 12h6"/>',
  more: '<circle cx="5.5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18.5" cy="12" r="1.2"/>',
};
const navIcon = (d: string): Markup => html`<span class="mbn-pill"><svg class="mbn-ic" ${safe(STROKE)} width="24" height="24">${safe(d)}</svg></span>`;

/** The destinations of the bottom bar: Home, Products, Partnership (Coach Ed, 2026-12-04; My Purchases moved to the More sheet and the name dropdown). Each follows its SECTIONS entry's `built`, so Partnership stays out until its page lands.
 *  Help Center is in the name dropdown, which the phone keeps behind the avatar. */
const BOTTOM_ALL: readonly { key: string; label: string; path: string; icon: string }[] = [
  { key: "home", label: "Home", path: HOME_PATH, icon: NAV_ICONS.home },
  { key: "products", label: "Products", path: "/dashboard/products/", icon: NAV_ICONS.products },
  { key: "partnership", label: "Partnership", path: PARTNERSHIP_HOME, icon: NAV_ICONS.partnership },
];
const BOTTOM_COMMAND_CENTER = { key: "command-center", label: "Command Center", path: COMMAND_CENTER_PATH, icon: NAV_ICONS.commandCenter };
const BOTTOM_AFFILIATE = [
  ...BOTTOM_ALL,
  { key: "shop", label: "Shop", path: SHOP_PATH, icon: NAV_ICONS.products },
];
/** The bottom bar's items: 3, and for the owner a fourth, the Command Center. No Orders item for any role (ORDERS-MENU). */
export const bottomItems = (owner = false, affiliate = false) => {
  if (affiliate) return BOTTOM_AFFILIATE;
  const base = BOTTOM_ALL.filter((n) => SECTIONS.some((s) => s.key === n.key && s.built && s.menu));
  return owner ? [...base, BOTTOM_COMMAND_CENTER] : base;
};
export const BOTTOM_NAV = bottomItems();
/** The pages behind More: the bottom bar's fifth destination is active on any of them. */
const MORE_KEYS = ["training", "media", "affiliate", "purchases", "account"];
const here = (current: string, key: string): Markup => (current === key ? safe(' aria-current="page"') : html``);
const sectionOf = (key: string): Section | undefined => SECTIONS.find((s) => s.key === key && s.built);

function bottomNav(current: string, owner: boolean, affiliate = false): Markup {
  const more = MORE_KEYS.includes(current);
  const five = bottomItems(owner, affiliate).length >= 5; // a five-item bar would need smaller labels so none clips (mbn-five); no bar has five now
  return html`<nav class="mbn${five ? " mbn-five" : ""}" id="mbn" aria-label="Main">
  <ul class="mbn-list">${bottomItems(owner, affiliate).map((n) => html`<li><a class="mbn-item${current === n.key ? " is-active" : ""}" href="${n.path}"${here(current, n.key)}>${navIcon(n.icon)}<span class="mbn-label">${n.label}</span></a></li>`)}
    ${EARN_MENU_ENABLED ? html`<li><button type="button" class="mbn-item mbn-more${more ? " is-active" : ""}" aria-haspopup="dialog" aria-expanded="false" aria-controls="mbn-sheet" data-mbn-more>${navIcon(NAV_ICONS.more)}<span class="mbn-label">${MORE_LABEL}</span></button></li>` : ""}
  </ul>
</nav>`;
}

/** The More sheet: Earn with Santé (the same permission rules as the bar's menu), My Purchases, Account Settings, Log out. */
/* The legal links of the More menus (corrections 4 follow-up, 2026-11-19): the links the removed footer carried. A policy is linked only when the site lists it, at the
   path the site gives; "Cookie settings" only on a site with a Meta Pixel, and it is the same link (it reopens the consent choice). */
export const PRIVACY_FOOTER_PATH = "/privacy-policy/";
export const TERMS_FOOTER_PATH = "/terms-and-conditions/";
export function legalLinks(v: Chrome): { label: string; path: string; cookie?: boolean }[] {
  const out: { label: string; path: string; cookie?: boolean }[] = [];
  const privacy = v.policy_links.find((l) => l.path === PRIVACY_FOOTER_PATH)?.path;
  const terms = v.policy_links.find((l) => l.path === TERMS_FOOTER_PATH)?.path;
  if (privacy) out.push({ label: "Privacy Policy", path: privacy });
  if (terms) out.push({ label: "Terms", path: terms });
  if (v.cookie_settings) out.push({ label: COOKIE_SETTINGS_LABEL, path: COOKIE_SETTINGS_PATH, cookie: true });
  return out;
}

function moreSheet(v: Chrome, current: string): Markup {
  const link = (s: Section | undefined) => (s ? html`<li><a href="${s.path}"${here(current, s.key)}>${s.label}</a></li>` : "");
  const earn = SECTIONS.filter((s) => s.built && s.earn);
  return html`<div class="mbn-sheet" id="mbn-sheet" role="dialog" aria-modal="true" aria-labelledby="mbn-sheet-h" data-mbn-sheet hidden>
  <div class="mbn-backdrop" data-mbn-close></div>
  <div class="mbn-panel">
    <div class="mbn-head"><h2 id="mbn-sheet-h">${MORE_LABEL}</h2><button type="button" class="mbn-close" aria-label="Close menu" data-mbn-close>${safe(`<svg ${STROKE} width="22" height="22"><path d="M6 6l12 12M18 6 6 18"/></svg>`)}</button></div>
    ${earn.length ? html`<p class="mbn-group" id="mbn-earn-h">${EARN_LABEL}</p><ul class="mbn-links" aria-labelledby="mbn-earn-h">${earn.map((s) => link(s))}</ul>` : ""}
    <ul class="mbn-links mbn-links-sep">${link(sectionOf("purchases"))}${link(sectionOf("account"))}${pwaInstallItem(v.pwa, "li")}</ul>
    <form method="post" action="/dashboard/sign-out/" class="mbn-out"><button type="submit" class="mbn-logout">Log out</button></form>
    ${legalLinks(v).length ? html`<ul class="mbn-links mbn-legal" aria-label="Legal">${legalLinks(v).map((l) => html`<li><a href="${l.path}"${l.cookie ? safe(' class="footer-cookie-settings"') : ""}>${l.label}</a></li>`)}</ul>` : ""}
  </div>
</div>`;
}

/* The notification bell: pack-member-bar.js fills the count and the list from /dashboard/notifications/ (the markup holds no data). */
function bell(): Markup {
  return html`<div class="pdn-bell" data-pdn-bell>
      <button type="button" class="pdn-bell-btn" aria-label="Notifications" aria-haspopup="true" aria-expanded="false" data-pdn-bell-btn>
        <svg ${safe(STROKE)} width="22" height="22"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>
        <span class="pdn-badge" data-pdn-badge hidden>0</span>
      </button>
      <div class="pdn-pop pdn-bell-pop" data-pdn-bell-pop hidden>
        <div class="pdn-pop-head"><strong>Notifications</strong><button type="button" class="pdn-link" data-pdn-readall>Mark all read</button></div>
        <ul class="pdn-bell-list" data-pdn-bell-list></ul>
        <p class="pdn-bell-empty" data-pdn-bell-empty>No notifications yet.</p>
      </div>
    </div>`;
}

/* The name and its dropdown, after TWCinc's topbar profile menu: the account links, Display Options (Theme), Logout. */
function userMenu(v: Chrome, name: string): Markup {
  const affiliate = v.affiliate === true; // an affiliate keeps Account Settings and Logout only
  const link = (href: string, label: string, icon: string) => html`<a href="${href}">${safe(`<svg ${STROKE}>${icon}</svg>`)}<span>${label}</span>${CHEV}</a>`;
  return html`<div class="pdn-user" data-pdn-user>
      <button type="button" class="pdn-user-btn" aria-haspopup="true" aria-expanded="false" data-pdn-user-btn>
        <span class="pdn-avatar" aria-hidden="true">${avatarFace(v, name)}</span><span class="pdn-who">${name}</span>
        <svg class="pdn-caret" ${safe(STROKE)}><path d="m6 9 6 6 6-6"/></svg>
      </button>
      <div class="pdn-pop pdn-user-pop" data-pdn-user-pop hidden>
        <div class="pdn-pop-profile"><span class="pdn-avatar pdn-avatar-lg" aria-hidden="true">${avatarFace(v, name)}</span><strong>${name}</strong></div>
        <div class="pdn-dd-list">
          ${link(PURCHASES_PATH, "My Purchases", '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>')}
          ${link("/dashboard/account/", "Account Settings", '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>')}
          ${affiliate ? "" : link(HELP_PATH, "Help Center", '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4.5"/><path d="M12 17.5h.01"/>')}
        </div>
        ${pwaInstallItem(v.pwa) ? html`<div class="pdn-dd-list pwa-dd">${pwaInstallItem(v.pwa)}</div>` : ""}
        <div class="pdn-dd-display">
          <div class="pdn-dd-title">Display Options</div>
          <div class="pdn-dd-row"><span class="pdn-dd-label">${safe(`<svg ${STROKE}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>`)}Theme</span>
            <button type="button" class="pdn-seg" data-pdn-theme aria-label="Toggle dark mode"><span class="pdn-seg-opt pdn-seg-light">Light</span><span class="pdn-seg-opt pdn-seg-dark">Dark</span></button></div>
        </div>
        <form method="post" action="/dashboard/sign-out/" class="pdn-dd-out"><button type="submit" class="pdn-dd-logout">${safe(`<svg ${STROKE}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>`)}Logout</button></form>
        ${legalLinks(v).length ? html`<ul class="pdn-dd-legal" aria-label="Legal">${legalLinks(v).map((l) => html`<li><a href="${l.path}"${l.cookie ? safe(' class="footer-cookie-settings"') : ""}>${l.label}</a></li>`)}</ul>` : ""}
      </div>
    </div>`;
}

/* The "Earn with Santé" menu: Training, Media Library and Affiliate Hub. The button is drawn by pack-member-bar.js (data-pdn-earn). */
function earnMenu(current: string): Markup {
  const items = SECTIONS.filter((s) => s.built && s.earn);
  const here = items.some((s) => s.key === current);
  return html`<li class="pdn-earn" data-pdn-earn>
      <button type="button" class="pdn-earn-btn${here ? " is-here" : ""}" aria-expanded="false" aria-controls="pdn-earn-list" data-pdn-earn-btn>${MORE_LABEL}<svg class="pdn-earn-caret" ${safe(STROKE)}><path d="m6 9 6 6 6-6"/></svg></button>
      <ul class="pdn-pop pdn-earn-pop" id="pdn-earn-list" data-pdn-earn-pop hidden><li class="pdn-earn-h" role="presentation">${EARN_LABEL}</li>${items.map((s) => html`<li><a href="${s.path}"${s.key === current ? safe(' aria-current="page"') : ""}>${s.label}</a></li>`)}</ul>
    </li>`;
}

function bar(v: Chrome, member: string | null, current: string): Markup {
  const signedIn = member !== null;
  return html`${!signedIn && v.free_shipping_banner ? html`<div class="pdn-announce">&#128666; <strong>FREE SHIPPING</strong> on all orders — for a limited time!</div>` : ""}<nav class="pdn" id="pdn"${signedIn ? safe(' aria-label="Dashboard"') : ""}>
  <div class="pdn-inner">
    <a href="${signedIn ? "/dashboard/" : "/"}" class="pdn-logo">${v.brand === "twc" ? html`<img src="${asset(TWC_MEMBER_BRAND.logo)}" alt="${TWC_MEMBER_BRAND.name}" width="173" height="33">` : html`<img src="${asset("img/navbar-logo.webp")}" alt="Santé International">`}</a>
    ${!signedIn ? html`
    <ul class="pdn-links pdn-links-home" id="pdnLinks">
      <li><a href="/">Home</a></li>
      <li><a href="/#about">About</a></li>
      <li><a href="/#faq">FAQ</a></li>
      <li><a href="/#contact">Contact</a></li>
      <li><a href="${v.shop_url}" target="_blank" rel="noopener noreferrer">Shop</a></li>
    </ul>
    <div class="pdn-actions">
      <a href="/dashboard/sign-in/" class="pdn-login">Login</a>
      <button type="button" class="pdn-toggle" aria-label="Menu" aria-controls="pdnLinks" aria-expanded="false" id="pdnToggle"><span></span><span></span><span></span></button>
    </div>
    ` : ""}
    ${signedIn ? html`
    <ul class="pdn-links" id="pdnLinks">${menuSections(v.owner === true, v.affiliate === true).map((s) => html`
      <li><a href="${s.path}"${s.key === current ? safe(' aria-current="page"') : ""}>${s.label}</a></li>`)}
      ${EARN_MENU_ENABLED ? earnMenu(current) : ""}
    </ul>
    <div class="pdn-actions">
      ${v.affiliate === true ? "" : bell()}
      ${userMenu(v, member ?? "")}
    </div>
    ` : ""}
  </div>
</nav>`;
}

/** A member page: the base document, with the Santé bar and footer around `content`. `member` is the signed-in
    member's name ("" when the name is empty), or null on a signed-out page (the sign-in page). */
export function memberDocument(
  v: Chrome, args: { title: string; member: string | null; current: string; content: Markup; scripts: string[]; styles?: string[]; head?: Markup },
): Markup {
  const signedIn = args.member !== null;
  /* The popup is for the dashboard proper: the gate and step pages (confirm email, registration form, final username: current "") never carry it. */
  const prompt = signedIn && args.current !== "" ? v.app_prompt : undefined;
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1${signedIn ? ", viewport-fit=cover" : ""}">
<meta name="robots" content="noindex">${args.head ?? ""}
${pwaHead(v.pwa)}${v.brand === "twc" ? twcIconHead(v.pwa) : ""}
<title>${args.title} | ${v.store_name}</title>
<style>${safe(MEMBER_BASE_CSS)}</style>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;500;600;700;800&amp;display=swap">
<link rel="stylesheet" href="${asset("css/sante-tokens.css")}">
<link rel="stylesheet" href="${asset("css/pack-landing.min.css")}">
<link rel="stylesheet" href="${asset("css/pack-footer.min.css")}">
<link rel="stylesheet" href="${asset("css/pack-registration.css")}">
<link rel="stylesheet" href="${asset("css/pack-dashboard-shell.css")}">
<link rel="stylesheet" href="${asset("css/pack-dashboard.css")}">
<link rel="stylesheet" href="${asset("css/pack-shop-orders.css")}">
<link rel="stylesheet" href="${asset("css/pack-reviews.css")}">
<link rel="stylesheet" href="${asset("css/sante-overrides.css")}">
${v.brand === "twc" ? html`<link rel="stylesheet" href="${asset("css/member-twc.css")}">
` : ""}<link rel="stylesheet" href="${asset("css/pack-focus.css")}">
<link rel="stylesheet" href="${asset("css/pack-member-bar.css")}">
<link rel="stylesheet" href="${asset("css/pack-member-home.css")}">
${signedIn ? html`<link rel="stylesheet" href="${asset("css/sante-toast.css")}">` : ""}
${[...(args.styles ?? []), ...(signedIn ? pwaStyles(v.pwa) : []), ...(prompt?.sante ? [APP_PROMPT_STYLE] : []), ...(prompt?.twc ? [TWC_HOME_STYLE] : []), ...(prompt?.notice ? [NOTICE_STYLE] : [])].map((s) => html`<link rel="stylesheet" href="${asset(s)}">`)}
${signedIn ? chatWidgetCss() : ""}
${signedIn ? html`<script src="${asset("js/pack-member-bar.js")}"></script><script src="${asset("js/sante-toast.js")}"></script>` : ""}
</head>
<body${signedIn || v.brand === "twc" ? html` class="${[signedIn ? "mem" : "", v.brand === "twc" ? "twc-brand" : ""].filter(Boolean).join(" ")}"` : ""}>
<div class="e4${signedIn ? " e4-bn" : ""}${signedIn && args.current === "home" ? " e4-home" : ""}"${v.accent_color ? html` style="--accent:${v.accent_color}"` : ""}>
${bar(v, args.member, args.current)}
<script src="${asset("js/pack-nav-toggle.js")}"></script>
${signedIn ? html`<div class="shell"><main class="main">${args.content}</main></div>` : html`<main class="wrap">${args.content}</main>`}
${signedIn ? desktopFooter(v) : footer(v)}
${signedIn ? html`${bottomNav(args.current, v.owner === true, v.affiliate === true)}${EARN_MENU_ENABLED ? moreSheet(v, args.current) : ""}` : ""}
${signedIn ? pwaRoot(v.pwa) : ""}${signedIn ? pwaNotice(v.pwa) : ""}
${prompt?.twc ? twcHomeMarkup(prompt.twc) : ""}${prompt?.sante ? appPromptMarkup(prompt) : ""}${prompt?.notice ? installNoticeMarkup(prompt.notice) : ""}
${[...args.scripts, ...(signedIn ? pwaScripts(v.pwa) : []), ...(prompt?.sante ? [APP_PROMPT_SCRIPT] : []), ...(prompt?.twc ? [TWC_HOME_SCRIPT] : []), ...(prompt?.notice ? [NOTICE_SCRIPT] : [])].map((s) => html`<script src="${asset(s)}"></script>`)}
</div>
${signedIn ? chatWidgetScript(v.store_name) : ""}
</body>
</html>
`;
}

/* ---- the sign-in page -------------------------------------------------------------------------- */

export type SignInModel = {
  step: "contact" | "username" | "code";
  next: string;
  message: string;
  /* The typed address with all but its first letter hidden, when the visitor typed an email: it rides in a hidden field so every code-step page can say where the code went. */
  sent_to: string;
  /* How the code went to a typed mobile: "email" once the visitor took the email fallback, else "" (text). Rides in a hidden field, allow-listed. */
  sent_via: "" | "email";
  intl: boolean; // an overseas (not +63) mobile: its code goes by email, so the page stays in email mode through resend and verify
  offer_email: boolean;
  error_code: string;
  error_message: string;
  field_errors: { contact?: string; code?: string; username?: string };
  hint: string;
  sms_in: number;
  email_in: number;
  /* The email or mobile the visitor typed, kept in the box when Django says it is not found or already activated. */
  contact: string;
  /* The username step: the typed username kept after a mismatch, and "no_email" / "claimed" when Django says nothing was sent (a banner and no form). */
  username: string;
  username_state: "" | "no_email" | "claimed";
  /* The ISO code of the picked country of the mobile box; Philippines (+63) unless the visitor picked another. */
  country: string;
  /* A PH code went by SMS and an email is on file: "Send to my email" sits beside "Resend by SMS" (both wait out the same countdown). Carried in a hidden field. */
  email_after: boolean;
};

/* LEGACY-CLAIM-NO-EMAIL-CYRA (Coach Ed): an overseas legacy number with no email on file is sent to Cyra on Facebook. A plain outbound link: the page policy has no navigate-to, so it is not blocked. */
export const CYRA_FACEBOOK_URL = "https://www.facebook.com/contactcyra";
export const CYRA_LINK_LABEL = "Message Cyra on Facebook";

export function signInModel(over: Partial<SignInModel> = {}): SignInModel {
  return { step: "contact", next: "", message: "", sent_to: "", sent_via: "", intl: false, offer_email: false, error_code: "", error_message: "", field_errors: {}, hint: "", sms_in: 0, email_in: 0, contact: "", username: "", username_state: "", country: "PH", email_after: false, ...over };
}

const nextField = (next: string) => (next ? html`<input type="hidden" name="next" value="${next}">` : "");
const sentField = (m: SignInModel) => html`${m.email_after ? html`<input type="hidden" name="email_ok" value="1">` : ""}${m.sent_to ? html`<input type="hidden" name="sent_to" value="${m.sent_to}">` : ""}${m.sent_via === "email" ? html`<input type="hidden" name="sent_via" value="email">` : ""}${m.intl ? html`<input type="hidden" name="intl" value="1">` : ""}`;

/* Where the code went, said outright (Coach Ed, 2026-11-12; typed-mobile wording approved 2026-11-13). A typed email gets its masked address.
   A typed mobile gets three levels, never an address: the page does not confirm a member, because the server answers alike for everyone. */
export const SENT_RULE_HEAD = "Check your phone";
export const SENT_RULE_BODY = "Your code was sent by text to the number you typed.";
export const SENT_RULE_FOOT = "No text? Wait a minute, or tap Resend by SMS.";
/* An email send (a typed email, the overseas auto-email, the PH "Send to my email" fallback, the SMS-outage email): Django answers the masked address of the account email (Coach Ed, 2026-12-10), shown as the hint of where the code went. Without one (no address came back) the body names none. */
export const SENT_EMAIL_HEAD = "Check your email";
export const SENT_EMAIL_BODY = "Your code was sent to the email on file for this number.";
export const SENT_EMAIL_FOOT = "No email? Check Spam, or tap Send a new code.";
function whereSent(m: SignInModel): Markup {
  const email = !!m.sent_to || m.sent_via === "email";
  const body = m.sent_to ? html`Your code was sent to <strong>${m.sent_to}</strong>.` : m.sent_via === "email" ? SENT_EMAIL_BODY : SENT_RULE_BODY;
  return html`<h2 class="sc-sent-head" style="margin:0 0 8px;font-size:28px;line-height:1.2;font-weight:800;text-align:center">${email ? SENT_EMAIL_HEAD : SENT_RULE_HEAD}</h2><p class="sc-lead" style="text-align:center">${body}</p>`;
}
const sentFoot = (m: SignInModel): Markup => (!m.error_message && !m.offer_email ? html`<p class="sc-sent-foot" style="margin:14px 0 0;font-size:13px;line-height:1.5;color:#888;text-align:center">${m.sent_to || m.sent_via === "email" ? SENT_EMAIL_FOOT : SENT_RULE_FOOT}</p>` : html``);

function signInBody(m: SignInModel): Markup {
  const noFieldErrors = !m.field_errors.contact && !m.field_errors.code;
  const smsPaused = m.error_code === "sms_paused" || m.error_code === "sms_unavailable";
  const expired = m.error_code === "code_expired" || m.error_code === "code_burned";
  const smsCode = !m.sent_to && !m.sent_via; // a typed mobile whose code went by text
  const orders = m.next === "orders"; // the closed-store portal's sign-in (src/views/sante/portal.ts) alone sets it
  const icon = html`<div class="sc-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/></svg></div>`;
  if (m.step === "code") {
    return html`<div class="sc-card">
${icon}
${m.error_message || m.offer_email || expired ? html`<h1>Enter your OTP</h1>` : ""}
${smsPaused ? html`<div class="note warn" role="alert"><b>${m.error_message}</b>${m.hint ? html`<br>${m.hint}` : ""}</div>`
  : expired ? html`<div class="note bad" role="alert">This code is no longer valid. Ask for a new code.</div>`
  : m.error_message && noFieldErrors ? html`<div class="note bad" role="alert">${m.error_message}</div>` : ""}
${m.offer_email ? html`
<div class="note warn">We can email your code.</div>
<form method="post" class="stack" data-pp-busy-msg="Sending OTP&hellip;">
${nextField(m.next)}
<button class="btn" type="submit" data-pp-busy-label="Sending OTP&hellip;" name="action" value="email">Email me a code</button>
</form>` : expired ? html`
<form method="post" class="stack" data-pp-busy-msg="Sending OTP&hellip;">
${nextField(m.next)}
${sentField(m)}
<button class="btn" type="submit" data-pp-busy-label="Sending OTP&hellip;" name="action" value="resend">Send a new code</button>
</form>` : html`
${!m.error_message ? whereSent(m) : ""}
<form method="post" class="sc-otp" data-pp-otp data-pp-busy-msg="Verifying your code&hellip;" novalidate>
${nextField(m.next)}
<input type="hidden" name="action" value="verify">
${sentField(m)}
<input type="hidden" name="code" value="">
<div class="otp-boxes">${[1, 2, 3, 4, 5, 6].map((i) => html`<input class="otp-box${m.field_errors.code ? " is-invalid" : ""}" id="si-code-${i}" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="${i === 1 ? "one-time-code" : "off"}" aria-label="Digit ${i} of 6">`)}</div>
${m.field_errors.code ? html`<p class="pp-mb-error" role="alert">${m.field_errors.code}</p>` : ""}
<button class="btn" type="submit" data-pp-busy-label="Verifying&hellip;">${orders ? "Track My Orders" : "Log in to My Account"}</button>
</form>`}
${!m.offer_email && !expired ? html`
<div class="sc-alts"><p class="sc-alts-h">Didn&rsquo;t receive the OTP?</p><div class="sc-alts-row">
<form method="post" data-pp-busy-msg="Sending OTP&hellip;">
${nextField(m.next)}
${sentField(m)}
<button class="btn ghost sc-alt" type="submit" data-pp-busy-label="Sending OTP&hellip;" name="action" value="resend"${m.email_in ? html` disabled data-pp-count="${m.email_in}"` : ""}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg><span>${smsCode ? "Resend by SMS" : "Send a new code"}<b data-pp-count-label>${m.email_in ? ` (${m.email_in}s)` : ""}</b></span></button>
</form>
${m.email_after && !m.sent_via ? html`<form method="post" data-pp-busy-msg="Sending OTP&hellip;">
${nextField(m.next)}
${sentField(m)}
<button class="btn ghost sc-alt" type="submit" data-pp-busy-label="Sending OTP&hellip;" name="action" value="email"${m.email_in ? html` disabled data-pp-count="${m.email_in}"` : ""}><span>Send to my email<b data-pp-count-label>${m.email_in ? ` (${m.email_in}s)` : ""}</b></span></button>
</form>` : ""}
</div></div>` : ""}
${!expired ? sentFoot(m) : ""}
<form method="post" class="sc-center sc-back">
${nextField(m.next)}
<button class="link-btn" type="submit" name="action" value="restart">&larr; Use a different number</button>
</form>
</div>`;
  }
  if (m.step === "username") {
    const f = m.field_errors.username;
    return html`<div class="sc-card">
${icon}
<h1>Activate your account</h1>
${m.username_state ? html`<div class="note bad" role="alert">${m.error_message}</div>${m.username_state === "no_email" ? html`<p class="sc-center"><a class="btn ghost" href="${CYRA_FACEBOOK_URL}" target="_blank" rel="noopener noreferrer">${CYRA_LINK_LABEL}</a></p>` : ""}`
  : m.error_message && !f ? html`<div class="note bad" role="alert">${m.error_message}</div>` : ""}
${m.username_state ? "" : html`<p class="sc-lead">We found your invitation. Enter your TWC username to continue.</p>
<form method="post" data-pp-busy-msg="Sending your code&hellip;">
<input type="hidden" name="action" value="username">
${nextField(m.next)}
<div class="fld">
<label for="username">TWC username</label>
<div class="sc-phone${f ? " bad" : ""}"><input id="username" class="sc-phone-input" type="text" name="username" value="${m.username}" maxlength="80" autocomplete="off" autocapitalize="none" spellcheck="false" required${f ? safe(' aria-invalid="true" aria-describedby="username-msg"') : ""}></div>
${f ? html`<p class="err" id="username-msg" role="alert">${f}</p>` : ""}
</div>
<button class="btn" type="submit" data-pp-busy-label="Sending OTP&hellip;">Send Verification Code</button>
</form>`}
<form method="post" class="sc-center sc-back">
${nextField(m.next)}
<button class="link-btn" type="submit" name="action" value="restart">&larr; Use a different number</button>
</form>
</div>`;
  }
  const cc = countryOf(m.country);
  const fe = m.field_errors.contact;
  const attrs = fe ? safe(' autofocus aria-invalid="true" aria-describedby="contact-msg"') : safe(" autofocus"); /* SIGNIN-AUTOFOCUS-MOBILE (Coach Ed, 2026-12-13): the mobile box takes focus on load, the one page exempt from K6; the ring look is the page's own */
  const input = html`<label for="contact">Mobile number</label>
<div class="sc-phone${fe ? " bad" : ""}"><div class="sc-cc"><select name="country" data-pk-select aria-label="Country">${COUNTRIES.map((c) => html`<option value="${c.iso}" data-dial="${c.dial}" data-min="${String(c.min)}" data-max="${String(c.max)}" data-ph="${c.iso === "PH" ? "9XX XXX XXXX" : "X".repeat(c.max)}"${c.iso === cc.iso ? html` selected` : ""}>${c.name} (+${c.dial})</option>`)}</select></div><input id="contact" class="sc-phone-input" type="tel" name="contact" value="${m.contact}" inputmode="tel" autocomplete="tel-national" placeholder="${cc.iso === "PH" ? "9XX XXX XXXX" : "X".repeat(cc.max)}" maxlength="${String(cc.max + 2)}" required${attrs}></div>`;
  const noEmail = m.username_state === "no_email";
  return html`<div class="sc-card">
${icon}
<h1>${orders ? "Track Your Orders" : "Member Login"}</h1>
${smsPaused ? html`<div class="note warn" role="alert"><b>${m.error_message}</b>${m.hint ? html`<br>${m.hint}` : ""}</div>`
  : noEmail ? html`<div class="note bad" role="alert">${m.error_message}</div><p class="sc-center"><a class="btn ghost" href="${CYRA_FACEBOOK_URL}" target="_blank" rel="noopener noreferrer">${CYRA_LINK_LABEL}</a></p>`
  : m.error_message && noFieldErrors ? html`<div class="note bad" role="alert">${m.error_message}</div>`
  : html`<p class="sc-lead">Enter the mobile number you registered with to log in to your member dashboard. We&rsquo;ll send a one-time code to it &mdash; no password needed.</p>`}
<form method="post" data-pp-busy-msg="Sending your code&hellip;">
<input type="hidden" name="action" value="request">
${nextField(m.next)}
<div class="fld">
${input}
${fe ? html`<p class="err" id="contact-msg" role="alert">${fe}</p>` : ""}
</div>
<button class="btn" type="submit" data-pp-busy-label="Sending OTP&hellip;">Send Verification Code</button>
</form>
</div>`;
}

export const SIGN_IN_SCRIPTS = ["js/pack-otp.js", "js/pack-busy.js", "js/pack-code-timer.js"];

/** `head`: the link preview tags of the member site's sign-in page (src/lib/seo.ts). */
export function signInDocument(v: Chrome, m: SignInModel, head?: Markup): Markup {
  const picker = m.step === "contact";
  return memberDocument(v, {
    title: m.next === "orders" ? "Track Your Orders" : "Member Login",
    member: null,
    current: "",
    content: signInBody(m),
    head,
    scripts: picker ? [...SIGN_IN_SCRIPTS, "js/phone-box.js", "js/pack-select.js", "js/signin-country.js"] : SIGN_IN_SCRIPTS, // the country picker (the house dropdown) and the mobile box
    styles: picker ? ["css/pack-select.css", "css/signin-country.css"] : ["css/signin-country.css"], // the code and username steps too: the K6 focus look of the boxes
  });
}

/* ---- the dashboard home ------------------------------------------------------------------------ */

/** The Home: the customer-first sections in `body` (src/views/sante/member-home.ts). There is no hero: the welcome line is the first thing in `body`. */
export function homeDocument(v: Chrome, memberName: string, body: Markup = html``, scripts: string[] = [], styles: string[] = []): Markup {
  const content = html`<div class="pd mh" id="pp-dash-home">
${body}
</div>`;
  return memberDocument(v, { title: "Home", member: memberName, current: "home", content, scripts: ["js/pack-member-home.js", ...scripts], ...(styles.length ? { styles } : {}) });
}
