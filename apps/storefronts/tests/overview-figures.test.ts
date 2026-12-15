/* Overview figures (ClickUp z8uq9muqqw), storefronts side: the owner proxy allow-list maps overview, and store-overview.js mount() draws the empty state at once, asks the
   owner API once (POST /overview/ through window.NOOwner's D.call), then redraws from the whole answer {store, kpis}. Money is whole pesos; null reads "Not yet" / "-". Django is faked. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { randomBytes } from "node:crypto";
import { planOf } from "../src/lib/member-owner.ts";
import { ownerApi } from "../src/lib/owner-flow.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { makeDocument } from "./dom.mjs";
import { SITE } from "./site.ts";

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const SRC = readFileSync(path.join(PUBLIC, "js", "store-overview.js"), "utf8");

test("planOf: POST overview is the one new owner route, to /member/owner/overview/ with no body fields; nothing else matches", () => {
  const p = planOf("POST", ["overview"], {}, { host: "evil", x: 1 });
  assert.ok(p);
  assert.equal(p.path, "overview");
  assert.deepEqual(p.payload, {});
  assert.equal(p.file, undefined);
  for (const m of ["GET", "PATCH", "DELETE"]) assert.equal(planOf(m, ["overview"], {}, {}), null);
  assert.equal(planOf("POST", ["overview", "x"], {}, {}), null);
});

/* The proxy is owner-only: POST overview is passed to Django's /member/owner/overview/ (whose own gate answers a non-owner 404, passed back as it is); GET is refused 404 before any call. */
async function proxy(method: string, django: { status: number; body: unknown }) {
  const secret = randomBytes(24).toString("hex");
  const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
  const urls: string[] = [];
  const fetchImpl = (url: string) => { urls.push(url); return Promise.resolve(Response.json(django.body, { status: django.status })); };
  const d: Dash = {
    site: SITE, now: new Date("2026-12-16T00:00:00Z"), appUrl: "",
    call: { request: new Request("http://www.santetest.com/dashboard/store/api/overview/", { method, ...(method === "POST" ? { body: "{}" } : {}) }), host: "demo.negosyotest.com", visitor_ip: "", member_token: "M".repeat(43), binding: "", env },
    calls: { env, fetchImpl, log: () => {} },
  };
  const res = await ownerApi(d, ["overview"]);
  return { status: res.status, urls };
}

test("the overview route is owner-only: POST goes to Django's owner route, GET is refused with no call, a non-owner's 404 comes back as 404", async () => {
  const ok = await proxy("POST", { status: 200, body: { store: { name: "S" }, kpis: {} } });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.urls, ["http://api.test/storefront/v1/member/owner/overview/"]);
  const get = await proxy("GET", { status: 200, body: {} });
  assert.equal(get.status, 404);
  assert.deepEqual(get.urls, []);
  const notOwner = await proxy("POST", { status: 404, body: { error: { code: "not_found", message: "Not found." } } });
  assert.equal(notOwner.status, 404);
});

type N = { all(f: (n: N) => boolean): N[]; appendChild(n: N): N; setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; classList: { contains(c: string): boolean }; childNodes: unknown[]; textContent: string; tagName: string };
type Doc = { title: string; body: N; createElement(t: string): N };
type Res = { ok: boolean; status: number; data: unknown };
function setup(reply: (() => Promise<Res>) | null) {
  const doc = makeDocument() as unknown as Doc;
  doc.title = "Command Center | TWC Brand";
  const panel = doc.createElement("div");
  doc.body.appendChild(panel);
  const window: Record<string, unknown> = {};
  vm.runInContext(SRC, vm.createContext({ window, document: doc, Intl, Date, Math, Array, Object, String, Number, isFinite, isNaN, parseInt, Error, Promise }));
  const api = window.NOStoreOverview as { mount(p: unknown, c?: unknown): void; unmount(): void };
  const calls: { method: string; path: string; body: unknown }[] = [];
  const D = reply ? { call: (method: string, p: string, body: unknown) => { calls.push({ method, path: p, body }); return reply(); } } : {};
  const has = (cls: string) => doc.body.all((n) => n.classList.contains(cls));
  return { api, panel, D, calls, has, doc };
}
const tick = () => new Promise((r) => setImmediate(r));
const text = (ns: N[]) => ns.map((n) => n.textContent);
const EMPTY = ["Not yet", "0", "0", "Not yet"];
const strongs = (n: N) => n.all((x) => x.tagName === "STRONG").map((x) => x.textContent);
const MONEY = (cod: unknown, pend: unknown) => ({ payment_proofs: { orders: 0, amount: 0 }, cod_remittance: cod, pending_member_earnings: pend });

