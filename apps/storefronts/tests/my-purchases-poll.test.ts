/* GATES-PURCHASES-REFRESH: the refresh of an unpaid order's card on My Purchases. The real page script runs against the card the real view drew, and each request it
   makes goes to the real route of this storefront, with Django faked. The sale proxies take POST only; the Shop proxy takes the GET the page always sent. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import * as sale1212 from "../src/app/dashboard/sale-1212/api/[...path]/route.ts";
import * as saleXmas from "../src/app/dashboard/sale-xmas/api/[...path]/route.ts";
import * as saleYearEnd from "../src/app/dashboard/sale-year-end/api/[...path]/route.ts";
import * as saleJanuary from "../src/app/dashboard/sale-january/api/[...path]/route.ts";
import * as shopRoute from "../src/app/dashboard/shop/api/[...path]/route.ts";
import { purchasesTimeline } from "../src/views/sante/pack-purchases.ts";
import type { ShopOrderRow } from "../src/lib/shop-types.ts";
import { makeDocument } from "./dom.mjs";
import { SITE } from "./site.ts";

const HOST = "www.santetest.com";
const TOKEN = "M".repeat(43);
const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const SCRIPT = readFileSync(path.join(import.meta.dirname, "../public/assets/sante/js/pack-purchases.js"), "utf8");

type Method = "GET" | "POST";
type Handler = (request: Request, context: { params: Promise<{ path: string[] }> }) => unknown;
type Kind = { list: "sales" | "xmas" | "yearend" | "january" | "shop"; api: string; django: string; route: Record<Method, unknown>; method: Method };
const SALES: Kind[] = [
  { list: "sales", api: "/dashboard/sale-1212/api", django: "sale-1212", route: sale1212, method: "POST" },
  { list: "xmas", api: "/dashboard/sale-xmas/api", django: "sale-xmas", route: saleXmas, method: "POST" },
  { list: "yearend", api: "/dashboard/sale-year-end/api", django: "sale-year-end", route: saleYearEnd, method: "POST" },
  { list: "january", api: "/dashboard/sale-january/api", django: "sale-january", route: saleJanuary, method: "POST" },
];
const SHOP: Kind = { list: "shop", api: "/dashboard/shop/api", django: "member/shop", route: shopRoute, method: "GET" };

const row = (over: Partial<ShopOrderRow> = {}): ShopOrderRow => ({
  id: "ord_1", order_number: "S-0001", status: "placed", payment_status: "awaiting_xendit", payment_state: "awaiting_payment", subtotal_centavos: 111000, shipping_charged_centavos: 0, total_centavos: 111000, created_at: "2026-12-28T05:00:00Z", ...over,
});

/** The cards the view draws, as elements the script can query: each <article> with its own attributes. */
function cardsOf(kind: Kind, over: Partial<ShopOrderRow> = {}) {
  const html = String(purchasesTimeline({ cards: [], name: "Juan", tier: "member", store: "Santé", noPurchaseLine: "x", [kind.list]: [row(over)] }));
  type El = { setAttribute: (k: string, v: string) => void; hasAttribute: (k: string) => boolean };
  const doc = makeDocument() as unknown as { createElement: (tag: string) => El; documentElement: El; querySelectorAll: (sel: string) => El[] };
  doc.documentElement = doc.createElement("html");
  const cards = [...html.matchAll(/<article ([^>]*)>/g)].map((m) => {
    const el = doc.createElement("article");
    for (const a of m[1]!.matchAll(/([a-z-]+)="([^"]*)"/g)) el.setAttribute(a[1]!, a[2]!);
    return el;
  });
  doc.querySelectorAll = (sel) => (sel === "[data-mp-poll]" ? cards.filter((c) => c.hasAttribute("data-mp-poll")) : []);
  return { doc, cards };
}

