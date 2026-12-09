/* The 12.12 Santé Membership Upgrade block at the top of the affiliate Home (ClickUp z8uq9mrcv8). Same pieces as the Mega Sale block (views/sante/sale-1212.ts hero(), icon(), the s12 classes of
   css/sale-1212.css): hero banner, countdown panel, yellow pill CTA and note line. The CTA is a real same-tab link to the funnel; no cart, no bundles, no expand. The countdown is ticked by
   js/upgrade-1212.js from the server's clock (data-server-now), never the browser clock alone. Analytics: data-campaign only (the Meta pixel here takes standard events; none is added). */
import { html, type Markup } from "../../lib/html.ts";
import { countdownParts } from "../../lib/sale-1212.ts";
import { UPGRADE_1212 as C, type UpgradePhase } from "../../lib/membership-upgrade-1212.ts";
import { hero, icon } from "./sale-1212.ts";

export const UPGRADE_STYLES = ["css/sale-1212.css", "css/upgrade-1212.css"];
export const UPGRADE_SCRIPTS = ["js/upgrade-1212.js"];
export const upgradeLabel = (phase: UpgradePhase): string => (phase === "before" ? "OFFER STARTS IN:" : "OFFER ENDS IN:");

export function upgradePromo(phase: "before" | "during", now: Date): Markup {
  const target = phase === "before" ? C.starts_at : C.ends_at;
  const p = countdownParts(target, now.getTime());
  const two = (n: number) => String(n).padStart(2, "0");
  const cell = (k: string, n: number, l: string) => html`<div class="s12-cell"><b data-up-${k}>${two(n)}</b><span>${l}</span></div>`;
  return html`<section class="s12 up12" id="up12" aria-labelledby="up12-h" data-campaign="${C.campaign_id}" data-phase="${phase}" data-target="${target}" data-server-now="${now.toISOString()}">
${hero(C.banner, null, { alt: C.alt, heading: `${C.title}: ${C.period_label}`, id: "up12-h" })}
<div class="s12-count">
  <div class="s12-count-l">${icon("calendar", "s12-ico s12-ico-cal")}<div><h3>${C.title}</h3><p>${C.period_label}</p></div></div>
  <div class="s12-count-r">
    <p class="s12-count-label" data-up-label>${upgradeLabel(phase)}</p>
    <div class="s12-blocks" role="timer" aria-live="off" aria-label="${phase === "before" ? "Time until the offer starts" : "Time left in the offer"}">${cell("d", p.d, "Days")}${cell("h", p.h, "Hours")}${cell("m", p.m, "Minutes")}${cell("s", p.s, "Seconds")}</div>
  </div>
</div>
<div class="s12-more">
  <a class="s12-viewbtn" href="${C.cta_url}" data-campaign="${C.campaign_id}" data-up-cta>${icon("userplus", "s12-ico s12-cta-cart")}<span class="s12-cta-t">${C.cta_label}</span>${icon("arrowright", "s12-ico s12-chev")}</a>
  <p class="s12-cta-note">Starting at <strong>${C.cta_note_price}</strong>${C.cta_note_rest}</p>
</div>
</section>`;
}