test("null versus 0 in Money to watch: a null amount is - with a Not yet note and no orders line; a real 0 stays ₱0", async () => {
  const draw = async (money: unknown) => {
    const t = setup(OK({ kpis: { money_to_watch: money } }));
    t.api.mount(t.panel, { D: t.D });
    await tick();
    return t;
  };
  const nul = await draw(MONEY({ orders: null, amount: null }, { amount: null }));
  assert.deepEqual(text(nul.has("ov-amt")), ["₱0", "-", "-"]);
  const li = nul.doc.body.all((n) => n.tagName === "LI").filter((n) => /COD remittance|Pending member earnings/.test(n.textContent));
  assert.equal(li.length, 2);
  assert.ok(li.every((n) => n.textContent.includes("Not yet") && !n.textContent.includes("₱") && !/\d+ (delivered product )?orders?/.test(n.textContent)));
  const zero = await draw(MONEY({ orders: 0, amount: 0 }, { amount: 0 }));
  assert.deepEqual(text(zero.has("ov-amt")), ["₱0", "₱0", "₱0"]);
  assert.ok(zero.doc.body.textContent.includes("0 delivered product orders") && zero.doc.body.textContent.includes("Not yet available for withdrawal"));
  const real = await draw(MONEY({ orders: 3, amount: 1500 }, { amount: 700 }));
  assert.deepEqual(text(real.has("ov-amt")), ["₱0", "₱1,500", "₱700"]);
  assert.ok(real.doc.body.textContent.includes("3 delivered product orders"));
  const noOrders = await draw(MONEY({ orders: null, amount: 1500 }, { amount: null }));
  assert.deepEqual(text(noOrders.has("ov-amt")), ["₱0", "₱1,500", "-"]);
  assert.ok(!/delivered product/.test(noOrders.doc.body.textContent));
});

test("null versus 0 in Traffic and conversion: null traffic or a null figure is -, an empty bar, and - rates; real zeros stay 0 and 0.0%", async () => {
  const draw = async (traffic: unknown) => {
    const t = setup(OK({ kpis: { traffic } }));
    t.api.mount(t.panel, { D: t.D });
    await tick();
    return t;
  };
  const nul = await draw(null);
  assert.deepEqual(strongs(nul.has("ov-tr-list")[0]), ["-", "-", "-", "-"]);
  assert.deepEqual(strongs(nul.has("ov-tr-conv")[0]), ["-", "-"]);
  assert.ok(nul.has("ov-tr-fill").every((n) => (n as unknown as { style: { width?: string } }).style.width === "0%")); // the bars stay empty
  assert.ok(["Store visits", "Product views", "Reached checkout", "Orders", "Visit to order", "Checkout to order"].every((s) => nul.doc.body.textContent.includes(s)));
  const zero = await draw({ store_visits: 0, product_views: 0, reached_checkout: 0, orders: 0 });
  assert.deepEqual(strongs(zero.has("ov-tr-list")[0]), ["0", "0", "0", "0"]);
  assert.deepEqual(strongs(zero.has("ov-tr-conv")[0]), ["0.0%", "0.0%"]);
  const real = await draw({ store_visits: 200, product_views: 120, reached_checkout: 20, orders: 10 });
  assert.deepEqual(strongs(real.has("ov-tr-list")[0]), ["200", "120", "20", "10"]);
  assert.deepEqual(strongs(real.has("ov-tr-conv")[0]), ["5.0%", "50.0%"]);
  const part = await draw({ store_visits: 200, product_views: null, reached_checkout: null, orders: 10 });
  assert.deepEqual(strongs(part.has("ov-tr-list")[0]), ["200", "-", "-", "10"]);
  assert.deepEqual(strongs(part.has("ov-tr-conv")[0]), ["5.0%", "-"]);
});

const KPIS = {
  verified_sales: { amount: 1234567, change_pct: -12.4 },
  orders_placed: { month: 42, today: 3 },
  fulfillment_backlog: { count: 5 },
  member_earnings_owed: { amount: null },
  needs_action: { payments_to_review: 2, ready_to_fulfill: 5, withdrawals_to_pay: null, member_registrations: 1 },
  monitoring: { weekly: [0, 1, 2, 3, 0, 0, 4], week_total: 10, for_booking: 5, for_pickup: null, shipping: 6, delivered: 7 },
  money_to_watch: { payment_proofs: { orders: 2, amount: 4500 }, cod_remittance: { orders: null, amount: null }, pending_member_earnings: { amount: null } },
  top_products: { items: [{ name: "Barley Pack", units: 9, sales: 18000 }, { name: "Starter", units: 4, sales: 2000 }] },
  traffic: null,
};
const OK = (data: unknown): (() => Promise<Res>) => () => Promise.resolve({ ok: true, status: 200, data });

test("mount draws the empty state at once, then asks POST /overview/ exactly once through D.call", async () => {
  const t = setup(OK({ store: { name: "Ana's Store" }, kpis: KPIS }));
  t.api.mount(t.panel, { D: t.D });
  assert.deepEqual(text(t.has("ov-kpi-val")), EMPTY);
  assert.equal(t.has("dash-eyebrow")[0].textContent, "Overview"); // never the page title (the TWC brand)
  assert.equal(JSON.stringify(t.calls), JSON.stringify([{ method: "POST", path: "/overview/", body: {} }]));
  await tick();
  assert.equal(t.calls.length, 1);
});

