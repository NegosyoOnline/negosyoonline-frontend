/* The Inbox moved to the Santé Dashboard (ClickUp z8uq9mpu7f, S3 of the sales menus): for an Account whose site is a Santé site /inbox/ shows the "Moved to your
   Santé Dashboard" card (button to https://<store host>/dashboard/partnership/store-inbox/), reads no conversation, polls nothing, and the Inbox menu stays hidden;
   /inbox/settings/ keeps working; a site that is not a Santé site keeps the old Inbox. The real scripts run in a vm with the small stand-in document. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { makeDocument } from "./dom.mjs";

const JS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "assets", "js");
const read = (f) => fs.readFileSync(path.join(JS, f), "utf8");
const HTML = fs.readFileSync(path.join(JS, "..", "..", "index.html"), "utf8");
const A = "site_aaaaaaaaaaaaaaaaaaaa", B = "site_bbbbbbbbbbbbbbbbbbbb";
const BASE = `/sites/${A}/inquiries/`;
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 8; i++) await tick(); };
const site = (id, over = {}) => ({ id, template: "sante", display_name: "Nena's Barley Shop", business_name: "Nena's Trading", host: "nena.negosyotest.com", store_host: "nena.negosyotest.com", ...over });

function makeClock() {
  let now = 0, seq = 0, timers = [];
  return {
    setTimeout(fn, ms) { const id = ++seq; timers.push({ id, at: now + (ms || 0), fn }); return id; },
    clearTimeout(id) { timers = timers.filter((t) => t.id !== id); },
    pending: () => timers.length,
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

function boot({ sites = [site(A)], search = "", withMoved = true, sms = false } = {}) {
  const doc = makeDocument(), calls = [], clock = makeClock();
  const make = doc.createElement;
  doc.createElement = (tag) => { const n = make(tag); n.replaceChild = (fresh, old) => { n.insertBefore(fresh, old); n.removeChild(old); return old; }; n.dispatchEvent = (e) => n.fire(e.type); return n; };
  doc.createTextNode = (t) => { const w = make("span"); w.textContent = t; return w.firstChild; };
  const page = doc.body.appendChild(doc.createElement("div")); page.setAttribute("id", "view-inbox");
  const setBox = doc.createElement("div"); setBox.setAttribute("id", "ib-settings"); setBox.hidden = true;
  for (const id of ["ib-root", "ib-live"]) { const n = doc.createElement("div"); n.setAttribute("id", id); page.appendChild(n); }
  for (const id of ["ibs-root", "ibs-live", "ibs-sms-root", "sg-root", "sg-live", "sg-dialog-slot"]) { const n = doc.createElement("div"); n.setAttribute("id", id); if (id !== "ibs-live" && id !== "sg-live" && id !== "sg-dialog-slot") n.hidden = true; setBox.appendChild(n); }
  page.appendChild(setBox);
  const nav = [0, 1].map(() => { const a = doc.createElement("a"); a.setAttribute("data-inbox-nav", ""); a.hidden = true; page.appendChild(a); return a; });
  doc.querySelectorAll = (sel) => (sel === "[data-inbox-nav]" ? nav : []);
  const fetch = (url, opts) => {
    const p = url.replace("http://api.test/v1", "");
    calls.push(opts.method + " " + p);
    let a = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    if (opts.method === "GET" && p === "/sites/") a = { status: 200, body: { items: sites, next_cursor: null } };
    else if (p === BASE + "channels/") a = { status: 200, body: { chat_enabled: true, paused_until: null, daily_limit: 100, sms_available: sms } };
    else if (/\/inquiries\/conversations\/(\?.*)?$/.test(p)) a = { status: 200, body: { items: [{ ref: "wc_aaaaaaaaaaaaaaaaaaaaaaaa", display_name: "Maria Santos", snippet: "Hi po", updated_at: new Date().toISOString(), channel: "webchat", source: "stored", status: "open", unread: false }], stored_next_cursor: null, unread_total: 0 } };
    return Promise.resolve({ ok: a.status >= 200 && a.status < 300, status: a.status, json: () => Promise.resolve(a.body) });
  };
  const winListeners = {};
  const window = { NO_CONFIG: { apiBase: "http://api.test/v1", siteUrl: "http://www.test" }, addEventListener(t, f) { (winListeners[t] = winListeners[t] || []).push(f); }, removeEventListener() {}, innerHeight: 800, history: { replaceState() {} } };
  const storage = { getItem: () => null, removeItem() {}, setItem() {} };
  const context = vm.createContext({ window, document: doc, Event: class { constructor(type) { this.type = type; } }, location: { search, pathname: "/inbox/", replace() {}, assign() {}, href: "" }, console, URLSearchParams, Promise, Intl, Uint8Array, Date,
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, localStorage: storage, sessionStorage: storage, requestAnimationFrame() {}, fetch });
  vm.runInContext(read("app.js"), context, { filename: "app.js" });
  if (withMoved) vm.runInContext(read("inbox-moved.js"), context, { filename: "inbox-moved.js" });
  vm.runInContext(read("inbox-sms.js"), context, { filename: "inbox-sms.js" });
  vm.runInContext(read("inbox.js"), context, { filename: "inbox.js" });
  vm.runInContext(read("inbox-settings.js"), context, { filename: "inbox-settings.js" });
  const $ = (id) => doc.getElementById(id);
  return { doc, calls, clock, nav, window, $, links: (n) => n.all((x) => x.tagName === "A"),
    async open(tab = "") { window.NOInbox.show("inbox", tab); await settle(); } };
}

test("a Santé site: /inbox/ is the Moved card, with the button to the store's Store Inbox, and nothing is read", async () => {
  const t = boot();
  await t.open();
  const root = t.$("ib-root");
  assert.match(root.textContent, /Moved to your Santé Dashboard/);
  assert.match(root.textContent, /Nena's Barley Shop/);
  assert.match(root.textContent, /Sign in on your store as your member, then open Store Inbox/);
  const btn = t.links(root)[0];
  assert.equal(btn.getAttribute("href"), "https://nena.negosyotest.com/dashboard/partnership/store-inbox/");
  assert.equal(btn.textContent, "Open Store Inbox in your Santé Dashboard");
  assert.ok(t.links(root).some((a) => a.getAttribute("href") === "/account/"));
  assert.deepEqual(t.calls, ["GET /sites/"], "only the sites are read: no conversation, no channels, no comments");
  assert.equal(root.all((n) => n.classList.contains("ib-split")).length, 0, "no list or thread pane");
});

test("the card keeps the way to Inbox Settings (Messenger connect stays on the dash)", async () => {
  const t = boot();
  await t.open();
  assert.ok(t.links(t.$("ib-root")).some((a) => a.getAttribute("href") === "/inbox/settings/"));
  assert.match(t.$("ib-root").textContent, /Messenger and channel settings stay here/);
});

test("the store's own address is its custom domain when it has one, else its managed host; a site with no address has no button", async () => {
  const custom = boot({ sites: [site(A, { store_host: "www.nenas.example", host: "nena.negosyotest.com" })] });
  await custom.open();
  assert.equal(custom.links(custom.$("ib-root"))[0].getAttribute("href"), "https://www.nenas.example/dashboard/partnership/store-inbox/");
  const managed = boot({ sites: [site(A, { store_host: undefined })] });
  await managed.open();
  assert.equal(managed.links(managed.$("ib-root"))[0].getAttribute("href"), "https://nena.negosyotest.com/dashboard/partnership/store-inbox/");
  const none = boot({ sites: [site(A, { store_host: "", host: "" })] });
  await none.open();
  assert.match(none.$("ib-root").textContent, /Moved to your Santé Dashboard/);
  assert.equal(none.links(none.$("ib-root")).some((a) => /store-inbox/.test(a.getAttribute("href") || "")), false);
  const odd = boot({ sites: [site(A, { store_host: "evil.example/x?y", host: "" })] });
  await odd.open();
  assert.equal(odd.links(odd.$("ib-root")).some((a) => /store-inbox/.test(a.getAttribute("href") || "")), false, "a value that is not a host is not linked");
});

test("the Moved screen is not polled, and does not read when the tab comes back", async () => {
  const t = boot();
  await t.open();
  const n = t.calls.length;
  await t.clock.advance(120000);
  assert.equal(t.calls.length, n, "no timer reads anything");
  t.doc.hidden = true; t.doc.fire("visibilitychange"); t.doc.hidden = false; t.doc.fire("visibilitychange"); await settle();
  assert.equal(t.calls.length, n);
});

test("the Inbox menu stays hidden for a Santé site, though the API answers; it shows for a site that is not a Santé site", async () => {
  const sante = boot();
  sante.window.NOInbox.probe(); await settle();
  assert.deepEqual(sante.nav.map((n) => n.hidden), [true, true]);
  await sante.open("settings"); // the settings tab reads the channels, which used to show the menu
  assert.deepEqual(sante.nav.map((n) => n.hidden), [true, true], "still hidden after a read that succeeds");
  const plain = boot({ sites: [site(A, { template: "basic" })] });
  plain.window.NOInbox.probe(); await settle();
  assert.deepEqual(plain.nav.map((n) => n.hidden), [false, false]);
});

test("/inbox/settings/ keeps working for a Santé site: no card, only the Settings tab; the list tab is the card again", async () => {
  const t = boot();
  await t.open("settings");
  const root = t.$("ib-root");
  assert.doesNotMatch(root.textContent, /Moved to your Santé Dashboard/);
  const tabs = root.all((n) => n.tagName === "BUTTON" && n.classList.contains("ib-tab")).map((n) => n.textContent);
  assert.deepEqual(tabs, ["Settings"]);
  assert.equal(t.$("ib-settings").hidden, false, "the settings card is shown");
  t.window.NOInbox.setTab(""); await settle();
  assert.match(t.$("ib-root").textContent, /Moved to your Santé Dashboard/);
  t.window.NOInbox.setTab("settings"); await settle();
  assert.doesNotMatch(t.$("ib-root").textContent, /Moved to your Santé Dashboard/);
});

test("a site that is not a Santé site keeps the old Inbox: the list, no card", async () => {
  const t = boot({ sites: [site(A, { template: "basic" })] });
  await t.open();
  const root = t.$("ib-root");
  assert.doesNotMatch(root.textContent, /Moved to your Santé Dashboard/);
  assert.match(root.textContent, /Maria Santos/);
  assert.ok(t.calls.some((c) => c.startsWith("GET " + BASE + "conversations/")));
});

test("without inbox-moved.js nothing changes (a page that does not load it keeps the old Inbox)", async () => {
  const t = boot({ withMoved: false });
  await t.open();
  assert.match(t.$("ib-root").textContent, /Maria Santos/);
});

test("the wiring: index.html loads inbox-moved.js before inbox.js with its own version, the Inbox links start hidden, and the quick search has no Inbox entry", () => {
  assert.match(HTML, /<script src="\/assets\/js\/inbox-moved\.js\?v=\d{8}[a-z0-9]+"><\/script>/);
  assert.ok(HTML.indexOf("/assets/js/inbox-moved.js") < HTML.indexOf("/assets/js/inbox.js"));
  assert.ok(HTML.indexOf("/assets/js/app.js") < HTML.indexOf("/assets/js/inbox-moved.js"));
  const links = [...HTML.matchAll(/<a href="\/inbox\/"[^>]*>/g)].map((m) => m[0]);
  assert.equal(links.length, 2, "the side menu and the bottom bar");
  for (const l of links) assert.match(l, /data-inbox-nav hidden/);
  const quick = /var QUICK_LINKS = \[([^\]]*(?:\][^\]]*)*?)\];/.exec(read("app.js"));
  assert.ok(quick, "the quick links list is found");
  assert.doesNotMatch(quick[1], /\/inbox\//);
  const src = read("inbox-moved.js");
  assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|document\.write|eval\(|location\.(href|assign|replace)/, "the card is a link, nobody is redirected");
  assert.match(src, /D\.el\(/);
});

/* ---- SMS Marketing moved the same way (ClickUp z8uq9mpued, S4 of the sales menus) ---- */
const bootSms = (o = {}) => {
  const t = boot(o);
  const smsNav = [0, 1, 2].map(() => { const a = t.doc.createElement("a"); a.setAttribute("data-sms-nav", ""); a.hidden = true; t.doc.body.appendChild(a); return a; });
  const was = t.doc.querySelectorAll;
  t.doc.querySelectorAll = (sel) => (sel === "[data-sms-nav]" ? smsNav : was(sel));
  return { ...t, smsNav, async openSms(tab = "") { t.window.NOInbox.show("sms", tab); await settle(); } };
};