type Sent = { method: Method; url: string; status: number };
type Django = { path: string; method: string; body: Record<string, unknown> };
/** Runs the page script until it stops asking. `states` is the payment_state Django answers, read by read (the last one repeats). */
async function poll(kind: Kind, states: string[], o: { cookie?: boolean; row?: Partial<ShopOrderRow> } = {}) {
  const sent: Sent[] = [], django: Django[] = [], timers: { fn: () => void; ms: number }[] = [], waits: number[] = [];
  const page = { reloads: 0, replaced: [] as string[] };
  const pending: Promise<void>[] = [];
  const names = ["STOREFRONT_API_BASE", "STOREFRONT_SERVER_SECRET", "STOREFRONT_HOST_ALIASES", "STOREFRONT_MEMBER_HOST", "VERCEL"];
  const before = { fetch: globalThis.fetch, env: names.map((n) => process.env[n]) };
  Object.assign(process.env, { STOREFRONT_API_BASE: "http://api.test", STOREFRONT_SERVER_SECRET: secret, STOREFRONT_HOST_ALIASES: "", STOREFRONT_MEMBER_HOST: "", VERCEL: "" });
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname === "/storefront/v1/site/") return Response.json(SITE);
    django.push({ path: url.pathname, method: init?.method ?? "GET", body: JSON.parse(String(init?.body)) });
    const state = states[Math.min(django.length - 1, states.length - 1)];
    return Response.json({ ...row(o.row), payment_state: state });
  }) as typeof fetch;

  async function answer(x: FakeXhr, body: string | undefined): Promise<void> {
    const headers: Record<string, string> = { ...x.headers, host: HOST, "x-forwarded-proto": "https", "sec-fetch-site": "same-origin" };
    if (o.cookie !== false) headers.cookie = `__Host-no_member=${TOKEN}`;
    if (x.method === "POST") headers.origin = `https://${HOST}`;
    const request = new Request(`https://${HOST}${x.url}`, { method: x.method, headers, body: x.method === "POST" ? body : undefined });
    const segments = x.url.slice(kind.api.length + 1).split("/");
    const response = (await (kind.route[x.method] as Handler)(request, { params: Promise.resolve({ path: segments }) })) as Response;
    x.status = response.status;
    x.responseText = await response.text();
    sent.push({ method: x.method, url: x.url, status: x.status });
    x.onload?.();
  }
  class FakeXhr {
    method: Method = "GET"; url = ""; headers: Record<string, string> = {}; status = 0; responseText = "";
    onload?: () => void; onerror?: () => void;
    open(method: Method, url: string) { assert.ok(url.startsWith(kind.api + "/"), url); this.method = method; this.url = url; }
    setRequestHeader(k: string, v: string) { this.headers[k.toLowerCase()] = v; }
    send(body?: string) { pending.push(answer(this, body)); }
  }

  try {
    const { doc, cards } = cardsOf(kind, o.row);
    const window = { location: { hash: "", reload: () => { page.reloads++; }, replace: (to: string) => { page.replaced.push(to); } }, addEventListener: () => {} };
    vm.runInNewContext(SCRIPT, { document: doc, window, XMLHttpRequest: FakeXhr, setTimeout: (fn: () => void, ms: number) => { timers.push({ fn, ms }); return 0; }, Array, JSON, decodeURIComponent, String });
    for (let i = 0; i < 100 && timers.length; i++) {
      const t = timers.shift()!;
      waits.push(t.ms);
      t.fn();
      await Promise.all(pending.splice(0));
    }
    return { sent, django, page, waits, cards };
  } finally {
    globalThis.fetch = before.fetch;
    names.forEach((n, i) => { if (before.env[i] === undefined) delete process.env[n]; else process.env[n] = before.env[i]; });
  }
}

