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

type N = { fire(t: string, e?: object): void; all(f: (n: N) => boolean): N[]; appendChild(n: N): N; setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; classList: { contains(c: string): boolean }; childNodes: unknown[]; textContent: string; tagName: string };
type Doc = { title: string; body: N; createElement(t: string): N };
type Res = { ok: boolean; status: number; data: unknown };
class FakeFD { parts: unknown[][] = []; append(k: string, v: unknown, n?: string) { this.parts.push([k, v, n]); } }
let fetchImpl: (...a: unknown[]) => Promise<unknown> = () => Promise.reject(new Error("no fetch expected"));
const fetches: { url: unknown; init: { method: string; body: FakeFD } }[] = [];
function setup(reply: (() => Promise<Res>) | null) {
  const doc = makeDocument() as unknown as Doc;
  doc.title = "Command Center | TWC Brand";
  const panel = doc.createElement("div");
  doc.body.appendChild(panel);
  const window: Record<string, unknown> = {};
  vm.runInContext(SRC, vm.createContext({ window, document: doc, Intl, Date, Math, Array, Object, String, Number, isFinite, isNaN, parseInt, Error, Promise, fetch: (...a: unknown[]) => fetchImpl(...a), FormData: FakeFD, location: { replace() {}, search: "" } }));
  const api = window.NOStoreOverview as { mount(p: unknown, c?: unknown): void; unmount(): void };
  const calls: { method: string; path: string; body: unknown }[] = [];
  const D = reply ? { call: (method: string, p: string, body: unknown) => { calls.push({ method, path: p, body }); return reply(); }, url: (p: string) => `/dashboard/store/api${p}` } : {};
  const has = (cls: string) => doc.body.all((n) => n.classList.contains(cls));
  return { api, panel, D, calls, has, doc };
}
const tick = () => new Promise((r) => setImmediate(r));
const text = (ns: N[]) => ns.map((n) => n.textContent);
const EMPTY = ["Not yet", "Not yet", "Not yet", "Not uploaded"];
const strongs = (n: N) => n.all((x) => x.tagName === "STRONG").map((x) => x.textContent);
const KPIS = {
  gross_sales: { amount: 1234567, change_pct: -12.4 },
  new_members: { count: 7 },
  total_orders: { count: 42 },
  sns_last_month: { month: "2026-11", month_label: "November 2026", count: 3, uploaded_at: "2026-12-01T01:00:00Z" },
  needs_action: { payments_to_review: 2, member_registrations: 1, ready_to_book: 5, unread_messages: 4 },
  pipeline: { awaiting_approval: 2, for_booking: 5, shipping: 6, delivered_month: 7, rejected_rts_month: 1, month_label: "December", return_rate_pct: null },
  daily_sales: { days: [{ date: "2026-11-17", amount: 0, pct: 0 }, { date: "2026-12-16", amount: 900, pct: 100 }], start: "2026-11-17", total: 900 },
  top_products: { items: [{ name: "Barley Pack", units: 9, sales: 18000 }, { name: "Starter", units: 4, sales: 2000 }] },
  funnels: [{ key: "pack_page", name: "Preferred Pack", landing: 200, checkout: 20, purchased: 10, landing_to_purchased_pct: 5, checkout_to_purchased_pct: 50 }],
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

test("with a payload: all five cards draw, pesos are whole, nulls read - and the eyebrow is the store's own name", async () => {
  const t = setup(OK({ store: { name: "Ana's Store" }, kpis: KPIS }));
  t.api.mount(t.panel, { D: t.D });
  await tick();
  assert.equal(t.has("dash-eyebrow")[0].textContent, "Overview · Ana's Store");
  assert.deepEqual(text(t.has("ov-kpi-val")), ["₱1,234,567", "7", "42", "3"]);
  const body = t.doc.body.textContent;
  assert.ok(body.includes("−12% vs last month") && body.includes("November 2026"));
  assert.deepEqual(text(t.has("ov-need-num")), ["2", "1", "5", "4"]);
  assert.deepEqual(text(t.has("ov-pill")), ["12"]);
  for (const s of ["Order pipeline · December", "Delivered", "Daily sales — last 30 days", "₱900 total", "Top products this month", "Barley Pack", "₱18,000", "Preferred Pack", "Counted once per visitor."]) assert.ok(body.includes(s), s);
  assert.doesNotMatch(body, /Awaiting approval|\(approve|Return \/ rejection rate/);
  assert.equal(t.has("ov-return-rate").length, 0);
  assert.doesNotMatch(body, /earning|withdraw|COD|Money to watch|Order Monitoring|Store visits/i);
  assert.equal(t.panel.childNodes.length, 1);
});

test("Needs action cards link to the owner pages: Orders with the To review, Registration and Ready to ship filters, and the unread Inbox", async () => {
  const t = setup(OK({ kpis: KPIS }));
  t.api.mount(t.panel, { D: t.D });
  await tick();
  const items = t.has("ov-need-item");
  assert.deepEqual(items.map((n) => n.tagName), ["A", "A", "A", "A"]);
  assert.deepEqual(items.map((n) => n.getAttribute("href")), ["/dashboard/command-center/?filter=review#orders", "/dashboard/command-center/?filter=needs_attention#orders", "/dashboard/command-center/?filter=ready#orders", "/dashboard/partnership/store-inbox/?unread=1"]);
});

test("the SNS tile: a count opens the list read with POST /overview/sns/list/; null reads Not uploaded with one Upload link", async () => {
  const t = setup((() => { let n = 0; return () => Promise.resolve(n++ === 0 ? { ok: true, status: 200, data: { kpis: KPIS } } : { ok: true, status: 200, data: { month: "2026-11", month_label: "November 2026", uploaded_at: "2026-12-01T01:00:00Z", items: [{ name: "Ana", username: "ana" }, { name: "Old Timer", username: "oldtimer", legacy: true }] } }); })());
  t.api.mount(t.panel, { D: t.D });
  await tick();
  t.has("ov-kpi-btn")[0].fire("click");
  await tick();
  assert.equal(t.calls[1].method, "POST");
  assert.equal(t.calls[1].path, "/overview/sns/list/");
  const modal = t.has("ov-modal")[0];
  assert.ok(modal.textContent.includes("Members who SNS last month") && modal.textContent.includes("Anaana") && modal.textContent.includes("Uploaded Dec 1"));
  const tags = modal.all((n) => n.classList.contains("ov-legacy-tag"));
  assert.deepEqual(tags.map((n) => n.textContent), ["Legacy"]); // only the legacy item carries the tag
  assert.ok(modal.textContent.includes("Old TimerLegacyoldtimer"));
  const nul = setup(OK({ kpis: { ...KPIS, sns_last_month: { month: "2026-11", month_label: "November 2026", count: null, uploaded_at: null } } }));
  nul.api.mount(nul.panel, { D: nul.D });
  await tick();
  assert.deepEqual(text(nul.has("ov-kpi-val")), ["₱1,234,567", "7", "42", "Not uploaded"]);
  assert.deepEqual(text(nul.has("ov-link")), ["Upload the November 2026 list"]);
  assert.equal(nul.has("ov-kpi-btn").length, 0);
});

test("the upload control names the month, takes .xlsx and .csv, posts multipart to the proxy, and shows the result; a 422 message is shown as given", async () => {
  const t = setup(OK({ kpis: KPIS }));
  t.api.mount(t.panel, { D: t.D });
  await tick();
  assert.deepEqual(text(t.has("ov-link")), ["View list", "Replace list"]);
  const link = t.has("ov-link")[1];
  link.fire("click");
  const modal = t.has("ov-modal")[0];
  assert.ok(modal.textContent.includes("Upload the November 2026 list"));
  assert.ok(modal.textContent.includes("Upload the order report (.xlsx or .csv) from your dashboard. Members whose CV adds up to 15 or more are on the SNS list. It replaces the SNS list."));
  t.has("ov-link")[0].fire("click"); // opening the list replaces the upload pop-up
  assert.equal(t.has("ov-modal").length, 1);
  assert.ok(!t.has("ov-modal")[0].textContent.includes("Choose the"));
  link.fire("click");
  const input = modal.all((n) => n.tagName === "INPUT")[0] as unknown as { getAttribute(k: string): string | null; files?: unknown[]; value?: string; click?: () => void; fire(t: string): void };
  assert.equal(input.getAttribute("accept"), ".xlsx,.csv");
  assert.equal(input.getAttribute("aria-label"), "Choose the November 2026 list");
  assert.ok(!modal.all((n) => n.tagName === "BUTTON" && n.textContent === "Upload").length); // no separate Upload button
  const go = modal.all((n) => n.tagName === "BUTTON" && n.textContent === "Choose file")[0] as unknown as { fire(t: string): void };
  assert.ok(go); // the one action
  let opened = 0;
  input.click = () => { opened += 1; };
  go.fire("click");
  assert.equal(opened, 1); // the chooser opens at once, with nothing checked first
  assert.ok(!modal.textContent.includes("Choose the .xlsx or .csv list first."));
  input.fire("change"); // the chooser was cancelled: nothing happens
  assert.equal(fetches.length, 0);
  assert.ok(!modal.textContent.includes("Uploading"));
  input.files = [{ name: "list.pdf" }];
  input.fire("change");
  assert.ok(modal.textContent.includes("That is not a .xlsx or .csv file."));
  assert.equal(fetches.length, 0);
  fetchImpl = (url, init) => { fetches.push({ url, init: init as never }); return Promise.resolve({ ok: false, status: 422, json: () => Promise.resolve({ error: { code: "invalid_file", message: "The file needs a Username or Mobile column." } }) }); };
  input.files = [{ name: "list.csv" }];
  input.fire("change");
  assert.ok(modal.textContent.includes("Uploading list.csv…"));
  await tick();
  assert.equal(fetches[0].url, "/dashboard/store/api/overview/sns/");
  assert.equal(fetches[0].init.method, "POST");
  assert.equal(fetches[0].init.body.parts[0][0], "file");
  assert.ok(modal.textContent.includes("The file needs a Username or Mobile column."));
  assert.equal(input.value, ""); // reset, so the same file can be chosen again
  go.fire("click");
  assert.equal(opened, 2); // the button is usable again
  fetchImpl = (url, init) => { fetches.push({ url, init: init as never }); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ month: "2026-11", month_label: "November 2026", matched: 5, not_found: 2, unmatched_rows: [3, 9] }) }); };
  input.files = [{ name: "list.xlsx" }];
  input.fire("change");
  await tick();
  assert.ok(modal.textContent.includes("5 members matched · 0 legacy subscribers matched · 2 not found.") && modal.textContent.includes("Rows not found: 3, 9."));
  assert.equal(t.calls.filter((c) => c.path === "/overview/").length, 2); // the figures were asked again
  fetchImpl = () => Promise.reject(new Error("no fetch expected"));
});

