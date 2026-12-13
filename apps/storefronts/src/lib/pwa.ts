/* PWA-INSTALL (ClickUp z8uq9mte70, plan A1 to A3): the installable "TWC" app. Everything here is dormant unless STOREFRONT_MEMBER_HOST is set and
   the request is for exactly that host: the member host is the one place the app is offered (never a funnel, a checkout, a store's custom domain or an unknown
   host, which stay as they are). Unset (local, staging, tests): nothing is offered anywhere, so no env or switch changes with this task.

   The decision is made once per request from the request's own Host header (src/lib/site.ts stamps `pwa` on the site it hands back), so a page never has to know
   about requests. The manifest, the offline page and the worker are three routes that ask the same question and answer the neutral 404 when it is "no". */
import { asset } from "./assets.ts";
import type { Site } from "./django.ts";
import { memberHost } from "./env.ts";
import { cleanHost } from "./host.ts";

export const MANIFEST_PATH = "/manifest.webmanifest";
export const WORKER_PATH = "/dashboard/sw.js";
export const WORKER_SCOPE = "/dashboard/";
export const OFFLINE_PATH = "/dashboard/offline/";
export const START_PATH = "/dashboard/";
/** A3, the install prompt (the dashboard's "Install app" menu item and card, the iPhone steps, the in-app-browser note). false hides all of it while A1 (installable) and
    A2 (offline page, update notice) stay on. Code constant, no env var. */
export const INSTALL_PROMPT_ENABLED = true;
/** The ONE place the literal app name is written: used only when a site has no display_name. Everything else reads the site record. */
export const NAME_FALLBACK = "TWC"; // Coach Ed, TWC-APP-NAME: "name the app TWC"
export const COLOR_FALLBACK = "#0aa14a"; // the Santé logo green (css/sante-tokens.css --sante-green)
/** The launch colour (Android splash via the manifest background_color, iPhone launch images, the in-app loader). White, because the TWC team icon is dark blue and gold art
    on its own opaque white square: on the TWC brand navy (#02124e, twc-team-site mockup --navy) the T and the C would disappear. One constant to change (and the launch PNGs). */
export const LAUNCH_BACKGROUND = "#ffffff";

/** What the head tags and the install UI need: the app name and the theme colour. Only a page on an installable host carries one. */
export type PwaMeta = { name: string; color: string };

/** True when this request is for the member host (STOREFRONT_MEMBER_HOST), compared on the Host header itself and without a port. */
export function onInstallHost(request: Request, source: Record<string, string | undefined> = process.env): boolean {
  const target = memberHost(source);
  if (!target) return false;
  return cleanHost(request.headers.get("host")).replace(/:\d+$/, "") === target;
}

/** The app name: the site's display name, "TWC" when it has none. */
export function appName(site: Pick<Site, "display_name">): string {
  return site.display_name.trim() || NAME_FALLBACK;
}

/** The theme colour: the site's accent colour when it is a plain #rgb or #rrggbb, else the Santé green. */
export function themeColor(site: Pick<Site, "accent_color">): string {
  const color = site.accent_color.trim();
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(color) ? color.toLowerCase() : COLOR_FALLBACK;
}

/** The short name under the home-screen icon: the name itself when it fits in 12 characters, else its leading words that do. */
export function shortName(name: string): string {
  if (name.length <= 12) return name;
  let out = "";
  for (const word of name.split(/\s+/)) {
    const next = out ? `${out} ${word}` : word;
    if (next.length > 12) break;
    out = next;
  }
  return out || name.slice(0, 12);
}

/** The page-facing meta for a site stamped installable (site.pwa), or undefined. */
export function pwaMeta(site: Pick<Site, "display_name" | "accent_color" | "pwa">): PwaMeta | undefined {
  return site.pwa === true ? { name: appName(site), color: themeColor(site) } : undefined;
}

export const ICON_192 = "img/app-icon-192.png";
export const ICON_512 = "img/app-icon-512.png";
export const ICON_MASKABLE = "img/app-icon-maskable-512.png";
export const ICON_APPLE = "img/app-icon-180.png";
export const OFFLINE_STYLE = "css/pwa-offline.css";
export const LOADER_SCRIPT = "js/app-loader.js";

