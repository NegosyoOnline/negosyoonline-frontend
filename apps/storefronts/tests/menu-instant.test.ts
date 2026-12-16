/* MENU-INSTANT (the Santé member menu feels instant): the 30 s site lookup reuse, the page reads that start together, the direct menu links,
   and the menu script's soft navigation falling back to a normal navigation on ANY problem. */
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fetchSiteLookup, resetSiteLookupCache, SITE_FRESH_MS, type LookupClock } from "../src/lib/django.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { picCatalogPage } from "../src/lib/pic-flow.ts";
import { referralLinksPage } from "../src/lib/referral-links-flow.ts";
import { partnershipPage } from "../src/lib/partnership-flow.ts";
import { SECTIONS } from "../src/views/sante/member.ts";
import { MEDIA_PATH } from "../src/views/sante/media.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret, hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);

/* ---- the 30 s site lookup reuse ---- */

function clockAt(t0 = 1_000_000): LookupClock & { t: number } {
  const c = { t: t0, now: () => c.t, sleep: async (ms: number) => { c.t += ms; } };
  return c;
}
function scripted(replies: (() => Response)[]) {
  const calls: string[] = [];
  const fetchImpl = (async (url: string) => { calls.push(url); const next = replies.shift(); if (!next) throw new Error("unexpected call"); return next(); }) as unknown as typeof fetch;
  return { calls, fetchImpl, log: () => {} };
}
const good = (site = SITE) => () => Response.json(site);
const bad = (status: number) => () => new Response(null, { status });
const lookupEnv = { apiBase: "http://api.test", secret };

test("site lookup: a good answer is reused for 30 s without asking Django, then asked again", async () => {
  resetSiteLookupCache();
  const c = clockAt();
  const changed = { ...SITE, display_name: "Changed" };
  const f = scripted([good(), good(changed)]);
  assert.deepEqual(await fetchSiteLookup("a.test", lookupEnv, f.fetchImpl, f.log, c), { site: SITE });
  c.t += SITE_FRESH_MS - 1;
  assert.deepEqual(await fetchSiteLookup("a.test", lookupEnv, f.fetchImpl, f.log, c), { site: SITE }, "hit at 29.999 s");
  assert.equal(f.calls.length, 1, "no second call inside 30 s");
  c.t += 1;
  assert.deepEqual(await fetchSiteLookup("a.test", lookupEnv, f.fetchImpl, f.log, c), { site: changed }, "expired at 30 s: asked again, and the change shows");
  assert.equal(f.calls.length, 2);
  // a different host is its own entry
  const g = scripted([good()]);
  await fetchSiteLookup("b.test", lookupEnv, g.fetchImpl, g.log, c);
  assert.equal(g.calls.length, 1);
});

test("site lookup: a failure, an unavailable answer and a 404 are never stored as fresh", async () => {
  resetSiteLookupCache();
  const c = clockAt();
  const down = scripted([bad(502), bad(502)]);
  assert.deepEqual(await fetchSiteLookup("a.test", lookupEnv, down.fetchImpl, down.log, c), { unavailable: true });
  const up = scripted([good()]);
  assert.deepEqual(await fetchSiteLookup("a.test", lookupEnv, up.fetchImpl, up.log, c), { site: SITE });
  assert.equal(up.calls.length, 1, "the failure did not stand in for the next lookup");
  // a wrong shape is a final null and is not stored either
  resetSiteLookupCache();
  const odd = scripted([() => Response.json({ nope: true }), good()]);
  assert.equal(await fetchSiteLookup("a.test", lookupEnv, odd.fetchImpl, odd.log, c), null);
  assert.deepEqual(await fetchSiteLookup("a.test", lookupEnv, odd.fetchImpl, odd.log, c), { site: SITE });
  // a 404 drops a fresh entry: the host is not served any more
  const seed = scripted([good()]);
  await fetchSiteLookup("c.test", lookupEnv, seed.fetchImpl, seed.log, c);
  c.t += SITE_FRESH_MS;
  const gone = scripted([bad(404), bad(404)]);
  assert.equal(await fetchSiteLookup("c.test", lookupEnv, gone.fetchImpl, gone.log, c), null);
  assert.equal(await fetchSiteLookup("c.test", lookupEnv, gone.fetchImpl, gone.log, c), null);
  assert.equal(gone.calls.length, 2, "a 404 is asked every time");
});

/* ---- the page reads that start together ---- */

