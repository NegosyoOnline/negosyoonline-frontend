/* PWA-INSTALL (ClickUp z8uq9mte70): the host-aware manifest, the head tags, the offline page, the dashboard worker (and its kill switch) and the page script. */
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { makeDocument } from "./dom.mjs";
import { GET as manifestGet, POST as manifestPost } from "../src/app/manifest.webmanifest/route.ts";
import { GET as workerGet } from "../src/app/dashboard/sw.js/route.ts";
import { GET as offlineGet } from "../src/app/dashboard/offline/route.ts";
import { GET as homeGet } from "../src/app/route.ts";
import { GET as landingGet } from "../src/app/funnel/membership-pack/route.ts";
import { GET as checkoutGet } from "../src/app/funnel/membership-pack/checkout/route.ts";
import { GET as signInGet } from "../src/app/dashboard/sign-in/route.ts";
import { resetSiteLookupCache } from "../src/lib/django.ts";
import { LAUNCH_IMAGES, activeWorkerScript, killWorkerScript, manifestFor, onInstallHost, precacheList, workerScript, INSTALL_PROMPT_ENABLED } from "../src/lib/pwa.ts";
import { chrome, homeDocument } from "../src/views/sante/member.ts";
import { pwaCard, pwaHead, pwaInstallItem } from "../src/views/sante/pwa.ts";
import { html } from "../src/lib/html.ts";
import { FILLED, SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const SANTE = { ...SITE, id: "site_sante", display_name: "Santé Barley PH", accent_color: "#0aa14a" };
const SECOND = { ...SITE, id: "site_second", display_name: "Second Store", accent_color: "#112233" };
const PACK = { price_centavos: 148800, currency: "PHP", available: true, agreement: { id: 1, label: "v1.0", effective_date: "2026-11-01" }, payment_accounts: [{ id: "a", kind: "bank", account_type: "bank", provider_name: "BDO", account_name: "D", account_number: "1", account_number_last4: "0001", has_qr: false }] };

type Sites = Record<string, unknown>;
/* One request with STOREFRONT_MEMBER_HOST set to `member` and the Django answer `sites` (host -> site; absent -> 404). */
async function call(handler: (r: Request) => Promise<Response>, host: string, urlPath: string, member: string | undefined, sites: Sites, method = "GET"): Promise<Response> {
  resetSiteLookupCache();
  const names = ["STOREFRONT_API_BASE", "STOREFRONT_SERVER_SECRET", "STOREFRONT_HOST_ALIASES", "STOREFRONT_MEMBER_HOST", "VERCEL"];
  const before = { fetch: globalThis.fetch, error: console.error, env: names.map((n) => process.env[n]) };
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/storefront/v1/site/")) {
      const site = sites[url.searchParams.get("host") ?? ""];
      return site ? Response.json(site) : Response.json({ error: {} }, { status: 404 });
    }
    if (url.pathname.endsWith("/storefront/v1/pack/")) return Response.json(PACK);
    if (url.pathname.endsWith("/storefront/v1/member/me/")) return Response.json({ error: { code: "unauthenticated", message: "x" } }, { status: 401 });
    return Response.json({ error: {} }, { status: 404 });
  }) as typeof fetch;
  console.error = () => {};
  Object.assign(process.env, { STOREFRONT_API_BASE: "http://api.test", STOREFRONT_SERVER_SECRET: secret, STOREFRONT_HOST_ALIASES: "", VERCEL: "" });
  if (member === undefined) delete process.env.STOREFRONT_MEMBER_HOST; else process.env.STOREFRONT_MEMBER_HOST = member;
  try {
    return await handler(new Request(`https://${host}${urlPath}`, { method, headers: { host } }));
  } finally {
    globalThis.fetch = before.fetch;
    console.error = before.error;
    names.forEach((n, i) => { if (before.env[i] === undefined) delete process.env[n]; else process.env[n] = before.env[i]; });
  }
}

const A = "app-one.example.test";
const B = "app-two.example.test";

