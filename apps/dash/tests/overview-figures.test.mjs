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
  assert.match(HTML, /dashboard\.js\?v=20261220tp4/);
});

/* ---- the v2 cards (ClickUp z8uq9muqnv, H69-FIX-1): KPI tiles, Needs action, Order pipeline, Daily sales, per-funnel Traffic ---- */
import vm from "node:vm";
import { makeDocument } from "./dom.mjs";
function cardsOf(call, extra) {
  const doc = makeDocument();
  const el = (tag, attrs, text) => { const n = doc.createElement(tag); Object.keys(attrs || {}).forEach((k) => n.setAttribute(k, attrs[k])); if (text != null) n.textContent = text; return n; };
  const win = { addEventListener() {}, NODash: { el, requireAccount: () => ({ then() {} }), cfg: {}, setWorkspace() {}, call: call || (() => new Promise(() => {})) } };
  vm.runInContext(DASH, vm.createContext({ window: win, document: doc, location: { pathname: "/", search: "" }, history: {}, console, Intl, Promise, setTimeout, clearTimeout, ...(extra || {}) }), { filename: "dashboard.js" });
  return { C: win.NOOnboarding.util.cards, util: win.NOOnboarding.util, doc };
}
const { C, doc: cardsDoc } = cardsOf();
const cls = (n, c) => n.all((x) => x.classList.contains(c));
const strongs = (n) => n.all((x) => x.tagName === "STRONG").map((x) => x.textContent);
const K = {
  gross_sales: { amount: 12500, change_pct: 10 }, new_members: { count: 4 }, total_orders: { count: 9 },
  sns_last_month: { month: "2026-11", month_label: "November 2026", count: 3, uploaded_at: "2026-12-01T01:00:00Z" },
  needs_action: { payments_to_review: 2, member_registrations: 1, ready_to_book: 3, unread_messages: 5 },
  pipeline: { awaiting_approval: 2, for_booking: 3, shipping: 4, delivered_month: 6, rejected_rts_month: 1, month_label: "December", return_rate_pct: 11.1 },
  daily_sales: { days: [{ date: "2026-11-17", amount: 0, pct: 0 }, { date: "2026-11-18", amount: 500, pct: 100 }, { date: "2026-12-16", amount: 250, pct: 50 }], start: "2026-11-17", total: 750 },
  funnels: [{ key: "pack_page", name: "Preferred Pack", landing: 100, checkout: 20, purchased: 10, landing_to_purchased_pct: 10, checkout_to_purchased_pct: 50 }, { key: "upgrade_sale", name: "Upgrade Sale", landing: 8, checkout: 2, purchased: 0, landing_to_purchased_pct: 0, checkout_to_purchased_pct: 0 }],
};

test("KPI tiles: Gross Sales, New Members, Total Orders and the SNS tile with its month; no earnings, withdrawals or COD anywhere", () => {
  const t = C.kpiTiles(K);
  assert.deepEqual(cls(t, "ov-kpi").map((n) => n.all((x) => x.tagName === "H2")[0].textContent), ["Gross Sales", "New Members", "Total Orders", "Members who SNS last month"]);
  assert.deepEqual(cls(t, "ov-kpi-val").map((n) => n.textContent), ["₱12,500", "4", "9", "3"]);
  assert.ok(t.textContent.includes("+10% vs last month") && t.textContent.includes("November 2026"));
  const text = [C.kpiTiles(K), C.needsAction(K), C.pipelineCard(K), C.dailyCard(K), C.funnelsCard(K)].map((n) => n.textContent).join(" ");
  assert.doesNotMatch(text, /earning|withdraw|COD|Money to watch|store visits/i);
});

test("the SNS tile: a count opens the list; a null count reads Not uploaded in the dash (no upload control here)", () => {
  const none = C.kpiTiles({ ...K, sns_last_month: { month: "2026-11", month_label: "November 2026", count: null, uploaded_at: null } });
  assert.deepEqual(cls(none, "ov-kpi-val").map((n) => n.textContent), ["₱12,500", "4", "9", "Not uploaded"]);
  assert.equal(cls(none, "ov-link").length, 0);
  assert.equal(cls(none, "ov-kpi-btn").length, 0);
  assert.equal(cls(C.kpiTiles(K), "ov-kpi-btn").length, 1);
  assert.deepEqual(cls(C.kpiTiles(K), "ov-link").map((n) => n.textContent), ["View list"]); // no Replace list in the dash
});

