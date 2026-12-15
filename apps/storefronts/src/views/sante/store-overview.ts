/* The store owner's Overview in the Command Center (ClickUp z8uq9m92fv, step 2e). A frame with the dash Overview's element ids (h-overview, ov-body); the screen is drawn by
   public/assets/sante/js/store-overview.js, ported from apps/dash dashboard.js (the Overview only). The page makes no API call (the dash has no Overview data API). No inline script. */
import { html, type Markup } from "../../lib/html.ts";

export const STORE_OVERVIEW_PATH = "/dashboard/command-center/overview/";
export const STORE_OVERVIEW_STYLES = ["css/pack-sms-base.css", "css/pack-store-overview.css"];
export const STORE_OVERVIEW_SCRIPTS = ["js/store-overview.js"];

/** The first word of the member's name for the greeting; the store name (the owner area's own: the site's display name) for the eyebrow. */
export function storeOverviewContent(args: { memberName: string; storeName: string }): Markup {
  const first = args.memberName.trim().split(/\s+/)[0] ?? "";
  return html`<div class="sms-app co-ov" id="pp-dash-store-overview" data-owner-page="overview" data-first-name="${first}" data-store="${args.storeName}">
<section class="view" id="view-overview" aria-labelledby="h-overview">
  <header class="view-head"><p class="dash-eyebrow" id="ov-eyebrow">Overview</p><h1 id="h-overview" tabindex="-1">Overview</h1></header>
  <div id="ov-body" aria-busy="true"><p class="sms-boot">Loading…</p></div>
</section>
<noscript><p class="sms-boot">The Overview needs JavaScript. Please turn it on to use this page.</p></noscript>
</div>`;
}