test("manifest: the member host gets the Santé app, with relative values only", async () => {
  const r = await call(manifestGet, A, "/manifest.webmanifest", A, { [A]: SANTE });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type") ?? "", /^application\/manifest\+json/);
  assert.match(r.headers.get("cache-control") ?? "", /^private\b/);
  assert.equal(r.headers.get("vary"), "Host");
  const m = await r.json();
  assert.equal(m.name, "TWC");
  assert.equal(m.short_name, "TWC");
  assert.equal(m.description, "TWC member dashboard");
  assert.equal(m.start_url, "/dashboard/");
  assert.equal(m.id, "/dashboard/");
  assert.equal(m.scope, "/");
  assert.equal(m.display, "standalone");
  assert.equal(m.theme_color, "#02124e");
  assert.deepEqual(m.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes} ${i.purpose}`), ["192x192 any", "512x512 any", "512x512 maskable"]);
  for (const icon of m.icons) assert.match(icon.src, /^\/assets\/sante\/img\/app-icon-[a-z0-9-]+\.png\?v=[0-9a-f]{8}$/);
  assert.doesNotMatch(JSON.stringify(m), /https?:|example\.test/);
});

test("manifest: two different hosts mapped to the same Santé site give the same relative values", async () => {
  const one = await (await call(manifestGet, A, "/manifest.webmanifest", A, { [A]: SANTE })).text();
  const two = await (await call(manifestGet, B, "/manifest.webmanifest", B, { [B]: SANTE })).text();
  assert.equal(one, two);
});

test("manifest: name and colour are fixed (TWC, TWC navy) whatever the site record says", async () => {
  for (const site of [SANTE, { ...SANTE, display_name: " ", accent_color: "red;" }, { ...SANTE, display_name: "Santé Claim Test Store", accent_color: "#ff0000" }]) {
    const m = await (await call(manifestGet, A, "/manifest.webmanifest", A, { [A]: site })).json();
    assert.equal(m.name, "TWC");
    assert.equal(m.short_name, "TWC");
    assert.equal(m.theme_color, "#02124e");
    assert.equal(m.background_color, "#ffffff");
    assert.doesNotMatch(JSON.stringify({ ...m, icons: [] }), /Sant|Barley|0aa14a/i);
  }
});

test("manifest: a second store, an unknown host, an unset member host and any other method get the neutral 404", async () => {
  const second = await call(manifestGet, "second.example.test", "/manifest.webmanifest", A, { [A]: SANTE, "second.example.test": SECOND });
  assert.equal(second.status, 404);
  assert.doesNotMatch(await second.text(), /Second Store|manifest/);
  assert.equal((await call(manifestGet, "nobody.example.test", "/manifest.webmanifest", "nobody.example.test", {})).status, 404); // member host set, but Django does not serve it
  assert.equal((await call(manifestGet, A, "/manifest.webmanifest", undefined, { [A]: SANTE })).status, 404); // dormant until the member host is set
  assert.equal((await call(async () => manifestPost(), A, "/manifest.webmanifest", A, { [A]: SANTE }, "POST")).status, 404);
});

test("onInstallHost compares the Host header to STOREFRONT_MEMBER_HOST without a port", () => {
  const at = (host: string) => new Request(`https://${host}/`, { headers: { host } });
  assert.equal(onInstallHost(at("app-one.example.test:3002"), { STOREFRONT_MEMBER_HOST: "app-one.example.test" }), true);
  assert.equal(onInstallHost(at("www.app-one.example.test"), { STOREFRONT_MEMBER_HOST: "app-one.example.test" }), false);
  assert.equal(onInstallHost(at("app-one.example.test"), {}), false);
});

test("head tags: the sign-in page carries them on the member host only (the home redirects there)", async () => {
  const tags = /<link rel="manifest" href="\/manifest\.webmanifest">[\s\S]*<meta name="theme-color" content="#02124e">[\s\S]*apple-mobile-web-app-capable[\s\S]*apple-mobile-web-app-title" content="TWC">[\s\S]*rel="apple-touch-icon"/;
  /* TWC-DASH-SUBDOMAIN: the member host's "/" is the dashboard, so the sign-in page is the first page there. */
  const rootMoved = await call(homeGet, A, "/", A, { [A]: SANTE });
  assert.equal(rootMoved.status, 308);
  assert.equal(rootMoved.headers.get("location"), "/dashboard/");
  const signIn = await (await call(signInGet, A, "/dashboard/sign-in/", A, { [A]: SANTE })).text();
  assert.match(signIn, tags);
  assert.doesNotMatch(signIn, /pwa\.js|data-pwa-root/); // signed out: no worker, no install UI
  for (const [name, handler, urlPath] of [["sign-in", signInGet, "/dashboard/sign-in/"]] as const) {
    const other = await (await call(handler, "second.example.test", urlPath, A, { [A]: SANTE, "second.example.test": SECOND })).text();
    assert.doesNotMatch(other, /rel="manifest"|theme-color|apple-mobile-web-app/, `${name} on a second store`);
    const unset = await (await call(handler, A, urlPath, undefined, { [A]: SANTE })).text();
    assert.doesNotMatch(unset, /rel="manifest"|theme-color|apple-mobile-web-app/, `${name} with no member host`);
  }
});

