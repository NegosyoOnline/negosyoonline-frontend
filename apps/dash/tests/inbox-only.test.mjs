/* A reviewer's session (z8uq9myu18, ruling META-REVIEWER-SETTINGS-ERRORS): GET /me/ says `inbox_only: true`, and the dash then offers only
   Overview, the Inbox and the Inbox's own Settings. Every other address lands on /inbox/, no link reaches one, and nothing the server
   refuses this session is asked for. Absent, false or anything but true is the dashboard of every other session.
   The real index.html is parsed into the stand-in document and every page script it loads is run; the fake API refuses what the server refuses. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { makeDocument } from "./dom.mjs";

const PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const HTML = fs.readFileSync(path.join(PUB, "index.html"), "utf8");
const SCRIPTS = [...HTML.matchAll(/<script src="\/assets\/js\/([a-z-]+\.js)\?/g)].map((m) => m[1]).filter((f) => f !== "theme.js" && f !== "config.js");
const SITE = "site_aaaaaaaaaaaaaaaaaaaa", REF = "fm_aaaaaaaaaaaaaaaaaaaaaaaa";
const BASE = `/sites/${SITE}/inquiries/`;
const KEPT = ["/", "/inbox/", "/inbox/settings/"];
const settle = async () => { for (let i = 0; i < 60; i++) await new Promise((r) => setTimeout(r, 0)); };

/* ---- the stand-in document: index.html's elements, and the selectors the scripts use ---- */
function compound(n, sel) {
  const nots = [];
  sel = sel.replace(/:not\(([^)]*)\)/g, (_, s) => { nots.push(s); return ""; });
  const parts = sel.match(/^[a-z0-9]+|\*|#[\w-]+|\.[\w-]+|\[[^\]]*\]/gi) || [];
  return parts.every((p) => {
    if (p === "*") return true;
    if (p[0] === "#") return n.id === p.slice(1);
    if (p[0] === ".") return n.classList.contains(p.slice(1));
    if (p[0] === "[") { const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(p); return n.hasAttribute(m[1]) && (m[2] === undefined || n.getAttribute(m[1]) === m[2]); }
    return n.tagName === p.toUpperCase();
  }) && nots.every((s) => !compound(n, s));
}
function matches(n, selector) {
  return selector.split(",").some((one) => {
    const chain = one.trim().replace(/\s*>\s*/g, " >").split(/\s+/);
    const test = (node, i) => {
      const child = chain[i][0] === ">", sel = child ? chain[i].slice(1) : chain[i];
      if (!compound(node, sel)) return false;
      if (i === 0) return true;
      for (let p = node.parentNode; p; p = p.parentNode) { if (test(p, i - 1)) return true; if (child) return false; }
      return false;
    };
    return test(n, chain.length - 1);
  });
}
function extend(doc) {
  const proto = Object.getPrototypeOf(doc.createElement("div"));
  proto.matches = function (s) { return matches(this, s); };
  proto.querySelectorAll = function (s) { return this.all((n) => matches(n, s)); };
  proto.querySelector = function (s) { return this.querySelectorAll(s)[0] || null; };
  proto.contains = function (n) { for (; n; n = n.parentNode) if (n === this) return true; return false; };
  proto.replaceChild = function (fresh, old) { this.insertBefore(fresh, old); this.removeChild(old); return old; };
  proto.dispatchEvent = function (e) { return this.fire(e.type); };
  proto.click = function () { return this.fire("click"); };
  proto.cloneNode = function () {
    const c = doc.createElement(this.tagName.toLowerCase());
    Object.assign(c.attrs, this.attrs); c.hidden = this.hidden; c.text = this.text;
    this.childNodes.forEach((k) => { if (k.text !== null) { const t = doc.createTextNode(k.text); t.parentNode = c; c.childNodes.push(t); } else c.appendChild(k.cloneNode()); });
    return c;
  };
  if (!Object.getOwnPropertyDescriptor(proto, "className")) {
    Object.defineProperty(proto, "className", { configurable: true, get() { return this.attrs["class"] || ""; }, set(v) { this.attrs["class"] = v; } });
    Object.defineProperty(proto, "id", { configurable: true, get() { return this.attrs.id || ""; }, set(v) { this.attrs.id = v; } });
  }
  doc.querySelectorAll = (s) => doc.body.querySelectorAll(s);
  doc.querySelector = (s) => doc.body.querySelector(s);
}
function parse(doc) {
  const source = HTML.slice(HTML.indexOf("<body"), HTML.indexOf("</body>")).replace(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<noscript>[\s\S]*?<\/noscript>/g, "");
  const token = /<(\/?)([a-z][\w-]*)((?:\s*[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/gi;
  const open = [doc.body];
  for (const [, close, tag, attrs, self, text] of source.matchAll(token)) {
    if (text !== undefined) { if (text.trim()) { const t = doc.createTextNode(text); t.parentNode = open.at(-1); open.at(-1).childNodes.push(t); } continue; }
    if (tag === "body") continue;
    if (close) { open.pop(); continue; }
    const n = open.at(-1).appendChild(doc.createElement(tag));
    for (const [, k, v] of attrs.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) n.setAttribute(k, v || "");
    n.hidden = n.hasAttribute("hidden");
    if (!self && !/^(img|input|br|hr|meta|link)$/i.test(tag)) open.push(n);
  }
}

function makeClock() {
  let now = 0, seq = 0, timers = [];
  return {
    setTimeout(fn, ms) { const id = ++seq; timers.push({ id, at: now + (ms || 0), fn }); return id; },
    clearTimeout(id) { timers = timers.filter((t) => t.id !== id); },
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = timers.filter((t) => t.at <= end).sort((x, y) => x.at - y.at || x.id - y.id)[0];
        if (!next) break;
        timers = timers.filter((t) => t !== next); now = next.at; next.fn(); await settle();
      }
      now = end; await settle();
    },
  };
}

/* `flag` is /me/'s inbox_only; undefined leaves the key out. A reviewer (`flag === true`) is refused what the server refuses it. */
async function boot(flag, url = "/", { setup = { state: "minimum_complete", first_site: { id: SITE, display_name: "Test Store" } }, loading = false, paused = false, holdSites = false, kept, tab, marked = true } = {}) {
  const reviewer = flag === true, calls = [], streams = [], clock = makeClock(), history = [], shown = [];
  const doc = makeDocument();
  extend(doc); parse(doc);
  doc.title = ""; doc.hidden = false; doc.readyState = loading ? "loading" : "complete";
  const location = { replaced: null, assign() {}, replace(u) { this.replaced = u; }, reload() {} };
  const setUrl = (u) => { const i = u.indexOf("?"); location.pathname = i < 0 ? u : u.slice(0, i); location.search = i < 0 ? "" : u.slice(i); };
  setUrl(url);
  const on = {};
  const hist = { pushState(a, b, u) { setUrl(u); history.push(u); }, replaceState(a, b, u) { setUrl(u); history.push(u); } };
  const site = { id: SITE, template: "sante", display_name: "Test Store", host: "store.negosyotest.com", held: paused, ...(reviewer && marked ? { inbox_here: true } : {}) };
  const at = new Date().toISOString();
  const row = { ref: REF, display_name: "Maria Santos", snippet: "Hi po", updated_at: at, channel: "messenger", status: "open", unread: true };
  const me = { account: { id: "acc_1", email: "owner@example.test", name: "Test Owner", email_verified: true }, ...(flag === undefined ? {} : { inbox_only: flag }) };
  const answers = {
    "/me/": me, "/sites/": { items: [site], next_cursor: null }, "/account/setup/": setup,
    [BASE + "channels/"]: { webchat_enabled: true, sms_available: true, messenger_available: true, chat_paused_until: new Date(Date.now() + 7200000).toISOString() },
    [BASE + "unread/"]: { count: 1 }, [BASE + "conversations/"]: { items: [row], stored_next_cursor: null, unread_total: 1 },
    [`${BASE}conversations/${REF}/`]: { ...row, messages: [{ id: "m1", direction: "in", text: "Hi po", at }], replies: [], reply: { open: true, reason: "" } },
    [`${BASE}conversations/${REF}/read/`]: {}, [`${BASE}conversations/${REF}/reply/`]: { state: "sent" },
    [`${BASE}conversations/${REF}/close/`]: {}, [`${BASE}conversations/${REF}/reopen/`]: {},
    [BASE + "messenger/connection/"]: { status: "active", page_name: "Test Page" }, "/auth/logout/": {},
  };
  const fetch = (u, opts) => {
    const p = u.replace("http://api.test/v1", ""), bare = p.split("?")[0];
    calls.push(opts.method + " " + p);
    if (holdSites && bare === "/sites/") return new Promise(() => {});
    const ok = Object.prototype.hasOwnProperty.call(answers, bare);
    const status = ok ? 200 : reviewer ? 403 : 404;
    return Promise.resolve({ ok, status, json: () => Promise.resolve(ok ? answers[bare] : { error: { code: "forbidden", message: "This sign-in cannot do that." } }) });
  };
  class EventSource { constructor(u) { this.url = u; this.readyState = 0; streams.push(this); } addEventListener() {} close() {} }
  const window = { NO_CONFIG: { apiBase: "http://api.test/v1", siteUrl: "https://www.example.test" }, history: hist, innerHeight: 800, innerWidth: 1200,
    NODashTheme: { current: () => "dark", set() {}, onChange() {} }, matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }), scrollTo() {},
    addEventListener(t, f) { (on[t] = on[t] || []).push(f); }, removeEventListener(t, f) { on[t] = (on[t] || []).filter((x) => x !== f); } };
  const store = { getItem: () => null, setItem() {}, removeItem() {} };
  /* `kept` is the page asked for before signing in (ClickUp z8uq9myvdu), as app.js left it in this tab. */
  const tabMap = tab || new Map(kept ? [["no_return", JSON.stringify({ t: Date.now(), ...kept })]] : []);
  const tabStore = { getItem: (k) => (tabMap.has(k) ? tabMap.get(k) : null), setItem(k, v) { tabMap.set(k, String(v)); }, removeItem(k) { tabMap.delete(k); } };
  const context = vm.createContext({ window, document: doc, location, history: hist, fetch, EventSource, Event: class { constructor(type) { this.type = type; } }, navigator: {}, console, URLSearchParams, URL, Promise, Intl, Uint8Array, Date, FormData,
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, localStorage: store, sessionStorage: tabStore, requestAnimationFrame() {} });
  for (const f of SCRIPTS) {
    vm.runInContext(fs.readFileSync(path.join(PUB, "assets", "js", f), "utf8"), context, { filename: f });
    /* Note every page module the router opens. */
    for (const [name, mod] of Object.entries(window)) {
      if (!/^NO/.test(name) || !mod || typeof mod.show !== "function" || mod.spied) continue;
      const show = mod.show; mod.spied = true; mod.show = function (...a) { shown.push(name); return show.apply(this, a); };
    }
  }
  await settle();
  const $ = (id) => doc.getElementById(id);
  const here = () => location.pathname + location.search;
  const visible = (n) => { for (; n && n !== doc.body; n = n.parentNode) if (n.hidden) return false; return true; };
  /* A link counts as offered when neither it nor anything around it is hidden. The More sheet and menus are read as if opened. */
  const offered = (scope) => doc.querySelectorAll(scope).filter((a) => { for (let n = a; n && n !== doc.body; n = n.parentNode) if (n.hidden && !/acct-menu/.test(n.className)) return false; return true; }).map((a) => a.getAttribute("href"));
  const views = () => doc.body.all((n) => /^view-/.test(n.id) && n.tagName === "SECTION" && !n.hidden).map((n) => n.id);
  return { doc, $, calls, streams, clock, history, shown, location, here, visible, offered, views, window, tabMap,
    async navigate(u) { setUrl(u); (on.popstate || []).slice().forEach((f) => f({ type: "popstate" })); await settle(); },
    async loaded() { doc.readyState = "complete"; doc.fire("DOMContentLoaded"); await settle(); },
    async click(href) { const a = doc.createElement("a"); a.setAttribute("href", href); doc.body.appendChild(a); doc.fire("click", { target: a, button: 0 }); a.remove(); await settle(); } };
}

