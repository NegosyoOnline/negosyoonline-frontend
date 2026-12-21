/* PWA-INSTALL (ClickUp z8uq9mte70): the page side of the installable app. `pwaHead` is the one helper the Santé home and the member pages call in their <head>;
   `pwaInstallItem` and `pwaNotice` are the install UI of the dashboard (the old "Install TWC" home card is gone: the TWC Home Screen popup replaces it, ClickUp z8uq9mwzz3). Every one of them draws nothing when the page is not on the installable host
   (meta undefined), so funnels, checkout, custom domains and unknown hosts carry none of it. All addresses are relative: no hostname is written anywhere. */
import { asset } from "../../lib/assets.ts";
import { html, type Markup } from "../../lib/html.ts";
import { TWC_BRAND } from "../twc/brand.ts";
import { ICON_192, ICON_APPLE, INSTALL_PROMPT_ENABLED, LAUNCH_BACKGROUND, LAUNCH_IMAGES, LOADER_LOGO, LOADER_SCRIPT, MANIFEST_PATH, OFFLINE_STYLE, START_PATH, WORKER_PATH, WORKER_SCOPE, launchImage, type PwaMeta } from "../../lib/pwa.ts";

/** The browser-tab icon of the TWC member host (ClickUp z8uq9mtupj, TWC-TAB-ICON). A page carries PWA meta only on that host, so pwaHead writes it once. */
export const TWC_MEMBER_FAVICON = "img/twc-favicon-32.png";

/** The TWC tab icon and touch icon, for a funnel or portal page of the TWC site (every page of a TWC host carries them; ClickUp z8uq9m92fv). */
export function twcTabIcons(): Markup {
  return html`<link rel="icon" type="image/png" sizes="32x32" href="${asset(TWC_BRAND.favicon)}">
<link rel="apple-touch-icon" sizes="180x180" href="${asset(TWC_BRAND.touch)}">`;
}

/** The tab icon and touch icon of a member page that is not on the installable host (another host of the member site): the TWC icons, never the Santé ones. Nothing when
    the page carries PWA meta, whose pwaHead already writes both. */
export function twcIconHead(meta: PwaMeta | undefined): Markup {
  if (meta) return html``;
  return html`<link rel="icon" type="image/png" sizes="32x32" href="${asset(TWC_MEMBER_FAVICON)}">
<link rel="apple-touch-icon" sizes="180x180" href="${asset(ICON_APPLE)}">`;
}

/** The head tags: the manifest link, the theme colour, the Apple home-screen tags, the iPhone launch images and the in-app loading screen script. One call, nothing else needed in the page. */
/** `touchIcon` false leaves out the apple-touch-icon tag, for a page whose own head already writes one (the TWC team pages: one tag, never two). */
export function pwaHead(meta: PwaMeta | undefined, touchIcon = true): Markup {
  if (!meta) return html``;
  return html`<link rel="icon" type="image/png" sizes="32x32" href="${asset(TWC_MEMBER_FAVICON)}">
<link rel="manifest" href="${MANIFEST_PATH}">
<meta name="theme-color" content="${meta.color}">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="${meta.name}">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
${touchIcon ? html`<link rel="apple-touch-icon" sizes="180x180" href="${asset(ICON_APPLE)}">
` : ""}${launchTags()}
<link rel="preload" as="image" href="${asset(LOADER_LOGO)}" fetchpriority="high">
<script src="${asset(LOADER_SCRIPT)}" data-icon="${asset(LOADER_LOGO)}" data-color="${LAUNCH_BACKGROUND}" async></script>`;
}

function launchTags(): Markup {
  return html`${LAUNCH_IMAGES.map(([w, h, dw, dh, ratio]) => html`<link rel="apple-touch-startup-image" media="(device-width: ${dw}px) and (device-height: ${dh}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)" href="${asset(launchImage(w, h))}">
`)}`;
}

/** Styles and script of the install UI, for memberDocument's lists; empty off the installable host. */
export const pwaStyles = (meta: PwaMeta | undefined): string[] => (meta ? ["css/pwa.css"] : []);
export const pwaScripts = (meta: PwaMeta | undefined): string[] => (meta ? ["js/pwa.js"] : []);

/** The worker's registration data, read by js/pwa.js from the body element's wrapper. */
export function pwaRoot(meta: PwaMeta | undefined): Markup {
  if (!meta) return html``;
  return html`<div class="pwa-root" data-pwa-root data-pwa-worker="${WORKER_PATH}" data-pwa-scope="${WORKER_SCOPE}" data-pwa-name="${meta.name}" hidden></div>`;
}

/** "Install app" item of the name menu and the More sheet (Android and desktop Chrome; the script unhides it when the browser offers an install). */
export function pwaInstallItem(meta: PwaMeta | undefined, tag: "a" | "li" = "a", enabled = INSTALL_PROMPT_ENABLED): Markup {
  if (!meta || !enabled) return html``;
  const button = html`<button type="button" class="pwa-item" data-pwa-install-item hidden>Install app</button>`;
  return tag === "li" ? html`<li class="pwa-item-li">${button}</li>` : button;
}

/** "New version, tap to reload", shown by the script when a new worker is waiting. */
export function pwaNotice(meta: PwaMeta | undefined): Markup {
  if (!meta) return html``;
  return html`<div class="pwa-update" data-pwa-update hidden role="status"><button type="button" class="pwa-update-btn" data-pwa-reload>New version, tap to reload</button></div>`;
}

/** The offline page: the icon, one line, and a link back to the dashboard. No script, no member data. */
export function offlineDocument(storeName: string): Markup {
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<link rel="icon" type="image/png" sizes="32x32" href="${asset(TWC_MEMBER_FAVICON)}">
<title>You are offline | ${storeName}</title>
<link rel="stylesheet" href="${asset(OFFLINE_STYLE)}">
</head>
<body>
<main class="off">
<img class="off-icon" src="${asset(ICON_192)}" alt="" width="96" height="96">
<h1>You are offline</h1>
<p>Your dashboard needs an internet connection. Check your connection, then try again.</p>
<a class="off-btn" href="${START_PATH}">Try again</a>
</main>
</body>
</html>
`;
}
