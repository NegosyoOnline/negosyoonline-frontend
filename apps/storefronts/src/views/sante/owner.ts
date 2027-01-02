/* The store owner's pages inside the Santé Dashboard (ClickUp z8uq9mpr5g, S0 of the sales menus; z8uq9mptz0, S1: Orders). The page is a frame with the
   same element ids as the dash Orders (view-pack-orders, po-body): the screens are drawn by the
   scripts ported from the approved dash UI (apps/dash pack-orders.js, shop-orders.js, registrations.js) into public/assets/sante/js/store-*.js,
   and they reach Django only through the owner shim (owner-dash.js) and the proxy /dashboard/store/api/. No inline script. */
import { asset, barangaysUrl } from "../../lib/assets.ts";
import { html, type Markup } from "../../lib/html.ts";
import { ZIP_PATH } from "./address-picker.ts";
import { EMPTY_FRAME, STORE_CONTACTS_PATH, STORE_EMAIL_PATH, STORE_INBOX_PATH, STORE_PROSPECTS_LABEL, STORE_PROSPECTS_PATH, STORE_SMS_PATH, partnershipFrame, storeCard, type Frame } from "./partnership.ts";
export { STORE_CONTACTS_PATH, STORE_EMAIL_PATH, STORE_INBOX_PATH, STORE_PROSPECTS_LABEL, STORE_PROSPECTS_PATH, STORE_SMS_PATH };

export const STORE_ORDERS_PATH = "/dashboard/store-orders/";
/** The dash tokens and shared pieces under .sms-app first, then the Orders sheet. */
export const OWNER_STYLES = ["css/pack-sms-base.css", "css/pack-picker.css", "css/pack-select.css", "css/pack-combo.css", "css/contact-editor.css", "css/pack-store-orders.css"];
/** The load order matters: the shim first, the registration piece before the Package screen that asks for them, the boot script last.
    ORDERS-PAGE-REWORK (z8uq9mq7zw) took Product Orders (store-shop-orders.js) off this page; the Affiliate Shop (LEGACY-AFFILIATES-AND-AFFILIATE-SHOP part B) put it back as a section of its own. ONE-ORDERS-LIST (z8uq9mqquh, Coach Ed 2026-12-08):
    the section and the Shop settings card are gone from this page; store-shop-orders.js only feeds its rows and dialogs to store-pack-orders.js (one table). The Shop settings are the store owner's, in the NegosyoOnline dashboard (not in this app). */
export const OWNER_SCRIPTS = ["js/owner-dash.js", "js/store-activation-cards.js", "js/store-registrations.js", "js/pack-select.js", "js/pack-address.js", "js/order-address.js", "js/contact-editor.js", "js/order-contact.js", "js/store-payment-problems.js", "js/store-pack-orders.js", "js/store-shop-orders.js", "js/store-boot.js"]

/** The data files and ZIP route of the address picker (the buyer pages' own; /checkout/zip/ needs only the store host, so a signed-in dashboard page can reach it). Read by order-address.js from this
    frame; it is not a data-pp-address element, so pack-address.js never starts on the frame itself. */
export function addressPickerData(): Markup {
  return html`data-ph-provinces="${asset("data/provinces.json")}" data-ph-cities="${asset("data/city-mun.json")}" data-ph-barangays="${barangaysUrl()}" data-zip-url="${ZIP_PATH}"`;
}

export function storeOrdersContent(): Markup {
  return html`<div class="sms-app so-orders" id="pp-dash-store-orders" data-owner-page="orders" ${addressPickerData()}>
<section class="view" id="view-orders" data-md-page="store-orders">
  <div id="view-pack-orders" aria-live="polite">
    <header class="view-head"><p class="dash-eyebrow">Orders</p><h1 id="h-orders" tabindex="-1">Orders</h1><p class="view-sub" id="po-sub" hidden></p></header>
    <div id="po-body" aria-busy="true"><p class="sms-boot">Loading…</p></div>
  </div>
  <div id="po-dlg-slot"></div>
</section>
<div id="so-dlg-slot"></div>
<noscript><p class="sms-boot">Orders need JavaScript. Please turn it on to use this page.</p></noscript>
</div>`;
}