const NAV = "#side a, #tabs a, #more-sheet a, .acct-menu a[data-menu-link], #set-tabs a";
const ALL_LINKS = "a[href]";
const inApp = (hrefs) => hrefs.filter((h) => h && h.startsWith("/"));
/* Everything the server refuses a reviewer's session. */
const ALLOWED = /^(GET \/(me|sites|account\/setup)\/$|(GET|POST|DELETE) \/sites\/[a-z0-9_]+\/inquiries\/(channels|unread|conversations|messenger)\/|POST \/auth\/logout\/$)/;
const refused = (calls) => calls.filter((c) => !ALLOWED.test(c) || /stream|comments|sms|contacts/.test(c.split("?")[0]));

const REMOVED = ["/settings/business/", "/settings/general/", "/settings/billing/", "/settings/payments/", "/settings/meta-pixel/", "/settings/notices/", "/settings/domain/",
  "/orders/", "/account/", "/help/", "/sms/", "/sms/bulk/", "/sms/schedule/", "/sms/settings/", "/training/", "/training/course/", "/training/live/", "/media/", "/prospect-list/", "/contacts/",
  "/distributors/", "/product-information/", "/product-information/families/", "/settings/sante/", "/settings/sms-gateway/", "/journey/", "/product-education/", "/no-such-page/"];

