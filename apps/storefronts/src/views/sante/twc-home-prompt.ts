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
export const TWC_HOME_HINT_IOS = "Tap Share at the bottom, then Add to Home Screen. Don't see Share? Tap ☰ or ••• first.";
export const TWC_HOME_PLAY = "Play video";
export const TWC_HOME_PAUSE = "Pause video";
export const TWC_HOME_MUTE = "Mute";
export const TWC_HOME_UNMUTE = "Unmute";
export const TWC_HOME_FULLSCREEN = "Full screen";
export const TWC_HOME_HINT_OTHER = "Open this page in Safari, then tap Share, then Add to Home Screen";
export const TWC_HOME_HAVE = "I already added it";
export const TWC_HOME_INSTALL = "Install app";
export const TWC_HOME_CLOSE = "Close";
export const TWC_HOME_ERROR = "We couldn't save that. Please try again.";
export const TWC_HOME_PLACEHOLDER = "How-to video coming soon";
export const TWC_HOME_VIDEO_TITLE = "How to add TWC to your Home Screen";
export const TWC_HOME_CONFIRM_PATH = "/dashboard/twc-home/confirm/";
export const TWC_HOME_STYLE = "css/twc-home-prompt.css";
export const TWC_HOME_SCRIPT = "js/twc-home-prompt.js";
export const TWC_HOME_HLS = "js/hls.min.js"; // hls.js 1.5.20 (pinned in package.json), served from this site; the popup script loads it only when it plays the stream

/** `next` is true when the Santé app popup is due once this one is confirmed: the page then reloads after the confirm so that popup shows at once.
    `video` is the Bunny Stream embed address (src/lib/env.ts twcHomeVideoEmbed), "" for none: the 9:16 frame then holds the placeholder panel. */
export type TwcHomePrompt = { session: string; device: "ios" | "android"; next: boolean; video?: string; hint?: IosHint; stream?: TwcStream };
/** The how-to video as an HLS stream played by our own <video> + hls.js (iPhone's Bunny embed hides its Play control in the narrow column): the playlist, the poster, and the self-hosted hls.js address.
    The Bunny embed (`video`) stays as the fallback when hls.js is unsupported or the stream fails. */
export type TwcStream = { src: string; poster: string; hls: string };

/** iPhone Share hint (TWC-HOME-IOS-SHARE-HINT; TWC-HOME-FIX-8, Coach Ed 2026-12-22). ONE line for every iPhone Safari (Share is at the bottom, or behind the ☰ / ••• button, which differs by iOS version and
    layout, so the line names both); "other": an iPhone browser that is not Safari (Chrome, Firefox, Edge, Opera, in-app): no arrow, open it in Safari. null: not an iPhone (Android is untouched). */
export type IosHint = "ios" | "other";
export function iosHint(ua: string): IosHint | null {
  if (!/iPhone|iPod/i.test(ua) || /Android/i.test(ua)) return null;
  if (/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|DuckDuckGo|FBAN|FBAV|Instagram|Line\/|MicroMessenger/i.test(ua) || !/Safari\//.test(ua)) return "other";
  return "ios";
}

const SHARE = html`<svg class="th-share" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 15V3M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>`;
const PLAY = html`<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true" focusable="false"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>`;
const PAUSE = html`<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" focusable="false"><path d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z"/></svg>`;
const SOUND = html`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/></svg>`;
const MUTED = html`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>`;
const FULL = html`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>`;
const ARROW = html`<svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3v16M5 13l7 7 7-7"/></svg>`;
const X = html`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

/** The popup, hidden until the script has checked that this visit did not already close it (or that the page is not the installed Home Screen app). */
export function twcHomeMarkup(p: TwcHomePrompt): Markup {
  const android = p.device === "android";
  const hint = android ? null : (p.hint ?? "ios");
  const hintLine = hint === "other" ? html`${TWC_HOME_HINT_OTHER}` : html`Tap Share ${SHARE} at the bottom, then Add to Home Screen. Don't see Share? Tap ☰ or ••• first.`;
  const player = p.stream
    ? html`<div class="th-player" data-twc-home-player data-src="${p.stream.src}" data-hls="${p.stream.hls}" data-fallback="${p.video ?? ""}">
<video class="th-vid" playsinline preload="metadata" poster="${p.stream.poster}" aria-label="${TWC_HOME_VIDEO_TITLE}" data-twc-home-media></video>
<button type="button" class="th-play" aria-label="${TWC_HOME_PLAY}" data-twc-home-bigplay>${PLAY}</button>
<div class="th-bar"><button type="button" class="th-ctl" aria-label="${TWC_HOME_PLAY}" data-twc-home-pp data-play="${TWC_HOME_PLAY}" data-pause="${TWC_HOME_PAUSE}"><span class="th-i-play">${PLAY}</span><span class="th-i-pause">${PAUSE}</span></button><button type="button" class="th-ctl" aria-label="${TWC_HOME_MUTE}" data-twc-home-mute data-mute="${TWC_HOME_MUTE}" data-unmute="${TWC_HOME_UNMUTE}"><span class="th-i-sound">${SOUND}</span><span class="th-i-muted">${MUTED}</span></button><button type="button" class="th-ctl th-ctl-end" aria-label="${TWC_HOME_FULLSCREEN}" data-twc-home-full>${FULL}</button></div>
</div>`
    : null;
  const frame = player ? player : p.video
    ? html`<iframe class="th-video" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" src="${p.video}" allow="accelerometer;gyroscope;autoplay;encrypted-media;picture-in-picture;fullscreen;" allowfullscreen="true" title="${TWC_HOME_VIDEO_TITLE}" data-twc-home-video></iframe>`
    : html`<div class="th-ph" data-twc-home-placeholder>${TWC_HOME_PLACEHOLDER}</div>`;
  return html`<div class="th-back" data-twc-home data-session="${p.session}" data-device="${p.device}"${p.next ? " data-next" : ""}${hint ? html` data-ios-hint="${hint}"` : ""} data-confirm-path="${TWC_HOME_CONFIRM_PATH}" data-error="${TWC_HOME_ERROR}" hidden>
<div class="th-dlg" role="dialog" aria-modal="true" aria-labelledby="th-title" aria-describedby="th-line" tabindex="-1" data-twc-home-dialog>
<button type="button" class="th-x" aria-label="${TWC_HOME_CLOSE}" data-twc-home-close>${X}</button>
<div class="th-body">
<div class="th-stage"><div class="th-frame">${frame}</div></div>
<div class="th-side">
<h2 id="th-title" class="th-title">${TWC_HOME_TITLE}</h2>
<p id="th-line" class="th-line">${android ? TWC_HOME_LINE_ANDROID : TWC_HOME_LINE}</p>${android ? html`
<p class="th-steps" role="status" data-twc-home-steps hidden>${TWC_HOME_STEPS_ANDROID}</p>` : ""}
${hint ? html`<p class="th-hint" data-twc-home-hint>${hintLine}</p>` : ""}
<p class="th-err" role="alert" data-twc-home-error hidden></p>
<div class="th-actions">${android ? html`<button type="button" class="th-btn th-btn-primary" data-twc-home-install>${TWC_HOME_INSTALL}</button><button type="button" class="th-link" data-twc-home-have>${TWC_HOME_HAVE}</button>` : html`<button type="button" class="th-btn th-btn-primary" data-twc-home-have>${TWC_HOME_HAVE}</button>`}</div>
</div>
</div>
</div>
${hint && hint !== "other" ? html`<div class="th-arrow th-arrow-centre" aria-hidden="true" data-twc-home-arrow>${ARROW}</div>` : ""}
</div>`;
}
