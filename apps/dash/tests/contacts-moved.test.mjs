/* Contacts moved to the Santé Dashboard (ClickUp z8uq9mpu7e, S2 of the sales menus): the "Moved" card on /contacts/ (orders-moved.js, kind "contacts"), the
   button's address, the Contacts menu hidden for a Santé account, and the wiring in contacts.js, dashboard.js and index.html. Driven with the small stand-in document. */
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
const A = "site_aaaaaaaaaaaaaaaaaaaa", C = "site_cccccccccccccccccccc";
const site = (id, name, template = "sante", host = id.replace("_", "-") + ".negosyotest.com") => ({ id, template, display_name: name, business_name: name + " Trading", host });
const H = (id) => id.replace("_", "-");

function boot({ sites = [site(A, "Nena's Barley Shop")], status = 200 } = {}) {
  const doc = makeDocument();
  const root = doc.createElement("div"); root.setAttribute("id", "ct-root"); root.setAttribute("aria-busy", "true"); doc.body.appendChild(root);
  const window = { addEventListener() {} };
  window.NODash = {
    el: (tag, attrs, text) => { const n = doc.createElement(tag); Object.keys(attrs || {}).forEach((k) => n.setAttribute(k, attrs[k])); if (text != null) n.textContent = text; return n; },
    call: () => Promise.resolve({ ok: status === 200, status, data: { items: sites } }),
    sitesOf: (res) => (res && res.data && Array.isArray(res.data.items) ? res.data.items : []),
    siteFromQuery: (ids) => ids[0],
  };
  const context = vm.createContext({ window, document: doc, location: { search: "", pathname: "/contacts/" }, console, Promise, Date, setTimeout });
  vm.runInContext(read("orders-moved.js"), context, { filename: "orders-moved.js" });
  return { M: window.NOOrdersMoved, root, ctx: context };
}
const links = (n) => n.all((x) => x.tagName === "A");

test("a Santé site: /contacts/ shows the Moved card, names the store, and the button goes to the store's Store Contacts tab", () => {
  const t = boot();
  assert.equal(t.M.take([site(A, "Nena's Barley Shop")], "contacts"), true);
  assert.match(t.root.textContent, /Moved to your Santé Dashboard/);
  assert.match(t.root.textContent, /Sign in on your store as your member, then open Store Contacts/);
  assert.match(t.root.textContent, /Nena's Barley Shop/);
  const btn = links(t.root)[0];
  assert.equal(btn.getAttribute("href"), `https://${H(A)}.negosyotest.com/dashboard/partnership/store-contacts/`);
  assert.equal(btn.textContent, "Open Store Contacts in your Santé Dashboard");
  assert.ok(links(t.root).some((a) => a.getAttribute("href") === "/account/"));
  assert.equal(t.root.getAttribute("aria-busy"), null);
});

test("the custom domain (store_host) wins, a bad host gives no button, a non-Santé list keeps the old screen", () => {
  const t = boot();
  assert.equal(t.M.util.storeUrl({ ...site(A, "S"), store_host: "www.nenas.test" }, "contacts"), "https://www.nenas.test/dashboard/partnership/store-contacts/");
  assert.equal(t.M.util.storeUrl(site(A, "S", "sante", "evil.test/@x"), "contacts"), "");
  const plain = boot();
  assert.equal(plain.M.take([site(C, "Plain", "basic")], "contacts"), false);
  assert.equal(plain.root.children.length, 0);
  assert.equal(plain.M.take([], "contacts"), false);
});

test("/contacts/?tab=legacy (and the old /distributors/, which becomes it) opens the store's Legacy Distributor tab; ?tab=upload its Upload tab; other values are not carried", () => {
  const url = (search) => { const t = boot(); t.ctx.location.search = search; return t.M.util.storeUrl(site(A, "S"), "contacts"); };
  assert.equal(url("?tab=legacy"), `https://${H(A)}.negosyotest.com/dashboard/partnership/store-contacts/?tab=legacy`);
  assert.equal(url("?site=x&tab=upload"), `https://${H(A)}.negosyotest.com/dashboard/partnership/store-contacts/?tab=upload`);
  assert.equal(url("?tab=evil"), `https://${H(A)}.negosyotest.com/dashboard/partnership/store-contacts/`);
});

test("the Orders card is unchanged by the Contacts kind", () => {
  const t = boot();
  assert.equal(t.M.util.storeUrl(site(A, "S"), "pack"), `https://${H(A)}.negosyotest.com/dashboard/store-orders/`);
});

test("notSante: false for an Account with a Santé site (Contacts menu stays hidden), true for the others and when the sites cannot be read", async () => {
  assert.equal(await boot().M.notSante(), false);
  assert.equal(await boot({ sites: [site(C, "Plain", "basic")] }).M.notSante(), true);
  assert.equal(await boot({ sites: [] }).M.notSante(), true);
  assert.equal(await boot({ status: 500 }).M.notSante(), true);
});

test("wiring: contacts.js hands over the sites it reads before it asks for the status; dashboard.js probes only when notSante; the scripts are versioned and ordered", () => {
  const c = read("contacts.js");
  assert.match(c, /NOOrdersMoved\.take\(sites, "contacts"\)/);
  assert.ok(c.indexOf('take(sites, "contacts")') < c.indexOf('base() + "status/"'));
  const dash = read("dashboard.js");
  assert.match(dash, /NOOrdersMoved\.notSante\(\)\.then\(function \(ok\) \{ if \(ok\) window\.NOContacts\.probe\(\); \}\)/);
  assert.match(HTML, /contacts\.js\?v=20261204ct1/);
  assert.match(HTML, /orders-moved\.js\?v=20261204ct2/);
  assert.match(HTML, /dashboard\.js\?v=20261205pim1/);
  assert.ok(HTML.indexOf("orders-moved.js") < HTML.indexOf("contacts.js"));
  assert.equal((HTML.match(/data-contacts-nav/g) || []).length >= 3, true); // the menu items still start hidden
});

test("the old dash Contacts routes stay and the SMS and Bulk SMS group pickers still read the dash's own routes", () => {
  assert.match(read("inbox-bulk.js"), /\/contacts\/groups\//);
  assert.match(read("inbox-schedule.js"), /\/contacts\/groups\//);
  assert.match(read("inbox-sms.js"), /\/contacts\/status\//);
});