test("the SNS list opens from the count, read with GET /sites/{id}/overview/sns/", async () => {
  const calls = [];
  const h = cardsOf((m, p, b, q) => { calls.push([m, p, b, q]); return Promise.resolve({ ok: true, status: 200, data: { month: "2026-11", month_label: "November 2026", uploaded_at: "2026-12-01T01:00:00Z", items: [{ name: "Ana Santos", username: "ana" }, { name: "Ben", username: "ben" }, { name: "Old Timer", username: "oldtimer", legacy: true }] } }); });
  const U2 = h.C;
  assert.ok(U2);
  const first = { id: "site_0123456789abcdefghjk" };
  // overviewRead sets the site the list is read for
  const seen = await window_util(h).overviewRead({ ok: true, status: 200, data: { first_site: first } }, () => Promise.resolve({ ok: true, data: { kpis: {} } }));
  assert.deepEqual(seen, {});
  const tile = U2.kpiTiles(K), btn = cls(tile, "ov-kpi-btn")[0];
  btn.fire("click");
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(plain(calls), [["GET", "/sites/site_0123456789abcdefghjk/overview/sns/", null, true]]);
  const modal = h.doc.body.all((n) => n.classList.contains("ov-modal"))[0];
  assert.ok(modal);
  assert.deepEqual(modal.all((n) => n.tagName === "LI").map((n) => n.textContent), ["Ana Santosana", "Benben", "Old TimerLegacyoldtimer"]);
  assert.deepEqual(modal.all((n) => n.classList.contains("ov-legacy-tag")).map((n) => n.textContent), ["Legacy"]); // only the legacy item carries the tag
  assert.ok(modal.textContent.includes("Uploaded Dec 1"));
});
function window_util(h) { return h.util; }

test("Needs action: four cards in order, each a link; the pill is the total", () => {
  const n = C.needsAction(K);
  const items = cls(n, "ov-need-item");
  assert.deepEqual(items.map((x) => x.all((y) => y.tagName === "STRONG")[0].textContent), ["Payments to review", "Members registration", "Ready to book", "Unread messages"]);
  assert.deepEqual(items.map((x) => x.tagName), ["A", "A", "A", "A"]);
  assert.deepEqual(cls(n, "ov-need-num").map((x) => x.textContent), ["2", "1", "3", "5"]);
  assert.deepEqual(items.map((x) => x.getAttribute("data-orders-filter")), ["review", "needs_attention", "ready", null]);
  assert.equal(items[3].getAttribute("href"), "/inbox/");
  assert.deepEqual(cls(n, "ov-pill").map((x) => x.textContent), ["11"]);
  const empty = C.needsAction({});
  assert.deepEqual(cls(empty, "ov-need-num").map((x) => x.textContent), ["-", "-", "-", "-"]);
  assert.equal(cls(empty, "ov-pill").length, 0);
});

test("Order pipeline · month: four rows (no Awaiting approval), gold for booking, and the legend (no return-rate line)", () => {
  const p = C.pipelineCard(K);
  assert.ok(p.textContent.includes("Order pipeline · December") && !p.textContent.includes("· live"));
  const labs = cls(p, "ov-pipe-lab").map((x) => x.textContent);
  assert.deepEqual(labs, ["For booking", "Shipping", "Delivered", "Rejected / RTS"]);
  assert.deepEqual(cls(p, "ov-pipe-n").map((x) => x.textContent), ["3", "4", "6", "1"]);
  assert.deepEqual(p.all((x) => x.tagName === "I").map((x) => x.classList.contains("ov-gold-bar")), [true, false, false, false]);
  assert.equal(p.all((x) => x.tagName === "I")[2].style.width, "100%");
  assert.ok(p.textContent.includes("Gold = your move (book). Blue = courier."));
  assert.ok(!p.textContent.includes("Return / rejection rate") && !p.textContent.includes("11.1%") && !cls(p, "ov-return-rate").length); // the return-rate line and its divider are gone
  const empty = C.pipelineCard({ pipeline: { return_rate_pct: null } });
  assert.ok(!empty.textContent.includes("rate this month"));
  assert.deepEqual(cls(empty, "ov-pipe-n").map((x) => x.textContent), ["-", "-", "-", "-"]);
  assert.ok(!p.textContent.includes("Awaiting approval"));
});

