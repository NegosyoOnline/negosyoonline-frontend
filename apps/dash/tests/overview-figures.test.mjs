/* Overview figures (ClickUp z8uq9muqqw), dash side: after the setup read names the first site, load() reads GET /sites/{id}/overview/ through D.call and draws data.kpis.
   Any failure (403 billing-only, 404, a network error, a bad shape) keeps today's empty Overview. Only the pure reader and its wiring are tested here. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { load, answer } from "./load.mjs";

const DASH = fs.readFileSync(new URL("../public/assets/js/dashboard.js", import.meta.url), "utf8");
const HTML = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const { window } = load(["app.js", "dashboard.js"], { config: { apiBase: "http://api.test/v1", siteUrl: "http://www.test" },
  fetch: answer(401, { error: { code: "unauthenticated", message: "Sign in to continue." } }) });
const U = window.NOOnboarding.util, ID = "site_0123456789abcdefghjk";
const plain = (v) => JSON.parse(JSON.stringify(v));
const setup = (first) => ({ ok: true, status: 200, data: { state: "in_progress", first_site: first } });
function caller(reply) { const calls = []; return { calls, call: (m, p, b, quiet) => { calls.push([m, p, b, quiet]); return reply(); } }; }
const KPIS = { verified_sales: { amount: 1200, change_pct: null }, traffic: null };

test("overviewRead asks GET /sites/{id}/overview/ once and returns the kpis object", async () => {
  const c = caller(() => Promise.resolve({ ok: true, status: 200, data: { kpis: KPIS } }));
  const k = await U.overviewRead(setup({ id: ID }), c.call);
  assert.deepEqual(plain(k), KPIS);
  assert.deepEqual(plain(c.calls), [["GET", "/sites/" + ID + "/overview/", null, true]]);
});

test("overviewRead returns null without a call when there is no usable site, and on every failure", async () => {
  for (const st of [{ ok: false, status: 500, data: {} }, setup(null), setup({}), setup({ id: "" }), setup({ id: ID, deleted: true }), setup({ id: 7 })]) {
    const c = caller(() => { throw new Error("must not be called"); });
    assert.equal(await U.overviewRead(st, c.call), null);
    assert.equal(c.calls.length, 0);
  }
  for (const r of [() => Promise.resolve({ ok: false, status: 403, data: { code: "billing_only" } }), () => Promise.resolve({ ok: false, status: 404, data: {} }),
    () => Promise.resolve({ ok: false, status: 0, data: {} }), () => Promise.resolve({ ok: true, status: 200, data: {} }), () => Promise.resolve({ ok: true, status: 200, data: { kpis: "x" } }),
    () => Promise.resolve({ ok: true, status: 200, data: { kpis: null } }), () => Promise.resolve(undefined), () => Promise.reject(new Error("down")), () => { throw new Error("sync"); }]) {
    assert.equal(await U.overviewRead(setup({ id: ID }), caller(r).call), null);
  }
});

test("wiring: load() reads the overview after the setup read, stores it on lastDash.data.kpis, and render() draws data.kpis; the script version is bumped", () => {
  assert.match(DASH, /loadReferral\(st\)\.then\(function \(\) \{ return overviewRead\(st, callD\)/);
  assert.match(DASH, /lastDash\.data\.kpis = /);
  assert.match(DASH, /var k = obj\(data\.kpis\)/);
  assert.match(DASH, /call\("GET", "\/sites\/" \+ encodeURIComponent\(first\.id\) \+ "\/overview\/", null, true\)/);
  assert.match(HTML, /dashboard\.js\?v=20261216ov2/);
});

/* ---- null versus 0 in the cards (Money to watch, Traffic and conversion) ---- */
import vm from "node:vm";
import { makeDocument } from "./dom.mjs";
function cards() {
  const doc = makeDocument();
  const el = (tag, attrs, text) => { const n = doc.createElement(tag); Object.keys(attrs || {}).forEach((k) => n.setAttribute(k, attrs[k])); if (text != null) n.textContent = text; return n; };
  const win = { addEventListener() {}, NODash: { el, requireAccount: () => ({ then() {} }), cfg: {}, setWorkspace() {}, call: () => new Promise(() => {}) } };
  vm.runInContext(DASH, vm.createContext({ window: win, document: doc, location: { pathname: "/", search: "" }, history: {}, console, Intl, Promise, setTimeout, clearTimeout }), { filename: "dashboard.js" });
  return win.NOOnboarding.util;
}
const C = cards();
const cls = (n, c) => n.all((x) => x.classList.contains(c));
const strongs = (n) => n.all((x) => x.tagName === "STRONG").map((x) => x.textContent);
const money = (cod, pend) => C.moneyToWatch({ money_to_watch: { payment_proofs: { orders: 0, amount: 0 }, cod_remittance: cod, pending_member_earnings: pend } });
const amts = (card) => cls(card, "ov-amt").map((x) => x.textContent);