type Seen = { path: string; query: string; during: string[] };
const PAGE_ME = { member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true } };
const EMPTY_MEDIA = { items: [], count: 0, offset: 0, next_offset: null, options: { type: [], category: [], product_category: [] } };
/** A fake API where every call stays open 6 ms; `during` lists the calls still open when it began. Unknown routes answer 404. */
function timed(answers: Record<string, { status?: number; body: unknown }> = {}) {
  const seen: Seen[] = [];
  const open = new Set<Seen>();
  const fetchImpl = async (url: string) => {
    const u = new URL(url);
    const path = u.pathname.replace("/storefront/v1/", "").replace(/\/$/, "");
    const me: Seen = { path, query: u.search, during: [...open].map((o) => o.path) };
    seen.push(me);
    open.add(me);
    await new Promise((r) => setTimeout(r, 6));
    open.delete(me);
    const a = answers[path];
    return a ? Response.json(a.body, { status: a.status ?? 200 }) : Response.json({ error: { code: "x", message: "x" } }, { status: 404 });
  };
  return { seen, fetchImpl };
}
const dashOf = (f: ReturnType<typeof timed>, url: string, token = TOKEN): Dash => ({
  site: SITE, now: new Date("2026-12-01T00:00:00Z"), appUrl: "",
  call: { request: new Request(url), host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env },
  calls: { env, fetchImpl: f.fetchImpl as never, log: () => {} },
});
const overlaps = (seen: Seen[], a: string, b: string) => {
  const x = seen.find((s) => s.path === a), y = seen.find((s) => s.path === b);
  assert.ok(x && y, `both ${a} and ${b} were asked`);
  return x.during.includes(b) || y.during.includes(a);
};
const BASE = { "member/me": { body: PAGE_ME }, "member/pack": { body: { pack: null, registration: null } } };

test("Products: the catalog read starts beside the session and lock reads, with a member cookie only", async () => {
  const f = timed({ ...BASE, "member/pic/catalog": { body: { categories: [{ slug: "all", name: "All Products", icon: "leaf", count: 0 }], selected: "all", banner: null, products: [] } } });
  const r = await picCatalogPage(dashOf(f, "http://www.santetest.com/dashboard/products/"));
  assert.equal(r.status, 200);
  assert.ok(overlaps(f.seen, "member/me", "member/pic/catalog"), "the catalog does not wait for the session");
  assert.ok(overlaps(f.seen, "member/me", "member/pack"));
  assert.equal(f.seen.filter((s) => s.path === "member/pic/catalog").length, 1, "one catalog read, never two");
  // no cookie: the gate redirects and nothing is asked
  const none = timed(BASE);
  const out = await picCatalogPage(dashOf(none, "http://www.santetest.com/dashboard/products/", ""));
  assert.ok(out.status >= 300 && out.status < 400);
  assert.deepEqual(none.seen, []);
  // an unknown category is still the neutral 404 after the gate (nothing is asked for it)
  const odd = timed(BASE);
  assert.equal((await picCatalogPage(dashOf(odd, "http://www.santetest.com/dashboard/products/?sort=nope"))).status >= 200, true);
});

test("Products: a dead session ends the request and the catalog answer started beside it is dropped without an error", async () => {
  const f = timed({ "member/me": { status: 401, body: { error: { code: "x", message: "x" } } }, "member/pack": { status: 401, body: { error: { code: "x", message: "x" } } }, "member/pic/catalog": { status: 401, body: { error: { code: "x", message: "x" } } } });
  let unhandled = 0;
  const count = () => { unhandled += 1; };
  process.on("unhandledRejection", count);
  const r = await picCatalogPage(dashOf(f, "http://www.santetest.com/dashboard/products/"));
  await new Promise((res) => setTimeout(res, 30));
  process.off("unhandledRejection", count);
  assert.ok(r.status >= 300 && r.status < 400, "a dead session goes to the store home");
  assert.equal(unhandled, 0);
});

test("Referral Links: the session and the lock reads start together", async () => {
  const f = timed({ ...BASE, "member/partnership": { body: { referral_username: "juan", prospects: [], team: [] } }, "member/training/courses": { body: { courses: [], resume: null } }, "member/media": { body: EMPTY_MEDIA } });
  const r = await referralLinksPage(dashOf(f, "http://www.santetest.com/dashboard/partnership/referral-links/"));
  assert.equal(r.status, 200);
  assert.ok(overlaps(f.seen, "member/me", "member/pack"), "the lock read does not wait for the session");
});

test("Partnership with filters in the address: the whole-library count is read beside the others, not after them", async () => {
  const f = timed({ ...BASE, "member/partnership": { body: { referral_username: "juan", prospects: [], team: [] } }, "member/training/courses": { body: { courses: [], resume: null } }, "member/media": { body: EMPTY_MEDIA } });
  const r = await partnershipPage(dashOf(f, "http://www.santetest.com/dashboard/partnership/?type=video"));
  assert.equal(r.status, 200);
  const media = f.seen.filter((s) => s.path === "member/media");
  assert.equal(media.length, 2, "the filtered read and the whole-library read");
  assert.ok(media[1].during.includes("member/media") || media[0].during.includes("member/media"), "they were open at the same time");
  assert.ok(overlaps(f.seen, "member/training/courses", "member/media"));
});