/* Store Contacts (ClickUp z8uq9mpu7e, S2 of the sales menus). Since PARTNER-UI-UPDATE-1-FIX-1 (F4) it is the store owner's My Team tab of the Partnership page (one My Team item);
   /dashboard/partnership/store-contacts/ redirects to /dashboard/partnership/#team. The screens are drawn by public/assets/sante/js/store-contacts.js, ported from apps/dash
   contacts.js, through the same shim and proxy. */
export const CONTACTS_STYLES = ["css/pack-sms-base.css", "css/pack-store-contacts.css", "css/contact-editor.css"];
export const CONTACTS_SCRIPTS = ["js/owner-dash.js", "js/phone-box.js", "js/contact-editor.js", "js/store-contacts.js", "js/store-contacts-boot.js"];
/** The Legacy Distributor menu item of the Partnership page (ClickUp z8uq9mq99c): its sheet and script load only for the account the backend allows (capabilities.legacy_distributor); the shim is already on the page. */
export const LEGACY_STYLES = ["css/pack-store-distributors.css"];
export const LEGACY_SCRIPTS = ["js/store-distributors.js"];
/** A distributor's My Team (DIST-MY-TEAM-EXACT-COPY, ClickUp z8uq9mqqqe): the owner's screen, unchanged: only its calls differ, going to the SMS proxy
    (her own contacts and paid referrals) through the shim's data-owner-api. */
export const OWN_CONTACTS_API = "/dashboard/sms/api";
export function storeContactsScreen(own = false): Markup {
  return html`<div class="sms-app so-contacts" id="pp-dash-store-contacts" data-owner-page="contacts"${own ? html` data-owner-api="${OWN_CONTACTS_API}"` : ""}>
<section class="view" id="view-contacts" aria-labelledby="h-contacts" data-sample="${asset("data/contacts-sample.csv")}">
  <h1 class="bl-sr" id="h-contacts" tabindex="-1">Contacts</h1>
  <div id="ct-root" aria-busy="true"><p class="sms-boot">Loading…</p></div>
  <div class="bl-sr" id="ct-live" aria-live="polite"></div>
</section>
<div id="ct-dialog-slot"></div>
<noscript><p class="sms-boot">Contacts needs JavaScript. Please turn it on to use this page.</p></noscript>
</div>`;
}

/* Store Inbox (ClickUp z8uq9mpu7f, S3 of the sales menus): a tab of the Partnership page at /dashboard/partnership/store-inbox/, owner only. The screens are drawn by
   public/assets/sante/js/store-inbox.js and store-inbox-comments.js (ported from apps/dash inbox.js and inbox-comments.js), through the same shim and proxy; the page
   has the dash's ids (view-inbox, ib-root, ib-live). The sheets are the Inbox look the Store SMS page already carries (pack-sms.css) and a small one of its own. */
/* EMAIL-MARKETING-DECISIONS (ClickUp z8uq9mrxen, Coach Ed 2026-12-11): this is now the owner's Inbox, Partnership > Inbox: ONE inbox with a tab per platform, SMS | Email | Messenger (Messenger only where the server says messenger_available, z8uq9myugw) (store-inbox-hub.js starts
   store-inbox.js in its "sms" or "email" mode behind the tabs; each tab shows only while its platform is open). The old website chat and Facebook comments of this page stay in store-inbox.js and
   store-inbox-comments.js but this page no longer loads or reaches them. The sheets are the SMS Marketing page's (the Inbox look and the select-and-close bar) and the email sheet's. */
export const INBOX_STYLES = ["css/pack-partnership.css", "css/pack-sms-base.css", "css/pack-sms.css", "css/pack-store-inbox.css", "css/pack-store-sms.css", "css/pack-store-email.css", "css/contact-editor.css"];
/** The load order matters: the shim first, the SMS and email pieces before the Inbox that reads them, the hub that starts it after it, the boot script last. */
export const INBOX_SCRIPTS = ["js/owner-dash.js", "js/quick-reply.js", "js/store-sms-text.js", "js/store-email-compose.js", "js/phone-box.js", "js/contact-editor.js", "js/store-inbox.js", "js/store-inbox-hub.js", "js/store-inbox-boot.js"];

