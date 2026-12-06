/* The distributor's SMS Marketing pages inside the member dashboard (ClickUp z8uq9mn1rd): /dashboard/sms/ (Inbox), /dashboard/sms/bulk/,
   /dashboard/sms/schedule/ and /dashboard/contacts/. The page is an empty frame; the screens are drawn by the scripts ported from the
   approved dash UI (apps/dash inbox.js, inbox-sms.js, inbox-bulk.js, inbox-schedule.js, contacts.js), loaded from public/assets/sante/js.
   No inline script: the tab the page opens is read from the frame's own data-tab attribute (js/sms-boot.js). */
import { asset } from "../../lib/assets.ts";
import { html, type Markup } from "../../lib/html.ts";

/* The distributor's SMS Marketing is a page of the Partnership frame (PARTNER-UI-UPDATE-1-FIX-1); the old /dashboard/sms/, /bulk/ and /schedule/ addresses redirect to it. */
export const SMS_PATH = "/dashboard/partnership/sms/";
export const SMS_BULK_PATH = "/dashboard/partnership/sms/?tab=bulk";
export const SMS_SCHEDULE_PATH = "/dashboard/partnership/sms/?tab=schedule";
export const SMS_OLD_PATH = "/dashboard/sms/";
export const CONTACTS_PATH = "/dashboard/contacts/";

export type SmsTab = "" | "bulk" | "schedule" | "settings";

export const SMS_STYLES = ["css/pack-sms-base.css", "css/pack-sms.css", "css/pack-contacts.css"];
/** The Partnership frame's sheet first, as the owner's SMS Marketing page has it, then the same screens' sheets. */
export const SMS_PARTNERSHIP_STYLES = ["css/pack-partnership.css", "css/pack-sms-base.css", "css/pack-sms.css", "css/pack-contacts.css", "css/pack-store-inbox.css", "css/pack-store-sms.css"];
/** The load order matters: the helpers first, the Inbox screen after the screens it mounts, the boot script last. */
export const SMS_SCRIPTS = ["js/sms-dash.js", "js/phone-box.js", "js/sms-compose.js", "js/sms-bulk.js", "js/sms-schedule.js", "js/sms-contacts.js", "js/sms-settings.js", "js/sms-inbox.js", "js/sms-boot.js"];
export const CONTACTS_SCRIPTS = ["js/sms-dash.js", "js/phone-box.js", "js/sms-contacts.js", "js/sms-boot.js"];

export const SMS_TITLES: Record<SmsTab, string> = { "": "SMS Marketing", bulk: "Bulk SMS", schedule: "Schedule SMS", settings: "SMS Settings" };

/** The Inbox, Bulk SMS, Schedule SMS and Settings pages: one frame, the tab named in data-tab. */
export function smsContent(tab: SmsTab): Markup {
  return html`<div class="sms-app so-sms">
<section class="view" id="view-inbox" aria-labelledby="h-inbox" data-tab="${tab}">
  <h1 class="bl-sr" id="h-inbox" tabindex="-1">${SMS_TITLES[tab]}</h1>
  <div id="ib-root"><p class="sms-boot">Loading…</p></div>
  <div class="ib-settings" id="ib-settings" hidden><div class="ss-root" id="ds-root"></div></div>
  <div class="bl-sr" id="ib-live" aria-live="polite"></div>
</section>
<div id="ct-dialog-slot"></div>
<noscript><p class="sms-boot">SMS Marketing needs JavaScript. Please turn it on to use this page.</p></noscript>
</div>`;
}

/** Contacts and groups. `data-sample` is the sample CSV's address (with its version), which the script links. */
export function contactsContent(): Markup {
  return html`<div class="sms-app">
<section class="view" id="view-contacts" aria-labelledby="h-contacts" data-sample="${asset("data/contacts-sample.csv")}">
  <h1 class="bl-sr" id="h-contacts" tabindex="-1">Contacts</h1>
  <div id="ct-root" aria-busy="true"><p class="sms-boot">Loading…</p></div>
  <div class="bl-sr" id="ct-live" aria-live="polite"></div>
</section>
<div id="ct-dialog-slot"></div>
<noscript><p class="sms-boot">Contacts need JavaScript. Please turn it on to use this page.</p></noscript>
</div>`;
}