test("a missing, blank or non-text store name leaves the eyebrow at plain Overview; markup is text only", async () => {
  for (const store of [undefined, null, { name: "" }, { name: "  " }, { name: 5 }]) {
    const t = setup(OK({ store, kpis: KPIS }));
    t.api.mount(t.panel, { D: t.D });
    await tick();
    assert.equal(t.has("dash-eyebrow")[0].textContent, "Overview");
    assert.deepEqual(text(t.has("ov-kpi-val")), ["₱1,234,567", "7", "42", "3"]);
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
  assert.deepEqual(text(t2.has("ov-kpi-val")), ["₱1,234,567", "7", "42", "3"]);
});

test("no innerHTML in the script; its one fetch is the SNS list upload to the proxy address D.url gives", () => {
  const code = SRC.replace(/\/\*[^]*?\*\//g, "");
  assert.ok(!/innerHTML|XMLHttp/.test(code));
  assert.equal((code.match(/\bfetch\(/g) ?? []).length, 1);
  assert.match(code, /fetch\(cfg\.uploadUrl/);
});

test("planOf: the SNS routes are POST overview/sns (the upload) and POST overview/sns/list; nothing else matches", () => {
  assert.equal(planOf("POST", ["overview", "sns"], {}, {})?.path, "overview/sns");
  assert.equal(planOf("POST", ["overview", "sns", "list"], {}, {})?.path, "overview/sns/list");
  for (const m of ["GET", "PATCH"]) for (const seg of [["overview", "sns"], ["overview", "sns", "list"]]) assert.equal(planOf(m, seg, {}, {}), null);
  assert.equal(planOf("POST", ["overview", "sns", "x"], {}, {}), null);
});

test("the SNS upload is sent to Django as multipart on /member/owner/overview/sns/ (like the J&T status upload); the list read is a plain owner POST", async () => {
  const secret = randomBytes(24).toString("hex");
  const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
  const seen: { url: string; ctype: string }[] = [];
  const fetchOwner = (url: string, init: RequestInit) => { seen.push({ url, ctype: init.body instanceof FormData ? "multipart" : "json" }); return Promise.resolve(Response.json({ month: "2026-11", matched: 1, not_found: 0, unmatched_rows: [], items: [] })); };
  const dash = (path: string, body: BodyInit) => ({
    site: SITE, now: new Date("2026-12-16T00:00:00Z"), appUrl: "",
    call: { request: new Request(`http://www.santetest.com/dashboard/store/api/${path}/`, { method: "POST", body }), host: "demo.negosyotest.com", visitor_ip: "", member_token: "M".repeat(43), binding: "", env },
    calls: { env, fetchImpl: fetchOwner as never, log: () => {} },
  }) as Dash;
  const fd = new FormData(); fd.set("file", new File(["Username\nana\n"], "list.csv", { type: "text/csv" }));
  assert.equal((await ownerApi(dash("overview/sns", fd), ["overview", "sns"])).status, 200);
  assert.equal((await ownerApi(dash("overview/sns/list", "{}"), ["overview", "sns", "list"])).status, 200);
  assert.deepEqual(seen, [{ url: "http://api.test/storefront/v1/member/owner/overview/sns/", ctype: "multipart" }, { url: "http://api.test/storefront/v1/member/owner/overview/sns/list/", ctype: "json" }]);
});

test("Order pipeline: four rows without Awaiting approval, the new legend; Daily sales: no title on the bars, one instant ov-tip filled on pointer events", async () => {
  const t = setup(OK({ kpis: KPIS }));
  t.api.mount(t.panel, { D: t.D });
  await tick();
  assert.deepEqual(text(t.has("ov-pipe-lab")), ["For booking", "Shipping", "Delivered", "Rejected / RTS"]);
  assert.deepEqual(text(t.has("ov-pipe-n")), ["5", "6", "7", "1"]);
  assert.ok(t.doc.body.textContent.includes("Gold = your move (book). Blue = courier."));
  const wrap = t.has("ov-bars")[0];
  const bars = wrap.all((x) => x.tagName === "I");
  assert.equal(bars.length, 2);
  assert.ok(bars.every((b) => b.getAttribute("title") === null && b.getAttribute("aria-hidden") === "true"));
  assert.equal(wrap.getAttribute("aria-label"), "Daily sales for the last 2 days, ₱900 in total");
  const tips = t.has("ov-tip");
  assert.equal(tips.length, 1);
  assert.equal(tips[0].classList.contains("ov-tip-on"), false);
  bars[0].fire("pointerenter");
  assert.equal(tips[0].textContent, "Nov 17 — No sales");
  assert.ok(tips[0].classList.contains("ov-tip-on"));
  bars[1].fire("pointermove");
  assert.equal(tips[0].textContent, "Dec 16 — ₱900");
  bars[1].fire("pointerleave", { pointerType: "mouse" });
  assert.equal(tips[0].classList.contains("ov-tip-on"), false);
  bars[1].fire("pointerdown", { pointerType: "touch" });
  bars[1].fire("pointerleave", { pointerType: "touch" });
  assert.ok(tips[0].classList.contains("ov-tip-on"));
  (t.doc as unknown as { fire(t: string, e: unknown): void }).fire("pointerdown", { target: t.panel });
  assert.equal(tips[0].classList.contains("ov-tip-on"), false);
});

test("Daily sales fills the row: the card is a flex column, the chart grows from a 140px minimum, and the phone block keeps 110px", () => {
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-overview.css"), "utf8");
  assert.match(css, /\.sms-app \.ov-daily \{ display: flex; flex-direction: column; \}/);
  assert.match(css, /\.sms-app \.ov-chart-wrap \{[^}]*flex: 1 1 auto;/);
  assert.match(css, /\.sms-app \.ov-bars \{[^}]*flex: 1 1 auto; min-height: 140px;/);
  assert.match(css, /\.sms-app \.ov-bars \{ flex: none; height: 110px; min-height: 110px; \}/);
});

/* ---- Top products from the uploaded SNS file (ClickUp z8uq9mvk4d): per SKU, "N sold" only; the order-based card is unchanged ---- */
const SNS_TP = { items: [{ name: "Santé Barley Canister (200g) with Stevia 3+1", units: 12, orders: 5 }, { name: "Santé Barley Canister (200g) with Stevia 3+2", units: 1, orders: 1 }],
  source: "sns", month: "2026-11", month_label: "November 2026", uploaded_at: "2026-12-01T20:00:00Z" };
async function tpOf(tp: unknown) {
  const t = setup(OK({ kpis: { ...KPIS, top_products: tp } }));
  t.api.mount(t.panel, { D: t.D });
  await tick();
  const card = t.has("ov-tp")[0];
  const rows = card.all((x) => x.tagName === "TR").slice(1).map((r) => r.all((c) => c.tagName === "TD").map((c) => c.textContent));
  const heads = card.all((x) => x.tagName === "TH").map((c) => c.textContent);
  return { text: card.textContent, rows, heads };
}

test("Top products, source sns: month header, no subtitle lines, each SKU its own row in full with N sold only (no Orders column), no peso figure", async () => {
  const { text: t, rows, heads } = await tpOf(SNS_TP);
  assert.ok(t.includes("Top products · November 2026"));
  assert.doesNotMatch(t, /From your SNS file|uploaded|Your best sellers|one row per SKU/);
  assert.deepEqual(rows, [["1Santé Barley Canister (200g) with Stevia 3+1", "12 sold"], ["2Santé Barley Canister (200g) with Stevia 3+2", "1 sold"]]);
  assert.deepEqual(heads, ["Product", "Sold"]);
  assert.doesNotMatch(t, /Orders|\d orders?\b|₱|≈|estimates|Units/);
});

test("Top products, sns with the estimate switch: a Sales column with ≈ and the split-by-units note", async () => {
  const { text: t, rows } = await tpOf({ ...SNS_TP, items: SNS_TP.items.map((i, n) => ({ ...i, sales: n ? 500 : 3600, estimate: true })) });
  assert.deepEqual(rows.map((r) => r.slice(1)), [["12 sold", "≈₱3,600"], ["1 sold", "≈₱500"]]);
  assert.ok(t.includes("Peso amounts are estimates (split by units)"));
});

test("Top products, source orders or absent: today's look, and the empty state", async () => {
  for (const src of [{ source: "orders" }, {}]) {
    const { text: t, rows } = await tpOf({ items: [{ name: "Barley Pack", units: 9, sales: 18000 }], ...src });
    assert.ok(t.includes("Top products this month") && !t.includes("SNS") && !t.includes("estimates") && !/\d sold/.test(t));
    assert.deepEqual(rows, [["1Barley Pack", "9", "₱18,000"]]);
  }
  for (const tp of [{ items: [], source: "orders" }, { items: [], source: "sns", month_label: "November 2026" }, undefined]) {
    const { text: t } = await tpOf(tp);
    assert.ok(t.includes("Top products this month") && t.includes("No sales yet this month."));
  }
});

test("Top products: missing fields never read undefined or NaN", async () => {
  for (const tp of [{ source: "sns", items: [{}, { name: "X" }, { units: "a", orders: null }] }, { source: "sns", items: [{ name: "Y", estimate: true }], uploaded_at: "bad", month: "x" }]) {
    const { text: t } = await tpOf(tp);
    assert.doesNotMatch(t, /undefined|NaN|null/);
    assert.ok(t.includes("0 sold") && !t.includes("orders"));
  }
});

test("the SNS upload success adds 'Top products updated for <Month YYYY>' (newest month) only when products.items > 0", async () => {
  const run = async (products: unknown) => {
    const t = setup(OK({ kpis: KPIS }));
    t.api.mount(t.panel, { D: t.D });
    await tick();
    t.has("ov-link")[1].fire("click");
    const modal = t.has("ov-modal")[0];
    const input = modal.all((n) => n.tagName === "INPUT")[0] as unknown as { files?: unknown[]; fire(t: string): void };
    fetchImpl = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ month: "2026-11", month_label: "November 2026", matched: 5, not_found: 0, unmatched_rows: [], ...(products ? { products } : {}) }) });
    input.files = [{ name: "list.xlsx" }];
    input.fire("change");
    await tick();
    fetchImpl = () => Promise.reject(new Error("no fetch expected"));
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
  const run = async (body: Record<string, unknown>) => {
    const t = setup(OK({ kpis: KPIS }));
    t.api.mount(t.panel, { D: t.D });
    await tick();
    t.has("ov-link")[1].fire("click");
    const modal = t.has("ov-modal")[0];
    const input = modal.all((n) => n.tagName === "INPUT")[0] as unknown as { files?: unknown[]; fire(t: string): void };
    fetchImpl = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ month: "2026-11", month_label: "November 2026", unmatched_rows: [], ...body }) });
    input.files = [{ name: "list.xlsx" }];
    input.fire("change");
    await tick();
    fetchImpl = () => Promise.reject(new Error("no fetch expected"));
    return modal.textContent;
  };
  assert.ok((await run({ matched: 12, matched_legacy: 3, not_found: 4 })).includes("12 members matched · 3 legacy subscribers matched · 4 not found."));
  assert.ok((await run({ matched: 1, matched_legacy: 1, not_found: 1 })).includes("1 member matched · 1 legacy subscriber matched · 1 not found."));
  assert.ok((await run({ matched: 0, matched_legacy: 0, not_found: 0 })).includes("0 members matched · 0 legacy subscribers matched · 0 not found."));
  assert.ok((await run({ matched: 5, not_found: 2 })).includes("5 members matched · 0 legacy subscribers matched · 2 not found."));
});