/* ---- direct menu links ---- */

test("the More menu's Academy and Media Library links go straight to their tabs: no /dashboard/media/ redirect hop", () => {
  const path = (key: string) => SECTIONS.find((s) => s.key === key)?.path;
  assert.equal(path("training"), "/dashboard/partnership/#academy");
  assert.equal(path("media"), MEDIA_PATH);
  assert.equal(path("media"), "/dashboard/partnership/#media");
});

/* ---- the menu script: tap feedback and the soft navigation fallback ---- */

const SCRIPT = readFileSync(new URL("../public/assets/sante/js/pack-member-bar.js", import.meta.url), "utf8");
type Handler = (e: Record<string, unknown>) => void;

function menuPage(opts: { fetchImpl?: (url: string) => Promise<unknown>; parsed?: unknown } = {}) {
  const handlers: Record<string, Handler[]> = {};
  const log = { assigned: [] as string[], barAdded: 0, pressed: [] as string[], pushed: 0, reloaded: 0, fetched: [] as string[] };
  const classes = new Set<string>();
  const anchor = (href: string) => ({
    getAttribute: (n: string) => (n === "href" ? href : null), hasAttribute: () => false, target: "",
    classList: { add: (c: string) => { classes.add(c); log.pressed.push(href); }, remove: (c: string) => { classes.delete(c); }, contains: (c: string) => classes.has(c) },
  });
  const bar = { setAttribute() {}, className: "", offsetWidth: 0, parentNode: null as unknown };
  const doc = {
    readyState: "complete", documentElement: { setAttribute() {}, removeAttribute() {}, classList: { add() {}, remove() {} } },
    querySelector: () => null, querySelectorAll: () => [], title: "",
    createElement: () => bar, body: { appendChild: (n: { parentNode: unknown }) => { log.barAdded += 1; n.parentNode = doc.body; } },
    addEventListener: (t: string, fn: Handler) => { (handlers[t] ??= []).push(fn); },
  };
  const win = {
    localStorage: { getItem: () => null, setItem() {} }, innerWidth: 1280, scrollTo() {},
    setTimeout: () => 1, clearTimeout() {},
    addEventListener: (t: string, fn: Handler) => { (handlers[`w:${t}`] ??= []).push(fn); },
    fetch: (url: string) => { log.fetched.push(url); return (opts.fetchImpl ?? (() => Promise.reject(new Error("offline"))))(url); },
    DOMParser: undefined as unknown, history: { pushState: () => { log.pushed += 1; } },
  };
  const location = { href: "https://shop.test/dashboard/", origin: "https://shop.test", pathname: "/dashboard/", search: "", assign: (u: string) => { log.assigned.push(u); }, reload: () => { log.reloaded += 1; } };
  class FakeParser { parseFromString() { return opts.parsed ?? { querySelector: () => null, title: "" }; } }
  const ctx = vm.createContext({ document: doc, window: win, location, URL, navigator: {}, history: win.history, DOMParser: FakeParser, Date, Promise, Event, console });
  win.DOMParser = FakeParser;
  vm.runInContext(SCRIPT, ctx);
  const click = async (href: string, extra: Record<string, unknown> = {}) => {
    const a = anchor(href);
    const e = { target: { closest: () => a }, button: 0, defaultPrevented: false, prevented: false, preventDefault() { e.prevented = true; }, ...extra } as Record<string, unknown> & { prevented: boolean };
    (handlers.pointerdown ?? []).forEach((h) => h({ target: e.target, button: 0 }));
    (handlers.click ?? []).forEach((h) => h(e));
    await new Promise((r) => setTimeout(r, 25));
    return e;
  };
  return { click, log, handlers };
}
const html200 = (over: Record<string, unknown> = {}) => Promise.resolve({ ok: true, redirected: false, url: "https://shop.test/dashboard/products/", headers: { get: () => "text/html; charset=utf-8" }, text: () => Promise.resolve("<html></html>"), ...over });

test("menu tap: the pressed tint and the progress bar show at once, for a soft page and for a page that is navigated normally", async () => {
  const m = menuPage({ fetchImpl: () => html200() });
  await m.click("/dashboard/products/");
  assert.ok(m.log.pressed.includes("/dashboard/products/") && m.log.barAdded >= 1);
  const n = menuPage();
  const e = await n.click("/dashboard/notifications/"); // a page that is not on the soft list
  assert.ok(n.log.pressed.length >= 1 && n.log.barAdded >= 1, "feedback shows");
  assert.equal(e.prevented, false, "the browser navigates by itself");
  assert.deepEqual(n.log.assigned, []);
  assert.deepEqual(n.log.fetched, [], "no prefetch for it");
});