test("launch images and the loader script: on the dashboard pages of the member host only", async () => {
  const startup = /<link rel="apple-touch-startup-image" media="\(device-width: 430px\) and \(device-height: 932px\) and \(-webkit-device-pixel-ratio: 3\) and \(orientation: portrait\)" href="\/assets\/sante\/img\/app-launch-1290x2796\.png\?v=[0-9a-f]{8}">/;
  const loader = /<script src="\/assets\/sante\/js\/app-loader\.js\?v=[0-9a-f]{8}" data-icon="\/assets\/sante\/img\/twc-primary-logo\.svg\?v=[0-9a-f]{8}" data-color="#ffffff" async><\/script>/;
  const preload = /<link rel="preload" as="image" href="\/assets\/sante\/img\/twc-primary-logo\.svg\?v=[0-9a-f]{8}" fetchpriority="high">/;
  const any = /apple-touch-startup-image|app-loader\.js|app-launch-|rel="preload"/;
  for (const [name, handler, urlPath] of [["sign-in", signInGet, "/dashboard/sign-in/"]] as const) {
    const body = await (await call(handler, A, urlPath, A, { [A]: SANTE })).text();
    assert.match(body, startup, name);
    assert.match(body, loader, name);
    assert.match(body, preload, name);
    assert.equal(body.match(/rel="apple-touch-startup-image"/g)?.length, LAUNCH_IMAGES.length, name);
    assert.doesNotMatch(body, /orientation: landscape/);
    assert.doesNotMatch(await (await call(handler, "second.example.test", urlPath, A, { [A]: SANTE, "second.example.test": SECOND })).text(), any, `${name} on a second store`);
    assert.doesNotMatch(await (await call(handler, A, urlPath, undefined, { [A]: SANTE })).text(), any, `${name} with no member host`);
    assert.doesNotMatch(await (await call(handler, "nobody.example.test", urlPath, "nobody.example.test", {})).text(), any, `${name} unknown host`);
  }
  const dash = homeDocument(chrome({ ...SANTE, pwa: true }), "Juan", html`<p>hi</p>`).value;
  assert.match(dash, startup);
  assert.match(dash, loader);
  assert.match(dash, preload);
  assert.doesNotMatch(homeDocument(chrome(SANTE), "Juan", html`<p>hi</p>`).value, any);
  for (const [w, h] of LAUNCH_IMAGES) assert.ok(readFileSync(path.join(import.meta.dirname, "../public/assets/sante/img", `app-launch-${w}x${h}.png`)).length > 1000);
});

test("the loader script: standalone only, after 300 ms, never on a fast load, removed when the page is interactive", () => {
  const source = readFileSync(path.join(import.meta.dirname, "../public/assets/sante/js/app-loader.js"), "utf8");
  type Timer = { fn: () => void; ms: number; live: boolean };
  function run(opts: { standalone: boolean; ready?: string; stored?: boolean; reduced?: boolean }) {
    const timers: Timer[] = [];
    const listeners: Record<string, () => void> = {};
    type El = { textContent?: string; style: { cssText: string; opacity?: string }; children: unknown[]; attrs: Record<string, string>; setAttribute: (k: string, v: string) => void; appendChild: (c: unknown) => void; parentNode: { removeChild: (n: unknown) => void } | null };
    const appended: El[] = [];
    const removed: unknown[] = [];
    const store: Record<string, string> = opts.stored ? { "app-loader-shown": "1" } : {};
    const images: Record<string, unknown>[] = [];
    const mk = (tagName?: string): El => {
      const el: El = { style: { cssText: "" }, children: [], attrs: {}, setAttribute(k: string, v: string) { el.attrs[k] = v; }, appendChild(c: unknown) { el.children.push(c); }, parentNode: null };
      if (tagName === "img") images.push(el as unknown as Record<string, unknown>);
      return el;
    };
    const body = { appendChild(el: El) { el.parentNode = { removeChild: (n: unknown) => removed.push(n) }; appended.push(el); } };
    const document = { readyState: opts.ready ?? "loading", body, documentElement: body, currentScript: { getAttribute: (k: string) => ({ "data-icon": "/i.png", "data-color": "#ffffff" })[k] ?? null }, createElement: mk, addEventListener: (t: string, fn: () => void) => { listeners[t] = fn; } };
    const window = {
      navigator: { standalone: false }, matchMedia: (q: string) => ({ matches: /reduced-motion/.test(q) ? !!opts.reduced : opts.standalone }),
      sessionStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } },
      setTimeout: (fn: () => void, ms: number) => { timers.push({ fn, ms, live: true }); return timers.length - 1; },
      clearTimeout: (id: number) => { if (timers[id]) timers[id].live = false; },
    };
    vm.runInNewContext(source, { window, document }, { filename: "app-loader.js" });
    return { timers, listeners, appended, removed, images };
  }
  assert.equal(run({ standalone: false }).timers.length, 0); // a normal browser tab: nothing at all
  assert.equal(run({ standalone: true, ready: "interactive" }).timers.length, 0); // already interactive: nothing
  assert.equal(run({ standalone: true, stored: true }).timers.length, 0); // not the first load of the app session
  const fast = run({ standalone: true });
  assert.equal(fast.timers[0].ms, 300);
  assert.equal(fast.images.length, 1); // the logo is requested as soon as the script runs, before the 300 ms overlay
  assert.equal(fast.images[0].src, "/i.png");
  assert.equal(fast.images[0].fetchPriority, "high");
  fast.listeners.DOMContentLoaded(); // the page was interactive before 300 ms
  assert.equal(fast.timers[0].live, false);
  assert.equal(fast.appended.length, 0);
  const slow = run({ standalone: true });
  slow.timers[0].fn(); // still loading after 300 ms
  assert.equal(slow.appended.length, 1);
  assert.equal(slow.images.length, 1); // the same img, not a second request
  assert.equal(slow.appended[0].children[0], slow.images[0]);
  type El = { textContent?: string; style: { cssText: string }; children: unknown[]; attrs: Record<string, string> };
  // the progress bar: a thin rounded track under the logo, a navy segment that slides, its keyframes in a style element inside the overlay
  const [, track, styleEl] = slow.appended[0].children as unknown as El[];
  assert.equal(track.attrs["data-app-loader-bar"], "moving");
  assert.match(track.style.cssText, /width:60vw;max-width:320px;height:4px;margin-top:22px;border-radius:2px;background:rgba\(2,18,78,\.12\)/);
  assert.match((track.children[0] as El).style.cssText, /background:#02124e;animation:app-loader-slide 1\.2s ease-in-out infinite/);
  assert.match(styleEl.textContent ?? "", /@keyframes app-loader-slide/);
  assert.match(slow.appended[0].style.cssText, /flex-direction:column/);
  // reduced motion: the same bar, resting still, no animation and no keyframes
  const calm = run({ standalone: true, reduced: true });
  calm.timers[0].fn();
  const calmKids = calm.appended[0].children as unknown as El[];
  assert.equal(calmKids.length, 2);
  assert.equal(calmKids[1].attrs["data-app-loader-bar"], "still");
  assert.doesNotMatch((calmKids[1].children[0] as El).style.cssText, /animation/);
  assert.match(slow.appended[0].style.cssText, /pointer-events:none[\s\S]*background:#ffffff/);
  slow.listeners.DOMContentLoaded(); // interactive: it goes
  slow.timers[slow.timers.length - 1].fn();
  assert.equal(slow.removed.length, 1); // the overlay goes with its bar and keyframes
  assert.equal(slow.removed[0], slow.appended[0]);
});

