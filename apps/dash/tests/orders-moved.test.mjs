/* Orders moved to the Santé Dashboard (ClickUp z8uq9mptz0, S1 of the sales menus): the "Moved" card on /orders/ and /orders/products/, the button's address,
   the Overview links, the Orders menu, and the wiring in index.html, pack-orders.js, shop-orders.js and dashboard.js. Driven with the small stand-in document. */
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
const settle = async () => { for (let i = 0; i < 6; i++) await tick(); };

function boot({ search = "", sites = [site(A, "Nena's Barley Shop")], status = 200 } = {}) {
  const doc = makeDocument(), calls = [];
  for (const id of ["po-body", "so-body", "orders-tabs", "shop-tabs"]) { const n = doc.createElement("div"); n.setAttribute("id", id); doc.body.appendChild(n); }
  const nav = [doc.createElement("a"), doc.createElement("a")];
  nav.forEach((n) => { n.setAttribute("data-orders-nav", ""); n.hidden = true; });
  doc.querySelectorAll = (sel) => (sel === "[data-orders-nav]" ? nav : []);
  const window = { addEventListener() {} };
  window.NODash = {
    el: (tag, attrs, text) => { const n = doc.createElement(tag); Object.keys(attrs || {}).forEach((k) => n.setAttribute(k, attrs[k])); if (text != null) n.textContent = text; return n; },
    call: (method, p) => { calls.push(p); return Promise.resolve({ ok: status === 200, status, data: { items: sites } }); },
    sitesOf: (res) => (res && res.data && Array.isArray(res.data.items) ? res.data.items : []),
    siteFromQuery: (ids, s) => { const m = /[?&]site=(site_[0-9a-z]{20})/.exec(s || ""); return m && ids.indexOf(m[1]) >= 0 ? m[1] : ids[0]; },
  };
  const context = vm.createContext({ window, document: doc, location: { search, pathname: "/orders/" }, console, Promise, Date, setTimeout });
  vm.runInContext(read("orders-moved.js"), context, { filename: "orders-moved.js" });
  return { window, doc, calls, nav, M: window.NOOrdersMoved, $: (id) => doc.getElementById(id) };
}
const links = (n) => n.all((x) => x.tagName === "A");

