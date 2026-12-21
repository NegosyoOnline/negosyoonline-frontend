/* The "Install TWC and the Santé app on your phone" notice (ClickUp z8uq9mwzz3, TWC-HOME-FIX-2, Coach Ed 2026-12-21). The two install popups are phone-only; on a TABLET or a COMPUTER a
   signed-in member who has not yet confirmed TWC or the Santé app sees this one persistent, centred notice instead (house modal pattern: centred at every width, never a bottom sheet).
   It lists only what is still open, each item with its own "I already did this" button that posts to the same confirm route as the phone popup (/dashboard/twc-home/confirm/,
   /dashboard/sante-app/confirm/) and removes the item; when none is left it goes away. The X hides it for this signed-in visit only. The backend flags decide the items
   (twc_home_prompt, sante_app_prompt: owner and staff never get either flag), and here the two are independent of each other.
   Markup only: the behaviour is js/install-notice.js (no inline script), the look css/install-notice.css. */
import { html, type Markup } from "../../lib/html.ts";

export const NOTICE_TITLE = "Install TWC and the Santé app on your phone";
export const NOTICE_LINE = "Open this dashboard on your phone, then finish the steps below.";
export const NOTICE_TWC = "Add TWC to your Home Screen";
export const NOTICE_SANTE = "Install the Santé Mobile App";
export const NOTICE_DONE = "I already did this";
export const NOTICE_CLOSE = "Close";
export const NOTICE_ERROR = "We couldn't save that. Please try again.";
export const NOTICE_TWC_PATH = "/dashboard/twc-home/confirm/";
export const NOTICE_SANTE_PATH = "/dashboard/sante-app/confirm/";
export const NOTICE_STYLE = "css/install-notice.css";
export const NOTICE_SCRIPT = "js/install-notice.js";

/** `session` is a per-sign-in value (not the token, see src/lib/app-prompt.ts) the X remembers; `twc` and `sante` say which items are still open. */
export type InstallNotice = { session: string; twc: boolean; sante: boolean };

const X = html`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

function item(key: "twc" | "sante", label: string, confirmPath: string): Markup {
  return html`<li class="in-item" data-install-item="${key}" data-confirm-path="${confirmPath}"><span class="in-name">${label}</span><button type="button" class="in-btn" data-install-done>${NOTICE_DONE}</button></li>`;
}

/** The notice, hidden until the script has checked that this visit did not already close it. */
export function installNoticeMarkup(n: InstallNotice): Markup {
  return html`<div class="in-back" data-install-notice data-session="${n.session}" data-error="${NOTICE_ERROR}" hidden>
<div class="in-dlg" role="dialog" aria-modal="true" aria-labelledby="in-title" aria-describedby="in-line" tabindex="-1" data-install-notice-dialog>
<button type="button" class="in-x" aria-label="${NOTICE_CLOSE}" data-install-notice-close>${X}</button>
<h2 id="in-title" class="in-title">${NOTICE_TITLE}</h2>
<p id="in-line" class="in-line">${NOTICE_LINE}</p>
<ul class="in-list">${n.twc ? item("twc", NOTICE_TWC, NOTICE_TWC_PATH) : ""}${n.sante ? item("sante", NOTICE_SANTE, NOTICE_SANTE_PATH) : ""}</ul>
<p class="in-err" role="alert" data-install-notice-error hidden></p>
</div>
</div>`;
}
