/* The "Get the Santé Mobile App" popup (ClickUp z8uq9mwyub, SANTE-APP-INSTALL-PROMPT, Coach Ed 2026-12-21). Santé members and distributors see it on the signed-in
   member pages until they confirm they have the app ("I already have the app", saved by Django per member). The X hides it for this signed-in visit only.
   Markup only: the behaviour is js/sante-app-prompt.js (no inline script), the look css/sante-app-prompt.css (centred at every width, never a bottom sheet). */
import { asset } from "../../lib/assets.ts";
import { html, type Markup } from "../../lib/html.ts";
import { deviceLinks, type AppLinks } from "./app-links.ts";

export const APP_PROMPT_TITLE = "Get the Santé Mobile App";
export const APP_PROMPT_LINE = "Your Santé orders are placed in the Santé Mobile App. Install it on your phone so you're ready to order.";
export const APP_PROMPT_INSTALL = "Install the Santé app";
export const APP_PROMPT_HAVE = "I already have the app";
export const APP_PROMPT_CLOSE = "Close";
export const APP_PROMPT_ERROR = "We couldn't save that. Please try again.";
export const APP_PROMPT_ICON = "img/sante-app-store-icon.png";
export const APP_PROMPT_APP_NAME = "Sante Barley";
export const APP_PROMPT_APP_SUB = "Sante Barley Fitness Products";
export const APP_PROMPT_GET = "Get";
export const APP_PROMPT_CONFIRM_PATH = "/dashboard/sante-app/confirm/";

export type InstallLink = { href: string; label: string };

/** What a member page needs to draw the popup: `session` is a per-sign-in value (not the token, see src/lib/app-prompt.ts) the X remembers, `installs` the install button(s). */
export type AppPrompt = {
  session: string;
  /** Draw the Santé app popup (a phone only, and false while the TWC Home Screen popup comes first). */
  sante: boolean;
  installs: InstallLink[];
  /** Set when the TWC Home Screen popup (src/views/sante/twc-home-prompt.ts) is to be drawn (a phone only): the X value of that popup, the detected device, and the video's embed address. */
  twc?: { session: string; device: "ios" | "android"; next: boolean; video: string; hint?: "ios" | "other"; stream?: { src: string; poster: string; hls: string } };
  /** Set on a tablet or computer while TWC or the Santé app is still unconfirmed: the one notice that sends the member to their phone (src/views/sante/install-notice.ts). Never set with `sante` or `twc`. */
  notice?: { session: string; twc: boolean; sante: boolean };
};

/** The install link(s) for this device, from the same logic as the product page order button (deviceLinks): one link is "Install the Santé app";
    both store links (a desktop visitor with no fallback link) are "App Store" and "Google Play"; no link, no button. */
export function installLinks(apps: AppLinks, userAgent: string): InstallLink[] {
  const links = deviceLinks(apps, userAgent);
  if (links.length === 1) return [{ href: links[0].href, label: APP_PROMPT_INSTALL }];
  return links.map((l) => ({ href: l.href, label: l.store === "ios" ? "App Store" : "Google Play" }));
}

export const APP_PROMPT_STYLE = "css/sante-app-prompt.css";
export const APP_PROMPT_SCRIPT = "js/sante-app-prompt.js";

const X = html`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

/** The popup, hidden until the script has checked that this visit did not already close it. */
export function appPromptMarkup(p: AppPrompt): Markup {
  return html`<div class="ap-back" data-app-prompt data-session="${p.session}" data-confirm-path="${APP_PROMPT_CONFIRM_PATH}" data-error="${APP_PROMPT_ERROR}" hidden>
<div class="ap-dlg" role="dialog" aria-modal="true" aria-labelledby="ap-title" aria-describedby="ap-line" tabindex="-1" data-app-prompt-dialog>
<button type="button" class="ap-x" aria-label="${APP_PROMPT_CLOSE}" data-app-prompt-close>${X}</button>
<h2 id="ap-title" class="ap-title">${APP_PROMPT_TITLE}</h2>
<p id="ap-line" class="ap-line">${APP_PROMPT_LINE}</p>
<p class="ap-err" role="alert" data-app-prompt-error hidden></p>
<div class="ap-actions">
${p.installs.length ? html`<div class="ap-card" data-app-prompt-card>
<img class="ap-icon" src="${asset(APP_PROMPT_ICON)}" width="60" height="60" alt="">
<div class="ap-meta"><span class="ap-name">${APP_PROMPT_APP_NAME}</span><span class="ap-sub">${APP_PROMPT_APP_SUB}</span></div>
<div class="ap-gets">${p.installs.map((l) => html`<a class="ap-get" href="${l.href}" target="_blank" rel="noopener" data-app-prompt-install>${l.label === APP_PROMPT_INSTALL ? APP_PROMPT_GET : l.label}</a>`)}</div>
</div>` : ""}
<button type="button" class="ap-link" data-app-prompt-have>${APP_PROMPT_HAVE}</button>
</div>
</div>
</div>`;
}