test("a Santé site: /sms/, /sms/bulk/ and /sms/schedule/ are the Moved card, with the button to the store's Store SMS, and nothing is read", async () => {
  for (const tab of ["", "bulk", "schedule"]) {
    const t = bootSms({ sms: true });
    await t.openSms(tab);
    const root = t.$("ib-root");
    assert.match(root.textContent, /Moved to your Santé Dashboard/, tab);
    assert.match(root.textContent, /Your SMS Marketing is now in your Santé Dashboard on Nena's Barley Shop\. Sign in on your store as your member, then open Store SMS\./);
    const btn = t.links(root)[0];
    assert.equal(btn.getAttribute("href"), "https://nena.negosyotest.com/dashboard/partnership/store-sms/");
    assert.equal(btn.textContent, "Open Store SMS in your Santé Dashboard");
    assert.deepEqual(t.calls, ["GET /sites/"], "only the sites are read: no channels, no conversations, no bulk status");
    assert.equal(root.all((n) => n.classList.contains("ib-bulkpane")).length, 0);
  }
});

test("the SMS card keeps the way to SMS Settings (the texting phone and the SMS Gateway stay on the dash), not the Inbox Settings link", async () => {
  const t = bootSms();
  await t.openSms("bulk");
  const root = t.$("ib-root");
  assert.ok(t.links(root).some((a) => a.getAttribute("href") === "/sms/settings/"));
  assert.ok(!t.links(root).some((a) => a.getAttribute("href") === "/inbox/settings/"));
  assert.match(root.textContent, /Your texting phone and the SMS Gateway stay here, in SMS Settings/);
});

test("the SMS Marketing menu (side and More sheet links) stays hidden for a Santé site, though the API says sms_available; the Inbox card is unchanged", async () => {
  const t = bootSms({ sms: true });
  t.window.NOInbox.show("inbox", ""); await settle();
  assert.match(t.$("ib-root").textContent, /Your Inbox is now in your Santé Dashboard/);
  assert.match(t.$("ib-root").textContent, /then open Store Inbox\./);
  t.window.NOInbox.probe(); await settle();
  assert.deepEqual(t.smsNav.map((n) => n.hidden), [true, true, true]);
});

test("/sms/settings/ keeps working for a Santé site: no card, only the Settings tab; the other tabs are the card again", async () => {
  const t = bootSms({ sms: true });
  await t.openSms("settings");
  const root = t.$("ib-root");
  assert.doesNotMatch(root.textContent, /Moved to your Santé Dashboard/);
  assert.deepEqual(root.all((n) => n.tagName === "BUTTON" && n.classList.contains("ib-tab")).map((n) => n.textContent), ["Settings"]);
  assert.equal(t.$("ib-settings").hidden, false);
  t.window.NOInbox.setTab("bulk"); await settle();
  assert.match(t.$("ib-root").textContent, /Moved to your Santé Dashboard/);
  t.window.NOInbox.setTab("settings"); await settle();
  assert.doesNotMatch(t.$("ib-root").textContent, /Moved to your Santé Dashboard/);
});

test("a site that is not a Santé site keeps SMS Marketing: no card, the page asks for its channels", async () => {
  const t = bootSms({ sites: [site(A, { template: "basic" })], sms: true });
  await t.openSms("bulk");
  assert.doesNotMatch(t.$("ib-root").textContent, /Moved to your Santé Dashboard/);
  assert.ok(t.calls.includes("GET " + BASE + "channels/"));
});

test("the SMS address has the store host rules too (custom domain first; nothing that is not a host)", async () => {
  const custom = bootSms({ sites: [site(A, { store_host: "www.nenas.example" })] });
  await custom.openSms();
  assert.equal(custom.links(custom.$("ib-root"))[0].getAttribute("href"), "https://www.nenas.example/dashboard/partnership/store-sms/");
  const odd = bootSms({ sites: [site(A, { store_host: "evil.example/x?y", host: "" })] });
  await odd.openSms();
  assert.equal(odd.links(odd.$("ib-root")).some((a) => /store-sms/.test(a.getAttribute("href") || "")), false);
});

test("the SMS Marketing links start hidden; /sms/settings/ and /settings/sms-gateway/ stay routed on the dash; the quick search has no SMS entry", () => {
  const links = [...HTML.matchAll(/<[a-z0-9]+ [^>]*data-sms-nav[^>]*>/g)].map((m) => m[0]);
  assert.ok(links.length >= 2);
  for (const l of links) assert.match(l, /hidden/);
  const quick = /var QUICK_LINKS = \[([^\]]*(?:\][^\]]*)*?)\];/.exec(read("app.js"));
  assert.doesNotMatch(quick[1], /\/sms\//);
  assert.match(read("dashboard.js"), /"\/sms\/settings\/": \{ view: "inbox", page: "sms", tab: "settings"/);
  assert.match(read("dashboard.js"), /"\/settings\/sms-gateway\/": "\/sms\/settings\/"/);
});