/** iPhone launch images (portrait only): [pixel width, pixel height, device width pt, device height pt, pixel ratio]. The PNG of each is img/app-launch-<w>x<h>.png. */
export const LAUNCH_IMAGES: readonly (readonly [number, number, number, number, number])[] = [
  [1320, 2868, 440, 956, 3], // 16 Pro Max
  [1290, 2796, 430, 932, 3], // 14/15 Pro Max, 15/16 Plus
  [1206, 2622, 402, 874, 3], // 16 Pro
  [1179, 2556, 393, 852, 3], // 14 Pro, 15, 15 Pro, 16
  [1284, 2778, 428, 926, 3], // 12/13/14 Plus and Pro Max
  [1170, 2532, 390, 844, 3], // 12/13/14
  [1125, 2436, 375, 812, 3], // X, XS, 11 Pro, 12/13 mini
  [1242, 2688, 414, 896, 3], // XS Max, 11 Pro Max
  [828, 1792, 414, 896, 2], // XR, 11
  [750, 1334, 375, 667, 2], // SE, 8
];
export const launchImage = (w: number, h: number): string => `img/app-launch-${w}x${h}.png`;

/** The web app manifest of the installable site. start_url is the dashboard, scope the whole site (the worker itself only covers /dashboard/). */
export function manifestFor(site: Pick<Site, "display_name" | "accent_color">): Record<string, unknown> {
  const name = appName(site);
  const color = themeColor(site);
  return {
    id: START_PATH, // a relative path, so the identity follows whichever host serves the app (no hostname is written anywhere)
    name,
    short_name: shortName(name),
    description: `${name}: your member dashboard.`,
    start_url: START_PATH,
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    theme_color: color,
    background_color: LAUNCH_BACKGROUND,
    lang: "en",
    icons: [
      { src: asset(ICON_192), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: asset(ICON_512), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: asset(ICON_MASKABLE), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

/* ---- the service worker ---------------------------------------------------------------------------------------------------------------------- */

/** Bumping this (or any asset address below) changes the worker's bytes, which is what makes a browser fetch it as a new version. */
export const WORKER_VERSION = "1";
/** The kill switch: set to "kill" and release, and /dashboard/sw.js answers the worker that unregisters itself and clears its caches. Every installed copy picks it up on its next update check. */
export const WORKER_MODE: "on" | "kill" = "on";
export const CACHE_PREFIX = "sante-offline-";

/** The one offline page, its icon and its stylesheet: the only things the worker ever stores. */
export function precacheList(): string[] {
  return [OFFLINE_PATH, asset(ICON_192), asset(OFFLINE_STYLE)];
}

/** The worker: stores the three offline files, answers a failed dashboard navigation with the offline page, and leaves every other request alone (no respondWith, so the
    network handles it untouched). It never calls skipWaiting by itself: a new version waits until the page's "tap to reload" notice asks for it. */
export function workerScript(): string {
  return `/* Dashboard worker, version ${WORKER_VERSION}. Scope /dashboard/. Stores only the offline page, its icon and its stylesheet. */
"use strict";
var CACHE = ${JSON.stringify(`${CACHE_PREFIX}${WORKER_VERSION}`)};
var PREFIX = ${JSON.stringify(CACHE_PREFIX)};
var OFFLINE = ${JSON.stringify(OFFLINE_PATH)};
var FILES = ${JSON.stringify(precacheList())};

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(FILES.map(function (url) { return new Request(url, { cache: "reload" }); }));
  }));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) { return key.indexOf(PREFIX) === 0 && key !== CACHE; }).map(function (key) { return caches.delete(key); }));
  }));
});

self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

function offlineFile(url) {
  return caches.match(url).then(function (found) { return found || Response.error(); });
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(function () { return offlineFile(OFFLINE); }));
    return;
  }
  var key = url.pathname + url.search;
  if (FILES.indexOf(key) !== -1) event.respondWith(fetch(request).catch(function () { return offlineFile(key); }));
});
`;
}

/** The kill-switch worker: takes over at once, deletes the offline caches, unregisters itself and has no fetch handler. */
export function killWorkerScript(): string {
  return `/* Dashboard worker: off switch. Clears its caches and unregisters itself. */
"use strict";
var PREFIX = ${JSON.stringify(CACHE_PREFIX)};

self.addEventListener("install", function () { self.skipWaiting(); });

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) { return Promise.all(keys.filter(function (key) { return key.indexOf(PREFIX) === 0; }).map(function (key) { return caches.delete(key); })); })
      .then(function () { return self.registration.unregister(); }),
  );
});
`;
}

export function activeWorkerScript(mode: "on" | "kill" = WORKER_MODE): string {
  return mode === "kill" ? killWorkerScript() : workerScript();
}