test("Daily sales: a bar per day, today gold, zero days tinted, the total pill, the axis and the legend; empty state without sales", () => {
  const d = C.dailyCard(K);
  assert.ok(d.textContent.includes("Daily sales — last 30 days") && d.textContent.includes("₱750 total"));
  const bars = cls(d, "ov-bars")[0].all((x) => x.tagName === "I");
  assert.deepEqual(bars.map((b) => b.getAttribute("class")), ["", "ov-hi", "ov-today"]);
  assert.deepEqual(bars.map((b) => b.style.height), ["2%", "100%", "50%"]);
  assert.deepEqual(cls(d, "ov-axis")[0].all((x) => x.tagName === "SPAN").map((x) => x.textContent), ["Nov 17", "Dec 16"]);
  for (const w of ["Daily sales", "Today", "No sales"]) assert.ok(cls(d, "ov-legend")[0].textContent.includes(w), w);
  for (const k of [{}, { daily_sales: { days: [], start: "2026-11-17", total: 0 } }]) assert.ok(C.dailyCard(k).textContent.includes("No sales yet — your last 30 days will chart here."));
});

test("Traffic: one block per funnel, named by the payload; Landing, Checkout, Purchased bars, both rates (- when null) and the footnote", () => {
  const t = C.funnelsCard(K);
  const blocks = cls(t, "ov-funnel");
  assert.deepEqual(blocks.map((b) => b.all((x) => x.tagName === "H3")[0].textContent), ["Preferred Pack", "Upgrade Sale"]);
  assert.deepEqual(strongs(cls(blocks[0], "ov-tr-list")[0]), ["100", "20", "10"]);
  assert.deepEqual(strongs(cls(blocks[0], "ov-tr-conv")[0]), ["10.0%", "50.0%"]);
  assert.deepEqual(strongs(cls(blocks[1], "ov-tr-conv")[0]), ["0.0%", "0.0%"]);
  assert.ok(t.textContent.includes("Counted once per visitor. Purchased means the visitor placed an order."));
  assert.ok(blocks[0].textContent.includes("Landing to purchased") && blocks[0].textContent.includes("Checkout to purchased"));
  const nul = C.funnelsCard({ funnels: [{ name: "Other", landing: null, checkout: null, purchased: null, landing_to_purchased_pct: null, checkout_to_purchased_pct: null }] });
  assert.deepEqual(strongs(cls(nul, "ov-tr-list")[0]), ["-", "-", "-"]);
  assert.deepEqual(strongs(cls(nul, "ov-tr-conv")[0]), ["-", "-"]);
  assert.ok(C.funnelsCard({}).textContent.includes("No visits yet this month."));
});

test("the Needs action cards are handed to orders-moved.js (the store's Orders page, with the filter); orders-moved adds ?filter=", async () => {
  assert.match(DASH, /NOOrdersMoved\.link\(grid\)/);
  const om = fs.readFileSync(new URL("../public/assets/js/orders-moved.js", import.meta.url), "utf8");
  assert.match(om, /data-orders-filter/);
});

test("the SNS upload dialog is one action: a Choose file button opens the chooser at once, choosing a file uploads it, no Upload button (same code as the Command Center)", async () => {
  const sent = [];
  class FD { constructor() { this.parts = []; } append(k, v, n) { this.parts.push([k, v, n]); } }
  const fetchFake = (url, init) => { sent.push([url, init]); return Promise.resolve({ ok: false, status: 422, json: () => Promise.resolve({ error: { message: "The file needs a Username or Mobile column." } }) }); };
  const h = cardsOf(null, { fetch: fetchFake, FormData: FD });
  h.C.uploadDialog(null, "November 2026");
  const modal = h.doc.body.all((n) => n.classList.contains("ov-modal"))[0];
  assert.ok(modal.textContent.includes("Upload the order report (.xlsx or .csv) from your dashboard. Members whose CV adds up to 15 or more are on the SNS list. It replaces the SNS list."));
  assert.equal(modal.all((n) => n.tagName === "BUTTON" && n.textContent === "Upload").length, 0);
  const go = modal.all((n) => n.tagName === "BUTTON" && n.textContent === "Choose file")[0];
  const input = modal.all((n) => n.tagName === "INPUT")[0];
  assert.equal(input.getAttribute("accept"), ".xlsx,.csv");
  let opened = 0; input.click = () => { opened += 1; };
  go.fire("click");
  assert.equal(opened, 1);
  input.fire("change"); // cancelled
  assert.equal(sent.length, 0);
  input.files = [{ name: "list.csv" }];
  input.fire("change");
  assert.ok(modal.textContent.includes("Uploading list.csv…"));
  await new Promise((r) => setImmediate(r));
  assert.equal(sent.length, 1);
  assert.equal(sent[0][1].body.parts[0][0], "file");
  assert.ok(modal.textContent.includes("The file needs a Username or Mobile column."));
  assert.equal(input.value, "");
  assert.ok(!go.disabled);
});