test("no manifest link, theme colour or worker registration on the funnel, the checkout or a custom domain", async () => {
  const custom = { ...FILLED, id: "site_custom", custom_host: "shop.example.test" };
  const pages: [string, (r: Request) => Promise<Response>, string, string, Sites][] = [
    ["landing", landingGet, A, "/funnel/membership-pack/", { [A]: SANTE }],
    ["checkout", checkoutGet, A, "/funnel/membership-pack/checkout/", { [A]: SANTE }],
    ["home on a custom domain", homeGet, "shop.example.test", "/", { "shop.example.test": custom }],
    ["landing on a custom domain", landingGet, "shop.example.test", "/funnel/membership-pack/", { "shop.example.test": custom }],
  ];
  for (const [name, handler, host, urlPath, sites] of pages) {
    const body = await (await call(handler, host, urlPath, A, sites)).text();
    assert.doesNotMatch(body, /rel="manifest"|theme-color|apple-mobile-web-app|serviceWorker|pwa\.js|data-pwa/, name);
  }
});

test("dashboard pages: signed in on the installable site they carry the head tags, the script and the update notice; elsewhere nothing", () => {
  const on = { ...SANTE, pwa: true };
  const page = (site: typeof SANTE) => homeDocument(chrome(site), "Juan", html`<p>hi</p>`).value;
  const body = page(on);
  assert.match(body, /<link rel="manifest" href="\/manifest\.webmanifest">/);
  assert.match(body, /<link rel="stylesheet" href="\/assets\/sante\/css\/pwa\.css\?v=[0-9a-f]{8}">/);
  assert.match(body, /<script src="\/assets\/sante\/js\/pwa\.js\?v=[0-9a-f]{8}">/);
  assert.match(body, /data-pwa-worker="\/dashboard\/sw\.js" data-pwa-scope="\/dashboard\/"/);
  assert.match(body, /data-pwa-update[^>]*>.*New version, tap to reload/);
  assert.match(body, /data-pwa-card/); // the card sits on the dashboard home
  assert.match(body, /data-pwa-install-item/); // and the menu item in the name menu
  const off = page(SANTE);
  assert.doesNotMatch(off, /rel="manifest"|data-pwa|pwa\.(js|css)|theme-color|apple-mobile/);
});

test("dashboard pages: the root, notice, card and install item come before js/pwa.js, which runs at once", () => {
  const body = homeDocument(chrome({ ...SANTE, pwa: true }), "Juan", html`<p>hi</p>`).value;
  const script = body.indexOf("js/pwa.js");
  assert.ok(script > 0);
  for (const marker of ["data-pwa-root", "data-pwa-update", "data-pwa-card", "data-pwa-install-item"]) {
    const at = body.indexOf(marker);
    assert.ok(at > 0 && at < script, marker + " must precede the pwa.js script tag");
  }
});

test("the install prompt flag hides the card and the menu item, and nothing else", () => {
  assert.equal(INSTALL_PROMPT_ENABLED, true);
  const meta = { name: "TWC", color: "#02124e" };
  assert.match(pwaCard(meta, true).value, /data-pwa-card/);
  assert.equal(pwaCard(meta, false).value, "");
  assert.match(pwaInstallItem(meta, "a", true).value, /Install app/);
  assert.equal(pwaInstallItem(meta, "li", false).value, "");
  assert.match(pwaHead(meta).value, /rel="manifest"/); // A1 stays
  assert.equal(pwaHead(undefined).value, "");
});

