/* The Prospect List moved to the Santé Dashboard (ClickUp z8uq9mpu7g, S5 of the sales menus): the "Moved" card on /prospect-list/ (and /journey/, which moves
   there), the button's address, the menu links that stay hidden for a Santé Account, and the wiring in index.html and journey.js. Driven like journey.test.mjs. */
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
const A = "site_aaaaaaaaaaaaaaaaaaaa", B = "site_bbbbbbbbbbbbbbbbbbbb", C = "site_cccccccccccccccccccc";
const site = (id, name, template = "sante", host = id.replace("_", "-") + ".negosyotest.com") => ({ id, template, display_name: name, business_name: name + " Trading", host });
const H = (id) => id.replace("_", "-");
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 12; i++) await tick(); };
const prospects = { page: 1, page_size: 25, pages: 1, total: 1, stage_counts: { all: 1 }, results: [{ kind: "visit", name: "Cora Cart", source: "pack_page", stage: "done_watching", video_percent: 50, mobile: "", email: "", last_activity: "2026-11-14T01:00:00Z" }] };

function boot({ sites = [site(A, "Nena's Barley Shop")], search = "" } = {}) {
  const doc = makeDocument(), calls = [];
  const page = doc.body.appendChild(doc.createElement("div"));
  for (const id of ["jr-root", "jr-live"]) { const n = doc.createElement("div"); n.setAttribute("id", id); page.appendChild(n); }
  const nav = [0, 1, 2].map(() => { const a = doc.createElement("a"); a.setAttribute("data-journey-nav", ""); a.hidden = true; page.appendChild(a); return a; });
  doc.querySelectorAll = (sel) => (sel === "[data-journey-nav]" ? nav : []);
  const fetch = (url) => {
    const p = url.replace("http://api.test/v1", "");
    calls.push(p);
    let a = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    if (p === "/sites/") a = { status: 200, body: { items: sites, next_cursor: null } };
    else if (p.startsWith(`/sites/${A}/pack/journey/prospects/`)) a = { status: 200, body: prospects };
    return Promise.resolve({ ok: a.status >= 200 && a.status < 300, status: a.status, json: () => Promise.resolve(a.body) });
  };
  const window = { NO_CONFIG: { apiBase: "http://api.test/v1", siteUrl: "http://www.test" }, addEventListener() {}, removeEventListener() {}, innerHeight: 800 };
  const storage = { getItem: () => null, removeItem() {}, setItem() {} };
  const context = vm.createContext({ window, document: doc, location: { search, pathname: "/prospect-list/", replace() {}, assign() {} }, history: {}, console, URLSearchParams,
    Promise, setTimeout, clearTimeout, Intl, Date, localStorage: storage, sessionStorage: storage, requestAnimationFrame() {}, fetch });
  vm.runInContext(read("app.js"), context, { filename: "app.js" });
  vm.runInContext(read("prospects-moved.js"), context, { filename: "prospects-moved.js" });
  vm.runInContext(read("journey.js"), context, { filename: "journey.js" });
  const $ = (id) => doc.getElementById(id);
  return { doc, calls, nav, window, $, M: window.NOProspectsMoved, async open() { window.NOJourney.show(); await settle(); }, async probe() { window.NOJourney.probe(); await settle(); } };
}
const links = (n) => n.all((x) => x.tagName === "A");

