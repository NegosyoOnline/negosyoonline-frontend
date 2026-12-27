/* Return to the dashboard page asked for after signing in (ClickUp z8uq9myvdu). A 401 keeps the page in this tab's
   sessionStorage (app.js); the dash home takes it once, after /me/ and a finished setup (dashboard.js). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { makeDocument } from "./dom.mjs";

const JS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "assets", "js");
const read = (f) => fs.readFileSync(path.join(JS, f), "utf8");
const DASH = read("dashboard.js");
const VIEWS = JSON.parse("[" + /var VIEWS = \[([^\]]+)\]/.exec(DASH)[1] + "]");
const MINE = "site_aaaaaaaaaaaaaaaaaaaa", OTHER = "site_bbbbbbbbbbbbbbbbbbbb";
const KEY = "no_return", SIGNIN = "http://www.test/?signin=1";
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0)); };
const json = (status, body) => ({ status, body });
const E401 = json(401, { error: { code: "unauthenticated", message: "Sign in." } });
const ME = json(200, { account: { id: "acc_1", email: "a@b.co", name: "Ana Cruz", email_verified: true } });
const site = (extra = {}) => ({ id: MINE, template: "sante", display_name: "Ana's Store", ...extra });
const SITES = json(200, { items: [site()], next_cursor: null });
const DONE = json(200, { state: "minimum_complete", minimum_completed_at: "2026-11-10T08:00:00+08:00", missing: [], first_site: { id: MINE, display_name: "Ana's Store", subdomain: "anas" } });

/* One tab: the sessionStorage that lives across the page loads of a test. */
function tab(broken = []) {
  const map = new Map();
  const guard = (name, fn) => (...a) => { if (broken.includes(name)) throw new Error("blocked"); return fn(...a); };
  return { map, storage: {
    getItem: guard("getItem", (k) => (map.has(k) ? map.get(k) : null)),
    setItem: guard("setItem", (k, v) => { map.set(k, String(v)); }),
    removeItem: guard("removeItem", (k) => { map.delete(k); }),
  } };
}