test("Money to watch: a null COD or pending amount is - with Not yet and no orders line; zero stays ₱0; payment proofs keeps its ₱0", () => {
  const nul = money({ orders: null, amount: null }, { amount: null });
  assert.deepEqual(amts(nul), ["₱0", "-", "-"]);
  const rows = nul.all((x) => x.tagName === "LI").slice(1);
  assert.equal(rows.length, 2);
  for (const r of rows) { assert.ok(r.textContent.includes("Not yet")); assert.ok(!r.textContent.includes("₱")); assert.ok(!/orders?\b/.test(r.textContent.replace("COD remittance to confirm", ""))); }
  assert.deepEqual(amts(C.moneyToWatch({})), ["₱0", "-", "-"]); // the empty payload
  const zero = money({ orders: 0, amount: 0 }, { amount: 0 });
  assert.deepEqual(amts(zero), ["₱0", "₱0", "₱0"]);
  assert.ok(zero.textContent.includes("0 delivered product orders") && zero.textContent.includes("Not yet available for withdrawal"));
  const real = money({ orders: 3, amount: 1500 }, { amount: 700 });
  assert.deepEqual(amts(real), ["₱0", "₱1,500", "₱700"]);
  assert.ok(real.textContent.includes("3 delivered product orders"));
  const noOrders = money({ orders: null, amount: 1500 }, { amount: null });
  assert.deepEqual(amts(noOrders), ["₱0", "₱1,500", "-"]);
  assert.ok(!noOrders.textContent.includes("delivered product"));
});

test("Traffic and conversion: null traffic or a null figure is - with an empty bar and - rates; real zeros stay 0 and 0.0%", () => {
  const draw = (t) => C.traffic({ traffic: t });
  for (const t of [null, undefined, {}]) {
    const nul = draw(t);
    assert.deepEqual(strongs(cls(nul, "ov-tr-list")[0]), ["-", "-", "-", "-"]);
    assert.deepEqual(strongs(cls(nul, "ov-tr-conv")[0]), ["-", "-"]);
    assert.ok(cls(nul, "ov-tr-fill").every((n) => n.style.width === "0%"));
    for (const s of ["Store visits", "Product views", "Reached checkout", "Orders", "Visit to order", "Checkout to order"]) assert.ok(nul.textContent.includes(s), s);
  }
  const zero = draw({ store_visits: 0, product_views: 0, reached_checkout: 0, orders: 0 });
  assert.deepEqual(strongs(cls(zero, "ov-tr-list")[0]), ["0", "0", "0", "0"]);
  assert.deepEqual(strongs(cls(zero, "ov-tr-conv")[0]), ["0.0%", "0.0%"]);
  const real = draw({ store_visits: 200, product_views: 120, reached_checkout: 20, orders: 10 });
  assert.deepEqual(strongs(cls(real, "ov-tr-list")[0]), ["200", "120", "20", "10"]);
  assert.deepEqual(strongs(cls(real, "ov-tr-conv")[0]), ["5.0%", "50.0%"]);
  const part = draw({ store_visits: 200, product_views: null, reached_checkout: null, orders: 10 });
  assert.deepEqual(strongs(cls(part, "ov-tr-list")[0]), ["200", "-", "-", "10"]);
  assert.deepEqual(strongs(cls(part, "ov-tr-conv")[0]), ["5.0%", "-"]);
});