test("a Santé site: /prospect-list/ shows the Moved card, naming the store, with a button to the store's Store Prospect List", async () => {
  const t = boot();
  await t.open();
  const root = t.$("jr-root");
  assert.match(root.textContent, /Moved to your Santé Dashboard/);
  assert.match(root.textContent, /Nena's Barley Shop/);
  assert.match(root.textContent, /Sign in on your store as your member/);
  const btn = links(root)[0];
  assert.equal(btn.getAttribute("href"), `https://${H(A)}.negosyotest.com/dashboard/partnership/store-prospects/`);
  assert.equal(btn.textContent, "Open Store Prospect List in your Santé Dashboard");
  assert.ok(links(root).some((a) => a.getAttribute("href") === "/account/"));
  assert.equal(root.getAttribute("aria-busy"), null);
  assert.equal(t.calls.some((p) => p.includes("/pack/journey/prospects/")), false, "the old list is not read");
  assert.equal(t.$("jr-live").textContent, "Moved to your Santé Dashboard");
});

test("the custom domain (store_host) wins, host is the fallback, and a host that is not a plain name never becomes a link", () => {
  const t = boot();
  assert.equal(t.M.util.storeUrl({ ...site(A, "S"), store_host: "www.nenas.test" }), "https://www.nenas.test/dashboard/partnership/store-prospects/");
  assert.equal(t.M.util.storeUrl({ ...site(A, "S"), store_host: "" }), `https://${H(A)}.negosyotest.com/dashboard/partnership/store-prospects/`);
  for (const host of ["evil.test/@x", "a b.test", "javascript:alert(1)", "x.test?y=1"]) assert.equal(t.M.util.storeUrl(site(A, "S", "sante", host)), "", host);
});

test("?site= picks the store among several; a site with no address gets the card without a button", () => {
  const both = [site(C, "Plain", "basic"), site(A, "One"), site(B, "Two")];
  const t = boot({ search: `?site=${B}` });
  const root = t.$("jr-root");
  assert.equal(t.M.take(both, root), true);
  assert.match(links(root)[0].getAttribute("href"), new RegExp(`^https://${H(B)}\\.negosyotest\\.com/`));
  const none = boot();
  none.M.take([site(A, "One", "sante", "")], none.$("jr-root"));
  assert.equal(links(none.$("jr-root")).some((a) => /store-prospects/.test(a.getAttribute("href") || "")), false);
  assert.match(none.$("jr-root").textContent, /Moved to your Santé Dashboard/);
});

test("a non-Santé Account keeps the old list: no card, the prospects are read", async () => {
  const t = boot({ sites: [site(A, "Plain", "basic")] });
  assert.equal(t.M.take([site(A, "Plain", "basic")], t.$("jr-root")), false);
  assert.equal(t.M.take([], t.$("jr-root")), false);
  await t.open();
  assert.doesNotMatch(t.$("jr-root").textContent, /Moved to your Santé Dashboard/);
  assert.ok(t.calls.some((p) => p.startsWith(`/sites/${A}/pack/journey/prospects/`)));
});

test("the Prospect List menu links stay hidden for a Santé Account, and show for one without a Santé site once the list is open", async () => {
  const sante = boot();
  await sante.probe();
  assert.deepEqual(sante.nav.map((n) => n.hidden), [true, true, true]);
  assert.equal(sante.calls.some((p) => p.includes("/pack/journey/prospects/")), false);
  const plain = boot({ sites: [site(A, "Plain", "basic")] });
  await plain.probe();
  assert.deepEqual(plain.nav.map((n) => n.hidden), [false, false, false]);
});

test("wiring: the script loads before journey.js, every Prospect List link starts hidden, journey.js hands over the sites, the Orders pages are untouched", () => {
  assert.ok(HTML.indexOf("prospects-moved.js") > 0 && HTML.indexOf("prospects-moved.js") < HTML.indexOf("journey.js"));
  assert.match(HTML, /prospects-moved\.js\?v=\w+/);
  const prospectLinks = [...HTML.matchAll(/<a\b[^>]*href="\/prospect-list\/"[^>]*>/g)].map((m) => m[0]);
  assert.ok(prospectLinks.length >= 2 && prospectLinks.every((l) => /hidden/.test(l)));
  const journey = read("journey.js");
  assert.match(journey, /NOProspectsMoved\.take\(sites, root\(\)\)/);
  assert.match(journey, /NOProspectsMoved\.santeOf\(sites\)\.length/);
  assert.match(read("dashboard.js"), /"\/journey\/": "\/prospect-list\/"/); // /journey/ still moves to /prospect-list/, where the card is
  assert.match(read("dashboard.js"), /if \(p === "\/distributors\/"\)[^]*?p = "\/contacts\/"/); // /distributors/ is the Contacts legacy tab, left to the Contacts slice
});

test("the quick search has no Prospect List entry to hide", () => {
  assert.doesNotMatch(read("app.js").slice(read("app.js").indexOf("var QUICK_LINKS"), read("app.js").indexOf("function quickSearch")), /prospect/i);
});