test("the worker route and the offline page: the member host only", async () => {
  const w = await call(workerGet, A, "/dashboard/sw.js", A, { [A]: SANTE });
  assert.equal(w.status, 200);
  assert.match(w.headers.get("content-type") ?? "", /javascript/);
  assert.equal(w.headers.get("cache-control"), "no-cache");
  assert.equal(await w.text(), activeWorkerScript());
  const o = await call(offlineGet, A, "/dashboard/offline/", A, { [A]: SANTE });
  assert.equal(o.status, 200);
  const page = await o.text();
  assert.match(page, /You are offline/);
  assert.match(page, /<title>You are offline \| TWC<\/title>/);
  assert.doesNotMatch(page, /Sant|0aa14a|off-accent/);
  assert.doesNotMatch(page, /<script/);
  for (const handler of [workerGet, offlineGet]) {
    assert.equal((await call(handler, "second.example.test", "/x", A, { [A]: SANTE, "second.example.test": SECOND })).status, 404);
    assert.equal((await call(handler, A, "/x", undefined, { [A]: SANTE })).status, 404);
  }
});

/* ---- the worker, run against a small fake of the service worker scope ---- */
type Listener = (event: Record<string, unknown>) => void;
function runWorker(script: string, files: Record<string, string> = {}, network: "up" | "down" = "up", preload = false) {
  const listeners: Record<string, Listener> = {};
  const stores: Record<string, Map<string, string>> = {};
  const log = { skipWaiting: 0, unregistered: 0, preloadEnabled: 0, fetched: [] as string[] };
  const caches = {
    open: async (name: string) => {
      stores[name] ??= new Map();
      return { addAll: async (reqs: Request[]) => { for (const r of reqs) stores[name].set(new URL(r.url).pathname + new URL(r.url).search, "stored"); } };
    },
    keys: async () => Object.keys(stores),
    delete: async (name: string) => delete stores[name],
    match: async (url: string) => { for (const s of Object.values(stores)) if (s.has(url)) return new Response(files[url] ?? "cached"); return undefined; },
  };
  const self = { addEventListener: (type: string, fn: Listener) => { listeners[type] = fn; }, location: { origin: "https://app-one.example.test" }, skipWaiting: () => { log.skipWaiting++; }, registration: { unregister: async () => { log.unregistered++; }, ...(preload ? { navigationPreload: { enable: async () => { log.preloadEnabled++; } } } : {}) } };
  const fetchFn = async (request: { url: string }) => { log.fetched.push(request.url); if (network === "down") throw new TypeError("offline"); return new Response("network"); };
  const BoundRequest = class extends Request { constructor(input: string, init?: RequestInit) { super(new URL(input, ORIGIN), init); } };
  vm.runInNewContext(script, { self, caches, fetch: fetchFn, Request: BoundRequest, Response, URL, Promise }, { filename: "sw.js" });
  const wait = async (type: string, extra: Record<string, unknown> = {}) => { let p: Promise<unknown> = Promise.resolve(); listeners[type]({ ...extra, waitUntil: (x: Promise<unknown>) => { p = x; } }); await p; };
  const fetchEvent = async (url: string, over: { method?: string; mode?: string; preloadResponse?: Promise<Response | undefined> } = {}) => {
    let answer: Promise<Response> | undefined;
    listeners.fetch?.({ request: { url, method: over.method ?? "GET", mode: over.mode ?? "no-cors" }, preloadResponse: over.preloadResponse ?? Promise.resolve(undefined), respondWith: (p: Promise<Response>) => { answer = p; } });
    return answer ? await answer : undefined;
  };
  return { listeners, stores, log, wait, fetchEvent };
}
const ORIGIN = "https://app-one.example.test";

test("worker: installs only the offline page, its icon, its stylesheet and the loader logo, and does not skip waiting by itself", async () => {
  const w = runWorker(workerScript());
  await w.wait("install");
  assert.deepEqual([...w.stores["sante-offline-3"].keys()].sort(), precacheList().sort());
  assert.equal(precacheList().length, 4);
  assert.match(precacheList()[3], /^\/assets\/sante\/img\/twc-primary-logo\.svg\?v=[0-9a-f]{8}$/);
  assert.equal(precacheList()[0], "/dashboard/offline/");
  assert.equal(w.log.skipWaiting, 0);
  w.listeners.message({ data: { type: "SKIP_WAITING" } });
  assert.equal(w.log.skipWaiting, 1);
  w.listeners.message({ data: { type: "anything else" } });
  assert.equal(w.log.skipWaiting, 1);
});