test("every address that is not kept lands on /inbox/ and no page module but the Inbox's is opened", async () => {
  for (const url of REMOVED) {
    const t = await boot(true, url);
    assert.equal(t.here(), "/inbox/", url);
    assert.deepEqual(t.views(), ["view-inbox"], url);
    assert.deepEqual(t.shown.filter((n) => n !== "NOInbox" && n !== "NOInboxSettings"), [], url);
    assert.equal(t.doc.title, "Inbox | NegosyoOnline", url);
    assert.deepEqual(refused(t.calls), [], url);
  }
});

test("a valid ?site= is kept on the way to the Inbox, and nothing else of the query", async () => {
  assert.equal((await boot(true, `/settings/billing/?site=${SITE}&pay=send`)).here(), `/inbox/?site=${SITE}`);
  assert.equal((await boot(true, `/distributors/?site=${SITE}`)).here(), `/inbox/?site=${SITE}`);
  assert.equal((await boot(true, "/settings/billing/?site=7")).here(), "/inbox/");
});

test("back, forward and a followed link to a removed address land on /inbox/ too", async () => {
  const t = await boot(true, "/");
  for (const url of ["/settings/billing/", "/account/", "/help/"]) {
    await t.navigate(url);
    assert.equal(t.here(), "/inbox/", url);
    assert.deepEqual(t.views(), ["view-inbox"], url);
    await t.navigate("/");
    await t.click(url);
    assert.equal(t.here(), "/inbox/", url);
  }
  assert.deepEqual(t.shown.filter((n) => n !== "NOInbox" && n !== "NOInboxSettings"), []);
});

