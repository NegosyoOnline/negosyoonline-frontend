/* The "Add TWC to your Home Screen" popup (ClickUp z8uq9mwzz3, TWC-HOME-SCREEN-PROMPT, Coach Ed 2026-12-21). On any device, every signed-in dashboard member sees it
   until they confirm ("I already added it", saved by Django per member). It comes before the Santé app popup (src/lib/app-prompt.ts decides the order). The X hides it for this
   signed-in visit only. The how-to video (portrait 4:5, ruling TWC-HOME-VIDEO-LAYOUT) is on the left; on the right the title, line, iPhone / Android choice (one video each) and the button.
   Markup only: the behaviour is js/twc-home-prompt.js (no inline script), the look css/twc-home-prompt.css (centred at every width, never a bottom sheet). */
import { html, type Markup } from "../../lib/html.ts";

export const TWC_HOME_TITLE = "Add TWC to your Home Screen";
export const TWC_HOME_LINE = "Open the TWC Dashboard in one tap, like an app. Watch how, then tap the button below.";
export const TWC_HOME_HAVE = "I already added it";
export const TWC_HOME_CLOSE = "Close";
export const TWC_HOME_ERROR = "We couldn't save that. Please try again.";
export const TWC_HOME_PLACEHOLDER = "How-to video coming soon";
export const TWC_HOME_TAB_IOS = "iPhone";
export const TWC_HOME_TAB_ANDROID = "Android";
export const TWC_HOME_CONFIRM_PATH = "/dashboard/twc-home/confirm/";
export const TWC_HOME_STYLE = "css/twc-home-prompt.css";
export const TWC_HOME_SCRIPT = "js/twc-home-prompt.js";

/* HOLD 1: the two how-to videos come from Coach Ed. Put each video's address here when the files arrive (a public https address; the dashboard's media-src
   policy in next.config.ts must then allow its host). An empty slot shows the "How-to video coming soon" panel, never a broken player. */
export const TWC_HOME_VIDEO_IOS = "";
export const TWC_HOME_VIDEO_ANDROID = "";

/** `next` is true when the Santé app popup is due once this one is confirmed: the page then reloads after the confirm so that popup shows at once. */
export type TwcHomePrompt = { session: string; device: "ios" | "android"; next: boolean };

const X = html`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

type Slot = { key: "ios" | "android"; label: string; video: string };

function panel(s: Slot, active: boolean): Markup {
  const body = s.video
    ? html`<video class="th-video" playsinline muted controls preload="metadata" src="${s.video}" aria-label="${s.label} how-to video"></video>`
    : html`<div class="th-ph" data-twc-home-placeholder>${TWC_HOME_PLACEHOLDER}</div>`;
  return html`<div class="th-panel" role="tabpanel" id="th-panel-${s.key}" aria-labelledby="th-tab-${s.key}" data-twc-home-panel="${s.key}"${active ? "" : " hidden"}>${body}</div>`;
}

function tab(s: Slot, active: boolean): Markup {
  return html`<button type="button" class="th-tab" role="tab" id="th-tab-${s.key}" aria-controls="th-panel-${s.key}" aria-selected="${active ? "true" : "false"}" tabindex="${active ? "0" : "-1"}" data-twc-home-tab="${s.key}">${s.label}</button>`;
}

/** The popup, hidden until the script has checked that this visit did not already close it (or that the page is not the installed Home Screen app). */
export function twcHomeMarkup(p: TwcHomePrompt, videos: { ios: string; android: string } = { ios: TWC_HOME_VIDEO_IOS, android: TWC_HOME_VIDEO_ANDROID }): Markup {
  const slots: Slot[] = [
    { key: "ios", label: TWC_HOME_TAB_IOS, video: videos.ios },
    { key: "android", label: TWC_HOME_TAB_ANDROID, video: videos.android },
  ];
  return html`<div class="th-back" data-twc-home data-session="${p.session}" data-device="${p.device}"${p.next ? " data-next" : ""} data-confirm-path="${TWC_HOME_CONFIRM_PATH}" data-error="${TWC_HOME_ERROR}" hidden>
<div class="th-dlg" role="dialog" aria-modal="true" aria-labelledby="th-title" aria-describedby="th-line" tabindex="-1" data-twc-home-dialog>
<button type="button" class="th-x" aria-label="${TWC_HOME_CLOSE}" data-twc-home-close>${X}</button>
<div class="th-body">
<div class="th-stage">${slots.map((s) => panel(s, s.key === p.device))}</div>
<div class="th-side">
<h2 id="th-title" class="th-title">${TWC_HOME_TITLE}</h2>
<p id="th-line" class="th-line">${TWC_HOME_LINE}</p>
<div class="th-tabs" role="tablist" aria-label="Your phone">${slots.map((s) => tab(s, s.key === p.device))}</div>
<p class="th-err" role="alert" data-twc-home-error hidden></p>
<div class="th-actions"><button type="button" class="th-btn th-btn-primary" data-twc-home-have>${TWC_HOME_HAVE}</button></div>
</div>
</div>
</div>
</div>`;
}