test("worker: a failed dashboard navigation shows the offline page; a working one and every other request go to the network untouched", async () => {
  const down = runWorker(workerScript());
  await down.wait("install");
  const net = runWorker(workerScript());
  await net.wait("install");
  net.log.fetched.length = 0;
  // online: a navigation is fetched, nothing comes from the cache
  assert.equal(await (await net.fetchEvent(`${ORIGIN}/dashboard/orders/`, { mode: "navigate" }))?.text(), "network");
  // never answered by the worker: pages loaded in the background, API calls, a POST, another origin, an unlisted asset
  for (const [url, over] of [
    [`${ORIGIN}/dashboard/shop/api/orders/`, {}],
    [`${ORIGIN}/dashboard/account/`, { method: "POST" }],
    [`${ORIGIN}/dashboard/account/`, { method: "POST", mode: "navigate" }],
    ["https://other.example.test/dashboard/", { mode: "navigate" }],
    [`${ORIGIN}/assets/sante/css/pack-landing.min.css`, {}],
    [`${ORIGIN}/chat/poll/`, {}],
  ] as const) assert.equal(await net.fetchEvent(url, over), undefined, `${over.method ?? "GET"} ${url}`);
  // offline: the navigation gets the offline page, an unlisted request still gets nothing from the worker
  const off = runWorker(workerScript(), {}, "down");
  await off.wait("install");
  assert.equal(await (await off.fetchEvent(`${ORIGIN}/dashboard/orders/`, { mode: "navigate" }))?.text(), "cached");
  assert.equal(await off.fetchEvent(`${ORIGIN}/dashboard/orders/api/`, {}), undefined);
  // the offline file requests (icon and stylesheet) are tried on the network first, then served from the cache
  const [, icon, style, logo] = precacheList();
  for (const file of [icon, style]) assert.equal(await (await off.fetchEvent(`${ORIGIN}${file}`))?.text(), "cached");
  assert.equal(await (await net.fetchEvent(`${ORIGIN}${icon}`))?.text(), "network");
  // the loader logo is cache-first: from the cache even with the network up (no fetch at all), from the network when not cached, and offline-and-uncached fails like any fetch
  net.log.fetched.length = 0;
  assert.equal(await (await net.fetchEvent(`${ORIGIN}${logo}`))?.text(), "cached");
  assert.equal(net.log.fetched.length, 0);
  assert.equal(await (await off.fetchEvent(`${ORIGIN}${logo}`))?.text(), "cached");
  const fresh = runWorker(workerScript()); // nothing installed yet: a miss goes to the network
  assert.equal(await (await fresh.fetchEvent(`${ORIGIN}${logo}`))?.text(), "network");
});

test("worker: a new version removes only its own old caches", async () => {
  const w = runWorker(workerScript());
  w.stores["sante-offline-0"] = new Map();
  w.stores["someone-elses"] = new Map();
  await w.wait("install");
  await w.wait("activate");
  assert.deepEqual(Object.keys(w.stores).sort(), ["sante-offline-3", "someone-elses"]);
});

test("worker: navigation preload is switched on at activate (when the browser has it) and a preloaded page answers the navigation", async () => {
  const w = runWorker(workerScript(), {}, "up", true);
  await w.wait("install");
  await w.wait("activate");
  assert.equal(w.log.preloadEnabled, 1);
  w.log.fetched.length = 0;
  const answer = await w.fetchEvent(`${ORIGIN}/dashboard/products/`, { mode: "navigate", preloadResponse: Promise.resolve(new Response("preloaded")) });
  assert.equal(await answer?.text(), "preloaded");
  assert.equal(w.log.fetched.length, 0, "the preloaded answer is used: the worker fetches nothing itself");
  // no preload answer (undefined): the worker fetches as before; a preload that fails with the network down still gets the offline page
  assert.equal(await (await w.fetchEvent(`${ORIGIN}/dashboard/products/`, { mode: "navigate" }))?.text(), "network");
  const off = runWorker(workerScript(), {}, "down", true);
  await off.wait("install");
  assert.equal(await (await off.fetchEvent(`${ORIGIN}/dashboard/products/`, { mode: "navigate", preloadResponse: Promise.reject(new TypeError("offline")) }))?.text(), "cached");
  // a browser without the feature: activate still works
  const old = runWorker(workerScript());
  await old.wait("activate");
  assert.equal(old.log.preloadEnabled, 0);
});

test("kill switch: the worker takes over, clears its caches, unregisters itself and handles no request", async () => {
  const w = runWorker(killWorkerScript());
  w.stores["sante-offline-1"] = new Map([["/dashboard/offline/", "x"]]);
  w.stores["someone-elses"] = new Map();
  await w.wait("install");
  assert.equal(w.log.skipWaiting, 1);
  await w.wait("activate");
  assert.deepEqual(Object.keys(w.stores), ["someone-elses"]);
  assert.equal(w.log.unregistered, 1);
  assert.equal(w.listeners.fetch, undefined);
  assert.equal(activeWorkerScript("kill"), killWorkerScript());
  assert.equal(activeWorkerScript("on"), workerScript());
  assert.notEqual(killWorkerScript(), workerScript());
});

