/* The "Install TWC and the Santé app on your phone" notice (ClickUp z8uq9mwzz3, TWC-HOME-FIX-2 and TWC-HOME-FIX-3, Coach Ed 2026-12-21). The two install popups are phone-only; on a TABLET or a
   COMPUTER a signed-in member who has not yet confirmed TWC or the Santé app sees this one persistent, centred notice instead (house modal pattern: centred at every width, never a bottom sheet).
   It lists only the steps still open, as plain numbered steps, with NO confirm button: the confirmation is made on the phone (the phone popups), and the flags from the API clear the steps.
   The X hides it for this signed-in visit only. The backend flags decide the steps (twc_home_prompt, sante_app_prompt: owner and staff never get either flag), the two independent of each other.
   Markup only: the behaviour is js/install-notice.js (no inline script), the look css/install-notice.css. */
import { html, type Markup } from "../../lib/html.ts";

export const NOTICE_TITLE = "Install TWC and the Santé app on your phone";
export const NOTICE_LINE = "Open this dashboard on your phone and finish these steps there.";
export const NOTICE_TWC = "Add TWC to your Home Screen";
export const NOTICE_SANTE = "Install the Santé Mobile App";
export const NOTICE_CLOSE = "Close";
export const NOTICE_STYLE = "css/install-notice.css";
export const NOTICE_SCRIPT = "js/install-notice.js";

/** `session` is a per-sign-in value (not the token, see src/lib/app-prompt.ts) the X remembers; `twc` and `sante` say which steps are still open. */
export type InstallNotice = { session: string; twc: boolean; sante: boolean };

const X = html`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

function step(label: string): Markup {
  return html`<li class="in-item">${label}</li>`;
}

/** The notice, hidden until the script has checked that this visit did not already close it. */
export function installNoticeMarkup(n: InstallNotice): Markup {
  return html`<div class="in-back" data-install-notice data-session="${n.session}" hidden>
<div class="in-dlg" role="dialog" aria-modal="true" aria-labelledby="in-title" aria-describedby="in-line" tabindex="-1" data-install-notice-dialog>
<button type="button" class="in-x" aria-label="${NOTICE_CLOSE}" data-install-notice-close>${X}</button>
<h2 id="in-title" class="in-title">${NOTICE_TITLE}</h2>
<p id="in-line" class="in-line">${NOTICE_LINE}</p>
<ol class="in-list">${n.twc ? step(NOTICE_TWC) : ""}${n.sante ? step(NOTICE_SANTE) : ""}</ol>
</div>
</div>`;
}