test("with a payload: pesos are whole and formatted, nulls read Not yet or -, the eyebrow is the store's own name", async () => {
  const t = setup(OK({ store: { name: "Ana's Store" }, kpis: KPIS }));
  t.api.mount(t.panel, { D: t.D });
  await tick();
  assert.equal(t.has("dash-eyebrow")[0].textContent, "Overview · Ana's Store");
  assert.deepEqual(text(t.has("ov-kpi-val")), ["₱1,234,567", "42", "5", "Not yet"]);
  const body = t.doc.body.textContent;
  assert.ok(body.includes("−12% vs last month"));
  assert.ok(body.includes("+3 today"));
  assert.deepEqual(text(t.has("ov-need-num")), ["2", "5", "-", "1"]);
  assert.equal(t.has("ov-pill").length, 0); // withdrawals_to_pay is null, so the dash shows no total
  for (const s of ["10 orders this week", "2 orders · Not verified", "₱4,500", "Barley Pack", "₱18,000", "Starter", "₱2,000"]) assert.ok(body.includes(s), s);
  assert.deepEqual(text(t.has("ov-amt")), ["₱4,500", "-", "-"]); // COD and pending member earnings: null amount is "-", never ₱0
  assert.ok(body.includes("Not yet available for withdrawal") === false && body.includes("Not yet"));
  assert.deepEqual(strongs(t.has("ov-tr-list")[0]), ["-", "-", "-", "-"]); // traffic null: no numbers
  assert.deepEqual(strongs(t.has("ov-tr-conv")[0]), ["-", "-"]);
  assert.ok(!body.includes("0.0%"));
  assert.deepEqual(text(t.has("ov-chip")), ["5For Booking", "-For Pickup", "6Shipping", "7Delivered"]);
  assert.equal(t.has("ov-bar-col").length, 7);
  assert.equal(t.panel.childNodes.length, 1);
});

test("a missing, blank or non-text store name leaves the eyebrow at plain Overview; markup is text only", async () => {
  for (const store of [undefined, null, { name: "" }, { name: "  " }, { name: 5 }]) {
    const t = setup(OK({ store, kpis: KPIS }));
    t.api.mount(t.panel, { D: t.D });
    await tick();
    assert.equal(t.has("dash-eyebrow")[0].textContent, "Overview");
    assert.deepEqual(text(t.has("ov-kpi-val")), ["₱1,234,567", "42", "5", "Not yet"]);
  }
  const t = setup(OK({ store: { name: "<i>s</i>" }, kpis: KPIS }));
  t.api.mount(t.panel, { D: t.D });
  await tick();
  assert.equal(t.has("dash-eyebrow")[0].textContent, "Overview · <i>s</i>");
});

for (const [name, reply] of [
  ["a 404", () => Promise.resolve({ ok: false, status: 404, data: {} })],
  ["a 403", () => Promise.resolve({ ok: false, status: 403, data: { code: "billing_only" } })],
  ["a 200 with no kpis", OK({})],
  ["a 200 with a junk kpis", OK({ kpis: "x" })],
  ["a rejected call", () => Promise.reject(new Error("down"))],
] as [string, () => Promise<Res>][]) {
  test(`${name} keeps the empty state and shows nothing scary`, async () => {
    const t = setup(reply);
    t.api.mount(t.panel, { D: t.D });
    await tick();
    assert.deepEqual(text(t.has("ov-kpi-val")), EMPTY);
    assert.deepEqual(text(t.has("ov-need-num")), ["-", "-", "-", "-"]);
    assert.equal(t.has("dash-eyebrow")[0].textContent, "Overview");
    assert.doesNotMatch(t.doc.body.textContent, /error|could not|failed|try again/i);
  });
}

test("no D.call: no call, empty state", async () => {
  const t = setup(null);
  t.api.mount(t.panel, { D: t.D });
  t.api.mount(t.panel);
  await tick();
  assert.deepEqual(text(t.has("ov-kpi-val")), EMPTY);
});

test("a late answer after unmount, or from an older mount, is dropped", async () => {
  let release: (r: Res) => void = () => {};
  const t = setup(() => new Promise<Res>((r) => { release = r; }));
  t.api.mount(t.panel, { D: t.D });
  t.api.unmount();
  release({ ok: true, status: 200, data: { kpis: KPIS } });
  await tick();
  assert.equal(t.panel.childNodes.length, 0);
  const waits: Array<(r: Res) => void> = [];
  const t2 = setup(() => new Promise<Res>((r) => { waits.push(r); }));
  t2.api.mount(t2.panel, { D: t2.D });
  t2.api.mount(t2.panel, { D: t2.D });
  waits[0]({ ok: true, status: 200, data: { kpis: KPIS } });
  await tick();
  assert.deepEqual(text(t2.has("ov-kpi-val")), EMPTY);
  waits[1]({ ok: true, status: 200, data: { kpis: KPIS } });
  await tick();
  assert.deepEqual(text(t2.has("ov-kpi-val")), ["₱1,234,567", "42", "5", "Not yet"]);
});

test("no innerHTML or direct fetch in the script (it asks only through D.call)", () => {
  assert.ok(!/innerHTML|\bfetch\b|XMLHttp/.test(SRC.replace(/\/\*[^]*?\*\//g, "")));
});