test("a Santé site: the card says Moved, names the store, and the button goes to the store's Orders page", () => {
  const t = boot();
  assert.equal(t.M.take([site(A, "Nena's Barley Shop")], "pack"), true);
  const body = t.$("po-body");
  assert.match(body.textContent, /Moved to your Santé Dashboard/);
  assert.match(body.textContent, /Sign in on your store as your member, then open Orders/);
  assert.match(body.textContent, /Nena's Barley Shop/);
  const btn = links(body)[0];
  assert.equal(btn.getAttribute("href"), `https://${H(A)}.negosyotest.com/dashboard/store-orders/`);
  assert.equal(btn.textContent, "Open Orders in your Santé Dashboard");
  assert.ok(links(body).some((a) => a.getAttribute("href") === "/account/"), "the card points to Account Settings, where the link is made");
  assert.equal(t.$("orders-tabs").hidden, true); // the old tab bar goes
  assert.equal(body.getAttribute("aria-busy"), null);
});

test("?order= is kept; Product Orders opens its tab with ?tab=product", () => {
  const t = boot({ search: "?order=ord_42" });
  t.M.take([site(A, "Shop")], "pack");
  assert.equal(links(t.$("po-body"))[0].getAttribute("href"), `https://${H(A)}.negosyotest.com/dashboard/store-orders/?order=ord_42`);
  t.M.take([site(A, "Shop")], "product");
  assert.equal(links(t.$("so-body"))[0].getAttribute("href"), `https://${H(A)}.negosyotest.com/dashboard/store-orders/?tab=product&order=ord_42`);
  assert.equal(t.$("shop-tabs").hidden, true);
  const odd = boot({ search: "?order=../../x%22" });
  odd.M.take([site(A, "Shop")], "pack");
  assert.equal(links(odd.$("po-body"))[0].getAttribute("href"), `https://${H(A)}.negosyotest.com/dashboard/store-orders/`); // a value that is not an id is not carried
});

test("the store is the Santé site (?site= picks among several); a non-Santé list, or a site with no address, leaves the old screen or no button", () => {
  const both = [site(C, "Plain", "basic"), site(A, "One"), site(B, "Two")];
  const t = boot({ search: `?site=${B}` });
  assert.equal(t.M.take(both, "pack"), true);
  assert.match(links(t.$("po-body"))[0].getAttribute("href"), new RegExp(`^https://${H(B)}\\.negosyotest\\.com/`));
  const plain = boot();
  assert.equal(plain.M.take([site(C, "Plain", "basic")], "pack"), false);
  assert.equal(plain.$("po-body").children.length, 0);
  assert.equal(plain.M.take([], "pack"), false);
  const none = boot();
  none.M.take([site(A, "One", "sante", "")], "pack");
  assert.equal(links(none.$("po-body")).some((a) => /dashboard\/store-orders/.test(a.getAttribute("href") || "")), false);
  assert.match(none.$("po-body").textContent, /Moved to your Santé Dashboard/);
});

test("a host that is not a plain host name never becomes a link", () => {
  const t = boot();
  for (const host of ["evil.test/@x", "a b.test", "javascript:alert(1)", "x.test?y=1"]) assert.equal(t.M.util.storeUrl(site(A, "S", "sante", host), "pack"), "", host);
  assert.equal(t.M.util.storeUrl(site(A, "S", "sante", "www.nenas.test"), "pack"), "https://www.nenas.test/dashboard/store-orders/");
});

test("the Overview links point at the store once the sites are read, and stay /orders/ when they cannot be", async () => {
  const t = boot();
  const scope = t.doc.createElement("div"), a1 = t.doc.createElement("a"), a2 = t.doc.createElement("a"), other = t.doc.createElement("a");
  [a1, a2].forEach((a) => { a.setAttribute("data-orders-link", "1"); a.setAttribute("href", "/orders/"); scope.appendChild(a); });
  other.setAttribute("href", "/earnings/"); scope.appendChild(other);
  await t.M.link(scope);
  assert.equal(a1.getAttribute("href"), `https://${H(A)}.negosyotest.com/dashboard/store-orders/`);
  assert.equal(a2.getAttribute("href"), `https://${H(A)}.negosyotest.com/dashboard/store-orders/`);
  assert.equal(other.getAttribute("href"), "/earnings/");
  const down = boot({ status: 500 });
  const s2 = down.doc.createElement("div"), b = down.doc.createElement("a");
  b.setAttribute("data-orders-link", "1"); b.setAttribute("href", "/orders/"); s2.appendChild(b);
  await down.M.link(s2);
  assert.equal(b.getAttribute("href"), "/orders/");
});

test("the Orders menu stays hidden for a Santé site and shows only for an Account whose sites are none of them Santé", async () => {
  const sante = boot();
  await sante.M.probe(); await settle();
  assert.deepEqual(sante.nav.map((n) => n.hidden), [true, true]);
  const none = boot({ sites: [] });
  await none.M.probe();
  assert.deepEqual(none.nav.map((n) => n.hidden), [true, true]); // no site yet: nothing to work
  const down = boot({ status: 500 });
  await down.M.probe();
  assert.deepEqual(down.nav.map((n) => n.hidden), [true, true]);
  const plain = boot({ sites: [site(C, "Plain", "basic")] });
  await plain.M.probe();
  assert.deepEqual(plain.nav.map((n) => n.hidden), [false, false]);
});

test("the sites are read once for a short while, not once per link", async () => {
  const t = boot();
  const scope = t.doc.createElement("div"), a = t.doc.createElement("a");
  a.setAttribute("data-orders-link", "1"); scope.appendChild(a);
  await t.M.link(scope); await t.M.probe(); await t.M.link(scope);
  assert.equal(t.calls.filter((p) => p === "/sites/").length, 1);
});

test("wiring: both Orders menu links start hidden, the script loads before the Orders scripts, and the old screens hand over the sites they read", () => {
  assert.equal((HTML.match(/data-route="orders" data-orders-nav hidden/g) || []).length, 2); // the side menu and the bottom bar
  assert.ok(HTML.indexOf("orders-moved.js") > 0 && HTML.indexOf("orders-moved.js") < HTML.indexOf("pack-orders.js"));
  assert.match(read("pack-orders.js"), /NOOrdersMoved\.take\(sites, "pack"\)/);
  const dash = read("dashboard.js");
  assert.match(dash, /data-orders-link/);
  assert.match(dash, /NOOrdersMoved\.link\(grid\)/);
  assert.match(dash, /NOOrdersMoved\.probe\(\)/);
  assert.match(HTML, /orders-moved\.js\?v=\w+/);
});

test("store_host (the custom domain) is used when the site has one; host is the fallback; the quick search drops Orders for a Santé site only", async () => {
  const t = boot();
  assert.equal(t.M.util.storeUrl({ ...site(A, "S"), store_host: "www.nenas.test" }, "pack"), "https://www.nenas.test/dashboard/store-orders/");
  assert.equal(t.M.util.storeUrl({ ...site(A, "S"), store_host: "" }, "pack"), `https://${H(A)}.negosyotest.com/dashboard/store-orders/`);
  assert.equal(t.M.ordersGone(), false);
  await t.M.probe();
  assert.equal(t.M.ordersGone(), true);
  const plain = boot({ sites: [site(C, "Plain", "basic")] });
  await plain.M.probe();
  assert.equal(plain.M.ordersGone(), false);
  assert.match(read("app.js"), /l\[2\] === "\/orders\/" && window\.NOOrdersMoved && window\.NOOrdersMoved\.ordersGone\(\)/);
});

test("ORDERS-LOCAL-FEEDBACK-6: the dash Orders pop-ups close with an X at the top right; no Cancel, Back or Close button; the X is 44px", () => {
  const js = read("pack-orders.js"), css = fs.readFileSync(path.join(JS, "..", "css", "pack-orders.css"), "utf8");
  assert.doesNotMatch(js, /btn\("(Cancel|Back|Close)"/);
  assert.match(js, /function xBtn\(fn\)[^\n]*aria-label", "Close"/);
  assert.equal((js.match(/add\(h\("div", "po-dhead"\), xBtn\(/g) || []).length, 2, "the reject dialog and the shared shell (ship, deliver) both draw the X in the head");
  assert.match(css, /\.po-dialog \.po-x\{position:absolute;top:8px;right:8px;width:44px;height:44px/);
});

test("the dash Orders pop-up sits above the page header at every width and keeps its head at the top", () => {
  const css = fs.readFileSync(path.join(JS, "..", "css", "pack-orders.css"), "utf8"), js = read("pack-orders.js");
  assert.match(css, /\.po-overlay\{position:fixed;inset:0;z-index:130;/);
  assert.match(css, /max-height:calc\(100dvh - 32px/);
  assert.match(css, /\.po-dialog \.po-dhead\{position:sticky;top:-24px;/);
  assert.equal((js.match(/"po-dhead"/g) || []).length, 2);
});

test("the dash pop-up head class is not the table header class, and no display:none or table rule can reach it", () => {
  const css = fs.readFileSync(path.join(JS, "..", "css", "pack-orders.css"), "utf8");
  assert.match(css, /\.po-head\b/);
  for (const rule of css.match(/[^{}]+\{[^}]*\}/g) || []) {
    const sel = rule.slice(0, rule.indexOf("{"));
    if (/po-dhead/.test(sel)) { assert.doesNotMatch(rule, /display\s*:\s*none/, sel); assert.doesNotMatch(rule, /text-transform|grid-template-columns/, sel); }
  }
  assert.doesNotMatch(read("pack-orders.js"), /"po-head"/);
});
