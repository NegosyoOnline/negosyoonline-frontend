/* The J&T Express Philippines public tracking link (ClickUp z8uq9mte73, gap 5). Only J&T numbers become a link; every other courier stays plain text.
   URL format VERIFIED 2026-12-14 from J&T PH's own public site (https://www.jtexpress.ph/js/chunk-common.*.js): the route `trajectoryQuery` reads
   `$route.query.waybillNo` and runs the search at once. No API call, no login. If J&T changes it, change JNT_TRACK_URL only. */
import { html, type Markup } from "./html.ts";

export const JNT_TRACK_URL = "https://www.jtexpress.ph/trajectoryQuery?waybillNo=";

/** True for the courier names the store records for J&T ("J&T", "J&T Express", "JNT"). */
export function isJnt(courier: string | null | undefined): boolean {
  return /^\s*(j\s*&\s*t|jnt)(?![a-z0-9])/i.test(courier ?? "");
}

/** The tracking number as it is shown: a link to J&T's tracking page for a J&T parcel (new tab, noopener), plain escaped text otherwise. */
export function trackingText(courier: string | null | undefined, tracking: string): Markup {
  if (!tracking) return html``;
  if (!isJnt(courier)) return html`${tracking}`;
  return html`<a class="mh-track-link" href="${JNT_TRACK_URL + encodeURIComponent(tracking.trim())}" target="_blank" rel="noopener noreferrer">${tracking}</a>`;
}