test("kept addresses open, with their query; the Facebook return lands on the Inbox Settings card", async () => {
  assert.deepEqual((await boot(true, "/")).views(), ["view-overview"]);
  assert.equal((await boot(true, `/inbox/?site=${SITE}`)).here(), `/inbox/?site=${SITE}`);
  for (const url of ["/inbox/settings/", "/settings/inbox/"]) {
    const t = await boot(true, url);
    assert.equal(t.here(), "/inbox/settings/", url);
    assert.match(t.$("ibs-root").textContent, /Facebook Messenger[\s\S]*Test Page/, url);
  }
});

test("no link reaches a removed page, in the menus, the More sheet, the quick search, the Overview or the Inbox", async () => {
  for (const url of ["/", "/inbox/", "/inbox/settings/"]) {
    const t = await boot(true, url);
    for (const href of inApp(t.offered(NAV))) assert.ok(KEPT.includes(href), url + " offers " + href);
    for (const href of inApp(t.doc.querySelectorAll(ALL_LINKS).filter(t.visible).map((a) => a.getAttribute("href")))) assert.ok(KEPT.includes(href), url + " shows " + href);
    assert.deepEqual(t.doc.querySelectorAll(".qs").map((n) => n.hidden), [true, true]);
    assert.equal(t.$("tab-more").hidden, true, "the More sheet would hold nothing");
    assert.doesNotMatch(t.doc.body.all((n) => n.classList.contains("sheet-label") && t.visible(n)).map((n) => n.textContent).join(), /Settings/);
    assert.equal(t.$("set-tabs").hidden, true);
  }
});