/* ---- the page script ---- */
const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
type Fake = { hidden: boolean; fire(t: string, e?: Record<string, unknown>): { prevented: boolean }; attrs: Record<string, string> };
function page(opts: { ua?: string; standalone?: boolean; dismissed?: boolean; controller?: boolean } = {}) {
  const document = makeDocument() as unknown as { body: { appendChild(n: unknown): void; querySelector(s: string): unknown }; createElement(t: string): Fake & { setAttribute(k: string, v: string): void }; querySelector?: (s: string) => unknown };
  document.querySelector = (s: string) => document.body.querySelector(s);
  const add = (attr: string, extra: Record<string, string> = {}, hidden = true) => {
    const n = document.createElement("div");
    n.setAttribute(attr, "");
    for (const [k, v] of Object.entries(extra)) n.setAttribute(k, v);
    n.hidden = hidden;
    document.body.appendChild(n);
    return n;
  };
  add("data-pwa-root", { "data-pwa-worker": "/dashboard/sw.js", "data-pwa-scope": "/dashboard/" });
  const el = {
    notice: add("data-pwa-update"), reload: add("data-pwa-reload", {}, false), card: add("data-pwa-card"), item: add("data-pwa-install-item"),
    cardInstall: add("data-pwa-install-card"), dismiss: add("data-pwa-dismiss", {}, false),
    android: add("data-pwa-text-android"), ios: add("data-pwa-text-ios"), inapp: add("data-pwa-text-inapp"),
  };
  const win: Record<string, Array<(e: unknown) => void>> = {};
  const store = new Map<string, string>(opts.dismissed ? [["sante-pwa-card-dismissed", "1"]] : []);
  const reg: Record<string, unknown> = { waiting: null, installing: null, listeners: {} as Record<string, () => void>, addEventListener(t: string, fn: () => void) { (this.listeners as Record<string, () => void>)[t] = fn; } };
  const posted: unknown[] = [];
  const swListeners: Record<string, () => void> = {};
  const registrations: { url: string; scope: string }[] = [];
  const reloads: number[] = [];
  const window = {
    navigator: {
      userAgent: opts.ua ?? "Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile", maxTouchPoints: 5, standalone: false,
      serviceWorker: {
        controller: opts.controller === false ? null : {},
        register: (url: string, o: { scope: string }) => { registrations.push({ url, scope: o.scope }); return Promise.resolve(reg); },
        addEventListener: (t: string, fn: () => void) => { swListeners[t] = fn; },
      },
    },
    matchMedia: (q: string) => ({ matches: opts.standalone === true && q.includes("standalone") }),
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } },
    addEventListener: (t: string, fn: (e: unknown) => void) => { (win[t] ??= []).push(fn); },
    location: { reload: () => { reloads.push(1); } },
  };
  vm.runInContext(readFileSync(path.join(PUBLIC, "js/pwa.js"), "utf8"), vm.createContext({ document, window }), { filename: "pwa.js" });
  const emit = (t: string, e: Record<string, unknown> = {}) => { const ev = { preventDefault() { (this as { prevented?: boolean }).prevented = true; }, ...e }; (win[t] ?? []).forEach((fn) => fn(ev)); return ev as { prevented?: boolean };
  };
  return { el, emit, store, reg, posted, registrations, reloads, swListeners, window };
}
const tick = () => new Promise((r) => setImmediate(r));

test("page script: registers /dashboard/sw.js with scope /dashboard/ from the page's own data", async () => {
  const p = page();
  await tick();
  assert.deepEqual(p.registrations, [{ url: "/dashboard/sw.js", scope: "/dashboard/" }]);
});

test("page script: a waiting worker shows the notice, and tapping it activates the new worker and reloads", async () => {
  const p = page();
  const waiting = { postMessage: (m: unknown) => p.posted.push(m) };
  await tick();
  const fresh = { state: "installed", listeners: {} as Record<string, () => void>, addEventListener(t: string, fn: () => void) { this.listeners[t] = fn; }, postMessage: waiting.postMessage };
  p.reg.installing = fresh;
  const updatefound = (p.reg.listeners as Record<string, () => void>).updatefound;
  assert.ok(updatefound);
  updatefound();
  fresh.listeners.statechange();
  assert.equal(p.el.notice.hidden, false);
  p.el.reload.fire("click");
  assert.equal(JSON.stringify(p.posted), JSON.stringify([{ type: "SKIP_WAITING" }]));
  assert.equal(p.reloads.length, 0);
  p.swListeners.controllerchange();
  p.swListeners.controllerchange();
  assert.equal(p.reloads.length, 1); // once
});

test("page script: a worker already waiting when the page opens shows the notice too", async () => {
  const waitingAtLoad = { postMessage() {} };
  const document = makeDocument() as unknown as { body: { appendChild(n: unknown): void; querySelector(s: string): unknown }; createElement(t: string): Fake & { setAttribute(k: string, v: string): void }; querySelector?: (s: string) => unknown };
  document.querySelector = (s: string) => document.body.querySelector(s);
  const mk = (attr: string, extra: Record<string, string> = {}) => { const n = document.createElement("div"); n.setAttribute(attr, ""); for (const [k, v] of Object.entries(extra)) n.setAttribute(k, v); n.hidden = true; document.body.appendChild(n); return n; };
  mk("data-pwa-root", { "data-pwa-worker": "/dashboard/sw.js", "data-pwa-scope": "/dashboard/" });
  const notice = mk("data-pwa-update");
  mk("data-pwa-reload");
  const reg = { waiting: waitingAtLoad, addEventListener() {} };
  const window = { navigator: { userAgent: "x", serviceWorker: { controller: {}, register: () => Promise.resolve(reg), addEventListener() {} } }, addEventListener() {} };
  vm.runInContext(readFileSync(path.join(PUBLIC, "js/pwa.js"), "utf8"), vm.createContext({ document, window }), { filename: "pwa.js" });
  await tick();
  assert.equal(notice.hidden, false);
});