test("Daily sales tooltip: no native title on the bars, one ov-tip element, filled at once on pointer events, hidden on leave and on a tap elsewhere", () => {
  const d = C.dailyCard(K);
  const bars = cls(d, "ov-bars")[0].all((x) => x.tagName === "I");
  assert.ok(bars.every((b) => b.getAttribute("title") === null && b.getAttribute("aria-hidden") === "true"));
  assert.equal(cls(d, "ov-bars")[0].getAttribute("aria-label"), "Daily sales for the last 3 days, ₱750 in total");
  const tips = cls(d, "ov-tip");
  assert.equal(tips.length, 1);
  assert.equal(tips[0].getAttribute("aria-hidden"), "true");
  assert.equal(tips[0].classList.contains("ov-tip-on"), false);
  bars[1].fire("pointerenter");
  assert.equal(tips[0].textContent, "Nov 18 — ₱500");
  assert.ok(tips[0].classList.contains("ov-tip-on"));
  bars[0].fire("pointermove");
  assert.equal(tips[0].textContent, "Nov 17 — No sales");
  bars[1].fire("pointerleave", { pointerType: "mouse" });
  assert.equal(tips[0].classList.contains("ov-tip-on"), false);
  bars[2].fire("pointerdown", { pointerType: "touch" });
  assert.equal(tips[0].textContent, "Dec 16 — ₱250");
  bars[2].fire("pointerleave", { pointerType: "touch" });
  assert.ok(tips[0].classList.contains("ov-tip-on"));
  cardsDoc.fire("pointerdown", { target: d });
  assert.equal(tips[0].classList.contains("ov-tip-on"), false);
});

test("Daily sales fills the row: the card is a flex column, the chart grows from a 140px minimum, and the phone block keeps 110px", () => {
  const css = fs.readFileSync(new URL("../public/assets/css/dash.css", import.meta.url), "utf8");
  assert.match(css, /body\.dash-app \.ov-daily \{ display: flex; flex-direction: column; \}/);
  assert.match(css, /body\.dash-app \.ov-chart-wrap \{[^}]*flex: 1 1 auto;/);
  assert.match(css, /body\.dash-app \.ov-bars \{[^}]*flex: 1 1 auto; min-height: 140px;/);
  assert.match(css, /body\.dash-app \.ov-bars \{ flex: none; height: 110px; min-height: 110px; \}/);
});

/* ---- Top products from the uploaded SNS file (ClickUp z8uq9mvk4d): per SKU, "N sold" only; the order-based card is unchanged ---- */
const SNS_TP = { items: [{ name: "Santé Barley Canister (200g) with Stevia 3+1", units: 12, orders: 5 }, { name: "Santé Barley Canister (200g) with Stevia 3+2", units: 1, orders: 1 }],
  source: "sns", month: "2026-11", month_label: "November 2026", uploaded_at: "2026-12-01T20:00:00Z" };
const tpCard = (tp) => cardsOf().util.topProducts({ top_products: tp });
const tpText = (n) => n.textContent;
const tpRows = (n) => n.all((x) => x.tagName === "TR").slice(1).map((r) => r.all((c) => c.tagName === "TD").map((c) => c.textContent));

test("Top products, source sns: month in the header, no subtitle lines, each SKU its own row in full with N sold only (no Orders column), no peso figure", () => {
  const c = tpCard(SNS_TP), t = tpText(c);
  assert.ok(t.includes("Top products · November 2026"));
  assert.doesNotMatch(t, /From your SNS file|uploaded|Your best sellers|one row per SKU/);
  assert.deepEqual(tpRows(c), [["1Santé Barley Canister (200g) with Stevia 3+1", "12 sold"], ["2Santé Barley Canister (200g) with Stevia 3+2", "1 sold"]]);
  assert.deepEqual(c.all((x) => x.tagName === "TH").map((x) => x.textContent), ["Product", "Sold"]);
  assert.doesNotMatch(t, /Orders|\d orders?\b|₱|≈|estimates|Units/);
});