test("Overview, Inbox, Sign out and the theme toggle stay; the Overview keeps only the messages card", async () => {
  const t = await boot(true, "/");
  assert.deepEqual(inApp(t.offered("#side .side-nav > a")), ["/", "/inbox/"]);
  assert.deepEqual(inApp(t.offered("#tabs > a")), ["/", "/inbox/"]);
  for (const id of ["acct-menu", "acct-menu-top"]) {
    const rows = t.$(id).all((n) => n.classList.contains("menu-row") && !n.hidden && !n.classList.contains("menu-legal"));
    assert.deepEqual(rows.map((n) => n.textContent.trim()), ["Light theme", "Sign out"], id);
  }
  const cards = t.$("ov-body").all((n) => n.classList.contains("ov-need-item"));
  assert.deepEqual(cards.map((a) => a.getAttribute("href")), ["/inbox/"]);
  assert.doesNotMatch(t.$("ov-body").textContent, /referral|cannot do that|could not load|couldn.t load/i);
  t.doc.querySelectorAll("[data-signout]")[0].fire("click");
  await settle();
  assert.ok(t.calls.includes("POST /auth/logout/"));
});

test("an unfinished setup opens no popup for this session: its saves are refused", async () => {
  for (const setup of [{ state: "not_started", can_create_site: true }, { state: "in_progress", first_site: { id: SITE, display_name: "Test Store" }, minimum_completed_at: "2026-01-01T00:00:00Z", missing: ["business_name"] }]) {
    const t = await boot(true, "/", { setup });
    assert.equal(t.$("ob-dlg-root"), null);
    assert.doesNotMatch(t.$("ov-body").textContent, /Setup needs attention/);
    for (const a of t.$("ov-body").querySelectorAll("a[href]")) assert.ok(KEPT.includes(a.getAttribute("href")));
  }
});

test("nothing the server refuses is asked for, and no live feed is opened, while messages keep being read", async () => {
  const t = await boot(true, "/");
  await t.clock.advance(130000);
  await t.navigate("/inbox/");
  t.$("ib-root").all((n) => n.classList.contains("ib-item"))[0].fire("click");
  await settle();
  const box = t.$("ib-rb");
  box.value = "Hello"; box.fire("input");
  t.$("ib-root").all((n) => n.tagName === "BUTTON" && n.textContent === "Send")[0].fire("click");
  await settle();
  await t.clock.advance(70000);
  await t.navigate("/inbox/settings/");
  await t.navigate("/");
  await t.clock.advance(130000);
  assert.deepEqual(refused(t.calls), []);
  assert.equal(t.streams.length, 0);
  assert.ok(t.calls.includes(`POST ${BASE}conversations/${REF}/reply/`));
  assert.ok(t.calls.includes(`GET ${BASE}unread/?channel=nosms`));
});

test("the website-chat pause notice, whose button leads to a card this session does not have, is not shown", async () => {
  const t = await boot(true, "/inbox/");
  assert.doesNotMatch(t.$("ib-root").textContent, /Website chat is paused/);
});

test("while the store is still being read, the Inbox draws no channel tab this session does not have", async () => {
  const t = await boot(true, "/settings/billing/", { holdSites: true });
  assert.deepEqual(t.$("ib-root").all((n) => n.classList.contains("ib-tab")).map((b) => b.textContent), []);
});