test("page script: the first install of a worker (no controller yet) shows no update notice", async () => {
  const p = page({ controller: false });
  await tick();
  const installing = { state: "installed", listeners: {} as Record<string, () => void>, addEventListener(t: string, fn: () => void) { this.listeners[t] = fn; } };
  p.reg.installing = installing;
  (p.reg.listeners as Record<string, () => void>).updatefound();
  installing.listeners.statechange();
  assert.equal(p.el.notice.hidden, true);
});

test("page script: Android Chrome gets the install item and the card; Install runs the saved prompt; Not now is remembered", async () => {
  const p = page();
  await tick();
  assert.equal(p.el.card.hidden, true);
  let prompted = 0;
  const event = p.emit("beforeinstallprompt", { prompt: () => { prompted++; }, userChoice: Promise.resolve({ outcome: "accepted" }) });
  assert.equal(event.prevented, true);
  assert.equal(p.el.item.hidden, false);
  assert.equal(p.el.card.hidden, false);
  assert.equal(p.el.cardInstall.hidden, false);
  assert.equal(p.el.android.hidden, false);
  assert.equal(p.el.ios.hidden, true);
  p.el.item.fire("click");
  assert.equal(prompted, 1);
  await tick();
  assert.equal(p.el.card.hidden, true);
  assert.equal(p.el.item.hidden, true);

  const q = page();
  await tick();
  q.emit("beforeinstallprompt", { prompt() {}, userChoice: Promise.resolve({}) });
  q.el.dismiss.fire("click");
  assert.equal(q.el.card.hidden, true);
  assert.equal(q.store.get("sante-pwa-card-dismissed"), "1");
  assert.equal(q.el.item.hidden, false); // the menu item stays
  const again = page({ dismissed: true }); // next visit on the same device
  again.emit("beforeinstallprompt", { prompt() {}, userChoice: Promise.resolve({}) });
  assert.equal(again.el.card.hidden, true);
  assert.equal(again.el.item.hidden, false);
});

test("page script: iPhone Safari gets the Share, Add to Home Screen steps; Facebook and Messenger get the open-in-browser note", () => {
  const iphone = page({ ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605 Version/17.0 Mobile/15E148 Safari/604.1" });
  assert.equal(iphone.el.card.hidden, false);
  assert.equal(iphone.el.ios.hidden, false);
  assert.equal(iphone.el.inapp.hidden, true);
  assert.equal(iphone.el.cardInstall.hidden, true);
  for (const ua of ["Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile [FB_IAB/FB4A;FBAV/450.0]", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 [FBAN/FBIOS;FBAV/450.0]", "Mozilla/5.0 (iPhone) Mobile/15E148 Messenger/450 FBAN/MessengerForiOS"]) {
    const p = page({ ua });
    assert.equal(p.el.card.hidden, false, ua);
    assert.equal(p.el.inapp.hidden, false, ua);
    assert.equal(p.el.ios.hidden, true, ua);
  }
});

test("page script: installed (standalone) hides everything; a dismissed iPhone card stays hidden", async () => {
  const p = page({ standalone: true, ua: "Mozilla/5.0 (iPhone) Safari" });
  assert.equal(p.el.card.hidden, true);
  p.emit("beforeinstallprompt", { prompt() {}, userChoice: Promise.resolve({}) });
  assert.equal(p.el.item.hidden, true);
  assert.equal(page({ dismissed: true, ua: "Mozilla/5.0 (iPhone) Safari" }).el.card.hidden, true);
  const q = page();
  q.emit("beforeinstallprompt", { prompt() {}, userChoice: Promise.resolve({}) });
  q.emit("appinstalled");
  assert.equal(q.el.card.hidden, true);
  assert.equal(q.el.item.hidden, true);
});

test("manifest values come only from the request's site: no hostname in the generator", () => {
  const m = JSON.stringify(manifestFor());
  assert.doesNotMatch(m, /https?:\/\/|\.com|\.test/);
});

test("the install card and offline page sheets use TWC navy and blue, never the Santé green", () => {
  for (const file of ["css/pwa.css", "css/pwa-offline.css"]) {
    const css = readFileSync(path.join(import.meta.dirname, "../public/assets/sante", file), "utf8");
    assert.match(css, /#02124e/, file);
    assert.match(css, /#0535d6/, file);
    assert.doesNotMatch(css, /0aa14a|10 161 74|sante-green|03572d|eaf7ee/, file);
  }
});