test("Top products, source sns with the estimate switch: a Sales column with ≈ and the split-by-units note", () => {
  const c = tpCard({ ...SNS_TP, items: SNS_TP.items.map((i, n) => ({ ...i, sales: n ? 500 : 3600, estimate: true })) }), t = tpText(c);
  assert.deepEqual(tpRows(c).map((r) => r.slice(1)), [["12 sold", "≈₱3,600"], ["1 sold", "≈₱500"]]);
  assert.ok(t.includes("Peso amounts are estimates (split by units)"));
});

test("Top products, source orders or absent: today's look (units, sales, This month header), and the empty state", () => {
  for (const src of [{ source: "orders" }, {}]) {
    const c = tpCard({ items: [{ name: "Barley Pack", units: 9, sales: 18000 }], ...src }), t = tpText(c);
    assert.ok(t.includes("Top products this month") && !t.includes("SNS") && !t.includes("estimates") && !/\d sold/.test(t));
    assert.deepEqual(tpRows(c), [["1Barley Pack", "9", "₱18,000"]]);
  }
  for (const tp of [{ items: [], source: "orders" }, { items: [], source: "sns", month_label: "November 2026" }, undefined]) {
    const t = tpText(tpCard(tp));
    assert.ok(t.includes("Top products this month") && t.includes("No sales yet this month."));
  }
});

test("Top products: missing fields never read undefined or NaN", () => {
  for (const tp of [{ source: "sns", items: [{}, { name: "X" }, { units: "a", orders: null }] }, { source: "sns", items: [{ name: "Y", estimate: true }], uploaded_at: "bad", month: "x" }]) {
    const t = tpText(tpCard(tp));
    assert.doesNotMatch(t, /undefined|NaN|null/);
    assert.ok(t.includes("0 sold") && !t.includes("orders"));
  }
});

test("the SNS upload success adds 'Top products updated for <Month YYYY>' (newest month) only when products.items > 0", async () => {
  const run = async (products) => {
    class FD { append() {} }
    const fetchFake = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ month: "2026-11", month_label: "November 2026", matched: 5, not_found: 0, unmatched_rows: [], ...(products ? { products } : {}) }) });
    const h = cardsOf(null, { fetch: fetchFake, FormData: FD });
    h.C.uploadDialog(null, "November 2026");
    const modal = h.doc.body.all((n) => n.classList.contains("ov-modal"))[0];
    const input = modal.all((n) => n.tagName === "INPUT")[0];
    input.files = [{ name: "list.csv" }]; input.fire("change");
    await new Promise((r) => setImmediate(r));
    return modal.textContent;
  };
  assert.ok((await run({ items: 4, months: ["2026-10", "2026-11"] })).includes("Top products updated for November 2026"));
  assert.ok((await run({ items: 2, months: ["2026-12", "2026-11"] })).includes("Top products updated for December 2026"));
  for (const p of [undefined, { items: 0, months: ["2026-11"] }, { items: 3, months: [] }, { items: 3 }]) {
    const t = await run(p);
    assert.ok(t.includes("5 members matched") && !t.includes("Top products updated"));
  }
});

test("the SNS upload answer: three counts with singular/plural, and matched_legacy missing reads as 0", async () => {
  const run = async (body) => {
    class FD { append() {} }
    const fetchFake = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ month: "2026-11", month_label: "November 2026", unmatched_rows: [], ...body }) });
    const h = cardsOf(null, { fetch: fetchFake, FormData: FD });
    h.C.uploadDialog(null, "November 2026");
    const modal = h.doc.body.all((n) => n.classList.contains("ov-modal"))[0];
    const input = modal.all((n) => n.tagName === "INPUT")[0];
    input.files = [{ name: "list.csv" }]; input.fire("change");
    await new Promise((r) => setImmediate(r));
    return modal.textContent;
  };
  assert.ok((await run({ matched: 12, matched_legacy: 3, not_found: 4 })).includes("12 members matched · 3 legacy subscribers matched · 4 not found."));
  assert.ok((await run({ matched: 1, matched_legacy: 1, not_found: 1 })).includes("1 member matched · 1 legacy subscriber matched · 1 not found."));
  assert.ok((await run({ matched: 0, matched_legacy: 0, not_found: 0 })).includes("0 members matched · 0 legacy subscribers matched · 0 not found."));
  assert.ok((await run({ matched: 5, not_found: 2 })).includes("5 members matched · 0 legacy subscribers matched · 2 not found."));
});