for (const kind of SALES) {
  test(`${kind.django}: a paid order reloads the page once, after asking by POST through the campaign's proxy`, async () => {
    const r = await poll(kind, ["awaiting_payment", "awaiting_payment", "verified"]);
    assert.deepEqual(r.sent, Array(3).fill({ method: "POST", url: `${kind.api}/orders/ord_1`, status: 200 }));
    assert.equal(r.page.reloads, 1); assert.deepEqual(r.page.replaced, []);
    assert.deepEqual(r.django.map((c) => [c.method, c.path]), Array(3).fill(["POST", `/storefront/v1/${kind.django}/orders/ord_1/`]));
    assert.equal(r.django[0]!.body.token, TOKEN); assert.equal(r.django[0]!.body.host, HOST);
  });

  test(`${kind.django}: an unchanged order is asked every 3 seconds, 20 times at most, and never reloads`, async () => {
    const r = await poll(kind, ["awaiting_payment"]);
    assert.equal(r.django.length, 20); assert.equal(r.sent.length, 20); assert.deepEqual(r.waits, Array(20).fill(3000));
    assert.equal(r.page.reloads, 0); assert.deepEqual(r.page.replaced, []);
  });

  test(`${kind.django}: an expired or cancelled order also reloads once`, async () => {
    for (const state of ["expired", "cancelled"]) {
      const r = await poll(kind, [state]);
      assert.equal(r.page.reloads, 1, state); assert.equal(r.sent.length, 1, state);
    }
  });

  test(`${kind.django}: a signed-out read goes home and stops`, async () => {
    const r = await poll(kind, ["awaiting_payment"], { cookie: false });
    assert.deepEqual(r.sent.map((s) => s.status), [401]);
    assert.deepEqual(r.page.replaced, ["/"]); assert.equal(r.page.reloads, 0); assert.equal(r.django.length, 0);
  });

  test(`${kind.django}: a POST for the order from another site, or from nowhere, is refused before Django is asked; GET stays the neutral 404`, async () => {
    const was = { base: process.env.STOREFRONT_API_BASE, secret: process.env.STOREFRONT_SERVER_SECRET, fetch: globalThis.fetch };
    const asked: string[] = [];
    Object.assign(process.env, { STOREFRONT_API_BASE: "http://api.test", STOREFRONT_SERVER_SECRET: secret });
    globalThis.fetch = (async (input: string | URL | Request) => { asked.push(new URL(String(input)).pathname); return Response.json(SITE); }) as typeof fetch;
    try {
      const context = { params: Promise.resolve({ path: ["orders", "ord_1"] }) };
      for (const from of [{ origin: "https://evil.example", "sec-fetch-site": "cross-site" }, { origin: "https://evil.example" }, {}] as Record<string, string>[]) {
        const request = new Request(`https://${HOST}${kind.api}/orders/ord_1`, { method: "POST", headers: { host: HOST, "x-forwarded-proto": "https", "content-type": "application/json", cookie: `__Host-no_member=${TOKEN}`, ...from }, body: "{}" });
        assert.equal(((await (kind.route.POST as Handler)(request, context)) as Response).status, 403, JSON.stringify(from));
      }
      assert.equal(((await (kind.route.GET as () => unknown)()) as Response).status, 404);
      assert.deepEqual(asked.filter((p) => p !== "/storefront/v1/site/"), []);
    } finally {
      globalThis.fetch = was.fetch;
      for (const [n, v] of [["STOREFRONT_API_BASE", was.base], ["STOREFRONT_SERVER_SECRET", was.secret]] as const) { if (v === undefined) delete process.env[n]; else process.env[n] = v; }
    }
  });
}

test("a Shop order is still read with GET through the Shop proxy: one reload when paid, 20 reads when unchanged", async () => {
  const paid = await poll(SHOP, ["awaiting_payment", "verified"]);
  assert.deepEqual(paid.sent, Array(2).fill({ method: "GET", url: "/dashboard/shop/api/orders/ord_1", status: 200 }));
  assert.equal(paid.page.reloads, 1);
  const same = await poll(SHOP, ["awaiting_payment"]);
  assert.equal(same.sent.length, 20); assert.ok(same.sent.every((s) => s.method === "GET")); assert.equal(same.page.reloads, 0);
});

test("an order that is not waiting for payment is not asked about at all", async () => {
  for (const kind of [...SALES, SHOP]) {
    const r = await poll(kind, ["verified"], { row: { payment_status: "verified", payment_state: "verified" } });
    assert.equal(r.sent.length, 0, kind.django); assert.equal(r.page.reloads, 0);
  }
});