test("before the page scripts have all run, the menus already offer nothing removed", async () => {
  const t = await boot(true, "/settings/billing/", { loading: true });
  for (const href of inApp(t.offered(NAV))) assert.ok(KEPT.includes(href), href);
  assert.deepEqual(t.views(), []);
  assert.equal(t.$("set-tabs").hidden, true);
  await t.loaded();
  assert.equal(t.here(), "/inbox/");
});

test("every other session is as before: the field absent, false or not a boolean changes nothing", async () => {
  const snapshot = async (flag, url) => {
    const t = await boot(flag, url);
    await t.clock.advance(70000);
    return { here: t.here(), history: t.history, calls: t.calls, views: t.views(), shown: t.shown, streams: t.streams.length,
      links: t.offered(NAV), hidden: t.doc.body.all().map((n) => (n.hidden ? 1 : 0)).join("") };
  };
  for (const url of ["/", "/settings/billing/", "/account/", "/help/", "/inbox/"]) {
    const absent = await snapshot(undefined, url);
    assert.equal(absent.here, url);
    for (const flag of [false, "true", 1, null]) assert.deepEqual(await snapshot(flag, url), absent, url + " " + String(flag));
  }
  const t = await boot(undefined, "/");
  for (const href of ["/settings/business/", "/settings/billing/", "/settings/payments/", "/account/", "/help/"]) assert.ok(t.offered(NAV).includes(href), href);
  for (const part of ["/billing/", "/overview/", "/account/referrals/", "/training/courses/", "/media/", "/domain/", "/meta/", "/member-notices/"]) assert.ok(t.calls.some((c) => c.includes(part)), part);
  assert.equal(t.$("tab-more").hidden, false);
});

/* ---- return after sign-in (ClickUp z8uq9myvdu): a reviewer's session never follows a kept page (acceptance 5: its login is as before) ---- */
/* Lands on the Overview with the value taken, and asks for exactly what it asks for with nothing kept: no read for the return. */
async function staysHome(kept, options = {}) {
  const plain = await boot(true, "/", options), t = await boot(true, "/", { ...options, kept }), name = JSON.stringify([kept, options]);
  await plain.clock.advance(70000);
  await t.clock.advance(70000);
  assert.equal(t.location.replaced, null, name);
  assert.equal(t.tabMap.size, 0, name);
  assert.equal(t.here(), "/", name);
  assert.deepEqual(t.views(), ["view-overview"], name);
  assert.deepEqual(t.shown, [], name);
  assert.deepEqual(t.calls, plain.calls, name);
  if (options.marked !== false) assert.deepEqual(refused(t.calls), [], name); /* unmarked, which the server never sends, only shows the rule rests on inbox_only */
  for (const href of inApp(t.offered(NAV))) assert.ok(KEPT.includes(href), name + " offers " + href);
  return t;
}
const OTHER = "site_bbbbbbbbbbbbbbbbbbbb";

test("a reviewer's session lands on the Overview though an Inbox page was kept, and no later session in the tab can follow it", async () => {
  for (const kept of [{ p: "/inbox/settings/", s: SITE }, { p: "/inbox/" }]) {
    for (const marked of [true, false]) {
      const t = await staysHome(kept, { marked });
      const next = await boot(undefined, "/", { tab: t.tabMap });
      assert.equal(next.location.replaced, null, JSON.stringify(kept));
      assert.deepEqual(next.views(), ["view-overview"]);
    }
  }
});

test("a reviewer's session lands on the Overview for a kept page it is not offered, or a store that is not its own", async () => {
  const cases = REMOVED.filter((p) => p !== "/no-such-page/").map((p) => ({ p })).concat([{ p: "/inbox/settings/", s: OTHER }, { p: "/inbox/", s: OTHER }]);
  for (const kept of cases) {
    const t = await staysHome(kept);
    assert.ok(!t.calls.some((c) => c.includes(OTHER)), JSON.stringify(kept));
  }
  await staysHome({ p: "/settings/billing/" }, { marked: false });
});

test("a reviewer's session with an unfinished setup stays on the Overview, with no popup", async () => {
  const t = await staysHome({ p: "/inbox/" }, { setup: { state: "not_started", can_create_site: true } });
  assert.equal(t.$("ob-dlg-root"), null);
});
