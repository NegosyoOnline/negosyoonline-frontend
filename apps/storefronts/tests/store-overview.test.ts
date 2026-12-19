/* The store owner's Command Center Overview (ClickUp z8uq9m92fv, step 2e): the page's gate (owner / non-owner / anonymous / ping not ok), the page frame and its assets,
   and the ported script drawn from an empty payload (4 KPI tiles, 4 needs-action items, the dash's "Not yet" / "-" / 0). Django is faked. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { commandCenterPage } from "../src/lib/owner-flow.ts";
import { CC_MODULES, COMING_SOON, ccModuleAssets, commandCenterContent } from "../src/views/sante/command-center.ts";
import { makeDocument } from "./dom.mjs";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const URL_ = "http://www.santetest.com/dashboard/command-center/";

type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[] | undefined>) {
  const calls: string[] = [];
  const fetchImpl = (url: string) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    calls.push(route);
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>, token = TOKEN): Dash {
  return {
    site: SITE, now: new Date("2026-12-16T00:00:00Z"), appUrl: "",
    call: { request: new Request(URL_), host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const member = (caps: Record<string, unknown>): Reply => ({ status: 200, body: { member: { id: "m1", full_name: "Ana Santos", email: "a@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, capabilities: caps } } });
const OWNER = member({ sms_marketing: false, store_owner: true });
const PLAIN = member({ sms_marketing: false, store_owner: false });
const NOPACK: Reply = { status: 200, body: { pack: null, registration: null } };
const OK: Reply = { status: 200, body: { ok: true } };

test("the owner sees the Overview in the Command Center: its panel, its mount global, its script and sheet (no inline script, no new API call)", async () => {
  const f = fake({ "member/me": [OWNER], "member/owner/ping": [OK], "member/pack": [NOPACK] });
  const res = await commandCenterPage(dashOf(f));
  assert.equal(res.status, 200);
  const page = await res.text();
  assert.match(page, /<div id="phq-sec-overview" class="phq-sec" data-phq-sec="overview" data-cc-mount="NOStoreOverview">[^]*?id="phq-overview-panel"/);
  assert.match(page, /data-phq-tab="overview"/);
  assert.match(page, /\/js\/store-overview\.js\?v=[0-9a-f]{8}/);
  assert.match(page, /\/css\/pack-store-overview\.css\?v=[0-9a-f]{8}/);
  assert.doesNotMatch(page, /<script>[^<]/);
  assert.deepEqual(CC_MODULES.overview, { global: "NOStoreOverview", scripts: ["js/store-overview.js"], styles: ["css/pack-store-overview.css"] });
  assert.deepEqual(f.calls, ["member/me", "member/owner/ping", "member/pack"]);
});

test("a non-owner and an owner whose ping is not ok get the neutral 404, with no Overview in it", async () => {
  for (const replies of [{ "member/me": [PLAIN] }, { "member/me": [OWNER], "member/owner/ping": [{ status: 404, body: {} }], "member/pack": [NOPACK] }, { "member/me": [OWNER], "member/owner/ping": [{ status: 200, body: { ok: false } }], "member/pack": [NOPACK] }]) {
    const res = await commandCenterPage(dashOf(fake(replies)));
    assert.equal(res.status, 404);
    assert.doesNotMatch(await res.text(), /phq-overview-panel|store-overview|NOStoreOverview/);
  }
});

test("an anonymous visitor never sees the Overview: signed out goes to the store home, no call is made", async () => {
  const f = fake({});
  const res = await commandCenterPage(dashOf(f, ""));
  assert.notEqual(res.status, 200);
  assert.equal(res.headers.get("location"), "/");
  assert.deepEqual(f.calls, []);
});

type N = { all(f: (n: N) => boolean): N[]; appendChild(n: N): N; setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; classList: { contains(c: string): boolean }; childNodes: unknown[]; textContent: string; tagName: string };
type Doc = { title: string; body: N; createElement(t: string): N };
function draw(title = "Command Center | Santé") {
  const doc = makeDocument() as unknown as Doc;
  doc.title = title;
  const panel = doc.createElement("div"); panel.setAttribute("id", "phq-overview-panel");
  doc.body.appendChild(panel);
  const window: Record<string, unknown> = {};
  vm.runInContext(readFileSync(path.join(PUBLIC, "js", "store-overview.js"), "utf8"), vm.createContext({ window, document: doc, Intl, Date, Math, Array, Object, String, Number, isFinite, isNaN, parseInt, Error }));
  const api = window.NOStoreOverview as { mount(p: unknown, c?: unknown): void; unmount(): void; render(b: unknown, d: unknown): void };
  api.mount(panel, { D: {} });
  const find = (id: string) => doc.body.all((n: { getAttribute(k: string): string | null }) => n.getAttribute("id") === id)[0];
  return { doc, api, panel, body: find("ov-body"), h: find("h-overview"), eyebrow: doc.body.all((n: { classList: { contains(c: string): boolean } }) => n.classList.contains("dash-eyebrow"))[0] };
}
const has = (root: N, cls: string) => root.all((n: { classList: { contains(c: string): boolean } }) => n.classList.contains(cls));

test("the module contract: window.NOStoreOverview has mount and unmount; mount draws into the panel, again is safe, unmount removes it all", () => {
  const t = draw();
  assert.equal(typeof t.api.mount, "function");
  assert.equal(typeof t.api.unmount, "function");
  assert.equal(t.panel.childNodes.length, 1);
  t.api.mount(t.panel, { D: {} });
  assert.equal(t.panel.childNodes.length, 1); // mounting again replaces, never doubles
  t.api.unmount();
  assert.equal(t.panel.childNodes.length, 0);
  t.api.unmount(); // safe at any time
});

test("rendered from the empty payload: 4 KPI tiles, 4 needs-action cards, and the empty figures (- or Not yet, Not uploaded for the SNS tile)", () => {
  const t = draw();
  assert.match(t.h.textContent, /^(Good morning|Good afternoon|Good evening|Welcome)$/);
  assert.equal(t.eyebrow.textContent, "Overview");
  assert.equal(t.body.getAttribute("aria-busy"), null);
  assert.equal(has(t.body, "ov-kpi").length, 4);
  assert.deepEqual(has(t.body, "ov-kpi").map((n: { all: (f: (x: { tagName: string }) => boolean) => { textContent: string }[] }) => n.all((x) => x.tagName === "H2")[0].textContent), ["Gross Sales", "New Members", "Total Orders", "Members who SNS last month"]);
  assert.deepEqual(has(t.body, "ov-kpi-val").map((n: { textContent: string }) => n.textContent), ["Not yet", "Not yet", "Not yet", "Not uploaded"]);
  assert.equal(has(t.body, "ov-need-item").length, 4);
  assert.deepEqual(has(t.body, "ov-need-num").map((n: { textContent: string }) => n.textContent), ["-", "-", "-", "-"]);
  assert.deepEqual(has(t.body, "ov-need-txt").map((n: { all: (f: (x: { tagName: string }) => boolean) => { textContent: string }[] }) => n.all((x) => x.tagName === "STRONG")[0].textContent), ["Payments to review", "Members registration", "Ready to book", "Unread messages"]);
  assert.equal(has(t.body, "ov-pill").length, 0);
  const text = t.body.textContent;
  for (const s of ["Order pipeline · This month", "Daily sales — last 30 days", "Top products this month", "Traffic and conversion", "No sales yet this month.", "No sales yet — your last 30 days will chart here.", "No visits yet this month."]) assert.ok(text.includes(s), s);
  assert.doesNotMatch(text, /earning|withdraw|COD|Money to watch|Order Monitoring/i);
});

test("needs-action cards are all links to the owner pages: Orders (To review, Registration, Ready to ship) and the unread Inbox", () => {
  const t = draw();
  const need = has(t.body, "ov-need-item") as { tagName: string; getAttribute(k: string): string | null }[];
  assert.deepEqual(need.map((n) => n.tagName), ["A", "A", "A", "A"]);
  assert.deepEqual(need.map((n) => n.getAttribute("href")), ["/dashboard/command-center/?filter=review#orders", "/dashboard/command-center/?filter=needs_attention#orders", "/dashboard/command-center/?filter=ready#orders", "/dashboard/partnership/store-inbox/?unread=1"]);
});

test("the eyebrow is plain Overview (the page title's brand is never used); data.store.name adds the store, as text only", () => {
  const t = draw("Command Center | Techno Wealth Creators");
  assert.equal(t.eyebrow.textContent, "Overview");
  t.api.render(t.body, { store: { name: "Santé Claim Test Store" } });
  assert.equal(t.eyebrow.textContent, "Overview · Santé Claim Test Store");
  t.api.render(t.body, { store: { name: "<i>s</i>" } });
  assert.equal(t.eyebrow.textContent, "Overview · <i>s</i>");
  for (const bad of [{ store: { name: "  " } }, { store: { name: 5 } }, { store: null }, {}]) { t.api.render(t.body, bad); assert.equal(t.eyebrow.textContent, "Overview"); }
  const src = readFileSync(path.join(PUBLIC, "js", "store-overview.js"), "utf8").replace(/\/\*[^]*?\*\//g, "");
  assert.ok(!/document\.title|<script|innerHTML|XMLHttp|NOOwner/.test(src));
  assert.equal((src.match(/\bfetch\(/g) ?? []).length, 1); // only the SNS list upload
});

test("given figures, the script draws them (the v2 shape)", () => {
  const t = draw();
  t.api.render(t.body, { kpis: { gross_sales: { amount: 12500, change_pct: 10 }, new_members: { count: 2 }, total_orders: { count: 3 }, sns_last_month: { month: "2026-11", month_label: "November 2026", count: 4 }, needs_action: { payments_to_review: 2, member_registrations: 1, ready_to_book: 1, unread_messages: 0 },
    pipeline: { awaiting_approval: 2, for_booking: 1, shipping: 3, delivered_month: 0, rejected_rts_month: 0, month_label: "December", return_rate_pct: 0 }, funnels: [{ name: "Preferred Pack", landing: 10, checkout: 5, purchased: 1, landing_to_purchased_pct: 10, checkout_to_purchased_pct: 20 }] } });
  assert.ok(t.body.textContent.includes("₱12,500"));
  assert.deepEqual(has(t.body, "ov-pill").map((n: { textContent: string }) => n.textContent), ["4"]);
  assert.ok(!t.body.textContent.includes("Return / rejection rate") && !t.body.textContent.includes("rate this month"));
  assert.ok(t.body.textContent.includes("Preferred Pack"));
});

test("mobile: the sheet has the 599px phone rules and no fixed width over 375px", () => {
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-overview.css"), "utf8");
  assert.match(css, /@media \(max-width: 599\.98px\)/);
  assert.doesNotMatch(css, /(^|[^-])width:\s*(3[8-9]\d|[4-9]\d\d|\d{4,})px/m);
  assert.doesNotMatch(css, /:focus[^{]*\{[^}]*(gold|#D9A21B|#c9a|#b8)/i);
});

test("traffic and conversion keeps dash's row rules: a block per funnel with label, bar track, bold value per row, then the two rates and the footnote", () => {
  const t = draw();
  t.api.render(t.body, { kpis: { funnels: [{ name: "Preferred Pack", landing: 10, checkout: 5, purchased: 1, landing_to_purchased_pct: 10, checkout_to_purchased_pct: 20 }, { name: "Upgrade Sale", landing: 2, checkout: 0, purchased: 0, landing_to_purchased_pct: 0, checkout_to_purchased_pct: null }] } });
  assert.equal(has(t.body, "ov-funnel").length, 2);
  const rows = has(t.body, "ov-tr-list")[0].all((n) => n.tagName === "LI");
  assert.equal(rows.length, 3);
  for (const li of rows) {
    const kids = li.all((n) => n.tagName === "SPAN" || n.tagName === "STRONG").map((n) => n.classList.contains("ov-tr-lbl") ? "lbl" : n.classList.contains("ov-tr-track") ? "track" : n.classList.contains("ov-tr-fill") ? "fill" : n.tagName === "STRONG" ? "val" : "?");
    assert.deepEqual(kids, ["lbl", "track", "fill", "val"]);
  }
  assert.equal(has(t.body, "ov-tr-conv").length, 2);
  assert.equal(has(t.body, "ov-tr-note").length, 1);
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-overview.css"), "utf8");
  for (const sel of [".ov-tr-list", ".ov-tr-list li", ".ov-tr-lbl", ".ov-tr-track", ".ov-tr-fill", ".ov-tr-list strong", ".ov-tr-conv", ".ov-tr-note", ".ov-tp-name", ".ov-rank", ".ov-pipe-row", ".ov-bars", ".ov-modal"]) assert.ok(css.includes(`.sms-app ${sel} {`), sel);
  assert.match(css, /\.ov-tr-list li \{ display: grid; grid-template-columns: 148px minmax\(0, 1fr\) minmax\(48px, auto\)/);
});

test("the sheet's braces balance, and the dash row rules sit at top level, not inside any @media", () => {
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-overview.css"), "utf8").replace(/\/\*[^]*?\*\//g, "");
  let depth = 0;
  const top: string[] = [];
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === "{") { if (depth === 0) top.push(css.slice(start, i).trim()); depth++; }
    else if (css[i] === "}") { depth--; assert.ok(depth >= 0, "a stray }"); if (depth === 0) start = i + 1; }
  }
  assert.equal(depth, 0, "every { is closed");
  for (const sel of [".sms-app .ov-tr-list li", ".sms-app .ov-tr-lbl", ".sms-app .ov-tr-list strong", ".sms-app .ov-tr-conv", ".sms-app .ov-tr-note", ".sms-app .ov-tp-name", ".sms-app .ov-rank"]) assert.ok(top.includes(sel), `${sel} is at top level`);
  assert.ok(top.every((s) => !s.startsWith("@media") || /max-width|min-width/.test(s)));
});

test("the overview slot is the only one this step fills: its section is a module panel, never Coming soon; ccModuleAssets lists its script and sheet", () => {
  const h = commandCenterContent(false, { overview: CC_MODULES.overview }).value;
  const sec = h.slice(h.indexOf('id="phq-sec-overview"'), h.indexOf('id="phq-sec-training"'));
  assert.match(sec, /data-cc-mount="NOStoreOverview"/);
  assert.match(sec, /<div id="phq-overview-panel"><\/div>/);
  assert.doesNotMatch(sec, /cc-soon/);
  assert.equal((h.match(/data-cc-mount=/g) ?? []).length, 1);
  assert.equal((h.match(/data-phq="cc-soon">/g) ?? []).length, 4); // training, media, product-information, store-settings
  assert.ok(h.includes(`>${COMING_SOON}<`));
  assert.deepEqual(ccModuleAssets({ overview: CC_MODULES.overview }), { scripts: ["js/store-overview.js"], styles: ["css/pack-store-overview.css"] });
});