/* One page load of the dash at `at`, with app.js and dashboard.js. `api` overrides answers by path; a function there is awaited. */
async function open(t, at = "/", { api = {}, noStorage = false, domainTab = false, sante = false } = {}) {
  const doc = makeDocument(), calls = [], replaced = [], listeners = {};
  const add = (parent, tag, attrs = {}) => { const n = doc.createElement(tag); for (const k of Object.keys(attrs)) n.setAttribute(k, attrs[k]); return parent.appendChild(n); };
  const main = add(doc.body, "main", { id: "main" });
  for (const v of VIEWS) {
    const view = add(main, "section", { id: "view-" + v }), head = add(view, "header", { "class": "view-head" });
    add(head, "p", { "class": "dash-eyebrow" }); add(head, "h1", { id: "h-" + v, tabindex: "-1" }); add(head, "p", { "class": "view-sub" });
    if (v === "overview") add(view, "div", { id: "ov-body" });
  }
  if (domainTab) { const a = add(doc.body, "a", { "data-domain-nav": "" }); doc.querySelectorAll = (sel) => (sel === "[data-domain-nav]" ? [a] : []); }
  const answers = { "/me/": ME, "/account/setup/": DONE, "/sites/": SITES, ...api };
  const fetch = async (url, opts) => {
    const p = url.replace("http://api.test/v1", "");
    calls.push(opts.method + " " + p);
    let a = answers[p] || json(404, { error: { code: "not_found", message: "Not found." } });
    if (typeof a === "function") a = await a();
    return { ok: a.status >= 200 && a.status < 300, status: a.status, json: () => Promise.resolve(a.body) };
  };
  const [pathname, rest = ""] = at.split(/(?=[?#])(.*)/s);
  const location = { pathname, search: rest.split("#")[0], hash: rest.includes("#") ? "#" + rest.split("#")[1] : "", replace(u) { replaced.push(u); }, assign() {} };
  const history = { replaceState(a, b, u) { const [p, q] = u.split("?"); location.pathname = p; location.search = q ? "?" + q : ""; }, pushState() {} };
  const window = { NO_CONFIG: { apiBase: "http://api.test/v1", siteUrl: "http://www.test" }, addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); } };
  const context = vm.createContext({ window, document: doc, location, history, console, URLSearchParams, Promise, setTimeout, clearTimeout, Intl, fetch });
  if (noStorage) Object.defineProperty(context, "sessionStorage", { get() { throw new Error("blocked"); } });
  else context.sessionStorage = t.storage;
  for (const f of ["app.js", "dashboard.js", ...(sante ? ["business.js", "sante.js"] : []), "pim-dash.js"]) vm.runInContext(read(f), context, { filename: f });
  await settle();
  return { D: window.NODash, window, calls, replaced, location, doc,
    overview: () => doc.getElementById("ov-body").all((n) => n.classList.contains("ov-stack")).length > 0,
    popup: () => doc.getElementById("ob-dlg-root") };
}
const stored = (t) => (t.map.has(KEY) ? JSON.parse(t.map.get(KEY)) : null);
const keep = (t, p, s, age = 0) => t.map.set(KEY, JSON.stringify({ p, t: Date.now() - age, ...(s === undefined ? {} : { s }) }));
/* A signed-out visit: /me/ answers 401. */
const signedOut = (t, at) => open(t, at, { api: { "/me/": E401 } });

test("a signed-out owner comes back to the page and store asked for, once", async () => {
  const t = tab();
  const gone = await signedOut(t, `/inbox/settings/?site=${MINE}`);
  assert.deepEqual(gone.replaced, [SIGNIN], "nothing is added to the sign-in address");
  assert.deepEqual([stored(t).p, stored(t).s, Object.keys(stored(t)).sort()], ["/inbox/settings/", MINE, ["p", "s", "t"]]);
  const home = await open(t, "/");
  assert.deepEqual(home.replaced, [`/inbox/settings/?site=${MINE}`]);
  assert.equal(t.map.has(KEY), false);
  const again = await open(t, "/");
  assert.deepEqual(again.replaced, [], "single use");
  assert.equal(again.overview(), true);
});

test("a page without a site id comes back without one", async () => {
  const t = tab();
  await signedOut(t, "/settings/billing/");
  assert.equal("s" in stored(t), false);
  assert.deepEqual((await open(t, "/")).replaced, ["/settings/billing/"]);
});

test("every other query part and the hash are dropped, and a bad site id is not kept", async () => {
  const t = tab();
  await signedOut(t, `/settings/billing/?setup=1&site=${MINE}&next=https://evil.test#connect=x`);
  assert.deepEqual((await open(t, "/")).replaced, [`/settings/billing/?site=${MINE}`]);
  for (const bad of ["site_short", "SITE_AAAAAAAAAAAAAAAAAAAA", MINE + "x", "%73" + MINE.slice(1), ""]) {
    await signedOut(t, "/account/?site=" + bad);
    assert.equal("s" in stored(t), false, bad);
  }
});

test("a 401 on any later call keeps the page too: JSON, upload and the product editor", async () => {
  for (const [name, fire] of [
    ["call", (p) => p.D.call("GET", "/late/")],
    ["send", (p) => p.D.send("POST", "/late/", {})],
    ["pim", (p) => { p.window.NOPimDash.use(MINE); return p.window.NOHq.call("GET", "me/"); }],
  ]) {
    const t = tab();
    const p = await open(t, "/account/", { api: { "/late/": E401, [`/sites/${MINE}/pim/me/`]: E401 } });
    await fire(p); await settle();
    assert.deepEqual(p.replaced, [SIGNIN], name);
    assert.equal(stored(t).p, "/account/", name);
  }
});

test("a page that is not on the list is not kept, and clears an older value", async () => {
  for (const at of ["/", "/inbox", "/INBOX/", "/inbox/x/", "/training/course/?id=1", "/settings/inbox/", "/journey/", "/product-information/preview/", "/logout/", "/distributors/"]) {
    const t = tab();
    keep(t, "/account/");
    const q = await signedOut(t, at);
    assert.deepEqual(q.replaced, [SIGNIN], at);
    assert.equal(t.map.has(KEY), false, at);
  }
});

test("the list is fixed: exact addresses from ROUTES and the product editor's sections", async () => {
  const pages = JSON.parse(JSON.stringify((await open(tab(), "/")).D.RETURN_PAGES));
  const routes = DASH.slice(DASH.indexOf("var ROUTES = {"), DASH.indexOf("var has = function"));
  const libs = [...read("pim/pim-lib-schema.js").matchAll(/path: "([a-z]+)"/g)].map((m) => `/product-information/libraries/${m[1]}/`);
  const pim = ["families", "groups", "categories", "review", "libraries/media", "libraries/links"].map((s) => `/product-information/${s}/`).concat(libs);
  for (const p of pages) assert.ok(pim.includes(p) || routes.includes(`"${p}": {`) || routes.includes(`ROUTES["${p}"]`), p);
  for (const p of pim) assert.ok(pages.includes(p), p);
  assert.equal(pages.includes("/"), false);
});

test("every other route is on the list: a new or dropped one fails here", async () => {
  const pages = (await open(tab(), "/")).D.RETURN_PAGES;
  const table = DASH.slice(DASH.indexOf("var ROUTES = {"), DASH.indexOf("var has = function"));
  const { ROUTES, MOVED } = vm.runInNewContext(table.replace(/D\.RETURN_PAGES = \[[\s\S]*?\];/, "") + ";({ ROUTES: ROUTES, MOVED: MOVED })");
  const sections = [...read("pim/pim-app.js").matchAll(/href: "(\/product-information\/[a-z/-]*)",/g)].map((m) => m[1])
    .concat([...read("pim/pim-lib-schema.js").matchAll(/path: "([a-z]+)"/g)].map((m) => `/product-information/libraries/${m[1]}/`));
  const excluded = {
    "/": "the home page: where sign-in already ends",
    "/training/course/": "its course is named by ?id=, which is not kept",
    "/product-information/preview/": "opened from a variant's editor; alone it names nothing to show",
    ...Object.fromEntries(Object.keys(MOVED).map((p) => [p, "moved address"])),
  };
  const every = [...new Set([...Object.keys(ROUTES), ...sections])];
  assert.ok(sections.includes("/product-information/preview/"), "the sections were read");
  for (const p of every) assert.equal(pages.includes(p), !(p in excluded), p + (p in excluded ? " is excluded: " + excluded[p] : " is not on the list"));
  for (const p of Object.keys(excluded)) assert.equal(pages.includes(p), false, p);
});

test("stored text is refused unless it is exactly a listed page, a fresh time and a good site id", async () => {
  const t = tab(), D = (await open(t, "/help/")).D;
  const take = (raw) => { t.map.set(KEY, raw); const got = D.takeReturn(); assert.equal(t.map.has(KEY), false, "deleted: " + raw); return got; };
  const now = Date.now(), v = (o) => JSON.stringify({ p: "/account/", t: now, ...o });
  assert.equal(take(v({})), "/account/");
  assert.equal(take(v({ s: MINE })), "/account/?site=" + MINE);
  assert.equal(take(v({ t: now - 14 * 60 * 1000 })), "/account/");
  for (const p of ["http://evil.test/account/", "https://dash.test/account/", "//evil.test", "//account/", "/\\evil.test", "\\/account/", "\\account\\", "/account\\",
    "%2faccount%2f", "/%2F%2Fevil.test", "/%5Cevil.test", "/%252F%252Fevil.test", "%252faccount/", "/account%2f", "evil.test", "javascript:alert(1)",
    " /account/", "/account/ ", "/account/\n", "/acc\tount/", "/account/\u0000", "/account/..", "/help/../account/", "/account/?site=" + MINE, "/account/#x",
    "/account/x/", "/account", "/nope/", "/", "", 7, null, true, ["/account/"], { p: "/account/" }]) assert.equal(take(v({ p })), "", JSON.stringify(p));
  for (const s of ["site_short", MINE + "&a=1", MINE + "#x", "../" + MINE, "", null, 5, [MINE], { id: MINE }]) assert.equal(take(v({ s })), "", JSON.stringify(s));
  for (const [name, o] of [["expired", { t: now - 15 * 60 * 1000 - 1000 }], ["from the future", { t: now + 60000 }], ["time as text", { t: String(now) }], ["no time", { t: undefined }],
    ["oversized", { pad: "x".repeat(200) }]]) assert.equal(take(v(o)), "", name);
  for (const raw of ["", "null", "7", '"/account/"', "[]", "{}", "{", "/account/"]) assert.equal(take(raw), "", raw);
});

test("a refused value leaves the home page as it is today", async () => {
  const t = tab();
  keep(t, "//evil.test");
  const p = await open(t, "/");
  assert.deepEqual([p.replaced, p.overview(), t.map.has(KEY)], [[], true, false]);
});

test("nothing saved: the same calls and page as with no storage at all", async () => {
  const a = await open(tab(), "/"), b = await open(tab(), "/", { noStorage: true });
  assert.deepEqual(a.calls, b.calls);
  assert.equal(a.calls.some((c) => c === "GET /sites/"), false, "no extra request");
  assert.deepEqual([a.replaced, a.overview()], [[], true]);
  const t = tab(), writes = [];
  for (const k of ["setItem", "removeItem"]) { const real = t.storage[k]; t.storage[k] = (...x) => { writes.push(k); real(...x); }; }
  await open(t, "/");
  assert.deepEqual(writes, [], "nothing is written or removed");
});

test("only the home page takes the value: another page and an unknown address leave it", async () => {
  for (const at of ["/help/", "/nope/"]) {
    const t = tab();
    keep(t, "/account/");
    const p = await open(t, at);
    assert.deepEqual([p.replaced, t.map.has(KEY)], [[], true], at);
  }
});

test("sign out clears the value, and a late 401 does not keep the page", async () => {
  const t = tab();
  const p = await open(t, "/account/", { api: { "/auth/logout/": E401, "/late/": E401 } });
  keep(t, "/help/");
  p.D.signOut();
  assert.equal(t.map.has(KEY), false, "cleared at once");
  await settle();
  await p.D.call("GET", "/late/");
  assert.equal(t.map.has(KEY), false);
});

test("sessionStorage missing or throwing is today's behaviour", async () => {
  for (const broken of [["getItem"], ["setItem"], ["removeItem"], ["getItem", "setItem", "removeItem"]]) {
    const t = tab(broken);
    const out = await signedOut(t, "/account/");
    assert.deepEqual(out.replaced, [SIGNIN], String(broken));
    if (broken.includes("removeItem")) keep(t, "/account/"); /* cannot be made single use, so it is not followed */
    const home = await open(t, "/");
    assert.deepEqual([home.replaced, home.overview()], [[], true], String(broken));
    home.D.signOut();
  }
  const gone = await open(tab(), "/account/", { noStorage: true, api: { "/me/": E401 } });
  assert.deepEqual(gone.replaced, [SIGNIN]);
  (await open(tab(), "/", { noStorage: true })).D.signOut();
});

test("a reviewer's session stays on the home page and the value is deleted", async () => {
  const t = tab();
  keep(t, "/inbox/", MINE);
  const p = await open(t, "/", { api: { "/sites/": json(200, { items: [site({ inbox_here: true })] }) } });
  assert.deepEqual([p.replaced, p.overview(), t.map.has(KEY)], [[], true, false]);
});

test("a failed sites read keeps the home page; a 401 there leaves for sign-in only", async () => {
  const t = tab();
  keep(t, "/inbox/");
  const p = await open(t, "/", { api: { "/sites/": json(500, {}) } });
  assert.deepEqual([p.replaced, p.overview(), t.map.has(KEY)], [[], true, false]);
  keep(t, "/inbox/");
  const q = await open(t, "/", { api: { "/sites/": E401 } });
  assert.deepEqual([q.replaced, q.overview(), t.map.has(KEY)], [[SIGNIN], false, false], "the page behind is not drawn");
});

test("an unfinished setup, a blocked one or a failed read keeps the home page", async () => {
  for (const [name, setup] of [
    ["step 1", json(200, { state: "not_started", can_create_site: true, first_site: null, missing: [] })],
    ["step 3", json(200, { state: "in_progress", first_site: { id: MINE }, missing: ["business_name"] })],
    ["site removed", json(200, { state: "blocked", blocked_reason: "first_site_removed" })],
    ["failed", json(500, {})],
  ]) {
    const t = tab();
    keep(t, "/settings/billing/");
    const p = await open(t, "/", { api: { "/account/setup/": setup, [`/sites/${MINE}/`]: json(200, {}) } });
    assert.deepEqual([p.replaced, t.map.has(KEY)], [[], false], name);
    if (name === "step 1" || name === "step 3") assert.ok(p.popup(), name + ": the popup opens");
  }
});

test("an owner who clicked elsewhere while the home page was loading is not moved", async () => {
  const t = tab();
  keep(t, "/inbox/");
  let answer;
  const p = await open(t, "/", { api: { "/account/setup/": () => new Promise((r) => { answer = r; }) } });
  p.location.pathname = "/account/";
  answer(DONE); await settle();
  assert.deepEqual(p.replaced, []);
});

test("a page that answers 401 again ends at sign-in, with no bounce", async () => {
  const t = tab();
  await signedOut(t, "/account/");
  assert.deepEqual((await open(t, "/")).replaced, ["/account/"]);
  const again = await signedOut(t, "/account/");
  assert.deepEqual(again.replaced, [SIGNIN], "one move, to sign-in; only a new sign-in opens the page again");
});

test("a kept store that is not one of this account's stores keeps the home page", async () => {
  const t = tab();
  await signedOut(t, "/settings/billing/?site=" + OTHER); /* another account signs in next, in the same tab */
  const home = await open(t, "/");
  assert.deepEqual([home.replaced, home.overview(), t.map.has(KEY)], [[], true, false]);
  assert.equal(home.calls.some((c) => c.includes(OTHER)), false);
  keep(t, "/settings/billing/", OTHER);
  const none = await open(t, "/", { api: { "/sites/": json(200, { items: [], next_cursor: null }) } });
  assert.deepEqual(none.replaced, []);
});

test("a kept page without a store still returns, for any account", async () => {
  const t = tab();
  keep(t, "/settings/billing/");
  assert.deepEqual((await open(t, "/", { api: { "/sites/": json(200, { items: [], next_cursor: null }) } })).replaced, ["/settings/billing/"]);
});

test("a store that may be on a later page of the sites list is not dropped", async () => {
  const t = tab();
  keep(t, "/settings/billing/", OTHER);
  const home = await open(t, "/", { api: { "/sites/": json(200, { items: [site()], next_cursor: MINE }) } });
  assert.deepEqual(home.replaced, ["/settings/billing/?site=" + OTHER]);
});

test("a session that ends during the catalog-owner check keeps Product Information for after sign-in", async () => {
  for (const [name, api] of [["sites read", { "/sites/": E401 }], ["settings read", { [`/sites/${MINE}/sante/settings/`]: E401 }]]) {
    const t = tab();
    let late; /* a call still in flight, refused after the check's own 401 */
    api["/account/setup/"] = () => new Promise((r) => { late = r; });
    const p = await open(t, `/product-information/?site=${MINE}`, { sante: true, api });
    assert.ok(p.calls.includes("GET " + Object.keys(api)[0]), name);
    late(E401); await settle();
    assert.ok(p.replaced.length && p.replaced.every((u) => u === SIGNIN), name);
    assert.deepEqual([stored(t)?.p, stored(t)?.s], ["/product-information/", MINE], name);
    assert.deepEqual((await open(t, "/")).replaced, [`/product-information/?site=${MINE}`], name);
  }
});

test("a signed-in owner who is not the catalog owner still goes to the Overview", async () => {
  const t = tab();
  const p = await open(t, "/product-information/", { sante: true, api: { [`/sites/${MINE}/sante/settings/`]: json(200, { catalog_owner: false }) } });
  assert.deepEqual([p.location.pathname, p.replaced, t.map.has(KEY)], ["/", [], false]);
});
