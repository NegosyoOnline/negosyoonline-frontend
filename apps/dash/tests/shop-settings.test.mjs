/* The store owner's Shop settings card (ClickUp z8uq9mqquh, Coach Ed 2026-12-08), shop-settings.js on Settings > Business Settings.
   The real scripts run in a vm with the stand-in document from dom.mjs and a recorded fetch that plays GET and PATCH /sites/{id}/shop-settings/. Fake data only. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { makeDocument } from "./dom.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const read = (f) => fs.readFileSync(path.join(ROOT, "assets", "js", f), "utf8");
const HTML = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const SITE = "site_aaaaaaaaaaaaaaaaaaaa";
const URLP = `/sites/${SITE}/shop-settings/`;
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 10; i++) await tick(); };

function boot({ saved = 150000, off = null, patch = null } = {}) {
  const doc = makeDocument(), calls = [], toasts = [];
  const make = doc.createElement;
  doc.createElement = (tag) => { const n = make(tag); n.replaceChild = (fresh, old) => { n.insertBefore(fresh, old); n.removeChild(old); return old; }; return n; };
  const page = doc.body.appendChild(doc.createElement("div"));
  const box = doc.createElement("div"); box.setAttribute("id", "ss-shop"); box.hidden = true; page.appendChild(box);
  const state = { saved };
  const fetch = (url, opts) => {
    const p = url.replace("http://api.test/v1", "");
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ method: opts.method, path: p, body });
    let a = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    if (off) a = off;
    else if (p === URLP && opts.method === "GET") a = { status: 200, body: { free_shipping_minimum_centavos: state.saved } };
    else if (p === URLP && opts.method === "PATCH") {
      if (patch) a = patch;
      else { state.saved = body.free_shipping_minimum_centavos; a = { status: 200, body: { free_shipping_minimum_centavos: state.saved } }; }
    }
    return Promise.resolve({ ok: a.status < 300, status: a.status, json: () => Promise.resolve(a.body) });
  };
  const window = { NO_CONFIG: { apiBase: "http://api.test/v1", siteUrl: "http://www.test" }, addEventListener() {}, removeEventListener() {}, innerHeight: 800 };
  const storage = { getItem: () => null, removeItem() {}, setItem() {} };
  const location = { search: "", pathname: "/settings/shipping/", replace() {}, assign() {} };
  const context = vm.createContext({ window, document: doc, location, console, URLSearchParams, Promise, setTimeout, clearTimeout, Intl, Uint8Array, Date,
    FormData, localStorage: storage, sessionStorage: storage, navigator: {}, requestAnimationFrame() {}, fetch });
  vm.runInContext(read("app.js"), context, { filename: "app.js" });
  vm.runInContext(read("shop-settings.js"), context, { filename: "shop-settings.js" });
  window.NODash.toast = (title, text, kind) => toasts.push(title + ": " + text + (kind ? " [" + kind + "]" : ""));
  return { box, calls, toasts, state, window, input: () => box.all((n) => n.tagName === "INPUT")[0], form: () => box.all((n) => n.tagName === "FORM")[0],
    err: () => box.all((n) => n.attrs.id === "ss-shop-err")[0] };
}

test("with nothing saved the card shows 1500 and the label, help line and Save", async () => {
  const d = boot();
  d.window.NOShopSettings.show(SITE); await settle();
  assert.equal(d.box.hidden, false);
  assert.equal(d.input().value, "1500");
  const text = d.box.textContent;
  assert.ok(text.includes("Free shipping minimum order (PHP)") && text.includes("Shop settings") && text.includes("Save"));
  assert.ok(text.includes("Applies to every distributor's and affiliate's shop orders. 0 = free shipping on every order."));
  assert.deepEqual(d.calls.map((c) => c.method + " " + c.path), ["GET " + URLP]);
});

test("Save sends whole centavos, shows the saved value and the dash toast; 0 is allowed", async () => {
  const d = boot();
  d.window.NOShopSettings.show(SITE); await settle();
  d.input().value = "2,500.50"; d.form().fire("submit"); await settle();
  assert.deepEqual(d.calls[1], { method: "PATCH", path: URLP, body: { free_shipping_minimum_centavos: 250050 } });
  assert.equal(d.input().value, "2500.50");
  assert.deepEqual(d.toasts, ["Saved: Your shop settings are saved."]);
  d.input().value = "0"; d.form().fire("submit"); await settle();
  assert.deepEqual(d.calls[2].body, { free_shipping_minimum_centavos: 0 });
  assert.equal(d.state.saved, 0);
});

test("a bad amount is refused in the page, and an API refusal message is shown", async () => {
  let d = boot();
  d.window.NOShopSettings.show(SITE); await settle();
  d.input().value = "abc"; d.form().fire("submit"); await settle();
  assert.equal(d.calls.length, 1);
  assert.equal(d.err().hidden, false);
  d = boot({ patch: { status: 422, body: { error: { code: "invalid_minimum", message: "x", fields: { free_shipping_minimum_centavos: ["Enter an amount from 0 to 1,000,000 pesos."] } } } } });
  d.window.NOShopSettings.show(SITE); await settle();
  d.input().value = "5"; d.form().fire("submit"); await settle();
  assert.equal(d.err().textContent, "Enter an amount from 0 to 1,000,000 pesos.");
  assert.ok(d.toasts[0].includes("[error]"));
});

test("the card stays hidden when the API says the Shop is not available", async () => {
  for (const status of [404, 403]) {
    const d = boot({ off: { status, body: { error: { code: "x", message: "no" } } } });
    d.window.NOShopSettings.show(SITE); await settle();
    assert.equal(d.box.hidden, true);
    assert.equal(d.box.textContent, "");
  }
});

test("helpers: pesos text and centavos", () => {
  const d = boot(); const S = d.window.NOShopSettings;
  assert.equal(S.centavosOf("1,500"), 150000); assert.equal(S.centavosOf("0"), 0); assert.equal(S.centavosOf("12.5"), 1250);
  assert.equal(S.centavosOf("-3"), null); assert.equal(S.centavosOf(""), null);
  assert.equal(S.pesosText(150000), "1500"); assert.equal(S.pesosText(150050), "1500.50"); assert.equal(S.pesosText(150005), "1500.05");
});

test("Business Settings holds the card slot, loads the script before business.js is used, and business.js wires it; Shipping no longer does", () => {
  const general = HTML.slice(HTML.indexOf('id="view-settings-general"'), HTML.indexOf('id="view-settings-plans"'));
  const shipping = HTML.slice(HTML.indexOf('id="view-settings-shipping"'));
  assert.ok(general.includes('id="ss-shop"') && general.indexOf('id="bs-root"') < general.indexOf('id="ss-shop"'));
  assert.ok(!shipping.slice(0, shipping.indexOf("</section>")).includes('id="ss-shop"'));
  assert.ok(HTML.includes("shop-settings.js"));
  const biz = read("business.js");
  assert.ok(biz.includes("NOShopSettings.show(id)") && biz.includes("NOShopSettings.hide()"));
  assert.ok(!read("storefront-settings.js").includes("NOShopSettings"));
  /* The card is placed in the grid right after the Web address card (Coach Ed, 2026-12-08): DOM order web, shop, legal; parked back under #bs-root before a redraw. */
  assert.match(biz, /webCard\(site\), shop, legalCard\(profile\)/);
  assert.ok(biz.includes("function parkShop()") && /parkShop\(\);\s*body\.textContent = ""/.test(biz));
  const dashCss = fs.readFileSync(path.join(ROOT, "assets", "css", "dash.css"), "utf8");
  assert.match(dashCss, /acct-grid:has\(> #ss-shop:not\(\[hidden\]\)\) > \[aria-labelledby="bs-h-web"\] \{ grid-column: 1; grid-row: 2; \}/);
  assert.match(dashCss, /> #ss-shop \{ grid-column: 1; grid-row: 3;/);
  assert.match(dashCss, /acct-grid:has\(> #ss-shop:not\(\[hidden\]\)\) \{ grid-template-rows: auto auto 1fr; \}/);
  assert.match(dashCss, /> \[aria-labelledby="bs-h-legal"\] \{ grid-column: 2; grid-row: 2 \/ span 2; \}/);
});
