/* The store owner's pages inside the Santé Dashboard (ClickUp z8uq9mpr5g, S0 of the sales menus; z8uq9mptz0, S1: Orders). The page is a frame with the
   same element ids as the dash Orders (view-pack-orders, orders-tabs, po-body, mr-root, reg-root, view-shop-orders, so-body): the screens are drawn by the
   scripts ported from the approved dash UI (apps/dash pack-orders.js, shop-orders.js, member-recovery.js, registrations.js) into public/assets/sante/js/store-*.js,
   and they reach Django only through the owner shim (owner-dash.js) and the proxy /dashboard/store/api/. No inline script. */
import { asset } from "../../lib/assets.ts";
import { html, type Markup } from "../../lib/html.ts";
import { PARTNERSHIP_PATH, STORE_CONTACTS_PATH, STORE_INBOX_PATH, STORE_PROSPECTS_LABEL, STORE_PROSPECTS_PATH, STORE_SMS_PATH } from "./partnership.ts";
export { STORE_CONTACTS_PATH, STORE_INBOX_PATH, STORE_PROSPECTS_LABEL, STORE_PROSPECTS_PATH, STORE_SMS_PATH };

export const STORE_ORDERS_PATH = "/dashboard/store-orders/";
/** The dash tokens and shared pieces under .sms-app first, then the Orders sheet. */
export const OWNER_STYLES = ["css/pack-sms-base.css", "css/pack-store-orders.css"];
/** The load order matters: the shim first, the recovery and registrations screens before the Package screen that asks for them, the boot script last. */
export const OWNER_SCRIPTS = ["js/owner-dash.js", "js/store-recovery.js", "js/store-registrations.js", "js/store-pack-orders.js", "js/store-shop-orders.js", "js/store-boot.js"];

export function storeOrdersContent(): Markup {
  return html`<div class="sms-app so-orders" id="pp-dash-store-orders" data-owner-page="orders">
<nav class="set-tabs" id="orders-tabs" aria-label="Orders"><a href="${STORE_ORDERS_PATH}" data-tab="pack" aria-current="page">Package Orders</a><a href="${STORE_ORDERS_PATH}?tab=product" data-tab="product">Product Orders</a><a href="${STORE_ORDERS_PATH}?tab=registrations" data-tab="registrations">Registrations</a></nav>
<section class="view" id="view-orders" data-md-page="store-orders">
  <div id="view-pack-orders" aria-live="polite">
    <header class="view-head"><p class="dash-eyebrow">Orders</p><h1 id="h-orders" tabindex="-1">Orders</h1><p class="view-sub" id="po-sub" hidden></p></header>
    <div id="po-body" aria-busy="true"><p class="sms-boot">Loading…</p></div>
  </div>
  <div id="po-dlg-slot"></div>
  <div id="mr-root" hidden></div>
  <div id="reg-root" hidden></div>
</section>
<section class="view" id="view-shop-orders" hidden>
  <div id="view-product-orders" aria-live="polite">
    <header class="view-head"><p class="dash-eyebrow">Orders</p><h1 id="h-shop-orders" tabindex="-1">Orders</h1><p class="view-sub" id="so-sub" hidden></p></header>
    <div id="so-body" aria-busy="true"><p class="sms-boot">Loading…</p></div>
  </div>
  <div id="so-dlg-slot"></div>
</section>
<noscript><p class="sms-boot">Orders need JavaScript. Please turn it on to use this page.</p></noscript>
</div>`;
}

/* Store Contacts (ClickUp z8uq9mpu7e, S2 of the sales menus): a tab of the Partnership page at /dashboard/partnership/store-contacts/, owner only. The screens are
   drawn by public/assets/sante/js/store-contacts.js, ported from apps/dash contacts.js, through the same shim and proxy. */
export const CONTACTS_STYLES = ["css/pack-partnership.css", "css/pack-sms-base.css", "css/pack-store-contacts.css", "css/pack-store-distributors.css"];
export const CONTACTS_SCRIPTS = ["js/owner-dash.js", "js/store-distributors.js", "js/store-contacts.js", "js/store-contacts-boot.js"];
const PARTNERSHIP_TABS: [string, string][] = [["prospects", "Prospects"], ["team", "My Team"], ["academy", "Academy"], ["media", "Media Library"], ["settings", "Settings"]];
const STORE_TABS: [string, string, string][] = [["contacts", STORE_CONTACTS_PATH, "Store Contacts"], ["inbox", STORE_INBOX_PATH, "Store Inbox"], ["sms", STORE_SMS_PATH, "Store SMS"], ["prospects", STORE_PROSPECTS_PATH, STORE_PROSPECTS_LABEL]];
/** The Partnership tab strip of the owner's Store pages: the Partnership tabs as links, then Store Contacts, Store Inbox, Store SMS and Store Prospect List, the current one active. */
const storeTabs = (current: "contacts" | "inbox" | "sms" | "prospects"): Markup => html`${PARTNERSHIP_TABS.map(([key, label]) => html`<a class="sec-tab" href="${PARTNERSHIP_PATH}#${key}">${label}</a>`)}${STORE_TABS.map(([key, path, label]) => key === current ? html`<a class="sec-tab active" href="${path}" aria-current="page">${label}</a>` : html`<a class="sec-tab" href="${path}">${label}</a>`)}`;