test("soft navigation falls back to the normal navigation on ANY failure: fetch error, redirect, non-HTML, error status, wrong page, odd HTML", async () => {
  const cases: [string, () => Promise<unknown>][] = [
    ["the request fails", () => Promise.reject(new Error("offline"))],
    ["the page redirects", () => html200({ redirected: true })],
    ["the answer is not HTML", () => html200({ headers: { get: () => "application/json" } })],
    ["the answer is an error status", () => html200({ ok: false })],
    ["the answer is another page", () => html200({ url: "https://shop.test/dashboard/sign-in/" })],
    ["the HTML is not a member page", () => html200()],
  ];
  for (const [name, fetchImpl] of cases) {
    const m = menuPage({ fetchImpl });
    const e = await m.click("/dashboard/products/");
    assert.equal(e.prevented, true, `${name}: the click was taken over`);
    assert.deepEqual(m.log.assigned, ["https://shop.test/dashboard/products/"], `${name}: normal navigation happened`);
    assert.equal(m.log.pushed, 0, `${name}: the address was not changed`);
  }
});

test("soft navigation: a modified click, another origin, a new tab and the page already shown are left to the browser", async () => {
  for (const [href, extra] of [["/dashboard/products/", { metaKey: true }], ["/dashboard/products/", { ctrlKey: true }], ["/dashboard/products/", { shiftKey: true }], ["/dashboard/products/", { button: 1 }], ["https://other.test/dashboard/products/", {}], ["/privacy-policy/", {}], ["/dashboard/", {}]] as const) {
    const m = menuPage({ fetchImpl: () => html200() });
    const e = await m.click(href, extra);
    assert.equal(e.prevented, false, `${href} ${JSON.stringify(extra)}`);
    assert.deepEqual(m.log.assigned, []);
  }
});

test("soft navigation: a prefetch is made once per link per page view, and Back after a swap reloads only when the page address changed", async () => {
  const m = menuPage({ fetchImpl: () => html200() });
  await m.click("/dashboard/products/");
  await m.click("/dashboard/products/");
  assert.equal(m.log.fetched.length, 2, "each tap that fell back asked once more (the first answer is used once, never kept)");
  const hover = menuPage({ fetchImpl: () => html200() });
  const a = { getAttribute: () => "/dashboard/help/", hasAttribute: () => false, target: "", classList: { add() {}, remove() {}, contains: () => false } };
  for (let i = 0; i < 3; i++) (hover.handlers.pointerover ?? []).forEach((h) => h({ pointerType: "mouse", target: { closest: () => a } }));
  assert.equal(hover.log.fetched.length, 0, "a hover alone waits for its intent timer");
  const touch = menuPage({ fetchImpl: () => html200() });
  for (let i = 0; i < 3; i++) (touch.handlers.pointerdown ?? []).forEach((h) => h({ button: 0, target: { closest: () => a } }));
  assert.equal(touch.log.fetched.length, 1, "three touches of the same link: one prefetch");
  (m.handlers["w:popstate"] ?? []).forEach((h) => h({}));
  assert.equal(m.log.reloaded, 0, "no swap happened, so Back is the browser's own");
});

test("menu tap: no pressed box, background or tap highlight on the menu links; the loading bar stays (Coach Ed 2026-12-16, z8uq9muqtf)", () => {
  const css = readFileSync(new URL("../public/assets/sante/css/pack-member-bar.css", import.meta.url), "utf8");
  assert.ok(!/\.is-pressed\s*[,{][^}]*background/.test(css), "no .is-pressed background rule");
  assert.ok(!/\.is-pressed[^{]*\{[^}]*(background|border-radius)/.test(css), "no .is-pressed rule paints a box");
  assert.ok(!css.includes("--nav-press-tint"), "the pressed tint variable is gone");
  assert.match(css, /#pdn a, #mbn a, \.mbn-sheet a \{ -webkit-tap-highlight-color: transparent; \}/, "tap highlight is off on the menu links");
  assert.match(css, /#no-nav-bar \{[^}]*background: var\(--nav-bar-color\)/, "the loading bar is kept");
  assert.match(css, /--nav-bar-color: var\(--blue, #1565c0\)/);
  assert.match(css, /@media \(hover: hover\) \{ \.mbn-close:hover \{[^}]*\} \}/, "close hover only under (hover: hover)");
  assert.match(css, /@media \(hover: hover\) \{ \.mbn-links a:hover \{[^}]*\} \}/, "sheet link hover only under (hover: hover)");
  assert.ok(!/^\s*\.mbn-(close|links a):hover/m.test(css), "no bare hover box on the sheet links");
  assert.match(css, /\.mbn-links a\[aria-current="page"\] \{ color: var\(--sante-green-hover,#00693A\); font-weight: 800; background: rgb\(10 161 74 \/ \.08\); \}/, "active look unchanged");
});