/* The combined Inbox (ClickUp z8uq9n1kk7): the member site's store owner, only while STOREFRONT_COMBINED_INBOX is on (decided in src/lib/owner-flow.ts). The same
   Inbox page with no tab row: one channel button, three header icons (drawn into #cb-tools by js/store-inbox-screens.js) and the SMS, Email Marketing and Messenger
   screens inside the card. The order matters as above: the screens' pieces before the screens, the list of screens before the hub, the boot script last. */
export const COMBINED_INBOX_STYLES = [...INBOX_STYLES, "css/pack-store-inbox-all.css"];
export const COMBINED_INBOX_SCRIPTS = [...INBOX_SCRIPTS.slice(0, INBOX_SCRIPTS.indexOf("js/store-inbox-hub.js")), "js/store-sms-bulk.js", "js/store-sms-schedule.js", "js/store-sms.js", "js/store-email-bulk.js",
  "js/store-email-schedule.js", "js/store-email.js", "js/store-inbox-screens.js", "js/store-inbox-marketing.js", "js/store-inbox-messenger.js",
  "js/store-inbox-msg-kit.js", "js/store-inbox-reply.js", "js/store-inbox-broadcast.js", "js/store-inbox-schedule.js",
  ...INBOX_SCRIPTS.slice(INBOX_SCRIPTS.indexOf("js/store-inbox-hub.js"))];

export function storeInboxContent(frame: Frame = EMPTY_FRAME, combined = false): Markup {
  const tools = combined ? html`<div class="cb-tools sms-app" id="cb-tools"></div>` : undefined;
  return partnershipFrame(frame, { page: "store-inbox", active: "inbox", linked: true, body: storeCard("chat", "Inbox", "Texts and emails from your members, in one place", html`<div class="sms-app so-inbox" id="pp-dash-store-inbox" data-owner-page="inbox"${combined ? html` data-combined="1"` : ""}>
<section class="view" id="view-inbox" aria-labelledby="h-inbox">
  <h1 class="bl-sr" id="h-inbox" tabindex="-1">Inbox</h1>
  ${combined ? "" : html`<div id="ss-tabs"></div>
  `}<div id="ib-root"><p class="sms-boot">Loading…</p></div>
  <div class="bl-sr" id="ib-live" aria-live="polite"></div>
</section>
<noscript><p class="sms-boot">Inbox needs JavaScript. Please turn it on to use this page.</p></noscript>
</div>`, tools) });
}

/* SMS Marketing (ClickUp z8uq9mpued S4; PARTNER-UI-UPDATE-1-FIX-2 G4): a tab of the Partnership page at /dashboard/partnership/store-sms/, owner only, with the layout and functions of the dash's SMS Marketing.
   The Inbox, Bulk SMS, Schedule SMS and Settings screens are drawn by public/assets/sante/js/store-sms.js with store-inbox.js and store-sms-text.js (ported from apps/dash inbox.js and inbox-sms.js),
   store-sms-bulk.js and store-sms-schedule.js (from inbox-bulk.js and inbox-schedule.js), through the same shim and proxy; the page has the dash's ids (view-inbox, ib-root, ib-live). */
export const SMS_STYLES = ["css/pack-partnership.css", "css/pack-sms-base.css", "css/pack-sms.css", "css/pack-store-inbox.css", "css/pack-store-sms.css"];
/** The load order matters: the shim first, the Bulk SMS helpers before the Schedule SMS screen that asks for them, both before the page shell, the boot script last. The texts' Inbox moved to Partnership > Inbox (EMAIL-MARKETING-DECISIONS). */
export const SMS_SCRIPTS = ["js/owner-dash.js", "js/store-sms-bulk.js", "js/store-sms-schedule.js", "js/store-sms.js", "js/store-sms-boot.js"];

