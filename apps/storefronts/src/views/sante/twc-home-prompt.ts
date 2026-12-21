/* The "Add TWC to your Home Screen" popup (ClickUp z8uq9mwzz3, TWC-HOME-SCREEN-PROMPT; TWC-HOME-FIX-2, Coach Ed 2026-12-21). PHONE ONLY (iPhone or Android phone): a tablet or computer
   gets the separate notice in install-notice.ts instead. A signed-in dashboard member sees it until they confirm ("I already added it", saved by Django per member); it comes before
   the Santé app popup (src/lib/app-prompt.ts decides the order). The X hides it for this signed-in visit only. ONE how-to video for iPhone and Android (Bunny Stream embed, portrait 9:16)
   on the left; on the right the title, line and the buttons. The device is detected, there is no iPhone / Android choice: iPhone has "I already added it" (Apple has no web install
   API); Android has "Install app" (one-tap browser install, shown by the script only when the browser offers it) and "I already added it" (primary when it does not).
   Markup only: the behaviour is js/twc-home-prompt.js (no inline script), the look css/twc-home-prompt.css (centred at every width, never a bottom sheet). */
import { html, type Markup } from "../../lib/html.ts";

export const TWC_HOME_TITLE = "Add TWC to your Home Screen";
export const TWC_HOME_LINE = "Open the TWC Dashboard in one tap, like an app. Watch how, then tap the button below.";
export const TWC_HOME_LINE_ANDROID = "Open the TWC Dashboard in one tap, like an app. Tap Install app below.";
export const TWC_HOME_STEPS_ANDROID = "Tap the menu (⋮) at the top right, then Install app or Add to Home screen.";
export const TWC_HOME_HAVE = "I already added it";
export const TWC_HOME_INSTALL = "Install app";
export const TWC_HOME_CLOSE = "Close";
export const TWC_HOME_ERROR = "We couldn't save that. Please try again.";
export const TWC_HOME_PLACEHOLDER = "How-to video coming soon";
export const TWC_HOME_VIDEO_TITLE = "How to add TWC to your Home Screen";
export const TWC_HOME_CONFIRM_PATH = "/dashboard/twc-home/confirm/";
export const TWC_HOME_STYLE = "css/twc-home-prompt.css";
export const TWC_HOME_SCRIPT = "js/twc-home-prompt.js";

/** `next` is true when the Santé app popup is due once this one is confirmed: the page then reloads after the confirm so that popup shows at once.
    `video` is the Bunny Stream embed address (src/lib/env.ts twcHomeVideoEmbed), "" for none: the 9:16 frame then holds the placeholder panel. */
export type TwcHomePrompt = { session: string; device: "ios" | "android"; next: boolean; video?: string };

const X = html`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

/** The popup, hidden until the script has checked that this visit did not already close it (or that the page is not the installed Home Screen app). */
export function twcHomeMarkup(p: TwcHomePrompt): Markup {
  const android = p.device === "android";
  const frame = p.video
    ? html`<iframe class="th-video" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" src="${p.video}" allow="accelerometer;gyroscope;autoplay;encrypted-media;picture-in-picture;fullscreen;" allowfullscreen="true" title="${TWC_HOME_VIDEO_TITLE}" data-twc-home-video></iframe>`
    : html`<div class="th-ph" data-twc-home-placeholder>${TWC_HOME_PLACEHOLDER}</div>`;
  return html`<div class="th-back" data-twc-home data-session="${p.session}" data-device="${p.device}"${p.next ? " data-next" : ""} data-confirm-path="${TWC_HOME_CONFIRM_PATH}" data-error="${TWC_HOME_ERROR}" hidden>
<div class="th-dlg" role="dialog" aria-modal="true" aria-labelledby="th-title" aria-describedby="th-line" tabindex="-1" data-twc-home-dialog>
<button type="button" class="th-x" aria-label="${TWC_HOME_CLOSE}" data-twc-home-close>${X}</button>
<div class="th-body">
<div class="th-stage"><div class="th-frame">${frame}</div></div>
<div class="th-side">
<h2 id="th-title" class="th-title">${TWC_HOME_TITLE}</h2>
<p id="th-line" class="th-line">${android ? TWC_HOME_LINE_ANDROID : TWC_HOME_LINE}</p>${android ? html`
<p class="th-steps" role="status" data-twc-home-steps hidden>${TWC_HOME_STEPS_ANDROID}</p>` : ""}
<p class="th-err" role="alert" data-twc-home-error hidden></p>
<div class="th-actions">${android ? html`<button type="button" class="th-btn th-btn-primary" data-twc-home-install>${TWC_HOME_INSTALL}</button><button type="button" class="th-link" data-twc-home-have>${TWC_HOME_HAVE}</button>` : html`<button type="button" class="th-btn th-btn-primary" data-twc-home-have>${TWC_HOME_HAVE}</button>`}</div>
</div>
</div>
</div>
</div>`;
}
