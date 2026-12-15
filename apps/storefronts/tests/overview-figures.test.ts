/* Overview figures (ClickUp z8uq9muqqw), storefronts side: the owner proxy allow-list maps overview, and store-overview.js mount() draws the empty state at once, asks the
   owner API once (POST /overview/ through window.NOOwner's D.call), then redraws from the whole answer {store, kpis}. Money is whole pesos; null reads "Not yet" / "-". Django is faked. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { planOf } from "../src/lib/member-owner.ts";
import { makeDocument } from "./dom.mjs";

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
  for (const s of ["10 orders this week", "2 orders · Not verified", "₱4,500", "Barley Pack", "₱18,000", "Starter", "₱2,000", "0.0%"]) assert.ok(body.includes(s), s);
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