/* Email Marketing (ClickUp z8uq9mrxen, EMAIL-MARKETING-MENU): a tab of the Partnership page at /dashboard/partnership/store-email/, owner only, the shape of SMS Marketing: Bulk (the default), Schedule, Setting.
   store-email.js draws the tabs and the Setting card around store-email-bulk.js and store-email-schedule.js, through the same shim and proxy (the house dropdown is the one store-inbox.js exports); the page has the dash's ids. */
export const EMAIL_STYLES = ["css/pack-partnership.css", "css/pack-sms-base.css", "css/pack-sms.css", "css/pack-store-inbox.css", "css/pack-store-sms.css", "css/pack-store-email.css"];
export const EMAIL_SCRIPTS = ["js/owner-dash.js", "js/store-inbox.js", "js/store-email-bulk.js", "js/store-email-schedule.js", "js/store-email.js", "js/store-email-boot.js"];

export function storeEmailContent(frame: Frame = EMPTY_FRAME): Markup {
  return partnershipFrame(frame, { page: "store-email", active: "email", linked: true, body: storeCard("mail", "Email Marketing", "Send bulk email, schedule emails and set up your store's sender", html`<div class="sms-app so-email" id="pp-dash-store-email" data-owner-page="email">
<section class="view" id="view-inbox" aria-labelledby="h-inbox">
  <h1 class="bl-sr" id="h-inbox" tabindex="-1">Email Marketing</h1>
  <div id="ss-tabs"></div>
  <div id="ib-root"><p class="sms-boot">Loading…</p></div>
  <div class="bl-sr" id="ib-live" aria-live="polite"></div>
</section>
<noscript><p class="sms-boot">Email Marketing needs JavaScript. Please turn it on to use this page.</p></noscript>
</div>`) });
}

export function storeSmsContent(frame: Frame = EMPTY_FRAME): Markup {
  return partnershipFrame(frame, { page: "store-sms", active: "sms", linked: true, body: storeCard("chat", "SMS Marketing", "Send Bulk SMS, schedule texts and set up your store's texting", html`<div class="sms-app so-sms" id="pp-dash-store-sms" data-owner-page="sms">
<section class="view" id="view-inbox" aria-labelledby="h-inbox">
  <h1 class="bl-sr" id="h-inbox" tabindex="-1">SMS Marketing</h1>
  <div id="ss-tabs"></div>
  <div id="ib-root"><p class="sms-boot">Loading…</p></div>
  <div class="bl-sr" id="ib-live" aria-live="polite"></div>
</section>
<noscript><p class="sms-boot">SMS Marketing needs JavaScript. Please turn it on to use this page.</p></noscript>
</div>`) });
}

/* ---- S5: the store owner's Prospect List (ClickUp z8uq9mpu7g). Since PARTNER-UI-UPDATE-1-FIX-1 it is the Prospects tab of the Partnership page for the store owner (one Prospects menu item);
   /dashboard/partnership/store-prospects/ redirects to /dashboard/partnership/#prospects. ---- */
export const PROSPECTS_STYLES = ["css/pack-sms-base.css", "css/pack-store-prospects.css"];
/** The shim first, then the list (ported from the dash journey.js), the start last. */
export const PROSPECTS_SCRIPTS = ["js/owner-dash.js", "js/store-prospects.js", "js/store-prospects-boot.js"];

/** The list's frame has the dash's own ids (view-journey, jr-root, jr-live); the list is drawn by js/store-prospects.js. `storeName` is the mail subject of the Email popup. */
export function storeProspectsScreen(storeName: string): Markup {
  return html`<div class="sms-app jr-page" id="pp-dash-store-prospects" data-owner-page="prospects">
<section class="view" id="view-journey" aria-labelledby="h-journey" data-md-page="store-prospects">
  <h1 class="bl-sr" id="h-journey" tabindex="-1">Prospects</h1>
  <div class="jr-root" id="jr-root" data-store-name="${storeName}" aria-busy="true"><p class="sms-boot">Loading…</p></div>
  <div class="bl-sr" id="jr-live" aria-live="polite"></div>
</section>
<noscript><p class="sms-boot">The Prospect List needs JavaScript. Please turn it on to use this page.</p></noscript>
</div>`;
}