export function storeContactsContent(): Markup {
  return html`<div class="pd md-plain phq" data-md-page="store-contacts">
  <div class="sec-tabs" aria-label="Partnership sections">
    ${storeTabs("contacts")}
  </div>
</div>
<div class="sms-app so-contacts" id="pp-dash-store-contacts" data-owner-page="contacts">
<section class="view" id="view-contacts" aria-labelledby="h-contacts" data-sample="${asset("data/contacts-sample.csv")}" data-dist-sample="${asset("data/distributors-sample.csv")}">
  <h1 class="bl-sr" id="h-contacts" tabindex="-1">Store Contacts</h1>
  <div id="ct-root" aria-busy="true"><p class="sms-boot">Loading…</p></div>
  <div class="bl-sr" id="ct-live" aria-live="polite"></div>
</section>
<div id="ct-dialog-slot"></div>
<noscript><p class="sms-boot">Store Contacts need JavaScript. Please turn it on to use this page.</p></noscript>
</div>`;
}

/* Store Inbox (ClickUp z8uq9mpu7f, S3 of the sales menus): a tab of the Partnership page at /dashboard/partnership/store-inbox/, owner only. The screens are drawn by
   public/assets/sante/js/store-inbox.js and store-inbox-comments.js (ported from apps/dash inbox.js and inbox-comments.js), through the same shim and proxy; the page
   has the dash's ids (view-inbox, ib-root, ib-live). The sheets are the Inbox look the Store SMS page already carries (pack-sms.css) and a small one of its own. */
export const INBOX_STYLES = ["css/pack-partnership.css", "css/pack-sms-base.css", "css/pack-sms.css", "css/pack-store-inbox.css"];
/** The load order matters: the shim first, the Inbox before the comment detail that asks for it, the boot script last. */
export const INBOX_SCRIPTS = ["js/owner-dash.js", "js/store-inbox.js", "js/store-inbox-comments.js", "js/store-inbox-boot.js"];

export function storeInboxContent(): Markup {
  return html`<div class="pd md-plain phq" data-md-page="store-inbox">
  <div class="sec-tabs" aria-label="Partnership sections">
    ${storeTabs("inbox")}
  </div>
</div>
<div class="sms-app so-inbox" id="pp-dash-store-inbox" data-owner-page="inbox">
<section class="view" id="view-inbox" aria-labelledby="h-inbox">
  <h1 class="bl-sr" id="h-inbox" tabindex="-1">Store Inbox</h1>
  <div id="ib-root"><p class="sms-boot">Loading…</p></div>
  <div class="bl-sr" id="ib-live" aria-live="polite"></div>
</section>
<noscript><p class="sms-boot">Store Inbox needs JavaScript. Please turn it on to use this page.</p></noscript>
</div>`;
}

/* Store SMS (ClickUp z8uq9mpued, S4 of the sales menus): a tab of the Partnership page at /dashboard/partnership/store-sms/, owner only. The Bulk SMS and Schedule SMS screens are
   drawn by public/assets/sante/js/store-sms.js with store-sms-bulk.js and store-sms-schedule.js (ported from apps/dash inbox-bulk.js and inbox-schedule.js), through the same
   shim and proxy; the page has the dash's ids (view-inbox, ib-root, ib-live). The sender of the texts is set up on the dash (SMS Settings): this page has no link to it. */
export const SMS_STYLES = ["css/pack-partnership.css", "css/pack-sms-base.css", "css/pack-sms.css", "css/pack-store-sms.css"];
/** The load order matters: the shim first, the Bulk SMS helpers before the Schedule SMS screen that asks for them, both before the page shell, the boot script last. */
export const SMS_SCRIPTS = ["js/owner-dash.js", "js/store-sms-bulk.js", "js/store-sms-schedule.js", "js/store-sms.js", "js/store-sms-boot.js"];

export function storeSmsContent(): Markup {
  return html`<div class="pd md-plain phq" data-md-page="store-sms">
  <div class="sec-tabs" aria-label="Partnership sections">
    ${storeTabs("sms")}
  </div>
</div>
<div class="sms-app so-sms" id="pp-dash-store-sms" data-owner-page="sms">
<section class="view" id="view-inbox" aria-labelledby="h-inbox">
  <h1 class="bl-sr" id="h-inbox" tabindex="-1">Store SMS</h1>
  <div id="ib-root"><p class="sms-boot">Loading…</p></div>
  <div class="bl-sr" id="ib-live" aria-live="polite"></div>
</section>
<noscript><p class="sms-boot">Store SMS needs JavaScript. Please turn it on to use this page.</p></noscript>
</div>`;
}

/* ---- S5: the store owner's Prospect List (ClickUp z8uq9mpu7g), /dashboard/partnership/store-prospects/ ---- */
export const PROSPECTS_STYLES = ["css/pack-partnership.css", "css/pack-sms-base.css", "css/pack-store-prospects.css"];
/** The shim first, then the list (ported from the dash journey.js), the start last. */
export const PROSPECTS_SCRIPTS = ["js/owner-dash.js", "js/store-prospects.js", "js/store-prospects-boot.js"];

/** The frame has the dash's own ids (view-journey, jr-root, jr-live); the list is drawn by js/store-prospects.js. `storeName` is the mail subject of the Email popup. */
export function storeProspectsContent(storeName: string): Markup {
  return html`<div class="pd md-plain phq" data-md-page="store-prospects-tabs">
  <div class="sec-tabs" aria-label="Partnership sections">
    ${storeTabs("prospects")}
  </div>
</div>
<div class="sms-app jr-page" id="pp-dash-store-prospects" data-owner-page="prospects">
<section class="view" id="view-journey" aria-labelledby="h-journey" data-md-page="store-prospects">
  <h1 class="bl-sr" id="h-journey" tabindex="-1">${STORE_PROSPECTS_LABEL}</h1>
  <div class="jr-root" id="jr-root" data-store-name="${storeName}" aria-busy="true"><p class="sms-boot">Loading…</p></div>
  <div class="bl-sr" id="jr-live" aria-live="polite"></div>
</section>
<noscript><p class="sms-boot">The Prospect List needs JavaScript. Please turn it on to use this page.</p></noscript>
</div>`;
}
